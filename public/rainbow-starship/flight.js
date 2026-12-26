import { cannon, moveSniper, fieldHit } from './platform.js';
import { modes } from './difficulty.js';
export const finish = 600;
export const targetTime = 60;
export const gates = [
  [50,0], [95,0], [140,0], [190,-5], [240,4],
  [295,0], [345,-6], [410,4,'shield'], [465,-4],
  [510,0,'power'], [565,0]
].map(([z,x,type='standard']) => ({x,y:.6,z,type,radius:4.5}));

// The first pair gives a short aiming warm-up before the first armed patrol.
export const enemies = [
  [74,-4,14], [94,5,18], [122,1,13,68], [164,-5,16,64],
  [208,6,13,64], [256,-4,18,64], [297,0,11], [354,6,16,64],
  [405,-3,15,64], [442,-6,12], [478,5,16,64],
  [542,-7,15,64], [565,7,14,64], [586,0,19,64]
].map(([z,x,y,warning],i) => ({
  z,x,y,warning,
  entry:['left','below','above','right','below','left','above','below',
    'right','above','left','right','below','above'][i],
  immediate:[164,354,542].includes(z)
}));

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const lerp = (a,b,t) => a + (b-a)*t;

export const firstLight = {name:'First Light',gates,enemies,pace:1.25,reload:1.45,boltTime:1.05,sweep:2.4};
export const boltRange = 38;
export const flightTime = 3.4;
export const launchRange = 42;

export function launch(course=firstLight,carry=0,difficulty='Hard') {
  const rules = modes[difficulty];
  return {
    difficulty,rules,missileTime:flightTime/rules.projectile,
    boltTime:course.boltTime/rules.projectile,reload:course.reload/rules.fire,
    gates:course.gates.map(g => ({...g,radius:g.radius*rules.size})),
    finish:course.finish ?? finish,targetTime:course.targetTime ?? targetTime,
    cycle:0,warning:0,beam:false,beamCooldown:0,shards:null,
    damageTaken:0,plasma:0,queued:null,flare:0,flareWarning:0,flareIndex:0,
    course, carry, intercepted:0, missiles:[],
    x:0, z:0, bank:0, speed:course.pace*rules.speed, time:0, countdown:3,
    shields:rules.shields, protection:0, lost:false, twin:0, shot:0,
    next:0, passed:0, kills:0, notice:'', pulse:0,
    targets:course.enemies.map(enemy => ({...enemy, hp:enemy.armored ? 3 : 1, origin:enemy.x, height:enemy.y, destroyed:false, shots:0, cooldown:0})),
    bolts:[], bursts:[], ringBurst:null
  };
}

export function score(ship) {
  const rings = ship.passed*100;
  const combat = ship.kills*150;
  // Ignore floating point noise at exact whole-second boundaries.
  const pace = ship.z === ship.finish && !ship.lost
    ? clamp(Math.floor(ship.targetTime-ship.time+1e-8)*10,0,300) : 0;
  const perfect = ship.course.solar && ship.z===ship.finish && !ship.lost &&
    !ship.damageTaken && ship.passed===ship.gates.length &&
    ship.kills===ship.targets.length ? 1000 : 0;
  const base = rings+combat+pace+perfect;
  return {rings,combat,pace,perfect,base,total:Math.round(base*ship.rules.points)};
}

// The camera trails the ship by 16 units and looks level from 8.5 units above it.
// A fixed horizon keeps the weapon sight steady while the wings roll.
export function project(ship, object) {
  const scale = 320 / (object.z - ship.z + 16);
  return { x:200 + (object.x-ship.x)*scale, y:230 + (8.5-object.y)*scale, scale };
}

export function gateAt(gate,time) {
  if (!gate?.drift) return gate;
  return {...gate,x:gate.x+gate.drift*Math.sin(gate.phase+time*1.12)};
}

export function clearance(gate) {
  return gate.radius-1.7;
}

function crossGate(ship,oldX,oldZ,dt) {
  const gate = ship.gates[ship.next];
  if (!gate || ship.z < gate.z) return;
  // Each gate is consumed once. Interpolate at its plane even at full throttle.
  const fraction = (gate.z-oldZ)/(ship.z-oldZ);
  const crossing = lerp(oldX,ship.x,fraction);
  // Evaluate the moving center at the same instant as the pilot.
  const center = gateAt(gate,ship.time-dt*(1-fraction));
  ship.next++;
  ship.pulse = 1;
  ship.notice = 'MISSED';
  if (Math.abs(crossing-center.x) > clearance(gate)) return;
  if (gate.field) {
    damage(ship,1,true);
    ship.notice = 'FIELD HIT';
    return;
  }
  ship.passed++;
  // Anchor the debris to the exact crossing, independent of later steering.
  ship.ringBurst = {...project({x:crossing,z:gate.z},center),radius:gate.radius*20,age:0,type:gate.type};
  ship.notice = 'RING +100';
  if (gate.type === 'shield') {
    ship.notice = ship.shields < ship.rules.shields ? 'SHIELD RESTORED +100' : 'SHIELD FULL +100';
    ship.shields = Math.min(ship.rules.shields,ship.shields+1);
  }
  if (gate.type === 'plasma') {
    ship.plasma = 8*ship.rules.duration;
    ship.notice = 'PLASMA CANNON +100';
  }
  if (gate.type === 'power') {
    ship.twin = 8*ship.rules.duration;
    ship.notice = 'TWIN FIRE +100';
  }
}

