/* Build 120 (C10-AA / C10-AB) verification.
 *
 * Checks the shipped dictionary against the reviewed source files:
 *   - 40,000+ English words, every one with a Japanese gloss and a plain-English one
 *   - the 2,171 C10-Z priority candidates are all shipped unless listed in
 *     audit/c10aa/exclude.txt, and every shipped candidate carries the reviewed
 *     Japanese gloss from audit/c10aa/fix-*.tsv
 *   - the C10-AB replacements are present
 *   - the other seven languages are untouched
 *   - no row is a duplicate, empty, or outside the 3–13 letter / Age 4+ rules
 *
 *   node tools/check-c10aa.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const E = new Function(read('data.js') + '\n' + read('engine.js') + '\nreturn MR_ENGINE')();
const D = new Function(read('data.js') + '\nreturn { MR_WORDS, MR_GLOSS };')();
const JP = /[ぁ-んァ-ヶ一-龯]/;
let bad = 0;
const ok = (name, cond, detail) => {
  if (!cond) bad++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  —  ' + detail : ''}`);
};

const words = E.allWords('en');
ok('English words 40,000+', words.length >= 40000, String(words.length));
ok('no duplicate English words', new Set(words).size === words.length, String(new Set(words).size));
let noJa = 0, noEn = 0, badForm = 0;
for (const w of words) {
  const r = E.glossRow('en', w);
  if (!r || !JP.test(r[0] || '')) noJa++;
  if (!r || !r[1]) noEn++;
  if (!/^[a-z]{3,13}$/.test(w)) badForm++;
}
ok('every word has a Japanese gloss', noJa === 0, String(noJa));
ok('every word has a plain-English gloss', noEn === 0, String(noEn));
ok('every word is 3–13 letters a–z', badForm === 0, String(badForm));

const shipped = new Set(words);
const dropped = new Set(read('audit/c10aa/exclude.txt').trim().split('\n').filter(Boolean));
/* Build 122 (C11b) took 109 slurs and explicit terms out of the whole
 * dictionary; a candidate that is blocked there is gone on purpose, so it is
 * not a missing candidate here. */
const blockedMatch = read('tools/make-data.mjs').match(/const BLOCKED = \{ en: new Set\(\[([\s\S]*?)\]\) \};/);
const blocked = new Set(blockedMatch ? [...blockedMatch[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]) : []);
const fixes = new Map();
for (const f of ['fix-r.tsv', 'fix-a.tsv', 'fix-v.tsv', 'fix-n.tsv']) {
  for (const line of read('audit/c10aa/' + f).trim().split('\n').filter(Boolean)) {
    const [w, ja] = line.split('\t');
    fixes.set(w, ja);
  }
}
const queue = read('audit/c10z/priority-review.tsv').trim().split('\n').slice(1).map((l) => l.split('\t'));
let missing = 0, wrongGloss = 0;
for (const r of queue) {
  const w = r[0];
  if (dropped.has(w) || blocked.has(w)) { if (shipped.has(w)) missing++; continue; }
  if (!shipped.has(w)) { missing++; continue; }
  const want = fixes.get(w) || r[1];
  if (E.glossRow('en', w)[0] !== want) wrongGloss++;
}
ok('every kept C10-Z candidate is shipped', missing === 0, String(missing));
ok('every shipped candidate uses its reviewed gloss', wrongGloss === 0, String(wrongGloss));
ok('dropped words stay out of the dictionary', [...dropped].every((w) => !shipped.has(w)), String(dropped.size));

const repl = read('audit/c10aa/repl.tsv').trim().split('\n').filter(Boolean).map((l) => l.split('|'));
ok('all C10-AB replacements are shipped', repl.every(([w]) => shipped.has(w)), String(repl.length));

const counts = Object.fromEntries(Object.entries(D.MR_WORDS).map(([k, v]) => [k, v.length]));
ok('Japanese words unchanged', counts.ja === 10134, String(counts.ja));
ok('한국어 unchanged', counts.ko === 406, String(counts.ko));
ok('Español unchanged', counts.es === 443, String(counts.es));
ok('Français unchanged', counts.fr === 421, String(counts.fr));
ok('Deutsch unchanged', counts.de === 425, String(counts.de));
ok('Italiano unchanged', counts.it === 405, String(counts.it));
ok('Português unchanged', counts.pt === 425, String(counts.pt));

const SAFETY = ['gun', 'kill', 'murder', 'blood', 'sex', 'damn', 'dead', 'die', 'death', 'war', 'shoot', 'sword', 'knife', 'maim'];
const unsafe = words.filter((w) => SAFETY.includes(w) || w.startsWith('kill') || w.startsWith('murder') || blocked.has(w));
ok('no Age 4+ blocked word', unsafe.length === 0, unsafe.join(','));

console.log(bad === 0 ? '\nAll checks passed.' : `\n${bad} check(s) failed.`);
process.exit(bad === 0 ? 0 : 1);
