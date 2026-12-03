import * as THREE from 'three';

const inks={
  harbor:['#174749','#f4d396'],canyon:['#683d32','#ffda97'],garden:['#3d3654','#f9ddc4']
};

export function markCircuit(root,course){
  const [ground,ink]=inks[course.theme];
  function enamel(width,height,draw){
    const c=document.createElement('canvas');c.width=width;c.height=height;
    const ctx=c.getContext('2d');
    ctx.fillStyle=ground;ctx.fillRect(0,0,width,height);
    ctx.fillStyle=ink;draw(ctx);
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
    return new THREE.MeshStandardMaterial({map:texture,roughness:.54,metalness:.12});
  }
  const banner=enamel(1024,128,ctx=>{
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 76px Avenir Next, sans-serif';
    ctx.fillText(course.name.toUpperCase(),512,66,810);
    for(const end of [0,944]) for(let x=0;x<4;x++) for(let y=0;y<6;y++)
      if((x+y)%2===0)ctx.fillRect(end+x*20,y*22,20,22);
  });
  function board(mat,s,lateral,elevation,width,height){
    const p=course.surface(s,lateral);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(width,height,.16),mat);
    panel.position.set(p.x,p.y+elevation,p.z);panel.rotation.y=-p.heading;root.add(panel);
  }
  board(banner,0,0,7.38,course.roadHalf*2+3,2.3);
  const arrow=direction=>enamel(128,64,ctx=>{
    if(direction<0){ctx.translate(128,0);ctx.scale(-1,1);}
    for(const x of [5,62]){
      ctx.beginPath();ctx.moveTo(x,8);ctx.lineTo(x+25,8);
      ctx.lineTo(x+48,32);ctx.lineTo(x+25,56);ctx.lineTo(x,56);
      ctx.lineTo(x+23,32);ctx.fill();
    }
  });
  const signs=[arrow(-1),arrow(1)];
  const stripeMat=[ink,ground].map(color=>new THREE.MeshStandardMaterial({color,roughness:.85}));
  let last=-100;
  for(const row of course.samples){
    const s=row.s;
    if(s<35 || s-last<62)continue;
    const change=course.at(s+17).heading-course.at(s-6).heading;
    const turn=Math.atan2(Math.sin(change),Math.cos(change));
    if(Math.abs(turn)<.34)continue;
    const inside=Math.sign(turn), outside=-inside*(course.roadHalf+1.3);
    if(!course.at(s).edgeOpen)board(signs[inside>0?1:0],s,outside,1.95,3.8,1.25);
    for(let i=0;i<9;i++){
      const t=s-7+i*2.1;
      const corners=[[t,-1.15],[t,-.18],[t+2.1,-1.15],[t+2.1,-.18]];
      const coords=corners.flatMap(([distance,inset])=>{
        const q=course.surface(distance,inside*(course.roadHalf+inset));
        return [q.x,q.y+.05,q.z];
      });
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      geo.setIndex(inside>0?[0,1,2,1,3,2]:[0,2,1,1,2,3]);geo.computeVertexNormals();
      root.add(new THREE.Mesh(geo,stripeMat[i%2]));
    }
    last=s;
  }
}
