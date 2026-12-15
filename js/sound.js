// The Sound section: the music first (two links and the SoundCloud player),
// pictures if there are any in assets/sound/, and the drum machine as a small aside.
import { loadJSON, el, onceVisible, rng } from './util.js';
import { beat } from './beat.js';
import machine from './machine.js';

const SOUNDCLOUD = 'https://soundcloud.com/basterra';
const YOUTUBE = 'https://www.youtube.com/@willybasterra';
const PLAYER = 'https://w.soundcloud.com/player/?' + new URLSearchParams({
  url: SOUNDCLOUD, color: '#312f28', auto_play: 'false', hide_related: 'true', show_comments: 'false',
  show_user: 'true', show_reposts: 'false', show_teaser: 'false', visual: 'false',
});

export default async function init(root) {
  let pictures = [];
  try { pictures = (await loadJSON('assets/data/sound.json')).pictures || []; } catch { /* no manifest: no pictures */ }
  pictures = pictures.slice(0, 3);

  const arrow = () => el('span', { 'aria-hidden': 'true', text: '↗' });
  const links = el('p', { class: 'snd-links' },
    el('a', { href: SOUNDCLOUD }, 'SoundCloud ', arrow()),
    el('a', { href: YOUTUBE }, 'YouTube ', arrow()));
  const lead = el('p', { class: 'snd-lead', 'data-rise': true, text: 'I DJ and produce house music. The mixes and tracks live here.' });

  // The player. The note underneath shows through if the embed never arrives.
  const frame = el('div', { class: 'snd-player' },
    el('p', { class: 'cap snd-wait' }, 'the player is loading. if it never does, everything is on ', el('a', { href: SOUNDCLOUD, text: 'soundcloud ↗' }), '.'));
  const main = el('div', { class: 'snd-main' }, lead, links, frame);

  // The aside: prints, then the machine.
  const aside = el('div', { class: 'snd-aside' });
  if (pictures.length) {
    const r = rng(77 + pictures.length);
    const prints = el('div', { class: 'snd-prints', 'data-n': pictures.length });
    pictures.forEach((p, i) => {
      const fig = el('figure', { class: 'snd-print', style: `--r:${(r.range(-3.2, 3.2) + (i % 2 ? 1.5 : -1.5)).toFixed(2)}deg; --ar:${(p.w / p.h).toFixed(4)}` },
        el('img', { src: new URL('assets/' + p.src, document.baseURI).href, alt: p.alt || '', loading: 'lazy', decoding: 'async', width: p.w, height: p.h, draggable: 'false' }));
      prints.append(fig);
    });
    aside.append(prints);
  }
  const box = el('div', { class: 'snd-machine' });
  aside.append(el('div', { class: 'snd-toy' }, el('p', { class: 'cap snd-toy-label', text: 'a small drum machine. press play.' }), box));
  root.classList.toggle('has-prints', pictures.length > 0);
  root.append(main, aside);
  const drums = machine(box);

  // Load the player only when the section is near.
  onceVisible(root, () => {
    const iframe = el('iframe', { title: 'Basterra on SoundCloud', src: PLAYER, loading: 'lazy', allow: 'autoplay; encrypted-media', scrolling: 'no' });
    iframe.addEventListener('load', () => frame.classList.add('ready'));
    frame.append(iframe);
    // One thing plays at a time. Optional: if SoundCloud's widget script does not load, nothing breaks.
    const s = el('script', { src: 'https://w.soundcloud.com/player/api.js', async: true });
    s.addEventListener('load', () => {
      try {
        const w = window.SC.Widget(iframe);
        w.bind(window.SC.Widget.Events.PLAY, () => drums?.stop());
        beat.on('play', (on) => { if (on) w.pause(); });
      } catch { /* leave both alone */ }
    });
    document.head.append(s);
  }, '600px 0px');
}
