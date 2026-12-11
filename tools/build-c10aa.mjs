/* Builds the C10-AA / C10-AB dictionaries from the C10-Z priority queue.
 *
 *   audit/c10z/priority-review.tsv   the 2,171 staged candidates (word, ja, original ja,
 *                                    WordNet definition, synset, jmdict id, evidence)
 *   audit/c10aa/exclude.txt          words dropped from the queue (not English words,
 *                                    slurs, explicit or violent senses)
 *   audit/c10aa/fix-r|a|v|n.tsv      reviewed Japanese glosses that replace the WordNet
 *                                    lemma the queue proposed
 *   audit/c10aa/repl.tsv             the reviewed replacements that keep the English
 *                                    dictionary above 40,000 after the drops
 *
 * Output rows use the same word|日本語|plain English|category shape the other C10
 * source files use, so tools/make-data.mjs can read them unchanged. Anything that
 * still looks broken (no Japanese, no English gloss, too long) stops the build.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIR = path.join(ROOT, 'audit/c10aa');
const CATS = ['animal', 'food', 'plant', 'nature', 'person', 'action', 'feeling', 'place', 'thing', 'body', 'time', 'skill', 'other'];

const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8');
const lines = (p) => read(p).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

const queue = fs.readFileSync(path.join(ROOT, 'audit/c10z/priority-review.tsv'), 'utf8')
  .split('\n').slice(1).map((l) => l.split('\t')).filter((r) => r.length === 8 && r[0]);

const exclude = new Set(lines('exclude.txt'));
const fixes = new Map();
for (const f of ['fix-r.tsv', 'fix-a.tsv', 'fix-v.tsv', 'fix-n.tsv']) {
  for (const line of lines(f)) {
    const [w, ja] = line.split('\t');
    if (!w || !ja) throw new Error(`bad fix row in ${f}: ${line}`);
    if (fixes.has(w)) throw new Error(`duplicate fix: ${w}`);
    fixes.set(w, ja);
  }
}

const known = new Set(queue.map((r) => r[0]));
for (const w of exclude) if (!known.has(w)) throw new Error(`exclude not in queue: ${w}`);
for (const w of fixes.keys()) if (!known.has(w)) throw new Error(`fix not in queue: ${w}`);
for (const w of exclude) if (fixes.has(w)) throw new Error(`excluded word also fixed: ${w}`);

const JP = /[ぁ-んァ-ヶ一-龯]/;
const rows = [];
for (const r of queue) {
  const word = r[0];
  if (exclude.has(word)) continue;
  const ja = (fixes.get(word) || r[1]).trim();
  const en = r[3].trim();
  const pos = r[4].slice(-1);
  const cat = pos === 'v' ? 'action' : 'other';
  if (!/^[a-z]{3,13}$/.test(word)) throw new Error('bad word: ' + word);
  if (!JP.test(ja)) throw new Error('no Japanese: ' + word);
  if ([...ja].length > 14) throw new Error('Japanese too long: ' + word + ' ' + ja);
  if (!en || en.length < 3) throw new Error('no English gloss: ' + word);
  if (!CATS.includes(cat)) throw new Error('bad category: ' + word);
  rows.push([word, ja, en, cat]);
}

const repl = lines('repl.tsv').map((l) => l.split('|'));
for (const p of repl) {
  if (p.length !== 4) throw new Error('bad replacement: ' + p.join('|'));
  const [word, ja, en, cat] = p;
  if (!/^[a-z]{3,13}$/.test(word)) throw new Error('bad replacement word: ' + word);
  if (!JP.test(ja) || !en || !CATS.includes(cat)) throw new Error('bad replacement row: ' + p.join('|'));
  rows.push([word, ja, en, cat]);
}

const seen = new Set();
for (const r of rows) {
  if (seen.has(r[0])) throw new Error('duplicate output word: ' + r[0]);
  seen.add(r[0]);
}

const outDir = path.join(ROOT, 'src');
const write = (file, list) => {
  fs.writeFileSync(path.join(outDir, file), list.map((r) => r.join('|')).join('\n') + '\n');
};
write('dict-en-c10aa.txt', rows.slice(0, rows.length - repl.length));
write('dict-en-c10ab.txt', rows.slice(rows.length - repl.length));

const fixed = rows.filter((r) => fixes.has(r[0])).length;
console.log(`queue ${queue.length}, excluded ${exclude.size}, reviewed glosses ${fixes.size}, kept ${queue.length - exclude.size}`);
console.log(`wrote dict-en-c10aa.txt (${queue.length - exclude.size} words) + dict-en-c10ab.txt (${repl.length} words) = ${rows.length}`);
console.log(`glosses replaced: ${fixed}`);
