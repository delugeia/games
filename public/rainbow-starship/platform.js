import { sequence } from './aurora.js';

export const beamHalfWidth = 2;
export const warningSeconds = 3;
export const blastSeconds = 2.5;

export function splitSpectrum(code) {
  const route = sequence(code,'route',4);
  const traffic = sequence(code,'traffic',4);
  const timing = sequence(code,'cannon',4);
  const gates = [];
  const firstSide = route()<.5 ? -1 : 1;
  // Keep gate centers outside the corridor for every cannon phase. Each
  // crossover spans 152 units (7.04 s even at 2.16x). This covers waiting
  // out a blast, reversing bank and crossing between the two inner gates.
  for (let group=0;group<5;group++) {
    const side = firstSide*(group%2 ? -1 : 1);
    const outer = side<0 ? 10 : 7;
    const field = route()<.5 ? 1 : 2;
    for (let i=0;i<5;i++) {
      const lane = [4,outer,4.25,outer,4][i];
      const type = i===0 && group%2===1 ? 'plasma' :
        i===3 && group%2===0 ? 'shield' : 'standard';
      gates.push({
        x:side*(lane+route()*.8-.4), y:.6, z:55+336*group+46*i,
        radius:3.9,type,field:i===field || i===4 ? 3 : 0
      });
    }
  }
  const enemies = Array.from({length:28},(_,i) => {
    const sniper = i%2===0 || i===27;
    const side = traffic()<.5 ? -1 : 1;
    return {
      x:side*5,y:12+traffic()*6,z:86+i*55+Math.floor(traffic()*8),
      sniper,warning:66,armored:!sniper && i%6===3,
      entry:sniper ? (side<0?'left':'right') : (traffic()<.5?'above':'below')
    };
  });
  // Precompute enough cycles for the minimum Easy throttle.
  const blasts = [];
  let at = 0;
  while (at<340) {
    at += 15+timing()*5;
    blasts.push(at);
  }
  return {name:'Split Spectrum',platform:true,finish:1620,targetTime:108,
    pace:1.5,sweep:3.2,reload:1.1,boltTime:.95,gates,enemies,blasts};
}

export function cannon(ship,dt,damage) {
  const until = ship.course.blasts[ship.cycle]-ship.time;
  ship.warning = until>0 && until<=warningSeconds ? until : 0;
  ship.beam = until<=0 && until>-blastSeconds;
  if (until<=-blastSeconds) ship.cycle++;
  ship.beamCooldown = Math.max(0,ship.beamCooldown-dt);
  if (ship.beam && Math.abs(ship.x)<=beamHalfWidth && !ship.beamCooldown) {
    damage(ship,1,true);
    ship.beamCooldown = .5;
  }
}

// Snipers commit to the player's lane before firing. The laser remains
// on that lane even if the player moves during the last part of the windup.
export function moveSniper(ship,target,dt,scale) {
  target.age = (target.age || 0)+dt;
  const dart = Math.min(1,target.age*ship.rules.motion/.85);
  const side = Math.sign(target.origin);
  const x = side*(150-85*dart+24*Math.sin(dart*Math.PI*2));
  const y = 174+target.height*2+55*(1-dart)*Math.cos(dart*Math.PI);
  target.x = ship.x+x/scale;
  target.y = 8.5-(y-230)/scale;
  target.lock = Math.min(1,Math.max(0,(target.age-.85/ship.rules.motion)*ship.rules.fire/1.55));
  if (target.lock>=.58 && target.lane===undefined) target.lane = ship.x;
}

export function fieldHit(ship,gate,point,beam) {
  const dx = Math.abs(beam.x-point.x);
  const dy = Math.abs(beam.y-point.y);
  const radius = gate.radius*point.scale;
  // Same flat-top hexagon used for drawing the field.
  if (dy>radius*Math.sqrt(3)/2 || dx+dy/Math.sqrt(3)>radius) return false;
  gate.field = Math.max(0,gate.field-(beam.plasma ? 3 : 1));
  if (!gate.field) ship.shards = {...point,radius,life:.55};
  return true;
}
