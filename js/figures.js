// Three instrument panels for the project cards. Each one replays what the
// real system does, with the names the code uses.
//   paywall: the x402 trace of one paid read (402 challenge, USDC payment, signed receipt)
//   crowd:   telemetry for 100 agents on a dance floor: audio in, five rings, actions out
//   taste:   the embedding space of my pictures answering an MCP query (tools/tastemap.py)
// Everything is drawn in a 420 x 262 space and scaled to the card.
import { rng, fitCanvas, loopWhileVisible, loadJSON, reducedMotion, clamp, lerp, smooth } from './util.js';
import { beat } from './beat.js';

const BG = '#141311', FG = '#E9E4D8', DIM = '#8D887D', FAINT = '#4B4842', RULE = 'rgba(233,228,216,0.13)', SIG = '#F2A93B';
const LABEL = "11px 'Departure Mono', ui-monospace, Menlo, monospace";
const BIG = "22px 'Departure Mono', ui-monospace, Menlo, monospace";
const CODE = "10px ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, monospace";
const VW = 420, VH = 262;
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);

export default function init(root) {
  const mounts = { paywall, crowd, taste };
  const go = () => root.querySelectorAll('.fig[data-fig]').forEach((node) => {
    const fn = mounts[node.dataset.fig];
    if (!fn || node.dataset.mounted) return;
    node.dataset.mounted = '1';
    try { fn(node); } catch (e) { console.error('[fig ' + node.dataset.fig + ']', e); }
  });
  (document.fonts?.load ? document.fonts.load(LABEL).catch(() => {}) : Promise.resolve()).then(go);
}

// A canvas that fills the figure and a loop that only runs on screen.
// scene = { step(t, dt), draw(ctx, t) }, drawn in the 420 x 262 space.
function stage(node, scene, warm = 8) {
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
  node.append(canvas);
  const ctx = canvas.getContext('2d');
  let t0 = 0, warmed = false;
  function redraw(t = t0) {
    const s = fitCanvas(canvas); if (!s.w || !s.h) return;
    const k = s.w / VW;
    ctx.setTransform(s.dpr * k, 0, 0, s.dpr * k, 0, 0);
    ctx.fillStyle = BG; ctx.fillRect(0, 0, VW, s.h / k + 1);
    ctx.textBaseline = 'alphabetic'; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.lineWidth = 1; ctx.globalAlpha = 1;
    scene.draw(ctx, t);
  }
  if (reducedMotion) {
    const still = () => { if (!warmed) { warmed = true; for (let i = 0; i < warm * 30; i++) scene.step(i / 30, 1 / 30); t0 = warm; } redraw(); };
    new ResizeObserver(still).observe(node); requestAnimationFrame(still);
  } else loopWhileVisible(node, (t, dt) => { t0 = t; scene.step(t, dt); redraw(t); });
  return { redraw };
}

// The strip every panel shares: a name on the left, a state on the right, a hairline under it.
function chrome(ctx, left, right, live = true) {
  ctx.font = LABEL; ctx.fillStyle = DIM; ctx.textAlign = 'left'; ctx.fillText(left, 12, 16);
  ctx.textAlign = 'right'; ctx.fillStyle = DIM; ctx.fillText(right, VW - (live ? 24 : 12), 16);
  if (live) { ctx.fillStyle = SIG; ctx.fillRect(VW - 18, 9, 6, 6); }
  ctx.fillStyle = RULE; ctx.fillRect(0, 24, VW, 1);
  ctx.textAlign = 'left';
}
const hair = (ctx, x, y, w, h) => { ctx.fillStyle = RULE; ctx.fillRect(x, y, w, h); };

