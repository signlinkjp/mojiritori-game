#!/usr/bin/env python3
"""Builds src/dict-en-c10n.txt — the words that take the English dictionary
past 35,000.

The input is the C10-M review queue (audit/c10m-ejdict-*.tsv): every headword
the bundled CC0 EJDict has that the shipped dictionary does not, with its
original ejdict meaning.  Nothing in the queue is shipped as it stands; each
row is read again here and written only when it passes

  * 3–13 lowercase letters, one word (the 7×7 board reads up to 13 through a
    single turn),
  * a natural Japanese meaning (the first everyday sense of the ejdict entry,
    not a grammar label, a fragment or a bracketed note),
  * a plain-English gloss from WordNet, so the English player gets a real
    explanation,
  * the Age 4+ rule on the word, on the Japanese shown and on the gloss,
  * and it is not already in the game.

Rows are word|日本語|plain English|category, in frequency order, so the head of
the appended block is the words a player is most likely to meet.

    NLTK_DATA=... python3 tools/build-en-dict-c10n.py \
        --queue audit --freq /path/to/en_full.txt \
        --skip src/dict-en-large.txt --skip src/dict-en-large2.txt \
        --skip src/dict-en-c10l.txt --out src/dict-en-c10n.txt
"""
import argparse
import glob
import importlib.util
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('bed', os.path.join(HERE, 'build-en-dict.py'))
bed = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bed)

# The staging file the model reviewed (audit/c10m-reviewed-staged.txt) is the
# same row shape; its words are integrated from src/dict-en-c10m.txt, so they
# are already in the game when this builder runs and fall out as duplicates.

# ejdict marks a whole entry as unsuitable before we ever read it: 《差別表現》
# 《俗》《古》 and the like.  The queue's own "flagged" column carries that
# judgement, but a flagged row is only skipped when the mark is one of these;
# a bare 《名》/《形》 entry marked flagged for another reason is reviewed again.
BAD_MARK = re.compile(r'《(差別|蔑称|卑語|下品|俗語|隠語|古語|廃語|詩)|差別表現|' 
                      r'性器|性交|陰部|肛門|売春|強姦|麻薬|覚醒剤')

# A meaning left as a fragment by the ejdict bracket removal (its opening
# parenthesis or 「…」 went away) cannot be shown to a player.
JA_FRAGMENT = re.compile(r'[)）」』]|意を表す|の意$|^[・、。,\s]+$')
# WordNet definitions carry editorial leftovers ("deserving or inciting pity;
# ; ; - Galsworthy"), which are cut away rather than shown.
GLOSS_TAIL = re.compile(r'\s*;\s*;\s*;.*$|\s+-\s+[A-Z][\w.]*(\s+\w+\.?)*$')

# The shared Age 4+ rule catches war, weapons, death, drugs and sex by stem.
# The EJDict tail names them in words the older list never met, so the same
# rule is read once more with those words before a row is written.
C10N_BAD_TEXT = re.compile(
    r'\b(battle\w*|warrior\w*|warfare|blade|blades|switchblade|pocketknife|'
    r'explosive\w*|nitroglycer\w*|tnt|crucifix\w*|crucif\w*|execut\w*|'
    r'sadis\w*|masoch\w*|adulter\w*|erotic\w*|sensual\w*|incarcerat\w*|'
    r'imprison\w*|guilt\w*|criminal\w*|sin\b|witch\w*|corpse\w*|'
    r'murder\w*|suicid\w*|tortur\w*|abattoir|slaughter\w*|suppositor\w*|'
    r'gantlet|belliger\w*|deadly|deadliness|conscript\w*)\b', re.I)
C10N_BAD_JAPANESE = re.compile(
    r'戦場|戦線|戦争|戦闘|兵器|武器|刀剣|ナイフ|銃|爆発|爆弾|爆薬|死刑|磔|処刑|'
    r'拷問|虐待|自殺|殺|死体|死人|血|麻薬|覚醒剤|売春|強姦|性欲|変態|性的|陰部|'
    r'罪状|投獄|刑務|奴隷|悪魔|地獄|笞刑|座薬|徴兵|好戦|致命')


