// A small procedural score and sound stage, all generated at the context's sample rate.
// Scheduling uses the audio clock; footsteps use the camera's distance clock.
export function soundscape(){
  let ctx,master,score,send,air,surf,leaves,distant,nextBell,nextBar,bar=0;
  let muted=true,music=true,side=1,timer;
  const rand=(a,b)=>a+Math.random()*(b-a);
  const hz=n=>440*2**((n-69)/12);
  const gain=(value,out)=>{
    const g=ctx.createGain();g.gain.value=value;g.connect(out);return g;
  };
  function pan(value,out){
    const p=ctx.createStereoPanner();p.pan.value=value;p.connect(out);return p;
  }
  function noise(duration,channels=1,falloff=0){
    const b=ctx.createBuffer(channels,Math.round(ctx.sampleRate*duration),ctx.sampleRate);
    for(let c=0;c<channels;c++){
      const a=b.getChannelData(c);
      for(let i=0;i<a.length;i++) a[i]=rand(-1,1)*(falloff?Math.exp(-falloff*i/a.length):1);
    }
    return b;
  }
  function filter(hz,q,type,out){
    const node=ctx.createBiquadFilter();node.type=type;
    node.frequency.value=hz;node.Q.value=q;node.connect(out);
    return node;
  }
  let airLoop,strikes;
  function band(freq,q,volume,stereo,pace,depth){
    const g=gain(volume,pan(stereo,master)),f=filter(freq,q,'bandpass',g);
    const source=ctx.createBufferSource();source.buffer=airLoop;source.loop=true;
    source.playbackRate.value=rand(.74,1.23);
    source.connect(f);source.start(0,rand(0,6));
    const lfo=ctx.createOscillator();lfo.frequency.value=pace;
    lfo.connect(gain(depth,f.frequency));lfo.start();
    return g;
  }
  function hit(when,vol,attack,decay,freq,q,out,offset=0){
    const fire=ctx.createBufferSource();
    fire.buffer=strikes;fire.playbackRate.value=rand(.8,1.24);
    const e=gain(0,out);
    e.gain.setValueAtTime(.00001,when);
    e.gain.exponentialRampToValueAtTime(vol,when+attack);
    e.gain.exponentialRampToValueAtTime(.00001,when+decay);
    fire.connect(filter(freq,q,'bandpass',e));
    fire.start(when,offset);fire.stop(when+decay+.01);
  }
  function partial(time,freq,vol,attack,duration,out,detune=0,slope=0){
    const osc=ctx.createOscillator(),amp=gain(0,out);
    osc.frequency.setValueAtTime(freq+slope,time);
    if(slope)osc.frequency.exponentialRampToValueAtTime(freq,time+duration*.39);
    osc.detune.value=detune;
    amp.gain.setValueAtTime(0,time);
    amp.gain.linearRampToValueAtTime(vol,time+attack);
    amp.gain.exponentialRampToValueAtTime(.000001,time+duration);
    osc.connect(amp);osc.start(time);osc.stop(time+duration+.01);
  }
  // Plucked string with a travelling-wave loop and a damped soundboard.
  function nylon(time,note,vel){
    const f=hz(note),len=ctx.sampleRate/f-.5,whole=Math.floor(len),frac=len-whole;
    const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),a=buffer.getChannelData(0);
    let z=0;
    for(let i=0;i<=whole;i++){
      z=.55*z+.45*rand(-1,1);
      a[i]=z*.74+Math.sin(i*6.283/len)*.71+Math.sin(i*12.566/len)*.26;
    }
    for(let i=whole+1;i<a.length;i++){
      const j=i-whole;
      a[i]=.5*((1-frac)*(a[j]+a[j-1])+frac*(a[j-1]+(j>1?a[j-2]:a[whole])))*(1-2.35/f);
    }
    const src=ctx.createBufferSource(),env=gain(0,plucked);
    env.gain.setValueAtTime(0,time);
    env.gain.linearRampToValueAtTime(.092*vel,time+.009);
    env.gain.exponentialRampToValueAtTime(.0001,time+3.9);
    src.buffer=buffer;src.connect(env);src.start(time);
    partial(time,f*2,.011*vel,.014,2.9,plucked,rand(-2,2));
    partial(time,f*3,.006*vel,.01,1.8,plucked);
  }
  function felt(time,n,vel){
    const f=hz(n);
    for(const [k,v,d] of [[1,.032,5.6],[2.001,.012,3.2],[3.004,.0036,1.75],[4.013,.0025,1.32],[5.026,.001,.96]]){
      partial(time,f*k,v*vel,.023,d,piano);
      if(k<2.1)partial(time+.004,f*k,v*.52*vel,.032,d*.95,piano,3.1);
    }
    hit(time,.006*vel,.007,.124,680,.8,piano,.2);
  }
  function bell(t){
    for(const [r,v,d] of [[.5,.20,11.4],[1,.48,12.5],[1.008,.25,10],[1.192,.19,7.1],[1.505,.31,9.2],[2.016,.18,6.4],[2.744,.08,3.2],[3.922,.038,2.4],[5.05,.029,1.9]]){
      partial(t,293.66*r,.044*v,.018,d,distant);
    }
  }
  let plucked,piano,pad;
  // D major, gently displaced accents and rests, 6/8.
  const chords=[[38,50,57,61,66,69,76],[45,52,57,62,64,69,73],
    [47,54,57,62,66,71,73],[43,50,57,59,62,69,71],
    [40,52,59,62,66,67,74],[42,49,57,61,66,69,73],
    [43,50,54,59,62,69,71],[45,52,55,62,64,69,76]];
  function phrase(t,i){
    const c=chords[i%8],beat=.694;
    for(let j=1;j<4;j++){
      const f=hz(c[j]);
      for(let k of [-1,1])partial(t+j*.084,f,.0049,1.36,8.4,pad,k*4.7);
    }
    felt(t,c[0]+12,.69);
    if(i%4!==1) felt(t+beat*3.04,c[4],.64);
    const motifs=[[1,3,4,5,4],[2,4,5,4,3],[1,3,5,6,4],[1,2,4,5,3]];
    const pattern=motifs[(i+Math.floor(i/8))%4];
    for(let [j,b] of [0,.98,1.53,3.09,4.16].entries()){
      if(j===2&&i%2===0||j>2&&i%4===3)continue;
      nylon(t+.042+beat*b+rand(-.013,.012),c[pattern[j]],rand(.51,.85));
    }
    if(i%4===2)felt(t+beat*5.02,c[5],.47);
  }
  function schedule(){
    if(muted||ctx.state!=='running')return;
    const t=ctx.currentTime;
    if(t>nextBar-.46){
      nextBar=Math.max(nextBar,t+.052);
      if(music)phrase(nextBar,bar++);
      nextBar+=6*.694;
    }
    if(t>nextBell-.1){
      bell(t+.14);if(Math.random()<.55)bell(t+2.56);
      nextBell=t+rand(38,69);
    }
  }
  function init(){
    ctx=new AudioContext();
    const limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-16;limit.ratio.value=3;limit.knee.value=12;limit.connect(ctx.destination);
    master=gain(0,limit);
    score=gain(music?.71:0,master);
    const hall=ctx.createConvolver();
    hall.buffer=noise(2.82,2,6.9);
    hall.connect(filter(3800,.4,'lowpass',master));
    send=gain(.31,hall);
    const musicHall=ctx.createConvolver();
    musicHall.buffer=hall.buffer;
    musicHall.connect(gain(.39,score));
    piano=pan(.22,score);piano.connect(musicHall);
    plucked=filter(2880,.63,'lowpass',pan(-.21,score));plucked.connect(musicHall);
    pad=pan(0,score);pad.connect(musicHall);
    distant=pan(.32,master);distant.connect(hall);
    airLoop=noise(9.6,2);strikes=noise(1.1);
    air=band(365,.68,.046,-.19,.071,119);
    band(172,.88,.058,.15,.113,61);
    surf=band(792,.51,.029,.45,.086,321);
    leaves=band(4060,1.26,.014,-.57,.231,1105);
    band(2200,.67,.009,.36,.15,231);
    nextBell=ctx.currentTime+rand(12,19);nextBar=ctx.currentTime+.18;
    timer=setInterval(schedule,160);
  }
  async function power(value){
    muted=!value;
    if(!ctx)init();
    if(value){
      await ctx.resume();
      if(nextBar<ctx.currentTime)nextBar=ctx.currentTime+.066;
    }
    master.gain.setTargetAtTime(muted?0:.81,ctx.currentTime,.082);
    if(muted)setTimeout(()=>{if(muted)ctx.suspend()},640);
  }
  function step(speed){
    if(!ctx||muted)return;
    const t=ctx.currentTime+.008, v=Math.min(1.32,.55+speed*.42)*rand(.88,1.11);
    const out=pan((side*=-1)*.117,master);out.connect(send);
    partial(t,101,.071*v,.004,.097,out,rand(-13,13),71);
    hit(t,.46*v,.003,.113,528,1.17,out,rand(0,.7));
    hit(t+.006,.18*v,.002,.074,2474,.85,out,.11);
    hit(t+rand(.042,.076),.172*v,.008,.157,974,1.3,out,.24);
    for(let i=0;i<4;i++)hit(t+rand(.018,.091),rand(.008,.036)*v,.002,.047,rand(2550,5890),2,out,rand(.12,.48));
  }
  function listen(x,s,yaw,speed,t){
    if(!ctx||muted)return;
    const now=ctx.currentTime;
    const airiness=.47+.36*Math.sin(t*.65)+.19*Math.sin(t*1.04);
    const near=Math.max(0,1-Math.hypot(x+1.85,s-5)/4.8);
    const openness=Math.min(1,Math.max(0,(s+1)/22));
    const set=(param,value)=>param.setTargetAtTime(value,now,.23);
    set(surf.gain,.016+.024*openness+.017*(1+Math.sin(t*.65+1.66)));
    set(air.gain,.031+.025*airiness+.008*speed);
    set(leaves.gain,.006+.007*airiness+.016*near);
    set(distant.pan,.72*Math.sin(Math.atan2(15.4-x,18.45-s)-yaw));
  }
  document.addEventListener('visibilitychange',()=>{
    if(!ctx||muted)return;
    if(document.hidden)ctx.suspend();else ctx.resume();
  });
  return {
    step,listen,
    toggle:()=>power(muted),
    toggleScore(){
      if(muted){music=true;power(true)}else music=!music;
      score.gain.setTargetAtTime(music?.71:0,ctx.currentTime,.23);
      if(music)nextBar=ctx.currentTime+.08;
    },
    get active(){return !muted},get music(){return !muted&&music}
  };
}
