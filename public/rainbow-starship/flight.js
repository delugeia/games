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
].map(([z,x,y,warning]) => ({z,x,y,warning}));

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const lerp = (a,b,t) => a + (b-a)*t;

export const firstLight = {name:'First Light',gates,enemies,pace:1.25,reload:1.45,boltTime:1.05,sweep:2.4};
export const boltRange = 38;
export const flightTime = 3.4;
export const launchRange = 42;

export function launch(course=firstLight,carry=0) {
  return {
    course, carry, intercepted:0, missiles:[],
    x:0, z:0, bank:0, speed:course.pace, time:0, countdown:3,
    shields:3, protection:0, lost:false, twin:0, shot:0,
    next:0, passed:0, kills:0, notice:'', pulse:0,
    targets:course.enemies.map(enemy => ({...enemy, origin:enemy.x, destroyed:false, shots:0, cooldown:0})),
    bolts:[], bursts:[], ringBurst:null
  };
}

export function score(ship) {
  const rings = ship.passed*100;
  const combat = ship.kills*150;
  // Ignore floating point noise at exact whole-second boundaries.
  const pace = ship.z === finish && !ship.lost
    ? clamp(Math.floor(targetTime-ship.time+1e-8)*10,0,300) : 0;
  return { rings, combat, pace, total:rings+combat+pace };
}

// The camera trails the ship by 16 units and looks level from 8.5 units above it.
// A fixed horizon keeps the weapon sight steady while the wings roll.
export function project(ship, object) {
  const scale = 320 / (object.z - ship.z + 16);
  return { x:200 + (object.x-ship.x)*scale, y:230 + (8.5-object.y)*scale, scale };
}

function crossGate(ship,oldX,oldZ) {
  const gate = ship.course.gates[ship.next];
  if (!gate || ship.z < gate.z) return;
  // Each gate is consumed once. Interpolate at its plane even at full throttle.
  const crossing = lerp(oldX,ship.x,(gate.z-oldZ)/(ship.z-oldZ));
  ship.next++;
  ship.pulse = 1;
  ship.notice = 'MISSED';
  if (Math.abs(crossing-gate.x) > gate.radius-1.7) return;
  ship.passed++;
  // Anchor the debris to the exact crossing, independent of later steering.
  ship.ringBurst = {...project({x:crossing,z:gate.z},gate),age:0,type:gate.type};
  ship.notice = 'RING +100';
  if (gate.type === 'shield') {
    ship.notice = ship.shields < 3 ? 'SHIELD RESTORED +100' : 'SHIELD FULL +100';
    ship.shields = Math.min(3,ship.shields+1);
  }
  if (gate.type === 'power') {
    ship.twin = 8;
    ship.notice = 'TWIN FIRE +100';
  }
}

export function visible(ship,target) {
  return !target.destroyed && target.z >= ship.z && target.z-ship.z <= (target.launcher ? 80 : 72);
}

function shoot(ship,input) {
  if (!input.fire || ship.shot > 0) return;
  ship.shot = .14;
  // Twin beams straddle the sight. Their overlapping hit areas cover center.
  ship.tracers = (ship.twin ? [-12,12] : [0]).map(offset => ({
    x:input.x+offset, y:input.y, offset
  }));
  for (const beam of ship.tracers) {
    // Give an incoming missile priority when it overlaps its launcher.
    const index = ship.missiles.findIndex(missile => {
      const point = missilePoint(ship,missile);
      return Math.hypot(beam.x-point.x,beam.y-point.y) <= point.radius;
    });
    if (index >= 0) {
      const [missile] = ship.missiles.splice(index,1);
      ship.intercepted++;
      ship.bursts.push({...missilePoint(ship,missile),life:.45,intercept:true});
      continue;
    }
    for (const target of ship.targets) {
      if (!visible(ship,target)) continue;
      const point = project(ship,target);
      const distance = Math.hypot(beam.x-point.x,beam.y-point.y)/point.scale;
      if (distance > Math.max(15/point.scale,2.6)) continue;
      target.destroyed = true;
      ship.kills++;
      ship.bursts.push({...point, life:.6,launcher:target.launcher});
      break;
    }
  }
}

