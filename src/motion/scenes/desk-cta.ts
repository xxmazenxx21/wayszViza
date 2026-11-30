/**
 * «خدماتنا» — the call (views/our-services/Cta.astro). Sticky + scrubbed, not a pin.
 * All nine objects rest; the camera rises over the pad and the lamp narrows its light onto it (bridge.desk.final). The
 * call rises as the light closes in (or at once if its link gets keyboard focus). Magnetic button (global).
 * css tier: the still drifts closer. Reversible except the text's entrance.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { desk } from '../stage/bridge';

const scene: Scene = (root) => {
  const q = gsap.utils.selector(root);
  root.classList.add('is-scrub');
  const words = SplitText.create(root.querySelector('.dcta__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.set(words, { yPercent: 118 });
  gsap.set(q('.dcta__text, .dcta__btn'), { opacity: 0, y: 26 });
  const reveal = gsap.timeline({ paused: true })
    .to(words, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .to(q('.dcta__text, .dcta__btn'), { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.25);
  const show = () => { if (!reveal.isActive() && reveal.progress() === 0) reveal.play(); };
  root.addEventListener('focusin', show);

  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: root, start: 'top 60%', end: 'bottom bottom', scrub: 0.6,
      onUpdate: (self) => { desk.final = self.progress; if (self.progress > 0.38) show(); },
    },
  }).to(q('.dcta__still'), { scale: 1.06, duration: 1 }, 0);
  ScrollTrigger.create({ trigger: root, start: 'top 15%', once: true, onEnter: show });   // short screens: never wait too long
};
export default scene;
