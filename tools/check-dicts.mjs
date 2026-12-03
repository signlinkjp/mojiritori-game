// Checks the per-language word lists before data.js is built:
//   node tools/check-dicts.mjs            summary per language
//   node tools/check-dicts.mjs ko         one language, with what was dropped
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIR = path.join(ROOT, 'src', 'dicts');
const LANGS = ['ko', 'es', 'fr', 'de', 'it', 'pt'];
const MIN = 3, MAX = 6;
const CATS = new Set(['animal', 'food', 'plant', 'nature', 'person', 'action', 'feeling', 'place', 'thing', 'body', 'time', 'other']);

function readLines(lang) {
  const file = path.join(DIR, lang + '.txt');
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, 'utf8').split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

const only = process.argv[2];
const report = {};
for (const lang of LANGS) {
  if (only && only !== lang) continue;
  const lines = readLines(lang);
  if (!lines) { console.log(lang, 'MISSING FILE'); continue; }
  const kept = [], dropped = [], dupes = [], badCat = [], badGloss = [];
  const seen = new Set();
  for (const line of lines) {
    const [word, ja, en, cat] = line.split('|');
    if (!word || !ja || !en) { badGloss.push(line); continue; }
    if (!CATS.has(cat || '')) badCat.push(line);
    const chars = [...word];
    if (chars.length < MIN || chars.length > MAX) { dropped.push(word + '(' + chars.length + ')'); continue; }
    if (seen.has(word)) { dupes.push(word); continue; }
    seen.add(word);
    kept.push(word);
  }
  report[lang] = { kept: kept.length, dropped: dropped.length, dupes: dupes.length, badGloss: badGloss.length, badCat: badCat.length };
  console.log(`${lang}: kept ${kept.length} / lines ${lines.length} · too short/long ${dropped.length} · dupes ${dupes.length} · missing gloss ${badGloss.length} · bad cat ${badCat.length}`);
  if (only) {
    if (dropped.length) console.log('  dropped:', dropped.join(' '));
    if (dupes.length) console.log('  dupes:', dupes.join(' '));
    if (badGloss.length) console.log('  missing gloss:', badGloss.slice(0, 10).join(' / '));
    if (badCat.length) console.log('  bad category:', badCat.slice(0, 10).join(' / '));
  }
}
const total = Object.values(report).reduce((n, r) => n + r.kept, 0);
console.log('total words:', total);
