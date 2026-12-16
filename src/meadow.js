import * as THREE from 'three'
import {clearance, fenceX, fenced, path, smooth, rng} from './world.js'

const {sin, cos, abs, max, min, PI, sqrt} = Math
const TAU = 2 * PI
const colour = hex => new THREE.Color(hex)
const grass = [0x89a33b, 0x65782c, 0x6f8a23, 0x9b9b34, 0x909747, 0x667922, 0x94ac35, 0xc2a953].map(colour)
const foliage = [0x60902a, 0x527722, 0x588531, 0x4b7a20, 0x657624].map(colour)
const green = colour(0x77902a), stalk = colour(0x89984c), straw = colour(0xe1c37e)
const red = colour(0xf22a0b), vermilion = colour(0xfc380f), poppyBase = colour(0x761120)
const pollen = colour(0xffb713), butter = colour(0xffd412), ivory = colour(0xfffdee)
const indigo = colour(0x443176), blue = colour(0x53349c), lavender = colour(0xb392e3)
const rose = colour(0xbd548b), blush = colour(0xf7bfdc), ink = colour(0x241729)
const azure = colour(0x3041b1), periwinkle = colour(0x6c86f4), white = colour(0xffffff)

// The middle and far grasses are cutouts drawn here at startup. A tile covers
// less than a square metre. A few stems rise above the dense, shaded thatch.
function tuftAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const ctx = canvas.getContext('2d')
  const rand = rng(119710)
  const disk = (x,y,r,fill) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(x,y,r,0,TAU)
    ctx.fill()
  }
  for(let tile=0;tile<16;tile++) {
    ctx.setTransform(1,0,0,1,512*(tile%4),512*(tile>>2))
    ctx.save()
    ctx.beginPath()
    ctx.rect(3,3,506,506)
    ctx.clip()
    const dry = tile%4 === 3
    const blades = Array.from({length:12},(_,k)=>{
      const g = ctx.createLinearGradient(0,507,0,75)
      g.addColorStop(0,'#233014')
      g.addColorStop(.27,['#495a20','#374812','#5e6321','#46551a'][k%4])
      g.addColorStop(.72,['#728c3c','#51661c','#768539','#709326','#9fa447','#597429'][k%6])
      g.addColorStop(1, k>9 || dry ? '#d3b772' : ['#a8a353','#8c9b41','#82952f'][k%3])
      return g
    })
    const lean = (rand()-.5)*117
    for(let i=0;i<295;i++){
      const u=rand()*.78+.11, x=512*u
      const width=1.1+rand()**2*5
      const h=(135+283*rand()**2)*(1-abs(u-.5)**2*1.35)
      const side = (rand()-.5)*(245-.28*h) + lean*h/460 + 41*(u-.5)
      const tx = min(506,max(6,x+side)), ty=507-h
      const bx=x+side*.25,by=ty+rand()*h*.49
      ctx.fillStyle=blades[(rand()*12)|0]
      ctx.beginPath()
      ctx.moveTo(x-width*.6,507)
      ctx.quadraticCurveTo(bx-width*.65,by,tx,ty)
      ctx.quadraticCurveTo(bx+width*.65,by,x+width*.6,507)
      ctx.fill()
    }
    for(let i=0;i<(tile<8?6:18);i++) {
      const x = 56+399*rand(), tx=x+65*(rand()-.5)+lean*.4
      const y=44+rand()*185+abs(x-256)*.29
      ctx.lineWidth=1.2+rand()*2
      ctx.strokeStyle=rand()<.65 ? '#a5a450' : '#81732f'
      ctx.beginPath();ctx.moveTo(x,503);ctx.quadraticCurveTo(x,y+49,tx,y);ctx.stroke()
      if(tile>=8 && rand()<.84) {
        // Daisies, buttercups and loose white umbels only on far cutouts.
        const f=rand(), r=4+rand()*6
        const fill = f<.43?'#fffde9':f<.88?'#ffce18':'#dc82ac'
        for(let k=0;k<6;k++) {
          disk(tx+cos(k*TAU/6)*r*.62,y+sin(k*TAU/6)*r*.35,r*.37,fill)
        }
        disk(tx,y,r*.34,'#efa720')
      } else {
        for(let n=0;n<14;n++) {
          const len=rand()*22
          disk(tx+(rand()-.5)*len,y-len,rand()*1.8+.65,dry?'#e2c577':'#c9b665')
        }
      }
    }
    ctx.restore()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 2
  return map
}

