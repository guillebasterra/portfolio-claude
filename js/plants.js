// Plants in the margins. Each one is generated from a seed that changes daily,
// laid down as pen strokes, and drawn in as the visitor scrolls past.
//
//   <div class="plant" data-plant="grass|fig|vine|fern" data-seed="3"
//        [data-root="bottom|bottom-left|bottom-right|left|right|top-left|top-right|top"]
//        [data-label] [data-accent] [data-grown]></div>
//
// The box is sized by --pw / --ph (see css/plants.css) and positioned by the page.

import { rng, daySeed, noise1, el, reducedMotion, clamp, lerp } from './util.js';

const TAU = Math.PI * 2, D = Math.PI / 180;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const toward = (a, t, k) => a + wrap(t - a) * k;
const DOWN = 90 * D;

function chaikin(pts, it = 2, closed = false) {
  let p = pts;
  for (let k = 0; k < it; k++) {
    const q = [], n = p.length;
    if (!closed) q.push(p[0]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = p[i], b = p[(i + 1) % n];
      q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]);
    }
    if (!closed) q.push(p[n - 1]);
    p = q;
  }
  return p;
}

// Local frame -> world: u runs along `ang`, v across it (to the right of travel in screen space).
const frame = (o, ang, q = 1) => { const c = Math.cos(ang), s = Math.sin(ang); return (u, v) => [o[0] + u * c - v * q * s, o[1] + u * s + v * q * c]; };

// Walk a curve: start, heading, length, steps, and a function giving the turn (radians) spread over the walk.
function walk(o, ang, len, steps, turn) {
  const pts = [o.slice()], angs = [ang]; let x = o[0], y = o[1], a = ang; const ds = len / steps;
  for (let i = 1; i <= steps; i++) { a += turn(i / steps, i); x += Math.cos(a) * ds; y += Math.sin(a) * ds; pts.push([x, y]); angs.push(a); }
  return { pts, angs };
}
const offset = (pts, angs, d) => pts.map((p, i) => { const a = angs[i], dd = typeof d === 'function' ? d(i / (pts.length - 1)) : d; return [p[0] - Math.sin(a) * dd, p[1] + Math.cos(a) * dd]; });

class Sketch {
  constructor(seed) { this.r = rng(seed); this.n = noise1(seed + 17); this.k = 0; this.strokes = []; }
  // A pen line. sm: Chaikin passes for sparse control points. wob: px the hand strays.
  line(pts, { w = 1, at = 0, dur = .08, wob = .45, sm = 0, red = false } = {}) {
    if (pts.length < 2) return;
    let p = sm ? chaikin(pts, sm) : pts;
    const k = (this.k += 7.31), n = this.n; let s = 0;
    p = p.map((q, i) => {
      if (i === 0) return q;
      const a = p[i - 1], dx = q[0] - a[0], dy = q[1] - a[1], d = Math.hypot(dx, dy) || 1; s += d;
      const ease = Math.min(1, s / 6), o = n(s * .045 + k) * wob * ease, o2 = n(s * .19 + k * 3) * wob * .35 * ease;
      return [q[0] - dy / d * (o + o2), q[1] + dx / d * (o + o2)];
    });
    this.strokes.push({ pts: p, w: w * (.86 + this.r() * .3), at, dur, red });
  }
  fill(pts, at = 0) { this.strokes.push({ pts, fill: true, at, dur: 0 }); }
  // Short parallel strokes, the way a pen shades.
  hatch(lines, o) { for (const l of lines) this.line(l, { w: .7, wob: .25, dur: .025, ...o, at: (o.at || 0) + (o.step || .006) * lines.indexOf(l) }); }
}

