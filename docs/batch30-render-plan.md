# Batch 30 piece B — overlay/zoom/speed render plan + batch29 wiring

Local only. No push/PR/merge/publish. Zero quota (pure local
validation/audits). Approval gate on; licence honesty; judge honest
(no score movement claimed — dry plans and gates only).

## What was wired (batch29 strict options into real paths)

New gate module `src/lib/batch30Wiring.ts` (+ tests), following the
batch29Wiring precedent: corrupt data hard-blocks both modes,
quality blocks agency / warns personal, unmeasured warns by name,
licence surfaced never cleared. Every guarded entry point catches
owner-module throws and converts them to block/deny/unmeasured, so
the wiring holds whether the owner modules validate by verdict or
by throwing (parallel source fixes).

- **Repair quota** — `server/geminiPipeline.ts` allocator
  construction now uses `createGuardedRepairAllocator`
  (strict wrapper). Corrupt caps/counters/non-boolean spend results
  deny the spend; the provider must not be called.
- **Stock semantic match** — `modesPipeline.buildReferenceEntry`
  uses `guardedStockMatch`; a block (duplicate ids, corrupt
  embeddings, stopword nouns, bad floor) picks nothing and becomes
  an entry blocker, so a pick whose licence record belongs to
  another asset cannot be approved for generation.
- **Trend sound** — `buildReferenceEntry` accepts an optional
  `trendSound {request, catalogue, options}` and runs
  `guardedTrendSoundMatch`; blocked (stale/future/impossible
  evidence, corrupt options/beat maps) recommends nothing and
  blocks the entry. Honest gap: no production caller supplies a
  catalogue yet — the entry input is the wired surface.
- **Distillation / Knowledge Book** — pipeline generation audit
  trail carries `distilledEvidenceDisclosure()` over the bundled
  profiles: per-niche eligibility is n>=3 distinct videos AND
  >=2 creators; one-creator n>=3 niches are named creator
  patterns; excluded corrupt/duplicate profiles are counted.
- **Night luminance** — `batch30GateForRun` recomputes the strict
  audit at approval/display/render (`canApproveReel` agency block,
  server decision hard block on corrupt samples, batch25Wiring
  disclosure, pre-render 409). Dry panel paths
  (`averagePanel`, `framePixelSampling.auditNightFromFrames`) use
  the strict audit with expected-scene completeness. Honest gap:
  no sampler writes `ReelRun.nightLuminanceSamples` yet, so night
  reads unmeasured (warned by name) on real runs — never a
  declared pass.
- **Ducking envelope** — see below.

## Ducking-envelope persistence (`src/lib/duckingEnvelope.ts`)

The arrange envelope factor previously lived only in a pipeline
local, so approval audited ducking with the envelope unknown
(permanently unmeasured). The pipeline now persists
`ReelRun.duckingEnvelope`: raw inputs (voice windows, envelope
gain, render gain, ramp, reel duration, source) + derived
gain-curve points + scene/music plan fingerprint, no stored
verdict. Approval recomputes `auditDuckingPlan` from the inputs.
Sanitize-on-load (`server/store.ts`) re-derives the points;
tampered/corrupt records drop and read unmeasured. Stale
(scene durations / track / gain changed) reads unmeasured.
Batch-27C masking consistency: the applied BGM gain in
audio-hook evidence must agree with the persisted
envelope x render stack, else masking reads unmeasured.
Measured depth fail blocks agency / warns personal. Actual
bed-vs-voice loudness in the rendered mix stays unmeasured dry.

## Overlay/zoom/speed plan (`src/lib/batch30RenderPlan.ts`)

Dry validated plan over the existing ffmpegFilters builders
(buildKeyframedOverlay / buildKeyframedZoom / buildSpeedRamp),
which batch 29 made throw on NaN/out-of-range instead of
clamping. The plan layer adds what the builders do not check:

- **Overlay**: per-asset id/title/source/licence identity
  (missing source blocks both modes; unknown/non-commercial
  licence blocks agency, warns personal; caller
  commercialAllowed claims cross-checked against the label,
  never trusted); placement inside the frame and outside the
  right action rail / bottom tray reserves (blocked, not
  silently clamped by the builder expression); caption-band
  overlap and top-inset warnings; timing inside the reel;
  opacity 0..1.
- **Zoom**: scale bounds 1..3 (zoompan cannot zoom out below
  1), focal point 0..1, window inside the reel; Ken Burns on
  video blocks (zoompan selects the first frame — it would
  freeze the clip; a crop-expression pan is not built and is
  not substituted silently); punch-in on video warns it reads
  as a still punch; static scale named as a crop, not motion.
- **Speed**: segments finite/ordered/non-overlapping/inside
  the reel, speed 0.25..4 (a clamped audio speed would desync
  from video setpts); gaps disclosed (footage outside segments
  is dropped by the ramp concat); atempo honesty — pitch is
  preserved (WSOLA), artefact warning outside 0.5..2 per stage
  with the chained stages named; voice speed changes warn on
  intelligibility; output duration computed.
- Fail-closed throughout: NaN/out-of-range blocks the step and
  no fragment is emitted for it. Bounds are disclosed planning
  defaults, not measured outcomes.

Wired into `compileEditPlan` via `auditEditPlanRender`:
picture-in-picture / ken-burns / zoom-transition / speed-ramp
nodes surface render-plan issues (corrupt placement/timing =
error; PiP licence reads unrecorded in the edit plan = warning,
asset identity lives with the sourcing lane).

## Not wired yet (spec)

- `serverRender` does not consume the render plan: overlay/zoom/
  speed plan data is still not persisted on the run record, so
  the batch29Wiring "overlay/zoom/speed unmeasured" disclosure
  stands for renders. Next step: persist the validated plan
  (steps + asset identities) on the run at generation, recompute
  `buildRenderPlan` in the pre-render gate beside batch29/30,
  seal the verdict into the export manifest, and only then let
  the encoder consume its fragments.
- No night-luminance sampler writes samples yet (frame extraction
  + `sceneLuminanceSamplesFromFrames` is the dry half).
- No trend-sound catalogue supplier in production paths.

## Test-server leak fix

`server/testing/serverHarness.ts` boots every test server under
`server/testing/serverSupervisor.mjs` in its own process group:
`stop()` group-kills supervisor + tsx + server and awaits exit
(idempotent); an exit/signal registry reaps live groups; the
supervisor polls the test-process pid and kills its group if the
runner dies without teardown (timeout SIGKILL/OOM — the leak
path no `after()` can cover); boot/call timeouts fail tests
instead of hanging the suite. `server/pr59Security.test.ts` was
the leak source (non-detached spawn, killing only the tsx
wrapper orphaned the server) and now boots through the harness.
Regression tests: `server/testing/serverHarness.test.ts`
(stop reaps the group; supervisor reaps after parent death).