// Reuse one staging buffer for every streamed patch. A flower and its stem
// share a wind phase and an attachment height to keep them together in motion.
class Patch {
  constructor(height) {
    this.height=height
    this.buffer=new Float32Array(20000*11)
    this.index=[]
  }
  reset(seed,cards) {
    this.rand=rng(seed)
    this.stride=cards?13:11
    this.index.length=0
    this.count=0
  }
  root(x,y,z) {
    this.base=y
    this.phase=x*1.84+z*.96+.7*this.rand()
  }
  vertex(x,y,z,nx,ny,nz,c,s,u=0,v=0) {
    const i=this.count++,j=i*this.stride
    if(j+this.stride>this.buffer.length) {
      const next=new Float32Array(this.buffer.length*2)
      next.set(this.buffer)
      this.buffer=next
    }
    const b=this.buffer
    b[j]=x; b[j+1]=y; b[j+2]=z
    b[j+3]=nx; b[j+4]=ny; b[j+5]=nz
    b[j+6]=c.r*s; b[j+7]=c.g*s; b[j+8]=c.b*s
    b[j+9]=max(0,y-this.base); b[j+10]=this.phase
    if(this.stride===13){b[j+11]=u;b[j+12]=v}
    return i
  }
  quad(a,b,c,d) {
    this.index.push(a,b,c,a,c,d)
  }
  geometry() {
    const geometry = new THREE.BufferGeometry()
    const data=new THREE.InterleavedBuffer(this.buffer.slice(0,this.count*this.stride),this.stride)
    geometry.setAttribute('position',new THREE.InterleavedBufferAttribute(data,3,0))
    geometry.setAttribute('normal',new THREE.InterleavedBufferAttribute(data,3,3))
    geometry.setAttribute('color',new THREE.InterleavedBufferAttribute(data,3,6))
    geometry.setAttribute('growth',new THREE.InterleavedBufferAttribute(data,2,9))
    if(this.stride===13) geometry.setAttribute('uv',new THREE.InterleavedBufferAttribute(data,2,11))
    const Index=this.count>=65535?Uint32Array:Uint16Array
    geometry.setIndex(new THREE.BufferAttribute(new Index(this.index),1))
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius+=.19
    return geometry
  }
}

function lushness(x,z) {
  return .86+.12*sin(x*.44+sin(z*.58)*1.3)+.074*cos(z*1.61+x*1.04)+.072*sin(x*2.1-z*.32)
}

// Foot traffic makes a soft, irregular fringe on both sides of the track.
function verge(x,z) {
  const d=clearance(x,z)
  return d<.6 ? d + (.055*sin(x*9+z*4.6)+.044*cos(z*7.8-x*3.4)+.04*sin(18*x-13*z))*(1-smooth(.3,.6,d)) : d
}

// Give blossoms room to bend around the rails instead of piercing the wood.
function blossomX(x,z,h) {
  if(z>45 || z< -150 || h<.305 || (h>.585 && h<.79) || h>1.19) return x
  const side=x>path(z)?1:-1
  if(!fenced(side,z)) return x
  const rail=fenceX(side,z)-side*.076
  return abs(x-rail)<.099 ? rail+(x>rail?.099:-.099) : x
}

