# Batch 29 piece E — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. New files only:
`src/lib/batch29Options.ts`, `src/lib/batch29Options.test.ts`, this doc.
No existing file edited. Approval gate on; licence honesty; no invented
metrics (ranges/bounds are disclosed planning defaults); quota disclosed
per option (all zero — pure local audits/allocators). Nothing claims
score movement; live best stays whatever live runs prove.

Read first: batch23/24/25/26/27/28 new-options docs, to avoid rebuilds.
Hunted outside parallel-owned modules (ffmpegFilters, timelineEditor,
beatSyncCut, soundPlanAudit, stockLicenceRecord, audioProcessing,
captionGrammar, upload/store/approval wiring): repairAllocation,
stockSemanticMatch, trendSoundMatch, knowledgeBookAggregation,
nightLuminance; assetRegistry, panelFixtureSampler and layoutSafeZones
were probed and specced below, not built.

## Defects found (all probed with throwaway scripts, not guessed)

Fail-open validation again, this time in quota, stock identity, trend
evidence, distillation evidence and night measurement:

1. **repairAllocation grants quota forever on NaN.** Caps
   `{stance: NaN}` with `remainingInCap: () => NaN` grants stance
   spends repeatedly ("slot 3/NaN", `spendGeneration` called 3x) —
   `spent >= NaN` and `remaining <= reserve` are both false, so no
   guard ever fires. Infinity cap grants; a truthy non-boolean
   `allowed: 'yes'` from `spendGeneration` grants; a throwing
   `remainingInCap` propagates mid-run with quota state unknown.
   This is the repair budget that protects the stance approval gate
   and the generation lane cap — a corrupt counter silently uncaps
   provider spend.
2. **stockSemanticMatch duplicate ids mix licence records.** Two
   candidates sharing id `dup` (first: "car road", CC BY-NC; second:
   "unrelated banana", CC0) produce a pick titled "unrelated banana"
   with licence "CC BY-NC" and the second asset's source — relevance
   and licence from one asset, title/source from another, because
   the pick is resolved through an id map that keeps the last
   duplicate. Also: `cosineSimilarity([NaN],[1])` = NaN, relevance
   NaN (JSON null) with `embeddingUsed: true`; `stockFloor: -1`
   picks a zero-relevance clip; a stopword "concrete noun" (`the`)
   matches every candidate vacuously (zero tokens, `every()` true)
   and clears the stock floor at relevance 0.64.
3. **trendSoundMatch stale-trend bonus + future attestation.**
   `trendFreshnessDays: NaN` pays the +0.05 trend bonus to evidence
   observed 2020-01-01 checked 2026-12-14 (`ageDays > NaN` is
   false). `fitFloor: -1` recommends a 0-fit track. A platform
   attestation dated 2999-01-01 is eligible in personal mode.
   `observedAt: 2026-02-31` reads `evidenced` (Date.parse rolls the
   impossible date into March). `energy: 99` is silently clamped to
   1. `beatTimesSec: [-5,10,2,2,999]` and `dropSec: -3` pass into
   the beat map untouched. `maxResults: NaN/-1` silently empties
   the match list.
4. **knowledgeBookAggregation inflates n and eligibility.** The
   same video under three URL forms (watch, watch+utm with a
   mismatched profile-id suffix, youtu.be) counts n=3 from one
   creator with `eligibleForPerNicheEntry: true` — dedupe is by
   exact id/exact URL string only. NaN/Infinity/negative
   avgShot/cuts figures still count toward n and eligibility,
   medians read NaN, and an empty creator label (` — z`) is counted
   as a distinct creator. This feeds per-niche Knowledge Book
   entries, so inflated n becomes a "niche rule" from one video.
