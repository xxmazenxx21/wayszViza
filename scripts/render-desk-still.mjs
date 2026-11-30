/**
 * Re-renders the stills of «مكتب المستشار» (the «خدماتنا» page, docs/our-services-creative-treatment.md) — what the page
 * shows on the css tier (no WebGL) and without JS. Each is a screenshot of our own WebGL scene (act `desk`) in a poster
 * state (dev URL `?desk=hero|hero-on|cta|svc-<n>`): no pointer, no drift, the subject in the middle.
 *   desk-hero(-m).webp       the hero, lamp off (the LCP-safe first paint) — wide panorama + tall phone
 *   desk-hero-on(-m).webp    the same with the lamp on (the CSS «click» swaps it in)
 *   desk-svc-<slug>.webp     one square per service: its object mid-transformation, in the light
 *   desk-cta(-m).webp        the call: the light narrowed on the pad
 * Run it again whenever the palette, the act or the services change:
 *   npm run dev      then      node scripts/render-desk-still.mjs [base] [--only=hero,svc-3,cta]   (needs ffmpeg)
 *   (no Google Chrome? QA_CHROME=<path to Playwright chromium> node scripts/render-desk-still.mjs)
 */
import { launch } from './qa-browser.mjs';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--')) ?? 'http://localhost:4321';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const SERVICES = [
  'visa-consultation', 'document-readiness', 'application-guidance', 'appointment-preparation', 'refusal-review',
  'appointment-booking', 'travel-bookings', 'translation-attestation', 'corporate-visas',
];   // = DESK_SERVICES in src/motion/stage/bridge.ts

// file, poster, width, height, webp quality
const stills = [
  ['desk-hero', 'hero', 2400, 1000, 56], ['desk-hero-m', 'hero', 780, 1688, 52],
  ['desk-hero-on', 'hero-on', 2400, 1000, 56], ['desk-hero-on-m', 'hero-on', 780, 1688, 52],
  ...SERVICES.map((s, i) => [`desk-svc-${s}`, `svc-${i}`, 900, 900, 60]),
  ['desk-cta', 'cta', 1920, 1080, 56], ['desk-cta-m', 'cta', 780, 1688, 52],
];

const browser = await launch();
for (const [file, poster, width, height, quality] of stills) {
  if (only && !only.some((o) => o === poster || file === `desk-${o}`)) continue;
  const png = `public/media/img/${file}.png`, webp = `public/media/img/${file}.webp`;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { try { sessionStorage.setItem('waysz-intro', '1'); } catch {} });
  const page = await context.newPage();
  await page.goto(`${base}/en/visa-services/our-services/?tier=full&desk=${poster}`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.mouse.move(200, 200); await page.mouse.move(240, 230);        // first interaction → the stage loads
  await page.addStyleTag({ content: '.site-header, .cursor, .flight-rail, .flight-bar, .wa-float, .stage-host ~ * { visibility: hidden !important }' });
  await page.waitForSelector('.desk__stage.is-drawing', { timeout: 60000 });
  await page.mouse.move(width / 2, height / 2);
  await page.waitForTimeout(2500);
  await page.locator('.desk__stage').screenshot({ path: png });
  await context.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', String(quality), webp]);
  rmSync(png);
  console.log(`wrote ${webp}`);
}
await browser.close();
