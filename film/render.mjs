// Headless offline capture of the live WebGL scene. No screen recorder or UI.
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const shots = JSON.parse(readFileSync(resolve(here, 'shots.json'), 'utf8'))
const args = process.argv.slice(2)
const preview = args.includes('--preview')
const names = args.filter(arg => !arg.startsWith('--'))
const selected = names.length ? shots.filter(shot => names.includes(shot.name)) : shots
if (!selected.length) throw Error('Choose a shot in shots.json')
const output = resolve(here, 'output', preview ? 'preview' : 'takes')
mkdirSync(output, { recursive: true })

const w = preview ? 896 : 2560, h = w * 9 / 16
const rate = 60, handle = 12, shutter = 0.52
function sample(shot, n) {
  const duration = shot.frames ?? 200
  const t = n / duration
  // Preserve a little velocity through the dissolves, with eased pans.
  const s = t - .057 * Math.sin(2 * Math.PI * t)
  const pose = shot.start.map((value,k) => value + (shot.end[k] - value) * s)
  return [shot.clock + n / rate, ...pose]
}
async function record(page, shot) {
  const samples = []
  // Two shutter samples per delivered frame. Extra frames straddle each cut.
  for (let i = -handle; i < (shot.frames ?? 200) + handle; ++i) {
    samples.push(sample(shot, i - shutter / 4), sample(shot, i + shutter / 4))
  }
  const count = await page.evaluate(async samples => {
    const { canvas } = window.film
    let config
    for (const [codec,width,bitrate] of [['avc1.640034',2560,75000000],['avc1.640033',2560,70000000],['avc1.64002a',1920,56000000]]) {
      const settings={codec,width,height:width*9/16,bitrate,framerate:60,
        latencyMode:'realtime',hardwareAcceleration:'prefer-hardware',avc:{format:'annexb'}}
      if ((await VideoEncoder.isConfigSupported(settings)).supported) { config=settings; break }
    }
    if (!config) throw Error('Enable hardware H.264 encoding in Chromium')
    console.info('H.264',config.codec,config.width,config.height)
    const source = config.width===canvas.width ? canvas : new OffscreenCanvas(config.width,config.height)
    const ctx = source===canvas ? null : source.getContext('2d',{alpha:false})
    const chunks = []
    let error
    const encoder = new VideoEncoder({
      output(chunk) {
        const data = new Uint8Array(chunk.byteLength)
        chunk.copyTo(data)
        chunks.push(data)
      },
      error(e) { error = e }
    })
    encoder.configure(config)
    try {
      window.film.draw(samples[0], 8)
      for (let i=0; i<samples.length; i++) {
        const pose = samples[i]
        window.film.draw(pose, i ? pose[0]-samples[i-1][0] : 0)
        if (ctx) ctx.drawImage(canvas,0,0,source.width,source.height)
        const frame = new VideoFrame(source, {timestamp:Math.round(i*1e6/60), duration:16667})
        try { encoder.encode(frame,{keyFrame:i%120===0}) }
        finally { frame.close() }
        while (!error && encoder.encodeQueueSize>4) await new Promise(r=>setTimeout(r,2))
        if (error) throw error
      }
      await encoder.flush()
      if (error) throw error
      window.film.take = new Blob(chunks)
      return [chunks.length,window.film.take.size]
    } finally {
      if (encoder.state!=='closed') encoder.close()
    }
  },samples)
  if (count[0] !== samples.length) throw Error('Incomplete take for '+shot.name)
  const fd = openSync(resolve(output,shot.name+'.h264'),'w')
  try {
    const block=1024*1024
    for (let offset=0; offset<count[1]; offset+=block) {
      const value=await page.evaluate(([i,size])=>new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onerror=()=>reject(reader.error)
        reader.onload=()=>resolve(reader.result.split(',')[1])
        reader.readAsDataURL(window.film.take.slice(i,i+size))
      }),[offset,block])
      writeSync(fd,Buffer.from(value,'base64'))
    }
  } finally { closeSync(fd) }
  await page.evaluate(()=>{ window.film.take=null })
  console.log(shot.name, count[0], 'samples,', count[1], 'bytes')
}

const server=await createServer({root,server:{host:'127.0.0.1',port:0,open:false,hmr:false},logLevel:'error'})
let browser
try {
  await server.listen()
  browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  const page=await browser.newPage({viewport:{width:w,height:h}, deviceScaleFactor:1})
  let failure
  page.on('pageerror',err=>{ console.error(err); failure=err })
  page.on('console',msg=>{
    if (msg.type()==='error') { failure=Error(msg.text()); console.error(msg.text().slice(0,900)) }
    if (msg.type()==='info') console.log(msg.text())
  })
  await page.goto(server.resolvedUrls.local[0]+'?still&high',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.sceneQA,null,{timeout:120000})
  await page.evaluate(([w,h])=>{
    const {camera,renderer,render,time,resize}=window.sceneQA
    const canvas=renderer.domElement
    const deg=Math.PI/180
    function draw([t,x,y,z,yaw,pitch,fov],dt) {
      camera.position.set(x,y,z)
      camera.rotation.set(pitch*deg,-yaw*deg,0,'YXZ')
      if(camera.fov!==fov || canvas.width!==w || canvas.height!==h) {
        camera.fov=fov
        camera.updateProjectionMatrix()
        resize(w,h)
      }
      camera.updateMatrixWorld(true)
      time.value=t-dt
      render(dt)
    }
    window.film={draw,canvas}
  },[w,h])
  for(const shot of selected) {
    if (failure) throw failure
    if (!preview) await record(page,shot)
    else {
      for(let i=0; i<3; i++) {
        const data=await page.evaluate(p=>{
          window.film.draw(p,8)
          return window.film.canvas.toDataURL('image/jpeg',.94).split(',')[1]
        },sample(shot,(shot.frames??200)*i/2))
        writeFileSync(resolve(output,shot.name+i+'.jpg'),Buffer.from(data,'base64'))
      }
      console.log(shot.name,'preview')
    }
    if(failure) throw failure
  }
} finally {
  await browser?.close()
  await server.close()
}
