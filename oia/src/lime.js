import * as T from 'three';

// Periodic noise octaves. Keep the grouting, flaking boundary, aggregate and
// tool marks separate so that light can pick up relief even on a white surface.
function mortarTexture() {
  const n=1024, mask=n-1, out=new Uint8Array(n*n*4);
  let s=30912;
  function rnd(){s=Math.imul(1664525,s)+1013904223>>>0;return s/4294967296}
  const grids=[];
  for(let p=2;p<=n;p*=2){
    const a=Float32Array.from({length:p*p},()=>rnd()-.5), m=p-1, k=p/n;
    grids.push((x,y)=>{
      x*=k; y*=k;
      const i=x|0,j=y|0;
      let u=x-i, v=y-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
      const e=i&m, f=(i+1)&m, r=(j&m)*p,l=((j+1)&m)*p;
      return (a[r+e]*(1-u)+a[r+f]*u)*(1-v)+(a[l+e]*(1-u)+a[l+f]*u)*v;
    });
  }
  const b=(x)=>Math.max(0,Math.min(255,Math.round(x*255)));
  const [g0,g1,g2,g3,g4,g5,g6,g7,g8,g9]=grids;
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++){
    const a=g0(x,y), c=g1(x,y), j=g2(x,y),l=g3(x,y), i=g4(x,y),
      f=g5(x,y),h=g6(x,y),g=g7(x,y),d=g8(x,y),z=g9(x,y);
    const grain=rnd()-.5, warp=g4((x*2+20*h+n)&mask,(y+35*a+n)&mask);
    const foundation=.32*a+.42*c+.32*j+.23*l+.15*i+.09*f+.07*h+.04*g+.03*d;
    const fracture=Math.abs(.48*j+.33*l+.23*i+.18*f+.08*h+.04*g+.015*d);
    const pores=Math.max(0,g*.55+d*.65+z*.32+grain*.5-.375);
    const grit=.22*i+.25*f+.27*h+.34*g+.21*d+.15*z+.15*grain;
    out[k++]=b(.5+foundation+grit*.12);
    out[k++]=b(.5+grit*.81+.13*warp+.14*l-pores);
    out[k++]=b(.5+grit*.4+grain*.22+.15*foundation+.26*warp-Math.max(0,.022-fracture)*6-pores);
    out[k++]=b(.5+.18*a+.43*c+.27*j+.22*l+.10*i+.13*f+.09*h+.05*g+.05*d+.045*grain);
  }
  const tex=new T.DataTexture(out,n,n);
  tex.minFilter=T.LinearMipMapLinearFilter; tex.magFilter=T.LinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
}

// Each fissure is a branching random walk. Its taper remains filterable in
// the distance, unlike a threshold on high-frequency noise in the fragment shader.
function fissures(){
  const c=document.createElement('canvas');c.width=c.height=1024;
  const a=c.getContext('2d');
  a.fillStyle='white';a.fillRect(0,0,1024,1024);
  let state=12934;
  const u=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  function crack(x,y,dir,thick,n){
    let theta=dir;
    for(let i=0;i<n;i++){
      const v=1-i/n;
      const length=2+u()*8;
      theta+=.25*(dir-theta)+(u()-.5)*1.65;
      let dx=x+Math.sin(theta)*length,dy=y+Math.cos(theta)*length;
      a.lineWidth=thick*(.26+.74*v);
      a.strokeStyle='rgba(42,29,20,'+(.33+u()*.56)+')';
      a.beginPath();a.moveTo(x,y);a.lineTo(dx,dy);a.stroke();
      if(n>9&&u()<.077)crack(dx,dy,theta+(u()>.5?1.2:-1.2),thick*.69,n*.42);
      x=dx;y=dy;
    }
  }
  a.lineCap='round';
  for(let i=0;i<19;i++)crack(110+u()*800,110+u()*800,u()*6.28,.56+u()*1.1,5+u()*28);
  for(let i=0;i<1700;i++){
    const x=u()*1024,y=u()*1024,r=.28+u()**5*2.58;
    a.fillStyle='rgba(52,30,22,'+(.08+u()*.55)+')';
    a.beginPath();a.ellipse(x,y,r*.69,r,u()*3.14,0,6.283);a.fill();
  }
  const t=new T.CanvasTexture(c);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
  return t;
}

