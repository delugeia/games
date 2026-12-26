// Separate deterministic streams keep route changes independent of enemy draws.
export function sequence(code,event,level=2) {
  let state = 17;
  for (const char of code+'-'+level+'-'+event) state = (state*31+char.charCodeAt(0))>>>0;
  return () => {
    state = (Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  };
}

export function aurora(code) {
  const route = sequence(code,'rings');
  const traffic = sequence(code,'ships');
  const pickups = sequence(code,'pickups');
  const phase = route()*Math.PI*2;
  const amplitude = 4+route()*2;
  const spacing = .75+route()*.23;
  const shield = pickups()<.5 ? 3 : 4;
  const power = pickups()<.5 ? 8 : 9;
  // Even at 18 units/s, 45 units allow 2.5 seconds to shift at most six
  // lanes. The bounded curve stays clear of both course edges by construction.
  const gates = Array.from({length:13},(_,i) => ({
    x:Math.round(amplitude*Math.sin(phase+i*spacing)),
    y:.6, z:40+45*i, radius:4.5,
    type:i===shield || i===10 ? 'shield' : i===power ? 'power' : 'standard'
  }));
  const entrances = sequence(code,'entrances');
  const enemies = [];
  for (let i=0;i<5;i++) {
    const z = 136+105*i;
    const side = traffic()<.5 ? 1 : -1;
    const flank = side>0 ? 'right' : 'left';
    enemies.push({entry:i%2 ? 'above' : 'below',x:-side*5,y:12+traffic()*3,z:z-60+Math.floor(traffic()*12),warning:64});
    enemies.push({entry:flank,immediate:true,x:side*(4+Math.floor(traffic()*3)),y:18,z,launcher:true,warning:80});
    enemies.push({entry:i===0 ? 'left' : i===1 ? 'right' :
      entrances()<.5 ? 'above' : 'below',immediate:i===1 || i===3,x:-side*4,y:13,z:z+29,warning:64});
  }
  return {name:'Aurora Drift',gates,enemies,pace:1.35,reload:1.15,boltTime:.95,sweep:2.9};
}
