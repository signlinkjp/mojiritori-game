# No.001-C10-A — dictionary reconciliation checkpoint
Base: d41765341413467572289a3f0310fd7cdcd158c9 (TestFlight 1.0.1 source; not changed).
C8: acd0041e06baeb3dee6b85120a996618b63f70bb. Branch: feat/english-puzzle-no001-c10.
## Exact audit
- Baseline 30,000 unique English words, 16,488 board-length (ASCII 3–7).
- C8 26,972 words, 14,619 board-length. Missing in baseline: 5,485; differing shared packed rows: 3,054. Union 35,485 before quality review.
- Full exact missing and conflict records stored in docs/c10/. They are review queues, NOT runtime inputs.
- Reviewed 19 everyday additions and 12 corrected shared entries. All reviewed rows are copied verbatim from C8. Updated dictionary 30,019; board-length 16,506. 29,988 baseline rows unchanged. Remaining missing 5,466; differing shared rows 3,042.
- Source file src/dict-en-c10-reviewed.txt loaded after names by tools/make-data.mjs. Existing ordering preserved; all additions appended. English pack reconstructed independently from all generator source inputs and matched GitHub data.js exactly.
## Engine validation (executed directly on fetched source in isolated JavaScript)
Same engine, seeds 607, 1213, 2027, 4093, 8191, 100 attempts/seed/version, hint-selected swap + confirm, fresh board every 20 turns.
|metric|baseline|C10|
|---|---:|---:|
|attempts / clears|500 / 500|500 / 500|
|2+ chain|245 (49.0%)|251 (50.2%)|
|3+ chain|113 (22.6%)|116 (23.2%)|
|words|1150|1166|
|max chain|10|10|
|missing hints / failed confirms|0 / 0|0 / 0|
49 tiles checked every attempt. These are engine simulations, not human play or iPhone performance measurements.
Reproduction: git fetch the two baseline commits if missing, npm run data, git diff --exit-code -- data.js, node tools/check-c10.mjs. The standalone Node script itself has not been executed in this environment; equivalent engine simulation above executed in isolated JS.
## Remaining release gates
- All-language 7x7-only UI: latest accessible base still contains 5/6 choices in app.js and existing tests explicitly expect these. User reports a separate fix; locate and reconcile that fix rather than overwrite unknown work. No board UI changes in C10-A.
- Complete semantic and age-appropriateness review of remaining missing and conflicting words; no bulk promotion. 35k not yet achieved.
- Full npm/Playwright suite, actual iPhone startup and operation, final reproducible source archive including all source assets and licenses. No local git clone: DNS resolution of github.com failed; connector writes succeeded. No CI run or TestFlight upload requested/performed.

# No.001-C10-N — 10,083-word review, 87-word integration, 35,000 passed

Base: `26efefc` (C10-M, 30,468-word dictionary; `a564cc7` C10-L rules unchanged).
Branch: `feat/english-puzzle-no001-c10n`.

## What was written
- `src/dict-en-c10m.txt` — the 87 rows C10-M staged (`audit/c10m-reviewed-staged.txt`), integrated as reviewed: word|日本語|英語解説|ぶんるい, all new, all Age 4+.
- `src/dict-en-c10n.txt` — the 10,083-row EJDict queue (`audit/c10m-ejdict-*.tsv`) read again by `tools/build-en-dict-c10n.py`:
  - flagged rows carrying a discrimination/archaic/vulgar mark, 631 → skipped (55 by mark, the rest re-read and judged).
  - Japanese: the first everyday sense, brackets and grammar labels removed, fragments left by bracket removal (`…級)「…」の意を表す`) and meanings longer than 12 characters dropped — 603.
  - English: a WordNet definition is required (1,863 words have none) and editorial tails are cut.
  - Age 4+: the shared rule, plus a C10-N read for the tail the old list never met (battle/blade/explosive/crucifixion/sadism/adultery/suppository/military conscription…), on the word, the Japanese shown and the gloss — 812.
  - 6,223 rows written in frequency order, appended after C10-L so the head of the dictionary (what a hint prefers) does not move.
- `tools/make-data.mjs`: two new sources; duplicate test now `Object.hasOwn` so the word `constructor` is not lost to `Object.prototype`.

