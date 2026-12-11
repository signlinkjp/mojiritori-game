#!/usr/bin/env python3
"""C10-T: acquire whole upstream files and build auditable review queues.
No candidate is shipped automatically. Run from repository root.
Python 3.10+, Node 22+, pip install wn==1.1.1.
"""
import argparse, collections, concurrent.futures, csv, gzip, hashlib, json, re
import os, pathlib, subprocess, time, urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCES = {
    "JMdict.gz": "https://ftp.edrdg.org/pub/Nihongo/JMdict.gz",
    "wnja-2.1.tar.xz": "https://github.com/bond-lab/wnja/releases/download/v2.1/wnja-2.1.tar.xz",
    "JMdict-license.html": "https://www.edrdg.org/edrdg/licence.html",
    "wnja-license.txt": "https://bond-lab.github.io/wnja/license.txt",
}
WORD = re.compile(r"[a-z]{3,13}\Z")
JA = re.compile(r"[ぁ-んァ-ヶ一-龯]")
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"
# Conservative staging screen, not a replacement for editorial Age 4+ review.
RISK = re.compile(r"\b(?:kill\w*|murder\w*|blood\w*|death\w*|dead\w*|warfare|weapon\w*|gun\w*|suicid\w*|sex\w*|rape\w*|drug\w*|bomb\w*)\b|殺|死体|戦争|兵器|武器|麻薬|性器|強姦|自殺|爆弾", re.I)
def clean(s):
    return " ".join((s or "").split())
def texts(el, path):
    return [clean(x.text) for x in el.findall(path) if clean(x.text)]
def download(name, url, out, refresh):
    dest = out / name
    if refresh or not dest.exists():
        tmp = dest.with_suffix(dest.suffix + ".part")
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, headers={"User-Agent":"EnglishPuzzle-C10T/1.0"})
                with urllib.request.urlopen(req, timeout=90) as src, tmp.open("wb") as sink:
                    while chunk := src.read(1024*1024):
                        sink.write(chunk)
                if tmp.stat().st_size == 0:
                    raise ValueError("empty download")
                with tmp.open("rb") as f:
                    magic = f.read(6)
                if name.endswith(".gz") and magic[:2] != b"\x1f\x8b":
                    raise ValueError("expected gzip")
                if name.endswith(".xz") and magic != b"\xfd7zXZ\x00":
                    raise ValueError("expected xz")
                os.replace(tmp, dest)
                break
            except Exception:
                tmp.unlink(missing_ok=True)
                if attempt == 2:
                    raise
                time.sleep(2 ** attempt)
    h = hashlib.sha256()
    with dest.open("rb") as f:
        while chunk := f.read(1024*1024):
            h.update(chunk)
    return name, {"url":url,"bytes":dest.stat().st_size,"sha256":h.hexdigest()}

def jmdict(path, emit):
    entries = senses = english = 0
    with gzip.open(path, "rb") as stream:
        for _, entry in ET.iterparse(stream, events=("end",)):
            if entry.tag != "entry":
                continue
            entries += 1
            seq = entry.findtext("ent_seq") or ""
            kanji = texts(entry, "k_ele/keb")
            readings = [(clean(r.findtext("reb")), texts(r,"re_restr"), r.find("re_nokanji") is not None) for r in entry.findall("r_ele")]
            for n, s in enumerate(entry.findall("sense"), 1):
                senses += 1
                ks, rs = texts(s,"stagk"), texts(s,"stagr")
                # Apply reading and spelling restrictions together. If a kana-only
                # reading is present, retain that valid reading as another option.
                forms = set()
                for reading, restrictions, kana_only in readings:
                    if rs and reading not in rs:
                        continue
                    allowed = [k for k in kanji if (not ks or k in ks) and (not restrictions or k in restrictions)]
                    if kana_only or not kanji:
                        if reading and not ks: forms.add(reading)
                    else:
                        forms.update(allowed)
                labels = texts(s,"pos") + texts(s,"misc") + texts(s,"field") + texts(s,"dial")
                for g in s.findall("gloss"):
                    if g.attrib.get(XML_LANG,"eng") not in ("eng","en"):
                        continue
                    english += 1
                    raw = clean(g.text)
                    # Case preserved: no proper-name lowercasing or token splitting.
                    if not WORD.fullmatch(raw):
                        continue
                    for ja in sorted(forms):
                        if JA.search(ja):
                            emit(raw,ja,"","JMdict",f"{seq}:{n}","; ".join(labels))
            entry.clear()
    if entries < 100000:
        raise ValueError(f"JMdict unexpectedly small: {entries}")
    return {"entries":entries,"senses":senses,"english_glosses":english}

