import * as THREE from 'three';
import {TAU,clamp,random as randomSource} from './shared.js';

const V = THREE.Vector3;

// Bark is wrapped along a transported frame on each limb. Longitudinal plates,
// horizontal lenticels and islands of pale lichen have different relief.
function cherryBark(low) {
  const size = low ? 512 : 1024, rng = randomSource(5772);
  const lattice = Float32Array.from({length: 512*512}, () => rng());
  function noise(u,v,n,m) {
    const x=u*n,y=v*m, xi=Math.floor(x), yi=Math.floor(y);
    const x0=xi&(n-1), x1=(xi+1)&(n-1), y0=(yi&(m-1))*512, y1=((yi+1)&(m-1))*512;
    let f=x-xi, g=y-yi;
    f*=f*(3-2*f); g*=g*(3-2*g);
    return (lattice[y0+x0]*(1-f)+lattice[y0+x1]*f)*(1-g)
         + (lattice[y1+x0]*(1-f)+lattice[y1+x1]*f)*g;
  }
  const albedo = new Uint8Array(size*size*4), elevation = new Float32Array(size*size);
  for (let j=0,k=0;j<size;j++) for (let i=0;i<size;i++,k++) {
    const u=i/size,v=j/size, grain=rng(-1,1), broad=noise(u,v,8,8);
    const x=u+.036*noise(u,v,8,4)+.011*noise(u,v,32,16)+.003*noise(u,v,128,64)+grain*.00065;
    const y=v+.06*broad+.008*noise(u,v,16,32);
    const block=noise(x,y,64,16), fissure=noise(x,y,128,32);
    const fiber=noise(x,y,256,64), pore=noise(x,y,512,256);
    const vein=noise(x,y,32,256), fleck=noise(u,v,256,256);
    const scale = clamp((vein-.76)*8)*clamp((.72-fissure)*5);
    const crack = clamp((.39-fissure*.69-block*.31)*7) + clamp((.22-fiber)*6)*.46;
    const moss = clamp((.52*noise(u,v,8,8)+.25*noise(x,y,32,32)+.19*fleck+.04*grain-.59)*10);
    const lichen = clamp((.46*noise(x,y,32,64)+.21*noise(u,v,128,128)+.23*fleck+.09*grain-.622)*24);
    const rock = 29+block*23+fiber*10+pore*19+grain*14+scale*35-crack*24;
    const green = moss*(.45+fleck*.62);
    const tone=rock*(1-.48*green)+lichen*(58+fleck*47);
    albedo[k*4]   = Math.max(4,tone*1.10+green*23+7);
    albedo[k*4+1] = Math.max(4,tone*.94 +green*38+4+lichen*13);
    albedo[k*4+2] = Math.max(4,tone*.87 +green*10+2+lichen*5);
    albedo[k*4+3] = 255;
    elevation[k]=block*1.5+fiber*.43+pore*.17+scale*.32-crack*.57+lichen*.22+.10*grain;
  }
  const normals = new Uint8Array(size*size*4);
  for (let j=0,k=0;j<size;j++) for (let i=0;i<size;i++,k++) {
    const x=(elevation[j*size+((i-1)&(size-1))]-elevation[j*size+((i+1)&(size-1))])*1.5;
    const y=(elevation[((j-1)&(size-1))*size+i]-elevation[((j+1)&(size-1))*size+i])*1.5;
    const s=127/Math.hypot(x,y,1);
    normals[4*k]=128+x*s; normals[4*k+1]=128+y*s; normals[4*k+2]=128+s; normals[4*k+3]=255;
  }
  function data(pixels,srgb) {
    const t=new THREE.DataTexture(pixels,size,size);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.generateMipmaps=true;
    if (srgb) t.colorSpace=THREE.SRGBColorSpace;
    t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
    t.anisotropy=4; t.needsUpdate=true;
    return t;
  }
  return new THREE.MeshStandardMaterial({
    map:data(albedo,true),normalMap:data(normals,false),roughness:.93,vertexColors:true
  });
}

