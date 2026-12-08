# Batch run — remaining 29 user-picked videos (8 Dec 2026)

User approved "run the remaining 29, shortest first" on 8 Dec 2026. Khaby Lame
(#14, gl5IyDR9s5U) was already done in LIVE_RUN_1 and was skipped here.

## Outcome: STOPPED EARLY ON A RATE LIMIT — 9 of 29 succeeded

- Batch started: 2026-12-08 04:38:11 UTC (10:08 IST). A first launch at 04:37:14 UTC
  was stopped after 1 video and restarted — see "Validation fix" below.
- Batch ended: 2026-12-08 04:45:35 UTC (10:15 IST), stopped by the runner on HTTP 429.
- Attempted: 10. Succeeded: 9. Failed: 1 (the 429). Not attempted: 19.
- With LIVE_RUN_1, the knowledge base now holds **10 of 30 profiles**.

## Why it stopped — HTTP 429, free-tier daily quota

Video #10, Charlie Puth (music-musicians, 6gTmyhRM6k0, 269s), failed on the
first model with HTTP 429:

> "You exceeded your current quota, please check your plan and billing details.
> Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests,
> limit: 20, model: gemini-3-flash, description: Generate content requests per day
> limit exceeded on Free Tier. Please retry in 3h14m23s."

Per the run rules the runner stopped the whole batch immediately — no further
calls were made, no retry was scheduled in this run. The API's own retry-after
was ~3h14m from ~10:15 IST, i.e. around 13:30 IST. The remaining 19 videos can
be attempted in a later run after that window; the runner is resume-safe
(it skips videos whose valid profile already exists).

## Ordering — measured durations, shortest first

Durations were measured with `yt-dlp --skip-download` (metadata only, no video
downloaded) and saved in `video-durations-30.tsv`. All 29 durations were
retrieved, including Vivian Tu (25:11) on a second attempt after a first
yt-dlp timeout. Order was by measured duration, not by heuristic.

## Results per video (shortest first)

All 9 successes used gemini-3-flash-preview on the first try — no model
fallback was needed in this run. Every figure below is exactly what Gemini
returned; nothing was invented or adjusted.

| # | Video | Duration | Model | avgShotLengthSec | cutsPerMinute | pacing | Status |
|---|---|---|---|---|---|---|---|
| 1 | Jiffpom — Pets & Animals (XBvhlMLoFrs) | 0:15 | gemini-3-flash-preview | 2.5 | 24 | medium | success |
| 2 | Nick DiGiovanni — Food & Quick Recipes (wfTISOEGVqQ) | 0:29 | gemini-3-flash-preview | 1.2 | 50 | fast | success |
| 3 | Corporate Natalie — Career & Corporate Life (vp6GQXPpQyI) | 0:30 | gemini-3-flash-preview | 5.1 | 11.6 | slow | success |
| 4 | IShowSpeed — Gaming (uz4kL66Iwa0) | 0:31 | gemini-3-flash-preview | 6.4 | 7.5 | slow | success |
| 5 | Murad Osmann — Travel & Destinations (lwReWlXl2Eo) | 1:26 | gemini-3-flash-preview | 1.3 | 45 | fast | success |
| 6 | Gaur Gopal Das — Spirituality & Faith (cyaFMYWA0Qk) | 2:08 | gemini-3-flash-preview | 4.4 | 13.1 | slow | success |
| 7 | Devon Rodriguez — Art & Design (JqBjDb9xd_o) | 2:53 | gemini-3-flash-preview | 4.5 | 13 | slow | success |
| 8 | Olivia Palermo — Luxury & Wealth Display (4dewVn5ggq0) | 3:31 | gemini-3-flash-preview | 3.2 | 18.7 | medium | success |
| 9 | Chiara Ferragni — Fashion & Styling (KXbQ6CGG-hw) | 3:53 | gemini-3-flash-preview | 4.7 | 12.8 | medium | success |
| 10 | Charlie Puth — Music & Musicians (6gTmyhRM6k0) | 4:29 | gemini-3-flash-preview | — | — | — | FAILED: HTTP 429 free-tier daily quota (limit 20) — batch stopped |

Each successful profile is saved as a full LearnedEditingStyle JSON at
`knowledge-base/youtube/<category>/<videoId>.profile.json`, with its
category manifest updated (`videoCount` 1, model recorded). The Charlie Puth
failure is recorded in `knowledge-base/youtube/music-musicians/manifest.json`
(`videoCount` 0, 1 failure). The comedy-sketch manifest from LIVE_RUN_1 was
left intact.

## Not attempted (19) — batch stopped on the 429, no reason other than that

Dude Perfect — Sports & Athletics (A2FsgKoGD04, 5:04); Parker Prompts —
Technology & AI Tools (vBag4KrnxS0, 8:01); Mark Rober — Science & Fun Facts
(xoxhDk-hwuo, 8:10); Dr. Nicole LePera — Psychology & Human Behaviour
(kkWICmJQtbs, 9:16); Chris Bumstead — Fitness & Gym (xTwXdusvyKA, 13:05);
Supercar Blondie — Cars & Automotive (6mdwWB9shMM, 13:56); Huda Kattan —
Beauty & Skincare (Ps-HlfBVfuU, 16:10); Matthew Hussey — Dating &
Relationships (tIw1G-C-Iww, 17:22); Jay Shetty — Self-Improvement &
Motivation (Ga1sYKQ7BzA, 18:26); Dr. Becky Kennedy — Parenting & Mom Life
(67-D1uostqs, 19:20); Ali Abdaal — Education & Learning (76yqErAib5g,
22:10); Shea McGee — Home & Interior / DIY (BT2ARyMGTPY, 23:57); Vivian Tu
— Personal Finance & Investing (hSwS0KUmN0I, 25:11); Ryan Serhant — Real
Estate (IUqWqi6kmNo, 25:44); Jack Edwards — Books & Reading (xtG4OKU7q-M,
34:27); Andrew Huberman — Health & Wellness (RTgJSQtvo88, 34:59); Dan Snow
— History & Documentary (SQcWh4xmK0k, 52:38); Bailey Sarian — Horror & True
Crime (gjySnrspD7E, 1:02:29); Steven Bartlett — Business &
Entrepreneurship (yUNoJ32eLBc, 1:45:56).

Note the remaining list is almost entirely long-form (8–106 minutes). At the
free-tier limit of 20 generate-content requests per day, a later run should
also expect several of the longest videos to be slow or to time out at the
helper's 180s limit — those would be recorded as failures, not retried
repeatedly.

## Validation fix made mid-run (and a repo discrepancy it exposed)

The first launch (04:37:14 UTC) was stopped after video 1: Gemini returned
empty `captionStyle` / `captionAnimation` for the Jiffpom video (a dog on a
skateboard — it genuinely has no captions), and my runner's validation
rejected it because it copied the repo's `isLearnedEditingStyle` rule that
those fields must be non-empty. That rule conflicts with the analysis prompt
itself, which tells Gemini to use an empty string when a value cannot be
seen. I corrected the runner to the task's validation spec (13 fields
present, numeric checks, pacing/musicSync enums — empty strings allowed
for caption/colour/hook text), restarted cleanly at 04:38:11 UTC, and
Jiffpom then succeeded on gemini-3-flash-preview.

