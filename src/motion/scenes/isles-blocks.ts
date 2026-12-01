/**
 * «الإقامة والاستثمار» — the held islands (views/residence/Island.astro): immigration, investor, investment programs. Each is
 * a tall block whose screen is CSS-sticky; this scene fades the block's card in and out with its progress (opacity only —
 * it stays in the accessibility tree), marks the one being read `.is-active` (pointer events) and scrolls a keyboard-focused
 * link's block to its middle. The act reads the same progress from isles-thread. css tier: the same over the island's still.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';

const scene: Scene = (root) => {
  root.classList.add('is-scrub');
  const hold = root.querySelector<HTMLElement>('.iblock__hold')!;
  ScrollTrigger.create({
    trigger: root, start: 'top center', end: 'bottom center',
    onUpdate: (self) => {
      const p = self.progress;
      const o = gsap.utils.clamp(0, 1, Math.min((p - 0.05) / 0.1, (0.95 - p) / 0.08));
      hold.style.opacity = String(o);
      root.classList.toggle('is-active', o > 0.5);
    },
    onToggle: (self) => { if (!self.isActive) { hold.style.opacity = '0'; root.classList.remove('is-active'); } },
  });
  root.addEventListener('focusin', () => {
    const r = root.getBoundingClientRect();
    const top = r.top + window.scrollY + r.height * 0.5 - window.innerHeight / 2;
    if (lenis) lenis.scrollTo(top, { immediate: true }); else window.scrollTo(0, top);
  });
};
export default scene;
