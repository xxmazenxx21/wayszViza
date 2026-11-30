/**
 * «خدماتنا» — the thread of «مكتب المستشار» (views/OurServicesPage.astro). Lives on the page's ONE stage host, which CSS
 * keeps on screen. It only measures: which [data-shot] section the middle of the screen is in and how far through it
 * (hero · intro · 9 × svc · unsure · cta) → bridge.desk.shots + shot → the camera, the lamp and the nine objects of
 * acts/desk.ts. A pure function of the scroll position, so it all reverses. It also writes the mouse (the camera and the
 * light lean toward it) and the layout (free side, portrait framing). css tier (no WebGL): nothing to draw — the stills
 * show (the service stills are native lazy images; once the canvas has painted they are display:none and never load).
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { desk, type DeskPoster, type DeskShot } from '../stage/bridge';
import { addAct } from '../stage';
import { keepDrawn } from '../near';

const clamp01 = gsap.utils.clamp(0, 1);

const scene: Scene = (host, env) => {
  const root = host.closest<HTMLElement>('.desk')!;
  const sections = gsap.utils.toArray<HTMLElement>('[data-shot]', root);
  desk.shots = sections.map((s) => s.dataset.shot as DeskShot);
  desk.side = env.dir;
  gsap.matchMedia().add({ wide: '(min-width: 1024px) and (min-aspect-ratio: 1/1)', small: '(max-width: 1023px), (max-aspect-ratio: 1/1)' }, (ctx) => {
    desk.compact = !ctx.conditions!.wide;
  });
  if (env.tier === 'css') return;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    desk.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    desk.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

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
    desk.shot = i + Math.min(clamp01((line - tops[i]) / heights[i]), 0.999);
  };
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onUpdate: update, onRefresh: () => { measure(); update(); },
  });

  if (import.meta.env.DEV) {
    const still = new URLSearchParams(location.search).get('desk') as DeskPoster | null;
    if (still && /^(hero|hero-on|cta|svc-\d)$/.test(still)) {     // stills for the css tier: scripts/render-desk-still.mjs
      document.documentElement.classList.add('is-poster');
      desk.poster = still;
      desk.lit = still !== 'hero';
    }
  }
  keepDrawn(host);
  void addAct(env, async () => (await import('../stage/acts/desk')).createDeskAct(host));
};
export default scene;
