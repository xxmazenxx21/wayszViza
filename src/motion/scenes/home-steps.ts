/**
 * Home §1.6 (views/home/Steps.astro). No pin, no sticky.
 * A flight path over a control tower at blue hour: the route is drawn with the scroll (DrawSVG, scrubbed), the logo's
 * plane rides its head, and each step lights (.is-on) when the route reaches it. The heading rises by words once.
 * The route mirrors in RTL (CSS); the plane follows it from the reading side (× env.dir). Transforms only.
 */
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';

const scene: Scene = (root, env) => {
  const steps = gsap.utils.toArray<HTMLElement>('.hstep', root);
  const route = root.querySelector<HTMLElement>('.hsteps__route')!;
  const plane = root.querySelector<SVGSVGElement>('.hsteps__plane')!;
  const words = SplitText.create(root.querySelector('.hsteps__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.fromTo(words, { yPercent: 118 }, { yPercent: 0, duration: 1.1, stagger: 0.07, scrollTrigger: { trigger: root, start: 'top 70%', once: true } });

  // the visible route (wide or tall SVG) and where its head is, in px from the route box's reading-start corner
  const svgs = gsap.utils.toArray<SVGSVGElement>('.hsteps__svg', root);
  const place = (p: number) => {
    const svg = svgs.find((s) => s.getBoundingClientRect().width > 0);
    const path = svg?.querySelector<SVGPathElement>('.hsteps__trail');
    if (!svg || !path) return;
    const box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, origin = route.getBoundingClientRect();
    const len = path.getTotalLength(), at = Math.max(0.001, Math.min(p, 1)) * len;
    const a = path.getPointAtLength(at), b = path.getPointAtLength(Math.max(at - 2, 0));
    const sx = box.width / vb.width, sy = box.height / vb.height;
    const off = env.rtl ? origin.right - box.right : box.left - origin.left;
    const x = off + a.x * sx, y = box.top - origin.top + a.y * sy;
    const angle = (Math.atan2((a.y - b.y) * sy, (a.x - b.x) * sx) * 180) / Math.PI;
    gsap.set(plane, { x: x * env.dir, y, scaleX: env.dir, rotation: angle * env.dir, opacity: p > 0.005 ? 1 : 0 });
  };
  gsap.fromTo(root.querySelectorAll('.hsteps__trail'), { drawSVG: '0%' }, {
    drawSVG: '100%', ease: 'none',
    scrollTrigger: {
      trigger: route, start: 'top 72%', end: 'bottom 55%', scrub: 0.6,
      onUpdate: (self) => {
        place(self.progress);
        steps.forEach((s, i) => s.classList.toggle('is-on', self.progress >= (i / (steps.length - 1)) * 0.94 + 0.02));
      },
      onRefresh: (self) => place(self.progress),
    },
  });
  gsap.fromTo(steps, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.1, scrollTrigger: { trigger: root, start: 'top 62%', once: true } });
};
export default scene;
