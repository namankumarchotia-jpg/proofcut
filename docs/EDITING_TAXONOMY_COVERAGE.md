# Editing taxonomy coverage matrix — 9 Dec 2026 (Worker 7, Round 2)

Data: `src/data/editingTaxonomy.ts`. DSL/compiler: `src/lib/editPlan.ts`.
Manual<->code: `src/lib/editPlanConversion.ts`. Optimiser prototype:
`src/lib/editGrammarOptimiser.ts`. Tests: `src/lib/editPlan.test.ts`.

## Coverage counts

- Formats: **20** (8 long-form: documentary, vlog, tutorial,
  podcast/interview, cinematic, sports, music video, ads; 12 short-form:
  reels/shorts, meme, captions-led, hook-led, loop, montage, talking
  head, product, travel, fitness, finance, comedy).
- Techniques: **44** across 12 domains — cuts 5, transitions 4, pacing 5,
  framing 5, captions/typography 3, motion graphics 4,
  effects/animation 5, colour 2, audio/music/SFX 5, overlays/B-roll 3,
  safe zones 1, export 2. (Round 3 added blur-fill-reframe,
  seamless-loop, audio-crossfade — all general-knowledge labelled.)
- Evidence: **25 distilled47** (counted from the 47 Gemini profiles,
  sample size stated), **1 AVE/SHOT** (licence unknown, movie-derived),
  **18 general** (labelled general knowledge, no metric claimed).
- Execution: **15 implemented, 21 partial, 8 missing** (Round 3: compiler
  now delegates to W5 `ffmpegFilters` builders — xfade, keyframed zoom/
  overlay, speed ramp, focal crop, blur-fill, luma mask, safe-zone guides
  emit real filter strings; speed-ramp/PiP/mask-reveal moved missing->
  partial. Render-pipeline execution of compiled steps still pending.)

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

## Leave-one-out pacing evaluation (Round 3, exact)

Predict each profile's avg shot from the other 46: niche-median MAE
**4.137s** (n=31, n=1 niches excluded), global-median MAE **3.760s**
(n=47), optimiser-mean MAE **3.705s** (n=47, hook satisfied 47/47).
Median abs errors 2.20s / 1.95s / 1.92s. Sobering: same-niche peers
predict *worse* than the global median — within-creator variance and
outliers (e.g. comedy 29s) swamp niche signal at current n. The
optimiser is a constraint allocator, not a predictor; its value is
hook/beat satisfaction, not pacing accuracy. Do not market learned
pacing as predictive until the queued 42 profiles land and this is
re-measured.

Manual<->code parity (Round 3): W3 `EFFECT_PRESETS` round-trip through
`editPlanPresetBridge` losslessly and compile to the same ffmpegFilters
steps as code-authored nodes (tested). Demo data pack:
`src/data/demoSamples.ts`, parity-tested against W3 DemoModePanel copy.

## Production vs prototype

- Production-ready: taxonomy data, DSL validation/lint, canonical form +
  approval fingerprint, manual<->code conversion.
- Prototype: optimiser (above), compiler step emission (not yet executed
  by serverRender).
- Not claimed: retention/outcome effects of any technique (profiles
  measure structure, not performance); niche rules beyond n=3
  one-creator entries; AVE/SHOT licence (unknown, labelled).
