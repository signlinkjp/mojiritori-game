import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
assert.equal(E.dictSize('en'),37165);
for(const w of E.allWords('en')){const r=E.glossRow('en',w);assert.ok(r&&/[ぁ-んァ-ヶ一-龯]/.test(r[0])&&r[1],w);}
for(const l of read('src/dict-en-c10w.txt').trim().split('\n')){const [w,ja,en,cat]=l.split('|');assert.deepEqual(E.glossRow('en',w),[ja,en,en,cat]);}
console.log('C10-W dictionary checks passed');