// ───────────────────────────── dune grass ─────────────────────────────
function grass(S, W, H, opt) {
  const r = S.r, u = clamp(H / 190, .6, 1.5), bw = 9 * u;
  // the ground first: a broken line, a few grains
  for (const side of [-1, 1]) {
    let x = side * bw * (1.2 + r());
    for (let i = 0; i < 2; i++) { const l = (8 + r() * 26) * u, y = r.range(-1, 2.5) * u; S.line([[x, y], [x + side * l * .5, y + r.range(-.8, .8)], [x + side * l, y + r.range(-.6, .6)]], { w: .8, at: i * .02, dur: .04, sm: 1 }); x += side * (l + (5 + r() * 14) * u); }
  }
  for (let i = 0; i < 7; i++) { const x = r.range(-70, 70) * u, y = r.range(1.5, 7) * u; S.line([[x, y], [x + 1.4, y + .3]], { w: .9, at: .05 + i * .008, dur: .01, wob: 0 }); }

  const n = 10 + Math.floor(r() * 4), blades = [];
  for (let i = 0; i < n; i++) {
    const x0 = r.gauss() * bw, lean = clamp(x0 / bw, -1.5, 1.5) * 13 + r.gauss() * 17;
    const sign = Math.abs(lean) < 5 ? (r() < .5 ? -1 : 1) : Math.sign(lean);
    blades.push({ x0, lean, sign, L: H * lerp(.38, .9, r()), bend: (22 + r() * r() * 110) * sign, kink: r() < .12 ? .5 + r() * .25 : 0 });
  }
  blades.sort((a, b) => a.L - b.L);            // short ones in front, drawn last
  blades.reverse();
  const wide = new Set([n - 1, n - 2, n - 4, n - 6]);
  blades.forEach((b, i) => {
    const m = 30, kinkStep = b.kink ? Math.round(b.kink * m) : -1, kinkA = (28 + r() * 30) * b.sign * D;
    const { pts, angs } = walk([b.x0, 0], (-90 + b.lean) * D, b.L, m, (t, k) => (k === kinkStep ? kinkA : 0) + b.bend * D * 2.6 * Math.pow(t, 1.6) / m * (b.kink && k > kinkStep ? .5 : 1));
    const at = .08 + r() * .22, dur = .22 + .22 * b.L / H;
    if (wide.has(i) && !b.kink) {
      const hw = (2 + r() * 1.6) * u, f = (t) => hw * Math.pow(1 - t, .65) * Math.min(1, .45 + t * 4);
      const A = offset(pts, angs, f), B = offset(pts, angs, (t) => -f(t));
      S.fill([...A, ...B.slice().reverse()], at);
      S.line(A, { w: 1.05, at, dur }); S.line(B.slice(0, m - 1), { w: .9, at: at + .03, dur });
      const a = Math.round(m * .08), z = Math.round(m * (.45 + r() * .25));
      S.line(pts.slice(a, z), { w: .6, at: at + dur * .8, dur: dur * .5, wob: .2 });
    } else if (b.kink) {
      S.line(pts.slice(0, kinkStep + 1), { w: 1, at, dur: dur * b.kink });
      S.line(pts.slice(kinkStep), { w: .9, at: at + dur * b.kink, dur: dur * (1 - b.kink) });
    } else S.line(pts, { w: .8 + r() * .35, at, dur });
  });

  // seed heads on straight culms
  const heads = 2 + (r() < .45 ? 1 : 0), redOne = opt.accent ? Math.floor(r() * heads) : -1;
  for (let h = 0; h < heads; h++) {
    const lean = (h - (heads - 1) / 2) * 9 + r.gauss() * 6, L = H * lerp(.86, 1.04, r()) * (h === 1 ? 1 : .9), m = 36;
    const { pts, angs } = walk([r.gauss() * bw * .5, 0], (-90 + lean) * D, L, m, () => Math.sign(lean || 1) * 11 * D / m);
    const at = .16 + h * .06, red = h === redOne, i0 = Math.round(m * .73);
    S.line(pts.slice(0, i0 + 2), { w: 1, at, dur: .34 });
    S.line(pts.slice(i0), { w: .9, at: at + .34, dur: .08, red });
    const k = 15 + Math.floor(r() * 5);
    for (let j = 0; j < k; j++) {
      const t = j / (k - 1), idx = i0 + (m - i0) * t, i = Math.min(m - 1, Math.floor(idx)), f = idx - i;
      const p = [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)], a = angs[i];
      const side = j % 2 ? 1 : -1, len = (2.5 + 8 * Math.pow(Math.sin(Math.PI * (.08 + .88 * t)), .8)) * u * (.8 + r() * .4), da = side * (20 + r() * 12) * D;
      const q = [p[0] + Math.cos(a + da) * len, p[1] + Math.sin(a + da) * len], c = [p[0] + Math.cos(a + da * 1.7) * len * .5, p[1] + Math.sin(a + da * 1.7) * len * .5];
      S.line([p, c, q], { w: .8, at: at + .42 + t * .14, dur: .03, sm: 1, wob: .2, red });
    }
  }
  // a little cast shadow, hatched
  const sh = [], dir = r() < .5 ? -1 : 1;
  for (let i = 0; i < 9; i++) { const x = dir * (bw * .6 + i * 3.4 * u), l = (7 - i * .45) * u; sh.push([[x, 1.5 * u], [x + dir * l * .8, 1.5 * u + l * .5]]); }
  S.hatch(sh, { at: .86 });
  return { root: [0, 0] };
}

// ───────────────────────────── fern ─────────────────────────────
function pinna(S, o, ang, len, curl, u, at, big) {
  const r = S.r;
  if (len < 5.5 * u) { const F = frame(o, ang); S.line([F(0, 0), F(len * .55, curl * len * .1), F(len, curl * len * .28)], { w: .8, at, dur: .02, sm: 1, wob: .15 }); return; }
  const F0 = frame(o, ang), bow = (s) => curl * s * s * len * .16, F = (s, v) => F0(s * len, v + bow(s));
  const wP = Math.min(len * .21, 5.2 * u), hw = (s) => wP * Math.pow(1 - s, .62) * (.82 + .18 * Math.min(1, s * 6));
  const m = clamp(Math.round(len / (4.2 * u)), 2, 8), up = [], lo = [];
  for (let i = 0; i < m; i++) {
    const s0 = i / m, s1 = (i + .55) / m, j = .85 + r() * .3;
    if (i) { up.push(F(s0, -hw(s0) * .42)); lo.push(F(s0 + .02, hw(s0) * .42)); }
    up.push(F(s1, -hw(s1) * j)); lo.push(F(s1 + .03, hw(s1) * j * .92));
  }
  S.line([F(0, 0), ...up, F(1.03, 0), ...lo.reverse(), F(.04, 0)], { w: .82, at, dur: .045, sm: 2, wob: .2 });
  if (big && len > 15 * u) S.line([F(.05, 0), F(.5, 0), F(.86, 0)], { w: .6, at: at + .3, dur: .02, sm: 1, wob: .15 });
}

