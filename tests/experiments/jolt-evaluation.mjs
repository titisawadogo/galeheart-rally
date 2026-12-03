/** Isolated Jolt vehicle evaluation. Never loaded by the production game. */
import initJolt from 'jolt-physics';import {performance} from 'node:perf_hooks';import {writeFile} from 'node:fs/promises';
import {getCircuit,angle,clamp,wrap} from '../../games/galeheart-rally/track.js';
const J=await initJolt(),course=getCircuit('lanternwind-harbor'),temps=[];
const own=x=>{if(typeof x.AddRef==='function'){x.AddRef();temps.push(()=>x.Release());}else temps.push(()=>J.destroy(x));return x;},vec=(x,y,z)=>own(new J.Vec3(x,y,z)),rvec=(x,y,z)=>own(new J.RVec3(x,y,z)),quat=(x,y,z,w)=>own(new J.Quat(x,y,z,w));
const settings=new J.JoltSettings();settings.mMaxWorkerThreads=0;
const layers=new J.ObjectLayerPairFilterTable(2);layers.EnableCollision(0,1);layers.EnableCollision(1,1);settings.mObjectLayerPairFilter=layers;
const bp=new J.BroadPhaseLayerInterfaceTable(2,2);bp.MapObjectToBroadPhaseLayer(0,own(new J.BroadPhaseLayer(0)));bp.MapObjectToBroadPhaseLayer(1,own(new J.BroadPhaseLayer(1)));settings.mBroadPhaseLayerInterface=bp;settings.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(bp,2,layers,2);
const jolt=new J.JoltInterface(settings);J.destroy(settings);const physics=jolt.GetPhysicsSystem(),bodies=physics.GetBodyInterface();
const triangles=own(new J.TriangleList());
for(let s=0;s<course.length;s+=3){const end=Math.min(course.length,s+3),a=course.surface(s,-course.roadHalf),b=course.surface(s,course.roadHalf),c=course.surface(end,-course.roadHalf),d=course.surface(end,course.roadHalf);for(const points of [[a,b,c],[b,d,c]]){const v=points.map(p=>vec(p.x,p.y,p.z));const t=new J.Triangle(...v);triangles.push_back(t);J.destroy(t);}}
const mesh=own(new J.MeshShapeSettings(triangles)),shape=mesh.Create().Get(),groundSettings=own(new J.BodyCreationSettings(shape,rvec(0,0,0),quat(0,0,0,1),J.EMotionType_Static,0));groundSettings.mFriction=1.2;const ground=bodies.CreateBody(groundSettings);bodies.AddBody(ground.GetID(),J.EActivation_DontActivate);
const cars=[];
for(let i=0;i<8;i++){
 const s=-10-Math.floor(i/2)*7,lateral=i%2?3:-3,p=course.surface(s,lateral),yaw=Math.PI-p.heading;
 const box=own(new J.BoxShapeSettings(vec(.85,.25,1.35))),offset=own(new J.OffsetCenterOfMassShapeSettings(vec(0,-.25,0),box)),bs=own(new J.BodyCreationSettings(offset.Create().Get(),rvec(p.x,p.y+1.1,p.z),quat(0,Math.sin(yaw/2),0,Math.cos(yaw/2)),J.EMotionType_Dynamic,1));
 bs.mOverrideMassProperties=J.EOverrideMassProperties_CalculateInertia;bs.mMassPropertiesOverride.mMass=250;bs.mLinearDamping=.05;bs.mAngularDamping=.2;const body=bodies.CreateBody(bs);bodies.AddBody(body.GetID(),J.EActivation_Activate);
 const vs=own(new J.VehicleConstraintSettings());vs.mMaxPitchRollAngle=Math.PI/3;
 for(const [x,z] of [[.85,1.05],[-.85,1.05],[.85,-1.05],[-.85,-1.05]]){const w=own(new J.WheelSettingsWV());w.mPosition=vec(x,-.1,z);w.mRadius=.32;w.mWidth=.18;w.mSuspensionMinLength=.25;w.mSuspensionMaxLength=.65;w.mSuspensionSpring.mFrequency=3;w.mSuspensionSpring.mDamping=.6;w.mMaxSteerAngle=z>0?.58:0;if(z>0)w.mMaxHandBrakeTorque=0;vs.mWheels.push_back(w);}
 const cs=own(new J.WheeledVehicleControllerSettings());cs.mEngine.mMaxTorque=130;cs.mDifferentials.clear();for(const [left,right] of [[0,1],[2,3]]){const diff=own(new J.VehicleDifferentialSettings());diff.mLeftWheel=left;diff.mRightWheel=right;diff.mEngineTorqueRatio=.5;cs.mDifferentials.push_back(diff);}vs.mController=cs;
 for(const [left,right] of [[0,1],[2,3]]){const a=own(new J.VehicleAntiRollBar());a.mLeftWheel=left;a.mRightWheel=right;vs.mAntiRollBars.push_back(a);}
 const vehicle=new J.VehicleConstraint(body,vs),tester=new J.VehicleCollisionTesterCastSphere(1,.09);vehicle.SetVehicleCollisionTester(tester);physics.AddConstraint(vehicle);const listener=new J.VehicleConstraintStepListener(vehicle);physics.AddStepListener(listener);const controller=J.castObject(vehicle.GetController(),J.WheeledVehicleController);cars.push({body,vehicle,controller,listener,tester,s:wrap(s,course.length),progress:s,offroad:0,fallen:false,finished:false,maxSpeed:0});
}
// Temporary constructor arguments are copied or reference-counted by the owned world.
for(const release of temps.reverse())release();temps.length=0;
const dt=1/120,maxSeconds=120;let steps=0,maxStep=0,totalMs=0;
for(let time=0;time<maxSeconds;time+=dt){
 for(const car of cars){const pos=car.body.GetPosition(),q=car.body.GetRotation(),x=pos.GetX(),y=pos.GetY(),z=pos.GetZ(),forwardX=2*(q.GetX()*q.GetZ()+q.GetW()*q.GetY()),forwardZ=1-2*(q.GetX()**2+q.GetY()**2),heading=Math.atan2(forwardX,-forwardZ),v=car.body.GetLinearVelocity(),speed=Math.hypot(v.GetX(),v.GetZ()),near=course.project(x,z,car.s),delta=wrap(near.s-car.s+course.length/2,course.length)-course.length/2;car.progress+=delta;car.s=near.s;car.maxSpeed=Math.max(car.maxSpeed,speed);
  if(Math.abs(near.lateral)>course.roadHalf)car.offroad+=dt;if(y<course.surface(car.s,0).y-8)car.fallen=true;if(car.progress>=course.length)car.finished=true;
  if(process.env.JOLT_DEBUG&&car===cars[0]&&steps%120===0)console.log('step',steps,'pos',x,y,z,'s',car.s,'heading',heading,'speed',speed,'lat',near.lateral);
  const ahead=course.surface(car.s+Math.max(10,speed*.6),0),error=angle(Math.atan2(ahead.x-x,-(ahead.z-z))-heading);car.controller.SetDriverInput(car.fallen||car.finished?0:1,clamp(error*2.5,-1,1),0,0);
 }
 const start=performance.now();jolt.Step(dt,1);const elapsed=performance.now()-start;totalMs+=elapsed;maxStep=Math.max(maxStep,elapsed);steps++;if(cars.every(c=>c.finished||c.fallen))break;
}
const report={engine:'JoltPhysics.js 1.1.2',scope:'Eight suspended wheeled vehicles on a mesh generated from the actual Harbor route; pure-pursuit steering, no rescue or arcade assist.',steps,simulatedSeconds:steps*dt,meanStepMs:totalMs/steps,maxStepMs:maxStep,racers:cars.map((c,i)=>({player:i<4?'P'+(i+1):'CPU',finished:c.finished,fallen:c.fallen,progressMeters:Math.round(c.progress),offroadSeconds:+c.offroad.toFixed(2),maxSpeedKmh:Math.round(c.maxSpeed*3.6)}))};
report.productionDecision=report.racers.every(r=>r.finished&&!r.fallen)?'Vehicle behavior needs human handling evaluation before replacing the arcade controller.':'Keep the current arcade controller: this suspension/vehicle prototype does not yet meet complete-race stability.';
if(process.env.JOLT_REPORT)await writeFile(process.env.JOLT_REPORT,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
for(const c of cars){physics.RemoveStepListener(c.listener);physics.RemoveConstraint(c.vehicle);J.destroy(c.listener);bodies.RemoveBody(c.body.GetID());bodies.DestroyBody(c.body.GetID());}
bodies.RemoveBody(ground.GetID());bodies.DestroyBody(ground.GetID());J.destroy(jolt);
