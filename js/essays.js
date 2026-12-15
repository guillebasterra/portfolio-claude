// Essays: a ruled list of titles. Each opens in place to its first paragraphs.
import { loadJSON, el } from './util.js';

export default async function init(root) {
  const essays = await loadJSON('assets/data/essays.json');
  essays.forEach((e, i) => {
    const id = `essay-${i}`;
    const btn = el('button', { 'aria-expanded': 'false', 'aria-controls': id },
      el('span', { class: 'cap date', text: e.date }),
      el('span', { class: 'title', text: e.title }),
      el('span', { class: 'cap mark', 'aria-hidden': 'true', text: '+' }),
      el('span', { class: 'cap sub', text: e.subtitle }));
    const text = el('div', { class: 'text' },
      e.opening.map((p) => el('p', { text: p })),
      el('p', { class: 'cap more' }, el('a', { href: e.link, text: 'keep reading on substack ↗' })));
    const reader = el('div', { class: 'reader', id, inert: true }, el('div', {}, text));
    const li = el('li', { class: 'essay', 'data-rise': true, style: `--d:${i * 0.08}s` }, btn, reader);
    btn.addEventListener('click', () => {
      const open = !li.hasAttribute('data-open');
      li.toggleAttribute('data-open', open);
      btn.setAttribute('aria-expanded', String(open));
      reader.inert = !open;
    });
    root.append(li);
  });
}
