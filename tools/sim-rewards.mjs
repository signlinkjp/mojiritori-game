/* C11 reward-frequency check: how often a normal hint-driven clear earns an
 * item at chain 4/5/6/7, and whether every earned item survives the repair.
 *   node tools/sim-rewards.mjs [clears] [lang] [size]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const E = new Function(read('data.js') + '\n' + read('engine.js') + '\nreturn MR_ENGINE')();
const CLEARS = Number(process.argv[2]) || 400;
const LANG = process.argv[3] || 'en';
const SIZE = Number(process.argv[4]) || 7;
const dist = {}, byChain = {};
let clears = 0, misses = 0, earned = 0, lost = 0, maxChain = 0, bombs = 0;
let g = null;
for (let k = 0; k < CLEARS; k++) {
  if (!g || k % 20 === 0) g = E.create({ lang: LANG, mode: 'endless', size: SIZE });
  const h = g.hintInfo();
  if (!h) { g = E.create({ lang: LANG, mode: 'endless', size: SIZE }); continue; }
  g.move(h.a, h.b);
  const res = g.confirm();
  if (!res.chains) { misses++; continue; }
  clears++;
  dist[res.chains] = (dist[res.chains] || 0) + 1;
  maxChain = Math.max(maxChain, res.chains);
  for (const s of res.steps) if (s.itemWanted) { byChain[s.chain] = (byChain[s.chain] || 0) + 1; }
  /* every wanted reward is either on the board now (kept) or was refused for
   * lack of a free cell; nothing may be dropped by the repair. */
  const want = res.steps.filter((s) => s.itemWanted).length;
  const placed = res.bombs.length;
  earned += want; bombs += placed;
  for (const i of res.bombs) if (!E.isItem(g.board[i])) lost++;
}
console.log(JSON.stringify({ lang: LANG, size: SIZE, clears, misses, chainDist: dist, maxChain, rewardsWanted: earned, rewardsPlaced: bombs, rewardsLostToRepair: lost, byChain }, null, 0));
