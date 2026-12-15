# Batch 28 piece D — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. New files only:
`src/lib/batch28Options.ts`, `src/lib/batch28Options.test.ts`, this doc.
No existing file edited. Approval gate on; licence honesty; no invented
metrics (thresholds are disclosed planning defaults); quota disclosed
per option (all zero — pure local audits). Nothing claims score
movement; live best stays whatever live runs prove.

Read first: batch23/24/25/26/27 new-options docs, to avoid rebuilds.
Hunted outside parallel-owned modules (uploadReel, uploadChecksum,
providerOutputRepair, hookScore, compositionScore, colourCast,
typeScale, layoutSafeZones, captionRules, proofStats, screenplayParser,
llmResilience, batch27Options, UI/store/approval wiring): ffmpegFilters,
timelineEditor, beatSyncCut, soundPlanAudit, stockLicenceRecord,
audioProcessing, captionGrammar.

## Defects found (all probed with throwaway scripts, not guessed)

Fail-open validation again, in render/timeline/sound/licence/media
modules this time:

1. **ffmpegFilters emits NaN/injected filter strings.**
   `buildXfadeStep(accumulatedSec: NaN)` -> `xfade=...:duration=NaN:offset=NaN`;
   overlay with NaN width -> `min(max(0.000,0),NaN)`; focal crop NaN ->
   `crop=NaN:NaN:NaN:NaN`; safe-zone guides accept tray -500 / rail
   99999; opacity `fadeOutStartSec: NaN` -> `fade=t=out:st=NaN`;
   speed ramp accepts start -5, overlapping segments and NaN speed
   (silently clamped to 0.25) and reports 30s output for 13s of
   segments; `easingExpr`/`keyframeExpr` interpolate caller variable
   names unescaped (`p);movie=/etc/passwd[p` passes through — filter
   injection if a var name ever comes from plan/provider data); empty
   zoom keyframes -> `zoompan=z='0'` (division by zoom downstream).
   Unknown xfade transition silently becomes `fade`.
2. **timelineEditor corrupt totals + export QA passes clipping.**
   `totalDurationSec([Infinity,-5])` -> Infinity; `sceneStartsSec`
   goes negative; `captionWindowSec(NaN,NaN)` -> NaN offset/duration;
   `splitTextAtFraction(text, NaN)` -> `['', whole text]`; trim stores
   NaN caption timing with `ok:true`; `caption_text` silently
   truncates at 2000 chars; `exportQa` passes true peak **+5 dBTP**
   (never checked — LUFS -14 alone passes), file size -1024 and
   Infinity as `pass` ("-1 KB" / "Infinity KB").
3. **beatSyncCut/soundPlanAudit pass on NaN.**
   NaN min/max/hookHold/tolerance -> `ok:true`, one uncut 10s shot;
   `targetDurationSec: -5` -> `ok:true`, total -5s, zero shots;
   duplicate clip ids untraced; template-rhythm NaN entries silently
   ignored. `auditSoundPlan` passes with NaN scene/cue counts and
   with 99 cues on 2 scenes. `auditDuckingPlan` passes
   `renderGain: 2.0` (outside-voice gain 2 = clipping) when the
   envelope stacks to 0.07; voice windows -10..100s on a 10s reel
   inflate coverage to 100%; `rampMs: NaN` prints "ramp NaNms".
4. **stockLicenceRecord audit trusts stored flags.**
   A pick labelled `licence unknown` with `licenceUnknown:false,
   commercialAllowed:true` audits `unknownShare: 0`; 99 extra clean
   picks for non-needed scenes dilute one unknown to 0.01; empty
   `picks: []` with a stock scene reports `recorded:true,
   unknownShare: 0`; `sanitizeStockLicencePicks` keeps duplicate
   scene numbers and `javascript:` source URLs;
   `sceneNeedsLicenceRecord` misses case variants (`Licensed_Stock`)
   and unclassified source types carrying a `visualAssetId`.
