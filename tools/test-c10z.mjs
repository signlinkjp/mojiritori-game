import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
assert.equal(E.dictSize('en'),37829);
// C11 explicitly supersedes these glosses while preserving the word set.
const source=read('tools/make-data.mjs');
const c11Match=source.match(/const c11Gloss = (\{[\s\S]*?\});\nfor \(const \[w,\[ja,en\]\]/);
const c11=c11Match?JSON.parse(c11Match[1]):{};
const expected=(w,ja,en)=>c11[w]||[ja,en];
for(const w of E.allWords('en')){const r=E.glossRow('en',w);assert.ok(r&&/[ぁ-んァ-ヶ一-龯]/.test(r[0])&&r[1],w);}
for(const l of read('src/dict-en-c10z.txt').trim().split('\n')){const [w,ja,en,cat]=l.split('|');const [j,e]=expected(w,ja,en);assert.deepEqual(E.glossRow('en',w),[j,e,e,cat]);}
for(const l of read('src/gloss-en-c10z.txt').trim().split('\n')){const [w,ja,en]=l.split('|');const [j,e]=expected(w,ja,en);assert.deepEqual(E.glossRow('en',w).slice(0,3),[j,e,e]);}
const shipped=new Set(E.allWords('en'));for(const l of read('audit/c10z/priority-review.tsv').trim().split('\n').slice(1))assert.ok(!shipped.has(l.split('\t')[0]));
console.log('C10-Z dictionary checks passed');
