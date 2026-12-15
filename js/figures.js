// Three small figures for the work section, drawn in ink while you watch.
//   paywall: agents queue at a gate, pay a fraction of a cent, read, get a receipt
//   crowd:   one hundred figures dancing to the page's clock
//   taste:   my own pictures, placed by how alike they look (tools/tastemap.py)
import { PAPER, INK, SOFT, MUTED, RED, rng, noise1, fitCanvas, loopWhileVisible, loadJSON, reducedMotion, clamp, lerp, smooth } from './util.js';
import { beat } from './beat.js';

const FONT = "11px 'Departure Mono', ui-monospace, Menlo, monospace";
const TAU = Math.PI * 2;

export default function init(root) {
  const mounts = { paywall, crowd, taste };
  const go = () => root.querySelectorAll('.fig[data-fig]').forEach((node) => {
    const fn = mounts[node.dataset.fig];
    if (!fn || node.dataset.mounted) return;
    node.dataset.mounted = '1';
    try { fn(node); } catch (e) { console.error('[fig ' + node.dataset.fig + ']', e); }
  });
  (document.fonts?.load ? document.fonts.load(FONT).catch(() => {}) : Promise.resolve()).then(go);
}

// ───────────────────────── shared ─────────────────────────

// A canvas that fills the figure, a frame loop that only runs on screen, and a
// still frame for people who asked for less motion. `make(size)` is called on
// every resize and returns { step(t, dt), draw(ctx, t) }.
function stage(node, make, warm = 6) {
  const canvas = document.createElement('canvas');
  node.append(canvas);
  const ctx = canvas.getContext('2d');
  let size = { w: 0, h: 0, dpr: 1 }, scene = null, t0 = 0;
  const api = { canvas, get size() { return size; }, redraw };
  function layout() {
    const s = fitCanvas(canvas);
    if (!s.w || !s.h) return false;
    if (!scene || s.w !== size.w || s.h !== size.h) { size = s; scene = make(size, scene); if (reducedMotion) { for (let i = 0; i < warm * 30; i++) scene.step(i / 30, 1 / 30); t0 = warm; } }
    size = s; return true;
  }
  function redraw(t = t0) {
    if (!layout()) return;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.font = FONT; ctx.textBaseline = 'alphabetic'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    scene.draw(ctx, t);
  }
  new ResizeObserver(() => { if (reducedMotion) redraw(); else layout(); }).observe(node);
  if (reducedMotion) requestAnimationFrame(() => redraw());
  else loopWhileVisible(node, (t, dt) => { if (!layout()) return; t0 = t; scene.step(t, dt); redraw(t); });
  return api;
}

// A straight line as a hand would rule it: very slightly off, the same each time.
function ruled(ctx, x1, y1, x2, y2, n, amp = 0.5) {
  const len = Math.hypot(x2 - x1, y2 - y1), k = Math.max(2, Math.ceil(len / 14));
  const nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
  ctx.beginPath();
  for (let i = 0; i <= k; i++) {
    const f = i / k, o = i === 0 || i === k ? 0 : n(x1 * 0.37 + y1 * 0.61 + i * 0.9) * amp;
    const x = lerp(x1, x2, f) + nx * o, y = lerp(y1, y2, f) + ny * o;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
}

const money = (v, d = 4) => '$' + v.toFixed(d);
const hex = (r, n = 4) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(r() * 16)]).join('');

// ───────────────────────── fig. 1: the paywall ─────────────────────────