function frond(S, base, lean, L, bend, at0, u, far) {
  const r = S.r, m = 44, sign = Math.sign(lean) || 1;
  const { pts, angs } = walk(base, (-90 + lean) * D, L, m, (t) => sign * bend * D * 1.9 * Math.pow(t, .9) / m);
  S.line(pts, { w: 1.25, at: at0, dur: .3, wob: .5 });
  S.line(offset(pts, angs, (t) => sign * 1.7 * u * (1 - t * 2.6)).slice(0, Math.round(m * .36)), { w: .8, at: at0 + .02, dur: .12 });
  for (let i = 0; i < 5; i++) { const k = 1 + Math.floor(r() * m * .16), p = pts[k], a = angs[k] + (r() < .5 ? 1 : -1) * (120 + r() * 30) * D; S.line([p, [p[0] + Math.cos(a) * 3 * u, p[1] + Math.sin(a) * 3 * u]], { w: .6, at: at0 + .32, dur: .01, wob: 0 }); }
  const np = clamp(Math.round(L / (8.6 * u)), 8, 19), Lp = L * .23;
  for (let j = 0; j < np; j++) {
    const tt = j / (np - 1);
    for (const side of [-1, 1]) {
      const t = clamp(.19 + .79 * Math.pow(tt, .92) + (side > 0 ? .5 * .79 / np : 0), 0, .995), idx = t * m, i = Math.min(m - 1, Math.floor(idx)), f = idx - i;
      const p = [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)];
      const env = Math.pow(Math.sin(Math.PI * Math.pow(.07 + .93 * tt, .58)), 1.15);
      const len = Lp * env * (side === far ? .7 : 1) * (.92 + r() * .16);
      const a = angs[i] + side * (74 - 34 * tt + r.range(-4, 4)) * D;
      pinna(S, p, a, len, -side, u, at0 + .06 + t * .3 + r() * .01, side !== far);
    }
  }
}

function fiddle(S, base, lean, h, u, at0, red) {
  const r = S.r, curl = Math.sign(lean) || 1, m = 22;
  const stem = walk(base, (-90 + lean) * D, h, m, () => -curl * 9 * D / m);
  const R0 = h * .17; let R = R0, a = stem.angs[m], p = stem.pts[m].slice(); const sp = [p.slice()], sa = [a], ds = 1.5 * u;
  for (let i = 0; i < 400 && R > R0 / 3.6; i++) { a += curl * ds / R; p = [p[0] + Math.cos(a) * ds, p[1] + Math.sin(a) * ds]; sp.push(p); sa.push(a); R *= Math.pow(.5, ds / (TAU * R0 * .42)); }
  const pts = [...stem.pts, ...sp.slice(1)], angs = [...stem.angs, ...sa.slice(1)], n = pts.length;
  S.line(pts, { w: 1.2, at: at0, dur: .26, wob: .3, red });
  const th = (t) => curl * 2.1 * u * Math.max(.25, 1 - t * 1.1);
  S.line(offset(pts, angs, th).slice(0, m + Math.round(sp.length * .45)), { w: .85, at: at0 + .04, dur: .22, wob: .3, red });
  for (let i = 0; i < 9; i++) { const k = 2 + Math.floor(r() * m * .9), q = pts[k], aa = angs[k] - curl * (115 + r() * 40) * D, l = (2.2 + r() * 2.2) * u; S.line([q, [q[0] + Math.cos(aa) * l, q[1] + Math.sin(aa) * l]], { w: .6, at: at0 + .3 + i * .004, dur: .01, wob: 0 }); }
  for (let i = 0; i < 4; i++) { const k = m + Math.round((sp.length - 1) * (.1 + i * .16)), q = pts[Math.min(n - 1, k)], aa = angs[Math.min(n - 1, k)] + curl * 80 * D, l = (4 - i * .45) * u; S.line([q, [q[0] + Math.cos(aa) * l * .6 + Math.cos(aa - curl * .9) * l * .3, q[1] + Math.sin(aa) * l * .6 + Math.sin(aa - curl * .9) * l * .3], [q[0] + Math.cos(aa - curl * .7) * l, q[1] + Math.sin(aa - curl * .7) * l]], { w: .7, at: at0 + .27 + i * .008, dur: .015, sm: 1, wob: 0, red }); }
}

