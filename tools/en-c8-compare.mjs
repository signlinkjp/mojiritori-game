import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

function compare(before,after,engine,src,triage,morph,wn){
 const dict=s=>new Function(s+"\nreturn {MR_WORDS,MR_GLOSS,MR_SENSES};")();
 const B=dict(before),A=dict(after);const rows=src.trim().split(/\r?\n/).filter(x=>x&&!x.startsWith("#")).map(x=>x.split("|"));
 const set=new Set(B.MR_WORDS.en),newWords=new Set(rows.map(x=>x[0]));
 const checks={newRows:rows.length,unique:newWords.size,oldWords:B.MR_WORDS.en.length,registered:A.MR_WORDS.en.length,boardBefore:B.MR_WORDS.en.filter(w=>w.length>=3&&w.length<=7).length,boardAfter:A.MR_WORDS.en.filter(w=>w.length>=3&&w.length<=7).length,oldChanged:B.MR_WORDS.en.filter(w=>JSON.stringify(A.MR_GLOSS.en[w])!==JSON.stringify(B.MR_GLOSS.en[w])).length,oldOrderPreserved:JSON.stringify(A.MR_WORDS.en.slice(0,set.size))===JSON.stringify(B.MR_WORDS.en),otherLanguagesUnchanged:Object.keys(B.MR_WORDS).filter(l=>l!=="en").every(l=>JSON.stringify(B.MR_WORDS[l])===JSON.stringify(A.MR_WORDS[l])&&JSON.stringify(B.MR_GLOSS[l])===JSON.stringify(A.MR_GLOSS[l])&&JSON.stringify(B.MR_SENSES[l])===JSON.stringify(A.MR_SENSES[l])),missingOrMismatched:rows.filter(([w,j,e,c])=>JSON.stringify(A.MR_GLOSS.en[w])!==JSON.stringify([j,e,e,c])).length};
 if(checks.oldChanged||checks.missingOrMismatched||!checks.oldOrderPreserved||!checks.otherLanguagesUnchanged||checks.unique!==rows.length||checks.registered!==checks.oldWords+rows.length)throw Error("runtime regression");
 const parse=s=>s.trim().split(/\r?\n/).slice(2).map(x=>x.split("\t"));
 const M=new Map(parse(morph).map(x=>[x[0],x])),W=new Map(parse(wn).map(x=>[x[0],x]));
 const risk=/(俗語|卑猥|差別|蔑称|殺人|死体|銃|爆弾|戦争|虐待|拷問|性器|性交|性的|排泄|糞|麻薬|大麻|薬物|酒|ビール|ワイン|煙草|賭博|ギャンブル|病気|癌|犯罪|刑務所|人名|地名|略語|古語|廃語|\b(?:weapon|murder|kill|blood|dead|death|gun|sex|porn|drug|alcohol|beer|wine|tobacco|gambling|disease|cancer|slang|archaic)\b)/i;
 const explicit=new Set("absinth absinthe akvavit brandy bourbon grappa liqueur mezcal tequila kvass kava sarin tabun soman ricin cocain hashish condom penis vagina semen orgasm incest clit nigga nigger darkey darkie mulatto wanker dumbass doofus farting gigolo ashtray funeral cutlass cutlas slur psycho".split(" "));
 const priority=parse(triage).filter(x=>x[3]==="board-review");
 const stats={priority:priority.length,integrated:0,hold:0,morphReview:0,wordnetReview:0};
 const audit=["word\torigin\tstatus\tflags"];
 for(const q of priority){const w=q[0],m=M.get(w),v=W.get(w),base=m?B.MR_GLOSS.en[m[1]]:null;let flags=[];if(explicit.has(w)||risk.test([w,base?.join(" "),v?.[2]].join(" ")))flags.push("additional-keyword");if(m&&(!base||!base[0]||!base[1]))flags.push("missing-base-gloss");if(q[4]!=="-")flags.push(q[4]);let status=newWords.has(w)?"integrated-development":flags.length?"hold-review":m?"morphology-meaning-review":"wordnet-meaning-review";if(status==="integrated-development")stats.integrated++;else if(status==="hold-review")stats.hold++;else if(m)stats.morphReview++;else stats.wordnetReview++;audit.push([w,m?"morphology":"wordnet",status,flags.join(",")||"-"].join("\t"));}
 function sim(data){
  const out={attempts:0,clears:0,misses:0,noHint:0,chain2:0,chain3:0,words:0,max:0,distribution:{},seeds:[],resetFix:0};
  for(const initial of [607,1213,2027,4093,8191]){
   let seed=initial;const math=Object.create(Math);math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
   const E=new Function("Math",data+"\n"+engine+"\nreturn MR_ENGINE;")(math);
   let g;const s={seed:initial,attempts:100,clears:0,chain2:0,chain3:0};
   for(let i=0;i<100;i++){out.attempts++;if(!g||i%20===0)g=E.create({lang:"en",mode:"endless",size:7});const h=g.hintInfo();if(!h){out.noHint++;g=null;continue;}g.move(h.a,h.b);const r=g.confirm();if(!r.chains){out.misses++;continue;}out.clears++;s.clears++;if(r.chains>=2){out.chain2++;s.chain2++;}if(r.chains>=3){out.chain3++;s.chain3++;}out.words+=r.steps.reduce((n,st)=>n+st.words.length,0);out.max=Math.max(out.max,r.chains);out.distribution[r.chains]=(out.distribution[r.chains]||0)+1;if(r.resetFix)out.resetFix++;}
   out.seeds.push(s);
  }return out;
 }
 return {metrics:{checks,priority:stats,morphAdded:rows.filter(x=>M.has(x[0])).length,wordnetAdded:rows.filter(x=>!M.has(x[0])&&W.has(x[0])).length,baseline:sim(before),c8:sim(after),independentReview:false,fullNpm:false,nativeTest:false},audit:audit.join("\n")+"\n"};
}

const read=p=>fs.readFileSync(p,'utf8');
const before=execFileSync('git',['show','d23462e8f171bec2ccfcbe09591356d210e469dc:data.js'],{encoding:'utf8',maxBuffer:20000000});
const r=compare(before,...["data.js","engine.js","src/dict-en-phase-c8.txt","docs/en-c7-triage.tsv","docs/en-c6-morphology-review.tsv","docs/en-c6-wordnet-candidates.tsv"].map(read));console.log(JSON.stringify(r.metrics,null,2));if(process.argv.includes('--write')){fs.writeFileSync('docs/en-expansion-phase-c8.json',JSON.stringify(r.metrics,null,2)+'\n');fs.writeFileSync('docs/en-c8-priority-review.tsv',r.audit);}
