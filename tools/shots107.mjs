/* Screenshots for the Build 107 report (390×844, iPhone-equivalent). */
import pw0 from '/workspace/work/mojiritori-game/node_modules/playwright/index.js';
const { chromium } = pw0.chromium ? pw0 : pw0.default;
const { startServer } = await import('/workspace/work/mojiritori-game/tools/serve.mjs');
const { server, url } = await startServer('/workspace/work/mojiritori-game');
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: libs + ':' + (process.env.LD_LIBRARY_PATH || '') },
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true, isMobile: true, colorScheme: 'dark' });
const page = await ctx.newPage();
const dir = process.env.SHOTDIR || '/workspace/work/mojiritori-game/shots/';
const shot = (n) => page.screenshot({ path: dir + 'build107-' + n + '.png' });
const idle = () => page.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 20000 });
const setLine = (word, fill = 'ぬ') => page.evaluate(([w, f]) => {
  const b = new Array(36).fill(f);
  [...w].forEach((c, i) => { b[i * 6] = c; });
  window.__MR__.setBoard(b);
}, [word, fill]);

await page.goto(url + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 20000 });
await shot('01-open');
await page.click('#openStart'); await page.waitForTimeout(150);
await shot('02-home');
await page.click('#homeStart'); await page.waitForTimeout(350);
await shot('03-game');

// a free drag that makes さぷり
await setLine('さぷり');
await page.waitForTimeout(120);
await shot('04-sapuri-ready');
await page.click('#gConfirm');
await idle();
await page.waitForTimeout(200);
await shot('05-sapuri-cleared');

// time mode
await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('time'); });
await page.waitForTimeout(300);
await setLine('らーめん');
await page.waitForTimeout(100);
await shot('06-time');

// shiritori (PRO) with hearts
await page.evaluate(() => { window.__MR__.grantPro(); window.__MR__.setScreen('home'); window.__MR__.start('shiritori'); });
await page.waitForTimeout(300);
await shot('07-shiritori');
await page.evaluate(() => { window.__MR__.setLibre = 0; });

// turns over
await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
await page.waitForTimeout(250);
for (let i = 0; i < 15; i++) {
  await page.evaluate(() => window.__MR__.setBoard(new Array(36).fill('を')));
  await page.evaluate(() => window.__MR__.confirm());
  await page.waitForTimeout(80);
}
await shot('08-turns-over');

// book / rules
await page.evaluate(() => window.__MR__.setScreen('book'));
await page.waitForTimeout(250);
await shot('09-book');
await page.evaluate(() => window.__MR__.setScreen('rules'));
await page.waitForTimeout(200);
await shot('10-rules');
await page.evaluate(() => window.__MR__.setUiLang('en'));
await page.evaluate(() => window.__MR__.setScreen('rules'));
await page.waitForTimeout(200);
await shot('11-rules-en');
await page.evaluate(() => window.__MR__.setUiLang('ja'));

// xlarge text
await page.evaluate(() => { window.__MR__.setText('xlarge'); window.__MR__.setScreen('home'); window.__MR__.start('shiritori'); });
await page.waitForTimeout(300);
await shot('12-xlarge');
await page.evaluate(() => window.__MR__.setText('normal'));
console.log('done');
await browser.close(); server.close();
