import {Pass} from '/vendor/three-examples/postprocessing/Pass.js';
import {POWERS} from './powers.js';
const ROOT='/assets/galeheart-rally/effects/',MAX_HANDLES=36;
/** One simulation for all views. Optional presentation never owns race state or input. */
export class RallyEffects{
 constructor(renderer){this.renderer=renderer;this.context=null;this.effects=new Map();this.handles=[];this.trails=new Map();this.status='loading';this.played=0;this.draws=0;this.error=null;this.ready=this.init();}
 async init(){
  try{
   await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Effect runtime timed out')),10000);globalThis.effekseer.initRuntime('/vendor/effekseer/effekseer.wasm',()=>{clearTimeout(timeout);resolve();},()=>{clearTimeout(timeout);reject(Error('Effect runtime unavailable'));});});
   const context=effekseer.createContext();context.init(this.renderer.getContext(),{instanceMaxCount:1600,squareMaxCount:2400});context.setRestorationOfStatesFlag(false);this.context=context;
   const loaded=await Promise.allSettled(['impact','gust','aegis','sonic','rescue','drift'].map(name=>new Promise((resolve,reject)=>{let effect;effect=context.loadEffect(ROOT+name+'.efk',1,()=>{this.effects.set(name,effect);resolve();},reason=>reject(Error(name+': '+reason)),resource=>ROOT+resource.split(/[\\/]/).at(-1));})));
   const failure=loaded.find(r=>r.status==='rejected');if(failure)throw failure.reason;
   this.renderer.resetState();this.status='ready';
  }catch(error){this.error=error.message;this.status='fallback';if(this.context){for(const effect of this.effects.values())this.context.releaseEffect(effect);this.effects.clear();effekseer.releaseContext(this.context);this.context=null;}console.warn('Using the existing action effects:',error.message);}
 }
 play(name,r,{color='#fff3d8',scale=1,follow=false,back=0}={}){
  if(this.status!=='ready'||this.handles.length>=MAX_HANDLES)return null;
  const effect=this.effects.get(name);if(!effect)return null;
  const handle=this.context.play(effect,r.x,r.y+1,r.z);if(!handle)return null;
  const hex=color.replace('#','');handle.setAllColor(parseInt(hex.slice(0,2),16),parseInt(hex.slice(2,4),16),parseInt(hex.slice(4,6),16),220);handle.setScale(scale,scale,scale);handle.setRandomSeed((r.id+1)*43+this.played);this.played++;
  const item={handle,racer:follow?r.id:null,back,age:0};this.handles.push(item);return item;
 }
 event(e,r){if(!r||this.status!=='ready')return;
  if(['hit','wall','contact'].includes(e.type))this.play('impact',r,{color:e.type==='hit'?'#ffd18b':'#e6d9b5',scale:e.type==='hit'?1.2:.65});
  if(['boost','turbo','rocket'].includes(e.type))this.play('gust',r,{color:'#9fe2d6',follow:true,back:1.8});
  if(e.type==='useItem')this.play(e.item==='aegis'?'aegis':e.item==='pulse'?'sonic':e.item==='tailwind'?'gust':'rescue',r,{color:POWERS[e.item].color,follow:e.item!=='pulse',scale:e.item==='pulse'?1.15:.8});
  if(e.type==='block')this.play('aegis',r,{color:'#c8f1b6',scale:1.25});
  if(e.type==='land')this.play('sonic',r,{color:'#d5dfc6',scale:.32});
  if(e.type==='rescue')this.play('rescue',r,{color:'#b7e9c4'});
 }
 update(race,dt){if(this.status!=='ready')return;
  this.handles=this.handles.filter(item=>{item.age+=dt;if(!item.handle.exists)return false;if(item.age>2.5){item.handle.stop();return false;}const r=item.racer==null?null:race.racers.find(r=>r.id===item.racer);if(r){item.handle.setLocation(r.x-Math.sin(r.heading)*item.back,r.y+.8,r.z+Math.cos(r.heading)*item.back);}return true;});
  if(race.state==='racing'&&dt>0)for(const r of race.racers){if(r.falling||r.rescue>0||r.spin>0)continue;const last=this.trails.get(r.id)||0;
   if((r.boost>0||r.echo>0||r.drift&&r.tier>0)&&race.time-last>.28){this.trails.set(r.id,race.time);this.play(r.drift&&r.boost<=0?'drift':'gust',r,{color:r.drift&&r.boost<=0?['#9fe2d6','#9fe2d6','#ffd18b','#e4b0df'][r.tier]:'#9fe2d6',scale:.52,back:1.8,follow:false});}
  }
  this.context.update(Math.min(.05,Math.max(0,dt))*60);
 }
 draw(camera){if(this.status!=='ready'||!this.handles.length)return;this.context.setProjectionMatrix(camera.projectionMatrix.elements);this.context.setCameraMatrix(camera.matrixWorldInverse.elements);this.context.draw();this.draws++;this.renderer.resetState();}
 reset(){for(const {handle} of this.handles)if(handle.exists)handle.stop();this.handles.length=0;this.trails.clear();}
 get metrics(){return{status:this.status,loaded:this.effects.size,active:this.handles.length,played:this.played,draws:this.draws,error:this.error};}
 get available(){return this.status==='ready'&&this.handles.length<MAX_HANDLES;}
}
/** Draw into the scene's buffer before bloom/output; depth still occludes effects. */
export class RallyEffectsPass extends Pass{
 constructor(effects,camera){super();this.effects=effects;this.camera=camera;this.needsSwap=false;}
 render(renderer,_write,read){renderer.setRenderTarget(this.renderToScreen?null:read);this.effects.draw(this.camera);}
}
