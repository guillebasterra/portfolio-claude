// Lettering written with a paint pen. No font: every letter is a few pen
// strokes, drawn onto a canvas the way a hand would, with a blob where the
// tip first touches down and a wobble that is never the same twice.
//
//   <h2 data-hand>Work</h2>              one line, sized by the element's font-size
//   <h1 data-hand data-lines="Guillermo|Basterra" data-fit>…</h1>   several lines, scaled to fit the width
//
// The element keeps its text for screen readers and search; the canvas is decoration.
import { rng, noise1, reducedMotion, onceVisible, clamp } from './util.js';

// Units: baseline y=0, x-height 1, ascenders and capitals 1.7, descenders -0.7. y is up.
const arc = (cx, cy, rx, ry, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});
const G = {
  a: { w: 1.12, s: [[...arc(0.47, 0.5, 0.42, 0.5, 55, 395), [0.9, 0.98], [0.9, 0.98], [0.9, 0.12], [1.02, 0]]] },
  c: { w: 0.95, s: [arc(0.5, 0.5, 0.45, 0.5, 50, 310)] },
  d: { w: 1.14, s: [[...arc(0.47, 0.5, 0.42, 0.5, 60, 395), [0.9, 1.72], [0.9, 1.72], [0.9, 0.12], [1.02, 0]]] },
  e: { w: 1.04, s: [[[0.1, 0.5], [0.5, 0.53], [0.9, 0.6], ...arc(0.5, 0.5, 0.42, 0.5, 20, 318)]] },
  g: { w: 1.12, s: [[...arc(0.47, 0.5, 0.42, 0.5, 55, 395), [0.9, 1.0], [0.9, 1.0], [0.9, -0.3], [0.72, -0.66], [0.4, -0.72], [0.12, -0.5]]] },
  h: { w: 1.04, s: [[[0.12, 1.72], [0.1, 0]], [[0.1, 0.6], [0.3, 0.93], [0.58, 0.98], [0.8, 0.74], [0.84, 0]]] },
  i: { w: 0.42, s: [[[0.16, 1.0], [0.15, 0]], [[0.15, 1.46], [0.17, 1.42]]] },
  k: { w: 0.95, s: [[[0.12, 1.72], [0.1, 0]], [[0.76, 1.0], [0.14, 0.42]], [[0.34, 0.6], [0.82, 0]]] },
  l: { w: 0.46, s: [[[0.16, 1.72], [0.14, 0.14], [0.28, 0]]] },
  m: { w: 1.42, s: [[[0.1, 1.0], [0.1, 0]], [[0.1, 0.62], [0.3, 0.95], [0.52, 0.94], [0.62, 0.7], [0.62, 0]], [[0.62, 0.62], [0.82, 0.95], [1.04, 0.94], [1.14, 0.7], [1.16, 0]]] },
  n: { w: 1.04, s: [[[0.1, 1.0], [0.1, 0]], [[0.1, 0.6], [0.32, 0.94], [0.6, 0.96], [0.8, 0.72], [0.83, 0]]] },
  o: { w: 1.04, s: [arc(0.5, 0.5, 0.44, 0.5, 80, 455)] },
  p: { w: 1.08, s: [[[0.1, 1.0], [0.1, -0.7]], [[0.1, 0.72], ...arc(0.5, 0.5, 0.42, 0.5, 140, -150)]] },
  r: { w: 0.8, s: [[[0.1, 1.0], [0.1, 0]], [[0.1, 0.58], [0.3, 0.92], [0.54, 1.0], [0.72, 0.9]]] },
  s: { w: 0.92, s: [[[0.78, 0.84], [0.5, 1.0], [0.2, 0.84], [0.26, 0.6], [0.6, 0.44], [0.78, 0.22], [0.5, 0], [0.14, 0.16]]] },
  t: { w: 0.8, s: [[[0.36, 1.5], [0.35, 0.16], [0.5, 0], [0.7, 0.06]], [[0.04, 1.0], [0.74, 1.02]]] },
  u: { w: 1.06, s: [[[0.1, 1.0], [0.1, 0.3], [0.3, 0.03], [0.58, 0.06], [0.8, 0.36], [0.82, 1.0]], [[0.82, 1.0], [0.82, 0.12], [0.93, 0]]] },
  w: { w: 1.3, s: [[[0.05, 1.0], [0.32, 0], [0.32, 0], [0.62, 0.86], [0.62, 0.86], [0.92, 0], [0.92, 0], [1.22, 1.0]]] },
  B: { w: 1.3, s: [[[0.16, 1.7], [0.14, 0]], [[0.1, 1.68], [0.68, 1.7], [1.0, 1.45], [0.95, 1.06], [0.6, 0.9], [0.2, 0.9], [0.2, 0.9], [0.72, 0.88], [1.1, 0.6], [1.08, 0.22], [0.7, 0], [0.1, 0.02]]] },
  C: { w: 1.5, s: [arc(0.76, 0.85, 0.68, 0.87, 45, 315)] },
  D: { w: 1.5, s: [[[0.16, 1.7], [0.14, 0]], [[0.08, 1.68], [0.68, 1.68], [1.2, 1.3], [1.3, 0.8], [1.15, 0.3], [0.7, 0.02], [0.08, 0.02]]] },
  G: { w: 1.72, s: [[...arc(0.78, 0.85, 0.7, 0.87, 50, 352), [1.48, 0.82], [1.48, 0.82], [0.86, 0.8]]] },
  P: { w: 1.2, s: [[[0.16, 1.7], [0.14, 0]], [[0.08, 1.68], [0.68, 1.7], [1.02, 1.45], [1.0, 1.02], [0.65, 0.8], [0.14, 0.8]]] },
  S: { w: 1.2, s: [[[1.0, 1.45], [0.65, 1.72], [0.25, 1.5], [0.25, 1.1], [0.6, 0.88], [0.98, 0.6], [1.0, 0.25], [0.6, 0], [0.12, 0.25]]] },
  W: { w: 1.78, s: [[[0.05, 1.7], [0.46, 0], [0.46, 0], [0.86, 1.3], [0.86, 1.3], [1.26, 0], [1.26, 0], [1.68, 1.7]]] },
};
const GAP = 0.13, SPACE = 0.6, LINE = 2.25, TOP = 1.95, BOTTOM = 0.85, PEN = 0.2; // pen: tip width in units

