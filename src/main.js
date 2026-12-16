import './assets.js'
import { walker } from './walk.js'
import * as T from 'three'
import { ground, path } from './world.js'
import { buildSky } from './air.js'
import { buildAlps } from './alps.js'
import { buildForest } from './forest.js'
import { buildFalls } from './falls.js'
import { pastureHeight } from './surface.js'
import { buildTrail } from './trail.js'
import { buildMeadow } from './meadow.js'
import { buildChalets } from './chalets.js'
import { pipeline, lightRig } from './optics.js'

const canvas=document.querySelector('#view')
const params=new URLSearchParams(location.search)
function fail(message){
  const title=document.querySelector('#loading h1')
  title.style.font='normal 18px system-ui'
  title.style.maxWidth='min(440px,90vw)'
  title.style.textAlign='center'
  title.textContent=message
  document.querySelector('#loading div').hidden=true
  document.body.classList.remove('ready')
}
const options={canvas,powerPreference:'high-performance',alpha:true}
const context=canvas.getContext('webgl2',{alpha:true,powerPreference:options.powerPreference})
if (!context) {
  fail('This walk needs WebGL 2. Enable hardware acceleration or try another browser.')
  throw new Error('WebGL 2 unavailable')
}
const renderer=new T.WebGLRenderer({...options,context})
renderer.setClearColor(0,0)
renderer.info.autoReset=false
const gl=renderer.getContext(), dbg=gl.getExtension('WEBGL_debug_renderer_info')
const device=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):''
const lite=params.has('lite')||(!params.has('high')&&(/swiftshader|llvmpipe|Mali|Adreno/i.test(device)||matchMedia('(pointer:coarse)').matches))
console.info('Three.js r'+T.REVISION,device,lite?'efficient':'high')
const scene=new T.Scene(), camera=new T.PerspectiveCamera(57,1,.105,9400)
scene.fog=new T.FogExp2(0xadc7da,.00086)
const time=new T.Uniform(0)
const ctx={scene,camera,time,renderer,lite,ground,path}
T.DefaultLoadingManager.itemStart('world')
const loading=new Promise(resolve=>{ T.DefaultLoadingManager.onLoad=resolve })
T.DefaultLoadingManager.onError=url=>console.error('Missing texture',url)
const progress=p=>document.querySelector('#loading i').style.width=p+'%'
function place(x,z,yaw,pitch){
  camera.position.set(x,ground(x,z)+1.65,z)
  camera.rotation.set(pitch,-yaw,0,'YXZ')
}
async function start(){
  progress(12)
  await new Promise(resolve=>requestAnimationFrame(resolve))
  place(0,0,0,.067)
  const light=lightRig(ctx)
  light.shadows(camera.position)
  buildSky(ctx)
  const trees=buildAlps(ctx)
  const trail=buildTrail(ctx)
  ctx.surface=pastureHeight(scene.userData.pasture)
  buildForest(ctx,trees)
  progress(41)
  const volume=buildFalls(ctx)
  buildChalets(ctx)
  const meadow=buildMeadow(ctx)
  trail(camera);meadow(camera)
  const output=pipeline(ctx,volume)
  function resize(){
    const w=innerWidth,h=innerHeight
    const ratio=Math.min(devicePixelRatio,Math.sqrt((lite?1150000:2700000)/(w*h)))
    camera.aspect=w/h
    camera.fov=57+Math.max(0,Math.min(1,(1.25-camera.aspect)/.78))*19
    camera.updateProjectionMatrix()
    output.resize(Math.round(w*ratio),Math.round(h*ratio))
  }
  resize(); addEventListener('resize',resize)
  progress(65)
  T.DefaultLoadingManager.itemEnd('world')
  await loading
  progress(83)
  light.bake()
  const walk=walker(ctx)
  let previous=performance.now()
  function render(dt){
    time.value+=dt
    trail(camera);meadow(camera)
    light.shadows(camera.position)
    output.render(dt)
  }
  function animate(){
    const now=performance.now(),dt=Math.min(.1,(now-previous)*.001)
    previous=now
    walk.update(dt)
    render(dt)
    requestAnimationFrame(animate)
  }
  render(0)
  progress(100)
  document.body.classList.add('ready')
  if(import.meta.env.DEV)window.sceneQA={camera,scene,renderer,render,place,walk,time,resize:output.resize}
  console.info('Ready',JSON.stringify(renderer.info.render))
  if(!(import.meta.env.DEV&&params.has('still')))requestAnimationFrame(animate)
}
start().catch(e=>{console.error(e);fail('Unable to load the valley. Reload the page or try the standalone edition.')})
