import { rng, clamp, roadDistance, entryDistance } from './world.js'

// Everything here is synthesized. Discrete events are scheduled against the
// audio clock so animation frame jitter doesn't modulate notes or echoes.
export function soundscape(){
  let ac,field,score,master,reverb,white,steps,bells,water,wind,spray,hiss
  let ambient=false,music=false,nextBell=3,nextBeat=0,bar=0
  const rand=rng(904)
  function gain(to,amount=1) {
    const n=ac.createGain();n.gain.value=amount;n.connect(to);return n
  }
  function filter(to,type,frequency,q=.56){
    const f=ac.createBiquadFilter()
    f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(to)
    return f
  }
  function noise(to,cut,q,level,type='bandpass'){
    const f=filter(to,type,cut,q)
    const g=gain(f,level), source=ac.createBufferSource()
    source.buffer=white;source.loop=true;source.connect(g);source.start(0,rand()*5)
    return g
  }
  function pan(to,x,y,z){
    const p=ac.createPanner()
    p.panningModel='equalpower';p.distanceModel='inverse'
    p.refDistance=22;p.rolloffFactor=.28
    p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z
    p.connect(to)
    return p
  }
  function sourceBuffer(seconds,channels,fill){
    const b=ac.createBuffer(channels,Math.ceil(ac.sampleRate*seconds),ac.sampleRate)
    for(let k=0;k<channels;k++){
      const arr=b.getChannelData(k)
      for(let i=0;i<arr.length;i++)arr[i]=fill(i/ac.sampleRate,k)
    }
    return b
  }
  function stepBuffer() {
    const length=.31
    const b=sourceBuffer(length,1,t=>{
      const envelope=(1-Math.exp(-280*t))*Math.exp(-24*t)+.42*Math.exp(-((t-.14)**2)/.0028)
      return (.44*Math.sin(6.28*t*(103-172*t))+.24*(rand()-.5))*envelope
    })
    const out=b.getChannelData(0)
    for(let j=0;j<65;j++){
      const t0=rand()*.185, freq=540+3800*rand(), mag=(.05+rand()*.18)*(.7+.3*Math.cos(t0*42))
      for(let i=0;i<ac.sampleRate*.039;i++){
        const t=i/ac.sampleRate
        out[i+Math.floor(t0*ac.sampleRate)]+=mag*(Math.sin(t*freq*6.28)+1.4*rand()-.7)*Math.exp(-t*224)
      }
    }
    return b
  }
  function init(){
    if(ac){if(ac.state==='suspended')ac.resume();return}
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!Audio)return
    ac=new Audio()
    const compressor=ac.createDynamicsCompressor()
    compressor.threshold.value=-15;compressor.ratio.value=3
    compressor.connect(ac.destination)
    master=gain(compressor,.78);field=gain(master,0);score=gain(master,0)
    white=sourceBuffer(7,1,()=>2*rand()-1)
    steps=Array.from({length:7},stepBuffer)
    const hall=ac.createConvolver()
    hall.buffer=sourceBuffer(3.8,2,t=>(2*rand()-1)*Math.exp(-1.44*t)*clamp(t*21))
    hall.connect(master)
    reverb=gain(hall,.29)
    // Keep the sends post-fader so muting either bus also mutes its send.
    field.connect(gain(reverb,.31));score.connect(gain(reverb,1.8))
    const rush=pan(field,195,24,-520)
    water=gain(rush,.55)
    noise(water,190,.55,.78)
    noise(water,740,.66,.28)
    hiss=filter(water,'lowpass',3500)
    noise(hiss,3300,.57,.14)
    spray=gain(field,0)
    wind=gain(field,.1)
    for(const side of [-1,1]){
      const channel=ac.createStereoPanner()
      channel.pan.value=side*.72;channel.connect(wind)
      noise(channel,210,.73,.75)
      noise(channel,720,.75,.22)
      noise(channel,2200,.84,.075)
      const droplets=ac.createStereoPanner()
      droplets.pan.value=side*.92;droplets.connect(spray)
      noise(droplets,2950,.7,.28)
    }
    bells=pan(field,-50,1,-79)
    const echo=ac.createDelay(1)
    echo.delayTime.value=.47
    bells.connect(echo);echo.connect(gain(field,.16))
    nextBeat=ac.currentTime+.14
    setLevels()
  }
  function setLevels(){
    if(!ac)return
    field.gain.setTargetAtTime(ambient?.68:0,ac.currentTime,.19)
    score.gain.setTargetAtTime(music?.58:0,ac.currentTime,.41)
  }
  function tone(to,start,f,amp,attack,duration,detune=0){
    const osc=ac.createOscillator(), env=gain(to,0)
    osc.frequency.value=f
    osc.detune.value=detune
    env.gain.setValueAtTime(0,start)
    env.gain.linearRampToValueAtTime(amp,start+attack)
    env.gain.exponentialRampToValueAtTime(.00002,start+attack+duration)
    osc.connect(env);osc.start(start);osc.stop(start+attack+duration+.05)
  }
  function bell(t,f,l){
    for(const [r,a,len] of [[1,.56,2.9],[1.47,.61,2.06],[2.08,.31,1.26],[2.74,.25,.66],[3.54,.17,.41],[4.36,.1,.22]]) {
      tone(bells,t,f*r,l*a,.004,len)
    }
  }
  const chords=[
    [38,45,52,54,57,64],[33,45,52,57,59,64],
    [35,42,50,54,61,66],[31,43,50,57,59,62],
    [38,45,50,54,57,61],[30,42,49,52,57,64],
    [31,43,50,54,59,62],[33,45,52,55,59,62]
  ]
  const melody=[69,64,66,62,61,57,64,59,62,66,69,73,71,69,64,61]
  const hz=m=>440*2**((m-69)/12)
  function piano(t,m,velocity) {
    for(const [harmonic,amp,len] of [[1,1,4.4],[2.001,.23,3.8],[3.005,.1,1.38],[4.01,.042,.9],[5.02,.024,.64]]){
      tone(score,t,hz(m)*harmonic,velocity*amp,.018,len)
    }
    tone(score,t+.004,hz(m),velocity*.29,.024,3,3.5)
  }
  function phrase(t) {
    const ch=chords[bar%chords.length]
    for(const m of ch.slice(0,4)) for(let d of [-5,4])
      tone(score,t,hz(m),.009,2.6,8.6,d)
    piano(t,ch[1],.036)
    piano(t+.29,ch[3],.029)
    piano(t+1.13,melody[2*bar%16],.036)
    if(bar%3!==2)piano(t+2.78,melody[(2*bar+1)%16],.027)
    if(bar%3===1)piano(t+3.47,ch[4],.019)
    bar++
  }
  function update(camera,elapsed) {
    if(!ac||ac.state!=='running')return
    const t=ac.currentTime,p=camera.position,m=camera.matrixWorld.elements
    const ear=ac.listener
    if(ear.positionX){
      for(const [i,key] of ['X','Y','Z'].entries()){
        ear['position'+key].value=m[12+i];ear['forward'+key].value=-m[8+i];ear['up'+key].value=m[4+i]
      }
    }else{
      ear.setPosition(p.x,p.y,p.z)
      ear.setOrientation(-m[8],-m[9],-m[10],m[4],m[5],m[6])
    }
    const proximity=1/(1+Math.hypot(p.x-195,p.z+520)*.009)
    const gust=.9+.26*Math.sin(elapsed*.48)+.17*Math.sin(elapsed*.82+1.6)+.085*Math.cos(elapsed*1.43)
    water.gain.setTargetAtTime((.54+proximity*1.24)*(.96+.055*gust),t,.25)
    spray.gain.setTargetAtTime(proximity**2*.63,t,.35)
    hiss.frequency.setTargetAtTime(1550+proximity*5600,t,.37)
    wind.gain.setTargetAtTime(.206*gust,t,.16)
    if(ambient&&t>nextBell){
      let f=rand()>.6?493:384
      bells.positionX.value=p.x-47+rand()*17;bells.positionZ.value=p.z-22+rand()*39
      bell(t+.1,f,.031)
      bell(t+.41+rand()*.18,f*1.018,.017)
      if(rand()<.45)bell(t+1.4,f*.717,.021)
      nextBell=t+11+rand()*19
    }
    if(music&&nextBeat<t+.36){
      const start=Math.max(t+.03,nextBeat)
      phrase(start);nextBeat=start+5.6
    }
  }
  function footstep(x,z,speed,side){
    if(!ac||!ambient)return
    const gravel=Math.min(roadDistance(x,z),entryDistance(x,z))<0
    const pan=ac.createStereoPanner()
    pan.pan.value=side*.145;pan.connect(field)
    const src=ac.createBufferSource()
    src.buffer=steps[Math.floor(rand()*steps.length)]
    src.playbackRate.value=.83+.23*rand()+speed*.034
    const amp=gain(filter(pan,'lowpass',gravel?3800:790),(.17+.042*speed)*(gravel?1:.55))
    src.connect(amp);src.start()
    src.onended=()=>{src.disconnect();amp.disconnect();pan.disconnect()}
  }
  return {init(){ if(!ac)ambient=true;init() },update,footstep,
    get active(){return ambient},
    toggleSound(){ambient=ac? !ambient:true;init();setLevels();return ambient},
    toggleMusic(){music=!music;init();setLevels();return music}
  }
}
