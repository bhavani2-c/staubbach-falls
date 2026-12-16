import * as THREE from 'three'
import { smooth, rng, ground, path, spur, fenceX, fenced, houses, houseDistance, entryDistance } from './world.js'

// The terrain is a continuous surface. Two signed offsets, evaluated on each
// cross section, keep all of the material transitions in metres through bends.
const { abs, sin, cos, min, max, sqrt, floor, PI } = Math
const V = THREE.Vector3
const up = new V(0, 1, 0)
const loader = new THREE.TextureLoader()
function scan(name, normal = false) {
  // CC0 scans from polyhaven.com/a/{gravel_ground_01,gravel,leafy_grass,wood_planks_grey}.
  const t = loader.load('./textures/trail-' + name + (normal ? '-normal' : '') + '.webp')
  // The gravel_ground_01 normal JPEG is gamma encoded (neutral X/Y ≈ 0.73).
  if (!normal || name==='gravel') t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}
function variationTexture() {
  const data = new Uint8Array(128 * 128 * 4)
  const random = rng(917)
  for (let i=0; i<data.length; i++) data[i] = random() * 256
  const t = new THREE.DataTexture(data, 128, 128)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.generateMipmaps = t.needsUpdate = true
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

function attr(g, name, data, size=3) {
  g.setAttribute(name, new THREE.Float32BufferAttribute(data, size))
}
function mesh(scene, geo, mat, label, casts=true) {
  const m = new THREE.Mesh(geo, mat)
  m.name = label
  m.castShadow = casts
  m.receiveShadow = true
  scene.add(m)
  return m
}

function trackHeight(x,z) {
  const r = abs(x-path(z))
  const rut = smooth(.13,.54,r) * (1-smooth(.82,1.22,r))
  return ground(x,z) - rut * (.024 + .006*sin(z*1.31 + x*3.1))
}
function terrainMesh(scene, material) {
  const pos=[], uv=[], offset=[], indices=[]
  let previous = null
  for (let z=-1250; z<=502;) {
    const close = z>=-145 && z<=91
    const middle = z>=-544 && z< -145
    const center = path(z), fork = spur(z)
    const widths = []
    function insert(c, steps, spacing) {
      for (let j=-steps; j<=steps; j++) widths.push(c + j*spacing)
    }
    insert(0,24,17.5)
    insert(center,5,1.8)
    if (close || middle) {
      insert(center, close?9:6, close ? .19 : .30)
      if (z <= -85) {
        insert(fork, 5, .43)
        insert(fork, 10, 3.1)
      }
      if (close) insert(0, 13, 3)
      if (z > -32 && z < -11) insert(9,19,.33)
      if (z < -478) insert(195, 14, 2.25)
    }
    const nearby = houses.filter(h=>abs(z-h.z)<12)
    for (const h of nearby) insert(h.x, 8, 1.2)
    widths.sort((a,b)=>a-b)
    const row=[]
    let last=-Infinity
    for (const x of widths) {
      if (x-last<.095) continue
      last=x
      row.push(pos.length/3)
      pos.push(x,trackHeight(x,z),z)
      uv.push(x,-z)
      let wall=4
      for (const h of nearby) wall=min(wall,houseDistance(x,z,h))
      offset.push(x-center, x-fork, smooth(0,3.3,wall), min(5,entryDistance(x,z)))
    }
    // Stitch differing resolutions using a zipper. No overlapping road decal,
    // depth bias, or cracks at a stream boundary.
    if (previous) {
      let i=0,j=0
      while (i<previous.length-1 || j<row.length-1) {
        const a=previous[i], b=row[j]
        if (i===previous.length-1 || (j<row.length-1 && pos[3*row[j+1]]-pos[3*a] < pos[3*previous[i+1]]-pos[3*b])) {
          indices.push(a,b,row[++j])
        } else {
          indices.push(a,b,previous[++i])
        }
      }
    }
    previous=row
    z += close ? .51 : middle ? 1.04 : 5.1
  }
  const geo = new THREE.BufferGeometry()
  attr(geo,'position',pos)
  attr(geo,'uv',uv,2)
  attr(geo,'road',offset,4)
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const pasture = mesh(scene, geo, material, 'Pasture, wheel tracks and falls approach',false)
  scene.userData.pasture = pasture
}

function terrainMaterial(noise) {
  const mat = new THREE.MeshStandardMaterial({
    map: scan('gravel'), normalMap: scan('gravel', true), roughness:.95
  })
  const grass = scan('leafy'), grassNormal = scan('leafy',true)
  const chips = scan('pebbles'), chipsNormal = scan('pebbles',true)
  mat.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,{
      sward:{value:grass}, swardN:{value:grassNormal}, variation:{value:noise},
      chips:{value:chips}, chipsN:{value:chipsNormal}
    })
    shader.vertexShader = 'attribute vec4 road; varying vec4 route;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n route=road;')
    shader.fragmentShader = /* glsl */`
      varying vec4 route;
      uniform sampler2D sward, swardN, variation, chips, chipsN;
      vec4 trNoise(vec2 p) { return texture2D(variation,p/128.0)-0.5; }
    `+shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        vec2 p = vMapUv; // east and south
        vec4 broad = trNoise(p*.041) + .50*trNoise(p*.142) + .24*trNoise(p*.50);
        vec4 clump = trNoise(p*1.18) + .60*trNoise(p*4.2) + .35*trNoise(p*13.2);
        vec4 grit = trNoise(p*47.);
        vec2 gUV = p/3.55 + broad.xy*.045;
        vec2 mUV = p/1.85;
        float r=abs(route.x + broad.z*.112 + clump.w*.06);
        float s=abs(route.y);
        float outer = r + .14*broad.w + clump.z*.28 + grit.y*.23;
        float center = r + .21*clump.x + .18*grit.w + broad.y*.13;
        float eroded = smoothstep(-.13,.46,clump.y + .72*broad.z + .48*grit.z);
        float tracks = smoothstep(.085,.323,center) * .93 + .07;
        tracks += (1.-tracks) * eroded;
        tracks *= 1.0-smoothstep(.98,1.24,outer);
        float spurMask = smoothstep(88.,89.5,p.y) * (1.0-smoothstep(506.,508.,p.y));
        float trail = max(tracks,spurMask*(1.0-smoothstep(.96,1.23,s+.14*clump.x+.13*grit.w)));
        float yard = (1.-smoothstep(.05,.73,route.z+.19*clump.w+.24*grit.z))*.72;
        yard = max(yard,.94*(1.-smoothstep(-.24,.12,route.w+.22*clump.x+.18*grit.y)));
        float wet = 1.0-smoothstep(11.,34.,length(p-vec2(195.,520.))+clump.w*5.+broad.y*8.);
        float mineral = max(max(yard,trail),wet);

        vec2 chipUV = p/2.73 + .026*broad.xy;
        float chipsGray = dot(texture2D(chips,chipUV).rgb,vec3(.36,.46,.18));
        float gravelShare = clamp(.73 + .49*clump.z - .38*(1.-smoothstep(.05,.29,abs(r-.65))),.22,.89);
        vec3 stones = texture2D(map,gUV).rgb;
        float gray = dot(stones,vec3(.30,.57,.13));
        stones = mix(gray*vec3(1.08,.99,.94),stones,.24);
        stones = mix(stones,vec3(1.1,.956,.83)*max(.011,6.04*chipsGray-.137),gravelShare);
        stones *= .99 + .37*clump.x + .14*clump.y + .28*broad.y + .38*grit.w;
        stones *= .76 + .23*smoothstep(.3,.96,trail) + .15*(1.0-smoothstep(.10,.45,abs(r-.68)));
        stones = mix(stones,stones*vec3(.14,.19,.18),wet);

        vec3 sod = texture2D(sward,mUV).rgb;
        float blade = max(.0, dot(sod,vec3(.12,.8,.08)) * 4.15 - .12);
        float drier = smoothstep(-.34,.57,broad.x + .40*clump.x);
        vec3 field = mix(vec3(.045,.082,.018),vec3(.192,.205,.053),drier);
        field += vec3(.035,.056,.012)*(clump.z + broad.y);
        field = mix(field,vec3(.150,.161,.047),.56*(1.-smoothstep(.92,1.43,r)));
        field *= blade * (1.0 + .22*grit.x + .38*clump.y);
        field += .18 * max(.0,sod.r-sod.g)*vec3(.88,.48,.16);
        diffuseColor.rgb *= mix(field,stones,mineral) * (.50+.50*route.z);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec3 nRoad = texture2D(normalMap,gUV).xyz * 2.0 - 1.0;
        vec3 nChips = texture2D(chipsN,chipUV).xyz * 2.0 - 1.0;
        nRoad = mix(nRoad,nChips,gravelShare);
        vec3 nGrass = texture2D(swardN,mUV).xyz * 2.0 - 1.0;
        vec3 nTerrain = mix(nGrass,nRoad,mineral);
        nTerrain.xy *= mix(.56,1.39,mineral);
        nTerrain.xy += .16*clump.zy;
        normal = normalize(tbn*nTerrain);
        roughnessFactor = mix(.95 - .13 * mineral, .53, wet);
      `)
  }
  return mat
}

function timberMaterial(noise) {
  const mat = new THREE.MeshStandardMaterial({
    map:scan('wood'), normalMap:scan('wood',true), roughness:.83,
    normalScale:new THREE.Vector2(.94,.94), vertexColors:true
  })
  mat.onBeforeCompile = shader=>{
    shader.uniforms.variation={value:noise}
    shader.vertexShader = 'attribute vec4 wood; varying vec4 board;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n board=wood;')
    shader.fragmentShader = /* glsl */`
      uniform sampler2D variation;
      varying vec4 board;
      vec4 timberNoise(vec2 p){ return texture2D(variation,p/128.)-.5; }
    `+shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        float along = board.x + board.w;
        float across = board.y;
        vec4 rings = timberNoise(vec2(along*1.85,across*15. + board.w));
        vec2 eye = vec2(fract(along*.76)-.5,across + .15*rings.y);
        float eyeRadius = length(eye);
        float wave = across + .006*rings.x + .55 * eye.y * exp(-450.*eyeRadius*eyeRadius);
        vec4 pores = timberNoise(vec2(along*7.,wave*134.+board.w));
        vec4 layers = timberNoise(vec2(along*2.2,wave*233.+board.w));
        float phase = wave*1620. + pores.x*2.3;
        float grain = sin(phase)*(1.-smoothstep(.9,4.,fwidth(phase)));
        float oldCheck = smoothstep(.30,.46, layers.b+.14*pores.g);
        vec2 woodUV = vMapUv + vec2((wave-across)*.68,0.);
        vec3 dry = texture2D(map,woodUV).rgb;
        dry *= 1.0 + .13*grain + .45*pores.g + .29*layers.x + .21*rings.w - .74*oldCheck;
        dry *= 1.0 - .74*(1.-smoothstep(.007,.014,eyeRadius))
                   - .31*(1.-smoothstep(.001,.004,abs(eyeRadius-.017)));
        float low = 1.-smoothstep(.09,.43,board.z - .21*rings.r - .12*pores.r);
        float lichen = smoothstep(.16,.42,pores.z + rings.w*.52) * (low*.6+.12);
        dry *= mix(vec3(1.),vec3(.29,.48,.16),low);
        diffuseColor.rgb *= mix(dry,vec3(.081,.101,.042),lichen);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec3 woodN = texture2D(normalMap,woodUV).xyz * 2.0 - 1.0;
        woodN.x += .19*grain + .31*layers.z - .13*oldCheck;
        woodN.y += .15*pores.x;
        normal = normalize(tbn * woodN);
      `)
  }
  return mat
}

