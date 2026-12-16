import * as T from 'three'
import { rng } from './world.js'

function bough(){
  const c=document.createElement('canvas')
  c.width=512;c.height=256
  const g=c.getContext('2d'),r=rng(1090)
  function line(x,y,u,v,s,w){
    g.strokeStyle=s
    g.lineWidth=w
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  const shades=['#243424','#405032','#546239','#67743f','#889751']
  line(0,128,502,128,'#392f1b',10)
  for(let i=0;i<146;i++){
    const x=r()*468,t=x/468,k=i%2?1:-1
    const len=(1.2-t)*(.48+.52*r())*94
    const col=shades[1+Math.floor(r()*3)]
    line(x,128,x+len,128+len*k,col,4)
    for(let j=0;j<26;j++){
      const d=len*r(), h=r()*24, y=128+k*d
      line(x+d,y,x+d+h,y+r()*31-15,shades[Math.floor(r()*5)],3.25)
    }
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

// Three-dimensional whorls near the walking route, grouped into stands so
// that shadow and view frusta can reject most of the valley at once.
export function spruce(scene,sites){
  const r=rng(556)
  const bark=new T.TextureLoader().load('./textures/chalet-wood.webp')
  bark.wrapS=bark.wrapT=T.RepeatWrapping
  bark.colorSpace=T.SRGBColorSpace
  bark.repeat.set(1.82,5)
  const wood=new T.MeshLambertMaterial({color:0x9e8f7f,map:bark})
  const mat=new T.MeshLambertMaterial({map:bough(),side:T.DoubleSide,vertexColors:true,alphaTest:.38})
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  const groups=new Map()
  for(const site of sites){
    const k=Math.floor(site[2]/88)
    if(!groups.has(k))groups.set(k,[])
    groups.get(k).push(site)
  }
  const obj=new T.Object3D()
  for(const set of groups.values()){
    const p=[],n=[],c=[],uv=[],ix=[]
    const trunks=new T.InstancedMesh(new T.CylinderGeometry(.06,1,1,8),wood,set.length)
    for(let i=0;i<set.length;i++){
      const [x,y,z,h]=set[i]
      const w=h*(.122+r()*.091)
      obj.position.set(x,y+h*.49,z);obj.scale.set(h*.016,h,h*.016)
      obj.updateMatrix();trunks.setMatrixAt(i,obj.matrix)
      const tone=.72+.65*r(), skirt=.6+.26*r()
      for(let j=0;j<138;j++){
        const k=(j+.3*r())/138, a=j*2.39996+r()*.4
        const dx=Math.cos(a),dz=Math.sin(a),level=1-skirt*k
        const length=w*(.73+r()*.37)*(.08+Math.pow(k,.69))
        const pitch=length*(.17+r()*.42), bend=r()-.5
        const index=p.length/3
        for(let t=0;t<=2;t++){
          const l=length*t*.5, alpha=r()*.3+.72
          const width=length*(.27+.086*r())
          for(const side of [-1,1]){
            p.push(x+l*dx-dz*side*width,y+h*level-Math.sin(.89*t)*pitch+bend*width*side,z+l*dz+dx*side*width)
            n.push(dx*.6,.8,dz*.6)
            const b=(.53+.4*level+.33*t)*tone*alpha
            c.push(b*.68,b,b*.91)
            uv.push(t*.5,(side+1)*.5)
          }
        }
        for(let v=index;v<index+4;v+=2)ix.push(v,v+1,v+2,v+2,v+1,v+3)
      }
    }
    scene.add(trunks)
    trunks.castShadow=trunks.receiveShadow=true
    const geo=new T.BufferGeometry()
    for(const [name,array,size] of [['position',p,3],['normal',n,3],['color',c,3],['uv',uv,2]]){
      geo.setAttribute(name,new T.Float32BufferAttribute(array,size))
    }
    geo.setIndex(ix)
    const crown=new T.Mesh(geo,mat)
    crown.castShadow=crown.receiveShadow=true
    crown.name='Norway spruce'
    scene.add(crown)
  }
}
