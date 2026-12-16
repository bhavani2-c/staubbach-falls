import { clamp, fenced, fenceX, houses, houseDistance, path, spur } from './world.js'
import { soundscape } from './sound.js'

const {sin,cos,hypot,abs,PI,exp}=Math
const ease=(a,b,rate,dt)=>b+(a-b)*exp(-rate*dt)
const marks=[
  [0,0,0,.067],
  [4.16,-15.96,1.05,.193],
  [161,-485,.69,1.02],
  [-4.12,-92.3,.57,.03]
]
const signs=[[fenceX(-1,-9.1)-.225,-9.1],[(path(-95)+spur(-95))*.5,-95]]
function clear(x,z,obstacles) {
  if(z>61 || z< -598)return false
  let verge=abs(x-path(z))
  if(z< -84&&z> -510)verge=Math.min(verge,abs(x-spur(z)))
  if(verge>30 && hypot(x-164,z+490)>24)return false
  if(hypot(x-196,z+521)<20.8)return false
  for(const s of [-1,1]){
    if(fenced(s,z)&&abs(x-fenceX(s,z))<.38)return false
  }
  for(const [sx,sz] of signs)if(hypot(x-sx,z-sz)<.29)return false
  for(const h of houses){
    const dx=x-h.x,dz=z-h.z
    if(abs(dx)>12||abs(dz)>12)continue
    const u=dx*h.c-dz*h.s,v=dz*h.c+dx*h.s
    if(houseDistance(x,z,h)<.31 || abs(u)<h.w/2+.29 && v>0 && v<h.d/2+1.62 && !h.barn)return false
    if(!h.barn&&u>0&&u<h.w*.5+1.2&&abs(v)<h.d*.51)return false
  }
  for(const [tx,tz,r] of obstacles)if(abs(x-tx)<r&&abs(z-tz)<r)return false
  return true
}

