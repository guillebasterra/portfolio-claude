// The hero: a dune drawn in pen lines, the name standing behind its crest,
// and one small figure running along the ridge. The light on the sand comes
// from where the sun actually is over New York at this minute.
import * as THREE from 'three';
import { clamp, lerp, smooth, fitCanvas, loopWhileVisible, reducedMotion, RED, INK } from './util.js';

/* ── the dune, written twice: once for the GPU, once for the runner's feet ── */
const LAMBDA = 78, K = 0.7, AMP = 15, THETA = 0.3, SPEED = 3.4;
const CT = Math.cos(THETA), ST = Math.sin(THETA);
const fract = (x) => x - Math.floor(x);
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const asym = (u, k) => { const s = fract(u); return s < k ? sst(0, k, s) : 1 - sst(k, 1, s); };
const warp = (x) => 9 * Math.sin(x * 0.031 + 0.7) + 4 * Math.sin(x * 0.083 + 2.1);
function height(qx, qy) {
  const u1 = (qy + warp(qx)) / LAMBDA;
  let h = AMP * (0.78 + 0.22 * Math.sin(qx * 0.017 + 1.0)) * asym(u1, K);
  const u2 = (qy * 0.9 + qx * 0.42 + 3 * Math.sin(qx * 0.09 + 4.0)) / 23;
  h += 1.5 * asym(u2, 0.62) * (0.5 + 0.5 * Math.sin(qx * 0.03 + qy * 0.05));
  return h;
}
const crestY = (qx, n = 0) => LAMBDA * (n + K) - warp(qx);

const DUNE = /* glsl */`
  const float LAMBDA = ${LAMBDA.toFixed(1)}; const float K = ${K}; const float AMP = ${AMP.toFixed(1)};
  const float CT = ${CT.toFixed(6)}; const float ST = ${ST.toFixed(6)};
  uniform vec2 uOff;
  float asym(float u, float k) { float s = fract(u); return s < k ? smoothstep(0., k, s) : 1. - smoothstep(k, 1., s); }
  float warp(float x) { return 9. * sin(x * 0.031 + 0.7) + 4. * sin(x * 0.083 + 2.1); }
  // world (x, forward) -> dune coordinates: q.x along the crests, q.y across them
  vec2 toDune(vec2 p) { return vec2(p.x * CT - p.y * ST, p.x * ST + p.y * CT) + uOff; }
  float sec(vec2 q) { float u2 = (q.y * 0.9 + q.x * 0.42 + 3. * sin(q.x * 0.09 + 4.0)) / 23.; return asym(u2, 0.62) * (0.5 + 0.5 * sin(q.x * 0.03 + q.y * 0.05)); }
  float height(vec2 q) {
    float u1 = (q.y + warp(q.x)) / LAMBDA;
    return AMP * (0.78 + 0.22 * sin(q.x * 0.017 + 1.0)) * asym(u1, K) + 1.5 * sec(q);
  }
`;

const VERT = /* glsl */`
  ${DUNE}
  varying vec3 vW; varying vec3 vN;
  void main() {
    vec2 f = vec2(position.x, -position.z);
    vec2 q = toDune(f);
    float h = height(q);
    float e = 0.35;
    float hx = height(toDune(f + vec2(e, 0.))) - h;
    float hz = height(toDune(f + vec2(0., e))) - h;
    vN = normalize(vec3(-hx, e, hz));
    vW = vec3(position.x, h, position.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  }
`;

