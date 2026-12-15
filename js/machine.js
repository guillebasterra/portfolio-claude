// The drum machine: a sixteen-step grid ruled like a notebook page, and the
// synthesis behind it. Every sound is made here with the Web Audio API.
// Time is kept by js/beat.js; when sound is on, that clock is the audio clock.
import { beat } from './beat.js';
import { INK, el, clamp, fitCanvas, loopWhileVisible, reducedMotion } from './util.js';

const TRACKS = [
  ['kick', 'kick'], ['clap', 'clap'], ['hat', 'hat'], ['ohat', 'open'], ['bass', 'bass'], ['stab', 'stab'],
];
// The bass plays from A minor pentatonic, starting on A1.
const SCALE = [['a', 0], ['c', 3], ['d', 5], ['e', 7], ['g', 10]];
const STAB = [57, 60, 64, 67, 71];          // A minor 9, as MIDI notes
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const row = (s) => [...s.replace(/\s/g, '')].map((c) => (c === '.' ? 0 : 1));
const noteRow = (s) => [...s.replace(/\s/g, '')].map((c) => Math.max(0, 'acdeg'.indexOf(c)));
const PRESETS = {
  house: { bpm: 122, swing: 0.14,
    kick: 'x... x... x... x...', clap: '.... x... .... x...', hat: '.x.x .x.x .x.x .x.x',
    ohat: '..x. ..x. ..x. ..x.', bass: '..xx ..x. ..xx .xx.', stab: '...x ..x. ...x ....',
    notes: '..aa ..a. ..ag .cd.' },
  garage: { bpm: 130, swing: 0.26,
    kick: 'x... .... ..x. ....', clap: '.... x... .... x...', hat: '..x. ..xx ..x. ..x.',
    ohat: '.... .... .... ..x.', bass: 'x..x ..x. .... .x.x', stab: '.x.. ...x .... ....',
    notes: 'a..a ..c. .... .g.e' },
  sparse: { bpm: 118, swing: 0.08,
    kick: 'x... x... x... x...', clap: '.... .... .... x...', hat: '..x. ..x. ..x. ..x.',
    ohat: '.... .... .... ....', bass: '...x .... ..x. .x..', stab: 'x... .... .... ....',
    notes: '...a .... ..a. .d..' },
};

