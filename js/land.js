// A small piece of country: rolling hills under grass, weather overhead.
// Painted in pastels, lit by wherever the sun is over New York right now.
//
//   const land = createLand({ land: canvas, sky: canvasOrNull, seed, ... })
//   land.frame(t, dt, { scroll, px, py })   draw one frame
//   land.palette                            the colours in use (for the page to borrow)
import * as THREE from 'three';
import { clamp, lerp, smooth, fitCanvas } from './util.js';

/* ── the sun ── */
const NYC = { lat: 40.7557, lon: -73.956 };
export function sunAt(date) {
  const rad = Math.PI / 180, d = date / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24, ha = (gmst * 15 + NYC.lon) * rad - ra, lat = NYC.lat * rad;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha));
  return { alt: alt / rad, az: ((az / rad) + 360) % 360 };
}

/* ── colours through the day, keyed by the sun's height in degrees ── */
const KEYS = [
  { at: -12, top: '#1A2342', hor: '#3B4870', sun: '#C9D3F0', cloud: '#56618A', cloudSh: '#2A3358', g1: '#2B4A48', g2: '#3B5E52', g3: '#48566E', shadow: '#161D36', haze: '#3B4870', mtn: '#2A3560', ink: '#F3F1E8', fg: '#F3F1E8', flower: 0.25, stars: 1 },
  { at: -3, top: '#5A6CA6', hor: '#F3B9A2', sun: '#FFC7A0', cloud: '#F7C5B6', cloudSh: '#8E86B4', g1: '#55786A', g2: '#7A9A6E', g3: '#8C88A8', shadow: '#454878', haze: '#DCB0AA', mtn: '#7E7AA8', ink: '#2A2933', fg: '#F6EFE4', flower: 0.6, stars: 0.15 },
  { at: 7, top: '#9AB6DE', hor: '#F9DCB6', sun: '#FFE3AE', cloud: '#FDEBD6', cloudSh: '#C9B9CF', g1: '#86A85A', g2: '#C6C46C', g3: '#A7B98C', shadow: '#666C9E', haze: '#EFD9BC', mtn: '#A9A9CC', ink: '#2F2D28', fg: '#2F2D28', flower: 1, stars: 0 },
  { at: 30, top: '#9BC4EA', hor: '#E6F0E0', sun: '#FFF7E0', cloud: '#FFFFFF', cloudSh: '#C4D3E6', g1: '#7FB262', g2: '#B9D276', g3: '#97C39A', shadow: '#6A84B2', haze: '#D9E8E0', mtn: '#A6BEDC', ink: '#2F2D28', fg: '#2F2D28', flower: 1, stars: 0 },
];
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const toHex = (c) => '#' + c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
export function paletteAt(alt) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  if (alt <= a.at) b = a; else if (alt >= b.at) a = b;
  else for (let i = 0; i < KEYS.length - 1; i++) if (alt >= KEYS[i].at && alt <= KEYS[i + 1].at) { a = KEYS[i]; b = KEYS[i + 1]; }
  const t = a === b ? 0 : smooth(a.at, b.at, alt), out = {};
  for (const k in a) {
    if (k === 'at') continue;
    if (typeof a[k] === 'number') out[k] = lerp(a[k], b[k], t);
    else { const x = hex(a[k]), y = hex(b[k]); out[k] = x.map((v, i) => lerp(v, y[i], t)); }
  }
  out.hex = (k) => toHex(out[k]);
  return out;
}