function grasses(p,x0,z0,size,far) {
  const rand=p.rand, cells=far?27:23,step=size/cells
  for(let i=0;i<cells*cells*(far?1:2);i++) {
    const x=x0+(rand()+i%cells)*step, z=z0+(rand()+Math.floor(i/cells)%cells)*step, d=verge(x,z)
    if(d<.012 || (i>=cells*cells && d>.61) || rand()>abundance(x,z)) continue
    const angle=rand()*TAU, l=lushness(x,z)
    const width=min(.046+d*1.15,(far?.52:.24)*(1+rand()*.6))
    const dx=cos(angle)*width,dz=sin(angle)*width
    let y0=p.height(x-dx,z-dz)-.059, y1=p.height(x+dx,z+dz)-.059
    if(abs(y1-y0)>.97) continue
    const sink=min(0,p.height(x,z)-.045-(y0+y1)*.5)
    y0+=sink
    y1+=sink
    const h=(far?.61:.59)*(.74+rand()*.57)*l*(.31+.69*smooth(-.03,.64,d))
    p.root(x,y0,z)
    const s=(.65+rand()*.38)*(.66+l*.44)
    const tile=(rand()*8|0)+(far?8:0),u=.25*(tile%4),v=.25*(3-(tile>>2))
    const k=p.vertex(x-dx,y0,z-dz,-dx,.75,-dz,white,.74*s,u,v)
    p.base=y1
    p.vertex(x+dx,y1,z+dz,dx,.75,dz,white,.74*s,u+.25,v)
    p.vertex(x+dx,y1+h,z+dz,dx,1,dz,white,1.11*s,u+.25,v+.25)
    p.base=y0
    p.vertex(x-dx,y0+h,z-dz,-dx,1,-dz,white,1.11*s,u,v+.25)
    p.quad(k,k+1,k+2,k+3)
  }
}

// Folded leaflets and bent, tapered blades. The darker base is mostly
// occluded by its neighbours, with the exposed tip catching the light.
function blade(p,x,y,z,a,out,h,w,c,s) {
  const u=cos(a),v=sin(a)
  const k=p.vertex(x-w*v*.38,y,z+w*u*.38,-u,.42,-v,c,s*.38)
  p.vertex(x+w*v*.38,y,z-w*u*.38,-u,.42,-v,c,s*.45)
  const bx=x+u*out*.36, bz=z+v*out*.36, by=y+h*.72+out*.23
  p.vertex(bx-v*w*.5,by,bz+u*w*.5,-u*.6-v*.7,.88,-v*.6+u*.7,c,s*.86)
  p.vertex(bx,by+w*.15,bz,-u*.58,1,-v*.58,c,s*1.14)
  p.vertex(bx+v*w*.5,by,bz-u*w*.5,-u*.6+v*.7,.88,-v*.6-u*.7,c,s*.77)
  p.vertex(x+u*out,y+h,z+v*out,u*.32,1,v*.32,c,s*1.32)
  p.index.push(k,k+1,k+3,k,k+3,k+2,k+3,k+1,k+4,k+2,k+3,k+5,k+3,k+4,k+5)
}

// Three-sided tapered stems, with an elbow on taller plants.
function stalkSegment(p,x,y,z,tx,ty,tz,r,c=green,s=1) {
  for(let i=0;i<3;i++) {
    const u=cos(i*TAU/3), v=sin(i*TAU/3)
    const j=p.vertex(x+u*r,y,z+v*r,u,.38,v,c,.53*s)
    p.vertex(tx+u*r*.79,ty,tz+v*r*.79,u,.38,v,c,1.14*s)
    if(i===2) p.quad(j,j+1,j-3,j-4)
    else p.quad(j,j+1,j+3,j+2)
  }
}

function flowerStem(p,x,y,z,h,tx,tz,r) {
  const rand=p.rand
  p.root(x,y,z)
  const mx=x+(tx-x)*.45+h*(rand()-.5)*.12, mz=z+(tz-z)*.45+h*(rand()-.5)*.12
  stalkSegment(p,x,y,z,mx,y+h*.56,mz,r)
  stalkSegment(p,mx,y+h*.56,mz,tx,y+h,tz,r*.83,r>.004?stalk:green,1.3)
  for(let i=0;i<3;i++) {
    const t=.3+i*.35
    blade(p,x+(mx-x)*t,y+h*.56*t,z+(mz-z)*t,i*2.3+rand(),h*.14,h*.14,h*.056,foliage[i],.96)
  }
}