function fern(S, W, H, opt) {
  const r = S.r, u = clamp(H / 250, .6, 1.5), flip = r() < .5 ? -1 : 1;
  const three = r() < .4;
  frond(S, [-2 * u * flip, 0], -flip * (8 + r() * 8), H * lerp(.84, .98, r()), 28 + r() * 14, .04, u, 1 * -flip);
  frond(S, [2 * u * flip, 0], flip * (14 + r() * 10), H * lerp(.54, .7, r()), 34 + r() * 16, .14, u, 1 * flip);
  if (three) frond(S, [5 * u * flip, 0], flip * (40 + r() * 10), H * lerp(.3, .4, r()), 36 + r() * 20, .22, u, flip);
  fiddle(S, [0, 0], -flip * (2 + r() * 7), H * lerp(.24, .36, r()), u, .3, !!opt.accent);
  // the crown and the ground
  for (let i = 0; i < 6; i++) { const a = (-90 + r.range(-70, 70)) * D, l = (4 + r() * 6) * u, x = r.range(-5, 5) * u; S.line([[x, 1], [x + Math.cos(a) * l * .5 + r.range(-1, 1), Math.sin(a) * l * .5], [x + Math.cos(a) * l, Math.sin(a) * l]], { w: .8, at: i * .008, dur: .02, sm: 1 }); }
  for (const side of [-1, 1]) { let x = side * (9 + r() * 6) * u; for (let i = 0; i < 2; i++) { const l = (9 + r() * 22) * u; S.line([[x, 1 + r() * 2], [x + side * l, 1 + r() * 2]], { w: .8, at: .01 + i * .02, dur: .03 }); x += side * (l + 6 + r() * 10); } }
  const sh = []; for (let i = 0; i < 7; i++) { const x = flip * (5 + i * 3.2) * u, l = (6.5 - i * .5) * u; sh.push([[x, 2 * u], [x + flip * l * .8, 2 * u + l * .45]]); }
  S.hatch(sh, { at: .9 });
  return { root: [0, 0] };
}

// ───────────────────────────── fig branch ─────────────────────────────
function figLeaf(S, o, ang, size, q, at, u, shade) {
  const r = S.r, F = frame(o, ang, q), P = (a, rad) => F(Math.cos(a * D) * rad, Math.sin(a * D) * rad);
  const A = [-114, -58, 0, 58, 114].map((a) => a + r.range(-6, 6)), Ls = [.5, .84, 1, .84, .5].map((l) => l * size * (.9 + r() * .2)), Wd = [.18, .22, .24, .22, .18].map((w) => w * size * (.9 + r() * .2));
  const lobe = (i) => { const f = (al, ac) => { const c = Math.cos(A[i] * D), s = Math.sin(A[i] * D); return F(al * c - ac * s, al * s + ac * c); }; return f; };
  const sinus = (i) => P((A[i] + A[i + 1]) / 2, size * (.24 + r() * .07));
  const sin = [0, 1, 2, 3].map(sinus);
  const left = (i) => { const f = lobe(i), L = Ls[i], w = Wd[i]; return [f(.36 * L, -.5 * w), f(.6 * L, -w), f(.86 * L, -.94 * w), f(1.03 * L, -.52 * w)]; };
  const right = (i) => { const f = lobe(i), L = Ls[i], w = Wd[i]; return [f(1.03 * L, .52 * w), f(.86 * L, .94 * w), f(.6 * L, w), f(.36 * L, .5 * w)]; };
  const tip = (i) => lobe(i)(Ls[i] * 1.09, r.range(-.04, .04) * size);
  const O = F(0, 0);
  // four pen strokes, lifted at the lobe tips
  const cuts = [
    [O, P(-158, size * .2), P(-128, size * .3), ...left(0), tip(0), ...right(0), sin[0], ...left(1), tip(1)],
    [tip(1), ...right(1), sin[1], ...left(2), tip(2)],
    [tip(2), ...right(2), sin[2], ...left(3), tip(3)],
    [tip(3), ...right(3), sin[3], ...left(4), tip(4), ...right(4), P(128, size * .3), P(158, size * .2), F(size * .01, 0)],
  ].map((c) => chaikin(c, 3));
  S.fill(cuts.flat(), at);
  cuts.forEach((c, i) => S.line(c, { w: 1.05, at: at + i * .028, dur: .05, wob: .5 }));
  // veins: one to each lobe, a few off the main ones
  A.forEach((a, i) => {
    const f = lobe(i), L = Ls[i], b = r.range(-.03, .03) * size;
    S.line([O, f(L * .45, b), f(L * .88, 0)], { w: i === 2 ? .85 : .7, at: at + .13 + i * .008, dur: .03, sm: 2, wob: .25 });
    if (i >= 1 && i <= 3) for (const s of [-1, 1]) for (const k of [.5]) {
      const w = Wd[i] * (k < .5 ? .62 : .8);
      S.line([f(L * k, 0), f(L * (k + .1), s * w * .55), f(L * (k + .17), s * w * .92)], { w: .55, at: at + .16 + i * .008, dur: .015, sm: 1, wob: .15 });
    }
  });
  // shade the lobes that face away
  const hs = [];
  for (const i of shade > 0 ? [3, 4] : [1, 0]) {
    const f = lobe(i), L = Ls[i], w = Wd[i], n = Math.round(L / (5 * u));
    for (let k = 0; k < n; k++) {
      const al = L * (.34 + .58 * k / n), edge = w * (al < .56 * L ? .55 + .45 * al / (.56 * L) : Math.sqrt(Math.max(0, 1 - Math.pow((al - .56 * L) / (.5 * L), 2))));
      if (edge < 2) continue;
      hs.push([f(al + edge * .12, shade * edge * .18), f(al - edge * .1, shade * edge * (.74 + r() * .14))]);
    }
  }
  S.hatch(hs, { at: at + .34, step: .004 });
}

