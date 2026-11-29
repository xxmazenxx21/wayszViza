/**
 * Home §1.5b — «ولأن ملفك يحتاج أكثر من ذلك» (views/home/Extras.astro): five photo cards with glass panels.
 * The heading rises by words once; each card rises softly into place as it comes in (scrubbed, reversible); the photo
 * stays still inside its frame so the glass's backdrop blur is not redrawn every frame. Transforms and opacity only.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';

const scene: Scene = (root) => {
  const words = SplitText.create(root.querySelector('.hxtra__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.timeline({ scrollTrigger: { trigger: root, start: 'top 72%', once: true } })
    .fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .fromTo(root.querySelector('.hxtra__text'), { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1 }, 0.25);

  gsap.utils.toArray<HTMLElement>('.hxtra__slot', root).forEach((slot, i) => {
    gsap.fromTo(slot, { opacity: 0, y: 70 }, {
      opacity: 1, y: 0, ease: 'none',
      scrollTrigger: { trigger: slot, start: `top ${100 - (i % 5) * 2}%`, end: 'top 62%', scrub: 0.6 },
    });
  });
};
export default scene;
