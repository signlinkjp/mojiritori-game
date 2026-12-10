# English Puzzle — 200,000-word expansion, phase A (2026-12-10)

## Status
- Development branch only; no main merge, store build or upload.
- Original English pack: 17,588 entries, 10,279 length 3–7.
- Reviewed starter batch: 107 distinct additions, 99 length 3–7.
- Current pack: 17,695 entries, 10,378 length 3–7. Existing English glosses/order and seven other dictionaries unchanged.
- Candidate union (ASCII lower-case single words, 3+ letters, deduplicated with current pack): 198,729. Of these 62,414 are length 3–7, 148,461 are length 3–10. Candidate spelling alone is NOT approval for play, a definition, or proof of age suitability.
- No change to the 5/6/7 board sizes or maximum accepted length in a game. Do not advertise 200,000 playable words.
- Actual JS execution against fetched branch: all 748 new-word straight/reverse/vertical board cases passed; all 107 glosses present; cats hint passed; baseline and other-language entries/glosses unchanged. Full Node/Chromium/iOS regression and balance simulations are pending.
- Preserve original generation vocabulary and ordering using MR_EN_SEED_COUNT. Recognition and solver lookups can include reviewed words. Expanding acceptance can still change auto-clears/chain rate; measure before merge.
- Current limit 3–10 in data builder, board 3–7; 200,000 registered words will require a separately approved expansion of lexical length coverage and definition/safety review. Do not change gameplay solely to inflate a count.

## Reproduction
Download the three pinned source files shown in tools/prepare-en-expansion.mjs into a scratch folder outside the game repo. The tool verifies Git blob hashes and emits a candidate JSON outside the game root, with provenance and pending review status. Run:
```
node tools/prepare-en-expansion.mjs /tmp/wordnik.txt /tmp/enable1.txt /tmp/2of12full.txt /tmp/en-candidates.json
npm run data
node tests/en-expansion.mjs
npm test
npm run www
```
Only explicitly reviewed rows (spelling, original Japanese and English gloss, category, age suitability, provenance) go into src/dict-en-expansion.txt. Never import raw candidates into data.js. Do not fabricate forms or translations. Verify the exact source snapshot and include applicable notices. Before main merge compare board generation success, chain rates, score distribution, hints, startup memory and latency with the baseline, including 5/6/7 boards and reverse modes; test offline on iOS.

## Candidate source licenses
- [Wordnik wordlist](https://github.com/wordnik/wordlist/blob/46e6215d0f90356afe9c8ba4be347e7e98cb425c/LICENSE), MIT (word spellings only; the separate commercial definitions dataset is not used).
- [ENABLE](https://github.com/dolph/dictionary/blob/233d25a56b9ac8bef906916ccf091a976995cce0/enable1.txt), public domain per the authors' notice in [SCOWL Copyright](https://github.com/en-wl/wordlist/blob/rel-2020.12.07/scowl/Copyright).
- [Alt12Dicts](https://github.com/en-wl/wordlist/blob/rel-2020.12.07/alt12dicts/README), public domain; only single lowercase words extracted from 2of12full.

The existing dictionary's license requirements still apply. For Wordnik, retain this notice in any distribution of the word list or a substantial portion of it.

## Wordnik MIT notice

MIT License

Copyright (c) 2020 Wordnik

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

