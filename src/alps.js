import * as T from 'three'
import { ground, clamp, smooth, rng } from './world.js'
import { noise, fbm, airGLSL, airUniforms } from './air.js'

const {sin,cos,max,min,abs,exp,sqrt,pow}=Math
const gaussian=(x,w)=>exp(-(x*x)/(w*w))
const rockMaps = {}
for(const [name,id] of Object.entries({stone:'rock_face_03',layers:'cliff_side'})){
  for(const kind of ['diff','nor_gl']){
    let map=new T.TextureLoader().load('./textures/'+id+'-'+kind+'.webp')
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.anisotropy=4
    rockMaps[name+(kind==='diff'?'Map':'Norm')]={value:map}
  }
}
const vertexShader=/* glsl */`
varying vec3 p,N;
attribute vec3 geology;
varying vec3 geo;
void main(){
  p=position;
  N=normal;
  geo=geology;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const common=airGLSL+/* glsl */`
varying vec3 p,N,geo;
uniform sampler2D stoneMap,layersMap,stoneNorm,layersNorm;
float value(vec3 c){return dot(c,vec3(.35,.50,.15));}
float band(float x){return abs(fract(x)-.5)*2.;}
`
function surface(nx,ny,point,mat,invert=false) {
  const geo=new T.BufferGeometry()
  const xyz=new Float32Array((nx+1)*(ny+1)*3), attrs=new Float32Array(xyz.length)
  const index=xyz.length/3<65536?new Uint16Array(nx*ny*6):new Uint32Array(nx*ny*6)
  let m=0
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
    const a=i+j*(nx+1)
    const pt=point(i/nx,j/ny,i,j)
    xyz.set(pt.slice(0,3),a*3);attrs.set(pt.slice(3),a*3)
    if(i<nx && j<ny){
      const b=a+1,c=a+nx+1,d=c+1
      index.set(invert?[a,c,b,c,d,b]:[a,b,c,c,b,d],m); m+=6
    }
  }
  geo.setIndex(new T.BufferAttribute(index,1))
  geo.setAttribute('position',new T.BufferAttribute(xyz,3))
  geo.setAttribute('geology',new T.BufferAttribute(attrs,3))
  geo.computeVertexNormals()
  return new T.Mesh(geo,mat)
}

// Irregular ridgelines are the upper envelope of intersecting radial spurs.
// Ridged noise runs down the prevailing drainage direction.
const peaks=[
 [-3010,3280,1910,1.02,.67],[-2430,2850,1460,1.08,.82],[-1950,2940,1550,.92,.83],
 [-1380,3230,1195,.78,.71],[-1125,3260,1230,1.32,.79],[-840,3050,1190,1.06,.8],
 [-636,3280,1115,.97,.77],[-456,3350,1110,.79,.65],[-237,3320,1000,.95,.68],
 [54,2880,1020,.95,.79],[450,3150,1120,.84,.65],[960,3400,1320,1.18,.73],
 [1400,3000,1180,.85,.7],[2100,3000,1520,.86,.81],[2900,3200,1720,.96,.79]
]
function ridge(x,d) {
  const u=x+86*fbm(x*.002,d*.002,3)
  let h=-600
  for(const [px,pd,e,w,f] of peaks){
    const a=(u-px+(d-pd)*.32)*w,b=(pd-d)*f
    h=max(h,e-sqrt(a*a+b*b))
  }
  let k=180
  for(let j=0;j<7;j++){
    const f=abs(noise((x+.29*d)/(k*1.04),d/(k*1.7))-.5)
    h+=k*(.13-f)*1.42; k*=.52
  }
  return max(55+fbm(x*.005,d*.004)*76,h)
}
function peaksAndFoothills(scene) {
  const snowMat=new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{...rockMaps,...airUniforms},vertexShader,
    fragmentShader:common+/* glsl */`
    void main(){
      vec3 normal=normalize(N);
      vec2 uv=vec2(p.x-p.z*.13,p.y-p.z*.38);
      float grain=value(texture2D(stoneMap,uv*.009).rgb);
      float grain2=value(texture2D(layersMap,uv*.003+vec2(p.y*.0019,p.x*.0007)).rgb);
      vec3 n=texture2D(stoneNorm,uv*.007).xyz*2.-1.;
      float rough=1.55*(grain+grain2-.936);
      float high=smoothstep(235.,835.,p.y+rough*180.);
      float snow=normal.y+rough*.49+.3*n.y+high*.52+geo.z*.09;
      float field=fractal(vec2(uv.x*.009,p.y*.022+uv.x*.0014));
      float mass=smoothstep(.94,1.048,snow+field*.35-.154)*smoothstep(218.,606.,p.y+rough*195.);
      vec3 sn=normalize(normal+n*.16);
      float light=clamp(dot(sn,normalize(vec3(.87,.57,.17)))*1.08+.11,0.,1.);
      light*=mix(.06,1.,smoothstep(-75.,5.,geo.x));
      float chalk=.41+.38*grain+.3*grain2;
      vec3 bare=vec3(.264,.22,.19)*pow(max(.3,chalk),4.1)*(.65+.46*normal.y);
      bare=mix(vec3(.037,.067,.048)*(.65+grain2),bare,smoothstep(150.,510.,p.y+rough*200.));
      vec3 col=mix(bare,vec3(.83,.848,.854)*(.81+rough*.33+.29*field),mass);
      col*=vec3(.245,.351,.485)*(.65+normal.y*.39)+vec3(1.63,1.39,1.22)*light;
      col+=vec3(.069,.052,.034)*mass;
      float foothills=1.-smoothstep(130.,448.,p.y+field*130.-45.);
      float shade=fractal(uv*.0031);
      vec3 woods=mix(vec3(.014,.038,.029),vec3(.193,.214,.067),smoothstep(.26,.71,shade));
      vec3 lower=mix(woods,vec3(.29,.25,.205),smoothstep(.48,.83,1.-normal.y+rough*.63));
      col=mix(col,lower*(.28+light*1.65+.18*field)*pow(grain*1.9,2.4),foothills);
      gl_FragColor=vec4(air(col,p),1.);
    }`
  })
  const range=surface(580,203,(u,v)=> {
    const x=(u-.5)*5900-350,d=1010+v*2680
    const y=ridge(x,d)*.90
    return [x,y,-d,0,0,noise(x*.009,d*.01)]
  },snowMat)
  // Bake the ridge shadows along the dominant direction of the late sun.
  const pos=range.geometry.attributes.position,attr=range.geometry.attributes.geology
  for(let j=0;j<=203;j++){
    let horizon=-500
    for(let i=580;i>=0;i--){
      const id=i+581*j,h=pos.getY(id)
      attr.setX(id,clamp(h-horizon,-240,28))
      horizon=max(horizon,h)-8.3
    }
  }
  range.name='Jungfrau massif'
  scene.add(range)
  const back=range.clone()
  // Rear range needs world-space positions for haze too.
  back.geometry=range.geometry.clone()
  back.geometry.rotateY(Math.PI); back.geometry.scale(1,.79,1)
  scene.add(back)
}

const wallShader=common+/* glsl */`
void main(){
  float side=geo.x;
  vec3 norm=normalize(N);
  // Sample in oblique strata coordinates, even across overhangs.
  vec2 q=vec2(p.z*side*.68+p.x*.78,p.y);
  float chaos=fractal(q*.035);
  float off=chaos-.5;
  float strata=p.y+sin(p.z*.019)*5.+p.z*.108+off*3.6;
  vec2 uv=vec2(q.x-.061*q.y+1.7*off,strata);
  vec2 block=uv*vec2(.0088,.0059);
  vec2 shelf=vec2(q.x-.2*q.y,strata)*vec2(.0067,.0105);
  vec2 fine=vec2(p.z*side+q.x*.24,p.y-p.z*.2)*.047;
  vec2 wall=vec2(p.x*.64-p.y+.03*strata,p.z*side+.04*p.y);
  vec2 macro=wall*vec2(.009,.015);
  float coarse=value(texture2D(stoneMap,block).rgb);
  float bedding=value(texture2D(layersMap,shelf).rgb);
  float vein=value(texture2D(stoneMap,fine).rgb);
  float cracks=value(texture2D(layersMap,macro).rgb);
  vec3 rockN=texture2D(stoneNorm,block).rgb*2.-1.;
  vec3 layerN=texture2D(layersNorm,shelf).rgb*2.-1.;
  vec3 smallN=texture2D(stoneNorm,fine).rgb*2.-1.;
  vec3 fissureN=texture2D(layersNorm,macro).rgb*2.-1.;
  vec2 slopes=rockN.xy*.82+layerN.xy*.74+smallN.xy*.66+fissureN.yx*.84;
  vec3 s=normalize(norm+vec3(.11*slopes.x,slopes.y,side*slopes.x));
  float val=clamp(.32*coarse+.27*bedding+.18*vein+.23*cracks,.02,1.);
  float streak=p.z+.38*p.x+.061*p.y+off*2.4;
  float lines=fractal(vec2(streak*.085,p.y*.005));
  float wet=smoothstep(.496,.702,lines);
  wet+=.33*smoothstep(.55,.66,fractal(vec2(streak*.45,p.y*.009)));
  float joints=1.-smoothstep(.006,.033,band(strata*.047+off*.3));
  float moss=geo.y;
  moss+=.87*smoothstep(.38,.73,s.y+off*.67)*smoothstep(.23,.66,chaos);
  float base=1.-smoothstep(20.,90.,abs(p.z+520.)+(p.y*.29));
  base*=max(0.,side);
  float damp=max(base,wet*.71);
  vec3 dry=mix(vec3(.379,.361,.362),vec3(.61,.516,.393),smoothstep(.44,.69,chaos));
  vec3 mineral=mix(dry,vec3(.045,.05,.058),min(1.,damp));
  mineral*=pow(val*2.21,4.24)*(.85+1.14*off)*(1.-joints*.42);
  mineral=mix(mineral,vec3(.032,.056,.022)*(val*2.+off*.8),
                smoothstep(.33,1.,moss)*(1.-base));
  vec2 spill=(p.zy-vec2(-521.,218.))/vec2(113.,146.);
  float hot=exp(-dot(spill,spill))*max(0.,side);
  float ndl=clamp(dot(s,normalize(vec3(.76,.42,-.55)))+.085,0.,1.);
  float rim=clamp(dot(s,normalize(vec3(-.66,.45,-.35))),.03,1.);
  float bounce=.74+.31*norm.y;
  float occl=mix(.32,1.,smoothstep(-.36,.53,geo.z));
  float sun=1.-smoothstep(.44,.66,fractal(q*.006+8.));
  vec3 color=mineral*(vec3(.30,.397,.55)*bounce*occl+
           vec3(1.62,1.26,.85)*ndl*(.38+.79*sun)+
           (hot*.92+max(0.,side)*.38)*rim*vec3(1.34,.93,.61));
  vec3 view=normalize(cameraPosition-p);
  color+=vec3(.17,.22,.29)*pow(max(0.,dot(s,normalize(view+solar))),23.)*damp;
  color+=vec3(.23,.098,.018)*hot*(.11+rim);
  gl_FragColor=vec4(air(color,p),1.);
}`
function cliffProfile(side,d) {
  let f=fbm(d/139,side*12.1,6)
  let right=side>0
  const waterfall=right?gaussian(d-520,48):0
  let crest=right? 365+89*cos(.0069*d+.43)+41*f-61*gaussian(d-850,226)
                 : 222+27*cos(.012*d-.7)+42*f+54*gaussian(d-674,108)-32*gaussian(d-400,159)
  crest+=(309-crest)*waterfall+ (noise(d*.16,33)-.5)*5
  const bend=smooth(510,1360,d)
  const center=-337*bend
  let edge=(right?233:275)+42*cos(d*.012+side*.75)+37*fbm(d*.01,side*11)
  edge+=(212-edge)*waterfall
  let bank=(right?100:123)+21*f
  bank*=1-.92*gaussian(d-520,90)*(right?1:0)
  const foot=right?114+52*cos(.018*d+.7):83+28*sin(d*.026)
  return {d,side,edge,center,crest,bank,waterfall,foot}
}
function cliffPoint(profile,t) {
  const {d,side,edge,center,crest,bank,waterfall,foot}=profile
  let y=-11.+(crest+11)*t
  const w=1-smooth(-10,foot+20,y)
  const q=d+14*side+.036*y
  let drift=fbm(q*.007,y*.008,4)*21 + fbm(q*.038,y*.009,5)*8
  drift+=3.7*fbm(q*.115,y*.052,3)
  const joint=abs(noise(q*.022,y*.003+side*27)-.5)
  drift+=min(10,joint*65)
  drift+=4*noise(d*.005,y*.048+d*.01)+1.7*fbm(q*.133,y*.12,3)
  drift-=8
  const cut=(sin(t*3.14)*18+10*(1-t))*waterfall
  const lip=waterfall*smooth(.82,1,t)
  let x=edge-bank*w+drift*(1-.72*waterfall)*(1-lip)+cut
  return [center+x*side,y,-d,side,w*1.65*(1.-waterfall),-drift*.06]
}
// A folded, wooded spur between the meadow and the high glacier. A lower
// saddle on its axis leaves a line of sight down the U-shaped valley.
function foothills(scene,trees){
  function relief(x,d){
    const gap=Math.abs(x+284+83*Math.sin(.005*d))
    const height=106+Math.min(gap*.62,353)+fbm(x*.005,d*.006,6)*109
    const crest=1440+98*sin(x*.008)+fbm(x*.006,8)*60
    return -8+height*gaussian(d-crest,288)+22*fbm(x*.03,d*.036,4)
  }
  const mat=new T.ShaderMaterial({uniforms:{...airUniforms,...rockMaps},vertexShader,
    fragmentShader:common+/* glsl */`
    void main(){
      vec3 n=normalize(N);
      vec2 uv=p.xz+vec2(.32,-.42)*p.y;
      float fold=fractal(uv*.009);
      float stony=value(texture2D(layersMap,uv*.0098).rgb);
      float groves=fractal(uv*.048);
      float lit=smoothstep(.1,.94,dot(n,normalize(vec3(.88,.66,-.14))));
      vec3 turf=mix(vec3(.013,.042,.025),vec3(.18,.208,.061),smoothstep(.44,.74,fold));
      vec3 stone=vec3(.46,.408,.33)*pow(stony*2.2,3.7);
      vec3 albedo=mix(turf,stone,smoothstep(.58,.86,1.-n.y+.29*groves));
      vec3 col=albedo*(vec3(.21,.32,.44)+vec3(1.56,1.33,.87)*lit)*(.52+groves);
      gl_FragColor=vec4(air(col,p),1.);
    }`})
  const m=surface(247,108,(u,v)=>{
    const x=u*1650-1160,d=888+872*v
    return [x,relief(x,d),-d,0,0,0]
  },mat)
  scene.add(m)
  let rand=rng(984)
  for(let i=0;i<6800;i++){
    let x=rand()*1270-948,d=916+rand()*575,h=relief(x,d)
    if(h<57||h>218||noise(x*.015,d*.015)<.32)continue
    trees.push([x,h-3,-d,8+14*rand(),false])
  }
}

export function buildAlps({scene}) {
  peaksAndFoothills(scene)
  const material=new T.ShaderMaterial({vertexShader,fragmentShader:wallShader,
    uniforms:{...rockMaps,...airUniforms},side:T.DoubleSide})
  const trees=[]
  foothills(scene,trees)
  const random=rng(719)
  for (let side of [-1,1]) {
    const segments=[[-940,-120,145,118],[-120,341,189,118],[341,681,277,118],[681,1540,199,118]]
    for (const [a,b,n,m] of segments) {
      const profiles=Array.from({length:n+1},(_,i)=>cliffProfile(side,a+(b-a)*i/n))
      const mesh=surface(n,m,(_,t,i)=>cliffPoint(profiles[i],t),material,side>0)
      mesh.name=side>0?'Staubbach limestone':'East wall'
      scene.add(mesh)
      for(let i=0;i<(b-a)*13.5;i++){
        const d=a+(b-a)*random(),pr=cliffProfile(side,d)
        const rim=random()<.18
        let t=rim?.996:random()*.57
        const [x,y,z,,moss]=cliffPoint(pr,t)
        if(!rim && (moss<.23+random()*.44||y<ground(x,z)+2))continue
        if(side>0 && abs(d-520)<(rim?5:47))continue
        trees.push([x-side*(rim?-.05:1.4),y-(rim?1:2),z,(rim?3:5)+random()*(rim?6:9),random()<.32&&!rim])
      }
    }
  }
  return trees
}