function daisy(p,x,y,z,r,yellow) {
  const rand=p.rand
  const tilt=rand()*1.15, angle=rand()*TAU
  const u=cos(angle),v=sin(angle),up=cos(tilt),lat=sin(tilt)
  const start=p.vertex(x-u*lat*r*.14,y+r*.14*up,z-v*lat*r*.14,-u*lat,up,-v*lat,pollen,1.9)
  const n=yellow?5:10+(rand()*5|0), shade=1.06+.42*rand(), c=yellow?butter:ivory
  const rise=yellow?.46:.04+rand()*.18
  for(let i=0;i<n;i++){
    const a=TAU*i/n,dx=cos(a),dz=sin(a)
    const ex=u*up*dx-v*dz,ez=v*up*dx+u*dz,ey=lat*dx
    const l=r*(.83+rand()*.22),w=l*(yellow?.42:.205)
    const tx=x+ex*l, ty=y+ey*l, tz=z+ez*l
    const k=p.vertex(x+ex*r*.26,y+ey*r*.26,z+ez*r*.26,-u*lat,up,-v*lat,pollen,1.1)
    p.index.push(start,k,i===n-1?start+1:k+5)
    const lift=l*(rise+rand()*.29)
    p.vertex(x+ex*l*.67-ez*w,y+ey*l*.67+lift*.57,z+ez*l*.67+ex*w,-u*lat-.4*ex,up,-v*lat-.4*ez,c,shade)
    p.vertex(tx-ez*w*.6,ty+lift,tz+ex*w*.6,-u*lat-.3*ex,up,-v*lat-.3*ez,c,shade*1.45)
    p.vertex(tx+ez*w*.6,ty+lift*.88,tz-ex*w*.6,-u*lat-.2*ex,up,-v*lat-.2*ez,c,shade*1.15)
    p.vertex(x+ex*l*.68+ez*w,y+ey*l*.68+lift*.57,z+ez*l*.68-ex*w,-u*lat+.2*ex,up,-v*lat+.2*ez,c,shade*1.22)
    p.quad(k,k+1,k+2,k+3)
    p.index.push(k,k+3,k+4)
  }
}

function pompom(p,x,y,z,r,c,tip) {
  // Many narrow florets form each red-clover head or blue cornflower.
  for(let i=0;i<27;i++) {
    const t=-.54+i*1.5/26, w=sqrt(1-t*t)
    const u=cos(2.39996*i)*w,v=sin(2.39996*i)*w
    const k=p.vertex(x+u*r*.31,y+t*r*.64,z+v*r*.31,u,.4,v,c,.52)
    p.vertex(x+(u-v*.31)*r*.81,y+(t+.24)*r,z+(v+u*.31)*r*.81,u,.6,v,c,1.52)
    p.vertex(x+u*r,y+(t+.57)*r,z+v*r,u,1,v,tip,1.45)
    p.vertex(x+(u+v*.31)*r*.81,y+(t+.24)*r,z+(v-u*.31)*r*.81,u,.6,v,c,1.11)
    p.quad(k,k+1,k+2,k+3)
  }
}

function poppy(p,x,z,h,r) {
  const rand=p.rand, y=p.height(x,z)-.025
  const lean=x+(rand()-.5)*h*.36, tz=z+(rand()-.5)*h*.36, ty=y+h
  const tx=blossomX(lean,tz,h)
  flowerStem(p,x,y,z,h,tx,tz,.0062)
  const a=rand()*TAU,tilt=.23+rand()*.57, u=cos(a),v=sin(a),up=cos(tilt),lat=sin(tilt)
  const cup=.23+rand()*.52, count=4+(rand()*2|0)
  for(let i=0;i<count;i++) {
    const petal=rand()<.64?red:vermilion
    const lift=cup+.26*rand(), scale=.82+rand()*.25
    for(let j=0;j<=6;j++) {
      const b=TAU*(i+(j/6-.5)*1.39)/count
      const dx=cos(b), dz=sin(b)
      const ex=u*up*dx-v*dz, ez=v*up*dx+u*dz, ey=lat*dx
      const l=r*(scale-.21*((j-3)/3)**2+rand()*.09)
      const k=p.vertex(tx,ty,tz,-u*lat,up,-v*lat,poppyBase,.56)
      for(let m=1;m<=2;m++) {
        const f=m===1?.51:1, rise=l*(lift*f+rand()*.16)
        p.vertex(tx+ex*l*f-u*lat*rise,ty+ey*l*f+up*rise,tz+ez*l*f-v*lat*rise,
          -u*lat-ex*lift+(rand()-.5)*.6,up,-v*lat-ez*lift,petal,m===1?1.38:1.95)
      }
      if(j) {
        p.index.push(k,k+1,k-2)
        p.quad(k-2,k+1,k+2,k-1)
      }
    }
  }
  pompom(p,tx,ty,tz,r*.23,ink,ink)
}