5. **audioProcessing invents format / silences voice / SSRF gaps.**
   `parseWavPcm16` accepts data-before-fmt and no-fmt WAVs, inventing
   24000Hz mono PCM16; channels 255 / sampleRate 1 pass; truncated
   data chunks silently shortened. Loudness with NaN sampleRate ->
   `hasAudio:true, durationSec: NaN`; pure silence -> `hasAudio:true`.
   `normalizeWavBase64(targetRmsDb: NaN, peakCeilingDb: NaN)` silences
   the voice (RMS -96) and still reports `normalized:true`; positive
   ceiling breaks its own no-clipping guarantee.
   `isSafeRemoteMediaUrl` allows `foo.localhost`, `localhost.`,
   CGNAT `100.64.0.1`, multicast `224.0.0.1`, broadcast
   `255.255.255.255` (integer/hex/octal loopback forms are already
   normalised by URL parsing and blocked — verified, no defect there).
6. **captionGrammar (specced below, not built).** `captionTokens`
   strips non-ASCII: a Hindi caption identical to its voice line
   aligns 0 and the gate blocks it as a noun label; `-5%` matches
   `5%` (sign dropped in `captionNumbers`); one shared number marks
   every caption number matched (`500 900` vs voice `500` scores 1);
   `durationSec: Infinity` -> `charsPerSec: 0`, gate passes.

Fixes for 1-5 are built in the new file as strict audits that delegate
to the existing builders/audits only on valid input; owning modules
should adopt the guards at source in a later batch (especially
ffmpegFilters NaN geometry, exportQa true-peak, stockLicenceRecord
flag recomputation, normalizeWavBase64 param guard).

## Built dry: `src/lib/batch28Options.ts` (+ tests, 21 pass)

Design rule carried from batches 25-27: invalid/NaN/unparseable input
blocks or reads unmeasured, never passes; nothing silently clamps,
truncates or substitutes.

1. **Strict FFmpeg filter-plan audit** — `auditFfmpegFilterPlan`.
   Xfade/overlay/focal-crop/guides/opacity/speed-ramp/zoom sections
   validated (finite geometry, known transition, keyframes non-empty
   and strictly increasing, zoom values 1-3, speed 0.25-4 without
   silent clamp, segment overlaps block / gaps warn, expression
   variables allow-listed); filters built only for valid sections,
   blocked sections return null. Driver: a NaN filter string fails
   the whole render after generation quota is spent; an injected
   expression is worse. Quota/cost: none, protects render spend.
   Licence: n/a. Approval: block = do not render.
2. **Timeline + export-QA integrity** — `auditTimelineIntegrity`,
   `auditSplitFraction`, `strictExportQa`. Corrupt durations read
   total/starts as null; duplicate scene numbers, NaN caption
   windows and past-scene captions block; >2000-char captions warn
   before silent truncation. Export QA: corrupt measurements fail,
   true peak checked against a disclosed -1.0 dBTP planning ceiling,
   0-byte/negative/Infinity size fails, unmeasured stays unmeasured.
   Driver: export QA is the last gate before a buyer posts a clipped
   or empty file. Quota/cost: none. Licence: n/a. Approval: block =
   do not approve/export.
3. **Beat/sound-plan integrity** — `auditBeatSoundPlan`. Beat opts
   (min/max/hookHold/tolerance/target/rhythm/BPM/drop), clip-id
   uniqueness, scene/cue count sanity, gains in (0,1] (no hidden
   boost), voice windows inside the reel, ramp range — all validated
   before delegating to `planBeatSyncCut`/`auditSoundPlan`/
   `auditDuckingPlan`; legacy floor/ducking failures block, beat
   disclosures surface separately from warnings. BPM 20-300 and
   tolerance max 0.5s are disclosed planning defaults. Driver: sound
   is a scored dimension and the B11 voice-only regression shape;
   NaN-pass audits hide the next one. Quota/cost: none. Licence:
   n/a (BGM rights stay with the licence ledger). Approval: block =
   fix plan before render/approve.
