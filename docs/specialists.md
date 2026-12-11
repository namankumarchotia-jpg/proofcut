# Specialist-per-purpose (implemented)

`src/lib/specialists.ts` — registry with licence + honest status
(integrated / planned / excluded traps), plus pure planners:

- **Caption QC** `captionQc()` — CPS, line length/lines (safe zone),
  overlap/gap, cue duration. pysubs2 is the external oracle reference.
- **Beat-grid planner** `beatGridPlan()` — cuts snapped to supplied
  beats or a user BPM grid; no beats = labelled target grid, tempo
  never invented. librosa sidecar planned for beat extraction.
- **Hook heuristic** `hookHeuristic()` — length/open-loop/specificity/
  topic/no-hype, labelled heuristic, not an engagement prediction.
- **LUT presets** `LUT_PRESETS`/`lutFilter()` — lut3d with bundled
  .cube, else curves/colorbalance/hue fallback. GPL `eq` never emitted.

Planned (licence-verified, not bundled): whisper.cpp, MediaPipe,
rembg/MODNet, Real-ESRGAN, RNNoise, Tesseract, Argos/Piper.
Excluded: WhisperX, aubio, Essentia, CodeFormer, Upscayl, Remotion,
GPL FFmpeg filters. See registry in code for per-tool licence/use.
