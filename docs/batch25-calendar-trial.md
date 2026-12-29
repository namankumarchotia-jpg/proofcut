# Batch 25A — batch calendar planner + first-3s live trial harness (14 Dec 2026)

Local only. No push/PR/merge/publish. Approval gate on; licence honesty;
nothing auto-posts; no provider calls. These are the two options
specced-but-not-built at the end of `docs/batch24-new-options.md`, built dry
as pure functions in `src/lib/batch25Calendar.ts`
(+ `src/lib/batch25Calendar.test.ts`, 49 tests). No existing file edited;
wiring into generation/UI/approval queue is a later batch.

## 1. Batch calendar planner — `planBatchCalendar(reels, options)`

Schedules approved **and** pending reels across dates so a buyer sees the
shape of their week, with gates fail-closed:

- **Ready means ready.** `readiness: 'ready'` only when approval is
  `approved` AND licence is `cleared`. Pending/changes-requested approval or
  unknown/pending licence schedules as `tentative-blocked` with named
  blockers. Rejected approval and blocked/expired licence are never
  scheduled. Duplicate reel ids are refused.
- **Series order preserved.** Episodes (`seriesId` + `seriesIndex`) post in
  index order regardless of input order or priority, with a configurable
  minimum gap (`seriesMinGapDays`, default 1; 0 allows same-day later
  slots). Duplicate/missing series index refused; an unscheduled episode
  cascades — later episodes are refused rather than silently skipping one.
  A predecessor absent from the batch is assumed already posted.
- **Topic cooldown.** Same `topicKey` (normalised) spaced at least
  `topicCooldownDays` apart (planning default 3; 0 disables). Missing topic
  key warns instead of pretending spacing was applied.
- **Timezone-aware, clock-free.** Caller passes `startDateKey`
  (YYYY-MM-DD), IANA `timeZone`, `postingTimesLocal`, optional
  `allowedWeekdays` and `horizonDays` (default 14). Each entry carries
  local date/time, zone, and the computed UTC instant (DST-aware via
  `Intl`; verified for Asia/Kolkata and America/New_York EST/EDT). The core
  never reads the system clock.
- **Windows + priority.** Per-reel `earliestDateKey`/`latestDateKey`;
  higher `priority` schedules first among series-eligible reels. Greedy
  earliest-fit — disclosed heuristic, not a globally optimal packing.
  Anything unplaceable lands in `unscheduled` with reasons.
- **Manual posting steps.** Every entry: `autoPost: false` and a human
  checklist (obtain approval / verify licence when blocked, re-watch,
  export, upload manually, preview, press post yourself, record URL).
- **Quota estimate per planned generation.** Lane names mirror
  `server/quotaBudget.ts` (generation/critique/vision/tts) without importing
  it. Planning default 1 generation + 1 critique call; vision/TTS added
  only when the reel declares the need; per-reel and per-plan overrides;
  `already-generated` = 0; `unknown` generation state is counted as
  needs-generation and warned, never assumed free. Totals plus a
  by-generation-due-date breakdown (posting date minus
  `generationLeadDays`, default 2; overdue lead and over-daily-budget dates
  flagged, not silently moved).

## 2. First-3s live trial harness (dry) — plan, record, compare, stop

The honest successor to another dry variant generator: it plans a real
trial and records real outcomes; it makes no provider calls and posts
nothing.

- **Cells.** `planFirst3sTrial(variants, niches, {anchorVariantId, …})`
  builds hook-variant × niche × replicate cells. Run order rotates variant
  order by niche so the anchor is not always first (order-effect spread;
  deterministic, no RNG — not randomisation). `maxCells` truncates with the
  drop reported.
- **Gates + quota budget counting.** Variants not approved+licence-cleared
  produce `blocked-gates` cells consuming 0 quota. Runnable cells are
  counted against `quotaBudgetCalls` in run order; cells past the budget
  are `over-budget`, with planned/over/remaining totals. No budget supplied
  ⇒ `fitsBudget: null`, never assumed.
- **Result recording schema.** `TRIAL_RESULT_SCHEMA`
  (`batch25-trial-result-1`): required `cellId, postedAtISO, platform,
  impressions, stayedPast3s, quotaCallsActual, recordedBy`; optional skips,
  saves/shares/comments, https `postedUrl`, notes. Counts, not rates;
  `validateTrialResult` enforces integer counts and
  stayed + skipped ≤ impressions; `recordTrialResult` appends immutably to
  a ledger, refuses duplicates/unknown/blocked cells, sums actual quota.
- **Comparison vs anchor.** `compareTrialToAnchor` pools cells per variant,
  reports stayed-past-3s rate and percentage-point delta vs the anchor.
  Below `minImpressionsPerCell` (planning default 200) for either side the
  verdict is `insufficient-data` however big the gap looks; inside a rough
  two-proportion noise band (±1.96 SE) it is `inconclusive`. The band is a
  guard against over-reading small samples, not a significance claim, and
  niches are pooled (per-niche reads need bigger samples).
- **Stop rules.** `evaluateTrialStopRules`: quota cap reached (explicit
  rule or plan budget), all planned cells recorded, skip-rate ceiling
  (default 0.9, only at/above minimum sample), futility (every challenger
  trails the anchor by ≥ `futilityMarginPp`, default 10pp, at minimum
  sample — never while a challenger is unmeasured).
- **Honest disclosure.** `UNCALIBRATED_DISCLOSURE` rides on every plan,
  ledger, comparison and stop evaluation: thresholds and quota numbers are
  planning defaults, no live trial has run through this harness, and no
  hook-performance claim may be drawn from a plan alone.

## Evidence

- `bun test src/lib/batch25Calendar.test.ts` — 49 pass, 0 fail
  (gates, cooldown, series order/cascade, windows, DST/IST conversion,
  quota lanes/due dates, trial cells/budget, schema validation, anchor
  comparison incl. insufficient/inconclusive, all four stop rules).
- `tsc --noEmit` (full project) — see batch report for result.
- No clock reads or network calls in the core module (grep-verified).

## Limits / next wiring

- Greedy packing can leave a reel unscheduled where a smarter packing would
  fit; reasons are reported so a human can adjust horizon/cooldown.
- Trial comparison pools niches and uses one measurement window; platform
  analytics definitions of impressions/skips vary and must be recorded as
  shown, never back-filled.
- Wiring (approval queue → calendar, licence ledger → statuses, quota
  budget → estimates, UI) is deliberately not in this batch; modules are
  pure and approval-gated by construction.