// ───────────────────────── paywall: one paid read, as the wire sees it ─────────────────────────
function paywall(node) {
  // dir: '>' sent, '<' received, ' ' detail. at: which step of the read this line completes.
  const SCRIPT = [
    ['>', 'mcp  search_catalog("frost fans…")', 0],
    ['<', '1 article · $0.02 · paid url', 1],
    ['>', 'GET  /articles/why-halden-valley-…', 1],
    ['<', '402  Payment Required', 1, 'sig'],
    [' ', 'x402 v2 · exact · eip155:8453', 1],
    [' ', 'USDC · amount 20000', 1],
    ['>', 'sign EIP-3009 authorization', 2],
    ['>', 'GET  …  + PAYMENT-SIGNATURE', 2],
    ['<', 'verify ✓ settle ✓ tx 0x6ead…5851', 3],
    ['<', '200  OK · text + ed25519 receipt', 4, 'ok'],
  ];
  const STEPS = ['quote', 'pay', 'settle', 'receipt'];
  let line = 0, chars = 0, wait = 0.5, reads = 0, credited = 0, shownCredit = 0, step = 0, done = 0, flash = 0;
  const scene = {
    step(t, dt) {
      shownCredit = lerp(shownCredit, credited, 1 - Math.exp(-dt * 7)); flash = Math.max(0, flash - dt * 1.6);
      if (line >= SCRIPT.length) { done += dt; if (done > 2.6) { line = 0; chars = 0; step = 0; done = 0; wait = 0.5; } return; }
      if (wait > 0) { wait -= dt; return; }
      const [dir, text, at] = SCRIPT[line];
      chars += dt * (dir === '>' ? 62 : 400);
      if (chars >= text.length) {
        step = at; line++; chars = 0;
        if (at === 3) { reads++; credited += 20000; flash = 1; }
        const next = SCRIPT[line];
        wait = !next ? 0 : next[0] === '<' ? 0.42 : next[0] === ' ' ? 0.06 : 0.3;
      }
    },
    draw(ctx, t) {
      chrome(ctx, 'paywall · x402 trace', 'base mainnet');
      // the log
      ctx.font = CODE;
      const x = 12, y0 = 46, lh = 16.5;
      for (let i = 0; i <= Math.min(line, SCRIPT.length - 1); i++) {
        const [dir, text, , tone] = SCRIPT[i];
        const n = i < line ? text.length : Math.floor(chars);
        if (i === line && wait > 0 && n === 0) { if (dir === '>' && Math.floor(t * 2.5) % 2) { ctx.fillStyle = FG; ctx.fillRect(x + 14, y0 + i * lh - 9, 6, 11); } continue; }
        const y = y0 + i * lh;
        ctx.fillStyle = dir === '>' ? DIM : FAINT; ctx.fillText(dir === '>' ? '→' : dir === '<' ? '←' : '', x, y);
        const s = text.slice(0, n);
        if (tone) {
          const code = s.slice(0, 3), rest = s.slice(3);
          ctx.fillStyle = tone === 'sig' ? SIG : FG; ctx.fillText(code, x + 14, y);
          ctx.fillStyle = tone === 'sig' ? SIG : FG; ctx.fillText(rest, x + 14 + ctx.measureText(code).width, y);
        } else { ctx.fillStyle = dir === '>' ? FG : dir === '<' ? '#C9C4B8' : DIM; ctx.fillText(s, x + 14, y); }
        if (i === line && dir === '>' && n < text.length) { ctx.fillStyle = FG; ctx.fillRect(x + 15 + ctx.measureText(s).width, y - 9, 6, 11); }
      }
      // the read-outs
      const rx = 304; hair(ctx, rx - 12, 25, 1, VH - 25);
      ctx.font = LABEL; ctx.fillStyle = DIM; ctx.fillText('per read', rx, 44);
      ctx.font = BIG; ctx.fillStyle = FG; ctx.fillText('$0.02', rx, 70);
      hair(ctx, rx - 12, 84, VW - rx + 12, 1);
      ctx.font = LABEL;
      STEPS.forEach((s, i) => {
        const y = 104 + i * 17, on = step > i, now = step === i && line < SCRIPT.length;
        ctx.fillStyle = on ? SIG : now ? FG : FAINT; ctx.fillRect(rx, y - 8, 7, 7);
        if (!on) { ctx.fillStyle = BG; ctx.fillRect(rx + 1, y - 7, 5, 5); if (now && Math.floor(t * 3) % 2) { ctx.fillStyle = FG; ctx.fillRect(rx + 2, y - 6, 3, 3); } }
        ctx.fillStyle = on ? FG : now ? FG : DIM; ctx.fillText(s, rx + 14, y);
      });
      hair(ctx, rx - 12, 172, VW - rx + 12, 1);
      ctx.fillStyle = DIM; ctx.fillText('this session', rx, 192);
      ctx.fillStyle = FG; ctx.fillText(String(reads).padStart(2, '0') + ' reads', rx, 212);
      ctx.fillStyle = flash > 0 ? SIG : FG; ctx.fillText('writer +$' + (Math.round(shownCredit / 1000) / 1000).toFixed(2), rx, 229);
      ctx.fillStyle = DIM; ctx.fillText('integer µUSD', rx, 249);
    },
  };
  stage(node, scene, 7.4);
}

