// The desk (drawings), the contact sheet (photographs) and the viewer they share.
import { rng, loadJSON, el, reducedMotion, clamp } from './util.js';

const A = (p) => new URL('assets/' + p, document.baseURI).href;
const mid = (it) => A(it.mid || 'mid/' + it.src);
const srcset = (it) => `${A(it.thumb)} ${Math.round(180 * Math.max(1, it.w / it.h))}w, ${mid(it)} ${it.w >= it.h ? 720 : Math.round(720 * it.w / it.h)}w`;
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const says = (it, fallback) => (it.caption || '').trim() || fallback;

// Pictures load a screen or so before they are needed. Each one is given its
// address by an observer (not the browser's own lazy loading, which can leave a
// frame blank inside a rotated strip), tries once more if the request fails,
// and is checked again after the page has settled.
const loader = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { loader.unobserve(e.target); feed(e.target); }
}, { rootMargin: '900px 0px 900px 0px' });
function feed(img, again = false) {
  const p = img._pic; if (!p) return;
  if (again) { img.removeAttribute('srcset'); img.src = p.src + (p.src.includes('?') ? '&' : '?') + 'r=' + Date.now(); return; }
  if (p.sizes) img.sizes = p.sizes;
  if (p.srcset) img.srcset = p.srcset;
  img.src = p.src;
}
function picture(attrs, pic) {
  const img = el('img', { alt: '', draggable: 'false', ...attrs });
  img._pic = pic; img._tries = 0;
  img.addEventListener('error', () => { if (img._tries++ < 2) setTimeout(() => feed(img, true), 300 * img._tries); });
  loader.observe(img);
  return img;
}
const dead = (img) => img.isConnected && img._pic && img.getAttribute('src') && img.complete && img.naturalWidth === 0;
function sweep() { document.querySelectorAll('.sheet img, .frame img').forEach((img) => { if (dead(img) && img._tries++ < 3) feed(img, true); }); }
addEventListener('load', () => { setTimeout(sweep, 1500); setTimeout(sweep, 6000); });
addEventListener('pageshow', (e) => { if (e.persisted) sweep(); });

export default async function init(doc = document) {
  const work = await loadJSON('assets/data/work.json');
  const viewer = makeViewer(doc);
  const desk = doc.getElementById('desk');
  const sheet = doc.getElementById('contact-sheet');
  const dc = doc.getElementById('desk-count'), fc = doc.getElementById('film-count');
  if (dc) dc.textContent = `${work.art.length} sheets`;
  if (fc) fc.textContent = `${work.photography.length} frames`;
  if (desk) makeDesk(desk, work.art, viewer);
  if (sheet) makeContactSheet(sheet, work.photography, viewer);
}

/* ───────────────────────────── the desk ───────────────────────────── */

