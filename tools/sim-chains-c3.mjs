/* C3 reproducible 7x7 English endless hint-play benchmark. No game changes.
 * node tools/sim-chains-c3.mjs [attemptsPerSeed=120] [seedCount=10]
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const attempts=Number(process.argv[2]??120), seeds=Number(process.argv[3]??10);
if(!Number.isSafeInteger(attempts)||attempts<1||!Number.isSafeInteger(seeds)||seeds<1) throw Error('positive integers required');
const src=['data.js','engine.js'].map(f=>[f,fs.readFileSync(path.join(root,f),'utf8')]);
function random(seed){let x=seed>>>0;return()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};}
function quantile(xs,p){if(!xs.length)return null;const a=[...xs].sort((a,b)=>a-b);return a[Math.ceil(p*a.length)-1];}
const runs=[];
for(let seed=1;seed<=seeds;seed++){
 const math=Object.create(Math);math.random=random(seed);
 const ctx=vm.createContext({console,Math:math});
 for(const [filename,code] of src)vm.runInContext(code,ctx,{filename});
 const E=vm.runInContext('MR_ENGINE',ctx);
 let g=null,clears=0,noHint=0,misses=0,chain2=0,chain3=0,totalChains=0,words=0,maxChain=0,scoreGain=0;
 const hintMs=[],confirmMs=[],distribution={};
 for(let i=0;i<attempts;i++){
  if(!g||i%20===0)g=E.create({lang:'en',mode:'endless',size:7});
  let t=performance.now();const h=g.hintInfo();hintMs.push(performance.now()-t);
  if(!h){noHint++;g=null;continue;}
  g.move(h.a,h.b);const beforeScore=g.score;t=performance.now();const res=g.confirm();confirmMs.push(performance.now()-t);
  if(!res.chains){misses++;continue;}
  clears++;scoreGain+=g.score-beforeScore;chain2+=Number(res.chains>=2);chain3+=Number(res.chains>=3);totalChains+=res.chains;
  maxChain=Math.max(maxChain,res.chains);words+=res.steps.reduce((a,s)=>a+s.words.length,0);
  distribution[res.chains]=(distribution[res.chains]??0)+1;
 }
 runs.push({seed,attempts,clears,noHint,misses,chain2,chain3,totalChains,words,maxChain,scoreGain,distribution,hintP95Ms:quantile(hintMs,.95),confirmP95Ms:quantile(confirmMs,.95)});
}
const sum=k=>runs.reduce((n,r)=>n+r[k],0), n=sum('clears');
console.log(JSON.stringify({size:7,lang:'en',mode:'endless',attempts:sum('attempts'),clears:n,noHint:sum('noHint'),misses:sum('misses'),chain2Rate:n?sum('chain2')/n:null,chain3Rate:n?sum('chain3')/n:null,meanChains:n?sum('totalChains')/n:null,meanWords:n?sum('words')/n:null,meanScoreGain:n?sum('scoreGain')/n:null,maxChain:Math.max(...runs.map(r=>r.maxChain)),runs},null,2));
