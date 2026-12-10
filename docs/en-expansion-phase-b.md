# English Puzzle No.001-B — 2026-12-10

Development only. No main merge, production or TestFlight upload.

## Results
- Phase A baseline: 17,695 registered English entries, 10,378 length 3–7.
- Phase B: 5,424 distinct inflected forms (1,767 plural, 1,215 past/past participle, 1,039 ing, 1,347 third-person, 32 past, 24 participle). 2,352 of those are length 3–7.
- Current development pack: 23,119 English entries, 12,730 length 3–7, all new entries carry bilingual grammatical explanations referring to existing base senses.
- Four-source candidate union: 205,417 distinct lowercase strings length 3+ (63,399 length 3–7, 152,126 length 3–10). Candidate data is NOT automatically accepted. 182,298 candidates remain outside the current pack. Not 200,000 playable words.
- Existing 17,695 English glosses and all seven other language dictionaries unchanged. Generation seed vocabulary remains 17,588.
- AGID forms restricted to unmarked noun/verb forms; Wordnik spelling cross-check; source gloss filters; reject ambiguous base/kind mappings and duplicates. Full human meaning and age-suitability review is still pending, including alternate senses and existing base translation mismatches. Development branch is not release-ready.
- Prefix cache excludes words longer than the maximum board reading length (7); no board/rule/score/chain parameter changes.
- Actual engine tests: 17,400 cases across 5/6/7 boards, horizontal/vertical/reverse, covering phase A+B additions. 17,326 exact selections; 74 valid competing opposite-direction readings selected by the existing rule; zero unexpected failures. All 5,531 added gloss/category rows match. cats hint works.
- Warm single-run JS benchmark using 90 deterministic fixed boards: 1,800 findWordsIn calls 756ms -> 736ms; 90 solutionsIn calls 3,565ms -> 3,484ms. Not a device benchmark or statistically established speedup. Hint count 12,533 -> 12,952; balance must be tested on real generated games.
- Full npm test, browser, native app, generator end-to-end execution and actual iPhone measurements pending. The connector could not fetch all generator inputs in one execution (tool call limit); data.js was updated using validated exact append with the same row format, not by claiming a full generator run.
- Candidate inventory tool accepts optional AGID source, no automatic shipping of raw words.
- Full AGID/Wordnik notices retained in english-lexicon-notices.txt, embedded in data.js, copied by make-www.mjs. Existing dictionary licenses still apply.

## Reproduce
Use pinned raw URLs in tools/prepare-en-expansion.mjs; download to scratch outside repository. Verify sources with the pinned Git blob hashes.
```
node tools/prepare-en-expansion.mjs /tmp/wordnik.txt /tmp/enable1.txt /tmp/2of12full.txt /tmp/agid.txt /tmp/en-candidates.json
node tools/build-en-inflections.mjs /tmp/agid.txt /tmp/wordnik.txt /tmp/en-inflections-rebuilt.txt
diff src/dict-en-inflections.txt /tmp/en-inflections-rebuilt.txt
npm run data
node tests/en-expansion.mjs
npm test
npm run www
```
Do not merge until independently reviewing bilingual senses, inappropriate terms, generated board balance, chains and score, iPhone startup/memory/hints, and offline packaging. Target 50k approved entries next, preserving existing gameplay; 200k registry requires longer word support outside current board gameplay and further source coverage.
