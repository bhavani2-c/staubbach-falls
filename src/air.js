import * as T from 'three'
import { rng } from './world.js'

const random = rng(12112)
const lattice = Uint8Array.from({length:256*256},()=>random()*256)
export function noise(x,y) {
  const i=Math.floor(x), j=Math.floor(y)
  let u=x-i,v=y-j
  u=u*u*(3-2*u); v=v*v*(3-2*v)
  const a=(j&255)*256, b=((j+1)&255)*256, c=i&255, d=(i+1)&255
  return ((lattice[a+c]*(1-u)+lattice[a+d]*u)*(1-v)+(lattice[b+c]*(1-u)+lattice[b+d]*u)*v)/255
}
export function fbm(x,y,N=5,fall=.51) {
  let s=0,k=1
  for(let i=0;i<N;i++){
    s+=(noise(x,y)-.5)*k
    const u=x*1.83+y*.91+19.1
    y=y*1.83-x*.91+11.3; x=u; k*=fall
  }
  return s
}
const nt = new T.DataTexture(lattice,256,256,T.RedFormat)
nt.wrapS=nt.wrapT=T.RepeatWrapping
nt.magFilter=nt.minFilter=T.LinearFilter
nt.needsUpdate=true
export const solar = new T.Vector3(.384,.579,-1).normalize()
export const airUniforms = {uNoise:{value:nt},solar:{value:solar}}
export const airGLSL = /* glsl */`
uniform sampler2D uNoise;
uniform vec3 solar;
float n2(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  return textureLod(uNoise,(i+f*f*(3.-2.*f)+.5)/256.,0.).r;
}
const mat2 turn=mat2(1.83,-.91,.91,1.83);
float fractal(vec2 uv) {
  float f=n2(uv)*.511;
  uv=turn*uv; f+=n2(uv)*.255;
  uv=turn*uv; f+=n2(uv)*.134;
  uv=turn*uv; f+=n2(uv)*.067;
  uv=turn*uv; f+=n2(uv)*.033;
  return f;
}
vec3 air(vec3 col,vec3 p) {
  vec3 delta=p-cameraPosition;
  float dis=length(delta);
  float mu=max(0.,dot(delta/dis,solar));
  float h=max(0.,(p.y-40.)*.0015);
  float tau=dis*(.000068+.000105*exp(-h))/(1.+dis*.00054);
  vec3 fog=vec3(.305,.47,.73)+vec3(.48,.3,.1)*pow(mu,8.);
  return mix(col,fog,1.-exp(-tau*vec3(.90,.98,1.12)));
}
`

export function buildSky({scene,time}) {
  // A high, thin cirrus deck and lower wind-advected cumulus banks.
  const mat=new T.ShaderMaterial({
    uniforms:{...airUniforms,time},depthWrite:false,side:T.BackSide,
    vertexShader:/* glsl */`
    varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
    fragmentShader:airGLSL+/* glsl */`
    varying vec3 ray;
    uniform float time;
    float clouds(vec2 p) {
      vec2 q=p+vec2(.38,.55)*fractal(p*1.7);
      float w=fractal(q);
      w+=.14*(fractal(p*9.)-.5);
      return w;
    }
    void main() {
      vec3 r=normalize(ray);
      float h=max(0.,r.y);
      float mu=clamp(dot(solar,r),0.,1.);
      vec3 sky=mix(vec3(.69,.88,1.08),vec3(.024,.185,.51),1.-exp(-h*4.2));
      sky*=1.-.37*h;
      vec2 uv=r.xz/(h+.04)+vec2(time*.0014,0.);
      float cirrus=smoothstep(.42,.84,fractal(uv*vec2(2.,5.)));
      sky+=vec3(.036,.043,.057)*cirrus;
      float cusp=exp(-8.*length(r-solar+vec3(.072,-.014,-.023)));
      float bank=.734-.54*cusp-.076*(1.-smoothstep(.05,.28,h));
      vec2 p=uv*2.3+vec2(16.5,-19.7);
      float f=clouds(p);
      float cover=smoothstep(bank-.042,bank+.036,f)*smoothstep(.025,.125,h);
      float wh=clamp((f-clouds(p+vec2(.025,.047)))*3.9+.54,0.,1.);
      vec3 cloud=mix(vec3(.52,.56,.623),vec3(1.45,1.39,1.32),wh);
      sky=mix(sky,cloud,cover);
      sky+=vec3(1.,.71,.42)*(.164*pow(mu,12.)+1.03*pow(mu,180.)+4.1*pow(mu,1170.));
      sky+=vec3(10.,8.5,5.)*smoothstep(.99990,.999986,mu);
      gl_FragColor=vec4(sky,1.);
    }`
  })
  const sky = new T.Mesh(new T.BoxGeometry(1,1,1),mat)
  sky.name='Alpine sky'
  sky.frustumCulled=false
  sky.renderOrder=5
  scene.add(sky)
}
