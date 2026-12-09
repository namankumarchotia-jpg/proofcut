# Distillation aggregation runbook — remaining batches, 9/10/11 Dec 2026

State validated 9 Dec 2026 (Worker 7, Round 1), updated 9 Dec 2026
evening after the quota-day-2 batch landed in the repo (62 profiles).
No Gemini analysis was run for this document.

## Validated state (62 profiles, 8-9 Dec 2026)

- `knowledge-base/youtube/<niche>/*.profile.json`: **62 profiles**
  (29 original + 33 additional). Health-wellness **n=1** — one 35s
  Huberman short (ZXWTTacxvJc, 3.8s/shot, 14.1 cuts/min, 9 Dec 2026);
  Andrew Huberman's original video is still missing (timeout, HTTP 429,
  HTTP 503 on 8 Dec) and no metrics are claimed for it. Original set
  stays 29/30.
- Per niche: **13 niches at n=3**, **6 at n=2**, **11 at n=1** (incl.
  health-wellness), none at n=0. All 30 niches have profiles.
- App copy `src/data/distilledProfiles.ts` matches the knowledge-base
  exactly: same 62 ids. Every `manifest.json` videoCount matches its
  profile files.
- Models: gemini-3-flash-preview x58, gemini-3.1-flash-lite x3,
  gemini-3.8-flash x1. Caption-less profiles (empty `captionStyle`):
  18/62.
- **27 of the additional 60 remain queued**, batches 10/11 Dec 13:45 IST,
  max 20/day, stop on HTTP 429. Long videos (>=140s) run first; the
  Huberman original is attempted first each day if still missing.
- Data-quality flags (reported, never silently corrected): 6 profiles have
  `cutsPerMinute` disagreeing with `60/avgShotLengthSec` by >25%
  (HQUTcgbICpM, O-vccak2uzQ, VtepSb_2fCY — a single take measured as
  0 cuts/min — _RPT8lZbRJQ, eq59IWfCCRU, gl5IyDR9s5U). Gemini estimates,
  not ground truth.
- One historical id exception: `learned-khaby-gl5IyDR9s5U` uses a creator
  slug instead of the niche slug. `src/lib/knowledgeBookAggregation.ts`
  aliases it to comedy-sketch; without that, comedy silently splits into
  n=2 plus a phantom niche.

## Knowledge Book state

- 6 cross-niche pacing-band entries (`src/data/distilledKnowledgeBook.ts`,
  from the original 29) + 7 AVE/SHOT dataset entries, licence unknown,
  labelled movie-derived / general short-form.
- 13 per-niche entries (`src/data/perNicheKnowledgeBook.ts`) for the
  n=3 niches only. Health-wellness (n=1) has no entry. **Each n=3 set is one master creator x3**,
  so every entry is named "(n=3, one creator)" and its second patternRule
  (the Stage 2 prompt only carries the first two) says it is NOT a
  niche-wide rule. Median + range are reported; means at n=3 are
  outlier-sensitive (comedy shots: 3.5s / 4.5s / 29.0s). Long-form
  (>=5min) sources and the one unrecorded duration (gl5IyDR9s5U) are
  labelled per video. No n<=2 niche and not health-wellness has an entry.

## After each batch day (resume-safe checklist)

Aggregation is pure and idempotent: `aggregateDistilledProfiles` in
`src/lib/knowledgeBookAggregation.ts` de-duplicates by profile id and
sourceUrl, so re-running after a partial/429-stopped batch never inflates
n. Its tests pin the current counts; update them only with the new
measured counts.

1. Confirm the batch stopped cleanly (max 20, stopped on 429 if hit).
   Never run a second batch the same quota-day to "top up", and never
   rotate keys/accounts. One Gemini key at a time.
2. Copy new `*.profile.json` files into
   `knowledge-base/youtube/<niche>/` and update that niche's
   `manifest.json` (videoCount, videos, failures).
3. Regenerate `src/data/distilledProfiles.ts` from the knowledge-base
   (header explains how); verify app copy == knowledge-base (62 -> new
   total, zero diffs) before anything else.
4. Run `bun test src/lib/knowledgeBookAggregation.test.ts
   src/lib/distilledStyles.test.ts src/lib/knowledgeBook.test.ts`.
   Update the pinned counts to the new measured values in the same commit.
5. Only niches newly reaching n>=3 get a per-niche entry, following
   `src/data/perNicheKnowledgeBook.ts`: name carries "(n=<n>, <creator
   count> creator(s))", caveat in patternRule #2, median + range,
   per-video source URL/duration/model, long-form labelled, licence
   unknown. If a niche reaches n=3 across multiple creators, say so —
   that is stronger evidence than one creator x3.
6. Health-wellness: n=1 (Huberman short) is thin standalone evidence —
   no per-niche entry and no niche rule until n>=3 is actually measured.
7. Full check before merging: `bun test`, `bunx tsc --noEmit`,
   `bun run build`. Human approval stays required; auto-publish stays off.

## Not done here

- ClipShots / SBD benchmark: not attempted in Round 1 — no licence/access
  check was completed and no large download is permitted. AVE/SHOT entries
  remain licence-unknown and labelled as such.
- README licence section and internal-docs deletion: owner decision
  pending (Shiv/Naman); not touched.
