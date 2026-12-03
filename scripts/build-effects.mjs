/** Compile our editable XML projects with the official Effekseer 1.80.8 exporter. */
import {spawn} from 'node:child_process';import {access,readFile,unlink,stat} from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),editor=process.env.EFFEKSEER_CLI;
if(!editor)throw Error('Set EFFEKSEER_CLI to the official Effekseer command-line executable.');
for(const effect of ['impact','gust','aegis','sonic','rescue','drift']){
 const target=path.join(root,'assets/galeheart-rally/effects',effect+'.efk');try{await unlink(target);}catch{}
 const child=spawn(editor,['-cui','-in',path.join(root,'art/effects',effect+'.efkproj'),'-e',target],{cwd:path.dirname(editor),stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);let closed=false;child.on('close',()=>closed=true);
 try{
  const deadline=Date.now()+15000;let stable=0,previous=0;
  while(Date.now()<deadline){await new Promise(r=>setTimeout(r,100));let size=0;try{size=(await stat(target)).size;}catch{}if(size>200&&size===previous)stable++;else stable=0;previous=size;if(stable>=2)break;if(closed)break;}
  await access(target);const data=await readFile(target);if(data.subarray(0,4).toString()!=='SKFE'||data.length<200)throw Error('Invalid effect export');
  console.log(effect+': '+data.length+' bytes');
 }catch(error){throw Error(effect+': '+error.message+' '+output.slice(-2000));}
 finally{if(!closed){child.kill('SIGTERM');await new Promise(resolve=>{child.once('close',resolve);setTimeout(()=>{child.kill('SIGKILL');resolve();},1000).unref();});}}
}
