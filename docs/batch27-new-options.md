# Batch 27 piece D — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. New files only:
`src/lib/batch27Options.ts`, `src/lib/batch27Options.test.ts`, this doc.
No existing file edited, no IMPLEMENTATION/zip edit. Approval gate on;
licence honesty; no invented metrics (thresholds are disclosed planning
defaults); quota disclosed per option (all zero — pure local audits).
Nothing here claims score movement; live best stays whatever the live
runs prove.

Read first: batch23/24/25/26 new-options docs, to avoid rebuilds.
Hunted outside parallel-owned modules (costCalculator, licenceRules,
assBuilder, contrast, approvalIntegrity, audioHookEvidence,
batch25Calendar/CalendarTrialPanel/store): uploadReel, uploadChecksum,
providerOutputRepair, hookScore, compositionScore, colourCast,
typeScale, layoutSafeZones, captionRules, proofStats, screenplayParser,
llmResilience, stockSemanticMatch, timelineExport, coherenceLint,
seamLint, assetRegistry, postingPackage, voiceDelivery, humanVoice.
Guarded already, no defect claimed: coherenceLint voice-timing/snap
(NaN total -> null), layoutSafeZones subtractTimeWindows, timelineExport
(NaN fps/duration clamped with disclosure, control chars stripped,
AE script JSON-escaped), stockSemanticMatch (unknown licence ineligible
for agency; NaN embedding -> relevance null), postingPackage hashtag
guard, humanVoice take validation, assetRegistry (unknown licence
flagged, duplicates merged).

## Defects found (all probed with throwaway scripts, not guessed)

Fail-open validation again, in intake/scoring/proof modules this time:

1. **uploadReel intake accepts renamed files.** `validateUploadMedia`
   needs extension OR mime: `a.mp4.exe` + `video/mp4` -> ok:true;
   `x.html` + `video/mp4` -> ok:true; `evil.mp4` +
   `application/octet-stream` -> ok:true. Mismatch is never checked,
   and this validator is the one wired into UploadToReelView /
   AgencyClientsView / ProductionQueueView. `planUploadChunks(NaN |
   Infinity)` -> `totalChunks: NaN`; `missingUploadChunks(NaN, …)` ->
   `[]` (nothing missing); `formatUploadMb(NaN)` -> `"NaN MB"`.
2. **uploadChecksum: corrupt manifest reads complete.**
   `emptyChecksumManifest(NaN, 8)` -> `totalChunks: NaN`, zero chunk
   digests, `manifestComplete: true`. `chunkSize: 0` throws RangeError
   (Array length). `manifestComplete` also ignores the whole-file
   digest entirely, so "complete" never proves the assembled file.
3. **providerOutputRepair: out-of-range critique scores are usable.**
   `coerceCritiqueScore` has no range check: `999 -> 999`, `-3 -> -3`;
   `normalizeCritiqueOutput` with hook 99 / sound-off -5 returns
   `usable: true` with those scores. One corrupt provider reply
   inflates any panel average / approval maths downstream. (`"85%"`
   already returns null — good; `"9/10"` -> 9 is fine.)
4. **hookScore scores corrupt durations.** Scene 1 `durationSec: NaN`
   -> score 5.8, pacing "Scene 1 runs NaNs…"; `Infinity` -> 5.8;
   `-5` -> 6.9. `truncateHookCaptionOverlay(text, NaN)` -> `""`
   (silent hook-caption loss), `maxWords: -2` -> one word.
   `computeRetentionRead` with a -10s scene calls it a "tight opening",
   risk low.
5. **Visual scorers clamp corruption into plausible scores.**
   `scoreComposition` negative-size box (w/h -0.5) -> 0.718 "spiral";
   NaN box x silently clamps to the frame edge and still scores.
   `estimateCast({r: NaN, g: 128, b: 128})` -> too_cyan, strength
   0.938, and `complementaryCorrection` then prescribes a 0.35-opacity
   overlay for an unmeasured frame; `castConsistencyAudit` with a NaN
   scene returns no issues. `deriveTypeScale({basePx: NaN | Infinity})`
   -> NaN sizes, `warnings: []`. `auditLayoutOverlaps` with NaN or
   negative-size rects -> `[]` (reads as a clean layout).
   `captionBandContrastRatio(alpha 2)` -> 21 (perfect), alpha -1 ->
   1.11, background 5 -> 12.6: impossible inputs, passable outputs.
6. **proofStats: implausible proof numbers presented as resonance.**
   Saves/shares 5000 on reach 100 -> "strong resonance with the small
   test audience"; summary saves-per-reach 500%. `avgWatchTimeSec: -5`
   and `skipRatePct: 250` pass through into the summary; negative
   baseline followers -> `currentFollowersEstimate: -3`. These are the
   numbers an agency buyer shows a client.
7. **screenplayParser invents a script from binary.** `x.exe` content
   and control-char garbage both parse as a 1-scene "Untitled Fountain
   Script"; empty input -> 0 scenes with no error/warning field.
   Import mode would spend generation quota on garbage.
8. **llmResilience backoff NaN (specced below, not built).**
   `computeBackoffMs(NaN)` -> NaN, `baseMs: NaN` -> NaN; a NaN sleep
   is effectively 0ms, so a corrupt retry counter hammers the provider
   — a free-tier quota risk. Owner-module fix is one guard; noted here
   rather than wrapped, because every caller needs it at source.

Fixes for 1–7 are built in the new file as strict audits/wrappers; the
owning modules should adopt the guards at source in a later batch
(especially providerOutputRepair range checks and uploadReel
ext/mime agreement, where every caller benefits).

## Built dry: `src/lib/batch27Options.ts` (+ tests, 18 pass)

