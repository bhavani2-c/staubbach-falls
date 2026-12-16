import * as T from 'three';

const vertexShader=`
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const quad=new T.PlaneGeometry(2,2);
const camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
function pass(fragmentShader,values,extra={}){
  const uniforms={};
  for(const name in values)uniforms[name]={value:values[name]};
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,...extra});
  const mesh=new T.Mesh(quad,material);
  mesh.frustumCulled=false;
  return {uniforms,draw(renderer,target){
    renderer.setRenderTarget(target);
    renderer.render(mesh,camera);
  },dispose(){material.dispose()}};
}
function target(w,h,o={}){return new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...o})}
function depth(w,h){return new T.DepthTexture(w,h,T.UnsignedIntType)}

// High-dynamic-range skylight, with a broad solar aureole and warm, upward
// light reflected by the chalk terraces. PMREM provides specular radiance.
export function lighting(renderer,scene,direction,low){
  const w=256,h=128,data=new Float32Array(w*h*4);
  const v=new T.Vector3();
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const lat=((j+.5)/h-.5)*Math.PI,phi=((i+.5)/w-.5)*2*Math.PI;
    v.set(Math.cos(lat)*Math.cos(phi),Math.sin(lat),Math.cos(lat)*Math.sin(phi));
    const f=Math.pow(Math.abs(v.y),.48),l=Math.pow(Math.max(0,v.dot(direction)),54);
    const sun=l*.64+Math.pow(l,17)*11;
    const p=(j*w+i)*4;
    data[p]=.92+(v.y>0?-.69:-.16)*f+sun;
    data[p+1]=.96+(v.y>0?-.45:-.4)*f+sun*.79;
    data[p+2]=1.03+(v.y>0?-.08:-.65)*f+sun*.57;
    data[p+3]=1;
  }
  const hdr=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  hdr.mapping=T.EquirectangularReflectionMapping;hdr.needsUpdate=true;
  const gen=new T.PMREMGenerator(renderer);
  scene.environment=gen.fromEquirectangular(hdr).texture;
  scene.environmentIntensity=.16;
  hdr.dispose();gen.dispose();
  const sun=new T.DirectionalLight(0xffebd4,6.09);
  const aim=new T.Vector3(3,-3.35,-12.2);
  sun.position.copy(aim).addScaledVector(direction,44);
  sun.target.position.copy(aim);sun.castShadow=true;
  const res=Math.min(renderer.capabilities.maxTextureSize,low?2048:4096);
  sun.shadow.mapSize.set(res,res);
  Object.assign(sun.shadow.camera,{left:-19,right:19,top:16,bottom:-16,near:3,far:78});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.012;sun.shadow.bias=-.000093;sun.shadow.radius=1.27;
  scene.add(sun,sun.target,new T.HemisphereLight(0xbadaff,0xffc698,.703));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  return sun;
}

// A reflective shadow map is captured in linear HDR from the sun. Integrate
// the first bounce at 96 x 64 x 128 probes. Two atlases retain radiance and
// its first angular moment, so light from surfaces behind the eye persists.
const gather=`
  uniform mat4 lightVP, lightInverse;
  uniform sampler2D radiance, depths;
  layout(location=0) out vec4 flux;
  layout(location=1) out vec4 moment;
  void main(){
    vec2 id=gl_FragCoord.xy;
    vec2 tile=floor(id/vec2(96.,128.));
    vec2 xz=mod(id,vec2(96.,128.));
    vec3 p=vec3(xz.x,tile.x+tile.y*8.+.5,xz.y)*.285+vec3(-7.,-12.,-29.);
    vec2 center=(lightVP*vec4(p,1.)).xy*.5+.5;
    vec3 color=vec3(0.),dir=vec3(0.);
    float seed=fract(dot(id,vec2(.381966,.743)))*6.283185;
    vec2 ray=vec2(cos(seed),sin(seed));
    mat2 turn=mat2(-.737369,.67549,-.67549,-.737369);
    const float count=88.;
    for(int i=0;i<88;i++){
      float r=.10+(float(i)+.5)*4.7/count;
      ray=turn*ray;
      vec2 uv=center+ray*r/vec2(38.,32.);
      float depth=textureLod(depths,uv,0.).r;
      vec3 q=(lightInverse*vec4(uv*2.-1.,depth*2.-1.,1.)).xyz;
      vec3 d=q-p;
      float d2=dot(d,d);
      float fall=(1.-smoothstep(6.,28.,d2))*smoothstep(.018,.21,d2);
      float dw=(2.*4.7/count)*r*fall/(.24+d2);
      vec3 bounced=min(textureLod(radiance,uv,0.).rgb,vec3(2.6))*dw;
      color+=bounced;
      dir+=d*inversesqrt(.001+d2)*dot(bounced,vec3(.3,.56,.14));
    }
    float en=dot(color,vec3(.3,.56,.14));
    flux=vec4(color/(1.+.6*en),1.);
    moment=vec4(dir/max(.05,en),1.);
  }
