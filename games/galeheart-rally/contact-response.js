/** Ground contact momentum in each kart's road frame. Equal arcade masses;
 * 40% restitution gives a firm shove without the spin-out reserved for weapons. */
const dot=(a,b)=>a.x*b.x+(a.y||0)*(b.y||0)+a.z*b.z;
function velocity(r,frame){
 const slip=r.slipAngle||0;
 const forward=r.speed*Math.cos(slip),side=(r.sideVelocity||0)-r.speed*Math.sin(slip);
 return {
  x:frame.forward.x*forward+frame.right.x*side,
  y:(frame.forward.y||0)*forward+(frame.right.y||0)*side,
  z:frame.forward.z*forward+frame.right.z*side,
 };
}
export function contactResponse(a,b,fa,fb,contact){
 const length=Math.hypot(contact.x,contact.y||0,contact.z);
 if(length<1e-8)return 0;
 const n={x:contact.x/length,y:(contact.y||0)/length,z:contact.z/length},va=velocity(a,fa),vb=velocity(b,fb);
 const closing=dot({x:va.x-vb.x,y:va.y-vb.y,z:va.z-vb.z},n);
 if(closing<=0)return 0;
 const impulse=closing*.7;
 for(const [r,f,sign] of [[a,fa,-1],[b,fb,1]]){
  const slip=r.slipAngle||0;
  const speedDelta=sign*impulse*dot(n,f.forward)/Math.cos(slip);
  r.speed+=speedDelta;
  r.sideVelocity=(r.sideVelocity||0)+sign*impulse*dot(n,f.right)+Math.sin(slip)*speedDelta;
  r.contactSide=sign*dot(n,f.right);
 }
 return closing;
}
