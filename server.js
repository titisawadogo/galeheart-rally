'use strict';

/**
 * Galeheart Rally — LAN relay server.
 *
 * Serves the clients and pipes messages between them:
 *   /                     → game launcher
 *   /controller           → phone controller (the "remote", shared by all games)
 *   /games/<slug>/        → a game's PC client
 *
 * The server holds no game state. It is a dumb, low-latency switchboard so the
 * phone's orientation stream reaches the PC with as few hops as possible.
 */

const { execFile } = require('child_process');
const express = require('express');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const { ensureCert, localAddresses } = require('./scripts/gen-cert');

const PORT = Number(process.env.PORT) || 8443;
const FORCE_HTTP = process.env.HTTP === '1';
const GAMES_DIR = path.join(__dirname, 'games');

const app = express();
// no-cache (NOT no-store): browsers must revalidate every file against its
// ETag on each load, so a plain reload after a git pull always runs current
// code — while unchanged files still come back as cheap 304s. Heuristic
// freshness on module scripts otherwise happily serves a stale game.js.
const NO_CACHE = { setHeaders: (res) => res.set('Cache-Control', 'no-cache') };
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], ...NO_CACHE }));
app.use('/games', express.static(GAMES_DIR, { extensions: ['html'], ...NO_CACHE }));
// Retired game bookmarks lead to the single current racing game.
app.get(/^\/games\/[^/]+\/?$/, (_req, res) => res.redirect('/games/galeheart-rally/'));

// The shared motion engine, imported directly by games as ES modules.
app.use('/core', express.static(path.join(__dirname, 'core'), NO_CACHE));
// Three.js straight from node_modules — no build step, no bundler.
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build')));
app.use('/vendor/three-examples', express.static(path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm')));
app.use('/assets', express.static(path.join(__dirname, 'assets'), NO_CACHE));
// Optional audio overrides. Gitignored: nothing copyrighted ships by default.
app.use('/audio', express.static(path.join(__dirname, 'audio'), { fallthrough: true }));

/**
 * Discover games from disk rather than a hardcoded list: a game is any folder
 * under games/ with an index.html. Dropping in a new folder is the whole
 * install step.
 *
 * game.json may set `hidden: true` to keep a game off the menu (still
 * reachable by URL) and `order` (lower first) to pin its menu position;
 * unordered games follow alphabetically.
 */
function listGames() {
  let entries;
  try {
    entries = fs.readdirSync(GAMES_DIR, { withFileTypes: true });
  } catch {
    return [];
  }

  return entries
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(GAMES_DIR, e.name, 'index.html')))
    .map((e) => {
      const meta = { title: e.name, tagline: '', emoji: '🎮' };
      try {
        Object.assign(meta, JSON.parse(fs.readFileSync(path.join(GAMES_DIR, e.name, 'game.json'), 'utf8')));
      } catch { /* game.json is optional */ }
      return { slug: e.name, url: `/games/${e.name}/`, ...meta };
    })
    .filter((g) => !g.hidden)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title));
}

app.get('/api/games', (_req, res) => res.json(listGames()));

/**
 * A fresh id per server run. Clients tie their saved calibration to it, so
 * calibration happens once when you `npm start` and is then inherited by every
 * page for the life of that run — restart the server and you calibrate again.
 */
const BOOT_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
app.get('/api/session', (_req, res) => res.json({ bootId: BOOT_ID }));

const tls = FORCE_HTTP ? null : ensureCert();
const server = tls ? https.createServer(tls, app) : http.createServer(app);
const scheme = tls ? 'https' : 'http';

const lanIp = localAddresses()[0] || 'localhost';
const controllerUrl = `${scheme}://${lanIp}:${PORT}/controller`;

