// AGID and Wordnik cross-checked forms; meanings refer explicitly to the existing base sense.
// Automatic filters are not a human review or a guarantee of child suitability.
function buildInflectionRows(pack, agid, wordnik) {
  const existing = new Map(pack.split('\n').map(x=>{const r=x.split('\t');return [r[0],r];}));
  const known = new Set(wordnik.split(/\r?\n/).map(x=>x.replace(/^"|"$/g,'')));
  const nounCats = new Set(['a','f','l','n','p','t','i']);
  const catName = {a:'animal',f:'food',l:'plant',n:'nature',p:'place',t:'thing',i:'time',c:'action'};
  const badWord = /^(?:kill|murder|blood|sex|porn|rape|dead|death|gun|weapon|warfare|shoot|sword|knife|maim|suicid|fuck|shit|damn|bitch|whore|drug|cocaine|heroin|opium|nazi|tobacco|cigar|cannabis|gambl|casino|alcohol|whisk|vodka|beer|wines?|bomb|ass(?:es|hole)?$)/i;
  const badGloss = /殺|死|血|銃|砲|爆弾|戦争|戦闘|拷問|虐待|自殺|性器|性交|性的|陰部|肛門|排泄|糞|尿|ヌード|ポルノ|猥褻|売春|強姦|レイプ|痴漢|避妊|自慰|セックス|麻薬|薬物|大麻|酒|アルコール|タバコ|煙草|賭博|カジノ|病気|癌|地獄|悪魔|暴力|犯罪|刑務所|差別|蔑称|古語|廃語|\b(?:kill(?:ing|ed)?|murder|death|dead|blood|weapon|gun|sex(?:ual)?|rape|porn|suicide|drug|cocaine|heroin|tobacco|gambling|alcohol|beer|wine|whiskey|vodka|disease|cancer|devil|violent|violence|criminal|slang|derogatory|offensive|archaic)\b/i;
  const candidates = new Map(), ambiguous = new Set();
  const labels = {
    plural:['複数形','plural of'], past:['過去形','past tense of'],
    participle:['過去分詞','past participle of'], pastBoth:['過去形・過去分詞','past tense and past participle of'],
    ing:['現在分詞・動名詞','-ing form of'], third:['三人称単数現在形','third-person singular present of'],
  };
  for(const line of agid.split(/\r?\n/)) {
    const m = /^([a-z]+) ([NV]): (.+)$/.exec(line);
    if(!m) continue;
    const [,base,pos,forms] = m, r = existing.get(base);
    if(!r || !r[1] || !r[2] || !/^[a-z]{3,10}$/.test(base) || badWord.test(base) || badGloss.test(r[1]+' '+r[2])) continue;
    if(pos==='N' && !nounCats.has(r[3]))continue;
    if(pos==='V' && (r[3]!=='c' || !/(?:する|く|ぐ|す|つ|ぬ|ぶ|む|る|う)$/.test(r[1]) || /^(?:a|an|the|one|act|action|process)\s/i.test(r[2])))continue;
    const slots=forms.split(' | ');
    const kinds=pos==='N'&&slots.length===1?['plural']:pos==='V'&&slots.length===3?['pastBoth','ing','third']:pos==='V'&&slots.length===4?['past','participle','ing','third']:null;
    if(!kinds)continue;
    for(let i=0;i<slots.length;i++){
      const word=slots[i];
      if(!/^[a-z]{3,10}$/.test(word)||existing.has(word)||!known.has(word)||badWord.test(word))continue;
      const kind=kinds[i], [j,e]=labels[kind];
      const row=[word,r[1]+'（'+base+'の'+j+'）',e+' '+base+' — '+r[2],catName[r[3]]];
      if(row.some(x=>!x||/[|\t\r\n]/.test(x)))continue;
      const prev=candidates.get(word);
      if(prev&&(prev.base!==base||prev.kind!==kind)){ambiguous.add(word);continue;}
      candidates.set(word,{word,base,kind,row});
    }
  }
  return [...candidates.values()].filter(x=>!ambiguous.has(x.word)).sort((a,b)=>a.word.localeCompare(b.word,'en'));
}

export { buildInflectionRows };
