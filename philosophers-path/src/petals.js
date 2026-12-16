import * as T from 'three';
import {random,TAU,bridges,deck,gap} from './shared.js';

// A cleft, slightly cupped petal. A single instanced draw per population
// runs the falling, settling, and eddy motion entirely on the GPU.
const profile=[[0,0],[-.08,-.51],[-.27,-.14],[-.33,.15],[-.24,.41],[-.07,.50],[0,.39],[.12,.51],[.27,.38],[.32,.10],[.23,-.24]];
function population(scene,time,arrays,mode){
 const g=new T.InstancedBufferGeometry(),idx=[];
 g.setAttribute('position',new T.Float32BufferAttribute(profile.flatMap(([x,z])=>[x,x*x*.48+z*z*.18,z]),3));
 for(let i=1;i<profile.length;i++)idx.push(0,i,1+i%(profile.length-1));
 g.setIndex(idx);
 for(let [key,a] of Object.entries(arrays))g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(a),4));
 g.instanceCount=arrays.home.length/4;
 const m=new T.MeshLambertMaterial({side:T.DoubleSide,color:0xffe5eb});
 m.customProgramCacheKey=()=>'petals'+mode;
 m.userData.skipGI=true;
 m.onBeforeCompile=s=>{
  s.uniforms.pTime=time;
  s.vertexShader=`
   attribute vec4 home, spin;
   uniform float pTime;
   varying vec3 blush;
   varying float warmth;
   mat2 turn(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
  `+s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
  .replace('#include <begin_vertex>',`
   vec3 seed=home.xyz;
   float angle=spin.x;
   float phase=spin.y;
   float rise=0.,q=0.;
   float sz=home.w;
   warmth=.0;
   ${mode==='drift'?`
      float age=fract(phase+pTime*spin.w);
      float travel=seed.y<-.8?.66:.992;
      float u=min(1.,age/travel);
      float inAir=1.-smoothstep(.94,1.,u);
      float t=pTime*1.95+phase*723.;
      seed.y+=(1.-u)*(4.55+spin.z*2.5)+.081*sin(t*1.75)*inAir;
      seed.x+=.32*sin(t*.68)*inAir+(.86+.15*cos(t))*(u-1.);
      seed.z+=.21*cos(t*.72)*inAir;
      angle+=sin(t)*1.8*inAir+pTime*.45;
      rise=(2.8*sin(t*1.12)+cos(t*1.6))*inAir;
      q=(cos(t*1.5)*1.3+spin.x)*inAir;
      warmth=inAir*(.46+.23*sin(t)+.26*spin.z);
      if(home.y<-.8){
        seed.z+=max(0.,age-travel)/spin.w*(.135+.076*spin.z);
        seed.y+=.002*sin(11.*seed.z+pTime);
      }
      sz*=smoothstep(.0,.047,age)*(1.-smoothstep(.95,1.,age))*smoothstep(.13,.45,distance(seed,cameraPosition));
   `:mode==='eddy'?`
      vec2 r=turn(pTime*spin.z+angle)*vec2(spin.w,0.);
      seed.x+=r.x*.48+.045*sin(1.1*pTime+seed.z);
      seed.z+=r.y+.15*sin(.49*pTime+home.z*.47);
      seed.y+=.0019*sin(9.4*seed.z-3.4*pTime);
      angle+=3.0*phase+.48*pTime;
      rise=.069*sin(2.*pTime+angle);
      warmth=.188;
   `:mode==='stream'?`
      seed.z=mod(seed.z+60.+pTime*spin.w,90.)-60.;
      seed.x+=.036*sin(seed.z*1.92+phase*14.);
      seed.y+=.0015*sin(seed.z*5.+pTime);
      angle+=.8*pTime;
      warmth=.115;
   `:'warmth=.055;'}
   vec3 leaf=position;
   leaf.xz*=turn(angle);
   leaf.xy*=turn(rise);
   leaf.yz*=turn(q);
   vec3 transformed=seed+leaf*sz;
   blush=mix(vec3(.99,.37,.58),vec3(1.,.92,.93),phase)*(.79+position.z*.29+.21*phase);
  `);
  s.fragmentShader='varying vec3 blush; varying float warmth;\n'+s.fragmentShader.replace('#include <color_fragment>','diffuseColor.rgb*=blush;')
    .replace('#include <opaque_fragment>','outgoingLight+=diffuseColor.rgb*warmth;\n#include <opaque_fragment>');
 };
 const mesh=new T.Mesh(g,m);
 mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.layers.set(1);scene.add(mesh);
}
export function buildPetals({scene,time,quality},fallen){
 const r=random(2026012),k=quality==='low'?.48:1;
 let group;
 function start(){group={home:[],spin:[]}}
 function petal(x,y,z,w,p=0,s=0){
   group.home.push(x,y,z,w);group.spin.push(r(0,TAU),r(),p,s);
 }
 start();
 for(const [x,y,z] of fallen)if(r()<k)petal(x,y,z,r(.011,.033));
 for(let z0 of bridges)for(let i=0;i<k*320;i++){
  let x=r(-2.55,2.55);
  const z=z0+(r()<.5?-1:1)*(r()<.73?r(.73,.885):r(0,.85));
  petal(x,deck(x)+.008,z,r(.012,.031));
 }
 population(scene,time,group,'ground');
 start();
 for(let i=0;i<k*1430;i++)petal(r(-1.76,1.76),-1.054,r(-60,30),r(.015,.036),0,r(.101,.223));
 population(scene,time,group,'stream');
 start();
 const rafts=[[1.38,3.48,.41],[-1.28,-1.12,.29],[1.39,-7.95,.48],[.62,-15.89,.34],[-1.24,-18.23,.52],[.91,.04,.19],[-.44,5.65,.17]];
 for(let i=0;i<28;i++){
   const z=r(-53,26);
   if(gap(z)<1.45)continue;
   rafts.push([r.pick([-1,1])*r(.38,1.47),z,r(.12,.46)]);
 }
 for(let [x,z,radius] of rafts){
  const speed=r(-.43,.43);
  const n=k*(radius*radius*2850);
  for(let j=0;j<n;j++){
   const d=radius*Math.sqrt(r())*r(.25,1.38);
   petal(x,-1.054+r(0,.003),z,r(.016,.033),speed/(1+d*1.46),d);
  }
 }
 population(scene,time,group,'eddy');
 start();
 for(let i=0;i<k*2010;i++){
   const z=r(-56,30),water=r()<.465;
   let x=water?r(-1.74,1.82):r.pick([r(-5.38,-2.74),r(3.25,5.67)]);
   if(water&&gap(z)<1.5)continue;
   petal(x,water?-1.054:.002,z,r(.018,.042),r(),r(.043,.074));
 }
 for(let i=0;i<k*104;i++){
    const water=i%3===0;
    petal(water?r(-1.68,.93):r(-4.28,-2.54),water?-1.054:.003,r(-1.9,10.4),r(.026,.044),r(),r(.036,.063));
 }
 population(scene,time,group,'drift');
}
