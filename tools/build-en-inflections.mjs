import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildInflectionRows } from './en-inflections.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if(args.length!==3) throw Error('Usage: node tools/build-en-inflections.mjs AGID WORDNIK OUTPUT.txt');
function pinned(file, sha){
  const b=fs.readFileSync(file);
  if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha) throw Error('Pinned source hash mismatch: '+file);
  return b.toString('utf8');
}
const agid=pinned(args[0],'531c9d02690a4d0f40ab226410c4c4edc9c753f7');
const wordnik=pinned(args[1],'06064b4a57884842eaabb8a996656ee84d22260d');
const data=fs.readFileSync(path.join(root,'data.js'),'utf8');
const pack=JSON.parse(data.match(/^const MR_EN_PACK = (".*");$/m)[1]).split('\n').slice(0,17695).join('\n');
if(pack.split('\n').length!==17695) throw Error('Phase A baseline missing');
const rows=buildInflectionRows(pack,agid,wordnik);
const header='# Phase B: automatically screened grammatical forms; draft, full linguistic review pending.\n# Sources: AGID infl.txt (Kevin Atkinson), Wordnik wordlist (MIT); see english-lexicon-notices.txt.\n# word|Japanese grammatical explanation|English grammatical explanation|category\n';
fs.writeFileSync(args[2],header+rows.map(x=>x.row.join('|')).join('\n')+'\n',{flag:'wx'});
console.log('Generated',rows.length,'draft entries');
