import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
let seed=13371;
const math=Object.create(Math);
math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const E=new Function('Math',read('data.js')+'\n'+read('engine.js')+'\nreturn MR_ENGINE')(math);
const words=E.allWords('en');
/* Build 120 (C10-AA) keeps 40,025 English words; C11 changes glosses only. */
assert.equal(words.length,40025);
assert.equal(new Set(words).size,40025);
const game=E.create({lang:'en',size:7,mean:'ja',mode:'endless'});
for(const w of words){
  const row=E.glossRow('en',w);
  assert.ok(row && /[ぁ-んァ-ヶ一-龯]/.test(row[0]) && row[1],w);
  assert.equal(game.glossOf(w),row[0],w);
  assert.ok(E.sensesOf('en',w).length,w);
}
const expected=[null,null,null,E.BOMB,E.ROCKET_V,E.ROCKET_H,E.ROCKET_X,null,null,null];
for(const lang of ['en','ja','fr'])for(const word of [{word:'quiz',len:4,dir:'h'},{word:'abcdefghijk',len:11,dir:'curve'},{word:'cat',len:3,dir:'v'}]){
  for(let i=1;i<=10;i++)assert.equal(E.rewardItem([word],lang,i),expected[i-1]);
}
assert.equal(E.rewardItem([],'en',4),null);
for(const [item,n] of [[E.BOMB,9],[E.ROCKET_V,7],[E.ROCKET_H,7],[E.ROCKET_X,13]]) assert.equal(E.itemCells(item,24,7).length,n);
game.setBoard(new Array(49).fill('z'));
const positions=game.dropChainRewards(expected.map((itemWanted,i)=>({chain:i+1,itemWanted})));
assert.equal(new Set(positions).size,4);
assert.deepEqual(positions.map(i=>game.board[i]),[E.BOMB,E.ROCKET_V,E.ROCKET_H,E.ROCKET_X]);
assert.equal(E.glossRow('en','point')[0],'先端・点・要点・指し示す');
assert.equal(E.glossRow('en','sober')[0],'しらふの・冷静な・真面目な');
/* All 34 C11 glosses must reach the shipped data.js, word set unchanged. */
const c11Src=read('tools/make-data.mjs').match(/const c11Gloss = (\{[\s\S]*?\});\nfor \(const \[w,\[ja,en\]\]/);
const c11Gloss=JSON.parse(c11Src[1]);
assert.equal(Object.keys(c11Gloss).length,34);
for(const [w,[ja,en]] of Object.entries(c11Gloss)){
  assert.ok(words.includes(w),w+' must stay in the dictionary');
  assert.deepEqual(E.glossRow('en',w).slice(0,2),[ja,en],w);
}
const hist={};
let placements=0;
for(let i=0;i<40;i++){
  game.setBoard(Array.from({length:49},(_,j)=>j<5?'drink'[j]:'z'));
  const res=game.resolve(null);
  hist[res.steps.length]=(hist[res.steps.length]||0)+1;
  assert.deepEqual(res.bombs.map(j=>game.board[j]),res.steps.map(s=>s.itemWanted).filter(Boolean));
  placements+=res.bombs.length;
}
console.log(JSON.stringify({english:words.length,displayableJapanese:words.length,headwordSHA256:crypto.createHash('sha256').update(words.join('\n')).digest('hex'),rewardChecks:95,fixtureRewards:positions.length,chainRuns:40,placements,hist}));