def clean_full(seg):
    """bed.clean_one without its 12-character cut, so a meaning that is a long
    phrase can be recognised (and dropped) instead of truncated mid-word."""
    core = re.search(r'『([^』]+)』', seg)
    if core and not bed.GRAMMAR.search(core.group(1)):
        t = core.group(1)
        t = re.sub(r'〔[^〕]*〕|【[^】]*】|\[[^\]]*\]', '', t)
        t = re.sub(r'[（(][^）)]*[）)]', '', t)
        t = re.sub(r'^\s*\d+[.)．]\s*', '', t)
    else:
        t = re.sub(r'《[^》]*》', '', seg)
        t = re.sub(r'〈[^〉]*〉', '', t)
        t = re.sub(r'〔[^〕]*〕', '', t)
        t = re.sub(r'【[^】]*】', '', t)
        t = re.sub(r'\[[^\]]*\]', '', t)
        t = re.sub(r'[（(][^）)]*[）)]', '', t)
        t = re.sub(r'\{[^}]*\}', '', t)
        t = re.sub(r'^\s*\d+[.)．]\s*', '', t)
        lead = re.match(r'^(…|・|\s)+', t)
        if lead:
            t = t[lead.end():]
            t = re.sub(r'^[をにがはもとでへ]+', '', t)
        t = t.lstrip('を')
        t = t.split(';')[0].split('、')[0].split(',')[0].split('・')[0]
    t = re.sub(r'^[『』《》〈〉{}〔〕【】\[\]]+', '', t)
    t = re.sub(r'[『』《》〈〉{}〔〕【】\[\]]', '', t).strip(' .,;:・…')
    t = re.sub(r'^(に|を|が|は|と|で|へ)+', '', t)
    if not t or t in bed.LABELS or not bed.JA_OK.search(t) or bed.GRAMMAR.search(t) or re.search(r'[0-9０-９]', t):
        return ''
    return t


def clean_ej_full(meaning):
    for seg in meaning.split(' / '):
        s = seg.strip()
        if not s or s.startswith('='):
            continue
        t = clean_full(s)
        if t:
            return t
    return ''


def tidy_gloss(text):
    return GLOSS_TAIL.sub('', text).strip(' ,;:-') or text


def load_existing(paths):
    return bed.read_skip(paths)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--queue', required=True, help='directory of audit/c10m-ejdict-*.tsv')
    ap.add_argument('--freq', required=True)
    ap.add_argument('--skip', action='append', default=[])
    ap.add_argument('--out', required=True)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--report', default='')
    args = ap.parse_args()

    rank = bed.read_frequency(args.freq)
    omw = bed.load_omw()
    from nltk.corpus import wordnet as wn
    lemmas = set(l.lower() for l in wn.all_lemma_names())
    skip = load_existing(args.skip)

    stats = {k: 0 for k in (
        'rows', 'flagged', 'mark', 'dup', 'word', 'safety_entry', 'ja',
        'wordnet', 'gloss', 'safety', 'junk', 'kept')}
    rows = []
    seen = set()

    files = sorted(glob.glob(os.path.join(args.queue, 'c10m-ejdict-*.tsv')))
    if not files:
        sys.exit('no queue files under ' + args.queue)
    for path in files:
        with open(path, encoding='utf-8') as f:
            for line in f:
                if line.startswith('#') or not line.strip():
                    continue
                p = line.rstrip('\n').split('\t')
                if len(p) < 3 or p[0] == 'word':
                    continue
                word, meaning, status = p[0], p[1], p[2]
                stats['rows'] += 1
                if status == 'flagged':
                    stats['flagged'] += 1
                    if BAD_MARK.search(meaning):
                        stats['mark'] += 1
                        continue
                if not re.fullmatch(r'[a-z]{3,13}', word):
                    stats['word'] += 1
                    continue
                if word in skip or word in seen:
                    stats['dup'] += 1
                    continue
                if bed.HARD_BAN.search(meaning):
                    stats['safety_entry'] += 1
                    continue
                ja = clean_ej_full(meaning)
                if not ja or len(ja) > 12 or JA_FRAGMENT.search(ja):
                    stats['ja'] += 1
                    continue
                if word not in lemmas:
                    stats['wordnet'] += 1
                    continue
                ss, matched = bed.synset_for(word, ja, omw)
                if ss is None or ss.instance_hypernyms():
                    stats['gloss'] += 1
                    continue
                gloss = bed.shorten(tidy_gloss(ss.definition()))
                if not gloss:
                    stats['gloss'] += 1
                    continue
                if (bed.en_unsafe(word, ja + ' ' + gloss)
                        or C10N_BAD_TEXT.search(gloss)
                        or C10N_BAD_JAPANESE.search(ja)):
                    stats['safety'] += 1
                    continue
                if bed.bad_row(ja, gloss):
                    stats['junk'] += 1
                    continue
                cat = bed.LEX_CAT.get(ss.lexname(), 'other')
                seen.add(word)
                rows.append((rank.get(word, 10 ** 9), word, ja, gloss, cat))
                stats['kept'] += 1

    rows.sort(key=lambda r: (r[0], r[1]))
    if args.limit:
        rows = rows[:args.limit]

    with open(args.out, 'w', encoding='utf-8') as f:
        f.write('# English dictionary C10-N — generated by tools/build-en-dict-c10n.py\n')
        f.write('# Sources: EJDict (CC0) meanings + WordNet 3.0 definitions\n')
        for _, w, ja, gl, cat in rows:
            f.write(f'{w}|{ja}|{gl}|{cat}\n')

    print(f'wrote {args.out}: {len(rows)} rows')
    for k, v in stats.items():
        print(f'  {k}: {v}')
    if args.report:
        with open(args.report, 'w', encoding='utf-8') as f:
            f.write(f'{len(rows)} rows\n')
            for k, v in stats.items():
                f.write(f'{k}\t{v}\n')


if __name__ == '__main__':
    main()