## Result
| | before | after |
|---|---:|---:|
| English words | 30,468 | **36,778** |
| 3–13 letter board words | — | all rows |
| other 7 languages | unchanged | unchanged |
| data.js | 2,590 KB (chars) | 3,012 KB (chars) |
| www/ | 3.7 MB | 4.1 MB (13 files) |

`node tools/check-c10n.mjs` → 36,778 / 87 reviewed / 6,223 generated, no problems.
`npm test` → 485/485 PASS (three consecutive runs). `npm run data` reproduces `data.js` exactly.

## Natural chain re-verification (1,000 clears, seed 20261211, en 7×7, `tools/sim-chains-seeded.mjs`)
| metric | 30,468 words | 36,778 words |
|---|---:|---:|
| 2+ chain | 55.7% | 57.3% |
| 3+ chain | 31.3% | 34.4% |
| words per clear | 2.685 | 2.823 |
| longest chain | 13 | 13 |
| missing hints / failed confirms | 0 / 0 | 0 / 0 |

## Test calibration (unchanged thresholds, stable measurement)
Three statistical board checks fired by luck (they read the Japanese board, which this work does not touch): 24-board averages were too small a sample, and a 7×7 board was held to the 19-distinct-letter limit measured on 6×6. The sample is now 72 boards for A10 and ten boards with an average for the 7×7 letter check; every threshold is unchanged.

## Remaining
- TestFlight `1.0.1 (119)` — dispatch only, workflow unchanged (marketing version already 1.0.1).
- App Store version `1.0.1` is still uncreated in ASC; 1.0.0 stays READY_FOR_SALE.

# No.001-C10-AA — 2,171-word review and 40,000 passed (Build 120)

The C10-Z priority queue (2,171 words) was reviewed word by word: 45 dropped (Roman numerals/abbreviations, slurs and slang, explicit sexual senses, genital surgery, killing/violence, profanity, Latin legal), 1,523 Japanese glosses rewritten from the WordNet definition (the queue's lemma often named another sense or a noun form of an adverb), and 70 everyday words added to clear 40,000.

| | C10-Z | Build 120 (C10-AA) |
|---|---:|---:|
| English words | 37,829 | **40,025** |
| other 7 languages | unchanged | unchanged |
| data.js | 3,688,425 B | 3,936,218 B |

1,000 seeded clears per arm (en 7×7, `tools/sim-chains-seeded.mjs`): 2+ chain 58.3% → 62.4/59.2/59.9% (seeds 20261211/111/20261212), 3+ chain 35.5% → 38.5/36.3/35.9%, misses 0 / fails 0 in all runs. `npm test` 484/484 PASS. `node tools/check-c10aa.mjs` checks the queue, the drops, the replacements and the untouched languages. Details: `docs/c10/NO001-C10AA-STATUS.md`.

# No.001-C11 — chain rewards at 4/5/6/7 and the 40,025-word gloss audit (Build 121)

C11 (`feat/english-puzzle-no001-c11`, `e09548d`) is merged into Build 120's `main` (`c8f3962`).
The dictionary stays at **40,025 English words + 12,659 in the other seven = 52,684**:
C11's own 37,829-word `data.js` was regenerated from `src/` instead of taken, so C10-AA's
1,523 reviewed glosses survive, and C11's 34 reviewed glosses are applied on top.

| | Build 120 | Build 121 |
|---|---:|---:|
| English words | 40,025 | **40,025** |
| items | 5+ letters / rare letter / 6-letter straight | **chain 4 = 💣, 5 = ↕, 6 = ↔, 7 = ✚**, one per threshold, cumulative |
| broken Japanese glosses | 59 | **0** |

Review caught one regression in C11: items were placed *after* the solvability repair, so a
chain-4 clear could leave fewer than three visible answers (60 of 6,000 checks on a 6×6
Japanese board; 0 of 6,000 on main). Items now go down first and the repair counts them —
0 of 12,000 after the fix. `npm test` 491/491 PASS (three runs), `check-c10aa` all PASS,
`test-c10z` / `test-c11` / `check-gloss-c11` PASS. Seeded 1,000 clears (en 7×7, seed
20261211): 2+ chain 58.6%, 3+ chain 38.5%, 0 missing hints, 0 failed confirms.
Details: `docs/c11/NO001-C11-STATUS.md`.
