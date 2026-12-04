#!/usr/bin/env python3
"""Builds src/dict-en-large.txt — the everyday English dictionary.

Sources (all reusable, no attribution required in the app beyond this note):
  ejdict-hand   English-Japanese dictionary, Public Domain / No Copyright
                https://github.com/kujirahand/EJDict  (src/a.txt … src/z.txt)
  WordNet 3.0   definitions, part of speech and sense frequency (Princeton,
                WordNet licence)
  OMW 1.4 ja    Japanese lemmas per synset (Japanese WordNet, CC BY 3.0)
  FrequencyWords en_full.txt  word frequency from OpenSubtitles 2018
                (hermitdave/FrequencyWords, CC BY-SA 4.0) — used only to keep
                everyday words and drop the long tail.

A word is kept only when it is
  * 3–10 lowercase letters, one word, inside the most common 100,000 English
    words,
  * present in WordNet (so it has a real English definition),
  * not an inflected form of a shorter dictionary word (running, dogs, bigger),
  * not a function word, name, abbreviation or archaic entry,
  * Age 4+ safe: nothing about sex, violence, weapons, death, drugs, alcohol,
    tobacco, gambling or disease, judged from the word and its Japanese entry.

Each row is  word|日本語|plain English|category  and rows are written in
frequency order, so the head of the list is what a player recognises first.
The build is a dev-time step; the generated file is committed and data.js is
built from it without Python.

    python3 tools/build-en-dict.py --ejdict /path/to/ejdict-all.tsv \
        --freq /path/to/en_full.txt [--cutoff 100000] [--out src/dict-en-large.txt]
"""
import argparse
import re
import sys

try:
    from nltk.corpus import wordnet as wn
except ImportError:  # pragma: no cover
    sys.exit('This tool needs nltk + wordnet + omw-1.4: pip install nltk && '
             'python3 -m nltk.downloader wordnet omw-1.4')

CATS = ['animal', 'food', 'plant', 'nature', 'person', 'action', 'feeling',
        'place', 'thing', 'body', 'time', 'skill', 'other']

SAFETY_WORDS = set('''
gigolo virgin virginity condom erotic sensual orgasm vibrator prostitute
molest freak rummy ashtray
gun guns rifle pistol cannon bomb bombs sword knife knives weapon weapons bullet
missile war wars kill kills killed killer murder blood bloody dead die dies died
death sex sexy porn naked nude rape raped rapist penis vagina anus butt slut bitch
bastard crap shit piss fuck fucked fucking damn hell devil satan demon nazi
beer wines wine whisky whiskey vodka rum gin ale brandy cigar cigarette tobacco
drug drugs dope cocaine heroin opium morphine narcotic hashish cannabis
casino gamble gambling bet bets betting
maim maimed maiming maims
'''.split())

SAFETY_TEXT = re.compile(
    r'俗|卑|差別|蔑称|殺|死|血|銃|砲|爆弾|テロ|戦争|戦闘|拷問|虐待|自殺|'
    r'性器|性交|性的|陰部|陰茎|阴茎|膣|肛門|排泄|糞|尿|裸|ヌード|ポルノ|わいせつ|猥褻|'
    r'売春|買春|強姦|レイプ|痴漢|近親|妊娠|避妊|自慰|勃起|精液|射精|セックス|'
    r'処女|童貞|ジゴロ|男めかけ|不倫|情事|なぐ|殴|不具|'
    r'麻薬|薬物|大麻|コカイン|ヘロイン|覚醒剤|'
    r'酒|アルコール|ビール|ワイン|ウイスキー|ウォッカ|タバコ|煙草|喫煙|'
    r'ギャンブル|賭|カジノ|パチンコ|'
    r'病気|病|癌|ガン|エイズ|'
    r'地獄|悪魔|悪霊|暴力|いじめ|犯罪|刑務所|便所|便器|灰皿|人名|地名|国名|短縮形|略語|古語|廃語')

STOP = set('''
the and for you are but not all can had her was one our out who why how its
his she him too any may own few nor per via yet
'''.split())

