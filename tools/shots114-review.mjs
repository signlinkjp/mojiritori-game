/* 1242×2688 capture (App Store IAP review screenshot size) of the PRO sheet.
 *   node tools/shots114-review.mjs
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
  viewport: { width: 414, height: 896 }, deviceScaleFactor: 3,
  locale: 'ja-JP', timezoneId: 'Asia/Tokyo', colorScheme: 'dark', hasTouch: true, isMobile: true,
});
const page = await ctx.newPage();
await page.goto(url + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
await page.click('#openStart');
await page.waitForTimeout(200);
await page.click('#homeProBtn');
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'b114-pro-1242x2688.png') });
const size = await page.evaluate(() => [window.innerWidth, window.innerHeight, devicePixelRatio]);
console.log('viewport', size);
await browser.close();
server.closeAllConnections?.();
server.close();