4. **Stock-licence snapshot integrity** —
   `auditStockLicenceSnapshotIntegrity`. Flags recomputed from the
   licence label (stored flags never trusted), unknown share measured
   over needed scenes only (extra picks excluded, empty snapshot
   reads share 1), duplicates block, non-https provenance URLs and
   misclassified asset-carrying scenes warn; unknown/NC/ND block in
   agency mode, warn in personal attestation mode. Driver: agency
   buyers answer "what licence was this scene under?" from this
   snapshot — a tampered/diluted share is a takedown risk. Quota/
   cost: none. Licence: surfaces records, never clears rights.
   Approval: block = do not approve/export for the client.
5. **WAV / normalize / remote-media intake integrity** —
   `auditWavHeader`, `auditNormalizeParams`, `auditRemoteMediaUrl`.
   fmt must precede data; PCM16, channels 1-2, sample rate
   8000-192000 (disclosed planning ranges), byteRate/blockAlign
   consistency, truncated data blocks, duration only when measured.
   Normalize target/ceiling ranges block NaN/positive-ceiling before
   any sample is touched. URL audit blocks localhost subdomains/
   trailing dot, .local/.internal/.home.arpa, CGNAT, multicast,
   reserved/broadcast, IPv6 literals; non-standard port warns;
   `fetchReady` is always false with a named DNS resolve-and-pin +
   redirect re-check step — a hostname check never proves where a
   fetch lands. Driver: voice takes and remote stock are intake
   surfaces; corrupt/silenced audio and SSRF-shaped URLs must fail
   before spend. Quota/cost: none, protects download/render spend.
   Licence: URL audit is not a rights check. Approval: block = do
   not fetch/normalize/render.

## Specced, not built

- **captionGrammar Unicode/number integrity (defect 6)** — owner fix
  in captionGrammar: Unicode-aware tokenisation (letters/marks, not
  `[^a-z0-9%]`), signed numbers, per-number matching instead of
  any-shared-number, finite-duration guard in the gate. Specced
  because a wrapper would duplicate the grammar/alignment logic and
  drift; every caller needs it at source. Zero quota. Until then,
  non-Latin captions should be routed to human review, not auto-
  blocked as noun labels.
- **DNS resolve-and-pin fetch step** — server-side resolver behind
  `auditRemoteMediaUrl`'s requiredVerification (reject private
  answers, pin address, re-audit redirects, cap bytes/time). Needs
  server wiring (parallel-owned); the audit already names the step
  so it cannot be silently assumed done. Local compute only.

## Rejected (honest rebuilds)

- **Another caption legibility/alignment scorer** — rejected:
  captionGrammar gate, 23D accessibility audit, 24D silent-viewing
  audit exist; defect 6 is a tokenisation bug in the existing gate,
  not a missing scorer.
- **Clamping gains/durations/sizes into range** — rejected again:
  renderGain 2 -> 1 or NaN duration -> 0 invents a plan/measurement;
  blocking and fixing the source record is the honest path.
- **Declaring remote URLs "safe"** — rejected: without DNS pinning
  that claim is false; option 5 passes URL text only and keeps
  `fetchReady: false`.

## Verification

`bun test src/lib/batch28Options.test.ts` — 21 pass, 0 fail. Each test
block pins one probed defect, including legacy-behaviour assertions
(NaN xfade filter, exportQa pass at +5 dBTP, sound floor pass on NaN
counts, unknownShare dilution to 0.01, normalize NaN silencing,
SSRF-shaped URLs allowed) so the defect evidence stays executable.
Neighbouring suites unchanged: ffmpegFilters/timelineEditor/
audioProcessing — 39 pass. Strict `tsc` on the two new files
(`--ignoreConfig --strict --types node --module esnext
--moduleResolution bundler`) — clean. No live score claimed; wiring
into render/export/sound/licence/intake paths is a later batch.
Recommended owner fixes at source: ffmpegFilters geometry/var guards,
timelineEditor totals + exportQa true-peak/size, beatSyncCut opt
guards, soundPlanAudit count/gain guards, stockLicenceRecord flag
recomputation + share denominator, audioProcessing fmt/normalize/URL
guards, captionGrammar Unicode tokenisation.
