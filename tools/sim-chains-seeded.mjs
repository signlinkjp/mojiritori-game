/* English Puzzle — chain simulation with a fixed random seed, so two builds of
 * the dictionary can be compared on the same boards.
 *
 *   node tools/sim-chains-seeded.mjs [data.js] [clears] [seed] [lang] [size]
 *
 * Plays the way a player does — take the hint, make that one swap, 確定, read
 * what the board answered — and reports, per clear,
 *   - the number of words the clear found (平均消去数),
 *   - whether it chained twice or three times or more (2/3 連鎖率),
 *   - the longest chain seen, and
 *   - how often a hint was missing or a 確定 found nothing (ヒント欠落/失敗),
 * which must stay 0: a board with no word left is a dead board.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.resolve(process.argv[2] || path.join(ROOT, 'data.js'));
const CLEARS = Number(process.argv[3] || 500);
const SEED = Number(process.argv[4] || 20261211);
const LANG = process.argv[5] || 'en';
const SIZE = Number(process.argv[6] || 7);

/* A small deterministic generator: same seed, same boards, in any process. */
let state = SEED >>> 0;
const rand = () => {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 4294967296;
};
const M = Object.create(Math);
M.random = rand;

const ctx = vm.createContext({ console, Math: M, Set, Map, Array, Object, JSON, Number, String, Boolean, Infinity });
vm.runInContext(fs.readFileSync(DATA, 'utf8'), ctx, { filename: 'data.js' });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8'), ctx, { filename: 'engine.js' });
vm.runInContext('globalThis.__E = MR_ENGINE;', ctx);
const E = ctx.__E;

let clears = 0, chain2 = 0, chain3 = 0, words = 0, maxChain = 0, misses = 0, fails = 0;
let boards = 0;
const dist = {};
let g = null;
for (let k = 0; k < CLEARS; k++) {
  if (!g || k % 20 === 0) {
    g = E.create({ lang: LANG, mode: 'endless', size: SIZE });
    boards++;
  }
  const h = g.hintInfo();
  if (!h) { misses++; g = E.create({ lang: LANG, mode: 'endless', size: SIZE }); continue; }
  g.move(h.a, h.b);
  const res = g.confirm();
  if (!res.chains) { fails++; continue; }
  clears++;
  words += res.steps.reduce((a, s) => a + s.words.length, 0);
  dist[res.chains] = (dist[res.chains] || 0) + 1;
  maxChain = Math.max(maxChain, res.chains);
  if (res.chains >= 2) chain2++;
  if (res.chains >= 3) chain3++;
}
const pct = (n) => ((n / Math.max(1, clears)) * 100).toFixed(1) + '%';
console.log(JSON.stringify({
  data: path.basename(DATA), lang: LANG, size: SIZE, seed: SEED, clears, boards,
  chain2: pct(chain2), chain3: pct(chain3),
  avgWords: +(words / Math.max(1, clears)).toFixed(3),
  maxChain, misses, fails,
  dist,
}));
