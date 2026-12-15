# Batch 30 piece C — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. New files only:
`src/lib/batch30Options.ts`, `src/lib/batch30Options.test.ts`, this doc
(plus the ffprobe/DNS pair in `docs/batch30-ffprobe-dns.md`). No
existing file edited. Approval gate on; licence honesty; no invented
metrics (bounds are disclosed planning defaults); quota disclosed per
option (all zero — pure local audits). Nothing claims score movement.

Read first: batch23–29 new-options docs + batch29 wiring/sniff/ffprobe
doc, to avoid rebuilds. Hunted outside parallel-owned modules (the 8
owner modules incl. repairAllocation, wiring/leak/render-plan/ducking)
and outside batches 23–29 hunt coverage: specialists,
knowledgeEvidence, judgeRecord, improvementSuggestions,
stanceDetector, reelTemplate.

## Defects found (all probed with a throwaway script, not guessed)

1. **specialists caption QC / beat grid / LUT pass corruption.**
   `captionQc([])` passes; a NaN-timing cue passes with `maxCps: NaN`;
   a negative-time cue passes; `maxCps: NaN` disables the CPS check.
   `beatGridPlan({durationSec: NaN})` returns `shotsSec: [NaN]` under
   a calm label; `snapToleranceSec: Infinity` snaps a cut 6s to a
   beat; negative target silently clamps to 0.4s. `escapeFilterPath`
   leaves `, ; [ ] =` and newline unescaped, so a cube path like
   `a.cube',movie=/etc/passwd[x]` reaches the filtergraph with its
   metacharacters intact; an unknown LUT preset silently becomes
   Neutral.
2. **knowledgeEvidence inflates/promotes n.** `classify(0.5)` reads
   "Suggestion · n=0"; `classify(1e9)` is constraint-eligible; an
   entry named `(n=3)` with keyword `n=300` and provenance `n=30`
   parses as n=3 with the conflict invisible; provenance "formula
   where n=42 is the scene count" parses as 42 measured videos.
3. **judgeRecord blank identity is "comparable".** Whitespace-only
   model+hash on both sides returns null (comparable), while padded
   `" gemini "` vs `"gemini"` reads judge-changed. Score comparability
   is the honesty backbone of batch-over-batch claims.
4. **improvementSuggestions miscounts its own signals.** The same run
   record twice reads "2 drafts waiting"; the same repair twice on
   one run reads "Recorded 2 times across your drafts";
   `measuredLufs: NaN` silently yields no suggestion (corrupt export
   QA invisible); `limit: NaN` empties the feed; persisted state can
   hold one id as both dismissed and accepted.
5. **stanceDetector counts negated judgement as verdict.** "This is
   not a trap, it is genuinely great value for you" and "Your bank is
   not stealing from you, it is helping you save" both read
   `verdict: true` — the gate passes lines taking the opposite stance.
6. **reelTemplate (probed/read, no defect claimed).** Sanitize
   recomputes the structure hash, bounds slots/durations/BGM and
   requires a licence note — already fail-closed. Specced only:
   `createdAt`/`totalDurationSec` are shape-checked, not cross-checked
   against slot sums or the clock; owner fix at source if wanted.

Fixes for 1–5 are built in the new file as strict audits delegating to
the existing modules only on valid input; owning modules should adopt
the guards at source in a later batch (especially captionQc timing,
knowledgeEvidence n parsing, judgeRecord trimming).

## Built dry: `src/lib/batch30Options.ts` (+ tests, 7 pass)

Design rule carried from batches 25–29: invalid/NaN/unparseable input
blocks or reads unmeasured, never passes; nothing silently clamps,
truncates or substitutes.

