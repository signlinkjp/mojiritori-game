import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=new Function(read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')();
assert.equal(E.dictSize('en'),40025);
for(const l of read('src/gloss-en-c10r.txt').split(/\r?\n/).filter(x=>x&&!x.startsWith('#'))){const [w,ja,en]=l.split('|');assert.deepEqual(E.glossRow('en',w).slice(0,3),[ja,en,en]);}
for(const [item,count] of [[E.BOMB,9],[E.ROCKET_V,7],[E.ROCKET_H,7],[E.ROCKET_X,13]])for(let i=0;i<49;i++){const cells=E.itemCells(item,i,7);const n=item===E.BOMB?(i%7===0||i%7===6?2:3)*(Math.floor(i/7)===0||Math.floor(i/7)===6?2:3):count;assert.equal(cells.length,n);assert.equal(new Set(cells).size,n);assert.ok(cells.includes(i)&&cells.every(x=>x>=0&&x<49));}
console.log('C10-R checks passed');