// Boards are swept octagons, each with its own twist, tilt, crook, saw cut
// and split end. Side faces retain uninterrupted lengthwise UVs.
function timberYard(scene, noise) {
  const pos=[], uv=[], col=[], wood=[], normals=[], indices=[]
  const random=rng(5140), jitter=s=>s*(random()-.5)
  const metal = new THREE.MeshStandardMaterial({color:0x503e31, metalness:.58, roughness:.58})
  const heads=[]
  function fastener(p,n,scale=1) {
    const q=new THREE.Quaternion().setFromUnitVectors(up,n)
    heads.push(new THREE.Matrix4().compose(p,q,new V(scale,scale,scale)))
  }

  function plank(a,b,w,h,isPost,y0,y1,orientation) {
    const direction=b.clone().sub(a)
    const length=direction.length()
    direction.normalize()
    const u=orientation ? orientation.clone() : new V().crossVectors(up,direction).normalize()
    const v=new V().crossVectors(direction,u).normalize()
    u.crossVectors(v,direction).normalize()
    const x=w/2, y=h/2, bevel=.0029+random()*.0036
    const ring=[
      [-x+bevel,-y],[x-bevel,-y],[x,-y+bevel],[x,y-bevel],
      [x-bevel,y],[-x+bevel,y],[-x,y-bevel],[-x,-y+bevel]
    ]
    const cuts = isPost ? 4 : 6
    const twist = jitter(.10)
    const bend = jitter(isPost?.014:.036)
    const sag = isPost?0:-.011+jitter(.024)
    const endSlope = jitter(.39)
    const stations = []
    for(let i=0;i<=cuts;i++) {
      const t=i/cuts
      const bow=4*t*(1-t)
      const p=a.clone().lerp(b,t)
        .addScaledVector(u,bend*bow).addScaledVector(v,sag*bow)
      const theta=twist*t
      const st=sin(theta), ct=cos(theta)
      const corners=ring.map(([rx,ry])=>{
        const pt=p.clone()
          .addScaledVector(u,rx*ct-ry*st+jitter(.0016))
          .addScaledVector(v,rx*st+ry*ct+jitter(.0018))
        if (i===cuts && isPost) pt.addScaledVector(direction,endSlope*rx+jitter(.008))
        if (!isPost && (i===cuts || i===0)) pt.addScaledVector(direction,jitter(.004))
        return pt
      })
      stations.push(corners)
    }

    const baseTone=(isPost?2.60:2.95)+jitter(.84)
    const warmth=jitter(.17)
    function put(pt, normal, s,t,axX,axY,tone,phase) {
      pos.push(pt.x,pt.y,pt.z)
      normals.push(normal.x,normal.y,normal.z)
      const above=pt.y-(y0+(y1-y0)*t)
      const light=tone*baseTone*(.64+.36*smooth(.02,.45,above))
      col.push(light*(1+warmth),light,light*(.94-warmth))
      wood.push(t*length,s,above,phase)
      uv.push(axX,axY)
    }
    for (let k=0;k<8;k++) {
      const j=(k+1)%8
      const dx=ring[j][0]-ring[k][0], dy=ring[j][1]-ring[k][1]
      const width=sqrt(dx*dx+dy*dy)
      const n=u.clone().multiplyScalar(dy/width).addScaledVector(v,-dx/width)
      const phase=random()*116
      const texOffset=.1+.2*floor(5*random()) + jitter(.028)
      const texV=random()
      const tint=k%2 ? 1.07+jitter(.12) : 1+jitter(.11)
      const start=pos.length/3
      for (let i=0;i<=cuts;i++) {
        const t=i/cuts
        const edge=1.-.16*max(0,1-abs(t-.5)*6)
        const ao=(!isPost && (i===0||i===cuts)) ? .84 : 1
        const tone=tint*ao*(1+jitter(.09))*(!isPost?1:edge)
        put(stations[i][k],n,-width/2,t,texOffset-.39*width,texV+t*length*.51,tone,phase)
        put(stations[i][j],n, width/2,t,texOffset+.39*width,texV+t*length*.51,tone,phase)
        if (i<cuts) {
          const e=start+i*2
          indices.push(e,e+1,e+2,e+1,e+3,e+2)
        }
      }
    }
    for (const end of [0,1]) {
      const row=stations[end*cuts]
      const n=direction.clone().multiplyScalar(end?1:-1)
      const start=pos.length/3
      for(let k=0;k<8;k++) {
        const [u,v]=ring[k]
        put(row[k],n,u,end,.301+u*.7,.4+v*.69,.78,1)
        if(k>=2) indices.push(start,start+(end?k-1:k),start+(end?k:k-1))
      }
    }
  }
  function finish() {
    const g=new THREE.BufferGeometry()
    attr(g,'position',pos)
    attr(g,'uv',uv,2)
    attr(g,'wood',wood,4)
    attr(g,'color',col)
    attr(g,'normal',normals)
    g.setIndex(indices)
    mesh(scene, g, timberMaterial(noise), 'Larch posts and split rails')
    const nailGeo = new THREE.CylinderGeometry(.008,.010,.006,7)
    const nails = new THREE.InstancedMesh(nailGeo,metal,heads.length)
    heads.forEach((m,i)=>nails.setMatrixAt(i,m))
    nails.name='Forged nail heads'
    nails.receiveShadow=true
    scene.add(nails)
  }
  return {plank, fastener, finish}
}

