import { sequence } from './aurora.js';

// Each 41-unit gap allows 2.28 seconds at full throttle. Even allowing
// 0.35 seconds to react and reverse bank, a pilot can shift 10 units.
// Budget for BOTH rings drifting away from one another.
function route(random,pickups) {
  const mirror = random()<.5 ? -1 : 1;
  const pattern = [0,-5,-9,-3,4,7,0,-6,2,-5,3,-4,4,7,0,-7,-10,-3,4,7,1,-6,2,-5,0,4,-4,4,-4,4];
  const plasma = [6,15,24].map(i => i+Math.floor(pickups()*2));
  let previous = {x:0,drift:0};
  return pattern.map((lane,i) => {
    const drift = [3,6,9,12,16,18,22,26,28].includes(i) ? 1.1 : 0;
    const limit = 9.8-drift-previous.drift;
    const desired = mirror===1 ? lane : -lane-3;
    const low = Math.max(-12+drift,previous.x-limit);
    const high = Math.min(7.5-drift,previous.x+limit);
    const x = Math.min(high,Math.max(low,desired+random()*1.2-.6));
    previous = {x,drift};
    const type = plasma.includes(i) ? 'plasma' : [10,20].includes(i) ? 'shield' : 'standard';
    return {x,y:.6,z:42+41*i,radius:3.6,type,drift,phase:random()*Math.PI*2};
  });
}

export function solarFlare(code) {
  const traffic = sequence(code,'ships',3);
  const flares = sequence(code,'flares',3);
  const gates = route(sequence(code,'rings',3),sequence(code,'pickups',3));
  const enemies = Array.from({length:35},(_,i) => {
    const launcher = i%7===4;
    const armored = !launcher && (i%3===2 || i>=30);
    const side = traffic()<.5 ? -1 : 1;
    const entry = launcher ? (side<0 ? 'left' : 'right')
      : ['above','below','left','right'][Math.floor(traffic()*4)];
    return {
      x:side*5, y:13+traffic()*5, z:92+34*i+Math.floor(traffic()*5),
      entry,launcher,armored,immediate:launcher,warning:launcher ? 80 : 66
    };
  });
  return {
    name:'Solar Flare',solar:true,finish:1260,targetTime:90,pace:1.4,
    sweep:3.05,reload:1.1,boltTime:.95,gates,enemies,
    flares:[235,480,735,945].map(z => z+Math.floor(flares()*24))
  };
}
