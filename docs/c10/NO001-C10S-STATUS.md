# C10-S partial
{
  "baseline": 36778,
  "shipped": 36811,
  "added": 33,
  "sourceRows": 9852,
  "nonMachineEligible": 6088,
  "pending": 7045,
  "exactHeadwordEvidence": 133,
  "reviewed": 63,
  "corrected": 26,
  "unchangedConfirmed": 37,
  "newCandidates": 241,
  "remainingWithoutNewSource": 6912,
  "remainingSemanticReview": 6982,
  "checks": 331,
  "regressionAB": {
    "total": 265,
    "pass": 265,
    "fail": []
  },
  "generatedBytesApprox": 3087284
}
Full dictionary generator executed with all actual repository source files through a connector-side JS fs adapter; not the Node CLI. Existing non-English dictionary membership and glosses unchanged. New source: Multilingualism Wiktionary-derived CC BY-SA 4.0; attribution in audit/c10s. 133 headword matches are not all semantically cleared; 63 explicitly reviewed, including 26 changes. 40k not reached. No real iPhone/browser or native build, no TestFlight, main unchanged. Historical C10-P/Q/R fixed-size tests remain snapshot checks, use test-c10s for current count. No extra CI dispatched.

App-bundled rules page now includes source attribution and license URL; README notes new count and rebuild command. Browser layout remains unverified.