// ───────────────────────── crowd: audio in, 100 decisions out ─────────────────────────
function crowd(node) {
  const N = 100, ACTIONS = ['push', 'dance', 'hold', 'yield', 'rest'], EDGES = [0.25, 0.45, 0.65, 0.85];
  const r = rng(11);
  const ringOf = (d) => 1 + EDGES.filter((e) => d >= e).length;
  const agents = Array.from({ length: N }, (_, i) => ({ id: i, x: r(), d: 0.08 + r() * 0.9, e: 0.4 + r() * 0.6, act: 'hold', seed: r(), nerve: r() }));
  const bands = new Float32Array(20); let section = 'groove', eta = 'within_32_bars', ringCall = 1, ringT = 0, sweep = 0, lastBar = -1;
  const SECTION = (bar) => { const b = ((bar % 16) + 16) % 16; return b < 6 ? 'groove' : b < 10 ? 'build' : b < 14 ? 'drop' : 'breakdown'; };
  const ETA = { groove: 'within_32_bars', build: 'next_8_bars', drop: 'now', breakdown: 'not_soon' };
  // what each temperament tends to do in each part of the track
  const ODDS = { groove: [0.14, 0.4, 0.3, 0.06, 0.1], build: [0.44, 0.24, 0.2, 0.06, 0.06], drop: [0.34, 0.46, 0.1, 0.05, 0.05], breakdown: [0.05, 0.12, 0.28, 0.1, 0.45] };
  function decide(a) {
    const o = ODDS[section].slice();
    if (a.e < 0.25) { o[4] += 0.6; o[0] *= 0.2; o[1] *= 0.4; }
    o[0] *= 0.5 + a.nerve; const sum = o.reduce((s, v) => s + v, 0); let u = r() * sum;
    for (let i = 0; i < 5; i++) { u -= o[i]; if (u <= 0) { a.act = ACTIONS[i]; return; } } a.act = 'hold';
  }
  agents.forEach(decide);
  beat.on('step', (i, hits) => {
    const g = section === 'breakdown' ? 0.25 : section === 'drop' ? 1 : 0.8;
    const put = (lo, hi, v) => { for (let k = lo; k <= hi; k++) bands[k] = Math.max(bands[k], v * (0.75 + 0.25 * Math.sin(k * 2.3 + i))); };
    if (hits.kick) put(0, 3, 1 * g); if (hits.bass) put(2, 6, 0.8 * g); if (hits.stab) put(6, 11, 0.6);
    if (hits.clap) put(8, 13, 0.7 * g); if (hits.hat) put(14, 19, 0.5); if (hits.ohat) put(12, 19, 0.75 * g);
  });
  const scene = {
    step(t, dt) {
      const bar = Math.floor(beat.time() / 4);
      if (bar !== lastBar) { lastBar = bar; section = SECTION(bar); eta = ETA[section]; }
      for (let k = 0; k < bands.length; k++) bands[k] = Math.max(bands[k] * Math.exp(-dt * (5 + k * 0.25)), 0.06 + 0.07 * (0.5 + 0.5 * Math.sin(t * (2.1 + k * 0.37) + k * 1.9)) * (section === 'breakdown' ? 1.6 : 1));
      // each ring hears its own clip and decides, one ring after another, about every 3 s in all
      ringT += dt; sweep = Math.max(0, sweep - dt * 1.4);
      if (ringT > 0.6) { ringT = 0; ringCall = ringCall % 5 + 1; sweep = 1; agents.forEach((a) => { if (ringOf(a.d) === ringCall) decide(a); }); }
      for (const a of agents) {
        const v = a.act === 'push' ? -0.045 : a.act === 'rest' ? 0.05 : a.act === 'yield' ? 0.012 : 0;
        a.d = clamp(a.d + v * dt * (0.6 + a.nerve), 0.05, 0.98);
        a.e = clamp(a.e + (a.act === 'rest' ? 0.07 : a.act === 'push' ? -0.045 : a.act === 'dance' ? -0.03 : 0.006) * dt, 0, 1);
        a.x = clamp(a.x + Math.sin(t * 0.3 + a.seed * 40) * 0.004 * dt * (a.act === 'dance' ? 3 : 1), 0.02, 0.98);
        if (a.e <= 0.02) { a.d = 0.95; a.act = 'rest'; } // collapsed: carried to the back
      }
    },
    draw(ctx, t) {
      chrome(ctx, 'agent crowd · n=100', beat.bpm + ' bpm');
      const lx = 12, lw = 122;
      // audio in
      ctx.font = LABEL; ctx.fillStyle = DIM; ctx.fillText('audio in', lx, 42);
      const bw = lw / bands.length;
      for (let k = 0; k < bands.length; k++) {
        const h = 2 + bands[k] * 34;
        ctx.fillStyle = k < 4 ? SIG : FG; ctx.globalAlpha = k < 4 ? 1 : 0.8; ctx.fillRect(lx + k * bw, 88 - h, bw - 2, h);
      }
      ctx.globalAlpha = 1; hair(ctx, lx, 89, lw, 1);
      ctx.fillStyle = DIM; ctx.fillText('section', lx, 108); ctx.fillStyle = section === 'drop' ? SIG : FG; ctx.textAlign = 'right'; ctx.fillText(section, lx + lw, 108);
      ctx.textAlign = 'left'; ctx.fillStyle = DIM; ctx.fillText('drop', lx, 124); ctx.fillStyle = FG; ctx.textAlign = 'right'; ctx.fillText(eta.replace(/_/g, ' ').replace('within ', '<'), lx + lw, 124);
      ctx.textAlign = 'left'; hair(ctx, lx, 134, lw, 1);
      // actions out
      const counts = Object.fromEntries(ACTIONS.map((a) => [a, 0])); agents.forEach((a) => counts[a.act]++);
      ACTIONS.forEach((a, i) => {
        const y = 154 + i * 19;
        ctx.fillStyle = DIM; ctx.fillText(a, lx, y);
        ctx.fillStyle = FAINT; ctx.fillRect(lx + 44, y - 7, 56, 1);
        ctx.fillStyle = a === 'push' ? SIG : FG; ctx.fillRect(lx + 44, y - 9, 56 * counts[a] / 60, 5);
        ctx.fillStyle = FG; ctx.textAlign = 'right'; ctx.fillText(String(counts[a]).padStart(2, '0'), lx + lw, y); ctx.textAlign = 'left';
      });
      // the floor, seen from above: the DJ at the top, five rings back to the wall
      const fx = 158, fy = 36, fw = VW - fx - 12, fh = VH - fy - 12;
      hair(ctx, fx - 12, 25, 1, VH - 25);
      ctx.fillStyle = FG; ctx.fillRect(fx + fw / 2 - 22, fy, 44, 2); ctx.fillStyle = DIM; ctx.fillText('dj', fx + fw / 2 + 28, fy + 5);
      const Y = (d) => fy + 10 + d * (fh - 12);
      [0, ...EDGES, 1].forEach((e, i, arr) => {
        if (i === arr.length - 1) return;
        const y0 = Y(e), y1 = Y(arr[i + 1]);
        if (i) hair(ctx, fx, y0, fw, 1);
        if (i + 1 === ringCall && sweep > 0) { ctx.fillStyle = SIG; ctx.globalAlpha = 0.1 * sweep; ctx.fillRect(fx, y0, fw, y1 - y0); ctx.globalAlpha = 1; }
        ctx.fillStyle = i + 1 === ringCall ? SIG : FAINT; ctx.fillText('r' + (i + 1), fx + fw - 12, y1 - 4);
      });
      const kick = beat.pulse('kick', 9);
      for (const a of agents) {
        const x = fx + 6 + a.x * (fw - 26), y = Y(a.d) + (a.act === 'dance' ? -kick * 2.2 * (0.5 + a.nerve) : 0);
        const s = a.act === 'dance' ? 3.5 + kick * 1.8 : 3.5;
        ctx.globalAlpha = 0.5 + a.e * 0.5;
        if (a.act === 'rest') { ctx.fillStyle = DIM; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); ctx.fillStyle = BG; ctx.fillRect(x - 0.5, y - 0.5, 1, 1); }
        else if (a.act === 'push') { ctx.fillStyle = SIG; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); ctx.fillRect(x - 0.5, y - 5, 1, 3); }
        else { ctx.fillStyle = a.act === 'dance' ? FG : DIM; ctx.fillRect(x - s / 2, y - s / 2, s, s); }
      }
      ctx.globalAlpha = 1;
    },
  };
  stage(node, scene, 6);
}