function paywall(node) {
  const r = rng(41), n = noise1(9);
  // Things that outlive a resize.
  const state = { agents: [], total: 0, reads: 0, receipts: [], coins: [], next: 0.4, gate: 0, price: 0.004, shown: 0.004, note: '', article: null, id: 0, busy: null };

  const newArticle = () => {
    const lines = 6 + Math.floor(r() * 4);
    return Array.from({ length: lines }, (_, i) => (i === lines - 1 ? r.range(0.25, 0.6) : r.range(0.78, 1)) * (i === 0 ? 0.62 : 1));
  };
  state.article = newArticle();

  stage(node, ({ w, h }) => {
    const small = w < 460;
    const y0 = Math.round(h * (small ? 0.6 : 0.6));        // the line agents walk along
    const gx = Math.round(w * 0.36);                          // the gate
    const ax = Math.round(w * 0.53), aw = Math.round(w * (small ? 0.36 : 0.3)); // the article
    const u = clamp(w / 520, 0.85, 1.45);                     // everything drawn scales with the figure
    const lh = Math.round(7 * u), pad = Math.round(w * 0.045);
    const speed = Math.max(46, w * 0.11);
    const slot = (k) => gx - (15 + k * 13) * u;

    function step(t, dt) {
      const s = state;
      // arrivals
      s.next -= dt;
      const queued = s.agents.filter((a) => a.st === 'walk' || a.st === 'wait').length;
      if (s.next <= 0 && queued < 5) {
        s.agents.push({ id: s.id++, x: pad, y: 0, st: 'walk', k: 0, a: 1, tt: 0, name: hex(r), price: [0.002, 0.003, 0.004, 0.004, 0.005, 0.006, 0.008][Math.floor(r() * 7)], cap: r() < 0.13, wob: r() * 10 });
        s.next = r.range(1.3, 3.6);
      }
      // queue order
      const line = s.agents.filter((a) => a.st === 'walk' || a.st === 'wait').sort((a, b) => b.x - a.x);
      line.forEach((a, k) => {
        const tx = slot(k);
        if (a.x < tx) { a.x = Math.min(tx, a.x + speed * dt); a.st = 'walk'; } else a.st = 'wait';
        if (k === 0 && a.st === 'wait' && !s.busy) { a.st = 'pay'; a.tt = 0; s.busy = a; s.price = a.cap ? 0.012 : a.price; s.note = ''; }
      });
      for (const a of s.agents) {
        a.tt += dt;
        if (a.st === 'pay') {
          s.shown = s.price * smooth(0, 0.55, a.tt);
          if (a.tt > 0.75) {
            if (a.cap) { a.st = 'back'; a.tt = 0; s.note = 'over cap'; s.receipts.push({ text: `${a.name} · declined · over spend cap`, born: t, no: true }); }
            else { a.st = 'open'; a.tt = 0; s.coins.push({ x: gx, y: y0 - 34 * u, tt: 0, v: s.price }); }
          }
        } else if (a.st === 'open') {
          s.gate = Math.min(1, s.gate + dt * 5);
          if (a.tt > 0.3) { a.st = 'cross'; a.tt = 0; }
        } else if (a.st === 'cross') {
          a.x += speed * dt;
          if (a.x > gx + 12 * u) s.gate = Math.max(0, s.gate - dt * 4);
          if (a.x >= ax) { a.x = ax; a.st = 'read'; a.tt = 0; a.dur = r.range(1.7, 2.8); s.gate = 0; s.busy = null; s.reading = a; a.p = 0; }
        } else if (a.st === 'read') {
          a.p = clamp(a.tt / a.dur);
          a.x = ax + aw * a.p;
          if (a.p >= 1) {
            a.st = 'leave'; a.tt = 0; s.reads++;
            s.receipts.push({ text: `${a.name} · 1 read · ${money(a.price, 3)} · signed`, born: t });
          }
        } else if (a.st === 'leave') {
          a.x += speed * dt; a.a = clamp(1 - (a.x - ax - aw) / (w * 0.1));
          if (a.a <= 0) { a.dead = true; if (s.reading === a) { s.reading = null; s.article = newArticle(); } }
        } else if (a.st === 'back') {
          a.y = -11 * u * smooth(0, 0.3, a.tt); a.x -= speed * 0.9 * dt * smooth(0.1, 0.4, a.tt); a.a = clamp(1 - (a.tt - 0.5) / 0.9);
          if (a.tt > 0.5 && s.busy === a) s.busy = null;
          if (a.a <= 0) a.dead = true;
        }
      }
      s.agents = s.agents.filter((a) => !a.dead);
      // the coin: the only red thing here
      for (const c of s.coins) { c.tt += dt; if (c.tt >= 0.7 && !c.done) { c.done = true; s.total += c.v; s.bump = 1; } }
      s.coins = s.coins.filter((c) => c.tt < 0.7);
      s.bump = Math.max(0, (s.bump || 0) - dt * 3);
      if (s.receipts.length > 3) s.receipts.splice(0, s.receipts.length - 3);
    }

    function draw(ctx, t) {
      const s = state;
      ctx.lineWidth = 1;
      // ground
      ctx.strokeStyle = INK; ctx.globalAlpha = 0.9;
      const gy = Math.round(y0 + 8 * u) + 0.5;
      ruled(ctx, pad, gy, w - pad, gy, n, 0.45);
      ctx.globalAlpha = 1;

      // the gate: two ticks and a bar that lifts
      const lift = 21 * u * smooth(0, 1, s.gate), gt = Math.round(y0 - 26 * u) + 0.5;
      ctx.strokeStyle = INK;
      ruled(ctx, gx - 4 * u, gt, gx + 4 * u, gt, n, 0.2);
      ctx.lineWidth = 1.5;
      ruled(ctx, gx, gt - lift * 0.15, gx, gy - lift, n, 0.3);
      ctx.lineWidth = 1;

      // the price, above the gate
      const paying = s.busy && s.busy.st === 'pay';
      ctx.textAlign = 'center';
      ctx.fillStyle = paying || s.gate > 0 ? INK : SOFT;
      ctx.fillText(money(paying ? s.shown : s.price, 3), gx, gt - 11);
      ctx.fillStyle = s.note ? INK : MUTED;
      ctx.fillText(s.note || 'per read', gx, gt - 24);

      // the article: typed lines, inked as they are read
      const lines = s.article, top = Math.round(y0 - 12 * u - lines.length * lh);
      const p = s.reading ? s.reading.p ?? 1 : 0;
      for (let i = 0; i < lines.length; i++) {
        const y = top + i * lh + 0.5, x2 = ax + aw * lines[i];
        ctx.strokeStyle = MUTED; ruled(ctx, ax, y, x2, y, n, 0.25);
        const f = clamp(p * lines.length - i);
        if (f > 0) { ctx.strokeStyle = INK; ctx.lineWidth = i === 0 ? 2 : 1.25; ruled(ctx, ax, y, lerp(ax, x2, f), y, n, 0.25); ctx.lineWidth = 1; }
      }

      // paid to the writer
      ctx.textAlign = 'right';
      const tx = w - pad, ty = Math.max(12, top - 14);
      const sum = money(s.total, 3) + (small ? '' : ` · ${s.reads} ${s.reads === 1 ? 'read' : 'reads'}`);
      ctx.fillStyle = INK; ctx.fillText(sum, tx, ty - s.bump * 2);
      ctx.fillStyle = MUTED; ctx.fillText('to the writer  ', tx - ctx.measureText(sum).width, ty);

      // coins in flight
      for (const c of s.coins) {
        const f = smooth(0, 1, c.tt / 0.7), cx = lerp(c.x, tx - 22, f), cy = lerp(c.y, ty - 4, f) - Math.sin(f * Math.PI) * h * 0.1;
        ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cx, cy, 2.2 * u, 0, TAU); ctx.fill();
      }

      // agents
      for (const a of s.agents) {
        const bob = a.st === 'walk' || a.st === 'cross' || a.st === 'leave' || a.st === 'back' ? Math.abs(Math.sin(a.x * 0.32 / u + a.wob)) * 1.6 * u : 0;
        const x = a.x, y = y0 + a.y - bob;
        ctx.globalAlpha = a.a * smooth(pad, pad + 14, a.x + (a.st === 'back' ? 99 : 0));
        ctx.strokeStyle = INK; ctx.fillStyle = a.st === 'read' ? INK : PAPER; ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.arc(x, y, 3.6 * u, 0, TAU); ctx.fill(); ctx.stroke();
        // a short stalk, so it reads as a thing with a front
        ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y + 4 * u); ctx.lineTo(x, gy + a.y); ctx.stroke();
        if (a.st === 'read') { ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(x, y - 5 * u); ctx.lineTo(x, top - 3); ctx.setLineDash([1, 3]); ctx.stroke(); ctx.setLineDash([]); }
        ctx.globalAlpha = 1;
      }

      // receipts, typed out, newest last
      ctx.textAlign = 'left';
      const ry = Math.round(y0 + (small ? 32 : 44 * u)), max = Math.floor((w - pad * 2) / 6.7);
      s.receipts.forEach((rc, i) => {
        const age = t - rc.born, newest = i === s.receipts.length - 1;
        let text = rc.text.length > max ? rc.text.replace(' · signed', '').replace(' · over spend cap', '') : rc.text;
        if (!reducedMotion) text = text.slice(0, Math.floor(age * 46));
        ctx.fillStyle = newest ? INK : MUTED;
        ctx.fillText(text, pad, ry + i * 14);
        if (newest && !reducedMotion && age * 46 < rc.text.length + 14 && Math.floor(t * 5) % 2) ctx.fillRect(pad + ctx.measureText(text).width + 2, ry + i * 14 - 8, 5, 9);
      });
    }
    return { step, draw };
  }, 14);
}

