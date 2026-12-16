import * as T from 'three'
import { rng, clearance } from './world.js'
import { noise } from './air.js'

const {PI,cos,sin,sqrt,max}=Math
function clusterTexture() {
  const rand=rng(198)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const g=canvas.getContext('2d')
  for(let i=0;i<23;i++){
    const a=i*2.39996
    const radius=54+143*sqrt(rand())
    const x=256+cos(a)*radius,y=256+sin(a)*radius
    g.strokeStyle='#5c5a39'
    g.beginPath();g.moveTo(255,252)
    g.lineTo(x,y);g.lineWidth=2.4;g.stroke()
    for(let j=0;j<107;j++) {
      const b=rand()*2*PI,k=sqrt(rand())
      const u=x+cos(b)*k*48,v=y+sin(b)*k*48
      const t=(j/107)*.26+rand()*.28+(1-v/512)*.31+.13
      g.fillStyle='rgb('+Math.floor(268*t)+','+Math.floor(278*t)+','+Math.floor(243*t)+')'
      g.beginPath();g.ellipse(u,v,5+rand()*10,3.3+rand()*4.5,rand()*PI,0,6.283)
      g.fill()
    }
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
  return tex
}
export function orchard({scene,time,surface:ground},grove) {
  const random=rng(134039)
  // Coppiced hazels, brambles and garden shrubs along the edges of plots.
  const hedges=[
    [-23,-47,3.4],[-20,-42,2.5],[-12,-44,1.8],[-10,-54,2.9],[6,-57,3.6],[8,-60,2.9],
    [13,-43,3.2],[16,-40,2.6],[19,-35,3.7],[14,-34,2.9],[15,-33,2.2],[14,-32,1.7],
    [10,-28,1.3],[9.8,-25,1.4],[10.8,-26,1.6],[9.9,-23.8,1.25],[10,-22.8,.98],
    [12,-15.5,1.1],[13,-15,1.3],[22,-11,3.1],[24,-9,4.4],[-19,-6,1.9],
    [-11,14,1.6],[-12,17,2.9],[12,21,3.4],[-18,21,1.7],[8,28,2.4]
  ]
  for(let i=0;i<83;i++){
    const z=-88-random()*467,x=(random()-.5)*212
    if(clearance(x,z)>5&&Math.abs(x)>18)hedges.push([x,z,2+random()*4])
  }
  const positions=[],normals=[],colors=[],uv=[],indices=[]
  const limbs=[],o=new T.Object3D(),axis=new T.Vector3(0,1,0)
  const color=new T.Color()
  let obstacles=scene.userData.obstacles
  function limb(p,q,r) {
    const delta=q.clone().sub(p)
    o.position.lerpVectors(p,q,.5)
    o.quaternion.setFromUnitVectors(axis,delta.clone().normalize())
    o.scale.set(r,delta.length()+r*.36,r)
    o.updateMatrix();limbs.push(o.matrix.clone())
  }
  function foliage(v,size,c,origin,h){
    const id=positions.length/3, yaw=random()*PI*2, lean=random()*2.4-1.2
    const out=new T.Vector3(cos(yaw),0,sin(yaw))
    const up=new T.Vector3(-sin(yaw)*sin(lean),cos(lean),cos(yaw)*sin(lean))
    const light=.62+.53*random()
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const w=v.clone().addScaledVector(out,size*a).addScaledVector(up,size*b)
      const normal=w.clone().sub(origin).normalize()
      normal.y+=.67;normal.normalize()
      positions.push(w.x,w.y,w.z)
      normals.push(normal.x,normal.y,normal.z)
      const k=(.64+.57*(w.y-origin.y)/h)*light
      colors.push(c.r*k,c.g*k,c.b*k)
      uv.push(.5+.5*a,.5+.5*b)
    }
    indices.push(id,id+1,id+2,id,id+2,id+3)
  }
  for(const [x,z,h] of [...grove,...hedges]){
    const broad=h>4.7
    const p=new T.Vector3(x,ground(x,z)-.11,z)
    if(broad)obstacles.push([x,z,.41])
    const middle=p.clone().add(new T.Vector3(.064*h*(random()-.5),h*(broad?.64:.42),.028*h))
    const start=p.clone().lerp(middle,broad?.39:.1)
    const radius=h*(broad?.3:.46)
    if(broad)limb(p,start,h*.023)
    const green=.187+.061*noise(x,z)
    const brightness=(broad?.235:.249)+random()*.11
    const count=broad?38:16
    for(let i=0;i<count;i++){
      const a=2.39996*i, r=sqrt(random())
      const tip=middle.clone().add(new T.Vector3(cos(a),0,sin(a)).multiplyScalar(r*radius))
      tip.y+=h*(.28-.28*r-.28*random())
      if(broad||i%2===0)limb(start,tip,.0052*h)
      for(let k=0;k<(broad?21:11);k++){
        const b=random()*PI*2,m=radius*random()*.49
        const v=tip.clone().add(new T.Vector3(cos(b)*m,(random()-.4)*radius*.75,sin(b)*m))
        color.setHSL(green+(random()-.5)*.056,.52+random()*.14,brightness*(.57+.74*random()))
        foliage(v,radius*(.17+.21*random()),color,middle,h)
      }
    }
  }
  const bark=new T.MeshStandardMaterial({color:0x45301d,roughness:.98})
  const trunks=new T.InstancedMesh(new T.CylinderGeometry(.37,1,1,7),bark,limbs.length)
  limbs.forEach((a,i)=>trunks.setMatrixAt(i,a))
  trunks.castShadow=trunks.receiveShadow=true
  scene.add(trunks)
  const geo=new T.BufferGeometry()
  for(const [name,items,dim] of [['position',positions,3],['color',colors,3],['normal',normals,3],['uv',uv,2]])
    geo.setAttribute(name,new T.Float32BufferAttribute(items,dim))
  geo.setIndex(indices)
  const mat=new T.MeshLambertMaterial({map:clusterTexture(),alphaTest:.37,vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    s.uniforms.windTime=time
    s.vertexShader='uniform float windTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     transformed.x+=.033*sin(windTime*1.88+position.y*3.+position.x);
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  const leaves=new T.Mesh(geo,mat)
  leaves.castShadow=leaves.receiveShadow=true
  leaves.name='Hazel and sycamore crowns'
  scene.add(leaves)
}
