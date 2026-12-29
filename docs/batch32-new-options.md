# Batch 32 lane D — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. Zero quota: pure functions.
Approval gate and licence honesty unchanged. No invented scores.
Avoided batch-31 areas (agencyClients/inboxTriage/groundingPolicy/
seamLint/personalMode/stockMedia/render wiring). Probed 8 modules
with throwaway scripts before building; defects pinned as legacy
tests in `batch32Options.test.ts`.

## Defects probed (exact)

1. **postingPackage invents around nothing.** Empty stake →
   hook `". Here's the part nobody tells you."` ranked #1 with
   `inventedClaim:false`, cover text `""`, caption `".\n\nFull
   breakdown…"`. Even a real stake gets invented framing ("nobody
   tells you", "changed how I do this"). `planCoverVariants` frame
   times `[NaN,-5,9999]` pass through verbatim. Trend guard accepts
   `#viral2026`, `#fyp!`, `#trending_now`, `#viral\u200b`,
   `#fyp\u0301` when in the niche vocabulary.
2. **proofStats counts copies/fractions as proof.** 15 copies of one
   row (views 100.5, followerDelta 1.5, avgWatch 999s) →
   `sufficient`, `canClaimPattern:true`, totalViews 1507.5, no
   warnings. Rates divide totals from rows reporting the numerator
   by reach from (possibly different) rows reporting reach.
3. **captionRules evasions + silent rewrite.** Unicode hashtags
   (`#वायरल #ट्रेंडिंग`) pass the max-1 rule (counted as 0);
   `follow  for   more` and `follow, for more` pass the banned
   phrase. `normalizeAndLintCaption(...,{repair:false})` still trims
   stacked hashtags — user copy rewritten despite the documented
   contract. Over-long truncation cuts a trailing "not financial
   advice". `guardCaptionRepair` ships a fragment fallback
   ("cash melts every") when the repair is also a fragment.
4. **costCalculator free-seat fail-open.** `resolveModelRate(
   'openai/gpt-5-pro','openrouter')` → known free $0 (any
   openrouter/groq/cloudflare model). Model `'constructor'` hits the
   prototype chain → `costUsd: NaN`, status ok. `checkCostLimits`
   with `spentTodayUsd` omitted reads $0 and allows; month $1 <
   today $100 (all caps disabled) allows. `computeSpendTotals`
   counts a `-12:00`-offset event by its string date prefix.
5. **beatSyncCut provenance/contradictions.** `source:'garbage'`,
   `bpm:1000`, `hookHoldSec:6 > maxShotSec:4` → `ok:true`,
   timestamp evidence claimed, first cut at 4s before the hold,
   disclosure cites an inverted "6–4s window". `source:'none'` with
   beats present still claims timestamps; downbeats need not be on
   any beat.
6. **textCardTreatment injection/unbounded.** `ffmpegColor(
   '#fff;drawtext=text=pwned')` splices verbatim into filter
   strings; `relativeLuminance('#zzzzzz')` → NaN; `planTextCardBeats`
   substitutes 0.1s for NaN and allocates per-1.6s unbounded
   (1e9s probe hung the process — killed).
7. **rapidStackGeometryAudit self-certifies.** Empty title + zero
   labels → `verdict:'pass'`, `measured:true`. NaN frame width →
   `measured:true` with NaN title font (verdict fail, but the
   measured claim is false).
8. **sceneCardPreview placeholder overflow.** 500-char text on a
   10×10 frame → fontPx floored at 10, line far wider than frame,
   no overflow signal.

## Built dry: `src/lib/batch32Options.ts` (+ test, 10 pass)

New files only. `{verdict,reasons,warnings,value}`, fail-closed.

1. **strictPostingPackage** — ≥3-word stake, named niche, valid
   single tags, trend-root variants blocked (digits/punctuation/
   invisible/diacritic laundering), finite in-reel cover frames,
   non-empty covers; invented template framing disclosed as a warn
   the creator must approve as true.
2. **strictProofEvidence** — unique ids/URLs, integer counts,
   paired-row rates (numerator+denominator same rows), pattern
   claim suppressed while any warning stands.
3. **strictCaption / strictCaptionRepair** — unicode hashtag count,
   squashed banned-phrase match, repair:false blocks instead of
   rewriting, disclaimer-tail truncation blocked, fragment fallback
   blocked.
4. **strictStageCost / strictCostGate** — own-property rate cards or
   explicit `:free`/attested free seat only (provider name alone is
   not free), prototype-key models blocked, all spend fields
   required, month≥today≥run consistency, all-caps-disabled warned.
5. **strictBeatPlan / strictFfmpegColor / strictTextCardBeats /
   strictRapidGeometry / strictPlaceholderFit** — source enum +
   provenance, BPM range, hookHold≤maxShot, downbeats on beats,
   #rrggbb-only filter colours, 600s beat-plan bound, non-empty
   title/labels + finite frame before "measured", placeholder
   overflow estimate.

## Owner fixes owed, ranked by average-quality/buyer impact

1. **costCalculator**: free-seat rule (paid spend reading $0 breaks
   every cap — buyer money), prototype-safe rate lookup, required
   spend fields. Wire strictStageCost/strictCostGate at call sites.
2. **postingPackage**: empty-stake invention + trend variants reach
   the approval screen as if creator-supplied; frame-time validation.
3. **proofStats**: duplicate/fractional rows manufacturing
   "sufficient proof" is a buyer-trust claim; paired denominators.
4. **captionRules**: repair:false rewrite violates creator-copy
   contract; unicode hashtag + banned-phrase evasions; disclaimer
   truncation.
5. **beatSyncCut/textCard/rapidAudit/sceneCardPreview**: provenance
   and geometry honesty (hook-hold contradiction, filter-colour
   injection, unbounded allocation, measured-on-NaN, silent overflow).

## Verification

`bun test src/lib/batch32Options.test.ts` — 10 pass, 0 fail,
53 expect() calls. Targeted only; full suite not run. New files:
`src/lib/batch32Options.ts`, `src/lib/batch32Options.test.ts`,
`docs/batch32-new-options.md`. No existing file edited.
