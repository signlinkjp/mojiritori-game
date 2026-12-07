/* App Store screenshots — iPhone 6.1" 1206×2622 (402×874 @3) and iPad 13" 2064×2752 (1032×1376 @2).
 *   node tools/shots-store.mjs ja|en
 * Writes downloads/english-puzzle-store/<locale>/iphone/*.png and .../ipad/*.png
 */
import pw from 'playwright';
const { chromium } = pw.default || pw;
import { startServer } from './serve.mjs';
import fs from 'node:fs';
import path from 'node:path';

const LOCALE = (process.argv[2] || 'ja').toLowerCase() === 'en' ? 'en' : 'ja';
const UI = LOCALE;
const OUT = path.join(process.cwd(), '..', '..', 'downloads', 'english-puzzle-store', LOCALE);

/* Words that look good in the book: short, common, well glossed. */
const BOOK_WORDS = [
  'act', 'air', 'art', 'bag', 'bird', 'book', 'bread', 'cat', 'chair', 'cloud',
  'coffee', 'dance', 'dream', 'earth', 'fire', 'flower', 'food', 'friend', 'game', 'garden',
  'gold', 'hand', 'happy', 'heart', 'home', 'honey', 'horse', 'house', 'ice', 'island',
  'king', 'lake', 'leaf', 'light', 'moon', 'morning', 'music', 'night', 'ocean', 'paint',
  'paper', 'piano', 'river', 'road', 'rock', 'school', 'sea', 'silver', 'sky', 'snow',
  'song', 'spring', 'star', 'stone', 'summer', 'sun', 'table', 'tea', 'tiger', 'train',
  'tree', 'water', 'wind', 'winter', 'wood', 'world',
];
/* Curated rounds: one common word laid across the middle row of a 7×7 board of
 * letters that rarely make words, so every cleared word in the shot reads well. */
const ROUNDS = ['dream', 'star', 'cat', 'music', 'happy', 'light', 'orange'];

const { server, url } = await startServer(process.cwd());
const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
const browser = await chromium.launch({
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none', '--mute-audio'],
  env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
});
const errors = [];

const mkPage = async (w, h, dsf) => {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: dsf,
    locale: LOCALE === 'ja' ? 'ja-JP' : 'en-US', timezoneId: 'Asia/Tokyo',
    colorScheme: 'light', hasTouch: true, isMobile: true,
  });
  await ctx.addInitScript(({ ui, words }) => {
    try {
      const prev = JSON.parse(localStorage.getItem('mr.records.v1') || '{}') || {};
      const prevBook = (prev.book && Array.isArray(prev.book.en)) ? prev.book.en : [];
      const records = {
        best: Object.assign({ 'endless.en': 12400, 'time.en': 31500 }, prev.best || {}),
        history: [
          { s: 31500, w: 38, c: 4, m: 'time', l: 'en', t: Date.now() - 3600e3 },
          { s: 12400, w: 21, c: 3, m: 'endless', l: 'en', t: Date.now() - 7200e3 },
        ],
        book: { en: [...new Set([...words, ...prevBook])], ja: [] },
        senses: { en: {}, ja: {} },
      };
      localStorage.setItem('mr.records.v1', JSON.stringify(records));
      localStorage.setItem('mr.settings.v1', JSON.stringify({ uiLang: ui, playLang: 'en', mean: ui === 'en' ? 'en' : 'ja', sound: false, bgm: false, vibe: false }));
    } catch (e) {}
  }, { ui: UI, words: BOOK_WORDS });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await p.goto(url + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
  /* The book screen lists the dictionary in its own order; seed the first words
   * of that order (plus a few nice ones) so the shot is not mostly locked cells. */
  const seeded = await p.evaluate(() => {
    const all = (typeof MR_WORDS !== 'undefined' && MR_WORDS.en) ? MR_WORDS.en : [];
    const set = new Set([...all.slice(0, 120), 'dream', 'star', 'music', 'happy', 'light', 'orange', 'water', 'flower', 'planet', 'smile'].map((w) => String(w).toLowerCase()));
    const rec = JSON.parse(localStorage.getItem('mr.records.v1') || '{}');
    rec.book = rec.book || {};
    rec.book.en = [...set];
    localStorage.setItem('mr.records.v1', JSON.stringify(rec));
    return { dictionary: all.length, seeded: set.size };
  });
  console.log('book seed', JSON.stringify(seeded));
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
  await p.evaluate((ui) => window.__MR__.setUiLang(ui), UI);
  await p.waitForTimeout(450);
  return p;
};
const idle = (p) => p.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 25000 }).catch(() => {});
const shot = async (p, dir, name) => {
  fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  await p.evaluate(() => document.querySelectorAll('.toast.show').forEach((t) => t.classList.remove('show')));
  await p.waitForTimeout(150);
  const file = path.join(OUT, dir, name + '.png');
  await p.screenshot({ path: file });
  console.log('shot', path.relative(OUT, file));
  return file;
};

