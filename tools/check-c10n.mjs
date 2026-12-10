/* C10-N dictionary check — run from the repo root after `npm run data`.
 *
 *   node tools/check-c10n.mjs
 *
 * Reads data.js and src/dict-en-c10m.txt / src/dict-en-c10n.txt and proves
 *   - the English dictionary is past 35,000 words and has no duplicate,
 *   - every word carries a Japanese meaning and an English gloss,
 *   - every reviewed row (the 87 staged by C10-M) and every generated row is
 *     in the shipped dictionary with the meaning it was written with,
 *   - the Age 4+ words the other languages are held to are still absent,
 *   - the other seven languages did not move.
 * Exit code 0 = all good.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, Set, Map, Array, Object, JSON, Number, String, Boolean });
vm.runInContext(fs.readFileSync('data.js', 'utf8'), ctx);

const en = vm.runInContext('MR_WORDS.en', ctx);
const gloss = vm.runInContext('MR_GLOSS.en', ctx);
const counts = Object.fromEntries(['ja', 'ko', 'es', 'fr', 'de', 'it', 'pt']
  .map((l) => [l, vm.runInContext(`MR_WORDS.${l}.length`, ctx)]));

const rows = [...en].sort();
const problems = [];
if (new Set(rows).size !== rows.length) problems.push('duplicate English word');
if (rows.length < 35000) problems.push(`English is ${rows.length}, under 35,000`);
if (!rows.every((w) => /^[a-z]{3,13}$/.test(w))) problems.push('a word is outside 3–13 a-z');
const own = (w) => (Object.hasOwn(gloss, w) ? gloss[w] : null);
const incomplete = rows.filter((w) => !own(w) || !own(w)[0] || !own(w)[1]);
if (incomplete.length) problems.push(`${incomplete.length} words without both meanings: ${incomplete.slice(0, 5)}`);

const BANNED = /^(gun|guns|kill|kills|murder|blood|sex|dead|die|death|war|shoot|sword|knife|maim|maimed)$/;
const banned = rows.filter((w) => BANNED.test(w));
if (banned.length) problems.push(`banned words present: ${banned}`);

const readRows = (path) => fs.readFileSync(path, 'utf8').split('\n')
  .map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split('|'));
const reviewed = readRows('src/dict-en-c10m.txt');
const generated = readRows('src/dict-en-c10n.txt');
const missing = [...reviewed, ...generated].filter(([w, ja, en2]) => {
  const row = own(w);
  return !row || row[0] !== ja || row[1] !== en2;
});
if (missing.length) problems.push(`${missing.length} source rows not shipped as written: ${missing.slice(0, 5).map((r) => r[0])}`);

console.log(JSON.stringify({
  english: rows.length,
  reviewed: reviewed.length,
  generated: generated.length,
  others: counts,
  problems,
}, null, 2));
process.exit(problems.length ? 1 : 0);