const FRAG = /* glsl */`
  precision highp float;
  ${DUNE}
  uniform vec3 uSun; uniform float uNight; uniform vec3 uCam; uniform float uPx; uniform vec3 uPaper; uniform vec3 uInk; uniform float uFar; uniform float uIn;
  varying vec3 vW; varying vec3 vN;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  // One family of pen lines. L: line coordinate (a line at every half-integer).
  // along: coordinate running down the line, for pressure and breaks.
  float pen(float L, float along, float weight, float gaps) {
    float fw = fwidth(L);
    float d = abs(fract(L) - 0.5) / max(fw, 1e-5);
    float id = floor(L);
    float n = vnoise(vec2(along + id * 7.13, id * 1.7));
    float w = uPx * weight * (0.5 + 1.0 * n);
    float keep = smoothstep(0.0, 0.22, n - gaps);
    float a = (1. - smoothstep(w - 0.55, w + 0.55, d)) * keep;
    return a * (1. - smoothstep(0.16, 0.36, fw));
  }
  void main() {
    vec2 q = toDune(vec2(vW.x, -vW.z));
    float u1 = (q.y + warp(q.x)) / LAMBDA;
    float s = fract(u1);
    vec3 n = normalize(vN);
    float ndl = clamp(dot(n, uSun), 0., 1.);
    float shade = mix(1. - ndl, 0.93, uNight);
    float slip = smoothstep(K, K + 0.012, s) * (1. - smoothstep(0.93, 1.0, s));

    // wind ripples: lines that follow the crest and bend round the small dunes
    float L1 = u1 * 62. + 1.6 * sec(q) + 0.25 * vnoise(q * 0.06);
    float a1 = pen(L1, q.x * 0.16, mix(0.1, 0.4, smoothstep(0.1, 0.95, shade)), mix(0.7, 0.12, smoothstep(0.05, 0.8, shade)));
    a1 *= 1. - slip;
    // the slip face: hatched down the fall line, heavier
    float L2 = q.x / 1.25 + 0.6 * vnoise(vec2(q.x * 0.7, s * 9.));
    float a2 = pen(L2, s * 26., mix(0.3, 0.8, shade), mix(0.5, 0.1, shade)) * slip;
    // and a second, slanted pass where it is darkest
    float L3 = (q.x + (s - K) * LAMBDA * 0.9) / 1.7;
    float a3 = pen(L3, s * 31. + 9., 0.5, 0.35) * slip * smoothstep(0.55, 0.85, shade);
    // the crest itself, one firm line
    float dc = abs(s - K) / max(fwidth(u1), 1e-5);
    float a4 = (1. - smoothstep(uPx * 0.5, uPx * 0.5 + 1.1, dc)) * (0.55 + 0.45 * vnoise(vec2(q.x * 0.3, 3.)));

    float dist = length(vW - uCam);
    float fog = 1. - smoothstep(uFar * 0.35, uFar, dist);
    float ink = max(max(a1, a2), max(a3, a4)) * fog * smoothstep(14., 46., dist);
    // the drawing arrives from the crest outwards
    ink *= smoothstep(0., 0.25, uIn * 1.25 - abs(s - K) * 0.9 - floor(abs(u1)) * 0.08);
    float fill = 1. - smoothstep(uFar * 0.8, uFar * 1.15, dist);
    vec3 col = mix(uPaper, uInk, ink * 0.92);
    gl_FragColor = vec4(col * fill, fill);
  }
`;

/* ── where the sun is ── */
const NYC = { lat: 40.7557, lon: -73.956 };
function sunAt(date) {
  const rad = Math.PI / 180, d = date / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24, ha = (gmst * 15 + NYC.lon) * rad - ra, lat = NYC.lat * rad;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
  return { alt, az: (az + 2 * Math.PI) % (2 * Math.PI) };
}
const nycTime = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
function nextCrossing(from, rising) {
  for (let m = 1; m <= 1440; m++) { const t = new Date(+from + m * 60000); if ((sunAt(t).alt > 0) === rising) return t; }
  return null;
}

