// Bernese houses built in metres. Local +Z is the gabled end, +X the woodshed.
// Wood albedo and normal: Rob Tuytel, Rough Wood (CC0), https://polyhaven.com/a/rough_wood
import * as THREE from 'three'
import { houses } from './world.js'

const TAU = Math.PI * 2
const { sin, cos, hypot, abs, max, min } = Math
const scale = (a, s) => [a[0]*s, a[1]*s, a[2]*s]
const plus = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]]
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const unit = a => scale(a, 1 / (hypot(...a) || 1))
const rgb = h => new THREE.Color(h).toArray()
const sides = [-1,1]
const wood = [1,.63,.4], oak = [.71,.43,.275], soot = [.34,.24,.18], grey = [1.02,.98,.93]
const old = [.69,.57,.46], lime = rgb(0xffefd6), tin = rgb(0x524b44), iron = rgb(0x302825)
const shade = rgb(0x211812), mortar = rgb(0x92887a)
const ico = new THREE.IcosahedronGeometry(1,0).getAttribute('position').array

function randomSeries(seed) {
  return (a=0,b=1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return a + (b-a)*seed/4294967296
  }
}

// Layer seamless bands of noise into a rough limewash with aggregate and flaking patches.
function limewash() {
  const rand = randomSeries(81), size = 512
  const value = new Float32Array(size*size)
  for (let n=4; n<=size; n*=2) {
    const points = Float32Array.from({length:n*n}, () => rand(-1,1))
    const power = n===size ? 28 : (n<=16 ? 11 : 6)
    for (let y=0; y<size; y++) {
      const v = y*n/size, j = v|0, f = v-j
      for (let x=0; x<size; x++) {
        const u = x*n/size, i = u|0, g = u-i, k=(i+1)%n, l=(j+1)%n
        value[y*size+x] += power * ((1-f)*((1-g)*points[j*n+i]+g*points[j*n+k]) +
                                  f*((1-g)*points[l*n+i]+g*points[l*n+k]))
      }
    }
  }
  const bytes = new Uint8ClampedArray(4*size*size)
  value.forEach((v,i)=>{
    const b = 219 + v - (v < -32 ? 22 : 0)
    bytes.set([b,b,b,255],i*4)
  })
  const tex = new THREE.DataTexture(new Uint8Array(bytes.buffer), size, size)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipMapLinearFilter
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// The window's reflected light comes from the HDR environment. This lower-frequency
// diffuse layer sits behind it, with a warm dark room, fine curtain pleats and lace.
function surfaceMap(sample) {
  const n=256, pixel=new Uint8ClampedArray(4*n*n)
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) pixel.set([...sample((x+.5)/n,(y+.5)/n),255],4*(y*n+x))
  const t=new THREE.DataTexture(new Uint8Array(pixel.buffer),n,n)
  t.generateMipmaps=true
  t.minFilter=THREE.LinearMipMapLinearFilter
  t.magFilter=THREE.LinearFilter
  t.colorSpace=THREE.SRGBColorSpace
  t.needsUpdate=true
  return t
}

function curtains(u,v) {
  const a=min(u,1-u), x=a+.037*sin(v*3.13)+.028*(1-v)
  const k=.54+.22*sin(x*135)+.108*sin(x*329)+.12*sin(x*82)
  const sheet=x<.201 || v>.887+.017*cos(u*43)
  const shadow=Math.pow(max(0,sin(u*3.14)*sin(v*3.14)),.17)
  const lace=(abs(x-.183)<.009&&sin(v*196)>0) || (v>.088&&v<.111)
  const c=sheet ? (k+.39+(lace?.32:0))*(118-v*37)*shadow : 37+9*sin(v*5)+6*sin(u*27)
  return sheet ? [c,c*.93,c*.82] : [c*.78,c,c]
}

function endGrain(u,v) {
  const x=u-.5,y=v-.474,a=Math.atan2(y,x)
  const r=hypot(x,y)+.003*sin(45*y)+.009*cos(16*x)+.005*sin(53*x+23*y)
  const ring=.5+.5*sin(r*313+2*cos(r*57))
  const fracture=(r>.12 && abs(sin(a*3.5+.031*sin(r*47)))<.012/r)
  const c=fracture?68:237-45*(ring**6)-18*sin(y*781+x*9)-9*sin(r*449)
  return [c,c,c]
}

