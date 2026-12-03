'use strict';

/** Shared browser controller. Sensors retain the calibrated device-frame protocol. */
function newPhoneToken(){const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');}
let phoneToken;try{phoneToken=localStorage.getItem('galeheart.phone-id');if(!phoneToken){phoneToken=newPhoneToken();localStorage.setItem('galeheart.phone-id',phoneToken);}}catch{phoneToken=newPhoneToken();}
const socket = io({transports:['websocket','polling']});
const $ = id => document.getElementById(id);
let gamertag='';try{gamertag=localStorage.getItem('galeheart.player-name')||'';}catch{}
let nameEditing=!gamertag,namePending=false;
$('player-name').value=gamertag;
const els = {
  gate:$('gate'), enable:$('enable'), sheet:$('sheet'), net:$('net'), rates:$('rates'),
  diag:$('diag'), diagTitle:$('diag-title'), diagBody:$('diag-body'), diagDump:$('diag-dump'),
};
let playerSlot = null;
let slotDenied=false;
let gameConnected = false;
let profile = 'waiting';
let profileUntil = 0;
let controllerAwake = false;
let controllerMode = 'gamepad';
let enabledAt = 0;
let sent = 0;
let netLabel = 'Connecting…';

const buzz = pattern => navigator.vibrate?.(pattern);
const send = command => { if (socket.connected && playerSlot !== null) socket.emit('command', command); };
const gamepad = new KartGamepad({
  onFrame: input => {
    if (!controllerAwake || profile !== 'wheel') return;
    if (controllerMode === 'gamepad') send({type:'gamepad',...input});
    else send({type:'buttons',buttons:input.buttons});
  },
  onButton: (button, pressed) => {
    // Racing preserves the existing gas, brake, drift, and item identities.
    if (profile !== 'wheel' && profile !== 'launcher') button = button === '1' ? 'B' : 'A';
    send({type:pressed ? 'button' : 'button-up',button,pressed});
    if (pressed) buzz(6);
  },
  onNavigate: direction => { if (profile === 'wheel') send({type:'navigate',direction}); },
  onAction: type => { send({type}); if (type === 'recentre') $('pad-message').textContent = 'Hold the phone level for a moment'; },
});
function setNet(message, connected = false) {
  netLabel = message;
  els.net.textContent = message;
  document.body.dataset.connection = connected ? 'connected' : 'waiting';
  updateStatus();
}
function updateStatus() {
  document.body.dataset.player=playerSlot===null?'':String(playerSlot+1);
  $('pad-player').hidden=playerSlot===null;$('pad-player').textContent=playerSlot===null?'':`P${playerSlot+1}${gamertag?' · '+gamertag:''}`;
  $('join-gate').hidden=!nameEditing||slotDenied;
  $('join-player').disabled=namePending||!socket.connected||playerSlot===null;
  $('join-slot').textContent=slotDenied?'All four player slots are full':playerSlot===null?'Connecting to the race…':`You are P${playerSlot+1}. This name stays with your phone.`;
  if(slotDenied){$('pad-status').textContent='All 4 player slots are full';return;}
  $('pad-status').textContent=profile==='launcher'?(playerSlot===0?'Connected to launcher':`P${playerSlot+1} / Connected to launcher`):playerSlot!==null?`P${playerSlot+1} / ${netLabel}`:netLabel;

}
function syncControls() {
  const motion = controllerMode === 'motion';
  $('mode-motion').setAttribute('aria-pressed', String(motion));
  $('mode-gamepad').setAttribute('aria-pressed', String(!motion));
  document.body.classList.toggle('motion-mode', motion);
  document.body.classList.toggle('gamepad-mode', !motion);
  $('pad-stick').hidden = motion;
  $('pad-motion').hidden = !motion;
  $('motion-recenter').hidden = !motion || profile !== 'wheel';
  $('control-mode-label').textContent = motion ? 'Motion steering' : 'Thumbstick';
  $('steer-caption').textContent = motion ? 'Tilt to steer' : 'Steer / choose';
  const ready = !slotDenied && !nameEditing && controllerAwake && (!motion || streaming);
  $('gamepad-surface').hidden = !ready;
  els.gate.classList.toggle('hide', ready);
  gamepad.setInputMode(controllerMode);
  gamepad.setActive(ready && socket.connected && gameConnected && playerSlot !== null);
  if (profile === 'launcher') $('pad-message').textContent = playerSlot===0?'Press A to open the race':'Waiting for P1 to open the race';
  else if (!gameConnected) $('pad-message').textContent = 'Open the game on your computer';
  updateStatus();
}
function announceMode() {
  if (profile === 'wheel') send({type:'controller-mode',mode:controllerMode});
}
function setControllerMode(mode) {
  if(slotDenied)socket.emit('register','controller',{token:phoneToken,name:gamertag});
  gamepad.clear();
  controllerMode = mode;
  $('gate-error').hidden = true;
  els.diag.hidden = true;
  els.sheet.open = false;
  announceMode();
  if (mode === 'gamepad' || streaming) {
    controllerAwake = true;
    keepAwake();
  }
  syncControls();
}
$('enable-gamepad').addEventListener('click',()=>setControllerMode('gamepad'));
$('join-form').addEventListener('submit',event=>{
  event.preventDefault();if(namePending||!socket.connected||playerSlot===null)return;
  namePending=true;$('name-error').hidden=true;updateStatus();
  socket.timeout(5000).emit('player-name',{name:$('player-name').value},(error,result)=>{
    namePending=false;
    if(error||!result?.ok){$('name-error').textContent=error?'Connection interrupted. Try again.':'Enter a name using letters or numbers.';$('name-error').hidden=false;updateStatus();return;}
    gamertag=result.name;$('player-name').value=gamertag;try{localStorage.setItem('galeheart.player-name',gamertag);}catch{}
    nameEditing=false;syncControls();
  });
});
$('edit-player-name').addEventListener('click',()=>{nameEditing=true;gamepad.clear();els.sheet.open=false;syncControls();$('player-name').focus();});
$('mode-gamepad').addEventListener('click',()=>setControllerMode('gamepad'));
$('mode-motion').addEventListener('click',()=>setControllerMode('motion'));
$('enable').addEventListener('click',async()=>{
  els.enable.disabled = true;
  $('gate-error').hidden = true;
  try {
    // Called directly from the tap: iOS requires a user gesture for permission.
    await requestSensors();
    streaming = true;
    controllerAwake = true;
    enabledAt = performance.now();
    setControllerMode('motion');
    if (profile === 'wheel') send({type:'calibrate'});
    buzz(12);
  } catch (error) {
    $('gate-error').textContent = `${error.message}. You can use Gamepad instead.`;
    $('gate-error').hidden = false;
  } finally { els.enable.disabled = false; }
});
socket.on('connect',()=>{
  playerSlot = null;slotDenied=false;
  socket.emit('register','controller',{token:phoneToken,name:gamertag});
  setNet('Waiting for your computer');
});
socket.on('slot',({slot,token,name})=>{
  if(token){phoneToken=token;try{localStorage.setItem('galeheart.phone-id',token);}catch{}}
  playerSlot = slot;slotDenied=false;$('gate-error').hidden=true;
  if(gamertag&&name){gamertag=name;$('player-name').value=name;}
  announceMode();
  syncControls();
});
socket.on('slot-replaced',()=>{playerSlot=null;gamepad.clear();setNet('Controller opened in another tab');syncControls();});
socket.on('slot-denied',()=>{playerSlot=null;slotDenied=true;setNet('All 4 player slots are full');$('gate-error').hidden=false;$('gate-error').textContent='All four slots are occupied or reserved for a reconnect. Try again shortly.';syncControls();});
socket.on('presence',({game})=>{
  gameConnected = game > 0;
  setNet(gameConnected ? 'Connected' : 'Open the game on your computer',gameConnected);
  if (!gameConnected) { profile='waiting'; gamepad.clear(); }
  syncControls();
});
socket.on('disconnect',()=>{
  playerSlot = null;
  gameConnected = false;
  profile = 'waiting';
  gamepad.clear();
  setNet('Disconnected / Reconnecting…');
  syncControls();
});
socket.on('connect_error',()=>setNet('Cannot reach your computer'));
socket.on('ping-probe',({id})=>socket.emit('pong-probe',{id}));
socket.on('feedback',message=>{
  if (message.type === 'controller-profile') {
    const next = ['launcher','wheel'].includes(message.profile) ? message.profile : 'generic';
    profileUntil = performance.now()+3000;
    if (profile !== next) {
      gamepad.clear();
      profile = next;
    }
    // A freshly loaded race can share the old profile but has a new input receiver.
    announceMode();
    syncControls();
  }
  if (message.type === 'steering-status' && profile === 'wheel') {
    updateStatus();
    const steer = Number.isFinite(message.steer) ? Math.max(-1,Math.min(1,message.steer)) : 0;
    $('pad-motion-ring').style.setProperty('--bank',`${steer*40}deg`);
    $('pad-message').textContent = message.message || (message.paused ? 'Paused / Press A to resume'
      : message.state === 'ready' ? 'Choose driver / laps / A to confirm'
        : controllerMode === 'motion' && !message.armed ? 'Hold sideways and level to calibrate'
          : controllerMode === 'motion' ? 'Tilt to steer / Y to drift' : 'Hold A to accelerate');
  }
  if (message.type === 'rumble') buzz(message.pattern || 20);
  if (message.type === 'slice') buzz(12);
  if (message.type === 'bomb') buzz([30,20,50]);
});
let wakeLock = null;
async function keepAwake() {
  if (document.hidden || !controllerAwake || wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock?.request('screen') || null;
    wakeLock?.addEventListener('release',()=>{wakeLock=null;});
  } catch { /* wake lock is optional */ }
}
document.addEventListener('visibilitychange',()=>{ if (!document.hidden) keepAwake(); });
// A hold belongs to the game, never to Safari's text selection or callout menu.
for (const name of ['contextmenu','selectstart','dragstart','gesturestart']) {
  document.addEventListener(name,event=>{if(!event.target.closest?.('input'))event.preventDefault();},{passive:false});
}
document.addEventListener('touchmove',event=>event.preventDefault(),{passive:false});
// ── Sensor plumbing ────────────────────────────────────────────────────────
let latest = null;      // newest orientation sample, flushed rate-capped
let motion = null;      // newest acceleration sample
let streaming = false;
let rawEvents = 0;      // orientation events fired, including empty ones
let sensorEvents = 0;   // events that carried usable angles
let usingGenericSensor = false;

let orientationSource = null;

function onOrientation(e) {
  rawEvents += 1;

  // Reject empty readings BEFORE latching onto a source. Some devices fire
  // 'deviceorientationabsolute' with all-null values when the magnetometer
  // hasn't calibrated; latching to that stream first would permanently lock
  // out the perfectly good 'deviceorientation' events behind it.
  if (e.alpha === null && e.beta === null && e.gamma === null) return;

  // Android fires BOTH 'deviceorientation' (alpha relative to an arbitrary
  // start heading) and 'deviceorientationabsolute' (alpha relative to true
  // north). Letting both write here interleaves two different yaw origins, and
  // the PC's frame-to-frame deltas become noise. Pick one stream and stay on
  // it — absolute if this device offers it, since it doesn't drift.
  if (e.type === 'deviceorientationabsolute') orientationSource = e.type;
  else if (orientationSource === null) orientationSource = e.type;
  if (e.type !== orientationSource) return;

  sensorEvents += 1;
  latest = {
    alpha: e.alpha || 0,
    beta: e.beta || 0,
    gamma: e.gamma || 0,
    // iOS exposes a true-north heading; useful as a drift-free yaw source.
    heading: typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : null,
  };
  flush();
}

/**
 * Send the moment the sensor speaks.
 *
 * rAF-latching added up to a full frame of pure delay before the packet even
 * left the device — the rate cap below does the same job for free.
 */
const MIN_EMIT_MS = 6;    // ~166Hz ceiling; real sensors run well under this
let lastEmit = 0;

function flush() {
  if (!streaming || !latest || controllerMode !== 'motion' || !controllerAwake || !socket.connected || document.hidden) return;
  const now = performance.now();
  if (now - lastEmit < MIN_EMIT_MS) return;
  lastEmit = now;
  socket.emit('orientation', { ...latest, motion, t: now, buttons: { ...gamepad.buttons } });
  sent += 1;
}

function onMotion(e) {
  const a = e.acceleration || e.accelerationIncludingGravity;
  const r = e.rotationRate;
  if (!a && !r) return;
  motion = {
    ax: a ? a.x || 0 : 0,
    ay: a ? a.y || 0 : 0,
    az: a ? a.z || 0 : 0,
    // The raw gyroscope. Unlike `deviceorientation` — which is the OS's fused
    // attitude estimate and carries that fusion's latency — this is a direct
    // readout of angular velocity, and it is what makes the cursor feel
    // immediate. The PC integrates it and corrects against orientation.
    rz: r ? r.alpha || 0 : 0,
    rx: r ? r.beta || 0 : 0,
    ry: r ? r.gamma || 0 : 0,
  };
  // Send on the motion event too. Gating the gyro behind orientation events
  // would throw away exactly the freshness we're here for.
  flush();
}

// ── Capability probe ───────────────────────────────────────────────────────
/**
 * Chrome gates every motion sensor behind a secure context, and it does so
 * *silently*: `addEventListener('deviceorientation')` succeeds, no error is
 * raised, and events simply never fire. On Android there is no
 * requestPermission() either, so nothing ever reports a denial. An insecure
 * origin is therefore indistinguishable from a broken phone unless you go
 * looking — hence this probe.
 */
function capabilities() {
  const hasDOE = typeof DeviceOrientationEvent !== 'undefined';
  return {
    origin: location.origin,
    secureContext: window.isSecureContext === true,
    deviceOrientationEvent: hasDOE,
    requestPermission: hasDOE && typeof DeviceOrientationEvent.requestPermission === 'function',
    absoluteOrientationSensor: typeof window.AbsoluteOrientationSensor === 'function',
    relativeOrientationSensor: typeof window.RelativeOrientationSensor === 'function',
  };
}

async function sensorPermissionStates() {
  if (!navigator.permissions) return { permissions: 'unsupported' };
  const out = {};
  for (const name of ['accelerometer', 'gyroscope', 'magnetometer']) {
    try {
      out[name] = (await navigator.permissions.query({ name })).state;
    } catch {
      out[name] = 'unqueryable';
    }
  }
  return out;
}

async function renderDiagnostics(headline, detail) {
  const caps = capabilities();
  const perms = await sensorPermissionStates();
  els.diag.hidden = false;
  els.sheet.open = true;
  els.diagTitle.textContent = headline;
  els.diagBody.textContent = detail;
  els.diagDump.textContent = JSON.stringify({ ...caps, ...perms, ua: navigator.userAgent }, null, 1);
}

// ── Generic Sensor API fallback ────────────────────────────────────────────
/**
 * When `deviceorientation` produces nothing, fall back to the Generic Sensor
 * API. Two reasons: Chrome implements it well, and unlike the legacy events it
 * reports *named* failures (SecurityError, NotAllowedError, NotReadableError)
 * instead of silence — so even when it can't work, it tells us why.
 *
 * It reports a quaternion, which the PC prefers anyway: no Euler angles, no
 * gimbal edge cases in the decode.
 */
let genericSensor = null;

const SENSOR_ERRORS = {
  SecurityError: 'Blocked by the browser. This page must be served over HTTPS — an insecure origin cannot read motion sensors.',
  NotAllowedError: 'Motion sensors are blocked for this site. Chrome → ⋮ → Settings → Site settings → Motion sensors → allow.',
  NotReadableError: 'This device reports no orientation sensor available.',
};

function startGenericSensor() {
  const Ctor = window.AbsoluteOrientationSensor || window.RelativeOrientationSensor;
  if (!Ctor) return false;

  try {
    // Ask for 120Hz; the browser clamps to what the hardware offers. Every
    // extra Hz shortens the packet interval the PC's dead reckoning covers.
    genericSensor = new Ctor({ frequency: 120, referenceFrame: 'device' });
  } catch (err) {
    renderDiagnostics('⚠️ Sensor unavailable', SENSOR_ERRORS[err.name] || err.message);
    return false;
  }

  genericSensor.addEventListener('reading', () => {
    const q = genericSensor.quaternion;
    if (!q) return;
    rawEvents += 1;
    sensorEvents += 1;
    usingGenericSensor = true;
    // [x, y, z, w], device → world (ENU), same convention as the legacy matrix.
    latest = { quat: [q[0], q[1], q[2], q[3]] };
    els.diag.hidden = true;
    flush();
  });

  genericSensor.addEventListener('error', (ev) => {
    const name = ev.error && ev.error.name;
    renderDiagnostics('⚠️ Sensor error', SENSOR_ERRORS[name] || `${name}: ${ev.error && ev.error.message}`);
  });

  try {
    genericSensor.start();
    return true;
  } catch (err) {
    renderDiagnostics('⚠️ Sensor unavailable', SENSOR_ERRORS[err.name] || err.message);
    return false;
  }
}

/** iOS 13+ requires an explicit, user-gesture-triggered permission grant. */
async function requestSensors() {
  const caps = capabilities();

  // Refuse to pretend. Without a secure context nothing below can ever fire.
  if (!caps.secureContext) {
    await renderDiagnostics(
      '⚠️ Not a secure page',
      `This page is served from ${location.origin}, which browsers treat as insecure — motion sensors are blocked outright. Restart the server with "npm start" (HTTPS) and open the https:// address instead.`,
    );
    throw new Error('needs HTTPS for sensors');
  }

  if (!caps.deviceOrientationEvent && !caps.absoluteOrientationSensor && !caps.relativeOrientationSensor) {
    await renderDiagnostics('⚠️ No orientation API', 'This browser exposes no orientation sensor API at all.');
    throw new Error('no orientation API');
  }

  if (caps.requestPermission) {
    const state = await DeviceOrientationEvent.requestPermission();
    if (state !== 'granted') throw new Error('Motion permission denied');
  }
  if (typeof DeviceMotionEvent !== 'undefined'
      && typeof DeviceMotionEvent.requestPermission === 'function') {
    try { await DeviceMotionEvent.requestPermission(); } catch { /* optional */ }
  }

  // 'deviceorientation' is relative to an arbitrary start heading on some
  // devices; the absolute variant is world-referenced where available.
  window.addEventListener('deviceorientation', onOrientation, true);
  window.addEventListener('deviceorientationabsolute', onOrientation, true);
  window.addEventListener('devicemotion', onMotion, true);

  // Watchdog: legacy events fail silently, so if nothing has fired shortly
  // after attaching, escalate to the API that actually reports its errors.
  setTimeout(() => {
    if (sensorEvents > 0 || controllerMode !== 'motion') return;
    if (!startGenericSensor()) {
      renderDiagnostics(
        '⚠️ No sensor data',
        'No orientation events fired and no fallback sensor is available. Check Chrome → Settings → Site settings → Motion sensors.',
      );
    }
  }, 1500);
}


setInterval(()=>{
  if (profileUntil && performance.now()>profileUntil && ['wheel','launcher'].includes(profile)) {
    gamepad.clear(); profile = gameConnected ? 'generic' : 'waiting'; syncControls();
  }
  const transport = socket.io.engine?.transport?.name || 'offline';
  els.rates.textContent = controllerMode === 'gamepad' ? `Touch / ${transport}` : `Motion / ${sent} samples/s / ${transport}`;
  sent=0;
},1000);
if (!window.isSecureContext) {
  els.enable.disabled = true;
  els.enable.querySelector('small').textContent = 'Motion needs the HTTPS address. Gamepad is available.';
}
syncControls();
