/* Every-gloss audit for the 40,025-word English dictionary (C11 integration).
 *
 *   node tools/check-gloss-c11.mjs
 *
 * Reads the shipped data.js and reports, over every English word:
 *   - the word count, the number of duplicate headwords, and the 3–13 letter rule
 *   - a Japanese gloss and a plain-English gloss on every row
 *   - a Japanese gloss that is actually Japanese (kana/kanji), not Latin left over
 *   - balanced （） () 「」 ［］ and no granted bracket left open
 *   - no merged/split garbage: no '|', no double '・', no leading or trailing '・'
 *   - no straight "translation" of the headword itself (the gloss is not the
 *     headword repeated in Latin letters)
 * It exits non-zero only on a real defect; counts that are a quality signal
 * (how many rows still carry a parenthetical note) are printed as REPORT lines.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const E = new Function(read('data.js') + '\n' + read('engine.js') + '\nreturn MR_ENGINE')();
const JP = /[ぁ-んァ-ヶ一-龯]/;
const LATIN = /[A-Za-z]/;
let bad = 0;
const fail = (name, n, detail) => { if (n) { bad++; console.log(`FAIL  ${name}  —  ${n}` + (detail ? '  ' + detail : '')); } else console.log(`PASS  ${name}`); };
const report = (name, n, detail) => console.log(`REPORT ${name}  —  ${n}` + (detail ? '  ' + detail : ''));

const words = E.allWords('en');
report('English words', words.length);
fail('duplicate headwords', words.length - new Set(words).size);
fail('headword outside 3–13 a–z', words.filter((w) => !/^[a-z]{3,13}$/.test(w)).length, words.filter((w) => !/^[a-z]{3,13}$/.test(w)).slice(0, 5).join(','));

const empty = [], noJa = [], noEn = [], latinOnly = [], sameAsHead = [];
const paren = [], openBracket = [], sep = [], dotDot = [], leadDot = [];
const kanaOnlyParticle = [];
for (const w of words) {
  const r = E.glossRow('en', w);
  if (!r) { empty.push(w); continue; }
  const ja = String(r[0] || '').trim();
  const en = String(r[1] || '').trim();
  if (!ja) noJa.push(w);
  if (!en) noEn.push(w);
  if (ja && !JP.test(ja)) latinOnly.push(w + '=' + ja);
  if (ja && ja.toLowerCase() === w) sameAsHead.push(w);
  const pairs = [['（', '）'], ['(', ')'], ['「', '」'], ['［', '］'], ['【', '】']];
  for (const [a, b] of pairs) {
    const na = ja.split(a).length - 1, nb = ja.split(b).length - 1;
    if (na !== nb) openBracket.push(w + '=' + ja);
  }
  if (/[（(]/.test(ja)) paren.push(w);
  if (ja.includes('|')) sep.push(w);
  if (ja.includes('・・')) dotDot.push(w);
  if (/^[・、,]/.test(ja) || /[・、,]$/.test(ja)) leadDot.push(w);
  if (JP.test(ja) && !/[ぁ-んァ-ヶ一-龯]/.test(ja.replace(/[のをにはがでとやへも]/g, ''))) kanaOnlyParticle.push(w + '=' + ja);
}
fail('rows with no gloss row', empty.length, empty.slice(0, 8).join(','));
fail('Japanese gloss missing', noJa.length, noJa.slice(0, 8).join(','));
fail('plain-English gloss missing', noEn.length, noEn.slice(0, 8).join(','));
fail('Japanese gloss with no Japanese (Latin left over)', latinOnly.length, latinOnly.slice(0, 8).join(' '));
fail('Japanese gloss just repeats the headword', sameAsHead.length, sameAsHead.slice(0, 8).join(','));
fail('unbalanced brackets in the Japanese gloss', openBracket.length, openBracket.slice(0, 8).join(' '));
fail("gloss carrying a '|' separator", sep.length, sep.slice(0, 8).join(','));
fail('gloss with a doubled ・', dotDot.length, dotDot.slice(0, 8).join(','));
fail('gloss starting or ending with punctuation', leadDot.length, leadDot.slice(0, 8).join(','));
report('gloss with a parenthetical note', paren.length, paren.slice(0, 10).join(','));
report('gloss that is only particles / a fragment', kanaOnlyParticle.length, kanaOnlyParticle.slice(0, 10).join(' '));

/* Every word must be usable by the game itself: a sense, a category, and a
 * gloss the in-game meaning panel shows. */
