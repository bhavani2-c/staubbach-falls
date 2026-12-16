import * as T from 'three';
const V=T.Vector3;
export const vertex=`varying vec2 coord;
 void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}`;
const quad=new T.Mesh(new T.PlaneGeometry(2,2)), ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
quad.frustumCulled=false;
export function pass(renderer,target,material){
 quad.material=material;
 renderer.setRenderTarget(target);renderer.render(quad,ortho);
}
export function shader(uniforms,fragment){
 return new T.ShaderMaterial({uniforms,vertexShader:vertex,depthTest:false,depthWrite:false,fragmentShader:'varying vec2 coord;\n'+fragment});
}
export function buffer(w,h,depth=false,extras={}){
 return new T.WebGLRenderTarget(w,h,{
   type:T.HalfFloatType,depthBuffer:depth,
   ...(depth?{depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)}:{}),...extras});
}
function environment(renderer,sun){
 const w=256,h=w/2,pixels=new Uint16Array(w*h*4);
 const sky=new T.Color(.33,.52,.99),haze=new T.Color(1.2,1.31,1.56),soil=new T.Color(.25,.19,.142);
 const c=new T.Color(),dir=new V(),amber=new T.Color(1,.8,.54);
 for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++){
  const r=Math.PI*((y+.5)/h-.5),a=Math.PI*2*((x+.5)/w-.5);
  dir.set(Math.cos(r)*Math.cos(a),Math.sin(r),Math.cos(r)*Math.sin(a));
  if(r>0)c.copy(haze).lerp(sky,Math.pow(dir.y,.55));
  else c.copy(soil).lerp(haze,.48*Math.exp(r*9));
  const cos=Math.max(0,dir.dot(sun));
  c.add(amber.setRGB(1,.8,.54).multiplyScalar(Math.pow(cos,15)*1.7+Math.pow(cos,900)*24));
  for(let v of [c.r,c.g,c.b,1])pixels[i++]=T.DataUtils.toHalfFloat(v);
 }
 const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
 tex.mapping=T.EquirectangularReflectionMapping;tex.needsUpdate=true;
 const gen=new T.PMREMGenerator(renderer);
 const pm=gen.fromEquirectangular(tex);
 gen.dispose();tex.dispose();return pm.texture;
}
export function lightWorld({renderer,scene,quality,sun}){
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;
 renderer.shadowMap.autoUpdate=false;
 renderer.shadowMap.needsUpdate=true;
 renderer.toneMapping=T.NoToneMapping;
 scene.fog=new T.FogExp2(new T.Color(.61,.61,.67),.0078);
 scene.background=new T.Color(.83,1.02,1.36);
 scene.environment=environment(renderer,sun);
 scene.environmentIntensity=.211;
 const sky=new T.Mesh(new T.SphereGeometry(170,40,24),new T.ShaderMaterial({
   uniforms:{sun:{value:sun}},side:T.BackSide,depthWrite:false,
   vertexShader:`varying vec3 dir;
   void main(){
     dir=position;
     vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*dir,1.);
     gl_Position=clip.xyww;
   }`,
   fragmentShader:`varying vec3 dir;
   uniform vec3 sun;
   void main(){
     vec3 D=normalize(dir);
     float a=length(D-sun);
     vec3 zenith=vec3(.025,.177,.604), horizon=vec3(.44,.73,1.45);
     vec3 col=mix(horizon,zenith,smoothstep(0.,.62,max(0.,D.y)));
     vec3 halo=vec3(1.,.765,.48)*( .025/(a*a+.002)+1.25*exp(-a*6.)+19.*exp(-a*85.));
     gl_FragColor=vec4(col+halo+vec3(26.,20.,12.)*(1.-smoothstep(.009,.012,a)),1.);
   }`
 }));
 sky.frustumCulled=false;sky.renderOrder=777;scene.add(sky);
 // Lift the shadow-casting key above the visible low disc to let
 // dappled light reach the floor of the narrow street.
 const light=new T.DirectionalLight(0xffe7c5,10.65);
 light.target.position.set(0,1,-13);
 light.position.copy(light.target.position).addScaledVector(new V(-.155,.491,-1).normalize(),85);
 light.castShadow=true;
 const sh=light.shadow;
 sh.mapSize.set(quality==='low'?2048:4096,quality==='low'?2048:4096);
 Object.assign(sh.camera,{left:-11,right:11,top:25,bottom:-21,near:3,far:170});
 sh.camera.updateProjectionMatrix();
 sh.bias=-.000035;sh.normalBias=.018;sh.radius=1.75;
 scene.add(new T.HemisphereLight(0xe4edff,0xffd3b3,1.16),light,light.target);
 return light;
}