function fences(yard) {
  const rnd=rng(1240)
  function post(side,z) {
    const x=fenceX(side,z)+.065*(rnd()-.5)
    const y=ground(x,z)
    const slope=(fenceX(side,z+.35)-fenceX(side,z-.35))/.7
    const inward=new V(-side,0,side*slope).normalize()
    const base=new V(x,y,z)
    const h=1.09+.17*rnd()
    const w=.101+.030*rnd()
    const top=new V(x+.10*(rnd()-.5),y+h,z+.07*(rnd()-.5))
    yard.plank(base.clone().lerp(top,-.14),top,w,.119+.035*rnd(),true,y,y,inward)
    const endpoints=[.39+.066*rnd(),h-.148-.05*rnd()].map(height=>
      base.clone().lerp(top,height/h).addScaledVector(inward,w*.5+.014))
    return {endpoints,y,inward}
  }
  function span(left,right) {
    for (let k=0;k<2;k++) {
      const a=left.endpoints[k], b=right.endpoints[k]
      const thickness=.040+.009*rnd()
      const width=(k?.142:.118)+.015*rnd()
      const gap=.002/a.distanceTo(b)
      yard.plank(a.clone().lerp(b,gap),b.clone().lerp(a,gap),thickness,width,false,left.y,right.y)
      for (const [start,end,n] of [[a,b,left.inward],[b,a,right.inward]]) {
        const p=start.clone().lerp(end,.043/a.distanceTo(b)).addScaledVector(n,thickness*.5+.001)
        p.y+=.03*(rnd()-.5)
        yard.fastener(p,n,.87+.35*rnd())
      }
    }
  }
  function run(side,front,back) {
    const anchors=[front,back]
    if(front>0 && back< -4) anchors.splice(1,0,side<0?-2.82:-2.46)
    let previous=post(side,front)
    for (let ia=1;ia<anchors.length;ia++) {
      const a=anchors[ia-1], b=anchors[ia]
      const count=max(1,Math.round((a-b)/2.65))
      for (let i=1;i<=count;i++) {
        const z=a+(b-a)*i/count+(i<count?.32*(rnd()-.5):0)
        const next=post(side,z)
        span(previous,next)
        previous=next
      }
    }
  }
  for (const side of [-1,1]) {
    let start=null
    for(let i=0;i<=3901;i++) {
      const z=45-.05*i
      if (fenced(side,z)) {
        if (start===null) start=z
      } else if (start!==null) {
        run(side,start,z+.05)
        start=null
      }
    }
  }
}