LEX_CAT = {
    'noun.animal': 'animal', 'noun.food': 'food', 'noun.plant': 'plant',
    'noun.location': 'place', 'noun.body': 'body', 'noun.person': 'person',
    'noun.time': 'time', 'noun.act': 'action', 'noun.feeling': 'feeling',
    'noun.object': 'nature', 'noun.substance': 'nature',
    'verb.motion': 'action', 'verb.contact': 'action', 'verb.creation': 'action',
    'verb.change': 'action', 'verb.social': 'action', 'verb.communication': 'action',
    'verb.consumption': 'action', 'verb.competition': 'action',
    'verb.possession': 'action', 'verb.emotion': 'feeling', 'verb.perception': 'feeling',
}

KATA = re.compile(r'^[ァ-ヶー・\s]+$')
JA_OK = re.compile(r'[ぁ-んァ-ヶ一-龠]')
JA_CLEAN = re.compile(r'[\s\d.,;:]+')


def read_frequency(path):
    rank = {}
    with open(path, encoding='utf-8') as f:
        for i, line in enumerate(f):
            p = line.split()
            if p and p[0].lower() not in rank:
                rank[p[0].lower()] = i
    return rank


GRAMMAR = re.compile(r'の過去|の複数|の短縮|^to\+|\+名|\+形|節$|形$|文$|句$|^that|^[a-zA-Z0-9+ ]+$')


def clean_one(seg):
    core = re.search(r'『([^』]+)』', seg)
    if core and not GRAMMAR.search(core.group(1)):
        t = core.group(1)
    else:
        t = re.sub(r'《[^》]*》', '', seg)
        t = re.sub(r'〈[^〉]*〉', '', t)
        t = re.sub(r'[（(][^）)]*[）)]', '', t)
        t = re.sub(r'\{[^}]*\}', '', t)
        lead = re.match(r'^(…|・|\s)+', t)
        if lead:
            t = t[lead.end():]
            t = re.sub(r'^[をにがはもとでへ]+', '', t)
        t = t.lstrip('を')
        t = t.split(';')[0].split('、')[0].split(',')[0]
    t = re.sub(r'[『』《》〈〉{}]', '', t).strip(' .,;:・…')
    if not t or not JA_OK.search(t) or GRAMMAR.search(t):
        return ''
    return t[:12]


def clean_ej(meaning):
    """First everyday Japanese meaning of an ejdict entry.  Grammar labels
    (seeの過去, that節, +to名) are skipped, not shown to a player."""
    for seg in meaning.split(' / '):
        s = seg.strip()
        if not s or s.startswith('='):
            continue
        t = clean_one(s)
        if t:
            return t
    return ''


def synset_for(word, ej, omw):
    """The sense to explain the word with.

    The ejdict entry is the anchor: when a sense's Japanese WordNet lemmas
    share a character with it (lid ふた ↔ ふた), that sense is the one the
    Japanese reader has in mind, and its English definition is shown with it.
    Otherwise the most-used sense (SemCor lemma counts) wins.  Only an exact
    lowercase lemma counts, so WASP the acronym cannot stand in for wasp the
    insect."""
    cands = []
    for ss in wn.synsets(word):
        for lem in ss.lemmas():
            if lem.name() == word:
                cands.append((lem.count(), ss))
    if not cands:
        return None, False
    if ej:
        scored = []
        for count, ss in cands:
            lemmas = omw.get(f'{ss.offset():08d}-{ss.pos()}', [])
            share = max((len(set(ej) & set(x)) for x in lemmas), default=0)
            scored.append((share, count, ss))
        share, count, ss = max(scored, key=lambda x: (x[0], x[1]))
        if share > 0:
            return ss, True
    count, ss = max(cands, key=lambda x: x[0])
    return ss, False


def best_omw(lemmas, ej):
    """Japanese WordNet lemma closest to the ejdict meaning."""
    lemmas = [x for x in lemmas if x and JA_OK.search(x) and len(x) <= 10]
    if not lemmas:
        return ''
    def score(x):
        shared = len(set(x) & set(ej)) if ej else 0
        return (shared, 0 if KATA.match(x) else 1, -len(x))
    lemmas.sort(key=score, reverse=True)
    return lemmas[0]


