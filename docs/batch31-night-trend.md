# Batch 31 lane B — night sampler + trend catalogue supplier

Local only. No push/PR/merge/publish. Zero provider quota
(local ffmpeg + arithmetic). Approval gate on; licence/trend
honesty; no score movement claimed.

## 1. Night sampler writing `nightLuminanceSamples`

Batch 30 wired the strict night audit into approval/render, but
no sampler wrote samples, so night read unmeasured on every real
run. Now it does:

- `src/lib/nightSampler.ts` (pure) — `planNightSampling` decides
  per scene: `frame_extract` (visual asset with recorded
  image/video kind; seek = sourceStart + scene midpoint, clamped
  inside the asset duration), `card_colour` (text/proof/hook card
  with no footage asset; surface = recorded brand background hex),
  or `unmeasured` (creator placeholder, missing asset, audio/
  unknown-kind asset, corrupt scene identity/duration — carried
  unrepaired so the strict audit hard-blocks it).
  `assembleNightSamples` runs frame items through the existing
  `sceneLuminanceSamplesFromFrames` (coverage floor included),
  card items through `relativeLuminanceOfHex`, and everything
  without usable pixels stays `declared_only` = unmeasured.
  The strict `auditNightLuminance` runs with expected-scene
  completeness; partial measurement fails, unmeasured never
  passes, `brightShare` stays null when unmeasured.
- `server/nightFrameSampler.ts` — executes frame extraction with
  ffmpeg via execFile arg array (no shell), downscaling the
  source frame to a 54x96 rgb24 grid
  (`pixelGridFromRgbBytes`). Per-scene cap 2.5s, total cap 15s;
  missing file/ffmpeg/timeout/short decode = named unmeasured
  for that scene, never an assumed value. Injected exec/clock
  seams for tests.
- Pipeline: `server/geminiPipeline.ts` samples after visual
  evidence over the final `normalizedScenes`, resolving asset
  files via the existing `resolveMediaPath`, and persists raw
  `nightLuminanceSamples` + `nightSampler` provenance record
  (per-scene method/status/reason, measuredAt,
  `quota: 'zero_provider_quota_local_only'`) on both the main
  and cost-limit run records. The disclosure lands in
  `generationRepairs`. A sampler throw degrades to no samples
  (unmeasured warn), disclosed, and never kills generation.
- Sanitize-on-load (`server/store.ts`): samples via
  `sanitizeNightLuminanceSamples` (new in `nightLuminance.ts`) —
  shape-capped, values NOT repaired, corrupt values survive to
  the approval gate which hard-blocks them; non-array/oversized
  drops to unmeasured. Provenance via strict
  `sanitizeNightSamplerRecord`; corrupt drops whole, never
  backfilled. Approval still recomputes from raw samples, so
  editing provenance cannot unblock a reel.

Honest limits, disclosed in every record: frame samples are
SOURCE-asset pixels at the scene midpoint, not the rendered
composite (captions/scrim/crop unmeasured — rendered-frame read
still owed at render time); card colour is the brand background
(text ink unmeasured). Consequence to expect: a run with a
placeholder/unresolvable scene now carries partial samples, so
the agency night gate blocks (personal warns) instead of the
previous absent-samples warning — that is the fail-closed
semantics batch 30 specified, now with real data behind it.

## 2. Trend catalogue supplier feeding modesPipeline

- `src/lib/trendCatalogue.ts` — `supplyTrendCatalogue` builds a
  catalogue ONLY from recorded inputs: workspace audio materials
  (licence label verbatim, measured BPM, mood/descriptive tags,
  duration, detected beats), buyer-attested platform sounds
  (platform + strict attestedAt required; missing/future-dated
  excluded by name), and recorded trend claims keyed by track id
  (source + platform + strict observedAt required; malformed/
  future/unknown-track claims rejected by name). Duplicate
  material records (same source page/title/licence) collapse to
  one entry and are counted. `commercialAllowed` is never
  asserted (licenceRules decides in the matcher);
  creator-original audio is `buyer_supplied`, missing licence/
  provenance is lane `unknown`, never upgraded. Corrupt BPM/
  beats are dropped with disclosure, not clamped. Niche tags are
  not invented for library tracks (niche fit reads unmeasured
  there; weights renormalise in the matcher, disclosed).
- Verdicts: `supplied`; `empty_unmeasured` (no recorded tracks/
  attestations — catalogue [], trend unmeasured, nothing seeded
  or invented); `blocked_corrupt_input` (invalid asOfDate —
  dating cannot be checked, nothing supplied).
- `modesPipeline.buildReferenceEntry` accepts `trendCatalogue`
  {materials, platformSounds, trendClaimsByTrackId, niche,
  moodTags, mode, requireCommercial, allowPlatformLane, asOfDate,
  options}: the supplier's catalogue feeds the existing
  `guardedTrendSoundMatch`, request defaults derive from the
  reference structure (BPM/cuts/median shot/duration) + buyer
  niche/mood. The entry's `trendSound` gains verdict
  `'unmeasured'` for the empty case (warning + disclosure, no
  recommendation, no trend claim quoted — entry not blocked, so
  music can be recorded/attested and the entry rebuilt) and a
  `catalogueSupply` record (counts/exclusions/disclosures/track
  ids). Corrupt supply blocks; supplying both raw `trendSound`
  and `trendCatalogue` blocks as ambiguous provenance.

Real recorded-input dry run (read-only, 14 Dec): the
creator_workspace materials (228 records, 16 audio) supply
3 library tracks (13 duplicate records collapsed, 0 trend
claims — none recorded, trend status unknown, no bonus):
"Soundscape - Last 31 - Cinematic Piano" (CC-BY 4.0, 94 BPM),
"Japan Sky…" (CC-BY 4.0, BPM unmeasured), "Music box lullaby"
(CC0 1.0, BPM unmeasured). No platform attestations exist on
record, so that lane supplies nothing until the buyer records
one. Nothing was seeded beyond these recorded inputs.

## Gaps / owed

- ModesPanel (not lane B) does not yet pass `trendCatalogue`
  (workspace materials + niche/mood + asOfDate) into
  `buildReferenceEntry` — one call-site change; the supplier
  surface and entry wiring are built and tested dry.
- No UI/record surface yet for buyer platform attestations or
  recorded trend claims; the supplier accepts them, nothing
  writes them.
- Rendered-composite night read at render time (captions/scrim/
  crop in pixels) still owed; sampler measures source frames +
  card colour only, disclosed.
- Live generation run not executed (quota); sampler verified
  with real ffmpeg on a generated frame + injected seams, and
  the catalogue supplier against the real recorded materials
  read-only.

## Tests

- `src/lib/batch31NightTrend.test.ts` (12) + 
  `server/nightFrameSampler.test.ts` (3, incl. real ffmpeg
  extraction): 15 pass.
- Targeted regressions: batch30Wiring + batch22a + batch23c
  (46 pass), batch22c + batch29Options (43 pass).
- tsc: no errors in lane-B files; full-tree tsc currently fails
  in lane-C files mid-edit (stockMedia/renderPlanConsume) —
  coordinator to re-check after lanes land.
