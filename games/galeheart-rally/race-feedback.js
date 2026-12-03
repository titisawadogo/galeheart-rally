import * as THREE from 'three';
import {roadFrame} from './visual-frame.js';
import {rescuePosition} from './action-motion.js';
import {POWERS} from './powers.js';
const V=THREE.Vector3;
/** Fixed particle/skid pools and bounded transient bursts for action feedback. */
export function createRaceFeedback(scene){
 const count=480,positions=new Float32Array(count*3).fill(1e6),colors=new Float32Array(count*3),life=new Float32Array(count),velocity=new Float32Array(count*3);let cursor=0,shock=0;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(16,16,1,16,16,16);gradient.addColorStop(0,'#fff');gradient.addColorStop(.25,'#fffe');gradient.addColorStop(1,'#fff0');ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));const particles=new THREE.Points(geometry,new THREE.PointsMaterial({size:.4,map:new THREE.CanvasTexture(canvas),vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));particles.frustumCulled=false;scene.add(particles);
 const skid=new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.65),new THREE.MeshBasicMaterial({color:'#39413b',transparent:true,opacity:.25,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),640);skid.frustumCulled=false;scene.add(skid);const dummy=new THREE.Object3D();dummy.scale.set(0,0,0);dummy.updateMatrix();for(let i=0;i<640;i++)skid.setMatrixAt(i,dummy.matrix);let skidCursor=0,lastSkid=0;
 const bursts=[],ringGeometry=new THREE.RingGeometry(.92,1,64),drones=new Map();
 const droneMaterial=new THREE.MeshStandardMaterial({color:'#e1c28c',metalness:.5,roughness:.35}),lens=new THREE.MeshBasicMaterial({color:'#b8f1df'});
 function drone(id){if(drones.has(id))return drones.get(id);const g=new THREE.Group(),body=new THREE.Mesh(new THREE.OctahedronGeometry(.5),droneMaterial);g.add(body);for(const side of [-1,1]){const wing=new THREE.Mesh(new THREE.BoxGeometry(1.0,.05,.5),droneMaterial);wing.position.x=side*.8;wing.rotation.z=side*.15;g.add(wing);}const eye=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),lens);eye.position.z=-.35;g.add(eye);const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(),new V(0,-4,0)]),new THREE.LineBasicMaterial({color:'#a3e8d3',transparent:true,opacity:.65}));g.add(line);scene.add(g);const d={root:g,line};drones.set(id,d);return d;}
 function emit(r,n,color,force=1){const c=new THREE.Color(color);for(let k=0;k<n;k++){const i=cursor++%count,a=Math.random()*Math.PI*2;positions.set([r.x,r.y+.8,r.z],i*3);velocity.set([Math.cos(a)*force,1+Math.random()*force,Math.sin(a)*force],i*3);colors.set([c.r,c.g,c.b],i*3);life[i]=.25+Math.random()*.5;}}
 function ring(r,color,radius=5,vertical=false,duration=.6){if(bursts.length>=32){const old=bursts.shift();old.mesh.removeFromParent();old.mesh.material.dispose();}const mesh=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}));if(!vertical)mesh.rotation.x=-Math.PI/2;mesh.position.set(r.x,r.y+(vertical?1:.08),r.z);scene.add(mesh);bursts.push({mesh,age:0,radius,duration});}
 return{
  event(e,r,{enhanced=false}={}){if(!r)return;
   if(enhanced){if(r.id===0&&['hit','wall','contact'].includes(e.type))shock=Math.max(shock,e.type==='hit'?.16:.055);if(e.type==='coin')emit(r,6,'#ffd88b',1.5);return;}
   if(['hit','wall','contact'].includes(e.type)){emit(r,24,'#ffc885',5);ring(r,'#f4d2a5',3,true,.3);if(r.id===0)shock=Math.max(shock,e.type==='hit'?.16:.055);}
   if(['turbo','boost','rocket'].includes(e.type)){emit(r,25,'#a9f2d5',4);ring(r,'#a9f2d5',4,true,.35);if(r.id===0)shock=.035;}
   if(e.type==='coin')emit(r,9,'#ffd88b',2);
   if(e.type==='land'){emit(r,16,'#e8dfca',4);ring(r,'#e8dfca',5);}
   if(e.type==='useItem'){emit(r,18,POWERS[e.item].color,4);ring(r,POWERS[e.item].color,4,true,.35);}
   if(e.type==='pulse'){ring(r,'#ffd7a0',18,false,.65);ring(r,'#fff0ca',12,true,.5);emit(r,55,'#ffd7a0',8);}
   if(e.type==='block'){ring(r,'#b7e9c4',4,true,.4);emit(r,35,'#b7e9c4',5);}
   if(e.type==='rescue')emit(r,22,'#b7e9c4',4);
  },
  update(race,dt){shock*=Math.exp(-dt*12);
   for(let i=0;i<count;i++){if(life[i]<=0)continue;life[i]-=dt;for(let j=0;j<3;j++)positions[i*3+j]+=velocity[i*3+j]*dt;velocity[i*3+1]-=dt*4;if(life[i]<=0)positions[i*3+1]=1e6;}geometry.attributes.position.needsUpdate=true;geometry.attributes.color.needsUpdate=true;
   for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.age+=dt;const t=Math.min(1,b.age/b.duration);b.mesh.scale.setScalar(.8+t*b.radius);b.mesh.material.opacity=(1-t)*.7;if(t===1){b.mesh.removeFromParent();b.mesh.material.dispose();bursts.splice(i,1);}}
   for(const r of race.racers){if(r.rescue>0){const d=drone(r.id),p=rescuePosition(r),rx=p.x,ry=p.y,rz=p.z;d.root.visible=true;d.root.position.set(rx,ry+4,rz);d.root.rotation.y=r.heading;d.line.geometry.attributes.position.setY(1,-3.6);d.line.geometry.attributes.position.needsUpdate=true;}else if(drones.has(r.id))drones.get(r.id).root.visible=false;}
   if(race.state==='ready')return;
   if(race.time-lastSkid>.035){lastSkid=race.time;for(const r of race.racers){if(!r.drift||r.speed<10||r.gliding||r.jump||r.falling||r.rescue>0)continue;const f=roadFrame(r.s,r.lateral,r.heading,null,null,r.course);for(const side of [-1,1]){dummy.position.set(r.x+f.right.x*side*.95-f.forward.x,r.y+.035+f.right.y*side*.95-f.forward.y,r.z+f.right.z*side*.95-f.forward.z);dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V(f.right.x,f.right.y,f.right.z),new V(-f.forward.x,-f.forward.y,-f.forward.z),new V(f.up.x,f.up.y,f.up.z)));dummy.scale.set(1,1,1);dummy.updateMatrix();skid.setMatrixAt(skidCursor++%640,dummy.matrix);}}skid.instanceMatrix.needsUpdate=true;}
  },
  get shock(){return shock;},
  reset(){life.fill(0);positions.fill(1e6);geometry.attributes.position.needsUpdate=true;dummy.scale.set(0,0,0);dummy.updateMatrix();for(let i=0;i<640;i++)skid.setMatrixAt(i,dummy.matrix);skid.instanceMatrix.needsUpdate=true;lastSkid=0;for(const b of bursts){b.mesh.removeFromParent();b.mesh.material.dispose();}bursts.length=0;for(const d of drones.values())d.root.visible=false;shock=0;}
 };
}
