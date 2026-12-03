import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const base=process.env.KART_URL||'http://localhost:8445',out=process.env.ACTION_OUTPUT||'/tmp/galeheart-actions';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base+'/games/galeheart-rally/?evidence=1');await page.waitForFunction(()=>window.__rally?.assets===8,null,{timeout:90000});await page.keyboard.press('Enter');assert.equal(await page.locator('[data-circuit]').count(),3);
 for(const id of (process.env.ACTION_CIRCUITS||'lanternwind-harbor,sunforge-canyon,moonveil-gardens').split(',')){
  await page.locator(`[data-circuit="${id}"]`).click();await page.waitForTimeout(1000);await page.screenshot({path:out+'/'+id+'-overview.png'});await page.locator('[data-laps="1"]').click();await page.keyboard.press('Enter');await page.waitForFunction(()=>__rally.race.state==='racing');await page.screenshot({path:out+'/'+id+'-start.png'});
  let dir=0,fallDone=false,rescued=false,air=false,shot=false;const start=Date.now();await page.keyboard.down('KeyZ');
  while(Date.now()-start<170000){
   const s=await page.evaluate(()=>{const race=__rally.race,r=race.player,c=race.course;return{state:race.state,x:r.x,z:r.z,heading:r.heading,speed:r.speed,fall:!!r.falling,rescue:r.rescue,jump:!!r.jump,sail:r.gliding,target:c.surface(r.s+Math.max(12,r.speed*.48),0),edge:c.at(r.s).edgeOpen,progress:r.progress};});if(s.state==='results')break;air ||= s.jump||s.sail;
   if(id==='sunforge-canyon'&&!fallDone&&s.edge&&s.progress>100){if(dir)await page.keyboard.up(dir>0?'ArrowRight':'ArrowLeft');dir=1;await page.keyboard.down('ArrowRight');const until=Date.now()+4000;while(Date.now()<until){if(await page.evaluate(()=>!!__rally.race.player.falling)){fallDone=true;await page.waitForTimeout(450);await page.screenshot({path:out+'/fall.png'});break;}await page.waitForTimeout(40);}await page.keyboard.up('ArrowRight');dir=0;}
   if(s.rescue>0){rescued=true;if(!shot){shot=true;await page.screenshot({path:out+'/rescue.png'});}}
   const desired=Math.atan2(s.target.x-s.x,-(s.target.z-s.z)),error=Math.atan2(Math.sin(desired-s.heading),Math.cos(desired-s.heading)),next=s.fall||s.rescue>0?0:error>.045?1:error<-.045?-1:0;
   if(dir!==next){if(dir)await page.keyboard.up(dir>0?'ArrowRight':'ArrowLeft');if(next)await page.keyboard.down(next>0?'ArrowRight':'ArrowLeft');dir=next;}await page.waitForTimeout(40);
  }
  await page.keyboard.up('KeyZ');if(dir)await page.keyboard.up(dir>0?'ArrowRight':'ArrowLeft');assert.equal(await page.evaluate(()=>__rally.race.state),'results',id+' completes through its route gates');assert.ok(air,id+' has air time');if(id==='sunforge-canyon'){assert.ok(fallDone,'driving off the ridge falls');assert.ok(rescued,'rescue returns the kart');}await page.screenshot({path:out+'/'+id+'-results.png'});console.log('PASS '+id+' finished, airborne traversal and results.');await page.locator('#change-courier').click();await page.keyboard.press('Enter');
 }
 await page.locator('[data-circuit="moonveil-gardens"]').click();await page.keyboard.press('Enter');await page.waitForFunction(()=>__rally.race.state==='racing');
 // Fixtures isolate power visuals; activation uses real input. The course runs above never teleport.
 for(const item of ['anchor','spark','needle','tailwind','echo','tempest','aegis','vortex','pulse']){
  await page.evaluate(item=>{const r=__rally.race.player;r.item=item;r.roulette=0;r.spin=0;r.falling=null;r.rescue=0;r.invulnerable=0;},item);await page.waitForTimeout(100);assert.ok(await page.locator('#power-symbol img').isVisible());await page.keyboard.press('Space');await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>__rally.race.player.item),null,item+' consumed');await page.screenshot({path:out+'/power-'+item+'.png'});
 }
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/games/galeheart-rally/?evidence=1');await page.waitForFunction(()=>window.__rally?.assets===8);await page.keyboard.press('Enter');await page.screenshot({path:out+'/circuits-mobile.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);console.log('PASS nine power activations, responsive circuit menu, no browser errors.');
}finally{await browser.close();}
