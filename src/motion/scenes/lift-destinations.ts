/**
 * «تأشيرات العمل» — «وجهات نعمل عليها» (views/work/Destinations.astro). One sticky screen (CSS — not a pin) with a rest
 * per country, in the lists' order (the work visa's eleven, then the job seeker visa's six): each unit of scroll the car
 * rises and behind the glass the view crossfades to the real photo of that country's city (bridge.lift.stop → acts/lift.ts);
 * its name lights up here (.is-on, colour + weight only: every name stays readable and is a link that opens the
 * consultation form with the visa and the country). The label of the current list lights too; the big name above the list
 * is aria-hidden. Hover (mouse) or focus on a name lights it and brings its city (bridge.lift.view); a focused link also
 * brings its stop on screen. css tier (or before the canvas paints): the same photos as plain images crossfade behind the
 * list, each loaded only when its country is one or two stops away. Fully reversible.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { lenis } from '../smooth-scroll';
import { lift } from '../stage/bridge';
import { whenNear } from '../near';

const clamp01 = gsap.utils.clamp(0, 1);
const MOVE = [0.04, 0.5];                                    // the move inside a unit, then the rest
const TAIL = 0.5;                                            // the last country rests before the section lets go

const scene: Scene = (root, env) => {
  const stops = gsap.utils.toArray<HTMLElement>('.ldest__stop', root);
  const names = gsap.utils.toArray<HTMLElement>('.ldest__now span', root);
  const legs = gsap.utils.toArray<HTMLElement>('.ldest__leg', root);
  const legOf = stops.map((s) => legs.indexOf(s.closest<HTMLElement>('.ldest__leg')!));
  const n = stops.length, total = n + TAIL;
  root.classList.add('is-scrub');

  const words = SplitText.create(root.querySelector('.ldest__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07, scrollTrigger: { trigger: root, start: 'top 75%', once: true } });

  // the photos behind the list (css tier / before the canvas paints): loaded one or two countries ahead, never all at once
  const host = root.closest('.lift')?.querySelector<HTMLElement>('.lift__stage');
  const painted = () => !!host?.classList.contains('was-drawing') && env.tier !== 'css';
  const codes = stops.map((s) => s.dataset.city ?? '');
  const photos = new Map(gsap.utils.toArray<HTMLElement>('.ldest__photo', root).map((p) => [p.dataset.photoCity ?? '', p]));
  const loadPhoto = (code: string) => {
    const pic = photos.get(code);
    const img = pic?.querySelector<HTMLImageElement>('img[data-photo]');
    if (!pic || !img) return;
    pic.querySelectorAll<HTMLSourceElement>('source[data-photo-srcset]').forEach((so) => { so.srcset = so.dataset.photoSrcset!; so.removeAttribute('data-photo-srcset'); });
    img.src = img.dataset.photo!;
    img.removeAttribute('data-photo');
  };

  let current = -1, lit = -1, hover = -1, near = false;
  const light = (k: number) => {
    if (k === lit) return;
    lit = k;
    stops.forEach((s, i) => s.classList.toggle('is-on', i === k));
    names.forEach((s, i) => s.classList.toggle('is-on', i === k));
    legs.forEach((l, i) => l.classList.toggle('is-on', i === legOf[k]));
    photos.forEach((p, code) => p.classList.toggle('is-on', code === codes[k]));
    if (near && !painted()) [k, k + 1, k + 2].forEach((i) => loadPhoto(codes[Math.min(i, n - 1)]));
  };
  whenNear(root, () => { near = true; if (!painted() && lit >= 0) [lit, lit + 1, lit + 2].forEach((i) => loadPhoto(codes[Math.min(i, n - 1)])); }, '80%');
  const show = (k: number) => {
    current = k;
    if (hover < 0) light(k);
  };
  const preview = (k: number) => {
    hover = k;
    lift.view = k;
    light(k < 0 ? Math.max(current, 0) : k);
  };
  const st = ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: (self) => {
      const u = self.progress * total;
      const k = Math.min(Math.floor(u), n - 1), f = u - k;
      const t = clamp01((f - MOVE[0]) / (MOVE[1] - MOVE[0]));
      const pos = k === 0 ? 0 : k - 1 + t * t * (3 - 2 * t);
      lift.stop = pos;
      show(Math.round(pos));
    },
    onLeaveBack: () => { lift.stop = 0; show(0); },
  });
  show(0);

  stops.forEach((s, k) => {
    const a = s.querySelector('a');
    if (!a) return;
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') preview(k); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && hover === k) preview(-1); });
    a.addEventListener('blur', () => { if (hover === k) preview(-1); });
    a.addEventListener('focus', () => {
      if (a.matches(':focus-visible')) preview(k);
      if (current === k && st.isActive) return;
      const y = st.start + ((k + 0.75) / total) * (st.end - st.start);
      if (lenis) lenis.scrollTo(y, { duration: 0.8 }); else window.scrollTo(0, y);
    });
  });
  // the stage takes over (or WebGL is lost → the photos come back): load what the list shows now
  new MutationObserver(() => { if (near && !painted() && lit >= 0) [lit, lit + 1].forEach((i) => loadPhoto(codes[Math.min(i, n - 1)])); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier'] });
};
export default scene;
