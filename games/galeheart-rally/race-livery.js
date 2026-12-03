import * as THREE from 'three';

// Project the paint in chassis space so stripes continue around the fairing.
export function paintFairing(root, courier) {
  const mesh = root.getObjectByName('Sculpted_nose');
  if (!mesh) return;
  const surface = mesh.geometry;
  surface.computeBoundingBox();
  const {min,max} = surface.boundingBox;
  const points = surface.getAttribute('position'), uv=[];
  for(let i=0;i<points.count;i++){
    uv.push((points.getX(i)-min.x)/(max.x-min.x), (max.z-points.getZ(i))/(max.z-min.z));
  }
  surface.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=courier.color;
  ctx.fillRect(0,0,256,256);
  ctx.fillStyle='#f3e8cd';
  for(const x of [43,56,202]){
    ctx.beginPath();
    ctx.moveTo(x,0);ctx.lineTo(x+7,0);ctx.lineTo(x+29,256);ctx.lineTo(x+14,256);ctx.fill();
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  mesh.material=new THREE.MeshStandardMaterial({map:texture,metalness:.31,roughness:.30});
}
