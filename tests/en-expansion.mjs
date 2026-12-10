import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({});
for (const file of ['data.js','engine.js']) vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
const E = vm.runInContext('MR_ENGINE',ctx);
const rows = ['src/dict-en-expansion.txt','src/dict-en-inflections.txt','src/dict-en-phase-c.txt','src/dict-en-phase-c2.txt','src/dict-en-phase-c3.txt','src/dict-en-phase-c4.txt'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n').split(/\r?\n/).filter(x=>x&&!x.startsWith('#')).map(x=>x.split('|'));
assert.equal(E.DICTS.en.seedList.length,17588);
assert.equal(E.dictSize('en'),17588+rows.length);
assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
let tested=0, alternate=0;
const seed = new Set(E.DICTS.en.seedList);
for(const [w,ja,en,cat] of rows){
  assert.equal(seed.has(w),false);
  assert.equal(E.glossRow('en',w)[0],ja);
  assert.equal(E.glossRow('en',w)[1],en);
  assert.equal(E.glossRow('en',w)[3],cat);
  for(const size of [5,6,7]){
    if(w.length>size)continue;
    for(const reverse of [false,true])for(const vertical of [false,true]){
      const b=Array(size*size).fill(null);
      const chars=[...w];if(reverse)chars.reverse();
      chars.forEach((x,i)=>b[vertical?i*size:i]=x);
      const found = E.findWordsIn(b,'en',reverse,size);
      if (!found.some(x=>x.word===w)) {
        const opposite = [...w].reverse().join('');
        assert(reverse && E.DICTS.en.set.has(opposite) && found.some(x=>x.word===opposite),w+':'+size+':'+reverse+':'+vertical);
        alternate++;
      }
      tested++;
    }
  }
}
const b=Array(49).fill(null);['c','a','t','x'].forEach((x,i)=>b[i]=x);b[7]='s';
assert(E.solutionsIn(b,'en',false,7).some(x=>x.word==='cats'));
console.log('Expansion rows:',rows.length,'board cases:',tested,'valid competing reverse readings:',alternate,'all passed');
