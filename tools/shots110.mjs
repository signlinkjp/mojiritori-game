/* Screenshots for the Build 110 check (390×844, iPhone-equivalent).
 *
 *   SHOTDIR=/workspace/downloads/mojiritori-b110-preview/ node tools/shots110.mjs
 *
 * Waits for the page to be idle between turns and reports every console error
 * or exception it sees (the caller looks at the last line: "errors 0").
 */
import pw0 from '/workspace/work/mojiritori-game/node_modules/playwright/index.js';
const { chromium } = pw0.chromium ? pw0 : pw0.default;
const { startServer } = await import('/workspace/work/mojiritori-game/tools/serve.mjs');
const { server, url } = await startServer('/workspace/work/mojiritori-game');
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: libs + ':' + (process.env.LD_LIBRARY_PATH || '') },
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, isMobile: true, colorScheme: 'dark' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/AudioContext encountered an error/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const dir = process.env.SHOTDIR || '/workspace/downloads/mojiritori-b110-preview/';
const shot = (n) => page.screenshot({ path: dir + 'b110-' + n + '.png' });
const idle = () => page.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 20000 });

await page.goto(url + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 20000 });
await shot('01-open');
await page.click('#openStart'); await page.waitForTimeout(150);
await shot('02-home');
await page.click('#homeStart'); await page.waitForTimeout(350);
await shot('03-game');

/* The hint: the word, the route, and how many other visible answers exist. */
const hint = await page.evaluate(() => {
  document.getElementById('gHint').click();
  return new Promise((r) => setTimeout(() => {
    const info = window.__MR__.currentHint();
    r({
      info, status: document.getElementById('status').textContent,
      statusH: +document.getElementById('status').getBoundingClientRect().height.toFixed(1),
      spots: window.__MR__.solutions().filter((x) => x.len >= 4).length,
    });
  }, 120));
});
console.log('hint', JSON.stringify(hint));
await shot('04-hint');

/* Another hint press shows a different answer. */
await page.click('#gHint'); await page.waitForTimeout(120);
await shot('05-hint-next');

/* Play that hint's swap: in the default auto mode the word clears by itself. */
const mv = await page.evaluate(() => window.__MR__.hint());
await page.evaluate((m) => window.__MR__.move(m[0], m[1]), mv);
await page.waitForTimeout(120);
await shot('06-after-swap');
if (await page.evaluate(() => window.__MR__.confirmVisible())) {
  await page.click('#gConfirm');
} else {
  await page.evaluate(async () => { await window.__MR__.confirm(); });
}
await idle();
await page.waitForTimeout(400);
await shot('07-cleared');
const state = await page.evaluate(() => ({ st: window.__MR__.state(), sols: window.__MR__.solutions().filter((x) => x.len >= 4).length }));
const dist = (a, b, n) => Math.abs(a % n - b % n) + Math.abs(((a / n) | 0) - ((b / n) | 0));
const near = await page.evaluate((n) => {
  const S = window.__MR__.solutions().filter((x) => x.len >= 4);
  const d = (a, b) => Math.abs(a % n - b % n) + Math.abs(((a / n) | 0) - ((b / n) | 0));
  return { words: new Set(S.map((x) => x.word)).size, spots: new Set(S.map((x) => Math.min(x.a, x.b) + ':' + Math.max(x.a, x.b))).size, nearSpots: new Set(S.filter((x) => d(x.a, x.b) <= 2).map((x) => Math.min(x.a, x.b) + ':' + Math.max(x.a, x.b))).size };
}, 6);
console.log('after confirm', JSON.stringify({ score: state.st.score, found: state.st.found, near }));

/* 7×7 and 特大 text: the hint line with 「ほかに○通り」 must still fit. */
await page.evaluate(() => { window.__MR__.grantPro(); window.__MR__.setScreen('home'); window.__MR__.setSize(7); window.__MR__.start('endless'); });
await page.waitForTimeout(350);
await page.click('#gHint'); await page.waitForTimeout(150);
await shot('08-game-7x7-hint');
const fit7 = await page.evaluate(() => {
  const b = document.getElementById('board').getBoundingClientRect();
  const s = document.getElementById('status').getBoundingClientRect();
  return { boardBottom: +b.bottom.toFixed(1), statusH: +s.height.toFixed(1), statusScrollW: document.getElementById('status').scrollWidth, statusW: +s.width.toFixed(1), vh: innerHeight };
});
console.log('7x7 fit', JSON.stringify(fit7));

await page.evaluate(() => { window.__MR__.setText('xlarge'); window.__MR__.setScreen('home'); window.__MR__.setSize(6); window.__MR__.start('endless'); });
await page.waitForTimeout(350);
await page.click('#gHint'); await page.waitForTimeout(150);
await shot('09-game-xlarge-hint');
const fitX = await page.evaluate(() => {
  const b = document.getElementById('board').getBoundingClientRect();
  const s = document.getElementById('status').getBoundingClientRect();
  return { boardBottom: +b.bottom.toFixed(1), statusH: +s.height.toFixed(1), statusScrollW: document.getElementById('status').scrollWidth, statusW: +s.width.toFixed(1), vw: innerWidth, vh: innerHeight };
});
console.log('xlarge fit', JSON.stringify(fitX));

/* しりとり (PRO): head + hint count together */
await page.evaluate(() => { window.__MR__.setText('normal'); window.__MR__.setScreen('home'); window.__MR__.start('shiritori'); });
await page.waitForTimeout(350);
await page.click('#gHint'); await page.waitForTimeout(150);
await shot('10-shiritori-hint');

await page.evaluate(() => window.__MR__.setScreen('rules'));
await page.waitForTimeout(250);
await shot('11-rules');
await page.evaluate(() => window.__MR__.setScreen('settings'));
await page.waitForTimeout(250);
await shot('12-settings');

/* 320×568, the smallest phone */
await page.setViewportSize({ width: 320, height: 568 });
await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
await page.waitForTimeout(350);
await page.click('#gHint'); await page.waitForTimeout(150);
await shot('13-small-hint');

console.log('errors ' + errors.length);
for (const e of errors.slice(0, 10)) console.log('  ! ' + e);
await browser.close();
server.close();
