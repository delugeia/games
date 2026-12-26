export const gate = { x:-7, y:0, z:90, radius:4.5 };
export const drone = { x:6, y:16, z:136 };
export const finish = 112;
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const lerp = (a,b,t) => a + (b-a)*t;

export function launch() {
  return { x:0, z:0, bank:0, speed:1, passed:null, destroyed:false, shot:0, flash:0 };
}

// The camera trails the ship by 16 units and looks level from 8.5 units above it.
// A fixed horizon keeps the weapon sight steady while the wings roll.
export function project(ship, object) {
  const scale = 320 / (object.z - ship.z + 16);
  return { x:200 + (object.x-ship.x)*scale, y:230 + (8.5-object.y)*scale, scale };
}

export function step(ship, input, dt) {
  const oldX = ship.x;
  const oldZ = ship.z;
  ship.speed = clamp(ship.speed + input.throttle*dt*.55, .65, 1.5);
  ship.bank = lerp(ship.bank, input.steer, dt*10);
  ship.x = clamp(ship.x + ship.bank*dt*4, -13, 8);
  ship.z = Math.min(finish, ship.z + ship.speed*dt*10);

  // Check the exact crossing even if this step carries us beyond the gate.
  if (oldZ < gate.z && ship.z >= gate.z) {
    const crossing = lerp(oldX, ship.x, (gate.z-oldZ)/(ship.z-oldZ));
    ship.passed = Math.abs(crossing-gate.x) <= gate.radius-1.7;
  }
  ship.flash = Math.max(0,ship.flash-dt);
  ship.shot = Math.max(0,ship.shot-dt);
  if (input.fire && !ship.shot) {
    ship.shot = .14;
    ship.tracer = { x:input.x, y:input.y };
    // Map the sight back to the drone's depth. Keep a minimum touch target
    // while the drone is far away, matching its visible outline.
    const target = project(ship, drone);
    const distance = Math.hypot(input.x-target.x,input.y-target.y)/target.scale;
    if (!ship.destroyed && distance <= Math.max(15/target.scale, 2.6)) {
      ship.destroyed = true;
      ship.flash = .4;
    }
  }
}
