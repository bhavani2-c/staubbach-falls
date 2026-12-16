import * as T from 'three';
import {random,plane,add,TAU,Batch,clamp} from './shared.js';

// Bake a periodic capillary-wave slope field. The absolute curvature along
// each axis gives two independent focusing patterns for the shallow bed.
export function waveField(){
 const r=random(604),n=256;
 let dx=new Float32Array(n*n),dz=dx.slice(),curl=dx.slice();
 for(let i=0;i<44;i++){
  let a=r(-1,1),k=r(3,31),x=Math.round(k*Math.sin(a)),z=Math.round(k*Math.cos(a)),p=r(0,TAU);
  for(let j=0,m=0;j<n;j++)for(let l=0;l<n;l++,m++){
    const ang=TAU*(j*z+l*x)/n+p;
    const c=Math.cos(ang)*.092*Math.pow(12/k,.44);
    dx[m]+=c*x/k;dz[m]+=c*z/k;
    curl[m]+=Math.sin(ang)*.0046*k;
  }
 }
 const data=new Uint8Array(4*n*n);
 for(let i=0;i<n*n;i++){
  data[4*i]=clamp(.5+dx[i]*.63)*255;
  data[4*i+1]=clamp(.5+dz[i]*.43)*255;
  data[4*i+2]=clamp(.5+curl[i]*.52)*255;data[4*i+3]=255;
 }
 const t=new T.DataTexture(data,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
function poolMaterial(m,ctx){
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{flowTime:ctx.time,waves:{value:ctx.waves}});
  s.vertexShader='varying vec3 bedPoint;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`
   #include <worldpos_vertex>
   bedPoint=worldPosition.xyz;
  `);
  s.fragmentShader='varying vec3 bedPoint; uniform sampler2D waves; uniform float flowTime;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 q=bedPoint.xz;
   vec3 w1=texture2D(waves,q*.38-vec2(.021,.088)*flowTime).xyz;
   vec3 w2=texture2D(waves,q.yx*.27+vec2(.016,-.032)*flowTime+w1.xy*.017).xyz;
   float r=abs(w1.z+w2.z-.91);
   float bands=.32*exp(-15.*r)+.75*exp(-53.*r)+.28*exp(-21.*abs(w2.z-.43));
   float shade=1.-smoothstep(1.32,2.1,abs(bedPoint.x))*.63;
   vec3 sunlit=reflectedLight.directDiffuse;
   outgoingLight=(outgoingLight*.80+bands*(.21*outgoingLight+1.9*sunlit))*shade;
   #include <opaque_fragment>`);
 };
 return m;
}
export function buildBed(ctx){
 const {maps,scene,quality,time}=ctx,r=random(2886),low=quality==='low';
 const bedmat=poolMaterial(new T.MeshStandardMaterial({
    map:maps.cobble,normalMap:maps.cobbleN,normalScale:new T.Vector2(.8,.8),
    displacementMap:maps.cobbleD,displacementScale:.060,displacementBias:-.029,color:0xc3b49e,roughness:.96
 }),ctx);
 const bed=plane(scene,0,-1.32,-15,4.45,100,bedmat,1.52,low?24:56,low?480:1300);
 bed.layers.set(1);
 const pebble=new T.IcosahedronGeometry(1,1);
 const stonemat=poolMaterial(new T.MeshStandardMaterial({map:maps.wall,roughness:.67}),ctx);
 const count=low?360:1150;
 const stones=new T.InstancedMesh(pebble,stonemat,count);
 const temp=new T.Object3D();
 let dark=new T.Color();
 for(let i=0;i<count;i++){
  let x=r(-1.97,1.97),z=r(-58,31),y=-1.314;
  let rad=r(.034,.161),up=r(.33,.86);
  if(i<26){
   rad=r(.14,.255);
   up=r(.67,.95);
   y=-1.206;
   if(i===0){x=-1.29;z=.27;rad=.197;up=.82}
   if(i===1){x=-1.56;z=3.77;rad=.16;up=.968}
   if(i===2){x=.86;z=-15.92;rad=.196;up=.88}
  }
  temp.position.set(x,y,z);temp.rotation.set(r(-.18,.18),r(0,6.28),r(-.17,.17));
  temp.scale.set(rad,rad*up,rad*r(.61,1.39));temp.updateMatrix();
  stones.setMatrixAt(i,temp.matrix);
  stones.setColorAt(i,dark.set(r.pick([0xcb9075,0x675842,0x786651,0xc7b797,0x817c64,0x948c69,0xeee0c3])));
 }
 stones.castShadow=true;stones.receiveShadow=true;scene.add(stones);
 const weed=new Batch();
 for(let i=0;i<(low?90:225);i++){
  const cx=r(-1.76,1.76),cz=r(-57,30),size=r(.3,1.2),len=r(.15,.5);
  for(let j=0;j<24;j++){
    const x=cx+r.normal()*.19*size,z=cz+r.normal()*.26*size;
    const w=r(.004,.0135),f=len*r(.52,1.42),bend=r(-.073,.073),h=r(.065,.17);
    const col=new T.Color(r.pick([0x376119,0x204b1d,0x64721c,0x355b21,0x455f16]));
    for(let k=0;k<=4;k++){
      const n=weed.length,t=k*.25,X=x+t*bend+Math.sin(t*5+3*z)*.054*t,Y=-1.348+Math.sqrt(t)*h,Z=z+t*t*f;
      for(let a of [-1,1])weed.v(X+a*w*(1.01-t*t),Y+a*w*.36,Z,a,t,col,.18+t*.66);
      if(k)weed.idx.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
 }
 const reeds=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 reeds.onBeforeCompile=s=>{
  s.uniforms.drift=time;
  s.vertexShader='uniform float drift;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float a=drift*2.2-position.z*8.+sin(position.x*7.);
   transformed+=vec3(.041*cos(a),.022*sin(a),.038*cos(a*.77))*uv.y;
  `);
 };
 add(scene,weed.geom(),reeds,false).layers.set(1);
}

export const waterShader=`
uniform sampler2D mirrorMap, waveTex;
uniform mat4 projectionWorld;
uniform mat3 eyeRotation;
uniform vec3 sun;
uniform float t;
// Narrow, curved bow waves and a trailing wake around stones that
// interrupt the stream. Wavelength contracts at the upstream face.
vec2 wake(vec2 q,vec2 centre,float radius){
   vec2 d=q-centre;
   float ahead=clamp(-d.y*6.,0.,1.);
   vec2 scaled=d*vec2(1.,mix(.46,1.,ahead));
   float wave=length(scaled);
   float edge=max(0.,wave-radius);
   float strength=.039*exp(-edge*9.)*smoothstep(.025,.076,wave);
   return scaled/max(wave,.001)*strength*sin(96.*edge+t*mix(-6.,4.,ahead));
}
vec3 river(vec2 uv,vec3 bed,vec3 D,vec3 P,vec3 C){
   vec2 q=P.xz;
   vec2 w=texture2D(waveTex,q*.333-vec2(.014,.071)*t).xy-.5;
   vec2 w2=texture2D(waveTex,mat2(.91,.426,-.426,.91)*q*.645-vec2(-.037,.143)*t).xy-.5;
   vec2 w3=texture2D(waveTex,q.yx*.84-vec2(.097,.011)*t+w*.052).yx-.5;
   float shallows=.67+smoothstep(1.,1.8,abs(q.x))*.28;
   vec2 slope=(w*.131+w2*.101+w3*.068)*shallows;
   slope+=wake(q,vec2(-1.29,.27),.094)+wake(q,vec2(-1.56,3.77),.064)+wake(q,vec2(.86,-15.92),.108);
   vec3 N=normalize(vec3(slope.x,1.,slope.y));
   float f=clamp(-dot(D,N),0.,1.);
   float dist=distance(eye,P);
   // Reproject the Snell ray to the local bed depth. Reject distorted
   // samples that land on a post, a stone above water, or the near bank.
   vec3 T=refract(D,N,.751);
   float h=clamp(P.y-bed.y,0.,.30);
   vec4 screenP=projectionWorld*vec4(P-T*h/T.y,1.);
   vec2 r=screenP.xy/screenP.w*.5+.5;
   r=mix(uv,r,.59)+slope*.092/(1.+.095*dist);
   vec3 under=world(r);
   float m=smoothstep(.0,.027,-1.06-under.y)*smoothstep(0.,.04,min(min(r.x,r.y),min(1.-r.x,1.-r.y)));
   vec3 base=mix(C,texture2D(colorMap,r).rgb,m);
   vec3 attenuate=exp(-vec3(1.12,.52,.89)*h/max(.35,-T.y));
   vec3 through=base*vec3(1.,.985,.86)*attenuate+vec3(.028,.073,.062)*(1.-attenuate);
   vec2 bent=uv+vec2(dot(eyeRotation[0],vec3(slope.x,0.,slope.y))*.37,dot(D.xz,slope)*.94);
   vec3 reflected=texture2D(mirrorMap,vec2(bent.x,1.-bent.y)).rgb;
   float fresnel=.059+.89*pow(1.-f,3.56);
   float grazing=smoothstep(6.,31.,dist);
   vec3 R=reflect(D,N);
   vec3 halfV=normalize(sun-D);
   float nh=clamp(dot(N,halfV),0.,1.);
   vec3 sc=(shadowSpace*vec4(P,1.)).xyz;
   float lit=texture(shadowDepth,sc);
   float spec=pow(nh,2500.)*16.+pow(nh,205.)*.55;
   vec3 color=mix(through,reflected*vec3(.82,.78,.68)+vec3(.009,.013,.017),clamp(fresnel+.082*grazing,0.,.94));
   color+=vec3(1.,.84,.59)*(.20+.8*lit)*(1.18*spec+.18*pow(max(dot(R,sun),0.),54.));
   return color;
}
`;