// ───────────────────────── sound ─────────────────────────
// Builds the voices on any BaseAudioContext, so the same code can be rendered
// offline. Returns { hit(track, t, step, stepDur), out, analyser }.
export function createEngine(ctx) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < nd.length; i++) { seed = (seed * 16807) % 2147483647; nd[i] = seed / 1073741823.5 - 1; }

  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q != null) n.Q.value = q; if (to) n.connect(to); return n; };

  // Master: sum, a gentle compressor, a soft ceiling, then out.
  const out = gain(0.72, ctx.destination);
  const ceiling = ctx.createWaveShaper();
  const curve = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1.4; curve[i] = Math.tanh(x) / Math.tanh(1.4) * 0.94; }
  ceiling.curve = curve; ceiling.connect(out);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -15; comp.knee.value = 9; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.16;
  comp.connect(ceiling);
  const sum = gain(0.8, comp);
  const drums = gain(1, sum);
  const music = gain(1, sum);            // ducked by the kick, so the groove pumps
  // A dotted-eighth echo for the clap and the stab.
  const echo = ctx.createDelay(1.5);
  const echoOut = gain(0.42, music);
  const echoTone = filter('lowpass', 2200, 0.5);
  const echoBack = gain(0.36);
  echo.connect(echoTone); echoTone.connect(echoOut); echoTone.connect(echoBack); echoBack.connect(echo);
  const send = gain(1, echo);
  const analyser = ctx.createAnalyser ? ctx.createAnalyser() : null;
  if (analyser) { analyser.fftSize = 2048; out.connect(analyser); }

  const burst = (t, dur, dest) => {
    const s = ctx.createBufferSource(); s.buffer = noise;
    s.connect(dest); s.start(t, (t * 7.31) % 1.5, dur + 0.05); s.stop(t + dur + 0.05);
  };

  const voices = {
    kick(t) {
      const o = ctx.createOscillator(), g = gain(0, drums);
      o.frequency.setValueAtTime(168, t);
      o.frequency.exponentialRampToValueAtTime(54, t + 0.075);
      o.frequency.exponentialRampToValueAtTime(43, t + 0.42);
      g.gain.setValueAtTime(0.95, t);
      g.gain.setValueAtTime(0.95, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
      o.connect(g); o.start(t); o.stop(t + 0.46);
      const c = gain(0, drums); c.gain.setValueAtTime(0.22, t); c.gain.exponentialRampToValueAtTime(0.001, t + 0.012);
      burst(t, 0.015, filter('highpass', 1800, 0.7, c));
      // duck everything musical under the kick
      music.gain.cancelScheduledValues(t);
      music.gain.setValueAtTime(0.28, t);
      music.gain.setTargetAtTime(1, t + 0.04, 0.085);
    },
    clap(t) {
      const g = gain(0, drums);
      for (let i = 0; i < 3; i++) {
        g.gain.setValueAtTime(0.5, t + i * 0.011);
        g.gain.exponentialRampToValueAtTime(0.07, t + i * 0.011 + 0.009);
      }
      g.gain.setValueAtTime(0.46, t + 0.033);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      const bp = filter('bandpass', 1250, 1.1, g);
      burst(t, 0.26, filter('highpass', 650, 0.7, bp));
      g.connect(gain(0.22, send));
    },
    hat(t, step) {
      const v = (step & 3) === 3 ? 0.2 : 0.14;
      const g = gain(0, drums);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      burst(t, 0.06, filter('highpass', 7800, 0.9, g));
    },
    ohat(t, step, stepDur) {
      const len = Math.min(0.3, stepDur * 1.9);
      const g = gain(0, drums);
      g.gain.setValueAtTime(0.105, t); g.gain.setTargetAtTime(0, t + len * 0.4, len * 0.2);
      const hp = filter('highpass', 6200, 0.8, g);
      burst(t, len + 0.1, filter('peaking', 9500, 1.5, hp));
    },
    bass(t, step, stepDur, note = 0) {
      const f = 55 * 2 ** (SCALE[note][1] / 12);
      const len = Math.min(0.26, stepDur * 1.7);
      const g = gain(0, music);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.44, t + 0.006);
      g.gain.setValueAtTime(0.44, t + len * 0.5); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      const lp = filter('lowpass', 900, 5, g);
      lp.frequency.setValueAtTime(1100, t); lp.frequency.exponentialRampToValueAtTime(170, t + len * 0.8);
      const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = f;
      const sub = ctx.createOscillator(); sub.frequency.value = f;
      saw.connect(gain(0.55, lp)); sub.connect(gain(0.9, g));
      for (const o of [saw, sub]) { o.start(t); o.stop(t + len + 0.02); }
    },
    stab(t) {
      const g = gain(0, music);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      g.connect(gain(0.6, send));
      const lp = filter('lowpass', 2600, 2.2, g);
      lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(480, t + 0.26);
      for (const m of STAB) for (const cents of [-8, 8]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = cents;
        o.connect(lp); o.start(t); o.stop(t + 0.36);
      }
    },
  };

  return {
    out, analyser,
    setTempo(bpm) { echo.delayTime.value = 45 / bpm; },   // three 16ths
    hit(track, t, step, stepDur, note) { voices[track](t, step, stepDur, note); },
  };
}

// Play one step of the pattern on an engine at time t.
function playStep(engine, i, t, stepDur) {
  for (const k in beat.pattern) if (beat.pattern[k][i]) engine.hit(k, t, i, stepDur, beat.notes[i]);
}

// Render `bars` of the current pattern without a sound card. Used by the test page.
export async function renderOffline(bars = 2, only = null) {
  const stepDur = 15 / beat.bpm, rate = 44100;
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * (bars * 16 * stepDur + 0.5)), rate);
  const engine = createEngine(ctx); engine.setTempo(beat.bpm);
  for (let n = 0; n < bars * 16; n++) {
    const t = 0.02 + n * stepDur + (n & 1 ? beat.swing * stepDur : 0), i = n % 16;
    if (only) { if (beat.pattern[only][i]) engine.hit(only, t, i, stepDur, beat.notes[i]); } else playStep(engine, i, t, stepDur);
  }
  const d = (await ctx.startRendering()).getChannelData(0);
  let peak = 0, sq = 0;
  for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sq += a * a; }
  return { peak, rms: Math.sqrt(sq / d.length), seconds: d.length / rate };
}