// Grow a little flowering spur in each atlas cell. Each flower has its own
// inclination, five cleft petals, rose-coloured throat and a ring of stamens.
function floweringSprays(low) {
  const R=randomSource(123456), side=low?256:512;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side*4;
  const ctx=canvas.getContext('2d');
  function line(x0,y0,x1,y1,width,color) {
    ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1);
    ctx.lineWidth=width; ctx.strokeStyle=color; ctx.stroke();
  }
  const petal = new Path2D('M-0.04 0 C-0.38 -0.25 -0.66 -0.91 -0.09 -1 L0 -0.87 L0.1 -1 C0.66 -0.91 0.41 -0.31 0.04 0Z');
  const leaf = new Path2D('M0 0 Q-0.35 -0.55 0 -1 Q0.43 -0.50 0 0');
  function flower(x,y,r) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(R(0,TAU));
    ctx.scale(r,r*R(.42,1.06));
    const hue=R(338,358),l=R(82,97), sat=R(46,88);
    for(let i=0;i<5;i++) {
      ctx.rotate(TAU/5+R(-.07,.07));
      ctx.fillStyle='hsl('+hue+','+sat+'%,'+(l+R(-4,6))+'%)';
      ctx.fill(petal);
    }
    ctx.beginPath();ctx.arc(0,0,.275,0,TAU);
    ctx.fillStyle='rgba(200,74,104,.56)';ctx.fill();
    for(let i=0;i<6;i++) {
      const t=i*1.0472, a=R(.14,.34);
      ctx.beginPath();ctx.arc(Math.cos(t)*a,Math.sin(t)*a,.049,0,TAU);
      ctx.fillStyle=i%2?'#fbd581':'#fff2d7';ctx.fill();
    }
    ctx.restore();
  }
  for(let n=0;n<16;n++){
    ctx.setTransform(side/512,0,0,side/512,n%4*side,Math.floor(n/4)*side);
    const count=n<4?5:n<8?9:n<12?13:17;
    const blooms=[], ax=R(-55,55);
    let bx=256, by=510;
    for(let j=0;j<count;j++) {
      const f=(j+.5)/count, y=460-355*f, x=256+ax*f+Math.sin(6*f)*16;
      line(bx,by,x,y,5.1-3*f,'#593b33'); bx=x; by=y;
      const dx=x+(j%2?1:-1)*R(42,128)*(1.18-f*.55),dy=y-R(20,72);
      line(x,y,dx,dy,2.55,'#764e43');
      for(let b=0;b<R(2,5);b++) {
        const px=dx+R(-47,47),py=dy+R(-37,35);
        const x1=Math.max(58,Math.min(454,px)), y1=Math.max(67,Math.min(450,py));
        line(dx,dy,x1,y1,1.85,'#a3555b');
        if(R()<.17){
          ctx.save();ctx.translate(x1,y1);ctx.rotate(R(-2.4,2.4));
          ctx.scale(R(24,49),R(26,54));ctx.fillStyle=R()<.54?'#99953f':'#876036';
          ctx.fill(leaf);ctx.restore();
        }
        for(let k=0;k<R(1.2,3.45);k++){
          const px=x1+R(-20,20),py=y1+R(-24,24);
          line(x1,y1,px,py,1.68,'#a74056');
          if(R()<.14) {
            ctx.beginPath();ctx.ellipse(px,py,6,10,R(0,TAU),0,TAU);
            ctx.fillStyle='#d36c88';ctx.fill();
          }
          else blooms.push([px,py,R(13,22)*(n<4?1.28:1)]);
        }
      }
    }
    blooms.forEach(p=>flower(...p));
  }
  const atlas=new THREE.CanvasTexture(canvas);
  atlas.colorSpace=THREE.SRGBColorSpace;
  atlas.anisotropy=low?1:2;
  return atlas;
}

