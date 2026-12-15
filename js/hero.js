// The hero and the outro: the same country at the top and bottom of the page.
// The name stands between the sky and the near hills.
import { clamp, lerp, smooth, loopWhileVisible, reducedMotion } from './util.js';
import { createLand } from './land.js';

export default function init(root) {
  const name = root.querySelector('#name');
  const land = createLand({ land: root.querySelector('#land'), sky: root.querySelector('#sky'), seed: 0 });

  // lend the page the landscape's colours
  const paint = () => {
    const p = land.palette, st = document.documentElement.style;
    st.setProperty('--hero-ink', p.hex('ink'));
    st.setProperty('--hero-fg', p.hex('fg'));
    // an accent taken from the grass, darkened until it can carry text on paper
    const g = p.g1.map((v, i) => lerp(v, p.shadow[i], 0.25) * 0.72);
    st.setProperty('--accent', '#' + g.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join(''));
  };
  paint(); setInterval(paint, 60000);

  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { ptr.tx = e.clientX / innerWidth - 0.5; ptr.ty = e.clientY / innerHeight - 0.5; } }, { passive: true });

  let sp = 0;
  const frame = (t, dt) => {
    const r = root.getBoundingClientRect();
    sp = lerp(sp, clamp(-r.top / Math.max(1, r.height - innerHeight)), 1 - Math.exp(-dt * 9));
    ptr.x = lerp(ptr.x, ptr.tx, 1 - Math.exp(-dt * 2.5)); ptr.y = lerp(ptr.y, ptr.ty, 1 - Math.exp(-dt * 2.5));
    land.frame(t, dt, { scroll: sp, px: ptr.x, py: ptr.y, still: reducedMotion });
    name.style.opacity = String(1 - smooth(0.3, 0.8, sp));
    name.style.translate = `0 ${(sp * -6).toFixed(2)}vh`;
  };
  loopWhileVisible(root, frame, '0px');
  if (reducedMotion) requestAnimationFrame((ms) => frame(ms / 1000, 0.016));

  // the outro, at the foot of the page: another valley, same weather
  const outro = document.getElementById('outro');
  if (outro) {
    let made = null;
    const oframe = (t, dt) => {
      made ??= createLand({ land: outro, seed: 3, blades: 42000, camHeight: 1.7, lookAhead: 40, fov: 30, drift: [-0.4, -0.2] });
      made.frame(t, dt, { px: ptr.x, py: 0, still: reducedMotion });
    };
    loopWhileVisible(outro, oframe, '200px');
  }
}
