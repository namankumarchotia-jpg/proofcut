# Batch 22C — Multi-reference blend + trend-sound matching

14 Dec 2026, local only. Dry: no network, no provider quota, nothing
published, auto-publish OFF, human approval gate on, licence honesty,
n=1 fixtures. Builds the two features spec'd (not built) in
`docs/batch21-clipfinder-stock-package.md`, on top of
`referenceReel.ts` (batch21 reference mode), `beatSyncCut.ts` and
`licenceRules.ts`. No UI/server wiring, no existing file edited.

## `src/lib/multiReferenceBlend.ts`

`blendReferenceStructures(sources, options)` blends **2–3**
`ReferenceStructure`s (fewer/more, duplicate ids/URLs, or an unusable
structure is an error, never a silent drop):

- Per-dimension weights (rhythm / caption / hook / beat): overall
  weight plus per-dimension overrides ("pacing from A, captions from
  B"), normalised to sum 1 per dimension with provenance on the
  record. Invalid weights repaired with disclosure; all-zero
  dimension falls back to equal weights; ≥80% single-source dominance
  disclosed as effectively single-source.
- Rhythm: weighted total/scene count (buyer target overrides
  disclosed), pacing curves resampled by normalised position onto the
  blended scene count, durations partition the total exactly.
- Caption/hook: weighted vote, `unknown` never votes and is excluded
  (disclosed), exact ties break to the earliest source (disclosed).
- Beat: weighted BPM with basis (`weighted_blend_of_measured` /
  `..._including_derived` / `missing`) and contributors; sources
  without tempo excluded, not zeroed. **No beat map is fabricated**
  from other tracks: synthetic `beatTimesSec` is empty,
  cut-on-beat `null` (unmeasured); the references' own cut-on-beat
  average is reported separately, labelled not-a-prediction.
- Every disagreement (caption position/size/animation, hook pattern,
  BPM spread >15, median-shot/total spread >1.5×, hook-hold spread,
  scene count) lands in `conflicts` with per-source values, the
  resolution rule (weighted vote/mean/resample), chosen value and
  margin.
- Output includes a synthetic `ReferenceStructure` for the existing
  `planRecreation()` whose `auditOnly` is **empty by design** — no
  reference words/footage/music enter a blend (test asserts
  distinctive reference words/ids/titles appear nowhere in the
  serialised blend). Sources are labelled
  `third_party_reference_licence_unknown`; a blend grants no licence.
- `planBlendedRecreation(sources, buyer)` = blend → plan buyer's own
  material → `auditBlendPlan()`: the material-edit audit
  (`auditRecreation`) run against **every** source; copying content
  from any one source blocks the plan, partial structure similarity
  to a single source only warns (expected in a blend).

## `src/lib/trendSoundMatch.ts`

`matchTrendSound(request, catalogue, options)` ranks a **supplied**
catalogue by niche/mood/BPM/pacing-energy/duration fit (disclosed
weights 0.30/0.30/0.25/0.10/0.05, priors n=1, renormalised over
available signals; half/double-time BPM fits; missing BPM is
unmeasured, not assumed). Fit floor 0.35: below it no recommendation
is dressed up — an honest placeholder instruction is returned.

- **Trend honesty:** a trend claim counts only with a dated source
  field `{source, observedAt, platform}`. Missing/invalid/future
  evidence → claim rejected, status unknown, zero bonus; a title/tag
  merely saying "trending/viral" is treated the same. Valid evidence
  is worded past-tense and sourced ("Reported trending by X on
  <platform>, observed <date>… not a live claim"), earns +0.05 only
  when fresh vs a caller-supplied `asOfDate` (default window 30d;
  no `Date.now`, freshness unchecked without asOf = no bonus).
- **Licence honesty:** per-track `licenceState` derived by
  `licenceRules` from the label + lane; caller-claimed
  `commercialAllowed` is overridden (disclosed) whenever the label
  doesn't permit it. Lanes: `licensed_library` (embeddable only when
  the label permits commercial use), `platform_audio_library`
  (buyer-attested platform+date required, add-in-app only, never
  embeddable/commercial, label conflicts disclosed),
  `buyer_supplied`/`unknown` (never presented as licensed). Agency
  mode requires commercial; personal keeps unknown-licence tracks
  eligible with `commercialAllowed: false` on the record. Fit score
  can never outrank ineligibility; ineligible tracks stay on the
  record with reasons.
- **Beat handoff:** each match carries a `BeatMap`;
  `planTrendSoundCut(match, clips)` runs the existing
  `planBeatSyncCut` (timestamps sync, BPM-only = disclosed estimated
  grid, neither = honestly NOT beat-synced, ratio `null`) and merges
  licence/trend disclosures. `soundRequestFromBlend()` turns a
  blended profile's tempo/pacing into a match request.

## Evidence

- `bun test src/lib/batch22c.test.ts` — **21 pass / 0 fail**
  (adversarial: content-leak scan, copy-from-one-source rejection,
  duplicate/1/4 sources, weight repairs, trend claims without/with
  stale/future evidence, licence-claim overrides, platform
  attestation, fit-vs-ineligibility, beat-handoff honesty).
- Regression: batch21a+b+c+22c together — 81 pass / 0 fail.
- Scoped `tsc --strict` on the three new files: clean. Full
  `tsc --noEmit` currently reports one error in
  `src/lib/modesPipeline.ts` (concurrent workstream, not touched
  here); no errors in batch22c files.

## Quota / cost

Zero. Both modules are pure deterministic local code over supplied
metadata. The expensive parts remain upstream and unchanged:
extracting each reference (1 vision/STT pass per reference per
batch21 spec, cached by URL) and populating BPM/mood/licence/beat
metadata on catalogue tracks (local DSP for beats). No trend-chart
scraping, no platform API — trend evidence is buyer/catalogue
supplied with a dated source or it does not exist here.

## Gaps / not built

1. Wiring: no UI/server/generation call sites (new files only);
   blend + sound choice need approval-UI surfaces and run records.
2. Catalogue feed: no live asset-registry adapter yet; BPM/mood
   metadata population on library tracks is the prerequisite.
3. Blend is capped at 3 sources per this batch's task (batch21 spec
   said 2–5); widening is a constant change once real extractions
   exist to validate against.
4. Weights/floor/freshness window are disclosed priors (n=1), not
   calibrated against posted outcomes; no quality/virality claim.
5. Paraphrase-level copy detection across blended sources inherits
   auditRecreation's shingle limits (batch21 remaining item 6).