Consequence to flag for the repo: 3 of the 10 saved profiles have an empty
`captionStyle` (Jiffpom, IShowSpeed, Murad Osmann) — real measurements of
caption-less videos. The repo's `isLearnedEditingStyle` as written would
reject all three, so the Learn from Video store / `applyLearnedStyleToRecipe`
path needs that rule fixed (accept empty caption strings) before these
profiles can be loaded as learned styles unchanged. No profile was altered
to work around this; the empty strings are what Gemini returned.

## Aggregation — still pending, by design

No Knowledge Book entries were generated in this run. Each category has
n=1, and the n>=3 rule in KNOWLEDGE_BASE.md applies per category group.
Aggregation is still pending until more videos per category exist (which
needs either more videos per niche or grouping niches into broader
categories).

## Files

- Runner: `scripts/run_batch_30.py` (sequential, 15s between calls, model
  order gemini-3-flash-preview → gemini-3.8-flash → gemini-3.1-flash-lite →
  gemini-3.5-flash-lite; 503 → wait 60s, retry once; 429 → stop batch;
  resume-safe). Re-running it after the quota window resumes from video 10.
- Progress/summary: `scripts/batch-progress.jsonl`, `scripts/batch-summary.json`
- Durations: `video-durations-30.tsv`
- Profiles: `knowledge-base/youtube/<category>/<videoId>.profile.json` (10 total incl. Khaby)
- Manifests + run logs: `knowledge-base/youtube/<category>/manifest.json` and `run-log.jsonl`

## Resume — 8 Dec 2026, 10:18 IST (new Gemini key)

