import * as T from 'three'

const screenVS = `varying vec2 st;
void main(){ st=uv;gl_Position=vec4(position.xy,0.,1.); }`
const gather = /* glsl */`
varying vec2 st;
uniform sampler2D zMap, image;
uniform vec2 pixel, frustum, clip;
float linearZ(vec2 uv){
  float d=texture2D(zMap,uv).r;
  return clip.x*clip.y/(clip.x+(1.-d)*(clip.y-clip.x));
}
vec3 reconstruct(vec2 uv){
  return vec3((uv*2.-1.)*frustum,-1.)*linearZ(uv);
}
// First diffuse bounce from nearby visible surfaces, with a cosine-weighted
// occlusion estimate. Work in linear view space and reject depth discontinuities.
void main(){
  vec3 p=reconstruct(st);
  float z=-p.z;
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 N=normalize(cross(dx,dy));
  float ao=0.;
  vec3 bounce=vec3(0.);
  if(z<58.){
    float phase=fract(dot(gl_FragCoord.xy,vec2(.75487766,.56984029)))*6.283;
    vec2 dir=vec2(cos(phase),sin(phase));
    float extent=clamp(.75/z,.012,.19);
    for(int i=0;i<12;i++){
      float t=(float(i)+.5)/12.;
      vec2 uv=st+dir*extent*(.03+t*t)/frustum;
      vec3 d=reconstruct(uv)-p;
      float len=length(d);
      float w=max(dot(N,d)/max(len,.001)-.13,0.)*(1.-smoothstep(.12,1.85,len));
      w*=smoothstep(.004,.039,len);
      vec3 outgoing=min(texture2D(image,uv).rgb,vec3(2.));
      bounce+=outgoing*w;
      ao+=w;
      dir=mat2(-.73737,-.67549,.67549,-.73737)*dir;
    }
  }
  gl_FragColor=vec4(bounce/12.,min(.49,ao*.137));
}
`
const meterFS = /* glsl */`
uniform sampler2D image, previous;
uniform float dt;
void main(){
  float total=0.,weight=0.;
  for(int i=0;i<144;i++){
    vec2 uv=(vec2(mod(float(i),12.),floor(float(i)/12.))+.5)/12.;
    float w=1.-1.6*dot(uv-.5,uv-.5);
    total+=w*log(.03+dot(texture2D(image,uv).rgb,vec3(.2126,.7152,.0722)));
    weight+=w;
  }
  float ev=clamp(pow(.188/exp(total/weight),.44),.66,1.69);
  float last=texture2D(previous,vec2(.5)).r;
  float target=mix(last,ev,1.-exp(-dt*(ev>last?1.55:2.75)));
  gl_FragColor=vec4(target,0.,0.,1.);
}
`
const finish = /* glsl */`
varying vec2 st;
uniform sampler2D image, indirect, meter, mist;
uniform vec2 pixel;
uniform float time;
vec3 curve(vec3 x){
  // Linear midtones and a smooth shoulder leave detail on the sunlit ice.
  float L=max(x.r,max(x.b,x.g));
  float d=max(0.,L-.54);
  float y=min(.54,L)+.46*(1.-exp(-d/.46));
  vec3 f=x*y/max(.0001,L);
  return mix(f,vec3(y),smoothstep(.94,3.,L)*.45);
}
void main(){
  vec2 p=st-.5;
  float r2=dot(p,p);
  vec2 uv=.5+p*(1.003-.021*r2);
  vec2 ca=p*pixel*r2*1.65;
  vec3 hdr=texture2D(image,uv).rgb;
  vec3 local=(texture2D(image,uv+vec2(pixel.x,0.)).rgb+
    texture2D(image,uv-vec2(pixel.x,0.)).rgb+
    texture2D(image,uv+vec2(0.,pixel.y)).rgb+
    texture2D(image,uv-vec2(0.,pixel.y)).rgb)*.25;
  hdr.r=texture2D(image,uv+ca).r;
  hdr.b=texture2D(image,uv-ca).b;
  hdr+=clamp((hdr-local)*.39,-hdr*.21,hdr*.25);
  vec4 gi=vec4(0.);
  for(int i=0;i<4;i++){
    vec2 v=vec2(mod(float(i),2.),floor(float(i)/2.))-.5;
    gi+=.25*texture2D(indirect,uv+v*pixel*3.3);
  }
  hdr=hdr*(1.-gi.a)+gi.rgb*sqrt(max(hdr,vec3(.014)))*.83;
  vec4 veil=texture2D(mist,uv);
  hdr=hdr*(1.-veil.a)+veil.rgb;
  float ev=texture2D(meter,vec2(.5)).r;
  vec3 col=hdr*ev*(1.072-.49*r2);
  col=mix(vec3(dot(col,vec3(.238,.657,.105))),col,1.01);
  col=curve(max(col,vec3(0.)));
  col=pow(col,vec3(1.11))+vec3(.0025,.003,.0039);
  col=sRGBTransferOETF(vec4(col,1.)).rgb;
  vec3 hash=fract(vec3(gl_FragCoord.xyx)*.1031+fract(time)*.747);
  hash+=dot(hash,hash.yzx+33.33);
  float grain=fract((hash.x+hash.y)*hash.z)-.5;
  gl_FragColor=vec4(col+grain*.019,1.);
}`
function pass(fragmentShader,uniforms) {
  const mat=new T.ShaderMaterial({fragmentShader,vertexShader:screenVS,uniforms,depthWrite:false,depthTest:false})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.frustumCulled=false
  return quad
}
const target=(w,h,type,params={})=>new T.WebGLRenderTarget(w,h,{type,depthBuffer:false,...params})
export function pipeline(ctx,volume) {
  const {renderer,camera,scene,time}=ctx
  const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
  const type=hdr?T.HalfFloatType:T.UnsignedByteType
  const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const frame=target(1,1,type,{depthBuffer:true,depthTexture,samples:ctx.lite?0:4})
  const gi=target(1,1,type), mist=target(1,1,type)
  let meter=target(1,1,type),prev=target(1,1,type)
  const image={value:frame.texture},pixel={value:new T.Vector2()},frustum={value:new T.Vector2()}
  const clip={value:new T.Vector2(camera.near,camera.far)}
  const indirect=pass(gather,{image,pixel,frustum,clip,zMap:{value:depthTexture}})
  const luminance=pass(meterFS,{previous:{value:null},dt:{value:0},image})
  const film=pass(finish,{time,image,pixel,indirect:{value:gi.texture},meter:{value:null},mist:{value:mist.texture}})
  volume.clip.value.copy(clip.value);volume.depthMap.value=depthTexture
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  function resize(w,h) {
    renderer.setSize(w,h,false)
    frame.setSize(w,h)
    gi.setSize(Math.ceil(w*.5),Math.ceil(h*.5))
    mist.setSize(Math.ceil(w*.55),Math.ceil(h*.55))
    volume.frame.value.set(mist.width,mist.height)
    pixel.value.set(1/w,1/h)
    const k=Math.tan(camera.fov*Math.PI/360)
    frustum.value.set(camera.aspect*k,k)
  }
  let first=true
  function render(dt){
    renderer.info.reset()
    renderer.setRenderTarget(frame); renderer.render(scene,camera)
    camera.layers.set(1)
    renderer.setRenderTarget(mist); renderer.render(scene,camera)
    camera.layers.set(0)
    renderer.setRenderTarget(gi); renderer.render(indirect,ortho)
    luminance.material.uniforms.dt.value=first?10:dt
    luminance.material.uniforms.previous.value=prev.texture
    renderer.setRenderTarget(meter);renderer.render(luminance,ortho)
    film.material.uniforms.meter.value=meter.texture
    renderer.setRenderTarget(null);renderer.render(film,ortho)
    ;[meter,prev]=[prev,meter]
    first=false
  }
  return {resize,render}
}