const FILL = ['b', 'x', 'z', 'j', 'q', 'v', 'k', 'w', 'y'];
const boardFor = (word, seed) => {
  const cells = [];
  for (let i = 0; i < 49; i++) cells.push(FILL[(i * 7 + seed) % FILL.length]);
  const row = 3;
  for (let i = 0; i < word.length; i++) cells[row * 7 + i] = word[i];
  return cells;
};
/* Clears the curated words through the engine's own resolve path. */
const playWords = async (p, n) => {
  await p.evaluate(() => window.__MR__.setManual(true));
  for (let i = 0; i < n; i++) {
    const word = ROUNDS[i % ROUNDS.length];
    await p.evaluate((b) => { window.__MR__.setBoard(b); window.__MR__.cancelAuto(); }, boardFor(word, i));
    await p.waitForTimeout(120);
    const res = await p.evaluate(() => window.__MR__.resolveNow(null));
    console.log('  clear', word, JSON.stringify(res && res.words));
    await idle(p);
    await p.waitForTimeout(900);
  }
};

/* Opens the meaning sheet of a found word whose English gloss is short enough to fit. */
const openNiceWord = async (p) => {
  const ok = await p.evaluate(() => {
    const chips = [...document.querySelectorAll('#foundStrip .chip[data-word]')];
    for (const chip of chips) {
      const w = chip.dataset.word;
      const info = window.__MR__.wordInfo(w);
      const en = (info && (info.en || (info.senses && info.senses[0] && info.senses[0].en))) || '';
      if (en && en.length <= 26 && info && info.ja) { chip.click(); return { w, info, en }; }
    }
    if (chips.length) { chips[chips.length - 1].click(); return { w: chips[chips.length - 1].dataset.word, fallback: true }; }
    return null;
  });
  await p.waitForTimeout(450);
  return ok;
};

const run = async (label, w, h, dsf, shots) => {
  const p = await mkPage(w, h, dsf);
  for (const s of shots) {
    if (s === 'home') {
      await p.evaluate(() => window.__MR__.setScreen('home'));
      await p.waitForTimeout(450);
    } else if (s === 'play') {
      await p.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
      await p.waitForTimeout(500);
      await playWords(p, 4);
      await p.waitForTimeout(350);
    } else if (s === 'time') {
      await p.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('time'); });
      await p.waitForTimeout(500);
      await playWords(p, 3);
    } else if (s === 'word') {
      await p.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
      await p.waitForTimeout(500);
      await playWords(p, 4);
      const picked = await openNiceWord(p);
      console.log('word sheet:', JSON.stringify(picked && { w: picked.w, en: (picked.en || '').slice(0, 40), ok: !picked.fallback }));
    } else if (s === 'book') {
      await p.evaluate(() => window.__MR__.setScreen('book'));
      await p.waitForTimeout(400);
      await p.evaluate(() => {
        const tabs = [...document.querySelectorAll('#bookTabs button')];
        const en = tabs.find((b) => /english/i.test(b.textContent));
        if (en) en.click();
      });
      await p.waitForTimeout(500);
    } else if (s === 'pro') {
      await p.evaluate(() => window.__MR__.setScreen('home'));
      await p.waitForTimeout(250);
      await p.click('#homeProBtn');
      await p.waitForTimeout(600);
    }
    await shot(p, label, (shots.indexOf(s) + 1).toString().padStart(2, '0') + '-' + s);
    if (s === 'word') {
      await p.evaluate(() => window.__MR__.closeSheet());
      await p.waitForTimeout(200);
    }
  }
  return p;
};

const iphone = await run('iphone', 402, 874, 3, ['play', 'word', 'book', 'home', 'pro']);
await iphone.close();
const ipad = await run('ipad', 1032, 1376, 2, ['play', 'book', 'home', 'pro']);
await ipad.close();

console.log('console errors:', errors.length, errors.slice(0, 5).join(' | '));
await browser.close();
server.closeAllConnections?.();
server.close();
