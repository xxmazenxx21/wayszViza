/**
 * «الإقامة والاستثمار» — «وجهات نعمل عليها» (views/residence/Bridges.astro). One sticky screen (CSS — not a pin) with a rest
 * per country, in the JSON's order (citizenship, then residency): each unit of scroll a bridge of light grows from the coast
 * island's pier to the next name (bridge.isles.reach → acts/islands.ts) and ends beside it — this scene measures where every
 * name sits (isles.labels, host px). The name a bridge reaches lights up (.is-on; earlier ones .is-reached — colour, weight
 * and glow only: every name stays readable and is a link that opens the consultation form with the programme and the
 * country). A focused link brings its stop on screen. css tier: the same names light up over the still. Fully reversible.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';
import { isles } from '../stage/bridge';
import { whenNear } from '../near';

const GROW = 0.6;                                            // a bridge grows over this share of its unit, then rests
const TAIL = 0.8;                                            // the last name rests before the section lets go

// far below the fold: its triggers, SplitText and measuring run only when the section comes near (blocking time at load)
const scene: Scene = (root, env) => {
  root.classList.add('is-scrub');
  whenNear(root, () => setup(root, env));
};

const setup: Scene = (root, env) => {
  const stops = gsap.utils.toArray<HTMLElement>('.ibr__stop', root);
  const links = stops.map((s) => s.querySelector<HTMLElement>('a')!);
  const legs = gsap.utils.toArray<HTMLElement>('.ibr__leg', root);
  const legOf = stops.map((s) => legs.indexOf(s.closest<HTMLElement>('.ibr__leg')!));
  const sticky = root.querySelector<HTMLElement>('.ibr__sticky')!;
  const n = stops.length, total = n + TAIL;

  const words = SplitText.create(root.querySelector('.ibr__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07, scrollTrigger: { trigger: root, start: 'top 75%', once: true } });

  // where each bridge ends: beside the name on the island's side (wide: the name's inline-end edge · portrait: above it),
  // measured relative to the sticky screen once per layout; while scrolling, the screen's offset is computed from the
  // section's place (sticky: below the top, held at 0, then leaving) — no layout read per frame
  let rel: { x: number; y: number }[] = [], top0 = 0, span = 0;
  const labels = links.map(() => ({ x: 0, y: 0 }));
  const measure = () => {
    const s = sticky.getBoundingClientRect();
    top0 = root.getBoundingClientRect().top + window.scrollY;
    span = root.offsetHeight - sticky.offsetHeight;
    rel = links.map((a) => {
      const r = a.getBoundingClientRect();
      if (isles.compact) return { x: r.left + r.width / 2 - s.left, y: r.top - 4 - s.top };
      return { x: (env.dir > 0 ? r.right + 8 : r.left - 8) - s.left, y: r.top + r.height / 2 - s.top };
    });
  };
  const place = () => {
    if (!rel.length) measure();
    const d = top0 - window.scrollY, top = d > 0 ? d : Math.min(0, d + span);
    rel.forEach((p, i) => { labels[i].x = p.x; labels[i].y = p.y + top; });
    isles.labels = labels;
    isles.labelsId++;
  };
  ScrollTrigger.create({ trigger: root, start: 'top bottom', end: 'bottom top', onUpdate: place, onRefresh: () => { measure(); place(); } });

  let current = -2;
  const show = (k: number) => {
    if (k === current) return;
    current = k;
    stops.forEach((s, i) => { s.classList.toggle('is-on', i === k); s.classList.toggle('is-reached', i < k); });
    legs.forEach((l, i) => l.classList.toggle('is-on', k >= 0 && i === legOf[k]));
  };
  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (self) => {
      const u = self.progress * total;
      const k = Math.min(Math.floor(u), n - 1), f = Math.min(u - k, 1);
      isles.reach = Math.min(k + Math.min(f / GROW, 1), n);
      show(u >= GROW ? Math.min(Math.floor(u - GROW), n - 1) : -1);
    },
    onLeaveBack: () => { isles.reach = 0; show(-1); },
  });
  show(-1);

  links.forEach((a, k) => {
    a.addEventListener('focus', () => {
      if (current === k && st.isActive) return;
      const y = st.start + ((k + 0.85) / total) * (st.end - st.start);
      if (lenis) lenis.scrollTo(y, { duration: 0.8 }); else window.scrollTo(0, y);
    });
  });
};
export default scene;
