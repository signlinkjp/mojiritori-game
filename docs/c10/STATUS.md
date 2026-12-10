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
