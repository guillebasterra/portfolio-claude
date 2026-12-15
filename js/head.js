// The head: 8,082 voxels carved from six photographs, shown as a print halftone.
// The voxels are turned and splatted into a small tone buffer; a dot screen fixed
// to the page then samples that buffer. The head moves, the screen does not.
import { INK, fitCanvas, loopWhileVisible, onceVisible, loadJSON, el, reducedMotion, clamp, lerp, smooth } from './util.js';

const SCREEN_ANGLE = 15 * Math.PI / 180;   // dot screen angle
const BASE_YAW = -0.5, BASE_PITCH = 0.08;  // a relaxed three-quarter view, looking slightly down
const ROLL = -0.075;                       // head tipped a little to one side
const SPAN = 74;                           // model units across the canvas width
const BPU = 2.4;                           // buffer cells per model unit

export default async function init(root) {
  const canvas = el('canvas', { class: 'head-canvas' });
  root.append(canvas);
  const ctx = canvas.getContext('2d');

  const data = await loadJSON('assets/data/bricks.json');
  const N = data.count;
  const pos = new Float32Array(data.pos), nrm = new Float32Array(data.nrm);
  // Centre on the bounding box and precompute each voxel's own tone.
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < N * 3; i++) { const k = i % 3; if (pos[i] < lo[k]) lo[k] = pos[i]; if (pos[i] > hi[k]) hi[k] = pos[i]; }
  const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2;
  const tone = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] -= cx; pos[i * 3 + 1] -= cy; pos[i * 3 + 2] -= cz;
    const l = (0.299 * data.col[i * 3] + 0.587 * data.col[i * 3 + 1] + 0.114 * data.col[i * 3 + 2]) / 255;
    tone[i] = 0.24 + 0.76 * Math.pow(clamp((l - 0.07) / 0.52), 0.8);  // lifted: hair is a mid grey, skin nearly bare paper
  }
  // the neck and shoulders dissolve instead of ending in a cut
  const yLo = lo[1] - cy, fade = new Float32Array(N);
  for (let i = 0; i < N; i++) fade[i] = smooth(yLo + 1.5, yLo + 13, pos[i * 3 + 1]);
  const cr = Math.cos(ROLL), sr = Math.sin(ROLL);

  // Tone buffer (darkness 0..1) and depth buffer.
  const BW = Math.round(SPAN * BPU), BH = Math.round(BW * 1.25);
  const dark = new Float32Array(BW * BH), tmp = new Float32Array(BW * BH), zbuf = new Float32Array(BW * BH);

  function rasterize(yaw, pitch) {
    dark.fill(0); zbuf.fill(-1e9);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // light from upper left, a little in front: flat window light
    const lx = -0.45, ly = 0.55, lz = 0.70;
    const ox = BW / 2, oy = BH * 0.5;
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      let x = pos[j], y = pos[j + 1], z = pos[j + 2];
      let X = x * cyw + z * syw, Z = -x * syw + z * cyw;
      let Y = y * cp - Z * sp; Z = y * sp + Z * cp;
      { const X2 = X * cr - Y * sr; Y = X * sr + Y * cr; X = X2; }
      x = nrm[j]; y = nrm[j + 1]; z = nrm[j + 2];
      let NX = x * cyw + z * syw, NZ = -x * syw + z * cyw;
      const NY = y * cp - NZ * sp; NZ = y * sp + NZ * cp;
      if (NZ < -0.25) continue;
      const lit = clamp(NX * lx + NY * ly + NZ * lz, 0, 1);
      const rim = 1 - clamp(NZ * 2.2);                       // edges darken, as a drawn contour would
      let d = 1 - tone[i] * (0.74 + 0.36 * lit);
      d = clamp(d * 1.08 + rim * 0.05, 0.05, 0.42) * fade[i];
      if (d < 0.012) continue;
      const bx = Math.round(ox + X * BPU), by = Math.round(oy - Y * BPU);
      for (let v = -1; v <= 1; v++) {
        const yy = by + v; if (yy < 0 || yy >= BH) continue;
        for (let u = -1; u <= 1; u++) {
          const xx = bx + u; if (xx < 0 || xx >= BW) continue;
          const k = yy * BW + xx;
          if (Z > zbuf[k]) { zbuf[k] = Z; dark[k] = d; }
        }
      }
    }
    // close pinholes where the carving has gaps
    for (let y = 1; y < BH - 1; y++) for (let x = 1; x < BW - 1; x++) {
      const k = y * BW + x; if (dark[k] > 0) continue;
      const a = dark[k - 1], b = dark[k + 1], c = dark[k - BW], e = dark[k + BW];
      const n = (a > 0) + (b > 0) + (c > 0) + (e > 0);
      if (n >= 3) dark[k] = -(a + b + c + e) / n;       // negative: filled this pass, not a source
    }
    for (let k = 0; k < dark.length; k++) if (dark[k] < 0) dark[k] = -dark[k];
    // one small blur, so voxel steps do not flicker through the screen
    for (let y = 1; y < BH - 1; y++) for (let x = 1; x < BW - 1; x++) {
      const k = y * BW + x;
      tmp[k] = (dark[k] * 4 + dark[k - 1] + dark[k + 1] + dark[k - BW] + dark[k + BW]) / 8;
    }
    dark.set(tmp);
  }

  function sample(u, v) {                // u, v in buffer cells, bilinear
    if (u < 0 || v < 0 || u >= BW - 1 || v >= BH - 1) return 0;
    const x = u | 0, y = v | 0, fx = u - x, fy = v - y, k = y * BW + x;
    return (dark[k] * (1 - fx) + dark[k + 1] * fx) * (1 - fy) + (dark[k + BW] * (1 - fx) + dark[k + BW + 1] * fx) * fy;
  }

  // ── state ──
  let yaw = BASE_YAW, pitch = BASE_PITCH, spin = 0, vel = 0;
  let px = 0.5, py = 0.5, lastMove = -10, now = 0;
  let mx = -1e4, my = -1e4;              // pointer in canvas CSS px
  let dragging = false, lastX = 0, lastDrag = -10;
  let reveal = reducedMotion ? 1 : 0, revealing = false;
  const ca = Math.cos(SCREEN_ANGLE), sa = Math.sin(SCREEN_ANGLE);

  addEventListener('pointermove', (e) => {
    px = e.clientX / innerWidth; py = e.clientY / innerHeight; lastMove = now;
    const r = canvas.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top;
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; vel = 0; canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab'); });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX;
    spin += dx * 0.011; vel = dx * 0.011 * 60; lastDrag = now;
  });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { dragging = false; lastDrag = now; canvas.classList.remove('grab'); });
  canvas.addEventListener('pointerleave', () => { mx = my = -1e4; });

  function draw() {
    const { w, h, dpr } = fitCanvas(canvas);
    if (!w) return;
    rasterize(yaw, pitch);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = INK;
    const P = clamp(w / 96, 3.7, 5.2);           // dot pitch, CSS px
    const s = BW / w;                            // canvas px -> buffer cells
    const R = Math.hypot(w, h) / 2, n = Math.ceil(R / P) + 1;
    const hx = w / 2, hy = h / 2;
    ctx.beginPath();
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = hx + (i * ca - j * sa) * P, y = hy + (i * sa + j * ca) * P;
      if (x < -P || y < -P || x > w + P || y > h + P) continue;
      let d = sample(x * s, y * s);
      if (d < 0.035) continue;
      if (reveal < 1) {                          // arrival: a sweep down the sheet, slightly ragged
        const jit = ((i * 7349 + j * 9151) & 255) / 255;
        d *= smooth(0, 0.22, reveal * 1.3 - (y / h) * 0.9 - jit * 0.18);
        if (d < 0.02) continue;
      }
      let r = P * 0.62 * Math.sqrt(d);
      const dm = Math.hypot(x - mx, y - my);
      if (dm < 80) r *= 1 - 0.38 * (1 - dm / 80) ** 2;   // the screen thins a little under the pointer
      if (r < 0.28) continue;
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
    }
    ctx.fill();
  }

  function frame(t, dt) {
    now = t;
    if (revealing && reveal < 1) reveal = Math.min(1, reveal + dt / 1.9);
    if (!dragging) {
      spin += vel * dt; vel *= Math.exp(-2.4 * dt);
      // left alone for a while, it comes back round to face the reader
      if (t - lastDrag > 3.5 && Math.abs(vel) < 0.05) {
        const home = Math.round(spin / (2 * Math.PI)) * 2 * Math.PI;
        spin = lerp(spin, home, 1 - Math.exp(-1.6 * dt));
      }
    }
    const still = t - lastMove > 2.5;
    const sway = Math.sin(t * 0.42) * 0.10 + Math.sin(t * 0.17 + 1) * 0.05;
    const ty = BASE_YAW + spin + (still ? sway : (px - 0.5) * 0.85 + sway * 0.3);
    const tp = BASE_PITCH + (still ? Math.sin(t * 0.31) * 0.03 : (py - 0.5) * 0.32);
    const k = 1 - Math.exp(-(dragging ? 30 : 3.2) * dt);
    yaw = lerp(yaw, ty, k); pitch = lerp(pitch, clamp(tp, -0.3, 0.3), k);
    draw();
  }

  if (reducedMotion) {
    draw(); new ResizeObserver(draw).observe(canvas);
    canvas.addEventListener('pointermove', () => { if (dragging) { yaw = BASE_YAW + spin; draw(); } });
  } else {
    draw();
    loopWhileVisible(root, frame);
    onceVisible(canvas, () => { revealing = true; }, '0px 0px -25% 0px');
  }
}
