import * as T from 'three';
import { makeMaterials } from './lime.js';
import { createAegean } from './aegean.js';
import { createCyclades } from './cyclades.js';
import { createGarden } from './garden.js';
import { createStreet } from './street.js';
import { walker } from './walk.js';
import { lighting,bakeLight,makePipeline } from './light.js';

const query=new URLSearchParams(location.search);
const $=id=>document.getElementById(id);
const rad=Math.PI/180;
function run(){
  const canvas=$('scene');
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'});
  const gl=renderer.getContext();
  const low=query.has('lite')||(!query.has('high')&&matchMedia('(pointer: coarse)').matches);
  if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))throw new Error('This scene needs HDR rendering in WebGL 2.');
  const camera=new T.PerspectiveCamera(59,1,.055,12000);
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0xdeddd7,.00055);
  const dir=new T.Vector3(.5,.59,-.65).normalize();
  const sun=lighting(renderer,scene,dir,low);
  const M=makeMaterials();
  const garden=createGarden(scene,M);
  createStreet(scene,M,garden);
  createCyclades(scene,M);
  const sea=createAegean(scene,M,dir);
  sea(0);garden.update(0);
  bakeLight(renderer,scene,sun);
  const pipeline=makePipeline(renderer,camera,low);
  function resize(){
    const w=innerWidth,h=innerHeight;
    camera.aspect=w/h;
    camera.fov=Math.max(56,Math.min(79,2*Math.atan(1.009/(w/h))/rad));
    camera.updateProjectionMatrix();
    const ratio=Math.min(devicePixelRatio,Math.sqrt((low?1000000:2900000)/(w*h)));
    const W=Math.round(w*ratio),H=Math.round(h*ratio);
    renderer.setSize(W,H,false);
    pipeline.resize(W,H);
  }
  window.addEventListener('resize',resize);resize();
  const walk=walker(camera,query);
  let prev=performance.now(),elapsed=0,frames=0;
  if(query.has('clean'))document.body.classList.add('clean');
  function draw(now){
    const dt=Math.min(.1,Math.max(0,(now-prev)*.001));prev=now;elapsed+=dt;
    walk(elapsed,dt);
    sea(elapsed);garden.update(elapsed);
    pipeline.draw(scene,elapsed,dt);
    if(++frames===1){
      document.body.classList.add('done');
      setTimeout(()=>$('hint').style.opacity='0',5300);
      setTimeout(()=>$('loader').hidden=true,600);
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try {run()} catch(e) {
    document.querySelector('#loader span').textContent=e.message;
    console.error(e);
  }
}));
