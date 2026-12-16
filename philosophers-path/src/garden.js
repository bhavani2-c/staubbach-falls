import * as T from 'three';
import {add,random,TAU,Batch,gap,clamp} from './shared.js';
import {cherryPositions} from './sakura.js';
const V=T.Vector3,C=T.Color;
const plants=[
 [-5.66,1.50,.77,1.24,2],[-5.79,2.96,.76,1.03,1],[-6.38,4,.67,.89,0],[-5.40,4.65,.43,.48,0],
 [-5.42,-3.03,.72,1.21,0],[-5.63,-4.39,.84,1.12,2],[-6.13,-5.3,1.13,1.57,0],[-5.57,-6.34,.60,.80,1],
 [-5.87,-10.03,.84,1.32,0],[-5.72,-12.81,.52,.77,1],[-5.76,-13.21,.64,.94,0],
 [3.77,-.06,.63,.61,0],[3.13,.64,.51,.47,2],[3.47,-4.14,.94,.94,2],
 [3.19,-5.52,.83,1.21,1],[3.75,-6.72,1.02,1.31,0],[3.17,-7.28,.6,.76,0],
 [3.30,-10.02,.51,.64,1],[3.68,-13.97,.8,1.23,1],[3.12,-15.01,.76,.85,0],[3.76,2.14,.50,.65,0]
];
function makePlants(){
 const r=random(57351);
 for(let side of [-1,1]){
  for(let z=-63;z<33;z+=r(.62,1.83)){
    if((z>-15.95&&z<5.34)||gap(z)<2.12||r()<.23)continue;
    const x=side===1?r(3.1,3.65):r(-6.28,-5.58);
    if(cherryPositions.some(([u,v])=>Math.hypot(u-x,v-z)<.87))continue;
    const radius=r(.38,.97);
    plants.push([x,z,radius,radius*r(.85,1.85),r.pick([0,0,0,1,2,3])]);
  }
  for(let z=-62;z<33;z+=r(1.9,5.46)){
   const x=side===1?r(7.53,8.32):r(-9.04,-8.25);
   const radius=r(1.19,1.67);
   plants.push([x,z,radius,r(3.7,6.4),r.pick([0,0,1,1])]);
  }
 }
 for(let z of [-66.2,36.2])for(let k=-5;k<6;k++)
   plants.push([k*1.16,z,r(1.35,2.24),r(1.61,3.08),r.pick([0,0,1])]);
}
makePlants();