// The renderer and the hit test use the same apparent hull size.
export function hullRadius(scale) {
  return clamp(scale*2.6,15,24.75);
}

export function visible(ship,target) {
  return !target.destroyed && target.z >= ship.z && target.z-ship.z <= (target.launcher ? 80 : 72);
}

function shoot(ship,input) {
  if (!input.fire || ship.shot > 0) return;
  ship.shot = .14;
  const plasma = ship.plasma>0;
  // Twin beams straddle the sight. Their overlapping hit areas cover center.
  ship.tracers = (ship.twin ? [-12,12] : [0]).map(offset => ({
    x:input.x+offset, y:input.y, offset, plasma
  }));
  for (const beam of ship.tracers) {
    // Give an incoming missile priority when it overlaps its launcher.
    let stopped = false;
    for (let index=0;index<ship.missiles.length;index++) {
      const missile = ship.missiles[index];
      const point = missilePoint(ship,missile);
      if (Math.hypot(beam.x-point.x,beam.y-point.y)>point.radius+(plasma?10:0)) continue;
      ship.missiles.splice(index--,1);
      ship.intercepted++;
      ship.bursts.push({...point,life:.45,intercept:true});
      if (!plasma) { stopped = true; break; }
    }
    if (stopped) continue;
    const gate = ship.gates[ship.next];
    if (gate?.field && gate.z-ship.z<=100 &&
        fieldHit(ship,gate,project(ship,gate),beam) && !plasma) continue;
    for (const target of ship.targets) {
      if (!visible(ship,target)) continue;
      const point = project(ship,target);
      const distance = Math.hypot(beam.x-point.x,beam.y-point.y);
      if (distance > hullRadius(point.scale)*(target.sniper ? .8 : 1)+(plasma?10:0)) continue;
      target.hp -= plasma ? 3 : 1;
      if (target.hp>0) {
        target.hitUntil = ship.time+.1;
        break;
      }
      target.destroyed = true;
      ship.kills++;
      ship.bursts.push({...point, life:.6,launcher:target.launcher});
      if (!plasma) break;
    }
  }
}

// Keep the missile on its launch flank until it passes below neutral aim.
export function missilePoint(ship,missile) {
  const t = clamp(missile.age/ship.missileTime,0,1);
  const side = Math.sign(missile.from.x-200);
  const follow = clamp((missile.lane-ship.x)*3,-28,28);
  const x = lerp(missile.from.x,200,t)+Math.sin(Math.PI*t)*(side*35+follow);
  return {x:clamp(x,35,365),y:lerp(missile.from.y,392,t),radius:23+9*t};
}

function damage(ship,amount=1,environment=false) {
  if (ship.lost || (!environment && ship.protection)) return;
  ship.damageTaken++;
  if (!environment) ship.protection = 1;
  if (ship.shields) ship.shields = Math.max(0,ship.shields-amount);
  else ship.lost = true;
}

// Charge and fire use the same clock as the warning arc. A carrier launches
// once. Regular attackers can fire again while they remain in front.
export function charge(ship,target) {
  if (!target.warning || !visible(ship,target)) return 0;
  if (target.sniper) return target.shots ? 0 : target.lock || 0;
  if (target.shots) {
    if (target.launcher || target.shots>=2) return 0;
    return 1-target.cooldown/ship.reload;
  }
  if (target.immediate) return 1;
  const range = target.launcher ? launchRange : boltRange;
  return clamp((target.warning-(target.z-ship.z))/(target.warning-range),0,1);
}

