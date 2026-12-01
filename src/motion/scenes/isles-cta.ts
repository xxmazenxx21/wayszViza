/**
 * «الإقامة والاستثمار» — the call (views/residence/Cta.astro). Sticky + scrubbed, not a pin.
 * The three islands close into one archipelago and the key of light comes back and settles beside the button
 * (bridge.isles.final + isles.dock — the button's place, measured while the section is on screen, magnetic offset included).
 * The call rises (or at once if its link gets keyboard focus). Magnetic button (global). css tier: the still drifts closer.
 * Reversible except the text's entrance.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { Scene } from '../index';
import { isles } from '../stage/bridge';
import { whenNear } from '../near';

// far below the fold: its triggers and SplitText run only when the section comes near (blocking time at load)
const scene: Scene = (root, env) => {
  root.classList.add('is-scrub');
  whenNear(root, () => setup(root, env));
};

const setup: Scene = (root, env) => {
  const q = gsap.utils.selector(root);
  const btn = root.querySelector<HTMLElement>('.icta__btn')!;
  const words = SplitText.create(root.querySelector('.icta__title'), { type: 'words', mask: 'words', wordsClass: 'w', aria: 'auto' }).words;
  gsap.set(words, { yPercent: 118 });
  gsap.set(q('.icta__text, .icta__btn'), { opacity: 0, y: 26 });
  const reveal = gsap.timeline({ paused: true })
    .to(words, { yPercent: 0, duration: 1.1, stagger: 0.07 })
    .to(q('.icta__text, .icta__btn'), { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 }, 0.25);
  const show = () => { if (!reveal.isActive() && reveal.progress() === 0) reveal.play(); };
  root.addEventListener('focusin', show);

  // the key's dock: beside the button on the reading side's end (portrait: above it). Measured inside the sticky screen once
  // per layout; each frame adds the screen's offset (from the section's place) and the magnetic pull (GSAP's own values) —
  // no layout read per frame.
  const sticky = root.querySelector<HTMLElement>('.icta__sticky')!;
  let rel = { x: 0, y: 0 }, top0 = 0, span = 0;
  const measure = () => {
    const s = sticky.getBoundingClientRect(), r = btn.getBoundingClientRect();
    const mx = Number(gsap.getProperty(btn, 'x')) || 0, my = Number(gsap.getProperty(btn, 'y')) || 0;
    top0 = root.getBoundingClientRect().top + window.scrollY;
    span = root.offsetHeight - sticky.offsetHeight;
    rel = isles.compact
      ? { x: r.left + r.width / 2 - mx - s.left, y: r.top - my - Math.max(r.height * 1.6, 70) - s.top }
      : { x: (env.dir > 0 ? r.right + 72 : r.left - 72) - mx - s.left, y: r.top + r.height / 2 - my - s.top };
  };
  const dock = () => {
    const d = top0 - window.scrollY, top = d > 0 ? d : Math.min(0, d + span);
    isles.dock.x = rel.x + (Number(gsap.getProperty(btn, 'x')) || 0);
    isles.dock.y = rel.y + top + (Number(gsap.getProperty(btn, 'y')) || 0);
  };
  ScrollTrigger.create({
    trigger: root, start: 'top bottom', end: 'bottom top',
    onRefresh: measure,
    onToggle: (self) => {
      isles.dock.on = self.isActive;
      if (self.isActive && env.tier !== 'css') { measure(); gsap.ticker.add(dock); } else gsap.ticker.remove(dock);
    },
  });

  gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: root, start: 'top 60%', end: 'bottom bottom', scrub: 0.6,
      onUpdate: (self) => { isles.final = self.progress; if (self.progress > 0.38) show(); },
    },
  }).to(q('.isles-still'), { scale: 1.06, duration: 1 }, 0);
  ScrollTrigger.create({ trigger: root, start: 'top 15%', once: true, onEnter: show });
};
export default scene;