function lupine(p,x,z,h) {
  const rand=p.rand,y=p.height(x,z)-.04
  const lean=x+(rand()-.5)*.26, tz=z+(rand()-.5)*.23
  const tx=blossomX(lean,tz,h*.73)
  p.root(x,y,z)
  stalkSegment(p,x,y,z,tx,y+h,tz,.0073)
  // Palmate leaves on arching petioles.
  for(let i=0;i<13;i++) {
    const a=i*2.39996, u=cos(a),v=sin(a)
    const t=.12+i*.039,l=(.17+rand()*.15)*(1-t*.86)
    const bx=x+(tx-x)*t, by=y+t*h, bz=z+(tz-z)*t
    const ly=by+l*(rand()-.27),lz=bz+v*l
    let lx=bx+u*l
    const rail=fenceX(-1,lz)
    if(abs(lx-rail)<.19 && (abs(ly-y-.42)<.14 || abs(ly-y-1.02)<.14)) {
      lx=rail+Math.sign(x-rail)*.19
    }
    stalkSegment(p,bx,by,bz,lx,ly,lz,.0038)
    const leaf=foliage[(rand()*foliage.length)|0]
    for(let j=0;j<9;j++) {
      const len=l*(.46+rand()*.26)
      const dx=cos(a+j*TAU/9),dz=sin(a+j*TAU/9)
      const rise=(rand()-.59)*len*.87, w=len*.126
      const k=p.vertex(lx,ly,lz,0,1,0,leaf,.28)
      for(let t=0;t<2;t++) {
        const f=t===0?.43:.84,r=t===0?w:w*.72
        const px=lx+dx*len*f, py=ly+rise*f+len*.085, pz=lz+dz*len*f
        p.vertex(px-dz*r,py,pz+dx*r,.7*dz,1,-.7*dx,leaf,.52+t*.19)
        p.vertex(px,py+r*.28,pz,0,1,0,leaf,.91+t*.18)
        p.vertex(px+dz*r,py,pz-dx*r,-.7*dz,1,.7*dx,leaf,.41+t*.25)
      }
      p.vertex(lx+dx*len,ly+rise,lz+dz*len,dx,1,dz,leaf,.83)
      p.index.push(k,k+1,k+2,k,k+2,k+3,k+4,k+5,k+7,k+5,k+6,k+7)
      p.quad(k+1,k+2,k+5,k+4)
      p.quad(k+2,k+3,k+6,k+5)
    }
  }
  // Each pea flower sits on a spiral. A pair of wings, a pale centre
  // and an upright standard give the individual blossoms their form.
  const n=Math.round(h*63),c=rand()>.59?blue:indigo
  const offset=rand()*TAU
  for(let i=0;i<n;i++) {
    const t=(i+rand()*.63)/n,f=.68+.312*(1.33*t-.33*t*t)
    const cx=x+(tx-x)*f,cz=z+(tz-z)*f,cy=y+h*f
    const a=i*2.39996+offset+rand()*.13, u=cos(a),v=sin(a)
    const l=(.038+.009*rand())*(1-.61*t*t)
    const shade=1.23+rand()*.79+t*.31
    const col=t>.916?stalk:c, pale=t>.916?straw:lavender
    const rise=.03+rand()*.22+t*t*.32
    const petal=(d,r,w,b,tint=col)=>p.vertex(cx+l*(d*u-w*v),cy+l*(r+d*rise),cz+l*(d*v+w*u),
      u-v*w*3,.46+r,v+u*w*3,tint,shade*b)
    const k=petal(0,0,0,.29,green)
    petal(.35,-.07,0,.53)
    petal(.67,.02,-.29,.83)
    petal(.87,-.1,-.21,1.16)
    petal(1,.07,0,1.29)
    petal(.87,-.1,.21,1.02)
    petal(.67,.02,.29,.82)
    petal(.8,.19,0,1.14)
    petal(.52,.25,0,.97,pale)
    petal(.45,.39,-.25,1.26)
    petal(.4,.58,-.13,.59,pale)
    petal(.4,.58,.13,.72,pale)
    petal(.45,.39,.25,1.11)
    p.index.push(k,k+1,k+2,k,k+6,k+1,k+3,k+4,k+5,k+8,k+9,k+10,k+8,k+11,k+12)
    p.quad(k+1,k+2,k+3,k+5)
    p.quad(k+2,k+3,k+4,k+7)
    p.quad(k+4,k+5,k+6,k+7)
    p.quad(k+2,k+7,k+8,k+9)
    p.quad(k+7,k+6,k+12,k+8)
    p.index.push(k+8,k+10,k+11,k+1,k+5,k+6)
  }
}

