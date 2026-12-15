# Batch 23D — new improvement options (problem hunt, 14 Dec 2026)

Local only. No push/PR/merge/publish. Approval gate on; licence honesty;
no fabricated scores — every number below is a disclosed-weight heuristic
or a planning default, labelled as such in code.

## Problem hunt: what was already covered (not re-built)

Checked `src/lib/`, `docs/`, `IMPLEMENTATION_RAPID_LIST.md`, and
`~/workspace/proofcut-technique-research/TECHNIQUE_BACKLOG.md` (147 entries).
Already present, so excluded as "new": seamless loop-back ending +
split-sentence construction (backlog, built as promise-matched CTA loop
type), series architecture/Day X-of-N spine (backlog), universal safe-zone
system (`layoutSafeZones.ts`, one intersection band), karaoke word timing
(`desktopFeatures.ts`/`assBuilder.ts`, aligned + estimated), save-worthy
checklist/SAVE beat + companion carousel (backlog), comment-keyword CTA
(backlog), cover variants + grid-crop band (`postingPackage.ts`,
`layoutSafeZones.ts`), hook A/B variants (`postingPackage.ts`),
stake/detail elicitation (`stakeIntake.ts`), watermark-free export rule
(`brainRules.ts`), caption reading-rate/contrast fragments
(`captionRules.ts`, `contrast.ts`).

## Applied dry (this batch): `src/lib/reelFinishOptions.ts`

Tests: `src/lib/batch23d.test.ts` (15 tests, dry fixtures, zero quota).

1. **Version compare for approval** — `compareVersions(v1, v2)` diffs
   scenes by id (spoken/caption/visual/duration/licence/stake, add/remove),
   flags licence/stake/spoken edits as material, forces fresh human
   approval, and warns to re-verify rights / buyer-supplied stake.
   Driver: approver sees exactly what changed; silent licence swaps
   cannot ride an old approval. Cost/quota: none (pure function).
   Licence: surfaces licence-record changes; does not clear rights.
2. **Retention-cliff predictor** — `predictRetentionCliffs(beats)`,
   disclosed `CLIFF_WEIGHTS` (time since device .35, long beat .20,
   setup-only .20, no payoff .15, dense speech .10; cliff ≥ .55).
   Driver: catches the dead middle before render, where dry panel
   scores lose retention. Labelled heuristic, not measured retention.
   Cost/quota: none. Next step: calibrate weights only against real
   posted analytics, never against panel scores alone.
3. **Accessibility caption audit** — `auditCaptionAccessibility(cues)`:
   chars/sec (warn >17, fail >20, disclosed), min display 0.8s,
   ≤2 lines/42 chars, WCAG AA contrast from supplied colours via
   existing `contrast.ts`, overlap detection. Missing contrast =
   warn/unverified, never assumed pass. Driver: sound-off legibility +
   accessibility is a buyer/agency selling point. Not a WCAG
   conformance claim. Cost/quota: none.
4. **Per-platform export presets** — `PLATFORM_PRESETS` +
   `planPlatformExports(...)`: IG/TikTok/Shorts insets and caption Y
   differ, per-platform re-cut checklist, deterministic filenames.
   Insets are planning defaults with an explicit verify-in-app note —
   not official specs. Export blocked when unapproved or licence
   ledger incomplete. Driver: fewer UI-occluded captions, no identical
   reposts. Cost/quota: none; render cost unchanged (one render per
   platform when wired).
5. **Comment-inviting ending audit** — `auditCommentEnding(...)`,
   disclosed `ENDING_WEIGHTS` (question .30, binary choice .25, direct
   address .25, topic-specific .20), engagement-bait phrasing penalised.
   Distinct from existing comment-keyword CTA. Driver: comments without
   bait phrasing platforms may demote. Heuristic only.
   Cost/quota: none.

## Specced, not built (with cost/quota/licence)

- **Audio hook audit (first 0.5s)** — measure onset energy/silence and
  first-word timing from the rendered WAV; flag dead air >150ms or BGM
  masking first word. Needs audio decode in pipeline (ffmpeg already
  present); zero API quota. Licence: analysis only. Deferred because
  `soundPlanAudit`/`bgmArranger` are owned by a parallel workstream
  this batch; build as a read-only audit consuming their output.
- **First-frame/hook-frame audit** — score frame 0 (text words, safe
  band, contrast, face/action presence flags). Face/action needs a
  vision call per reel (quota) or buyer-supplied flags (free, weaker).
  Cover variants already exist; audit is the missing half. Spec:
  free dry version from metadata first, vision only on approval.
- **Series playlist chaining** — episode N end-card + pinned-comment
  text naming episode N+1 payoff, playlist order manifest. Backlog
  already specs series spine; chaining is posting-side and needs
  platform playlist APIs/manual steps. Zero quota; approval-gated
  posting only, never auto-post.
- **Agency white-label export** — client logo/end-card slot, no
  ProofCut marks, per-client filename/ledger. `agencyClients.ts`
  covers authorization/decisions, not branded export. Licence: client
  brand assets must be client-supplied with recorded permission;
  white-label must not strip source-clip licence records.
- **Buyer onboarding detail elicitation v2** — `stakeIntake.ts` already
  elicits stake; v2 would add example-answer scaffolding per niche and
  a completeness meter. Risk: leading buyers to invent figures — any
  v2 must keep "your real number or none" guard. Zero quota dry.
- **Save-worthy checklist frame (in-reel)** — final frame hold duration
  computed from item count/reading speed, screenshot-safe layout.
  Overlaps backlog SAVE-beat/companion carousel; build only if the
  in-reel variant is chosen over the carousel export.

## Expected quality drivers (honest)

None of these raise a dry panel score by themselves; they remove
finish-stage failure modes (silent version drift, dead-middle beats,
unreadable captions, occluded platform UI, bait endings) that cap
real-world performance and buyer trust. Live best remains 6.2 until a
live run proves otherwise.
