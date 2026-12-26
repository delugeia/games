import { splitSpectrum } from './platform.js';
import { launch, step, clamp, lerp, firstLight, score } from './flight.js';
import { solarFlare } from './solar.js';
import { aurora } from './aurora.js';
import { initialChallenge, normalize, newCode, selectCode, best } from './challenge.js';
import { draw } from './view.js';

import { enableSound, playEvents } from './sound.js';

const find = selector => document.querySelector(selector);
const panel = find('section');
const canvas = find('canvas');
const pads = find('#pads');
const pause = find('#pause');
const start = find('#start');
const swap = find('#swap');
const full = find('#full');
const fine = matchMedia('(pointer:fine)');
const preference = 'rainbow-starship.v1.swap';
let swapped = false;
try { swapped = localStorage.getItem(preference) === 'true'; } catch {}
const background = find('#background');
const sound = find('#sound');
const options = find('#options');
const settingsKey = 'rainbow-starship.v1.presentation';
let grid = false;
let audible = true;
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey));
  grid = saved?.grid === true;
  audible = saved?.audible !== false;
} catch {}

function updateOptions() {
  background.textContent = grid ? 'Scene: Grid' : 'Scene: Space';
  sound.textContent = audible ? 'Sound: On' : 'Sound: Off';
  try { localStorage.setItem(settingsKey,JSON.stringify({grid,audible})); } catch {}
}
background.onclick = () => {
  grid = !grid;
  updateOptions();
};
sound.onclick = () => {
  audible = !audible;
  enableSound(audible);
  updateOptions();
};
const retry = find('#retry');
const fresh = find('#fresh');
const copy = find('#copy');
const entry = find('#code');
const note = find('#note');
const selector = find('#difficulty');
let {code,difficulty,invalid} = initialChallenge();
if (invalid) note.textContent = 'Invalid link. Using '+code+'.';
selectCode(code,difficulty);
let started = false;
let ship = launch(firstLight,0,difficulty);
selector.onchange = () => {
  if (started) return;
  difficulty = selector.value;
  selectCode(code,difficulty);
  previous = ship = launch(firstLight,0,difficulty);
  menu('settings');
};
let previous = ship;
let mode = 'ready';
const keys = new Set();
const touches = new Map();
const input = {};
const playing = () => mode === 'flight';

function resetControls() {
  keys.clear();
  touches.clear();
  Object.assign(input,{ steer:0, throttle:0, x:200, y:230, fire:false });
  for (const stick of pads.querySelectorAll('i')) stick.style.transform = '';
}

function layout() {
  pads.style.flexDirection = swapped ? 'row-reverse' : 'row';
  find('#aim i').textContent = fine.matches ? 'Mouse' : '⊕';
  find('#fly i').textContent = fine.matches ? 'WASD' : '✥';
  swap.textContent = 'Swap thumbs';
}

function report() {
  const points = score(ship);
  return [
    'Time  ' + ship.time.toFixed(2) + ' s  /  ' + ship.targetTime + ' s target',
    'Rings  ' + ship.passed + '/' + ship.course.gates.length + '    +' + points.rings,
    'Enemies  ' + ship.kills + '/' + ship.course.enemies.length + '    +' + points.combat,
    'Pace    +' + points.pace,
    ...(ship.course.platform ? ['Hits taken  '+ship.damageTaken] : []),
    ...(ship.course.solar ? ['Hits taken  '+ship.damageTaken,'Perfect Level    +'+points.perfect] : []),
    difficulty+'  '+points.base+' × '+ship.rules.points,
    ship.course===firstLight ? 'Total    '+points.total :
      ship.course.platform ? 'Course  '+points.total+'    Run  '+(ship.carry+points.total) :
      'Intercepted  '+ship.intercepted+'\nCourse  '+points.total+'    Run  '+(ship.carry+points.total)
  ].join('\n');
}

function bestLabel(chosen) {
  const full = best(chosen,difficulty);
  const prior = best(chosen,difficulty,0,true);
  return full ? 'Best run '+full : prior ? 'Best L1–3 '+prior : 'Best run –';
}