// Both faces of the yellow markers carry independently laid out lettering.
// The end profile, bolts, timber post and weather cap are actual geometry.
function arrowPanel(label, side, width, minutes) {
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=384
  const c=canvas.getContext('2d')
  const rand=rng(561)
  c.fillStyle='#f1b21c'
  c.fillRect(0,0,1024,384)
  for (let i=0;i<2;i++) {
    const dir=i?-side:side
    const y=i*192
    const shade=c.createLinearGradient(0,y,0,y+192)
    shade.addColorStop(0,'#edb532')
    shade.addColorStop(.12,'#f6bc30')
    shade.addColorStop(.78,'#efad14')
    shade.addColorStop(1,'#c2870f')
    c.fillStyle=shade
    c.fillRect(0,y,1024,192)
    c.fillStyle='#231e18'
    c.textBaseline='middle'
    c.font=minutes ? 'bold 71px "Helvetica Neue",Arial,sans-serif' : 'bold 81px "Helvetica Neue",Arial,sans-serif'
    c.fillText(label,minutes?(dir>0?158:142):304,y+101,minutes?510:545)
    if (minutes) {
      c.font='600 55px "Helvetica Neue",Arial,sans-serif'
      c.fillText(minutes,dir>0?705:695,y+101,169)
    } else {
      // A walking figure with a rucksack and a staff on the low waymarker.
      c.save()
      c.translate(218,y+99)
      c.scale(dir*1.15,1)
      c.lineCap=c.lineJoin='round'
      c.strokeStyle=c.fillStyle
      c.beginPath(); c.arc(5,-49,11,0,PI*2); c.fill()
      c.fillRect(-26,-32,11,32)
      for(const [w,...line] of [[17,0,-29,-7,4],[12,-6,3,-21,43],[12,-8,0,12,13,19,43],
                               [8,0,-27,12,-7,29,-9],[5,32,-19,28,43]]) {
        c.lineWidth=w
        c.beginPath()
        for(let k=0;k<line.length;k+=2) c.lineTo(line[k],line[k+1])
        c.stroke()
      }
      c.restore()
    }
    for (let j=0;j<1650;j++) {
      c.fillStyle=j%3?'rgba(84,47,17,.12)':'rgba(255,252,196,.28)'
      c.fillRect(140+740*rand(),y+rand()*192,rand()**2*4,.6+rand()*2)
    }
    for(let j=0;j<62;j++){
      c.fillStyle='rgba(80,58,26,.52)'
      c.fillRect(rand()*1024,y+(j%2?189:2),4+rand()*16,.35+rand()*3)
    }
  }
  const texture=new THREE.CanvasTexture(canvas)
  texture.colorSpace=THREE.SRGBColorSpace
  texture.anisotropy=4
  const mat=new THREE.MeshStandardMaterial({map:texture,roughness:.68,side:THREE.DoubleSide})
  const geo=new THREE.BufferGeometry()
  const pos=[], uv=[], index=[]
  const profile=[[0,-1],[.86,-1],[1,0],[.86,1],[0,1]]
  for (const face of [1,-1]) {
    for(const [u,h] of profile) {
      pos.push(side*(u*width-.072),h*.073,.011*face)
      uv.push((side*face>0?u:1-u)*.998+.001,(face>0?.75:.25)+.242*h)
    }
  }
  for(let i=0;i<5;i++) {
    const j=(i+1)%5
    const base=pos.length/3
    for (const n of [i,j,i+5,j+5]) {
      pos.push(pos[n*3],pos[n*3+1],pos[n*3+2])
      uv.push(.02,.98)
    }
    index.push(base,base+1,base+2, base+2,base+1,base+3)
    if (i>=2) index.push(0,i-1,i, 5,5+i,4+i)
  }
  attr(geo,'position',pos)
  attr(geo,'uv',uv,2)
  geo.setIndex(index)
  geo.computeVertexNormals()
  return {geo,mat}
}