// The PC client fetches this to render a scannable join code.
app.get('/api/pairing', async (_req, res) => {
  try {
    const qr = await QRCode.toDataURL(controllerUrl, {
      margin: 1,
      width: 320,
      color: { dark: '#0b0e14', light: '#ffffff' },
    });
    res.json({ url: controllerUrl, qr });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const io = new Server(server, {
  // Orientation samples are tiny and constant; skip the polling handshake.
  transports: ['websocket', 'polling'],
  pingInterval: 10000,
  pingTimeout: 5000,
  cors: { origin: '*' },
});

/** socket.id → 'game' | 'controller' */
const roles = new Map();
let activeGame = null;

function countOf(role) {
  let n = 0;
  for (const r of roles.values()) if (r === role) n += 1;
  return n;
}

// Four phone identities are retained briefly after disconnecting.
const {SlotRegistry}=require('./core/slot-registry.cjs');
const MAX_PLAYERS=4,registry=new SlotRegistry();
const slotOf=id=>registry.slotOf(id);
const slotExpiry=setInterval(()=>{if(registry.expire())broadcastPresence();},1000);slotExpiry.unref();

function broadcastPresence() {
  io.emit('presence', {
    game: countOf('game'),
    controller: countOf('controller'),
    slots: registry.presence(),
  });
}

io.on('connection', (socket) => {
  socket.on('register', (role, metadata={}) => {
    if (role !== 'game' && role !== 'controller') return;
    if (roles.has(socket.id)) return;
    if(role==='controller'){
      const assigned=registry.claim(metadata?.token,socket.id,Date.now(),metadata?.name);
      if(!assigned){socket.emit('slot-denied',{reason:'all player slots full',max:MAX_PLAYERS});return;}
      if(assigned.replaced){const old=io.sockets.sockets.get(assigned.replaced);if(old){old.emit('slot-replaced');old.disconnect(true);}}
      socket.emit('slot',{slot:assigned.slot,id:assigned.id,token:assigned.token,name:assigned.name});
    }
    roles.set(socket.id, role);
    if (role === 'game') activeGame = socket.id;
    socket.join(role);

    if (role === 'controller') {
      const slot=slotOf(socket.id);
      console.log(`[io] controller connected as player ${slot + 1} (${socket.id})`);
    } else {
      console.log(`[io] game connected (${socket.id})`);
    }
    broadcastPresence();
  });

  socket.on('player-name',(data,reply)=>{
    const renamed=roles.get(socket.id)==='controller'&&registry.rename(socket.id,data?.name);
    if(typeof reply==='function')reply(renamed?{ok:true,...renamed}:{ok:false});
    if(renamed)broadcastPresence();
  });

  // Latency probe. Echoed straight back so the game can measure a true round
  // trip — a one-way timestamp would need synchronised clocks across devices.
  socket.on('ping-probe', (data) => socket.to('controller').emit('ping-probe', data));
  socket.on('pong-probe', (data) => socket.to('game').emit('pong-probe', data));

  // Phone → PC.
  //
  // NOT volatile. Socket.IO discards volatile packets whenever the transport
  // reports itself unwritable, which on the long-polling transport is most of
  // the time — so a connection that falls back to polling (easy to trigger with
  // a self-signed cert) drops effectively the entire orientation stream while
  // ordinary emits still get through. That failure is invisible: the phone
  // connects, commands work, and the blade simply never moves. The payload is
  // ~100 bytes at 60Hz; the rate cap on the sender is the real backpressure.
  socket.on('orientation', (data) => {
    if (roles.get(socket.id) !== 'controller' || slotOf(socket.id) < 0 || !activeGame) return;
    io.to(activeGame).emit('orientation', { ...data, slot: slotOf(socket.id), playerId:registry.idAt(slotOf(socket.id)) });
  });

  socket.on('motion', (data) => {
    if (roles.get(socket.id) !== 'controller' || slotOf(socket.id) < 0 || !activeGame) return;
    io.to(activeGame).emit('motion', { ...data, slot: slotOf(socket.id), playerId:registry.idAt(slotOf(socket.id)) });
  });

  // Phone → PC control actions: calibrate, start, pause, sensitivity nudges.
  socket.on('command', (data) => {
    if (roles.get(socket.id) !== 'controller' || slotOf(socket.id) < 0 || !activeGame) return;
    io.to(activeGame).emit('command', { ...data, slot: slotOf(socket.id), playerId:registry.idAt(slotOf(socket.id)) });
  });

  // PC → phone feedback: hits (haptics), score, game state.
  //
  // A message with a `slot` goes to that one phone only — e.g. a multiplayer
  // slice should buzz the hand that swung it, not every hand in the lobby.
  // Anything without a slot broadcasts to every controller, unchanged from
  // before slots existed — every existing single-player game's feedback
  // calls omit it, so this is purely additive.
  socket.on('feedback', (data) => {
    // Only the latest game screen owns the paired controller. Old launcher
    // tabs must not alternate its profile or consume its menu buttons.
    if (socket.id !== activeGame || !data || typeof data !== 'object') return;
    if(Number.isInteger(data.slot)){
      const target=registry.socketAt(data.slot);if(target)io.to(target).emit('feedback',data);
    }else socket.to('controller').emit('feedback',data);
  });

  socket.on('disconnect', () => {
    const role = roles.get(socket.id);
    roles.delete(socket.id);
    if (activeGame === socket.id) activeGame = [...roles].filter(([,r]) => r === 'game').at(-1)?.[0] || null;
    registry.release(socket.id);
    if (role) console.log(`[io] ${role} disconnected (${socket.id})`);
    broadcastPresence();
  });
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Galeheart Rally is already running on port ${PORT}. Open https://localhost:${PORT}/, or stop the earlier server with Ctrl+C.`);
  } else console.error(error.message);
  process.exitCode = 1;
});

server.listen(PORT, '0.0.0.0', () => {
  const line = '─'.repeat(52);
  console.log(`\n${line}`);
  console.log('  ◈  Galeheart Rally — your phone is your controller');
  console.log(line);
  console.log(`  Launcher      ${scheme}://localhost:${PORT}/`);
  console.log(`  Phone remote  ${controllerUrl}`);
  const games = listGames();
  console.log(`\n  ${games.length} game${games.length === 1 ? '' : 's'}:`);
  for (const g of games) console.log(`    ${g.emoji}  ${g.title}  →  ${g.url}`);
  if (tls) {
    console.log('  Local HTTPS uses a self-signed certificate. Check the phone address above.');
  }

  // One command, whole console: npm start also opens the TV browser — its
  // own Chrome profile so the autoplay flag genuinely applies (handing the
  // URL to an already-running Chrome silently drops process flags).
  // HTTP dev mode and NO_OPEN=1 skip this.
  if (tls && process.platform === 'darwin' && !process.env.NO_OPEN) {
    execFile('open', ['-na', 'Google Chrome', '--args',
      '--user-data-dir=' + path.join(__dirname, '.browser-profile'),
      '--no-first-run', '--no-default-browser-check',
      '--autoplay-policy=no-user-gesture-required', '--new-window',
      `https://localhost:${PORT}/`]);
    console.log('\n  📺 Opening the console in Chrome (autoplay enabled)…');
    console.log('     Skip with NO_OPEN=1 npm start.');
  }
  console.log(`${line}\n`);
});