/* ── the runner: a few strokes and a run cycle ── */
function drawRunner(ctx, x, y, size, phase, lean) {
  const TAU = Math.PI * 2;
  const leg = (ph) => {
    const th = 0.14 + 0.66 * Math.sin(TAU * ph);
    const kn = 0.28 + 1.55 * Math.pow(Math.max(0, Math.cos(TAU * (ph - 0.95))), 1.4);
    return [th, th - kn];
  };
  const arm = (ph) => { const up = -0.08 - 0.75 * Math.sin(TAU * ph); return [up, up + 1.35 + 0.25 * Math.sin(TAU * ph)]; };
  const TH = 0.245, SH = 0.25, TO = 0.3, UA = 0.15, FA = 0.14;
  const pt = (ox, oy, ang, len) => [ox + Math.sin(ang) * len, oy - Math.cos(ang) * len]; // angle from straight down, +forward; y up
  const legs = [leg(phase), leg(phase + 0.5)].map(([a, b]) => { const k = pt(0, 0, a, TH), f = pt(k[0], k[1], b, SH); return { k, f }; });
  const low = Math.min(legs[0].f[1], legs[1].f[1]);
  const hipY = -low + 0.035 * Math.abs(Math.sin(TAU * phase * 2 + 0.6)) + 0.02;
  const torso = 0.2 + lean;
  const sh = [Math.sin(torso) * TO, hipY + Math.cos(torso) * TO];
  const head = [sh[0] + Math.sin(torso) * 0.105, sh[1] + Math.cos(torso) * 0.105];
  const P = (px, py) => [x + px * size, y - py * size];
  ctx.strokeStyle = RED; ctx.fillStyle = RED; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const stroke = (pts, w) => { ctx.lineWidth = Math.max(1, w * size); ctx.beginPath(); pts.forEach((p, i) => { const s = P(p[0], p[1]); i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]); }); ctx.stroke(); };
  const arms = [arm(phase + 0.5), arm(phase)].map(([a, b]) => { const e = pt(sh[0], sh[1], a, UA), h = pt(e[0], e[1], b, FA); return { e, h }; });
  stroke([sh, arms[1].e, arms[1].h], 0.05);
  stroke([[0, hipY], [legs[1].k[0], hipY + legs[1].k[1]], [legs[1].f[0], hipY + legs[1].f[1]]], 0.07);
  stroke([[0, hipY], sh], 0.125);
  stroke([[0, hipY], [legs[0].k[0], hipY + legs[0].k[1]], [legs[0].f[0], hipY + legs[0].f[1]]], 0.075);
  stroke([sh, arms[0].e, arms[0].h], 0.055);
  const h = P(head[0], head[1]); ctx.beginPath(); ctx.arc(h[0], h[1], Math.max(1.2, 0.068 * size), 0, TAU); ctx.fill();
}

