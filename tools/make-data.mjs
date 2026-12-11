/* Builds data.js from the word sources in src/.
 *
 *   src/dict-ja-large.txt                hiragana readings 3–7 from JMdict (EDRDG,
 *                                        CC BY-SA 4.0): reading|kanji|English|pos
 *   src/dict-ja.txt + src/gloss-ja.txt   the curated hiragana words; their kanji and
 *                                        English meaning win over the large list
 *   src/dict-en.txt + src/gloss-en.txt   English words (3–6) and [Japanese, plain English]
 *   src/dict-en-extra.txt                English basics added in Build 114, one
 *                                        word|Japanese|plain English|category per line
 *   src/dict-en-large.txt                the everyday English dictionary built by
 *                                        tools/build-en-dict.py (17k words, frequency order)
 *   src/dict-en-large2.txt               Build 118: the same builder, wider band (30k total)
 *   src/names-ja.txt, src/names-en.txt   historical / mythical names (3–6)
 *   src/senses-ja.txt                    reading|kanji|English|pos|count|index,
 *                                        one line per meaning (up to 3 per word)
 *   src/categories-ja.txt                reading|index|category for every meaning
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
const MAX_BY_LANG = { ja: 7, en: 13 };  /* the English dictionary keeps 8–10 too */
const CATS = ['animal', 'food', 'plant', 'nature', 'person', 'action', 'feeling', 'place', 'thing', 'body', 'time', 'skill', 'other'];

