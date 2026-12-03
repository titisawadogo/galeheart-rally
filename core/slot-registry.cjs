const {randomUUID}=require('node:crypto');
const {cleanPlayerName}=require('./player-name.cjs');
/** Phone identity survives a dropped connection; public player IDs never expose its token. */
class SlotRegistry{
 constructor({capacity=4,reserveMs=30000}={}){this.capacity=capacity;this.reserveMs=reserveMs;this.slots=Array(capacity).fill(null);}
 expire(now=Date.now()){let changed=false;this.slots=this.slots.map(r=>{if(r&&!r.socketId&&now-r.disconnectedAt>=this.reserveMs){changed=true;return null;}return r;});return changed;}
 claim(token,socketId,now=Date.now(),name){
  this.expire(now);const key=typeof token==='string'&&/^[a-zA-Z0-9_-]{16,128}$/.test(token)?token:randomUUID();
  let slot=this.slots.findIndex(r=>r?.token===key);if(slot<0)slot=this.slots.indexOf(null);if(slot<0)return null;
  const old=this.slots[slot],record=old?.token===key?old:{token:key,id:randomUUID()};const replaced=record.socketId&&record.socketId!==socketId?record.socketId:null;
  Object.assign(record,{socketId,disconnectedAt:null,name:cleanPlayerName(name)||record.name||`Player ${slot+1}`});this.slots[slot]=record;return{slot,id:record.id,token:key,replaced,name:record.name};
 }
 rename(socketId,value){const slot=this.slotOf(socketId),name=cleanPlayerName(value);if(slot<0||!name)return null;this.slots[slot].name=name;return{slot,id:this.slots[slot].id,name};}
 release(socketId,now=Date.now()){const slot=this.slotOf(socketId);if(slot<0)return false;this.slots[slot].socketId=null;this.slots[slot].disconnectedAt=now;return true;}
 slotOf(socketId){return this.slots.findIndex(r=>r?.socketId===socketId);}
 socketAt(slot){return this.slots[slot]?.socketId||null;}
 idAt(slot){return this.slots[slot]?.id||null;}
 presence(){return this.slots.map((r,slot)=>({slot,id:r?.id||null,name:r?.name||null,occupied:!!r?.socketId,reserved:!!r&&!r.socketId}));}
}
module.exports={SlotRegistry};
