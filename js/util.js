// Shared helpers. Every module imports from here so the page draws with one hand.

export const PAPER = '#F5F5EF';
export const INK = '#312F28';
export const SOFT = '#77726A';
export const MUTED = '#A7A199';
export const RED = '#C82B18';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Seeded random numbers (mulberry32). rng() -> [0, 1).
export function rng(seed = 1) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += f(); return (u - 2) / 2; };
  return f;
}

// A number that changes once a day: plants and other grown things use it as a seed.
export function daySeed(extra = 0) {
  const d = new Date();
  return (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) * 31 + extra;
}

// Smooth 1D value noise, for wobble.
export function noise1(seed = 1) {
  const r = rng(seed); const v = Array.from({ length: 256 }, () => r() * 2 - 1);
  return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(v[i & 255], v[(i + 1) & 255], u); };
}

// Turn a polyline into an SVG path that looks drawn by hand: points are nudged
// off the true line, then joined with quadratic curves through midpoints.
// pts: [[x, y], ...]. amount: px of wobble. Returns a path "d" string.
export function handPath(pts, r = Math.random, amount = 0.6, closed = false) {
  if (pts.length < 2) return '';
  const p = pts.map(([x, y], i) => (i === 0 || i === pts.length - 1) && !closed
    ? [x, y] : [x + (r() - 0.5) * 2 * amount, y + (r() - 0.5) * 2 * amount]);
  const f = (n) => n.toFixed(1);
  if (closed) {
    const n = p.length; let d = '';
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      d += i === 0 ? `M${f((p[n - 1][0] + a[0]) / 2)} ${f((p[n - 1][1] + a[1]) / 2)}Q${f(a[0])} ${f(a[1])} ${f(mx)} ${f(my)}` : `Q${f(a[0])} ${f(a[1])} ${f(mx)} ${f(my)}`;
    }
    return d + 'Z';
  }
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
    d += `Q${f(p[i][0])} ${f(p[i][1])} ${f(mx)} ${f(my)}`;
  }
  const l = p[p.length - 1];
  return d + `L${f(l[0])} ${f(l[1])}`;
}

// Size a canvas to its CSS box at device resolution. Returns {w, h, dpr} in CSS px.
export function fitCanvas(canvas, maxDpr = 2) {
  const dpr = Math.min(devicePixelRatio || 1, maxDpr);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  return { w, h, dpr };
}

// Run `frame(t, dt)` every animation frame, but only while `el` is on screen
// and the tab is visible. t and dt are in seconds. Returns {stop()}.
export function loopWhileVisible(el, frame, margin = '100px') {
  let on = false, raf = 0, last = 0;
  const tick = (ms) => { const t = ms / 1000; const dt = Math.min(0.05, last ? t - last : 0.016); last = t; frame(t, dt); raf = requestAnimationFrame(tick); };
  const set = (v) => { if (v === on) return; on = v; cancelAnimationFrame(raf); last = 0; if (on) raf = requestAnimationFrame(tick); };
  let inView = false;
  const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; set(inView && !document.hidden); }, { rootMargin: margin });
  io.observe(el);
  const vis = () => set(inView && !document.hidden);
  document.addEventListener('visibilitychange', vis);
  return { stop() { io.disconnect(); document.removeEventListener('visibilitychange', vis); set(false); } };
}

// Call `fn(el)` once, the first time `el` comes on screen.
export function onceVisible(el, fn, margin = '0px 0px -10% 0px') {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); fn(el); } }, { rootMargin: margin });
  io.observe(el);
}

export const loadJSON = (path) => fetch(new URL(path, document.baseURI)).then((r) => r.json());

export function el(tag, attrs = {}, ...kids) {
  const n = tag === 'svg' || attrs.svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'svg' || v == null || v === false) continue;
    if (k === 'class') n.setAttribute('class', v); else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
}