function markers(scene,yard) {
  const back=arrowPanel('Wanderweg',-1,.67)
  const falls=arrowPanel('Staubbachfall',1,.92,'10 min')
  const capGeo=new THREE.BoxGeometry(.15,.018,.15)
  const capMat=new THREE.MeshStandardMaterial({color:0x75644e,metalness:.51,roughness:.68})
  for(const z of [-9.1,-95]) {
    const x=z>-50 ? fenceX(-1,z)-.225 : (path(z)+spur(z))/2
    const y=ground(x,z)
    const p=new V(x,y,z)
    const yaw=z>-50?.64:.15
    const axis=new V(1,0,0).applyAxisAngle(up,yaw)
    const top=new V(x,y+2.18,z)
    yard.plank(new V(x,y-.18,z),top,.127,.125,true,y,y,axis)
    const cap=mesh(scene,capGeo,capMat,'Post cap')
    cap.position.copy(top)
    cap.rotation.y=yaw
    for (const [panel,h,angle] of [[back,1.818,yaw+.23],[falls,2.015,yaw-.08]]) {
      const arrow=mesh(scene,panel.geo,panel.mat,'Wanderweg')
      const facing=new V(0,0,1).applyAxisAngle(up,angle)
      arrow.rotation.y=angle
      arrow.position.copy(p).addScaledVector(facing,.08)
      arrow.position.y+=h
      for (const sign of [-1,1]){
        const head=arrow.position.clone().addScaledVector(facing,.0115)
        head.y+=sign*.041
        yard.fastener(head,facing,1.08)
      }
    }
  }
}

