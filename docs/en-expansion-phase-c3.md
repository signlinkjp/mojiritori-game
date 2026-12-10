# No.001-C3 — development checkpoint (not release-ready)
Base 57354dc4d2f50b10c5fd08518cd3323d0fb4af20; audit 1359b98f0201246870da94e78b6244c8f62150fb. All five audit JSON files were retrieved and parsed: 16,562 unique candidates, 4,968 of length 3–7, 972 flagged, all pending in original audit. Current game registry 23,203 and playable 12,814 (C2 report; not remeasured in this environment). C2 already integrated 37 meaning-checked entries from this audit pool: do not sum candidates without deduplicating against the current pack. Even the naive ceiling 39,765 leaves 10,235 to 50k; actual shortfall will be larger. Target 50k distinct registered, report playable separately.
 
## Store metadata proposal (not submitted)
- Japanese name: イングリッシュパズル
- Japanese subtitle: 英単語を作って爽快連鎖
- English name: English Puzzle
- If unavailable: English Puzzle: Word Match (26 characters)
- English subtitle: Make Words, Match & Cascade (27 characters)
- Description JA: 7×7の文字盤で文字を入れ替えて単語を作ろう。単語を消して、落ちてくる文字で連鎖を狙おう。エンドレスと60秒タイムアタックで語彙力とひらめきを楽しめます。
- Description EN: Swap letters on a 7×7 board to make words. Clear words and create cascading combos as new letters fall. Play Endless or 60-second Time Attack.
- Remove Word Chain / shiritori / last-letter linking from current listing, keywords, screenshots and review notes; keep historical changelog, Bundle ID, SKU, purchase ID and existing app record unchanged.
- Do not change live metadata before verifying existing listing status, availability of name, age-rating questionnaire, current build and prior PRO size entitlements. Proposed text describes C2+ build, not necessarily live build. Apple name and subtitle max 30 characters each. Source: https://developer.apple.com/app-store/product-page/
 
## Candidate expansion
- ESDB/SCOWL https://github.com/en-wl/wordlist ; verify selected release, spelling/region and applicable notices https://github.com/en-wl/wordlist/blob/v2/Copyright .
- Princeton WordNet https://wordnet.princeton.edu/license-and-commercial-use ; retain required notices, use for English gloss and alternate sense corroboration, not proof of child safety.
- Deduplicate against MR_EN_PACK, preserve provenance and actual reviewed meanings; no fabricated definitions. Existing Wordnik/ENABLE/AGID sources are already used in candidate workflow, don't recount them.
- Normal: valid words with verified meanings. Minor mode: separate fail-closed allowlist, all senses screened, no pending candidates; enforce in matching, hints, automatic cascades, board generation, dictionary and saved state. Existing age rating must be reassessed before exposing unrestricted mode, and a minor-mode toggle is not sufficient to preserve 4+.
- C3 staged sample is audit only; no production generator change and no new recognition claim.
 
## 7×7 validation
Use tools/sim-chains-c3.mjs on exact base and post-integration using same seed schedule. Record successful/attempted clears, 2+/3+ chain fractions, mean/max chains, words and score gain, hint and confirm timings. Compare results separately for both modes in future extended tests; script tests endless only. Do not alter score/time/chain constants until data supports a change. Run full generator, existing regression, browser and device tests. Retain 7×7 UI and C2 purchase release gate.
 
## Blockers
Local git clone failed DNS; GitHub connector read/write works. No full runtime, no native build, no TestFlight, no ASC access. No candidate auto-approval or new word count claimed. Main and previous branches unchanged. Do not merge audit branch.