function abundance(x,z) {
  return smooth(21,34,Math.hypot(x-195,z+520))
}

function nearField(p,x0,z0,size) {
  const rand=p.rand
  for(let i=0;i<size*size*19;i++){
    const x=x0+rand()*size,z=z0+rand()*size,d=verge(x,z)
    if(d<-.075 || rand()>abundance(x,z)) continue
    const y=p.height(x,z)-.028
    const l=lushness(x,z)
    const h=(.28+rand()*.33)*l*(.16+.84*smooth(-.14,.45,d))
    p.root(x,y,z)
    const broad=rand()<.27, s=.59+.54*rand()
    for(let k=0;k<(d<.43?15:9);k++) {
      const a=k*2.39996+rand()*.8
      const leaf=broad?foliage[(rand()*foliage.length)|0]:grass[(rand()*grass.length)|0]
      const run=h*(.16+rand()*.46),rise=h*(.51+rand()*.58)
      const rootWidth=d<.43?.124:.025
      blade(p,x+cos(a)*rootWidth,y,z+sin(a)*rootWidth,a,broad?run*1.18:run,broad?rise*.67:rise,
        broad?.019+rand()*.029:.003+rand()*.0084,leaf,s)
    }
    if(rand()<.21 && d>.26){
      const tx=x+(rand()-.5)*h*.61,tz=z+(rand()-.5)*h*.61,ty=y+h*1.41
      stalkSegment(p,x,y,z,tx,ty,tz,.0024,stalk)
      for(let j=0;j<13;j++) {
        const t=j/13, dx=sin(j*2.4)*.021*(1.1-t),dz=cos(j*2.4)*.021*(1.1-t)
        const k=p.vertex(tx,ty+t*.118,tz,0,1,0,stalk,.92)
        p.vertex(tx+dx,ty+t*.118+.041,tz+dz,-dx*80,.66,dz*80,straw,1.25)
        p.vertex(tx+.53*dx+.004,ty+t*.118+.021,tz+.55*dz,0,1,0,straw,1.14)
        p.index.push(k,k+1,k+2)
      }
    }
  }

  // Scatter in drifts with a common species, but stagger the individual
  // heights and opening angles within each drift.
  for(let i=0;i<size*size*1.62;i++) {
    const cx=x0+rand()*size,cz=z0+rand()*size
    if(rand()>abundance(cx,cz)**2) continue
    const species=rand(), n=3+rand()*6, l=lushness(cx,cz)
    for(let j=0;j<n;j++){
      const x=cx+(rand()-.5)*.84,z=cz+(rand()-.5)*.84
      const d=clearance(x,z)
      if(d<.1) continue
      const y=p.height(x,z)-.023
      const h=(.41+rand()*.34)*l*(.43+.57*smooth(.04,.42,d))
      const lean=x+h*(rand()-.5)*.6, tz=z+h*(rand()-.5)*.6
      const tx=blossomX(lean,tz,h)
      flowerStem(p,x,y,z,h,tx,tz,.00235)
      if(species<.51) daisy(p,tx,y+h,tz,.016+rand()*.012,true)
      else if(species<.79) daisy(p,tx,y+h,tz,.024+rand()*.018,false)
      else if(species<.95) pompom(p,tx,y+h,tz,.012+rand()*.01,rose,blush)
      else pompom(p,tx,y+h,tz,.018+rand()*.014,azure,periwinkle)
    }
  }
}

