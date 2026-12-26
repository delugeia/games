import { modes } from './difficulty.js';
const prefix = 'rainbow-starship.v1.';
const memory = new Map();

function read(key) {
  if (memory.has(key)) return memory.get(key);
  try { return localStorage.getItem(prefix+key); } catch { return null; }
}

function save(key,value) {
  memory.set(key,value);
  try { localStorage.setItem(prefix+key,value); } catch {}
}

export function normalize(value) {
  const match = value?.trim().toUpperCase().match(/^RS1-?([A-Z0-9]{6})$/);
  return match ? 'RS1-'+match[1] : null;
}

export function newCode(previous) {
  const limit = 36**6;
  let seed = Math.floor(Math.random()*limit);
  if (previous && seed===parseInt(previous.slice(4),36)) seed = (seed+1)%limit;
  return 'RS1-'+seed.toString(36).toUpperCase().padStart(6,'0');
}

export function selectCode(code,difficulty) {
  save('active',code);
  save('difficulty',difficulty);
  history.replaceState(null,'','#'+code+'/'+difficulty.toLowerCase());
  return code;
}

export function initialChallenge() {
  const parts = location.hash.slice(1).split('/');
  const code = normalize(parts[0]);
  // Original links lacked a suffix and were played with today's Hard rules.
  const chosen = parts.length===1 ? 'hard' : parts[1].toLowerCase();
  const difficulty = Object.keys(modes).find(name=>name.toLowerCase()===chosen);
  if (code && difficulty && parts.length<=2) return {code,difficulty};
  const saved = read('difficulty');
  return {code:normalize(read('active')) || newCode(),
    difficulty:Object.hasOwn(modes,saved) ? saved : 'Standard',invalid:!!location.hash};
}

export function best(code,difficulty,total=0,three=false) {
  const key = three ? 'best.three.'+(difficulty==='Hard' ? '' : difficulty+'.')+code
    : 'best.four.'+difficulty+'.'+code;
  const old = Number(read(key)) || 0;
  if (total>old) save(key,total);
  return Math.max(old,total);
}
