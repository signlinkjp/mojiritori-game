# C10-T: bulk dictionary acquisition (staging only)

Base: C10-S 8b5ece23db53b1c435dcb97e6519d3119590356a, 36,811 shipped words, 6,982 unresolved.
The network available to the assistant failed DNS for github.com and ftp.edrdg.org. The new pipeline has NOT downloaded the upstream data or run against real data yet. No changes to game, data.js, main, signing or TestFlight.

On a network-enabled machine, from repo root, use Python 3.10+ and Node 22+:
```sh
python3 -m venv /tmp/english-puzzle-c10t-venv
/tmp/english-puzzle-c10t-venv/bin/pip install wn==1.1.1
/tmp/english-puzzle-c10t-venv/bin/python tools/acquire-c10t.py
```
The tool downloads full JMdict (all languages; only English glosses indexed), Japanese WordNet 2.1, source notices, and imports the required OMW English 2.0. It records SHA-256 and byte size for direct downloads, keeps the raw sources locally, produces per-sense evidence and two ranked review queues, and refuses wrong baseline counts. Use a fresh --out path for updates. Do not commit the large raw cache or multilingual gloss data; additional languages have separate rights. The OMW download is handled by wn and its own cache; archive/record its checksum before a release.

Exact single English headwords (3–13 ASCII lowercase letters) are indexed; no tokenizing phrases, guessing inflections, or lowering proper names. JMdict restrictions and WordNet shared concepts are retained. Candidate evidence is NOT semantic approval. Review gloss and Japanese sense together, verify Age 4+ and category, reject fragments, rare forms and names as appropriate. Two sources agreeing on the headword is not necessarily agreement on the sense. Apply existing C10 safety rules, maintain separate provenance and attribution for each approved row, and do not pad the dictionary.

JMdict © James William Breen / EDRDG, Japanese and English components CC BY-SA 4.0. https://www.edrdg.org/edrdg/licence.html ; https://creativecommons.org/licenses/by-sa/4.0/ . Update procedure and attribution in app menu required before release.
Japanese WordNet 2.1 © NICT, Francis Bond, Takayuki Kuribayashi. https://bond-lab.github.io/wnja/jpn/downloads.html ; https://bond-lab.github.io/wnja/license.txt . Retain original notices and OMW English 2.0 notices. Verify compatible distribution terms before merging separately licensed data.

After editorial approval: create C10-T source rows in the existing format and add explicit validated loader blocks in tools/make-data.mjs. Preserve all baseline memberships, order, non-English glosses, 7x7 geometry, direction constraints, 2.50 vowel weight, rocket rules. Compare from the identical engine and seed:
```sh
git show 8b5ece23db53b1c435dcb97e6519d3119590356a:data.js > /tmp/c10s-data.js
node tools/sim-chains-seeded.mjs /tmp/c10s-data.js 1000 20261211 en 7
npm run data
node tools/sim-chains-seeded.mjs data.js 1000 20261211 en 7
npm test
```
Require 1,000 successful clears per arm, zero missing hints/failed confirms, report 2+/3+ chain rates, average words, max chain, and distribution. Historical fixed-count snapshot tests must be updated or run against their original snapshot, not silently removed. No new CI dispatched. 40,000 remains 3,189 approved additions away; 55,000 ultimate target.
