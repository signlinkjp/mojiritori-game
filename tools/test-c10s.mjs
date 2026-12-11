import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
assert.equal(E.dictSize('en'),36811);
for(const file of ['src/dict-en-c10s.txt','src/gloss-en-c10s.txt'])for(const line of read(file).split(/\r?\n/).filter(x=>x&&!x.startsWith('#'))){const [w,ja,en]=line.split('|');assert.deepEqual(E.glossRow('en',w).slice(0,3),[ja,en,en]);}
for(const [item,count] of [[E.BOMB,9],[E.ROCKET_V,7],[E.ROCKET_H,7],[E.ROCKET_X,13]])for(let i=0;i<49;i++){const c=E.itemCells(item,i,7);const n=item===E.BOMB?(i%7===0||i%7===6?2:3)*(Math.floor(i/7)===0||Math.floor(i/7)===6?2:3):count;assert.equal(c.length,n);assert.equal(new Set(c).size,n);assert.ok(c.includes(i)&&c.every(x=>x>=0&&x<49));}
console.log('C10-S checks passed');