1. **Strict specialists guards** — `strictCaptionQc`,
   `strictBeatGridPlan`, `strictLutFilter`. Empty cues, non-finite/
   negative timing and out-of-bound options block before legacy QC;
   duration/target/BPM/tolerance/min-shot/beat-list validated (no
   silent clamp or ignored BPM, beats strictly increasing); LUT
   preset must exist and cube paths carrying filtergraph
   metacharacters are refused outright. Driver: caption QC and beat
   grids feed render decisions; a NaN pass ships unreadable captions
   or NaN shots, and a metacharacter path is a filter-injection shape.
   Quota/cost: none. Licence: LGPL lut3d/curves only, unchanged.
   Approval: block = do not render with that plan.
2. **Knowledge-evidence n integrity** — `strictKnowledgeEvidence`,
   `strictClassifyKnowledgeN`. Name/keyword/provenance sample sizes
   must agree; provenance `n=` counts only with measurement context
   (videos/measured/sample/creator); n must be a positive integer
   within a disclosed 1..100,000 plausibility bound; conflicts read
   unmeasured and never constraint-eligible. Driver: Knowledge Book
   rules are only as honest as the n behind them (batch29 tightened
   aggregation; this tightens the label every consumer reads).
   Quota/cost: none. Licence: n/a. Approval: entries still
   human-approved; unmeasured n must not be quoted as measured.
3. **Judge comparability identity** — `strictJudgeComparability`.
   Whitespace-normalised model/hash; blank on either side reads
   unmeasured/not comparable; case stays sensitive. Driver: batch
   score claims ("6.2 peak") are only honest under a recorded,
   identical judge. Quota/cost: none. Licence: n/a. Approval: block/
   unmeasured = do not quote the delta as comparable.
4. **Suggestion-signal integrity** — `strictImprovementSuggestions`,
   `strictParseSuggestionState`. Duplicate run records deduped before
   counting (conflicting duplicates block), per-run repair/reason
   repeats deduped, non-finite LUFS/duration disclosed as unmeasured
   QA, `limit` validated, dismissed+accepted conflicts resolved with
   disclosure, oversized persisted ids dropped. Driver: the Home feed
   is where the buyer decides what needs them; miscounted or silently
   corrupt signals erode that trust. Quota/cost: none. Licence: n/a.
   Approval: suggestions still never approve/post/spend.
5. **Stance negation scope** — `strictStanceVerdict`. A judgement/
   harm signal under negation ("not a trap", "not stealing", "never
   mind the hype") withholds the legacy verdict and blocks with a
   rewrite disclosure; hedge/keyword-stuffing vetoes retained.
   Driver: stance is a scored, gate-bearing read; passing the
   opposite-stance line inflates hook/stance quality. Quota/cost:
   none. Licence: n/a. Approval: block = line does not count as the
   verdict beat at approval.

## Rejected (honest rebuilds)

- **Another caption scorer / beat planner / LUT preset pack** —
  rejected: the planners exist; the defects are validation around
  them, not missing scores or presets.
- **Escaping-and-hoping cube paths** — rejected: ffmpeg filtergraph
  quoting is two-level and error-prone; refusing metacharacter paths
  (staged paths are ours to choose) is the honest guard.
- **Trusting the largest n / name-wins n** — rejected: conflicting
  sample sizes are a corrupt record; picking one invents evidence.
- **Averaging judge identities or fuzzy model matching** — rejected:
  comparability is binary; "close" judges are different judges.
- **Full NLP negation parsing for stance** — rejected for now: the
  disclosed pattern covers the probed shapes; a parser dependency
  (licence/size) is a product decision, and unnegated-verdict
  rewriting is the buyer-facing fix either way.

## Verification

`bun test src/lib/batch30Options.test.ts server/ffprobeVerify.test.ts
server/dnsPin.test.ts` — 24 pass, 0 fail. Each test block pins one
probed defect with legacy-behaviour assertions. Strict `tsc` on the
new files clean; neighbouring suites (specialists, knowledgeEvidence,
improvementSuggestions, batch28Options) 54 pass. (batch29Options shows
7 failures at time of writing because parallel owner-module fixes are
changing the legacy behaviours its tests pin — not touched here.)
No live score claimed; wiring the
strict guards into caption/beat/LUT/knowledge/judge/suggestion/stance
paths is a later batch.
