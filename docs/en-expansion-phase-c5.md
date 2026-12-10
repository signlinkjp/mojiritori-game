# No.001-C5 partial checkpoint

{
  "base": "dcec870bab3d09efec9947709743f71b241afecd",
  "registeredBefore": 26662,
  "registeredAfter": 26712,
  "boardBefore": 14309,
  "boardAfter": 14359,
  "added": 50,
  "checks": 39571,
  "reverseCompeting": 0,
  "engineUnchanged": true,
  "fullNpm": false,
  "chainSimulation": true,
  "independentReview": false
}

The audit branch contains 3,545 candidate forms, 1,586 length 3–7. Only the editor-draft batch is included here; existing rules and engine are untouched. Remaining forms require POS and sense validation, alternate-sense safety review and license verification. No native sync, full npm/Chromium or release work. The runtime check evaluated the exact packed dictionary and unchanged engine; source generator full run not performed.

## Paired 7×7 engine simulation, 2026-12-10
Hint → one swap → confirm, reset game every 20 clears, xorshift32 seeded random.
- Initial seeds 101/202/303/404, 50 attempts per seed, each version and mode. Endless: C4 94/200 (47%) 2+ chain, 46/200 (23%) 3+, max 13, 457 words; C5 92/200 (46%) 2+, 44/200 (22%) 3+, max 13, 470 words. The time-mode engine run repeated the exact same numerical outcomes; it is not an elapsed-time/UI test and is not an independent sample.
- Holdout seeds 1717/2828/3939/4545, 100 attempts per seed, endless only. C4 188/400 (47%) 2+, 91/400 (22.75%) 3+, max 14, 930 words, 904900 points. C5 190/400 (47.5%) 2+, 94/400 (23.5%) 3+, max 14, 942 words, 897200 points.
- Combined distinct-seed endless trials: C4 vs C5 each 600/600 clears; 2+ both 282/600 (47%); 3+ 137 vs 138; mean words/clear 2.312 vs 2.353; max 14 vs 14; zero missing hints, missed clears, or reshuffles. 1600 total attempts including the repeated time-mode engine comparison. No measured material increase in 2+ chains; no causal or statistical significance claim. Preserve existing calm=.15, letter distribution, score, and engine.
- C5: 50 new draft rows, 26,712 registered, 14,359 board-length, 23,288 remaining to 50k registered. Audit shortlist 3,545 includes the 50 added (3,495 not integrated). Audit candidate selection is not independent linguistic or safety approval. No full generator/npm/browser/native tests, no actual 60-second time test or App Store changes.
