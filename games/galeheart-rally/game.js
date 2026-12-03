import * as THREE from 'three';
import {EffectComposer} from '/vendor/three-examples/postprocessing/EffectComposer.js';
import {RenderPass} from '/vendor/three-examples/postprocessing/RenderPass.js';
import {UnrealBloomPass} from '/vendor/three-examples/postprocessing/UnrealBloomPass.js';
import {OutputPass} from '/vendor/three-examples/postprocessing/OutputPass.js';
import {GameLink} from '../../core/net.js';
import {WheelInput} from './input.js';
import {Race,CHARACTERS,ordinal,formatTime} from './logic.js';
import {CIRCUITS,CURRENT_CIRCUIT,setCircuit,getCircuit,TRACK_SAMPLES,TRACK_LENGTH,surfaceAt,clamp} from './track.js';
import {chasePose} from './visual-frame.js';
import {lightRace} from './race-lighting.js';
import {loadWorld,makeSky} from './world.js';
import {createRaceFeedback} from './race-feedback.js';
import {rescuePosition} from './action-motion.js';
import {POWERS} from './powers.js';
import {PartyLobby} from './party.js';
import {SplitScreen} from './split-screen.js';
import {RallyAudio} from './audio.js';
import {RallyEffects,RallyEffectsPass} from './effect-runtime.js';
const $=id=>document.getElementById(id),V=THREE.Vector3;
const renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.info.autoReset=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
const scene=new THREE.Scene();makeSky(scene);const updateLighting=lightRace(scene,renderer);
const effects=new RallyEffects(renderer);
const camera=new THREE.PerspectiveCamera(57,innerWidth/innerHeight,.15,4000);const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));composer.addPass(new RallyEffectsPass(effects,camera));composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.15,.3,1.6));composer.addPass(new OutputPass());
const feedback=createRaceFeedback(scene),reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const audio=new RallyAudio(),wheels=Array.from({length:4},()=>new WheelInput()),wheel=wheels[0],keys=new Set();
const phoneUse=[false,false,false,false],lastRemoteItems=[false,false,false,false],itemPulses=[false,false,false,false],captureDeadlines=[0,0,0,0],notices=new Map(),cpuAssisted=new Set();
let lastPresence=[],keyboardFallback=false;
let selected='veya',laps=1,circuit='lanternwind-harbor';try{selected=localStorage.getItem('galeheart.courier')||'veya';laps=localStorage.getItem('galeheart.laps')==='3'?3:1;}catch{}
try{circuit=getCircuit(localStorage.getItem('galeheart.circuit')).id;}catch{}setCircuit(circuit);
if(!CHARACTERS.some(c=>c.id===selected))selected='veya';
const party=new PartyLobby(CHARACTERS,selected),split=new SplitScreen(renderer,scene,$('split-hud'));
let race=new Race({character:selected,laps,circuit,players:party.members}),world=null,paused=false,driverConfirmed=false,usingPhone=false,lastFeedback=0,lastFrame=performance.now(),noticeUntil=0,resultsShown=false,cameraReady=false,draws=0,frames=[];
function unlockSound(){audio.unlock().then(()=>audio.startMusic()).catch(error=>console.warn('Audio needs a computer tap:',error.message));}
function notify(message,seconds=1.5,slot=0){notices.set(slot,{text:message,until:race.time+seconds});if(slot===0){$('notice').textContent=message;noticeUntil=race.time+seconds;}}
function event(e){audio.event(e);const r=race.racers.find(r=>r.id===e.racer);feedback.event(e,r,{enhanced:effects.available});effects.event(e,r);const slot=r?.humanSlot;if(slot!=null){const text={fall:'Going down!',rescue:'Courier rescue',jump:'Airborne',block:'Shield blocked the hit',shield:'Aegis bloom',vortex:'Cyclone mantle',pulse:'Sonic crest',turbo:'Tailwind turbo',coin:'Galeheart cell',itemReady:'Power ready',glider:'Sail deployed',land:'Touchdown',lap:'Next lap',finalLap:'Final lap',playerFinish:'Finished',finish:'Race complete',hit:'Courier hit'};if(text[e.type])notify(text[e.type],1.5,slot);if(['hit','turbo','coin'].includes(e.type))link.feedback({type:'rumble',slot,pattern:e.type==='hit'?[35,20,35]:10});}}
function rebuild(){setCircuit(circuit);world?.setCourse(CURRENT_CIRCUIT);race=new Race({laps,circuit,players:party.members,onEvent:event});race.previewSlot=party.focus;world?.reset();feedback.reset();effects.reset();cameraReady=false;split.reset();resultsShown=false;noticeUntil=0;notices.clear();$('results').hidden=true;const ratio=party.members.length>1?1:Math.min(devicePixelRatio,1.5);renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);}
function construct(){party.sync(lastPresence);party.resetReady();cpuAssisted.clear();keyboardFallback=false;rebuild();paused=false;driverConfirmed=false;lastRemoteItems.fill(false);itemPulses.fill(false);keys.clear();for(const w of wheels)w.reset();captureDeadlines.fill(performance.now()+10000);$('join-phones').hidden=false;$('intro').hidden=false;$('hud').hidden=true;$('split-hud').hidden=true;$('pause').hidden=true;syncSelection();}
function syncSelection(){
 const focused=party.players.get(party.focus)||party.members[0],c=CHARACTERS.find(c=>c.id===focused.character);selected=c.id;race.previewSlot=focused.slot;
 document.body.dataset.menu=driverConfirmed?'circuit':'courier';document.body.dataset.players=party.members.length;
 $('selection-title').textContent=driverConfirmed?'Choose your circuit':party.members.length>1?`Choose P${focused.slot+1} courier`:'Choose your courier';$('circuit-options').hidden=!driverConfirmed;$('back-courier').hidden=!driverConfirmed&&!focused.ready;
 $('course-name').textContent=CURRENT_CIRCUIT.name;$('course-description').textContent=CURRENT_CIRCUIT.subtitle;
 document.querySelectorAll('[data-circuit]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.circuit===circuit)));
 $('chosen').textContent=driverConfirmed?CURRENT_CIRCUIT.name:c.name;$('chosen-role').textContent=driverConfirmed?CURRENT_CIRCUIT.subtitle:c.role;$('chosen-kart').textContent=driverConfirmed?`${Math.round(CURRENT_CIRCUIT.length)} m / ${party.members.length} ${party.members.length===1?'player':'players'}`:c.kart;
 document.querySelectorAll('.character').forEach(b=>{const owner=party.members.find(p=>p.character===b.dataset.id);b.classList.toggle('selected',b.dataset.id===c.id);b.setAttribute('aria-pressed',String(b.dataset.id===c.id));b.disabled=focused.ready||!!(owner&&owner.slot!==focused.slot);b.dataset.owner=owner?`P${owner.slot+1}`:'';});
 document.querySelectorAll('[data-laps]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.laps)===laps)));
 $('start').disabled=!driverConfirmed&&focused.ready;$('start').innerHTML=driverConfirmed?'Start race <span>Enter / P1 A</span>':focused.ready?'Waiting for friends':party.members.length===1?'Confirm courier <span>Enter / A</span>':`Ready P${focused.slot+1} <span>Enter / A</span>`;
 $('menu-hint').textContent=driverConfirmed?'P1 chooses the circuit and starts / B to go back':party.members.length>1?'Each phone chooses its courier / A ready / B change':'Arrows to choose / Enter to confirm';
 $('party-players').replaceChildren();for(const p of party.members){const b=document.createElement('button');b.className='party-player';b.dataset.slot=p.slot;b.setAttribute('aria-pressed',String(p.slot===party.focus));const name=CHARACTERS.find(c=>c.id===p.character).name;b.innerHTML='<strong class="party-name"></strong><span class="party-detail"></span>';b.querySelector('strong').textContent=`P${p.slot+1} · ${p.name}`;b.querySelector('span').textContent=`${name} / ${!p.connected?'Reconnecting':p.ready?'Ready':p.keyboard?'Keyboard':'Choosing'}`;b.title=`P${p.slot+1} · ${p.name} / ${name}`;b.onclick=()=>{party.focus=p.slot;syncSelection();cameraReady=false;};$('party-players').append(b);}
 $('join-phones').textContent=`Add phones / ${lastPresence.filter(p=>p.occupied).length} of 4`;
}
function choose(id,slot=party.focus){if(race.state!=='ready'||driverConfirmed||!party.choose(slot,id))return;party.focus=slot;if(slot===0)try{localStorage.setItem('galeheart.courier',id);}catch{}rebuild();syncSelection();audio.play('ui');}
function chooseCircuit(id){if(race.state!=='ready')return;circuit=getCircuit(id).id;try{localStorage.setItem('galeheart.circuit',circuit);}catch{}rebuild();syncSelection();audio.play('ui');}
function navigate(direction,slot=party.focus){if(race.state!=='ready')return;if(driverConfirmed){if(slot!==0)return;if(['up','down'].includes(direction)){const i=CIRCUITS.findIndex(c=>c.id===circuit);chooseCircuit(CIRCUITS[(i+(direction==='up'?-1:1)+3)%3].id);}if(['left','right'].includes(direction)){laps=laps===1?3:1;try{localStorage.setItem('galeheart.laps',String(laps));}catch{}race.laps=laps;syncSelection();}return;}const step={left:-1,right:1,up:-4,down:4}[direction];if(step&&party.navigate(slot,step)){party.focus=slot;rebuild();syncSelection();audio.play('ui');}}
function begin(){if(!world||!party.allReady)return;unlockSound();for(const w of wheels)w.reset();captureDeadlines.fill(performance.now()+10000);race.start();document.body.dataset.menu='race';$('join-phones').hidden=true;$('intro').hidden=true;$('pairing-popover').hidden=true;$('hud').hidden=race.players.length>1;$('split-hud').hidden=race.players.length===1;cameraReady=false;split.reset();}
function confirm(slot=0){if(!world)return;if(paused){resume();return;}if(race.state==='ready'){if(!driverConfirmed){party.ready(slot,true);if(party.allReady)driverConfirmed=true;syncSelection();audio.play('ui');}else if(slot===0)begin();}else if(race.state==='results'&&slot===0){construct();if(party.members.length===1){party.ready(0);driverConfirmed=true;syncSelection();begin();}}}
function back(slot=party.focus){if(race.state!=='ready')return;party.ready(slot,false);party.focus=slot;driverConfirmed=false;syncSelection();}
function requiredPhones(){return party.members.filter(p=>!p.keyboard&&!cpuAssisted.has(p.slot)&&!(p.slot===0&&keyboardFallback)&&race.playerFor(p.slot)?.finishTime==null);}
function pause(reason='Press A or Enter to resume.'){if(!world||['ready','results'].includes(race.state))return;paused=true;keys.clear();for(const w of wheels)w.release();$('pause-reason').textContent=reason;$('pause').hidden=false;const now=performance.now();$('continue-cpu').hidden=!requiredPhones().some(p=>!p.connected||!wheels[p.slot].read(now).live);}
function resume(){const now=performance.now();if(party.members.length===1&&!party.members[0].connected)keyboardFallback=true;const missing=requiredPhones().filter(p=>!p.connected||!wheels[p.slot].read(now).live||!wheels[p.slot].armed);if(missing.length){$('pause-reason').textContent='Reconnect or calibrate '+missing.map(p=>'P'+(p.slot+1)).join(', ')+', then resume.';$('continue-cpu').hidden=false;return;}paused=false;$('pause').hidden=true;lastFrame=now;unlockSound();}
const link=new GameLink({
 onOrientation:(sample,slot)=>{const member=party.players.get(slot);if(!member||!party.accepts(slot,sample.playerId)||!race.playerFor(slot))return;phoneUse[slot]=true;wheels[slot].sample(sample,performance.now(),{canCapture:paused||race.state==='ready'||race.state==='countdown'||performance.now()<captureDeadlines[slot]});},
 onCommand:(cmd,slot)=>{
  const member=party.players.get(slot);if(!member||!race.playerFor(slot))return;
  if(!member.id&&cmd.playerId&&slot===0){member.id=cmd.playerId;member.keyboard=false;member.connected=true;}
  if(!party.accepts(slot,cmd.playerId))return;
  const now=performance.now(),w=wheels[slot],before=w.mode;w.command(cmd,now);
  if(cmd.type==='gamepad'||cmd.type==='controller-mode')phoneUse[slot]=true;
  if(slot===0&&cmd.type==='gamepad')keyboardFallback=false;
  if(cpuAssisted.has(slot)){if(cmd.type==='button'&&cmd.button==='2'&&cmd.pressed!==false){cpuAssisted.delete(slot);race.setConnected(slot,true);pause(`P${slot+1} returned. Calibrate if needed, then resume.`);}return;}
  if(cmd.type==='controller-mode'&&w.mode!==before){captureDeadlines[slot]=now+10000;if(race.state==='racing')pause(`P${slot+1} changed controls. Calibrate if needed, then resume.`);}
  if(cmd.type==='navigate')navigate(cmd.direction,slot);
  if(cmd.type==='home'&&slot===0){location.href='/';return;}
  if(cmd.type==='pause'){paused?resume():pause(`Paused by P${slot+1}.`);return;}
  if(cmd.type==='recentre'||cmd.type==='calibrate'){w.reset();captureDeadlines[slot]=now+10000;if(race.state==='racing')pause(`P${slot+1}: hold the phone level, then resume.`);}
  if(cmd.type==='button'&&cmd.pressed!==false){if(cmd.button==='2')confirm(slot);if(race.state==='ready'){if(['left','right','up','down'].includes(cmd.button))navigate(cmd.menuDirection||cmd.button,slot);if(cmd.button==='1')back(slot);}else if(cmd.button==='right'&&!paused)itemPulses[slot]=true;}
 },
 onPresence:p=>{
  lastPresence=p.slots||[];const changes=party.sync(lastPresence,{locked:race.state!=='ready'});const count=lastPresence.filter(s=>s.occupied).length;$('connection').textContent=count?`${count} ${count===1?'phone':'phones'} connected`:'Keyboard ready';
  for(const member of party.members){const r=race.playerFor(member.slot);if(r)r.gamertag=member.name;}
  if(race.state==='ready'){if(changes.some(c=>!c.renamed)){driverConfirmed=driverConfirmed&&party.allReady;rebuild();}if(world)syncSelection();}
  else for(const change of changes){const r=race.playerFor(change.slot);if(!r||change.renamed)continue;wheels[change.slot].release();captureDeadlines[change.slot]=performance.now()+10000;if(change.connected){cpuAssisted.delete(change.slot);if(change.slot===0)keyboardFallback=false;}race.setConnected(change.slot,change.connected);if(!['results','finishing'].includes(race.state))pause(change.connected?`P${change.slot+1} reconnected. Resume when ready.`:`P${change.slot+1} disconnected. Reconnect, or continue with CPU assistance.`);}
  sendProfile();
 },
});
function sendProfile(){link.feedback({type:'controller-profile',profile:'wheel'});}
const profileTimer=setInterval(sendProfile,850);
$('join-phones').onclick=async()=>{const panel=$('pairing-popover');panel.hidden=!panel.hidden;if(panel.hidden)return;try{const res=await fetch('/api/pairing');if(!res.ok)throw Error();const p=await res.json();$('lobby-qr').src=p.qr;$('lobby-address').textContent=p.url;$('lobby-address').href=p.url;$('lobby-pair-status').textContent='Scan with each phone on the same Wi-Fi.';}catch{$('lobby-pair-status').textContent='Could not prepare pairing. Try again.';}};
$('close-pairing').onclick=()=>$('pairing-popover').hidden=true;
$('continue-cpu').onclick=()=>{const now=performance.now();for(const p of requiredPhones())if(!p.connected||!wheels[p.slot].read(now).live){cpuAssisted.add(p.slot);race.setConnected(p.slot,false);}resume();};
for(const c of CIRCUITS){const b=document.createElement('button');b.dataset.circuit=c.id;b.className='circuit-option';b.innerHTML=`<canvas width=140 height=70 aria-hidden=true></canvas><span><b>${c.name}</b><small>${c.subtitle}</small></span>`;b.onclick=()=>chooseCircuit(c.id);$('circuit-options').append(b);const ctx=b.querySelector('canvas').getContext('2d'),samples=getCircuit(c.id).samples,minX=Math.min(...samples.map(p=>p.x)),maxX=Math.max(...samples.map(p=>p.x)),minZ=Math.min(...samples.map(p=>p.z)),maxZ=Math.max(...samples.map(p=>p.z)),scale=Math.min(120/(maxX-minX),52/(maxZ-minZ));ctx.lineWidth=3;ctx.strokeStyle='#efc184';ctx.beginPath();samples.forEach((p,i)=>{const x=10+(p.x-minX)*scale,y=9+(p.z-minZ)*scale;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.stroke();}
$('back-courier').onclick=()=>{back();audio.play('ui');};
$('start').onclick=()=>{unlockSound();confirm(driverConfirmed?0:party.focus);};$('again').onclick=()=>confirm(0);$('resume').onclick=resume;$('change-courier').onclick=()=>construct();
for(const c of CHARACTERS){const b=document.createElement('button');b.className='character';b.dataset.id=c.id;b.setAttribute('aria-label',c.name+' · '+c.role);b.innerHTML=`<img alt="" id="portrait-${c.id}"><span>${c.name}</span>`;b.onclick=()=>{unlockSound();choose(c.id);};$('characters').append(b);}
for(const b of document.querySelectorAll('[data-laps]'))b.onclick=()=>{if(race.state!=='ready')return;laps=Number(b.dataset.laps);race.laps=laps;try{localStorage.setItem('galeheart.laps',String(laps));}catch{}syncSelection();};
$('sound').onclick=()=>{if(audio.ctx?.state!=='running')unlockSound();else audio.toggle();};
function fullscreen(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});}$('fullscreen').onclick=fullscreen;
window.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','ShiftLeft','ShiftRight','KeyZ','KeyX','Enter','Escape','KeyR','KeyF'].includes(e.code))e.preventDefault();if(e.repeat)return;keys.add(e.code);if(e.code==='Enter'){unlockSound();confirm(driverConfirmed?0:party.focus);}if(e.code==='Space')itemPulses[0]=true;if(e.code==='KeyF')fullscreen();if(race.state==='ready'&&e.code.startsWith('Arrow'))navigate(e.code.slice(5).toLowerCase());if(e.code==='Escape'){if(race.state==='ready'){back();}else paused?resume():pause();}if(e.code==='KeyR'){wheel.reset();captureDeadlines[0]=performance.now()+10000;if(race.state==='racing')pause('Hold the phone level, then press A / Enter.');}});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();if(race.state==='racing')pause('The game window lost focus. Press A / Enter to resume.');});document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('The game paused while this tab was hidden.');});window.addEventListener('pagehide',()=>clearInterval(profileTimer));
function drawMap(){const minX=Math.min(...TRACK_SAMPLES.map(p=>p.x)),maxX=Math.max(...TRACK_SAMPLES.map(p=>p.x)),minZ=Math.min(...TRACK_SAMPLES.map(p=>p.z)),maxZ=Math.max(...TRACK_SAMPLES.map(p=>p.z));const ctx=$('minimap').getContext('2d');ctx.clearRect(0,0,220,175);const scale=Math.min(190/(maxX-minX),145/(maxZ-minZ)),to=p=>[15+(p.x-minX)*scale,15+(p.z-minZ)*scale];ctx.lineWidth=6;ctx.strokeStyle='#173f4388';ctx.beginPath();TRACK_SAMPLES.forEach((p,i)=>{const q=to(p);i?ctx.lineTo(...q):ctx.moveTo(...q);});ctx.closePath();ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#e7e8cfbb';ctx.stroke();for(const r of [...race.racers].reverse()){ctx.beginPath();ctx.arc(...to(r),r.id?3:5,0,Math.PI*2);ctx.fillStyle=r.id?r.character.color:'#ffc778';ctx.fill();}}
function results(){if(resultsShown)return;resultsShown=true;$('results').hidden=false;$('hud').hidden=true;$('split-hud').hidden=true;$('result-title').textContent=race.players.length>1?'Race complete.':race.position(race.player)===1?'You won the cup.':'Race complete.';$('result-time').textContent=`${ordinal(race.position(race.player))} place · ${formatTime(race.player.finishTime)} · ${laps} ${laps===1?'lap':'laps'}`;$('standings').replaceChildren();race.standings.forEach((r,i)=>{const row=document.createElement('div');row.className='standing'+(r.humanSlot!=null?' player':'');row.innerHTML=`<span>${i+1}</span><img alt="" src="${world.portraits[r.character.id]}"><strong></strong><time>${formatTime(r.finishTime)}</time>`;row.querySelector('strong').textContent=r.humanSlot!=null?`P${r.humanSlot+1} · ${r.gamertag} / ${r.character.name}`:r.character.name;$('standings').append(row);});}
function hud(){const r=race.player,pos=race.position(r);$('solo-player').textContent=`P${r.humanSlot+1} · ${r.gamertag}`;$('position').textContent=pos;$('ordinal').textContent=ordinal(pos).slice(String(pos).length).toUpperCase();$('lap').innerHTML=`${Math.min(r.lap,laps)} <span>/ ${laps}</span>`;$('time').textContent=formatTime(race.raceTime);$('cells').textContent=String(r.coins).padStart(2,'0');$('speed').textContent=Math.round(Math.abs(r.speed)*3.6);const active=r.shield>0?'aegis':r.vortex>0?'vortex':r.echo>0?'echo':r.boost>0?'tailwind':null,power=POWERS[r.item||active];const type=r.roulette>0?Object.keys(POWERS)[Math.floor(race.time*12)%Object.keys(POWERS).length]:r.item||active;if($('power-symbol').dataset.type!==(type||'')){$('power-symbol').dataset.type=type||'';$('power-symbol').textContent='';if(type){const img=document.createElement('img');img.src=world.powerIcons[type];img.alt=POWERS[type].name;$('power-symbol').append(img);}else $('power-symbol').textContent='◇';}$('power-name').textContent=r.roulette>0?'Gathering wind…':power?(power.name+(!r.item&&active?' active':'')):'No power';$('power-caption').textContent=power?power.description:'Collect a wind prism';$('power-hint').textContent=!r.item&&active?`${(r.shield||r.vortex||r.echo||r.boost).toFixed(1)} s`:'Space / X';const incoming=race.objects.find(o=>o.target===0&&['needle','tempest'].includes(o.type));$('incoming').hidden=!incoming;$('incoming').textContent=incoming?.type==='tempest'?'Storm incoming':'Seeker incoming';$('drift-fill').style.transform=`scaleX(${clamp(r.charge/3.4,0,1)})`;$('drift-fill').style.background=['#68cfc3','#68cfc3','#f5b961','#d5a1ec'][r.tier];$('drift-meter').hidden=!r.drift;$('drift-label').textContent=r.drift?['Building tailwind','Tailwind','Strong tailwind','Perfect tailwind'][r.tier]:'Hold Shift / Y while turning';$('notice').hidden=race.time>noticeUntil||race.state==='countdown';drawMap();if(race.state==='results')results();}
function draw(dt,now){
 updateLighting(race,race.state==='ready' && driverConfirmed);
 world.enhancedEffects=effects.status==='ready';world.update(race,paused?0:dt,race.time);feedback.update(race,paused?0:dt);effects.update(race,paused?0:dt);
 if(race.players.length>1&&race.state!=='ready'){split.render(race,dt,race.time,{icons:world.powerIcons,models:world.models,effects,readings:wheels.map(w=>w.read(now)),notices,reducedMotion});draws++;return;}
 const p=race.state==='ready'?race.playerFor(party.focus)||race.player:race.player;
 let eye,aim,up;
 if(race.state==='ready'){
  const f=new V(Math.sin(p.heading),0,-Math.cos(p.heading)),right=new V(Math.cos(p.heading),0,Math.sin(p.heading));eye=new V(p.x,p.y+2.7,p.z).addScaledVector(f,5.4).addScaledVector(right,3.0);aim=new V(p.x,p.y+1.35,p.z);up=new V(0,1,0);if(innerWidth<600&&innerHeight>innerWidth){eye=new V(p.x,p.y+3.5,p.z).addScaledVector(f,7.8).addScaledVector(right,4.4);camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*.07,innerWidth,innerHeight);}else camera.setViewOffset(innerWidth,innerHeight,-innerWidth*.12,0,innerWidth,innerHeight);
 if(driverConfirmed){const samples=CURRENT_CIRCUIT.samples,cx=samples.reduce((a,p)=>a+p.x,0)/samples.length,cz=samples.reduce((a,p)=>a+p.z,0)/samples.length;eye=new V(cx+280,220,cz+300);aim=new V(cx,15,cz);camera.clearViewOffset();}
 }else{const pose=chasePose(p);eye=new V(pose.eye.x,pose.eye.y,pose.eye.z);aim=new V(pose.aim.x,pose.aim.y,pose.aim.z);up=new V(pose.up.x,pose.up.y,pose.up.z);camera.clearViewOffset();if(p.falling||p.rescue>.18){const at=p.rescue>0?rescuePosition(p):p,route=race.course.at(p.s),side=p.falling?Math.sign(p.lateral)||1:Math.sign((p.recovery.x-p.x)*route.rx+(p.recovery.z-p.z)*route.rz)||1;eye=new V(at.x+route.rx*side*9,at.y+5.5,at.z+route.rz*side*9);aim=new V(at.x,at.y+1,at.z);up=new V(0,1,0);}}
 if(!cameraReady){camera.position.copy(eye);camera.up.copy(up);cameraReady=true;}else{camera.position.lerp(eye,1-Math.exp(-dt*7));camera.up.lerp(up,1-Math.exp(-dt*5));}if(!reducedMotion&&!paused&&race.state==='racing'){camera.position.x+=Math.sin(now*.081)*feedback.shock;camera.position.y+=Math.sin(now*.093)*feedback.shock*.65;}camera.lookAt(aim);camera.fov+=(57+(p.boost>0?5:0)+(p.gliding?3:0)-camera.fov)*(1-Math.exp(-dt*5));camera.updateProjectionMatrix();renderer.info.reset();composer.render();draws++;
}
function frame(now){
 requestAnimationFrame(frame);const dt=Math.max(.001,Math.min((now-lastFrame)/1000,.1));lastFrame=now;if(!world)return;
 const readings=wheels.map(w=>w.read(now));usingPhone=phoneUse[0];
 if(now-lastFeedback>100&&link.controllers){lastFeedback=now;for(const entry of lastPresence.filter(s=>s.occupied)){const slot=entry.slot,r=race.playerFor(slot),member=party.players.get(slot),accepted=member&&party.accepts(slot,entry.id)&&r;let message;
  if(!accepted)message='This race has started / Join the next race';else if(race.state==='ready')message=driverConfirmed?(slot===0?'Choose circuit / A starts the race':'P1 is choosing the circuit'):member.ready?`P${slot+1} ${r.character.name} ready / Waiting for friends`:`P${slot+1} ${r.character.name} / Choose courier / A ready`;
  else if(race.state==='results')message='Race complete / P1 starts the next race';else if(r?.finishTime!=null)message='Finished / Waiting for the other racers';else if(cpuAssisted.has(slot))message='CPU assistance / Press A to return';
  link.feedback({type:'steering-status',slot,courierName:accepted?r.character.name:'',playerName:accepted?member.name:'',steer:readings[slot].steer,armed:wheels[slot].armed,paused,state:race.state,message});
 }}
 const waiting=requiredPhones().filter(p=>!p.connected||!readings[p.slot].live||!wheels[p.slot].armed);
 if(!paused){
  const keyboard=keys.has('KeyZ')||keys.has('KeyX')||keys.has('ArrowLeft')||keys.has('ArrowRight');
  const lost=requiredPhones().find(p=>!readings[p.slot].live&&race.state==='racing'&&!(p.slot===0&&keyboard));
  if(lost)pause(`P${lost.slot+1} controller signal lost. Reconnect, then resume.`);
  else{
   const inputs=Array.from({length:4},(_,slot)=>{const remote=readings[slot];const frame={gas:remote.gas,brake:remote.brake,drift:remote.drift,steer:remote.steer,item:itemPulses[slot]||(remote.item&&!lastRemoteItems[slot])};if(slot===0){frame.gas ||= keys.has('KeyZ');frame.brake ||= keys.has('KeyX');frame.drift ||= keys.has('ShiftLeft')||keys.has('ShiftRight');if(keys.has('ArrowLeft')||keys.has('ArrowRight'))frame.steer=(keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0);}itemPulses[slot]=false;lastRemoteItems[slot]=remote.item;return frame;});
   for(const member of party.members)race.setConnected(member.slot,(member.connected||member.slot===0&&keyboardFallback)&&!cpuAssisted.has(member.slot));
   if(!(race.state==='countdown'&&waiting.length))race.update(dt,inputs);
  }
 }
 audio.update(race,paused);$('sound').textContent=audio.ctx?.state!=='running'?'Enable sound':audio.enabled?'Sound on':'Sound off';$('wheel-status').textContent=party.members.length>1?`${party.members.length} players / P1 keyboard or phone`:usingPhone?readings[0].status:'Z gas / X brake / Shift drift / Space power';
 $('countdown').hidden=!(race.state==='countdown'||race.state==='racing'&&race.time<3.7);$('wheel-ready').hidden=!(race.state==='countdown'&&waiting.length);$('wheel-ready').textContent='Calibrating '+waiting.map(p=>'P'+(p.slot+1)).join(', ')+'. Hold phones sideways and level.';$('count-number').textContent=race.state==='countdown'&&waiting.length?'':race.count||'GO';
 if(race.state!=='ready'){if(race.players.length===1)hud();else if(race.state==='results')results();}
 draw(dt,now);frames.push(dt);if(frames.length>120)frames.shift();
}
try{world=await loadWorld(scene,CHARACTERS,(n,total)=>$('load-status').textContent=`Preparing couriers ${n} / ${total}`);for(const c of CHARACTERS)$('portrait-'+c.id).src=world.portraits[c.id];$('loading').hidden=true;construct();lastFrame=performance.now();requestAnimationFrame(frame);}catch(error){console.error(error);$('load-error').hidden=false;$('load-error').textContent='The original asset pack could not load. '+error.message;}
window.addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;cameraReady=false;split.reset();camera.updateProjectionMatrix();});
if(new URLSearchParams(location.search).has('evidence'))window.__rally={get race(){return race;},get wheel(){return wheel;},get wheels(){return wheels;},get party(){return party;},get paused(){return paused;},get assets(){return world?.assets||0;},get portraits(){return world?.portraits;},get effects(){return effects.metrics;},get audio(){return{state:audio.ctx?.state,buffers:audio.buffers.size,events:audio.events,enabled:audio.enabled};},get models(){return world?.models;},get metrics(){return{draws,calls:renderer.info.render.calls,fps:frames.length/frames.reduce((a,b)=>a+b,0)};}};