function breathe(material,time,petals=false) {
  material.onBeforeCompile = shader => {
    shader.uniforms.sakuraClock=time;
    shader.vertexShader = 'uniform float sakuraClock;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      float h = smoothstep(0.65, 6.8, position.y);
      float wave = 1.07*sakuraClock + position.z*.71 + position.x*.53;
      float breeze = h*(.034*sin(wave) + .011*sin(wave*1.73 + position.y*.83));
      transformed.x += breeze;
      transformed.z += .46*breeze;
      transformed.y += h*.017*cos(wave*1.26);
      ${petals?`
        float flutter=.006*sin(sakuraClock*2.75 + dot(position, vec3(2.3,4.55,.86)));
        transformed += vec3(1.,.66,.3)*flutter;`:''}`);
    if(petals) {
      // Diffuse transmission from both faces with an extra forward-scattering
      // lobe. The built-in lights chunk still applies the actual shadow mask.
      const diffuse=THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
        /float dotNL = [^;]+;/,`
        float backlight = pow(max(0.0, -dot(geometryViewDir, directLight.direction)), 9.);
        float dotNL = .32 + .45*abs(dot(geometryNormal,directLight.direction)) + .42*backlight;`);
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <lights_lambert_pars_fragment>',diffuse)
        .replace('#include <opaque_fragment>',`
          outgoingLight += diffuseColor.rgb * vec3(.255,.19,.194);
          #include <opaque_fragment>`);
    }
  };
  material.customProgramCacheKey=()=>petals?'sakura-blossom':'sakura-wood';
}

// One indexed mesh each for wood and blossom per tree keeps crowns cullable.
class Batch {
  p=[]; n=[]; uv=[]; rgb=[]; idx=[];
  push(p,n,u,v,r,g,b){
    this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z);
    this.uv.push(u,v);this.rgb.push(r,g,b);
  }
  finish(scene,material,name){
    const geo=new THREE.BufferGeometry();
    for(const [id,array,size] of [['position',this.p,3],['normal',this.n,3],['uv',this.uv,2],['color',this.rgb,3]])
      geo.setAttribute(id,new THREE.Float32BufferAttribute(array,size));
    geo.setIndex(this.idx);
    const mesh=new THREE.Mesh(geo,material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  }
}

// In each tree's local coordinates positive X grows over the canal.
const leftPositions=[[-5.61,-.08],[-5.76,-8.4],[-6,-16.4],[-5.79,-23.5],[-6.16,-30.3],
  [-5.83,-37.1],[-6,-44.7],[-5.94,-50.7],[-6,-57.2],[-5.83,-63],[-5.82,8],[-6.17,15.4],[-5.74,19.9],[-6.1,26.7],[-5.76,33]];
const rightPositions=[[3.55,-1.56],[3.34,-8.9],[3.2,-17.4],[3.53,-24.5],[3.28,-31],
  [3.45,-36.6],[3.12,-45.7],[3.5,-52.5],[3.14,-58.5],[3.45,-64],[3.45,5.7],[3.22,12],[3.12,19.3],[3.55,27.5],[3.3,34]];
export const cherryPositions=[...leftPositions,...rightPositions];

export function buildSakura({scene,time,sun=new V(.015,.32,-1).normalize(),quality}) {
  const low=quality==='low', bark=cherryBark(low);
  const petals = new THREE.MeshLambertMaterial({
    map:floweringSprays(low), vertexColors:true, side:THREE.DoubleSide, alphaTest:.32
  });
  breathe(bark,time);breathe(petals,time,true);
  for(let i=0;i<cherryPositions.length;i++) {
    const [x,z]=cherryPositions[i];
    grow(scene,x,z,i%leftPositions.length===0,low,bark,petals,1337+i*1031,sun);
  }
}

