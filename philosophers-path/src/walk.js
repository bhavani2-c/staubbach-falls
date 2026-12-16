import {gap,deck,clamp,bridges} from './shared.js';
import {advance,west,east} from './bounds.js';
import {SpringAudio} from './audio.js';

const sites=[
 [-2.42,8.2,.106,-.046],
 [-2.585,2.25,-.142,-.221],
 [.08,-11.32,-.011,-.209],
 [-2.42,2.8,.57,-.62]
];
const $=id=>document.getElementById(id);
const pressed=(id,v)=>$(id).setAttribute('aria-pressed',String(v));
const approach=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const mixAngle=(a,b,rate,dt)=>approach(a,a+Math.atan2(Math.sin(b-a),Math.cos(b-a)),rate,dt);
const smooth=v=>clamp(v)**2*(3-2*clamp(v));

const coarse=matchMedia('(pointer:coarse)').matches;

function panel(actions){
 const hud=$('hud'),menu=$('info');
 let timer;
 function open(value){
  menu.hidden=!value;
  hud.classList.toggle('open',value);$('help').setAttribute('aria-expanded',String(value));
 }
 function wake(){
  hud.classList.remove('idle');clearTimeout(timer);
  timer=setTimeout(()=>hud.classList.add('idle'),3300);
 }
 for(let e of ['pointermove','pointerdown','keydown'])window.addEventListener(e,wake);
 wake();
 $('help').onclick=()=>open(menu.hidden);
 $('home').onclick=()=>{actions.visit(0);open(false)};
 $('bridge').onclick=()=>{actions.visit(2);open(false)};
 $('sound').onclick=actions.audio;
 $('music').onclick=actions.music;
 $('stroll').onclick=()=>{actions.stroll();open(false)};
 $('screen').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
  open(false);
 };
 if(!document.fullscreenEnabled)$('screen').style.display='none';
 if(coarse)$('guide').innerHTML='<div><dt>Walk</dt><dd>Drag on the left</dd></div><div><dt>Look around</dt><dd>Drag on the right</dd></div><div><dt>Guided stroll</dt><dd>Walking icon</dd></div>';
 hud.addEventListener('pointerup',e=>{if(e.target.closest('button'))requestAnimationFrame(()=>document.activeElement.blur())});
 return open;
}
export function walker(camera,canvas){
 const audio=new SpringAudio(),keys=new Set();
 let x,z,yaw,pitch,az,el,vx=0,vz=0,phase=0,pace=0;
 let sound=false,music=true,journey=null;
 const noBob=matchMedia('(prefers-reduced-motion:reduce)').matches;
 function stop(){
   journey=null;pressed('stroll',false);
 }
 function at(X,Z,A,P){
   stop();
   [x,z,yaw,pitch,az,el]=[X,Z,A,P,A,P];
   pace=vx=vz=phase=0;
 }
 function visit(i){at(...sites[i])}
 visit(0);
 function toggleSound(){
  sound=!sound;pressed('sound',sound);
  audio.setEnabled(sound).catch(e=>{console.warn('Audio unavailable',e);sound=false;pressed('sound',false)});
 }
 function toggleMusic(){
   music=!music;pressed('music',music);audio.setMusic(music);
   if(music&&!sound)toggleSound();
 }
 // First align to the footpath, approach the nearest crossing in front,
 // then turn onto its centreline. On the bridge the next stroll exits it.
 function stroll(){
   if(journey&&journey.stage!=='rest'){stop();return}
   const westSide=x<0;
   const lane=westSide?-3.43:5.16;
   const side=westSide?1:-1;
   const nearby=bridges.find(b=>Math.abs(z-b)<.8);
   const onBridge=nearby!==undefined && x>west && x<east;
   const target=onBridge?nearby:
     [...bridges].sort((a,b)=>b-a).find(b=>b<=z+.35)??bridges[1];
   journey={stage:onBridge?'exit':'approach',target,side:onBridge?(x<.25?1:-1):side,lane,elapsed:0};
   pressed('stroll',true);
 }
 const open=panel({visit,music:toggleMusic,audio:toggleSound,stroll});
 const moveCodes=['KeyW','KeyS','KeyA','KeyD','ArrowDown','ArrowUp','ArrowLeft','ArrowRight','KeyQ','KeyE'];
 window.addEventListener('keydown',e=>{
   if(e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.code==='Space'&&e.target.closest?.('button'))return;
   if(moveCodes.includes(e.code)||e.code==='Space')e.preventDefault();
   if(e.repeat)return;
   if(moveCodes.includes(e.code))stop();
   keys.add(e.code);
   if(/^Digit[1-4]$/.test(e.code)){visit(+e.code.slice(-1)-1);open(false)}
   if(e.code==='KeyM')toggleSound();
   if(e.code==='KeyB')toggleMusic();
   if(e.code==='KeyH'){$('hud').classList.toggle('hide');open(false)}
   if(e.code==='Escape'){open(false);stop();$('hud').classList.remove('hide')}
   if(e.code==='Space'){stroll();open(false)}
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));
 const down=k=>keys.has(k)?1:0;
 const stick=$('joystick');
 let look=null,joy=null,sx=0,sy=0;
 canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   open(false);
   if(e.pointerType==='touch'&&e.clientX<innerWidth*.42 && !joy){
     stop();
     joy={id:e.pointerId,x:e.clientX,y:e.clientY};
     stick.style.cssText='display:block;left:'+(joy.x-46)+'px;top:'+(joy.y-46)+'px';
   }else if(!look)look={id:e.pointerId,x:e.clientX,y:e.clientY};
   canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
   if(joy&&e.pointerId===joy.id){
     const dx=e.clientX-joy.x,dy=e.clientY-joy.y,len=Math.max(42,Math.hypot(dx,dy));
     sx=dx/len;sy=-dy/len;
     stick.firstElementChild.style.transform='translate('+sx*33+'px,'+-sy*33+'px)';
   }
   if(look&&e.pointerId===look.id){
     const k=(e.pointerType==='touch'?-1:1)*2.26/Math.max(590,innerHeight);
     if(Math.abs(e.clientX-look.x)+Math.abs(e.clientY-look.y)>0)stop();
     az+=(e.clientX-look.x)*k;
     el=clamp(el-(e.clientY-look.y)*k,-1.46,1.47);
     look.x=e.clientX;look.y=e.clientY;
   }
 });
 function release(e){
   if(look?.id===e.pointerId)look=null;
   if(joy?.id===e.pointerId){stick.style.display='none';stick.firstElementChild.style.transform='none';joy=null;sx=sy=0}
 }
 for(let e of ['pointercancel','pointerup','lostpointercapture'])canvas.addEventListener(e,release);
 window.addEventListener('blur',()=>{keys.clear();look=null;if(joy)release({pointerId:joy.id})});
 function update(dt,t){
   const oldX=x,oldZ=z;
   let tx=0,tz=0;
   if(journey){
    const j=journey;
    j.elapsed+=dt;
    if(j.stage==='approach'){
     const left=z-j.target;
     const dir=Math.sign(left);
     let dx=j.lane-x;
     tx=clamp(dx*1.1,-.52,.52);
     tz=-dir*Math.min(1.31,Math.abs(left)*2.6);
     const glance=j.side*(.142+Math.sin(t*.69)*.086);
     az=mixAngle(az,dir===1?glance+j.side*.85*(1-smooth(left/2.1)):Math.PI-j.side*.32,2.8,dt);
     el=approach(el,-.065-.072*(1-smooth(Math.abs(left)/3))+.023*Math.sin(t*.45),2,dt);
     if(Math.abs(left)<.145)j.stage='cross';
    }else if(j.stage==='cross'||j.stage==='exit'){
     const crossing=j.stage==='cross',goal=crossing?0:j.side>0?5.18:-3.49;
     const remaining=goal-x;
     tx=clamp(remaining*1.55,-1.21,1.21);
     tz=clamp((j.target-z)*3,-1,1);
     az=mixAngle(az,j.side*1.46*smooth(Math.abs(remaining)/1.96),3.1,dt);
     el=approach(el,crossing?-.14-.11*(1-smooth(Math.abs(remaining)/2.4)):-.055,2,dt);
     if(Math.abs(remaining)<.047){j.stage='rest';j.elapsed=0}
    }else{
      az=mixAngle(az,0,2,dt);el=approach(el,x>west&&x<east?-.165:-.046,1.5,dt);
      if(j.elapsed>1.5)stop();
    }
   }else{
     az+=dt*(down('ArrowRight')-down('ArrowLeft'))*1.45;
     el=clamp(el+dt*(down('KeyE')-down('KeyQ'))*.83,-1.46,1.47);
     const dz=down('KeyW')+down('ArrowUp')-down('KeyS')-down('ArrowDown')+sy;
     const dx=down('KeyD')-down('KeyA')+sx;
     const k=(down('ShiftLeft')||down('ShiftRight')?2.6:1.48)/Math.max(1,Math.hypot(dz,dx));
     tx=(dx*Math.cos(yaw)+dz*Math.sin(yaw))*k;
     tz=(dx*Math.sin(yaw)-dz*Math.cos(yaw))*k;
   }
   yaw=mixAngle(yaw,az,18,dt);pitch=approach(pitch,el,18,dt);
   vx=approach(vx,tx,11,dt);vz=approach(vz,tz,11,dt);
   [x,z]=advance(x,z,vx*dt,vz*dt);
   const distance=Math.hypot(x-oldX,z-oldZ);
   const speed=distance/Math.max(.0001,dt);
   pace=approach(pace,Math.min(1.28,speed/1.48),9,dt);
   const last=phase;
   phase+=Math.PI*distance/(.65+.061*speed);
   if(Math.floor(phase/Math.PI)>Math.floor(last/Math.PI))audio.step(speed);
   const bob=noBob?0:pace;
   const sway=.029*Math.sin(phase)*bob;
   const height=1.57+(gap(z)<.81?deck(x):0)-.0235*Math.cos(phase*2)*bob+(noBob?0:.0028*Math.sin(t*1.73));
   camera.position.set(x+sway*Math.cos(yaw),height,z+sway*Math.sin(yaw));
   camera.rotation.set(pitch+.002*bob*Math.cos(2*phase+.3),-yaw-.0028*bob*Math.sin(phase),-.005*bob*Math.sin(phase+.34),'YXZ');
   audio.update({x,y:height,z,yaw,speed,dt});
 }
 return {at,update,report:()=>({x,z,yaw,pitch,sound,music,pace,journey:journey?.stage,steps:Math.floor(phase/Math.PI)})};
}
