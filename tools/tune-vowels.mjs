/* Sweep the English vowel boost (Build 116).
 *   node tools/tune-vowels.mjs [clears] [size] [values]
 * The value replaces EN_VOWEL_BOOST in engine.js for the run, so the same
 * measured play as tools/sim-chains.mjs can be compared across the sweep.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8');
const DATA = fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8');
const CLEARS = Number(process.argv[2]) || 600;
const SIZE = Number(process.argv[3]) || 7;
const VALUES = (process.argv[4] || '1,1.25,1.5,1.75').split(',').map(Number);
const LINE = 'const EN_VOWEL_BOOST = 1.5;';
if (!SRC.includes(LINE)) throw new Error('EN_VOWEL_BOOST line not found');

function measure(src, clears) {
  const ctx = vm.createContext({ console, Math, Set, Map, Array, Object, JSON, Number, String, Boolean, Infinity });
  vm.runInContext(DATA, ctx, { filename: 'data.js' });
  vm.runInContext(src, ctx, { filename: 'engine.js' });
  vm.runInContext('globalThis.__E = MR_ENGINE;', ctx);
  const E = ctx.__E;
  let n = 0, c2 = 0, c3 = 0, words = 0, maxChain = 0, g = null, vowels = 0, tiles = 0;
  for (let k = 0; k < clears; k++) {
    if (!g || k % 20 === 0) {
      g = E.create({ lang: 'en', mode: 'endless', size: SIZE });
      const b = g.board;
      for (const ch of b) { if (ch === E.BOMB) continue; tiles++; if ('aeiou'.indexOf(ch) >= 0) vowels++; }
    }
    const h = g.hintInfo();
    if (!h) { g = E.create({ lang: 'en', mode: 'endless', size: SIZE }); continue; }
    g.move(h.a, h.b);
    const r = g.confirm();
    if (!r.chains) continue;
    n++;
    words += r.steps.reduce((a, s) => a + s.words.length, 0);
    maxChain = Math.max(maxChain, r.chains);
    if (r.chains >= 2) c2++;
    if (r.chains >= 3) c3++;
  }
  return { rate: (c2 / n) * 100, rate3: (c3 / n) * 100, avg: words / n, max: maxChain, n, vowelPct: (vowels / tiles) * 100 };
}

for (const v of VALUES) {
  const src = SRC.replace(LINE, `const EN_VOWEL_BOOST = ${v};`);
  let rate = 0, rate3 = 0, avg = 0, max = 0, vp = 0;
  const rounds = 2;
  for (let i = 0; i < rounds; i++) {
    const r = measure(src, Math.ceil(CLEARS / rounds));
    rate += r.rate / rounds; rate3 += r.rate3 / rounds; avg += r.avg / rounds; vp += r.vowelPct / rounds;
    max = Math.max(max, r.max);
  }
  console.log(`boost ${v}: 2+ ${rate.toFixed(1)}%  3+ ${rate3.toFixed(1)}%  avg ${avg.toFixed(2)}  max ${max}  vowels on board ${vp.toFixed(1)}%`);
}