// A fixed flight time keeps the defense window independent of throttle.
// The guidance curve follows the live ship and converges on its cockpit.
export function missilePoint(ship,missile) {
  const t = missile.age/flightTime;
  // Approach from the launch side so holding fire at center is not a blanket defense.
  const arc = Math.sign(missile.from.x)*5*Math.sin(Math.PI*t);
  const point = project(ship,{
    x:lerp(missile.from.x,ship.x,t)+arc,
    y:missile.from.y*(1-t*t),
    z:ship.z+launchRange*(1-t)
  });
  return {...point,radius:23+9*t};
}

function damage(ship) {
  if (ship.protection) return;
  ship.protection = 1;
  if (ship.shields) ship.shields--;
  else ship.lost = true;
}

// Charge and fire use the same clock as the warning arc. A carrier launches
// once. Regular attackers can fire again while they remain in front.
export function charge(ship,target) {
  if (!target.warning || !visible(ship,target)) return 0;
  if (target.shots) {
    if (target.launcher || target.shots>=2) return 0;
    return 1-target.cooldown/ship.course.reload;
  }
  const range = target.launcher ? launchRange : boltRange;
  return clamp((target.warning-(target.z-ship.z))/(target.warning-range),0,1);
}

function maneuver(ship,dt) {
  for (const target of ship.targets) {
    if (!visible(ship,target)) continue;
    target.cooldown = Math.max(0,target.cooldown-dt);
    // Store one position for the rendered hull and the weapon hit test.
    const rate = target.launcher ? 1.65 : ship.course.sweep;
    const reach = target.launcher ? 2.2 : 3;
    target.x = target.origin+reach*Math.sin(ship.time*rate+target.z);
  }
}

function attack(ship,dt) {
  for (const target of ship.targets) {
    if (charge(ship,target)<1) continue;
    target.shots++;
    target.cooldown = ship.course.reload;
    // A projectile must not drift sideways with the ship that fired it.
    const from = {x:target.x,y:target.y,z:target.z};
    if (target.launcher) ship.missiles.push({from,age:0});
    else ship.bolts.push({from,lane:ship.x,age:0});
  }
  for (const bolt of ship.bolts) {
    bolt.age += dt;
    if (bolt.age < ship.course.boltTime || ship.protection || Math.abs(ship.x-bolt.lane)>1.7) continue;
    damage(ship);
  }
  for (const missile of ship.missiles) {
    missile.age += dt;
    if (missile.age >= flightTime) damage(ship);
  }
  ship.missiles = ship.missiles.filter(missile => missile.age < flightTime);
  ship.bolts = ship.bolts.filter(bolt => bolt.age < ship.course.boltTime);
}

export function step(ship,input,dt) {
  if (ship.lost || ship.z === finish) return;
  if (ship.countdown > 0) {
    ship.countdown = Math.max(0,ship.countdown-dt);
    if (ship.countdown < 1e-8) ship.countdown = 0;
    return;
  }
  const oldX = ship.x;
  const oldZ = ship.z;
  ship.speed = clamp(ship.speed + input.throttle*dt*.55, .65, 1.8);
  dt = Math.min(dt,(finish-ship.z)/(ship.speed*10));
  ship.time += dt;
  ship.bank = lerp(ship.bank,input.steer,dt*22);
  ship.x = clamp(ship.x + ship.bank*dt*5.2,-13,8);
  ship.z = Math.min(finish,ship.z + ship.speed*dt*10);
  for (const key of ['pulse','protection','shot','twin']) ship[key] = Math.max(0,ship[key]-dt);
  for (const burst of ship.bursts) burst.life -= dt;
  ship.bursts = ship.bursts.filter(burst => burst.life>0);
  if (ship.ringBurst) {
    ship.ringBurst.age += dt;
    if (ship.ringBurst.age>=.65) ship.ringBurst = null;
  }
  maneuver(ship,dt);
  crossGate(ship,oldX,oldZ);
  shoot(ship,input);
  attack(ship,dt);
}
