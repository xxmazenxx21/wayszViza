/**
 * «تأشيرات العمل» — the call (views/work/Cta.astro). Sticky + scrubbed, not a pin.
 * The mist clears on the rooftop above the clouds; the doors slide open on the sunrise (bridge.lift.final). The call rises
 * as the doors open (or at once if its link gets keyboard focus). Magnetic button (global). css tier: the still drifts
 * closer. Reversible except the text's entrance.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { lift } from '../stage/bridge';

const scene: Scene = (root) => {
  const q = gsap.utils.selector(root);
  root.classList.add('is-scrub');
  const words = SplitText.create(root.querySelector('.lcta__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.set(words, { yPercent: 118 });
  gsap.set(q('.lcta__text, .lcta__btn'), { opacity: 0, y: 26 });
  const reveal = gsap.timeline({ paused: true })
    .to(words, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .to(q('.lcta__text, .lcta__btn'), { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.25);
  const show = () => { if (!reveal.isActive() && reveal.progress() === 0) reveal.play(); };
  root.addEventListener('focusin', show);

  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: root, start: 'top 60%', end: 'bottom bottom', scrub: 0.6,
      onUpdate: (self) => { lift.final = self.progress; if (self.progress > 0.42) show(); },
    },
  }).to(q('.lift-still'), { scale: 1.06, duration: 1 }, 0);
  ScrollTrigger.create({ trigger: root, start: 'top 15%', once: true, onEnter: show });
};
export default scene;
