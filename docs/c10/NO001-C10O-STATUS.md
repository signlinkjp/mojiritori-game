# C10-O: Japanese gloss repair / fixed 7×7 / hand and animation revision

Base: 7d9d23b026663c06cbfe95c2245808f5429ac6d8 (Build 119, C10-N).

- Existing English words: 36,778, same order and membership. 84 reviewed gloss corrections (65 matched source evidence); 29,733 existing headwords matched EJDict CC0 original, 7,045 unmatched by exact lowercase/comma alias matching. Source evidence saved under audit/c10o-existing-ejdict-*.tsv. No wholesale replacement of meanings.
- UI removes home/settings board selectors, game back/undo/reset controls. Final failed move confirms immediately, locks game and resets current score. Final successful move is still valid and replenishes 6 moves. Result for exhausted moves shows Continue/Home only; score history retained. Time mode existing rules remain.
- Bomb uses actual pre-explosion board for impact and restores final resolved board; impact 950/720ms normal/fast. Long-word/chain popup 850/600ms; audio cues extended; special thresholds unchanged.
- Validation: connector-side JavaScript execution of data/engine and syntax compile of app; not browser/Playwright/Xcode or actual iPhone. Tests/run.mjs updated, full regression still needed. No TestFlight or workflow run initiated.

- PASS: dictionary count unchanged
- PASS: word order unchanged
- PASS: all meanings contain Japanese
- PASS: placeholder exact labels cleared
- PASS: 84 row changes
- PASS: source union

## Engine retest with data.js and engine.js in the same lexical scope
The earlier separated evaluation had no dictionary in engine scope; its runtime checks are superseded by the following actual loaded-dictionary tests.
- PASS: engine actually loaded 36778 words
- PASS: 49 tiles
- PASS: corrected Japanese gloss
- PASS: hint at two consumes one
- PASS: hint at one blocked
- PASS: six moves exhausted
- PASS: failed final move resets score
- PASS: valid final move replenishes
- PASS: time mode unchanged
