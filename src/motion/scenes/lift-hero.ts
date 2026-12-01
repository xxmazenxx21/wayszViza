/**
 * «تأشيرات العمل» — hero (views/work/Hero.astro). Sticky + scrubbed, not a pin.
 * Entrance: the title's WORDS rise from a mask (never characters — Arabic); the intro and the buttons are the LCP and are
 * never hidden. Then the doors slide shut (bridge.lift.closed → the act; the floor counter lights). Scroll: the text
 * leaves and the ascent begins (lift.push); the still drifts closer (css tier). Reversible.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { introDone } from '../config';
import { lift } from '../stage/bridge';

const scene: Scene = async (root) => {
  const q = gsap.utils.selector(root);
  const title = root.querySelector<HTMLElement>('.lhero__title')!;
  const split = SplitText.create(title, { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' });
  gsap.set(split.words, { yPercent: 118 });
  gsap.set(title, { autoAlpha: 1 });
  root.classList.add('is-scrub');

  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.5,
      onUpdate: (self) => { lift.push = self.progress; },
    },
  })
    .to(q('.lhero__content'), { y: -90, opacity: 0, duration: 0.36 }, 0.16)
    .to(q('.lhero__scrim'), { opacity: 0.4, duration: 0.4 }, 0.18)
    .to(q('.lhero .lift-still'), { scale: 1.08, duration: 1 }, 0)
    .set({}, {}, 1);

  await introDone();
  gsap.to(split.words, { yPercent: 0, duration: 1.3, stagger: 0.07, delay: 0.1 });
  window.setTimeout(() => { lift.closed = true; }, 1200);
};
export default scene;