function menu(next) {
  resetControls();
  mode = next;
  panel.hidden = playing();
  pause.disabled = !playing();
  selector.value = difficulty;
  find('#difficultyRow').hidden = next!=='settings';
  selector.disabled = started;
  options.hidden = next !== 'settings';
  if (!options.hidden) updateOptions();
  if (playing()) return;
  const done = ship.lost || ship.z === ship.finish;
  const first = ship.course===firstLight;
  const results = next==='done';
  const complete = ship.course.platform && !ship.lost && ship.z===ship.finish;
  const ready = next==='ready' && first;
  const record = best(code,difficulty,complete ? ship.carry+score(ship).total : 0);
  find('small').textContent = (first ? '01' : ship.course.platform ? '04' : ship.course.solar ? '03' : '02')+' / '+ship.course.name.toUpperCase()+' · '+difficulty;
  find('#challenge').hidden = !ready;
  if (ready && entry.value!==code) entry.value = code;
  find('#best').textContent = bestLabel(code);
  retry.hidden = !results || (first && ship.lost);
  fresh.hidden = !ready && !results;
  copy.hidden = !ready && !results;
  find('#share').hidden = true;
  if (!ready) note.textContent = results ? code+(complete ? ' · Best '+record : '') : '';
  panel.classList.toggle('report',done && next === 'done');
  const resume = ship.countdown < 3 && !done;
  find('h1').textContent = {ready:first ? 'Rainbow Starship' : ship.course.name, paused:'Paused', settings:'Controls', done:ship.lost ? 'Ship lost' : complete ? 'Run complete' : 'Course clear'}[next];
  const controls = fine.matches && next !== 'settings'
    ? 'A / D steer · W / S change speed\nAim with the mouse. Hold to fire.'
    : (swapped ? 'Left' : 'Right') + ' thumb steers. Slide ↑ faster, ↓ slower.\nDrag the other thumb to aim and fire.';
  find('p').textContent = next === 'done' ? report()
    : ship.course.platform ? 'Shatter pink fields with 3 hits or 1 plasma shot.\nDodge red sniper lasers to save 2 shields.\nWhen the cannon charges, leave the center.\nCross to the next side between blasts.'
    : ship.course.solar ? 'Bank through drifting rings. Armor takes 3 hits.\nShoot both missiles. Watch for flares.\nPurple grants '+(8*ship.rules.duration)+'s of piercing plasma.\n\nPerfect Level +1,000 · All rings and kills, no hits.'
    : !first ? 'Purple ships fire on arrival.\nShoot the orange missiles before impact.\nSteering alone won’t shake them.\n\n'+controls
    : 'Aim on all sides. Dodge red bolts.\nCyan restores a shield. Gold grants twin fire.\n\n' + controls;
  start.textContent = resume ? 'Resume' : !done ? 'Launch'
    : ship.lost || complete ? (first ? 'Retry run' : 'Replay '+ship.course.name)
    : first ? 'Next · Aurora Drift' : ship.course.solar ? 'Next · Split Spectrum' : 'Next · Solar Flare';
  find('#again').hidden = !results || first || ship.lost || complete;
}

function resetRun(nextCode) {
  started = false;
  code = selectCode(nextCode,difficulty);
  previous = ship = launch(firstLight,0,difficulty);
  note.textContent = '';
  menu('ready');
}

function applyEntry() {
  if (find('#challenge').hidden) return true;
  const chosen = normalize(entry.value);
  if (!chosen) {
    note.textContent = 'Use RS1 and six letters or digits.';
    entry.focus();
    return false;
  }
  if (chosen!==code) resetRun(chosen);
  return true;
}

entry.onkeydown = event => {
  if (event.key==='Enter' && applyEntry()) entry.blur();
};
entry.oninput = () => {
  note.textContent = '';
  find('#share').hidden = true;
  const chosen = normalize(entry.value);
  find('#best').textContent = chosen ? bestLabel(chosen) : '';
};
fresh.onclick = () => resetRun(newCode(code));
retry.onclick = () => resetRun(code);
find('#again').onclick = () => {
  previous = ship = launch(ship.course,ship.carry,difficulty);
  menu('ready');
};
copy.onclick = async () => {
  if (!applyEntry()) return;
  const complete = ship.course.platform && !ship.lost && ship.z===ship.finish;
  const result = mode==='done' ? ' · '+(complete ? 'Score ' : 'Partial ')+(ship.carry+score(ship).total) : '';
  const message = 'Rainbow Starship '+code+' · '+difficulty+result+' '+location.href;
  try {
    await navigator.clipboard.writeText(message);
    note.textContent = 'Copied '+code;
  } catch {
    const share = find('#share');
    share.hidden = false;
    share.value = message;
    share.select();
  }
};
start.onclick = () => {
  if (!applyEntry()) return;
  started = true;
  enableSound(audible);
  if (!ship.course.platform && ship.z===ship.finish && !ship.lost) {
    const next = ship.course===firstLight ? aurora(code) : ship.course.solar ? splitSpectrum(code) : solarFlare(code);
    previous = ship = launch(next,ship.carry+score(ship).total,difficulty);
    menu('ready');
    return;
  }
  if (ship.lost || ship.z===ship.finish) previous = ship = launch(ship.course,ship.carry,difficulty);
  menu('flight');
};
pause.onclick = () => menu('paused');
find('#settings').onclick = () => {
  // Keep an edited challenge when a pilot swaps thumbs before launch.
  if (applyEntry()) menu('settings');
};
swap.onclick = () => {
  swapped = !swapped;
  try { localStorage.setItem(preference, String(swapped)); } catch {}
  layout();
  menu('settings');
};
function interrupt() {
  if (playing()) menu('paused');
}
window.addEventListener('blur',interrupt);
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
fine.onchange = layout;
window.addEventListener('keydown', event => {
  if (event.code === 'KeyP' && !event.repeat) {
    if (playing()) interrupt();
    else if (mode === 'paused') menu('flight');
  } else if (playing()) keys.add(event.code);
});
window.addEventListener('keyup',event => keys.delete(event.code));

