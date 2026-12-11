import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
assert.equal(E.dictSize('en'),36888);
for(const l of read('src/dict-en-c10u.txt').split(/\r?\n/).filter(l=>l&&!l.startsWith('#'))){const [w,ja,en,cat]=l.split('|');assert.deepEqual(E.glossRow('en',w),[ja,en,en,cat]);}
console.log('C10-U source row checks passed');
