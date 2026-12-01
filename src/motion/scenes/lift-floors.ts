/**
 * «تأشيرات العمل» — the held floors (views/work/Floor.astro · Choose.astro): the work visa, the chooser, the job seeker
 * visa. Each is a tall block whose screen is CSS-sticky; this scene fades the block's content in and out with its progress
 * (opacity only — it stays in the accessibility tree), marks the one being read `.is-active` (pointer events), lets the
 * chooser's two answers rise onto the glass the first time, and scrolls a keyboard-focused link's block to its middle.
 * The act reads the same progress from lift-thread. css tier: the same over the section's still. No JS: plain sections.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';

const scene: Scene = (root) => {
  root.classList.add('is-scrub');
  const hold = root.querySelector<HTMLElement>('.lblock__hold')!;
  const answers = gsap.utils.toArray<HTMLElement>('.lchoose__answer', root);
  const rise = answers.length
    ? gsap.timeline({ paused: true }).fromTo(answers, { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 1, stagger: 0.14, ease: 'expo.out' })
    : null;
  ScrollTrigger.create({
    trigger: root, start: 'top center', end: 'bottom center',
    onUpdate: (self) => {
      const p = self.progress;
      const o = gsap.utils.clamp(0, 1, Math.min((p - 0.04) / 0.1, (0.95 - p) / 0.08));
      hold.style.opacity = String(o);
      root.classList.toggle('is-active', o > 0.5);
      if (o > 0.6 && rise && rise.progress() === 0) rise.play();
    },
    onToggle: (self) => { if (!self.isActive) { hold.style.opacity = '0'; root.classList.remove('is-active'); } },
  });
  root.addEventListener('focusin', () => {
    rise?.progress(1);
    const r = root.getBoundingClientRect();
    const top = r.top + window.scrollY + r.height * 0.5 - window.innerHeight / 2;
    if (lenis) lenis.scrollTo(top, { immediate: true }); else window.scrollTo(0, top);
  });
};
export default scene;
