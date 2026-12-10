#!/usr/bin/env node
// Build an audit-only candidate pool. Never writes data.js or game assets.
// Usage: node tools/prepare-en-expansion.mjs WORDNIK ENABLE ALT12DICTS [AGID] OUTPUT.json
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = [
  { name: 'wordnik', blob: '06064b4a57884842eaabb8a996656ee84d22260d',
    url: 'https://raw.githubusercontent.com/wordnik/wordlist/46e6215d0f90356afe9c8ba4be347e7e98cb425c/wordlist-20210729.txt', license: 'MIT',
    parse: s => s.replace(/^"|"$/g, '') },
  { name: 'enable', blob: '15995c93b39f88c2b1c5992721efedba90e7394a',
    url: 'https://raw.githubusercontent.com/dolph/dictionary/233d25a56b9ac8bef906916ccf091a976995cce0/enable1.txt', license: 'Public domain',
    parse: s => s },
  { name: 'alt12dicts', blob: '20c16da2f0a56d6bc55b934012b1bee420e250c7',
    url: 'https://raw.githubusercontent.com/en-wl/wordlist/5ef55f9c42730ebe4394a78b77855468a6f15dd2/alt12dicts/2of12full.txt', license: 'Public domain',
    parse: s => s.match(/^\s*\d+:\s+\S+\s+\S+#\s+\S+&\s+\S+=\s+([a-z]{3,})\s*$/)?.[1] || '' },
];
const args = process.argv.slice(2);
if (![4,5].includes(args.length)) throw new Error('Provide three or four pinned input files and a new output JSON path.');
if (args.length === 5) sources.push({
  name: 'agid', blob: '531c9d02690a4d0f40ab226410c4c4edc9c753f7',
  url: 'https://raw.githubusercontent.com/en-wl/wordlist/5ef55f9c42730ebe4394a78b77855468a6f15dd2/agid/infl.txt',
  license: 'AGID and upstream notices: english-lexicon-notices.txt',
  parse: s => { const m = /^([a-z]{3,}) [NVA]: (.+)$/.exec(s); return m ? [m[1], ...m[2].split(' | ')] : []; },
});
const output = path.resolve(args.at(-1));
// Keep candidate data outside the root (which serves the web app).
if (output === root || output.startsWith(root + path.sep)) {
  throw new Error('Place unreviewed candidate output outside the game repository.');
}
const data = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
const match = data.match(/^const MR_EN_PACK = (".*");$/m);
if (!match) throw new Error('Current English pack not found.');
const existing = new Set(JSON.parse(match[1]).split('\n').map(row => row.split('\t')[0]));
const union = new Map([...existing].map(w => [w, ['existing']]));
const summary = [];
for (let i = 0; i < sources.length; i++) {
  const src = sources[i];
  const bytes = fs.readFileSync(args[i]);
  const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  if (blob !== src.blob) throw new Error('Pinned Git blob mismatch: ' + src.name);
  const words = new Set(bytes.toString('utf8').split(/\r?\n/).flatMap(src.parse).filter(w => /^[a-z]{3,}$/.test(w)));
  for (const w of words) {
    const from = union.get(w) || [];
    from.push(src.name);
    union.set(w, from);
  }
  summary.push({ name: src.name, url: src.url, license: src.license, blob, words: words.size });
}
const words = [...union.keys()].sort();
const counts = {
  existing: existing.size, candidateUnion: words.length,
  candidateThreeToSeven: words.filter(w => w.length <= 7).length,
  candidateThreeToTen: words.filter(w => w.length <= 10).length,
  pending: words.filter(w => !existing.has(w)).length,
};
const candidates = words.filter(w => !existing.has(w)).map(word => ({
  word, length: word.length, sources: union.get(word), review: 'pending',
  japanese: null, english: null, category: null,
}));
fs.writeFileSync(output, JSON.stringify({ sources: summary, counts, candidates }, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(counts, null, 2));
console.log('Candidate only. Do not import automatically: check meanings, safety, and word forms.');
