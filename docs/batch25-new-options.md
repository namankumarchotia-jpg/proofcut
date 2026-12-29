# Batch 25 piece B — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. New files only:
`src/lib/batch25Options.ts`, `src/lib/batch25Options.test.ts`, this doc.
No existing file edited — defects below are reported for the owning
batch to fix, not patched here. Approval gate on; licence honesty;
no invented metrics (thresholds are disclosed planning defaults).

## Defects found in batch24 / scriptAuditGate (all probed, not guessed)

Fail-open validation is the recurring class:

1. **24D `planRecycle` — unparseable licence dates pass.** Bare
   `Date.parse` comparisons: `licenceExpiresAtISO: "not-a-date"` and
   `lastRecycledAtISO: "garbage"` both yield `eligible: true`,
   `blockers: []`. A reel with a corrupt licence record is cleared
   for repost. (Licence-honesty bug; highest priority.)
2. **24C `auditPlatformPresets` — NaN/negative input passes.**
   `captionBlockHalfHeightPx: 400` correctly warns on all 3 platforms;
   `NaN` or `-1000` returns `verdict: "pass"` with zero risks.
   Unmeasured occlusion reads as safe.
3. **24B `planWhiteLabelExport` — garbage `permission.recordedAt`
   passes.** `recordedAt: "garbage-date"` (with a future expiry)
   gives `approvalReady: true, exportReady: true`. Only non-emptiness
   is checked; a future-dated record would also pass.
4. **24D `auditSilentViewing` — unmeasured scored as zero.** Perfect
   captions + visible payoff + no spoken lines scores 70/`warn` with
   zero findings, because `spokenCoveredRatio: null` contributes 0 of
   its 30 points. A text-card reel can never pass, and the verdict
   gives no reason. Also: `contentWords` strips non-ASCII, so a
   Devanagari/Hindi spoken line yields no content words at all.
5. **24C `extractFigures` — ranges and impossible dates.**
   `40-50%` extracts `40` as plain amount + `50%` as percent (range
   scale-sharing only handles k/lakh/etc.), so a traced source
   `40-50%` false-blocks/weak-traces; same for `3-5 days`,
   `40 to 50 percent`. `31 February 2026` is accepted as a date
   figure. `12/13/2026` (US order) silently becomes fraction `12/13`
   + year instead of an ambiguous-date flag.
6. **24C `checkFigureProvenance` — bracket captions block.**
   Any `[...]` in a line blocks as "placeholder bracket", including
   `[door slams]` — the exact caption form 24D's silent audit tells
   buyers to add. The two batch24 modules contradict each other.
7. **24D `planCommentReplyReels` — silent truncation of a "verbatim"
   quote.** Comments are cut at 280 chars with no flag on the plan;
   a trailing negation/context beyond 280 chars disappears while the
   beat still says "show the quoted comment". Duplicate detection
   keys on the first 5 content words only.