function atlas(){
 const r=random(3369),size=384,c=document.createElement('canvas');
 c.width=c.height=size*4;
 const p=c.getContext('2d');
 const leaf=new Path2D('M0 0 C-.3-.22-.26-.79 0-1 C.35-.81.28-.24 0 0Z');
 const halfLeaf=new Path2D('M0 0 C-.3-.22-.26-.79 0-1 Z');
 for(let cell=0;cell<16;cell++){
   p.save();p.translate((cell%4+.5)*size,(Math.floor(cell/4)+.5)*size);
   const k=cell>>2, flowers=[];
   for(let j=0;j<r(7,13);j++){
     const a=j*2.399+r(-.44,.44), length=r(66,146);
     const dx=Math.cos(a)*length,dy=Math.sin(a)*length;
     p.strokeStyle='#7d5a30';p.lineWidth=r(2,3);
     p.beginPath();p.moveTo(0,14);p.quadraticCurveTo(dx*.68,dy*.3,dx,dy);p.stroke();
     for(let t=0;t<8;t++){
       const f=.15+.85*t/7;
       p.save();p.translate(f*dx,14*(1-f)+dy*f*.82);
       p.rotate(a+1.57+r(-.38,.38)+(t%2?1:-1)*r(.32,1.1));
       let len=r(34,62)*(k===1?.88:1);
       p.scale(len*r(.76,1.57),len);
       const hue=k===0?r(73,109):k===1?r(59,88):k===3?r(51,83):r(80,110);
       const l=r(21,44)*(.68+.36*f);
       p.fillStyle='hsl('+hue+',44%,'+l+'%)';p.fill(leaf);
       p.fillStyle='hsl('+(hue-5)+',43%,'+(l*r(1.08,1.44))+'%)';p.fill(halfLeaf);
       p.lineWidth=.016;p.strokeStyle='#e9f9a252';p.beginPath();p.moveTo(.002,0);p.lineTo(.01,-.99);p.stroke();
       if(r()<.29){
        p.strokeStyle='#fffad793';p.lineWidth=.023;p.beginPath();p.moveTo(-.16,-.43);p.quadraticCurveTo(-.182,-.56,-.12,-.74);p.stroke();
       }
       p.restore();
     }
     if(k===2&&r()<.57||k===3&&r()<.26)flowers.push([dx*.97,dy*.91]);
   }
   for(let [x,y] of flowers){
     p.save();p.translate(x,y);p.rotate(r(0,TAU));p.scale(1,r(.48,1));let radius=r(16,28);
     for(let l=0;l<6;l++){
       p.fillStyle=k===2?r.pick(['#ffc5de','#f6a8b7','#fff1e7','#e87da9']):r.pick(['#b02c43','#ba3045','#e52c45']);
       p.rotate(TAU/6);p.beginPath();p.ellipse(0,radius*.57,radius*.42,radius*.58,0,0,TAU);p.fill();
     }
     p.fillStyle='#efc063';p.beginPath();p.arc(0,0,radius*.26,0,TAU);p.fill();
     p.restore();
   }
   p.restore();
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;return tex;
}
function wind(m,time,leaves){
 m.onBeforeCompile=s=>{
    s.uniforms.gardenTime=time;
    s.vertexShader='uniform float gardenTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float a=gardenTime*.934+position.z*.934+position.x;
      float gust=.61*sin(a)+.39*sin(a*2.03+.34*position.y);
      transformed.x+=gust*${leaves?'.026*min(1.,max(0.,position.y))':'.014*uv.y'};
      transformed.z+=sin(a*2.5+position.x*7.)*${leaves?'.009':'.009*uv.y'};
    `);
    const transmission=T.ShaderChunk.lights_lambert_pars_fragment.replace(/float dotNL = [^;]+;/,
      'float dotNL = .10+.86*max(0., dot(geometryNormal,directLight.direction))+.29*max(0.,-dot(geometryNormal,directLight.direction));');
    s.fragmentShader=s.fragmentShader.replace('#include <lights_lambert_pars_fragment>',transmission);
 };
 m.customProgramCacheKey=()=>leaves?'azalea':'grasses';
 return m;
}
// Cluster azaleas in overlapping lobes. The occlusion varies with height
// and distance to the crown, independently of each leaf spray's angle.
const lowBlossoms=(quality,z)=>quality==='low'||z< -43||z>23;
function shrubs({scene,time,quality},r){
 const mat=wind(new T.MeshLambertMaterial({map:atlas(),vertexColors:true,side:T.DoubleSide,alphaTest:.32}),time,true);
 const batches=Array.from({length:5},()=>new Batch());
 const stems=new Batch(),heads=new Batch(),buds=random(19);
 for(let [x,z,rad,h,type] of plants){
   const tall=h>2.15,b=batches[clamp(Math.floor((z+65)/20),0,4)];
   const ring=Math.floor((tall?126:104)*Math.pow(rad,1.34)*(quality==='low'?.58:1));
   const lobes=tall?5:r.pick([3,4,4,5]);
   for(let i=0;i<lobes;i++){
    const a=i*2.39;
    const cx=x+(i?.52*rad*Math.cos(a):0),cz=z+(i?.62*rad*Math.sin(a):0);
    const cy=h*(i?r(.39,.64):.71);
    const radius=rad*r(.49,.72);
    if(!tall) {
      const base=stems.length,c=new C(0x775035);
      for(let j=0;j<4;j++){
       const t=j*1.571,dx=Math.sin(t),dz=Math.cos(t);
       stems.v(x+dx*.031,-.03,z+dz*.031,0,0,c,.37);
       stems.v(cx+dx*.009,cy,cz+dz*.009,0,0,c,.81);
       const v=base+j*2,w=base+(j+1)%4*2;
       stems.idx.push(v,w,v+1,w,v+1,w+1);
      }
    }
    const n=Math.max(14,ring*(i?.58:1.24));
    for(let j=0;j<n;j++){
      const phi=TAU*r(),u=r(-.87,1),s=Math.sqrt(1-u*u),D=r(.55,1.11);
      const nx=s*Math.cos(phi),nz=s*Math.sin(phi);
      const X=cx+nx*radius*D,Y=cy+u*h*.324*D,Z=cz+nz*radius*D;
      if(Y<.02||(!tall&&x>0&&(X<2.29||X>4.20))) continue;
      const roll=r(0,TAU),tilt=r(-1.3,1.3);
      const w=(tall?r(.35,.81):r(.19,.43))*(quality==='low'?1.23:1)*Math.pow(rad,.29);
      if(tall && Math.abs(z)<35 && z>-64 && Math.abs(X)<(x<0?7.93:7.22) && Y<3.22)continue;
      const axis=new V(Math.cos(roll),0,Math.sin(roll)),side=new V(-Math.sin(roll)*Math.sin(tilt),Math.cos(tilt),Math.cos(roll)*Math.sin(tilt));
      const normal=new V(nx,.65+.83*u,nz).normalize();
      const tint=new C(r.pick([0xffeab6,0xffe9cf,0xf3fbee,0xeff2c1]));
      const ao=(.136+1.01*clamp(Y/h+.23*(D-.5)))*r(.50,1.36);
      if(!tall&&!lowBlossoms(quality,z)&&type>1&&D>.86&&u>-.12&&buds()<.44)
        azalea(heads,buds,new V(X,Y,Z),normal,type);
      const base=b.length,tx=Math.floor(r(0,4))*.25,ty=.75-.25*(type===2&&r()<.38?0:type);
      for(let k=0;k<4;k++){
       let du=k%2,dv=k>>1;
       const p=new V(X,Y,Z).addScaledVector(axis,w*(du-.5)).addScaledVector(side,w*(dv-.5));
       b.v(p.x,p.y,p.z,tx+du*.25,ty+dv*.25,tint,ao*(dv?.99:.58));
       b.normals.push(normal.x,normal.y,normal.z);
      }
      b.idx.push(base,base+1,base+2,base+2,base+1,base+3);
    }
   }
 }
 for(let b of batches)add(scene,b.geom(),mat);
 if(heads.length)add(scene,heads.geom(),wind(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x470e1e}),time,true),false);
 add(scene,stems.geom(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
}
function groundCover({scene,time,quality},r){
 const b=new Batch();
 const tints=[0x758233,0x727e26,0x4f662a,0x889444,0x7c7f21,0x919644,0xa29946];
 function tuft(x,y,z,scale,wide=false){
   const c=new C(r.pick(tints)).multiplyScalar(r(.57,1.25));
   let n=wide?14:r(5,10);
   for(let i=0;i<n;i++){
     const h=r(.36,1.2)*scale,a=r(0,TAU),curve=r(.25,.95);
     const xx=x+Math.cos(a)*scale*.14,zz=z+Math.sin(a)*scale*.14;
     const w=r(.016,.038)*scale*(wide?1.36:1);
     let len=h*(1-curve*.5);
     for(let j=0;j<=2;j++){
       const f=j*.5,t=f*f*h*curve,dx=Math.cos(a),dz=Math.sin(a),w1=w*(j===2?.04:1);
       const u=b.length;
       for(let s of [-1,1]){
         b.v(xx+dx*t+s*dz*w1,y+len*Math.sin(f*1.82),zz+dz*t-s*dx*w1,0,f,c,[.23,.84,1.28][j]);
       }
       if(j)b.idx.push(u-2,u-1,u,u,u-1,u+1);
     }
   }
 }
 const low=quality==='low';
 for(let i=0;i<(low?1050:2570);i++){
   let z=r(-49,26),x=r.pick([r(-5.39,-4.69),r(2.38,4.3),r(2.4,3.3),r(-2.637,-2.41),r(6.31,6.61)]);
   if(gap(z)<1.26)continue;
   const f=clamp((Math.abs(x)-2.53)*1.36);
   const wide=f>.25&&r()<.19;
   tuft(x,-.031,z,r(.035,.102)+f*(wide?r(.13,.34):r(.0,.125)),wide);
 }
 for(let i=0;i<(low?350:810);i++){
   const z=r(-56,28),s=r.pick([-1,1]),y=r(-1.01,-.042);
   tuft((2.14+.18*y)*s,y,z,r(.055,.156));
 }
 add(scene,b.geom(),wind(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),time,false),false).layers.set(1);
}
// A layered, serrated skyline beyond each end of the tree-lined path.
function hills({scene,noise},r){
 const hills=new Batch();
 for(let end of [-1,1])for(let k=0;k<4;k++){
  const z=(end===1?43:-70)+end*k*16;
  const n=550;
  for(let i=0;i<=n;i++){
   const x=(i-n/2)*.41;
   const ht=5.3+k*5.5+Math.sin(x*.114+k*5.48)*3.6+Math.cos(x*.3+z)*1.33+Math.sin(x*.83)*.46+2.1*Math.cos(x*.041-z)+r(-.37,.34);
   const c=new C([0x4a5a29,0x515d38,0x465841,0x596454][k]);
   const j=hills.length;
   hills.v(x,-6,z,x*.015,0,c,.27);
   hills.v(x,ht,z,x*.015,(ht+6)*.015,c,r(.58,1.1));
   if(i)hills.idx.push(j-2,j-1,j,j,j-1,j+1);
  }
 }
 const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 m.onBeforeCompile=s=>{
   s.uniforms.forestNoise={value:noise};
   s.vertexShader='varying vec2 uvHill;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n uvHill=uv;');
   s.fragmentShader='uniform sampler2D forestNoise; varying vec2 uvHill;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     diffuseColor.rgb*=.4+texture2D(forestNoise,uvHill*.21).r*.57+texture2D(forestNoise,uvHill).r*.52+texture2D(forestNoise,uvHill*.065).b*.27;
   `);
 };
 add(scene,hills.geom(),m,false,false);
}
export function buildGarden(ctx){
 shrubs(ctx,random(2918));
 groundCover(ctx,random(641));
 hills(ctx,random(1061));
}
// A small ground-space occlusion atlas supplies contact under large shrubs,
// buttress roots, posts and gates even when they fall outside the screen.
export function soilOcclusion(){
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=2000;
 const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,320,2000);
 function blob(x,z,r,strength){
   let u=160+20*x,v=1300+z*20;
   let f=g.createRadialGradient(u,v,0,u,v,20*r);
   f.addColorStop(0,'rgba(0,0,0,'+strength+')');
   f.addColorStop(.38,'rgba(0,0,0,'+strength*.55+')');
   f.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=f;g.fillRect(u-20*r,v-20*r,r*40,r*40);
 }
 for(let [x,z,r,h] of plants)if(h<3)blob(x,z,1.39*r+.22,.94);
 for(let [x,z] of cherryPositions)blob(x,z,1.23,.96);
 for(let z=-65;z<35;z+=.26){
   blob(-4.94,z,.56,.287);blob(-7.38,z,.91,.42);blob(6.76,z,.76,.48);
 }
 blob(-5.44,-1.78,.74,.93);
 const t=new T.CanvasTexture(canvas);t.flipY=false;return t;
}


