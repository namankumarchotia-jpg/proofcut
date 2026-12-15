# Batch 24D — new improvement options (14 Dec 2026)

Local only. No push/PR/merge/publish. Approval gate on; licence honesty;
no fabricated scores — every number is a disclosed-weight heuristic or a
planning default, labelled as such in code.

## Checked first (not re-built)

`src/lib/` listing, `docs/batch23-new-options.md`,
`IMPLEMENTATION_RAPID_LIST.md` tail (batch 23 final: dry 4.8, live best
6.2, creator material 0/8), and TECHNIQUE_BACKLOG headings.
Already present, so excluded as "new":

- **First-3-seconds variant generator** — rejected as a rebuild:
  `hookTournament.ts`, `postingPackage.ts` `planHookVariants` (3 stake-only
  A/B variants), `firstSecondStake.ts`, backlog hook-family picker +
  Trial Reels protocol already cover variant generation/testing. A new
  generator would duplicate them; the missing piece is live trial data
  (quota + posting), not another dry variant list.
- Caption accessibility/reading rate (`reelFinishOptions.ts`, 23D),
  Hinglish caption modes (`brainRules.ts`), inbox safety triage
  (`inboxTriage.ts`), comment-keyword CTA, comment-ending audit, series
  spine, per-platform export presets, retention-cliff predictor.

## Built dry: `src/lib/batch24dOptions.ts` (+ `batch24d.test.ts`)

1. **Silent-viewing story audit** — `auditSilentViewing(scenes)`,
   disclosed `SILENT_WEIGHTS` (caption coverage .30, spoken-covered-
   visually .30, muted hook .15, visible payoff .15, no audio-only refs
   .10). Distinct from 23D caption legibility: this checks whether the
   *story* survives muting — audio-only information (spoken content words
   absent from caption/visual text), unresolved deictic references,
   sound references without caption equivalents, invisible payoff.
   Driver: sound-off is a scored panel dimension and a common viewing
   mode; audio-only payoff caps it. Cost/quota: none. Limit: text/metadata
   heuristic, not a viewer study; needs visual descriptions supplied.
2. **Back-catalogue recycle planner** — `planRecycle(catalogue, {nowISO})`.
   Eligibility gated on age (90d planning default), licence status/expiry,
   180d recycle cooldown; identical repost blocked, material edits listed
   (new hook/cover/captions/CTA, dated references removed, licence
   re-check). Score only from buyer-supplied saves/shares-per-view + age;
   no analytics = score null, "performance unknown", never invented.
   Driver: buyer value from assets they already own; originality-safe
   because re-edit is mandatory. Cost/quota: none. Licence: surfaces
   status, never clears rights.
3. **Localisation/dub readiness audit** — `auditLocalisationReadiness(...)`.
   Flags idioms/slang needing transcreation, currency/unit/date references,
   baked-in on-screen text, per-locale text-expansion headroom
   (`EXPANSION_FACTORS` planning defaults, unknown language = disclosed
   conservative 1.20), and licence-territory status. Distinct from existing
   Hinglish caption modes (generation) — this is pre-production readiness.
   Driver: opens regional-language markets for buyers without surprise
   re-renders or rights gaps. Cost/quota: none dry; actual dub/translation
   is a vendor/human cost outside this module. Limit: small idiom list,
   expansion factors unverified per vendor.
4. **Comment-reply reel planner** — `planCommentReplyReels(comments)`.
   Buyer-supplied comments only (nothing fetched/scraped), verbatim quote,
   handle shown only with recorded consent, safety screen (self-harm,
   threat/abuse, prompt injection, personal data → blocked, escalate),
   near-duplicate detection, ranking by supplied likes only. No buyer
   answer = `needs-buyer-answer` by design — answers/figures are never
   invented. Driver: comment-driven reels are proven format + originality
   (real audience question, buyer's real answer) and directly attack the
   creator-material ceiling with material buyers already have.
   Cost/quota: none dry; filming/TTS/render costs are the normal pipeline's.

## Specced, not built

- **Batch calendar planner** — cadence/pillar-mix scheduling across a
  buyer's week/month (hook types, save/share/comment intent rotation,
  approval lead times, fatigue spacing, recycle slots from option 2).
  Why specced: series spine already exists; a calendar only earns its
  keep wired to buyer cadence, approval queue and (ideally) posted
  analytics — dry scheduling without those inputs is a generic template.
  Cost/quota: zero dry once inputs exist; analytics integration is the
  real cost. Licence: none. Driver: consistency + intent mix for buyers
  posting daily. Build after recycle planner + approval queue wiring.
- **First-3s variant live trial harness** — the honest successor to the
  rejected dry generator: post variant A/B via Trial Reels-style protocol
  (backlog), record stayed-to-watch/skip outcomes, feed hook tournament
  weights. Cost/quota: real posting + analytics access, human approval
  per post, never auto-post. Licence: variants must each pass licence
  ledger. Driver: calibrates hook weights on real data instead of priors
  — the only route that can honestly move hook ~2.5.

## Expected quality drivers (honest)

None of these raise the dry panel score by themselves and no live score
is claimed (live best remains 6.2). They attack buyer value and the
binding ceilings indirectly: comment-reply + recycle create original,
buyer-owned material (originality ~2, creator material 0/8) without
waiting for a shoot; silent-viewing audit protects the sound-off
dimension; localisation readiness widens the buyer market. Wiring into
generation/UI/approval queue is a later batch; modules are pure and
approval-gated by construction.