/* ── the ground, written twice: for the GPU and for the camera's feet ── */
function makeHeight(seed) {
  const s = seed * 1.7;
  return (x, z) => 5.5 * Math.sin(x * 0.021 + 1.3 + s) * Math.cos(z * 0.017 + 0.4 - s)
    + 3.2 * Math.sin(x * 0.043 - z * 0.031 + 2.0 + s)
    + 1.3 * Math.sin(x * 0.11 + 0.5) * Math.sin(z * 0.09 + 1.7 + s)
    + 0.35 * Math.sin(x * 0.31 + z * 0.27);
}
const COMMON = /* glsl */`
  uniform float uSeed; uniform float uT; uniform vec2 uWind;
  uniform vec3 uG1; uniform vec3 uG2; uniform vec3 uG3; uniform vec3 uShadow; uniform vec3 uHaze; uniform vec3 uSunCol; uniform vec3 uSunDir;
  uniform vec3 uCam; uniform float uFar;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
  float height(vec2 p) { float s = uSeed * 1.7;
    return 5.5 * sin(p.x * 0.021 + 1.3 + s) * cos(p.y * 0.017 + 0.4 - s) + 3.2 * sin(p.x * 0.043 - p.y * 0.031 + 2.0 + s)
      + 1.3 * sin(p.x * 0.11 + 0.5) * sin(p.y * 0.09 + 1.7 + s) + 0.35 * sin(p.x * 0.31 + p.y * 0.27); }
  // what colour the grass is here: broad patches of three greens
  vec3 ground(vec2 p) {
    float a = fbm(p * 0.016 + uSeed), b = vnoise(p * 0.05 + 7. + uSeed);
    vec3 c = mix(uG1, uG2, smoothstep(0.32, 0.68, a));
    c = mix(c, uG3, smoothstep(0.5, 0.85, b) * 0.65);
    // dry, straw-coloured ground where the grass thins
    return mix(c, uSunCol * vec3(0.9, 0.82, 0.55), smoothstep(0.62, 0.9, fbm(p * 0.011 + 31. + uSeed)) * 0.55);
  }
  // wind: slow bands of gust crossing the hills
  float gust(vec2 p) { return fbm(p * 0.035 - uT * uWind * 0.55); }
  vec3 haze(vec3 c, float dist) { return mix(c, uHaze, (1. - exp(-pow(dist / uFar, 1.25) * 1.9)) * 0.92); }
`;

const GROUND_V = /* glsl */`
  ${COMMON}
  varying vec3 vW; varying vec3 vN;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.);
    vec2 p = wp.xz; float h = height(p), e = 0.6;
    vN = normalize(vec3(h - height(p + vec2(e, 0.)), e, h - height(p + vec2(0., e))));
    vW = vec3(p.x, h, p.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  }`;
const GROUND_F = /* glsl */`
  precision highp float;
  ${COMMON}
  uniform float uNear;
  varying vec3 vW; varying vec3 vN;
  void main() {
    vec2 p = vW.xz; float dist = length(vW - uCam);
    vec3 c = ground(p);
    float ndl = clamp(dot(normalize(vN), uSunDir) * 0.75 + 0.35, 0., 1.);
    // under the blades it is darker; far off, the hill is its own average with strokes in it
    float under = 1. - smoothstep(uNear * 0.55, uNear * 1.05, dist);
    float strokes = vnoise(vec2(p.x * 2.6 + p.y * 0.9, p.y * 0.55)) * 0.6 + vnoise(p * vec2(0.5, 3.1)) * 0.4;
    c = mix(c, uShadow, (1. - ndl) * 0.55 + under * 0.3);
    c += (strokes - 0.5) * 0.1 + uSunCol * 0.035 * (1. - under);
    float g = gust(p);
    c += uSunCol * smoothstep(0.48, 0.8, g) * 0.1 * ndl;
    c = haze(c, dist);
    float a = 1. - smoothstep(uFar * 0.82, uFar, dist);
    gl_FragColor = vec4(c * a, a);
  }`;

