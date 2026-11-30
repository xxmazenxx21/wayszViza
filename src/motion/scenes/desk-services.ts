/**
 * «خدماتنا» — the nine services (views/our-services/Services.astro). Each service is a tall block whose card is CSS-sticky;
 * this scene fades each card in and out with the block's progress (opacity only — the card stays in the accessibility
 * tree), marks the one being read `.is-active` (pointer events), and scrolls a keyboard-focused card's block to its
 * middle so the object and the card are on screen together. The act reads the same progress from desk-thread.
 * css tier: the same, with the station's still beside the card. No JS: a plain list.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';

const scene: Scene = (root) => {
  root.classList.add('is-scrub');
  const items = gsap.utils.toArray<HTMLElement>('.dsvc', root);
  for (const item of items) {
    const hold = item.querySelector<HTMLElement>('.dsvc__hold')!;
    ScrollTrigger.create({
      trigger: item, start: 'top center', end: 'bottom center',
      onUpdate: (self) => {
        const p = self.progress;
        const o = gsap.utils.clamp(0, 1, Math.min((p - 0.05) / 0.1, (0.95 - p) / 0.08));
        hold.style.opacity = String(o);
        item.classList.toggle('is-active', o > 0.5);
      },
      onToggle: (self) => { if (!self.isActive) { hold.style.opacity = '0'; item.classList.remove('is-active'); } },
    });
    item.addEventListener('focusin', () => {
      const r = item.getBoundingClientRect();
      const top = r.top + window.scrollY + r.height * 0.5 - window.innerHeight / 2;
      if (lenis) lenis.scrollTo(top, { immediate: true }); else window.scrollTo(0, top);
    });
  }
};
export default scene;
