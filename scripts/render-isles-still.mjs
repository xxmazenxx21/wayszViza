/**
 * Re-renders the stills of «جزر الحياة الجديدة» (the «الإقامة والاستثمار» page, docs/residence-investment-creative-treatment.md) — what the page
 * shows on the css tier (no WebGL) and without JS. Each is a screenshot of our own WebGL scene (act `islands`) in a poster
 * state (dev URL `?isles=hero|home|invest|coast|bridges|cta`): no pointer, no drift, the subject in the middle.
 *   isles-<shot>.webp      2400×1000 panorama (the layout puts the subject on the free side) · isles-<shot>-m.webp 780×1688
 * Run it again whenever the palette, the act or the content of the residence group changes:
 *   npm run dev      then      node scripts/render-isles-still.mjs [base] [--only=hero,coast]   (needs ffmpeg)
 *   (no Google Chrome? QA_CHROME=<path to Playwright chromium> node scripts/render-isles-still.mjs)
 */
import { launch } from './qa-browser.mjs';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith('--')) ?? 'http://localhost:4321';
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const SHOTS = ['hero', 'home', 'invest', 'coast', 'bridges', 'cta'];

const browser = await launch();
for (const shot of SHOTS) {
  if (only && !only.includes(shot)) continue;
  for (const [suffix, width, height, quality] of [['', 2400, 1000, 56], ['-m', 780, 1688, 52]]) {
    const file = `isles-${shot}${suffix}`;
    const png = `public/media/img/${file}.png`, webp = `public/media/img/${file}.webp`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    await context.addInitScript(() => { try { sessionStorage.setItem('waysz-intro', '1'); } catch {} });
    const page = await context.newPage();
    await page.goto(`${base}/en/visa-services/residence-investment/?tier=full&isles=${shot}`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    await page.mouse.move(200, 200); await page.mouse.move(240, 230);        // first interaction → the stage loads
    await page.addStyleTag({ content: '.site-header, .cursor, .flight-rail, .flight-bar, .wa-float, .stage-host ~ * { visibility: hidden !important }' });
    await page.waitForSelector('.isles__stage.is-drawing', { timeout: 60000 });
    await page.mouse.move(width / 2, height / 2);
    await page.waitForTimeout(2500);
    await page.locator('.isles__stage').screenshot({ path: png });
    await context.close();
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-c:v', 'libwebp', '-quality', String(quality), webp]);
    rmSync(png);
    console.log(`wrote ${webp}`);
  }
}
await browser.close();
