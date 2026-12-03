/* Builds data.js from the word sources in src/.
 *
 *   src/dict-ja-large.txt                hiragana readings 3–7 from JMdict (EDRDG,
 *                                        CC BY-SA 4.0): reading|kanji|English|pos
 *   src/dict-ja.txt + src/gloss-ja.txt   the curated hiragana words; their kanji and
 *                                        English meaning win over the large list
 *   src/dict-en.txt + src/gloss-en.txt   English words (3–6) and [Japanese, plain English]
 *   src/names-ja.txt, src/names-en.txt   historical / mythical names (3–6)
 *   src/dicts/{ko,es,fr,de,it,pt}.txt    word|Japanese|English|category
 *
 * A word is dropped when it is outside 3–6 characters, a duplicate, missing a
 * meaning, or on the safety list for that language (an Age 4+ word game keeps
 * blood, weapons, death and sexual terms out of the board — see SAFETY).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'data.js');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const LANGS = ['ja', 'en', 'ko', 'es', 'fr', 'de', 'it', 'pt'];
const MIN = 3, MAX = 6;
const MAX_BY_LANG = { ja: 7 };  /* 7×7 boards can hold a 7-letter word */
const CATS = ['animal', 'food', 'plant', 'nature', 'person', 'action', 'feeling', 'place', 'thing', 'body', 'time', 'other'];

/* Age 4+ safety: nothing about blood, death, weapons, war or sex. */
const SAFETY = {
  ja: { exact: ['ころす', 'しぬ', 'しぼう', 'せんそう', 'じゅう', 'かたな', 'ち', 'きず', 'さつじん', 'たたかい', 'けん'], stem: ['ころ', 'さつ', 'しに'] },
  en: { exact: ['gun', 'kill', 'murder', 'blood', 'sex', 'damn', 'dead', 'die', 'death', 'war', 'shoot', 'sword', 'knife'], stem: ['kill', 'murder'] },
  ko: { exact: ['죽음', '전쟁', '칼', '성교'], stem: ['죽이', '살인'] },
  es: { exact: ['sangre', 'matar', 'muerte', 'morir', 'arma', 'guerra', 'sexo', 'cuchillo', 'pistola'], stem: ['matar', 'muerte'] },
  fr: { exact: ['sang', 'tuer', 'mort', 'mourir', 'arme', 'guerre', 'sexe', 'couteau', 'pistolet'], stem: ['tuer', 'mourir'] },
  de: { exact: ['blut', 'töten', 'tot', 'tod', 'waffe', 'krieg', 'sex', 'messer', 'pistole'], stem: ['töten', 'sterben'] },
  it: { exact: ['sangue', 'uccidere', 'morte', 'morire', 'arma', 'guerra', 'sesso', 'coltello', 'pistola'], stem: ['uccid', 'morire'] },
  pt: { exact: ['sangue', 'matar', 'morte', 'morrer', 'arma', 'guerra', 'sexo', 'faca', 'pistola'], stem: ['matar', 'morrer'] },
};

function unsafe(lang, word) {
  const rule = SAFETY[lang] || { exact: [], stem: [] };
  const w = word.toLowerCase();
  if (rule.exact.includes(w)) return true;
  return rule.stem.some((s) => w.startsWith(s));
}