5. **nightLuminance passes with an unmeasured share.** A
   zero-duration measured scene verdicts `pass` with
   `brightShare: null`. Infinity duration puts `brightShare NaN`
   in the disclosure. Duplicate scene numbers double-count glare
   duration (one glare + one dark copy of scene 1 reads share 1.0).
   An invented source string (`'invented'`) counts as measured and
   passes. Nothing checks the sample set covers the reel's scenes.

Fixes for 1-5 are built in the new file as strict audits/allocators
that delegate to the existing modules only on valid input; owning
modules should adopt the guards at source in a later batch
(especially repairAllocation cap/counter validation and
stockSemanticMatch duplicate-id rejection).

## Built dry: `src/lib/batch29Options.ts` (+ tests, 14 pass)

Design rule carried from batches 25-28: invalid/NaN/unparseable input
blocks or reads unmeasured, never passes; nothing silently clamps,
truncates or substitutes.

1. **Strict repair-quota allocator** — `createStrictRepairAllocator`.
   Caps must be integers 0..10 per kind (disclosed planning bound);
   `remainingInCap` must return a finite integer >= 0 at spend time;
   `spendGeneration` must return strict boolean `allowed` with a
   string disclosure; any throw/malformed result latches the
   allocator shut with a reconcile-quota disclosure (the spend may
   already have counted); unknown kinds denied, never counted.
   Legacy priority/reserve semantics unchanged on clean input.
   Driver: repair quota is real provider spend protecting an
   approval gate; corrupt counters must stop spend, not uncap it.
   Quota/cost: none itself, protects generation-lane spend.
   Licence: n/a. Approval: denied = do not call the provider.
2. **Stock-match identity + embedding integrity** —
   `strictMatchSentenceVisual`. Duplicate candidate ids, empty
   id/title/source, unknown rung, non-string tags, non-finite/
   zero/mismatched-dimension embeddings, stockFloor outside 0..1
   and stopword-only nouns all block with no pick; duplicate nouns
   warn. After delegating, pick title/source/licence are verified
   against the scored candidate before anything is returned.
   Driver: a pick whose licence record belongs to a different asset
   is a takedown risk dressed as a relevance win. Quota/cost: none.
   Licence: surfaced verbatim, never cleared. Approval: block = no
   pick to approve.
3. **Trend-sound option/evidence integrity** —
   `strictMatchTrendSound` (+ `strictIsoDate`). fitFloor 0..1,
   freshness window integer 0..365 (disclosed bound), maxResults
   integer 1..50, strict calendar dates for asOf/observedAt/
   attestedAt (2026-02-31 invalid), future-dated platform
   attestation blocks, energy 0..1 unclamped, beat/downbeat times
   finite/>=0/strictly increasing/inside track duration, drop
   inside the track, duplicate track ids block. Missing asOf with a
   platform attestation warns (future-dating unchecked). Driver:
   trend and attestation are honesty claims a buyer repeats;
   stale/future/impossible evidence must not earn bonus or
   eligibility. Quota/cost: none. Licence: legacy lane rules
   unchanged, never upgraded. Approval: block = recommend nothing.
4. **Distilled-evidence integrity** — `auditDistilledEvidence`
   (+ `canonicalVideoIdentity`). Canonical video identity across
   YouTube URL forms and tracking-param variants, dedupe across
   niches, profile-id/URL video-id agreement, shot/cut figures
   finite in disclosed ranges (avgShot (0,600]s, cuts [0,600]/min),
   non-empty creator; excluded profiles named with reasons, never
   counted. Eligibility tightens honestly: n>=3 AND >=2 distinct
   creators; one-creator n>=3 is labelled `singleCreatorPattern`
   and is not eligible for a per-niche entry. Driver: Knowledge
   Book rules are only as honest as the n behind them; one video
   x3 URL forms is not a niche pattern. Quota/cost: none (protects
   future distillation spend from re-counting). Licence: n/a —
   measurement only, sampled detail never ships. Approval: entries
   still human-approved before entering the Knowledge Book.
