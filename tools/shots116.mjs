/* Build 116 review shots at 390×844 (iPhone 14).
 *   node tools/shots116.mjs
 * Writes downloads/mojiritori-b116-preview/ — opening, home, play, the lit word
 * with its end arrow, a chain, the hint route, the book, settings and PRO.
 */
import pw from 'playwright';
const { chromium } = pw.default || pw;
import { startServer } from './serve.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), '..', '..', 'downloads', 'mojiritori-b116-preview');
fs.mkdirSync(OUT, { recursive: true });
const { server, url } = await startServer(process.cwd());
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  locale: 'ja-JP', timezoneId: 'Asia/Tokyo', colorScheme: 'light', hasTouch: true, isMobile: true,
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
const shot = async (name) => {
  await page.evaluate(() => document.querySelectorAll('.toast.show').forEach((t) => t.classList.remove('show')));
  await page.waitForTimeout(180);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
};
const idle = () => page.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 20000 }).catch(() => {});

await page.goto(url + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
await page.waitForTimeout(900);
await shot('b116-1-open');

await page.click('#openStart');
await page.waitForTimeout(200);
await shot('b116-2-home');

/* The lit word and its arrow: manual mode holds the word on screen instead of
 * clearing it at once. */
await page.click('#homeStart');
await page.waitForTimeout(400);
await page.evaluate(() => window.__MR__.setManual(true));
for (let k = 0; k < 4; k++) {
  const h = await page.evaluate(() => window.__MR__.hint());
  if (!h) break;
  await page.evaluate((p) => window.__MR__.move(p[0], p[1]), h);
  await idle();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__MR__.confirm());
  await idle();
  await page.waitForTimeout(300);
}
const lit = await page.evaluate(() => {
  const h = window.__MR__.hint();
  if (!h || !window.__MR__.move(h[0], h[1])) return null;
  const g = document.querySelector('#lines g.wordline');
  const head = g && g.querySelector('polygon.head');
  return {
    word: (window.__MR__.lastWords() || [])[0],
    head: head ? head.getAttribute('points') : null,
    core: g ? g.querySelector('polyline.core').getAttribute('points') : null,
  };
});
await page.waitForTimeout(250);
await shot('b116-3-word-arrow');
console.log('lit word:', JSON.stringify(lit));
await page.evaluate(() => window.__MR__.confirm());
await idle();
await page.waitForTimeout(350);
await shot('b116-4-game');

/* The hint route and its arrow. */
await page.evaluate(() => window.__MR__.resetTurn());
await page.click('#gHint');
await page.waitForTimeout(350);
const hintArrow = await page.evaluate(() => {
  const g = document.querySelector('#lines g.hintroute');
  const head = g && g.querySelector('polygon.head');
  return head ? head.getAttribute('points') : null;
});
await shot('b116-5-hint');
console.log('hint arrow:', hintArrow);

/* A real chain, caught while the popup still says CHAIN. */
await page.evaluate(() => window.__MR__.setManual(false));
let caught = null;
for (let k = 0; k < 120 && !caught; k++) {
  const h = await page.evaluate(() => window.__MR__.hint());
  if (!h) break;
  await page.evaluate((p) => window.__MR__.move(p[0], p[1]), h);
  for (let w = 0; w < 40; w++) {
    await page.waitForTimeout(60);
    const pop = await page.evaluate(() => (document.getElementById('pop') || {}).textContent || '');
    if (/CHAIN|れんさ/.test(pop)) { caught = pop.trim(); break; }
  }
  if (!caught) await idle();
}
await page.screenshot({ path: path.join(OUT, 'b116-6-chain.png') });
console.log('chain popup:', caught, 'bestChain', await page.evaluate(() => window.__MR__.state().bestChain));

/* Book, settings, PRO. */
await page.evaluate(() => window.__MR__.setScreen('book'));
await page.waitForTimeout(300);
await shot('b116-7-book');
/* A found word's meaning sheet (white card on the bright stage). */
await page.click('#bookEn');
await page.waitForTimeout(300);
await page.evaluate(() => {
  const w = document.querySelector('#bookGrid .word.found') || document.querySelector('#bookGrid .word');
  if (w) w.click();
});
await page.waitForTimeout(300);
await shot('b116-10-word-sheet');
await page.evaluate(() => document.querySelectorAll('.sheet.show').forEach((s) => s.classList.remove('show')));
await page.evaluate(() => window.__MR__.setScreen('settings'));
await page.waitForTimeout(300);
await shot('b116-8-settings');
await page.evaluate(() => window.__MR__.setScreen('home'));
await page.waitForTimeout(150);
await page.click('#homeProBtn');
await page.waitForTimeout(300);
await shot('b116-9-pro');

/* The in-game settings sheet and the result card. */
await page.evaluate(() => window.__MR__.start('endless'));
await page.waitForTimeout(400);
await page.click('#gMenuBtn');
await page.waitForTimeout(300);
await shot('b116-11-game-sheet');
await page.click('#gsClose');
await page.waitForTimeout(200);
await page.evaluate(() => window.__MR__.end('timeup'));
await page.waitForTimeout(400);
await shot('b116-12-result');

/* 特大 text on the bright theme. */
await page.evaluate(() => { window.__MR__.setText('xlarge'); window.__MR__.setScreen('home'); });
await page.waitForTimeout(350);
await shot('b116-13-home-xlarge');
await page.evaluate(() => { window.__MR__.setText('normal'); });

/* The privacy page keeps the same bright tone. */
await page.goto(url + '/privacy.html', { waitUntil: 'load' });
await page.waitForTimeout(300);
await shot('b116-14-privacy');

console.log('shots in', OUT);
await browser.close();
server.closeAllConnections?.();
server.close();
