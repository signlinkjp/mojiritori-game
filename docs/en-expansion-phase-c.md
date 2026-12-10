# No.001-C — partial milestone, 2026-12-10
Development only. Base dcca86b199ac511502137ee372e82959bae2a2af. No main merge, build or upload.

- 23,119 -> 23,166 registered English words; 12,730 -> 12,777 of length 3–7; 47 new entries checked against EJDict src/a.txt (blob 3b0ff3b25ec32bab813fd2d459422604c3d6dc75, CC0). A-source audit found 1,019 new candidates, 290 length 3–7, 675 length 3–10, before these 47 were added. Other letter files not audited in this run. English glosses authored for the selected senses. Full alternate-sense/age review pending.
- All 47 gloss rows and 372 straight, vertical and reverse cases passed in the actual fetched engine; zero unexpected failures; original dictionary order/glosses and all other languages unchanged; seed count 17,588 unchanged. Source rows appended after inflections. data.js patched with matching pack format; complete generator and npm/browser/iOS regression not run.
- Seeded short hint-driven chain checks (20 attempts each, not sufficient for balance approval):
[
  {
    "size": 5,
    "version": "before",
    "clears": 20,
    "c2": 8,
    "c3": 4,
    "miss": 0,
    "max": 5
  },
  {
    "size": 5,
    "version": "after",
    "clears": 20,
    "c2": 7,
    "c3": 3,
    "miss": 0,
    "max": 6
  },
  {
    "size": 6,
    "version": "before",
    "clears": 20,
    "c2": 11,
    "c3": 2,
    "miss": 0,
    "max": 6
  },
  {
    "size": 6,
    "version": "after",
    "clears": 20,
    "c2": 10,
    "c3": 3,
    "miss": 0,
    "max": 6
  },
  {
    "size": 7,
    "version": "before",
    "clears": 20,
    "c2": 10,
    "c3": 4,
    "miss": 0,
    "max": 5
  },
  {
    "size": 7,
    "version": "after",
    "clears": 20,
    "c2": 10,
    "c3": 4,
    "miss": 0,
    "max": 5
  }
]
- Safety metadata uses pending by default; no entry considered safe automatically. Later SAFE mode must use reviewed allowlist at recognition, hints, generation, dictionary/history, saves and exports; normal remains subject to store rules. No mode switch enabled yet.
- Audit tool emits candidate-only data outside repository, preserves raw meanings and source blob IDs. Heuristic flags are not a safety certification; actual input provenance and every sense need review. Tool not executed under Node in this environment.
- Remaining to 50k: 26,834 entries. No claims of 50k/200k playable. Need full dictionary acquisition, bilingual sense review, generator reproduction, larger chain and latency benchmark, iPhone testing.
