// One clock for the whole page. It always runs, silent until the drum machine
// is switched on, so anything that moves can move in time.
//
//   beat.bpm            tempo
//   beat.swing          how late the off 16ths land, as a fraction of a 16th (0..0.4)
//   beat.playing        true while sound is on
//   beat.pattern        { kick, clap, hat, ohat, bass, stab: [16 x 0|1] }  (the machine edits these in place)
//   beat.notes          [16 x scale index] the bass note on each step
//   beat.time()         beats elapsed, as a float (quarter notes)
//   beat.step()         current 16th-note step, 0..15
//   beat.pulse(track)   0..1 envelope: 1 when that track last hit, decaying. Default track 'kick'.
//   beat.on('step', fn) fn(stepIndex, hits) on every 16th, hits = { kick, clap, hat, ... } booleans
//   beat.on('play', fn) fn(playing) when sound is switched on or off
//   beat.setClock(fn)   the machine swaps in the audio clock: fn() -> seconds
//   beat.when(n)        clock seconds at which 16th number n (counted from the start) begins, unswung
//   beat.restart(lead)  start counting again from zero, `lead` seconds from now
//
// The drum machine (js/machine.js) owns the sound; this file only keeps time.

const listeners = { step: new Set(), play: new Set() };
let clock = () => performance.now() / 1000;
let origin = clock();
let lastStep = -1;
const lastHit = { kick: -1e9, clap: -1e9, hat: -1e9, ohat: -1e9, bass: -1e9, stab: -1e9 };

// The 16th we are in, counted from the start, with swing taken into account:
// an off 16th has not begun until its delay has passed.
function count() {
  const p = (clock() - origin) * beat.bpm / 15;
  const s = Math.floor(p);
  return (s & 1) && p - s < beat.swing ? s - 1 : s;
}

export const beat = {
  bpm: 122,
  swing: 0.14,
  playing: false,
  pattern: {
    kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    clap: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:  [0,1,0,1, 0,1,0,1, 0,1,0,1, 0,1,0,1],
    ohat: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
    bass: [0,0,1,1, 0,0,1,0, 0,0,1,1, 0,1,1,0],
    stab: [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,0,0],
  },
  notes: [0,0,0,0, 0,0,0,0, 0,0,0,4, 0,1,2,0],
  seconds() { return clock() - origin; },
  time() { return (clock() - origin) * this.bpm / 60; },
  step() { return ((count() % 16) + 16) % 16; },
  pulse(track = 'kick', decay = 6) { return Math.exp(-decay * Math.max(0, clock() - (lastHit[track] ?? -1e9))); },
  on(evt, fn) { listeners[evt].add(fn); return () => listeners[evt].delete(fn); },
  setClock(fn) {
    const t = this.time(), was = clock();
    clock = fn;
    const shift = clock() - was;
    origin = clock() - t * 60 / this.bpm;
    for (const k in lastHit) lastHit[k] += shift;
  },
  setPlaying(v) { this.playing = v; listeners.play.forEach((fn) => fn(v)); },
  setBpm(bpm) { const t = this.time(); this.bpm = bpm; origin = clock() - t * 60 / bpm; },
  when(n) { return origin + n * 15 / this.bpm; },
  restart(lead = 0) { origin = clock() + lead; lastStep = -1; },
};

function tick() {
  const s = count();
  if (s !== lastStep && s >= 0) {
    lastStep = s;
    const i = s % 16, hits = {}, now = clock();
    for (const k in beat.pattern) { hits[k] = !!beat.pattern[k][i]; if (hits[k]) lastHit[k] = now; }
    listeners.step.forEach((fn) => fn(i, hits));
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