5. **Strict night-luminance audit** — `strictNightLuminance`.
   Scene numbers positive integers and unique, durations finite
   and >0, source one of frame_sample/card_colour/declared_only,
   luminance 0..1, optional expected-scene completeness check
   (missing/extra scenes block), p95-only samples disclosed
   unmeasured; legacy glare fail maps to block, declared-only to
   unmeasured, a null brightShare can never pass. Driver: night is
   a scored dimension that was author-declared for too long; a
   passing verdict on an unmeasured share reopens that hole.
   Quota/cost: none. Licence: n/a. Approval: block/unmeasured =
   do not quote a night pass at approval.

## Specced, not built

- **assetRegistry licence-regex bypasses (probed).**
  `toRegistryEntry` marks commercialAllowed true for `CC BY_NC`,
  `CC BY / NC`, `not CC0`, `CC0 revoked` and `Pixabay editorial
  only` (regex `cc0|cc[-\s]by(?![-\s](nc|nd))|pixabay|pexels`);
  id `Unknown` (capital) passes identity; `javascript:` source
  URLs are kept; CC BY without credit and CC BY-SA share-alike
  obligations are unflagged. Specced, not built: batch26 already
  built licence-prose auditing over licenceRules, and a second
  wrapper here would drift from both — the owner fix is to route
  assetRegistry through licenceRules (plus identity/URL/credit
  checks) at source. Zero quota. Until then, registry
  commercialAllowed must not be quoted for agency exports without
  the licenceRules check.
- **panelFixtureSampler corrupt run records (read, not probed
  end-to-end).** NaN scene durations, visionRelevance >1 reading
  premise_verified, fractional/Infinity declaredPointCount and
  duplicate cell/run ids are not guarded. Specced because the
  sampler imports stockLicenceRecord (parallel-owned this batch);
  build the strict sampler audit when that module is free. Zero
  quota.
- **layoutSafeZones unguarded geometry helpers (read).**
  `safeTextBox(NaN, …)` and `transientCaptionClipBox` with corrupt
  margins return NaN boxes, while the overlap/cover audits beside
  them are already fail-closed. Owner fix at source (return null/
  unmeasured); a wrapper would duplicate the geometry contract.
  Zero quota.

## Rejected (honest rebuilds)

- **Another stock/trend scorer or night scorer** — rejected: the
  scorers exist and their weights are disclosed; the defects are
  identity/evidence validation around them, not missing scores.
- **Clamping energy/embeddings/durations into range** — rejected
  again: energy 99 -> 1 or NaN embedding -> keyword-only invents a
  measurement; blocking and fixing the source record is honest.
- **Counting one-creator n>=3 as niche-eligible with a footnote**
  — rejected: the aggregation module's own header says that is a
  creator pattern; eligibility is the gate, the label alone does
  not stop a Knowledge Book entry being written from it.
- **Declaring attestation/trend dates "close enough"** — rejected:
  impossible and future dates are exactly how stale evidence gets
  presented as current.

## Verification

`bun test src/lib/batch29Options.test.ts` — 14 pass, 0 fail. Each
test block pins one probed defect, including legacy-behaviour
assertions (3/NaN quota grants, duplicate-id pick mixing title/
licence/source, trend bonus on NaN freshness, future attestation
eligible, n=3 from one video, night pass with null share) so the
defect evidence stays executable. Neighbouring suites unchanged:
batch29 + knowledgeBookAggregation + batch22c — 41 pass. Strict
`tsc` on the two new files (`--ignoreConfig --strict --types node
--module esnext --moduleResolution bundler --target es2022`) —
clean. No live score claimed; wiring into repair/stock/trend/
distillation/night paths is a later batch. Recommended owner fixes
at source: repairAllocation cap/counter guards, stockSemanticMatch
duplicate-id + embedding guards, trendSoundMatch option/date
guards, knowledgeBookAggregation canonical dedupe + figure guards,
nightLuminance duration/source guards, assetRegistry via
licenceRules.