const BLADE_V = /* glsl */`
  ${COMMON}
  attribute vec2 aOff; attribute vec4 aRnd;
  uniform vec2 uCenter; uniform float uR; uniform float uTall;
  varying float vY; varying vec2 vP; varying float vDist; varying float vG; varying float vR;
  void main() {
    vec2 p = mod(aOff - uCenter + uR * 0.5, uR) - uR * 0.5 + uCenter;
    float fade = 1. - smoothstep(uR * 0.36, uR * 0.5, length(p - uCenter));
    float clump = 0.55 + 0.9 * vnoise(p * 0.09 + 3.);
    float hgt = (0.45 + 0.85 * aRnd.x) * clump * uTall * fade;
    float y = position.y, yaw = aRnd.y * 6.2832;
    vec2 dir = vec2(cos(yaw), sin(yaw));
    float w = 0.13 * (1. - y * y * 0.92) * (0.6 + 0.7 * aRnd.z);
    float g = gust(p);
    float flutter = sin(uT * 2.6 + aRnd.w * 6.2832 + p.x * 0.7) * 0.07;
    float bend = (0.12 + 0.95 * g + flutter) * y * y * hgt;
    vec3 wp = vec3(p.x, height(p), p.y);
    wp.xz += dir * position.x * w + uWind * bend + vec2(-dir.y, dir.x) * (aRnd.z - 0.5) * 0.5 * y * y * hgt;
    wp.y += y * hgt * (1. - 0.3 * g * y);
    vY = y; vP = p; vG = g; vR = aRnd.w; vDist = length(wp - uCam);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  }`;
const BLADE_F = /* glsl */`
  precision highp float;
  ${COMMON}
  varying float vY; varying vec2 vP; varying float vDist; varying float vG; varying float vR;
  void main() {
    vec3 c = ground(vP);
    vec3 base = mix(c, uShadow, 0.5);
    vec3 tip = c + (vR - 0.5) * 0.11 + uSunCol * (0.05 + 0.17 * smoothstep(0.45, 0.8, vG));
    vec3 col = mix(base, tip, smoothstep(0.05, 0.95, vY));
    gl_FragColor = vec4(haze(col, vDist), 1.);
  }`;

const FLOWER_V = /* glsl */`
  ${COMMON}
  attribute vec2 aOff; attribute vec4 aRnd;
  uniform vec2 uCenter; uniform float uR; uniform float uTall; uniform float uPx;
  varying float vKind; varying float vDist;
  void main() {
    vec2 p = mod(aOff - uCenter + uR * 0.5, uR) - uR * 0.5 + uCenter;
    float fade = 1. - smoothstep(uR * 0.34, uR * 0.48, length(p - uCenter));
    float patch_ = smoothstep(0.52, 0.7, vnoise(p * 0.045 + 21. + uSeed));
    float g = gust(p), hgt = (0.5 + 0.6 * aRnd.x) * uTall * 0.95;
    vec3 wp = vec3(p.x, height(p) + hgt, p.y);
    wp.xz += uWind * (0.12 + 0.9 * g) * hgt * 0.8;
    vKind = aRnd.y; vDist = length(wp - uCam);
    vec4 mv = viewMatrix * vec4(wp, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPx * (38. + 40. * aRnd.z) / max(0.5, -mv.z) * fade * patch_;
  }`;
const FLOWER_F = /* glsl */`
  precision highp float;
  ${COMMON}
  uniform float uFlower;
  varying float vKind; varying float vDist;
  void main() {
    vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.23) discard;
    vec3 c = vKind < 0.5 ? vec3(0.99, 0.96, 0.86) : vKind < 0.78 ? vec3(0.98, 0.84, 0.36) : vKind < 0.92 ? vec3(0.93, 0.47, 0.33) : vec3(0.72, 0.64, 0.9);
    c = mix(uShadow * 1.5, c, uFlower);
    gl_FragColor = vec4(haze(c, vDist * 0.6), 1.);
  }`;

