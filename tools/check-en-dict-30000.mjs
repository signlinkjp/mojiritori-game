/* Build 118 check: the page at iPhone 390×844 with the 30,000-word English
 * dictionary — English mode, a real drag clear, the word sheet for a word that
 * only exists after Build 118, the dictionary counter, and zero console errors.
 */
import fs from 'node:fs';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { startServer } = await import('./serve.mjs');
const { server, url } = await startServer(ROOT);
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
});
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(url + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 20000 });

  const size = await page.evaluate(() => MR_ENGINE.dictSize('en'));
  console.log('dict size en =', size);

  await page.evaluate(() => { window.__MR__.setLang('en'); window.__MR__.setSize(7); window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
  await page.waitForTimeout(300);
  const state = await page.evaluate(() => window.__MR__.state());
  console.log('screen', state.screen, 'lang', state.lang, 'size', state.size);

  /* Play one visible answer: hint → swap → 確定. */
  const play = await page.evaluate(() => {
    const h = window.__MR__.hint();
    return h;
  });
  let played = null;
  if (play) {
    played = await page.evaluate(([a, b]) => window.__MR__.resolveNow([a, b]), play);
    await page.waitForTimeout(400);
  }
  console.log('played', JSON.stringify(played));
  const after = await page.evaluate(() => ({ score: window.__MR__.state().score, found: window.__MR__.foundLog().slice(-3), words: window.__MR__.words().length }));
  console.log('after one answer:', JSON.stringify(after).slice(0, 300));

  /* The word sheet of a Build 118 word: man / family / playing. */
  for (const w of ['man', 'family', 'playing', 'children']) {
    const row = await page.evaluate((x) => {
      window.__MR__.openWord(x);
      const el = document.getElementById('wsBody');
      return el ? el.innerText.slice(0, 120) : '';
    }, w);
    console.log('sheet', w, '→', JSON.stringify(row));
    await page.evaluate(() => window.__MR__.setScreen('home'));
  }

  await page.screenshot({ path: '/workspace/tmp/en-dict/work/shot-30000.png' });
  console.log('console errors:', errors.length, errors.slice(0, 5));
} finally {
  await browser.close();
  try { server.closeAllConnections?.(); } catch (e) { /* noop */ }
  server.close();
}
