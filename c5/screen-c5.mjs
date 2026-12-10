// C5 audit only. Usage: node screen-c5.mjs data.js large.txt extra.txt decisions.txt eng
import fs from 'node:fs';
function screenC5(pack,large,extra,decisions,unimorph){
 const registered=new Set(pack.split("\n").map(l=>l.split("\t")[0]));
 const bases=new Set([...large.split("\n"),...extra.split("\n")].filter(l=>!l.startsWith("#")).map(l=>l.split("|")[0]).filter(w=>/^[a-z]{3,10}$/.test(w)));
 let group="";const candidates=new Set();for(const l of decisions.split(/\r?\n/)){if(l.startsWith("# ")){group=l.slice(2);continue;}if(group==="no-exact-wordnet-lemma"&&/^[a-z]{3,10}$/.test(l)&&!registered.has(l))candidates.add(l);}
 const acceptedTags=new Set(["N;PL","V;PST","V;V.PTCP;PST","V;PRS;3;SG","ADJ;CMPR","ADJ;SPRL","V;V.PTCP;PRS"]);
 const found=new Map();let matchedRows=0;for(const l of unimorph.split(/\r?\n/)){const [lemma,form,tag]=l.split("\t");if(!candidates.has(form)||!lemma||!tag)continue;matchedRows++;const m=found.get(form)||new Map();m.set(lemma+"\t"+tag,{lemma,tag});found.set(form,m);}
 let ambiguous=0,unsupported=0;const rows=[];for(const [form,m] of found){const a=[...m.values()];if(new Set(a.map(x=>x.lemma)).size!==1||new Set(a.map(x=>x.tag.split(";")[0])).size!==1){ambiguous++;continue;}const lemma=a[0].lemma;if(!bases.has(lemma)||!registered.has(lemma)||form===lemma||!a.every(x=>acceptedTags.has(x.tag))){unsupported++;continue;}rows.push([form,lemma,a.map(x=>x.tag).sort().join(","),form.length<=7?"board":"dictionary-only","pending-pos-sense-safety"]);}
 rows.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 return {rows,summary:{registered:registered.size,boardRegistered:[...registered].filter(w=>w.length>=3&&w.length<=7).length,candidates:candidates.size,matchedRows,attested:found.size,ambiguous,unsupported,shortlist:rows.length,short:rows.filter(r=>r[3]==="board").length}};
}
const [data,large,extra,decisions,unimorph]=process.argv.slice(2).map(p=>fs.readFileSync(p,'utf8'));
const pack=JSON.parse(data.match(/const MR_EN_PACK = ("(?:\\.|[^"\\])*");/)[1]);
const r=screenC5(pack,large,extra,decisions,unimorph);
console.log(JSON.stringify(r.summary,null,2));
fs.writeFileSync('c5-candidates.tsv',"# Derived from UniMorph English (https://github.com/unimorph/eng), CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/); modified: filtered against C4 candidate list. Not approved game entries.\nform\tlemma\ttags\teligibility\tstatus\n"+r.rows.map(row=>row.join('\t')).join('\n')+'\n');
