/* MojiRitori — board-size simulation for the "several answers, sometimes a
 * long one" design (Build 109).
 *
 *   node tools/sim-boards.mjs [boards]
 *
 * For the 6×6 and 7×7 boards it measures, with the real dictionary and engine:
 *   1. answers one free swap can make (all / 4+ letters / 6+ letters)
 *   2. how often a 6+ answer is available
 *   3. curved (L/N/V/W/Z) words a random move would finish by length, which is
 *      the number the 4-letter curve rule was chosen from
 *   4. the tap size of a tile on 390×844 at 標準 and 特大 text
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ console, Math, Set, Map, Array, Object, JSON, Number, String, Boolean, Infinity });
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
vm.runInContext('globalThis.__E = MR_ENGINE; globalThis.__W = MR_WORDS;', ctx);
const E = ctx.__E;

const BOARDS = Number(process.argv[2]) || 120;
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);

function stats(size, boards = BOARDS) {
  const all = [], four = [], six = [];
  let longBoards = 0, curvedOnFresh = 0, maxLen = 0;
  const lens = {};
  const scored = [];
  for (let k = 0; k < boards; k++) {
    const b = E.freshBoard('ja', false, size);
    const sols = E.solutionsIn(b, 'ja', false, size);
    all.push(sols.length);
    four.push(sols.filter((s) => s.len >= 4).length);
    const longs = sols.filter((s) => s.len >= 6);
    six.push(longs.length);
    if (longs.length) longBoards++;
    for (const s of sols) { lens[s.len] = (lens[s.len] || 0) + 1; maxLen = Math.max(maxLen, s.len); }
    curvedOnFresh += E.findWordsIn(b, 'ja', false, size).filter((m) => m.curve).length;
    /* random swaps: what a single move would finish */
    for (let m = 0; m < 8; m++) {
      const a = Math.floor(Math.random() * b.length);
      let c = Math.floor(Math.random() * b.length);
      const t = b[a]; b[a] = b[c]; b[c] = t;
      const ws = E.curvedWordsIn(b, 'ja', false, size, 3);
      for (const w of ws) scored.push(w.len);
    }
  }
  const curve3 = scored.filter((l) => l === 3).length;
  const curve4 = scored.filter((l) => l >= 4).length;
  return {
    size,
    boards,
    answers: { avg: avg(all), min: Math.min(...all), max: Math.max(...all) },
    answers4: { avg: avg(four), min: Math.min(...four), max: Math.max(...four) },
    boardsWith6: longBoards + '/' + boards,
    answers6Avg: avg(six),
    maxLen,
    lengths: lens,
    curvedOnFresh,
    perMove: { curve3: (curve3 / (boards * 8)).toFixed(2), curve4: (curve4 / (boards * 8)).toFixed(2) },
  };
}

async function tileSizes() {
  let pw;
  try { pw = await import(path.join(ROOT, 'node_modules/playwright/index.js')); } catch (e) { return null; }
  const { chromium } = pw.default || pw;
  const { startServer } = await import(path.join(ROOT, 'tools/serve.mjs'));
  const { server, url } = await startServer(ROOT);
  const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--mute-audio'],
    env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
  });
  const out = {};
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(url + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
    await page.click('#openStart');
    await page.waitForTimeout(120);
    for (const text of ['normal', 'xlarge']) {
      for (const size of [6, 7]) {
        const r = await page.evaluate(([t, n]) => {
          window.__MR__.grantPro();
          window.__MR__.setText(t);
          window.__MR__.setSize(n);
          window.__MR__.start('endless');
          const tile = document.querySelector('#board .tile').getBoundingClientRect();
          const board = document.getElementById('board').getBoundingClientRect();
          return { tileW: +tile.width.toFixed(1), tileH: +tile.height.toFixed(1), boardW: +board.width.toFixed(1) };
        }, [text, size]);
        out[text + '-' + size] = r;
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  return out;
}

const report = { six: stats(6), seven: stats(7), taps: await tileSizes() };
console.log(JSON.stringify(report, null, 2));
console.log('\n— summary —');
for (const key of ['six', 'seven']) {
  const r = report[key];
  console.log(`${r.size}×${r.size}: answers avg ${r.answers.avg} (min ${r.answers.min}), 4+ avg ${r.answers4.avg} (min ${r.answers4.min}), ` +
    `6+ on ${r.boardsWith6} boards, max length ${r.maxLen}, curved 3/move ${r.perMove.curve3}, curved 4+/move ${r.perMove.curve4}`);
}
if (report.taps) for (const k of Object.keys(report.taps)) console.log('tap', k, JSON.stringify(report.taps[k]));
