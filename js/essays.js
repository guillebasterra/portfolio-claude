// Writing: a preview of the newsletter. Each post is one link to Substack,
// its cover lying on the page like a print. Data comes from tools/essays.py.
import { loadJSON, el, rng, reducedMotion } from './util.js';

const SUBSCRIBE = 'https://guillermobasterra.substack.com/subscribe';

export default async function init(root) {
  const posts = await loadJSON('assets/data/essays.json');
  const n = posts.length;
  root.dataset.count = String(n);
  root.style.setProperty('--cols', String(n <= 4 ? Math.max(n, 2) : 3));
  const r = rng(1962);

  const list = el('ol', { class: 'posts' });
  posts.forEach((p, i) => {
    // each print sits a little off square, the way things do when you put them down
    const tilt = ((r() - 0.5) * 2.6).toFixed(2);
    const meta = [p.date, p.minutes ? `${p.minutes} min` : null].filter(Boolean).join(' · ');
    const pic = p.image
      ? el('span', { class: 'print' }, el('img', {
        src: `assets/${p.image.src}`, width: p.image.w, height: p.image.h, alt: '', loading: 'lazy', decoding: 'async',
        style: `aspect-ratio:${p.image.w}/${p.image.h}`,
      }))
      : el('span', { class: 'print blank', 'aria-hidden': 'true' }, el('span', { text: String(n - i).padStart(2, '0') }));
    const a = el('a', { class: 'post', href: p.link, style: `--tilt:${tilt}deg` },
      el('span', { class: 'cover' }, pic),
      el('span', { class: 'cap meta', text: meta }),
      el('span', { class: 'title', text: p.title }),
      p.subtitle ? el('span', { class: 'sub', text: p.subtitle }) : null,
      p.excerpt ? el('span', { class: 'excerpt', text: p.excerpt }) : null,
      el('span', { class: 'read' }, 'Read ', el('span', { 'aria-hidden': 'true', text: '↗' })));
    list.append(el('li', { 'data-rise': true, style: `--d:${(i % 3) * 0.08}s` }, a));

    // the print leans toward the pointer while you are over it
    if (!reducedMotion && matchMedia('(hover: hover)').matches) {
      const print = a.querySelector('.print');
      a.addEventListener('pointermove', (e) => {
        const b = a.getBoundingClientRect();
        print.style.setProperty('--lean', (((e.clientX - b.left) / b.width - 0.5) * 3).toFixed(2) + 'deg');
      });
      a.addEventListener('pointerleave', () => print.style.removeProperty('--lean'));
    }
  });

  root.append(list, el('p', { class: 'subscribe' },
    'New essays go out by email. ',
    el('a', { href: SUBSCRIBE }, 'Subscribe on Substack ↗')));
}