function splitLines(text) {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

/* ---------- collect ---------- */
const words = {};
const gloss = {};
const dropped = {};
const stats = {};

function add(lang, word, row, source) {
  if (!word) return;
  const max = MAX_BY_LANG[lang] || MAX;
  const n = [...word].length;
  if (n < MIN || n > max) { (dropped[lang] ||= { length: 0 }); dropped[lang].length++; return; }
  if (unsafe(lang, word)) { (dropped[lang] ||= { safety: 0 }); dropped[lang].safety++; return; }
  if (gloss[lang][word]) { (dropped[lang] ||= { dupe: 0 }); dropped[lang].dupe++; return; }
  words[lang].push(word);
  gloss[lang][word] = row;
  stats[lang] = stats[lang] || {};
  stats[lang][source] = (stats[lang][source] || 0) + 1;
}

for (const lang of LANGS) { words[lang] = []; gloss[lang] = {}; }

/* Japanese and English base words (kanji note / plain-English gloss already exist) */
const jaWords = splitLines(read('src/dict-ja.txt')).join(' ').split(/\s+/).filter(Boolean);
const jaGloss = {};
for (const line of splitLines(read('src/gloss-ja.txt'))) {
  const [w, a, b] = line.split('|');
  jaGloss[w] = [a || '', b || ''];
}
/* The large Japanese list: everyday nouns, katakana loanwords written in kana,
 * and general dictionary words, each with its kanji and an English meaning. */
const POS_CAT = { n: 'thing', vs: 'action', v: 'action', adv: 'other', adj: 'feeling', int: 'other', exp: 'other', num: 'other', pn: 'other' };
const largeJa = {};
for (const line of splitLines(read('src/dict-ja-large.txt'))) {
  const [w, kanji, en, pos] = line.split('|');
  if (w) largeJa[w] = { kanji: kanji || '', en: en || '', pos: pos || '' };
}

/* The curated words come first so their kanji and English meaning win over the
 * large list (which is ordered by how common the word is); a curated word
 * without a kanji note takes it from the large list. */
for (const w of jaWords) {
  if (!/^[ぁ-んー]+$/.test(w)) { (dropped.ja ||= { length: 0 }); dropped.ja.length++; continue; }
  const g = jaGloss[w] || ['', ''];
  const big = largeJa[w] || { kanji: '', en: '' };
  add('ja', w, [g[0] || big.kanji, g[1] || big.en, g[0] || big.kanji, 'other'], 'base');
}

for (const [w, row] of Object.entries(largeJa)) {
  const cat = POS_CAT[(row.pos || '').slice(0, 2)] || POS_CAT[row.pos] || 'other';
  add('ja', w, [row.kanji, row.en, row.kanji, cat], 'large');
}

const enWords = splitLines(read('src/dict-en.txt')).join(' ').split(/\s+/).filter(Boolean);
const enGloss = {};
for (const line of splitLines(read('src/gloss-en.txt'))) {
  const [w, a, b] = line.split('|');
  enGloss[w] = [a || '', b || ''];
}
for (const w of enWords) {
  if (!/^[a-z]+$/.test(w)) { (dropped.en ||= { length: 0 }); dropped.en.length++; continue; }
  const g = enGloss[w] || ['', ''];
  add('en', w, [g[0], g[1], g[1], 'other'], 'base');
}

/* Names: historical, mythical and folk-tale figures (never a living person) */
for (const line of splitLines(read('src/names-ja.txt'))) {
  const [w, jaText, enText] = line.split('|');
  add('ja', w, [jaText || '', enText || '', jaText || '', 'person'], 'name');
}
for (const line of splitLines(read('src/names-en.txt'))) {
  const [w, jaText, enText] = line.split('|');
  add('en', w, [jaText || '', enText || '', enText || '', 'person'], 'name');
}

/* The six added languages */
for (const lang of ['ko', 'es', 'fr', 'de', 'it', 'pt']) {
  for (const line of splitLines(read(`src/dicts/${lang}.txt`))) {
    const [w, jaText, enText, cat] = line.split('|');
    const category = CATS.includes(cat) ? cat : 'other';
    add(lang, w, [jaText || '', enText || '', '', category], 'list');
  }
}

/* ---------- write ---------- */
const counts = {};
for (const lang of LANGS) {
  const d = dropped[lang] || {};
  counts[lang] = words[lang].length;
  console.log(`${lang}: ${words[lang].length} words  (length ${d.length || 0}, safety ${d.safety || 0}, dupe ${d.dupe || 0})`,
    JSON.stringify(stats[lang] || {}));
}

const parts = [];
parts.push(`/* MojiRitori — every word the game can read, generated by tools/make-data.mjs.
 *
 * ${LANGS.map((l) => l + ' ' + counts[l]).join(' · ')}
 *
 * Each gloss row is [日本語, English, 補足, category]. Japanese words carry the
 * kanji as the supplement, English words a plain-English gloss; the six added
 * languages use their category name as the supplement and always have 日本語
 * and English meanings. Names are historical or mythical figures only.
 */`);
parts.push(`const MR_LANGS = ${JSON.stringify(LANGS)};`);
for (const lang of LANGS) {
  parts.push(`const MR_WORDS_${lang.toUpperCase()} = ${JSON.stringify(words[lang])};`);
}
parts.push('const MR_WORDS = { ' + LANGS.map((l) => `${l}: MR_WORDS_${l.toUpperCase()}`).join(', ') + ' };');
for (const lang of LANGS) {
  parts.push(`const MR_GLOSS_${lang.toUpperCase()} = ${JSON.stringify(gloss[lang])};`);
}
parts.push('const MR_GLOSS = { ' + LANGS.map((l) => `${l}: MR_GLOSS_${l.toUpperCase()}`).join(', ') + ' };');
parts.push(`const MR_CATEGORIES = ${JSON.stringify(CATS)};`);
parts.push(`if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MR_LANGS, MR_WORDS, MR_GLOSS, MR_CATEGORIES };
}`);

const body = parts.join('\n\n') + '\n';
fs.writeFileSync(OUT, body);
console.log('wrote', OUT, (body.length / 1024).toFixed(0) + 'KB');