// Close flower heads have two offset whorls of cupped petals and a small
// pollen-filled throat. Place them on the tips of the outermost leaf sprays.
function azalea(b,r,origin,normal,kind){
 const cherry=kind===2;
 const pitch=new V(r(-.3,.3),.38,r(-.3,.3));
 const d=normal.clone().add(pitch).normalize();
 const x=new V().crossVectors(new V(0,1,0),d).normalize();
 const y=new V().crossVectors(d,x);
 const size=r(.027,.055)*(cherry?.89:1.04);
 const base=origin.clone().addScaledVector(d,.028);
 const tint=new C(cherry?r.pick([0xff86ae,0xfda0c8,0xffc7e2,0xffb2d4,0xf882ac]):r.pick([0xea3f55,0xe92d42,0xde243c]));
 function v(u,v,h,t,c,k){
   const p=base.clone().addScaledVector(x,size*(u*Math.cos(t)-v*Math.sin(t)))
    .addScaledVector(y,size*(u*Math.sin(t)+v*Math.cos(t))).addScaledVector(d,size*h);
   b.v(p.x,p.y,p.z,0,1,c,k);
   b.normals.push(d.x,d.y,d.z);
 }
 for(let j=0;j<(cherry?5:10);j++){
  const t=j*1.25664+(j<5?0:.62),n=b.length,f=j<5?1:.63;
  const h=r(.17,.43)+(j<5?0:.31);
  for(let [u,w,z,k] of [[0,0,0,.27],[.50,-.44,.60,.86],[.94,-.31,1,1.23],[1.04,0,.96,1.5],[.94,.31,1.05,1.17],[.5,.44,.62,.76]]){
    v(f*u,f*w,z*h,t,tint,k);
  }
  for(let i=1;i<5;i++)b.idx.push(n,n+i,n+i+1);
 }
 const gold=new C(0xffce59),a=b.length;
 v(0,0,.47,0,gold,1.4);
 for(let j=0;j<6;j++){
  v(.178,0,.31,TAU*j/6,gold,.96);
  b.idx.push(a,a+1+j,a+1+(j+1)%6);
 }
}
