/**
 * «تأشيرات الزيارة» — the call (views/visit/Cta.astro). Sticky + scrubbed, not a pin. Back on the shelf, the three globes glow
 * together (bridge.globes.final). The call rises (or at once if its link gets keyboard focus). Magnetic button (global).
 * css tier: the still drifts closer. Set up only when the section comes near (blocking time at load). Reversible except the
 * text's entrance.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { globes } from '../stage/bridge';
import { whenNear } from '../near';

const scene: Scene = (root, env) => {
  root.classList.add('is-scrub');
  whenNear(root, () => setup(root, env));
};

const setup: Scene = (root) => {
  const q = gsap.utils.selector(root);
  const words = SplitText.create(root.querySelector('.vcta__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.set(words, { yPercent: 118 });
  gsap.set(q('.vcta__text, .vcta__btn'), { opacity: 0, y: 26 });
  const reveal = gsap.timeline({ paused: true })
    .to(words, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .to(q('.vcta__text, .vcta__btn'), { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.25);
  const show = () => { if (!reveal.isActive() && reveal.progress() === 0) reveal.play(); };
  root.addEventListener('focusin', show);
  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: root, start: 'top 60%', end: 'bottom bottom', scrub: 0.6,
      onUpdate: (self) => { globes.final = self.progress; if (self.progress > 0.38) show(); },
    },
  }).to(q('.globes-still'), { scale: 1.06, duration: 1 }, 0);
  ScrollTrigger.create({ trigger: root, start: 'top 15%', once: true, onEnter: show });
};
export default scene;