export function walker({camera,renderer,scene,surface:ground}){
  const audio=soundscape()
  const $=id=>document.getElementById(id)
  const canvas=renderer.domElement,stick=$('stick')
  const openingYaw=()=>clamp((.8-camera.aspect)*.39,0,.166)
  let x=0,z=0,eye=ground(x,z)+1.65,yaw=openingYaw(),pitch=.067,vx=0,vz=0,travel=0
  let targetYaw=yaw,targetPitch=pitch,elapsed=0,step=0,bob=0,auto=false,branch=false,lookFree=0
  let drag=null,move=null,forward=0,right=0,lock=false,fade=0
  const keys=new Set()
  const obstacles=scene.userData.obstacles??[]
  function setState(id,value){
    $(id).setAttribute('aria-pressed',String(value))
  }
  function menu(open){
    $('guide').hidden=!open
    $('guideButton').setAttribute('aria-expanded',String(open))
  }
  function wake(){
    document.body.classList.remove('idle')
    clearTimeout(fade)
    fade=setTimeout(()=>document.body.classList.add('idle'),4800)
  }
  function cancel(){
    keys.clear();vx=vz=forward=right=0;move=drag=null
    stick.hidden=true
  }
  function automatic(on){
    auto=on;lookFree=0
    if(on)branch=z< -87&&z> -510&&abs(x-spur(z))<abs(x-path(z))
    setState('walk',auto)
    $('walkLabel').textContent=auto?'Stop walking':'Follow the trail'
  }
  function jump(i){
    const pos=marks[i]
    if(!pos)return
    cancel();automatic(false);menu(false)
    ;[x,z,yaw,pitch]=pos
    if(i===0)yaw=openingYaw()
    targetYaw=yaw;targetPitch=pitch
    eye=ground(x,z)+1.65;bob=0
    camera.position.set(x,eye,z)
    camera.rotation.set(pitch,-yaw,0,'YXZ')
    canvas.animate([{opacity:.25},{opacity:1}],{duration:360})
  }
  function unlockSound(){
    audio.init();setState('sound',audio.active)
  }
  function engage(){
    canvas.focus({preventScroll:true});unlockSound();menu(false);document.body.classList.add('engaged')
  }
  function sound(){setState('sound',audio.toggleSound())}
  function music(){setState('music',audio.toggleMusic())}
  function fullscreen(){
    if(document.fullscreenElement)document.exitFullscreen()
    else document.documentElement.requestFullscreen?.()?.catch(()=>{})
  }
  function capture(){
    if(document.pointerLockElement)document.exitPointerLock()
    else canvas.requestPointerLock?.()?.catch(()=>{})
  }
  function toggleWalk(){
    engage();automatic(!auto)
  }
  document.querySelector('nav').addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur()})
  $('sound').onclick=sound
  $('music').onclick=music
  $('screen').onclick=fullscreen
  if(!document.fullscreenEnabled)$('screen').hidden=true
  document.addEventListener('fullscreenchange',()=>setState('screen',!!document.fullscreenElement))
  $('guideButton').onclick=()=>menu($('guide').hidden)
  $('walk').onclick=toggleWalk
  $('closeGuide').onclick=()=>menu(false)
  document.querySelectorAll('[data-view]').forEach(button=>{
    button.onclick=()=>{engage();jump(+button.dataset.view)}
  })
  document.addEventListener('pointerlockchange',()=>{
    lock=document.pointerLockElement===canvas
    document.body.classList.toggle('locked',lock)
    drag=null
  })
  const commands={
    KeyM:music,KeyN:sound,KeyF:fullscreen,KeyL:capture,Space:toggleWalk,
    KeyH:()=>document.body.classList.toggle('clean'),
    Escape:()=>{menu(false);automatic(false);document.body.classList.remove('clean')},
    Slash:()=>menu($('guide').hidden),Home:()=>jump(0)
  }
  const walking=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown']
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return
    if(!e.repeat){
      if(commands[e.code]) {commands[e.code]();e.preventDefault();return}
      const num=+e.key
      if(num>0&&num<=marks.length){engage();jump(num-1);return}
      if(['ArrowLeft','ArrowRight','KeyE','KeyQ'].includes(e.code))lookFree=5
      if(walking.includes(e.code)){engage();automatic(false)}
    }
    keys.add(e.code)
    if(e.code.startsWith('Arrow'))e.preventDefault()
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  addEventListener('blur',()=>{cancel();automatic(false)})
  canvas.addEventListener('dblclick',()=>{if(!lock)capture()})
  canvas.addEventListener('pointerdown',e=>{
    engage()
    if(lock)return
    canvas.setPointerCapture(e.pointerId)
    const p={id:e.pointerId,x:e.clientX,y:e.clientY}
    if(e.pointerType==='touch'&&p.x<innerWidth*.4){
      move=p;automatic(false)
      stick.hidden=false
      stick.style.left=p.x+'px';stick.style.top=p.y+'px'
      stick.firstChild.style.transform=''
    }else drag=p
  })
  addEventListener('pointermove',e=>{
    if(!lock)wake()
    if(move?.id===e.pointerId){
      let dx=e.clientX-move.x,dy=e.clientY-move.y
      const scale=Math.max(48,hypot(dx,dy))
      forward=-dy/scale;right=dx/scale
      stick.firstChild.style.transform='translate('+32*right+'px,'+(-32*forward)+'px)'
      return
    }
    if(!lock&&drag?.id!==e.pointerId)return
    const dx=lock?e.movementX:e.clientX-drag.x
    const dy=lock?e.movementY:e.clientY-drag.y
    if(drag){drag.x=e.clientX;drag.y=e.clientY}
    const gain=lock?.0021:(e.pointerType==='touch'?.0044:.0034)
    lookFree=5
    targetYaw+=dx*gain
    targetPitch=clamp(targetPitch-dy*gain,-1.43,1.51)
  })
  function release(e){
    if(move?.id===e.pointerId){forward=right=0;stick.hidden=true;move=null}
    if(drag?.id===e.pointerId)drag=null
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,release)
  wake()
  function held(key){return keys.has(key)?1:0}
  function update(dt){
    elapsed+=dt
    const speed=held('ShiftLeft')||held('ShiftRight')?3.6:1.52
    targetYaw+=(held('ArrowRight')-held('ArrowLeft'))*dt*1.45
    targetPitch=clamp(targetPitch+(held('KeyE')-held('KeyQ'))*dt*1.07,-1.43,1.51)
    yaw=ease(yaw,targetYaw,22,dt);pitch=ease(pitch,targetPitch,22,dt)
    let f=forward+held('KeyW')-held('KeyS')+held('ArrowUp')-held('ArrowDown')
    let r=right+held('KeyD')-held('KeyA')
    lookFree=Math.max(0,lookFree-dt)
    const scale=speed/Math.max(1,hypot(f,r))
    let dx=(sin(yaw)*f+cos(yaw)*r)*scale, dz=(-cos(yaw)*f+sin(yaw)*r)*scale
    if(auto){
      if(z< -88.5)branch=true
      const route=branch?spur:path
      const off=route(z-1.1)-x
      const len=hypot(off,1.1)
      dx=speed*off/len;dz=-speed*1.1/len
      // While following the path, return to the view down the trail gradually
      // after the visitor stops panning. Look up on the final approach.
      if(!lookFree&&!drag&&!lock){
        const arrival=clamp((-z-468)/37)
        const along=Math.atan2(route(z-9)-x,9)
        const bearing=Math.atan2(204-x,z+520)
        const wanted=along+(bearing-along)*arrival
        const turn=wanted-targetYaw
        targetYaw+=Math.atan2(sin(turn),cos(turn))*(1.-exp(-1.21*dt))
        targetPitch=ease(targetPitch,.058+1.035*arrival*arrival,.68,dt)
      }
      if(z<= -505)automatic(false)
    }
    vx=ease(vx,dx,10,dt);vz=ease(vz,dz,10,dt)
    const prevX=x,prevZ=z
    const n=Math.max(1,Math.ceil(hypot(vx,vz)*dt/.085))
    for(let i=0;i<n;i++){
      const tx=x+vx*dt/n,tz=z+vz*dt/n
      if(clear(tx,tz,obstacles)){x=tx;z=tz}
      else if(clear(tx,z,obstacles))x=tx
      else if(clear(x,tz,obstacles))z=tz
    }
    const stride=hypot(x-prevX,z-prevZ)
    if(stride<.0001&&auto&&dt>.01)automatic(false)
    travel+=stride/(speed>2?.95:.774)
    if(travel>=step+1){step=Math.floor(travel);audio.footstep(x,z,speed,step%2?-1:1)}
    bob=ease(bob,clamp(stride/Math.max(.001,dt)/1.61),9,dt)
    eye=ease(eye,ground(x,z)+1.65,16,dt)
    const gait=travel*PI
    const sway=.018*sin(gait)*bob
    camera.position.set(x+cos(yaw)*sway,eye-.022*cos(gait*2)*bob+.0028*sin(elapsed*1.5),z+sin(yaw)*sway)
    camera.rotation.set(pitch+sin(gait*2-.24)*.0019*bob,-yaw,.0043*sin(gait)*bob,'YXZ')
    camera.updateMatrixWorld()
    audio.update(camera,elapsed)
  }
  function reframe(){
    if(x===0&&z===0&&!document.body.classList.contains('engaged')){
      targetYaw=yaw=openingYaw()
      camera.rotation.set(pitch,-yaw,0,'YXZ')
    }
  }
  addEventListener('resize',reframe)
  reframe()
  return {update,jump}
}
