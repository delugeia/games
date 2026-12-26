let audio;
let output;

// Browsers require a user gesture before starting sound. Keep silent play
// available even when the audio device or browser API is unavailable.
export function enableSound(enabled) {
  if (!enabled) {
    if (output) output.gain.value = 0;
    return;
  }
  try {
    if (!audio) {
      audio = new AudioContext();
      output = audio.createGain();
      output.connect(audio.destination);
    }
    output.gain.value = .32;
    audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

function tone(from,to,length,volume,delay=0,wave='sine') {
  const start = audio.currentTime+delay;
  const voice = audio.createOscillator();
  const envelope = audio.createGain();
  voice.type = wave;
  voice.frequency.setValueAtTime(from,start);
  voice.frequency.exponentialRampToValueAtTime(to,start+length);
  envelope.gain.setValueAtTime(0,start);
  envelope.gain.linearRampToValueAtTime(volume,start+.006);
  envelope.gain.exponentialRampToValueAtTime(.0001,start+length);
  voice.connect(envelope).connect(output);
  voice.start(start);
  voice.stop(start+length);
}

function chime(notes) {
  notes.forEach((note,i) => tone(note,note,.32,.48,i*.085));
}

// Compare successive simulation steps so each event sounds just once.
export function playEvents(before,ship) {
  if (!audio || !output.gain.value) return;
  if (Math.ceil(before.countdown)!==Math.ceil(ship.countdown)) {
    const pitch = ship.countdown ? 440 : 880;
    tone(pitch,pitch,.2,.34);
  }
  if (ship.warning && !before.warning) chime([392,294,196]);
  if (ship.beam && !before.beam) tone(165,42,1.4,.42,0,'sawtooth');
  if (ship.shards && !before.shards) chime([1318,987,1661]);
  if (!before.flareWarning && ship.flareWarning) chime([660,440,660]);
  if (ship.shot>before.shot && ship.plasma) tone(350,1100,.16,.27,0,'triangle');
  else if (ship.shot>before.shot) tone(ship.twin ? 1250 : 940,215,.095,.105,0,'triangle');
  if (ship.kills>before.kills) tone(350,42,.32,.68,0,'triangle');
  if (ship.intercepted>before.intercepted) chime([784,1047]);
  if (ship.missiles.length>before.missiles.length) {
    tone(830,310,.4,.48,0,'triangle');
    tone(830,310,.4,.48,.3,'triangle');
  }
  if (ship.bolts.length>before.bolts.length) tone(410,825,.3,.3,0,'triangle');
  if (ship.shields<before.shields) tone(185,40,.5,.52,0,'sawtooth');
  if (ship.passed>before.passed) {
    const type = ship.course.gates[before.next].type;
    chime({standard:[659,988],shield:[523,659,784],power:[740,988,1480],plasma:[415,830,1245,1660]}[type]);
  }
  if (ship.lost) chime([330,247,196,110]);
  else if (ship.z===ship.finish) chime([523,659,784,1047,1319]);
}