def shorten(text, limit=70):
    text = re.sub(r'\s+', ' ', text).strip().rstrip('.')
    if len(text) <= limit:
        return text
    cut = text[:limit]
    sp = cut.rfind(' ')
    if sp > 40:
        cut = cut[:sp]
    return cut.rstrip(' ,;:-') + '…'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ejdict', required=True)
    ap.add_argument('--freq', required=True)
    ap.add_argument('--cutoff', type=int, default=100000)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    rank = read_frequency(args.freq)
    wn_lemmas = set(l.lower() for l in wn.all_lemma_names())

    # OMW Japanese lemmas per synset:  02084071-n<TAB>jpn:lemma<TAB>イヌ
    omw = load_omw()

    rows = []
    seen = set()
    stats = {'cand': 0, 'freq': 0, 'wordnet': 0, 'infl': 0, 'safety': 0,
             'ja': 0, 'gloss': 0, 'kept': 0}

    with open(args.ejdict, encoding='utf-8') as f:
        for line in f:
            if '\t' not in line:
                continue
            word, meaning = line.rstrip('\n').split('\t', 1)
            if ',' in word or not re.fullmatch(r'[a-z]{3,10}', word):
                continue
            stats['cand'] += 1
            if word in seen or word in STOP or word in SAFETY_WORDS:
                stats['safety'] += 1
                continue
            if rank.get(word, 10 ** 9) >= args.cutoff:
                stats['freq'] += 1
                continue
            if word not in wn_lemmas:
                stats['wordnet'] += 1
                continue
            if SAFETY_TEXT.search(meaning):
                stats['safety'] += 1
                continue
            base = wn.morphy(word)
            if base and base != word and base in wn_lemmas and len(base) >= 3:
                stats['infl'] += 1
                continue

            ej = clean_ej(meaning)
            ss, matched = synset_for(word, ej, omw)
            if ss is None:
                stats['gloss'] += 1
                continue
            gloss = shorten(ss.definition())
            if not gloss:
                stats['gloss'] += 1
                continue
            cat = LEX_CAT.get(ss.lexname(), 'other')
            ja = ej if (matched and ej) else (best_omw(omw.get(f'{ss.offset():08d}-{ss.pos()}', []), ej) or ej)
            if ja and KATA.match(ja) and ej and not KATA.match(ej):
                ja = ej  # a native word in ejdict beats a loanword in OMW
            if not ja:
                ja = ej
            if not ja or not JA_OK.search(ja):
                stats['ja'] += 1
                continue

            seen.add(word)
            rows.append((rank.get(word, 10 ** 9), word, ja, gloss, cat))
            stats['kept'] += 1

    rows.sort(key=lambda r: (r[0], r[1]))
    with open(args.out, 'w', encoding='utf-8') as f:
        f.write('# English dictionary — generated by tools/build-en-dict.py\n')
        f.write('# word|日本語|plain English|category   (in frequency order)\n')
        f.write('# Sources: ejdict-hand (public domain), WordNet 3.0, Japanese WordNet (OMW), FrequencyWords\n')
        for _, word, ja, gloss, cat in rows:
            f.write(f'{word}|{ja}|{gloss}|{cat}\n')

    print(f'{args.out}: {len(rows)} words')
    print('stats', stats)
    from collections import Counter
    print(Counter(r[4] for r in rows).most_common())
    print('by length', Counter(len(r[1]) for r in rows).most_common())


def load_omw():
    """Reads OMW Japanese lemmas out of the nltk_data zip (or an unpacked dir)."""
    import nltk, os, zipfile
    candidates = []
    for base in list(nltk.data.path) + [os.environ.get('NLTK_DATA', '')]:
        if not base:
            continue
        for name in ('omw-1.4.zip', 'omw-1.4'):
            candidates.append(os.path.join(base, 'corpora', name))
    path = next((p for p in candidates if os.path.exists(p)), None)
    if not path:
        return {}
    text = None
    if os.path.isdir(path):
        p = os.path.join(path, 'jpn', 'wn-data-jpn.tab')
        if os.path.exists(p):
            text = open(p, encoding='utf-8').read()
    else:
        with zipfile.ZipFile(path) as z:
            name = next((n for n in z.namelist() if n.endswith('jpn/wn-data-jpn.tab')), None)
            if name:
                text = z.read(name).decode('utf-8')
    out = {}
    if not text:
        return out
    for line in text.split('\n'):
        p = line.split('\t')
        if len(p) >= 3 and p[1] == 'jpn:lemma':
            v = re.sub(r'[+＋]する$', '', p[2].strip())
            out.setdefault(p[0], []).append(v)
    return out


if __name__ == '__main__':
    main()