const pebbleColors=[0x947f69,0x9b887a,0x72645a,0x746658,0x706965,0x988e81,0xb3ada2,0xd1bfaa,0xbfbaa9,0xb6ab9d]
  .map(c=>new THREE.Color(c))

function gravelPatch(scene,mat,z0,branch) {
  const rand = rng((branch?74378:28681) ^ Math.imul(314617,z0))
  const pos=[], col=[], index=[]
  function put(x,y,z,c,light) {
    pos.push(x,y,z)
    col.push(c.r*light,c.g*light,c.b*light)
  }
  function stone(x,z,size) {
    const y=trackHeight(x,z)-.003
    const base=pos.length/3
    const rz=size*(.53+.62*rand()), ry=size*(.28+.43*rand())
    const phase=rand()*PI*2
    const c=pebbleColors[floor(rand()*pebbleColors.length)]
    const count=5
    put(x+rand()*size*.28,y+ry,z,c,1.08)
    for (let j=0;j<count;j++) {
      const angle=(j+rand()*.40)*2*PI/count+phase
      const radial=.75+rand()*.54
      const dx=cos(angle)*size*radial, dz=sin(angle)*rz*radial
      put(x+dx*.71,y+ry*(.41+.44*rand()),z+dz*.71,c,.86+.24*rand())
      put(x+dx*1.12,y-.004,z+dz*1.12,c,.025)
      const i=base+1+j*2, next=base+1+(j+1)%count*2
      index.push(base,next,i, i,next,next+1, i,next+1,i+1)
    }
  }
  const leaf=new THREE.Color()
  function plant(x,z,h) {
    const y=trackHeight(x,z)
    const count=6+floor(6*rand())
    leaf.setHSL(.16+rand()*.064,.42+rand()*.34,.112+rand()*.071)
    for(let i=0;i<count;i++){
      const theta=6.283*(i+rand()*.45)/count
      const v=h*(.5+rand())
      const length=v*(.56+.83*rand())
      const dx=cos(theta)*length, dz=sin(theta)*length
      const w=.048+.162*rand()
      const reach=.4+.53*rand()
      const j=pos.length/3
      put(x,y-.009,z,leaf,.44)
      put(x+dx*.58+dz*w,y+.61*v*reach,z+dz*.58-dx*w,leaf,1.24)
      put(x+dx*.56-dz*w,y+.54*v*reach,z+dz*.56+dx*w,leaf,1.02)
      put(x+dx,y+v*reach*(1.24-.70*length/v),z+dz,leaf,1.41)
      index.push(j,j+1,j+2, j+1,j+3,j+2)
    }
  }
  // A finer, rolled surface in the two ruts. Larger chips survive at their edges.
  for(let i=0;i<296;i++) {
    const z=z0+rand()*8
    const r=rand()*1.19
    const x=(branch?spur(z):path(z))+(rand()<.5?-r:r)
    if(branch && (z< -507 || z> -88)) continue
    const j=branch?.54:smooth(.05,.5,abs(r-.66))
    stone(x,z,.010+rand()**2*(.014+.027*j))
  }
  if(!branch) for(let i=0;i<43;i++){
    const z=z0+rand()*8
    if(z < -88 && abs(path(z)-spur(z))<1.) continue
    const core=rand()<.78
    const origin=(core?.19*rand():1.01+rand()*.12)*(rand()<.5?1:-1)
    for(let j=0;j<4;j++){
      const p=z+.22*(rand()-.5)
      plant(path(p)+origin+.098*(rand()-.5),p,.027+rand()**2*(core?.041:.082))
    }
  }
  const g=new THREE.BufferGeometry()
  attr(g,'position',pos)
  attr(g,'color',col)
  const uv=[]
  for(let i=0;i<pos.length;i+=3) uv.push(1.5*pos[i],-1.5*pos[i+2])
  attr(g,'uv',uv,2)
  g.setIndex(index)
  g.computeVertexNormals()
  return mesh(scene,g,mat,'Limestone chips and volunteer plants',false)
}