const g = E.create({ lang: 'en', size: 7, mean: 'ja', mode: 'endless' });
const noSense = [], noGlossOf = [];
for (const w of words) {
  if (!E.sensesOf('en', w).length) noSense.push(w);
  if (g.glossOf(w) !== E.glossRow('en', w)[0]) noGlossOf.push(w);
}
fail('word with no sense', noSense.length, noSense.slice(0, 8).join(','));
fail('word the board cannot gloss', noGlossOf.length, noGlossOf.slice(0, 8).join(','));

/* The two reviewed sets must both be in the shipped data. */
const fixes = new Map();
for (const f of ['fix-r.tsv', 'fix-a.tsv', 'fix-v.tsv', 'fix-n.tsv']) {
  for (const line of read('audit/c10aa/' + f).trim().split('\n').filter(Boolean)) {
    const [w, ja] = line.split('\t');
    fixes.set(w, ja);
  }
}
const dropped = new Set(read('audit/c10aa/exclude.txt').trim().split('\n').filter(Boolean));
let fixOk = 0, fixMissing = [], fixRemoved = 0;
for (const [w, ja] of fixes) {
  if (dropped.has(w)) continue;
  /* a row whose word the C11b audit removed has no gloss to check any more */
  const row = E.glossRow('en', w);
  if (!row) { fixRemoved++; continue; }
  if (row[0] === ja) fixOk++; else fixMissing.push(w);
}
fail('C10-AA reviewed glosses not in data.js', fixMissing.length, fixMissing.slice(0, 8).join(','));
report('C10-AA reviewed glosses applied', fixOk + ' / ' + (fixes.size - [...dropped].filter((w) => fixes.has(w)).length - fixRemoved), fixRemoved ? fixRemoved + ' rows went with the C11b removals' : '');

