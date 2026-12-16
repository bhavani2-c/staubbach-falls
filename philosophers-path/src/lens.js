import * as T from 'three';
import {shader,buffer,pass} from './light.js';
import {WATER} from './shared.js';
import {waterShader} from './river.js';

// Oblique clipping keeps the underside of the bank out of the reflected view.
function mirrorView(camera,mirror){
 const normal=new T.Vector3(0,1,0);
 mirror.position.copy(camera.position);
 mirror.position.y=2*WATER-camera.position.y;
 const fwd=camera.getWorldDirection(new T.Vector3()).reflect(normal);
 mirror.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(normal).negate();
 mirror.lookAt(fwd.add(mirror.position));
 mirror.updateMatrixWorld();
 const plane=new T.Plane(normal,-WATER+.025).applyMatrix4(mirror.matrixWorldInverse);
 const c=new T.Vector4(...plane.normal,plane.constant);
 const P=mirror.projectionMatrix.copy(camera.projectionMatrix).elements;
 const q=new T.Vector4(Math.sign(c.x)/P[0],Math.sign(c.y)/P[5],-1,(1+P[10])/P[14]);
 c.multiplyScalar(2/c.dot(q));P[2]=c.x;P[6]=c.y;P[10]=c.z+1;P[14]=c.w;
 mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
}
const common=`
 uniform sampler2D colorMap,depthMap;
 uniform highp sampler2DShadow shadowDepth;
 uniform mat4 shadowSpace,invPV;
 uniform vec2 pixel;
 uniform vec3 eye;
 vec3 world(vec2 uv){
    vec4 p=invPV*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
    return p.xyz/p.w;
 }
 float luma(vec3 c){return dot(c,vec3(.235,.68,.085));}
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
`;
// Integrate a narrow cone of incident light along the view ray. A rotating
// low-discrepancy pattern softens the static shadow field at quarter size.
const scatter=common+`
 uniform vec3 sun;
 uniform vec2 lowPixel;
 void main(){
   vec3 pos=world(coord);
   vec3 delta=pos-eye;
   float depth=length(delta);
   vec3 dir=delta/depth;
   vec3 ray=dir*min(depth,29.);
   vec3 from=(shadowSpace*vec4(eye,1.)).xyz;
   vec3 stepRay=(shadowSpace*vec4(ray,0.)).xyz/16.;
   vec3 p=from+stepRay*hash(gl_FragCoord.xy);
   float power=0.;
   for(int i=0;i<16;i++){
     power+=texture(shadowDepth,p);
     p+=stepRay;
   }
   vec3 bright=vec3(0.);
   for(int j=0;j<5;j++){
     float a=float(j)*2.5133;
     vec3 c=texture2D(colorMap,coord+vec2(cos(a),sin(a))*lowPixel*.41).rgb;
     bright+=min(c,vec3(6.))*smoothstep(.57,1.48,luma(c));
   }
   gl_FragColor=vec4(bright*.2,power/16.*min(depth,29.)/29.);
 }`;

const compose=common+waterShader+`
 uniform sampler2D bloom;
 float zview(vec2 uv){return .045/(1.00025-texture2D(depthMap,uv).x);}
 // Depth discontinuities produce soft local contact shadows. Opposing
 // samples cancel first-order curvature on a tilted flat surface.
 float cavity(vec2 uv,float z){
   float rad=clamp(.27/max(z,.6),.001,.075);
   float a=hash(gl_FragCoord.xy)*6.28;
   vec2 v=vec2(cos(a),sin(a))*vec2(pixel.x/pixel.y,1.);
   float occ=0.;
   for(int i=0;i<5;i++){
     float s=.11+.21*float(i);
     vec2 off=rad*s*v;
     vec2 d=z-vec2(zview(uv+off),zview(uv-off));
     vec2 k=clamp(d/(s*.27+z*.0007),-1.,1.);
     vec2 attenuation=1.-smoothstep(vec2(.07),vec2(.44),abs(d));
     occ+=max(0.,dot(k,attenuation)-.09);
     v=mat2(-.737,.6755,-.6755,-.737)*v;
   }
   return 1.-clamp(occ*.103,0.,.41)*(1.-smoothstep(8.,28.,z));
 }
 void main(){
   vec2 uv=coord;
   vec3 here=world(uv),delta=here-eye;
   float z=length(delta);
   vec3 dir=normalize(delta);
   vec3 col=texture2D(colorMap,uv).rgb;
   vec3 atWater=eye+dir*((-1.06-eye.y)/min(-.0001,dir.y));
   bool stream=here.y<-1.0603 && abs(atWater.x)<2.19 && abs(atWater.z+15.)<50.;
   if(stream)col=river(uv,here,dir,atWater,col);
   else if(z<25.)col*=cavity(uv,zview(uv));
   vec4 halo=textureLod(bloom,uv,1.15)*.35+textureLod(bloom,uv,2.55)*.36+textureLod(bloom,uv,4.4)*.29;
   float d=distance(dir,sun);
   float shafts=(.004+.042*exp(-8.*d)+.21*exp(-d*12.))*halo.w;
   vec3 warm=vec3(1.,.731,.459);
   col+=halo.rgb*.062+warm*(shafts+.24*exp(-d*10.8)+.48*exp(-d*23.)+.93*exp(-d*61.));
   gl_FragColor=vec4(max(col,vec3(0.)),log(.025+min(luma(col),4.)));
 }`;

