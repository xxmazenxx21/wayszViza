/**
 * Home §1.8 (views/home/Cta.astro). No pin.
 * Back at the window seat in this section's own stage host (act `cabin`, mode finale; the stage hands the one canvas over):
 * as the section comes in, the shade comes down halfway and a warm reading light comes on (bridge.cabin.finale, scrubbed);
 * the heading rises by words, the lead and the button follow; the button is magnetic (global data-magnetic).
 * The CSS window of the css tier gets the same shade (its `--shade`). Footage: the sky loop while the section is on screen.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { cabin } from '../stage/bridge';
import { addAct, getStage } from '../stage';
import { getLoops } from '../loops';
import { idle, keepDrawn } from '../near';

const scene: Scene = (root, env) => {
  const q = gsap.utils.selector(root);
  const host = root.querySelector<HTMLElement>('.ccta__stage')!;
  const shade = root.querySelector<HTMLElement>('.cwin__shade');
  const words = SplitText.create(root.querySelector('.hcta__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;

  gsap.timeline({ scrollTrigger: { trigger: root, start: 'top 62%', once: true } })
    .fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .fromTo(q('.hcta__lead, .hcta__btn'), { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.25);

  if (shade) gsap.set(shade, { '--shade': 0 });
  ScrollTrigger.create({
    trigger: root, start: 'top 85%', end: 'top 20%', scrub: true,
    onUpdate: (self) => {
      cabin.finale = self.progress;
      if (shade) shade.style.setProperty('--shade', String(0.5 * self.progress * self.progress * (3 - 2 * self.progress)));
    },
  });
  if (env.tier === 'css') return;
  keepDrawn(host);

  let loops: ReturnType<typeof getLoops> | null = null, inView = false;
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onToggle: (self) => { inView = self.isActive; loops?.want('finale', inView ? [0] : []); },
  });
  void getStage(env).then(async (stage) => {
    if (!stage || cabin.poster) return;
    loops = getLoops();
    loops.want('finale', inView ? [0] : []);
    await idle(); await idle(); await idle();
    void addAct(env, async () => (await import('../stage/acts/cabin')).createCabinAct(host, 'finale', env.desktop));
  });
};
export default scene;