/* Age 4+ safety: nothing about blood, death, weapons, war or sex. */
const SAFETY = {
  ja: { exact: ['ころす', 'しぬ', 'しぼう', 'せんそう', 'じゅう', 'かたな', 'ち', 'きず', 'さつじん', 'たたかい', 'けん'], stem: ['ころ', 'さつ', 'しに'] },
  en: { exact: ['gun', 'kill', 'murder', 'blood', 'sex', 'damn', 'dead', 'die', 'death', 'war', 'shoot', 'sword', 'knife', 'maim'], stem: ['kill', 'murder'] },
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

/* C11b: every word the full 40,025-word audit removed before Build 122.
 *
 * The user asked for all discriminatory words to go at once, not one report at
 * a time, so this list was built by reading every English headword with its
 * Japanese gloss and plain-English definition, checked against the published
 * slur lists (Wikipedia's list of ethnic slurs, religious slurs and
 * disability-related terms) and against a scan for explicit sexual, excretory
 * and swear-word senses.  A word is blocked when the sense the game ships is
 * itself the slur or the explicit term; a harmless word that merely has a slur
 * as a rare second sense (cracker, spade, chink, brownie, coon, baboon, apple)
 * stays.  src/dict-en-c11add.txt adds the same number of safe, everyday words
 * back, so English stays at exactly 40,025.  `dago` was the first of them
 * (Build 121) and stays blocked.
 *
 * audit/c11b/removed.tsv is the same list with the reason each word went.
 *
 *   ethnic and national slurs: dago, blackamoor, gook, gringo, gyp, gypsies, gypsy, hillbilly, kaffir, limey, mulatto, paleface, peckerwood, polack, redneck, shylock, wetback, wog, wop
 *   religious slurs: papist, popish
 *   disparaging terms for country or poor people: bumpkin, hayseed, hick, rube, yokel
 *   slurs about gender and sexual orientation: bitchy, courtesan, doxy, fag, fags, hussy, minx, sissy, slattern, sluttish, strumpet, trollop
 *   slurs about disability: cretin, cripple, crippled, harelip, hunchback, imbecile, imbecility, midget, moron, moronic, retarded, spastic
 *   explicit sexual words: bugger, buggery, copulate, douche, epididymis, erogenous, erotica, foreplay, foreskin, fornicator, fucker, genital, genitalia, genitals, masochism, masochist, mons, orgy, phallus, porno, prepuce, pubes, pubic, scatological, scrotum, smegma, sodomite, sodomy, striptease, testicle, testicles, testis, vulval, vulvar
 *   crude words for the body: arse, tit, titty
 *   words for excrement and body waste: bunghole, defecate, droppings, dung, faeces, fart, farts, fecal, feces, feculence, flatus, micturate, ordure, piddle, urinate, urine, weewee
 *   swear words and crude insults: crappy, dumbass, goddamn, horseshit, shitty, twat
 */
const BLOCKED = { en: new Set([
  'dago', 'blackamoor', 'gook', 'gringo', 'gyp', 'gypsies',
  'gypsy', 'hillbilly', 'kaffir', 'limey', 'mulatto', 'paleface',
  'peckerwood', 'polack', 'redneck', 'shylock', 'wetback', 'wog',
  'wop', 'papist', 'popish', 'bumpkin', 'hayseed', 'hick',
  'rube', 'yokel', 'bitchy', 'courtesan', 'doxy', 'fag',
  'fags', 'hussy', 'minx', 'sissy', 'slattern', 'sluttish',
  'strumpet', 'trollop', 'cretin', 'cripple', 'crippled', 'harelip',
  'hunchback', 'imbecile', 'imbecility', 'midget', 'moron', 'moronic',
  'retarded', 'spastic', 'bugger', 'buggery', 'copulate', 'douche',
  'epididymis', 'erogenous', 'erotica', 'foreplay', 'foreskin', 'fornicator',
  'fucker', 'genital', 'genitalia', 'genitals', 'masochism', 'masochist',
  'mons', 'orgy', 'phallus', 'porno', 'prepuce', 'pubes',
  'pubic', 'scatological', 'scrotum', 'smegma', 'sodomite', 'sodomy',
  'striptease', 'testicle', 'testicles', 'testis', 'vulval', 'vulvar',
  'arse', 'tit', 'titty', 'bunghole', 'defecate', 'droppings',
  'dung', 'faeces', 'fart', 'farts', 'fecal', 'feces',
  'feculence', 'flatus', 'micturate', 'ordure', 'piddle', 'urinate',
  'urine', 'weewee', 'crappy', 'dumbass', 'goddamn', 'horseshit',
  'shitty', 'twat',
]) };

function blocked(lang, word) {
  return Boolean(BLOCKED[lang] && BLOCKED[lang].has(word.toLowerCase()));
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
  if (blocked(lang, word)) { (dropped[lang] ||= { safety: 0 }); dropped[lang].safety++; return; }
  /* Object.hasOwn, not a plain lookup: `constructor` is a real English word
   * and must not be mistaken for an inherited property. */
  if (Object.hasOwn(gloss[lang], word)) { (dropped[lang] ||= { dupe: 0 }); dropped[lang].dupe++; return; }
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

/* Build 114: the everyday 3–4 letter words that let an English board chain.
 * Each line carries its own Japanese meaning, plain-English gloss and ぶんるい. */
for (const line of splitLines(read('src/dict-en-extra.txt'))) {
  const [w, jaText, enText, cat] = line.split('|');
  if (!w) continue;
  add('en', w, [jaText || '', enText || '', enText || '', CATS.includes(cat) ? cat : 'other'], 'extra');
}

/* The everyday English dictionary (Build 115): 3–10 letter words from
 * ejdict-hand + WordNet, each with its meaning and ぶんるい.  Rows are in
 * frequency order, which is what commonWords() uses to pick everyday hints. */
for (const line of splitLines(read('src/dict-en-large.txt'))) {
  const [w, jaText, enText, cat] = line.split('|');
  if (!w) continue;
  add('en', w, [jaText || '', enText || '', enText || '', CATS.includes(cat) ? cat : 'other'], 'large');
}

/* Build 118: the words that take the English dictionary from 17,588 to
 * 30,000 — the everyday words the old safety scan had thrown out, the rest of
 * the frequency band, WordNet headwords ejdict never listed, and the regular
 * forms (plurals, -ed, -ing) of words already in the game.  Rows keep the same
 * word|日本語|plain English|category shape and are read after the large list, so
 * the head of the dictionary — what a hint prefers — does not move. */
for (const line of splitLines(read('src/dict-en-large2.txt'))) {
  const [w, jaText, enText, cat] = line.split('|');
  if (!w) continue;
  add('en', w, [jaText || '', enText || '', enText || '', CATS.includes(cat) ? cat : 'other'], 'large2');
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

/* C10: explicitly reviewed C8 additions and corrections. Apply after names
 * to preserve the exact Build 118 ordering. Unreviewed audit candidates are
 * deliberately not loaded. */
for (const line of splitLines(read('src/dict-en-c10-reviewed.txt'))) {
  const [w, jaText, enText, cat] = line.split('|');
  if (!/^[a-z]{3,10}$/.test(w) || unsafe('en', w) || !jaText || !enText || !CATS.includes(cat)) {
    throw new Error('Invalid C10 reviewed entry: ' + w);
  }
  const row = [jaText, enText, enText, cat];
  if (Object.hasOwn(gloss.en, w)) gloss.en[w] = row;
  else add('en', w, row, 'c10-reviewed');
}

/* C10-D reviewed entries, append only; keep all existing word order. */
for (const line of splitLines(read('src/dict-en-c10d.txt'))) {
  const [w, jaText, enText, cat] = line.split('|');
  if (!/^[a-z]{3,10}$/.test(w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat)) throw new Error('Invalid C10D row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10d');
}

/* C10-E: append only explicitly reviewed rows from the bundled EJDict. */
for (const line of splitLines(read('src/dict-en-c10e.txt'))) {
  const [w, jaText, enText, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,10}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10E row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10e');
}

/* C10-F: append only explicitly reviewed rows from the bundled EJDict. */
for (const line of splitLines(read('src/dict-en-c10f.txt'))) {
  const [w, jaText, enText, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,10}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10F row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10f');
}

/* C10-K: reviewed additions, up to the 7x7 one-turn limit. */
for (const line of splitLines(read('src/dict-en-c10k.txt'))) {
  const [w, jaText, enText, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,13}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10K row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10k');
}

/* C10-L: reviewed additions, up to the 7x7 one-turn limit. */
for (const line of splitLines(read('src/dict-en-c10l.txt'))) {
  const [w, jaText, enText, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,13}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10L row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10l');
}

/* C10-N: the 87 entries the C10-M review staged (one line each, same shape),
 * then the 10,083-word C10-M EJDict queue read again and written by
 * tools/build-en-dict-c10n.py — every row there already passed the Age 4+
 * rule, has a natural Japanese meaning and a WordNet English gloss. */
for (const line of splitLines(read('src/dict-en-c10m.txt'))) {
  const [w, jaText, enText, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,13}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10M row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10m');
}
for (const line of splitLines(read('src/dict-en-c10n.txt'))) {
  const [w, jaText, enText, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,13}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10N row: ' + w);
  add('en', w, [jaText, enText, enText, cat], 'c10n');
}

/* C10-O: reviewed gloss corrections for already shipped words; no changes to membership or order. */
for (const line of splitLines(read('src/gloss-en-c10o.txt'))) {
  const [w, jaText, enText, ...extra] = line.split('|');
  if (!Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || extra.length) throw new Error('Invalid C10O gloss: ' + w);
  const row = gloss.en[w];
  gloss.en[w] = [jaText, enText, enText, row[3]];
}

/* C10-P: reviewed Japanese glosses, no membership change. */
for (const line of splitLines(read('src/gloss-en-c10p.txt'))) {
  const [w, jaText, enText, ...extra] = line.split('|');
  if (!Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(jaText || '') || !enText || extra.length) throw new Error('Invalid C10P gloss: ' + w);
  const row = gloss.en[w];
  gloss.en[w] = [jaText, enText, enText, row[3]];
}
/* C10-R reviewed translations, no membership change. */
for (const line of splitLines(read('src/gloss-en-c10r.txt'))) {
  const [w, ja, en, ...extra] = line.split('|');
  if (!Object.hasOwn(gloss.en,w) || !/[ぁ-んァ-ヶ一-龯]/.test(ja || '') || !en || extra.length) throw new Error('Invalid C10R gloss: '+w);
  gloss.en[w] = [ja,en,en,gloss.en[w][3]];
}
/* C10-S: source-reviewed additions and gloss updates. */
for (const line of splitLines(read('src/dict-en-c10s.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10S addition: '+w);
 add('en',w,[ja,en,en,cat],'c10s');
}
for (const line of splitLines(read('src/gloss-en-c10s.txt'))) {
 const [w,ja,en,...extra]=line.split('|');
 if(!Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||extra.length)throw new Error('Invalid C10S gloss: '+w);
 gloss.en[w]=[ja,en,en,gloss.en[w][3]];
}
/* C10-U: explicitly selected dual-source evidence. */
for (const line of splitLines(read('src/dict-en-c10u.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10U addition: '+w);
 add('en',w,[ja,en,en,cat],'c10u');
}
/* C10-V model-reviewed additions and gloss corrections. */
for (const line of splitLines(read('src/dict-en-c10v.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10V addition: '+w);
 add('en',w,[ja,en,en,cat],'c10v');
}
for (const line of splitLines(read('src/gloss-en-c10v.txt'))) {
 const [w,ja,en,...extra]=line.split('|');
 if(!Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||extra.length)throw new Error('Invalid C10V gloss: '+w);
 gloss.en[w]=[ja,en,en,gloss.en[w][3]];
}
/* C10-W: model-reviewed WordNet entries. */
for (const line of splitLines(read('src/dict-en-c10w.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10W addition: '+w);
 add('en',w,[ja,en,en,cat],'c10w');
}
/* C10-X: source-reviewed additions and gloss corrections. */
for (const line of splitLines(read('src/dict-en-c10x.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10X addition: '+w);
 add('en',w,[ja,en,en,cat],'c10x');
}
for (const line of splitLines(read('src/gloss-en-c10x.txt'))) {
 const [w,ja,en,...extra]=line.split('|');
 if(!Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||extra.length)throw new Error('Invalid C10X gloss: '+w);
 gloss.en[w]=[ja,en,en,gloss.en[w][3]];
}
/* C10-Y: selected model-reviewed additions and gloss corrections. */
for (const line of splitLines(read('src/dict-en-c10y.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10Y addition: '+w);
 add('en',w,[ja,en,en,cat],'c10y');
}
for (const line of splitLines(read('src/gloss-en-c10y.txt'))) {
 const [w,ja,en,...extra]=line.split('|');
 if(!Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||extra.length)throw new Error('Invalid C10Y gloss: '+w);
 gloss.en[w]=[ja,en,en,gloss.en[w][3]];
}
/* C10-Z: model-reviewed additions; staging rows are not loaded. */
for (const line of splitLines(read('src/dict-en-c10z.txt'))) {
 const [w,ja,en,cat,...extra]=line.split('|');
 if(!/^[a-z]{3,13}$/.test(w)||unsafe('en',w)||Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||!CATS.includes(cat)||extra.length)throw new Error('Invalid C10Z addition: '+w);
 add('en',w,[ja,en,en,cat],'c10z');
}
for (const line of splitLines(read('src/gloss-en-c10z.txt'))) {
 const [w,ja,en,...extra]=line.split('|');
 if(!Object.hasOwn(gloss.en,w)||!/[ぁ-んァ-ヶ一-龯]/.test(ja||'')||!en||extra.length)throw new Error('Invalid C10Z gloss: '+w);
 gloss.en[w]=[ja,en,en,gloss.en[w][3]];
}
/* C10-AA: the C10-Z priority queue, reviewed (45 dropped, 1,518 Japanese glosses
 * rewritten), and C10-AB: the reviewed replacements that carry the dictionary past
 * 40,000 words. Both are written by tools/build-c10aa.mjs. */
for (const file of ['src/dict-en-c10aa.txt', 'src/dict-en-c10ab.txt']) {
  for (const line of splitLines(read(file))) {
    const [w, ja, en, cat, ...extra] = line.split('|');
    if (!/^[a-z]{3,13}$/.test(w) || unsafe('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(ja || '') || !en || !CATS.includes(cat) || extra.length) throw new Error('Invalid C10AA/C10AB row: ' + w);
    add('en', w, [ja, en, en, cat], 'c10aa');
  }
}

/* C11: the single reviewed everyday word that replaces the dropped slur and
 * keeps the dictionary at 40,025. Appended at the end, so the head of the
 * dictionary (what a hint prefers) does not move. */
for (const line of splitLines(read('src/dict-en-c11add.txt'))) {
  const [w, ja, en, cat, ...extra] = line.split('|');
  if (!/^[a-z]{3,13}$/.test(w) || unsafe('en', w) || blocked('en', w) || Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(ja || '') || !en || !CATS.includes(cat) || extra.length) throw new Error('Invalid C11 addition: ' + w);
  add('en', w, [ja, en, en, cat], 'c11add');
}

/* C10-AA gloss repairs for words that shipped before Build 120: the EJDict
 * queue left granted parentheses and fragments in the Japanese gloss, and a few
 * derogatory words (気違い・白痴・でぶ) read badly. Only the gloss changes; no
 * membership or order change. */
for (const line of splitLines(read('src/gloss-en-c10aa.txt'))) {
  const [w, ja, en, ...extra] = line.split('|');
  if (!Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(ja || '') || !en || extra.length) throw new Error('Invalid C10AA gloss: ' + w);
  gloss.en[w] = [ja, en, en, gloss.en[w][3]];
}

/* C11: existing English entries only; editor-reviewed common senses.
 * C11b adds the last four rows: their plain-English gloss described only an
 * obscene or disparaging sense while the shipped Japanese gloss was the
 * harmless one.  The word stays; only its meaning is put right. */
const c11Gloss = {
  "point": [
    "先端・点・要点・指し示す",
    "a tip, dot, main idea, unit of score, or to indicate something"
  ],
  "sober": [
    "しらふの・冷静な・真面目な",
    "not intoxicated; serious, calm or restrained"
  ],
  "present": [
    "現在の・出席している・贈り物・提示する",
    "existing now or in attendance; a gift; to show or introduce"
  ],
  "match": [
    "試合・マッチ・一致する",
    "a contest, a fire-lighting stick, or something that corresponds"
  ],
  "well": [
    "よく・元気な・井戸",
    "in a good way; healthy; a shaft from which water is drawn"
  ],
  "right": [
    "右・正しい・権利",
    "the opposite of left; correct; an entitlement"
  ],
  "left": [
    "左・残された・去った",
    "the opposite of right; remaining; past tense of leave"
  ],
  "current": [
    "現在の・流れ・電流",
    "belonging to the present; a flow of water, air or electricity"
  ],
  "scale": [
    "尺度・規模・うろこ・はかり",
    "a measurement standard, magnitude, fish scale or weighing device"
  ],
  "charge": [
    "料金・請求する・充電する・突撃する",
    "a fee; to demand payment, supply electricity, or rush forward"
  ],
  "record": [
    "記録・記録する・録音する",
    "stored information; to preserve information or sound"
  ],
  "content": [
    "内容・中身・満足した",
    "what is contained; also satisfied or pleased"
  ],
  "subject": [
    "主題・科目・対象",
    "a topic, school discipline or person or thing under consideration"
  ],
  "object": [
    "物体・目的・反対する",
    "a thing, an aim, or to express opposition"
  ],
  "interest": [
    "興味・関心・利子",
    "curiosity or attention; money paid for borrowing or saving"
  ],
  "mean": [
    "意味する・平均・意地悪な",
    "to signify; an average; unkind"
  ],
  "fine": [
    "元気な・上質な・細かい・罰金",
    "well, of high quality, very small, or a monetary penalty"
  ],
  "light": [
    "光・明るい・軽い",
    "illumination; bright; not heavy"
  ],
  "bank": [
    "銀行・岸・土手",
    "a financial institution or the side of a river"
  ],
  "spring": [
    "春・ばね・泉・跳ぶ",
    "the season after winter, a coil, a water source, or to leap"
  ],
  "bat": [
    "コウモリ・バット",
    "a flying mammal or a club used in sports"
  ],
  "bear": [
    "クマ・耐える・負担する",
    "a large mammal; to endure or carry a burden"
  ],
  "lie": [
    "横になる・うそをつく・うそ",
    "to recline; to make a false statement; a falsehood"
  ],
  "lead": [
    "導く・先頭に立つ・鉛",
    "to guide or be first; also a heavy metallic element"
  ],
  "wind": [
    "風・巻く",
    "moving air; to turn or coil something"
  ],
  "tear": [
    "涙・破る",
    "a drop of liquid from the eye; to rip apart"
  ],
  "close": [
    "閉じる・近い・親しい",
    "to shut; near in distance or relationship"
  ],
  "date": [
    "日付・デート・ナツメヤシの実",
    "a calendar day, a social appointment or the fruit of a date palm"
  ],
  "watch": [
    "見る・見守る・腕時計",
    "to observe or guard; a small timepiece"
  ],
  "anklets": [
    "足首飾り・くるぶし丈の靴下",
    "ankle ornaments or short socks reaching the ankle"
  ],
  "whatnot": [
    "その他もろもろ・小物類",
    "other unspecified things; miscellaneous objects"
  ],
  "steganography": [
    "情報隠蔽技術（ステガノグラフィー）",
    "concealing a message within another medium to hide its existence"
  ],
  "candidature": [
    "立候補・候補者であること",
    "the state or act of being a candidate"
  ],
  "empowerment": [
    "権限の付与・自立支援",
    "giving someone authority or the ability to act independently"
  ],
  "peter": [
    "しだいに衰えてなくなる",
    "to become gradually smaller or weaker and then stop"
  ],
  "runt": [
    "一腹で一番小さい子",
    "the smallest animal in a litter"
  ],
  "shrimp": [
    "エビ",
    "a small sea animal with a shell and many legs"
  ],
  "peewee": [
    "小さなもの",
    "something very small"
  ],
  "lame": [
    "足の不自由な",
    "unable to walk properly because of an injury or illness"
  ]
};
for (const [w,[ja,en]] of Object.entries(c11Gloss)) {
  if (!Object.hasOwn(gloss.en,w) || !/[ぁ-んァ-ヶ一-龯]/.test(ja) || !en) throw new Error('Invalid C11 gloss: '+w);
  gloss.en[w] = [ja,en,en,gloss.en[w][3]];
}
/* C11 gloss repairs: rows whose pre-Build-121 Japanese gloss was cut in the
 * middle of a phrase (モーテル[motorとh, ラザーニャを肉・チーズ・). Word set
 * and order stay as they are; only the gloss of an already shipped word moves. */
for (const line of splitLines(read('src/gloss-en-c11fix.txt'))) {
  const [w, ja, ...extra] = line.split('|');
  if (!Object.hasOwn(gloss.en, w) || !/[ぁ-んァ-ヶ一-龯]/.test(ja || '') || /[:=|\[\]{}]/.test(ja) || extra.length) throw new Error('Invalid C11 fix gloss: ' + w);
  gloss.en[w] = [ja, gloss.en[w][1], gloss.en[w][2], gloss.en[w][3]];
}
/* The six added languages */
for (const lang of ['ko', 'es', 'fr', 'de', 'it', 'pt']) {
  for (const line of splitLines(read(`src/dicts/${lang}.txt`))) {
    const [w, jaText, enText, cat] = line.split('|');
    const category = CATS.includes(cat) ? cat : 'other';
    add(lang, w, [jaText || '', enText || '', '', category], 'list');
  }
}

/* ---------- Japanese senses and categories ----------
 * src/senses-ja.txt is one line per meaning (reading|kanji|english|pos|count|index),
 * src/categories-ja.txt gives each meaning its ぶんるい. Gaps fall back to the
 * single gloss that used to be the whole entry, so every word keeps a meaning. */
const SENSES = {};
{
  const catMap = new Map();
  for (const line of splitLines(read('src/categories-ja.txt'))) {
    const [w, i, c] = line.split('|');
    catMap.set(w + '|' + i, CATS.includes(c) ? c : 'other');
  }
  const raw = new Map();
  for (const line of splitLines(read('src/senses-ja.txt'))) {
    const p = line.split('|');
    const w = p[0], kanji = p[1], en = p[2], idx = Number(p[p.length - 1]);
    if (!raw.has(w)) raw.set(w, []);
    raw.get(w)[idx] = [kanji, en];
  }
  for (const w of words.ja) {
    const list = raw.get(w) || [];
    const current = gloss.ja[w];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s) continue;
      const cat = catMap.get(w + '|' + i) || (current ? current[3] : 'other');
      if (i === 0 && current && (!current[0] || !s[0] || current[0] === s[0])) {
        const kanji = current[0] || s[0];
        out.push([kanji, current[1] || s[1], kanji, cat]);
      } else {
        out.push([s[0], s[1], s[0], cat]);
      }
    }
    if (!out.length) out.push(current ? current.slice() : ['', '', '', 'other']);
    SENSES[w] = out;
    gloss.ja[w] = out[0];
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
parts.push(`/* English Puzzle — every word the game can read, generated by tools/make-data.mjs.
 *
 * ${LANGS.map((l) => l + ' ' + counts[l]).join(' · ')}
 *
 * MR_SENSES_JA holds every meaning of a Japanese word as [日本語, English, 補足,
 * category]; MR_GLOSS_JA is its first meaning (the value older code reads).
 * English words carry a plain-English gloss; the six added languages use their
 * category name as the supplement and always have 日本語 and English meanings.
 * Names are historical or mythical figures only.
 */`);
/* English is by far the biggest dictionary, so it is written as one packed
 * TSV string (word<TAB>日本語<TAB>English<TAB>category code) and unpacked into
 * the same objects at load.  That keeps data.js near 2 MB instead of nearly 4
 * and costs a few milliseconds once, which the tests measure. */
const CAT_CODE = { animal: 'a', food: 'f', plant: 'l', nature: 'n', person: 'r', action: 'c', feeling: 'e', place: 'p', thing: 't', body: 'b', time: 'i', skill: 's', other: 'o' };
const packEN = words.en.map((w) => {
  const r = gloss.en[w];
  return [w, r[0], r[1], CAT_CODE[r[3]] || 'o'].join('\t');
}).join('\n');

parts.push(`const MR_LANGS = ${JSON.stringify(LANGS)};`);
for (const lang of LANGS.filter((l) => l !== 'en')) {
  parts.push(`const MR_WORDS_${lang.toUpperCase()} = ${JSON.stringify(words[lang])};`);
}
parts.push(`const MR_EN_PACK = ${JSON.stringify(packEN)};`);
parts.push(`const MR_CAT_OF = ${JSON.stringify(Object.fromEntries(Object.entries(CAT_CODE).map(([k, v]) => [v, k])))};`);
parts.push(`const MR_GLOSS_EN = {};
for (const line of MR_EN_PACK.split('\\n')) {
  const p = line.split('\\t');
  MR_GLOSS_EN[p[0]] = [p[1], p[2], p[2], MR_CAT_OF[p[3]] || 'other'];
}
const MR_WORDS_EN = Object.keys(MR_GLOSS_EN);`);
parts.push('const MR_WORDS = { ' + LANGS.map((l) => `${l}: MR_WORDS_${l.toUpperCase()}`).join(', ') + ' };');
parts.push(`const MR_SENSES_JA = ${JSON.stringify(SENSES)};`);
parts.push('const MR_GLOSS_JA = Object.fromEntries(Object.entries(MR_SENSES_JA).map(([w, a]) => [w, a[0]]));');
for (const lang of LANGS.filter((l) => l !== 'ja' && l !== 'en')) {
  parts.push(`const MR_GLOSS_${lang.toUpperCase()} = ${JSON.stringify(gloss[lang])};`);
}
parts.push('const MR_GLOSS = { ' + LANGS.map((l) => `${l}: MR_GLOSS_${l.toUpperCase()}`).join(', ') + ' };');
parts.push('const MR_SENSES = { ' + LANGS.map((l) => `${l}: ${l === 'ja' ? 'MR_SENSES_JA' : 'null'}`).join(', ') + ' };');
parts.push(`const MR_CATEGORIES = ${JSON.stringify(CATS)};`);
parts.push(`if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MR_LANGS, MR_WORDS, MR_GLOSS, MR_SENSES, MR_CATEGORIES };
}`);

const body = parts.join('\n\n') + '\n';
fs.writeFileSync(OUT, body);
console.log('wrote', OUT, (body.length / 1024).toFixed(0) + 'KB');
