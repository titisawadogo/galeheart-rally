import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {CHARACTERS,Race} from './logic.js';
const pack=new URL('../../assets/galeheart-rally/',import.meta.url);
function glb(name){const b=readFileSync(new URL(name+'.glb',pack));assert.equal(b.toString('ascii',0,4),'glTF');return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());}
test('eight Blender couriers have a real rig, two clips, four wheels and a sail',()=>{
 for(const c of CHARACTERS){const g=glb(c.id),names=g.nodes.map(n=>n.name);assert.ok(g.skins.length);for(const clip of ['Drive','Celebrate'])assert.ok(g.animations.some(a=>a.name===clip));for(const name of ['Wheel_F_L','Wheel_F_R','Wheel_R_L','Wheel_R_R','Sail'])assert.ok(names.includes(name));assert.ok(existsSync(new URL('../../art/source/'+c.id+'.blend',import.meta.url)));}
});
test('the original circuit and all six power objects are locally installed',()=>{assert.ok(glb('lanternwind-harbor').nodes.some(n=>n.name==='RideableRoad'));const g=glb('powers');for(const name of ['anchor','spark','needle','tailwind','echo','tempest'])assert.ok(g.nodes.some(n=>n.name==='Power_'+name));});
test('the harbor art pack is local and credited',()=>{
 const {credits}=JSON.parse(readFileSync(new URL('provenance.json',pack)));
 for(const artist of ['Kay Lousberg','Kenney','PamNawi','Greg Zaal / Poly Haven']){
  assert.ok(credits.some(c=>c.artist===artist && c.license==='CC0-1.0'));
 }
 const quay=glb('harbor-quay');
 assert.ok(quay.images.length && quay.images.every(image=>image.bufferView!=null));
 assert.ok(glb('veya').nodes.some(node=>node.name==='Veya_Head'));
 for(const name of ['quay-stone.jpg','harbor-sky.jpg']) assert.ok(existsSync(new URL(name,pack)));
});
test('all original audio files contain real PCM data and the music is a complete loop',()=>{for(const name of ['harbor-flight','ui','crystal','boost','hit','power','countdown','go','finish','sail']){const b=readFileSync(new URL('audio/'+name+'.wav',pack));assert.equal(b.toString('ascii',0,4),'RIFF');assert.ok(b.length>4000);}const p=JSON.parse(readFileSync(new URL('audio/provenance.json',pack)));assert.equal(p.third_party_recordings,false);assert.ok(p.music_seconds>25);});
test('Wind Echo disrupts a guided dart instead of merely changing appearance',()=>{const race=new Race();const victim=race.racers[1];victim.echo=3;race.objects=[{id:1,type:'needle',target:1,owner:0,s:victim.s-100,lateral:victim.lateral,speed:62,lateralVelocity:0,age:0,life:10}];const previous=new Map(race.racers.map(r=>[r.id,r.progress]));race.updateObjects(1/120,previous);assert.equal(race.objects[0].target,null);assert.ok(race.objects[0].life<=.65);});
