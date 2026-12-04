/* Sweep the chain-assist parameters.
 *   node tools/tune-chains.mjs [clears] [lang] [size] [values] [mode]
 * mode: force (CHAIN_FORCE values) | prob (English per-letter chance)
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8');
const DATA = fs.readFileSync(path.join(ROOT, 'data.js'), 'utf8');
const CLEARS = Number(process.argv[2]) || 500;
const LANG = process.argv[3] || 'en';
const SIZE = Number(process.argv[4]) || 7;
const VALUES = (process.argv[5] || '0,0.34').split(',').map(Number);
const MODE = process.argv[6] || 'force';

function measure(src, clears) {
  const ctx = vm.createContext({ console, Math, Set, Map, Array, Object, JSON, Number, String, Boolean, Infinity });
  vm.runInContext(DATA, ctx, { filename: 'data.js' });
  vm.runInContext(src, ctx, { filename: 'engine.js' });
  vm.runInContext('globalThis.__E = MR_ENGINE;', ctx);
  const E = ctx.__E;
  let n = 0, c2 = 0, c3 = 0, words = 0, maxChain = 0, g = null;
  const dist = {};
  for (let k = 0; k < clears; k++) {
    if (!g || k % 20 === 0) g = E.create({ lang: LANG, mode: 'endless', size: SIZE });
    const h = g.hintInfo();
    if (!h) { g = E.create({ lang: LANG, mode: 'endless', size: SIZE }); continue; }
    g.move(h.a, h.b);
    const r = g.confirm();
    if (!r.chains) continue;
    n++;
    words += r.steps.reduce((a, s) => a + s.words.length, 0);
    maxChain = Math.max(maxChain, r.chains);
    dist[r.chains] = (dist[r.chains] || 0) + 1;
    if (r.chains >= 2) c2++;
    if (r.chains >= 3) c3++;
  }
  return { rate: (c2 / n) * 100, rate3: (c3 / n) * 100, avg: words / n, max: maxChain, dist, n };
}

const FORCE = 'const CHAIN_FORCE = 0.34;';
const PROB = "const prob = lang === 'en' ? 0.22 : 0.34;";
if (!SRC.includes(FORCE) || !SRC.includes(PROB)) throw new Error('tuning lines not found');

for (const v of VALUES) {
  const src = MODE === 'prob'
    ? SRC.replace(PROB, `const prob = lang === 'en' ? ${v} : 0.34;`).replace(FORCE, 'const CHAIN_FORCE = 0;')
    : SRC.replace(FORCE, `const CHAIN_FORCE = ${v};`);
  let rate = 0, rate3 = 0, avg = 0, max = 0;
  const dist = {};
  const rounds = 2;
  for (let i = 0; i < rounds; i++) {
    const r = measure(src, Math.ceil(CLEARS / rounds));
    rate += r.rate / rounds; rate3 += r.rate3 / rounds; avg += r.avg / rounds; max = Math.max(max, r.max);
    for (const k of Object.keys(r.dist)) dist[k] = (dist[k] || 0) + r.dist[k];
  }
  console.log(`${MODE} ${v}: 2+ ${rate.toFixed(1)}%  3+ ${rate3.toFixed(1)}%  avg ${avg.toFixed(2)}  max ${max}  ${JSON.stringify(dist)}`);
}