The user added a new Gemini key, replacing the `custom.gemini` credential
(no key value recorded here). Parent agent reported `list-models` verified
working with the new key. This resume was run with the existing
resume-safe runner `scripts/run_batch_30.py`, inspected before running:
it skips existing valid profiles (including empty `captionStyle`), uses
model order gemini-3-flash-preview → gemini-3.8-flash →
gemini-3.1-flash-lite → gemini-3.5-flash-lite, 15s between calls,
503 → wait 60s retry once, 429 → stop whole batch.

- Resume started: 2026-12-08 04:48:55 UTC (10:18 IST).
- Skipped as already done: 9 batch successes (plus Khaby, skipped by
  design) — runner verified each existing profile validates.
- First attempted video: Charlie Puth — Music & Musicians
  (6gTmyhRM6k0, 4:29), the same video that stopped the first run.
- Result: **HTTP 429 immediately** on gemini-3-flash-preview, in under
  1 second. Error, exactly as returned: quota exceeded for metric
  `generativelanguage.googleapis.com/generate_content_free_tier_requests`,
  limit 20, model gemini-3-flash, "Generate content requests per day
  limit exceeded on Free Tier. Please retry in 3h11m3.177909175s."
- Per run rules the batch stopped immediately: no retry, no model
  fallback, no further calls, no continuation scheduled.
- Resume outcome: **0 succeeded, 1 failed (Charlie Puth, 429),
  19 not attempted.**
- **Total profiles saved: still 10 of 30** (Khaby + 9 batch successes).
  20 profiles remain to reach 30: Charlie Puth (failed twice on 429)
  plus the 19 not-attempted videos listed above.
- Note: the retry window (~3h11m from 10:18 IST, i.e. ~13:30 IST) and
  the quota metric/limit are the same as the first run's, so the new
  key did not restore `generate_content` quota for this model in this
  run, even though `list-models` worked. No profile, metric, or rule
  was invented; no aggregation was done (n=1 per niche, n>=3 rule).
- Files: resume log `scripts/batch-resume.log`; summary
  `scripts/batch-summary.json` (this resume; first run preserved as
  `scripts/batch-summary-run1.json` / `batch-progress-run1.jsonl`);
  Charlie Puth failure appended to
  `knowledge-base/youtube/music-musicians/manifest.json`
  (videoCount 0, now 2 failures).

## Resume 2 — 8 Dec 2026, 10:20–11:01 IST (key from another Google account)

The user added a Gemini key from another Google account, replacing the
`custom.gemini` credential (no key value recorded here). Parent agent
reported `list-models` verified working and 10 profiles still saved.
This resume ran the existing resume-safe runner
`scripts/run_batch_30.py` sequentially, shortest first, 15s between
calls, model order gemini-3-flash-preview → gemini-3.8-flash →
gemini-3.1-flash-lite → gemini-3.5-flash-lite. It skipped the 9 batch
successes (plus Khaby, skipped by design), including the
empty-`captionStyle` profiles.

- Resume started: 2026-12-08 04:50:20 UTC (10:20 IST).
- Resume ended: 2026-12-08 05:31:35 UTC (11:01 IST).
- Attempted in this resume: 20 (Charlie Puth + the 19 not-attempted).
  Succeeded: **19**. Failed: **1** (Andrew Huberman, timeout).
  Not attempted: **0**. Stopped on 429: **no**.
- **Total profiles saved: 29 of 30** (Khaby + 9 first-batch successes
  + 19 in this resume). The only missing profile is Andrew Huberman —
  Health & Wellness.
- No metric was invented; every figure below is exactly what Gemini
  returned. No aggregation was done (n=1 per niche, n>=3 rule).

### Results per video (shortest first)

