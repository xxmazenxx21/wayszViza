/**
 * «الإقامة والاستثمار» — the thread of «جزر الحياة الجديدة» (views/ResidenceHubPage.astro). Lives on the page's ONE stage host,
 * which CSS keeps on screen. It measures which [data-shot] section the middle of the screen is in and how far through it
 * (hero · home · invest · coast · bridges · unsure · cta) → bridge.isles.shots + shot → the camera, the islands and every
 * object of acts/islands.ts. A pure function of the scroll position, so it all reverses. It also writes the mouse and the
 * layout. Stills (css tier / until the canvas paints): each section's still is a data-src image loaded only when its
 * section comes near AND the canvas has not painted yet (or WebGL is lost) — on the full tier the later stills never download.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { isles, type IslesPoster, type IslesShot } from '../stage/bridge';
import { addAct } from '../stage';
import { keepDrawn, whenNear } from '../near';

const clamp01 = gsap.utils.clamp(0, 1);

const scene: Scene = (host, env) => {
  const root = host.closest<HTMLElement>('.isles')!;
  const sections = gsap.utils.toArray<HTMLElement>('[data-shot]', root);
  isles.shots = sections.map((s) => s.dataset.shot as IslesShot);
  isles.side = env.dir;
  gsap.matchMedia().add({ wide: '(min-width: 1024px) and (min-aspect-ratio: 1/1)', small: '(max-width: 1023px), (max-aspect-ratio: 1/1)' }, (ctx) => {
    isles.compact = !ctx.conditions!.wide;
  });

  // ---------- stills: only when a section comes near and the canvas is not painting ----------
  const painted = () => host.classList.contains('was-drawing') && env.tier !== 'css';
  const load = (img: HTMLImageElement) => {
    img.closest('picture')?.querySelectorAll<HTMLSourceElement>('source[data-srcset]').forEach((s) => { s.srcset = s.dataset.srcset!; s.removeAttribute('data-srcset'); });
    if (img.dataset.src) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
  };
  const lazy = gsap.utils.toArray<HTMLImageElement>('img[data-src]', root);
  lazy.forEach((img) => whenNear(img.closest('[data-shot]') ?? img, () => { if (!painted()) load(img); }, '80%'));
  new MutationObserver(() => { if (document.documentElement.dataset.tier === 'css') lazy.forEach(load); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier'] });

  let tops: number[] = [], heights: number[] = [];
  const measure = () => {
    const y = window.scrollY;
    tops = sections.map((s) => s.getBoundingClientRect().top + y);
    heights = sections.map((s) => Math.max(s.offsetHeight, 1));
  };
  const update = () => {
    if (!tops.length) measure();
    const vh = window.innerHeight, y = window.scrollY;
    const line = y + Math.min(y, vh * 0.5);                  // the top of the page, then the middle of the screen
    let i = 0;
    tops.forEach((top, k) => { if (line >= top) i = k; });
    isles.shot = i + Math.min(clamp01((line - tops[i]) / heights[i]), 0.999);
  };
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onUpdate: update, onRefresh: () => { measure(); update(); },
  });

  if (env.tier === 'css') return;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    isles.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    isles.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  if (import.meta.env.DEV) {
    const still = new URLSearchParams(location.search).get('isles') as IslesPoster | null;
    if (still && /^(hero|home|invest|coast|bridges|cta)$/.test(still)) {   // stills for the css tier: scripts/render-isles-still.mjs
      document.documentElement.classList.add('is-poster');
      isles.poster = still;
    }
  }
  keepDrawn(host);
  void addAct(env, async () => (await import('../stage/acts/islands')).createIslandsAct(host));
};
export default scene;
