/**
 * Home §1.5e — «أكثر من تجهيز أوراق» (views/home/Why.astro): five glass rows over a real glass terminal.
 * As each row comes in, a line of light runs across its top edge from the reading side (scrubbed, reversible), its icon
 * draws itself and its text settles. The heading rises by words once (it stays beside the rows on wide screens: CSS
 * sticky). Transforms, opacity and SVG strokes only.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';

const scene: Scene = (root) => {
  const words = SplitText.create(root.querySelector('.hwhy__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07, scrollTrigger: { trigger: root, start: 'top 72%', once: true } });

  gsap.utils.toArray<HTMLElement>('.hwhy__row', root).forEach((row) => {
    const line = row.querySelector('.hwhy__line');
    const icon = row.querySelector('.hwhy__icon path');
    const body = row.querySelector('.hwhy__body');
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: row, start: 'top 94%', end: 'top 60%', scrub: 0.5 } });
    tl.fromTo(row, { opacity: 0.2, y: 30 }, { opacity: 1, y: 0, duration: 0.8 }, 0);
    if (line) tl.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 1 }, 0);
    tl.fromTo(icon, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.9 }, 0.1)
      .fromTo(body, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7 }, 0.15);
  });
};
export default scene;