`;
const indirect=`
  uniform sampler2D bFlux,bDir;
  vec2 probeUV(vec2 p,float y){
    return (p+vec2(mod(y,8.),floor(y*.125)))*.125;
  }
  vec3 wallBounce(vec3 p,vec3 n){
    vec3 coord=(p+n*.255-vec3(-7.,-12.,-29.))/.285;
    vec3 lim=min(coord,vec3(96.,64.,128.)-coord);
    float fade=smoothstep(1.,7.,min(min(lim.x,lim.y),lim.z));
    vec2 st=clamp(coord.xz,vec2(.6),vec2(95.4,127.4))/vec2(96.,128.);
    float layer=clamp(coord.y-.5,0.,62.999),i=floor(layer);
    vec2 a=probeUV(st,i),b=probeUV(st,i+1.);
    vec3 l=mix(texture2D(bFlux,a).rgb,texture2D(bFlux,b).rgb,layer-i);
    vec3 dir=mix(texture2D(bDir,a).rgb,texture2D(bDir,b).rgb,layer-i);
    return l*max(.05,.36+.72*dot(n,dir))*fade;
  }
`;
export function bakeLight(renderer,scene,sun){
  const lightCam=sun.shadow.camera.clone();
  lightCam.position.copy(sun.position);lightCam.lookAt(sun.target.position);
  lightCam.updateMatrixWorld();
  const vp=new T.Matrix4().multiplyMatrices(lightCam.projectionMatrix,lightCam.matrixWorldInverse);
  const rsm=target(1024,1024,{depthTexture:depth(1024,1024),depthBuffer:true});
  const volume=target(96*8,128*8,{count:2});
  const flux={value:null},angle={value:null};
  const seen=new Set();
  scene.traverse(o=>{
    const m=o.material;
    if(!m||seen.has(m)||(!m.isMeshStandardMaterial&&!m.isMeshLambertMaterial))return;
    seen.add(m);
    const compile=m.onBeforeCompile, key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-bounce';
    m.onBeforeCompile=function(shader,r){
      compile.call(this,shader,r);
      shader.uniforms.bFlux=flux;shader.uniforms.bDir=angle;
      shader.fragmentShader=indirect+shader.fragmentShader.replace('#include <lights_fragment_end>',`
      vec3 wp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec3 wn=(vec4(normal,0.)*viewMatrix).xyz;
      irradiance+=wallBounce(wp,wn)*1.32;
      #include <lights_fragment_end>`);
    };
  });
  renderer.setRenderTarget(rsm);renderer.render(scene,lightCam);
  const collect=pass(gather,{lightVP:vp,lightInverse:vp.clone().invert(),radiance:rsm.texture,depths:rsm.depthTexture},{glslVersion:T.GLSL3});
  collect.draw(renderer,volume);
  flux.value=volume.textures[0];angle.value=volume.textures[1];
  renderer.setRenderTarget(null);rsm.dispose();collect.dispose();
  return volume;
}

