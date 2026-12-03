/** One authored circuit definition drives physics, scenery, AI and the map. */
export const wrap=(s,L)=>((s%L)+L)%L;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const activeSurfaceTrack=null;
export const CIRCUITS=[
 {id:'lanternwind-harbor',name:'Lanternwind Harbor',subtitle:'Harbor bridges / Wind banks / Sail descent',theme:'harbor',roadHalf:12,bank:.42,anti:[4,8],glide:[10,11],open:[[.18,.23],[.49,.55]],ramps:[.27],points:[[0,130,0],[80,130,0],[140,95,4],[175,25,10],[155,-60,14],[80,-95,18],[0,-65,20],[-65,-125,24],[-145,-95,28],[-185,-20,32],[-150,70,22],[-80,90,0]]},
 {id:'sunforge-canyon',name:'Sunforge Canyon',subtitle:'Cliff switchbacks / Twin jumps / Exposed ridges',theme:'canyon',roadHalf:10,bank:.50,anti:[5,10],glide:[13,14],open:[[.16,.24],[.39,.46],[.66,.74]],ramps:[.12,.52],points:[[0,170,8],[90,170,12],[185,125,23],[230,45,38],[195,-30,48],[110,-30,51],[55,-95,46],[135,-160,35],[70,-220,24],[-25,-195,30],[-100,-130,44],[-195,-160,58],[-245,-75,62],[-210,15,51],[-145,90,13],[-65,115,8]]},
 {id:'moonveil-gardens',name:'Moonveil Gardens',subtitle:'High crossing / Terrace spirals / Moonlit flight',theme:'garden',roadHalf:11,bank:.60,anti:[3,9],glide:[12,13],open:[[.27,.34],[.56,.63],[.80,.86]],ramps:[.17,.72],points:[[0,140,12],[85,145,14],[160,95,20],[180,10,35],[130,-65,50],[50,-20,58],[0,45,60],[-65,125,56],[-160,130,45],[-210,55,30],[-170,-40,18],[-85,-90,12],[-15,-20,12],[45,45,12],[100,95,36],[60,185,42],[-25,210,12],[-60,170,12]]}
];
const cache=new Map();
const cat=(a,b,c,d,t)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
export function getCircuit(id='lanternwind-harbor'){
 const meta=CIRCUITS.find(c=>c.id===id)||CIRCUITS[0];if(cache.has(meta.id))return cache.get(meta.id);
 const points=meta.points.map(([x,z,y])=>({x,y,z})),N=points.length,SUB=40,samples=[],distances=[];let length=0;
 for(let i=0;i<N;i++)for(let j=0;j<SUB;j++){const p={};for(const k of ['x','y','z'])p[k]=cat(points[(i+N-1)%N][k],points[i][k],points[(i+1)%N][k],points[(i+2)%N][k],j/SUB);p.y=Math.max(0,p.y);if(samples.length)length+=Math.hypot(p.x-samples.at(-1).x,p.z-samples.at(-1).z);p.s=length;p.control=i+j/SUB;samples.push(p);if(!j)distances[i]=length;}
 length+=Math.hypot(samples[0].x-samples.at(-1).x,samples[0].z-samples.at(-1).z);
 const sections={antiStart:distances[meta.anti[0]],antiEnd:distances[meta.anti[1]],glideStart:distances[meta.glide[0]],glideEnd:distances[meta.glide[1]]};
 function indexAt(s){let lo=0,hi=samples.length-1;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(samples[m].s<=s)lo=m;else hi=m-1;}return lo;}
 function at(distance){const s=wrap(distance,length),i=indexAt(s),a=samples[i],b=samples[(i+1)%samples.length],span=(i===samples.length-1?length:b.s)-a.s,t=(s-a.s)/span,prev=samples[(i+samples.length-1)%samples.length],next=samples[(i+2)%samples.length];let tx=(b.x-prev.x)*(1-t)+(next.x-a.x)*t,tz=(b.z-prev.z)*(1-t)+(next.z-a.z)*t;const n=Math.hypot(tx,tz)||1;tx/=n;tz/=n;const anti=s>=sections.antiStart&&s<sections.antiEnd,bank=anti?Math.sin(Math.PI*(s-sections.antiStart)/(sections.antiEnd-sections.antiStart))*meta.bank:0,edgeOpen=meta.open.some(([a,b])=>s/length>=a&&s/length<b);return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,tx,tz,rx:-tz,rz:tx,heading:Math.atan2(tx,-tz),bank,anti,edgeOpen,glide:s>=sections.glideStart&&s<sections.glideEnd,s,control:a.control+t*((i===samples.length-1?N:b.control)-a.control)};}
 const surface=(s,lateral=0)=>{const p=at(s);return{...p,x:p.x+p.rx*lateral,z:p.z+p.rz*lateral,y:p.y+Math.tan(p.bank)*lateral};};
 function projectPoint(x,z,previousS=null){let best=null;const center=previousS===null?0:indexAt(wrap(previousS,length)),count=previousS===null?samples.length:85;for(let j=0;j<count;j++){const i=previousS===null?j:wrap(center+j-42,samples.length),a=samples[i],b=samples[(i+1)%samples.length],dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/l2,0,1),px=a.x+t*dx,pz=a.z+t*dz,d2=(x-px)**2+(z-pz)**2;if(!best||d2<best.d2){const len=Math.sqrt(l2);best={s:wrap(a.s+t*len,length),lateral:((x-px)*-dz+(z-pz)*dx)/len,d2};}}return best;}
 const hazards=meta.theme==='harbor'?[]:[.31,.61].map((f,i)=>({s:f*length,period:5.5+i*.7,offset:i*1.7,amplitude:meta.roadHalf*.64,radius:2.4}));
 const course={...meta,hazards,points,samples,length,sections,at,surface,project:projectPoint,wallHalf:meta.roadHalf+.8,boostPads:[.20,.52,.88].map((f,i)=>({s:f*length,lateral:i%2?-6:6,width:4,length:9})),itemRows:[.12,.36,.67,.83].flatMap(f=>[-6,0,6].map(lateral=>({s:f*length,lateral}))),coins:[.05,.17,.28,.42,.58,.72,.85,.96].flatMap((f,i)=>[-3,0,3].map(d=>({s:f*length+d,lateral:i%2?5:-5}))),ramps:meta.ramps.map(f=>({s:f*length,length:6,impulse:8.2}))};cache.set(meta.id,course);return course;
}
export let CURRENT_CIRCUIT,CONTROL_POINTS,TRACK_SAMPLES,TRACK_LENGTH,SECTIONS,ROAD_HALF,WALL_HALF,BOOST_PADS,ITEM_ROWS,COIN_SPOTS;
export function setCircuit(id){const c=getCircuit(id);CURRENT_CIRCUIT=c;CONTROL_POINTS=c.points;TRACK_SAMPLES=c.samples;TRACK_LENGTH=c.length;SECTIONS=c.sections;ROAD_HALF=c.roadHalf;WALL_HALF=c.wallHalf;BOOST_PADS=c.boostPads;ITEM_ROWS=c.itemRows;COIN_SPOTS=c.coins;return c;}
setCircuit('lanternwind-harbor');
export const trackAt=s=>CURRENT_CIRCUIT.at(s);
export const surfaceAt=(s,l=0)=>CURRENT_CIRCUIT.surface(s,l);
export const project=(x,z,s=null)=>CURRENT_CIRCUIT.project(x,z,s);

export function hazardAt(course,h,time){const phase=(time+h.offset)/h.period,lat=Math.sin(phase*Math.PI*2)*h.amplitude,p=course.surface(h.s,lat);return{...p,lateral:lat,active:Math.cos(phase*Math.PI*2)>-.65};}
