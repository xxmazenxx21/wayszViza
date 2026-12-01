/**
 * «تأشيرات العمل» — the thread of «المصعد الزجاجي» (views/WorkHubPage.astro). Lives on the page's ONE stage host, which CSS
 * keeps on screen. It measures which [data-shot] section the middle of the screen is in and how far through it (hero ·
 * work · choose · seeker · dest · unsure · cta) → bridge.lift.shots + shot → the car, the camera and every object of
 * acts/lift.ts. A pure function of the scroll position, so it all reverses. It also writes the mouse and the layout, and
 * runs the FLOOR COUNTER (DOM, aria-hidden) from the same path as the car (liftFloor in bridge.ts) — on every tier.
 * Stills (css tier / until the canvas paints): each section's still is a data-src image loaded only when its section
 * comes near AND the canvas has not painted yet (or WebGL is lost) — on the full tier the later stills never download.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { lift, LIFT, liftFloor, type LiftPoster, type LiftShot } from '../stage/bridge';
import { addAct } from '../stage';
import { keepDrawn, whenNear } from '../near';

const clamp01 = gsap.utils.clamp(0, 1);

const scene: Scene = (host, env) => {
  const root = host.closest<HTMLElement>('.lift')!;
  const sections = gsap.utils.toArray<HTMLElement>('[data-shot]', root);
  lift.shots = sections.map((s) => s.dataset.shot as LiftShot);
  lift.cities = gsap.utils.toArray<HTMLElement>('[data-city]', root).map((c) => c.dataset.city ?? '');
  lift.side = env.dir;
  gsap.matchMedia().add({ wide: '(min-width: 1024px) and (min-aspect-ratio: 1/1)', small: '(max-width: 1023px), (max-aspect-ratio: 1/1)' }, (ctx) => {
    lift.compact = !ctx.conditions!.wide;
  });

  // ---------- stills: only when a section comes near and the canvas is not painting ----------
  const painted = () => host.classList.contains('was-drawing') && env.tier !== 'css';
  const load = (img: HTMLImageElement) => {
    const pic = img.closest('picture');
    pic?.querySelectorAll<HTMLSourceElement>('source[data-srcset]').forEach((s) => { s.srcset = s.dataset.srcset!; s.removeAttribute('data-srcset'); });
    if (img.dataset.src) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
  };
  const lazy = gsap.utils.toArray<HTMLImageElement>('img[data-src]', root);
  lazy.forEach((img) => whenNear(img.closest('[data-shot]') ?? img, () => { if (!painted()) load(img); }, '80%'));
  new MutationObserver(() => { if (document.documentElement.dataset.tier === 'css') lazy.forEach(load); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier'] });

  // ---------- the floor counter ----------
  const counter = host.querySelector<HTMLElement>('.lift-counter');
  const digits = counter ? gsap.utils.toArray<HTMLElement>('.lift-counter__strip', counter) : [];
  let shown = -1, idle = 0;
  const showFloor = (floor: number) => {
    if (!counter || floor === shown) return;
    const up = floor > shown;
    shown = floor;
    const v = String(Math.min(floor, 99)).padStart(2, '0');
    digits.forEach((d, i) => d.style.setProperty('--n', v[i]));
    counter.classList.toggle('is-down', !up);
    counter.classList.add('is-moving');
    window.clearTimeout(idle);
    idle = window.setTimeout(() => counter.classList.remove('is-moving'), 700);
  };
  const stops = () => Math.max(lift.cities.length, 1);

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
    lift.shot = i + Math.min(clamp01((line - tops[i]) / heights[i]), 0.999);
    const name = lift.shots[i];
    const stop = name === 'dest' ? lift.stop : name === 'unsure' || name === 'cta' ? stops() - 1 : 0;
    if (counter?.classList.contains('is-on')) showFloor(Math.round(liftFloor(lift.shots, lift.shot, stop, stops())));
  };
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onUpdate: update, onRefresh: () => { measure(); update(); },
  });
  // the counter lights once the doors have shut (lift-hero sets lift.closed) — the ride starts at the lobby, «00»
  const light = () => { if (!counter || counter.classList.contains('is-on')) return; counter.classList.add('is-on'); update(); };
  const wait = () => { if (lift.closed) window.setTimeout(light, env.tier === 'css' ? 0 : 900); else window.setTimeout(wait, 200); };
  wait();
  if (counter) counter.dataset.top = String(LIFT.roof);

  if (env.tier === 'css') return;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    lift.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    lift.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  if (import.meta.env.DEV) {
    const still = new URLSearchParams(location.search).get('lift') as LiftPoster | null;
    if (still && /^(hero|work|choose|seeker|dest|cta)$/.test(still)) {   // stills for the css tier: scripts/render-lift-still.mjs
      document.documentElement.classList.add('is-poster');
      lift.poster = still;
    }
  }
  keepDrawn(host);
  void addAct(env, async () => (await import('../stage/acts/lift')).createLiftAct(host));
};
export default scene;