// ───────────────────────── fig. 2: the crowd ─────────────────────────

function crowd(node) {
  const r = rng(122);
  // One hundred people, placed so nobody stands on anybody (best-candidate sampling).
  const N = 100, people = [];
  for (let i = 0; i < N; i++) {
    let best = null, bd = -1;
    for (let c = 0; c < 14; c++) {
      const u = r(), d = Math.pow(r(), 0.85);
      let m = 9;
      for (const p of people) m = Math.min(m, Math.hypot((p.u - u) * 1.9, p.d - d));
      if (m > bd) { bd = m; best = { u, d }; }
    }
    const roll = r();
    const kind = roll < 0.42 ? 'steady' : roll < 0.62 ? 'shy' : roll < 0.78 ? 'wild' : roll < 0.9 ? 'wander' : 'early';
    people.push({
      ...best, kind, hu: best.u, hd: best.d, tu: best.u, td: best.d,
      k: 0, c: 0, e: 0, air: 0, ph: r() * TAU, tall: r.range(0.88, 1.12),
      rate: kind === 'early' ? 40 : kind === 'shy' ? r.range(7, 11) : r.range(12, 30),
      amp: kind === 'wild' ? r.range(1, 1.35) : kind === 'shy' ? r.range(0.35, 0.6) : r.range(0.65, 1),
      arms: kind === 'wild' ? r.range(0.7, 1) : kind === 'shy' ? 0 : r() < 0.35 ? r.range(0.3, 0.7) : 0,
      side: r() < 0.5 ? -1 : 1, half: r() < 0.5 ? 1 : 0.5, wait: r.range(0, kind === 'shy' ? 9 : 2.5), rest: r.range(1, 6), step: 0,
    });
  }
  const wanderers = people.filter((p) => p.kind === 'wander');
  (wanderers[2] || people[0]).red = true;
  let energy = 0.2, since = 0, stepNow = 0;
  beat.on('step', (i) => { stepNow = i; });

  stage(node, ({ w, h }) => {
    const small = w < 460;
    const top = h * 0.34, bot = h * 0.85, cx = w / 2;
    const place = (u, d) => [cx + (u - 0.5) * w * lerp(0.6, 0.9, d), lerp(top, bot, d), lerp(0.72, 1.12, d) * clamp(w / 560, 0.74, 1.5)];

    function step(t, dt) {
      const on = beat.playing;
      since = on ? since + dt : 0;
      energy += ((on ? 1 : 0.2) - energy) * Math.min(1, dt * (on ? 1.1 : 2.5));
      const pk = beat.pulse('kick', 7), pc = beat.pulse('clap', 5);
      for (const p of people) {
        // how much of the room's energy this one lets in
        const mine = on ? smooth(p.wait, p.wait + 3, since) : 0;
        p.e += ((0.2 + 0.8 * mine * (p.kind === 'shy' ? 0.7 : 1)) - p.e) * Math.min(1, dt * 3);
        p.k += (pk - p.k) * Math.min(1, dt * p.rate);
        p.c += (pc - p.c) * Math.min(1, dt * p.rate * 0.8);
        // the wild ones leave the floor when it is loud
        p.air = p.kind === 'wild' && p.e > 0.7 ? Math.max(0, Math.sin(beat.time() * Math.PI + 0.3)) * 3.2 * p.e : 0;
        if (p.kind === 'wander') {
          p.rest -= dt;
          const du = p.tu - p.u, dd = p.td - p.d, dist = Math.hypot(du, dd);
          if (dist < 0.01) { if (p.rest <= 0) { p.tu = r.range(0.04, 0.96); p.td = r.range(0.02, 1); p.rest = r.range(2, 7); } }
          else { const v = (0.035 + 0.05 * energy) * dt / dist; p.u += du * Math.min(1, v); p.d += dd * Math.min(1, v); p.step += dt * 9; p.rest = Math.max(p.rest, 0.01); }
          p.moving = dist >= 0.01;
        }
      }
    }

    function person(ctx, p, bt) {
      const [x, y, s0] = place(p.u, p.d), s = s0 * p.tall;
      const e = p.e, k = p.k * p.amp * e;
      const sway = Math.sin(bt * Math.PI * p.half + p.ph) * (0.6 + 2.2 * e) * p.amp * s;
      const leg = 6.2 * s, torso = 5.6 * s, head = 1.9 * s;
      const dip = k * 2.6 * s;                         // knees give on the kick
      const fy = y - p.air * s, hipY = fy - leg + dip, hipX = x + sway * 0.45;
      const shX = x + sway, shY = hipY - torso;
      const walk = p.moving ? Math.sin(p.step) * 2.2 * s : 0;
      ctx.beginPath();
      // legs, with a knee that pushes out as they sink
      const kb = dip * 0.75 + 0.4;
      ctx.moveTo(x - 2.1 * s + walk, fy); ctx.lineTo(hipX - 1.2 * s - kb, (fy + hipY) / 2); ctx.lineTo(hipX, hipY);
      ctx.lineTo(hipX + 1.2 * s + kb, (fy + hipY) / 2); ctx.lineTo(x + 2.1 * s - walk, fy);
      // spine
      ctx.moveTo(hipX, hipY); ctx.lineTo(shX, shY);
      // arms: down by the sides, or up when the clap lands
      const up = clamp(p.arms * e * (0.25 + p.c * 1.1) + (p.kind === 'wild' ? e * 0.25 : 0));
      for (const sd of [-1, 1]) {
        const lift = sd === p.side ? up : up * 0.7;
        const ex = shX + sd * (2.4 + lift * 1.2) * s, ey = shY + lerp(2.6, -1.6, lift) * s;
        const hx = shX + sd * lerp(2.9, 3.4, lift) * s + sway * 0.25, hy = shY + lerp(5.4, -5.6 - p.c * 1.2, lift) * s - k * 0.8;
        ctx.moveTo(shX, shY + 0.6 * s); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy);
      }
      ctx.stroke();
      // head: nods a little on the hats
      const nod = beat.pulse('hat', 12) * e * 0.5 * s;
      ctx.beginPath(); ctx.arc(shX + sway * 0.18, shY - head - 0.9 * s + nod, head, 0, TAU); ctx.fill(); ctx.stroke();
    }

    function draw(ctx, t) {
      const bt = beat.time();
      const bx = cx, by = h * 0.17, bs = clamp(w / 560, 0.8, 1.5);
      // the booth: a table, two decks, somebody behind it
      ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.fillStyle = PAPER;
      const bw = 44 * bs;
      ctx.beginPath(); ctx.moveTo(bx - bw, by); ctx.lineTo(bx + bw, by); ctx.moveTo(bx - bw + 3, by); ctx.lineTo(bx - bw + 3, by + 9 * bs); ctx.moveTo(bx + bw - 3, by); ctx.lineTo(bx + bw - 3, by + 9 * bs); ctx.stroke();
      for (const sd of [-1, 1]) {
        const dx = bx + sd * 24 * bs, dy = by - 4.5 * bs, a = bt * (sd < 0 ? 1.1 : 0.9);
        ctx.beginPath(); ctx.ellipse(dx, dy, 9 * bs, 3.2 * bs, 0, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(dx + Math.cos(a) * 8 * bs, dy + Math.sin(a) * 2.8 * bs); ctx.stroke();
      }
      const nod = beat.pulse('kick', 7) * (0.6 + energy) * 1.3;
      ctx.beginPath(); ctx.moveTo(bx - 5 * bs, by - 1); ctx.lineTo(bx - 4 * bs, by - 11 * bs + nod); ctx.lineTo(bx + 4 * bs, by - 11 * bs + nod); ctx.lineTo(bx + 5 * bs, by - 1); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, by - 15 * bs + nod, 2.6 * bs, 0, TAU); ctx.fill(); ctx.stroke();

      // the floor: nearest last
      const order = [...people].sort((a, b) => a.d - b.d);
      for (const p of order) {
        ctx.strokeStyle = p.red ? RED : INK; ctx.fillStyle = p.red ? RED : PAPER;
        ctx.globalAlpha = p.red ? 1 : lerp(0.62, 1, p.d);
        ctx.lineWidth = lerp(0.85, 1.15, p.d);
        person(ctx, p, bt);
      }
      ctx.globalAlpha = 1;

      // notes
      const pad = Math.round(w * 0.045), ny = h - 8;
      ctx.textAlign = 'left'; ctx.fillStyle = SOFT;
      ctx.fillText(`n=100 · ${Math.round(beat.bpm)} bpm`, pad, ny);
      // sixteen steps; the one we are on is filled
      const cell = small ? 5 : 6, x0 = w - pad - cell * 16 - 9;
      for (let i = 0; i < 16; i++) {
        const x = x0 + i * cell + Math.floor(i / 4) * 3, onNow = i === stepNow && !reducedMotion, hit = beat.pattern.kick[i];
        ctx.fillStyle = onNow ? INK : hit ? SOFT : MUTED;
        if (onNow) ctx.fillRect(x, ny - 8, cell - 2, 8); else ctx.fillRect(x, ny - (hit ? 4 : 2), cell - 2, hit ? 4 : 2);
      }
    }
    return { step, draw };
  }, 2);
}