export function lightRig({scene,renderer,lite}) {
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const sun=new T.DirectionalLight(0xffe0b1,4.33)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(lite?1536:3072)
  const sc=sun.shadow.camera
  Object.assign(sc,{left:-29,right:29,top:29,bottom:-29,near:1,far:156})
  sc.updateProjectionMatrix()
  Object.assign(sun.shadow,{bias:-.00006,normalBias:.026,radius:1.34})
  const ambient=new T.HemisphereLight(0xcee1ff,0xe3c995,.92)
  scene.add(ambient,sun,sun.target)
  const anchor=new T.Vector3(1000,0,0)
  function shadows(p) {
    if(p.distanceToSquared(anchor)<56)return
    anchor.copy(p)
    sun.target.position.copy(p)
    sun.position.copy(p).addScaledVector(new T.Vector3(.67,.507,-.81).normalize(),89)
    renderer.shadowMap.needsUpdate=true
  }
  function bake(){
    const pmrem=new T.PMREMGenerator(renderer)
    const probe=pmrem.fromScene(scene,0,.25,9400,{position:new T.Vector3(-2,3.4,-12),size:256})
    scene.environment=probe.texture; scene.environmentIntensity=.69
    pmrem.dispose()
    renderer.shadowMap.needsUpdate=true
  }
  return {bake,shadows}
}
