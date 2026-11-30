/**
 * «خدماتنا» — hero (views/our-services/Hero.astro). Sticky + scrubbed, not a pin.
 * Entrance: the title's WORDS rise from a mask (never characters — Arabic); the intro and the buttons are the LCP and are
 * never hidden. Then the lamp CLICKS on: bridge.desk.lit for the act (a short flicker, the light spreads across the desk)
 * and, for the stills (css tier, and until the canvas paints), the lamp-on still is decoded and swapped in with the same
 * flicker in CSS (`.is-lit`). Scroll: the text leaves and the camera cranes down toward the desk (desk.push). Reversible.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { introDone } from '../config';
import { desk } from '../stage/bridge';

const scene: Scene = async (root) => {
  const q = gsap.utils.selector(root);
  const title = root.querySelector<HTMLElement>('.dhero__title')!;
  const split = SplitText.create(title, { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' });
  gsap.set(split.words, { yPercent: 118 });
  gsap.set(title, { autoAlpha: 1 });
  root.classList.add('is-scrub');

  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.5,
      onUpdate: (self) => { desk.push = self.progress; },
    },
  })
    .to(q('.dhero__content'), { y: -90, opacity: 0, duration: 0.36 }, 0.14)
    .to(q('.dhero__scrim'), { opacity: 0.45, duration: 0.4 }, 0.16)
    .to(q('.dhero__still'), { scale: 1.08, duration: 1 }, 0)
    .set({}, {}, 1);

  await introDone();
  gsap.to(split.words, { yPercent: 0, duration: 1.3, stagger: 0.07, delay: 0.1 });

  // the click: once the title is up. The lamp-on still is decoded first so the CSS swap never shows a half image.
  const on = root.querySelector<HTMLImageElement>('.dhero__still--on img');
  const source = root.querySelector<HTMLSourceElement>('.dhero__still--on source');
  window.setTimeout(() => {
    desk.lit = true;
    if (!on) return;
    if (source?.dataset.srcset) source.srcset = source.dataset.srcset;
    if (on.dataset.src) on.src = on.dataset.src;
    on.decode().then(() => root.classList.add('is-lit'), () => root.classList.add('is-lit'));
  }, 1150);
};
export default scene;
