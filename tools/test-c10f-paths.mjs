import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const N=7, word='planet';
const engine=fs.readFileSync(new URL('../engine.js',import.meta.url),'utf8');
const ctx=vm.createContext({console,MR_LANGS:['en'],MR_WORDS:{en:[word,'cat']},MR_GLOSS:{en:{planet:['惑星','planet','planet','nature'],cat:['猫','cat','cat','animal']}}});
vm.runInContext(engine+'\nglobalThis.E=MR_ENGINE;',ctx);const E=ctx.E;
const board=(cells,w=word)=>{const b=Array(49).fill(null);cells.forEach((c,i)=>b[c]=w[i]);return b;};
const hit=(b,rev=false,w=word)=>E.findWordsIn(b,'en',rev,N).find(x=>x.word===w);
const cases=[['right-down-right',[0,1,8,9,10,11],true],['right-up-right',[15,16,9,10,11,12],true],['right-right-right-down-down',[0,1,2,3,10,17],true],['down-right-up-right-down',[7,14,15,8,9,16],true],['right-left after down',[1,2,9,8,15,16],false],['down-left-right',[3,10,9,16,17,18],false],['left straight',[6,5,4,3,2,1],false],['diagonal',[0,1,9,10,11,12],false],['up straight',[35,28,21,14,7,0],false],['right straight',[0,1,2,3,4,5],true],['down straight',[0,7,14,21,28,35],true],['right-up-down-right',[14,15,8,9,16,17],true]];
for(const [name,cells,valid] of cases){for(const reverse of [false,true]){const r=hit(board(cells),reverse);assert.equal(!!r,valid,`${name}, reverse ${reverse}`);if(r){assert.equal(r.cells.join(','),cells.join(','));assert.equal(new Set(r.cells).size,6);}}console.log('PASS '+name+' (both legacy reverse values)');}
assert.equal(!!hit(board([0,1,8],'cat'),false,'cat'),false,'3-letter curve threshold remains');console.log('PASS 3-letter curve threshold');
const target=[15,16,9,10,11,12];const b=board(target);b[15]='z';b[48]='p';const sol=E.solutionsIn(b,'en',true,N).find(x=>x.word===word);assert(sol,'hint with missing first character');[b[sol.a],b[sol.b]]=[b[sol.b],b[sol.a]];assert(hit(b));console.log('PASS curved hint with missing initial letter and actual clear');
const blocked=board(target);blocked[9]=E.BOMB;assert(!hit(blocked));console.log('PASS bomb blocks path');
const reuse=board([0,1,8,9,10,11]);reuse[11]=null;assert(!hit(reuse));console.log('PASS insufficient distinct cells cannot form word');
const real=vm.createContext({console});vm.runInContext(fs.readFileSync(new URL('../data.js',import.meta.url),'utf8'),real);vm.runInContext(engine+'\nglobalThis.E=MR_ENGINE;',real);for(const cells of [cases[0][1],cases[1][1],cases[2][1]])assert(real.E.findWordsIn(board(cells),'en',false,N).some(x=>x.word===word));console.log('PASS real full dictionary recognizes all three illustrated paths');
