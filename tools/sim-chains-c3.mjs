// C3: reproducible 7x7 seeded chain sweep; does not change the game.
import fs from 'node:fs';
import vm from 'node:vm';
const data=fs.readFileSync(new URL('../data.js',import.meta.url),'utf8');
const engine=fs.readFileSync(new URL('../engine.js',import.meta.url),'utf8');
const n=Number(process.argv[2]||40);
if(!Number.isSafeInteger(n)||n<1)throw Error('positive integer attempts per seed required');
const seeds=[20261210,314159,271828];
const out=[];
for(const calm of [0.15,0.25]){
 const src=engine.replace('calm: 0.15','calm: '+calm);
 const r={calm,attempts:0,clears:0,chain2:0,chain3:0,words:0,score:0,miss:0,noHint:0,max:0,reshuffle:0};
 for(const seed of seeds){let x=seed>>>0;const m=Object.create(Math);m.random=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};
 const ctx=vm.createContext({Math:m});vm.runInContext(data+'\n'+src,ctx);const E=vm.runInContext('MR_ENGINE',ctx);let g;
 for(let k=0;k<n;k++){if(!g||k%20===0)g=E.create({lang:'en',mode:'endless',size:7});r.attempts++;const h=g.hintInfo();if(!h){r.noHint++;g=null;continue;}g.move(h.a,h.b);const s=g.confirm();if(!s.chains){r.miss++;continue;}r.clears++;r.chain2+=+(s.chains>=2);r.chain3+=+(s.chains>=3);r.max=Math.max(r.max,s.chains);r.words+=s.steps.reduce((a,b)=>a+b.words.length,0);r.score+=s.gained||0;r.reshuffle+=+(s.note==='reshuffle');}}
 out.push(r);
}
console.log(JSON.stringify({seeds,attemptsPerSeed:n,stats:out},null,2));
