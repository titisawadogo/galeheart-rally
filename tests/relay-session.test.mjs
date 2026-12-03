import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import client from '../node_modules/socket.io/client-dist/socket.io.js';
const {io}=client;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const once=(socket,name)=>new Promise(resolve=>socket.once(name,resolve));
test('the latest game owns the phone; old launchers cannot steal feedback or buttons',{timeout:10000},async()=>{
 const child=spawn(process.execPath,['server.js'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'18446',HTTP:'1',NO_OPEN:'1'},stdio:['ignore','pipe','pipe']});const clients=[];
 try{
  await new Promise((resolve,reject)=>{child.stdout.on('data',b=>{if(b.toString().includes('Launcher'))resolve();});child.once('error',reject);child.once('exit',code=>reject(Error('server exit '+code)));});
  const connect=async role=>{const s=io('http://localhost:18446',{transports:['websocket'],forceNew:true});clients.push(s);await once(s,'connect');const p=once(s,'presence');s.emit('register',role);await p;return s;};
  const launcher=await connect('game'),game=await connect('game'),phone=await connect('controller');let oldCommands=0;launcher.on('command',()=>oldCommands++);const profiles=[];phone.on('feedback',m=>profiles.push(m.profile));
  launcher.emit('feedback',{type:'controller-profile',profile:'launcher',slot:0});game.emit('feedback',{type:'controller-profile',profile:'wheel',slot:0});
  const command=once(game,'command');phone.emit('command',{type:'navigate',direction:'right'});assert.equal((await command).direction,'right');await delay(100);assert.deepEqual(profiles,['wheel']);assert.equal(oldCommands,0);
  const presence=once(phone,'presence');game.disconnect();await presence;const fallback=once(launcher,'command');phone.emit('command',{type:'pause'});assert.equal((await fallback).type,'pause');
 }finally{clients.forEach(s=>s.disconnect());child.kill('SIGTERM');}
});
