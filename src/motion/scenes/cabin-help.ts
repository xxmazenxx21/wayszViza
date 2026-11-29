/**
 * Home §1.1 (views/home/Help.astro). Sticky + scrubbed, not a pin.
 * While the paragraph reads, the camera of acts/cabin.ts eases back from the glass into the cabin (cabin-thread → shot).
 * The three problems the paragraph names get their accent underline in turn as the reader moves on (.is-fixed).
 * Once in view: the heading rises by words, the paragraph settles. css tier: the wide render drifts. Fully reversible.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';

const scene: Scene = (root) => {
  const q = gsap.utils.selector(root);
  const phrases = gsap.utils.toArray<HTMLElement>('.hhelp__fix', root);
  root.classList.add('is-scrub');

  const words = SplitText.create(root.querySelector('.hhelp__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.timeline({ scrollTrigger: { trigger: root, start: 'top 70%', once: true } })
    .fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .fromTo(q('.hhelp__text'), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 1 }, 0.25);

  gsap.timeline({
    scrollTrigger: {
      trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6,
      onUpdate: (self) => {
        const read = ((self.progress - 0.14) / 0.74) * 3;
        phrases.forEach((p, i) => p.classList.toggle('is-fixed', read > i + 0.82));
      },
    },
  }).fromTo(q('.hhelp__still img'), { scale: 1.08 }, { scale: 1, ease: 'none', duration: 1 })
    // the text and its scrim leave over the last tenth, so the sticky's dark lower edge never slides up over the cabin
    .to(q('.hhelp__content, .hhelp__scrim'), { opacity: 0, y: (i: number) => (i ? 0 : -40), ease: 'none', duration: 0.1 }, 0.9);
};
export default scene;