// Half-resolution ambient occlusion and short-range colour transfer. The
// smaller of opposing depth gradients keeps silhouettes from leaking.
const contact=`
  varying vec2 vUv;
  uniform sampler2D depths,frame;
  uniform vec2 px,frustum;
  uniform float tilt;
  uniform float nearPlane,farPlane;
  vec3 positionAt(vec2 uv){
    float z=texture2D(depths,uv).r;
    float d=nearPlane*farPlane/(farPlane-z*(farPlane-nearPlane));
    return vec3((uv*2.-1.+vec2(0.,tilt))*frustum,-1.)*d;
  }
  vec3 tangentAt(vec3 p,vec2 uv,vec2 offset){
    vec3 a=p-positionAt(uv-offset),b=positionAt(uv+offset)-p;
    return abs(a.z)<abs(b.z)?a:b;
  }
  void main(){
    vec2 uv=(floor(vUv/px)+.5)*px;
    vec3 p=positionAt(uv);
    float dep=-p.z;
    if(dep>90.) {gl_FragColor=vec4(0.,0.,0.,min(150.,dep));return;}
    vec3 n=normalize(cross(tangentAt(p,uv,vec2(px.x,0.)),tangentAt(p,uv,vec2(0.,px.y))));
    float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;
    vec2 ray=vec2(sin(phase),cos(phase));
    float occlusion=0.;
    vec3 reflected=vec3(0.);
    vec2 radius=min(.138,1.1/(2.*frustum.y*dep))*vec2(frustum.y/frustum.x,1.);
    for(int i=0;i<16;i++){
      ray=mat2(-.737369,.67549,-.67549,-.737369)*ray;
      float f=(float(i)+.75)/16.;
      vec2 q=uv+ray*(2.*px+radius*f*f);
      vec3 v=positionAt(q)-p;
      float d2=dot(v,v);
      float cosA=max(0.,dot(n,v)*inversesqrt(d2+.00001)-.105);
      float w=cosA*max(0.,1.-d2*.51)*smoothstep(.00002,.0004,d2);
      occlusion+=w;
      reflected+=min(texture2D(frame,q).rgb,vec3(1.6))*w;
    }
    vec3 gi=reflected*.013-vec3(.17,.17,.167)*occlusion;
    gl_FragColor=vec4(max(gi,vec3(-.65)),dep);
  }
`;
const meter=`
 varying vec2 vUv;
 uniform sampler2D frame;
 void main(){
   vec3 c=texture2D(frame,vUv).rgb;
   float lum=dot(c,vec3(.2126,.7152,.0722));
   gl_FragColor=vec4(c*max(0.,1.-.82/max(lum,.01)),log2(clamp(lum,.025,4.)));
 }
`;
const adaptation=`
 uniform sampler2D meter,last;
 uniform float dt,init;
 void main(){
   float ev=textureLod(meter,vec2(.5),6.).a;
   float t=clamp(exp2(-.32*(ev+1.21)),.88,1.65);
   float prev=texture2D(last,vec2(.5)).r;
   float f=init>.5?1.:1.-exp(-dt*(prev>t?2.85:1.36));
   gl_FragColor=vec4(mix(prev,t,f));
 }
`;
const film=`
  varying vec2 vUv;
  uniform sampler2D frame,occlusion,depths,meter,exposure;
  uniform float nearPlane,farPlane,clock;
  uniform vec2 px;
  vec3 tonemap(vec3 c){
    c=max(c,vec3(0.));
    float m=max(max(c.x,c.y),c.z);
    float shoulder=.64;
    if(m>shoulder){
      float roll=1.-.1296/(m-.28);
      c*=roll/m;
      c=mix(c,vec3(roll),.13*(1.-exp(-.8*(m-shoulder))));
    }
    return c;
  }
  void main(){
    vec2 p=vUv-.5;
    float r2=dot(p,p);
    vec2 q=.5+p*(.985+.03*r2);
    vec3 color=texture2D(frame,q).rgb;
    vec2 offset=px*p*r2*2.22;
    color.r=texture2D(frame,q+offset).r;
    color.b=texture2D(frame,q-offset).b;
    float z=texture2D(depths,q).r;
    float depth=nearPlane*farPlane/(farPlane-z*(farPlane-nearPlane));
    vec3 gi=vec3(0.);
    float weight=.00001;
    if(depth<90.){
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec4 s=texture2D(occlusion,q+vec2(float(i),float(j))*px*2.);
        float dz=abs(s.w-depth)/(.027+.018*depth);
        float k=1./((1.+dz*dz)*(1.+.59*float(i*i+j*j)));
        gi+=s.rgb*k;weight+=k;
      }
    }
    color*=1.+gi/weight;
    vec3 glow=.52*textureLod(meter,q,0.).rgb+.32*textureLod(meter,q,1.65).rgb+.16*textureLod(meter,q,3.4).rgb;
    color+=.074*min(glow,vec3(1.98));
    color*=texture2D(exposure,vec2(.5)).r*(1.-r2*.24);
    // A very small amount of optical sharpening. Bound the high frequency
    // component to keep the glints and silhouetted sails free of dark halos.
    vec3 around=texture2D(frame,q+vec2(px.x,0.)).rgb+texture2D(frame,q-vec2(px.x,0.)).rgb
               +texture2D(frame,q+vec2(0.,px.y)).rgb+texture2D(frame,q-vec2(0.,px.y)).rgb;
    color+=.24*clamp(texture2D(frame,q).rgb-.25*around,vec3(-.043),vec3(.078));
    color=tonemap(color);
    color=mix(vec3(dot(color,vec3(.27,.64,.09))),color,1.035);
    color=pow(max(vec3(0.),color),vec3(1.069));
    color=vec3(.004,.0045,.0065)+color*.99;
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
    vec3 seed=fract(vec3(gl_FragCoord.xy,mod(clock,17.39)*174.21)*vec3(.1031,.1030,.0973));
    seed+=dot(seed,seed.yzx+33.33);
    float grain=fract((seed.x+seed.y)*seed.z);
    gl_FragColor.rgb+=(grain-.5)*.023;
  }
`;