// Each thumb keeps its first role and origin until release, even across the center.
pads.onpointerdown = event => {
  if (!playing() || event.pointerType === 'mouse') return;
  const role = event.target.closest('#fly') ? 'fly' : 'aim';
  if ([...touches.values()].some(touch => touch.role === role)) return;
  pads.setPointerCapture(event.pointerId);
  touches.set(event.pointerId,{ role, x:event.clientX, y:event.clientY });
  moveStick(event);
};
function moveStick(event) {
  const touch = touches.get(event.pointerId);
  if (!touch) return;
  const range = pads.clientWidth*.13;
  const x = clamp((event.clientX-touch.x)/range,-1,1);
  const y = clamp((event.clientY-touch.y)/range,-1,1);
  find('#'+touch.role+' i').style.transform = 'translate('+x*range*.45+'px,'+y*range*.45+'px)';
  if (touch.role === 'fly') {
    input.steer = Math.abs(x)<.08 ? 0 : x;
    input.throttle = Math.abs(y)<.12 ? 0 : -y;
  } else {
    input.fire = true;
    input.x = 200 + x*186;
    input.y = 230 + y*155;
  }
}
pads.onpointermove = moveStick;
pads.onlostpointercapture = pads.onpointerup = event => {
  const touch = touches.get(event.pointerId);
  if (!touch) return;
  touches.delete(event.pointerId);
  find('#'+touch.role+' i').style.transform = '';
  if (touch.role === 'fly') input.steer = input.throttle = 0;
  else Object.assign(input,{fire:false,x:200,y:230});
};
pads.onpointercancel = interrupt;

function aimMouse(event) {
  if (!playing() || event.pointerType !== 'mouse') return;
  const rect = canvas.getBoundingClientRect();
  input.x = clamp((event.clientX-rect.left)*400/rect.width,14,386);
  input.y = clamp((event.clientY-rect.top)*680/rect.height,75,385);
}
canvas.onpointermove = aimMouse;
canvas.onpointerdown = event => {
  if (playing() && event.pointerType === 'mouse' && event.button === 0) {
    canvas.setPointerCapture(event.pointerId);
    aimMouse(event);
    input.fire = true;
  }
};
canvas.onlostpointercapture = canvas.onpointerup = () => input.fire = false;

function syncFull() {
  full.hidden = !document.fullscreenEnabled;
  full.ariaLabel = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
  full.querySelector('path').setAttribute('d',document.fullscreenElement
    ? 'M9 3V9H3 M15 3V9H21 M9 21V15H3 M15 21V15H21'
    : 'M3 9V3H9 M15 3H21V9 M3 15V21H9 M15 21H21V15');
}
document.onfullscreenchange = syncFull;
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { full.hidden = true; }
};
syncFull();
layout();
menu('ready');

let last = performance.now();
let pending = 0;
const dt = 1/120;
function frame(now) {
  // Cap catch-up work after stalls so a slow frame cannot jump past an encounter.
  pending += Math.min(.08,(now-last)/1000);
  last = now;
  while (pending >= dt && playing()) {
    previous = {...ship};
    const steer = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const throttle = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    step(ship,{...input, steer:steer || input.steer, throttle:throttle || input.throttle},dt);
    playEvents(previous,ship);
    pending -= dt;
    if (ship.lost || ship.z >= ship.finish) menu('done');
  }
  if (!playing()) pending = 0;
  const view = {...ship};
  if (playing()) for (const key of ['x','z','bank']) view[key] = lerp(previous[key],ship[key],pending/dt);
  draw(canvas,view,input,playing(),grid);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
