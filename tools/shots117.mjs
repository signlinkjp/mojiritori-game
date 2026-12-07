/* Build 117 review shots at 390×844 (iPhone 14).
 *   node tools/shots117.mjs
 * Writes downloads/mojiritori-b117-preview/ — the ‹ pause card, the
 * 6手つかいきり result card with its four routes, the score record sheet, the
 * home screen's つづきから, the resumed round, the English UI, TIME UP, and the
 * result card at 特大 text and on a 320×568 screen.
 */
import pw from 'playwright';
const { chromium } = pw.default || pw;
import { startServer } from './serve.mjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.cwd(), '..', '..', 'downloads', 'mojiritori-b117-preview');
fs.mkdirSync(OUT, { recursive: true });
const { server, url } = await startServer(process.cwd());
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
});
const errors = [];
const mkPage = async (w, h) => {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: 2,
    locale: 'ja-JP', timezoneId: 'Asia/Tokyo', colorScheme: 'light', hasTouch: true, isMobile: true,
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto(url + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
  await p.waitForTimeout(700);
  await p.click('#openStart');
  await p.waitForTimeout(200);
  return p;
};
const idle = (p) => p.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 20000 }).catch(() => {});
const shot = async (p, name) => {
  await p.evaluate(() => document.querySelectorAll('.toast.show').forEach((t) => t.classList.remove('show')));
  await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
};
/* Clears one word so the round has a score (manual 確定). */
const scoreOnce = async (p) => {
  await p.evaluate(() => window.__MR__.setManual(true));
  const h = await p.evaluate(() => window.__MR__.hint());
  await p.evaluate((pair) => window.__MR__.move(pair[0], pair[1]), h);
  await p.evaluate(() => window.__MR__.cancelAuto());
  await p.evaluate(() => window.__MR__.confirm());
  await idle(p);
};
/* Spends the whole hand with a twin swap (no word), then waits for the card. */
const spendHand = async (p) => {
  const twins = await p.evaluate(() => {
    const b = window.__MR__.board();
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (b[i] === b[j] && b[i] !== '💣') return [i, j];
    return null;
  });
  for (let k = 0; k < 6 && twins; k++) {
    await p.evaluate((pair) => { window.__MR__.cancelAuto(); window.__MR__.move(pair[0], pair[1]); }, twins);
    await p.waitForTimeout(60);
  }
  await p.waitForFunction(() => document.getElementById('resultBox').classList.contains('show'), null, { timeout: 20000 });
  await p.waitForTimeout(250);
};

/* ---------- 日本語 UI（390×844） ---------- */
const page = await mkPage(390, 844);
await page.evaluate(() => window.__MR__.setUiLang('ja'));
await page.waitForTimeout(150);
await shot(page, 'b117-0-home');

await page.click('#homeStart');
await page.waitForTimeout(400);
await scoreOnce(page);
await page.waitForTimeout(200);
const before = await page.evaluate(() => ({ score: window.__MR__.state().score, left: window.__MR__.state().movesLeft }));
await page.click('#gBack');
await page.waitForTimeout(350);
const paused = await page.evaluate(() => ({
  open: window.__MR__.pauseOpen(), score: window.__MR__.state().score,
  card: document.getElementById('pauseBox').querySelector('.result-card').getBoundingClientRect().toJSON(),
}));
await shot(page, 'b117-1-pause');
console.log('pause:', JSON.stringify({ before, paused }));

await page.click('#pauseResume');
await page.waitForTimeout(250);
const kept = await page.evaluate(() => ({ score: window.__MR__.state().score, left: window.__MR__.state().movesLeft, screen: window.__MR__.screen() }));
console.log('continue keeps:', JSON.stringify({ before, kept }));

/* ホームへ戻る → つづきから */
await page.click('#gBack');
await page.waitForTimeout(250);
await page.click('#pauseHome');
await page.waitForTimeout(400);
await shot(page, 'b117-4-home-resume');
await page.click('#homeResume');
await page.waitForTimeout(450);
const resumed = await page.evaluate(() => ({ score: window.__MR__.state().score, left: window.__MR__.state().movesLeft, screen: window.__MR__.screen() }));
console.log('resumed:', JSON.stringify({ before, resumed }));
await shot(page, 'b117-5-resumed');

/* 6手つかいきり → 結果カード（4導線） */
await spendHand(page);
const card = await page.evaluate(() => {
  const box = document.getElementById('resultBox');
  const c = box.querySelector('.result-card').getBoundingClientRect();
  const ids = ['resAgain', 'resRecord', 'resShare', 'resHome'];
  return {
    title: document.getElementById('resTitle').textContent.trim(),
    score: document.getElementById('resScore').textContent,
    detail: document.getElementById('resDetail').textContent,
    note: document.getElementById('resNote').hidden ? '' : document.getElementById('resNote').textContent,
    rect: { top: Math.round(c.top), bottom: Math.round(c.bottom), left: Math.round(c.left), right: Math.round(c.right) },
    vh: innerHeight, vw: innerWidth,
    buttons: ids.map((id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { id, label: document.getElementById(id).textContent.trim(), inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
    }),
    behind: { score: window.__MR__.state().score, left: window.__MR__.state().movesLeft, found: window.__MR__.foundShown() },
    best: window.__MR__.best('endless'),
    history: window.__MR__.history().length,
  };
});
console.log('moves card:', JSON.stringify(card));
await shot(page, 'b117-2-moves-out');

await page.click('#resRecord');
await page.waitForTimeout(300);
await shot(page, 'b117-3-record');
const rec = await page.evaluate(() => ({
  open: document.getElementById('recordSheet').classList.contains('show'),
  card: document.getElementById('recordSheet').querySelector('.sheet-card').getBoundingClientRect().toJSON(),
  rows: document.querySelectorAll('#recBody .rec-row').length,
}));
console.log('record:', JSON.stringify(rec));
await page.click('#recClose');
await page.waitForTimeout(150);

/* シェア（クリップボード） */
await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url }).catch(() => {});
const share = await page.evaluate(() => window.__MR__.shareText());
await page.click('#resShare');
await page.waitForTimeout(300);
const clip = await page.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return 'ERR:' + e.message; } });
console.log('share:', JSON.stringify({ share, clip, same: share === clip }));

