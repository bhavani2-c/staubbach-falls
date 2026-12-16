import { spruce } from './spruce.js'
import { orchard } from './orchard.js'
import * as T from 'three'
import { smooth, clearance, roadDistance, rng } from './world.js'
import { noise, airGLSL, airUniforms } from './air.js'
const {PI, cos, sin, pow, sqrt, max, min, abs}=Math

// Draw individual fascicles in local branch space. These are only used for
// forest-scale trees. Each tree is a pair of intersecting fixed vertical fans.
function canopyAtlas(){
  const canvas=document.createElement('canvas'), g=canvas.getContext('2d')
  canvas.width=2048;canvas.height=1024
  const rand=rng(1931)
  function line(x,y,x2,y2,w,col){
    g.lineWidth=w; g.strokeStyle=col
    g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()
  }
  function leaf(x,y,s,c){
    g.fillStyle=c
    g.beginPath();g.ellipse(x,y,s,s*.68,rand()*3,0,6.29);g.fill()
  }
  const fir=['#111e17','#15281d','#192b21','#203425','#2c3e28','#344725','#465730','#69733c','#848344']
  const ash=['#152116','#1b2913','#273619','#32441d','#3d5125','#4b6127','#5e722d','#7c8a38','#a2a549']
  const rad=()=>rand()*2*PI
  for(let i=0;i<8;i++){
    g.save();g.translate(i%4*512, i>=4?512:0)
    g.beginPath();g.rect(2,2,508,508);g.clip()
    const broad=i>3
    const offset=rand()*20-10
    const stem=y=>256+offset*(1-y/512)+2*sin(y*.017)
    for(let j=0;j<34;j++){
      const y=512-15*j
      line(stem(y),y,stem(y-16),y-16,1+(broad?20:11)*y/512,'#362b20')
    }
    if(!broad){
      const drop=rand()*21+12
      const spread=.74+rand()*.31
      for(let j=0;j<215;j++){
        let k=rand(),y=11+k*421
        const a=rad(),sun=max(.05,cos(a-.5))*.83+.25*rand()
        const x=stem(y),len=(.53+.47*rand())*(6+203*pow(k,.68))*spread
        const dx=cos(a)*len,dy=sin(a)*len*.075+drop*sqrt(k)
        const tone=1+(1-k)*1.4+sun*1.6
        line(x,y,x+dx,y+dy,1+k,fir[0])
        for(let s=0;s<38;s++){
          let l=s/38,px=x+dx*l,py=y+dy*l+6*sin(l*4)
          let w=2+rand()*9+(1-l)*12
          const c0=min(8,Math.floor(tone+rand()*.9+l*sun*1.3))
          const tx=px+(rand()-.5)*22,ty=py+(rand()-.18)*w
          line(px,py,tx,ty,1+rand()*5,fir[c0])
          line(px,py,px+6*cos(a),py-w*.29,1.5+rand()*2,fir[min(8,c0+1)])
          if(rand()>.53)leaf(px+2,py-3,rand()*3+1,fir[min(8,c0+2)])
        }
      }
    } else {
      let sprays=[]
      function branch(x,y,len,angle,level){
        const a=angle+rand()*.28-.14
        const px=x+Math.sin(a)*len,py=y-Math.cos(a)*len
        line(x,y,px,py,level*1.6+.7,'#372d1d')
        if(level>0) {
          branch(px,py,len*(.62+.21*rand()),a*.67-.26-rand()*.52,level-1)
          branch(px,py,len*(.63+.18*rand()),a*.68+.22+rand()*.48,level-1)
        }else sprays.push([px,py,16+rand()*30])
      }
      for(let j=0;j<14;j++) {
        let t=j/14
        branch(stem(403-t*192),403-t*192,54+rand()*26-t*12,(j%2?1:-1)*(.4+rand()*.78)*(1-t*.42),4)
      }
      for(const [px,py,s] of sprays){
        const light=1.15+rand()*2.1+(px-py)*.0045
        leaf(px,py,s*.76,ash[1])
        for(let m=0;m<126;m++){
          const a=rad(),r=s*sqrt(rand()),x=r*cos(a),y=r*sin(a)
          const h=light+(x-y)/s*1.3+rand()*2.55
          leaf(px+x,py+y,1.6+rand()*4.8,ash[max(0,min(8,Math.floor(h)))])
        }
      }
    }
    g.restore()
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}
export function buildForest({scene,time,surface:ground},trees){
  scene.userData.obstacles=[]
  const rand=rng(2267)
  const patches=[], firs=[]
  function add(x,z,h,broad){
    const y=ground(x,z)
    if(z<76 && z> -619 && roadDistance(x,z)<36){
      firs.push([x,y-.42,z,h])
      scene.userData.obstacles.push([x,z,.42])
    }else trees.push([x,y-.52,z,h,broad])
    if(abs(x)<80&&z>-150) patches.push([x,y,z,h,broad])
  }
  for(let i=0;i<20110;i++){
    const x=rand()*615-320,z=rand()*1810-1260
    const dist=abs(x+smooth(620,1480,-z)*205)
    if(dist<67+33*sin(z*.035+x*.015)&&z>-625&&z<234)continue
    if(dist>275 || Math.hypot(x-193,z+520)<40 || clearance(x,z)<9)continue
    if(noise(x*.019,z*.019)+.56*noise(x*.066,z*.057)<.51)continue
    add(x,z,6+rand()*16,rand()<.21)
  }
  const orchards=[
    [-36,-7,9],[-43,-11,7],[-40,-38,6.4],[-48,-46,5.3],
    [-9,-56,6],[-5.6,-51,4.4],[5.1,-42,4.8],[8.8,-37,4.2],
    [21.5,-34,7],[23,-32,12.3],[29,-18,12],[24,-13,7],
    [16,-5,6],[-14,21,10],[25,17,10],[-41,15,16],[-31,-18,4],
    [21,-91,12],[13,-83,7],[-19,-72,10],[-36,-60,11]
  ]
  orchard({scene,time,surface:ground},orchards)
  for(const [x,z,h] of orchards)patches.push([x,ground(x,z),z,h,1])
  for(let i=0;i<385;i++){
    const x=rand()*238-120,z=rand()*625-558
    if(abs(x)<17||z>-88 || clearance(x,z)<7 || (abs(x)<37&&z>-160)) continue
    add(x,z,4+rand()*10,rand()>.42)
  }
  spruce(scene,firs)
  const plane=new T.PlaneGeometry(1,1)
  plane.translate(0,.5,0)
  const mat=new T.ShaderMaterial({
    uniforms:{...airUniforms,atlas:{value:canopyAtlas()}},side:T.DoubleSide,
    vertexShader:/* glsl */`
    varying vec2 vUv;
    varying vec3 p,vColor;
    void main(){
      vUv=uv;
      vColor=instanceColor;
      p=(instanceMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:airGLSL+/* glsl */`
    varying vec2 vUv;
    varying vec3 p,vColor;
    uniform sampler2D atlas;
    void main(){
      vec2 uv=(vec2(mod(vColor.z,4.),floor(vColor.z*.25))+vUv)*vec2(.25,.5);
      vec4 tex=texture2D(atlas,uv);
      if(tex.a<.39)discard;
      vec3 col=tex.rgb*mix(vec3(.68,.79,.85),vec3(1.33,1.15,.92),vUv.y);
      col*=vColor.x*vec3(1.,vColor.y,1.);
      col+=vec3(.003,.007,.008);
      gl_FragColor=vec4(air(col,p),1.);
    }`
  })
  const batches=new Map(), obj=new T.Object3D()
  for(const t of trees){
    const id=Math.floor(t[0]/140)*100+Math.floor(t[2]/140)
    if(!batches.has(id))batches.set(id,[])
    batches.get(id).push(t)
  }
  for(const set of batches.values()){
    const m=new T.InstancedMesh(plane,mat,set.length*2)
    let idx=0
    for (const [x,y,z,h,broad] of set){
      const angle=rand()*PI, w=h*(broad?.92:.545)*(.86+rand()*.34)
      const tone=(.69+rand()*.53)*(.77+noise(x*.04,z*.03)*.57)
      const color=new T.Color(tone,.89+.2*rand(),Math.floor(rand()*4)+(broad?0:4))
      for(let p=0;p<2;p++){
        obj.rotation.y=angle+p*PI/2
        obj.scale.set(w,h,1)
        obj.position.set(x,y,z); obj.updateMatrix()
        m.setColorAt(idx,color); m.setMatrixAt(idx++,obj.matrix)
      }
    }
    m.name='Spruce and sycamore';scene.add(m)
  }
  // Ground contact fades at the outer leaves of the canopy.
  const ao=new T.ShaderMaterial({
    vertexShader:`varying vec2 v;
    void main(){ v=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 v;
    void main(){gl_FragColor=vec4(.015,.017,.012,.64*(1.-smoothstep(.08,.5,length(v-.5))));}`,
    depthWrite:false,transparent:true
  })
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),ao,patches.length)
  let i=0
  for(const [x,y,z,h,broad] of patches){
    const w=h*(broad?1.25:.55)
    obj.position.set(x,y+.06,z);obj.scale.set(w,1,w*.96)
    obj.rotation.set((ground(x,z-1)-ground(x,z+1))*.5,0,(ground(x+1,z)-ground(x-1,z))*.5)
    obj.updateMatrix();shadows.setMatrixAt(i++,obj.matrix)
  }
  scene.add(shadows)
}