// Catmull-Rom through the points; a doubled point makes a corner.
function smoothed(pts, step = 0.035) {
  const out = [], P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); if (len < 1e-6) continue;
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// Lay the lines out and turn them into pen strokes: lists of [x, y, pressure] in units, y down.
function compose(lines, seed) {
  const r = rng(seed), strokes = []; let width = 0;
  lines.forEach((line, li) => {
    let x = 0.15 + (li ? r.range(0.2, 0.9) : 0); const base = TOP + li * LINE;
    let drift = 0;
    for (const ch of line) {
      if (ch === ' ') { x += SPACE; continue; }
      const g = G[ch] || G[ch.toLowerCase()] || G[ch.toUpperCase()]; if (!g) continue;
      drift = drift * 0.6 + r.range(-0.07, 0.07);
      const sc = r.range(0.95, 1.06), rot = r.range(-0.05, 0.04) - 0.03, sh = 0.17 + r.range(-0.05, 0.05);
      const wob = noise1(Math.floor(r() * 1e6)), cs = Math.cos(rot), sn = Math.sin(rot);
      for (const s of g.s) {
        const dx = r.range(-0.025, 0.025), dy = r.range(-0.025, 0.025), press = r.range(0.9, 1.1);
        const pts = smoothed(s).map(([px, py], i, a) => {
          const wx = wob(i * 0.11) * 0.03, wy = wob(i * 0.11 + 50) * 0.03;
          let gx = (px * 0.88 + py * sh + dx + wx) * sc, gy = (py + dy + wy) * sc;
          const t = i / Math.max(1, a.length - 1);
          // heavier where the tip lands, lighter as it lifts
          const p = press * (1 + 0.32 * Math.exp(-t * a.length * 0.22) - 0.14 * Math.max(0, (t - 0.86) / 0.14)) * (0.96 + 0.08 * wob(i * 0.07 + 9));
          return [x + gx * cs - gy * sn, base + drift - (gx * sn + gy * cs), p];
        });
        strokes.push(pts);
      }
      x += g.w * 0.88 * sc + GAP + r.range(-0.05, 0.05);
    }
    width = Math.max(width, x);
  });
  return { strokes, width: width + 0.2, height: TOP + (lines.length - 1) * LINE + BOTTOM };
}

export function write(el) {
  const lines = (el.dataset.lines || el.textContent.trim()).split('|');
  const label = lines.join(' ');
  let seed = 7; for (const c of label) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const art = compose(lines, seed);
  el.textContent = '';
  const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = label;
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.className = 'hand';
  el.append(sr, cv); el.classList.add('handed');
  const ctx = cv.getContext('2d');
  const total = art.strokes.reduce((n, s) => n + s.length, 0);
  let unit = 1, shown = reducedMotion ? total : 0, started = false, raf = 0;

  function size() {
    const fit = el.hasAttribute('data-fit');
    const fs = parseFloat(getComputedStyle(el).fontSize);
    unit = fit ? Math.min(el.clientWidth / art.width, fs / 1.0) : fs / 1.7; // font-size = capital height (or x-height cap when fitting)
    if (!fit) unit = Math.min(unit, (el.parentElement.clientWidth || 1e4) / art.width);
    const w = Math.ceil(art.width * unit), h = Math.ceil(art.height * unit), dpr = Math.min(devicePixelRatio || 1, 2);
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, 0, 0);
    draw();
  }
  function draw() {
    ctx.clearRect(0, 0, art.width, art.height);
    ctx.fillStyle = getComputedStyle(el).color;
    let left = Math.floor(shown);
    for (const s of art.strokes) {
      if (left <= 0) break;
      const n = Math.min(s.length, left); left -= s.length;
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const [x, y, p] = s[i], rad = PEN * 0.5 * p; ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 6.2832); }
      ctx.fill();
    }
  }
  function play() {
    if (started) return; started = true;
    if (reducedMotion) return;
    const speed = Math.max(total / 1.5, 260); // points per second: a word takes about a second and a half at most
    let last = 0;
    const tick = (ms) => { const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0; last = ms; shown = Math.min(total, shown + speed * dt); draw(); if (shown < total) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  new ResizeObserver(size).observe(el.hasAttribute('data-fit') ? el : el.parentElement);
  size();
  onceVisible(el, () => setTimeout(play, +el.dataset.delay || 0), '0px 0px -6% 0px');
  // the hero changes ink colour with the time of day
  new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  return { draw, play };
}

export default function init(doc = document) { doc.querySelectorAll('[data-hand]').forEach(write); }