function tallFlowers(p,x0,z0,size) {
  const rand=p.rand
  if(x0===0 && z0===-size) {
    // The tall row behind the old rails includes several growth stages.
    for(const [z,offset,h] of [
      [-3.37,.18,1.36],[-3.58,.29,1.42],[-3.75,.18,1.49],[-3.96,.21,1.69],
      [-4.04,.38,1.33],[-4.17,.14,1.51],[-4.54,.21,1.43],[-4.34,-.14,1.06],
      [-5.98,.23,1.48],[-6.27,.19,1.46],[-6.58,.28,1.35],[-7.23,.15,1.07]
    ]) lupine(p,fenceX(-1,z)-offset,z,h)
    for(const [z,offset,h] of [
      [-3.74,.35,1.19],[-4.71,.17,1.19],[-4.89,.28,1.21],[-5.12,.18,1.24],
      [-5.36,.28,1.21],[-5.72,.14,1.23],[-5.89,.26,.96],[-6,.24,1.01],
      [-5.25,-.31,.96],[-5.54,-.25,.84],[-5.9,-.09,.77],[-6.28,-.16,.58]
    ]) poppy(p,fenceX(-1,z)-offset,z,h,.039+.015*rand())
    for(const [z,offset,h] of [[-2.46,.26,.74],[-2.75,.34,.71],[-2.91,.23,.59],[-3.19,.29,.68]]){
      poppy(p,fenceX(1,z)+offset,z,h,.042+.021*rand())
    }
    for(const [z,offset,c,tip] of [
      [-2.11,-.31,azure,periwinkle],[-2.48,-.28,rose,blush],[-3.16,-.18,rose,blush],
      [-3.85,-.22,rose,blush],[-4.86,-.26,rose,blush],[-5.77,-.35,rose,blush]
    ]) {
      for(let j=0;j<13;j++) {
        const x=fenceX(1,z)+offset+(rand()-.5)*.36,zz=z+(rand()-.5)*.39
        const h=.48+.34*rand(), y=p.height(x,zz)-.026
        const lean=x+(rand()-.5)*.24, tz=zz+(rand()-.5)*.24
        const tx=blossomX(lean,tz,h)
        flowerStem(p,x,y,zz,h,tx,tz,.0026)
        pompom(p,tx,y+h,tz,.014+rand()*.009,c,tip)
      }
    }
    for(let j=0;j<174;j++){
      const side=rand()>.36?1:-1, z=-2.1-4.2*rand()
      const x=fenceX(side,z)+side*(rand()-.29)*1.76
      const y=p.height(x,z)-.028,h=.33+rand()*.48
      const lean=x+.25*(rand()-.5), tz=z+.25*(rand()-.5)
      const tx=blossomX(lean,tz,h)
      const yellow=rand()<.73
      flowerStem(p,x,y,z,h,tx,tz,.0028)
      daisy(p,tx,y+h,tz,(yellow?.016:.027)+rand()*.013,yellow)
    }
  }
  for(let i=0;i<size*size*.037;i++) {
    const x=x0+rand()*size,z=z0+rand()*size
    if(x*x+z*z<66 || clearance(x,z)<.58 || abundance(x,z)<.99) continue
    const isLupine=rand()<.17, n=isLupine?3+rand()*3:3+rand()*8
    for(let j=0;j<n;j++){
      const xx=x+(rand()-.5)*1.16, zz=z+(rand()-.5)*1.16
      if(clearance(xx,zz)<.28) continue
      if(isLupine) lupine(p,xx,zz,.85+rand()*.55)
      else poppy(p,xx,zz,.56+rand()*.43,.037+rand()*.016)
    }
  }
}

