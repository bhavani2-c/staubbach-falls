// Small tileable surface studies for the joinery and garden. No photographs or network assets.
import * as T from 'three';
export function randomFor(seed) {
  let state=(seed*1103515245+1013904223)>>>0;
  return () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
const rand=randomFor(5097), table=Float32Array.from({length:65536},()=>rand()-.5);
function noise(x,y,n,m=n) {
  x*=n; y*=m;
  const i=Math.floor(x), j=Math.floor(y);
  const a=i&(n-1), b=(i+1)&(n-1), c=(j&(m-1))*257, d=((j+1)&(m-1))*257;
  x-=i;y-=j;
  x*=x*(3-2*x); y*=y*(3-2*y);
  return (table[a+c&65535]*(1-x)+table[b+c&65535]*x)*(1-y)+(table[a+d&65535]*(1-x)+table[b+d&65535]*x)*y;
}
function texture(data,size,albedo=true){
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter; map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  if(albedo)map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}
const clamp=x=>Math.max(0,Math.min(1,x));
function pixel(tex,i,r,g=r,b=r,a=255) {
  tex[i]=r; tex[i+1]=g; tex[i+2]=b; tex[i+3]=a;
}

export function joinery() {
  const size=1024, pixels=size*size*4;
  const enamel=[new Uint8ClampedArray(pixels), new Uint8ClampedArray(pixels),new Uint8ClampedArray(pixels)];
  const relief=new Uint8ClampedArray(pixels);
  const paint=[[73,117,148],[16,79,143],[80,148,165]];
  for(let j=0,i=0;j<size;++j)for(let k=0;k<size;++k,i+=4){
    const u=k/size,v=j/size,r=rand()-.5;
    const swell=noise(u,v,8,4), drip=noise(u,v,64,16);
    const t=u+.018*swell+.006*noise(u,v,16,8)+.0009*drip;
    const cut=noise(t,v,128,4), grain=noise(t,v,512,16);
    const scratch=60*clamp((.73*grain+.43*cut-.32)*10);
    const wear=noise(u,v,16,8)*.7+noise(t,v,64,8)*.5+noise(t,v,128,32)*.4+noise(t,v,256,64)*.3+noise(u,v,256,256)*.26+drip*.24+r*.11;
    const raw=clamp((wear-.447)*39),bare=clamp((wear-.371)*38);
    const fibre=34*cut+37*grain+34*r-scratch;
    const wood=118+fibre*1.12+swell*44+drip*39;
    const bleach=clamp((wear-.17)*2.7)+clamp((-swell-.25)*3);
    const age=37*cut+19*grain+25*r+23*drip-scratch*.76+23*noise(t,v,32,4);
    for(let m=0;m<3;m++) {
      const p=paint[m];
      const fade=m===1?.36:1;
      const chip=m===1?clamp((wear-.51)*30):raw;
      const flake=m===1?clamp((wear-.47)*23):bare;
      for(let c=0;c<3;c++) {
        const a=p[c]+(age+bleach*(53-12*c))*fade;
        const b=flake*(188-18*c+fibre)*(1-chip)+(wood-22*c)*chip;
        enamel[m][i+c]=a*(1-flake)+b;
      }
      enamel[m][i+3]=255;
    }
    pixel(relief,i,171-raw*72-bare*17+fibre+grain*8+12*drip);
  }
  const bumpMap=texture(relief,size,false);
  return enamel.map(a=>new T.MeshStandardMaterial({map:texture(a,size),bumpMap,bumpScale:.0028,roughness:.76,vertexColors:true}));
}

export function earthenware() {
  const size=512, clay=new Uint8ClampedArray(size*size*4), relief=new Uint8ClampedArray(clay.length);
  for(let j=0,i=0;j<size;++j)for(let k=0;k<size;++k,i+=4) {
    const u=k/size,v=j/size,r=rand()-.5;
    const rough=noise(u,v,128,64), small=noise(u,v,256,128);
    const hand=noise(u,v,16,4), band=noise(u,v,2,64), mineral=noise(u,v,32,8);
    const ring=noise(u,v+.018*hand+.008*rough,4,32);
    const salt=clamp((ring+mineral*.55+small*.5+r*.25-.32)*3.9);
    const tone=22*band+23*mineral+34*hand+15*small+15*rough+27*r;
    pixel(clay,i,171+tone+salt*34,98+tone+salt*60,64+tone+salt*68);
    pixel(relief,i,128+tone*.75+34*band+24*ring+24*r+19*salt);
  }
  return new T.MeshStandardMaterial({map:texture(clay,size),bumpMap:texture(relief,size,false),bumpScale:.0017,roughness:.96,vertexColors:true});
}

export function metal(){
  const size=256, forge=new Uint8ClampedArray(size*size*4);
  for(let j=0,i=0;j<size;++j)for(let k=0;k<size;++k,i+=4) {
    const u=k/size,v=j/size;
    const rust=noise(u,v,16)+noise(u,v,64)*.51+noise(u,v,8)*.43+(rand()-.5)*.48;
    const tone=199+rust*63+noise(u,v,128)*79;
    pixel(forge,i,tone+clamp(rust*3)*52,tone,tone-34);
  }
  const map=texture(forge,size);
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00018,vertexColors:true,metalness:.46,roughness:.71});
}

export function contact(){
  const c=artistCanvas(128), shadow=c.createRadialGradient(64,64,8,64,64,63);
  shadow.addColorStop(0,'#321907e6'); shadow.addColorStop(.49,'#321907a4');
  shadow.addColorStop(.7,'#3219074a'); shadow.addColorStop(1,'#32190700');
  c.fillStyle=shadow;c.fillRect(0,0,128,128);
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(c.canvas),depthWrite:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-1});
}