function grow(scene,x0,z0,hero,low,bark,petals,seed,sun) {
  const wood=new Batch(), silk=new Batch();
  const R=randomSource(seed), W=randomSource(seed*7), F=randomSource(seed*47);
  const inward=x0<0?1:-1, far=z0 < -45 || z0 > 26;
  const thin=low||far, up=new V(0,1,0);
  const radius=hero?(x0<0?.251:.296):R(.243,.348), height=hero?2.86:R(2.47,3.51);
  const tilt=hero?(x0<0?.29:.16):R(-.23,.62), skew=hero?.15:R(-.74,.79);
  const world=(x,y,z)=>new V(x0+inward*x,y,z0+z);
  const knot=(p,r)=>{p.r=r;return p};
  function at(nodes,f) {
    const s=clamp(f)*(nodes.length-1), i=Math.min(nodes.length-2,Math.floor(s));
    return knot(nodes[i].clone().lerp(nodes[i+1],s-i),THREE.MathUtils.lerp(nodes[i].r,nodes[i+1].r,s-i));
  }

  // Tapered, fluted, non-circular sections. Transport the frame at each
  // tangent change so the ridges and texture continue around curved forks.
  function limb(nodes,sides,subdiv=1) {
    const points=[];
    if(subdiv>1){
      const curve=new THREE.CatmullRomCurve3(nodes,false,'catmullrom',.48);
      const count=(nodes.length-1)*subdiv;
      for(let i=0;i<=count;i++) {
        const f=i/count, p=curve.getPoint(f);
        points.push(knot(p,at(nodes,f).r));
      }
    }else points.push(...nodes);
    const axis=new V(),u=new V(),v=new V(),p=new V(),n=new V();
    const offsetU=W(), offsetV=W(), phase=W(0,TAU), age=points[0].r;
    let len=0;
    for(let i=0;i<points.length;i++){
      const a=points[i], last=points[Math.max(0,i-1)], next=points[Math.min(points.length-1,i+1)];
      len+=last.distanceTo(a);
      axis.subVectors(next,last).normalize();
      if(!i) u.set(0,0,1);
      if(Math.abs(u.dot(axis))>.999) u.set(1,0,0);
      u.addScaledVector(axis,-u.dot(axis)).normalize();
      v.crossVectors(axis,u);
      const offset=wood.p.length/3;
      const swell=1+.048*Math.sin(len*13+phase)+.027*Math.sin(len*7.6-phase);
      const width=a.r*swell, dv=offsetV+len*.692;
      const grad=THREE.MathUtils.clamp((last.r-next.r)/(last.distanceTo(next)+.001),-.4,.43);
      for(let j=0;j<=sides;j++) {
        const phi=j*TAU/sides;
        const grooves=1+.082*Math.sin(5*phi+phase+len*.9)+.064*Math.sin(3*phi+len*2.6)
                        +.033*Math.cos(11*phi-len*3.7+phase);
        n.copy(u).multiplyScalar(Math.cos(phi)).addScaledVector(v,Math.sin(phi));
        p.copy(a).addScaledVector(n,width*grooves);
        n.addScaledVector(axis,grad).normalize();
        const shade=(.80+.19*Math.cos(phi*3-len*.8+phase)+.10*Math.sin(len*4+phase))*(.5+.5*clamp(p.y*1.9));
        const moss=clamp((.8-p.y)*1.24+.26*Math.sin(phi*3+phase));
        wood.push(p,n,offsetU+j/sides*Math.min(1,age*5.3+.08),dv,
          shade*(1-moss*.24),shade*(1+moss*.21),shade*(1-moss*.36));
        if(i>0 && j<sides) {
          const b=offset+j, a=b-sides-1;
          wood.idx.push(a,a+1,b,a+1,b+1,b);
        }
      }
    }
  }
  const bendX=hero?0:W(-.235,.235), bendZ=hero?0:W(-.18,.18);
  const trunk=[[-.04,-.058,0,1.64],[0,.025,.01,1.42],[.03,.11,.03,1.17],
    [-.03,.25,0,1.04],[-.054,.43,-.04,.96],[-.01,.59,-.02,.91],
    [.058,.73,.014,.95],[0,.89,.06,.79],[-.03,1,0,.68]]
    .map(([dx,f,dz,r])=>knot(world(dx+tilt*f+bendX*Math.sin(f*4),height*f,dz+skew*f+bendZ*Math.sin(f*5)),r*radius));
  limb(trunk,thin?12:24,thin?1:3);
  for(let k=0;k<(far?4:9);k++) {
    const angle=k*TAU/9+W(-.29,.29), extent=W(.58,1.13)*(x0>0?.80:1);
    const root=[[.11,W(.22,.71),.2],[.28,.21,.16],[.48,.095,.12],[.69,.038,.065],[1,-.053,.024]];
    limb(root.map(([a,y,r])=>knot(world(Math.sin(angle+a*.28)*a*extent,y,Math.cos(angle+a*.28)*a*extent),r)),thin?5:8);
  }
  // Occluded knots with bark rolled around long-healed pruning cuts.
  for(let k=0;k<(thin?2:7);k++){
    const p=trunk[3+k%5],d=new V(W(-1,1),W(-.3,.4),W(-1,1)).normalize();
    const along=(a,r)=>knot(p.clone().addScaledVector(d,p.r*a),p.r*r);
    limb([along(.65,.41),along(1.02,.34),along(1.17,.19),along(1.19,.001)],thin?5:9);
  }

  // Each flowering spray has a true three-dimensional growth axis and a
  // random roll. Neighbouring sprays overlap at the spur, tapering to buds.
  const gaps=randomSource(seed*379);
  function spray(a,dir,scale,density,light) {
    const origin=new V().copy(a);
    const axis=dir.clone().normalize();
    const transverse=new V().crossVectors(axis,new V(F(-1,1),F(-1,1),F(-1,1))).normalize();
    const length=scale*F(.82,1.17), width=length*F(.76,1.12);
    const id=Math.min(15,Math.floor(4*clamp(density))*4+Math.floor(F(0,4)));
    const u=(id%4)/4, v=.75-Math.floor(id/4)/4;
    const start=silk.p.length/3;
    const tint=F(-.126,.09), brightness=light*F(.66,1.27);
    // Keep a break in the crown on the sunward side of the first arch.
    const depth=(a.z-8)/sun.z;
    if(depth>1){
      const gap=Math.hypot(a.x+2.52-depth*sun.x, a.y-1.57-depth*sun.y);
      if(gap<.60+depth*.101 && gaps()>.04+.7*clamp(gap/(.60+depth*.101))**2) return;
    }
    const left=origin.clone().addScaledVector(transverse,-width*.5);
    const normal=new V().copy(axis).addScaledVector(up,.32).normalize();
    for(let j=0;j<4;j++){
      const side=j%2, top=j>1?1:0;
      const p=left.clone().addScaledVector(transverse,side*width).addScaledVector(axis,top*length);
      const n=normal.clone().addScaledVector(transverse,(side*2-1)*.6).normalize();
      const l=brightness*(top?1.13:.71);
      silk.push(p,n,u+.25*side,v+.25*top,l,l*(.95+tint),l*(.99+tint*.67));
    }
    silk.idx.push(start,start+1,start+2,start+2,start+1,start+3);
  }

  function twig(a,direction,reach,light,rich) {
    const b=knot(a.clone(),R(.009,.019)), axis=direction.clone().normalize();
    const stem=[b];
    let p=b;
    for(let k=0;k<3;k++){
      const f=(k+1)/3;
      const d=axis.clone().add(new V(R(-.25,.25),R(-.25,.25)-f*.28,R(-.25,.25)));
      p=knot(p.clone().addScaledVector(d,reach/3),.013-.010*f);
      p.y=Math.max(p.y,p.x>-.15&&p.x<3.46?1.38:2.36);
      stem.push(p);
    }
    if(!far) limb(stem,3);
    const n=far?4:low?5:Math.round(4+rich*3.3);
    const bloomScale=(far?.68:low?.566:.431)*R(.85,1.23);
    for(let k=0;k<n;k++){
      const f=k===n-1?1:R(.02,.99);
      const start=at(stem,f);
      const dir=new V(F(-1,1),F(-.96,1),F(-1,1)).addScaledVector(axis,.70);
      if(start.y<2.6 && (start.x < -2.16|| start.x>4.12)) dir.y=Math.abs(dir.y);
      spray(start,dir,bloomScale,F(.08,.86)*(.48+.72*rich)+(far?.20:0),light);
    }
  }
  function shoots(nodes,rich,drape) {
    const count=(far?4:6)+Math.floor(R(0,3));
    const base=R(0,1);
    for(let k=0;k<count;k++){
      const f=.19+.78*(k+R(.1,.9))/count;
      const p=at(nodes,f);
      const axis=at(nodes,f+.03).sub(at(nodes,f-.03)).normalize();
      const side=new V().crossVectors(axis,up).normalize().multiplyScalar(k%2?1:-1);
      const dir=axis.clone().multiplyScalar(R(.27,1)).addScaledVector(side,R(.34,1.22));
      dir.y+=drape ? R(-.89,.11):R(-.44,.96);
      dir.normalize();
      const length=R(1.08,2.08)*(1.17-f*.36);
      if(p.y<3.8&&!drape) dir.y=Math.max(dir.y,(2.66-p.y)/length+.06);
      if(drape){
        dir.y=Math.max(dir.y,(1.52+.25*Math.sin(k)-p.y)/length);
        dir.x*=.69;
      }
      const secondary=[knot(p,Math.min(.068,p.r*.57+.006))];
      const parts=thin?4:6, arch=R(.09,.44);
      for(let j=1;j<=parts;j++){
        const t=j/parts;
        const tip=p.clone().addScaledVector(dir,length*t)
          .add(new V(R(-.09,.09),R(-.10,.095)+Math.sin(t*Math.PI)*arch,R(-.08,.08)));
        secondary.push(knot(tip,secondary[0].r*(1-t)*.93+.004));
      }
      limb(secondary,thin?3:5);
      const depth=R(.75,1), c=far?3:low?4:R(3.4,6.1);
      for(let j=0;j<c;j++){
        const h=clamp(.17+.86*(j+R(.36,1))/c), atNode=at(secondary,h);
        const newDir=dir.clone().multiplyScalar(R(.22,.93)).add(new V(R(-.93,.93),R(-.87,.76),R(-.93,.93)));
        if(drape){
          newDir.y-=.54;
          if(atNode.x>2.72&&newDir.x>.25) newDir.x*=-.49;
        }
        if(!drape&&atNode.y<3.12)newDir.y=Math.max(newDir.y,.19);
        if(drape&&atNode.y<1.88)newDir.y*=.28;
        twig(atNode,newDir,R(.32,.96),depth*(.85+h*.24),rich);
      }
      if(!thin) {
        // A few short spur flowers sit directly on older wood.
        for(let j=0;j<3;j++) spray(at(secondary,F(0,1)),new V(F(-1,1),F(-1,1),F(-1,1)),F(.25,.45),F(0,.6),.89);
      }
    }
    for(let j=0;j<10;j++){
      const p=at(nodes,F(.08,.97));
      const d=new V(F(-1,1),F(-.4,1),F(-1,1)).normalize();
      spray(p.addScaledVector(d,p.r*.84),d,F(.22,.46),base*.68,.86);
    }
  }

  function arm(index,thickness,coordinates,rich=.82,drape=false) {
    const start=trunk[index], radius=thickness*(hero?.699:.847);
    const nodes=[knot(start.clone(),radius)];
    coordinates.forEach(([x,y,z],i)=>{
      const t=(i+1)/coordinates.length;
      nodes.push(knot(world(x,y,z),.011+(radius-.011)*Math.pow(1-t,1.11)));
    });
    limb(nodes,thin?6:(radius>.135?12:8),thin?1:2);
    shoots(nodes,rich,drape);
  }

  if(hero&&x0<0){
    // A pair of wide, low old boughs frame the sun beyond the lantern.
    arm(6,.211,[[.56,2.51,.01],[1.07,2.98,-.09],[1.54,3.33,.1],[2.17,3.51,.07],[2.75,3.47,-.13],[3.42,3.28,-.44],[4.37,3.21,-.84],[5.53,2.82,-1.25]],.40);
    arm(7,.217,[[.73,3,.29],[1.39,3.74,.12],[2.14,4.15,-.1],[2.81,4.82,-.21],[3.76,5.08,-.3],[4.62,5.28,-.47],[5.63,5.17,-.87],[6.41,5.3,-.76]],.85);
    arm(6,.19,[[-.44,2.64,.14],[-1.04,3.27,.29],[-1.66,3.43,.48],[-2.43,4.13,.84],[-3.46,4.52,1.12],[-4.36,5,1.44]]);
    arm(8,.205,[[.33,3.42,.49],[.17,4.27,.85],[.3,5.03,1.17],[1.14,5.84,1.55],[1.76,6.53,1.81],[2.88,6.94,1.96]]);
    arm(7,.148,[[.25,3.29,-.67],[.56,3.76,-1.62],[.92,4.03,-2.3],[1.74,4.91,-3.1],[2.37,5.1,-3.93],[2.85,4.87,-4.86]]);
    arm(7,.14,[[.42,3.32,1.05],[.92,3.89,1.75],[1.48,4.02,2.3],[1.91,4.49,3.13],[2.69,4.58,3.97],[3.21,4.56,4.33]]);
    arm(8,.16,[[-.6,3.68,-.31],[-1.41,4.58,-1.24],[-2.38,5.17,-1.92],[-3.32,5.84,-2.63],[-3.82,5.95,-3.69]]);
    arm(8,.135,[[.97,3.88,-.08],[1.83,5.21,-.43],[2.91,6.55,-.85],[3.93,7.54,-.92],[5.24,7.43,-1.13]]);
  }else if(hero){
    arm(6,.187,[[.46,2.37,.13],[1.14,2.74,.05],[1.92,2.78,-.12],[2.46,3.04,-.39],[3.48,3.16,-.65],[4.29,3,-.83],[5.41,3.18,-1.47],[6.12,3.07,-1.65]],.54);
    arm(7,.20,[[.58,3.21,.23],[1.63,3.85,.44],[1.94,4.4,.19],[2.62,4.66,.03],[3.24,5.12,-.28],[4.42,5.51,-.76],[5.28,5.38,-1.13],[6.32,5.53,-1.3]]);
    arm(7,.182,[[-.36,3.23,.26],[-.63,4.03,.18],[-1.36,4.46,.77],[-2.01,5.2,.87],[-3.27,5.72,1.42],[-4.24,6.59,1.69]]);
    arm(8,.211,[[.02,3.59,-.17],[.19,4.47,-.46],[.83,5.25,-.37],[1.46,6.34,-.52],[2.53,6.7,-.83],[3.28,7.26,-1.45]]);
    arm(7,.145,[[-.1,3.33,-.82],[-.6,4.21,-1.83],[-.89,4.34,-2.56],[-1.22,4.68,-3.5],[-1.59,4.52,-4.34]]);
    arm(7,.16,[[.57,3.4,.98],[.74,3.83,1.63],[1.37,4.68,2.23],[1.98,5.56,3.14],[2.96,5.73,4.26],[3.98,5.74,4.75]]);
    arm(6,.09,[[.64,2.67,.78],[.69,2.97,1.13],[.96,2.93,1.59],[1.19,2.54,1.95],[1.64,2.12,2.22],[1.81,1.79,2.28]],.95,true);
    arm(8,.162,[[.54,3.63,-.67],[1.16,3.93,-1.83],[1.48,4.37,-2.58],[1.91,4.36,-3.58],[2.42,4.14,-4.43]]);
  }else{
    const count=far?6:8;
    const radialPhase=R(-.21,.21);
    for(let j=0;j<count;j++){
      const theta=radialPhase+TAU*j/count+R(-.21,.21);
      const start=j===0?6:(j%2?7:8);
      const length=(Math.cos(theta)>.35?R(5.15,6.59):R(3.58,4.93));
      const arc=R(.35,.84), end=height+(j===0?R(.78,1.97):R(1.68,4.51));
      const bend=R(-.32,.32), nodes=[];
      for(let k=1;k<=7;k++) {
        const t=k/7, a=theta+bend*t, r=length*t*(.86+.14*t);
        nodes.push([tilt+Math.cos(a)*r+R(-.18,.18),
          THREE.MathUtils.lerp(trunk[start].y,end,t)+Math.sin(t*Math.PI)*arc+R(-.14,.14),
          skew+Math.sin(a)*r+R(-.19,.19)]);
      }
      arm(start,radius*R(.41,.62),nodes,R(.47,1));
    }
  }
  // Older cherry trees also bloom on short epicormic shoots against the bark.
  for(let j=0;j<(hero?13:4);j++){
    const anchor=at(trunk,F(.66,.98));
    const d=new V(F(-1,1),F(-.18,.6),F(-1,1)).normalize();
    anchor.addScaledVector(d,anchor.r*.87);
    for(let k=0;k<3;k++) {
      const axis=d.clone().add(new V(F(-.6,.6),F(-.5,.6),F(-.6,.6)));
      spray(anchor,axis,F(.14,.31),F(.02,.42),.85);
    }
  }
  wood.finish(scene,bark,'Somei Yoshino • trunk and boughs');
  silk.finish(scene,petals,'Somei Yoshino • flowering spurs');
}