export default function init(root) {
  const canvas = root.querySelector('#terrain'), over = root.querySelector('#runner'), name = root.querySelector('#name');
  const stick = root.querySelector('.hero-stick') || root;
  const clockEl = root.querySelector('#clock'), figEl = root.querySelector('#fig0');

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 900);
  const geo = new THREE.PlaneGeometry(520, 430, 640, 760); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -195);
  const uniforms = {
    uOff: { value: new THREE.Vector2(0, 0) }, uSun: { value: new THREE.Vector3(0.4, 0.5, -0.6).normalize() }, uNight: { value: 0 },
    uCam: { value: new THREE.Vector3() }, uPx: { value: 1 }, uFar: { value: 300 }, uIn: { value: reducedMotion ? 1 : 0 },
    uPaper: { value: new THREE.Color('#F5F5EF').convertLinearToSRGB() }, uInk: { value: new THREE.Color(INK).convertLinearToSRGB() },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
  const ctx = over.getContext('2d');

  // light and captions, refreshed each minute
  function light() {
    const now = new Date(), s = sunAt(now), deg = 180 / Math.PI;
    const alt = Math.max(s.alt, 5 / deg);
    // camera looks south: east is on the left, north is behind
    uniforms.uSun.value.set(-Math.sin(s.az) * Math.cos(alt), Math.sin(alt), Math.cos(s.az) * Math.cos(alt)).normalize();
    uniforms.uNight.value = smooth(1, -7, s.alt * deg);
    clockEl.textContent = `${nycTime(now)} local`;
    const altD = Math.round(s.alt * deg), azD = Math.round(s.az * deg);
    if (s.alt > 0) figEl.textContent = `fig. 0 — dune, pen. lit by the sun over new york as it stands now: ${altD}° up, bearing ${azD}°.`;
    else { const up = nextCrossing(now, true); figEl.textContent = `fig. 0 — dune, pen. the sun is under new york${up ? ` until ${nycTime(up)}` : ''}, so it is drawn dark.`; }
  }
  light(); setInterval(light, 60000);

  let W = 1, H = 1, dpr = 1;
  function resize() {
    const f = fitCanvas(over); W = f.w; H = f.h; dpr = f.dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // keep the same horizontal field on tall screens
    camera.fov = W / H > 1.2 ? 30 : clamp(2 * Math.atan(Math.tan(15 * Math.PI / 180) * 1.2 / (W / H)) * 180 / Math.PI, 30, 62);
    camera.updateProjectionMatrix();
    uniforms.uPx.value = dpr;
  }
  new ResizeObserver(resize).observe(stick); resize();

  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { ptr.tx = e.clientX / innerWidth - 0.5; ptr.ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  const v = new THREE.Vector3(), look = new THREE.Vector3();
  // dune coords (with flow offset removed) -> world
  const toWorld = (qx, qy, off, out) => { const a = qx - off.x, b = qy - off.y; const x = a * CT + b * ST, f = -a * ST + b * CT; return out.set(x, height(qx, qy), -f); };
  const RUN_X = 2; // where along the crest the runner sits, before flow
  let dist = 0, t0 = 0, sp = 0;

  function frame(t, dt) {
    if (!t0) t0 = t;
    uniforms.uIn.value = reducedMotion ? 1 : clamp((t - t0) / 2.6);
    const r = root.getBoundingClientRect();
    const target = clamp(-r.top / Math.max(1, r.height - innerHeight));
    sp = lerp(sp, target, 1 - Math.exp(-dt * 9));
    if (!reducedMotion) dist += dt * SPEED;
    ptr.x = lerp(ptr.x, ptr.tx, 1 - Math.exp(-dt * 3)); ptr.y = lerp(ptr.y, ptr.ty, 1 - Math.exp(-dt * 3));

    // the ground flows back along the crest; the runner stays put on screen
    const off = uniforms.uOff.value.set(dist, 0);
    const e = smooth(0, 1, sp), rise = e * e;
    const portrait = W / H < 0.9;
    camera.position.set(lerp(-3, 10, e) + ptr.x * 2.2, lerp(5.2, 150, rise) - ptr.y * 0.8, lerp(portrait ? 34 : 18, 60, e));
    look.set(lerp(3, 8, e), lerp(portrait ? 24 : 20.5, -8, e), lerp(-60, -92, e));
    camera.lookAt(look);
    uniforms.uCam.value.copy(camera.position);
    uniforms.uFar.value = lerp(250, 460, e);
    renderer.render(scene, camera);

    // the name sinks as the camera climbs
    name.style.opacity = String(1 - smooth(0.25, 0.7, sp));
    name.style.translate = `0 ${(sp * 9).toFixed(2)}vh`;

    // runner + footprints
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const qx = RUN_X + dist; // roughly centred, right of the middle
    const proj = (qx_, lift = 0) => { toWorld(qx_, crestY(qx_), off, v); v.y += lift; const w = v.clone(); v.project(camera); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, w }; };
    const feet = proj(qx), top = proj(qx, 2.1), ahead = proj(qx + 1.2);
    const size = Math.max(7, Math.hypot(top.x - feet.x, top.y - feet.y));
    const slope = Math.atan2(-(ahead.y - feet.y), Math.max(1, ahead.x - feet.x));
    const STRIDE = 2.9, phase = dist / STRIDE;
    const show = uniforms.uIn.value;
    // footprints: world-fixed marks behind, fading
    ctx.fillStyle = INK;
    const first = Math.floor((qx - 0.4) / (STRIDE / 2));
    for (let i = 0; i < 46; i++) {
      const fx = (first - i) * (STRIDE / 2); const p = proj(fx);
      const a = (1 - i / 46) * 0.55 * show; if (a <= 0 || p.x < -20) continue;
      const rr = Math.max(0.6, size * 0.028);
      ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(p.x, p.y + rr * (i % 2 ? 0.6 : -0.2), rr * 1.5, rr * 0.8, 0, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = clamp(show * 2 - 0.9);
    drawRunner(ctx, feet.x, feet.y, size, phase, clamp(slope * 0.35, -0.12, 0.2));
    ctx.globalAlpha = 1;
  }
  loopWhileVisible(root, frame, '0px');
  if (reducedMotion) requestAnimationFrame((ms) => frame(ms / 1000, 0.016));
}
