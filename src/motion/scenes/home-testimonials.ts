/**
 * Home §1.6c — «من تجارب عملائنا» (views/home/Testimonials.astro). The heading rises by words once; each glass card rises
 * softly into place as it scrolls in (scrubbed, reversible) while the window seat behind steps back and dims.
 * Transforms and opacity only.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';

const scene: Scene = (root) => {
  const words = SplitText.create(root.querySelector('.htest__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07, scrollTrigger: { trigger: root, start: 'top 72%', once: true } });

  gsap.utils.toArray<HTMLElement>('.htest__slot', root).forEach((slot) => {
    gsap.fromTo(slot, { opacity: 0, y: 80 }, {
      opacity: 1, y: 0, ease: 'none',
      scrollTrigger: { trigger: slot, start: 'top 98%', end: 'top 66%', scrub: 0.5 },
    });
  });
};
export default scene;