function plantMaterial(time,observer,atlas,near,far,depth=false){
  const mat=depth
    ? new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide})
    : new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:atlas,alphaTest:atlas?.29:0})
  mat.customProgramCacheKey=()=>`field-${near}-${far}-${depth}`
  mat.onBeforeCompile=shader=>{
    shader.uniforms.meadowTime=time
    shader.uniforms.meadowEye=observer
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        attribute vec2 growth;
        uniform float meadowTime;
        uniform vec2 meadowEye;
        varying float vMoisture, vPasture;
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float phase = growth.y;
        float sway = sin(phase + meadowTime*1.79)
                + .47*sin(phase*2.15 + meadowTime*2.94)
                + .19*sin(phase*3.73 + meadowTime*5.2);
        float bend = growth.x * (.036 - growth.x*.007) * sway;
        transformed.xz += vec2(.87,.39) * bend;
        transformed.y -= abs(bend)*.064;
        float r = distance(meadowEye, position.xz);
        vPasture = smoothstep(6.,34.,r);
        float fade = smoothstep(${(far*.72).toFixed(2)}, ${far.toFixed(2)}, r);
        ${near ? `fade += 1. - smoothstep(${(near*.59).toFixed(2)},${near.toFixed(2)},r);` : ''}
        transformed.y -= (growth.x+.14)*fade;
        vMoisture = 1. - smoothstep(14.,30.,distance(vec2(195.,-520.), position.xz));
      `)
    if(depth) return
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMoisture, vPasture;')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        #ifdef USE_MAP
          diffuseColor.rgb *= 1. / max(.55,diffuseColor.a);
          // Stop neighbouring atlas cells bleeding through the small mip levels.
          vec2 tile = fract(4.*vMapUv);
          diffuseColor.a *= smoothstep(.013,.09,min(tile.x,1.-tile.x))*(1.-smoothstep(.92,.99,tile.y));
          float sward = vPasture*(1.-smoothstep(.18,.54,max(diffuseColor.r,diffuseColor.b)));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.15,.173,.038),sward*.79);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb,vec3(.20,.71,.09)))*.72, .72*vMoisture);
      `)
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal *= faceDirection;
      `)
      .replace('#include <lights_lambert_pars_fragment>',THREE.ShaderChunk.lights_lambert_pars_fragment
        .replace('saturate( dot( geometryNormal, directLight.direction ) )',
          'saturate( .21 + .79 * dot( geometryNormal, directLight.direction ) )'))
  }
  return mat
}

export function buildMeadow({scene,time,lite=false,surface}) {
  const atlas=tuftAtlas()
  const patch=new Patch(surface)
  const observer=new THREE.Uniform(new THREE.Vector2())
  const layers=[
    {name:'hayfield',size:16,radius:lite?53:69,near:lite?7.5:10,atlas,build:(...args)=>grasses(...args,true)},
    {name:'sward',size:8,radius:lite?17:23,near:0,atlas,build:(...args)=>grasses(...args,false)},
    {name:'wildflowers',size:3,radius:lite?6.5:8.5,near:0,atlas:null,build:nearField},
    {name:'lupines',size:10,radius:lite?13:16,near:0,atlas:null,build:tallFlowers},
  ]
  for(const layer of layers){
    layer.tiles=new Map()
    layer.material=plantMaterial(time,observer,layer.atlas,layer.near,layer.radius)
    if(!layer.atlas) layer.depth=plantMaterial(time,observer,null,layer.near,layer.radius,true)
  }
  let px=Infinity,pz=Infinity
  return camera=>{
    const {x,z}=camera.position
    observer.value.set(x,z)
    const stream=(px-x)**2+(pz-z)**2>=.49
    if(stream) {px=x;pz=z}
    for(const layer of layers) {
      const {size,radius,tiles}=layer
      // Exclude fully faded cells from both the main draw and the sun map.
      for(const mesh of tiles.values()) {
        if(!mesh) continue
        const bounds=mesh.geometry.boundingSphere
        const d=(bounds.center.x-x)**2+(bounds.center.z-z)**2
        mesh.visible=d<=(radius+bounds.radius)**2
      }
      if(!stream) continue
      const extent=radius+size*.708+.92
      const active=new Set()
      for(let u=Math.floor((x-extent)/size);u<=(x+extent)/size;u++){
        for(let v=Math.floor((z-extent)/size);v<=(z+extent)/size;v++){
          if(((u+.5)*size-x)**2+((v+.5)*size-z)**2>extent*extent)continue
          const id=u+32768*v
          active.add(id)
          if(tiles.has(id)) continue
          const seed=(Math.imul(u,73856093)^Math.imul(v,19349663)^Math.imul(size,83492791))>>>0
          patch.reset(seed,layer.atlas)
          layer.build(patch,u*size,v*size,size)
          if(!patch.index.length){tiles.set(id,null);continue}
          const mesh=new THREE.Mesh(patch.geometry(),layer.material)
          mesh.name=layer.name
          mesh.receiveShadow=true
          mesh.castShadow=!!layer.depth
          mesh.customDepthMaterial=layer.depth
          mesh.matrixAutoUpdate=false
          scene.add(mesh)
          tiles.set(id,mesh)
        }
      }
      for(const [id,mesh] of tiles){
        if(active.has(id)) continue
        if(mesh){scene.remove(mesh);mesh.geometry.dispose()}
        tiles.delete(id)
      }
    }
  }
}
