# AVE + SHOT annotations → Knowledge Book

Date: 8 Dec 2026. Annotation files only — no videos downloaded, no Gemini
calls, no model training, nothing paid. Reproducible script:
`scripts/analyse-ave-shot.py` (pass AVE JSON path and SHOT txt path as
arguments; defaults expect the proofcut-distillation datasets layout).

## Sources and licence verdict

### AVE — Anatomy of Video Editing (ECCV 2022)
- Official repo: https://github.com/dawitmureja/AVE
- Labels: Google Drive file linked from the README
  (`drive.google.com/file/d/1b_4yO94UbkkUAiRo4TB6QLfNef4WQ3t-`), downloaded
  8 Dec 2026, 64.4 MB JSON, sha256
  `f284c34324be441a3412bab3ce008865b94ad6a0412ccb524dff18660011d739`.
- Verified from the file itself: **5,591 scenes, 196,176 shots**,
  2,482,202 label values; every shot carries clip-type, num-people,
  shot-angle, shot-location, shot-motion, shot-size, shot-subject,
  shot-type, sound-source, start-time, end-time.
- Licence: repo has **no LICENSE file** (checked 8 Dec 2026, 404) and no
  licence grant for code/annotations; README asks for citation and states
  "We do not own the movie clips". Videos were **not** downloaded.
  Verdict: annotations are freely downloadable from the official link and
  nothing found forbids aggregate statistical analysis, but terms are
  unstated — entries record **licence unknown**, are not commercially
  cleared, annotations are not redistributed, and an owner licence
  decision is required before selling ProofCut with these entries.

### SHOT / AutoShot (CVPRW 2023)
- Official repo: https://github.com/wentaozhu/AutoShot
- Annotations: `kuaishou_v2.txt`, sha256
  `7ca3fe97375a2c95fdcb510f647ba78371c184612ca03c8909a0cf38b91db873`.
- 738 entries de-duplicated to **648 unique videos**, 7,875 boundary
  pairs (paper claims 853 videos / 11,606 annotations — paper figures,
  not matched by the published file). No fps in file: **frames only,
  never converted to seconds**. Paper's 39.5s avg video / 2.59s avg shot
  are cited as the authors' figures only.
- Licence: repo code MIT; **no dataset/video licence found** → licence
  unknown, same owner-decision caveat. Sample is ads/game-heavy, faces
  obscured in source videos (paper).

## Measured statistics (computed, this analysis)

### AVE (movie-derived — not reels, not niches)
- Shots/scene: median 29, mean 35.09, p25 18.5, p75 45 (n=5,591).
- Shot duration (start/end seconds, n=195,887 valid; 289 invalid
  excluded): mean 3.82s, median 2.34s, p25 1.33s, p75 4.30s,
  p90 7.88s; 15.26% under 1s, 42.15% under 2s, 79.59% under 5s.
- Scene span median 134.38s; ≈15.04 cuts/minute of scene span —
  long-form film rhythm, **not** a reel pacing target.
- Within-scene duration CV median 0.83 (n=5,500 scenes with 5+ shots):
  short/long shots deliberately mixed.
- Shot-size label shares (multi-label, n=196,176): medium 74.71%,
  close-up 14.93%, wide 12.77%, extreme-wide 1.11%,
  extreme-close-up 0.39%.
- Median 3 distinct sizes/scene; 52.69% of scenes use 3+ sizes;
  70.15% contain wide/extreme-wide; 58.09% contain
  close-up/extreme-close-up. Adjacent shots share primary size 70.12%
  (133,479/190,352 pairs). Top transitions: medium→medium 113,292;
  wide→medium 12,852; close-up→close-up 12,833; medium→wide 12,513;
  medium→close-up 11,097; close-up→medium 10,777.
- First shot: medium 67.47%, wide 21.70%, close-up 8.10%,
  extreme-wide 2.47%. Wide/extreme-wide opener 24.16% of scenes; next
  shot closer in 76.02% of those.
- Angle shares: eye-level 84.17%, low 10.37%, high 8.31%, overhead
  0.57%, aerial 0.23%. Motion: handheld 51.77%, locked 43.63%,
  pan 4.23%, zoom 3.68%, tilt 2.84%. Median 2 angles/scene.
- Shot-type shares: single 46.97%, two-shot 19.67%, ots 16.10%,
  insert 9.42%, group-shot 8.86%, three-shot 5.08%. Human subject
  83.76%. Sound-source: on-screen 82.18%, external-music 47.16%,
  off-screen 41.41% (multi-label).
- Median duration by primary size: extreme-wide 2.83s, wide 2.42s,
  medium 2.37s, close-up 2.25s, extreme-close-up 1.13s.

### SHOT (general short-form — not niches)
- Shots/video: median 12, mean 13.15, p25 8, p75 17, p90 23 (n=648).
- Transition width exactly 1 frame: 83.61% of 7,875 boundaries
  (mostly hard cuts); 16.01% wider/gradual; 0.38% malformed (<1).
- Shot length frames (334 videos with total frames + consistent
  boundaries, 4,686 shots): median 46, mean 69.88, p25 25, p75 82,
  p90 130, p95 189; 10.44% under 15 frames, 7.66% over 150 frames.
  Note: earlier SHOT_BASELINE.md reported median 44 frames on a
  stricter 322-video subset; this run's validity rule (all boundary
  frames within total, end≥start) gives 334 videos / median 46. Both
  are annotation-derived; the method difference is recorded here.
- Video length frames (n=344): median 836.5, mean 1006.9.
- Zero-cut videos: 0.15%.

## Knowledge Book entries added (7)

In `src/data/datasetKnowledgeBook.ts`, spread into
`KNOWLEDGE_BOOK_ENTRIES`, matched entries flow into the Stage 2 prompt
via `resolveKnowledgeBookContextForRun` with an explicit
"learned creator style pacing overrides film/general baselines" line:

1. `kb-dataset-ave-shot-scale` — medium anchor, scale variety.
2. `kb-dataset-ave-opening-scale` — establishing opening, then tighten.
3. `kb-dataset-ave-shot-duration` — duration spread/variability
   (film rhythm warning included).
4. `kb-dataset-ave-angle-motion` — eye-level/locked-handheld restraint.
5. `kb-dataset-ave-coverage` — single/two-shot/ots/insert coverage.
6. `kb-dataset-shot-cut-density` — median 12 shots/video, hard cuts.
7. `kb-dataset-shot-length-spread` — frame spread, no seconds conversion.

Each entry cites dataset, n, exact measured stat, licence unknown, and
population label (movie-derived / general short-form).

## Limitations

- Movies ≠ reels: AVE grammar is narrative film coverage over
  ~134s scenes; applying its pacing numbers to 20–30s reels would be
  wrong. Entries use AVE for scale/angle/coverage/variability grammar
  only, with learned creator styles overriding pacing.
- SHOT sample is ads/game-heavy Kuaishou short video, no niche labels,
  no fps; it is a general baseline, never counted toward niche n.
- Multi-label AVE fields: shares can sum above 100%.
- Licence unknown for both datasets (see verdicts above); aggregate
  statistics only, no annotation redistribution, owner decision needed
  before commercial sale.
- No captions/hooks/music-sync/colour labels in either dataset; nothing
  here speaks to those ProofCut fields.
