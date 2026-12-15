# Batch 21F — Clip finder + stock semantic match + posting package

Local only. No push/PR/merge. Dry: no network, no provider quota, no
auto-posting. Approval gate and licence honesty hold on every output.
All scores are deterministic ranking aids with disclosed weights,
n=1, uncalibrated against real retention — never virality predictions
and never fed to the judge as quality evidence.

Competitor approaches absorbed (Descript/Opus clip finding, Pictory
per-sentence stock) and then pushed past them: sentence-boundary
integrity, audited overlap suppression, a relevance floor that
refuses stock, ladder enforcement that relevance cannot outrank, an
invented-trend hashtag guard, and hook/cover variants that cannot
invent numbers. That honesty layer is the "100x" claim we can
actually defend; the ranking quality itself is unproven until live
material exists.

## Built

### `src/lib/clipFinder.ts` (clip-finder-v1-2026-12-14-batch21)
- Input: transcript segments (start/end/text/speaker) + optional face
  boxes + source dimensions.
- Sentences are rejoined across segment boundaries before windowing,
  so a mid-sentence segment cut can never become a clip cut. A
  trailing fragment without terminal punctuation is excluded and
  disclosed. Sentence timings inside a multi-sentence segment are
  apportioned by character length and labelled estimated.
- Sliding windows over sentence boundaries, 30–60s (configurable).
- Hook scoring on the opening line, disclosed weights: specific
  stake 0.30, contrarian 0.20, story turn 0.20, question 0.15,
  number 0.15 — each component with evidence strings.
- Completeness: setup (no continuation-word opening), payoff marker
  in the closing line, dangling-connector and multi-speaker flags.
- Total = 0.55·hook + 0.30·completeness + 0.15·duration-fit
  (peak 40–50s). Ranked, then greedy non-max suppression: >50%
  overlap of the shorter window suppresses, and every suppression is
  audited with the winner that beat it.
- Reframe plan 1080×1920: EMA-smoothed face-centre crop keyframes
  from supplied boxes (clamped in-frame, emitted on >2% movement or
  every 2s), caption safe zone from `layoutSafeZones` (cover band
  rows 480–1640). No boxes = centre crop, labelled NOT face-tracked.
- Candidates export as `pending_creator_approval`,
  `autoPublishEnabled: false`, licence note "source rights not
  verified … licence unknown until then".

### `src/lib/stockSemanticMatch.ts` (stock-semantic-match-v1-2026-12-14-batch21)
- Per-sentence ranking of supplied candidate metadata. Weights:
  embedding cosine 0.50 (only when BOTH vectors supplied, same
  dimension — never generated here), noun coverage 0.35, keyword
  overlap 0.15; without vectors weights renormalise and say so.
- Foreign-concept penalty: 0.06 per candidate tag sharing no token
  with the sentence/nouns, capped 0.30, tags named in the breakdown.
- Relevance floor 0.45 for stock: below floor = NO stock pick, falls
  to the text rung with the reason disclosed. Rung floors: creator
  0.25, premise/proof 0.30.
- Ladder enforcement creator > premise > proof > stock > text: a
  lower rung never beats a higher rung that cleared its floor,
  however high it scores; `ladderTrace` records every rung's outcome.
- Licence recorded per pick verbatim; unknown/NC/ND ineligible in
  agency mode via `licenceRules`, `commercialAllowed` derived, never
  caller-asserted. Personal mode keeps candidates eligible but the
  licence and `commercialAllowed: false` stay on the record.

### `src/lib/postingPackage.ts` (posting-package-v1-2026-12-14-batch21)
- Hook A/B variants: 3 shapes (verdict / question / stake-first)
  from the same supplied stake, tournament-ranked with the clip
  finder's hook scorer. Templates only reframe supplied words — a
  digit appears only if the stake carried it (test-enforced).