const weatherGLSL=`
uniform sampler2D limeGrain,fractures;
uniform vec4 masonry;
vec4 wallSample(vec3 p,vec3 w) {
  return texture2D(limeGrain,p.zy)*w.x+texture2D(limeGrain,p.xz)*w.y+texture2D(limeGrain,p.xy)*w.z;
}
vec3 trowel(vec3 pos, vec3 n, float h) {
  vec3 dx=dFdx(pos),dy=dFdy(pos);
  vec3 a=cross(dy,n),b=cross(n,dx);
  float det=dot(dx,a);
  return normalize(max(1e-12,abs(det))*n-sign(det)*(dFdx(h)*a+dFdy(h)*b));
}
`;
const weatherResult=`
vec3 wallPos=cameraPosition-inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
vec3 wallN=abs(inverseTransformDirection(normal,viewMatrix));
vec3 w=wallN*wallN;w*=w;w/=max(.0001,dot(w,vec3(1.)));
vec3 p=wallPos*masonry.x;
vec4 m=wallSample(p,w);
vec3 fp=p*.861+vec3(.049*m.a,.05*m.r,.039*m.a);
float cracks=1.-dot(w,vec3(texture2D(fractures,fp.zy).r,texture2D(fractures,fp.xz).r,texture2D(fractures,fp.xy).r));
cracks*=min(1.,masonry.w*.72);
vec4 small=wallSample(p*4.73+vec3(.34,.28,.42),w);
vec4 stains=wallSample(p*vec3(.69,.31,.69)+vec3(3.97,.08,.63),w);
float pit=max(0.,.25-small.g);
float grain=(m.g-.5)+.48*(small.b-.5);
float bruise=m.a+.32*(stains.a-.5)+.11*(small.g-.5)+.1*grain;
float mineral=smoothstep(.58,.83,stains.r+grain*.24+small.r*.035);
float loss=smoothstep(.717,.747,bruise)*masonry.y;
float edge=smoothstep(.683,.727,bruise)*masonry.y;
float wear=smoothstep(.53,.92,stains.a+.17*m.r);
float grit=masonry.w*((m.b-.5)*.30+grain*.24+(m.r-.5)*.34+(stains.r-.5)*.21-.68*pit);
diffuseColor.rgb*=clamp(1.+grit,.35,1.48)*(1.-.74*cracks);
float aging=clamp(masonry.y*.83,0.,1.);
float waterline=exp(-4.1*max(0.,wallPos.y+min(6.6,max(-1.6,-.356*wallPos.z))));
diffuseColor.rgb*=1.-aging*waterline*vec3(.179,.229,.252)*(1.18+2.3*grain);
diffuseColor.rgb*=1.-masonry.y*(mineral*vec3(.078,.117,.144)+wear*vec3(.09,.14,.19)+edge*vec3(.075,.105,.136));
diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.31,.263,.24),vec3(.726,.59,.51),m.g),loss);
float relief=.0021*(m.r-.5)+.0023*(m.g-.5)+.00086*(small.g-.5)+.00053*(small.b-.5)-.0032*loss-.00085*edge-.00096*pit-.0019*cracks;
float dd=length(vViewPosition);
normal=trowel(-vViewPosition,normal,relief*masonry.z*(1.-.76*smoothstep(7.,30.,dd)));
float polish=step(2.1,masonry.w)*exp(-2.2*abs(wallPos.x+.37*sin(wallPos.z*.51)));
roughnessFactor=clamp(roughnessFactor+grain*.23+loss*.15-polish*.23,.22,1.);
`;

// Texturing in metres keeps plaster continuous across the seams of the vaults.
export function makeMaterials() {
  const lime=mortarTexture(),lines=fissures();
  function mat(color,r,scale,chips,bump,mottle){
    const m=new T.MeshStandardMaterial({color,roughness:r});
    m.customProgramCacheKey=()=>'pumice';
    m.onBeforeCompile=shader=>{
      shader.uniforms.limeGrain={value:lime};
      shader.uniforms.fractures={value:lines};
      shader.uniforms.masonry={value:new T.Vector4(scale,chips,bump,mottle)};
      shader.fragmentShader=weatherGLSL+shader.fragmentShader.replace('#include <normal_fragment_maps>',weatherResult);
    };
    return m;
  }
  const M={
    white:mat(0xf7eee2,.91,.47,.37,.76,.61),
    chalk:mat(0xfff9ef,.9,.52,.16,.71,.42),
    sand:mat(0xead7bc,.92,.49,.72,.92,.95),
    lime:mat(0xfff6e9,.89,.423,1,1.38,.875),
    render:mat(0xf4e6d3,.9,.36,1.14,1.39,1.15),
    mortar:mat(0xead8bf,.96,.57,.94,1.08,1.3),
    stone:mat(0xcab398,.87,.65,.44,1.46,1.43),
    rock:mat(0x675348,.97,.044,.88,13,2.25),
    blue:mat(0x046aa5,.51,.32,.042,.145,.35),
    iron:new T.MeshStandardMaterial({color:0x4c3830,roughness:.61,metalness:.7}),
    paving:mat(0xffffff,.63,.822,.6,2.57,2.51),
    edging:mat(0xf8ebda,.86,.53,.84,1.29,1.02)
  };
  M.paving.vertexColors=true;
  return M;
}
