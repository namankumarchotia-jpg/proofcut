# Batch 21D — Reference-reel mode ("Billu mode")

14 Dec 2026, local only. NOT pushed; PR #65 unchanged. Dry build:
no network, no quota spent, nothing published, auto-publish OFF,
human approval gate on, licence honesty, n=1.

Competitor context: Billu Badmosh (@thisis.vineet) — paste a
reference reel URL, ~7 steps, export a recreated video or an
editable Premiere Pro / After Effects timeline. Naman's direction:
apply competitor approaches and more, 100x better. "Better" here is
not a marketing claim; it is the list of guarantees below that a
plain clone does not make. Judge/gates unchanged; no score is
claimed for this mode until a live run exists.

## The rule

**Copy structure, NEVER content.** Scene timings, cut rhythm,
caption placement/size/animation class, hook shape, text zones and
beat alignment are structure. The reference's words, captions,
footage and music are content. The planner never emits them, and
the audit rejects a plan that carries them over.

## What is built (this batch)

### 1. `src/lib/referenceReel.ts` — extraction + planner + audit

`extractReferenceStructure(input)` takes analysed reference
metadata (scene timings, captions, beat map, text placement — the
shape existing media-understanding / ears / vision lanes produce)
and returns a normalised `ReferenceStructure`:

- Scene count/durations, roles by position (hook / setup / point /
  proof / demo / payoff / cta), overlaps trimmed, junk dropped.
- Cut rhythm: median/mean/min/max shot, cuts/min, hook hold,
  cut times.
- Caption style: dominant position / size class / animation
  **class** (static, pop, word_stagger, karaoke, typewriter,
  mask_rise), median caption word count. Word counts only — the
  structure object outside `auditOnly` contains no reference words.
- Hook shape (first-3s pattern): question / number / rapid
  montage / single hold / caption-first, with count-based evidence.
- BGM beat map: BPM (measured, or derived from median beat
  interval and disclosed as derived; implausible BPM discarded),
  sanitised beat times, cut-on-beat ratio within ±0.12s — `null`
  (unmeasured) when no beat map, never assumed.
- Text placement zones with scene share.
- Validation/sanitising: control chars stripped, only clean
  http(s) URLs without credentials, caps (200 scenes / 600s),
  every repair disclosed, `missingSignals` lists what analysis did
  not provide (beat_map, bpm, captions, caption_position,
  text_zones, transcript, hook_signal, declared_duration, scenes).
- `auditOnly` retains reference captions/spoken/footage ids/music
  identity **only** so copying can be detected. Never render it.

`planRecreation(structure, buyer)` maps structure onto the buyer's
topic / detail / lines / footage slots:

- Scene-by-scene plan: exact reference durations (total preserved),
  role, caption grammar (position/size/animation class/target
  words/zones), beat alignment per cut; optional beat-snap shifts
  a cut ≤0.15s and compensates in the next scene (total unchanged;
  no beat map = disclosed no-op).
- Visual rung ladder **creator > premise > proof > stock > text**,
  slots consumed once. Unknown licence is forced
  `commercialAllowed=false` even if the caller claims otherwise,
  with a per-scene disclosure.
- Buyer figures verbatim only: proof placeholders may carry a
  figure token exactly as written in the buyer's detail; the
  planner invents no claims, figures or footage. Missing lines /
  footage / music become disclosed placeholders with a concrete
  shot instruction per role. Music placeholder says the tempo to
  match (~BPM) and that reference music is never reused.
- Every plan: `approvalStatus: 'pending_creator_approval'`,
  `autoPublish: false`.

`auditRecreation(structure, plan, buyerDetail)` — material-edit /
originality audit:

- `structureSimilarity` 0..1 (scene count, duration closeness,
  caption grammar) is **credited**; `contentSimilarity` 0..1 is
  **policed**. Same-topic vocabulary carries half weight; shared
  word runs carry full weight (vocabulary overlap is expected in a
  recreation, copied phrasing is not).
- **Reject** (`blocked: true`): exact caption copy (≥4 words),
  shared 6-word shingle, content similarity ≥0.35, same footage
  id/URL, same music id/title, caption figure not verbatim from
  buyer detail/topic.
- **Warn**: shared 4-word shingle, content similarity ≥0.15,
  placeholder caption/visual, unknown licence, structure drift.