Design rule carried from batches 25/26: invalid/NaN/unparseable input
blocks or reads unmeasured, never passes; nothing silently clamps,
truncates or substitutes (clamping 99 to 10 invents a score).

1. **Strict upload intake + checksum-manifest audit** —
   `auditUploadIntake`, `auditChecksumManifest`. Extension and MIME
   families must agree (unverified MIME warns and names the required
   server-side sniff step — extension+MIME agreement is never presented
   as content proof); dangerous/double extensions block; chunk plan
   only for finite positive size within the existing cap; manifest
   shape/digests validated, missing chunks listed, "complete" requires
   chunk digests AND the whole-file digest. Driver: agency/client
   uploads are the top of the funnel; a renamed/corrupt file discovered
   after transcription+vision spend wastes the buyer's free quota.
   Quota/cost: none, and it protects quota. Licence: n/a (intake is
   not a rights check). Approval: block = do not ingest; nothing
   auto-publishes.
2. **Critique score integrity** — `auditCritiqueScores`,
   `auditSceneDurationsForScoring`, `strictTruncateHookCaption`.
   0–10 range enforced without clamping; percent strings rejected as
   ambiguous; component mean only when all six scores are real;
   overall-vs-mean divergence >2.0 warns (disclosed planning default).
   Scene durations must be finite/positive before hook/retention
   scoring; hook truncation blocks a corrupt word limit and flags
   truncation. Driver: average quality is the product's headline
   number — one 99 in the average makes every batch comparison lie.
   Quota/cost: none. Licence: n/a. Approval: unusable scores must not
   feed approval maths when wired.
3. **Visual-measurement integrity audit** — `auditVisualMeasurements`.
   Subject box, mean colour, type base, layout rects and caption-band
   alpha/background are validated before their scorers run; corrupt
   sections return null + block (unmeasured), and
   `correctionAllowed` is false unless the cast was actually measured,
   so no colour correction is prescribed from NaN. Partially
   out-of-frame subjects warn (clipping is real) rather than clamp
   silently. Driver: sound-off legibility/composition are scored
   dimensions; clamped fake scores hide render defects until posting.
   Quota/cost: none. Licence: n/a. Approval: block = re-measure
   before approve/render.
4. **Post-outcome plausibility audit** — `auditPostOutcomePlausibility`.
   Negative/NaN counts, skip rate outside 0–100%, negative watch time
   or baseline followers block; saves/shares above reach warn as
   "verify the hand-copied numbers" and the rate is withheld (a
   plausibility flag, explicitly not a platform rule — repeat views
   exist, so it never blocks alone); missing metrics stay missing,
   rates are null when unmeasured, never 500%. Driver: agency buyers
   reporting proof to clients — one transcription slip currently
   becomes "strong resonance". Quota/cost: none. Licence: n/a.
   Approval: block/warn verdicts gate client-facing proof export.
5. **Script-import audit** — `auditScriptImport`. Extension whitelist
   (.fountain/.fdx/.txt/.md), empty/oversize (2M chars, disclosed
   planning default) and binary-content (control-char ratio) checks
   before parsing; zero-scene parses block; no-dialogue and untitled
   scripts warn so voiceover is never silently invented from action
   text. Driver: script-to-video import is a buyer entry point;
   garbage in currently becomes a generated reel. Quota/cost: none,
   and blocking here saves generation quota. Licence: imported script
   rights are the buyer's to confirm — surfaced, never cleared.
   Approval: block = do not generate.

## Specced, not built

- **Strict backoff guard (defect 8)** — guard `computeBackoffMs`
  inputs at source in llmResilience (non-finite retry/base/max/floor
  fall back to disclosed defaults with a resilience-record note), plus
  a per-stage retry-call budget disclosure (each retry is another
  provider call against free-tier quota). Specced because the fix
  belongs in the owner module for all callers; a wrapper here would
  leave the live path unguarded. Zero quota; protects quota.
- **Content-sniff intake step** — ffprobe/magic-byte verification
  behind `auditUploadIntake`'s requiredVerification. Needs server
  wiring (parallel-owned store/upload path); the audit already names
  the step so it cannot be silently assumed done. Local compute only,
  no provider quota.

## Rejected (honest rebuilds)

- **Another hook/retention scorer** — rejected again (see batch 26):
  hook tournament, retention-cliff predictor, script rubric exist;
  ceilings are creator material and live data. Option 2 instead makes
  the existing scores trustworthy.
- **Clamping critique scores into range** — rejected: 99 -> 10 invents
  a perfect score from corrupt data; blocking and re-asking the
  provider (quota disclosed at that call site) is the honest path.
- **Saves-per-reach platform cap** — rejected as an invented platform
  rule; option 4 warns and withholds the rate instead of asserting
  what Instagram allows.

## Verification

`bun test src/lib/batch27Options.test.ts` — 18 pass, 0 fail. Each test
block pins one probed defect, including legacy-behaviour assertions
(validateUploadMedia ok:true on a.mp4.exe, manifestComplete true on a
NaN manifest, normalizeCritiqueOutput usable with 99/-5) so the defect
evidence stays executable. Neighbouring suites unchanged:
uploadChecksum/uploadReel/proofStats/providerOutputRepair/
screenplayParser — 50 pass. Strict `tsc` on the two new files
(`--strict --types node --module esnext --moduleResolution bundler`,
matching project settings) — clean. No live score claimed; wiring into
intake/scoring/proof/import UI is a later batch. Recommended owner
fixes at source: uploadReel ext/mime agreement + chunk-plan guards,
uploadChecksum manifest shape guard, providerOutputRepair score range,
hookScore duration guard, llmResilience backoff guard.