function figFruit(S, o, tilt, h, at, u, red) {
  const r = S.r, w = h * .8, F0 = frame(o, DOWN + tilt), F = (ac, al) => F0(al * h, -ac * w);
  S.line([F(0, -.24), F(.02, -.1), F(0, 0)], { w: 1.1, at, dur: .015, sm: 1, wob: .1, red });
  const L = chaikin([F(0, 0), F(-.12, .1), F(-.3, .34), F(-.53, .62), F(-.44, .9), F(-.14, 1.02), F(.06, 1.0)], 3);
  const R = chaikin([F(-.02, 0), F(.13, .1), F(.3, .33), F(.54, .6), F(.47, .88), F(.2, 1.01), F(-.03, 1.02)], 3);
  S.fill([...L, ...R.slice().reverse()], at);
  S.line(L, { w: 1.1, at: at + .01, dur: .04, wob: .3, red }); S.line(R, { w: 1.1, at: at + .04, dur: .04, wob: .3, red });
  S.line([F(-.05, .97), F(.02, .94), F(.08, .97)], { w: .7, at: at + .09, dur: .01, sm: 1, wob: 0, red });
  const hs = [], edge = (a) => .5 * Math.sin(Math.PI * Math.pow(clamp(a), 1.5)) + .04;
  for (let k = 0; k < 5; k++) { const a = .4 + k * .11, e = edge(a); hs.push([F(e * .86, a - .05), F(e * .5, a + .02), F(e * .22, a + .12)].map((p) => p)); }
  for (const l of hs) S.line(l, { w: .65, at: at + .1 + hs.indexOf(l) * .005, dur: .015, sm: 1, wob: .15, red });
  for (let k = 0; k < 2; k++) { const a = .18 + k * .1; S.line([F(-.03 + r.range(-.03, .03), a), F(-.02, a + .05)], { w: .5, at: at + .13, dur: .008, wob: 0, red }); }
}

function fig(S, W, H, opt) {
  const r = S.r, u = clamp(W / 340, .4, 1.5), Lb = W * .8;
  const start = (opt.tilt || 0) + (12 + r.range(-6, 8)) * D, nN = 5 + (r() < .4 ? 1 : 0);
  // centre line, node by node, with a knuckle at each
  const nodes = [{ p: [0, 0], a: start }]; let a = start, p = [0, 0];
  const segs = [];
  for (let i = 0; i < nN; i++) {
    const len = Lb / nN * (1.15 - i * .06) * (.9 + r() * .2), zig = (i % 2 ? 1 : -1) * (5 + r() * 6) * D, trend = -(32 + r() * 14) * D / nN;
    const w0 = walk(p, a, len, 8, () => trend / 8);
    segs.push(w0); p = w0.pts[8]; a = w0.angs[8] + zig; nodes.push({ p, a: w0.angs[8] });
  }
  const th = (i, t) => lerp(7.2, 2.4, (i + t) / nN) * u * (1 + .22 * Math.pow(Math.abs(t - .5) * 2, 3)) / 2;
  const up = Math.cos(start) >= 0 ? -1 : 1;   // which offset side is the upper edge

  // leaves: alternate sides; those above the branch sit behind it
  const leaves = [], sizes = [.22, .27, .26, .22, .17, .13];
  for (let i = 1; i <= nN; i++) {
    const nd = nodes[i], side = i % 2 ? 1 : -1, size = Lb * sizes[Math.min(5, i - 1 + (nN === 5 ? 0 : 0))] * (.88 + r() * .24);
    const pa0 = nd.a + side * (58 + r() * 24) * D, pa = toward(pa0, DOWN, side > 0 ? .25 : 0);
    const pet = walk(nd.p, pa, size * (.3 + r() * .14), 6, () => wrap(DOWN - pa) * (side > 0 ? .12 : .03) / 6);
    const la = toward(pet.angs[6], DOWN, side > 0 ? .22 + r() * .2 : .04) + r.range(-10, 10) * D;
    if (i > 1 && i < nN && r() < .22) continue;
    leaves.push({ i, side, size, pet, la, q: (r() < .3 ? .58 : .82) + r() * .18, at: .1 + (i - 1) * .1 });
  }
  const drawLeaf = (l) => {
    S.line(l.pet.pts, { w: 1.2, at: l.at, dur: .03, wob: .2 });
    figLeaf(S, l.pet.pts[6], l.la, l.size, l.q * (r() < .5 ? 1 : -1), l.at + .03, u, 1);
  };
  leaves.filter((l) => l.side < 0).forEach(drawLeaf);

  // the branch itself
  const hull = [[], []];
  segs.forEach((s, i) => { hull[0].push(...offset(s.pts, s.angs, (t) => th(i, t))); hull[1].push(...offset(s.pts, s.angs, (t) => -th(i, t))); });
  S.fill([...hull[0], ...hull[1].reverse()], 0);
  segs.forEach((s, i) => {
    const at = i * .085, A = offset(s.pts, s.angs, (t) => th(i, t)), B = offset(s.pts, s.angs, (t) => -th(i, t));
    S.line(A, { w: 1.2, at, dur: .09, wob: .5 }); S.line(B, { w: 1.05, at: at + .015, dur: .09, wob: .5 });
    // leaf scar at the node, bark marks along the underside
    const e = s.pts[8], ea = s.angs[8], t8 = th(i, 1), n = [-Math.sin(ea), Math.cos(ea)], d = [Math.cos(ea), Math.sin(ea)];
    S.line([[e[0] + n[0] * t8, e[1] + n[1] * t8], [e[0] + d[0] * 1.6 * u, e[1] + d[1] * 1.6 * u], [e[0] - n[0] * t8, e[1] - n[1] * t8]], { w: .8, at: at + .09, dur: .012, sm: 2, wob: .1 });
    const hs = [];
    for (let k = 0; k < 4 - i; k++) { const j = 1 + k * 2, q = s.pts[Math.min(7, j)], aa = s.angs[Math.min(7, j)], tt = th(i, j / 8) * -up; const nn = [-Math.sin(aa), Math.cos(aa)], dd = [Math.cos(aa), Math.sin(aa)]; hs.push([[q[0] - nn[0] * tt * .9, q[1] - nn[1] * tt * .9], [q[0] - nn[0] * tt * .25 + dd[0] * 2.4 * u, q[1] - nn[1] * tt * .25 + dd[1] * 2.4 * u]]); }
    S.hatch(hs, { at: .72 + i * .02, step: .004 });
  });
  // terminal bud
  { const e = nodes[nN], F = frame(e.p, e.a), l = 13 * u, w = 2.3 * u;
    S.fill(chaikin([F(-1, -w), F(l * .5, -w * .9), F(l, 0), F(l * .5, w * .9), F(-1, w)], 2), nN * .085);
    S.line([F(-1, -w), F(l * .45, -w * 1.05), F(l * 1.04, 0)], { w: 1, at: nN * .085, dur: .02, sm: 2, wob: .15 });
    S.line([F(-1, w), F(l * .45, w * 1.05), F(l, .3)], { w: 1, at: nN * .085 + .01, dur: .02, sm: 2, wob: .15 }); }

  leaves.filter((l) => l.side > 0).forEach(drawLeaf);

  // figs hang in the axils
  const spots = [1, 2, 3, 4].filter(() => r() < .62).slice(0, 3); if (spots.length < 2) spots.splice(0, spots.length, 2, 3);
  const redOne = opt.accent ? spots[Math.floor(r() * spots.length)] : -1;
  for (const i of spots) {
    const nd = nodes[i], h = (25 + r() * 9) * u, o = [nd.p[0] + r.range(-2, 2) * u, nd.p[1] + th(i - 1, 1) + h * .22];
    figFruit(S, o, r.range(-14, 14) * D, h, .58 + i * .05, u, i === redOne);
  }
  return { root: [0, 0] };
}

