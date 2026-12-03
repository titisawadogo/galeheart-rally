import * as THREE from 'three';

const stoneLayers = ['#844137', '#ac5740', '#cb7551', '#b45c46', '#dfa078', '#eeae7f'];
const gardenLayers = ['#243e4a', '#36555b', '#537876', '#69927d', '#799a82'];
const TAU = Math.PI * 2;

// The bridges follow the race spline. Carve down below every nearby road deck,
// including the lower deck of an overpass, before placing scenery on the slopes.
export function buildLandscape(root, course) {
  const canyon = course.theme === 'canyon';
  const palette = (canyon ? stoneLayers : gardenLayers).map(hex => new THREE.Color(hex));
  const route = course.samples.filter((_, index) => index % 3 === 0);
  const heightAt = (x, z) => {
    const waves = Math.sin(x*.018 + Math.sin(z*.021)*1.7) + Math.cos(z*.024-x*.006) + .38*Math.sin(x*.047+z*.036);
    const altitude = (canyon ? 48 : 28) + waves*(canyon ? 26 : 18);
    let limit = Infinity;
    for (const p of route) {
      const distance = Math.hypot(x-p.x, z-p.z);
      limit = Math.min(limit, p.y - 24 + Math.max(0,distance - course.roadHalf - 17)*.93);
    }
    const shelves = Math.floor(altitude/9)*9 + Math.min(4,altitude-Math.floor(altitude/9)*9);
    return Math.min(limit, canyon ? shelves : altitude);
  };

  const cells=120,spacing=8,positions=[],colors=[];
  const sample=(ix,iz)=>{
    const x=(ix-cells/2)*spacing, z=(iz-cells/2)*spacing;
    return {x,z,y:heightAt(x,z)};
  };
  const rows=Array.from({length:cells+1},(_,z)=>Array.from({length:cells+1},(_,x)=>sample(x,z)));
  const triangle=(a,b,c)=>{
    for(const v of [a,b,c]){
      positions.push(v.x,v.y,v.z);
      const level=THREE.MathUtils.clamp((v.y+28)/(canyon?110:90),0,1)*(palette.length-1);
      const tint=palette[Math.floor(level)].clone().lerp(palette[Math.ceil(level)],level%1);
      colors.push(tint.r,tint.g,tint.b);
    }
  };
  for(let z=0;z<cells;z++)for(let x=0;x<cells;x++){
    const a=rows[z][x],b=rows[z][x+1],c=rows[z+1][x],d=rows[z+1][x+1];
    triangle(a,c,b);triangle(b,c,d);
  }
  const terrain=new THREE.BufferGeometry();
  terrain.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  terrain.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  terrain.computeVertexNormals();
  const terrainMesh=new THREE.Mesh(terrain,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1}));
  if(canyon){
    // An erosion band follows elevation across triangle boundaries.
    terrainMesh.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 cliffPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncliffPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 cliffPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float elev=cliffPoint.y+.75*sin(cliffPoint.x*.034)+1.4*sin(cliffPoint.z*.019);
        float seam=smoothstep(.03,.12,fract(elev*.15));
        diffuseColor.rgb*=mix(.80,1.,seam)+.045*sin(elev*.45);`);
    };
  }
  terrainMesh.name='Valley slopes';root.add(terrainMesh);

  let seed=canyon ? 721 : 983;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const materials=new Map();
  const mat=(hex)=>{
    if(!materials.has(hex)) materials.set(hex,new THREE.MeshStandardMaterial({color:hex,roughness:.85}));
    return materials.get(hex);
  };
  const cylinder=new THREE.CylinderGeometry(1,1,1,9),box=new THREE.BoxGeometry(1,1,1),canopy=new THREE.IcosahedronGeometry(1,1);
  const piece=(geo,x,y,z,w,h,d,color)=>{
    const mesh=new THREE.Mesh(geo,mat(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);root.add(mesh);return mesh;
  };
  const branch=(a,b,r,color)=>{
    const start=new THREE.Vector3(...a),delta=new THREE.Vector3(...b).sub(start),mid=start.addScaledVector(delta,.5);
    const limb=piece(cylinder,mid.x,mid.y,mid.z,r,delta.length(),r,color);
    limb.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  };
  const clear=(x,z,r)=>course.project(x,z).d2>(course.roadHalf+r+6)**2;
  // Irregular sandstone spires with offset ledges and a light cap.
  function spire(x,z,y,size){
    const sides=11,vertices=[],indices=[],color=[];
    const radii=Array.from({length:sides},()=>.79+.28*rand());
    const rings=[[0,1.22],[.23,.93],[.29,1.01],[.51,.75],[.54,.84],[.82,.57],[.87,.73],[1,.62]];
    for(let j=0;j<rings.length;j++){
      const [level,width]=rings[j],tint=palette[[0,1,4,2,3,1,4,5][j]];
      for(let k=0;k<sides;k++){
        const a=k*TAU/sides,rad=size*width*radii[k];
        vertices.push(x+Math.cos(a)*rad+level*size*.16,y+level*size*2.9,z+Math.sin(a)*rad*.78);
        color.push(tint.r,tint.g,tint.b);
        const i=j*sides+k,n=j*sides+(k+1)%sides;
        if(j)indices.push(i-sides,i,n-sides,n-sides,i,n);
      }
    }
    const top=(rings.length-1)*sides;
    for(let k=1;k<sides-1;k++)indices.push(top,top+k+1,top+k);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(color,3));geo.setIndex(indices);geo.computeVertexNormals();
    root.add(new THREE.Mesh(geo,terrainMesh.material));
  }
  function floweringTree(x,z,y,size){
    const bark='#553e4b',bend=size*.28;
    branch([x,y-1,z],[x+bend,y+size*.90,z],size*.12,bark);
    const blossom=rand()<.5?'#d98fa8':'#e7b1b6';
    for(let k=0;k<4;k++){
      const a=k*TAU/4+.25,dx=Math.cos(a)*size*.49,dz=Math.sin(a)*size*.49,h=size*(.92+k*.09);
      branch([x+bend*.6,y+size*.6,z],[x+bend+dx,y+h,z+dz],size*.062,bark);
      piece(canopy,x+bend+dx,y+h+.15*size,z+dz,size*.73,size*.31,size*.63,blossom).rotation.y=a;
    }
  }
  function pavilion(x,z,y,size){
    const wood='#783e4a',tile='#364b62';
    piece(box,x,y+.4,z,11*size,1.6*size,10*size,'#829e91');
    for(const sx of [-1,1])for(const sz of [-1,1])piece(cylinder,x+sx*3.5*size,y+3.6*size,z+sz*3*size,.33*size,6.3*size,.33*size,wood);
    // Flared eaves and a raised ridge, both visible above the tree line.
    for(let k=0;k<2;k++){
      const shape=new THREE.ConeGeometry(1,1,4);
      const roof=piece(shape,x,y+(7.8+k*2.0)*size,z,(9-k*4)*size,(3.6-k*.4)*size,(8-k*3.6)*size,tile);
      roof.rotation.y=Math.PI/4;
    }
    for(const sx of [-1,1])piece(canopy,x+sx*3*size,y+5.1*size,z+3*size,.55*size,.85*size,.55*size,'#ffc389');
  }
  for(let i=0;i<(canyon?92:185);i++){
    const x=(rand()-.5)*740,z=(rand()-.5)*700,size=canyon?6+rand()*19:4+rand()*6;
    if(!clear(x,z,size*1.35))continue;
    const y=heightAt(x,z)-1.5;
    if(canyon)spire(x,z,y,size);else floweringTree(x,z,y,size);
  }
  if(!canyon) {
    for(const [x,z] of [[75,185],[-130,105],[20,-155],[215,-60],[-205,-145]]){
      if(clear(x,z,20))pavilion(x,z,heightAt(x,z)-1,1.65);
    }
  }
}
