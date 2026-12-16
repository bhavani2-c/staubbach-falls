import * as T from 'three';
import { height,center,west,east } from './street.js';
import { soundscape } from './sound.js';

const $=id=>document.getElementById(id);
const {sin,cos,min,max,hypot,abs,atan2}=Math;
const rad=Math.PI/180;
const clamp=(x,a,b)=>min(b,max(a,x));
const follow=(x,y,k,dt)=>T.MathUtils.damp(x,y,k,dt);
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const poses=[[.008,0,4.3,27.848],[-.318,2.065,-54.65,20.76],[1.822,23.594,106.05,7.54],[.42,10.3,24,18]];
function tourAim(s){
  const keys=[[-4,-3,19],[0,4.3,27.848],[1.86,-7,25.1],[3.82,-14,23.55],
    [6.87,23,25.54],[9.5,36,19.9],[11.38,29,20.66],[15.01,12,21.14],
    [17.68,19,18],[20.53,44,13.72],[22.1,80,8.4],[23.2,106.05,7.54]];
  for(let j=1;j<keys.length;j++){
    const [a,y,p]=keys[j-1],[b,q,k]=keys[j];
    if(s<b){
      const f=smooth((s-a)/(b-a));return [y+(q-y)*f,p+(k-p)*f];
    }
  }
  return [106.05,7.54];
}
export function walker(camera,query){
  const sound=soundscape(),canvas=$('scene'),stick=$('pad'),key=new Set();
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let x,s,yaw,pitch,targetYaw,targetPitch,dx=0,ds=0,walking=false;
  let drag=null,finger=null,joy=[0,0],phase=0,stride=0,weight=0,y=0,ready=false;
  const pressed=(id,v)=>$(id).setAttribute('aria-pressed',String(v));
  function guide(on){$('guide').hidden=!on;pressed('help',on)}
  function dismiss(){guide(false);$('hint').style.opacity='0'}
  function tour(on){
    if(on&&s>23.32)pose(0);
    walking=on;
    pressed('tour',on);
    if(on)dismiss();
  }
  function pose(i){
    [x,s,targetYaw,targetPitch]=poses[i]||poses[0];
    const portrait=smooth((1.08-camera.aspect)/.65);
    targetYaw+=portrait*([11.7,-9.5,8.6,0][i]||0);
    yaw=targetYaw;pitch=targetPitch;y=height(s);
    weight=dx=ds=phase=stride=0;
    tour(false);if(ready)dismiss();
    ready=true;
  }
  pose(Number(query.get('view')));
  if(query.has('stroll'))tour(true);
  function audioState(){
    pressed('sound',sound.active);pressed('music',sound.music);
    $('sound').title=sound.active?'Mute sound (M)':'Enable sound and music (M)';
    $('music').title=sound.music?'Mute music (B)':'Enable music (B)';
  }
  $('tour').onclick=()=>tour(!walking);
  $('sound').onclick=()=>{sound.toggle();audioState()};
  $('music').onclick=()=>{sound.toggleScore();audioState()};
  $('help').onclick=()=>guide($('guide').hidden);
  if(!document.fullscreenEnabled)$('full').hidden=true;
  $('full').onclick=()=>{
    if(document.fullscreenElement)document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(()=>{});
  };
  for(let b of document.querySelectorAll('button[data-pose]'))b.onclick=()=>pose(Number(b.dataset.pose));
  for(let b of document.querySelectorAll('button'))b.addEventListener('click',()=>b.blur());
  const keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ShiftLeft','KeyQ','KeyE'];
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const c=e.code;
    if(keys.includes(c)){
      e.preventDefault();key.add(c);tour(false);dismiss();return;
    }
    if(e.repeat)return;
    if(c==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();tour(!walking)}
    else if(['Digit1','Digit2','Digit3'].includes(c))pose(Number(e.key)-1);
    else if(c==='KeyH')document.body.classList.toggle('clean');
    else if(c==='KeyM')$('sound').click();
    else if(c==='KeyB')$('music').click();
    else if(c==='Slash')$('help').click();
    else if(c==='KeyF'&&document.fullscreenEnabled)$('full').click();
    else if(c==='Escape'){guide(false);tour(false);document.body.classList.remove('clean')}
  });
  addEventListener('keyup',e=>key.delete(e.code));
  addEventListener('blur',()=>{key.clear();drag=null;finger=null;joy=[0,0];stick.firstElementChild.style.transform=''});
  canvas.addEventListener('pointerdown',e=>{
    if(drag||e.button>0)return;
    canvas.setPointerCapture(e.pointerId);dismiss();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const k=camera.fov/innerHeight*(e.pointerType==='touch'?1.32:1.67);
    targetYaw-=(e.clientX-drag.x)*k;
    targetPitch=clamp(targetPitch-(e.clientY-drag.y)*k,-74,78);
    drag.x=e.clientX;drag.y=e.clientY;
    tour(false);
  });
  canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null});
  function steer(e){
    const r=stick.getBoundingClientRect();
    let u=e.clientX-r.x-r.width*.5,v=e.clientY-r.y-r.height*.5;
    const q=1/max(30,hypot(u,v));
    joy=[u*q,-v*q];
    stick.firstElementChild.style.transform='translate('+u*q*24+'px,'+v*q*24+'px)';
  }
  stick.addEventListener('pointerdown',e=>{
    if(finger!==null)return;
    dismiss();tour(false);finger=e.pointerId;
    stick.setPointerCapture(finger);steer(e);
  });
  stick.addEventListener('pointermove',e=>{if(e.pointerId===finger)steer(e)});
  stick.addEventListener('lostpointercapture',e=>{
    if(e.pointerId===finger){finger=null;joy=[0,0];stick.firstElementChild.style.transform=''}
  });
  const down=(...ids)=>Number(ids.some(c=>key.has(c)));
  const normAngle=angle=>atan2(sin(angle*rad),cos(angle*rad))/rad;
  function update(t,dt){
    let u=down('KeyD')-down('KeyA')+joy[0],v=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')+joy[1];
    targetYaw+=dt*72*(down('ArrowRight')-down('ArrowLeft'));
    targetPitch=clamp(targetPitch+dt*52*(down('KeyE')-down('KeyQ')),-74,78);
    const mag=max(1,hypot(u,v));
    const boost=down('ShiftRight','ShiftLeft');
    const rate=(boost?2.29:1.27)/mag;
    let vx=(sin(yaw*rad)*v+cos(yaw*rad)*u)*rate;
    let vs=(cos(yaw*rad)*v-sin(yaw*rad)*u)*rate;
    if(walking){
      const end=smooth((s-18.8)/4.5);
      const pace=(.92-.17*Math.exp(-((s-3)**2)/2)-.12*Math.exp(-((s-10)**2)/3))*(1.-.57*end);
      const aimX=center(s+.22)*(1-end)+end*poses[2][0];
      vx=clamp((aimX-x)*3,-1.13,1.13);vs=pace;
      let [az,angle]=tourAim(s);
      az+=smooth((1.08-camera.aspect)/.65)*(11.7*(1-smooth(s/2.4))+8.6*smooth((s-21)/2.5));
      targetYaw+=normAngle(az-targetYaw)*(1-Math.exp(-2.44*dt));
      targetPitch=follow(targetPitch,angle,2.62,dt);
      if(s>=poses[2][1]-.012){tour(false);dx=ds=0;vs=vx=0}
    }
    yaw=follow(yaw,targetYaw,17,dt);pitch=follow(pitch,targetPitch,17,dt);
    dx=follow(dx,vx,12,dt);ds=follow(ds,vs,12,dt);
    const oldX=x,oldS=s;
    s=clamp(s+ds*dt,-3.51,23.636);
    const extra = Math.max(
      .18*smooth(1.35-Math.abs(s-1.04)*2),
      .44*smooth(1.16-Math.abs(s-14.87)*1.17),
      .21*smooth(1.64-Math.abs(s-20.94)*1.93)
    );
    const margin=.305;
    x=clamp(x+dx*dt,west(s)+margin+extra,east(s)-margin);
    if(s>23.06&&x<.075&&oldX>.075)x=.076;
    else if(s>23.06&&x<.075)s=23.06;
    const distance=hypot(s-oldS,x-oldX);
    const speed=distance/max(.001,dt);
    weight=follow(weight,min(1,speed/.9),8,dt);
    // Heel drops make one impulse for each step. The lateral sway takes
    // two steps to repeat. Distance drives both the camera and the sound.
    stride+=distance/(s<18.96?.485+.05*speed:.633);
    if(Math.floor(stride)>Math.floor(phase))sound.step(speed);
    phase=stride;
    const cycle=phase*Math.PI;
    const rock=weight*(calm?0:1);
    const side=sin(cycle)*.024*rock;
    y=follow(y,height(s),19,dt);
    const breathe=calm?0:.004*sin(t*1.63);
    camera.position.set(x+cos(yaw*rad)*side,y+1.61+breathe-.023*rock*cos(2*cycle),-s+sin(yaw*rad)*side);
    const tilt=.221*smooth((pitch-5)/21);
    const angle=pitch*rad-Math.atan(tilt*Math.tan(camera.fov*rad*.5));
    camera.rotation.set(-angle-.0021*rock*sin(2*cycle),-yaw*rad+.0013*rock*cos(cycle),.0038*rock*sin(cycle),'YXZ');
    camera.projectionMatrix.elements[9]=-tilt;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    sound.listen(x,s,yaw*rad,speed,t);
  }
  return update;
}