function maneuver(ship,dt) {
  for (const target of ship.targets) {
    if (!visible(ship,target)) continue;
    target.cooldown = Math.max(0,target.cooldown-dt);
    // Author approaches inside the touch aim area, then unproject at the
    // current depth. The sight, weapons and renderer share the same position.
    const distance = target.z-ship.z;
    const {scale} = project(ship,target);
    if (target.sniper) {
      moveSniper(ship,target,dt,scale);
      continue;
    }
    const progress = 1-distance/(target.launcher ? 80 : 72);
    const ease = 1-(1-Math.min(1,progress*4))**2;
    const wave = Math.sin(ship.time*ship.rules.motion*(target.launcher ? 1.65 : ship.course.sweep)+target.z);
    const side = Math.sign(target.origin) || 1;
    const flank = target.entry==='left' || target.entry==='right';
    const direction = flank ? (target.entry==='left' ? -1 : 1) : side;
    const below = target.entry==='below';
    const reach = flank || below ? 95 : 35;
    const startX = direction*(flank ? 158 : 90);
    const startY = below ? 354 : flank ? 256 : 162;
    const offset = direction*reach + wave*28 - ship.x*3.5;
    const band = below ? 292 : 232-(target.height-13)*6;
    const screenX = clamp(lerp(startX,offset,ease),-158,158);
    const screenY = lerp(startY,band+15*Math.cos(target.z+ship.time*ship.rules.motion*2),ease);
    target.x = ship.x+screenX/scale;
    target.y = 8.5-(screenY-230)/scale;
  }
}

function attack(ship,dt) {
  // Once committed, the opposite-flank missile launches independently.
  if (ship.queued && ship.time>=ship.queued.at) {
    ship.missiles.push({from:ship.queued.from,lane:ship.x,age:0});
    ship.queued = null;
  }
  for (const target of ship.targets) {
    if (charge(ship,target)<1) continue;
    target.shots++;
    target.cooldown = ship.reload;
    const from = project(ship,target);
    const projectile = {from,lane:ship.x,age:0};
    if (target.launcher) {
      ship.missiles.push(projectile);
      if (ship.course.solar) ship.queued = {at:ship.time+.9/ship.rules.fire,from:{x:400-from.x,y:190}};
    } else {
      projectile.sniper = target.sniper;
      projectile.lane = target.lane ?? ship.x;
      projectile.duration = target.sniper ? .5/ship.rules.projectile : ship.boltTime;
      ship.bolts.push(projectile);
    }
  }
  for (const bolt of ship.bolts) {
    bolt.age += dt;
    if (bolt.age < (bolt.duration ?? ship.boltTime) || ship.protection || Math.abs(ship.x-bolt.lane)>(bolt.sniper ? 1.25 : 1.7)) continue;
    damage(ship,bolt.sniper ? 2 : 1);
  }
  for (const missile of ship.missiles) {
    missile.age += dt;
    if (missile.age >= ship.missileTime) damage(ship);
  }
  ship.missiles = ship.missiles.filter(missile => missile.age < ship.missileTime);
  ship.bolts = ship.bolts.filter(bolt => bolt.age < (bolt.duration ?? ship.boltTime));
}

export function step(ship,input,dt) {
  if (ship.lost || ship.z === ship.finish) return;
  if (ship.countdown > 0) {
    ship.countdown = Math.max(0,ship.countdown-dt);
    if (ship.countdown < 1e-8) ship.countdown = 0;
    return;
  }
  const oldX = ship.x;
  const oldZ = ship.z;
  ship.speed = clamp(ship.speed + input.throttle*dt*.55*ship.rules.speed, .65*ship.rules.speed, 1.8*ship.rules.speed);
  dt = Math.min(dt,(ship.finish-ship.z)/(ship.speed*10));
  ship.time += dt;
  ship.bank = lerp(ship.bank,input.steer,dt*22);
  ship.x = clamp(ship.x + ship.bank*dt*5.2,-13,8);
  ship.z = Math.min(ship.finish,ship.z + ship.speed*dt*10);
  for (const key of ['pulse','protection','shot','twin','plasma','flare']) ship[key] = Math.max(0,ship[key]-dt);
  for (const burst of ship.bursts) burst.life -= dt;
  ship.bursts = ship.bursts.filter(burst => burst.life>0);
  if (ship.ringBurst) {
    ship.ringBurst.age += dt;
    if (ship.ringBurst.age>=.65) ship.ringBurst = null;
  }
  const flareAt = ship.course.flares?.[ship.flareIndex];
  if (flareAt!==undefined) {
    const remaining = flareAt-ship.z;
    if (remaining<=0) {
      ship.flare = 1.5;
      ship.flareWarning = 0;
      ship.flareIndex++;
    } else if (remaining<=40) ship.flareWarning = remaining/(10*ship.speed);
  }
  if (ship.course.platform) {
    cannon(ship,dt,damage);
    if (ship.shards && (ship.shards.life-=dt)<=0) ship.shards = null;
    if (ship.lost) return;
  }
  maneuver(ship,dt);
  crossGate(ship,oldX,oldZ,dt);
  // A launch on entry still happens when the player is already firing.
  attack(ship,dt);
  if (!ship.lost) shoot(ship,input);
}
