#!/usr/bin/env node
// No.001-C: offline candidate audit only. Never writes production assets.
// Usage: node tools/audit-ejdict.mjs /scratch/candidates.json /scratch/a.txt ... /scratch/z.txt
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [outArg,...inputs] = process.argv.slice(2);
if (!outArg || !inputs.length) throw Error('Provide an output and at least one EJDict TSV file');
const out = path.resolve(outArg);
if (out === root || out.startsWith(root + path.sep)) throw Error('Candidate output must remain outside repo');
const data = fs.readFileSync(path.join(root,'data.js'),'utf8');
const m = data.match(/^const MR_EN_PACK = (".*");$/m);
if (!m) throw Error('English pack missing');
const existing = new Set(JSON.parse(m[1]).split('\n').map(r=>r.split('\t')[0]));
const pool = new Map(), sources = [];
const riskPatterns = {explicit:/差別|蔑称|卑語|猥褻|性的|性器|売春|レイプ/u,substance:/麻薬|薬物|大麻|LSD|酒|ワイン|たばこ|煙草/u,violence:/殺人|戦闘|武器|銃|爆弾|暴力/u,marked:/《俗》|《卑》|《古》|《略》/u};
for (const input of inputs) {
 const bytes = fs.readFileSync(input);
 const blob = createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 sources.push({file:path.basename(input),blob,license:'EJDict CC0-1.0 (verify source provenance before use)'});
 for (const line of bytes.toString('utf8').split(/\r?\n/)) {
  const i=line.indexOf('\t'); if(i<0) continue;
  const ja=line.slice(i+1).trim();
  if(!/[ぁ-んァ-ヶ一-龯]/u.test(ja)) continue;
  for (const w of line.slice(0,i).split(',').map(s=>s.trim())) {
   if(!/^[a-z]{3,}$/.test(w)||existing.has(w))continue;
   const row=pool.get(w)||{word:w,japaneseSource:[],sources:[],riskFlags:[],normalStatus:'pending',safeStatus:'pending'};
   if(!row.japaneseSource.includes(ja))row.japaneseSource.push(ja);
   if(!row.sources.includes(blob))row.sources.push(blob);
   for(const [flag,re] of Object.entries(riskPatterns))if(re.test(ja)&&!row.riskFlags.includes(flag))row.riskFlags.push(flag);
   pool.set(w,row);
  }
 }
}
const candidates=[...pool.values()].sort((a,b)=>a.word.localeCompare(b.word));
const counts={existing:existing.size,newCandidates:candidates.length,within3to7:candidates.filter(r=>r.word.length<=7).length,within3to10:candidates.filter(r=>r.word.length<=10).length,flagged:candidates.filter(r=>r.riskFlags.length).length};
fs.writeFileSync(out,JSON.stringify({schemaVersion:1,counts,sources,candidates},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(counts));