// Emit indexed faces in per-house material batches. The long texture axis follows the grain
// even on angled braces, eaves and the edges of each board. Bake cavity shading at the ends.
class Batch {
  constructor(material) {
    this.material=material
    this.position=[]; this.normal=[]; this.uv=[]; this.color=[]; this.indices=[]
    this.facing(0)
  }
  facing(index, offset=0) {
    this.c=[1,0,-1,0][index]; this.s=[0,1,0,-1][index]; this.off=offset
  }
  face(col,a,b,c,d,light0=1,light1=1,uv) {
    const x=sub(b,a), y=sub(d||c,a), n=unit(cross(x,y))
    const start=this.position.length/3, {s,c:q,off}=this
    const count=d ? 4 : 3, points=[a,b,c,d]
    for (let i=0;i<count;i++) {
      const p=points[i], z=p[2]+off
      const k=(i<2 ? light0 : light1)*(this.ao ? this.ao(p[0],p[1]) : 1)
      this.position.push(p[0]*q+z*s, p[1], z*q-p[0]*s)
      this.normal.push(n[0]*q+n[2]*s,n[1],n[2]*q-n[0]*s)
      this.color.push(col[0]*k,col[1]*k,col[2]*k)
    }
    if (uv && uv.length===6) this.uv.push(...uv)
    else if (this.material.map) {
      let [u,v,w,h,flip] = uv || [a[0]+a[1]*.713,a[1]+a[2]*.611,hypot(...x),hypot(...y),null]
      if (flip ?? w>h) {
        this.uv.push(u,v, u,v+w, u+h,v+w)
        if (d) this.uv.push(u+h,v)
      } else {
        this.uv.push(u,v, u+w,v, u+w,v+h)
        if (d) this.uv.push(u,v+h)
      }
    }
    this.indices.push(start,start+1,start+2)
    if (d) this.indices.push(start+2,start+3,start)
  }
  box(color,x,y,z,w,h,depth,roll=0) {
    const c=cos(roll), s=sin(roll), u=w*.5, v=h*.5, t=depth*.5
    const p = (i,j,k) => [x+c*i*u-s*j*v, y+s*i*u+c*j*v, z+k*t]
    const a=p(-1,-1,1), b=p(1,-1,1), e=p(1,1,1), d=p(-1,1,1)
    const f=p(-1,-1,-1), g=p(1,-1,-1), m=p(1,1,-1), l=p(-1,1,-1)
    this.face(color,a,b,e,d)
    this.face(color,g,f,l,m)
    this.face(color,b,g,m,e)
    this.face(color,f,a,d,l)
    this.face(color,d,e,m,l)
    this.face(color,f,g,b,a,.63,.79)
  }
  pole(col,a,b,r,n=8,rEnd=r) {
    const v=unit(sub(b,a)), X=unit(cross(v,abs(v[1])>.9 ? [1,0,0] : [0,1,0])), Y=cross(v,X)
    const rim = i => plus(scale(X,cos(i*TAU/n)),scale(Y,sin(i*TAU/n)))
    let p=plus(a,scale(X,r)), q=plus(b,scale(X,rEnd))
    for(let i=1;i<=n;i++) {
      const t=rim(i), m=plus(a,scale(t,r)), l=plus(b,scale(t,rEnd))
      this.face(col,p,m,l,q)
      this.face(col,b,q,l)
      this.face(col,a,m,p)
      p=m; q=l
    }
  }
  pebble(color,x,y,z,w,h,d,rand) {
    const pt = i => [x+ico[i]*w,y+ico[i+1]*h,z+ico[i+2]*d]
    for(let i=0;i<ico.length;i+=9) this.face(scale(color,rand(.83,1.1)),pt(i),pt(i+3),pt(i+6))
  }
  flush(root,cast) {
    if (!this.indices.length) return
    const geo=new THREE.BufferGeometry()
    for (const name of ['position','normal','color','uv']) {
      if (this[name].length) geo.setAttribute(name,new THREE.Float32BufferAttribute(this[name],name==='uv'?2:3))
    }
    geo.setIndex(this.indices)
    const object=new THREE.Mesh(geo,this.material)
    object.castShadow=cast; object.receiveShadow=true
    root.add(object)
  }
}

export function buildChalets({scene}) {
  const loader=new THREE.TextureLoader()
  const grain=loader.load('./textures/chalet-wood.webp')
  const normalMap=loader.load('./textures/chalet-wood-normal.webp')
  for(const t of [grain,normalMap]) { t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=6 }
  grain.colorSpace=THREE.SRGBColorSpace
  const paint=limewash()
  const standard = opts => new THREE.MeshStandardMaterial({vertexColors:true,...opts})
  const materials=[
    standard({map:grain,normalMap,normalScale:new THREE.Vector2(.54,.54),roughness:.84}),
    standard({map:paint,bumpMap:paint,bumpScale:.006,roughness:.96}),
    standard({roughness:.73}),
    new THREE.MeshPhysicalMaterial({map:surfaceMap(curtains),vertexColors:true,roughness:.082,ior:2.12,clearcoat:.22,clearcoatRoughness:.12}),
    standard({side:THREE.DoubleSide,roughness:.88}),
    standard({map:surfaceMap(endGrain),roughness:.94})
  ]
  houses.forEach((h,i) => buildHouse(h,i,scene,materials))
}