- `transformationCredit`: what genuinely changed (buyer footage
  share, verbatim buyer figures, different music, buyer's
  vocabulary, buyer's topic, structure fidelity).

### 2. `src/lib/timelineExport.ts` — editable timeline export

`planToTimelineInput(plan, options)` adapts a recreation plan.

`buildPremiereXml(input)` → FCP7 XML (xmeml v4) for Premiere Pro:

- V1 footage clipitems, V2 **editable caption text**
  generatoritems (Text effect, caption in the `str` parameter),
  A1 voice, A2 music; sequence markers per scene (role, rung,
  licence, placeholder state) plus beat markers.
- Frame boundaries partition the rounded total exactly (no drift
  on odd durations); fps 24/25/30/60 (else 30, disclosed);
  1080×1920 default.
- XML escaping for text and attributes; control chars stripped;
  file paths percent-encoded into `file://localhost` pathurls.
- Licence/source/assetId/commercialAllowed in every clip comment;
  placeholders named `PLACEHOLDER …` with the shot instruction —
  never dressed up as real footage. Deterministic: byte-identical
  for identical input (`exportedAt` only if caller supplies it).

`buildAfterEffectsSpec(input)` → JSON project spec
(`proofcut-ae-project` v1): comp (1080×1920, fps, duration),
footage/text/audio/placeholder-solid layers with in/out points,
caption anchor by position, keyframes per animation class
(pop scale, mask-rise position+opacity, stagger/karaoke/typewriter
fade; per-word reveal is an importer text-animator step),
scene + beat markers, licence ledger in metadata.

`buildAfterEffectsImportScript(spec)` → deterministic ExtendScript
(.jsx): builds the comp, text layers editable, imports media that
exists, placeholder solids for the rest, licence in layer
comments, markers set, missing media reported by alert — never
silently substituted.

### 3. Tests — `src/lib/batch21a.test.ts` (24 tests)

Adversarial coverage: hostile metadata (overlaps, junk scenes,
credential URLs, control chars, NaN), missing beat map disclosed
with cut-on-beat `null`, derived vs implausible BPM, hook-shape
classes, structure object contains no reference words outside
`auditOnly`, duration preservation (planner, beat-snap, odd-frame
partition), rung ladder + slot consumption, unknown-licence
override, placeholder honesty (no invented digits), exact-caption
/ 6-word-shingle / same-footage / same-music / invented-figure
rejection, clean recreation passes with structure ≥0.8 and
content <0.15, XML escaping, deterministic byte-identical export,
AE spec + JSX embedded-JSON round-trip.

Run only: `bun test src/lib/batch21a.test.ts` → 24 pass / 0 fail.
Scoped `tsc --strict` on the three new files: clean. Full suite
not run by this workstream (concurrent workers; baseline 2107).

## Spec'd, NOT built (with quota/cost)

URL → analysed metadata wiring. Deliberately not built live in
this batch (dry, quota spent). Proposed pipeline, reusing existing
lanes, in order:

1. **URL intake + rights check (0 quota).** Accept Instagram /
   YouTube Shorts / TikTok URLs; store URL + creator handle +
   "structure only" acknowledgement. No download of content for
   reuse — analysis only, reference media never enters a plan,
   export or render. Platform ToS / login walls are a hard stop,
   not something to route around: if the platform will not serve
   it to the buyer, the buyer uploads the file they have rights to
   analyse, or pastes a different reference.
2. **Media fetch for analysis (bandwidth only).** Existing
   download path; cache by URL hash so re-analysis of the same
   reference costs nothing. Delete analysed media after extraction;
   keep only the `ReferenceStructure` + `auditOnly` hashes/text
   needed for copy detection.
3. **Scene/caption analysis (vision lane).** 1 media-understanding
   call per reference (scene timings, caption text/position/size/
   animation class, text zones) on the existing Gemini lane.
   Quota: 1 video-understanding request; frame-OCR fallback would
   be ~1 call per sampled frame — avoid, prefer the single call.
   Files-API upload/poll/delete counts in the batch-20 sub-ledger
   (cap 30/day internal, reserve-before-attempt, 429 stops lane).
4. **Transcript (ears lane).** 1 STT call per reference, or reuse
   the media-understanding transcript when it returns one (0 extra
   quota — preferred). Spoken text feeds `auditOnly` only.
5. **Beat map (local DSP, 0 quota).** Existing ears/beat detector
   on extracted audio: BPM + beat times + confidence. No provider
   call; failure = `missingSignals: ['beat_map']`, disclosed.
6. **Recreation generation (existing generation lane).** Buyer
   lines may come from the normal script pipeline with the
   structure as a pacing/grammar constraint — same cost class as a
   normal run, counted in the normal ledger, judge/gates
   unchanged. The audit runs before approval and before export;
   a reject blocks both.
7. **UI (7-step flow, mirroring then exceeding the competitor).**
   Paste URL → structure summary (rhythm/hook/caption/beat, with
   missing signals shown) → buyer topic/detail → footage slots by
   rung (creator first, shot list for gaps) → lines (buyer's or
   generated, placeholders visible) → audit verdict (structure vs
   content similarity, transformation credit) → export choice
   (rendered video / Premiere XML / AE JSON+JSX) behind the
   approval gate.

Cost honesty: steps 3–4 are the only quota spend (1–2 provider
calls per new reference, 0 on cache hit); everything in this
batch is deterministic local code at 0 quota.

## Where this is better than a plain clone (honest list)

- Copy detection with teeth: exact captions, word-run shingles,
  same footage/music and invented figures **reject**, not warn.
- Licence ledger travels inside both exports; unknown licence can
  never be labelled commercial-allowed.
- Placeholders are named and instructed, not fake-filled; buyer
  figures verbatim or absent.
- Missing analysis signals are disclosed (no invented beat map,
  BPM, caption style).
- Both editable formats from one plan, deterministic output,
  captions editable as text in each.
- Approval gate + auto-publish OFF are structural in plan and
  export metadata.

Not claimed: better recreation *quality* (no live run yet, n=1
fixtures only), platform download reliability, AE/Premiere import
verified in the real apps (XML/JSX are spec-conformant and
unit-tested, not yet opened in Premiere/AE by a human).

## Remaining, ranked

1. Human import check: open the XML in Premiere Pro and run the
   JSX in After Effects once; fix any importer quirks found.
2. URL intake + analysis wiring per spec above (quota days; cache
   by URL hash; ToS/login hard stops; delete analysed media).
3. Wire planner output into the normal render path + judge/gates
   so a reference-mode reel is scored like any other (hook,
   originality, sound-off) — no separate, softer bar.
4. Per-word caption reveal in AE importer (text animator for
   word_stagger/karaoke/typewriter) and Premiere caption styling
   beyond plain Text (position/size from grammar).
5. Structure library: save anonymised structures (no auditOnly
   content) as reusable pacing templates across buyers, with the
   same audit against the original reference.
6. Paraphrase detection beyond shingles (embedding similarity on
   the existing lane) — only if live runs show shingle evasion.
