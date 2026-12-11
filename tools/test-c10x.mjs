import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
assert.equal(E.dictSize('en'),37338);
for(const w of E.allWords('en')){const r=E.glossRow('en',w);assert.ok(r&&/[ぁ-んァ-ヶ一-龯]/.test(r[0])&&r[1],w);}
for(const l of read('src/dict-en-c10x.txt').trim().split('\n')){const [w,ja,en,cat]=l.split('|');assert.deepEqual(E.glossRow('en',w),[ja,en,en,cat]);}
for(const l of read('src/gloss-en-c10x.txt').trim().split('\n').filter(Boolean)){const [w,ja,en]=l.split('|');assert.deepEqual(E.glossRow('en',w).slice(0,3),[ja,en,en]);}
console.log('C10-X dictionary checks passed');
