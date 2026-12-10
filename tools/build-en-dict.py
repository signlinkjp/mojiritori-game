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
    tobacco, gambling or disease, judged from the word, the Japanese meaning it
    is shown with and its plain-English gloss.

Each row is  word|日本語|plain English|category  and rows are written in
frequency order, so the head of the list is what a player recognises first.
The build is a dev-time step; the generated file is committed and data.js is
built from it without Python.

Build 118 adds a second pass that takes the dictionary from 17,588 to 30,000:
a wider frequency band, WordNet headwords ejdict never listed (with the
Japanese WordNet lemma of the same sense), and the regular and irregular forms
of words already in the game.  A row is only written when it has a Japanese
meaning and an English gloss that pass the same Age 4+ rule, and every word
already in the game is skipped, so nothing that ships today can change.

    python3 tools/build-en-dict.py --ejdict /path/to/ejdict-all.tsv \
        --freq /path/to/en_full.txt [--cutoff 100000] [--out src/dict-en-large.txt]

    python3 tools/build-en-dict.py --ejdict /path/to/ejdict-all.tsv \
        --freq /path/to/en_full.txt --cutoff 300000 \
        --skip src/dict-en-large.txt --skip src/dict-en-extra.txt \
        --skip src/dict-en.txt --skip src/names-en.txt --wordnet-lemmas \
        --forms-from src/dict-en-large.txt --forms-from src/dict-en-extra.txt \
        --forms-from src/gloss-en.txt --limit 12412 --out src/dict-en-large2.txt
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
    r'地獄|悪魔|悪霊|暴力|いじめ|犯罪|刑務所|便所|便器|灰皿|人名|地名|国名|短縮形|略語|古語|廃語|'
    r'乳首|尻|精子|小便|大便|嘔吐|下痢|好色|淫|痴|倒錯|売女|妓|ポン引き')

STOP = set('''
the and for you are but not all can had her was one our out who why how its
his she him too any may own few nor per via yet
'''.split())

# Build 118 — the extra 12,412 words come from a wider frequency band and from
# WordNet itself, so the same Age 4+ rule has to hold for a word that ejdict
# does not describe: its Japanese WordNet lemma and its English gloss are both
# read.  Stems catch the inflected forms (killing, murders, raped) that the
# exact list cannot.
EN_BAD_STEM = tuple('''
kill murder rape fuck shit piss crap damn nigger nazi porn prostitut pedophil
cocaine heroin opium morphine cannabis masturb orgasm condom penis vagina
drunk alcohol booze tobacco cigar cigarette gambl casino bettor
'''.split())
EN_BAD_TEXT = re.compile(
    r'\b(kill\w*|murder\w*|blood\w*|dead|death\w*|corpse|grave|war|wars|'
    r'weapon\w*|gun|guns|rifle|pistol|bomb\w*|sword\w*|knife|knives|bullet\w*|'
    r'sex\w*|rape\w*|fuck\w*|shit\w*|piss\w*|nazi\w*|drug\w*|cocaine|'
    r'heroin|prostitut\w*|porn\w*|naked|nude|condom|penis|vagina|'
    r'wank\w*|masturbat\w*|asshole|arsehole|whore|slut|bastard|bitch\w*|'
    r'faggot\w*|nigg\w*|retard\w*|slave\w*|torture\w*|suicide|disease\w*|'
    r'drunk\w*|alcohol\w*|beer|wine|whisk\w*|vodka|cigar\w*|'
    r'tobacco|gambl\w*|casino|bet|bets|betting|hell|damn|devil|satan|demon|prison|'
    r'crime\w*|criminal|combat|weap\w*|warfare|warlike|warrior\w*|warship\w*|'
    r'wartime|gun\w*|naked\w*|enslav\w*|imprison\w*|bullshit|grapeshot|'
    r'shelling|hellfire|unsex|obscen\w*|vulgar\w*|derogator\w*|slur\w*|'
    r'profan\w*|offensive|foreplay|genital\w*|undress\w*|homosexual|lesbian\w*|'
    r'incest|molest\w*|excrement|urine|defecat\w*|feces|brothel\w*|'
    r'prostitut\w*|whore\w*|cocktail\w*|dickhead|dickie|cocksuck\w*|'
    r'fagot\w*|faggot\w*|darkie|coolie|poof|stripper|jockstrap|vulva|'
    r'assault\w*|bollock\w*|cum|nuke\w*)\b', re.I)