// ───────────────────────────── vine ─────────────────────────────
function heart(S, o, ang, size, q, at, shade, plain) {
  const r = S.r, F0 = frame(o, ang, q), bend = r.range(-.1, .1), F = (al, ac) => F0(al * size, (ac + bend * al * al) * size);
  const sideL = [F(0, 0), F(-.13, -.16), F(-.1, -.36), F(.14, -.47), F(.48, -.37), F(.8, -.14), F(1.08, .0)];
  const sideR = [F(.01, 0), F(-.13, .16), F(-.1, .36), F(.14, .47), F(.48, .37), F(.8, .15), F(1.05, .02)];
  const L = chaikin(sideL, 3), R = chaikin(sideR, 3);
  S.fill([...L, ...R.slice().reverse()], at);
  S.line(L, { w: 1, at, dur: .035, wob: .3 }); S.line(R, { w: 1, at: at + .03, dur: .035, wob: .3 });
  if (plain) return;
  S.line([F(0, 0), F(.45, .02), F(.9, 0)], { w: .7, at: at + .07, dur: .02, sm: 2, wob: .15 });
  const hs = [];
  for (let k = 0; k < 4; k++) { const al = .1 + k * .17 + r() * .04, e = .44 * Math.sin(Math.PI * Math.pow(clamp((al + .12) / 1.2), .75)); hs.push([F(al, shade * .06), F(al + .16, shade * e * (.42 + r() * .24))]); }
  if (size > 11) S.hatch(hs, { at: at + .2, step: .004 });
}

function tendril(S, o, ang, len, curl, at) {
  let R = len * .42; const w0 = walk(o, ang, len, 40, (t) => curl * (len / 40) / (R *= .955) * (t < .25 ? .25 : 1));
  S.line(w0.pts, { w: .65, at, dur: .05, wob: .15 });
}

