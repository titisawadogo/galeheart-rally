import { stepSourceGlide } from './glide.js';
import { contactResponse } from "./contact-response.js";
import { roadFrame } from "./visual-frame.js";
import { kartContact } from "./kart-contact.js";
import { kartWallLimits } from './kart-wall.js';
/** Galeheart Rally racing rules, adapted from MIT-licensed OpenWii. No browser or renderer dependencies. Fixed-step, seeded. */
import {
  activeSurfaceTrack, getCircuit, hazardAt,
  TRACK_LENGTH as L,
  ROAD_HALF,
  WALL_HALF,
  trackAt,
  surfaceAt,
  project,
  wrap,
  clamp,
  angle,
  BOOST_PADS,
  ITEM_ROWS,
  COIN_SPOTS,
  SECTIONS,
} from "./track.js";
export { TRACK_LENGTH } from "./track.js";
export const CHARACTERS = [
  {
    "id": "veya",
    "name": "Veya",
    "role": "Storm courier",
    "kart": "Gusthopper",
    "color": "#28a9a4",
    "accent": "#e9ad57",
    "skin": "#a56a46",
    "hair": "#d3d9d0",
    "style": 0,
    "skill": 0.96
  },
  {
    "id": "orro",
    "name": "Orro",
    "role": "Beacon mechanic",
    "kart": "Beacon Runner",
    "color": "#d87941",
    "accent": "#e8d7a0",
    "skin": "#714934",
    "hair": "#363533",
    "style": 1,
    "skill": 0.94
  },
  {
    "id": "nessa",
    "name": "Nessa",
    "role": "Garden scout",
    "kart": "Fernwing",
    "color": "#76984d",
    "accent": "#f3d685",
    "skin": "#c58c65",
    "hair": "#244738",
    "style": 2,
    "skill": 0.93
  },
  {
    "id": "cael",
    "name": "Cael",
    "role": "Cloud navigator",
    "kart": "Cloudneedle",
    "color": "#6e83b6",
    "accent": "#dbdbe7",
    "skin": "#cf9e7a",
    "hair": "#2b3449",
    "style": 3,
    "skill": 0.99
  },
  {
    "id": "lumi",
    "name": "Lumi",
    "role": "Night messenger",
    "kart": "Moonwake",
    "color": "#a977ae",
    "accent": "#e6be80",
    "skin": "#815b4d",
    "hair": "#e1c5de",
    "style": 4,
    "skill": 0.92
  },
  {
    "id": "brin",
    "name": "Brin",
    "role": "Bridge keeper",
    "kart": "Tetherback",
    "color": "#b39a64",
    "accent": "#c9ded7",
    "skin": "#ae7653",
    "hair": "#584532",
    "style": 5,
    "skill": 1.01
  },
  {
    "id": "suri",
    "name": "Suri",
    "role": "Wind archivist",
    "kart": "Paper Comet",
    "color": "#df9a92",
    "accent": "#f1ddc5",
    "skin": "#ce9b77",
    "hair": "#793e3a",
    "style": 6,
    "skill": 0.97
  },
  {
    "id": "tavi",
    "name": "Tavi",
    "role": "Rooftop explorer",
    "kart": "Copper Finch",
    "color": "#c9b44c",
    "accent": "#8bc5ca",
    "skin": "#875338",
    "hair": "#253e45",
    "style": 7,
    "skill": 0.91
  }
];
export const ITEMS = ["anchor", "spark", "needle", "tailwind", "echo", "tempest", "aegis", "vortex", "pulse"];
export const FIXED_DT = 1 / 120;
export const EVENT_TYPES = [
  "countdown",
  "go",
  "rocket",
  "burnout",
  "hop",
  "drift",
  "turbo",
  "boost",
  "coin",
  "box",
  "itemReady",
  "useItem",
  "hit",
  "wall",
  "antigrav",
  "glider",
  "land",
  "lap",
  "finalLap",
  "finish",
  "results",
  "bump",
  "contact", "fall", "rescue", "jump", "block", "shield", "pulse", "vortex",
];
export function seeded(seed = 381) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function topSpeed(coins = 0) {
  return 36 + clamp(coins, 0, 10) * 0.55;
}
export function turboTier(charge) {
  return charge >= 3.4 ? 3 : charge >= 2 ? 2 : charge >= 0.8 ? 1 : 0;
}
export function rollItem(position, rng = Math.random) {
  const rear = clamp((position - 1) / 7, 0, 1);
  const weights = [
    0.42 * (1 - rear) + 0.04,
    0.36 * (1 - rear) + 0.07,
    0.16,
    0.04 + 0.29 * rear,
    0.01 + 0.26 * rear,
    0.01 + 0.16 * rear,
    .12 + .04 * rear,
    .04 + .10 * rear,
    .09 + .09 * rear,
  ];
  let n = clamp(rng(), 0, 0.999999) * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    n -= weights[i];
    if (n < 0) return ITEMS[i];
  }
  return "tailwind";
}
function makeRacer(character, i, course, humanCount=1) {
  const L=course.length,surfaceAt=course.surface;
  const grid = i<humanCount ? 7-i : i-humanCount,
    progress = -8 - Math.floor(grid / 2) * 6 - (grid % 2) * 0.5,
    p = surfaceAt(progress, grid % 2 ? 3 : -3);
  return {
    id: i,
    course,
    character,
    skill: character.skill,
    progress,
    s: wrap(progress, L),
    x: p.x,
    z: p.z,
    y: p.y,
    heading: p.heading,
    lateral: grid % 2 ? 3 : -3,
    speed: 0,
    sideVelocity: 0,
    slipAngle: 0,
    contactCooldown: 0,
    contactAnimation: 0,
    steer: 0,
    coins: 0,
    lap: 1,
    nextCheckpoint: L / 8,
    checkpoints: 0,
    finishTime: null,
    drift: 0,
    charge: 0,
    tier: 0,
    hop: 0,
    boost: 0,
    echo: 0,
    spin: 0,
    invulnerable: 0,
    gliding: false,
    flight: 0,
    flightY: 0,
    flightV: 0,
    anti: false,
    item: null,
    roulette: 0,
    gasDownAt: null,
    lastInput: {},
    shield:0, vortex:0, falling:null, rescue:0, recovery:null, safeProgress:progress, safeHeading:p.heading, action:null, jumpCooldown:0,
    itemDelay: 3 + i * 0.37,
    wallCooldown: 0,
    bumpCooldown: 0,
  };
}
export class Race {
  constructor({ seed = 381, character = "veya", laps = 3, circuit = "lanternwind-harbor", players = null, onEvent = () => {} } = {}) {
    this.course = getCircuit(circuit);
    this.laps = laps === 1 ? 1 : 3;
    this.finishedAt = null;
    this.seed = seed;
    this.rng = seeded(seed);
    this.onEvent = onEvent;
    this.state = "ready";
    this.time = 0;
    this.raceTime = 0;
    this.accumulator = 0;
    const requested=Array.isArray(players)&&players.length?players.slice(0,4):[{slot:0,character}];
    const used=new Set(),slots=new Set(),humans=[];
    for(const p of requested){if(!Number.isInteger(p.slot)||p.slot<0||p.slot>3||slots.has(p.slot))continue;const c=CHARACTERS.find(c=>c.id===p.character&&!used.has(c.id))||CHARACTERS.find(c=>!used.has(c.id));used.add(c.id);slots.add(p.slot);humans.push({slot:p.slot,name:p.name||`Player ${p.slot+1}`,character:c});}
    if(!humans.length)humans.push({slot:0,character:CHARACTERS[0]});humans.sort((a,b)=>a.slot-b.slot);
    const order=[...humans.map(p=>p.character),...CHARACTERS.filter(c=>!humans.some(p=>p.character.id===c.id))];
    this.racers=order.map((c,i)=>makeRacer(c,i,this.course,humans.length));
    this.players=humans.map((p,i)=>{const r=this.racers[i];r.humanSlot=p.slot;r.gamertag=p.name||`Player ${p.slot+1}`;r.connected=true;return r;});
    this.player=this.players[0];this.previewSlot=this.player.humanSlot;
    this.pendingItems=new Map();
    this.objects = [];
    this.nextId = 1;
    this.finishOrder = [];
    this.boxes = this.course.itemRows.map((p, id) => ({ ...p, id, respawn: 0 }));
    this.coins = this.course.coins.map((p, id) => ({ ...p, id, respawn: 0 }));
    this.count = 3;
    this.pendingItem = false;
  }
  emit(type, racer = this.player, extra = {}) {
    this.onEvent({ type, racer: racer.id, time: this.time, slot:racer.humanSlot??null, ...extra });
  }
  playerFor(slot){return this.players.find(r=>r.humanSlot===slot);}
  setConnected(slot,connected){const r=this.playerFor(slot);if(r)r.connected=connected;}
  start() {
    if (this.state !== "ready") return;
    this.state = "countdown";
    this.time = 0;
    this.emit("countdown", this.player, { count: 3 });
  }
  get standings() {
    return [...this.racers].sort((a, b) =>
      a.finishTime !== null
        ? b.finishTime !== null
          ? a.finishTime - b.finishTime
          : -1
        : b.finishTime !== null
          ? 1
          : b.progress - a.progress,
    );
  }
  position(r) {
    return this.standings.indexOf(r) + 1;
  }
  update(dt, input = {}) {
    if (
      !Number.isFinite(dt) ||
      dt <= 0 ||
      this.state === "ready"
    )
      return;
    // A long background stall pauses instead of running a race without the driver.
    this.accumulator += Math.min(dt, 0.25);
    const frames=Array.isArray(input)?input:[input];
    frames.forEach((f,slot)=>{if(f?.item)this.pendingItems.set(slot,true);});
    while(this.accumulator+1e-10>=FIXED_DT){
      const stepInputs=Array.from({length:4},(_,slot)=>({...frames[slot],item:!!this.pendingItems.get(slot)}));
      this.step(FIXED_DT,stepInputs);this.pendingItems.clear();this.accumulator-=FIXED_DT;
    }
  }
  step(dt, input) {
    const frames=Array.isArray(input)?input:[input];
    this.time+=dt;
    if(this.state==='countdown'){
      for(const r of this.players){const f=frames[r.humanSlot]||{};if(f.gas&&!r.lastInput.gas)r.gasDownAt=this.time;if(!f.gas)r.gasDownAt=null;r.lastInput={...f};}
      const n=Math.max(0,3-Math.floor(this.time));if(n!==this.count){this.count=n;if(n)this.emit('countdown',this.player,{count:n});}
      if(this.time+1e-9<3)return;
      this.state='racing';this.count=0;this.emit('go');
      for(const r of this.players){const held=r.gasDownAt===null?0:3-r.gasDownAt;if(held>=.7&&held<=1.5){r.boost=1.8;r.speed=24;this.emit('rocket',r);}else if(held>1.8){r.spin=1.05;this.emit('burnout',r);}}
    }
    this.raceTime += dt;
    for (const p of [...this.boxes, ...this.coins])
      p.respawn = Math.max(0, p.respawn - dt);
    const oldProgress = new Map(this.racers.map((r) => [r.id, r.progress]));
    for (const r of this.racers) {
      const auto = r.humanSlot==null || !r.connected || r.finishTime !== null;
      this.move(r, auto ? this.cpuInput(r) : frames[r.humanSlot]||{}, dt, auto);
    }
    for(const r of this.racers)if(!r.falling&&r.rescue<=0&&!r.gliding&&!r.jump){for(const hazard of this.course.hazards){const p=hazardAt(this.course,hazard,this.time);if(p.active&&Math.abs(wrap(r.s-hazard.s+this.course.length/2,this.course.length)-this.course.length/2)<2.5&&Math.abs(r.lateral-p.lateral)<hazard.radius)this.hit(r,'wind-bell');}}
    this.collisions(dt, oldProgress);
    this.updateObjects(dt, oldProgress);
    for(const r of this.racers)if(r.vortex>0&&!r.falling&&r.rescue<=0){
      for(const k of this.racers)if(k!==r&&!k.falling&&k.rescue<=0&&Math.hypot(k.x-r.x,k.z-r.z)<12&&Math.abs(k.y-r.y)<5&&k.invulnerable<=0)this.hit(k,'vortex',r.id);
      for(const c of this.coins)if(!c.respawn&&Math.abs(wrap(c.s-r.s+this.course.length/2,this.course.length)-this.course.length/2)<16&&Math.abs(c.lateral-r.lateral)<10){c.respawn=5;r.coins=Math.min(10,r.coins+1);this.emit('coin',r);}
    }
    // Resolve same-step finishes by interpolated line crossing time, not array order.
    this.finishOrder = this.racers
      .filter((r) => r.finishTime !== null)
      .sort((a, b) => a.finishTime - b.finishTime)
      .map((r) => r.id);
    if (this.players.every(r=>r.finishTime!==null) && this.state === "racing") {
      this.state = "finishing";
      this.finishedAt = this.time;
      this.emit("finish");
    }
    if (
      this.state === "finishing" &&
      this.finishOrder.length === 8
    ) {
      this.showResults();
    }
  }
  showResults() {
    if (this.state !== "finishing") return;
    this.state = "results";
    this.emit("results");
  }
  cpuInput(r) {
    // Pure pursuit: steering derived from a point ahead in world coordinates.
    const lead = clamp(9 + Math.abs(r.speed) * 0.32, 9, 23),
      lane = Math.sin(this.raceTime * 0.19 + r.id * 2.1) * 3.5;
    const p = this.course.surface(r.s + lead, lane),
      desired = Math.atan2(p.x - r.x, -(p.z - r.z));
    const error = activeSurfaceTrack ? activeSurfaceTrack.steeringError(r, p) : angle(desired - r.heading),
      steer = clamp(error * 2.8, -1, 1);
    r.itemDelay -= FIXED_DT;
    return {
      gas: true,
      steer,
      drift: Math.abs(steer) > 0.22 && r.speed > 22 && !r.gliding,
      item: !!r.item && r.itemDelay < 0,
    };
  }
  move(r, raw, dt, auto = false) {
    if(r.falling){this.stepFall(r,dt);return;}
    if(r.rescue>0){r.rescue=Math.max(0,r.rescue-dt);r.speed=0;return;}
    if(r.action){r.action.age+=dt;if(r.action.age>2.2)r.action=null;}

    const input = {
      gas: !!raw.gas,
      brake: !!raw.brake,
      drift: !!raw.drift,
      item: !!raw.item,
      steer: Number.isFinite(raw.steer) ? clamp(raw.steer, -1, 1) : 0,
    };
    for (const k of [
      "shield",
      "vortex",
      "landing",
      "jumpCooldown",
      "hop",
      "boost",
      "echo",
      "spin",
      "invulnerable",
      "wallCooldown",
      "bumpCooldown",
      "contactCooldown",
      "contactAnimation",
    ])
      r[k] = Math.max(0, (r[k] || 0) - dt);
    r.sideVelocity=(r.sideVelocity||0)*Math.exp(-dt*2.5);
    if(r.itemUse) r.itemUse.age += dt;
    if (r.roulette > 0) {
      r.roulette -= dt;
      if (r.roulette <= 0) {
        r.item = rollItem(this.position(r), this.rng);
        this.emit("itemReady", r, { item: r.item });
      }
    }
    if (input.item && !r.lastInput.item) this.useItem(r);
    const spinning = r.spin > 0;
    const steer = spinning ? 0 : input.steer;
    r.steer += (steer - r.steer) * (1 - Math.exp(-dt * 20));
    if (
      input.drift &&
      !r.lastInput.drift &&
      r.speed > 8 &&
      !r.gliding &&
      !spinning
    ) {
      r.hop = 0.36;
      this.emit("hop", r);
    }
    if (
      input.drift &&
      !r.drift &&
      Math.abs(steer) > 0.14 &&
      r.speed > 12 &&
      !r.gliding &&
      !spinning
    ) {
      r.drift = Math.sign(steer);
      r.charge = 0;
    }
    if (r.drift && (!input.drift || r.speed < 8 || spinning || r.gliding)) {
      const tier = turboTier(r.charge);
      if (tier && !spinning) {
        r.boost = Math.max(r.boost, [0, 0.65, 1.35, 2.15][tier]);
        this.emit("turbo", r, { tier });
      }
      r.drift = 0;
      r.charge = 0;
      r.tier = 0;
    }
    if (r.drift) {
      r.charge += dt * (0.7 + 0.7 * Math.abs(steer));
      const tier = turboTier(r.charge);
      if (tier > r.tier) {
        r.tier = tier;
        this.emit("drift", r, { tier });
      }
    }
    const offroad = !r.gliding && !r.jump && (activeSurfaceTrack ? !activeSurfaceTrack.onRoad(r.s,r.lateral,r) : Math.abs(r.lateral)>this.course.roadHalf+.2);
    let max = topSpeed(r.coins);
    if (auto) {
      const gap = this.players.reduce((sum,p)=>sum+p.progress,0)/this.players.length-r.progress;
      max *= r.skill * clamp(1 + gap / 1400, 0.93, 1.09);
    }
    if (r.boost > 0) max = 55;
    if (r.echo > 0) max = 53;
    // A boost expiring over the lip must not cut airborne momentum.
    if (r.jump) max = Math.max(max, r.jump.speed);
    if (offroad && r.boost <= 0 && r.echo <= 0) max *= 0.43;
    if (spinning) r.speed *= Math.exp(-5 * dt);
    else if (input.brake) {
      r.speed = Math.max(-10, r.speed - 28 * dt);
    } else if (input.gas) {
      // Preserve momentum when a boost expires or the surface gets slower.
      // The bounded deceleration below brings overspeed back to the new cap.
      if (r.speed < max)
        r.speed = Math.min(max, r.speed + (r.boost > 0 || r.echo > 0 ? 35 : 15) * dt);
    } else {
      r.speed = Math.sign(r.speed) * Math.max(0, Math.abs(r.speed) - 5.5 * dt);
    }
    if (r.speed > max) r.speed = Math.max(max, r.speed - 36 * dt);
    // The nose follows the steering wheel. During a slide the rear tires recover
    // grip gradually, so the direction of travel can lag behind the chassis.
    const pace = clamp(Math.abs(r.speed) / 40, 0, 1);
    const grounded = !r.gliding && !r.jump;
    const steerLock = r.drift ? r.drift * .52 + r.steer * .82 : r.steer;
    const yawRate = r.drift ? 1.74 : 1.98 - .49 * pace;
    const turnAngle = steerLock * yawRate * clamp(r.speed / 16, -.55, 1) * dt
      * (grounded ? 1 : .52);
    const slipTarget = grounded && r.drift && !spinning
      ? r.drift * (.20 + .23 * pace + .10 * r.steer * r.drift)
      : 0;
    const grip = slipTarget ? 4.5 : offroad ? 5.5 : 10;
    r.slipAngle += (slipTarget - r.slipAngle) * -Math.expm1(-grip * dt);
    if (!grounded || spinning || Math.abs(r.slipAngle)<.0001) r.slipAngle=0;
    const travelSpeed = Math.cos(r.slipAngle) * r.speed;
    const lateralSpeed = r.sideVelocity - Math.sin(r.slipAngle) * r.speed;
    const previousS = r.s,
      previousProgress = r.progress;
    let near;
    if (activeSurfaceTrack && !r.gliding && !r.jump) {
      near = activeSurfaceTrack.advance(r, turnAngle, travelSpeed * dt, lateralSpeed * dt);
      r.x = near.x; r.y = near.y; r.z = near.z;
      r.heading = near.heading;
      r.surfaceForward = near.surfaceForward;
      r.surfaceNormal = near.surfaceNormal;
      r.verticalSpeedRatio = near.verticalSpeedRatio;
    } else {
      r.heading = angle(r.heading + turnAngle);
      r.x += (Math.sin(r.heading) * travelSpeed + (grounded ? Math.cos(r.heading)*lateralSpeed : 0)) * dt;
      r.z += (-Math.cos(r.heading) * travelSpeed + (grounded ? Math.sin(r.heading)*lateralSpeed : 0)) * dt;
      near = this.course.project(r.x, r.z, r.s);
    }
    r.s = near.s;
    r.lateral = near.lateral;
    const route=this.course.at(r.s);
    if(!r.gliding&&!r.jump&&route.edgeOpen&&Math.abs(r.lateral)>this.course.roadHalf+.65){this.startFall(r);return;}
    if(!r.gliding&&!r.jump&&Math.abs(r.lateral)<this.course.roadHalf-1.5&&r.speed>0){r.safeProgress=r.progress;r.safeHeading=route.heading;}

    const walls=activeSurfaceTrack?.hasRoadMesh&&!r.gliding
      ?kartWallLimits(activeSurfaceTrack,r,this.time)
      :activeSurfaceTrack?activeSurfaceTrack.wallBounds(r.s,r.lateral):{min:-this.course.wallHalf,max:this.course.wallHalf};
    if (!r.jump && !route.edgeOpen && (r.lateral<walls.min||r.lateral>walls.max)) {
      const side=r.lateral<walls.min?-1:1,edge=clamp(r.lateral,walls.min,walls.max),p = activeSurfaceTrack&&!r.gliding?activeSurfaceTrack.constrainLateral(r,edge):this.course.surface(r.s,edge);
      r.x = p.x;
      r.z = p.z;
      if(activeSurfaceTrack&&!r.gliding){r.y=p.y;r.surfaceNormal=p.normal;}
      r.lateral = edge;
      // Wall glancing is a slide, never a forced 180-degree bounce.
      const path = this.course.at(r.s), tangent = path.heading,
        error = activeSurfaceTrack && !r.gliding
          ? -activeSurfaceTrack.steeringError(r, {x:r.x+path.forward.x,y:r.y+path.forward.y,z:r.z+path.forward.z})
          : angle(r.heading - tangent);
      if (Math.sign(error) === side && Math.abs(error)>.01) {
        if(activeSurfaceTrack&&!r.gliding)Object.assign(r,activeSurfaceTrack.turn(r,-error*.4));
        else r.heading=angle(tangent+error*.6);
        if (r.wallCooldown <= 0) {
          const incidence = Math.abs(Math.sin(error-r.slipAngle));
          r.speed *= 1 - .36 * incidence;
        }
        r.speed *= Math.exp(-.7 * dt);
        r.slipAngle *= Math.exp(-12 * dt);
      }
      if (r.wallCooldown <= 0) {
        this.emit("wall", r);
        r.wallCooldown = 0.5;
      }
    }
    let advance = wrap(r.s - previousS + this.course.length / 2, this.course.length) - this.course.length / 2;
    advance = clamp(
      advance,
      -Math.abs(r.speed) * dt * 2 - 1,
      Math.abs(r.speed) * dt * 2 + 1,
    );
    r.progress += advance;
    // Sequential eighth-lap gates prevent line oscillation, reversal or a crossing
    // between overlaid roads from awarding a lap. No teleport API in normal play.
    while (
      r.finishTime === null &&
      r.progress >= r.nextCheckpoint &&
      previousProgress < r.nextCheckpoint
    ) {
      r.checkpoints++;
      r.nextCheckpoint += this.course.length / 8;
      if (r.checkpoints % 8 === 0) {
        if (r.checkpoints === this.laps * 8 && r.finishTime === null) {
          const f = clamp(
            (this.laps * this.course.length - previousProgress) /
              Math.max(1e-9, r.progress - previousProgress),
            0,
            1,
          );
          r.finishTime = this.raceTime - dt + f * dt;
          if(r.humanSlot!=null)this.emit("playerFinish",r);
        } else if (r.checkpoints < this.laps * 8) {
          r.lap = r.checkpoints / 8 + 1;
          this.emit(r.lap === this.laps ? "finalLap" : "lap", r);
        }
      }
    }
    const p = this.course.at(r.s),
      wasAnti = r.anti;
    r.anti = p.anti && !r.gliding;
    if (r.anti && !wasAnti) this.emit("antigrav", r);
    if (
      !r.gliding &&
      previousS < this.course.sections.glideStart &&
      r.s >= this.course.sections.glideStart &&
      advance > 0 &&
      r.speed > 0
    ) {
      r.speed = Math.max(r.speed, 26);
      r.boost = Math.max(r.boost, 0.5);
      r.gliding = true;
      r.surfaceForward = null;
      r.surfaceNormal = null;
      r.flight = 0;
      r.flightY = this.course.surface(this.course.sections.glideStart, r.lateral).y + 1;
      r.flightV = activeSurfaceTrack ? Math.min(6, (r.verticalSpeedRatio || 0) * r.speed + 6) : 6;
      r.anti = false;
      this.emit("glider", r);
    }
    if (r.gliding) {
      r.flight += dt;
      if (activeSurfaceTrack) {
        const flight = stepSourceGlide(r.flightY, r.flightV, r.speed, dt);
        r.flightY = flight.height;
        r.flightV = flight.velocity;
      } else {
        r.flightV -= 9 * dt;
        r.flightY += r.flightV * dt;
      }
      r.y = r.flightY;
      const beyond = r.s >= this.course.sections.glideEnd || r.s < this.course.sections.antiStart, ground=activeSurfaceTrack?this.course.surface(r.s,r.lateral):p;
      if ((beyond && r.flightY <= ground.y + 1) || r.flight > (activeSurfaceTrack ? 10 : 6)) {
        r.gliding = false;
        r.surfaceForward = null;
        r.y = ground.y;
        if(activeSurfaceTrack){const support=activeSurfaceTrack.support(r,ground.normal)||ground;r.x=support.x;r.y=support.y;r.z=support.z;r.surfaceNormal=support.normal;}
        r.boost = Math.max(r.boost, 0.3);
        this.emit("land", r);
      }
    } else if(!activeSurfaceTrack) r.y = this.course.surface(r.s, r.lateral).y;
    if(!r.jump&&!r.gliding&&r.jumpCooldown<=0&&r.speed>16){
      for(const ramp of this.course.ramps)if(Math.abs(wrap(r.s-ramp.s+this.course.length/2,this.course.length)-this.course.length/2)<ramp.length/2){r.jump={age:0,velocity:ramp.impulse,height:r.y,speed:r.speed};r.jumpCooldown=1.4;r.action={type:'jump',age:0};this.emit('jump',r);break;}
    }
    if(r.jump){
      const j=r.jump;j.age+=dt;j.velocity-=18*dt;j.height+=j.velocity*dt;r.y=j.height;
      const ground=activeSurfaceTrack?.support(r,{x:0,y:1,z:0})||this.course.surface(r.s,r.lateral);
      if(j.velocity<0 && r.y<=ground.y){
        r.y=ground.y;r.surfaceNormal=ground.normal;r.surfaceForward=null;r.jump=null;r.jumpCooldown=.35;
        r.landing=.32;r.action={type:'land',age:0};r.boost=Math.max(r.boost,.55);this.emit('land',r);
      }
    }
    if(activeSurfaceTrack&&!r.gliding&&!r.jump&&activeSurfaceTrack.onBoost(r.s,r.lateral,r)){
      if(r.boost<.2)this.emit('boost',r);
      r.boost=Math.max(r.boost,.65);
    }
    for (const pad of this.course.boostPads)
      if (
        Math.abs(wrap(r.s - pad.s + this.course.length / 2, this.course.length) - this.course.length / 2) < pad.length / 2 &&
        Math.abs(r.lateral - pad.lateral) < pad.width / 2 &&
        !r.gliding && !r.jump
      ) {
        if (r.boost < 0.2) this.emit("boost", r);
        r.boost = Math.max(r.boost, 0.65);
      }
    if (r.finishTime === null && !spinning) {
      for (const c of this.coins)
        if (!c.respawn && this.touches(r, c, 2.1)) {
          r.coins = Math.min(10, r.coins + 1);
          c.respawn = 5;
          this.emit("coin", r);
        }
      for (const b of this.boxes)
        if (
          !b.respawn &&
          !r.item &&
          r.roulette <= 0 &&
          this.touches(r, b, 2.5)
        ) {
          b.respawn = 1;
          r.roulette = 1.25;
          this.emit("box", r, {box: this.boxes.indexOf(b)});
        }
    }
    r.lastInput = input;
  }
  startFall(r){
    r.slipAngle=0;r.sideVelocity=0;
    r.falling={age:0,velocity:1,speed:Math.min(20,Math.abs(r.speed)),heading:r.heading};r.gliding=false;r.jump=null;r.boost=0;r.drift=0;r.charge=0;r.tier=0;r.spin=0;r.action={type:'fall',age:0};r.coins=Math.max(0,r.coins-2);this.emit('fall',r);
  }
  stepFall(r,dt){
    const f=r.falling;f.age+=dt;f.velocity-=22*dt;r.x+=Math.sin(f.heading)*f.speed*dt;r.z-=Math.cos(f.heading)*f.speed*dt;r.y+=f.velocity*dt;r.speed*=Math.exp(-dt*2);
    if(f.age>=1.3){const progress=Math.min(r.safeProgress,r.progress),p=this.course.surface(progress,0);r.recovery={x:r.x,y:r.y,z:r.z};r.progress=progress;r.s=wrap(progress,this.course.length);r.x=p.x;r.y=p.y;r.z=p.z;r.heading=p.heading;r.lateral=0;r.speed=0;r.steer=0;r.rescue=.9;r.invulnerable=2.5;r.falling=null;r.action={type:'rescue',age:0};r.lastInput={};this.emit('rescue',r);}
  }
  touches(r, p, radius) {
    return (
      Math.abs(wrap(r.s - p.s + this.course.length / 2, this.course.length) - this.course.length / 2) < radius &&
      Math.abs(r.lateral - p.lateral) < radius
    );
  }
  useItem(r = this.player) {
    if (!r.item || r.roulette > 0 || r.finishTime !== null || r.spin > 0 || r.falling || r.rescue>0)
      return false;
    const type = r.item;
    r.item = null;
    r.itemUse = {type,age:0};
    r.action={type:'throw',age:0};
    r.itemDelay = 2 + this.rng() * 3;
    this.emit("useItem", r, { item: type, projectile: ["spark","needle","tempest"].includes(type) ? this.nextId : null });
    if(type==='aegis'){r.shield=8;this.emit('shield',r);}
    else if(type==='vortex'){r.vortex=3.2;r.boost=Math.max(r.boost,1.1);this.emit('vortex',r);}
    else if(type==='pulse'){
      for(const k of this.racers)if(k!==r&&Math.hypot(k.x-r.x,k.z-r.z)<18&&Math.abs(k.y-r.y)<6)this.hit(k,'pulse',r.id);
      this.objects=this.objects.filter(o=>Math.abs(wrap(o.s-r.s+this.course.length/2,this.course.length)-this.course.length/2)>20);
      this.emit('pulse',r);
    }
    else if (type === "tailwind") r.boost = Math.max(r.boost, 2.3);
    else if (type === "echo") {
      r.echo = 7;
      r.spin = 0;
    } else {
      const ordered = this.standings.filter(
        (k) => k.id !== r.id && k.finishTime === null,
      );
      const target =
        type === "tempest"
          ? ordered[0]
          : ordered.filter((k) => k.progress > r.progress).at(-1);
      const direction = type === "anchor" ? -1 : 1;
      this.objects.push({
        id: this.nextId++,
        type,
        owner: r.id,
        launch:{x:r.x,y:r.y+1.5,z:r.z},
        s: wrap(r.s + direction * 3.5, this.course.length),
        lateral: r.lateral,
        speed:
          type === "anchor"
            ? 0
            : type === "tempest"
              ? 77
              : type === "needle"
                ? 62
                : 58,
        age: 0,
        life: type === "anchor" ? 40 : 12,
        target: target?.id,
        lateralVelocity:
          type === "spark"
            ? Math.sin(angle(r.heading - this.course.at(r.s).heading)) * 30
            : 0,
      });
    }
    return true;
  }
  hit(r, cause = "shell", attacker = null) {
    if (r.echo > 0 || r.invulnerable > 0 || r.finishTime !== null || r.falling || r.rescue>0) return false;
    if(r.shield>0){r.shield=0;r.invulnerable=.35;r.action={type:'block',age:0};this.emit('block',r);return false;}
    r.action={type:'hit',age:0};
    r.spin = cause === "tempest" ? 1.65 : 1.1;
    r.invulnerable = 2.3;
    r.speed *= 0.35;
    r.coins = Math.max(0, r.coins - 3);
    r.drift = 0;
    r.charge = 0;
    r.tier = 0;
    r.boost = 0;
    this.emit("hit", r, { cause, attacker });
    return true;
  }
  collisions(dt) {
    const touched = new Set();
    // Several passes resolve a pack together: a later pair must not leave an
    // earlier pair interpenetrating. Steering angles and throttle stay intact.
    for (let pass = 0; pass < 6; pass++) {
      let contacts = 0;
      for (let i = 0; i < this.racers.length; i++)
        for (let j = i + 1; j < this.racers.length; j++) {
          const a = this.racers[i],
            b = this.racers[j];
          if (a.finishTime !== null || b.finishTime !== null || a.falling || b.falling || a.rescue>0 || b.rescue>0) continue;
          const contact = kartContact(a, b, this.time);
          if (!contact) continue;
          contacts++;
          for (const [r, sign] of [
            [a, -1],
            [b, 1],
          ]) {
            r.x += sign * contact.x * 0.5;
            r.z += sign * contact.z * 0.5;
            if (activeSurfaceTrack && !r.gliding) r.y += sign * (contact.y || 0) * .5;
            const near = activeSurfaceTrack && !r.gliding ? activeSurfaceTrack.project(r, r.s) : this.course.project(r.x, r.z, r.s);
            const walls=activeSurfaceTrack?.hasRoadMesh&&!r.gliding
              ?kartWallLimits(activeSurfaceTrack,{...r,s:near.s,lateral:near.lateral},this.time)
              :activeSurfaceTrack?activeSurfaceTrack.wallBounds(near.s,near.lateral):{min:-this.course.wallHalf,max:this.course.wallHalf};
            const lateral = clamp(near.lateral,walls.min,walls.max);
            let p = this.course.surface(near.s, lateral);
            if(activeSurfaceTrack&&!r.gliding)p=activeSurfaceTrack.constrainLateral({...r,s:near.s,lateral:near.lateral},lateral);
            if (activeSurfaceTrack || lateral !== near.lateral) {
              r.x = p.x;
              r.z = p.z;
            }
            r.lateral = lateral;
            if (!r.gliding){r.y=p.y;if(activeSurfaceTrack)r.surfaceNormal=p.normal;}
            // Keep s/progress together: the next movement projection accounts
            // for this physical displacement when advancing checkpoint gates.
          }
          const pair = i * this.racers.length + j;
          if (touched.has(pair)) continue;
          touched.add(pair);
          if(!a.gliding&&!b.gliding){
            const frame=r=>roadFrame(r.s,r.lateral,r.heading,r.surfaceForward,r.surfaceNormal,r.course);
            const impact=contactResponse(a,b,frame(a),frame(b),contact);
            if(impact>1.5)for(const r of [a,b])if(r.contactCooldown<=0){
              r.contactAnimation=.42;r.contactCooldown=.3;
              this.emit("contact",r,{impact,other:r===a?b.id:a.id});
            }
          }
          if (a.echo > 0) this.hit(b, "echo", a.id);
          if (b.echo > 0) this.hit(a, "echo", b.id);
          if (a.anti && b.anti && a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
            a.boost = Math.max(a.boost, 0.65);
            b.boost = Math.max(b.boost, 0.65);
            a.bumpCooldown = b.bumpCooldown = 1;
            this.emit("bump", a);
            this.emit("bump", b);
          }
        }
      if (!contacts) break;
    }
  }
  updateObjects(dt, oldProgress) {
    for (const o of this.objects) {
      o.age += dt;
      o.life -= dt;
      const oldS = o.s;
      const target = this.racers.find(
        (r) => r.id === o.target && r.finishTime === null,
      );
      if(o.type==='tempest' && o.attack!=null){
        if(!target){o.life=0;continue;}
        // The bell keeps pace along the road but commits to the marked lane.
        o.attack+=dt;o.s=target.s;
        if(o.attack>=.85){
          const strike=this.course.surface(o.s,o.lateral);
          for(const k of this.racers){
            if(Math.hypot(k.x-strike.x,k.z-strike.z)<5.5 && Math.abs(k.y-strike.y)<5)
              this.hit(k,'tempest',o.owner);
          }
          o.life=0;
        }
        continue;
      }
      if (target?.echo > 0 && ["needle", "tempest"].includes(o.type)) {
        o.target = null;
        o.speed *= .98;
        o.life = Math.min(o.life, .65);
      }
      if (target && target.echo <= 0 && ["needle", "tempest"].includes(o.type)) {
        o.lateral += (target.lateral - o.lateral) * (1 - Math.exp(-dt * 7));
      }
      o.s = wrap(o.s + o.speed * dt, this.course.length);
      o.lateral += o.lateralVelocity * dt;
      const walls=activeSurfaceTrack?activeSurfaceTrack.wallBounds(o.s,o.lateral):{min:-this.course.wallHalf,max:this.course.wallHalf};
      if (o.lateral<walls.min+1||o.lateral>walls.max-1) {
        o.lateral = clamp(o.lateral,walls.min+1,walls.max-1);
        o.lateralVelocity *= -1;
      }
      for (const r of this.racers) {
        if ((r.id === o.owner && o.age < 0.75) || r.finishTime !== null || r.falling || r.rescue>0)
          continue;
        if (o.type === "tempest" && r.id !== o.target) continue;
        // Swept relative segment, independently tested with coarse/high-speed hits.
        const a =
          wrap(oldS - wrap(oldProgress.get(r.id), this.course.length) + this.course.length / 2, this.course.length) - this.course.length / 2;
        const b = a + o.speed * dt - (r.progress - oldProgress.get(r.id));
        const along = Math.min(Math.abs(a), Math.abs(b)) < 2 || a * b <= 0;
        if (
          along &&
          Math.abs(o.lateral - r.lateral) < 2.3 &&
          ((!r.gliding && !r.jump) || o.type === "tempest")
        ) {
          if (o.type === "tempest") {o.attack=0;o.s=r.s;o.lateral=r.lateral;}
          else {this.hit(r,o.type,o.owner);o.life=0;}
          break;
        }
      }
    }
    this.objects = this.objects.filter((o) => o.life > 0);
  }
}
export function ordinal(n) {
  return `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
}
export function formatTime(s) {
  return Number.isFinite(s)
    ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`
    : "—";
}