const c11 = JSON.parse(read('tools/make-data.mjs').match(/const c11Gloss = (\{[\s\S]*?\});\nfor \(const \[w,\[ja,en\]\]/)[1]);
let c11Ok = 0, c11Missing = [];
for (const [w, [ja]] of Object.entries(c11)) {
  if (E.glossRow('en', w)[0] === ja) c11Ok++; else c11Missing.push(w);
}
fail('C11 reviewed glosses not in data.js', c11Missing.length, c11Missing.join(','));
report('C11 reviewed glosses applied', c11Ok + ' / ' + Object.keys(c11).length);

const fixRows = read('src/gloss-en-c11fix.txt').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
let brokeOk = 0;
const brokeMissing = [];
for (const line of fixRows) {
  const [w, ja] = line.split('|');
  if (E.glossRow('en', w)[0] === ja) brokeOk++; else brokeMissing.push(w);
}
fail('C11 broken-gloss repairs not in data.js', brokeMissing.length, brokeMissing.slice(0, 8).join(','));
report('C11 broken-gloss repairs applied', brokeOk + ' / ' + fixRows.length);

/* C11 finishing pass: the ethnic slur is gone, its one replacement is in, and
 * no row is left with a 12-character gloss cut mid-phrase.  A 12-character row
 * that still ends on a particle is the shape the ejdict cut left behind; the
 * only rows allowed to keep it are ones whose whole sense ends that way
 * (…こと), listed below. */
const enSet = new Set(words);
fail('ethnic slur dago still shipped', enSet.has('dago') ? 1 : 0);
fail('C11 replacement word is missing', enSet.has('bento') ? 0 : 1);
fail('English dictionary is not 40,025 words', words.length === 40025 ? 0 : 1, String(words.length));

/* C11b: the whole 40,025-word audit.  Every word it took out must really be
 * gone, every one of them must be named in the builder's BLOCKED.en (so a
 * later rebuild cannot quietly bring it back), and the same number of safe
 * everyday words must be in its place.  audit/c11b/removed.tsv is the record of
 * what went and why; src/dict-en-c11add.txt holds the additions. */
const removedWords = read('audit/c11b/removed.tsv').trim().split('\n').filter(Boolean).map((l) => l.split('\t')[0]);
const stillShipped = removedWords.filter((w) => enSet.has(w));
fail('C11b removed word still shipped', stillShipped.length, stillShipped.slice(0, 12).join(','));
const blockedMatch = read('tools/make-data.mjs').match(/const BLOCKED = \{ en: new Set\(\[([\s\S]*?)\]\) \};/);
const blockedEn = blockedMatch ? [...blockedMatch[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]) : [];
fail('BLOCKED.en is not readable in tools/make-data.mjs', blockedEn.length ? 0 : 1);
const notBlocked = removedWords.filter((w) => !blockedEn.includes(w));
fail('removed word missing from BLOCKED.en', notBlocked.length, notBlocked.slice(0, 12).join(','));
const blockedShipped = blockedEn.filter((w) => enSet.has(w));
fail('word on BLOCKED.en still shipped', blockedShipped.length, blockedShipped.slice(0, 12).join(','));
const additions = read('src/dict-en-c11add.txt').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const addedWords = additions.map((l) => l.split('|')[0]);
const missingAdded = addedWords.filter((w) => !enSet.has(w));
fail('C11b replacement word missing', missingAdded.length, missingAdded.slice(0, 12).join(','));
const c11bAdded = addedWords.filter((w) => w !== 'bento');
fail('C11b removed and added counts differ', c11bAdded.length === removedWords.length ? 0 : 1, `${removedWords.length} removed / ${c11bAdded.length} added`);
report('C11b audit', `${removedWords.length} removed, ${c11bAdded.length} added, ${blockedEn.length} blocked`);
const COMPLETE_SHORT = new Set(['paraphrase', 'apotheosis', 'verbiage', 'slating', 'visualization', 'omnipresence', 'intangibility', 'hairsplitting', 'candidature']);
const candidates = read('audit/c11/short-gloss-candidates.tsv').trim().split('\n').slice(1).map((l) => l.split('\t')[0]);
const repaired = new Set(fixRows.map((l) => l.split('|')[0]));
const unrepaired = candidates.filter((w) => w !== 'dago' && !repaired.has(w) && !COMPLETE_SHORT.has(w));
fail('short-gloss candidates neither repaired nor confirmed complete', unrepaired.length, unrepaired.join(','));
const dangling = words.filter((w) => {
  const ja = E.glossRow('en', w)[0];
  return [...ja].length === 12 && /(の|を|が|に|で|と|へ|や|も|から|より|ため)$/.test(ja) && !COMPLETE_SHORT.has(w);
});
fail('12-character gloss still cut mid-phrase', dangling.length, dangling.slice(0, 8).join(','));
report('short-gloss candidates repaired', (candidates.length - unrepaired.length - 1) + ' / ' + (candidates.length - 1), 'dago dropped instead');

/* The other seven languages are untouched by C10-AA / C11. */
const sizes = {};
for (const l of ['ja', 'ko', 'es', 'fr', 'de', 'it', 'pt']) sizes[l] = E.dictSize(l);
report('other languages', JSON.stringify(sizes), 'total ' + Object.values(sizes).reduce((a, b) => a + b, 0));
const total = words.length + Object.values(sizes).reduce((a, b) => a + b, 0);
report('all eight languages together', total);

console.log(bad ? `\n${bad} problem(s)` : '\nNo gloss problems.');
process.exit(bad ? 1 : 0);