| Video | Duration | Model | avgShotLengthSec | cutsPerMinute | pacing | Status |
|---|---|---|---|---|---|---|
| Charlie Puth — Music & Musicians (6gTmyhRM6k0) | 4:29 | gemini-3-flash-preview | 5.6 | 10.4 | slow | success |
| Dude Perfect — Sports & Athletics (A2FsgKoGD04) | 5:04 | gemini-3-flash-preview | 1.6 | 37.5 | fast | success |
| Parker Prompts — Technology & AI Tools (vBag4KrnxS0) | 8:01 | gemini-3-flash-preview | 4.5 | 13.3 | medium | success |
| Mark Rober — Science & Fun Facts (xoxhDk-hwuo) | 8:10 | gemini-3-flash-preview | 2.5 | 24 | medium | success |
| Dr. Nicole LePera — Psychology & Human Behaviour (kkWICmJQtbs) | 9:16 | gemini-3-flash-preview | 3.4 | 17.6 | medium | success |
| Chris Bumstead — Fitness & Gym (xTwXdusvyKA) | 13:05 | gemini-3-flash-preview | 5.4 | 11.1 | slow | success |
| Supercar Blondie — Cars & Automotive (6mdwWB9shMM) | 13:56 | gemini-3-flash-preview | 5.9 | 10.1 | medium | success |
| Huda Kattan — Beauty & Skincare (Ps-HlfBVfuU) | 16:10 | gemini-3-flash-preview | 2.6 | 23.0 | medium | success |
| Matthew Hussey — Dating & Relationships (tIw1G-C-Iww) | 17:22 | gemini-3-flash-preview | 1.9 | 31 | fast | success |
| Jay Shetty — Self-Improvement & Motivation (Ga1sYKQ7BzA) | 18:26 | gemini-3-flash-preview | 11.3 | 5.2 | slow | success |
| Dr. Becky Kennedy — Parenting & Mom Life (67-D1uostqs) | 19:20 | gemini-3-flash-preview | 11.2 | 5.36 | slow | success |
| Ali Abdaal — Education & Learning (76yqErAib5g) | 22:10 | gemini-3-flash-preview | 2.5 | 24 | medium | success |
| Shea McGee — Home & Interior / DIY (BT2ARyMGTPY) | 23:57 | gemini-3-flash-preview | 3.6 | 16.7 | medium | success |
| Vivian Tu — Personal Finance & Investing (hSwS0KUmN0I) | 25:11 | gemini-3-flash-preview | 2.8 | 21.6 | medium | success |
| Ryan Serhant — Real Estate (IUqWqi6kmNo) | 25:44 | gemini-3-flash-preview | 7.1 | 8.4 | medium | success |
| Jack Edwards — Books & Reading (xtG4OKU7q-M) | 34:27 | gemini-3-flash-preview | 2.5 | 24 | medium | success |
| Andrew Huberman — Health & Wellness (RTgJSQtvo88) | 34:59 | gemini-3-flash-preview | — | — | — | FAILED: timeout after ~180s in the helper; recorded in `knowledge-base/youtube/health-wellness/manifest.json` (videoCount 0, 1 failure); not retried (long video) |
| Dan Snow — History & Documentary (SQcWh4xmK0k) | 52:38 | gemini-3-flash-preview (after one HTTP 503, waited 60s, retry succeeded) | 4.5 | 13 | slow | success |
| Bailey Sarian — Horror & True Crime (gjySnrspD7E) | 1:02:29 | gemini-3.1-flash-lite (HTTP 503 on gemini-3-flash-preview and gemini-3.8-flash, each retried once after 60s) | 45.45 | 1.32 | slow | success |
| Steven Bartlett — Business & Entrepreneurship (yUNoJ32eLBc) | 1:45:56 | gemini-3.1-flash-lite (HTTP 400 INVALID_ARGUMENT on gemini-3-flash-preview; HTTP 503 on gemini-3.8-flash; HTTP 503 then retry success on gemini-3.1-flash-lite) | 8.1 | 7.4 | slow | success |

Each successful profile is saved as a full LearnedEditingStyle JSON at
`knowledge-base/youtube/<category>/<videoId>.profile.json`, with its
category manifest updated. All 29 saved profiles were re-validated
after the run: 13 pattern fields present, numeric checks, and
pacing/musicSync enums all pass (empty caption strings allowed).

Files: resume log `scripts/batch-resume2.log`; summary
`scripts/batch-summary.json` (this resume; earlier summaries preserved
as `scripts/batch-summary-run1.json` and
`scripts/batch-summary-resume1.json`); progress
`scripts/batch-progress.jsonl`.

## Huberman retry — 8 Dec 2026, 11:27 IST (300s timeout)

User approved retrying the one missing video with a 300-second timeout.
Helper `analyze_video.py` gained a `--timeout` flag (default 180).

- Video: Andrew Huberman — Health & Wellness (RTgJSQtvo88, 34:59)
- Attempt: gemini-3-flash-preview, timeout 300s, started 2026-12-08T05:57:07Z
- Result: **FAILED immediately, HTTP 429** in 0.6s — free-tier
  `generate_content` quota, limit 20/day, model gemini-3-flash,
  "Please retry in 2h2m50s" (about 13:30 IST). Per the 429 rule the
  retry stopped there; no other model was attempted.
- **Total profiles saved: still 29 of 30.** Huberman remains the only
  missing profile. Failure recorded in
  `knowledge-base/youtube/health-wellness/manifest.json` (now 2 failures).