// ───────────────────────── taste: a query against the embedding space ─────────────────────────
function taste(node) {
  // each query is anchored on the picture whose caption holds the keyword, so the top hit is a real match
  const QUERIES = [['a runner cresting a ridge', 'runner'], ['empty desert road', 'desert'], ['pencil portrait, head bowed', 'pencil'], ['tent at dusk above the sea', 'tent'], ['faces in ink and wash', 'faces'], ['a room with morning light', 'window']];
  const K = 5;
  let items = [], cents = [], imgs = new Map(), q = -1, qt = 99, hits = [], qp = [0, 0], call = '', api = null;
  const ax = 12, ay = 34, aw = VW - 24, ah = 150;
  const X = (v) => ax + 8 + (v + 1) / 2 * (aw - 16), Y = (v) => ay + 6 + (v + 1) / 2 * (ah - 12);
  const img = (src) => { if (!imgs.has(src)) { const im = new Image(); im.decoding = 'async'; im.src = new URL('assets/' + src, document.baseURI).href; im.onload = () => reducedMotion && api?.redraw(); imgs.set(src, im); } return imgs.get(src); };
  function next() {
    q = (q + 1) % QUERIES.length; qt = 0;
    const [text, key] = QUERIES[q];
    const anchor = items.find((it) => it.caption.includes(key)) || items[q * 7 % items.length];
    qp = [anchor.px + 5, anchor.py - 4];
    hits = items.map((it) => ({ it, d: Math.hypot(it.px - qp[0], it.py - qp[1]) })).sort((a, b) => a.d - b.d).slice(0, K);
    hits.forEach((h) => img(h.it.thumb));
    call = `get_exemplars("${text}", k=${K})`;
  }
  const scene = {
    step(t, dt) { if (!items.length) return; qt += dt; if (qt > 6.2) next(); },
    draw(ctx, t) {
      chrome(ctx, 'taste · embedding space', items.length ? items.length + ' vectors' : '');
      if (!items.length) return;
      // a faint grid, the clusters, the points
      ctx.fillStyle = 'rgba(233,228,216,0.05)';
      for (let gx = ax + 33; gx < ax + aw; gx += 33) ctx.fillRect(gx, ay, 1, ah);
      for (let gy = ay + 30; gy < ay + ah; gy += 30) ctx.fillRect(ax, gy, aw, 1);
      ctx.font = LABEL;
      cents.forEach((c, i) => { ctx.fillStyle = FAINT; ctx.fillRect(c[0] - 4, c[1], 9, 1); ctx.fillRect(c[0], c[1] - 4, 1, 9); ctx.fillText('c' + i, c[0] + 7, c[1] - 5); });
      const typed = Math.floor(clamp(qt / 0.9) * call.length), found = ease((qt - 1.2) / 0.9), back = qt > 2.3;
      const reach = hits.length ? hits[K - 1].d * found : 0, fade = 1 - smooth(5.5, 6.2, qt);
      for (const it of items) {
        const hit = hits.findIndex((h) => h.it === it), lit = hit >= 0 && qt > 1.2 && Math.hypot(it.px - qp[0], it.py - qp[1]) <= reach + 0.5;
        if (lit) { ctx.strokeStyle = SIG; ctx.globalAlpha = 0.55 * fade; ctx.beginPath(); ctx.moveTo(qp[0] + 0.5, qp[1] + 0.5); ctx.lineTo(it.px + 0.5, it.py + 0.5); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.fillStyle = lit ? SIG : it.kind === 'art' ? FG : '#B5B0A4'; ctx.globalAlpha = 1;
        const s = lit ? 6 : 4; ctx.fillRect(Math.round(it.px - s / 2), Math.round(it.py - s / 2), s, s);
      }
      ctx.globalAlpha = 1;
      // the query: a crosshair, and a search radius opening until it holds k neighbours
      if (qt > 0.9) {
        ctx.globalAlpha = fade; ctx.strokeStyle = SIG; ctx.fillStyle = SIG;
        ctx.fillRect(qp[0] - 6, qp[1], 13, 1); ctx.fillRect(qp[0], qp[1] - 6, 1, 13);
        if (reach > 1) { ctx.globalAlpha = 0.5 * fade; ctx.beginPath(); ctx.arc(qp[0] + 0.5, qp[1] + 0.5, reach + 3, 0, 6.2832); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      // the call, typed, then what comes back
      hair(ctx, 0, ay + ah + 6, VW, 1);
      ctx.font = CODE; const cy = ay + ah + 23;
      ctx.fillStyle = DIM; ctx.fillText('→', 12, cy); ctx.fillStyle = FG; const s = call.slice(0, typed); ctx.fillText(s, 26, cy);
      if (typed < call.length || (qt < 1.2 && Math.floor(t * 2.5) % 2)) { ctx.fillStyle = FG; ctx.fillRect(27 + ctx.measureText(s).width, cy - 9, 6, 11); }
      if (back) {
        const ty = cy + 9, th = VH - ty - 10, tw = th * 1.25;
        hits.forEach((h, i) => {
          const a = ease((qt - 2.3 - i * 0.12) / 0.4) * fade; if (a <= 0) return;
          const x = 26 + i * (tw + 22), im = img(h.it.thumb);
          ctx.globalAlpha = a;
          ctx.fillStyle = FAINT; ctx.fillRect(x, ty, tw, th);
          if (im.complete && im.naturalWidth) { const sc = Math.max(tw / im.naturalWidth, th / im.naturalHeight), sw = tw / sc, sh = th / sc; ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, ty, tw, th); }
          if (i === 0) { ctx.strokeStyle = SIG; ctx.strokeRect(x - 0.5, ty - 0.5, tw + 1, th + 1); }
          ctx.font = LABEL; ctx.fillStyle = i === 0 ? SIG : DIM; ctx.fillText(String(i + 1), x + tw + 5, ty + 9);
        });
        ctx.globalAlpha = 1;
      }
    },
  };
  api = stage(node, scene, 4.5);
  loadJSON('assets/data/tastemap.json').then((map) => {
    const xs = map.items.map((i) => i.x), ys = map.items.map((i) => i.y);
    const nx = (v) => (v - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs)) * 2 - 1, ny = (v) => (v - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys)) * 2 - 1;
    items = map.items.map((it) => ({ ...it, caption: it.caption || '', px: X(nx(it.x)), py: Y(ny(it.y)) }));
    // k-means on the map, from a fixed start, to mark where the groups sit
    const rr = rng(5); cents = Array.from({ length: 5 }, (_, i) => { const it = items[Math.floor(rr() * items.length)]; return [it.px, it.py]; });
    for (let n = 0; n < 12; n++) {
      const acc = cents.map(() => [0, 0, 0]);
      for (const it of items) { let b = 0, bd = 1e9; cents.forEach((c, i) => { const d = (c[0] - it.px) ** 2 + (c[1] - it.py) ** 2; if (d < bd) { bd = d; b = i; } }); acc[b][0] += it.px; acc[b][1] += it.py; acc[b][2]++; }
      cents = cents.map((c, i) => acc[i][2] ? [acc[i][0] / acc[i][2], acc[i][1] / acc[i][2]] : c);
    }
    cents = cents.map((c) => [Math.round(c[0]), Math.round(c[1])]);
    next(); if (reducedMotion) { qt = 4.5; api.redraw(); }
  }).catch((e) => console.error('[fig taste]', e));
}