function vineRun(S, o, a0, len, minor, at0, at1, depth, horizontal) {
  const r = S.r, steps = Math.max(12, Math.round(len / 3)), ph = r() * TAU, waves = Math.max(1, len / 190) * (.8 + r() * .4), amp = (horizontal ? 24 : 17) * D, k = r() * 100;
  const base = (t) => a0 + amp * Math.sin(t * TAU * waves + ph) + S.n(t * 5 + k) * 14 * D;
  const pts = [o.slice()], angs = [base(0)]; let p = o.slice();
  for (let i = 1; i <= steps; i++) { const a = base(i / steps); p = [p[0] + Math.cos(a) * len / steps, p[1] + Math.sin(a) * len / steps]; pts.push(p); angs.push(a); }
  const sp = clamp(len / 13, 24, 42), n = Math.max(3, Math.floor(len / sp)), S0 = clamp(minor * .27, 13, 25) * (depth ? .8 : 1);
  const idx = (j) => Math.min(steps, Math.round((j + .6) / (n + .2) * steps));
  // stem, lifted at every node
  for (let j = 0; j <= n; j++) { const a = j ? idx(j - 1) : 0, b = j === n ? steps : idx(j); if (b > a) S.line(pts.slice(a, b + 1), { w: lerp(1.25, .85, j / n), at: lerp(at0, at1, a / steps), dur: (at1 - at0) * (b - a) / steps + .01, wob: .4 }); }
  for (let j = 0; j < n; j++) {
    const i = idx(j), t = i / steps, nd = pts[i], side = (j % 2 ? 1 : -1) * (depth ? -1 : 1), at = lerp(at0, at1, t) + .01;
    const size = S0 * (1 - .6 * Math.pow(j / (n - 1 || 1), 1.7)) * (.85 + r() * .3);
    const pa = toward(angs[i] + side * (58 + r() * 24) * D, DOWN, .2), pet = walk(nd, pa, size * (.32 + r() * .2), 5, () => wrap(DOWN - pa) * .1 / 5);
    const la = toward(pet.angs[5], DOWN, .3 + r() * .15) + r.range(-12, 12) * D;
    S.line(pet.pts, { w: .9, at, dur: .015, wob: .15 });
    heart(S, pet.pts[5], la, size, (r() < .22 ? .5 : .85) + r() * .15, at + .015, side, size < 9);
    if (j % 3 === 1 && j < n - 1) tendril(S, nd, angs[i] - side * (50 + r() * 30) * D, (16 + r() * 16), -side * (r() < .8 ? 1 : -1), at + .05);
    if (!depth && n >= 9 && j === Math.round(n * .3)) vineRun(S, nd, angs[i] - side * 42 * D, len * (.26 + r() * .1), minor, at + .03, Math.min(.6, at + .2), 1, horizontal);
  }
  // the growing tip: a folded leaf
  const e = pts[steps], ea = angs[steps], F = frame(e, ea);
  S.line([F(0, 0), F(3, -2.2), F(7.5, -.4)], { w: .9, at: at1, dur: .012, sm: 2, wob: 0 }); S.line([F(0, 0), F(3.4, 1.6), F(7.5, -.4)], { w: .8, at: at1 + .01, dur: .012, sm: 2, wob: 0 });
}

function vine(S, W, H) {
  const horizontal = W > H * 1.2, major = Math.max(W, H), minor = Math.min(W, H);
  vineRun(S, [0, 0], horizontal ? 4 * D : DOWN - 3 * D, major * .97, minor, 0, .55, 0, horizontal);
  return { root: [0, 0] };
}

// ───────────────────────────── assembling a plant ─────────────────────────────
const SPECIES = {
  grass: { gen: grass, root: 'bottom', latin: 'ammophila arenaria', w: 220, h: 180 },
  fern: { gen: fern, root: 'bottom', latin: 'dryopteris filix-mas', w: 220, h: 260 },
  fig: { gen: fig, root: 'right', latin: '', w: 360, h: 300 },
  vine: { gen: vine, root: 'top-left', latin: 'hedera helix', w: 120, h: 420 },
};

const pathD = (pts, close) => {
  let d = '', lx = 1e9, ly = 1e9; const n = pts.length;
  for (let i = 0; i < n; i++) { const [x, y] = pts[i]; if (i && i < n - 1 && Math.hypot(x - lx, y - ly) < 1.3) continue; d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); lx = x; ly = y; }
  return close ? d + 'Z' : d;
};
const ease = (x) => 1 - Math.pow(1 - x, 1.7);