// ───────────────────────── the page ─────────────────────────
export default function init(root) {
  if (!root) return;
  let ctx = null, engine = null, timer = 0, next = 0, latency = 0, preset = 'house';
  const cells = {};                       // track -> [16 buttons]
  const noteCells = [];

  // ── build ──
  root.classList.add('mc');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Drum machine: sixteen steps, six tracks');
  root.tabIndex = 0;

  const scope = el('canvas', { class: 'mc-scope', 'aria-hidden': 'true' });
  const playBtn = el('button', { class: 'mc-play cap', type: 'button', 'aria-pressed': 'false', text: 'play' });
  const stepper = (label, get, set, fmt, lo, hi, inc) => {
    const val = el('span', { class: 'mc-val', text: fmt(get()) });
    const put = (v) => { set(clamp(v, lo, hi)); val.textContent = fmt(get()); };
    const btn = (sign, name) => el('button', { type: 'button', 'aria-label': `${label} ${name}`, text: sign < 0 ? '−' : '+', onclick: () => put(get() + sign * inc) });
    // drag the number sideways to change it
    let x0 = null, v0 = 0;
    val.addEventListener('pointerdown', (e) => { x0 = e.clientX; v0 = get(); val.setPointerCapture(e.pointerId); });
    val.addEventListener('pointermove', (e) => { if (x0 != null) put(v0 + Math.round((e.clientX - x0) / 6) * inc); });
    val.addEventListener('pointerup', () => { x0 = null; });
    val.addEventListener('pointercancel', () => { x0 = null; });
    const node = el('span', { class: 'mc-step' }, el('span', { class: 'mc-key', text: label }), btn(-1, 'down'), val, btn(1, 'up'));
    node.refresh = () => { val.textContent = fmt(get()); };
    return node;
  };
  const bpmCtl = stepper('bpm', () => beat.bpm, (v) => { beat.setBpm(v); engine?.setTempo(v); }, (v) => String(Math.round(v)), 100, 140, 1);
  const swingCtl = stepper('swing', () => Math.round(beat.swing * 100), (v) => { beat.swing = v / 100; }, (v) => `${String(v).padStart(2, '0')}%`, 0, 40, 2);
  const readout = el('span', { class: 'mc-read', 'aria-hidden': 'true', text: '01/16' });
  const top = el('div', { class: 'mc-top cap' }, playBtn, bpmCtl, swingCtl, readout);

  const mark = el('span', { class: 'mc-mark', 'aria-hidden': 'true' });
  const ruler = el('div', { class: 'mc-row mc-ruler cap', 'aria-hidden': 'true' }, el('span', { class: 'mc-label' }));
  const grid = el('div', { class: 'mc-grid' }, ruler);
  const groupsOf = (make) => [0, 1, 2, 3].map((g) => el('span', { class: 'mc-group' }, [0, 1, 2, 3].map((j) => make(g * 4 + j))));
  ruler.append(...groupsOf((i) => el('span', { class: 'mc-num', text: i % 4 === 0 ? String(i + 1) : '' })));
  ruler.append(mark);

  const addRow = (key, label) => {
    cells[key] = [];
    const r = el('div', { class: 'mc-row', 'data-track': key }, el('span', { class: 'mc-label cap', text: label, 'aria-hidden': 'true' }));
    r.append(...groupsOf((i) => {
      const b = el('button', { class: 'mc-cell', type: 'button', 'data-track': key, 'data-i': i, 'aria-label': `${label === 'open' ? 'open hat' : label}, step ${i + 1}`, 'aria-pressed': 'false' });
      cells[key][i] = b; return b;
    }));
    grid.append(r);
  };
  for (const [key, label] of TRACKS) {
    addRow(key, label);
    if (key === 'bass') {
      const r = el('div', { class: 'mc-row mc-notes cap' }, el('span', { class: 'mc-label', text: 'note', 'aria-hidden': 'true' }));
      r.append(...groupsOf((i) => {
        const b = el('button', { class: 'mc-note', type: 'button', 'data-i': i });
        b.addEventListener('click', () => { if (!beat.pattern.bass[i]) return; beat.notes[i] = (beat.notes[i] + 1) % SCALE.length; paint(); });
        noteCells[i] = b; return b;
      }));
      grid.append(r);
    }
  }

  const presetBtns = Object.keys(PRESETS).map((name) => el('button', { type: 'button', 'data-preset': name, 'aria-pressed': 'false', text: name, onclick: () => load(name) }));
  const bottom = el('div', { class: 'mc-bottom cap' },
    el('span', { class: 'mc-set' }, el('span', { class: 'mc-key', text: 'pattern' }), presetBtns),
    el('span', { class: 'mc-set' },
      el('button', { type: 'button', text: 'clear', onclick: () => { for (const k in beat.pattern) beat.pattern[k].fill(0); paint(); } }),
      el('button', { type: 'button', text: 'reset', onclick: () => load(preset) })));
  root.append(scope, top, grid, bottom);

  // ── state -> page ──
  function paint() {
    for (const k in cells) cells[k].forEach((b, i) => b.setAttribute('aria-pressed', beat.pattern[k][i] ? 'true' : 'false'));
    noteCells.forEach((b, i) => {
      const on = !!beat.pattern.bass[i], name = SCALE[beat.notes[i]][0];
      b.textContent = on ? name : '·';
      b.disabled = !on; b.classList.toggle('on', on);
      b.setAttribute('aria-label', on ? `bass note on step ${i + 1}: ${name}. Press to change.` : `step ${i + 1}: no bass note`);
    });
    presetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === preset ? 'true' : 'false'));
  }
  function load(name) {
    const p = PRESETS[name]; preset = name;
    for (const k in beat.pattern) row(p[k]).forEach((v, i) => { beat.pattern[k][i] = v; });
    noteRow(p.notes).forEach((v, i) => { beat.notes[i] = v; });
    beat.swing = p.swing; beat.setBpm(p.bpm); engine?.setTempo(p.bpm);
    bpmCtl.refresh(); swingCtl.refresh(); paint();
  }
  const set = (key, i, v) => { if (!!beat.pattern[key][i] === v) return; beat.pattern[key][i] = v ? 1 : 0; paint(); };

  // ── painting cells: press toggles, drag carries the same value across ──
  let brush = null, moved = false;
  const cellAt = (e) => { const n = document.elementFromPoint(e.clientX, e.clientY); return n && n.classList.contains('mc-cell') && grid.contains(n) ? n : null; };
  grid.addEventListener('pointerdown', (e) => {
    const c = e.target.closest?.('.mc-cell'); if (!c || e.button > 0) return;
    brush = !beat.pattern[c.dataset.track][+c.dataset.i]; moved = true;
    set(c.dataset.track, +c.dataset.i, brush);
  });
  addEventListener('pointermove', (e) => { if (brush == null) return; const c = cellAt(e); if (c) set(c.dataset.track, +c.dataset.i, brush); });
  const lift = () => { brush = null; setTimeout(() => { moved = false; }, 0); };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  // keyboard (and anything else that clicks without a pointer)
  grid.addEventListener('click', (e) => {
    const c = e.target.closest?.('.mc-cell'); if (!c) return;
    if (moved) { moved = false; return; }
    set(c.dataset.track, +c.dataset.i, !beat.pattern[c.dataset.track][+c.dataset.i]);
  });
  root.addEventListener('keydown', (e) => {
    const c = e.target.closest?.('.mc-cell');
    if (c && e.key.startsWith('Arrow')) {
      const keys = TRACKS.map((t) => t[0]); let r = keys.indexOf(c.dataset.track), i = +c.dataset.i;
      if (e.key === 'ArrowLeft') i = (i + 15) % 16; else if (e.key === 'ArrowRight') i = (i + 1) % 16;
      else if (e.key === 'ArrowUp') r = Math.max(0, r - 1); else r = Math.min(keys.length - 1, r + 1);
      cells[keys[r]][i].focus(); e.preventDefault();
    } else if (e.key === ' ' && e.target === root) { toggle(); e.preventDefault(); }
  });

  // ── transport ──
  function pump() {
    const stepDur = 15 / beat.bpm;
    for (;;) {
      const t = beat.when(next) + latency + (next & 1 ? beat.swing * stepDur : 0);
      if (t > ctx.currentTime + 0.14) break;
      if (t > ctx.currentTime - 0.03) playStep(engine, next % 16, Math.max(t, ctx.currentTime + 0.002), stepDur);
      next++;
    }
  }
  async function start() {
    if (beat.playing) return;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      engine = createEngine(ctx); engine.setTempo(beat.bpm);
    }
    await ctx.resume();
    latency = clamp((ctx.outputLatency || 0) + (ctx.baseLatency || 0), 0, 0.25);
    engine.out.gain.cancelScheduledValues(ctx.currentTime);
    engine.out.gain.setValueAtTime(0, ctx.currentTime);
    engine.out.gain.linearRampToValueAtTime(0.72, ctx.currentTime + 0.02);
    beat.setClock(() => ctx.currentTime - latency);
    beat.restart(0.09 + latency); next = 0;      // begin on the one
    beat.setPlaying(true);
    pump(); timer = setInterval(pump, 25);
    playBtn.textContent = 'stop'; playBtn.setAttribute('aria-pressed', 'true'); root.classList.add('playing');
  }
  function stop() {
    if (!beat.playing) return;
    clearInterval(timer);
    beat.setClock(() => performance.now() / 1000);
    beat.setPlaying(false);
    // fade, let what is already scheduled pass in silence, then sleep
    const t = ctx.currentTime;
    engine.out.gain.cancelScheduledValues(t); engine.out.gain.setValueAtTime(engine.out.gain.value, t); engine.out.gain.linearRampToValueAtTime(0, t + 0.03);
    setTimeout(() => { if (!beat.playing) ctx.suspend(); }, 260);
    playBtn.textContent = 'play'; playBtn.setAttribute('aria-pressed', 'false'); root.classList.remove('playing');
  }
  const toggle = () => (beat.playing ? stop() : start());
  playBtn.addEventListener('click', toggle);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  // ── playhead and scope ──
  let shown = -1;
  const wave = new Uint8Array(2048);
  const g2 = scope.getContext('2d');
  function drawScope() {
    const { w, h, dpr } = fitCanvas(scope);
    g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.clearRect(0, 0, w, h);
    g2.strokeStyle = INK; g2.lineWidth = 1; g2.beginPath();
    const y0 = Math.round(h / 2) + 0.5;
    if (beat.playing && engine?.analyser && !reducedMotion) {
      engine.analyser.getByteTimeDomainData(wave);
      const n = 1024, amp = h * 0.8;
      for (let i = 0; i <= n; i++) { const y = y0 + clamp((wave[i * 2 - (i === n)] - 128) / 128, -0.6, 0.6) * amp; i ? g2.lineTo(i / n * w, y) : g2.moveTo(0, y); }
    } else { g2.moveTo(0, y0); g2.lineTo(w, y0); }
    g2.stroke();
  }
  loopWhileVisible(root, () => {
    const s = beat.step();
    if (s !== shown) {
      if (shown >= 0) for (const k in cells) cells[k][shown].classList.remove('now');
      for (const k in cells) cells[k][s].classList.add('now');
      const ref = cells.kick[s], box = ruler.getBoundingClientRect(), r = ref.getBoundingClientRect();
      mark.style.transform = `translateX(${(r.left - box.left + r.width / 2).toFixed(1)}px)`;
      shown = s;
      readout.textContent = `${String(s + 1).padStart(2, '0')}/16 · bar ${String(Math.max(0, Math.floor(beat.time() / 4)) + 1).padStart(3, '0')}`;
    }
    drawScope();
  });

  paint(); drawScope();
  return { start, stop };
}