// ───────────────────────── fig. 3: the taste map ─────────────────────────

function taste(node) {
  loadJSON('assets/data/tastemap.json').then((map) => {
    const items = map.items.map((it, i) => ({ ...it, i, ph: i * 2.399, img: null, t: 0, v: [...it.cells].map((c) => parseInt(c, 16) / 15) }));
    const n = noise1(5);
    let hover = null, auto = null, autoAt = 3.5, lastTouch = -1e9, now = 0, api;
    const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');

    const want = (it) => { if (it.img) return; it.img = new Image(); it.img.src = new URL('assets/' + it.thumb, document.baseURI).href; if (reducedMotion) it.img.onload = () => { if (hover === it) it.t = 1; api.redraw(); }; };

    api = stage(node, ({ w, h }) => {
      const small = w < 460;
      const pad = Math.round(w * 0.045), L = pad + (small ? 10 : 16), R = w - pad - 20, T = 22, B = h - 34;
      const cell = clamp(Math.min((R - L) / 150, (B - T) / 82), 2.2, 4.2);
      const big = small ? 104 : 132;
      const pos = (it, t) => {
        const dx = reducedMotion ? 0 : n(t * 0.11 + it.ph) * 3.2, dy = reducedMotion ? 0 : n(t * 0.09 + it.ph + 40) * 3.2;
        return [lerp(L, R, (it.x + 1) / 2) + dx, lerp(T, B, (it.y + 1) / 2) + dy];
      };

      function step(t, dt) {
        now = t;
        // left alone, it shows one picture at a time by itself
        if (!hover && !reducedMotion && t - lastTouch > 5) {
          if (t > autoAt) { auto = auto ? null : items[Math.floor(n(t * 7.7) * 500 + 500) % items.length]; autoAt = t + (auto ? 2.6 : 2.2); }
        } else if (hover) { auto = null; autoAt = t + 4; }
        const sel = hover || auto;
        if (sel) want(sel);
        for (const it of items) it.t = clamp(it.t + (it === sel && it.img?.complete ? dt / 0.45 : -dt / 0.3));
      }

      function raster(ctx, it, x, y, alpha) {
        const cw = it.cw, ch = it.ch, x0 = x - cw * cell / 2, y0 = y - ch * cell / 2;
        ctx.fillStyle = INK; ctx.globalAlpha = alpha;
        for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
          const v = it.v[j * cw + i]; if (v < 0.08) continue;
          const s = cell * Math.sqrt(v) * 0.98;
          if (it.kind === 'art') { ctx.beginPath(); ctx.arc(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, s * 0.56, 0, TAU); ctx.fill(); }
          else ctx.fillRect(x0 + (i + 0.5) * cell - s / 2, y0 + (j + 0.5) * cell - s / 2, s, s);
        }
        ctx.globalAlpha = 1;
      }

      function draw(ctx, t) {
        const P = items.map((it) => pos(it, t));
        // axes: two ruled lines with ticks, the way a plotted figure has them
        ctx.strokeStyle = MUTED; ctx.lineWidth = 1;
        const ay = h - 20.5, axl = pad + 0.5;
        ruled(ctx, axl, ay, w - pad, ay, n, 0.3); ruled(ctx, axl, 10, axl, ay, n, 0.3);
        ctx.beginPath();
        for (let i = 1; i <= 8; i++) { const x = lerp(axl, w - pad, i / 8); ctx.moveTo(x, ay); ctx.lineTo(x, ay + 3); }
        for (let i = 1; i <= 5; i++) { const y = lerp(ay, 10, i / 5); ctx.moveTo(axl, y); ctx.lineTo(axl - 3, y); }
        ctx.stroke();
        ctx.fillStyle = MUTED; ctx.textAlign = 'left'; ctx.fillText('pc 1', axl + 6, h - 6);
        ctx.textAlign = 'right'; ctx.fillText(small ? `n=${items.length}` : `n=${items.length} · ● drawn  ■ shot`, w - pad, h - 6);

        // hairlines between each picture and the one most like it
        ctx.strokeStyle = MUTED; ctx.beginPath();
        for (const [a, b] of map.links) {
          const [x1, y1] = P[a], [x2, y2] = P[b], d = Math.hypot(x2 - x1, y2 - y1), g = cell * 5.6;
          if (d < g * 2 || d > (R - L) * 0.3) continue;
          ctx.moveTo(x1 + (x2 - x1) * g / d, y1 + (y2 - y1) * g / d); ctx.lineTo(x2 - (x2 - x1) * g / d, y2 - (y2 - y1) * g / d);
        }
        ctx.stroke();

        let top = null;
        items.forEach((it, i) => { if (it.t > 0) top = it; raster(ctx, it, P[i][0], P[i][1], it.t > 0 ? 1 - it.t * 0.75 : 1); });

        // the one being looked at resolves: coarse cells first, then the picture
        for (const it of items) {
          if (it.t <= 0 || !it.img?.complete || !it.img.naturalWidth) continue;
          const [px, py] = P[it.i], f = smooth(0, 1, it.t);
          const ar = it.w / it.h, bw = ar >= 1 ? big : big * ar, bh = ar >= 1 ? big / ar : big;
          const sw = lerp(it.cw * cell, bw, f), sh = lerp(it.ch * cell, bh, f);
          const cw2 = Math.max(bw, 150), caps = wrap(ctx, it.caption, cw2).slice(0, 4), capH = caps.length * 13 + 8;
          const x = clamp(px - sw / 2, 2, w - Math.max(sw, cw2 * f) - 2), y = clamp(py - sh / 2, 2, h - sh - capH * f - 2);
          const res = Math.round(lerp(it.cw, it.img.naturalWidth, Math.pow(f, 3)));
          tmp.width = Math.max(2, Math.min(res, it.img.naturalWidth)); tmp.height = Math.max(2, Math.round(tmp.width / ar));
          tctx.drawImage(it.img, 0, 0, tmp.width, tmp.height);
          ctx.fillStyle = PAPER; ctx.fillRect(x - 4, y - 4, Math.max(sw, cw2 * smooth(0.5, 1, f)) + 8, sh + 8 + capH * f);
          ctx.imageSmoothingEnabled = f >= 1; ctx.globalAlpha = clamp(f * 2.5);
          ctx.drawImage(tmp, x, y, sw, sh);
          ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1;
          if (f > 0.6) {
            ctx.globalAlpha = smooth(0.6, 1, f); ctx.fillStyle = SOFT; ctx.textAlign = 'left';
            caps.forEach((ln, k) => ctx.fillText(ln, x, y + sh + 14 + k * 13));
            ctx.globalAlpha = 1;
          }
        }
      }

      // pointer: nearest picture within reach
      const pick = (ev) => {
        const b = api.canvas.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top;
        let best = null, bd = 30;
        for (const it of items) { const [x, y] = pos(it, now); const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = it; } }
        return best;
      };
      const set = (it) => { if (it === hover) return; hover = it; lastTouch = now; if (reducedMotion) { if (it) want(it); items.forEach((o) => { o.t = o === it && o.img?.complete ? 1 : 0; }); api.redraw(); } };
      const c = api?.canvas || node.querySelector('canvas');
      c.onpointermove = (ev) => { if (ev.pointerType !== 'touch') set(pick(ev)); lastTouch = now; };
      c.onpointerleave = (ev) => { if (ev.pointerType !== 'touch') set(null); };
      c.onpointerdown = (ev) => { if (ev.pointerType === 'touch') { const it = pick(ev); set(it === hover ? null : it); } };
      return { step, draw };
    }, 1);
  }).catch((e) => console.error('[fig taste]', e));
}

function wrap(ctx, text, width) {
  const out = []; let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width > width && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}