function artistCanvas(size){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size; return canvas.getContext('2d');
}

export function oxidation(){
  const c=artistCanvas(256);
  for(let i=0;i<560;i++){
    const x=128+(rand()-.5)*181;
    const y=rand()*rand()*203;
    c.fillStyle=rand()<.45?'#67250518':'#a3481022';
    c.fillRect(x,0,rand()*6,18+y*(1-Math.abs(x-128)/128));
  }
  const map=new T.CanvasTexture(c.canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.68,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-2});
}

// Alpha-cut botanical atlas. Local coordinates use a 256 unit square, leaf tips upward.
export function foliageAtlas(){
  const c=artistCanvas(1024), random=randomFor(714);
  const between=(a,b)=>a+(b-a)*random();
  function leaf(x,y,a,h,w,geranium=false){
    c.save(); c.translate(x,y);c.rotate(a); c.scale(w,h);
    const grad=c.createLinearGradient(-.56,0,.43,0);
    grad.addColorStop(0,'#bab9a2');grad.addColorStop(.49,'white');grad.addColorStop(.51,'#91948b');grad.addColorStop(1,'#d8dbbc');
    c.fillStyle=grad;
    c.beginPath(); c.moveTo(0,0);
    if(geranium) {
      for(let i=0;i<88;i++) {
        const b=i*Math.PI/48+.3;
        const radius=.49+.042*Math.cos(b*7)+.017*Math.cos(b*33);
        c.lineTo(Math.sin(b)*radius, Math.cos(b)*radius-.46);
      }
    } else {
      c.bezierCurveTo(-.56,-.02,-.64,-.43,-.21,-.79);
      c.lineTo(0,-1);c.bezierCurveTo(.22,-.67,.43,-.60,.43,-.31);
      c.quadraticCurveTo(.43,-.08,0,0);
    }
    c.fill();
    c.clip();
    c.strokeStyle='#ffffd872';c.lineWidth=.018;
    c.beginPath();c.moveTo(0,.1);c.lineTo(0,-1);
    for(let i=0;i<6;++i){
      const y=-.07-.14*i;
      for(let s=-1;s<=1;s+=2){
        c.moveTo(0,y);c.quadraticCurveTo(.23*s,y-.025,.52*s,y-.34);
      }
    }
    c.stroke(); c.restore();
  }
  function branch(a,b,x,y,w) {
    c.strokeStyle='#aba36e';c.lineCap='round';c.lineWidth=w;
    c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke();
  }
  function bracts(x,y,s,red=false){
    c.save(); c.translate(x,y); c.rotate(random()*6.28);
    const hue=red?between(349,363):between(319,343);
    const n=red?5:3;
    for(let i=0;i<n;i++) {
      c.rotate(Math.PI*2/n+between(-.27,.27));c.save();
      c.scale(s*between(.51,1),s*between(.65,1));
      const pink=c.createLinearGradient(0,-.04,.25,-1);
      pink.addColorStop(0,'hsl('+hue+',100%,29%)');
      pink.addColorStop(.42,'hsl('+hue+',96%,49%)');
      pink.addColorStop(.81,'hsl('+(hue+3)+',95%,'+between(51,68)+'%)');
      pink.addColorStop(1,'hsl('+(hue+3)+',100%,74%)');
      c.fillStyle=pink;
      c.beginPath(); c.moveTo(0,0);
      c.bezierCurveTo(-.58,-.45,-.46,-.84,-.16,-.92);
      if(red)c.quadraticCurveTo(.06,-1.14,.29,-.88);
      else c.lineTo(.09,-1.04);
      c.bezierCurveTo(.5,-.8,.57,-.52,0,0);
      c.fill();
      c.strokeStyle='#72003344';c.lineWidth=.026;
      c.beginPath();c.moveTo(0,0);c.lineTo(.085,-.91);
      c.moveTo(.06,-.1); c.lineTo(.21,-.61);
      c.moveTo(0,-.1); c.lineTo(-.18,-.71);c.stroke();c.restore();
    }
    if(red||random()>.28){
      for(let i=0;i<3;i++) {
        c.rotate(2.1);
        c.fillStyle=random()>.53?'#ffefc6':'#fdbc52';
        c.beginPath();c.arc(s*.09,0,s*.065,0,6.29);c.fill();
      }
    }
    c.restore();
  }
  for(let j=0;j<16;++j){
    c.save();c.translate(j%4*256,Math.floor(j/4)*256);
    c.beginPath(); c.rect(4,4,248,248);c.clip();
    if(j===0)leaf(128,244,0,235,209);
    if(j===1)leaf(128,244,0,226,235,true);
    if(j===2||j===3||j>=12) {
      const herb=j===2||j===3;
      const n=herb?14:6;
      branch(128,248,128,59,herb?4:6);
      for(let i=0;i<n;i++) {
        const a=(i%2===0?1:-1)*between(.59,1.72)*(1-.47*i/n);
        leaf(128,226-137*i/n,a,between(63,105),herb?between(19,36):between(51,94));
      }
      leaf(128,104,between(-.23,.23),91,herb?30:63);
    }
    if(j>=4&&j<12){
      if(j===4||j===5)bracts(128,128,117);
      else {
        const red=j>=10, n=red?10:j===6||j===7?4:7;
        for(let k=0;k<n-1;k++) {
          const a=6.28*k/(n-1);
          bracts(128+Math.cos(a)*60,128+Math.sin(a)*60,between(38,64),red);
        }
        bracts(128,127,51,red);
      }
    }
    c.restore();
  }
  const tex=new T.CanvasTexture(c.canvas);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4;
  return tex;
}
