/* Build 114 review shots at 390×844 (iPhone 14).
 *   node tools/shots114.mjs
 * Writes downloads/mojiritori-b114-preview/ — opening, home, play, chain, PRO.
 */
import pw from '/workspace/work/dcd-b17/node_modules/playwright/index.js';
const { chromium } = pw.default || pw;
import { startServer } from './serve.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), '..', '..', 'downloads', 'mojiritori-b114-preview');
fs.mkdirSync(OUT, { recursive: true });
const { server, url } = await startServer(process.cwd());
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: libs + ':' + (process.env.LD_LIBRARY_PATH || '') },
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  locale: 'ja-JP', timezoneId: 'Asia/Tokyo', colorScheme: 'dark', hasTouch: true, isMobile: true,
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
const shot = async (name) => { await page.waitForTimeout(180); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const idle = () => page.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 20000 }).catch(() => {});

await page.goto(url + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
await page.waitForTimeout(900);
await shot('b114-1-open');

await page.click('#openStart');
await page.waitForTimeout(200);
await shot('b114-2-home');

/* Play: the default English 7×7 board, a few real clears so the strip fills. */
await page.click('#homeStart');
await page.waitForTimeout(400);
for (let k = 0; k < 4; k++) {
  const h = await page.evaluate(() => window.__MR__.hint());
  if (!h) break;
  await page.evaluate((p) => window.__MR__.move(p[0], p[1]), h);
  await idle();
  await page.waitForTimeout(500);
}
await shot('b114-3-game');

/* Catch a real 2 CHAIN moment: play on, and grab the screen while the popup
 * still says CHAIN. */
let caught = null;
for (let k = 0; k < 80 && !caught; k++) {
  const h = await page.evaluate(() => window.__MR__.hint());
  if (!h) break;
  await page.evaluate((p) => window.__MR__.move(p[0], p[1]), h);
  for (let w = 0; w < 40; w++) {
    await page.waitForTimeout(60);
    const pop = await page.evaluate(() => (document.getElementById('pop') || {}).textContent || '');
    if (/CHAIN/.test(pop)) { caught = pop.trim(); break; }
  }
  if (!caught) await idle();
}
await page.screenshot({ path: path.join(OUT, 'b114-4-chain.png') });
console.log('chain popup:', caught, 'bestChain', await page.evaluate(() => window.__MR__.state().bestChain));

/* PRO sheet (not owned: the price the player sees). */
await page.evaluate(() => window.__MR__.setScreen('home'));
await page.waitForTimeout(150);
await page.click('#homeProBtn');
await page.waitForTimeout(250);
await shot('b114-5-pro');

console.log('shots in', OUT);
await browser.close();
server.closeAllConnections?.();
server.close();