export function makePipeline(renderer,cam,low) {
  const px=new T.Vector2(),frustum=new T.Vector2();
  const frame=target(1,1,{depthBuffer:true,depthTexture:depth(1,1),samples:low?0:4});
  const ambient=target(1,1);
  const metering=target(64,64,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  let a=target(1,1),b=target(1,1);
  const lens={px,frame:frame.texture,depths:frame.depthTexture,nearPlane:cam.near,farPlane:cam.far};
  const shade=pass(contact,{...lens,frustum,tilt:0});
  const measure=pass(meter,{frame:frame.texture});
  const adapt=pass(adaptation,{meter:metering.texture,last:b.texture,dt:0,init:1});
  const output=pass(film,{...lens,exposure:a.texture,meter:metering.texture,occlusion:ambient.texture,clock:0});
  return {
    resize(w,h){
      frame.setSize(w,h);ambient.setSize(Math.ceil(w*.5),Math.ceil(h*.5));px.set(1/w,1/h);
    },
    draw(scene,t,dt){
      shade.uniforms.tilt.value=cam.projectionMatrix.elements[9];
      frustum.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5]);
      renderer.setRenderTarget(frame);renderer.render(scene,cam);
      shade.draw(renderer,ambient);
      measure.draw(renderer,metering);
      adapt.uniforms.dt.value=dt;adapt.uniforms.last.value=b.texture;
      adapt.draw(renderer,a);adapt.uniforms.init.value=0;
      output.uniforms.exposure.value=a.texture;
      output.uniforms.clock.value=t;
      output.draw(renderer,null);
      [a,b]=[b,a];
    }
  };
}
