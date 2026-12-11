# No.001-C10-AA — 2,171-word review, 45 drops, 70 replacements, 40,000 passed

Base: `e963ddf` (C10-Z, 37,829-word dictionary; branch `feat/english-puzzle-no001-c10z`).
Branch: `c10-40k` (fast-forwarded onto `main` as Build 120).

## What was written
- `audit/c10aa/` — the review of the C10-Z `priority-review.tsv` queue:
  - `exclude.txt` — 45 words dropped: Roman numerals and abbreviations (xii–xix, ilxx, dkl, dkm), slurs/slang (negroid, niggard/niggardliness/niggardness, yobo, pogy, tec, shnorr, bialystoker), explicit sexual senses (cunnilingus, cunnilinctus, frottage, fornicatress, pornographic), genital surgery (orchidectomy, orchiectomy, prostatectomy, perineotomy), killing and violence (strangling, throttling, lapidation, snickersnee, bioattack, mugging, maimer, slugfest, decerebrate), profanity (shitlist, diddlyshit, bollocks), political/derogatory (intifadah, miscegenation, insaneness), Latin legal (scienter).
  - `fix-r.tsv` / `fix-a.tsv` / `fix-v.tsv` / `fix-n.tsv` — **1,523 reviewed Japanese glosses**. The queue's Japanese came from WordNet lemmas, which often pointed at a different sense or a noun form of an adverb/adjective (`implemented → 実装された`, `furled → 巻き上げられた`, `knavishly → ずる賢く`, `statistically → 統計的に`, `sneering → あざけるような`, `colonized → 植民地化された`).
  - `repl.tsv` — **70 reviewed replacements** (everyday words the 37,829-word dictionary did not have: wifi, ramen, kimono, sudoku, emoji, vlog, gamepad, vaccine, smartwatch, …), each with 日本語・やさしい英語・ぶんるい.
- `src/dict-en-c10aa.txt` (2,126 rows) and `src/dict-en-c10ab.txt` (70 rows), written by `tools/build-c10aa.mjs`; loaded after C10-Z in `tools/make-data.mjs` so the head of the dictionary keeps its order.
- `tools/check-c10aa.mjs` — the release check for this step.

## Result
| | before (C10-Z) | after |
|---|---:|---:|
| English words | 37,829 | **40,025** |
| reviewed queue words shipped | 0 | 2,126 |
| words dropped from the queue | — | 45 |
| replacements added | — | 70 |
| other 7 languages | unchanged | unchanged (ja 10,134 / ko 406 / es 443 / fr 421 / de 425 / it 405 / pt 425) |
| data.js | 3,688,425 B | 3,936,218 B |

`node tools/check-c10aa.mjs` → 40,025 words, no duplicate, every word with 日本語 + English, every kept candidate shipped with its reviewed gloss, no Age 4+ word.

## Natural chain re-verification (1,000 clears each, en 7×7, `tools/sim-chains-seeded.mjs`)
| metric | seed 20261211 (37,829) | seed 20261211 | seed 111 | seed 20261212 |
|---|---:|---:|---:|---:|
| 2+ chain | 58.3% | 62.4% | 59.2% | 59.9% |
| 3+ chain | 35.5% | 38.5% | 36.3% | 35.9% |
| words per clear | 3.197 | 3.396 | 3.354 | 3.338 |
| longest chain | 14 | 18 | 20 | 19 |
| missing hints / failed confirms | 0 / 0 | **0 / 0** | **0 / 0** | **0 / 0** |

Japanese board sanity (300 clears): 2+ 39.7% / 3+ 14.7%, misses 0, fails 0 — unchanged payload, unchanged behaviour.

## Tests
`npm test` → **484/484 PASS**. The C10-Z base failed 4 assertions that still described the pre-C10-O UI (undo/reset buttons and the Build 112/117 rule wording); C10-O removed those controls on purpose, so the four expectations in `tests/run.mjs` were updated to the C10-O behaviour and wording (no app change). Historical snapshot scripts `tools/test-c10p/q/r/z.mjs` were re-pointed at the new count (and C10-Z's "queue not shipped" assertion now checks the exclusion list instead).

## Release note
- `www/` rebuilt (13 files, 4.4 MB) and `npx cap copy ios` run; `data.js`, `www/data.js` and `ios/App/App/public/data.js` are byte-identical.
- No workflow change: `ios-testflight.yml` with `build_number=120` and marketing version `1.0.1`.
- App Store submission not started.

## Post-build gloss polish (same day)

While sampling the shipped dictionary, 101 words from the older 37,829 set still carried the
EJDict queue's broken glosses — a granted parenthesis and a fragment (`軍曹のすぐ上の下士官)`,
`が突撃のときに使う)やり`, `リーグ)`), or a derogatory word (`気違い`, `白痴`, `でぶ`). All 101 were
repaired in `src/gloss-en-c10aa.txt` (gloss only; membership and order unchanged, 40,025 words).
They are on `main` (commit `d29a081`) but **not inside the Build 120 binary**, which was uploaded
from `04e2c4e` minutes earlier; they will ship with the next build. `npm test` 484/484 and
`node tools/check-c10aa.mjs` stay green after the change.