def wordnet(path, out, emit):
    import wn
    wn.config.data_directory = out / "wn-db"
    # Official Japanese 2.1 release requires this exact English lexicon.
    if not wn.lexicons(lexicon="omw-en:2.0"):
        wn.download("omw-en:2.0")
    lex = [l for l in wn.lexicons(lang="ja") if l.version == "2.1"]
    if not lex:
        wn.add(str(path))
        lex = [l for l in wn.lexicons(lang="ja") if l.version == "2.1"]
    if len(lex) != 1:
        raise ValueError("expected exactly one Japanese WordNet 2.1 lexicon")
    jp = wn.Wordnet(f"{lex[0].id}:{lex[0].version}")
    count = linked = 0
    for s in jp.synsets():
        count += 1
        jp_words = sorted({clean(x) for x in s.lemmas() if JA.search(x)})
        if not jp_words:
            continue
        for en in s.translate(lexicon="omw-en:2.0"):
            linked += 1
            # Do not match gloss tokens or morphology; only exact lemmas.
            definition = clean(en.definition())
            for w in en.lemmas():
                if not WORD.fullmatch(w):
                    continue
                for ja in jp_words:
                    emit(w,ja,definition,"WordNet-2.1",f"{s.id}:{en.id}",en.pos)
    if count < 50000 or linked == 0:
        raise ValueError(f"WordNet unexpectedly small/unlinked: {count}/{linked}")
    return {"japanese_synsets":count,"linked_pairs":linked,"english_lexicon":"omw-en:2.0"}

def rows(path):
    with path.open(encoding="utf-8") as f:
        yield from csv.DictReader((l for l in f if not l.startswith("#")), delimiter="\t")

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--out", type=pathlib.Path, default=ROOT/"audit/c10t-local")
    ap.add_argument("--refresh", action="store_true", help="redownload full upstream files into a NEW output directory")
    args=ap.parse_args()
    out=args.out.resolve()
    out.mkdir(parents=True,exist_ok=True)
    raw=out/"raw"
    raw.mkdir(exist_ok=True)
    if args.refresh and (out/"wn-db").exists():
        raise SystemExit("For a refreshed, reproducible index use a new --out directory.")
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        jobs=[pool.submit(download,n,u,raw,args.refresh) for n,u in SOURCES.items()]
        manifest=dict(j.result() for j in jobs)
    (out/"source-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    current=json.loads(subprocess.check_output(["node","-e","process.stdout.write(JSON.stringify(require('./data.js').MR_GLOSS.en))"],cwd=ROOT,text=True))
    initial={r["word"] for r in rows(ROOT/"audit/c10r-reverse-review.tsv")}
    resolved={r["word"] for r in rows(ROOT/"audit/c10s/matched.tsv") if r["status"] in ("confirmed","corrected")}
    pending=initial-resolved
    if len(current)!=36811 or len(pending)!=6982:
        raise ValueError(f"unexpected C10-S baseline: {len(current)}, {len(pending)}")
    coverage=collections.defaultdict(set)
    evidence_counts=collections.Counter()
    fields=["word","queue","japanese","english_definition","source","source_id","labels","screen","current_japanese"]
    partial=out/"evidence.tsv.part"
    with partial.open("w",encoding="utf-8",newline="") as f:
        writer=csv.writer(f,delimiter="\t")
        writer.writerow(fields)
        def emit(w,ja,definition,source,sid,labels):
            queue="pending" if w in pending else "existing" if w in current else "new"
            risk=bool(RISK.search(" ".join((w,ja,definition,labels))))
            writer.writerow([w,queue,ja,definition,source,sid,labels,"hold" if risk else "review",current.get(w,[""])[0]])
            evidence_counts[source]+=1
            if not risk: coverage[w].add(source)
        stats={"jmdict":jmdict(raw/"JMdict.gz",emit),"wordnet":wordnet(raw/"wnja-2.1.tar.xz",out,emit)}
    os.replace(partial,out/"evidence.tsv")
    for filename, words in [("pending.tsv",pending),("new-candidates.tsv",set(coverage)-set(current))]:
        with (out/filename).open("w",encoding="utf-8",newline="") as f:
            writer=csv.writer(f,delimiter="\t")
            writer.writerow(["word","source_count","sources","status"])
            for w in sorted(words,key=lambda w:(-len(coverage[w]),w)):
                writer.writerow([w,len(coverage[w]),",".join(sorted(coverage[w])),"review-required" if coverage[w] else "no-evidence"])
    report={"baseline":len(current),"pending_before":len(pending),
            "pending_with_evidence":sum(bool(coverage[w]) for w in pending),
            "pending_two_sources":sum(len(coverage[w])==2 for w in pending),
            "new_candidates":sum(w not in current and bool(src) for w,src in coverage.items()),
            "evidence_rows":dict(evidence_counts),"source_stats":stats,
            "approved_additions":0,"approved_corrections":0,"shipped":len(current)}
    (out/"report.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))
if __name__=="__main__":
    main()
