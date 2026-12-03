/** Local lobby identity, unique courier ownership and ready state. */
export class PartyLobby{
 constructor(characters,character=characters[0].id){this.characters=characters;this.focus=0;this.players=new Map([[0,{slot:0,id:null,name:'Player 1',character,ready:false,connected:true,keyboard:true}]]);}
 get members(){return [...this.players.values()].sort((a,b)=>a.slot-b.slot);}
 get allReady(){return this.members.every(p=>p.ready&&p.connected);}
 freeCharacter(preferred,except=null){const taken=new Set(this.members.filter(p=>p.slot!==except).map(p=>p.character));return this.characters.find(c=>c.id===preferred&&!taken.has(c.id))?.id||this.characters.find(c=>!taken.has(c.id)).id;}
 sync(slots,{locked=false}={}){
  const changes=[];
  if(locked){for(const p of this.members){const entry=slots.find(s=>s.slot===p.slot),connected=p.keyboard||!!(entry?.occupied&&entry.id===p.id);if(entry?.id===p.id&&entry.name&&p.name!==entry.name){p.name=entry.name;changes.push({slot:p.slot,renamed:true});}if(p.connected!==connected){p.connected=connected;changes.push({slot:p.slot,connected});}}return changes;}
  for(let slot=0;slot<4;slot++){
   const entry=slots.find(s=>s.slot===slot),old=this.players.get(slot);
   // A new keyboard lobby must not adopt a phone that already disconnected.
   // Its delayed presence packet would otherwise clear the first confirmation.
   if(slot===0&&entry?.reserved&&!entry.occupied&&old?.keyboard&&!old.id)continue;
   if(entry?.id&&(entry.occupied||entry.reserved)){
    if(!old||old.id!==entry.id){const p={slot,id:entry.id,name:entry.name||`Player ${slot+1}`,character:this.freeCharacter(old?.character,slot),ready:false,connected:entry.occupied,keyboard:slot===0&&!entry.occupied};this.players.set(slot,p);changes.push({slot,joined:true,connected:p.connected});}
    const named=this.players.get(slot);if(entry.name&&entry.name!==named.name){named.name=entry.name;changes.push({slot,renamed:true});}
    const p=this.players.get(slot),connected=entry.occupied||slot===0&&!entry.occupied;if(p.connected!==connected){p.ready=false;changes.push({slot,connected});}p.keyboard=slot===0&&!entry.occupied;p.connected=connected;
   }else if(slot===0){if(!old||old.id){this.players.set(0,{slot:0,id:null,name:'Player 1',character:old?.character||this.characters[0].id,ready:false,connected:true,keyboard:true});changes.push({slot:0,connected:true});}}
   else if(old){this.players.delete(slot);changes.push({slot,left:true});}
  }
  if(!this.players.has(this.focus))this.focus=0;return changes;
 }
 choose(slot,id){const p=this.players.get(slot);if(!p||p.ready||!this.characters.some(c=>c.id===id)||this.members.some(m=>m.slot!==slot&&m.character===id))return false;p.character=id;return true;}
 navigate(slot,step){const p=this.players.get(slot);if(!p||p.ready)return false;let i=this.characters.findIndex(c=>c.id===p.character);for(let n=0;n<this.characters.length;n++){i=(i+step+this.characters.length)%this.characters.length;if(this.choose(slot,this.characters[i].id))return true;}return false;}
 ready(slot,value=true){const p=this.players.get(slot);if(p&&p.connected)p.ready=value;}
 resetReady(){for(const p of this.members)p.ready=false;}
 accepts(slot,id){const p=this.players.get(slot);return !!p&&(!p.id||p.id===id);}
}
/** CSS uses a top origin; WebGL converts to its bottom origin at render time. */
export function splitViewports(count,width,height){
 if(count<=1)return[{x:0,y:0,width,height}];
 const cols=2,rows=count<=2?1:2,left=Math.floor(width/cols),top=Math.floor(height/rows);
 return Array.from({length:count},(_,i)=>({x:i%2?left:0,y:i>=2?top:0,width:i%2?width-left:left,height:rows===1?height:i>=2?height-top:top}));
}
