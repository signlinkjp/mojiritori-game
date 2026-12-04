/* MojiRitori — board simulation for the "several answers at once" design
 * (Build 110 #2) and the reading-direction rule (Build 110 #1).
 *
 *   node tools/sim-boards.mjs [boards]
 *
 * With the real dictionary and the real engine it measures, for 6×6 and 7×7:
 *   1. the answers one free swap can make on a fresh board — every 4+ letter
 *      word, and the ones whose two tiles sit within 2 cells of each other
 *      ("near": the answers a player can see)
 *   2. the same numbers after each of three real clears (hint → move →
 *      確定), which is the state the player actually plays from
 *   3. how many distinct swap spots those words sit on (two words made by one
 *      swap are one place to move)
 *   4. curved (L/N/V/W/Z) words a random move would finish, by length
 *   5. the tap size of a tile on 390×844 at 標準 and 特大 text
 *
 * Answers are always read left→right / top→bottom; with 逆読み off nothing
 * is read right→left or bottom→top, which check 6 confirms over all boards.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ console, Math, Set, Map, Array, Object, JSON, Number, String, Boolean, Infinity });
for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
vm.runInContext('globalThis.__E = MR_ENGINE;', ctx);
const E = ctx.__E;

const BOARDS = Number(process.argv[2]) || 120;
const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : '-');
const min = (a) => (a.length ? Math.min(...a) : '-');
const max = (a) => (a.length ? Math.max(...a) : '-');
const sum = (o) => ({ min: min(o), avg: avg(o), max: max(o) });

function stats(size, boards = BOARDS, lang = 'ja') {
  const fresh = { all: [], four: [], fourNear: [], nearSpots: [], spots: [] };
  const after = { all: [], four: [], fourNear: [], nearSpots: [], spots: [] };
  const curved = [];
  let longBoards = 0, badReads = 0;
  const lens = {};
  for (let k = 0; k < boards; k++) {
    const g = E.create({ lang, mode: 'endless', size });
    const push = (into) => {
      const sols = E.solutionsIn(g.board, lang, false, size);
      const st = E.spotStats(g.board, lang, false, size);
      into.all.push(sols.length);
      into.four.push(st.words);
      into.fourNear.push(st.nearWords);
      into.nearSpots.push(st.nearSpots);
      into.spots.push(st.spots);
      return sols;
    };
    const sols = push(fresh);
    if (sols.some((x) => x.len >= 6)) longBoards++;
    for (const s of sols) lens[s.len] = (lens[s.len] || 0) + 1;
    /* Reading direction: a word never starts right→left or bottom→top. */
    for (const w of E.findWordsIn(g.board, lang, false, size)) {
      if (w.cells.length < 2) continue;
      const p0 = w.cells[0], p1 = w.cells[1];
      const dx = (p1 % size) - (p0 % size), dy = ((p1 / size) | 0) - ((p0 / size) | 0);
      if (!(dx === 1 || dy === 1)) badReads++;
    }
    /* Random swaps: what a single move would finish (the curve-length rule). */
    for (let m = 0; m < 8; m++) {
      const a = Math.floor(Math.random() * g.board.length);
      const c = Math.floor(Math.random() * g.board.length);
      const t = g.board[a]; g.board[a] = g.board[c]; g.board[c] = t;
      for (const w of E.curvedWordsIn(g.board, lang, false, size, 3)) curved.push(w.len);
      const t2 = g.board[a]; g.board[a] = g.board[c]; g.board[c] = t2;
    }
    /* Three real clears, exactly as the game plays them. */
    for (let s = 0; s < 3; s++) {
      const h = g.hintInfo();
      if (!h) break;
      g.move(h.a, h.b);
      g.confirm();
      push(after);
    }
  }
  const c3 = curved.filter((l) => l === 3).length;
  const c4 = curved.filter((l) => l >= 4).length;
  return {
    size, lang, boards,
    fresh: {
      answers: sum(fresh.all),
      words4: sum(fresh.four),
      words4Near: sum(fresh.fourNear),
      moveSpots: sum(fresh.spots),
      visibleSpots: sum(fresh.nearSpots),
    },
    afterClear: {
      answers: sum(after.all),
      words4: sum(after.four),
      words4Near: sum(after.fourNear),
      moveSpots: sum(after.spots),
      visibleSpots: sum(after.nearSpots),
    },
    boardsWith6: longBoards + '/' + boards,
    lengths: lens,
    badReads,
    perMove: { curve3: (c3 / (boards * 8)).toFixed(2), curve4: (c4 / (boards * 8)).toFixed(2) },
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
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', hasTouch: true, isMobile: true });
    const page = await c.newPage();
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

const report = { six: stats(6), seven: stats(7), sixEn: stats(6, Math.max(20, Math.round(BOARDS / 3)), 'en'), taps: await tileSizes() };
console.log(JSON.stringify(report, null, 2));
console.log('\n— summary —');
for (const key of ['six', 'seven', 'sixEn']) {
  const r = report[key];
  const f = r.fresh, a = r.afterClear;
  console.log(`${r.lang} ${r.size}×${r.size} (${r.boards} boards)`);
  console.log(`  fresh: 4+ words min ${f.words4.min} avg ${f.words4.avg} | visible (near) min ${f.words4Near.min} avg ${f.words4Near.avg} | move spots min ${f.moveSpots.min} avg ${f.moveSpots.avg} | visible spots min ${f.visibleSpots.min} avg ${f.visibleSpots.avg}`);
  console.log(`  after a clear: 4+ words min ${a.words4.min} avg ${a.words4.avg} | visible min ${a.words4Near.min} avg ${a.words4Near.avg} | visible spots min ${a.visibleSpots.min} avg ${a.visibleSpots.avg}`);
  console.log(`  6+ answer on ${r.boardsWith6} boards | wrong-direction reads: ${r.badReads} | curved 3/move ${r.perMove.curve3}, 4+/move ${r.perMove.curve4}`);
}
if (report.taps) for (const k of Object.keys(report.taps)) console.log('tap', k, JSON.stringify(report.taps[k]));
