import * as THREE from 'three';
export const POWERS={
 anchor:{name:'Tether mine',description:'A visible trap left behind you',color:'#ecba78'},
 spark:{name:'Arc ricochet',description:'A charged bolt that bounces off edges',color:'#8fe8db'},
 needle:{name:'Paperwing seeker',description:'A dart that follows the next racer',color:'#eed8b1'},
 tailwind:{name:'Gale rush',description:'A short burst of wind-powered speed',color:'#9ae5d1'},
 echo:{name:'Mirage veil',description:'A decoy that breaks guided attacks',color:'#bcb8f1'},
 tempest:{name:'Tempest bell',description:'Marks the leader’s lane. Steer out before it strikes',color:'#b5c4fa'},
 aegis:{name:'Aegis bloom',description:'Blocks one hit for eight seconds',color:'#b7e9c4'},
 vortex:{name:'Cyclone mantle',description:'Collects cells and repels nearby racers',color:'#84e0db'},
 pulse:{name:'Sonic crest',description:'A close-range shockwave clears attacks',color:'#ffd7a0'}
};
export function makePower(type){
 const group=new THREE.Group(),color=POWERS[type]?.color||'#b7e9c4';group.name='Power_'+type;
 const enamel=new THREE.MeshStandardMaterial({color,metalness:.35,roughness:.3}),metal=new THREE.MeshStandardMaterial({color:'#cfa065',metalness:.7,roughness:.35}),glow=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.1,roughness:.25});
 const add=(geo,mat,pos=[0,0,0],rot=[0,0,0])=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);m.rotation.set(...rot);group.add(m);return m;};
 const ring=(r,position=[0,0,0],rotation=[Math.PI/2,0,0])=>add(new THREE.TorusGeometry(r,.035,8,40),metal,position,rotation);
 if(type==='anchor'){
  add(new THREE.CylinderGeometry(.5,.6,.18,8),enamel,[0,.1,0]);add(new THREE.OctahedronGeometry(.32),glow,[0,.45,0]);ring(.5,[0,.16,0]);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;add(new THREE.BoxGeometry(.11,.12,.58),metal,[Math.sin(a)*.55,.12,Math.cos(a)*.55],[0,a,0]);}
 }else if(type==='needle'){
  const shape=new THREE.Shape();shape.moveTo(0,-.8);shape.lineTo(-.65,.5);shape.lineTo(0,.22);shape.lineTo(.65,.5);shape.closePath();add(new THREE.ExtrudeGeometry(shape,{depth:.06,bevelEnabled:true,bevelSize:.025,bevelThickness:.02,bevelSegments:1,steps:1}),enamel,[0,.15,0],[Math.PI/2,0,0]);add(new THREE.ConeGeometry(.12,.8,6),metal,[0,.16,-.2],[Math.PI/2,0,0]);
 }else if(type==='tempest'){
  add(new THREE.CylinderGeometry(.29,.53,.65,24,1,true),metal,[0,.5,0]);add(new THREE.SphereGeometry(.27,16,12),glow,[0,.3,0]);ring(.6,[0,.12,0]);ring(.35,[0,.88,0]);add(new THREE.SphereGeometry(.1,12,8),metal,[0,1.02,0]);
 }else if(type==='aegis'){
  for(let i=0;i<6;i++){const a=i*Math.PI/3;const p=add(new THREE.SphereGeometry(.22,12,8),enamel,[Math.cos(a)*.35,.35,Math.sin(a)*.35]);p.scale.set(.65,.5,1.5);p.rotation.y=-a;}
  add(new THREE.IcosahedronGeometry(.25),glow,[0,.47,0]);ring(.5,[0,.1,0]);
 }else if(type==='vortex'){
  for(let j=0;j<3;j++){const r=ring(.25+j*.17,[0,.15+j*.19,0],[Math.PI/2+.15*j,0,0]);r.material=glow;}add(new THREE.OctahedronGeometry(.2),metal,[0,.55,0]);
 }else if(type==='pulse'){
  add(new THREE.OctahedronGeometry(.35),glow,[0,.4,0]);ring(.5,[0,.4,0],[0,0,0]);ring(.65,[0,.4,0],[0,Math.PI/2,0]);
 }else if(type==='spark'){
  // Conductive fins define the silhouette of the spinning bolt.
  add(new THREE.OctahedronGeometry(.40),glow,[0,.36,0]);
  for(let k=0;k<3;k++){
   const theta=k*Math.PI*2/3,fin=new THREE.Group();
   fin.rotation.z=theta;fin.position.y=.36;group.add(fin);
   const blade=new THREE.Mesh(new THREE.ConeGeometry(.17,.72,3),metal);
   blade.position.y=.47;blade.rotation.z=-.24;fin.add(blade);
  }
 }else if(type==='tailwind'){
  const rotor=new THREE.Group();rotor.position.y=.45;group.add(rotor);
  for(let k=0;k<4;k++){
   const angle=k*Math.PI*.5;
   const blade=new THREE.Mesh(new THREE.SphereGeometry(1,10,6),enamel);
   blade.position.set(Math.cos(angle)*.35,0,Math.sin(angle)*.35);
   blade.rotation.set(.3,-angle,.16);blade.scale.set(.40,.08,.16);rotor.add(blade);
  }
  add(new THREE.ConeGeometry(.19,.45,8),metal,[0,.48,0]);
 }else if(type==='echo'){
  for(let k=0;k<3;k++){
   const crescent=add(new THREE.TorusGeometry(.47-k*.06,.075,8,32,Math.PI*1.5),k===1?metal:enamel,
    [(k-1)*.19,.45,(1-k)*.14]);crescent.rotation.z=.74+k*.36;
  }
 }
 return group;
}
/** Inventory art comes from the very same 3D objects used during the race. */
export function renderPowerIcons(){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.setSize(128,128);renderer.setPixelRatio(1);const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#fff0d7','#405963',3));const light=new THREE.DirectionalLight('#fff1d7',4);light.position.set(2,5,3);scene.add(light);const camera=new THREE.PerspectiveCamera(32,1,.1,15);camera.position.set(1.5,1.8,2.8);camera.lookAt(0,.35,0);const icons={};
 for(const type of Object.keys(POWERS)){const model=makePower(type);scene.add(model);renderer.render(scene,camera);icons[type]=renderer.domElement.toDataURL('image/png');model.removeFromParent();model.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});}renderer.dispose();return icons;
}
