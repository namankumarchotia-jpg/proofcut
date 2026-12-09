# Editing taxonomy coverage matrix — 9 Dec 2026 (Worker 7, Round 2)

Data: `src/data/editingTaxonomy.ts`. DSL/compiler: `src/lib/editPlan.ts`.
Manual<->code: `src/lib/editPlanConversion.ts`. Optimiser prototype:
`src/lib/editGrammarOptimiser.ts`. Tests: `src/lib/editPlan.test.ts`.

## Coverage counts

- Formats: **20** (8 long-form: documentary, vlog, tutorial,
  podcast/interview, cinematic, sports, music video, ads; 12 short-form:
  reels/shorts, meme, captions-led, hook-led, loop, montage, talking
  head, product, travel, fitness, finance, comedy).
- Techniques: **41** across 12 domains — cuts 5, transitions 4, pacing 4,
  framing 4, captions/typography 3, motion graphics 4,
  effects/animation 5, colour 2, audio/music/SFX 4, overlays/B-roll 3,
  safe zones 1, export 2.
- Evidence: **25 distilled47** (counted from the 47 Gemini profiles,
  sample size stated), **1 AVE/SHOT** (licence unknown, movie-derived),
  **15 general** (labelled general knowledge, no metric claimed).
- Execution: **14 implemented, 17 partial, 10 missing** (see gaps).

Key measured anchors: hard cut 46/47 profiles; zoom punch-in effect
25/47; on-beat music sync 21/47 (not universal); caption-less 14/47;
pacing bands fast/medium/slow-medium/slow-sparse from the Knowledge Book;
per-niche n=3 entries are one creator each, not niche rules.

## Gaps (missing execution, ranked by likely value)

1. **General keyframe track** (scale/position/opacity/easing/masks) —
   only presets exist (Ken Burns, punch-in). This is the biggest
   manual-vs-code parity gap: pros think in keyframes.
2. **Split-screen + picture-in-picture** — FFmpeg hstack/overlay possible,
   not in render pipeline; podcast/product formats need them.
3. **Speed ramps** — setpts/atempo per segment; fitness/sports/travel.
4. **SFX library + placement**, **music sidechain ducking** — audio is
   gain + loudnorm only.
5. **Match cut / shot-similarity**, **callout tracking** — need vision;
   no face/shot tracking today (subject-centre heuristic only).
6. **Mask reveals, video glitch, before/after dual grade, progress bar,
   chart renderer, lower-third component** — canvas could host several.
7. **Beat detection** — beat-snapping has a tolerance constant but no
   audio analysis; optimiser accepts beat times it cannot yet measure.
8. **DSL -> serverRender wiring** — compiler emits ordered steps
   (FFmpeg fragments / graphics ops / audio ops / manual-review);
   executing them in the render pipeline is the next integration step.
   Until then the DSL is a validated, hash-bindable plan layer, not a
   second renderer. Manual controls are generated from taxonomy param
   specs and round-trip losslessly (tested for all 41 techniques), but
   no Studio panel renders them yet (UI ownership).

## Edit-grammar optimiser — measured, honestly

Prototype: exact DP allocation of scene durations (0.1s grid) minimising
pacing deviation + beat misalignment subject to hook/min/max constraints.
Measured over all 47 profiles (30s reel, target = profile avg shot
clamped 0.8-8s, hook <=2s, synthetic beats every 0.5s):

| Metric (mean over 47) | Equal-split baseline | Optimiser |
| --- | --- | --- |
| Hook constraint satisfied | 10/47 | **47/47** |
| Mean cut-to-beat distance | 0.190s | **0.082s** (beatWeight 4) |
| Pacing MSE vs target shot | **0.062** | 2.876 |

Verdict: it buys constraint satisfaction (hook always, beats closer) at a
large pacing-deviation cost — partly because clamped targets and scene
counts make the constraints genuinely conflicting for slow profiles.
Equal split is optimal for pacing deviation alone by construction, so
"beats baseline" would be a hype claim; the honest claim is constraint
handling with a visible tradeoff knob (beatWeight). Keep as documented
prototype; wire into generation only with real beat detection and a
pacing-cost budget, then re-measure on real reels.

## Production vs prototype

- Production-ready: taxonomy data, DSL validation/lint, canonical form +
  approval fingerprint, manual<->code conversion.
- Prototype: optimiser (above), compiler step emission (not yet executed
  by serverRender).
- Not claimed: retention/outcome effects of any technique (profiles
  measure structure, not performance); niche rules beyond n=3
  one-creator entries; AVE/SHOT licence (unknown, labelled).