function roadDetail(scene,terrain) {
  const active=new Map()
  const mat=new THREE.MeshStandardMaterial({
    map:terrain.map, normalMap:terrain.normalMap, normalScale:new THREE.Vector2(.72,.72),
    vertexColors:true,roughness:.98,side:THREE.DoubleSide
  })
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 grit=texture2D(map,vMapUv).rgb;
      float grain=dot(grit,vec3(.33,.55,.12));
      float isRock=step(vColor.g,vColor.r);
      diffuseColor.rgb*=mix(1.,.14+3.2*grain,isRock);
    `)
  }
  let oldX=Infinity,oldZ=Infinity
  return camera=>{
    const {x,z}=camera.position
    if (abs(x-oldX)<2 && abs(z-oldZ)<2) return
    oldX=x
    oldZ=z
    const needed=new Set()
    for(let i=floor(z/8)-2;i<=floor(z/8)+2;i++) {
      const mid=i*8+4
      for(const branch of [false,true]) {
        if(branch && (mid > -88 || mid< -511)) continue
        if(abs((branch?spur(mid):path(mid))-x)>23)continue
        const key=i*2+Number(branch)
        needed.add(key)
        if(!active.has(key)) active.set(key,gravelPatch(scene,mat,i*8,branch))
      }
    }
    for(const [k,m] of active) {
      if(needed.has(k)) continue
      scene.remove(m)
      m.geometry.dispose()
      active.delete(k)
    }
  }
}

export function buildTrail({scene}) {
  const noise=variationTexture()
  const terrain=terrainMaterial(noise)
  terrainMesh(scene,terrain)
  const yard=timberYard(scene,noise)
  fences(yard)
  markers(scene,yard)
  yard.finish()
  return roadDetail(scene,terrain)
}
