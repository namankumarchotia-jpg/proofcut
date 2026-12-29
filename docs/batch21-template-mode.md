# Batch 21E — CapCut template mode + beat-synced auto-cut

Competitor approach applied (Naman, 14 Dec): CapCut templates are why
buyers return — save a reel once, refill slots in one tap, cuts land
on the beat. Built as pure planners (`src/lib/reelTemplate.ts`,
`src/lib/beatSyncCut.ts`), dry, no network/quota, n=1 fixtures.
Approval gate and licence honesty unchanged; nothing auto-publishes.

## What a template is here (and is not)

A template carries **structure only**:

- **Clip slots** — per scene: role (`hook`/`proof`/`body`/`payoff`),
  duration + share of reel, the visual rung that supplied the source
  (`creator`, `proof_card`, `candidate`, `text_card`, …), 9:16.
- **Text slots** — hook/caption/voiceover per scene with grammar,
  `maxChars`/`maxWords` caps, and a shape note ("6 words, contains a
  number slot"). **Never the literal source text** — refilling with
  the source reel's captions would republish stale claims as the new
  buyer's. A test asserts source hook/caption/figures do not appear
  in the serialized template.
- **Number slots** — bound to buyer-detail fields (`figure_1`, …)
  with unit key + label hint. Only figures that actually appear
  verbatim in a source scene become slots; the rest are noted, not
  silently dropped.
- **BGM slot** — BPM, energy band, beat-map presence, mood, and a
  licence note that always states the source licence **does not
  transfer**. A template grants no licence.
- **Style profile** — caption grammar/karaoke style, layout zones
  (safe-zone notes), hook shape, loop strategy, target pacing.

`structureHash` (FNV-1a over roles/durations/rungs/slot shapes/BPM
band; name/id/text excluded) is the identity: the library dedupes by
it, and the sanitizer recomputes it on load — a mismatch is reported
as corruption, never repaired into something plausible.

## Library

`TemplateLibrary`: add (sanitized, deduped by structure hash),
list/filter by niche + format, text search, apply counts (sorted by
use), JSON round-trip with a load report naming every rejected entry
and why. In-memory/JSON only — persistence wiring is spec'd below.

## One-tap apply

`applyTemplate(template, { topic, buyerDetail, footage, texts, bgm })`
returns a scene plan plus warnings, placeholders, licence notes, and
`ready` (true only when every required slot is honestly filled):

- Buyer figures bind verbatim from the **new** detail (same unit
  first, then order; unit mismatch warned). Missing figure →
  disclosed `[your figure: label]` placeholder, `ready=false`,
  nothing invented, source figure never reused.
- Missing footage for a footage slot → exact shot-list instruction
  ("Film or supply a 2.5s vertical hook clip…"), not stock passed off
  as the buyer's. Text/proof/hook-card rungs fill as text cards.
- Overflow text is flagged with counts and kept whole — never
  silently truncated to fit the slot.
- Mismatch warnings: clip shorter than slot (slow-down factor; under
  0.5x blocks ready), much longer (trim), non-9:16 (reframe), BGM BPM
  >15 off template, unknown BPM.
- Unknown/unconfirmed licence on any footage or the BGM blocks
  `ready` with a plain note. Result is always
  `pending_creator_approval`, `autoPublish: false`.

## Beat-synced auto-cut planner

`planBeatSyncCut(clips, beatMap, opts)` — greedy cut placement:

- Evidence order is honest: **beat timestamps** > **BPM grid
  (estimated, anchor-at-0 disclosed)** > **none**. Beatless = cuts
  follow template slot rhythm, disclosure says "NOT beat-synced",
  and `cutOnBeatRatio` is `null` (unknown), never 0 or 1.
- Downbeats preferred inside the min/max shot window (default
  0.8–4s); no beat in window → off-beat cut at ideal length with a
  disclosure, rather than breaking shot limits to chase a beat.
- **Hook hold**: no cut before 2.5s (configurable) even if beats
  land earlier.
- Shots map back to source clips with offsets; drop-spanning shots
  and over-long clips produce speed-ramp **suggestions** with factors
  ("not applied") — ramps stay a creator decision.
- Ratio counts only cuts within tolerance of real/estimated beats;
  single-shot plans claim no ratio.

## Evidence

`bun test src/lib/batch21b.test.ts` — **21 pass, 0 fail** (adversarial:
corrupt/tampered template, duplicate slot ids, missing numbers,
slot overflow, unlicensed/short/wrong-aspect footage, beatless BGM,
BPM-only grid, sparse beats, junk beats/clips). `tsc --noEmit` clean.
Only batch21b was run, per instructions; full-suite count not claimed.

## Spec'd, not built (wiring for coordinator)

1. UI: "Save as template" on a run, template library panel, one-tap
   apply form (topic/detail/footage pickers), placeholder checklist.
2. Persistence: store library JSON in the workspace record; apply
   result → draft `ReelRun` scenes through the existing approval gate.
3. Render: feed `PlannedShot[]` into the render lane as cut points;
   apply accepted speed ramps in ffmpeg `setpts`/`atempo`.
4. Beat detection feed: pass existing `beatTimestampsSec`/BPM from
   asset provenance / music track into `BeatMap` (source `detected`);
   drop detection is not built — `dropSec` is accepted, not measured.
5. Template sharing/marketplace: deliberately not built — a shared
   template must not become a licence-laundering path; needs its own
   rights review first.

## Remaining, ranked

1. Wire apply → draft run + approval gate (makes it a product feature,
   not a planner).
2. Beat-map feed from existing detection + render-lane cut points.
3. Library persistence + UI.
4. Drop detection; ramp rendering.
5. Cross-niche template suggestions (structure hash similarity) —
   only after real apply-count data exists; n=1 today, no claims.