function build(box) {
  const kind = box.dataset.plant, sp = SPECIES[kind]; if (!sp) return null;
  const cs = getComputedStyle(box);
  const W = box.clientWidth || parseFloat(cs.getPropertyValue('--pw')) || sp.w, H = box.clientHeight || parseFloat(cs.getPropertyValue('--ph')) || sp.h;
  const root = box.dataset.root || sp.root, seedN = Number(box.dataset.seed || 0);
  const S = new Sketch(daySeed(seedN) + kind.length * 1009);
  const mirror = root.includes('right'), top = root.startsWith('top'), bottom = root.startsWith('bottom');
  const opt = { accent: box.dataset.accent != null };
  if (kind === 'fig') opt.tilt = (top ? 34 : bottom && root !== 'bottom' ? -40 : root === 'bottom' ? -70 : 0) * D;
  sp.gen(S, W, H, opt);

  // fit the drawing into the box, anchored where it is rooted
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const mx = mirror ? -1 : 1;
  for (const s of S.strokes) for (const p of s.pts) { const x = p[0] * mx; if (x < x0) x0 = x; if (x > x1) x1 = x; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const pad = 3, k = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0));
  const ax = root.includes('left') ? 0 : root.includes('right') ? 1 : .5, ay = top ? 0 : bottom ? 1 : .5;
  const tx = pad + (W - pad * 2 - (x1 - x0) * k) * ax - x0 * k, ty = pad + (H - pad * 2 - (y1 - y0) * k) * ay - y0 * k;
  let end = 0; for (const s of S.strokes) end = Math.max(end, s.at + s.dur);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: `x${['Min', 'Mid', 'Max'][ax * 2]}Y${['Min', 'Mid', 'Max'][ay * 2]} meet`, 'aria-hidden': 'true', focusable: 'false' });
  const items = [];
  for (const s of S.strokes) {
    const pts = s.pts.map(([x, y]) => [x * mx * k + tx, y * k + ty]);
    const node = el('path', { svg: true, d: pathD(pts, s.fill), class: s.fill ? 'pf' : s.red ? 'rd' : null });
    if (!s.fill) { node.setAttribute('stroke-width', (s.w * clamp(Math.sqrt(k), .8, 1.25)).toFixed(2)); node.setAttribute('pathLength', '1'); node.setAttribute('stroke-opacity', (s.w < .78 ? .6 + S.r() * .25 : .8 + S.r() * .2).toFixed(2)); }
    svg.append(node);
    items.push({ node, fill: !!s.fill, at: s.at / end * .97, dur: Math.max(.004, s.dur / end * .97), state: -2 });
  }
  box.replaceChildren(svg);
  box.style.setProperty('--plant-ox', ax * 100 + '%'); box.style.setProperty('--plant-oy', ay * 100 + '%'); box.style.setProperty('--plant-cap', ['left', 'center', 'right'][ax * 2]);
  const ph = rng(seedN * 97 + 5);
  box.style.setProperty('--sway', (8 + ph() * 5).toFixed(1) + 's'); box.style.setProperty('--sway-d', (-ph() * 8).toFixed(1) + 's');
  if (box.dataset.label != null) box.append(el('p', { class: 'cap plant-cap', text: box.dataset.label || [sp.latin, 'seed ' + (daySeed(seedN) % 100000)].filter(Boolean).join(' · ') }));
  return { box, items, shown: -1, target: 0, bottom: bottom || ay === 1, done: false };
}

function paint(pl) {
  const p = pl.shown;
  for (const it of pl.items) {
    const x = (p - it.at) / it.dur, st = x <= 0 ? -1 : x >= 1 ? 1 : 0;
    if (st !== 0 && st === it.state) continue;
    it.state = st; const s = it.node.style;
    if (st < 0) { s.visibility = 'hidden'; continue; }
    s.visibility = '';
    if (it.fill) continue;
    if (st > 0) { s.strokeDasharray = ''; s.strokeDashoffset = ''; } else { s.strokeDasharray = '1 1'; s.strokeDashoffset = (1 - ease(x)).toFixed(4); }
  }
  if (p >= 1 && !pl.done) { pl.done = true; pl.box.classList.add('grown'); }
}

export default function init(doc = document) {
  const plants = [...doc.querySelectorAll('.plant[data-plant]')].map(build).filter(Boolean);
  if (!plants.length) return;
  const instant = (pl) => reducedMotion || pl.box.dataset.grown != null;

  const measure = () => {
    const vh = innerHeight, maxScroll = Math.max(0, document.documentElement.scrollHeight - vh), span = vh * .45;
    for (const pl of plants) {
      if (pl.target >= 1) continue;
      if (instant(pl)) { pl.target = 1; continue; }
      const r = pl.box.getBoundingClientRect(); if (!r.width && !r.height) continue;
      const ref = r.top + (pl.bottom ? Math.min(r.height * .85, vh * .3) : 0);
      let raw = (vh - ref) / span;
      const rawMax = (vh - (ref + scrollY - maxScroll)) / span;
      if (rawMax < 1) raw = rawMax > .1 ? raw / rawMax : (r.top < vh ? 1 : 0);
      pl.target = Math.max(pl.target, clamp(raw));
    }
  };

  let raf = 0, last = 0;
  const frame = (ms) => {
    const dt = Math.min(.05, last ? (ms - last) / 1000 : .016); last = ms; let busy = false;
    for (const pl of plants) {
      if (pl.shown < 0) { pl.shown = instant(pl) ? 1 : 0; paint(pl); }
      if (pl.shown < pl.target) { pl.shown = Math.min(pl.target, pl.shown + dt * (.3 + (pl.target - pl.shown) * 1.1)); paint(pl); busy = busy || pl.shown < pl.target; }
    }
    raf = busy ? requestAnimationFrame(frame) : 0; if (!raf) last = 0;
  };
  const kick = () => { measure(); if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', kick, { passive: true });
  addEventListener('load', kick, { once: true });
  kick();

  // sway only while on screen
  const io = new IntersectionObserver((es) => { for (const e of es) e.target.classList.toggle('on', e.isIntersecting); });
  plants.forEach((pl) => io.observe(pl.box));
  return { plants, refresh: kick };
}
