import {clamp} from './track.js';
const ease=t=>1-(1-clamp(t,0,1))**3;
/** Readable action poses layered over the authored driving clips. */
export function actionPose(r,time){
 const speed=clamp(Math.abs(r.speed)/40,0,1),a=r.action?.age||0,type=r.action?.type;
 const pose={pitch:Math.sin(time*17+r.id)*speed*.006,roll:-r.steer*speed*.05,y:0,spine:-r.steer*.10,head:r.steer*.14,arms:r.steer*.085,scale:1};
 if(r.drift){pose.roll-=r.drift*.07;pose.spine-=r.drift*.09;}
 if(r.jump){pose.pitch=-.18*Math.cos(Math.min(r.jump.age,1)*Math.PI);pose.arms=.12;}
 if(r.gliding){pose.pitch=-.045+Math.sin(time*2)*.02;pose.roll-=r.steer*.12;pose.arms=.08;}
 if(type==='land'&&a<.45){pose.y=-Math.sin(a/.45*Math.PI)*.16;pose.pitch+=Math.sin(a/.45*Math.PI)*.10;pose.spine+=Math.sin(a/.45*Math.PI)*.12;}
 if(type==='throw'&&a<.55){const t=a/.55;pose.arms=-Math.sin(t*Math.PI)*.85;pose.spine+=Math.sin(t*Math.PI)*.09;}
 if(r.spin>0){pose.y=Math.sin(Math.min(r.spin,1)*Math.PI)*.28;pose.roll=Math.sin(time*25)*.13;pose.arms=.5;}
 if(r.falling){const t=r.falling.age;pose.pitch=.4+ease(t/1.3)*1.5;pose.roll=Math.sin(t*5)*.65;pose.arms=.8+Math.sin(t*15)*.2;pose.spine=.16;}
 if(r.rescue>0){pose.pitch=-.15*Math.sin(r.rescue/.9*Math.PI);pose.arms=.3;}
 return pose;
}
/** Lift outside the bridge first, then move over the road and settle. */
export function rescuePosition(r){
 if(!(r.rescue>0&&r.recovery))return{x:r.x,y:r.y,z:r.z};
 const t=1-r.rescue/.9,lift=ease(t/.45),returning=ease((t-.45)/.55),high=r.y+5;
 return{x:r.recovery.x+(r.x-r.recovery.x)*returning,y:t<.45?r.recovery.y+(high-r.recovery.y)*lift:high+(r.y-high)*returning,z:r.recovery.z+(r.z-r.recovery.z)*returning};
}
