// C10 exact dictionary regression + seeded 7x7 comparison. Run from repo root.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const base='d41765341413467572289a3f0310fd7cdcd158c9', c8='acd0041e06baeb3dee6b85120a996618b63f70bb';
const show=ref=>execFileSync('git',['show',ref+':data.js'],{encoding:'utf8',maxBuffer:20*1024*1024});
const before=show(base), prior=show(c8), after=fs.readFileSync('data.js','utf8');
const engine=fs.readFileSync('engine.js','utf8');
const parse=s=>new Map(JSON.parse(s.match(/const MR_EN_PACK = ("(?:[^"\\]|\\.)*");/)[1]).split('\n').map(r=>[r.split('\t')[0],r]));
const a=parse(before), b=parse(after), c=parse(prior);
const reviewed=fs.readFileSync('src/dict-en-c10-reviewed.txt','utf8').trim().split('\n').map(r=>r.split('|')[0]);
const expected=new Map(a);
for(const w of reviewed){assert(c.has(w),w);expected.set(w,c.get(w));}
assert.deepEqual([...b],[...expected]);
assert.equal(b.size,30019);
assert.equal([...b.keys()].filter(w=>/^[a-z]{3,7}$/.test(w)).length,16506);
const strip=s=>s.replace(/en \d+ ·/,'en COUNT ·').replace(/const MR_EN_PACK = ("(?:[^"\\]|\\.)*");/,'PACK');
assert.equal(strip(before),strip(after),'Non-English generated data changed');
assert.equal([...c.keys()].filter(w=>!a.has(w)).length,5485);
assert.equal([...c].filter(([w,r])=>a.has(w)&&a.get(w)!==r).length,3054);
const seeds=[607,1213,2027,4093,8191];
function simulate(data){
 const total={attempts:0,clears:0,chain2:0,chain3:0,words:0,max:0,misses:0,fails:0};
 const perSeed=[];
 for(const seed of seeds){
   let state=seed;const M=Object.create(Math);
   M.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
   const ctx=vm.createContext({Math:M,console});
   vm.runInContext(data+'\n'+engine+'\nglobalThis.E=MR_ENGINE;',ctx);
   const E=ctx.E; let g;
   const r={seed,attempts:100,clears:0,chain2:0,chain3:0,words:0,max:0,misses:0,fails:0};
   for(let k=0;k<100;k++){
     if(!g||k%20===0)g=E.create({lang:'en',mode:'endless',size:7});
     assert.equal(g.board.length,49);
     const h=g.hintInfo();if(!h){r.misses++;g=null;continue}
     g.move(h.a,h.b);const res=g.confirm();if(!res.chains){r.fails++;continue}
     r.clears++;r.chain2+=+(res.chains>=2);r.chain3+=+(res.chains>=3);
     r.words+=res.steps.reduce((a,s)=>a+s.words.length,0);r.max=Math.max(r.max,res.chains);
   }
   for(const k of Object.keys(total))total[k]=k==='max'?Math.max(total[k],r[k]):total[k]+r[k];
   perSeed.push(r);
 }
 assert.equal(total.clears,500);assert.equal(total.misses,0);assert.equal(total.fails,0);
 return {total,perSeed};
}
console.log(JSON.stringify({baseline:simulate(before),c10:simulate(after)},null,2));
