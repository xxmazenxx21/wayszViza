/**
 * «تأشيرات الزيارة» — one world (views/visit/World.astro): tourist, family, business. A tall block whose screen is CSS-sticky;
 * the act dives into the globe over the first part of the block (globes-thread reads the same progress). This scene fades the
 * card in once the camera is inside and out before it leaves (opacity only — it stays in the accessibility tree), marks the
 * one being read `.is-active` (pointer events), and lights the destination names one by one (.is-on = the latest, .is-reached =
 * the earlier ones; colour, weight and glow only) → bridge.globes.lit[world] (a lantern per name in the world). A focused link
 * brings its block to the moment its name lights. css tier: the same over the world's still. Fully reversible.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';
import { globes } from '../stage/bridge';

const CARD = [0.28, 0.87];                                   // inside the globe: the card holds between these
const NAMES = [0.38, 0.8];                                   // the names light up across this span

const scene: Scene = (root) => {
  root.classList.add('is-scrub');
  const w = Number(root.dataset.world ?? 0);
  const hold = root.querySelector<HTMLElement>('.gblock__hold')!;
  const stops = gsap.utils.toArray<HTMLElement>('.gcard__stop', root);
  const n = stops.length;
  globes.count[w] = n;

  let current = -2;
  const show = (k: number) => {
    if (k === current) return;
    current = k;
    stops.forEach((s, i) => { s.classList.toggle('is-on', i === k); s.classList.toggle('is-reached', i < k); });
  };
  const st = ScrollTrigger.create({
    trigger: root, start: 'top center', end: 'bottom center',
    onUpdate: (self) => {
      const p = self.progress;
      const o = gsap.utils.clamp(0, 1, Math.min((p - CARD[0]) / 0.05, (CARD[1] - p) / 0.04));
      hold.style.opacity = String(o);
      root.classList.toggle('is-active', o > 0.5);
      const u = gsap.utils.clamp(0, 1, (p - NAMES[0]) / (NAMES[1] - NAMES[0])) * n;
      globes.lit[w] = u;
      show(u >= 0.4 ? Math.min(Math.floor(u - 0.4), n - 1) : -1);
    },
    onToggle: (self) => { if (!self.isActive) { hold.style.opacity = '0'; root.classList.remove('is-active'); } },
  });
  show(-1);

  const go = (p: number) => {
    const y = st.start + p * (st.end - st.start);
    if (lenis) lenis.scrollTo(y, { immediate: true }); else window.scrollTo(0, y);
  };
  root.addEventListener('focusin', (e) => {
    const k = stops.findIndex((s) => s.contains(e.target as Node));
    if (k >= 0) go(NAMES[0] + ((k + 0.7) / n) * (NAMES[1] - NAMES[0]));
    else if (!root.classList.contains('is-active')) go((CARD[0] + NAMES[0]) / 2 + 0.02);
  });
};
export default scene;