// A static, spatially varying first bounce. Gather diffuse radiance from a
// downward orthographic HDR capture, then integrate over a cosine-weighted
// disk for five heights. Trilinear lookup costs two samples per fragment.
export function bakeBounce({scene,renderer,time}){
 const direct=buffer(256,1280,true);
 const camera=new T.OrthographicCamera(-10,10,50,-50,.01,5.5);
 camera.layers.enable(1); // Include the refracted bed's source surfaces.
 camera.position.set(0,3.15,-15);camera.up.set(0,0,-1);camera.lookAt(0,0,-15);
 const atlas=buffer(128,640*5);
 const bounce={value:null};
 const materials=new Set();
 scene.traverse(o=>{
  if(!o.isMesh)return;
  for(const m of [o.material].flat()){
    if((m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial)&&!m.userData.skipGI)materials.add(m);
  }
 });
 for(const mat of materials){
   const prev=mat.onBeforeCompile, key=mat.customProgramCacheKey();
   mat.customProgramCacheKey=()=>key+'-ki';
   mat.onBeforeCompile=function(s,r){
     prev.call(this,s,r);
     s.uniforms.radianceField=bounce;
     // Scroll the canopy shadows by a few millimetres with the same breeze
     // as the flowers, retaining the baked silhouettes of the architecture.
     if(mat.userData.dapple){
       s.uniforms.sunClock=time;
       const shading=T.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ]',`vDirectionalShadowCoord[ i ]+vec4(
          .00084*sin(sunClock*.92+pos.z*.69+pos.x*.41)+.00028*sin(pos.x*3.12-sunClock*1.7),
          .00022*sin(sunClock*1.24-pos.z*.61),0.,0.)`);
       s.fragmentShader='uniform float sunClock;\n'+s.fragmentShader.replace('#include <lights_fragment_begin>',shading);
     }
     s.fragmentShader='uniform sampler2D radianceField;\n'+s.fragmentShader.replace('#include <lights_fragment_end>',`
      #if defined( RE_IndirectDiffuse )
        vec3 pGI = ((vec4(geometryPosition,1.)-viewMatrix[3])*viewMatrix).xyz;
        vec3 nGI = normalize((vec4(geometryNormal,0.)*viewMatrix).xyz);
        vec2 uvGI = clamp(vec2(.5,.35)+vec2(1.,-1.)*(pGI.xz+nGI.xz*(max(0.,pGI.y)*.35+.35))/vec2(20.,100.),.002,.998);
        float lvlGI=clamp(log2(max(pGI.y,.4)/.5),0.,3.999);
        uvGI.y=(uvGI.y+floor(lvlGI))*.2;
        vec3 indirectGI=mix(texture2D(radianceField,uvGI).rgb,texture2D(radianceField,uvGI+vec2(0.,.2)).rgb,fract(lvlGI));
        irradiance+=indirectGI*max(.015,.38-.38*nGI.y)*3.14159;
      #endif
      #include <lights_fragment_end>`);
   };
 }
 renderer.setRenderTarget(direct);
 renderer.render(scene,camera);
 const integrate=shader({field:{value:direct.texture}},`
 uniform sampler2D field;
 void main(){
   float h=exp2(floor(coord.y*5.))*.5;
   vec2 origin=vec2(coord.x,fract(coord.y*5.));
   vec3 c=vec3(0.);
   for(int j=0;j<48;j++){
     float t=(float(j)+.5)/48.;
     float a=float(j)*2.39996;
     vec2 offset=vec2(cos(a),sin(a))*min(9.,h*sqrt(t/(1.-t)));
     vec2 p=origin+offset/vec2(20.,100.);
     vec3 radiance=texture2D(field,p).rgb;
     float water=(1.-smoothstep(2.,2.3,abs(p.x-.5)*20.));
     c+=min(vec3(1.25),radiance)+water*vec3(.115,.144,.173);
   }
   gl_FragColor=vec4(c/48.,1.);
 }`);
 pass(renderer,atlas,integrate);bounce.value=atlas.texture;
 renderer.setRenderTarget(null);
 direct.dispose();integrate.dispose();
}