const SKY_V = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`;
const SKY_F = /* glsl */`
  precision highp float;
  uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunCol; uniform vec3 uCloud; uniform vec3 uCloudSh; uniform vec3 uMtn; uniform vec3 uHaze;
  uniform float uHorizon; uniform float uAspect; uniform float uT; uniform vec2 uSunXY; uniform float uStars; uniform float uSeed; uniform float uPan; uniform float uSunVis;
  varying vec2 vUv;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = 0.5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.02 + 9.3; a *= 0.5; } return s; }
  void main() {
    vec2 uv = vUv; float x = (uv.x - 0.5) * uAspect + uPan;
    float up = clamp((uv.y - uHorizon) / (1. - uHorizon), 0., 1.);
    vec3 c = mix(uHor, uTop, pow(up, 0.62));
    // the sun: a soft warm patch, and the disc when it is in frame
    vec2 sd = vec2((uv.x - uSunXY.x) * uAspect, uv.y - uSunXY.y);
    float sr = length(sd);
    c += uSunCol * (exp(-sr * 3.2) * 0.34 + exp(-sr * 14.) * 0.3) * uSunVis;
    c = mix(c, uSunCol * 1.04, smoothstep(0.036, 0.03, sr) * uSunVis);
    // stars
    vec2 sg = floor(uv * vec2(uAspect, 1.) * 220.);
    float st = step(0.9965, hash(sg + uSeed)) * (0.5 + 0.5 * sin(uT * 1.5 + hash(sg) * 40.));
    c += st * uStars * up * 0.8;
    // clouds: broad soft shapes, lit from the sun's side, drifting
    vec2 cp = vec2(x * 1.15 + uT * 0.012, up * 3.4 + uSeed);
    float cl = fbm(cp) + 0.35 * fbm(cp * 2.7 + 4.);
    float cov = smoothstep(0.72, 1.06, cl) * smoothstep(0.02, 0.3, up) * (1. - smoothstep(0.75, 1., up) * 0.6);
    float lit = fbm(cp + vec2(0.07 * sign(uSunXY.x - uv.x), 0.09));
    vec3 cc = mix(uCloudSh, uCloud, smoothstep(-0.1, 0.16, cl - lit + 0.06));
    c = mix(c, cc, cov * 0.86);
    // far ranges, each paler than the one in front
    for (int i = 0; i < 3; i++) {
      float fi = float(i), f = 1.4 + fi * 1.3;
      float ridge = uHorizon - 0.012 + (0.105 - fi * 0.032) * (fbm(vec2(x * f + fi * 17. + uSeed * 3. + uPan * (0.2 + fi * 0.25), fi * 5.)) - 0.22);
      float m = smoothstep(ridge + 0.0035, ridge - 0.0035, uv.y);
      c = mix(c, mix(uHaze, uMtn, 0.28 + fi * 0.26), m * 0.94);
    }
    // chalk: tooth and a little streak
    c += (vnoise(gl_FragCoord.xy * 0.9) - 0.5) * 0.03 + (vnoise(gl_FragCoord.xy * vec2(0.05, 0.4)) - 0.5) * 0.018;
    gl_FragColor = vec4(c, 1.);
  }`;

export function createLand({ land, sky = null, seed = 0, blades = 110000, drift = [0.55, -0.3], camHeight = 2.1, lookAhead = 46, fov = 36 }) {
  const mobile = Math.min(innerWidth, innerHeight) < 600;
  if (mobile) blades = Math.round(blades * 0.5);
  const H = makeHeight(seed);
  const own = !sky; // no separate sky canvas: paint the sky behind the hills in this one

  const renderer = new THREE.WebGLRenderer({ canvas: land, alpha: !own, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.3, 900);

  const v3 = () => ({ value: new THREE.Vector3() });
  const U = {
    uSeed: { value: seed }, uT: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, -0.6).normalize() },
    uG1: v3(), uG2: v3(), uG3: v3(), uShadow: v3(), uHaze: v3(), uSunCol: v3(), uSunDir: v3(), uCam: v3(),
    uFar: { value: 430 }, uNear: { value: 40 }, uCenter: { value: new THREE.Vector2() }, uR: { value: 104 }, uTall: { value: 1.25 }, uPx: { value: 1 }, uFlower: { value: 1 },
  };
  const S = { uTop: v3(), uHor: v3(), uSunCol: U.uSunCol, uCloud: v3(), uCloudSh: v3(), uMtn: v3(), uHaze: v3(), uHorizon: { value: 0.5 }, uAspect: { value: 1 }, uT: U.uT, uSunXY: { value: new THREE.Vector2(0.7, 0.7) }, uStars: { value: 0 }, uSeed: U.uSeed, uPan: { value: 0 }, uSunVis: { value: 1 } };

  // ground
  const gGeo = new THREE.PlaneGeometry(720, 720, 240, 240); gGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(gGeo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: GROUND_V, fragmentShader: GROUND_F, transparent: true }));
  ground.frustumCulled = false; scene.add(ground);

  // grass: one curved blade, drawn many thousands of times
  const R = U.uR.value, rnd = mulberry(977 + seed * 13);
  const blade = new THREE.PlaneGeometry(1, 1, 1, 4); blade.translate(0, 0.5, 0);
  const bGeo = new THREE.InstancedBufferGeometry(); bGeo.index = blade.index; bGeo.setAttribute('position', blade.getAttribute('position'));
  const off = new Float32Array(blades * 2), rn = new Float32Array(blades * 4);
  for (let i = 0; i < blades; i++) { off[i * 2] = rnd() * R; off[i * 2 + 1] = rnd() * R; for (let k = 0; k < 4; k++) rn[i * 4 + k] = rnd(); }
  bGeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2)); bGeo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rn, 4));
  bGeo.instanceCount = blades;
  const grass = new THREE.Mesh(bGeo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: BLADE_V, fragmentShader: BLADE_F, side: THREE.DoubleSide }));
  grass.frustumCulled = false; scene.add(grass);

  // flowers
  const nF = mobile ? 2600 : 5200, fGeo = new THREE.BufferGeometry();
  const fo = new Float32Array(nF * 2), fr = new Float32Array(nF * 4);
  for (let i = 0; i < nF; i++) { fo[i * 2] = rnd() * R; fo[i * 2 + 1] = rnd() * R; for (let k = 0; k < 4; k++) fr[i * 4 + k] = rnd(); }
  fGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nF * 3), 3));
  fGeo.setAttribute('aOff', new THREE.BufferAttribute(fo, 2)); fGeo.setAttribute('aRnd', new THREE.BufferAttribute(fr, 4));
  const flowers = new THREE.Points(fGeo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: FLOWER_V, fragmentShader: FLOWER_F }));
  flowers.frustumCulled = false; scene.add(flowers);

  // sky: its own canvas when something has to stand between sky and hills, otherwise a backdrop here
  const skyMat = new THREE.ShaderMaterial({ uniforms: S, vertexShader: SKY_V, fragmentShader: SKY_F, depthTest: false, depthWrite: false });
  const skyScene = new THREE.Scene(); const skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat); skyQuad.frustumCulled = false; skyScene.add(skyQuad);
  const skyCam = new THREE.Camera();
  const skyRenderer = sky ? new THREE.WebGLRenderer({ canvas: sky, antialias: false, powerPreference: 'low-power' }) : null;

  const api = { palette: null, sun: null, frame, resize, H };
  function light() {
    const s = sunAt(new Date()), p = paletteAt(s.alt);
    api.palette = p; api.sun = s;
    for (const [u, k] of [['uG1', 'g1'], ['uG2', 'g2'], ['uG3', 'g3'], ['uShadow', 'shadow'], ['uSunCol', 'sun']]) U[u].value.fromArray(p[k]);
    U.uHaze.value.fromArray(p.haze.map((v, i) => lerp(v, p.mtn[i], 0.55)));
    S.uHaze.value.fromArray(p.haze);
    for (const [u, k] of [['uTop', 'top'], ['uHor', 'hor'], ['uCloud', 'cloud'], ['uCloudSh', 'cloudSh'], ['uMtn', 'mtn']]) S[u].value.fromArray(p[k]);
    S.uStars.value = p.stars; U.uFlower.value = p.flower;
    // we look south: east on the left. keep the light from dropping flat.
    const rad = Math.PI / 180, alt = Math.max(s.alt, 9) * rad, az = s.az * rad;
    U.uSunDir.value.set(-Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)).normalize();
  }
  light(); setInterval(light, 60000);

  let W = 1, Hh = 1, dpr = 1;
  function resize() {
    const f = fitCanvas(land, mobile ? 1.5 : 2); W = f.w; Hh = f.h; dpr = f.dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false);
    if (skyRenderer) { skyRenderer.setPixelRatio(Math.min(dpr, 1.5)); skyRenderer.setSize(W, Hh, false); }
    camera.aspect = W / Hh; camera.fov = W / Hh > 1 ? fov : clamp(fov * 1.35, fov, 58); camera.updateProjectionMatrix();
    U.uPx.value = dpr * Hh / 900; S.uAspect.value = W / Hh;
  }
  new ResizeObserver(resize).observe(land); resize();

  const look = new THREE.Vector3(), tmp = new THREE.Vector3();
  let cx = 0, cz = 0, camY = null;
  function frame(t, dt, { scroll = 0, px = 0, py = 0, still = false } = {}) {
    U.uT.value = t;
    if (!still) { cx += drift[0] * dt; cz += drift[1] * dt; }
    const e = smooth(0, 1, scroll);
    // stand a little above the grass, on ground averaged over a few paces so the walk is smooth
    let gy = 0; for (const [ox, oz] of [[0, 0], [3, 0], [-3, 0], [0, -4], [0, 4]]) gy += H(cx + ox, cz + oz); gy /= 5;
    const peak = Math.max(gy, H(cx, cz - 6), H(cx, cz - 12)) + camHeight;
    camY = camY == null ? peak : lerp(camY, peak, 1 - Math.exp(-dt * 1.2));
    camera.position.set(cx + px * 1.6, camY + e * 11 - py * 0.4, cz + e * 6);
    look.set(cx + px * 5, H(cx, cz - lookAhead) + camHeight + 5.5 - e * 1.5, cz - lookAhead);
    camera.lookAt(look);
    U.uCam.value.copy(camera.position);
    camera.getWorldDirection(tmp);
    U.uCenter.value.set(camera.position.x + tmp.x * R * 0.4, camera.position.z + tmp.z * R * 0.4);
    U.uNear.value = R * 0.5;
    ground.position.set(Math.round(cx / 3) * 3, 0, Math.round(cz / 3) * 3 - 250);

    // where the horizon and the sun fall on screen
    tmp.set(camera.position.x + tmp.x * 1e4, camera.position.y, camera.position.z + tmp.z * 1e4).project(camera);
    S.uHorizon.value = tmp.y * 0.5 + 0.5;
    const sd = U.uSunDir.value; tmp.set(camera.position.x + sd.x * 1e4, camera.position.y + Math.sin(Math.max(api.sun.alt, -4) * Math.PI / 180) * 1e4, camera.position.z + sd.z * 1e4);
    const behind = tmp.clone().sub(camera.position).dot(camera.getWorldDirection(look)) < 0;
    tmp.project(camera);
    S.uSunXY.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5); S.uSunVis.value = behind ? 0 : 1;
    S.uPan.value = cx * 0.004;

    if (skyRenderer) skyRenderer.render(skyScene, skyCam);
    renderer.clear();
    if (own) renderer.render(skyScene, skyCam);
    renderer.render(scene, camera);
  }
  return api;
}

function mulberry(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