function makeDesk(desk, items, viewer) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  let top = 1;
  const sheets = items.map((it, i) => {
    const img = picture({ width: it.w, height: it.h }, { srcset: srcset(it), src: mid(it) });
    const note = it.caption ? el('span', { class: 'cap sheet-note', 'aria-hidden': 'true', text: it.caption }) : null;
    const b = el('button', { class: 'sheet' + (it.select ? ' pick' : ''), type: 'button', 'aria-label': cap1(says(it, 'drawing')) + '. Open.' }, img, note);
    const s = { it, i, b, img, x: 0, y: 0, w: 0, h: 0, r: 0, vx: 0, vy: 0, tx: 0, ty: 0, held: false, lift: 0 };
    b.addEventListener('click', (e) => { if (s.dragged) { s.dragged = false; e.preventDefault(); return; } viewer.open(items, i, b, 'drawing'); });
    desk.append(b);
    return s;
  });

  const place = (s) => {
    const tilt = s.lift > 0.001 ? ` perspective(900px) rotateX(${s.tx.toFixed(2)}deg) rotateY(${s.ty.toFixed(2)}deg)` : '';
    s.b.style.transform = `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0)${tilt} rotate(${s.r.toFixed(2)}deg) scale(${(1 + 0.035 * s.lift).toFixed(4)})`;
  };

  let free = false, W = 0;
  function layout() {
    const w = desk.clientWidth;
    const wantFree = fine.matches && w >= 760;
    if (wantFree === free && Math.abs(w - W) < 2) return;
    W = w; free = wantFree;
    desk.classList.toggle('free', free);
    desk.classList.toggle('flow', !free);
    if (!free) { desk.style.height = ''; sheets.forEach((s) => { s.b.style.cssText = ''; }); return; }
    const r = rng(1911);
    const cols = W >= 1180 ? 5 : 4, cw = W / cols;
    const hs = Array.from({ length: cols }, (_, c) => (c % 2 ? 70 : 0) + r.range(0, 50));
    const order = [14, 2, 7, 10, 16, 0, 18, 4, 12, 9, 20, 5, 1, 13, 17, 3, 8, 6, 19, 15, 11].filter((i) => i < sheets.length);
    sheets.forEach((s) => { if (!order.includes(s.i)) order.push(s.i); });
    order.forEach((idx, z) => {
      const s = sheets[idx], it = s.it, land = it.w > it.h * 1.1;
      const k = it.select ? r.range(1.0, 1.1) : land ? r.range(0.9, 1.02) : r.range(0.56, 0.8);
      s.w = cw * k * (it.select && land ? 1.15 : 1); s.h = s.w * it.h / it.w;
      let c = 0;
      for (let j = 1; j < cols; j++) if (hs[j] < hs[c] - 1) c = j;
      const cx = c * cw + cw / 2 + r.range(-0.1, 0.1) * cw;
      s.x = clamp(cx - s.w / 2, 0, W - s.w);
      s.y = hs[c] + r.range(24, 96);
      hs[c] = s.y + s.h - r.range(0, 26);
      s.r = r.range(-1, 1) * (it.select ? 1.6 : 4.2);
      s.b.style.width = s.w.toFixed(1) + 'px';
      s.b.style.zIndex = ++top;
      s.b.classList.toggle('note-left', s.x + s.w / 2 > W * 0.72);
      s.vx = s.vy = s.tx = s.ty = s.lift = 0;
      place(s);
    });
    desk.style.height = Math.ceil(Math.max(...hs) + 60) + 'px';
  }
  layout();
  new ResizeObserver(layout).observe(desk);
  fine.addEventListener('change', layout);

  // Carrying a sheet.
  let raf = 0;
  const active = new Set();
  const run = () => { if (!raf) raf = requestAnimationFrame(step); };
  function step() {
    raf = 0;
    for (const s of active) {
      if (s.held) {
        s.lift += (1 - s.lift) * 0.25;
      } else {
        s.x += s.vx; s.y += s.vy; s.vx *= 0.9; s.vy *= 0.9;
        const H = desk.clientHeight;
        s.x = clamp(s.x, -s.w * 0.4, W - s.w * 0.6); s.y = clamp(s.y, -s.h * 0.3, H - s.h * 0.7);
        s.lift *= 0.82;
      }
      const gx = clamp(s.vx * 0.9, -9, 9), gy = clamp(-s.vy * 0.9, -9, 9);
      s.ty += (gx - s.ty) * 0.18; s.tx += (gy - s.tx) * 0.18;
      if (s.held) { s.vx *= 0.7; s.vy *= 0.7; }
      place(s);
      if (!s.held && s.lift < 0.004 && Math.hypot(s.vx, s.vy) < 0.05) { s.lift = 0; s.vx = s.vy = 0; place(s); s.b.classList.remove('carried'); active.delete(s); }
    }
    if (active.size) run();
  }
  sheets.forEach((s) => {
    const b = s.b; let sx = 0, sy = 0, ox = 0, oy = 0, lx = 0, ly = 0, id = null;
    b.addEventListener('pointerdown', (e) => {
      if (!free || e.pointerType === 'touch' || e.button !== 0) return;
      id = e.pointerId; sx = lx = e.clientX; sy = ly = e.clientY; ox = s.x; oy = s.y; s.dragged = false; s.moved = false;
      b.setPointerCapture(id);
    });
    b.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!s.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        s.moved = true; s.held = true; b.style.zIndex = ++top; b.classList.add('carried'); active.add(s); run();
      }
      s.vx = s.vx * 0.4 + (e.clientX - lx) * 0.6; s.vy = s.vy * 0.4 + (e.clientY - ly) * 0.6; lx = e.clientX; ly = e.clientY;
      s.x = ox + dx; s.y = oy + dy;
      if (reducedMotion) { s.vx = s.vy = 0; }
    });
    const up = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (s.moved) { s.dragged = true; s.held = false; s.moved = false; setTimeout(() => { s.dragged = false; }, 60); run(); }
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('dragstart', (e) => e.preventDefault());
  });
}

/* ───────────────────────── the contact sheet ───────────────────────── */

const STOCK = 'basterra safety film 5063';