# Words that must not appear on an Age 4+ board at all, checked on the word
# itself as well as on the text shown with it.
EN_BAD_WORD = re.compile(
    r'^(ass|asshole|arse|arsehole|bastard|bitch|bollocks|boner|boob|boobs|'
    r'cock|cocks|cunt|dick|dicks|douche|faggot|fag|nigg\w*|piss|poop|porn|'
    r'pussy|rape\w*|retard|shit\w*|slut|tits|titties|twat|wank\w*|whore|'
    r'fuck\w*|cocaine|heroin|opium|morphine|cannabis|marijuana|hashish|'
    r'nazi|damn|hell|crap|pedophil\w*|prostitut\w*|shoot\w*|gun\w*|'
    r'pervert\w*|perv|sperm\w*|semen|pimp\w*|turd\w*|pee|vomit\w*|nipple\w*|'
    r'seduc\w*|lustful\w*|smoker|hooker\w*|harlot\w*|brothel\w*|moron\w*)$', re.I)

# A row is only written when its Japanese is a real word or short phrase: the
# ejdict entries that survive can still be a fragment (3寸), a bracket note
# (船尾楼[甲板]) or a numbered gloss (1.たわごと), and none of those belong on a
# player's screen.
JA_JUNK = re.compile(r'[0-9\[\]【】〔〕《》〈〉{}=<>|]|^[\s・、。,.]+$')


def bad_row(ja, gloss):
    return (not ja or JA_JUNK.search(ja) or len(ja) > 12
            or not gloss or not re.search(r'[a-zA-Z]', gloss))


def en_unsafe(word, meaning=''):
    """Age 4+ filter for every source: the word, its stem and any English text
    shown with it."""
    w = word.lower()
    if w in SAFETY_WORDS or w.startswith(EN_BAD_STEM) or EN_BAD_WORD.match(w):
        return True
    if EN_BAD_TEXT.search(w):
        return True
    if SAFETY_TEXT.search(meaning or '') or EN_BAD_TEXT.search(meaning or ''):
        return True
    return False


# Build 118 — the Age 4+ rule now reads the meaning the player is shown.
#
# It used to scan the whole ejdict entry, and Japanese entries carry many
# senses: 男(man) has 大砲 in a chess sense, 家族(family) has 血縁, 家(home) has
# 病人, 遊ぶ(play) has かけ事 and 砲火.  One character in any of those threw the
# everyday word out, which is why man, life, bad, family, fire and words were
# missing from the 17,588.  The word itself and the one meaning it is shown
# with are what an Age 4+ board sees, so those are what the rule now judges;
# the whole entry is still read for content that must never be shown at all.
HARD_BAN = re.compile(
    r'性器|性交|性的|陰部|陰茎|阴茎|膣|肛門|排泄|糞|尿|裸|ヌード|ポルノ|わいせつ|猥褻|'
    r'売春|買春|強姦|レイプ|痴漢|近親|妊娠|避妊|自慰|勃起|精液|射精|セックス|'
    r'処女|童貞|ジゴロ|不倫|情事|麻薬|薬物|大麻|コカイン|ヘロイン|覚醒剤|'
    r'殺人|殺害|殺す|刺殺|射殺|絞殺|死体|拷問|虐待|自殺|爆弾|テロ|撃|毒|'
    r'差別|蔑称|卑語|下品|同性愛|レズ|ホモ|オカマ|人種|国籍|'
    r'人名|地名|国名|短縮形|略語|古語|廃語')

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

# A part-of-speech label is not a meaning (名 means 名詞 in an ejdict line).
LABELS = set('名 形 副 動 助 前 接 間 感 数 代 他 自 他動 自動 名詞 動詞 形容詞'.split())


