# Implementation note — Rapid Numbered List + Type Scale + Video Sourcing + Engine Brain

Built locally, live-tested twice, and prepared for a branch + pull request
for Naman's merge decision. Nothing published to a social platform.
Auto-publish stays OFF; every reel waits for human approval.

## Base commit and how this tree was made

- Built on GitHub main HEAD **`0c5e5e8c7ff422442b0e0fe3487aa7ec9ea18a2f`**
  (Merge PR #64 "Creative engine follow-ups", 11 Dec 2026). Main had moved
  past the `38fb318c` the task assumed (PR #63/#64 merged 11 Dec evening).
- Clone via SSH failed (`Permission denied (publickey)`; `gh` not logged
  in). The tree was reconstructed by seeding from a local copy and then
  syncing every file against the live GitHub tree via the GitHub connector
  (blob SHAs): **437/437 files byte-identical to main** before any edits.
  No code was copied from the auto-media-v2 tree; it was not run, built or
  tested in (execution-risk flag respected).

## Verification (run by the builder, 12 Dec 2026)

- Baseline on untouched main: `bun test src server desktop` =
  824 pass / 1 fail (pre-existing flaky "PR59 adversarial HTTP" hook
  timeout), tsc clean, vite build passes.
- Final: **`bun test src server desktop` = 892 pass / 0 fail** (106 files;
  the PR59 flake passed this run), **`tsc --noEmit` clean**,
  **`vite build` passes**.
- Synthetic render test (ffmpeg, fake 7-point run + solid-colour card
  images): rendered 1080x1920 MP4, QA passed, frames extracted and
  inspected. It caught real layout bugs (2-line labels overlapping 1-line
  rows, 4-line title eating the list, end card colliding with the list),
  all fixed in `rapidListLayout` (word-wrap-aware row height, title
  step-down to ≤3 lines, end card below the list, spoken subtitle moved
  below the list zone). Final frame: clean accumulating list, title,
  end card.
- No live generation run was done (needs provider quota + Naman's
  go-ahead). No live YouTube/Instagram download was done in tests (mocked);
  the three priority videos were mined live via Gemini (below).

---

## Part 1 — Rapid Numbered List format

Reference: Instagram reel Dg1iVCCz9rw by @realahmadbranding (n=1).
Paraphrased anatomy; no reel text copied into code or docs.

- `src/lib/rapidListFormat.ts` — config (points 5–12, default 7;
  per-point 1.2–1.6s, default 1.5s; type-scale preset; base px; card
  source meme/stock/none) with disclosed clamps, pacing plan in the
  existing `PacingPlan` shape, Stage-2 prompt block (format structure +
  the 12 content lessons as rules), 1080x1920 layout geometry (persistent
  title, accumulating left list, upper-right card slot, end card), format
  lint, points-from-scenes, run record.
- Lint (fail blocks approval via `blocked_failed_format`): point count in
  range, hook number matches list, spoken line ≤7 words (warn >5), no
  digits in voiceover, labels sequential, payoff-last declared, CTA point
  present and never "follow for more", simple-words heuristic (warn),
  pattern-interrupt cadence, total duration (warn), missing cards (warn).
- `server/memeCard.ts` — Imgflip `get_memes` keyless catalogue, 24h disk
  + memory cache, per-point ranking by name-token overlap (zero-overlap
  dropped), download via existing `downloadAndCacheStockAsset`, licence
  recorded "licence unknown", origin `third_party_reference`. Giphy is
  reported as needs-key in status; no Giphy search is implemented.
- Wiring: `creativeEngine` gains a `rapid_list` structure (format signal
  wins); pipeline pacing/prompt/retime/lint/judge/approval branches;
  `assBuilder` RLTitle/RLLabel/RLEndHead/RLEndCta styles (active label in
  accent, settled labels accumulate); `serverRender` card overlays per
  point window; Studio toggle + point count + type-scale preset with
  suggestion text; server body validation.
- Conflicts flagged, not silently weakened: follow CTA vs the creative
  engine's follow-beg penalty and captionRules ban (CTA is phrased as the
  biggest numbered reason, never "follow for more"; advisory penalty
  stays, format lint is the gate); 1.2–1.6s/point vs PACING_MIN_SCENE_SEC
  1.5 / RECIPE_MIN_SCENE_SEC 2.0 (format pacing plan overrides for this
  format only); 15–25s totals vs the 20–30s export QA range (lint warns,
  gate unchanged); on-screen numbered list vs post-caption numbered-list
  ban (different surface).
- Limits: end card is a text handle + CTA line, not a profile-photo card;
  meme relevance is name-token matching, not vision-verified.

## Part 2 — Typography type scale

Reference: Instagram reel DfcGlF2TXHO by @aevyvideoschool (n=1).

- `src/lib/typeScale.ts` — presets Golden 1.618 (premium/luxury/hero),
  Silver 1.414 (modern/tech/UI), Perfect Fifth 1.5 (bold display),
  Perfect Fourth 1.333 (default; friendly lists/posters), Major Third
  1.25 (soft/calm/body), Minor Third 1.2 (editorial), each with vibe +
  best-use metadata. Roles caption(0) / numberedLabel(1) / heading(2) /
  cta(2) / hookTitle(3) derived as base × ratio^level, whole px.
- Guard rails: minimum readable caption 36px; overflow/readability
  problems are warnings, never silent shrinks below readability (the
  layout fit step-downs are disclosed in layout warnings).
- **Labelling discrepancy**: the reel labels 1.25 "Perfect Fifth";
  standard typography calls 1.25 Major Third and 1.5 Perfect Fifth. Code
  uses standard names/values; the discrepancy is noted here and in the
  Knowledge Book entry.
- Wired into the rapid-list layout (title/labels/CTA) and suggested per
  niche/topic (`suggestTypeScalePreset`, brain plan); always overridable.
  Existing karaoke caption sizing is untouched — the type scale governs
  format layout text, integrated rather than duplicated.

## Part 3 — YouTube + Instagram video sourcing

Fresh lean implementation on current main (PR #18 lane was removed by
PR #39; v2 tree untouched).

- `server/videoSourcing.ts` — yt-dlp resolution (env override → system →
  lazy download into gitignored `data/bin` on first use; **no postinstall
  download**), honest status ("yt-dlp not available — YouTube sourcing
  off", "YOUTUBE_API_KEY is not set"), YouTube Data API v3 per-scene
  search, yt-dlp download via argument arrays only (no shell; hostile-URL
  test), smallest suitable mp4, 720p+ preferred, 1080p and ~25MB caps,
  trim to scene pacing (stream-copy first, re-encode if >0.75s off, never
  throws — whole clip + note on failure), provenance recorded per asset
  (source URL, "licence unknown", commercialAllowed false, origin
  `third_party_reference`).
- Real rung in generation: `sourceRealVisualsForScenes` tries YouTube
  after licensed stock fails and before the text-card last rung —
  regardless of how stock ranking ended (the old rank-loop break killed
  late rungs; rung-ordering tests pin this). Pipeline default ON
  (`videoSourcing: false` disables); failures disclose in
  generationRepairs and fall through.
- Instagram: pasted-URL only (no public search API; app token invalid —
  stated plainly). `POST /api/creators/:id/video-sourcing/instagram`
  {url, trimToSec?}; Studio paste box + compact status line;
  `GET /api/video-sourcing/status`. No hub, no credits ledger, no
  attestation flow.
- `src/lib/licenceRules.ts` — one shared commercial-allowed decision;
  tests pin hyphenated "CC-BY 4.0" (the old regex missed it), NC/ND
  rejection in all spellings, unknown never commercial. `stockMedia`
  now uses it.
- Limits: no live download was exercised (tests mocked; yt-dlp not
  installed on this machine, lazy download untested end-to-end);
  YouTube search relevance is API order, not vision-verified; Instagram
  pulls depend on yt-dlp's extractor working without login.

## Part 4 — Engine brain distillation

Naman's direction: techniques become how the engine thinks, not dropdown
items. Source: `~/workspace/proofcut-technique-research/TECHNIQUE_BACKLOG.md`
(54 entries, first sweep 12 Dec 2026) + three priority videos (below).
All techniques are creator/vendor hypotheses, mostly n=1; no vendor
numbers hard-coded as facts; prompts contain no "proven" claims.

- `src/lib/brainRules.ts`:
  - `selectBrainPlan` — automatic hook family, stacked triggers, script
    structure, promise-matched CTA, cadence profile, type-scale preset,
    caption mode and style lock by niche + goal + topic. User choices
    always win; reasons disclosed in generationRepairs. Rapid-list is
    suggested when the topic reads as a list (applied only if the user
    enabled it — suggestion disclosed, not forced).
  - `brainPromptBlock` — distilled rules injected into **every** Stage 2
    generation: hook stack, first second, four-mistake self-check,
    structure (open loop / revelation / recognition-proof / idea stack),
    originality anchoring (supplied detail only, never invented),
    one-CTA rule, caption language mode, simple words.
  - Audits (advisory → generationRepairs + judge prompt; hard gates
    unchanged): hook stack completeness + title redundancy, four-mistake
    diagnostic (delay/confusion/irrelevance/disinterest), first-second
    checklist, open-loop timing, pattern-interrupt cadence per format
    profile (rapid/explainer/story/cinematic/demo — never one universal
    rule), caption reading-rate guard (~0.3s/word), caption reveal mode
    by pace, safe-zone config (reels/tiktok/shorts/all) + box checks,
    Hinglish caption modes (English / Devanagari Hindi / Roman Hinglish:
    Studio select + script preview, prompt instruction, script-mismatch
    audit — **no transliteration engine**, stated plainly).
  - Run record: `run.brain = { plan, issues }`.
- Knowledge Book: 11 new `kb-brain-*` entries + rapid-list + type-scale
  entries, each with source, n=1 labelling and pattern rules, so
  distillation/style selection can pick them.
- Backlog statuses updated truthfully (built entries marked with where;
  mined entries appended with provenance).

### Priority videos mined (12 Dec 2026)

Flagged by Naman via Instagram reel DfC8uAyytMp (@andcutit). Route that
worked: **Gemini video understanding, YouTube URL as fileData**, via the
custom.gemini connector credential, model `gemini-3.5-flash`
(`gemini-2.5-flash` is retired for this key — HTTP 404). All three mined;
extractions are model-mediated paraphrases, n=1 each, not human-verified
transcripts. No verbatim text in code or docs.

1. Under The Radar — "How to Create Content No One Else Can"
   (youtube.com/watch?v=ttdBbHyK7yE): creative-cocktail ideation,
   personal memory anchoring, quality input filtering, ideation/execution
   split. Distilled: originality-anchoring prompt rule + KB.
2. Ritu Solanki — "Struggling With Ideas? Watch This Before You Start
   Editing in 2026" (youtube.com/watch?v=T6VLsGIYqeQ): artificial
   constraints, A+B=C signature blend, ugly-phase draft-first pipeline,
   signature repetition, presentation-first layout. Distilled: style lock
   in brain plan, blend rule, KB.
3. Nextcore — "How to generate the most Creative Ideas"
   (youtube.com/watch?v=UZ_peeloxAA): idea stacking/recombination,
   cross-domain idea logging, setting-swap differentiation, pop-culture
   visual reinforcement, kinetic keyword highlighting. Distilled:
   idea-stacking prompt rule + KB.
4. The reel's own trick: premise-matched pop-culture clip as hook →
   `premise_clip` hook family + KB entry (clip licence unknown, approval
   gated).

### Distilled vs deferred (backlog)

Distilled into brain/KB/prompt/audits (24 backlog entries + 4 mined):
rapid list, type scale, first-second checklist, hook stack, title
amplifier, open-loop architecture, recognition-to-proof, seamless loop +
CTA policy, safe zones, context-lean-snapback (vocabulary), four-mistake
diagnostic, stacked triggers, hook-family selection, promise-matched
CTA, cadence profiles, Hinglish modes (plumbing), caption reveal rule,
caption reading-rate guards, result-first opening, revelation,
specific-"if you" (folded into irrelevance check), proposition-by-3s
(folded into first-second/delay), kinetic emphasis rationing (folded
into caption guards), text-role consistency (folded into type-scale
roles).

Deferred, with reasons: S-tier ranking format (new renderer), abrupt-motion
clip library (needs motion tagging), SFX placement engine + caption pop
SFX + five-layer sound + BGM ducking (no SFX/BGM lane on main),
beat-sync (needs BPM/beat detection), four-type B-roll typing (partially
in prompt only), floating-head/PiP, BTS split-screen, colour workflow,
silence-cut upload rules, animated caption presets (render work),
caption negative-space (vision), text-behind-subject (segmentation
model), kinetic typography scenes, layered render stack (partially
exists), studied-hooks corpus + retention diagnostics + hook variant
testing (need post-publish data/UI), series architecture, story loop,
story-twist, before/after checkpoints, 60s story (further formats),
delayed meme punchline, transition map, progress bar, caption contrast
hierarchy (ASS already box/stroke), cross-domain idea logging (needs a
capture surface), first-principles motion building (render primitives).

## Files added

- `src/lib/typeScale.ts` (+ test), `src/lib/rapidListFormat.ts` (+ test),
  `src/lib/brainRules.ts` (+ test), `src/lib/licenceRules.ts` (+ test)
- `server/memeCard.ts` (+ test), `server/videoSourcing.ts` (+ test)
- This note.

## Files changed (main systems, no parallel surface)

- `src/types/studio.ts` — AssetOrigin `third_party_reference`,
  `blocked_failed_format`, `ReelRun.rapidList` + `ReelRun.brain`,
  fallbackRung `youtube`.
- `server/geminiPipeline.ts` — rapid-list pacing/prompt/lint, brain plan
  + prompt + audit, YouTube rung on by default, caption mode/goal params.
- `server/stockMedia.ts` — YouTube late rung, licence rules, Imgflip
  provider, asset origin pass-through.
- `src/lib/creativeEngine.ts`, `coherenceLint.ts`, `critiqueRules.ts`,
  `approvalIntegrity.ts`, `improvementSuggestions.ts`,
  `generationQuality.ts`, `assBuilder.ts` — format structure, retime
  floor param, approval gate, ASS rapid-list layer.
- `server/serverRender.ts` — per-point card overlays.
- `server.ts` — rapid-list/caption-mode/goal body validation,
  video-sourcing status + Instagram endpoints.
- `src/components/StudioView.tsx` — rapid-list toggle, video-sourcing
  status + Instagram paste, caption language select with preview.
- `src/components/OverviewView.tsx`, `src/data/knowledgeBook.ts` —
  blocked status handling, 13 new KB entries.

## What remains / needs Naman's approval

1. **Push/PR approval** — local only until he says so. AI Studio app
   syncs from main, so nothing here is live in the app yet.
2. Live generation run (quota + go-ahead) to prove Stage 2 + sourcing +
   render end to end, incl. a real Imgflip card pull and a real
   YouTube-rung download (yt-dlp lazy download untested on a clean
   machine; YOUTUBE_API_KEY must be set in app secrets).
3. Profile-photo end card (currently text handle + CTA).
4. Giphy lane (needs a key) if meme relevance from Imgflip names is not
   enough.
5. Pre-existing gap noted, not fixed: `serverRender.resolveLocalMediaFile`
   does not handle the `/media/` prefix for scene visuals
   (`stockMedia.resolveMediaPath` does; card overlays use the latter).
6. Export QA 20–30s vs rapid-list 15–25s totals: flagged by lint;
   changing the gate is Naman's call.

---

## Live test — 12 Dec 2026 (Naman: "live test first, then decide")

Local server booted from this tree (127.0.0.1:3210). Keys injected as
credential surrogates via the connector mechanism (Gemini, OpenAI,
OpenRouter, YouTube, Pixabay, ElevenLabs); no key values printed or
written to disk. Nothing published; auto-publish OFF; no push/PR.

### Lane status (GET /api/video-sourcing/status + setup probe)
- Gemini primary `gemini-4-hydrogen`: Working (2.6s probe). Fallback
  `gemini-3.1-flash-lite`: standby. Gemini TTS: Working (real WAV).
- Search Grounding: HTTP 429 RESOURCE_EXHAUSTED (free tier) — pipeline
  falls back without inventing trends, as designed.
- YouTube: API key configured; yt-dlp initially absent (honest off
  note), lazy-downloaded on first sourcing use (below).
- Instagram: pasted-URL only, stated plainly. Endpoint reachable;
  invalid URL rejected. No real Instagram pull attempted.
- Pixabay: key present (known-invalid key; stock fell to Openverse).
  Pexels: needs key. ElevenLabs: free plan blocked, Gemini TTS used.
  Giphy: needs key (status only).

### Generation (one real reel)
Topic "why savings lose to inflation", finance goal, rapid list
7 points, meme cards. Job done in 77.6s. Run `run-1797067970882`
"The Silent Theft of Idle Savings", hook "Seven reasons your savings
lose to inflation."
- Brain plan: suggestedFormat rapid_list, hook family number,
  triggers loss_aversion + curiosity_gap, structure rapid_list,
  CTA save near payoff, cadence rapid, type scale perfect_fourth,
  captions english — reasons disclosed in generationRepairs.
- Brain audits fired: cadence_too_slow (avg shot 2.7s vs rapid
  1.2–1.6s — voice re-timing stretched scenes), hook_disinterest
  warn. Pacing acceptance FAIL disclosed (2.73s avg vs 1.5s learned).
- Script/voice real: Gemini script (flash-lite chain OK), Gemini TTS
  Charon 19.1s, normalized, 0 clipped. No music (honest note).
  Ears/STT failed on all models (error unspecified in chain detail).
- Critique FAIL 3.7/10 (hook 2, voice 1, originality 1, sound 3);
  approval `blocked_failed_critique` — gate held, nothing approved.
- Pipeline-reported cost: $0.02013 / ₹1.71 (token-based estimate;
  grounding requests 0). Wall time generation 77.6s.
- Visuals: all 7 scenes licensed_stock via Openverse (Flickr/Rawpixel;
  licences CC-BY / CC-BY-SA / CC0 and two CC-BY-NC variants recorded
  per asset). YouTube rung did not fire (stock filled every scene).
  Stock relevance poor on 2 scenes (double-bass player for "cash
  fingers", tapir for "face camera") — tag-overlap ranking only.
- Meme cards: Imgflip catalogue fetched live (100 templates cached),
  but name-token matching matched 0/7 points (queries are scene nouns
  like "clock time", not meme names) — card slot fell back to scene
  visual on every point, disclosed per point. Lane real, matching
  too strict to be useful as-is.

### Render + QA
- First render attempt (agency mode): rights gate blocked before
  encoding — two CC-BY-NC assets not commercial. Gate works.
- Personal mode then failed: "Scene 1 is missing a verified visual
  file on disk." Root cause: pre-existing gap #5 above —
  `serverRender.resolveLocalMediaFile` handled images/videos/audio
  prefixes but not `media/`, where stock downloads land. **Fixed
  during live test**: media/ prefix added (image/video by extension,
  traversal-safe), function exported, regression test added.
  Full suite after fix: **893 pass / 0 fail**, tsc clean.
- Render after fix: 31s, `run-1797067970882-1080x1920.mp4`, 7.7 MB,
  1080x1920 h264/aac 25fps, 19.08s, measured -16.1 LUFS,
  true peak -0.9 dBTP, QA passed. Duration is below the 20–30s
  export band (lint warned; gate unchanged — Naman's call, item 6).
- Frames inspected (title / mid-list / late-list / end card):
  accumulating numbered labels work, no overlaps, end card
  (@creator + CTA) clean, captions readable. Defects seen:
  (1) translucent caption-backing band floats empty mid-frame
  (y 39.5–56.5%) while captions render at the bottom — pre-existing
  backing/caption position mismatch, visible in every frame;
  (2) title renders 4 lines despite fit step-down to 91px;
  (3) irrelevant stock on scenes 4 and 7 (above).

### YouTube rung exercised directly
Stock filled the reel, so the rung was exercised via
`sourceYouTubeClipForScene` (query "inflation money losing value
explainer", 3s): yt-dlp lazy-downloaded (2026.12.06, 41 MB,
data/bin; SHA-256 verified manually against the official release
SHA2-256SUMS — matches `yt-dlp_linux`; code itself does not verify
checksums yet), YouTube search returned candidates, clip downloaded
and trimmed to 3.0s by stream copy, asset recorded licence unknown /
commercialAllowed false / source URL kept. Wall time 25.8s.
Caveat: in this VM, yt-dlp downloads fail TLS verification (egress
proxy CA not in yt-dlp's bundled certifi; yt-dlp ignores
SSL_CERT_FILE). The successful run used a test-harness-only spawn
wrapper adding `--no-check-certificates`; product code unchanged and
does not disable verification. On a normal machine this should not
be needed — unverified there.

### Remaining gaps after live test
1. Meme-card matching: map point sentiment/intent to template names
   or fall back to curated templates; current matching yields 0 cards.
2. Caption-backing band position vs actual caption zone.
3. Stock relevance (vision check or stricter overlap threshold);
   NC licences in stock results block agency export — filter at
   sourcing time for agency mode.
4. Voice re-timing stretches rapid-list pacing to ~2.7s/point;
   shorter spoken lines or faster TTS rate needed for true 1.5s pace.
5. yt-dlp checksum verification in ensureYtDlp; STT ears failure
   needs a named error; hook_disinterest diagnostic fired on a
   numbered hook (false positive to tune).
6. Still needs Naman: push/PR decision, export-duration call,
   profile-photo end card, Giphy key if wanted.

---

## Defect fixes + live re-test — 12 Dec 2026

Naman approved the sequence “Fix the defects, re-test, then push.” Push
means a branch and pull request only; merge remains his final call after
seeing the re-test. Nothing was published; auto-publish stayed OFF and
the human-approval gate was not changed.

### Fixes

1. **Meme-card matching.** `server/memeCard.ts` now derives each point's
   intent/emotion from its label, spoken line and visual query, then ranks
   Imgflip templates through a curated intent-to-template-semantics table
   with name matching as supporting evidence. A point with no detectable
   intent and no name match gets no card rather than a random meme.
   Cards remain `third_party_reference`, source recorded, licence
   “licence unknown”, `commercialAllowed: false`.
2. **Caption band.** Rapid-list caption layout now centres the backing
   band on the spoken subtitle at 88% of frame height and spans the text
   column. The old empty mid-frame band is gone in the re-test frames.
   The band is still visually large for short captions; that is a design
   polish issue, not a floating/alignment defect.
3. **NC/ND filtering and stale material claims.** Stock sourcing filters
   NC/ND candidates at sourcing/ranking time for commercial/agency use
   and falls through to usable stock or later rungs. The re-test also
   exposed a second cause: all workspace materials, including stock from
   an earlier run, were presented to Stage 2 as creator-owned material,
   so the model claimed a stale CC-BY-NC asset that no scene used. Stage
   2 now receives only `creator_original` material. A shared
   `src/lib/runAssetReferences.ts` derivation now builds used/referenced
   assets from actual scene visuals, rapid-list cards, music and
   sanitized creator-original claims. Export manifests, disclosure
   manifests and approval licence sheets therefore include meme cards
   and ignore stale non-creator claims. Agency export correctly blocks
   the re-test because its six meme cards are licence unknown; personal
   export warns. The rights gate was not weakened.
4. **Stock relevance.** `server/stockRelevance.ts` adds deterministic
   semantic fields, synonym expansion and a relevance threshold. Generic
   nouns alone no longer pass; below-threshold stock falls through to
   the next query/rung instead of filling the scene. This is tag/title
   semantics, not vision verification. Re-test stock improved and had no
   double-bass/tapir-class miss, but scenes 2, 5 and 6 remained weak or
   metaphorical, so relevance is improved, not solved.
5. **Cadence.** Rapid-list spoken-word budget, brisk TTS direction and a
   capped pitch-preserved tempo correction (maximum ×1.18) were added.
   Speech is not rushed past the cap to fake cadence. Re-test pacing
   passed at 1.55s/point average.
6. **Title and end card.** Title fitting uses the renderer's wrap
   algorithm, deterministic display shortening and a readable floor;
   the re-test title rendered in exactly two lines. Frame inspection
   also found the end-card CTA clipping at both edges, then overlapping
   the handle after wrapping. End-card text now wraps/fits inside the
   safe width and heading/CTA positions are derived from fitted block
   heights. Final frame 4 is clean.
7. **yt-dlp hardening.** The lazy download fetches official
   `SHA2-256SUMS` before binary bytes, refuses missing/malformed sums or
   missing/conflicting asset entries, downloads only allowlisted
   official release assets, verifies SHA-256 in memory and on disk,
   writes a non-executable temp file, chmods only after verification,
   atomically renames, writes a verified sidecar and only then probes.
   An existing `data/bin` copy is executed only when its hash matches
   the sidecar for the correct asset. Product code never disables TLS
   verification. On Linux, or when system CA environment variables are
   set, clip downloads use `--compat-options no-certifi` so yt-dlp
   verifies through the system CA store. Residual limit: the sums file's
   GPG signature is not verified, so authenticity rests on TLS to
   GitHub; the sidecar is an integrity record, not a signature.

### Re-test generation

Same topic and shape as the first live test for direct comparison:
“why savings lose to inflation”, finance goal, rapid list, 7 points,
1.5s/point, meme cards, English captions. Job
`job-1797069241282-1-kt3n`, run `run-1797069241310`, generation about
84.6s. Keys were injected as credential surrogates; no key values were
printed or written.

- Title: “The Silent Theft of Idle Savings”; hook: “7 reasons savings
  lose value”.
- Brain plan: rapid-list structure, number hook, loss-aversion +
  curiosity-gap triggers, save CTA near payoff, rapid cadence, Perfect
  Fourth type scale, English captions.
- Brain audit: one `hook_disinterest` warning claiming no
  number/curiosity despite the numbered hook. This still looks like a
  false positive and is not hidden.
- Critique: **FAIL 3.5/10**, worse than the first run's 3.7/10; approval
  `blocked_failed_critique`. Hook 2, voice authenticity 1, originality
  1, sound match 3, sound-off readability 8. The gate held.
- Pipeline-reported cost: **$0.016243 / ₹1.3807**.
- Meme cards: **6/6 non-CTA points** received semantically matched
  cards, versus 0/7 before: Disaster Girl (warning/danger), Y'all Got
  Any More Of That (money pain), Sad Pablo Escobar (waiting/time),
  Trade Offer (money pain), Mother Ignoring Kid Drowning In A Pool
  (denial/ignoring), Pawn Stars Best I Can Do (money pain). CTA point
  has no card by design.
- Stock: current scene licences are CC0 or CC-BY and marked
  commercial-allowed. Generation repairs report ND candidates filtered
  at sourcing time on scenes 4–7. Scene visuals were laptop/graphs, a
  1961 Sears camera catalog image, 1960s desk stopwatch, financial
  statistics/accounting image, “Skillful Fingers”, stopwatch, and
  Google Analytics. No irrelevant animal/musician miss; scenes 2, 5
  and 6 are still weak.
- Cadence: pacing acceptance **PASS**, 7 scenes averaging **1.55s**,
  total **10.86s**, target 1.5s/point. Voice was tempo-adjusted ×1.18,
  pitch-preserved, from 12.5s to about 10.6s. Total duration remains
  below the format's 15–25s band and the 20–30s export QA band; lint
  warns and the export gate was not weakened.
- Title layout: exactly **2 lines** at 80px. A minor warning-text
  inconsistency says a hook of at most 28 characters would keep full
  size even though this hook is exactly 28 characters and was fitted
  down.
- Lanes: Gemini script/TTS/vision/critique real; ElevenLabs free plan
  blocked and Gemini TTS used; STT/ears failed; Search Grounding was
  not used for this run; Openverse filled stock; Pixabay key invalid;
  Pexels absent; Giphy needs key; Instagram pasted-URL only. YouTube
  rung did not fire in the reel because stock filled every scene.

### Render, frames and rights manifest

Final personal render QA passed: **1080×1920**, h264/aac, 25fps,
**10.88s**, **−15.5 LUFS**, **−0.9 dBTP**, 5,466,450 bytes.
Saved MP4: `~/workspace/proofcut-rapid-list-live-test-2.mp4`.
Frames: `~/workspace/proofcut-rapid-list-live-test-2-frames/frame1.png`
through `frame4.png`.

Frame verdicts: title is two lines; labels accumulate; meme cards are
present and broadly apt; caption band sits behind the spoken caption
instead of floating mid-frame; stock is finance/time-adjacent with the
weak scenes noted above; final end card wraps inside the frame without
overlapping the handle.

Agency render was checked before the final personal render. It blocks
for the correct reason now: the six actual meme-card assets are licence
unknown. The stale CC-BY-NC asset from the first run is no longer in
the manifest. Manifest assets are the seven current CC0/CC-BY scene
visuals plus the six licence-unknown meme cards, with no missing IDs.

### Verified yt-dlp / YouTube path

Because stock filled the reel, the YouTube rung was exercised directly
after hardening. The previously unverified `data/bin` copy was replaced
through the verified-download path, then search → download → trim
succeeded in 19.6s: 3.018594s clip, licence unknown,
`commercialAllowed: false`, source URL recorded. Status afterwards
reported YouTube sourcing on and Instagram pasted-URL only with yt-dlp
available. No TLS weakening was used.

### Verification after fixes

- Targeted regression tests for run asset references, ASS end-card fit,
  approval assets, disclosure manifest and delivery manifest passed.
- Full suite: **`bun test src server desktop` = 968 pass / 0 fail**,
  109 files.
- **`npx tsc --noEmit`: clean.**
- **`npm run build`: Vite build passed.**

### Remaining known limits

- Critique quality did not improve; the reel is still blocked and not
  publishable. Voice/originality remain the main failures.
- Stock relevance is better but not vision-verified and still weak on
  some scenes.
- Brain `hook_disinterest` false positive remains.
- Hinglish has caption modes and script audit, but no transliteration
  engine.
- Instagram sourcing is pasted-URL only; no real Instagram pull was
  attempted in the re-test.
- Meme, YouTube and Instagram assets are licence unknown and block
  agency/commercial export until rights are recorded.
- Rapid-list totals can fall below the 20–30s export QA band; changing
  that gate is Naman's call.
- Technique distillation remains n=1-labelled where the source was one
  reference reel/video.