8. **24B `planSeriesPlaylistChain` — mid-series `isFinal` unblocked.**
   Episode 1 marked final with episode 2 present produces a
   "final episode" end-card for ep 1 and no block reason for the
   contradiction (plan only blocks via ep 2's missing payoff).
9. **24A — punctuation hook passes; title-less checklist passes;
   negative onset passes its subcheck.** `hookText: "!!!"` counts as
   1 word and the full first-frame audit passes. `planChecklistFrame`
   with no title returns `pass` (empty title rect, hold excludes it).
   `onsetTimesSec: [-5]` clamps dead air to 0ms/`pass` instead of
   flagging an impossible onset.
10. **scriptAuditGate `draftFromScenes` — role heuristic edges.**
    A 1-scene script gets only a `hook` beat (no payoff beat exists
    for the payoff audit); a 2-scene script whose last line is
    "comment below and follow" labels that CTA scene `payoff`
    (the CTA check requires ≥3 scenes). `durationSec: Infinity`
    also passes through.
11. **24D `auditLocalisationReadiness` — unknown licence territory
    still "ready-with-fixes"** (80/100 on an otherwise clean reel);
    the score framing understates a rights blocker. Only the first
    idiom per scene is reported.

## Built dry: `src/lib/batch25Options.ts` (+ tests, 16 pass)

Design rule taken from the hunt: invalid/unparseable/NaN input
blocks or reads `unmeasured`, never passes; unknown licence expiry
is never perpetual; nothing silently truncates. `parseIsoStrict`
rejects rollover dates (`2027-02-31`) and non-ISO strings.

1. **Hook promise ledger across a series** —
   `auditSeriesPromiseLedger({promises, publishedThroughEpisode})`.
   24B chains N→N+1 and scriptCraft audits one reel; nothing tracked
   a promise made in ep 2 for ep 5. Statuses: paid / paid-late /
   open / overdue / paid-unverified / invalid. Paid is credited only
   from human-marked `paidInEpisode` + evidence text, never inferred;
   figures in the promise absent from payoff evidence are flagged
   (structural "episode 3" excluded; exact-token limit disclosed).
   Overdue/unverified/invalid block approval. Driver: broken series
   promises are a trust/retention leak buyers cannot see today.
2. **Licence expiry tracker** — `trackLicenceExpiry({assets, asOfISO,
   publishAtISO, horizonDays})` for BGM/stock/font/brand. Strict ISO
   dates (defect 1's fix, in new code), expiry on/before publish
   blocks, expiry within horizon (30d default) after publish warns,
   unknown expiry blocks (only explicit `perpetualDeclared` reads as
   no-expiry; perpetual+expiry contradiction blocks), unrecorded
   commercial use blocks. Sorted by days-to-expiry. Surfaces records,
   never clears rights. Driver: posted reels outliving BGM/stock
   rights is a real takedown risk; catalogue-wide sweep did not exist.
3. **Creator-material shot verification checklist** —
   `verifyCreatorTake(take)`. The shot list asks; this verifies the
   received take from caller metadata only (no decode/ASR/vision):
   consent (hard fail), human privacy-review flag, portrait/
   resolution, duration vs needed seconds, on-camera audio presence/
   peak, transcript-vs-expected-line overlap (warns, paraphrase is
   legit). Missing/NaN metadata = `unmeasured`, never pass.
   Driver: creator material is the binding ceiling (0/8); a take
   that is landscape/silent/too short discovered at render time
   wastes the one shoot the buyer agreed to.
4. **Export filename / metadata hygiene** —
   `auditExportHygiene({files, whiteLabel})`. Blocks traversal,
   bidi/zero-width spoofing, double extensions, reserved Windows
   names, placeholders, email/phone-shaped names, white-label
   ProofCut marks in names/metadata; warns on spaces/non-ASCII/
   length; lists sensitive metadata keys (GPS/device/serial/owner/
   encoder…) as a strip PLAN with deterministic ASCII filename
   suggestions and post-sanitise collision detection. Never claims
   anything was stripped — exporter applies, human verifies.
   Driver: agency/client delivery hygiene + personal-data leakage
   via filenames/EXIF-style tags, previously unaudited.

## Rejected (honest rebuilds)

- **Caption reading-speed per language** — rejected. Per-content-type
  CPS already exists (`captionGrammar.ts` 17–24 cps), grapheme CPS
  strict audit in 24C, text-expansion factors in 24D localisation.
  Per-language CPS numbers (Hindi vs Tamil vs Arabic…) would be
  invented norms with no source in-tree; shipping them would break
  the never-invent-metrics rule. Revisit only with a cited source
  per language/script.
- **Stale-trend detector** — rejected as a rebuild.
  `trendSoundMatch.ts` already requires dated `observedAt` evidence,
  rejects future-dated claims, and applies a 30-day freshness window
  (`DEFAULT_TREND_FRESHNESS_DAYS`). The missing piece is live trend
  data (quota/posting), not another dry detector.

## Verification

`bun test src/lib/batch25Options.test.ts` — 16 pass, 0 fail.
Strict `tsc` on the two new files — clean. Two bugs in the new code
were caught by its own tests and fixed before delivery (phone-pattern
required 11 digits; promise-figure extraction caught "episode 3").
No live score claimed; wiring into UI/approval queue is a later batch.
