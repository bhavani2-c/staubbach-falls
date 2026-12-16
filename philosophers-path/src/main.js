import * as T from 'three';
import {loadMaps} from './maps.js';
import {noiseTexture} from './shared.js';
import {lightWorld,bakeBounce} from './light.js';
import {buildSakura} from './sakura.js';
import {buildKyoto} from './kyoto.js';
import {buildTerrain} from './terrain.js';
import {waveField,buildBed} from './river.js';
import {makeLens} from './lens.js';
import {buildGarden} from './garden.js';
import {buildPetals} from './petals.js';
import {walker} from './walk.js';

const byId=id=>document.getElementById(id);
const args=new URLSearchParams(location.search),test=args.has('test');
const quality=args.has('low')||matchMedia('(pointer: coarse)').matches?'low':'high';
const loading=byId('loading');
const progress=async n=>{
 document.querySelector('#bar span').style.width=n+'%';
 await new Promise(resolve=>requestAnimationFrame(resolve));
};
async function start(){
 const renderer=new T.WebGLRenderer({canvas:byId('view'),powerPreference:'high-performance',antialias:false,alpha:false});
 if(!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float'))throw new Error('Half-float color buffers are unavailable');
 renderer.info.autoReset=false;
 const camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.045,180);
 camera.layers.enable(1);
 const scene=new T.Scene(),time={value:0},sun=new T.Vector3(-.002,.254,-1).normalize();
 let lens;
 function size(){
   const limit=quality==='low'?1040000:3020000;
   renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(limit/(innerWidth*innerHeight)),1.7));
   renderer.setSize(innerWidth,innerHeight,false);
   camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<1?65:58;
   camera.updateProjectionMatrix();lens?.resize();
 }
 size();window.addEventListener('resize',size);
 const input=walker(camera,byId('view'));
 const ctx={scene,renderer,camera,time,quality,sun};
 await progress(12);
 ctx.maps=await loadMaps();ctx.noise=noiseTexture();ctx.waves=waveField();
 ctx.light=lightWorld(ctx);
 await progress(31);
 const fallen=buildTerrain(ctx);
 buildBed(ctx);
 await progress(43);
 buildKyoto(ctx);
 await progress(57);
 buildSakura(ctx);
 buildGarden(ctx);
 buildPetals(ctx,fallen);
 await progress(74);
 bakeBounce(ctx);
 lens=makeLens(ctx);
 await progress(90);
 let last=0,count=0,frameStart=0,fps=0;
 function animate(now){
  requestAnimationFrame(animate);
  const dt=last?Math.min(.09,(now-last)*.001):.016;
  last=now;if(document.hidden)return;
  time.value+=dt;
  input.update(dt,time.value);
  renderer.info.reset();
  lens.render(dt);
  if(++count===1)frameStart=now;
  if(count>16){fps=Math.round((count-1)*1000/(now-frameStart));count=0;}
  if(!loading.classList.contains('out')){
    document.querySelector('#bar span').style.width='100%';
    loading.classList.add('out');
    if(test){
      loading.hidden=true;loading.style.display='none';byId('hud').style.display='none';
      window.walk={ready:true,at:input.at,stats:()=>({...input.report(),time:time.value.toFixed(2),camera:camera.position.toArray().map(x=>x.toFixed(2)),calls:renderer.info.render.calls,tris:renderer.info.render.triangles,fps})};
    }
  }
 }
 requestAnimationFrame(animate);
}
start().catch(error=>{
 console.error(error);
 loading.innerHTML='<p>Philosopher’s Path requires a browser with WebGL 2 and hardware acceleration.</p>';
});
