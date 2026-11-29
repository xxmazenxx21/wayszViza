/**
 * Home §1.2–1.5 — the four services on one sticky screen (views/home/Services.astro). CSS does the sticking.
 * The first part of the first unit brings the camera from the cabin to the first service window (bridge.cabin.enter);
 * after that, each unit of scroll glides the camera along the wall to the next window (bridge.cabin.rest k-1 → k, eased)
 * and then RESTS there while its real scene plays outside (motion/loops.ts — cabin-thread asks for it). The panels and
 * the css-tier CSS windows follow with .is-active (opacity only — screen readers and keyboard reach every panel; a focused
 * link scrolls its rest into view). Fully reversible.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';
import { cabin } from '../stage/bridge';

const clamp01 = gsap.utils.clamp(0, 1);
const ENTER = 0.55;                                          // the first unit: the camera comes to window 1, then rests
const GLIDE = [0.04, 0.5];                                   // the glide inside the other units, then the rest
const TAIL = 0.45;                                           // the last window rests before the section lets go

const scene: Scene = (root) => {
  const items = gsap.utils.toArray<HTMLElement>('.hsvc__item', root);
  const ticks = gsap.utils.toArray<HTMLElement>('.hsvc__ticks span', root);
  const n = items.length, total = n + TAIL;
  root.classList.add('is-scrub');

  const show = (active: number) => {
    items.forEach((it, i) => it.classList.toggle('is-active', i === active));
    ticks.forEach((tk, i) => tk.classList.toggle('is-on', i === active));
  };
  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (self) => {
      const u = self.progress * total;
      const k = Math.min(Math.floor(u), n - 1), f = u - k;
      if (k === 0) { cabin.enter = clamp01(f / ENTER); cabin.rest = 0; }
      else {
        const t = clamp01((f - GLIDE[0]) / (GLIDE[1] - GLIDE[0]));
        cabin.enter = 1;
        cabin.rest = k - 1 + t * t * (3 - 2 * t);
      }
      show(Math.round(cabin.rest));
    },
    onLeaveBack: () => { cabin.enter = 0; cabin.rest = 0; items.forEach((it) => it.classList.remove('is-active')); },
  });
  show(0);

  // keyboard: a focused link brings its service on screen
  items.forEach((it, k) => {
    it.querySelector('a')?.addEventListener('focus', () => {
      if (it.classList.contains('is-active') && st.isActive) return;
      const y = st.start + ((k + 0.75) / total) * (st.end - st.start);
      if (lenis) lenis.scrollTo(y, { duration: 0.8 }); else window.scrollTo(0, y);
    });
  });
};
export default scene;