- Cover variants: 3 specs, text ≤4 words (truncation disclosed),
  text box x 120–888, y 480–1248 inside the grid-crop safe band
  rows 480–1640 ∩ platform safe zone.
- Posting package: caption drafted from supplied stake + payoff
  only, cover choice from the tournament winner, hashtags ≤5 from
  the supplied niche vocabulary only. Trend-claim tags (viral, fyp,
  trending, foryou…) are rejected even if supplied — no live trend
  data exists here, so no invented trend is ever presented as real.
- Whole package: `pending_creator_approval`,
  `autoPublishEnabled: false`, draft disclosure on the record.

### Tests — `src/lib/batch21c.test.ts`, 15 pass / 0 fail
Adversarial coverage: mid-sentence segment boundary rejoin,
incomplete-tail exclusion, pairwise overlap ≤50% with suppression
audit, face-keyframe clamping vs disclosed centre crop, below-floor
beach stock refused to text, creator-beats-stock ladder, unknown/NC
licence ineligibility, embedding dimension mismatch, invented-digit
guard, cover word/band limits, invented-trend hashtag guard.

## Spec'd, not built (with quota/cost)

### Multi-reference style blend
Spec: accept 2–5 reference reels (buyer-supplied files or links the
buyer has rights to analyse), extract per-reference style features
(pacing curve, caption grammar, shot-length distribution, hook
shape, colour/sound notes) via the existing eyes/ears lane, then
blend with disclosed weights (e.g. pacing from A, captions from B)
into the brain plan — style parameters only, never copied footage,
text or audio. Licence honesty: references are analysis input,
labelled `third_party_reference` / licence unknown, never rendered
into output; blend weights and source list recorded on the run.
Quota/cost: eyes/ears per reference is the expensive part — roughly
one vision+STT pass per reference (same order as one critique pass
each; exact token cost depends on frames sampled). Not built because
it needs live quota and buyer reference material; the dry feature
schema should be defined against real extracted features, not
invented ones. Estimated build: 1 batch once 3+ reference extractions
exist to design against.

### Trend-sound matching
Spec: match reel mood/pacing to a sound the buyer can actually use.
Two honest lanes only: (1) licensed library tracks already in the
asset registry (licence recorded, commercial use per label), ranked
by BPM/mood fit; (2) a "trend sound" the buyer names from the
platform's own audio library, recorded as buyer-attested with the
platform name and date — ProofCut never downloads, embeds or
presents a trending sound as licensed, and the package must say
"add this sound in-app; rights are the platform's/buyer's to
confirm". No scraping of trend charts, no invented trend claims
(same guard as hashtags). Quota/cost: lane 1 is dry (metadata only,
zero quota); lane 2 needs either a platform API with audio-library
access (not currently connected; Meta API review + app permissions
are the real cost, not tokens) or manual buyer attestation (zero
quota). Not built because lane 1 ranking is trivial once BPM/mood
metadata is populated on library tracks, and lane 2 without API
access would be a form field pretending to be a feature.

### Wiring (not done — new files only this batch)
`findClips`, `matchSentenceVisual` and `buildPostingPackage` are not
called from generation, UI or server yet. Wiring needs: transcript
source for long-form upload/agency items, candidate metadata feed
from the sourcing lane, and approval UI surfaces. Each is a separate
batch touching existing files; none was in this workstream's scope.

## Remaining, ranked
1. Wire clip finder to the agency/long-form transcript path so real
   candidates reach the approval queue (needs existing-file edits +
   a real long transcript to validate ranking against).
2. Feed stock matcher from the live sourcing lane's candidate
   metadata; measure floor behaviour on real candidates (floor 0.45
   is a prior, not a measurement).
3. Populate BPM/mood on licensed library tracks, then build
   trend-sound lane 1 (dry, cheap).
4. Multi-reference style blend once reference extractions exist.
5. Calibrate hook/clip weights against any real posted outcomes
   (n=1 today; weights are disclosed priors until then).