/* つづけてプレイ → 前のスコアは残らない */
await page.click('#resAgain');
await page.waitForTimeout(400);
const next = await page.evaluate(() => ({ score: window.__MR__.state().score, left: window.__MR__.state().movesLeft, found: window.__MR__.foundShown(), result: window.__MR__.resultOpen() }));
console.log('next round:', JSON.stringify(next));
await shot(page, 'b117-6-next-round');

/* TIME UP も同じ4導線 */
await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('time'); });
await page.waitForTimeout(500);
await scoreOnce(page);
await page.waitForTimeout(200);
await page.evaluate(() => window.__MR__.end('time'));
await page.waitForTimeout(400);
const timeCard = await page.evaluate(() => ({
  title: document.getElementById('resTitle').textContent.trim(),
  buttons: ['resAgain', 'resRecord', 'resShare', 'resHome'].filter((id) => document.getElementById(id).getBoundingClientRect().width > 0).length,
}));
console.log('time card:', JSON.stringify(timeCard));
await shot(page, 'b117-10-timeup');

/* ---------- English UI ---------- */
await page.evaluate(() => { document.getElementById('resultBox').classList.remove('show'); window.__MR__.setUiLang('en'); window.__MR__.setLang('en'); window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
await page.waitForTimeout(400);
await scoreOnce(page);
await page.click('#gBack');
await page.waitForTimeout(350);
await shot(page, 'b117-7-pause-en');
const enPause = await page.evaluate(() => ({
  title: document.getElementById('pauseTitle').textContent.trim(),
  resume: document.getElementById('pauseResume').textContent.trim(),
  home: document.getElementById('pauseHome').textContent.trim(),
}));
console.log('en pause:', JSON.stringify(enPause));
await page.click('#pauseResume');
await page.waitForTimeout(200);
await spendHand(page);
await shot(page, 'b117-8-moves-out-en');
const enCard = await page.evaluate(() => ({
  title: document.getElementById('resTitle').textContent.trim(),
  labels: ['resAgain', 'resRecord', 'resShare', 'resHome'].map((id) => document.getElementById(id).textContent.trim()),
  detail: document.getElementById('resDetail').textContent,
  share: window.__MR__.shareText(),
}));
console.log('en card:', JSON.stringify(enCard));
await page.click('#resRecord');
await page.waitForTimeout(300);
await shot(page, 'b117-9-record-en');
const enRec = await page.evaluate(() => ({
  title: document.getElementById('recTitle').textContent.trim(),
  best: document.querySelector('#recBody .rec-best small').textContent,
  thisLabel: document.querySelector('#recBody .rec-this small').textContent.toLocaleString ? document.querySelector('#recBody .rec-this small').textContent : '',
}));
console.log('en record:', JSON.stringify(enRec));

/* ---------- 特大 text and 320×568 ---------- */
for (const [w, hgt, name] of [[390, 844, 'b117-11-xlarge'], [320, 568, 'b117-12-small']]) {
  const p2 = await mkPage(w, hgt);
  await p2.evaluate(() => { window.__MR__.setUiLang('ja'); if (innerWidth > 350) window.__MR__.setText('xlarge'); });
  await p2.waitForTimeout(250);
  await p2.click('#homeStart');
  await p2.waitForTimeout(400);
  await scoreOnce(p2);
  await spendHand(p2);
  await shot(p2, name);
  const fit = await p2.evaluate(() => {
    const c = document.getElementById('resultBox').querySelector('.result-card').getBoundingClientRect();
    const ids = ['resAgain', 'resRecord', 'resShare', 'resHome'];
    return {
      viewport: [innerWidth, innerHeight],
      card: { top: Math.round(c.top), bottom: Math.round(c.bottom), left: Math.round(c.left), right: Math.round(c.right) },
      inside: c.top >= 0 && c.bottom <= innerHeight && c.left >= 0 && c.right <= innerWidth,
      buttons: ids.map((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return { id, w: Math.round(r.width), h: Math.round(r.height), inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && getComputedStyle(document.getElementById(id)).visibility !== 'hidden' };
      }),
      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      resumedHidden: document.getElementById('homeResume').hidden,
    };
  });
  console.log(name + ':', JSON.stringify(fit));
  /* 特大で ひとやすみカードも見えるか */
  await p2.evaluate(() => { document.getElementById('resultBox').classList.remove('show'); window.__MR__.start('endless'); });
  await p2.waitForTimeout(300);
  await p2.click('#gBack');
  await p2.waitForTimeout(300);
  await shot(p2, name + '-pause');
  await p2.close();
}

console.log('console errors:', errors.length, errors.slice(0, 5).join(' | '));
console.log('shots in', OUT);
await browser.close();
server.closeAllConnections?.();
server.close();
