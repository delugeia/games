// Multipliers are relative to the original Hard courses. Apply them to
// a fresh flight, never to a previously scaled replay.
export const modes = {
  Easy:     {speed:.75, size:1.30, fire:.60, motion:.70, projectile:.70, shields:5, duration:1.50, points:.50},
  Standard: {speed:.90, size:1.15, fire:.80, motion:.85, projectile:.85, shields:4, duration:1.25, points:.75},
  Hard:     {speed:1,   size:1,    fire:1,   motion:1,   projectile:1,   shields:3, duration:1,    points:1},
  Insane:   {speed:1.2, size:.85,  fire:1.4, motion:1.25,projectile:1.30,shields:2, duration:.75,  points:1.5}
};
