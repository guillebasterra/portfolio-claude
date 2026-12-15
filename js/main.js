// Boot: each part of the page is its own module and fails alone.

const parts = [
  ['hero', () => import('./hero.js'), () => document.getElementById('hero')],
  ['head', () => import('./head.js'), () => document.getElementById('head')],
  ['figures', () => import('./figures.js'), () => document.getElementById('work')],
  ['essays', () => import('./essays.js'), () => document.getElementById('essays')],
  ['sheets', () => import('./sheets.js'), () => document],
  ['machine', () => import('./machine.js'), () => document.getElementById('machine')],
  ['plants', () => import('./plants.js'), () => document],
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

// The fixed index: shown after the hero, marks the section you are in.
const index = document.getElementById('index');
const hero = document.getElementById('hero');
new IntersectionObserver(([e]) => index.classList.toggle('on', !e.isIntersecting), { rootMargin: '-40% 0px 0px 0px' }).observe(hero);
const links = [...index.querySelectorAll('nav a')];
const spy = new IntersectionObserver((es) => {
  for (const e of es) if (e.isIntersecting) links.forEach((a) => a.setAttribute('aria-current', a.hash === '#' + e.target.id));
}, { rootMargin: '-45% 0px -50% 0px' });
links.forEach((a) => { const s = document.querySelector(a.hash); if (s) spy.observe(s); });

document.getElementById('year').textContent = new Date().getFullYear();
