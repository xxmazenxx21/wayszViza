/**
 * Re-renders the stills of «مقعد الشباك» (Home) — what the page shows on the css tier (no WebGL) and without JS.
 * Each is a screenshot of our own WebGL cabin (act `cabin`) in a poster state (dev URL `?cabin=hero|wide`): the posters in
 * the windows (no video), no pointer, no sway. Run it again whenever the palette, the cabin or the hero loop change:
 *   npm run dev      then      node scripts/render-cabin-still.mjs [base]      (needs ffmpeg for the WebP)
 *   (no Google Chrome? QA_CHROME=<path to Playwright chromium> node scripts/render-cabin-still.mjs)
 */
import { launch } from './qa-browser.mjs';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:4321';
const stills = [
  // file, poster, width, height, quality, lang
  ['cabin-hero', 'hero', 1600, 1000, 70, 'en'],          // wide: full screen behind the hero text (the window on the free side)
  ['cabin-hero-m', 'hero', 780, 1688, 62, 'en'],         // tall: fills a phone screen behind the text
  ['cabin-wide', 'wide', 1600, 1000, 66, 'en'],          // §1.1: the camera has eased back into the cabin
  ['cabin-wide-m', 'wide', 780, 1688, 60, 'en'],
];
const browser = await launch();
for (const [file, poster, width, height, quality, lang] of stills) {
  const png = `public/media/img/${file}.png`, webp = `public/media/img/${file}.webp`;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { try { sessionStorage.setItem('waysz-intro', '1'); } catch {} });
  const page = await context.newPage();
  await page.goto(`${base}/${lang === 'en' ? 'en/' : ''}?tier=full&cabin=${poster}`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.mouse.move(200, 200); await page.mouse.move(240, 230);        // first interaction → the stage loads
  await page.addStyleTag({ content: '.site-header, .cursor, .flight-rail, .flight-bar, .wa-float, .cabin__body { visibility: hidden !important }' });
  await page.waitForSelector('.cabin__stage.is-drawing', { timeout: 60000 });
  await page.mouse.move(width / 2, height / 2);                            // the head in the middle
  await page.waitForTimeout(3500);
  await page.locator('.cabin__stage').screenshot({ path: png });
  await context.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', String(quality), webp]);
  rmSync(png);
  console.log(`wrote ${webp}`);
}
await browser.close();
