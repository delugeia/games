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

export function selectCode(code) {
  save('active',code);
  history.replaceState(null,'','#'+code);
  return code;
}

export function initialCode() {
  return normalize(location.hash.slice(1)) || normalize(read('active')) || newCode();
}

export function best(code,total=0) {
  const old = Number(read('best.three.'+code)) || 0;
  if (total>old) save('best.three.'+code,total);
  return Math.max(old,total);
}
