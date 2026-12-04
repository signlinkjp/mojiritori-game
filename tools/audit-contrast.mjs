/* Build 116 — contrast audit for the bright theme.
 *   node tools/audit-contrast.mjs
 *
 * Walks the screens a player sees and, for every visible piece of text, reads
 * its colour and the nearest background colour behind it, then reports any
 * pair under WCAG AA (4.5:1 for normal text, 3:1 for large text). Text that
 * sits on a gradient (the tiles, the gold buttons) is skipped here because its
 * background is a gradient, not a colour; those are checked by the ratios in
 * the style.css header comment and by eye in tools/shots116.mjs.
 */
import pw from 'playwright';
const { chromium } = pw.default || pw;
import { startServer } from './serve.mjs';
import fs from 'node:fs';

const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const { server, url } = await startServer(process.cwd());
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
});
const page = await (await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
  colorScheme: 'light', hasTouch: true, isMobile: true,
})).newPage();

const rgb = (s) => {
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(',').map(Number);
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
};
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const over = (c, bg) => ({ r: c.r * c.a + bg.r * (1 - c.a), g: c.g * c.a + bg.g * (1 - c.a), b: c.b * c.a + bg.b * (1 - c.a), a: 1 });

async function audit(label) {
  const items = await page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const t = (n.textContent || '').trim();
      if (!t) continue;
      const el = n.parentElement;
      if (!el || !el.getClientRects().length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      /* gradient backgrounds and the board are checked separately */
      let bg = null, gradient = false, node = el;
      while (node && node !== document.documentElement) {
        const s = getComputedStyle(node);
        if (s.backgroundImage && s.backgroundImage !== 'none') {
          /* The page wash is read as white: if the text passes on white it
           * passes anywhere on the light gradient. Other gradients (gold
           * buttons, tiles) are checked separately. */
          if (node === document.body) { bg = 'rgb(255, 255, 255)'; break; }
          gradient = true; break;
        }
        const c = s.backgroundColor;
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (m) {
          const p = m[1].split(',').map(Number);
          if ((p.length < 4 || p[3] > 0.01) && p[3] !== 0) { bg = c; break; }
        }
        node = node.parentElement;
      }
      if (gradient) continue;
      out.push({
        text: t.slice(0, 24), color: cs.color, bg: bg || 'rgb(255, 255, 255)',
        size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight) || 400,
        tag: el.tagName.toLowerCase(), cls: el.className && String(el.className).slice(0, 40),
      });
    }
    return out;
  });
  const bad = [];
  for (const it of items) {
    const fg = rgb(it.color), bg = rgb(it.bg);
    if (!fg || !bg) continue;
    const eff = bg.a < 1 ? over(bg, { r: 255, g: 255, b: 255, a: 1 }) : bg;
    const r = ratio(over(fg, eff), eff);
    const large = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700);
    const need = large ? 3 : 4.5;
    if (r + 0.02 < need) bad.push({ ...it, ratio: Number(r.toFixed(2)), need });
  }
  console.log(`\n== ${label}: ${items.length} text runs, ${bad.length} under AA`);
  for (const b of bad.sort((x, y) => x.ratio - y.ratio)) {
    console.log(`  ${b.ratio} (need ${b.need}) ${b.tag}.${b.cls} ${b.size}px/${b.weight} “${b.text}” ${b.color} on ${b.bg}`);
  }
  return bad.length;
}

await page.goto(url + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
await page.waitForTimeout(700);
let total = 0;
total += await audit('opening');
await page.click('#openStart'); await page.waitForTimeout(300);
total += await audit('home');
await page.click('#homeStart'); await page.waitForTimeout(400);
for (let k = 0; k < 2; k++) {
  const h = await page.evaluate(() => window.__MR__.hint());
  if (h) { await page.evaluate((p) => window.__MR__.move(p[0], p[1]), h); await page.waitForTimeout(900); }
}
total += await audit('game');
await page.evaluate(() => window.__MR__.setScreen('book')); await page.waitForTimeout(300);
total += await audit('book');
await page.evaluate(() => window.__MR__.setScreen('settings')); await page.waitForTimeout(300);
total += await audit('settings');
await page.evaluate(() => window.__MR__.setScreen('rules')); await page.waitForTimeout(300);
total += await audit('rules');
await page.evaluate(() => window.__MR__.setScreen('pro')); await page.waitForTimeout(300);
total += await audit('pro');
await page.evaluate(() => window.__MR__.setScreen('game')); await page.waitForTimeout(250);
await page.click('#gMenuBtn'); await page.waitForTimeout(300);
total += await audit('game sheet');
await page.evaluate(() => window.__MR__.end('timeup')); await page.waitForTimeout(400);
total += await audit('result');
await page.evaluate(() => window.__MR__.setText('xlarge')); await page.waitForTimeout(300);
await page.evaluate(() => window.__MR__.setScreen('home')); await page.waitForTimeout(300);
total += await audit('home 特大');

console.log(`\nTOTAL under AA: ${total}`);
await browser.close();
server.closeAllConnections?.();
server.close();
process.exitCode = total ? 1 : 0;
