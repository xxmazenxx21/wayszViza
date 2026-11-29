/**
 * Home — the thread of «مقعد الشباك» (views/HomePage.astro). Lives on the ONE stage host of hero → §1.5, which CSS keeps
 * on screen. It measures which section the middle of the screen is in and how far through it (bridge.cabin.shot → the
 * camera of acts/cabin.ts: lean in, ease back into the cabin), dims the cabin into the page navy as the host leaves
 * (exit), passes the mouse to the act as the head (desktop), and tells motion/loops.ts which footage plays: the sky until
 * the services, then the service window the camera is at and the next one (never more than two; nothing is ever seeked).
 * A pure function of the scroll position, so scrolling back plays it backwards. css tier: nothing to draw — the DOM
 * versions (renders, CSS windows) show.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { cabin, type CabinPoster } from '../stage/bridge';
import { addAct, getStage } from '../stage';
import { getLoops } from '../loops';
import { keepDrawn } from '../near';

const clamp01 = gsap.utils.clamp(0, 1);

const scene: Scene = (host, env) => {
  const root = host.closest<HTMLElement>('.cabin')!;
  const sections = gsap.utils.toArray<HTMLElement>('[data-shot]', root);
  cabin.side = env.dir;
  gsap.matchMedia().add({ wide: '(min-width: 1024px)', small: '(max-width: 1023px)' }, (ctx) => {
    cabin.compact = !ctx.conditions!.wide;
  });
  if (env.tier === 'css') return;
  keepDrawn(host);

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    cabin.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    cabin.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  let tops: number[] = [], heights: number[] = [], bottom = 0, loops: ReturnType<typeof getLoops> | null = null, inView = true;
  const measure = () => {
    const y = window.scrollY;
    tops = sections.map((s) => s.getBoundingClientRect().top + y);
    heights = sections.map((s) => Math.max(s.offsetHeight, 1));
    bottom = root.getBoundingClientRect().bottom + y;
  };
  const footage = () => {
    if (!loops) return;
    if (!inView) { loops.want('journey', []); return; }
    if (cabin.shot < 2) { loops.want('journey', [0], cabin.shot > 1.25 ? [1] : []); return; }
    if (cabin.enter < 1) { loops.want('journey', [0, 1], [2]); return; }
    const r = Math.min(Math.max(cabin.rest, 0), 3), k = Math.floor(r + 1e-3);
    const moving = r - k > 0.02 && k < 3;
    loops.want('journey', moving ? [k + 1, k + 2] : [k + 1], k + 2 <= 4 ? [k + 2] : []);
  };
  const update = () => {
    if (!tops.length) measure();
    const vh = window.innerHeight, y = window.scrollY;
    const line = y + Math.min(y, vh * 0.5);                  // the top of the page, then the middle of the screen
    let i = 0;
    tops.forEach((top, k) => { if (line >= top) i = k; });
    cabin.shot = i + Math.min(clamp01((line - tops[i]) / heights[i]), 0.999);
    cabin.exit = clamp01((vh - (bottom - y)) / (vh * 0.55)); // the host's end comes up the screen: into the page navy
    footage();
  };
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onUpdate: update, onRefresh: () => { measure(); update(); },
    onToggle: (self) => { inView = self.isActive; footage(); },
  });

  if (import.meta.env.DEV) {                                 // stills for the css tier: scripts/render-cabin-still.mjs
    const still = new URLSearchParams(location.search).get('cabin') as CabinPoster | null;
    if (still === 'hero' || still === 'wide') { document.documentElement.classList.add('is-poster'); cabin.poster = still; }
  }
  void addAct(env, async () => (await import('../stage/acts/cabin')).createCabinAct(host, 'journey', env.desktop));
  // the footage starts with the stage (after the first interaction): never part of the initial load
  void getStage(env).then((stage) => {
    if (!stage || cabin.poster) return;
    loops = getLoops();
    footage();
  });
};
export default scene;
