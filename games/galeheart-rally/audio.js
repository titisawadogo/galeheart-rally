/** Local original samples with a layered motor, filtered wind and a soft limiter. */
export class RallyAudio {
 constructor(){this.enabled=true;this.ctx=null;this.buffers=new Map();this.events=0;this.music=null;}
 async unlock(){
  if(!this.ctx){
   this.ctx=new AudioContext();const ctx=this.ctx;this.master=ctx.createGain();this.master.gain.value=.42;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.knee.value=12;limiter.ratio.value=4;this.master.connect(limiter).connect(ctx.destination);
   this.motor=ctx.createOscillator();this.motor.type='triangle';this.motorGain=ctx.createGain();this.motorGain.gain.value=0;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=340;this.motor.connect(filter).connect(this.motorGain).connect(this.master);this.motor.start();
   this.harmonic=ctx.createOscillator();this.harmonic.type='sine';this.harmonicGain=ctx.createGain();this.harmonicGain.gain.value=0;this.harmonic.connect(this.harmonicGain).connect(this.master);this.harmonic.start();
   const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),samples=noise.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;this.wind=ctx.createBufferSource();this.wind.buffer=noise;this.wind.loop=true;this.windFilter=ctx.createBiquadFilter();this.windFilter.type='lowpass';this.windFilter.frequency.value=600;this.windGain=ctx.createGain();this.windGain.gain.value=0;this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master);this.wind.start();
   this.tireFilter=ctx.createBiquadFilter();
   this.tireFilter.type='bandpass';this.tireFilter.Q.value=2.6;
   this.tireGain=ctx.createGain();this.tireGain.gain.value=0;
   this.wind.connect(this.tireFilter).connect(this.tireGain).connect(this.master);
   this.ready=Promise.all(['harbor-flight','ui','crystal','boost','hit','power','countdown','go','finish','sail'].map(async name=>{const r=await fetch('/assets/galeheart-rally/audio/'+name+'.wav');if(!r.ok)throw Error('Missing audio '+name);this.buffers.set(name,await ctx.decodeAudioData(await r.arrayBuffer()));}));
  }
  await this.ctx.resume();await this.ready;return this.ctx.state==='running';
 }
 play(name){if(!this.enabled||this.ctx?.state!=='running')return;const buffer=this.buffers.get(name);if(!buffer)return;const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();gain.gain.value=['hit','sail'].includes(name)?.5:.8;source.buffer=buffer;source.connect(gain).connect(this.master);source.start();source.onended=()=>{source.disconnect();gain.disconnect();};this.events++;}
 startMusic(){if(this.music||!this.ctx||!this.buffers.has('harbor-flight'))return;this.music=this.ctx.createBufferSource();this.music.buffer=this.buffers.get('harbor-flight');this.music.loop=true;this.musicGain=this.ctx.createGain();this.musicGain.gain.value=.14;this.music.connect(this.musicGain).connect(this.master);this.music.start();}
 cue(kind){
  if(!this.enabled||this.ctx?.state!=='running')return;
  const notes={fall:[360,75,.7],rescue:[240,760,.5],jump:[180,430,.22],block:[900,500,.2],shield:[480,1100,.4],vortex:[160,420,.6],pulse:[130,38,.45],anchor:[260,120,.22],spark:[1050,320,.18],needle:[420,880,.28],tempest:[190,75,.5],aegis:[480,1100,.4],tailwind:[200,620,.4],echo:[640,440,.5]};
  const n=notes[kind];if(!n)return;const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=['pulse','fall','vortex'].includes(kind)?'triangle':'sine';o.frequency.setValueAtTime(n[0],t);o.frequency.exponentialRampToValueAtTime(n[1],t+n[2]);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.12,t+.018);g.gain.exponentialRampToValueAtTime(.001,t+n[2]);o.connect(g).connect(this.master);o.start(t);o.stop(t+n[2]+.01);o.onended=()=>{o.disconnect();g.disconnect();};this.events++;
 }
 event(e){this.cue(e.type==='useItem'?e.item:e.type);const map={coin:'crystal',box:'power',itemReady:'power',useItem:'power',wall:'hit',contact:'hit',hit:'hit',countdown:'countdown',go:'go',finish:'finish',glider:'sail',land:'sail',boost:'boost',turbo:'boost',rocket:'boost'};if(map[e.type])this.play(map[e.type]);}
 update(race,paused=false){if(!this.ctx)return;const r=race.player,speed=Math.abs(r.speed),active=!paused&&['racing','countdown','finishing'].includes(race.state),t=this.ctx.currentTime;const gear=speed<13?0:speed<25?1:speed<37?2:3;
  const revs=43+speed*2.45-gear*12+(r.lastInput.gas?7:0)+(r.boost>0?13:0);
  this.motor.frequency.setTargetAtTime(revs,t,.065);this.harmonic.frequency.setTargetAtTime(revs*2.01,t,.065);
  const scrub=Math.max(...race.players.map(p=>p.gliding||p.jump||p.falling||p.rescue?0:Math.min(1,Math.abs(p.slipAngle||0)*2)*Math.min(1,Math.abs(p.speed)/24)));
  this.tireFilter.frequency.setTargetAtTime(720+scrub*1090,t,.065);
  this.tireGain.gain.setTargetAtTime(active?scrub*.21:0,t,.06);
  this.motorGain.gain.setTargetAtTime(active&&!r.gliding?.035+Math.min(.04,speed*.001):0,t,.12);this.harmonicGain.gain.setTargetAtTime(active&&!r.gliding?.012:0,t,.12);this.windGain.gain.setTargetAtTime(active?Math.min(.07,speed*.0011)+(r.gliding?.035:0):0,t,.16);this.windFilter.frequency.setTargetAtTime(400+speed*25,t,.2);if(this.musicGain)this.musicGain.gain.setTargetAtTime(paused?.07:.14,t,.2);}
 toggle(){this.enabled=!this.enabled;if(this.master)this.master.gain.setTargetAtTime(this.enabled?.42:0,this.ctx.currentTime,.05);return this.enabled;}
}
