/** Launcher -> QR endpoint -> real phone DOM -> relay -> racing inputs.
 * Synthetic touch events, no writes to simulation state. Not a physical iPhone test. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const base=process.env.KART_URL || 'https://localhost:8443';
const out=process.env.GAMEPAD_OUTPUT || '/tmp/galeheart-controller-review';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[];
const observe=(page,label)=>page.on('pageerror',error=>{errors.push(label+': '+error.message);console.error(error.message);});
const fits=async(page,selectors,width,height)=>{
  for(const selector of selectors){const b=await page.locator(selector).boundingBox();assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,selector+' fits '+width+'x'+height);}
};
try {
  const desktop=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}});
  const game=await desktop.newPage();observe(game,'game');
  await game.goto(base+'/');
  await game.locator('#pair-qr').waitFor({state:'visible'});
  assert.ok((await game.locator('.wordmark').innerText()).includes('GALEHEART'));
  const pairing=await(await desktop.request.get(base+'/api/pairing')).json();
  assert.ok(pairing.url.endsWith('/controller')&&pairing.qr.startsWith('data:image/png'));
  assert.equal(await game.locator('canvas').count(),0,'Launcher uses the original racing preview');
  assert.equal((await(await desktop.request.get(base+'/api/games')).json()).length,1,'Only Galeheart Rally is installed');
  await game.screenshot({path:out+'/launcher.png'});
  const mobile=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const phone=await mobile.newPage();observe(phone,'phone');
  await phone.addInitScript(()=>{
    window.sensorRequests=0;
    DeviceOrientationEvent.requestPermission=async()=>{window.sensorRequests++;return 'denied';};
    DeviceMotionEvent.requestPermission=async()=>{window.sensorRequests++;return 'denied';};
  });
  await phone.goto(base+'/controller');
  await phone.locator('#player-name').fill('Alex');await phone.locator('#join-player').tap();
  await phone.locator('#enable-gamepad').tap();
  await phone.waitForFunction(()=>document.getElementById('pad-status').textContent==='Connected to launcher');
  assert.equal(await phone.evaluate(()=>sensorRequests),0);
  await game.waitForFunction(()=>document.getElementById('connection-status').textContent.includes('Phone connected'));
  // Enable only the existing read-only evidence harness on this test navigation.
  await game.locator('#launch-race').evaluate(anchor=>anchor.href+='?evidence=1');
  await phone.locator('.pad-gas').tap();
  await game.waitForURL('**/games/galeheart-rally/?evidence=1');
  await game.waitForFunction(()=>window.__rally?.assets===8,null,{timeout:60000});
  await game.waitForFunction(()=>__rally.wheel.mode==='gamepad'&&__rally.wheel.armed);
  await game.screenshot({path:out+'/couriers.png'});
  assert.equal(await phone.locator('#remote').count(),0,'No Wii remote in the controller');
  for(const model of await game.evaluate(()=>[...__rally.models.values()].map(m=>({wheels:m.wheels.length,sail:!!m.sail,clips:m.clips.map(c=>c.name),skin:(()=>{let n=0;m.root.traverse(o=>{if(o.isSkinnedMesh)n++;});return n;})()})))){
    assert.equal(model.wheels,4);assert.ok(model.sail&&model.skin&&model.clips.includes('Drive')&&model.clips.includes('Celebrate'));
  }
  await phone.screenshot({path:out+'/gamepad.png'});
  console.log('PASS: launcher pairing and phone launch without sensor permission.');
  const cdp=await mobile.newCDPSession(phone);
  const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const center=async(selector,id)=>{const b=await phone.locator(selector).boundingBox();return{id,x:b.x+b.width/2,y:b.y+b.height/2};};
  const stick=await phone.locator('#pad-stick').boundingBox();
  const right={id:0,x:stick.x+stick.width*.74,y:stick.y+stick.height/2};
  const left={...right,x:stick.x+stick.width*.26};
  const gas=await center('.pad-gas',1),drift=await center('.pad-drift',2);
  await touch('touchStart',[right]);
  await game.waitForFunction(()=>document.getElementById('chosen').textContent==='Orro');
  await touch('touchEnd',[]);
  await phone.locator('.pad-gas').tap();
  await phone.locator('.pad-gas').tap();
  await game.waitForFunction(()=>__rally.race.state==='racing',null,{timeout:30000});
  await touch('touchStart',[gas]);
  await game.waitForFunction(()=>__rally.race.player.speed>5);
  await touch('touchStart',[gas,right,drift]);
  await game.waitForFunction(()=>{const r=__rally.wheel.read(performance.now());return r.steer>.3&&r.gas&&r.drift;});
  await phone.waitForTimeout(1100);
  assert.equal(await phone.evaluate(()=>getSelection().toString()),'','Holding the controls does not select text');
  assert.ok(await game.evaluate(()=>__rally.wheel.read(performance.now()).gas));
  for(const name of ['contextmenu','selectstart','dragstart']){
    assert.equal(await phone.locator('.pad-gas span').evaluate((element,name)=>element.dispatchEvent(new Event(name,{bubbles:true,cancelable:true})),name),false,name+' is suppressed on button labels');
  }
  assert.equal(await phone.locator('.pad-gas span').evaluate(element=>getComputedStyle(element).userSelect),'none');
  await touch('touchEnd',[]);
  await game.waitForFunction(()=>{const r=__rally.wheel.read(performance.now());return r.steer===0&&!r.gas&&!r.drift;});
  await touch('touchStart',[right]);
  await game.keyboard.down('KeyZ');
  await game.waitForFunction(()=>__rally.race.player.lastInput.steer>.3,'',{timeout:10000});
  await game.keyboard.up('KeyZ');
  await touch('touchCancel',[]);
  await game.waitForFunction(()=>__rally.wheel.read(performance.now()).steer===0);
  await touch('touchStart',[gas,left]);
  await game.waitForFunction(()=>__rally.wheel.read(performance.now()).steer<-.3);
  await touch('touchCancel',[]);
  await game.waitForFunction(()=>!__rally.wheel.read(performance.now()).gas&&__rally.wheel.read(performance.now()).steer===0);
  await phone.locator('[data-pad-action="pause"]').tap();
  await game.waitForFunction(()=>__rally.paused);
  await phone.locator('.pad-gas').tap();
  await game.waitForFunction(()=>!__rally.paused);
  console.log('PASS: racing, long holds, multi-touch, no selection/context menus, release/cancel, keyboard + phone steering, pause/resume.');
  await phone.evaluate(()=>localStorage.setItem('galeheart.controller','motion'));
  await phone.reload();await phone.locator('#enable-gamepad').tap();
  assert.ok(await phone.locator('#mode-motion').isHidden());
  assert.ok(await phone.locator('#enable').isHidden());
  await game.waitForFunction(()=>__rally.wheel.mode==='gamepad'&&__rally.wheel.armed);
  assert.equal(await phone.evaluate(()=>sensorRequests),0);
  for(const size of [{width:390,height:844},{width:667,height:375},{width:1024,height:768}]){
    await phone.setViewportSize(size);await phone.waitForTimeout(250);
    await fits(phone,['#pad-stick','.pad-gas','.pad-brake','.pad-drift','.pad-item'],size.width,size.height);
    if(size.width < size.height){
      const b=await phone.locator('#pad-stick').boundingBox();
      await touch('touchStart',[{id:0,x:b.x+b.width/2,y:b.y+b.height*.75}]);
      await game.waitForFunction(()=>__rally.wheel.read(performance.now()).steer>.3);
      await touch('touchEnd',[]);
    }
  }
  const finalGas=await center('.pad-gas',1);
  await touch('touchStart',[finalGas]);
  await game.waitForFunction(()=>__rally.wheel.read(performance.now()).gas);
  await phone.close();
  await game.waitForFunction(()=>!__rally.wheel.read(performance.now()).gas&&!__rally.wheel.armed);
  const fallback=await mobile.newPage();await fallback.goto(base+'/controller');
  await fallback.locator('#enable-gamepad').tap();
  await game.waitForFunction(()=>__rally.wheel.armed);
  await fallback.locator('[data-pad-action="home"]').tap();
  await game.waitForURL(base+'/');
  await game.locator('#pair-qr').waitFor({state:'visible'});
  await fallback.waitForFunction(()=>document.getElementById('pad-status').textContent==='Connected to launcher');
  await game.setViewportSize({width:390,height:844});
  await game.screenshot({path:out+'/launcher-mobile.png',fullPage:true});
  assert.equal(await game.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await mobile.close();
  await game.setViewportSize({width:1280,height:720});
  await game.goto(base+'/games/galeheart-rally/?evidence=1');
  await game.waitForFunction(()=>window.__rally?.assets===8,null,{timeout:60000});
  await game.keyboard.press('Enter');await game.locator('[data-laps="1"]').click();await game.keyboard.press('Enter');
  await game.waitForFunction(()=>__rally.race.state==='racing');
  await game.evaluate(async()=>window.course=await import('./track.js'));
  await game.keyboard.down('KeyZ');
  let direction=0,seenBank=false,seenSail=false,bankShot=false,sailShot=false;const started=Date.now();
  while(Date.now()-started<150000){
    const state=await game.evaluate(()=>{const r=__rally.race.player;return{state:__rally.race.state,x:r.x,z:r.z,heading:r.heading,bank:r.anti,sail:r.gliding,target:course.surfaceAt(r.s+Math.max(12,r.speed*.48),0)};});
    if(state.state==='results')break;
    seenBank ||= state.bank;seenSail ||= state.sail;
    if(state.bank&&!bankShot){bankShot=true;await game.screenshot({path:out+'/wind-bank.png'});}
    if(state.sail&&!sailShot){sailShot=true;await game.screenshot({path:out+'/sail-descent.png'});}
    const target=Math.atan2(state.target.x-state.x,-(state.target.z-state.z)),error=Math.atan2(Math.sin(target-state.heading),Math.cos(target-state.heading));
    const next=error>.045?1:error<-.045?-1:0;
    if(next!==direction){if(direction)await game.keyboard.up(direction>0?'ArrowRight':'ArrowLeft');if(next)await game.keyboard.down(next>0?'ArrowRight':'ArrowLeft');direction=next;}
    await game.waitForTimeout(40);
  }
  await game.keyboard.up('KeyZ');if(direction)await game.keyboard.up(direction>0?'ArrowRight':'ArrowLeft');
  assert.equal(await game.evaluate(()=>__rally.race.state),'results');
  assert.ok(seenBank&&seenSail,'Full race traverses original banks and sail descent');
  assert.equal(await game.locator('.standing').count(),8);
  assert.equal(await game.evaluate(()=>__rally.audio.buffers),10);
  assert.ok(await game.evaluate(()=>__rally.audio.events)>5);
  await game.screenshot({path:out+'/results.png'});
  await game.locator('#again').click();await game.waitForFunction(()=>['ready','countdown'].includes(__rally.race.state));
  console.log('PASS: eight Blender couriers with skeletal animation, original music/SFX, complete original circuit, bank and sail traversal, eight-place results, and restart.');
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive layouts, disconnect release, sideways steering, and Home to the new launcher.');
  console.log('Screenshots: '+out);
} finally {await browser.close();}
