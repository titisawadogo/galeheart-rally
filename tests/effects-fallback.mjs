import {chromium} from 'playwright';import assert from 'node:assert/strict';
const b=await chromium.launch({channel:'chrome',headless:true});
try{for(const failure of ['runtime','effect']){
 const c=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:1280,height:800}}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await c.route(failure==='runtime'?'**/vendor/effekseer/effekseer.wasm':'**/effects/impact.efk',r=>r.abort());
 await p.goto('https://localhost:8444/games/galeheart-rally/?evidence=1');await p.waitForFunction(()=>window.__rally?.assets===8&&__rally.effects.status==='fallback',null,{timeout:30000});
 await p.keyboard.press('Enter');await p.keyboard.press('Enter');await p.waitForFunction(()=>__rally.race.state==='racing');
 const before=await p.evaluate(()=>__rally.race.player.progress);await p.keyboard.down('KeyZ');await p.waitForTimeout(1200);await p.keyboard.up('KeyZ');assert.ok(await p.evaluate(old=>__rally.race.player.progress>old,before));
 await p.evaluate(()=>{__rally.race.player.item='pulse';__rally.race.player.roulette=0;});await p.keyboard.press('Space');await p.waitForTimeout(150);assert.equal(await p.evaluate(()=>__rally.race.player.item),null);assert.deepEqual(errors,[]);
 console.log('PASS '+failure+' download failure: original effects, driving and power activation remain available.');await c.close();
}}finally{await b.close();}