def clean_one(seg):
    core = re.search(r'『([^』]+)』', seg)
    if core and not GRAMMAR.search(core.group(1)):
        t = core.group(1)
        t = re.sub(r'〔[^〕]*〕|【[^】]*】|\[[^\]]*\]', '', t)
        t = re.sub(r'[（(][^）)]*[）)]', '', t)
        t = re.sub(r'^\s*\d+[.)．]\s*', '', t)
    else:
        t = re.sub(r'《[^》]*》', '', seg)
        t = re.sub(r'〈[^〉]*〉', '', t)
        t = re.sub(r'〔[^〕]*〕', '', t)   # 〔古〕〔俗〕: a label, not the meaning
        t = re.sub(r'【[^】]*】', '', t)
        t = re.sub(r'\[[^\]]*\]', '', t)  # 黄道帯[図]の
        t = re.sub(r'[（(][^）)]*[）)]', '', t)
        t = re.sub(r'\{[^}]*\}', '', t)
        t = re.sub(r'^\s*\d+[.)．]\s*', '', t)  # 1.たわごと
        lead = re.match(r'^(…|・|\s)+', t)
        if lead:
            t = t[lead.end():]
            t = re.sub(r'^[をにがはもとでへ]+', '', t)
        t = t.lstrip('を')
        t = t.split(';')[0].split('、')[0].split(',')[0].split('・')[0]
    t = re.sub(r'^[『』《》〈〉{}〔〕【】\[\]]+', '', t)
    t = re.sub(r'[『』《》〈〉{}〔〕【】\[\]]', '', t).strip(' .,;:・…')
    t = re.sub(r'^(に|を|が|は|と|で|へ)+', '', t)
    if not t or t in LABELS or not JA_OK.search(t) or GRAMMAR.search(t) or re.search(r'[0-9０-９]', t):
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


