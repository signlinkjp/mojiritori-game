/* MojiRitori — chain-rate simulation (Build 114).
 *
 *   node tools/sim-chains.mjs [clears] [lang] [size]
 *
 * Plays the way a player does: take the hint, make that one swap, 確定, and
 * read what the board answered. For each clear it records
 *   - the chain length (how many falls in a row cleared something),
 *   - the number of words that clear found,
 * and reports how often a clear chained twice or more, plus the average words
 * and the chain-length distribution.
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

const CLEARS = Number(process.argv[2]) || 200;
const LANG = process.argv[3] || 'en';
const SIZE = Number(process.argv[4]) || 7;

let clears = 0, chain2 = 0, chain3 = 0, words = 0, maxChain = 0, misses = 0;
const dist = {};
let g = null;
for (let k = 0; k < CLEARS; k++) {
  /* A fresh game every 20 clears, the way a run goes. */
  if (!g || k % 20 === 0) g = E.create({ lang: LANG, mode: 'endless', size: SIZE });
  const h = g.hintInfo();
  if (!h) { g = E.create({ lang: LANG, mode: 'endless', size: SIZE }); continue; }
  g.move(h.a, h.b);
  const res = g.confirm();
  if (!res.chains) { misses++; continue; }
  clears++;
  words += res.steps.reduce((a, s) => a + s.words.length, 0);
  dist[res.chains] = (dist[res.chains] || 0) + 1;
  maxChain = Math.max(maxChain, res.chains);
  if (res.chains >= 2) chain2++;
  if (res.chains >= 3) chain3++;
}

const pct = (n) => ((n / Math.max(1, clears)) * 100).toFixed(1) + '%';
console.log(`${LANG} ${SIZE}×${SIZE} — ${clears} clears (${misses} misses)`);
console.log(`2+ chain: ${pct(chain2)}   3+ chain: ${pct(chain3)}   avg words/clear: ${(words / Math.max(1, clears)).toFixed(2)}   max chain: ${maxChain}`);
console.log('chain length distribution: ' + Object.keys(dist).sort((a, b) => a - b).map((c) => `${c}:${dist[c]}`).join('  '));