const adapt=`
 uniform sampler2D film,previous;
 uniform float dt;
 void main(){
   float key=exp(textureLod(film,vec2(.5),11.).a);
   float target=clamp(.343/key,.92,1.84);
   float prev=texture2D(previous,vec2(.5)).r;
   float value=mix(prev,target,1.-exp(-dt*(target>prev?1.5:2.3)));
   gl_FragColor=vec4(value,0.,0.,1.);
 }`;

const finish=`
 uniform sampler2D film,meter,depthMap;
 uniform vec2 pixel;
 uniform float t;
 float lum(vec3 c){return dot(c,vec3(.25,.68,.07));}
 // A soft shoulder leaves headroom for glints and pale petal texture.
 vec3 negative(vec3 c){
  float l=lum(c);
  // Preserve hue near black, gradually lift the midtones, roll off highlights.
  c*=mix(.59,1.41,smoothstep(.009,.112,l));
  c=max(vec3(0.),c-.0025);
  vec3 result=(c*(1.85*c+.21))/(c*(1.85*c+1.05)+.215);
  return mix(result,vec3(lum(result)),.062);
 }
 vec3 read(vec2 uv){return texture2D(film,uv).rgb;}
 void main(){
   vec2 p=coord-.5;
   float r2=dot(p,p);
   vec2 uv=.5+p*(.984+.03*r2);
   vec2 shift=.0029*r2*p;
   vec3 col=read(uv);
   col.r=read(uv+shift).r;col.b=read(uv-shift).b;
   vec3 edges=read(uv+vec2(pixel.x,0.))+read(uv-vec2(pixel.x,0.))+read(uv+vec2(0.,pixel.y))+read(uv-vec2(0.,pixel.y));
   vec3 detail=col-edges*.25;
   col+=clamp(detail,-.34*col,.26*col)*.225;
   // The lens holds the path in focus. A petal passing within arm's
   // length softens briefly, preserving sharp texture on the distant bank.
   float z=.045/(1.00025-texture2D(depthMap,uv).r);
   float nearBlur=1.-smoothstep(.25,1.23,z);
   if(nearBlur>0.)col=mix(col,textureLod(film,uv,nearBlur*2.85).rgb,nearBlur*.85);
   col*=texture2D(meter,vec2(.5)).r*(1.-.47*r2);
   vec3 outRGB=negative(col);
   vec3 print=pow(outRGB,vec3(.476));
   print=print*vec3(1.012,1.,.985)+vec3(.016,.013,.022)*(1.-print);
   print+=vec3(.035,.003,-.029)*smoothstep(.08,.77,print.g)*(1.-smoothstep(.69,.99,print.g));
   float noise=fract(52.982*fract(dot(gl_FragCoord.xy+fract(t)*926.,vec2(.06711056,.00583715))));
   print+=(noise-.5)*.025;
   gl_FragColor=vec4(print,1.);
 }`;

export function makeLens({camera,scene,renderer,time,sun,light,waves,quality}){
 const mirror=camera.clone(),full=buffer(1,1,true),reflection=buffer(1,1,true);
 if(quality==='high')full.samples=Math.min(renderer.capabilities.maxSamples,4);
 const pyramid={generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter};
 const low=buffer(1,1,false,pyramid),film=buffer(1,1,false,pyramid);
 let meter=buffer(1,1),prior=buffer(1,1),first=true;
 const u={
   pixel:{value:new T.Vector2()},lowPixel:{value:new T.Vector2()},sun:{value:sun},t:time,
   shadowSpace:{value:light.shadow.matrix},shadowDepth:{value:light.shadow.map.depthTexture},
   invPV:{value:new T.Matrix4()},projectionWorld:{value:new T.Matrix4()},eye:{value:camera.position},
   eyeRotation:{value:new T.Matrix3()},colorMap:{value:full.texture},depthMap:{value:full.depthTexture},
   mirrorMap:{value:reflection.texture},waveTex:{value:waves},bloom:{value:low.texture},
   film:{value:film.texture},meter:{value:null},previous:{value:null},dt:{value:0}
 };
 const haze=shader(u,scatter),river=shader(u,compose),adaptation=shader(u,adapt),print=shader(u,finish);
 const resize=()=>{
  let w=renderer.domElement.width,h=renderer.domElement.height;
  full.setSize(w,h);film.setSize(w,h);
  const k=quality==='low'?.29:.50;
  reflection.setSize(Math.ceil(w*k),Math.ceil(h*k));
  low.setSize(Math.ceil(w/4),Math.ceil(h/4));
  u.pixel.value.set(1/w,1/h);u.lowPixel.value.set(1/low.width,1/low.height);
  u.depthMap.value=full.depthTexture;
 };
 resize();
 const frustum=new T.Frustum(),canalBox=new T.Box3(new T.Vector3(-2,WATER,-65),new T.Vector3(2,WATER,35));
 return {resize,render(dt){
   camera.updateMatrixWorld();
   u.projectionWorld.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   u.invPV.value.copy(u.projectionWorld.value).invert();
   u.eyeRotation.value.setFromMatrix4(camera.matrixWorld);
   frustum.setFromProjectionMatrix(u.projectionWorld.value);
   if(frustum.intersectsBox(canalBox)){
     mirrorView(camera,mirror);
     mirror.layers.set(0);
     renderer.setRenderTarget(reflection);renderer.render(scene,mirror);
   }
   renderer.setRenderTarget(full);renderer.render(scene,camera);
   pass(renderer,low,haze);pass(renderer,film,river);
   u.dt.value=first?10:dt;first=false;
   u.previous.value=prior.texture;
   pass(renderer,meter,adaptation);
   u.meter.value=meter.texture;
   pass(renderer,null,print);
   [prior,meter]=[meter,prior];
 }};
}
