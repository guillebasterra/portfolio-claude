// Boot: each part of the page is its own module and fails alone.

const parts = [
  ['hand', () => import('./hand.js'), () => document],
  ['hero', () => import('./hero.js'), () => document.getElementById('hero')],
  ['figures', () => import('./figures.js'), () => document.getElementById('work')],
  ['essays', () => import('./essays.js'), () => document.getElementById('essays')],
  ['sheets', () => import('./sheets.js'), () => document],
  ['sound', () => import('./sound.js'), () => document.getElementById('sound-body')],
];

for (const [name, load, root] of parts) {
  load().then((m) => m.default(root())).catch((e) => console.error(`[${name}]`, e));
}

// Fade-ups.
const io = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); }
}, { rootMargin: '0px 0px -8% 0px' });
const watch = (root = document) => root.querySelectorAll('[data-rise]:not(.seen)').forEach((n) => io.observe(n));
watch();
new MutationObserver(() => watch()).observe(document.body, { childList: true, subtree: true });

// The index: turns solid once the hero is behind you, marks the section you are in.
const index = document.getElementById('index');
const hero = document.getElementById('hero');
new IntersectionObserver(([e]) => index.classList.toggle('solid', !e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' }).observe(hero);
const links = [...index.querySelectorAll('nav a')];
const spy = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) links.forEach((a) => a.setAttribute('aria-current', a.hash === '#' + e.target.id));
}, { rootMargin: '-45% 0px -50% 0px' });
links.forEach((a) => { const s = document.querySelector(a.hash); if (s) spy.observe(s); });


// The portrait is a paper cut-out: it turns a little toward the pointer.
const portrait = document.querySelector('#portrait img');
if (portrait && matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  addEventListener('pointermove', (e) => {
    const r = portrait.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const x = (e.clientX - (r.left + r.width / 2)) / innerWidth, y = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    portrait.style.setProperty('--ry', (x * 22).toFixed(2) + 'deg'); portrait.style.setProperty('--rx', (-y * 16).toFixed(2) + 'deg');
  }, { passive: true });
}
