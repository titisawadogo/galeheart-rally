import * as THREE from 'three';
import {markCircuit} from './course-markings.js';
import {buildLandscape} from './course-landscape.js';
import {roadFrame} from './visual-frame.js';
const V=THREE.Vector3;
export const PALETTES={harbor:{road:'#b5b5a0',edge:'#4d9691',stone:'#dbceb1',dark:'#4b7475',accent:'#edba6e',sky:'#78b7ca',fog:'#cfdbd0'},canyon:{road:'#c79a76',edge:'#77493d',stone:'#b56e4c',dark:'#493e4a',accent:'#ffcb78',sky:'#e1a47f',fog:'#f1ceb1'},garden:{road:'#687e84',edge:'#add2be',stone:'#7b8f8c',dark:'#333b59',accent:'#b9e4ce',sky:'#293052',fog:'#a5a2b4'}};
/** Route meshes, open edges and ramp markers share the simulation's data. */
export function buildCircuit(course,{scenery=true}={}){
 const root=new THREE.Group(),p=PALETTES[course.theme];root.name='Circuit_'+course.id;
 const mat=(color,metalness=0,emissive=false)=>new THREE.MeshStandardMaterial({color,metalness,roughness:.65,emissive:emissive?color:'#000000',emissiveIntensity:emissive?.7:0});
 const roadMat=mat(p.road),edgeMat=mat(p.edge,.25),stone=mat(p.stone),dark=mat(p.dark,.4),light=mat(p.accent,.1,true),leaf=mat(course.theme==='garden'?'#83ac91':'#8a9470'),gold=mat('#c69a59',.65);
 roadMat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 roadWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroadWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 roadWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 tile=roadWorld.xz*.52;tile.x+=mod(floor(tile.y),2.)*.5;
    vec2 edge=min(fract(tile),1.-fract(tile));float joint=smoothstep(.012,.035,min(edge.x,edge.y));
    float variation=fract(sin(dot(floor(tile),vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb*=mix(.67,.92+variation*.1,joint);`);
 };
 // Harbor pavers have hand-painted joints and highlights visible at kart height.
 if(course.theme==='harbor'){
  const paving=new THREE.TextureLoader().load('/assets/galeheart-rally/quay-stone.jpg');
  paving.wrapS=paving.wrapT=THREE.RepeatWrapping;
  paving.colorSpace=THREE.SRGBColorSpace;
  paving.anisotropy=4;
  roadMat.map=paving;
  roadMat.color.set('#e4cda9');
  roadMat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    'vec3 stoneSample=texture2D(map,vMapUv).rgb; diffuseColor.rgb *= .48 + 1.1*stoneSample;');
  };
 }
 const geometries={box:new THREE.BoxGeometry(1,1,1),cylinder:new THREE.CylinderGeometry(1,1,1,12),cone:new THREE.ConeGeometry(1,1,8),orb:new THREE.SphereGeometry(1,12,8)};
 const part=(type,position,scale,material)=>{const o=new THREE.Mesh(geometries[type],material);o.position.set(...position);o.scale.set(...scale);o.castShadow=true;o.receiveShadow=true;root.add(o);return o;};
 const beam=(a,b,r,material)=>{const av=new V(...a),bv=new V(...b),d=bv.clone().sub(av);const o=part('cylinder',av.add(bv).multiplyScalar(.5).toArray(),[r,d.length(),r],material);o.quaternion.setFromUnitVectors(new V(0,1,0),d.normalize());return o;};
 const columns=[-course.roadHalf-1,-course.roadHalf,-course.roadHalf+.65,course.roadHalf-.65,course.roadHalf,course.roadHalf+1],position=[],uv=[],indices=[],groups=[];
 for(const row of course.samples)for(const l of columns){const q=course.surface(row.s,l);position.push(q.x,q.y,q.z);uv.push(q.x/6,q.z/6);}
 for(let i=0;i<course.samples.length;i++){const next=(i+1)%course.samples.length;for(let j=0;j<5;j++){const start=indices.length;indices.push(i*6+j,i*6+j+1,next*6+j,next*6+j,i*6+j+1,next*6+j+1);groups.push([start,6,j===0||j===4?1:0]);}}
 const grouped=[[],[]];for(const g of groups)grouped[g[2]].push(...indices.slice(g[0],g[0]+g[1]));
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(grouped.flat());geometry.computeVertexNormals();geometry.addGroup(0,grouped[0].length,0);geometry.addGroup(grouped[0].length,grouped[1].length,1);const road=new THREE.Mesh(geometry,[roadMat,edgeMat]);road.name='RideableCircuit';road.castShadow=true;road.receiveShadow=true;root.add(road);
 // Vertical deck skirt reinforces the height of the bridges.
 const skirtPos=[],skirtIdx=[];
 for(const side of [-1,1])for(let i=0;i<course.samples.length;i++){const a=course.surface(course.samples[i].s,side*(course.roadHalf+1)),b=course.surface(course.samples[(i+1)%course.samples.length].s,side*(course.roadHalf+1)),n=skirtPos.length/3;skirtPos.push(a.x,a.y,a.z,b.x,b.y,b.z,a.x,a.y-.7,a.z,b.x,b.y-.7,b.z);skirtIdx.push(n,n+1,n+2,n+1,n+3,n+2);}
 const skirtGeo=new THREE.BufferGeometry();skirtGeo.setAttribute('position',new THREE.Float32BufferAttribute(skirtPos,3));skirtGeo.setIndex(skirtIdx);skirtGeo.computeVertexNormals();const skirt=new THREE.Mesh(skirtGeo,stone);root.add(skirt);
 for(let i=0;i<course.samples.length;i+=8){const row=course.samples[i],next=course.samples[(i+8)%course.samples.length],a=course.at(row.s);for(const side of [-1,1]){const q=course.surface(row.s,side*(course.roadHalf+1)),b=course.surface(next.s,side*(course.roadHalf+1));if(!a.edgeOpen){beam([q.x,q.y,q.z],[q.x,q.y+1,q.z],.065,dark);beam([q.x,q.y+1,q.z],[b.x,b.y+1,b.z],.09,gold);}else{const strip=part('box',[q.x,q.y+.06,q.z],[.35,.08,2.2],light);strip.rotation.y=-a.heading;}
 if(i%40===0){beam([q.x,q.y,q.z],[q.x,q.y+4,q.z],.1,dark);part('orb',[q.x,q.y+4,q.z],[.25,.45,.25],light);}}
 if(i%40===0){const q=course.surface(row.s,0);part('cylinder',[q.x,q.y-8,q.z],[1.1,15,1.1],stone);}
 }
 // Launch ramps expose their direction and preserve the same drivable road.
 for(const ramp of course.ramps)for(let row=0;row<3;row++)for(const side of [-1,1]){
  const q=course.surface(ramp.s-2+row*2,side*1.5);const marker=part('box',[q.x,q.y+.08,q.z],[.35,.1,2.5],light);marker.rotation.y=-q.heading+side*.65;
 }
 if(scenery)buildLandscape(root,course);
 for(const h of course.hazards){const a=course.surface(h.s,-course.roadHalf-2),b=course.surface(h.s,course.roadHalf+2);for(const q of [a,b]){beam([q.x,q.y,q.z],[q.x,q.y+8,q.z],.3,dark);part('orb',[q.x,q.y+8,q.z],[.4,.4,.4],light);}beam([a.x,a.y+8,a.z],[b.x,b.y+8,b.z],.3,gold);}
 // Ceramic grid stripes and a start gate rotate with the route tangent.
 const start=course.surface(0,0);for(let i=0;i<12;i++){const lateral=(i-5.5)*course.roadHalf/6,q=course.surface(0,lateral);const stripe=part('box',[q.x,q.y+.03,q.z],[course.roadHalf/6,.04,1.6],i%2?dark:light);stripe.rotation.y=-start.heading;}
 for(const side of [-1,1]){const q=course.surface(0,side*(course.roadHalf+2));beam([q.x,q.y,q.z],[q.x,q.y+9,q.z],.35,stone);}const a=course.surface(0,-course.roadHalf-2),b=course.surface(0,course.roadHalf+2);beam([a.x,a.y+9,a.z],[b.x,b.y+9,b.z],.35,gold);
 markCircuit(root,course);
 return root;
}
