import * as THREE from 'three';
import {splitViewports} from './party.js';
import {chasePose} from './visual-frame.js';
import {rescuePosition} from './action-motion.js';
import {POWERS} from './powers.js';
const V=THREE.Vector3;
export function raceCameraPose(r,course){
 const p=chasePose(r);let eye=new V(p.eye.x,p.eye.y,p.eye.z),aim=new V(p.aim.x,p.aim.y,p.aim.z),up=new V(p.up.x,p.up.y,p.up.z);
 if(r.falling||r.rescue>.18){const at=r.rescue>0?rescuePosition(r):r,route=course.at(r.s),side=r.falling?Math.sign(r.lateral)||1:Math.sign((r.recovery.x-r.x)*route.rx+(r.recovery.z-r.z)*route.rz)||1;eye.set(at.x+route.rx*side*9,at.y+5.5,at.z+route.rz*side*9);aim.set(at.x,at.y+1,at.z);up.set(0,1,0);}
 return{eye,aim,up};
}
const colors=['#f4bd70','#9de3dc','#e6b9cf','#bbd394'];
export class SplitScreen{
 constructor(renderer,scene,container){this.renderer=renderer;this.scene=scene;this.container=container;this.cameras=new Map();this.panes=new Map();this.size='';}
 reset(){for(const c of this.cameras.values())c.userData.ready=false;this.size='';}
 layout(players){const key=players.map(r=>r.humanSlot).join(',')+':'+innerWidth+':'+innerHeight;if(this.size===key)return;this.size=key;this.views=splitViewports(players.length,innerWidth,innerHeight);this.container.replaceChildren();this.panes.clear();
  players.forEach((r,i)=>{const v=this.views[i],pane=document.createElement('section');pane.className='split-pane';pane.dataset.slot=r.humanSlot;pane.dataset.row=v.y===0?'top':'bottom';pane.style.cssText=`left:${v.x}px;top:${v.y}px;width:${v.width}px;height:${v.height}px;--player-accent:${colors[r.humanSlot]}`;
   pane.innerHTML='<div class="pane-head"><b class="pane-name"></b><span class="pane-lap"></span></div><div class="pane-rank"></div><div class="pane-power"><img alt=""><span></span></div><div class="pane-speed"></div><div class="pane-state" role="status"></div><div class="pane-drift"><i></i></div><canvas class="pane-map" width="160" height="100" aria-label="Circuit map"></canvas>';
   this.container.append(pane);this.panes.set(r.humanSlot,pane);if(!this.cameras.has(r.humanSlot))this.cameras.set(r.humanSlot,new THREE.PerspectiveCamera(60,v.width/v.height,.15,4000));
  });
  if(players.length===3){const board=document.createElement('aside');board.id='split-standings';const v=splitViewports(4,innerWidth,innerHeight)[3];board.style.cssText=`left:${v.x}px;top:${v.y}px;width:${v.width}px;height:${v.height}px`;this.container.append(board);}
 }
 render(race,dt,time,{icons,models,effects,readings,notices,reducedMotion=false}={}){
  this.layout(race.players);const renderer=this.renderer;renderer.setScissorTest(true);renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.info.reset();
  race.players.forEach((r,i)=>{const v=this.views[i],camera=this.cameras.get(r.humanSlot),pose=raceCameraPose(r,race.course);camera.aspect=v.width/v.height;
   if(!camera.userData.ready){camera.position.copy(pose.eye);camera.up.copy(pose.up);camera.userData.ready=true;}else{camera.position.lerp(pose.eye,1-Math.exp(-dt*7));camera.up.lerp(pose.up,1-Math.exp(-dt*5));}
   if(!reducedMotion&&r.spin>0){camera.position.x+=Math.sin(time*70)*.045;camera.position.y+=Math.sin(time*84)*.035;}
   camera.lookAt(pose.aim);camera.fov+=(60+(r.boost>0?5:0)+(r.gliding?3:0)-camera.fov)*(1-Math.exp(-dt*5));camera.updateProjectionMatrix();
   renderer.setScissorTest(true);renderer.setViewport(v.x,innerHeight-v.y-v.height,v.width,v.height);renderer.setScissor(v.x,innerHeight-v.y-v.height,v.width,v.height);const hidden=[];for(const other of race.racers){if(other===r)continue;const root=models?.get(other.character.id)?.root;if(root?.visible&&root.position.distanceToSquared(camera.position)<28){hidden.push(root);root.visible=false;}}
   renderer.render(this.scene,camera);effects?.draw(camera);for(const root of hidden)root.visible=true;
   const pane=this.panes.get(r.humanSlot);pane.querySelector('.pane-name').textContent=`P${r.humanSlot+1} · ${r.gamertag}`;pane.querySelector('.pane-lap').textContent=`Lap ${Math.min(r.lap,race.laps)} / ${race.laps}`;pane.querySelector('.pane-rank').textContent=race.position(r)+(r.finishTime!==null?' / Finished':' / 8');pane.querySelector('.pane-speed').textContent=Math.round(Math.abs(r.speed)*3.6)+' km/h';
   const type=r.roulette>0?Object.keys(POWERS)[Math.floor(time*12)%9]:r.item|| (r.shield>0?'aegis':r.vortex>0?'vortex':r.echo>0?'echo':r.boost>0?'tailwind':null),power=pane.querySelector('.pane-power'),img=power.querySelector('img');img.hidden=!type;if(type&&img.dataset.type!==type){img.dataset.type=type;img.src=icons[type];img.alt=POWERS[type].name;}power.querySelector('span').textContent=r.roulette>0?'Gathering wind':type?POWERS[type].name:'No power';
   const incoming=race.objects.find(o=>o.target===r.id&&['needle','tempest'].includes(o.type));const notice=notices?.get(r.humanSlot);pane.querySelector('.pane-state').textContent=!r.connected?'CPU assistance':incoming?'Incoming '+(incoming.type==='tempest'?'storm':'seeker'):notice&&notice.until>time?notice.text:readings?.[r.humanSlot]?.live?'':r.finishTime!==null?'Finished':'';
   pane.querySelector('.pane-drift i').style.transform=`scaleX(${Math.min(1,r.charge/3.4)})`;this.map(pane.querySelector('canvas'),race,r);
  });
  const board=this.container.querySelector('#split-standings');if(board){board.replaceChildren();const h=document.createElement('h2');h.textContent=race.course.name;board.append(h);race.standings.forEach((r,i)=>{const row=document.createElement('p');row.textContent=`${i+1}  ${r.humanSlot!=null?'P'+(r.humanSlot+1)+' · '+r.gamertag+' / ':''}${r.character.name}`;board.append(row);});}
  renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);renderer.shadowMap.autoUpdate=true;
 }
 map(canvas,race,player){const c=race.course,s=c.samples,ctx=canvas.getContext('2d');if(this.mapCourse!==c.id){this.mapCourse=c.id;this.bounds={minX:Math.min(...s.map(p=>p.x)),maxX:Math.max(...s.map(p=>p.x)),minZ:Math.min(...s.map(p=>p.z)),maxZ:Math.max(...s.map(p=>p.z))};}const b=this.bounds,scale=Math.min(140/(b.maxX-b.minX),80/(b.maxZ-b.minZ)),point=p=>[10+(p.x-b.minX)*scale,10+(p.z-b.minZ)*scale];ctx.clearRect(0,0,160,100);ctx.beginPath();s.forEach((p,i)=>i?ctx.lineTo(...point(p)):ctx.moveTo(...point(p)));ctx.closePath();ctx.strokeStyle='#e0e4cf';ctx.lineWidth=2;ctx.stroke();for(const r of race.racers){ctx.beginPath();ctx.arc(...point(r),r===player?4:2,0,Math.PI*2);ctx.fillStyle=r===player?colors[r.humanSlot]:'#a4bbb1';ctx.fill();}}
}