def read_skip(paths):
    """Words already in the game from an earlier file: a `word|…` row keeps
    its first field, and a plain list (src/dict-en.txt is one line of words)
    contributes every word it holds."""
    out = set()
    for path in paths or []:
        with open(path, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                if '|' in line:
                    out.add(line.split('|')[0].strip())
                else:
                    out.update(line.split())
    return out


def wordnet_rows(rank, cutoff, skip, omw, wn_lemmas):
    """Headwords that ejdict does not list (Build 118).

    WordNet names the word and defines it; the Japanese reading comes from the
    Japanese WordNet lemma of the same sense.  A sense that is a name of one
    particular person, place or company (an instance) is skipped, and so is a
    word whose Japanese or English text trips the Age 4+ filter.
    """
    rows = []
    seen = set()
    for lemma in wn_lemmas:
        word = lemma.lower()
        if word != lemma or not re.fullmatch(r'[a-z]{3,10}', word):
            continue
        if word in skip or word in seen or word in STOP:
            continue
        if rank.get(word, 10 ** 9) >= cutoff:
            continue
        if en_unsafe(word):
            continue
        cands = []
        for ss in wn.synsets(word):
            if any(l.name() == word for l in ss.lemmas()):
                cands.append((max(l.count() for l in ss.lemmas() if l.name() == word), ss))
        if not cands:
            continue
        cands.sort(key=lambda x: x[0], reverse=True)
        picked = None
        for count, ss in cands:
            if ss.instance_hypernyms():
                continue  # Shakespeare, Paris, Coca-Cola: a name, not a word
            gloss = shorten(ss.definition())
            ja = best_omw(omw.get(f'{ss.offset():08d}-{ss.pos()}', []), '')
            if not ja or not gloss:
                continue
            if en_unsafe(word, ja + ' ' + gloss):
                continue
            picked = (ss, ja, gloss)
            break
        if not picked:
            continue
        ss, ja, gloss = picked
        seen.add(word)
        rows.append((rank.get(word, 10 ** 9), word, ja, gloss, LEX_CAT.get(ss.lexname(), 'other')))
    return rows


def base_rows(paths):
    """The rows already in the game, so an inflected form can carry its base's
    Japanese meaning and ぶんるい (word|日本語|plain English|category)."""
    out = {}
    for path in paths or []:
        with open(path, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                p = line.split('|')
                if len(p) >= 3 and p[1]:
                    out.setdefault(p[0], (p[1], p[2], p[3] if len(p) > 3 else 'other'))
    return out


VOWELS = 'aeiou'

def forms_of(word):
    """The regular forms of an English word: -s, -ed, -ing, -er, -est.

    Spelling is the everyday school rule (stop → stopped, city → cities,
    make → making).  A form is only used when the frequency list attests it,
    so a rule that produced a non-word cannot add one.
    """
    out = {}
    n = len(word)
    def cvc(w):
        return (len(w) >= 3 and w[-1] not in VOWELS + 'wxy'
                and w[-2] in VOWELS and w[-3] not in VOWELS)
    if word.endswith(('s', 'x', 'z', 'ch', 'sh', 'o')):
        out[word + 'es'] = 'plural / -es form of ' + word
    if word.endswith('y') and n > 2 and word[-2] not in VOWELS:
        out[word[:-1] + 'ies'] = 'plural of ' + word
    out[word + 's'] = 'plural / -s form of ' + word
    if word.endswith('e'):
        out[word + 'd'] = 'past form of ' + word
    elif word.endswith('y') and n > 2 and word[-2] not in VOWELS:
        out[word[:-1] + 'ied'] = 'past form of ' + word
    else:
        out[word + 'ed'] = 'past form of ' + word
        if cvc(word):
            out[word + word[-1] + 'ed'] = 'past form of ' + word
    if word.endswith('ie'):
        out[word[:-2] + 'ying'] = '-ing form of ' + word
    elif word.endswith('e') and not word.endswith(('ee', 'oe', 'ye')):
        out[word[:-1] + 'ing'] = '-ing form of ' + word
    else:
        out[word + 'ing'] = '-ing form of ' + word
        if cvc(word):
            out[word + word[-1] + 'ing'] = '-ing form of ' + word
    if 3 <= n <= 6:
        if word.endswith('e'):
            out[word + 'r'] = 'comparative of ' + word
            out[word + 'st'] = 'superlative of ' + word
        elif word.endswith('y') and word[-2] not in VOWELS:
            out[word[:-1] + 'ier'] = 'comparative of ' + word
            out[word[:-1] + 'iest'] = 'superlative of ' + word
        else:
            out[word + 'er'] = 'comparative of ' + word
            out[word + 'est'] = 'superlative of ' + word
    return {k: v for k, v in out.items() if 3 <= len(k) <= 10 and k != word}


def irregular_rows(rank, skip, bases, ejdict_words):
    """Irregular forms the spelling rules cannot produce (Build 118).

    children, men, women, feet, went, said, made, took: the base is in the game
    and WordNet's morphy resolves the form back to it, so the form carries the
    base's Japanese meaning and says what it is.  A form that is a word in its
    own right (WordNet lists it, or ejdict defines it as its own headword) is
    left to the headword pass above.
    """
    # morphy resolves most irregular forms (said -> say); these it does not,
    # because the form is also a word of its own (ate, teeth, mice).
    IRREGULAR = {
        'children': 'child', 'men': 'man', 'women': 'woman', 'feet': 'foot',
        'teeth': 'tooth', 'mice': 'mouse', 'geese': 'goose', 'oxen': 'ox',
        'dice': 'die', 'lice': 'louse', 'people': 'person', 'ate': 'eat',
        'drank': 'drink', 'sang': 'sing', 'rang': 'ring', 'swam': 'swim',
        'began': 'begin', 'drove': 'drive', 'rode': 'ride', 'rose': 'rise',
        'wrote': 'write', 'spoke': 'speak', 'broke': 'break', 'woke': 'wake',
        'chose': 'choose', 'froze': 'freeze', 'stole': 'steal', 'hid': 'hide',
        'bit': 'bite', 'shone': 'shine', 'wove': 'weave', 'tore': 'tear',
    }
    PLURAL = set('''
children men women feet teeth mice geese oxen dice lice people
cacti fungi nuclei radii alumni larvae formulae antennae
'''.split())
    rows = []
    seen = set()
    for form in ejdict_words:
        if form in skip or form in seen or form in bases:
            continue
        if not re.fullmatch(r'[a-z]{3,10}', form):
            continue
        if rank.get(form, 10 ** 9) >= 200000:
            continue
        base = IRREGULAR.get(form) or (wn.morphy(form) or wn.morphy(form, 'n')
                                       or wn.morphy(form, 'v') or wn.morphy(form, 'a'))
        if not base or base == form or base not in bases:
            continue
        ja, gloss, cat = bases[base]
        if not ja or en_unsafe(form, ja):
            continue
        if form in PLURAL:
            label = 'plural of ' + base
        elif any(ss.pos() == 'v' for ss in wn.synsets(base)):
            label = 'past / participle form of ' + base
        else:
            continue
        seen.add(form)
        rows.append((rank[form], form, ja, label,
                     cat if cat in CATS else 'other'))
    return rows


def inflected_rows(rank, skip, bases, taken):
    """Forms of words the game already has (Build 118).

    A form is added when the frequency list has seen it (so it is a real word),
    the base is in the game with a Japanese meaning, and the word is not a
    WordNet headword of its own — those are added as headwords above, with a
    definition of their own.  `taken` holds the words already written, so the
    same form cannot arrive twice (says is both a plural and a 3rd person).
    """
    rows = []
    seen = set(taken)
    for word, (ja, gloss, cat) in bases.items():
        if not ja or not re.fullmatch(r'[a-z]{3,10}', word):
            continue
        for form, label in forms_of(word).items():
            if form in skip or form in seen or form in bases:
                continue
            if form not in rank or rank[form] >= 200000:
                continue
            if en_unsafe(form, ja):
                continue
            seen.add(form)
            rows.append((rank[form], form, ja, label,
                         cat if cat in CATS else 'other'))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ejdict', required=True)
    ap.add_argument('--freq', required=True)
    ap.add_argument('--cutoff', type=int, default=100000)
    ap.add_argument('--out', required=True)
    ap.add_argument('--skip', action='append', default=[],
                    help='a file whose first field is a word already in the game')
    ap.add_argument('--wordnet-lemmas', action='store_true',
                    help='also add WordNet headwords that ejdict does not list')
    ap.add_argument('--limit', type=int, default=0,
                    help='write at most this many rows (frequency order)')
    ap.add_argument('--forms-from', action='append', default=[],
                    help='a row file (word|日本語|English|category) whose words '
                         'get their regular inflected forms added')
    args = ap.parse_args()
    extra = read_skip(args.skip)

    rank = read_frequency(args.freq)
    wn_lemmas = set(l.lower() for l in wn.all_lemma_names())
    ejdict_words = set()

    # OMW Japanese lemmas per synset:  02084071-n<TAB>jpn:lemma<TAB>イヌ
    omw = load_omw()

    rows = []
    seen = set(extra)
    stats = {'cand': 0, 'freq': 0, 'wordnet': 0, 'infl': 0, 'safety': 0,
             'ja': 0, 'gloss': 0, 'kept': 0}

    with open(args.ejdict, encoding='utf-8') as f:
        for line in f:
            if '\t' not in line:
                continue
            word, meaning = line.rstrip('\n').split('\t', 1)
            if ',' in word or not re.fullmatch(r'[a-z]{3,10}', word):
                continue
            ejdict_words.add(word)
            stats['cand'] += 1
            if word in extra:
                stats['skip'] = stats.get('skip', 0) + 1
                continue
            if word in seen or word in STOP or word in SAFETY_WORDS:
                stats['safety'] += 1
                continue
            if rank.get(word, 10 ** 9) >= args.cutoff:
                stats['freq'] += 1
                continue
            if word not in wn_lemmas:
                stats['wordnet'] += 1
                continue
            if HARD_BAN.search(meaning):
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
            if en_unsafe(word, ja + ' ' + gloss):
                stats['safety'] += 1
                continue

            seen.add(word)
            rows.append((rank.get(word, 10 ** 9), word, ja, gloss, cat))
            stats['kept'] += 1

    if args.wordnet_lemmas:
        wn_rows = wordnet_rows(rank, args.cutoff, seen, omw, wn_lemmas)
        stats['wn_lemmas'] = len(wn_rows)
        rows.extend(wn_rows)
        seen.update(r[1] for r in wn_rows)

    before = len(rows)
    rows = [r for r in rows if not bad_row(r[2], r[3])]
    stats['row_junk'] = before - len(rows)

    if args.forms_from:
        bases = base_rows(args.forms_from)
        for _, w, ja, gl, cat in rows:
            bases.setdefault(w, (ja, gl, cat))
        irregular = irregular_rows(rank, seen, bases, ejdict_words)
        stats['irregular'] = len(irregular)
        f_rows = irregular + inflected_rows(rank, seen, bases, seen | {r[1] for r in irregular})
        f_rows = [r for r in f_rows if not bad_row(r[2], r[3])]
        f_rows.sort(key=lambda r: (r[0], r[1]))
        stats['forms'] = len(f_rows)
        if args.limit:
            f_rows = f_rows[:max(0, args.limit - len(rows))]
        rows.extend(f_rows)
        stats['forms_kept'] = len(f_rows)

    rows.sort(key=lambda r: (r[0], r[1]))
    if args.limit and not args.forms_from:
        rows = rows[:args.limit]
    with open(args.out, 'w', encoding='utf-8') as f:
        f.write('# English dictionary — generated by tools/build-en-dict.py\n')
        f.write('# word|日本語|plain English|category   (in frequency order)\n')
        f.write('# Sources: ejdict-hand (public domain), WordNet 3.0, Japanese WordNet (OMW), FrequencyWords\n')
        if args.wordnet_lemmas:
            f.write('# Build 118: the words added after 17,588 (ejdict tail + WordNet headwords)\n')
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