function buildHouse(h,id,scene,materials) {
  const {w,d,barn,detail}=h, hero=detail===2
  const rand=randomSeries(230984+id*2011)
  const group=new THREE.Group()
  group.name = barn ? 'Heustall' : 'Chalet'
  group.position.set(h.x,h.y,h.z); group.rotation.y=h.angle
  const batches=materials.map(m=>new Batch(m))
  const [beam,stone,metal,glass,plants,cut]=batches
  const facing=(side,off=0) => batches.forEach(b=>b.facing(side,off))
  const floor=barn ? .25 : hero ? 2.46 : rand(2.25,2.74)
  const eave=barn ? rand(3.6,4.03) : floor+(hero?2.98:rand(2.69,3.02))
  const pitch=hero ? .54 : barn ? rand(.38,.56) : rand(.45,.71)
  const ridge=eave+pitch*w/2
  const siding=barn ? scale(grey,rand(.74,1.29)) : hero ? wood : scale(wood,rand(.65,1.35))
  const porch=!hero && id%4===2
  const shutter=hero ? [1.14,.72,.49] : (id%2 || porch) ? [.19,.65,.41] : [.94,.52,.31]
  const roofColor=hero ? [1.23,.99,.89] : barn ? grey : id%3 ? [1.47,.87,.68] : [1.09,.94,.87]
  const edge=barn?.6:1.26, front=barn?.78:porch?1.17:1.94, rear=barn?.64:1.05
  const zFront=d/2+front, zBack=-d/2-rear
  const angle=Math.atan(pitch), ca=cos(angle)
  const vary = (col,spread=.22) => scale(col,rand(1-spread,1+spread))

  // The broad shingle roof is supported by rafters, a ridge beam and exposed purlins.
  // Give each shake its own lip, stagger, grain and darker recessed upper edge.
  function roof() {
    const half=w/2+edge, length=zFront-zBack, center=(zFront+zBack)/2
    const rows=Math.ceil(half/(hero?.202:.274)), step=half/rows
    for(const side of sides) {
      beam.box(soot,side*half/2,ridge-pitch*half/2-.102,center,half/ca,.197,length,-side*angle)
      if (detail) {
        for(let row=0;row<rows;row++) {
          const lo=step*row, hi=lo+step
          const y=ridge-lo*pitch
          const rowColor=vary(roofColor,.119)
          let z=zBack
          while(z<zFront-.001) {
            const z2=detail===2 ? min(zFront,z+rand(.155,.277)) : zFront
            const wobble=rand(-.009,.009), reach=rand(.009,.037)
            const x=side*(hi+reach), l=y+.032+wobble, low=y-(step+reach)*pitch+.055+wobble
            const z0=side===1 ? z2 : z, z1=side===1 ? z : z2
            const near=[x,low,z0], far=[x,low+rand(-.006,.006),z1]
            const streak=.96+.114*sin(z*1.85+.21*sin(row))+.069*sin(z*16.11)
            const col=scale(vary(rowColor,.34),streak)
            beam.face(col,[side*lo,l,z0],near,far,[side*lo,l,z1],.84,1.04,[rand(),rand(),(step+reach)/ca,z2-z,true])
            beam.face(col,[x,low-.037,z0],[x,low-.037,z1],far,near,.62,.94)
            if(hero) {
              beam.face(col,[side*lo,l,z0],[x,low-.044,z0],near,null,.39,.63)
              beam.face(col,[side*lo,l,z1],far,[x,low-.044,z1],null,.61,.43)
            }
            z=z2
          }
        }
      } else {
        beam.box(roofColor,side*half/2,ridge-pitch*half/2,center,half/ca,.048,length,-side*angle)
      }
      for (const z of [zFront,zBack]) {
        const sz=Math.sign(z)
        beam.box(vary(siding),side*half/2,ridge-pitch*half/2-.169,z+sz*.022,half/ca+.06,.245,.125,-side*angle)
        if (detail) {
          beam.box(old,side*half/2,ridge-pitch*half/2+.005,z+sz*.063,half/ca+.095,.083,.084,-side*angle)
          beam.box(oak,side*half/2,ridge-pitch*half/2-.234,z+sz*.094,half/ca,.035,.025,-side*angle)
        }
      }
      for(let j=1;j<=3;j++) {
        const x=side*j*(half-.32)/3
        beam.box(oak,x,ridge-pitch*abs(x)-.32,center,.2,.24,length+.133)
        if(detail) beam.box(old,x,ridge-pitch*abs(x)-.305,zFront+.069,.18,.205,.012)
      }
      if(hero) {
        const count=Math.floor(length/.92)
        for(let i=1;i<=count;i++) {
          const z=zBack+i*length/(count+1)
          beam.box(vary(oak),side*half/2,ridge-pitch*half/2-.26,z,half/ca,.14,.119,-side*angle)
        }
        // Traditionally, rows of stones are laid on battens to hold down windward shakes.
        for (const t of [.38,.82]) {
          const x=side*half*t, y=ridge-pitch*half*t+.10
          for(let z=zBack+.19;z<zFront-.5;z+=4.75) {
            const r=min(z+4.34,zFront-.19)
            beam.pole(vary(grey),[x,y,z],[x,y,r],.058,7)
            for(let j=z+.56;j<r-.1;j+=rand(1.08,1.69)) {
              stone.pebble(vary(mortar,.43),x-side*.132,y+.099,j,rand(.17,.31),rand(.11,.18),rand(.17,.29),rand)
            }
          }
        }
      }
      if(!barn && detail) {
        const x=side*(half+.065), y=ridge-pitch*half-.072, z=d/2-.64
        metal.pole(tin,[x,y,zBack],[x,y,zFront],.082,10)
        metal.box(tin,x,y+.055,center,.172,.036,length)
        const inner=(w/2+.225)*side
        const elbows=[[x,y,z],[x,y-.23,z],[inner,y-.72,z],[inner,.255,z],[inner+side*.26,.142,z]]
        for (let i=1;i<elbows.length;i++) metal.pole(tin,elbows[i-1],elbows[i],.056,10)
        for(let y=.36;y<eave-.72;y+=1.12) metal.pole(iron,[inner,y,z],[inner,y+.046,z],.068,9)
      }
    }
    beam.box(oak,0,ridge-.334,center,.26,.32,length+.23)
    beam.box(grey,0,ridge+.052,center,.217,.111,length+.17)
    if(!barn) {
      const x=w*(hero?.125:rand(-.22,.22)), z=hero?-.93:rand(-.72,.72), top=ridge+rand(.59,1.04)
      stone.box(scale(lime,.74),x,top-1.5,z,.661,3,.614)
      if(hero) {
        const perimeter=[[-.331,.308],[.331,.308],[.331,-.308],[-.331,-.308]]
        const age=randomSeries(132)
        for(let j=0;j<4;j++) {
          const [a,b]=perimeter[j], [c,r]=perimeter[(j+1)%4]
          const point=(t,y)=>[x+a+(c-a)*t,top-y,z+b+(r-b)*t]
          for(let i=0;i<23;i++) {
            const t=i/23, v=t+1/23
            const k=age(.35,.66)-.14*cos(6.28*t), m=age(.79,.91)
            stone.face(lime,point(t,.56),point(v,.56),point(v,0),point(t,0),m,k,[t*.45,.4,.45/23,.4,false])
            stone.face(lime,point(t,2.13),point(v,2.13),point(v,.56),point(t,.56),.26,m,[t*.45,-.62,.45/23,1.02,false])
          }
        }
      }
      metal.box(tin,x,ridge-abs(x)*pitch+.105,z,.781,.295,.762,-Math.sign(x)*angle)
      stone.box(mortar,x,top,z,.785,.103,.735)
      metal.box(iron,x,top+.156,z,.35,.27,.28)
      for(const sx of sides) for(const sz of sides) stone.box(mortar,x+sx*.245,top+.17,z+sz*.226,.086,.26,.086)
      metal.box(tin,x,top+.325,z,.896,.098,.834)
    }
  }

  // Split the wall strips to vary dampness at their feet, at corner joints and in the
  // blue shade under the balcony. Each board has a slight bevel and a shifted grain.
  function walls(side) {
    const width=side%2?d:w, half=width/2, gable=side%2===0
    const top=x=>gable ? ridge-abs(x)*pitch : eave
    const edgeShade=(x,y) => {
      const h=top(x)-y
      return (1-.47*Math.exp(-max(0,h)/.88))*(1-.45*Math.exp(-max(0,half-abs(x))/.33))
    }
    // Approximate occlusion from the fittings in front of the wall. Leave this
    // on the siding alone, so the fittings still catch the light at their edges.
    if(hero) {
      const masks=[]
      for(const s of sides) {
        if(side!==1) masks.push([width*s*(side===0?.286:.267),1.339,1.179,.531,.164])
        masks.push([width*s*(side===0?.275:.277),floor+(side===0?1.52:1.419),side===0?1.66:1.207,.801,.19])
        if(side===0) masks.push([w*s*.104,eave+.73,.823,.563,.146])
      }
      if(side===0 || side===3) masks.push([0,1.252,.687,1.104,.176])
      if(side===1) masks.push([.035*d,.975,3.447,.981,.324])
      if(side===0) {
        masks.push([0,floor+1.086,.701,1.17,.21],[-w*.297,.482,1.137,.51,.265],[w*.297,.4,1.212,.393,.227])
      }
      stone.ao=beam.ao=(x,y)=>{
        let light=.985
        for (const [cx,cy,hw,hh,r] of masks) {
          const dx=max(0,abs(x-cx)-hw), dy=max(0,abs(y-cy)-hh)
          if (dx>r*3 || dy>r*3) continue
          light*=1-.62*Math.exp(-Math.sqrt(dx*dx+dy*dy)/r)
        }
        if(y<floor) {
          light*=1-.3*Math.exp(-max(0,y-.17)/.223)
          if(side===0) light*=.68+.27*Math.exp(-abs(y-1.15))
        }
        return light
      }
    }
    if(!barn) {
      const columns=hero ? Math.ceil(width/.206) : 1, dx=width/columns
      const bands=hero?16:detail?6:1, dy=(floor+.5)/bands
      const level=y => detail ? 1-.6*Math.exp(-max(0,y-.17)*5.5)-.79*Math.exp(-abs(floor-y)*2.14) : .71
      const col=side===0 ? scale(lime,.77) : lime
      for(let j=0;j<bands;j++) {
        const y=j*dy-.5, l=y+dy
        for(let i=0;i<columns;i++) {
          const x=-half+i*dx
          stone.face(col,[x,y,0],[x+dx,y,0],[x+dx,l,0],[x,l,0],level(y),level(l),[x*.37,y*.37,dx*.37,dy*.37,false])
        }
      }
      stone.ao=null
      stone.box(mortar,0,.017,0,width+.093,.46,.099)
      beam.box(soot,0,floor-.137,.028,width+.31,.217,.19)
    } else stone.box(mortar,0,-.05,0,width,.6,.13)
    if (!detail) {
      beam.face(siding,[-half,floor,0],[half,floor,0],[half,eave,0],[-half,eave,0],.95,.52,[0,0,width*.57,(eave-floor)*.72,!barn])
      if(gable) beam.face(scale(siding,.67),[-half,eave,0],[half,eave,0],[0,ridge,0])
      return
    }
    if (barn) {
      const count=Math.ceil(width/.239), step=width/count
      for(let i=0;i<count;i++) {
        const a=-half+step*i,b=a+step-.012, z=rand(.019,.08)
        const col=vary(siding,.38), v=rand()
        const band=(x1,x2,base,ta,tb,light0,light1) => {
          beam.face(col,[x1,base,z],[x2,base,z],[x2,tb,z],[x1,ta,z],light0,light1,[rand(),v,step*.92,(ta-base)*.52])
          beam.face(soot,[x2,base,z],[x2,base,z-.089],[x2,tb,z-.089],[x2,tb,z])
        }
        band(a,b,floor,1,1,.43,1)
        band(a,b,1,top(a),top(b),1,.44)
      }
      beam.box(soot,0,(floor+eave)/2,-.091,width,eave-floor,.162)
      if(gable) beam.face(soot,[-half,eave,0],[half,eave,0],[0,ridge,0])
      for(const x of [-half+.095,0,half-.095]) beam.box(vary(old),x,eave/2,.061,.171,eave,.151)
      beam.box(oak,0,eave-.4,.07,width+.15,.19,.19)
      return
    }
    const levels=Math.ceil((eave-floor)/.25), step=(eave-floor)/levels
    const n=levels+(gable?Math.ceil((ridge-eave)/step):0)
    for(let row=0;row<n;row++) {
      const y=floor+row*step, high=y+step
      const c=vary(siding,.31), reach=rand(.158,.267)
      // Cut each plank at its upper corner, below the roof plane.
      const span=min(half,(ridge-high-.028)/pitch), z=rand(.037,.064)
      if(span<=.037) break
      const u=rand(), v=rand()
      const slices=hero?Math.ceil(span*2/.236):5
      for(let i=0;i<slices;i++) {
        const left=-span+i*2*span/slices, right=left+2*span/slices, x=(left+right)*.5
        const k=edgeShade(x,y)*(.95+.07*sin(x*3.14+row*.131)+.055*sin(x*9))
        const a=[left,y+.013,z], b=[right,y+.013,z], r=[right,high-.018,z], l=[left,high-.018,z]
        beam.face(c,a,b,r,l,k*.74,k*1.06,[u,v+left*.49,(right-left)*.49,step*.97,true])
        beam.face(c,l,r,[right,high,z-.017],[left,high,z-.017],k*.88,k*.49)
        beam.face(c,[left,y,z-.017],[right,y,z-.017],b,a,k*.38,k*.56)
      }
      if(high<eave-.07) {
        for(const s of sides) beam.box(vary(siding),s*(half+reach/2-.015),y+step/2,-.058,reach,step-.014,.212)
      }
    }
    beam.ao=null
    // Sealed backing behind the checks and bevels in the plank courses.
    beam.face(soot,[-half,floor,0],[half,floor,0],[half,eave,0],[-half,eave,0])
    if(gable) {
      beam.face(soot,[-half,eave,0],[half,eave,0],[0,ridge,0])
      beam.box(oak,0,eave-.107,.081,width+.043,.16,.203)
      beam.box(wood,0,eave-.198,.122,width+.3,.043,.159)
      beam.box(soot,0,(eave+ridge)/2,.086,.192,ridge-eave,.19)
      if(hero && side===0) {
        // Hand-cut dentil moulding supporting the gable board.
        for(let i=-32;i<=32;i++) {
          const x=i*.147
          beam.box(vary(old),x,eave-.244,.146,.071,.071,.084,Math.PI/4)
        }
      }
    }
  }

  function windowAt(x,y,width,height,{painted=false,shutters=true,small=false}={}) {
    const fw=width/2, fh=height/2, z=painted?.04:.104
    const trim=painted ? rgb(0xd0c1a4) : rgb(0xbda27a)
    const columns=small?2:Math.max(2,Math.round(width/.436)), rows=small?2:3
    beam.box(soot,x,y,z,width+.197,height+.181,.121)
    if (!detail) {
      glass.box(rgb(0x192523),x,y,z+.066,width,height,.017)
      metal.box(trim,x,y,z+.081,.047,height,.025)
    } else {
      for(let c=0;c<columns;c++) for(let r=0;r<rows;r++) {
        const x1=x-fw+width*c/columns, x2=x-fw+width*(c+1)/columns
        const y1=y-fh+height*r/rows, y2=y-fh+height*(r+1)/rows, zz=z+.068
        const color=small ? [.94,1,.83] : [1.23,1.07,.94]
        glass.face(vary(color,.16),[x1,y1,zz],[x2,y1,zz+rand(-.006,.006)],[x2,y2,zz],[x1,y2,zz+rand(-.006,.006)],.94,.86,[c/columns,r/rows,1/columns,1/rows,false])
      }
      for(let j=0;j<=columns;j++) {
        const thick=j===0||j===columns||j===columns/2
        stone.box(trim,x-fw+width*j/columns,y,z+.087,thick?.052:.022,height+.062,thick?.048:.032)
      }
      for(let j=0;j<=rows;j++) {
        const thick=j===0||j===rows
        stone.box(trim,x,y-fh+height*j/rows,z+.083,width,thick?.051:.022,thick?.044:.032)
      }
      beam.box(vary(wood),x,y-fh-.054,z+.095,width+.277,.097,.232)
      beam.box(old,x,y+fh+.079,z+.07,width+.275,.098,.169)
    }
    if(!shutters) return
    const sw=min(fw,.542)
    for(const s of sides) {
      const x0=x+s*(fw+sw/2+.106), col=painted ? [.33,.70,.50] : shutter
      beam.box(vary(col),x0,y,z+.023,sw,height+.028,.086)
      if(detail) {
        for(const a of sides) {
          beam.box(vary(col),x0+a*(sw/2-.028),y,z+.071,.052,height+.033,.038)
          beam.box(vary(col),x0,y+a*(fh-.04),z+.072,sw,.088,.04)
          metal.box(iron,x0-s*sw*.14,y+a*(fh-.163),z+.102,sw*.665,.021,.026)
          metal.box(iron,x0-s*(sw/2+.014),y+a*(fh-.163),z+.09,.05,.092,.044)
        }
        if(hero) {
          const count=Math.floor((height-.21)/.081)
          for(let j=0;j<count;j++) {
            const bottom=y-fh+.102+j*(height-.21)/count
            const a=x0-sw/2+.049, b=x0+sw/2-.049
            beam.face(vary(col,.28),[a,bottom,z+.091],[b,bottom,z+.091],[b,bottom+.082,z+.069],[a,bottom+.082,z+.069],1,.48)
          }
        }
      }
    }
  }

  function doorAt(x,base,terrace=false) {
    const width=1.12, height=2.08, y=base+height*.5, z=terrace?.126:.067
    beam.box(soot,x,y,z,width+.164,height+.16,.167)
    for(const s of sides) beam.box(oak,x+s*(width/2+.033),y,z+.078,.112,height+.049,.144)
    beam.box(vary(old),x,y+height/2+.054,z+.099,width+.37,.147,.192)
    if(!detail) return
    for(let i=0;i<7;i++) {
      const w=(width-.069)/7
      beam.box(vary(wood,.35),x+(i-3)*w,y,z+.104,w-.005,height-.016,.063)
    }
    for(const t of [.12,.81,1.99]) beam.box(vary(oak),x,base+t,z+.155,width-.066,.083,.061)
    if (terrace) {
      glass.box([.78,.69,.54],x,y+.388,z+.145,.676,.871,.044)
      for(const i of [-1,0,1]) {
        beam.box(wood,x+.326*i,y+.402,z+.186,.047,.898,.042)
        beam.box(wood,x,y+.402+i*.425,z+.187,.695,.048,.057)
      }
    }
    metal.box(iron,x+.367,base+.956,z+.186,.095,.221,.028)
    metal.pole(rgb(0xb38346),[x+.25,base+.99,z+.224],[x+.387,base+.99,z+.224],.024,8)
    if(!terrace) {
      stone.box(mortar,x,base-.174,.348,width+.49,.323,.596)
      stone.box(mortar,x,base-.273,.696,width+.61,.215,.408)
      if(hero) {
        // Recessed panels, brass studs, strap hinges and the aged iron ring pull.
        for(const s of sides) for(const t of [.463,1.403]) {
          const u=x+s*.231, half=t<1?.225:.491
          beam.box(soot,u,base+t,z+.143,.421,half*2+.024,.018)
          beam.box(vary(wood),u,base+t,z+.159,.339,half*2-.059,.028)
          for(const a of sides) {
            beam.box(oak,u,base+t+a*half,z+.164,.427,.023,.036)
            beam.box(oak,u+a*.199,base+t,z+.164,.032,half*2,.036)
          }
        }
        const brass=rgb(0xb89257)
        for(const t of [.285,1.812]) {
          metal.box(iron,x-.428,base+t,z+.201,.269,.048,.029)
          metal.pole(iron,[x-.534,base+t-.077,z+.207],[x-.534,base+t+.077,z+.207],.023,7)
          for(let k=0;k<3;k++) metal.pebble(brass,x-.465+k*.068,base+t,z+.223,.012,.012,.009,rand)
        }
        const at=a=>[x+.069*cos(a),base+1.531+.069*sin(a),z+.211]
        for(let i=0;i<12;i++) metal.pole(brass,at(i*TAU/12),at((i+1)*TAU/12),.01,5)
        metal.pebble(brass,x,base+1.596,z+.193,.037,.037,.029,rand)
      }
    }
    if(hero) {
      // A small aged wall lantern under the eaves.
      const px=x-.931, py=base+1.706
      metal.box(iron,px,py+.16,z+.167,.053,.053,.338)
      metal.pole(tin,[px,py+.116,z+.263],[px,py+.241,z+.263],.158,6,.046)
      metal.pole(rgb(0xe2bb7c),[px,py-.116,z+.263],[px,py+.116,z+.263],.086,6,.116)
      metal.pole(tin,[px,py-.167,z+.263],[px,py-.116,z+.263],.093,6)
      for(const a of sides) for(const b of sides) metal.pole(tin,[px+a*.065,py-.116,z+.263+b*.065],[px+a*.081,py+.116,z+.263+b*.081],.008,4)
    }
  }

  function geraniums(x,y,z,width) {
    beam.box(grey,x,y,z,width,.201,.229)
    beam.box(vary(oak),x,y+.074,z,width+.047,.054,.273)
    metal.box(shade,x,y+.102,z,width-.079,.02,.168)
    for(const s of sides) metal.box(iron,x+s*width*.316,y-.046,z+.119,.039,.215,.026)
    const greens=[0x285426,0x4a7324,0x66792e,0x233d16,0x326523].map(rgb)
    const reds=[0xff2422,0xff3024,0xc60e1d,0xe90d21,0xef2931].map(rgb)
    // Leaves spiral down around the edge of the trough, with cupped umbels above them.
    for(let j=0;j<width*(hero?124:38);j++) {
      const t=rand(-1,1), a=rand(0,TAU), s=rand(.041,.094)
      const p=[x+t*width*.55,y+rand(.06,.265)-.14*t*t,z+rand(-.111,.202)]
      const c=vary(greens[j%5],.33)
      const rim=t=>plus(p,[s*cos(a+t),s*sin(a+t)*.79,.053*cos(t)+.017*sin(t*3)])
      const center=plus(p,[0,0,.026])
      const n=hero ? 8 : 4
      for(let k=0;k<n;k++) plants.face(c,center,rim(k*TAU/n),rim((k+1)*TAU/n),null,.58,1.12)
    }
    const count=Math.ceil(width*(hero?26:16))
    for(let j=0;j<count;j++) {
      const t=rand(-1,1), center=[x+width*t*.527,y+rand(.199,.343)-t*t*.174,z+rand(-.091,.195)]
      const r=rand(.039,.081), color=vary(reds[j%5],.36)
      if(hero) {
        const base=[center[0]+rand(-.044,.044),y+.091,z]
        plants.face(greens[3],base,plus(base,[.009,0,0]),center)
      }
      plants.pebble(scale(color,.57),...center,r*.81,r*.74,r*.81,rand)
      if(hero) {
        for(let n=0;n<16;n++) {
          const a=rand(0,TAU), elev=rand(-.75,1.35)
          const p=plus(center,scale([cos(a)*cos(elev),sin(elev),sin(a)*cos(elev)],r*.89))
          const u=scale([-sin(a),0,cos(a)],r*.421), v=scale([-cos(a)*sin(elev),cos(elev),-sin(a)*sin(elev)],r*.398)
          const rim=angle=>plus(p,plus(scale(u,cos(angle)),scale(v,sin(angle))))
          for(let k=0;k<5;k++) plants.face(vary(color,.34),p,rim(k*TAU/5),rim((k+1)*TAU/5),null,.68,1.1)
        }
      }
    }
  }

  function balcony() {
    const span=w/2-.305, reach=1.42
    const depth=detail?reach:.8
    beam.box(oak,0,floor-.103,depth/2,2*span+.25,.171,depth+.154)
    beam.box(old,0,floor+.894,depth,2*span+.21,.093,.153)
    beam.box(soot,0,floor+.077,depth,2*span,.12,.09)
    for(const s of sides) beam.box(old,s*span,floor+.894,depth/2,.14,.093,depth)
    if(!detail) {
      for(let i=-17;i<=17;i++) beam.box(old,i*span/17,floor+.389,depth,.21,.88,.049)
      return
    }
    const count=Math.round(span/.387)
    for(let i=-count;i<=count;i++) {
      beam.box(vary(oak),i*span/count,floor-.206,reach/2,.112,.166,reach+.163)
    }
    function railing(x,z,dx,dz) {
      const length=hypot(dx,dz), ux=dx/length, uz=dz/length, n=Math.floor(length/.169), spacing=length/n
      const profile=hero ? [[-.125,.41],[-.06,.48],[.183,.47],[.262,.34],[.38,.463],[.493,.22],[.589,.461],[.76,.39],[.837,.452],[.89,.455]] : [[-.125,.44],[.38,.46],[.49,.21],[.63,.42],[.89,.45]]
      for(let i=0;i<n;i++) {
        const t=spacing*(i+.5), f=rand(.003,.023), col=vary(old,.46)
        const point=(j,s,d) => {
          const a=t+s*spacing*profile[j][1], p=f+d
          return [x+ux*a-uz*p,floor+profile[j][0],z+uz*a+ux*p]
        }
        const u=rand(),v=rand()
        for(let j=1;j<profile.length;j++) {
          const a=point(j-1,-1,.036), b=point(j-1,1,.036), c=point(j,1,.036), d=point(j,-1,.036)
          beam.face(col,a,b,c,d,j===1?.46:.98,j===profile.length-1?.46:1,[u,v+a[1],spacing*.91,d[1]-a[1],false])
          beam.face(col,b,point(j-1,1,-.017),point(j,1,-.017),c,.76,.7)
          beam.face(col,point(j-1,-1,-.017),a,d,point(j,-1,-.017),.41,.52)
          if(hero) beam.face(oak,point(j-1,1,-.017),point(j-1,-1,-.017),point(j,-1,-.017),point(j,1,-.017))
        }
        if(hero && i%2===0) metal.pebble(iron,...point(2,0,.04),.009,.009,.006,rand)
      }
    }
    railing(-span,reach,span*2,0)
    railing(span,reach,0,-reach); railing(-span,0,0,reach)
    for(const s of sides) for(const x of [s*(span-.047),s*(span*.314)]) {
      const high=ridge-abs(x)*pitch-.24
      beam.box(vary(oak),x,high/2,reach-.116,.156,high,.169)
      beam.box(vary(old),x,floor+.932,reach-.116,.204,.064,.215)
      stone.box(mortar,x,.08,reach-.116,.275,.53,.293)
      const a=abs(x)>span*.5?-s:s
      beam.box(vary(oak),x+a*.343,floor-.527,reach-.116,.96,.127,.139,a*.725)
      beam.box(vary(oak),x+a*.371,high-.564,reach-.116,1.066,.117,.149,a*.756)
      beam.box(vary(oak),x+a*.377,high-.176,reach-.116,1.04,.173,.162)
      beam.box(vary(old),x+a*.377,high-.104,reach-.116,1.19,.073,.198)
      beam.box(vary(oak),x,high-.239,reach-.116,.232,.167,.225)
    }
    for(const s of sides) {
      geraniums(s*span*.763,floor+.816,reach+.173,1.427)
      geraniums(s*span*.296,floor+.816,reach+.173,1.241)
    }
    if(hero) {
      geraniums(0,floor+.816,reach+.173,.93)
      // A worn seat under the balcony, between the stone plinths.
      const x=.626*span
      for(const s of sides) beam.box(old,x+s*.931,.185,.43,.119,.49,.422)
      beam.box(grey,x,.45,.41,2.345,.092,.439)
      beam.box(old,x,.755,.225,2.345,.24,.068)
      for(const s of sides) beam.box(oak,x+s*.928,.615,.257,.082,.492,.09)
      woodpile(-.626*span,2.154,.876)
      flowerpot(.972,.514)
      flowerpot(4.563,.344)
      for(const s of sides) {
        // Iron straps carry the flower boxes over the handrail.
        for(const cx of [s*span*.763,s*span*.296]) for(const d of sides) {
          metal.box(iron,cx+d*.376,floor+.944,reach+.115,.04,.027,.37)
          metal.box(iron,cx+d*.376,floor+.858,reach-.048,.04,.166,.031)
        }
      }
    }
  }

  function flowerpot(x,z) {
    const clay=rgb(0xc36b42), leaves=[0x526d23,0x334d19,0x65822e].map(rgb)
    stone.pole(clay,[x,-.036,z],[x,.287,z],.123,13,.197)
    stone.pole(scale(clay,.91),[x,.269,z],[x,.323,z],.215,13,.218)
    metal.pole(shade,[x,.32,z],[x,.328,z],.183,12)
    for(let j=0;j<34;j++) {
      const a=j*2.399, h=rand(.366,.717), r=rand(.066,.24)
      const start=[x,.324,z], tip=[x+cos(a)*r,h,z+sin(a)*r]
      const leaf=leaves[j%3]
      const right=[sin(a)*.055,.032,-cos(a)*.055]
      const mid=plus(plus(scale(start,.46),scale(tip,.54)),[0,.043,0])
      plants.face(leaf,start,plus(mid,right),tip,sub(mid,right),.42,.93)
      if(j%2!==0) continue
      const core=plus(tip,[0,.053,0])
      plants.face(leaf,tip,plus(tip,[.008,0,.002]),core)
      plants.pebble(rgb(0xefbb33),...core,.012,.009,.011,rand)
      for(let k=0;k<9;k++) {
        const b=k*TAU/9, f=cos(b), g=sin(b)
        const c=plus(core,[.021*f,.004,.021*g])
        const u=[.011*g,.014,-.011*f]
        plants.face(rgb(0xfff4db),core,sub(c,u),plus(core,[.039*f,.016,.039*g]),plus(c,u),.51,1.1)
      }
    }
  }

  // A lean-to porch and simple flower sills distinguish the lower village dwelling.
  function porchRoof() {
    const eaves=floor+.032
    beam.box(soot,0,eaves-.08,.565,3.064,.129,1.134)
    for(let j=0;j<6;j++) {
      const z=j*.198, y=eaves+.371-z*.302
      beam.face(vary(roofColor),[-1.57,y-.04,z+.225],[1.57,y-.04,z+.225],[1.57,y,z],[-1.57,y,z],1,.73)
      beam.box(vary(old),0,y-.07,z+.221,3.134,.071,.035)
    }
    for(const s of sides) {
      const x=s*1.321
      beam.box(vary(oak),x,eaves*.5,.952,.144,eaves,.144)
      beam.box(vary(siding),x-s*.271,eaves-.4,.952,.776,.095,.1,-s*.778)
      beam.pole(oak,[x,eaves+.303,0],[x,eaves-.052,1.21],.089,5)
      stone.box(mortar,x,.078,.952,.222,.413,.235)
    }
  }

  // Each log has a slightly different split polygon, an end-grain core and a bark rind.
  function woodpile(x,width,height,z=0) {
    const rows=Math.ceil(height/.152), dy=(height-.087)/rows
    beam.box(soot,x,height/2,z+.104,width,height,.175)
    beam.box(soot,x,.106,z+.31,width,.13,.547)
    for(const s of sides) beam.box(old,x+s*(width/2+.064),height/2,z+.472,.149,height+.18,.142,s*.014)
    for(let j=0;j<rows;j++) {
      const y=.154+(j+.5)*dy, k=.92-.29*(j/rows), end=x+width/2
      let u=x-width/2
      while(end-u>.057) {
        const size=min(end-u,rand(.086,.183)), reach=rand(.483,.616), n=hero?7:5
        const middle=[u+.5*size,y+rand(-.019,.019),z+reach], a0=rand(0,TAU)
        const heart=scale(rgb(0xe8b887),rand(.6,1.52)*k)
        const center=[rand(.39,.64),rand(.39,.64)], grain=rand(.37,.62)
        const bark=vary(oak,.27), rings=[]
        for(let i=0;i<n;i++) {
          const a=a0+TAU*i/n, r=rand(.448,.603)
          const dx=cos(a)*r*size, v=sin(a)*r*dy
          rings.push([plus(middle,[dx,v,0]),plus(middle,[dx*.911,v*.911,.005]),[middle[0]+dx,middle[1]+v,z+.133],[center[0]+cos(a)*r*grain,center[1]+sin(a)*r*grain]])
        }
        for(let i=0;i<n;i++) {
          const [a,b,c,uv]=rings[i], [q,r,s,uv2]=rings[(i+1)%n]
          cut.face(vary(heart,.112),middle,b,r,null,i===0?.61:.98,.91,[...center,...uv,...uv2])
          beam.face(bark,a,q,r,b)
          beam.face(bark,c,s,q,a,.27,.74)
        }
        u+=size
      }
    }
    for(let i=0;i<3;i++) beam.box(vary(old),x+rand(-.05,.05),height+.139,z+.166+i*.195,width+.354,.073,.19)
    if(hero && height>1) {
      for(let i=0;i<3;i++) {
        const u=x+width/2+.403+i*.129
        beam.box(vary(wood),u,1.072,z+.295,.093,2.184,.093,.172-i*.034)
      }
    }
  }

  function hayloft() {
    const width=min(w*.45,3.55), height=eave-.56
    beam.box(soot,0,height/2,.144,width+.312,height,.17)
    const count=detail?18:4
    for(let i=0;i<count;i++) {
      const col=scale(siding,rand(.48,.91))
      beam.box(col,(i-count*.5+.5)*width/count,height/2,.226,width/count-.012,height-.112,.097)
    }
    for (const s of sides) {
      const x=s*width*.25
      for(const j of [.283,height-.323]) {
        beam.box(oak,x,j,.277,width*.495,.161,.089)
        metal.box(iron,x*1.75,j,.322,width*.142,.044,.044)
      }
      const dx=width*.5-.14, dy=height-.617
      beam.box(old,x,height/2,.266,hypot(dx,dy),.119,.093,-s*Math.atan2(dy,dx))
      beam.box(old,s*(width/2+.106),height/2,.178,.16,height,.192)
    }
    beam.box(oak,0,height+.038,.17,width+.605,.221,.291)
    if(detail) {
      for(const i of [-1,0,1]) metal.box(shade,i*.346,eave+.236,.091,.156,.576,.036)
      metal.box(iron,0,1.227,.355,.365,.084,.045)
      metal.pole(tin,[.076,1.169,.399],[.076,1.26,.399],.034,7)
      for(const i of [-1,1]) {
        const x=i*(w/2+width/2)*.5
        beam.box(soot,x,1.971,.129,1.33,.86,.045)
        for(const j of [-2,-1,0,1,2]) beam.box(vary(siding),x+.254*j,1.974,.163,.153,.879,.084)
      }
      for(let j=0;j<7;j++) beam.box(vary(old),-w*.362,.11+j*.123,.34,rand(1.34,2.17),.11,.467,rand(-.006,.006))
      const x=w*.328
      if(id%3) {
        // A wooden hay rake and a fork resting against the barn.
        beam.pole(grey,[x,-.065,.414],[x+.492,1.942,.164],.024,7)
        beam.box(old,x+.492,1.889,.165,.711,.059,.073,-.241)
        for(let k=-5;k<=5;k++) {
          const u=x+.492+k*.061, y=1.887-k*.015
          beam.pole(old,[u,y,.171],[u+.019,y-.049,.312],.011,5,.008)
        }
        beam.pole(old,[x+.499,.208,.525],[x-.202,1.689,.169],.024,7)
        metal.box(iron,x+.499,.226,.522,.264,.035,.04,.341)
        for(let k=-1;k<=1;k++) metal.pole(tin,[x+.499+.119*k,.226+k*.042,.522],[x+.589+.114*k,-.01,.573],.009,5)
      }
    }
  }

  roof()
  for(let side=0;side<4;side++) {
    facing(side,(side%2?w:d)/2)
    walls(side)
    if(barn) {
      if(side===0) hayloft()
      if(side===1&&detail) woodpile(-.073*d,3.719,1.21,.062)
      continue
    }
    const width=side%2?d:w
    if(side===0) {
      doorAt(0,.184)
      if(porch) {
        windowAt(0,floor+1.491,.776,1.157,{shutters:false})
        if(detail) porchRoof()
      } else {
        doorAt(0,floor,true)
        balcony()
      }
      for(const s of sides) {
        windowAt(s*w*.286,1.339,1.154,.847,{painted:true,small:true})
        windowAt(s*w*.275,floor+1.523,min(2.049,.206*w),1.401)
        if(porch&&detail) geraniums(s*w*.275,floor+.716,.407,1.706)
        if(detail) windowAt(s*.104*w,eave+.732,.721,.987,{small:true})
      }
    } else {
      for(const s of sides) {
        windowAt(s*width*.277,floor+1.419,1.167,1.268)
        if(side!==1 && detail) windowAt(s*width*.267,1.336,1.207,.972,{painted:true,small:true})
      }
      if(side===1&&detail) woodpile(.035*d,hero?6.837:min(d*.49,5.17),hero?1.971:1.697)
      if(side===3 && detail) doorAt(0,.18)
    }
  }
  for(const b of batches) b.flush(group,!!detail && b!==glass)
  scene.add(group)
}
