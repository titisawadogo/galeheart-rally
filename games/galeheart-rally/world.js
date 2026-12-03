import * as THREE from 'three';
import {GLTFLoader} from '/vendor/three-examples/loaders/GLTFLoader.js';
import {clone as cloneSkeleton} from '/vendor/three-examples/utils/SkeletonUtils.js';
import {mergeGeometries} from '/vendor/three-examples/utils/BufferGeometryUtils.js';
import {surfaceAt,trackAt,TRACK_SAMPLES,BOOST_PADS,COIN_SPOTS,ITEM_ROWS} from './track.js';
import {paintFairing} from './race-livery.js';
import {buildCircuit,PALETTES} from './circuit-world.js';
import {makePower,renderPowerIcons} from './powers.js';
import {actionPose,rescuePosition} from './action-motion.js';
import {CURRENT_CIRCUIT,hazardAt} from './track.js';
import {roadFrame} from './visual-frame.js';
const V=THREE.Vector3;
const loader=new GLTFLoader();
function animatedBranch(object){for(let p=object;p;p=p.parent)if(/^(Wheel_|Sail|ScarfTail_|WindmillRotor|CourierRig)/.test(p.name))return true;return false;}
/** Collapse static geometry by material. Retain skeletal rigs, wheels, sails, rotor. */
function batch(root, pivot=false){
 root.updateWorldMatrix(true,true);const toLocal=new THREE.Matrix4().copy(root.matrixWorld).invert();const groups=new Map(),remove=[];
 root.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||(!pivot&&animatedBranch(o))||Array.isArray(o.material))return;
  const g=o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal,o.matrixWorld));
  for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key)&&!(key==='uv'&&o.material.map)&&!(key==='color'&&o.material.vertexColors))g.deleteAttribute(key);
  if(!g.attributes.normal)g.computeVertexNormals();
  const key=o.material.uuid+(g.index?':indexed':':plain');if(!groups.has(key))groups.set(key,{material:o.material,geometries:[]});groups.get(key).geometries.push(g);remove.push(o);
 });
 for(const o of remove)o.removeFromParent();
 for(const {material,geometries} of groups.values()){
  const geometry=mergeGeometries(geometries,false);geometries.forEach(g=>g.dispose());
  if(geometry){const m=new THREE.Mesh(geometry,material);m.castShadow=true;m.receiveShadow=true;root.add(m);}
 }
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material]){m.side=THREE.DoubleSide;}}});
 return root;
}
function frameQuaternion(frame){return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V(frame.right.x,frame.right.y,frame.right.z),new V(frame.up.x,frame.up.y,frame.up.z),new V(-frame.forward.x,-frame.forward.y,-frame.forward.z)));}
function makeTexture(draw){const canvas=document.createElement('canvas');canvas.width=canvas.height=128;draw(canvas.getContext('2d'));const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;}
export async function loadWorld(scene,roster,onProgress){
 const data={models:new Map(),projectiles:new Map(),mixers:[],assets:0,portraits:{},powerPrototypes:new Map()};
 const [course,quay,...racers]=await Promise.all([
  loader.loadAsync('/assets/galeheart-rally/lanternwind-harbor.glb'),
  loader.loadAsync('/assets/galeheart-rally/harbor-quay.glb').catch(error=>{
   console.warn('Harbor berth scenery could not load.',error);
   return null;
  }),
  ...roster.map(c=>loader.loadAsync('/assets/galeheart-rally/'+c.id+'.glb').then(g=>{onProgress?.(++data.assets,roster.length);return g;})),
 ]);
 // Keep the original town; route surfaces are rebuilt from live circuit data.
 const oldRoad=[];course.scene.traverse(o=>{if(/^(RideableRoad|Balustrade|Rail_upright|Rail_cap|Horizon_cloud|Cloud_bank|Grid_inlay|Start_arch|Arch_beam|Rally_sun)/.test(o.name))oldRoad.push(o);});oldRoad.forEach(o=>o.removeFromParent());
 if(quay)course.scene.add(quay.scene);
 const harbor=batch(course.scene);scene.add(harbor);const roadRoots=new Map();
 const gateRoot=new THREE.Group();scene.add(gateRoot);data.gates=[];
 const worldMixer=new THREE.AnimationMixer(course.scene);for(const clip of course.animations)worldMixer.clipAction(clip).play();data.mixers.push(worldMixer);
 data.powerIcons=renderPowerIcons();for(const type of Object.keys(data.powerIcons))data.powerPrototypes.set(type,makePower(type));
 const patchMap=makeTexture(ctx=>{
  ctx.translate(64,64);ctx.scale(59,54);
  const falloff=ctx.createRadialGradient(0,0,0,0,0,1);
  falloff.addColorStop(0,'rgba(32,26,24,.80)');falloff.addColorStop(.55,'rgba(32,26,24,.54)');falloff.addColorStop(1,'rgba(32,26,24,0)');
  ctx.fillStyle=falloff;ctx.fillRect(-1,-1,2,2);
 });
 const patchGeometry=new THREE.PlaneGeometry(3.05,3.9).rotateX(-Math.PI/2);
 const patchMaterial=new THREE.MeshBasicMaterial({map:patchMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 for(let i=0;i<roster.length;i++){
  const gltf=racers[i];paintFairing(gltf.scene,roster[i]);
  const root=batch(gltf.scene),mixer=new THREE.AnimationMixer(root);
  const drive=gltf.animations.find(c=>/Drive/i.test(c.name));if(drive)mixer.clipAction(drive).play();
  const wheels=[];root.traverse(o=>{if(/^Wheel_[FR]_[LR]$/.test(o.name))wheels.push(o);});
  for(const wheel of wheels){batch(wheel,true);wheel.rotation.order='YXZ';}
  const sail=root.getObjectByName('Sail');if(sail)sail.scale.set(.2,.42,.7);
  const windRing=new THREE.Mesh(new THREE.TorusGeometry(1.1,.025,6,40),new THREE.MeshBasicMaterial({color:'#7ee9db',transparent:true,opacity:.6,depthWrite:false}));windRing.position.set(0,1.1,1.8);windRing.visible=false;root.add(windRing);
  const spine=root.getObjectByName('spine'),head=root.getObjectByName('head');
  const arms=[root.getObjectByName('arm.L'),root.getObjectByName('arm.R')];
  const shield=new THREE.Mesh(new THREE.IcosahedronGeometry(1.7,2),new THREE.MeshStandardMaterial({color:'#b0efd2',emissive:'#508e7c',emissiveIntensity:.35,transparent:true,opacity:.18,roughness:.1,metalness:.2,depthWrite:false}));shield.position.y=1.1;root.add(shield);shield.visible=false;
  const aura=new THREE.Group();for(let j=0;j<3;j++){const ring=new THREE.Mesh(new THREE.TorusGeometry(1.2+j*.18,.035,6,48),new THREE.MeshBasicMaterial({color:'#8cf0dc',transparent:true,opacity:.6,depthWrite:false}));ring.rotation.x=Math.PI/2+.15*j;ring.position.y=.5+j*.6;aura.add(ring);}root.add(aura);aura.visible=false;
  const held=new THREE.Group();held.position.set(.95,1.45,.35);held.scale.setScalar(.60);root.add(held);
  const scarfTails = [root.getObjectByName('ScarfTail_L'), root.getObjectByName('ScarfTail_R')].filter(Boolean);
  const patch=new THREE.Mesh(patchGeometry,patchMaterial);
  scene.add(patch);
  const joints=[spine,head,...arms].filter(Boolean).map(bone=>({bone,base:bone.quaternion.clone()}));
  const model={root,patch,joints,scarfTails,wheels,sail,mixer,windRing,spine,head,arms,shield,aura,held,heldType:null,clips:gltf.animations,celebrating:false};data.models.set(roster[i].id,model);scene.add(root);data.mixers.push(mixer);
 }
 const crystalGeo=new THREE.OctahedronGeometry(.48),crystalMat=new THREE.MeshStandardMaterial({color:'#f0b554',emissive:'#d98223',emissiveIntensity:.55,metalness:.5,roughness:.3});
 data.crystals=COIN_SPOTS.map(p=>{const node=new THREE.Mesh(crystalGeo,crystalMat);const q=surfaceAt(p.s,p.lateral);node.position.set(q.x,q.y+1.25,q.z);scene.add(node);return node;});
 const prismMat=new THREE.MeshStandardMaterial({color:'#52d2c4',emissive:'#137d82',emissiveIntensity:.7,metalness:.35,roughness:.25});
 data.pickups=ITEM_ROWS.map(p=>{const node=new THREE.Mesh(new THREE.IcosahedronGeometry(.9,0),prismMat);const q=surfaceAt(p.s,p.lateral);node.position.set(q.x,q.y+1.55,q.z);scene.add(node);return node;});
 const boostTexture=makeTexture(ctx=>{ctx.clearRect(0,0,128,128);ctx.strokeStyle='#fff3cc';ctx.lineWidth=16;for(const y of [20,65,110]){ctx.beginPath();ctx.moveTo(20,y+22);ctx.lineTo(64,y);ctx.lineTo(108,y+22);ctx.stroke();}});
 const padRoot=new THREE.Group();scene.add(padRoot);
 for(const pad of BOOST_PADS){const p=surfaceAt(pad.s,pad.lateral),g=new THREE.Group();g.position.set(p.x,p.y+.06,p.z);g.quaternion.copy(frameQuaternion(roadFrame(p.s,pad.lateral,p.heading)));const plane=new THREE.Mesh(new THREE.PlaneGeometry(pad.width,pad.length),new THREE.MeshBasicMaterial({map:boostTexture,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false}));plane.rotation.x=-Math.PI/2;g.add(plane);padRoot.add(g);}
 data.setCourse=c=>{
  if(data.courseId===c.id)return;data.courseId=c.id;
  if(!roadRoots.has(c.id)){const root=batch(buildCircuit(c,{scenery:c.theme!=='harbor'}));scene.add(root);roadRoots.set(c.id,root);}
  for(const [id,root] of roadRoots)root.visible=id===c.id;harbor.visible=c.theme==='harbor';
  scene.background=new THREE.Color(PALETTES[c.theme].fog);scene.fog.color.set(PALETTES[c.theme].fog);const sky=scene.getObjectByName('GaleheartSky');if(sky){sky.material.uniforms.theme.value={harbor:0,canyon:1,garden:2}[c.theme];sky.material.uniforms.top.value.set(PALETTES[c.theme].sky);sky.material.uniforms.bottom.value.set(PALETTES[c.theme].fog);}
  gateRoot.traverse(o=>{if(o.isMesh||o.isLine){o.geometry.dispose();o.material.dispose();}});gateRoot.clear();data.gates=c.hazards.map(h=>{
   const group=new THREE.Group(),body=new THREE.Mesh(new THREE.SphereGeometry(1.55,20,12),new THREE.MeshStandardMaterial({color:'#b48b57',metalness:.65,roughness:.32}));group.add(body);
   const ring=new THREE.Mesh(new THREE.TorusGeometry(1.6,.12,8,40),new THREE.MeshStandardMaterial({color:'#a9e3d3',emissive:'#5bbaab',emissiveIntensity:.8,metalness:.3,roughness:.3}));ring.rotation.x=Math.PI/2;group.add(ring);
   const chain=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(0,1.55,0),new V(0,7,0)]),new THREE.LineBasicMaterial({color:'#e5c896'}));group.add(chain);gateRoot.add(group);
   return{group,h,body,ring};
  });
  data.crystals.forEach((node,i)=>{const p=c.surface(c.coins[i].s,c.coins[i].lateral);node.position.set(p.x,p.y+1.2,p.z);});
  data.pickups.forEach((node,i)=>{const p=c.surface(c.itemRows[i].s,c.itemRows[i].lateral);node.position.set(p.x,p.y+1.55,p.z);});
  [...padRoot.children].forEach((g,i)=>{const pad=c.boostPads[i],p=c.surface(pad.s,pad.lateral);g.position.set(p.x,p.y+.06,p.z);g.quaternion.copy(frameQuaternion(roadFrame(pad.s,pad.lateral,p.heading)));});
 };
 data.setCourse(CURRENT_CIRCUIT);
 const pool=420,positions=new Float32Array(pool*3).fill(1e6),colors=new Float32Array(pool*3),ages=new Float32Array(pool);let cursor=0;
 const trailGeometry=new THREE.BufferGeometry();trailGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));trailGeometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const trails=new THREE.Points(trailGeometry,new THREE.PointsMaterial({size:.22,map:new THREE.TextureLoader().load('/assets/galeheart-rally/effects/glint.png'),vertexColors:true,transparent:true,opacity:.6,depthWrite:false,blending:THREE.AdditiveBlending}));trails.frustumCulled=false;scene.add(trails);
 function emitTrail(r,time){
  const color=new THREE.Color(r.boost>0?'#80e8d8':r.tier===3?'#d5a1ec':r.tier===2?'#ffc269':'#75d9ed');
  for(const side of [-1,1]){const index=cursor++%pool;positions[index*3]=r.x-Math.sin(r.heading)*1.5+Math.cos(r.heading)*side*.9;positions[index*3+1]=r.y+.5;positions[index*3+2]=r.z+Math.cos(r.heading)*1.5+Math.sin(r.heading)*side*.9;colors.set([color.r,color.g,color.b],index*3);ages[index]=.28+Math.sin(time*15)*.05;}
 }
 data.ghosts=new Map();
 data.update=(race,dt,time)=>{
  // Undo the previous additive pose before sampling the driving clip, including
  // paused frames where AnimationMixer legitimately skips identical keyframes.
  for(const model of data.models.values())for(const {bone,base} of model.joints)bone.quaternion.copy(base);
  data.mixers.forEach(m=>m.update(Math.min(dt,.05)));
  for(const gate of data.gates){const p=hazardAt(race.course,gate.h,time);gate.group.position.set(p.x,p.y+1.5,p.z);gate.ring.rotation.z=time*2;gate.body.material.emissive.set(p.active?'#8b5431':'#102c2c');}
  for(const r of race.racers){
   const m=data.models.get(r.character.id),root=m.root,pose=actionPose(r,time);root.visible=race.state!=='ready'||r.humanSlot===race.previewSlot;root.position.set(r.x,r.y+(r.hop?Math.sin(r.hop/.36*Math.PI)*.45:0),r.z);
   if(r.rescue>0){const p=rescuePosition(r);root.position.set(p.x,p.y,p.z);}
   m.shield.visible=r.shield>0;m.shield.rotation.y=time*.5;m.shield.scale.setScalar(1+Math.sin(time*5)*.025);m.aura.visible=r.vortex>0;m.aura.rotation.y=time*5;
   if(m.heldType!==r.item){m.held.clear();if(r.item)m.held.add(data.powerPrototypes.get(r.item).clone(true));m.heldType=r.item;}m.held.rotation.y=time*1.2;

   const f=r.gliding?{up:{x:0,y:1,z:0},forward:{x:Math.sin(r.heading),y:0,z:-Math.cos(r.heading)},right:{x:Math.cos(r.heading),y:0,z:Math.sin(r.heading)}}:roadFrame(r.s,r.lateral,r.heading);
   root.quaternion.copy(frameQuaternion(f));
   m.patch.visible=root.visible && !r.jump && !r.gliding && !r.falling && !(r.rescue>0);
   if(m.patch.visible){
    m.patch.position.set(r.x,r.y+.045,r.z);
    m.patch.quaternion.copy(root.quaternion);
   }
   for(const {bone,base} of m.joints)base.copy(bone.quaternion);
   root.rotateZ(pose.roll);root.rotateX(pose.pitch);root.position.y+=pose.y;
   if(m.spine)m.spine.rotation.z+=pose.spine;if(m.head)m.head.rotation.y+=pose.head;
   m.arms.forEach((arm,i)=>{if(arm)arm.rotation.x+=pose.arms*(i===1?-1:1);});
   if(r.spin>0)root.rotateY((r.action?.age||0)*Math.PI*6);
   m.windRing.visible=r.boost>0&&!data.enhancedEffects;m.windRing.scale.setScalar(1+Math.sin(time*18)*.10);if(!data.enhancedEffects&&dt>0&&(r.boost>0||r.drift&&r.speed>8))emitTrail(r,time);
   for(const [i,tail] of m.scarfTails.entries()){
    const wind=Math.min(1,Math.abs(r.speed)/32);
    tail.rotation.x=.26*wind+Math.sin(time*(3+wind*6)+i)*(.025+.07*wind);
    tail.rotation.y=.32*r.steer*wind+(i-.5)*.10;
   }
   m.wheels.forEach(w=>{w.rotation.x+=r.speed*dt/.5;if(/Wheel_F/.test(w.name))w.rotation.y=-r.steer*.32;});
   if(m.sail)m.sail.scale.lerp(new V(r.gliding?1:.2,r.gliding?1:.42,r.gliding?1:.7),1-Math.exp(-dt*9));
   if(r.finishTime!==null&&!m.celebrating){const clip=m.clips.find(c=>/Celebrate/i.test(c.name));if(clip){m.mixer.stopAllAction();m.mixer.clipAction(clip).play();}m.celebrating=true;}
   if(r.echo>0){
    if(!data.ghosts.has(r.character.id)){
     const ghost=cloneSkeleton(root);ghost.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.transparent=true;o.material.opacity=.22;o.material.color.set('#72f2ee');o.material.depthWrite=false;o.castShadow=false;}});data.ghosts.set(r.character.id,ghost);scene.add(ghost);
    }
    const ghost=data.ghosts.get(r.character.id);ghost.visible=true;ghost.position.copy(root.position).add(new V(-Math.sin(r.heading)*4,1,Math.cos(r.heading)*4));ghost.quaternion.copy(root.quaternion);
   }else if(data.ghosts.has(r.character.id))data.ghosts.get(r.character.id).visible=false;
  }
  for(let i=0;i<pool;i++)if(ages[i]>0){ages[i]-=dt;positions[i*3+1]+=dt*.6;if(ages[i]<=0)positions[i*3+1]=1e6;}
  trailGeometry.attributes.position.needsUpdate=true;trailGeometry.attributes.color.needsUpdate=true;
  data.crystals.forEach((o,i)=>{o.visible=!race.coins[i].respawn;o.rotation.y=time*2;o.position.y=surfaceAt(COIN_SPOTS[i].s,COIN_SPOTS[i].lateral).y+1.2+Math.sin(time*3+i)*.16;});
  data.pickups.forEach((o,i)=>{o.visible=!race.boxes[i].respawn;o.rotation.set(time*.6,time*.8,time*.4);});
  const live=new Set();for(const o of race.objects){
   live.add(o.id);if(!data.projectiles.has(o.id)){
    const prototype=data.powerPrototypes.get(o.type);const node=prototype?prototype.clone(true):new THREE.Mesh(new THREE.SphereGeometry(.4),prismMat);node.scale.setScalar(o.type==='tempest'?2.5:1.7);
    if(o.type==='tempest'){const warning=new THREE.Mesh(new THREE.RingGeometry(2.04,2.2,48),new THREE.MeshBasicMaterial({color:'#f4bd70',transparent:true,opacity:.75,side:THREE.DoubleSide,depthWrite:false}));warning.name='StormWarning';warning.rotation.x=-Math.PI/2;warning.position.y=-1.36;node.add(warning);const lightning=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(0,7,0),new V(.5,4,0),new V(-.2,3,0),new V(0,0,0)]),new THREE.LineBasicMaterial({color:'#e2eaff'}));lightning.name='Lightning';node.add(lightning);}
    scene.add(node);data.projectiles.set(o.id,node);
   }
   const node=data.projectiles.get(o.id),p=surfaceAt(o.s,o.lateral);node.position.set(p.x,p.y+(o.type==='anchor'?.35:o.attack!=null?3.5:1.3),p.z);node.rotation.y=-p.heading;
   if(o.type==='spark')node.rotation.z=o.age*13;
   if(o.type==='tempest')node.rotation.z=o.attack==null?Math.sin(o.age*9)*.18:0;
   if(o.type==='tempest'){const warning=node.getObjectByName('StormWarning'),lightning=node.getObjectByName('Lightning');warning.visible=o.attack!=null;warning.material.opacity=.48+.42*Math.abs(Math.sin((o.attack||0)*13));lightning.visible=o.attack!=null&&o.attack>.60;}
   if(o.launch&&o.age<.22){const t=o.age/.22;node.position.lerp(new V(o.launch.x,o.launch.y,o.launch.z),1-t);node.position.y+=Math.sin(t*Math.PI)*1.4;}
   if(o.type!=='anchor'&&dt>0)emitTrail({x:node.position.x,y:node.position.y,z:node.position.z,heading:p.heading,boost:1},time);
   if(o.type==='needle')node.rotation.z=Math.sin(time*14)*.13;
   if(o.type==='anchor')node.position.y+=Math.sin(time*4)*.07;
  }
  for(const [id,node] of data.projectiles)if(!live.has(id)){node.traverse(o=>{if(['StormWarning','Lightning'].includes(o.name)){o.geometry.dispose();o.material.dispose();}});node.removeFromParent();data.projectiles.delete(id);}
 };
 data.reset=()=>{ages.fill(0);positions.fill(1e6);for(const m of data.models.values()){m.celebrating=false;m.mixer.stopAllAction();const drive=m.clips.find(c=>/Drive/i.test(c.name));if(drive)m.mixer.clipAction(drive).play();}for(const o of data.ghosts.values())o.visible=false;for(const o of data.projectiles.values())o.removeFromParent();data.projectiles.clear();};
 // Portraits are renders of the actual original Blender models, not concept images.
 const portraitRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});portraitRenderer.setSize(320,320);portraitRenderer.setPixelRatio(1);portraitRenderer.outputColorSpace=THREE.SRGBColorSpace;portraitRenderer.toneMapping=THREE.ACESFilmicToneMapping;portraitRenderer.toneMappingExposure=1.05;
 const studio=new THREE.Scene();studio.add(new THREE.HemisphereLight('#e5f5ff','#5e6b52',3));const lamp=new THREE.DirectionalLight('#fff0d0',4);lamp.position.set(-3,5,-5);studio.add(lamp);const portraitCamera=new THREE.PerspectiveCamera(30,1,.1,40);portraitCamera.position.set(1.7,2.5,-3.4);portraitCamera.lookAt(0,1.85,0);
 for(const [id,m] of data.models){const clone=cloneSkeleton(m.root);clone.position.set(0,0,0);clone.rotation.set(0,0,0);studio.add(clone);portraitRenderer.render(studio,portraitCamera);data.portraits[id]=portraitRenderer.domElement.toDataURL('image/png');clone.removeFromParent();}
 portraitRenderer.dispose();
 return data;
}
export function makeSky(scene){
 const uniforms = {
  top: {value: new THREE.Color('#75b9cc')},
  bottom: {value: new THREE.Color('#f2dfbd')},
  clouds: {value: null}, theme: {value: 0}, loaded: {value: false}
 };
 new THREE.TextureLoader().load('/assets/galeheart-rally/harbor-sky.jpg', texture => {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  uniforms.clouds.value = texture;
  uniforms.loaded.value = true;
 });
 const sky=new THREE.Mesh(new THREE.SphereGeometry(1600,32,16),new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms,
  vertexShader: 'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `
   varying vec3 p;
   uniform vec3 top, bottom;
   uniform sampler2D clouds;
   uniform bool loaded;
   uniform int theme;
   void main(){
    vec3 dir=normalize(p);
    vec3 color=mix(bottom,top,smoothstep(-.12,.35,dir.y));
    if(loaded){
     float elevation=asin(clamp(dir.y,-1.,1.));
     vec2 uv=vec2(atan(dir.z,dir.x)/6.283185+.53, clamp((elevation+.10)/1.67,0.,1.));
     vec3 skyPhoto=texture2D(clouds,uv).rgb;
     vec3 cloudColor=skyPhoto*vec3(1.08,1.22,1.23);
     if(theme==1)cloudColor=mix(cloudColor,cloudColor*vec3(1.85,1.03,.70),.8);
     if(theme==2)cloudColor=cloudColor*vec3(.28,.32,.64);
     color=mix(color,cloudColor,.82*smoothstep(-.10,.15,elevation));
    }
    if(theme==2){
     float radius=length(dir-normalize(vec3(.93,.29,-.23)));
     color+=vec3(.48,.51,.67)*exp(-radius*12.);
     color=mix(color,vec3(1.65,1.58,1.36),1.-smoothstep(.054,.056,radius));
    }
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 }));
 sky.name='GaleheartSky';scene.add(sky);
 scene.fog=new THREE.Fog('#c8d5ca',260,850);
}