function makeContactSheet(root, items, viewer) {
  let per = 0;
  const build = () => {
    const w = root.clientWidth;
    const p = w >= 1000 ? 6 : w >= 620 ? 4 : 3;
    if (p === per) return;
    per = p;
    root.textContent = '';
    const r = rng(35);
    const n = items.length, strips = Math.ceil(n / per);
    for (let s = 0; s < strips; s++) {
      const part = items.slice(s * per, s * per + per);
      const strip = el('div', { class: 'strip', style: `--n:${part.length};--per:${per};--dx:${r.range(-9, 9).toFixed(1)}px;--rot:${r.range(-0.28, 0.28).toFixed(2)}deg` });
      const head = el('div', { class: 'strip-print', 'aria-hidden': 'true' });
      const frames = el('div', { class: 'strip-frames' });
      const foot = el('div', { class: 'strip-print strip-nums', 'aria-hidden': 'true' });
      part.forEach((it, j) => {
        const i = s * per + j, num = i + 1, tall = it.h > it.w * 1.05;
        head.append(el('span', { text: (i + s) % 3 === 0 ? STOCK : (i + s) % 3 === 1 ? '' : '▸ ' + String(11 + ((i * 7) % 23)).padStart(2, '0') }));
        foot.append(el('span', {}, el('i', { text: '▸' + num }), el('i', { text: num + 'a' })));
        const img = picture({}, { srcset: srcset(it), sizes: `(min-width: 1000px) 16vw, (min-width: 620px) 24vw, 32vw`, src: A(it.thumb) });
        const b = el('button', { class: 'frame' + (tall ? ' tall' : ''), type: 'button', 'aria-label': `Frame ${num}: ${says(it, 'photograph')}. Open.` }, img);
        b.addEventListener('click', () => viewer.open(items, i, b, 'photograph'));
        frames.append(b);
      });
      strip.append(head, frames, foot);
      root.append(strip);
    }
  };
  build();
  new ResizeObserver(build).observe(root);
}

/* ───────────────────────────── the viewer ───────────────────────────── */

function makeViewer(doc) {
  const chev = (dir) => el('svg', { viewBox: '0 0 11 22', 'aria-hidden': 'true' }, el('path', { svg: 1, d: dir < 0 ? 'M10 1 1 11l9 10' : 'M1 1l9 10-9 10' }));
  const img = el('img', { alt: '' });
  const frame = el('button', { class: 'viewer-frame', type: 'button', 'aria-label': 'Next picture' }, img);
  const prev = el('button', { class: 'viewer-turn prev', type: 'button', 'aria-label': 'Previous picture' }, chev(-1));
  const next = el('button', { class: 'viewer-turn next', type: 'button', 'aria-label': 'Next picture' }, chev(1));
  const close = el('button', { class: 'cap viewer-close', type: 'button', text: 'close ×', 'aria-label': 'Close' });
  const note = el('p', { class: 'cap viewer-note', 'aria-live': 'polite' });
  const count = el('p', { class: 'cap viewer-count' });
  const root = el('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Picture viewer', hidden: true }, close, prev, frame, next, note, count);
  doc.body.append(root);

  let set = [], at = 0, from = null, token = 0;
  const show = (i) => {
    at = (i + set.length) % set.length;
    const it = set[at], my = ++token;
    img.classList.remove('in');
    const full = new Image();
    full.onload = full.onerror = () => {
      if (my !== token) return;
      img.src = full.src; img.alt = says(it, set.kind || 'picture');
      img.style.aspectRatio = `${it.w} / ${it.h}`;
      requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('in')));
    };
    full.src = A(it.src);
    note.textContent = it.caption || '';
    count.textContent = `${String(at + 1).padStart(2, '0')} / ${set.length}`;
    for (const d of [1, -1]) { const p = new Image(); p.src = A(set[(at + d + set.length) % set.length].src); }
  };
  const open = (items, i, opener, kind = 'picture') => {
    set = items; set.kind = kind; from = opener || doc.activeElement;
    root.hidden = false;
    doc.documentElement.classList.add('viewing');
    void root.offsetWidth; root.classList.add('on');
    show(i);
    frame.focus({ preventScroll: true });
  };
  const shut = () => {
    if (root.hidden) return;
    token++;
    root.classList.remove('on');
    doc.documentElement.classList.remove('viewing');
    const done = () => { root.hidden = true; img.removeAttribute('src'); img.classList.remove('in'); };
    reducedMotion ? done() : setTimeout(done, 220);
    if (from && from.focus) from.focus({ preventScroll: true });
  };
  frame.addEventListener('click', () => show(at + 1));
  next.addEventListener('click', () => show(at + 1));
  prev.addEventListener('click', () => show(at - 1));
  close.addEventListener('click', shut);
  root.addEventListener('click', (e) => { if (e.target === root || e.target === note || e.target === count) shut(); });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); shut(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); show(at + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); show(at - 1); }
    else if (e.key === 'Tab') {
      const f = [close, prev, frame, next].filter((b) => b.offsetParent !== null);
      const k = f.indexOf(doc.activeElement);
      e.preventDefault();
      f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  // swipe
  let tx = 0, ty = 0, tid = null, swiped = false;
  root.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; tid = e.pointerId; tx = e.clientX; ty = e.clientY; swiped = false; });
  root.addEventListener('pointerup', (e) => {
    if (e.pointerId !== tid) return; tid = null;
    const dx = e.clientX - tx, dy = e.clientY - ty;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { swiped = true; show(at + (dx < 0 ? 1 : -1)); setTimeout(() => { swiped = false; }, 80); }
  });
  root.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
  return { open, close: shut };
}
