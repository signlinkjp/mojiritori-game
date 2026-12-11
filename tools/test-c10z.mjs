import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
/* Build 120 (C10-AA) ships the reviewed queue, so the total is now 40,025. */
assert.equal(E.dictSize('en'),40025);
for(const w of E.allWords('en')){const r=E.glossRow('en',w);assert.ok(r&&/[ぁ-んァ-ヶ一-龯]/.test(r[0])&&r[1],w);}
for(const l of read('src/dict-en-c10z.txt').trim().split('\n')){const [w,ja,en,cat]=l.split('|');assert.deepEqual(E.glossRow('en',w),[ja,en,en,cat]);}
for(const l of read('src/gloss-en-c10z.txt').trim().split('\n')){const [w,ja,en]=l.split('|');assert.deepEqual(E.glossRow('en',w).slice(0,3),[ja,en,en]);}
const dropped=new Set(read('audit/c10aa/exclude.txt').trim().split('\n'));const shipped=new Set(E.allWords('en'));for(const l of read('audit/c10z/priority-review.tsv').trim().split('\n').slice(1)){const w=l.split('\t')[0];if(dropped.has(w))assert.ok(!shipped.has(w),w+' should be dropped');}
console.log('C10-Z dictionary checks passed');
