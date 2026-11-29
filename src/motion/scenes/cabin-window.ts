/**
 * Home — the thread of the window seat behind §1.6b «وجهات نرافقك إليها» → §1.6c «من تجارب عملائنا»
 * (views/HomePage.astro). Its own stage host `.hwin__stage` (CSS sticky) with the act `cabin` in mode window, sharing the
 * page's one cabin world. Two shots: 'destinations' (home-destinations writes `stop`: the view outside W0 crossfades
 * region to region) and 'audience' (the camera steps back and the cabin dims to plain navy before the host leaves).
 * The host's `data-views` lists the view of each region (bridge.cabin.regions). Footage: the region's loop and, while the
 * view crossfades, the next one — two at most (motion/loops.ts). The act is created in idle time right after the stage
 * boots (its world, programs and textures are the journey's, already on the GPU): nothing builds mid-scroll.
 * css tier: the CSS windows of Destinations.astro.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Scene } from '../index';
import { cabin } from '../stage/bridge';
import { addAct, getStage } from '../stage';
import { getLoops } from '../loops';
import { idle, keepDrawn } from '../near';

const clamp = gsap.utils.clamp(0, 0.999);

const scene: Scene = (host, env) => {
  const root = host.closest<HTMLElement>('.hwin')!;
  const tail = root.querySelector<HTMLElement>('[data-shot="audience"]')!;
  cabin.regions = (host.dataset.views ?? '').split(',').filter(Boolean).map(Number);
  if (env.tier === 'css') return;
  keepDrawn(host);

  // a pure function of the scroll position (reversible). In the tail the shot runs 1 → 1.999 while the middle of the
  // screen goes from the tail's top to where the host starts to leave
  let tailTop = 0, leave = 1, inView = false, near = false, loops: ReturnType<typeof getLoops> | null = null;
  const measure = () => {
    const y = window.scrollY, vh = window.innerHeight;
    tailTop = tail.getBoundingClientRect().top + y;
    const bottom = root.getBoundingClientRect().bottom + y;
    leave = Math.max(bottom - vh / 2 - tailTop, 1);
  };
  const footage = () => {
    if (!loops) return;
    const views = cabin.regions;
    if (!inView) { loops.want('window', [], near && views.length ? [views[0]] : []); return; }
    const n = views.length, s = Math.min(Math.max(cabin.stop, 0), n - 1), k = Math.floor(s + 1e-3);
    const play = s - k > 0.02 && k < n - 1 ? [views[k], views[k + 1]] : [views[k]];
    loops.want('window', [...new Set(play)], k + 1 < n ? [views[k + 1]] : []);
  };
  const update = () => {
    const line = window.scrollY + window.innerHeight / 2;
    cabin.wshot = line < tailTop ? 0.5 : 1 + clamp((line - tailTop) / leave);
    footage();
  };
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onUpdate: update, onRefresh: () => { measure(); update(); },
    onToggle: (self) => { inView = self.isActive; footage(); },
  });
  ScrollTrigger.create({ trigger: root, start: 'top 250%', end: 'bottom -150%', onToggle: (self) => { near = self.isActive; footage(); } });

  void getStage(env).then(async (stage) => {
    if (!stage || cabin.poster) return;
    loops = getLoops();
    footage();
    await idle(); await idle();
    void addAct(env, async () => (await import('../stage/acts/cabin')).createCabinAct(host, 'window', env.desktop));
  });
};
export default scene;
