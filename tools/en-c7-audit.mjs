import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

function run(data,engine,morph,wn,draft){
  const D=new Function(data+"\nreturn {MR_WORDS,MR_GLOSS};")();
  const known=new Set(D.MR_WORDS.en);
  const parse=s=>s.trim().split(/\r?\n/).filter(l=>l&&!l.startsWith("#")).slice(1).map(l=>l.split("\t"));
  const m=parse(morph),w=parse(wn),dr=draft.trim().split(/\r?\n/).filter(l=>l&&!l.startsWith("#")).map(l=>l.split("|"));
  const dm=new Map(dr.map(x=>[x[0],x]));
  const map=new Map();
  for(const x of m)if(!known.has(x[0]))map.set(x[0],{m:x});
  for(const x of w){const v=map.get(x[0])||{};v.w=x;map.set(x[0],v);}
  const risk=/(俗語|卑|差別|蔑称|殺|死|血|銃|砲|爆弾|戦争|戦闘|暴力|虐待|拷問|性器|性交|性的|排泄|糞|尿|裸|ポルノ|麻薬|大麻|薬物|酒|ビール|ワイン|煙草|賭博|ギャンブル|病気|癌|犯罪|刑務所|人名|地名|略語|古語|廃語|\b(?:kill|death|dead|murder|blood|gun|weapon|sex|porn|drug|alcohol|beer|wine|tobacco|gambling|disease|cancer|violence|archaic|slang)\b)/i;
  const counts={};const flags={risk:0,reverseExisting:0,reverseCandidate:0,crossSource:0,missingBase:0,invalid:0,known:0};
  const lines=["# C7 machine triage only; source rows and license notices remain in C6 files. No status is runtime approval.","word\tlength\torigin\tqueue\tflags"];
  for(const [word,v] of [...map].sort((a,b)=>a[0].localeCompare(b[0]))){
    const board=word.length>=3&&word.length<=7, f=[];
    const base=v.m?.[1], gloss=base?D.MR_GLOSS.en[base]?.join(" ")||"":"";
    if(!/^[a-z]{3,10}$/.test(word)){f.push("invalid");flags.invalid++;}
    if(known.has(word)){f.push("known");flags.known++;}
    if(v.m&& !known.has(base)){f.push("missingBase");flags.missingBase++;}
    if(risk.test([word,base,gloss,v.w?.[2],dm.get(word)?.join(" ")].join(" "))){f.push("keywordReview");flags.risk++;}
    const rev=[...word].reverse().join("");
    if(rev!==word&&known.has(rev)){f.push("reverseExisting");flags.reverseExisting++;}
    if(rev!==word&&map.has(rev)){f.push("reverseCandidate");flags.reverseCandidate++;}
    if(v.m&&v.w){f.push("crossSource");flags.crossSource++;}
    const q=f.some(x=>["invalid","known","missingBase","keywordReview"].includes(x))?"hold":dm.has(word)?"editor-draft":board?"board-review":"dictionary-review";
    counts[q]=(counts[q]||0)+1;
    lines.push([word,word.length,v.m&&v.w?"both":v.m?"morphology":"wordnet",q,f.join(",")||"-"].join("\t"));
  }
  const cat={animal:"a",food:"f",plant:"l",nature:"n",person:"r",action:"c",feeling:"e",place:"p",thing:"t",body:"b",time:"i",skill:"s",other:"o"};
  const draftSet=new Set();
  const eligible=dr.filter(x=>{if(x.length!==4||!map.has(x[0])||known.has(x[0])||draftSet.has(x[0])||!cat[x[3]]||!x[1]||!x[2]||!/^[a-z]{3,7}$/.test(x[0]))return false;draftSet.add(x[0]);return true;});
  // Experimental memory-only pack; never writes data.js.
  const marker=/const MR_EN_PACK = ("(?:[^"\\]|\\.)*");/;
  const match=data.match(marker);if(!match)throw Error("packed English dictionary not found");
  const added=eligible.map(x=>[x[0],x[1],x[2],cat[x[3]]].join("\t")).join("\n");
  const variant=data.replace(marker,()=> "const MR_EN_PACK = "+JSON.stringify(JSON.parse(match[1])+"\n"+added)+";");
  const V=new Function(variant+"\nreturn {MR_WORDS,MR_GLOSS};")();
  function simulate(src){
    const out={attempts:0,clears:0,misses:0,noHint:0,chain2:0,chain3:0,words:0,max:0,distribution:{},seeds:[]};
    for(const initial of [1717,2828,3939,4545]){
      let seed=initial;const math=Object.create(Math);
      math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
      const E=new Function("Math",src+"\n"+engine+"\nreturn MR_ENGINE;")(math);
      let g;const s={seed:initial,attempts:50,clears:0,chain2:0,chain3:0};
      for(let i=0;i<50;i++){
        out.attempts++;if(!g||i%20===0)g=E.create({lang:"en",mode:"endless",size:7});
        const h=g.hintInfo();if(!h){out.noHint++;g=null;continue;}
        g.move(h.a,h.b);const r=g.confirm();if(!r.chains){out.misses++;continue;}
        out.clears++;s.clears++;
        if(r.chains>=2){out.chain2++;s.chain2++;}
        if(r.chains>=3){out.chain3++;s.chain3++;}
        out.words+=r.steps.reduce((n,st)=>n+st.words.length,0);
        out.max=Math.max(out.max,r.chains);out.distribution[r.chains]=(out.distribution[r.chains]||0)+1;
      }
      out.seeds.push(s);
    }return out;
  }
  const metrics={registered:known.size,boardRegistered:[...known].filter(x=>x.length>=3&&x.length<=7).length,morphologyRows:m.length,wordnetRows:w.length,uniqueCandidates:map.size,boardCandidates:[...map.keys()].filter(x=>x.length>=3&&x.length<=7).length,queues:counts,flags,draftRows:dr.length,experimentalRows:eligible.length,experimentalRegistered:V.MR_WORDS.en.length,experimentalBoard:V.MR_WORDS.en.filter(x=>x.length>=3&&x.length<=7).length,experimentalMissing:eligible.filter(x=>!V.MR_GLOSS.en[x[0]]).length,baseline:simulate(data),experimental:simulate(variant),runtimeIntegrated:0,independentReview:false,fullRegression:false,nativeTest:false};
  return {metrics,tsv:lines.join("\n")+"\n"};
}

const paths=["data.js","engine.js","docs/en-c6-morphology-review.tsv","docs/en-c6-wordnet-candidates.tsv","docs/en-c6-editor-draft.txt"];
const result=run(...paths.map(p=>fs.readFileSync(path.join(root,p),'utf8')));
console.log(JSON.stringify(result.metrics,null,2));
if(process.argv.includes('--write')){fs.writeFileSync(path.join(root,'docs/en-c7-triage.tsv'),result.tsv);fs.writeFileSync(path.join(root,'docs/en-expansion-phase-c7.json'),JSON.stringify(result.metrics,null,2)+'\n');}
