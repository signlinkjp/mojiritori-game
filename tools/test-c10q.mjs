import fs from 'node:fs';
import assert from 'node:assert/strict';
const d=fs.readFileSync(new URL('../data.js',import.meta.url),'utf8');
const e=fs.readFileSync(new URL('../engine.js',import.meta.url),'utf8');
const E=new Function(d+'\n'+e+'\nreturn MR_ENGINE;')();
let checks=0;function check(n,x){assert.ok(x,n);checks++;console.log('PASS '+n)}
check('dictionary count',E.dictSize('en')===40025);
for(const [name,item,count] of [['bomb',E.BOMB,9],['vertical',E.ROCKET_V,7],['horizontal',E.ROCKET_H,7],['cross',E.ROCKET_X,13]]){
 check(name+' center',E.itemCells(item,24,7).length===count);
 check(name+' unique cells',new Set(E.itemCells(item,24,7)).size===count);
 const g=E.create({lang:'en',mode:'endless',size:7});g.board[24]=item;const moves=g.movesLeft;
 check(name+' no swap',g.move(23,24)===false);
 const r=g.explode(24);check(name+' explosion and unchanged moves',r&&r.cleared===count&&g.board.length===49&&g.movesLeft===moves);
}
check('corner bomb',E.itemCells(E.BOMB,0,7).length===4);
check('corner cross',E.itemCells(E.ROCKET_X,0,7).length===13);
for(const [len,dir,item] of [[5,'h',E.BOMB],[6,'v',E.ROCKET_V],[6,'h',E.ROCKET_H],[6,'curve',E.BOMB],[7,'curve',E.ROCKET_X]])check('reward '+len+dir,E.rewardItem([{len,dir,word:'a'.repeat(len)}],'en')===item);
check('rare reward',E.rewardItem([{len:4,dir:'h',word:'quiz'}],'en')===E.BOMB);
check('non-English unchanged',E.rewardItem([{len:7,dir:'h',word:'abcdefg'}],'ja')===E.BOMB);
const corrections=fs.readFileSync(new URL('../src/gloss-en-c10p.txt',import.meta.url),'utf8').split(/\r?\n/).filter(x=>x&&!x.startsWith('#'));
for(const row of corrections){const [w,j]=row.split('|');check('gloss '+w,E.glossRow('en',w)[0]===j)}
check('all English glosses have Japanese script',E.allWords('en').every(w=>/[ぁ-ゖァ-ヺ一-龯]/.test(E.glossRow('en',w)[0])));
for(const [len,dir,chain,item] of [[5,'h',3,E.ROCKET_H],[5,'v',3,E.ROCKET_V],[5,'curve',3,E.BOMB],[6,'curve',2,E.BOMB],[6,'curve',3,E.ROCKET_X]])check('C10-Q reward '+len+dir+chain,E.rewardItem([{len,dir,word:'a'.repeat(len)}],'en',chain)===item);
console.log(checks+' checks passed');
