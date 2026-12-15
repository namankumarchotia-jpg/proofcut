# Batch 14 lane D — app vs local divergence assessment (14 Dec 2026)

Read-only assessment. No push/PR/merge, no live/Gemini calls, no browser.
App facts are Naman's report of 14 Dec (in-app critique average 4.2–4.5/10
vs a 7.2 bar; hook clarity 3, voice authenticity 2, originality vs slop 1;
app runs gemini-3.1-flash-lite + TTS, ~55–60s, 7 scenes). Everything about
the app beyond that is labelled **inference**; everything about the local
tree is **evidence** from files read in this tree.

## Verdict in one paragraph

The app and the local tree are not two tunings of the same engine; they are
different generations of it, AND the local best score (6.2) was produced by
a run shape the app's defaults do not reproduce. Merging closes the code
gap, but by itself it will not move the app average from 4.2–4.5 to 6.2:
the 6.2 finance cell used verdict_5/tight_words + a human voice take +
test-supplied buyer detail + proof card + vision-verified premise clip.
Local TTS runs with generic/no detail scored 4.0–4.5 — i.e. exactly where
the app sits now. The honest expectation after merge, same inputs
(TTS, no buyer detail, no creator material, default UI path), is roughly
the app baseline plus a few tenths. The evidenced jump to 5.8–6.2 needs
the input changes (human take, buyer detail, creator/proof material),
not just the merge.

## 1. What is actually where (evidence)

### Local tree is not a git checkout

- `~/workspace/proofcut-local-grind/rapid-list-format/` has no `.git`.
  It is a reconstructed snapshot: `IMPLEMENTATION_RAPID_LIST.md:9` says it
  was built on GitHub main HEAD `0c5e5e8c7ff422442b0e0fe3487aa7ec9ea18a2f`
  (merge of PR #64, 11 Dec 2026), seeded locally and synced file-by-file
  against the live GitHub tree (437/437 files byte-identical to main
  before edits). There is no local `git log`/`git branch` to read; the
  branch record is the snapshot manifest
  `~/workspace/proofcut-local-grind/rapid-list-format.muse-github-snapshot-sync.json`:
  branch `rapid-list-brain-sourcing`, commit
  `a70875daaddbfdca15d7d2235dcc37191e1a81ea`, 41 paths pushed. That is
  PR #65's content: the initial rapid-list + type-scale + video-sourcing
  + engine-brain work (Parts 1–4 of IMPLEMENTATION_RAPID_LIST.md).
- Every batch after that is headed "local only — NOT pushed; PR #65
  unchanged" in IMPLEMENTATION_RAPID_LIST.md: batches 2–8 (12 Dec),
  9–11 + technique sweep (13 Dec), 12–13 + technique sweep (14 Dec).
  So PR #65, even if merged today, lands only the 12 Dec morning state —
  not batches 2–14. The tree now holds 358 files under `src/`, `server/`,
  `scripts/`; last full suite 1,632 pass / 0 fail (batch 13, 14 Dec),
  1,622 after the 14 Dec sweep integration.
- Batch 14 lanes A–C are present as files (modified 14 Dec):
  `src/lib/averagePanel.ts` (lane A, 8-cell panel + dry proxy),
  `src/lib/nicheGenerality.ts` (lane B, cross-niche stake/proof/premise/
  shot-list; its prompt block IS wired into `server/geminiPipeline.ts`
  stage-2 prompt), `src/lib/failureFloor.ts` (lane C, failure floors +
  first-3-seconds audit). As of this reading, `averagePanel` and
  `failureFloor` have no imports outside their own tests and
  `scripts/average-panel-dry.ts` — measurement/audit modules, not yet
  pipeline-wired. They change no app behaviour even after merge unless
  the coordinator wires them.

### App state (Naman's facts + inference)

- **Fact (Naman):** AI Studio prototype is ahead of the repo (logo,
  tagline, personal-mode banner, JSON fix), capture-before-merge pending;
  app syncs only from main; disconnecting permanently unlinks.
- **Evidence (local tree):** equivalents of some prototype items already
  exist locally — `src/components/ProofCutLogo.tsx` (P + scissors mark,
  "Cut" in coral `#B92C14`), "Drafts with receipts." in `src/App.tsx:323`
  and `OverviewView.tsx:330`, personal-mode policy in
  `src/lib/personalMode.ts`. That does NOT prove the prototype is
  captured: the exact prototype artwork/wording/banner/JSON fix may
  differ, and only a diff against the app can settle it.
- **Inference:** because the app syncs from main (`0c5e5e8c` or wherever
  main now is) and PR #65 is unmerged, the app contains none of:
  rapid-list format, brain rules, buyer-detail loop, human-take path,
  premise/proof/creator lanes, hook tournament stake machinery, STT ears
  fix, deadline budgeting. Its 4.2–4.5 average with hook 3 / voice 2 /
  originality 1 matches the local pre-batch-4 TTS baseline almost exactly
  (batch 2 live 4.0, batch 3 live 4.2, same sub-score shape).

## 2. Model defaults — flash-lite is not the divergence

Evidence from code:

- `server/multiLlm.ts:17-29`: `GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen'`,
  `GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite'`, and
  `geminiModelOrder()` deliberately tries **flash-lite first for text**
  (free-quota reasoning, comment at lines 19–24), hydrogen first only for
  vision. Stage-2 script, repairs, critique and edit stages go through
  `callMultiLlmChain` (`server/geminiPipeline.ts` lines 1843, 2406, 2577,
  3958, 4312, 4540).
- `server/geminiPipeline.ts:233-235`: `TEXT_MODEL = 'gemini-4-hydrogen'`,
  `FALLBACK_TEXT_MODEL = 'gemini-3.1-flash-lite'`,
  `TTS_MODEL = 'gemini-3.8-flash-lite-tts'`. Direct Gemini stages
  (radar/probes) try hydrogen and fall back to flash-lite on HTTP 429
  (`runTextStageWithQuotaFallback`, lines 773–838).
- Vision/STT seats: stock vision `gemini-3.5-flash`
  (`server/stockVision.ts:38`), STT ears `gemini-3.5-flash` →
  `gemini-3.1-flash-lite` (`server/sttEars.ts:35`).
- TTS: `server/voiceChain.ts:17` `GEMINI_TTS_MODEL =
  'gemini-3.8-flash-lite-tts'`, prebuilt non-cloned voice; chain order
  ElevenLabs paid (only if configured + balance verified) → Gemini TTS →
  edge-tts → text-led.

Conclusion: the app running gemini-3.1-flash-lite for text is the local
tree's intended behaviour, not a downgrade. There is no local evidence
that forcing hydrogen raises critique scores (it was never A/B'd on
quality; it is quota-bound). Do not sell the merge as a model upgrade.
The score gap is script inputs, voice path, visuals and pacing — below.

## 3. Duration/scene defaults — 55–60s/7 scenes matches no local config

Local planned shapes (evidence):

| Shape | Scenes | Planned total |
|---|---|---|
| Normal reel, default pacing (`src/lib/generationQuality.ts:38-44,108-135`: 2.84s/shot default band, target 24s) | 8 (round(24/2.84)) | ~22.7s |
| Rapid classic_terse (`src/lib/rapidListFormat.ts` variants) | 7 points × 1.5s | 10.5s |
| Rapid verdict_5 tight_words (the 5.8/6.2 shape) | 5 × 2.4s | 12s planned; 17.4–18.2s live after human-take re-timing |
| Rapid verdict_5 long_scenes | 5 × 3.0s | 15s planned; 18.3s live |
| Rapid two_tier | 7 × 1.5s | 10.5s |

No local config plans 55–60s or 7 scenes at ~8s each. The mechanism that
produces it is in the code: **voice wins re-timing**.
`retimeScenesToVoice` (`src/lib/coherenceLint.ts:192-240`) sets each
scene's duration from its spoken-line window with "No maximum is applied,
so speech is never cut", and the pipeline apportions the measured TTS
audio duration across scenes (`server/geminiPipeline.ts:3217-3253`).
So total duration = TTS narration length. 55–60s of TTS at ~2.4 words/sec
is ~130–145 spoken words — long voice lines with no enforced word budget.
That is precisely the pre-fix failure `generationQuality.ts:1-22`
documents (pacing as prompt text only, integer 3–8s durations, voice
re-time stretching scenes), and rapid-list runs additionally get a
capped tempo correction (×1.18 max, `RAPID_LIST_TTS_MAX_TEMPO`) that
normal runs do not.

**Inference:** app drafts are normal-reel runs (rapid-list absent in the
app) where the model writes long lines, TTS reads them, and re-timing
stretches 7 scenes to 55–60s. Even after merge, two defaults keep the
app off the evidenced shape unless changed/verified:

- Studio rapid-list toggle defaults OFF (`StudioView.tsx:287`
  `useState(false)`), points default 7, and the UI sends only
  `{pointCount, typeScalePreset, cardSource}` (lines 584-586, 653-655) —
  no variant/budget mode. Brain selection can upgrade a requested
  rapid-list to verdict_5/tight_words for stance/costly-mistake topics
  (`brainRules.selectRapidListVariant`, pipeline lines 1629-1631), but
  if rapid-list is not requested the brain only *suggests* it
  (pipeline lines 1638-1642, not applied).
- Premise-clip hook defaults off in Studio (`premiseClipHook`
  `useState(false)`, line 289); buyer detail defaults empty (line 301).

Verify on the first post-merge app run record: pacing source, rapidList
config/variant, spoken word count, voice path. If total is still >30s,
the word budget is not binding in the app path — that is a wiring bug to
fix, not a model problem.

## 4. Why voice 2, originality 1, hook 3 in the app

### Voice authenticity 2 — TTS ceiling, evidenced

Local trajectory is unambiguous: TTS voice scored 1 (batches 1–2),
3 after voice direction (batch 3), then 2 across four direction variants
(batch 6: "TTS voice ceiling confirmed 2"), 1–2 in batch 5. Human take:
3 (batch 4, judge partly deaf), 6 (batch 5, ears fixed), 5 (batch 6),
6 (batches 9–10), 7 (batch 11/12 live). The app has only the TTS path
(Naman: app runs TTS), and the human-take path locally is
`voiceTakeFilePath` (API/headless, pipeline lines 1170-1171, 3080-3126)
plus guided-take endpoints (batch 8) — whether the app UI exposes take
upload/recording after sync must be verified; merging server code does
not by itself give the buyer a record button in the right place.
Voice 2 in the app is therefore expected, and merge alone keeps it ~2–3.
The lever is a recorded take (guided teleprompter, batch 10), worth
roughly +4 sub-score points = +0.67 overall on the finance cell
(voice 2→6/7), n=1.

### Originality 1 — no buyer detail, no proof, no creator, generic stock

Judge originality stayed 1 in every local run without supplied detail
(batches 1–4), rose to 2 with buyer detail landed (batch 5) or
verdict format (batch 6), and reached 4 only when proof card +
vision-verified premise clip landed together (batch 11/12 live;
creator material was still 0/6). Batch 10 proof card alone: still 2.
**Inference:** app drafts have empty buyer detail (the loop does not
exist in the app), no proof card, no premise/creator lane, stock-only
visuals — the exact recipe for originality 1. Merge adds the machinery
(buyer-detail anchoring by construction batch 5, proof card batch 10,
premise vision gate batches 9/11/13, creator shot list batch 11,
cross-niche stake grammar batch 14 lane B), but every one of those
needs an input the app user must supply: a real number/mistake/example,
2 takes/10s of creator material. With no input, the honest local
behaviour is needs-buyer-input placeholders — originality stays low by
design rather than being faked.

### Hook 3 — stake machinery absent; and hook 3 even with it

App hook 3 matches local TTS/generic runs (hook 2 batches 1–3, 3 from
batch 4 tournament onward). Sobering evidence: hook stayed 3 in batches
9, 10 and 11/12 live despite specific-stake tournament, ≤28-char cap,
stake-hook injection, triple-stake audit and premise scene 1 — because
the scene-1 visual was irrelevant (batch 10 printer), then weak
(batch 11/12 presenter clip, relevance 0.6; batch 13 raised the partial
floor to 0.65 so that shape now rejects to hook card). Batch 13's
shorten-with-stake + triple-stake fallback are built but have no live
score yet. So hook is the least merge-responsive sub-score: expect 3,
maybe 4, until a creator on-camera first frame or a genuinely matched
premise clip carries the stake visually.

## 5. Batches 9–14 — what the app is missing (evidence)

From IMPLEMENTATION_RAPID_LIST.md (all local only, PR #65 unchanged):

- **Batch 9 (13 Dec):** premise vision verification (frames checked,
  relevance ≥0.45, unverified clip never ships); hook specific-stake
  rebalance + ≤28-char cap + deterministic fallback; designed text-card
  treatment; creator-material lane demoting stock; STT ears fix
  (transcript 0→6 lines, voice 6 tight). Live 5.8 tight / 5.0 long.
- **Batch 10 (13 Dec):** hook field floor (≥5 candidates, ≥2 stake,
  deterministic stake injection from buyer detail only); premise query
  expansion; proof card from buyer figures verbatim; guided re-record
  teleprompter; text-card preview parity. Live 5.8 (premise vision 429).
- **Batch 11 (13 Dec):** premise vision quota-first + one 429 retry;
  scene-1 hook-visual gate with designed hook-card fallback; stance
  repair loop to 80% floor; stock relevance floor under vision
  exhaustion; creator shot list (2 takes/10s finance shape). No live
  score (quota).
- **Technique sweep 13 Dec:** brain audits (causality chain, five-line
  story, cover-grid crop, flash safety, material edit, subtitle cue)
  + 9 Knowledge Book entries. Suite 1,501.
- **Batch 12 (14 Dec):** sourcing deadline + hang circuit breaker;
  hook-card/placeholder Studio preview parity; first-second triple-stake
  audit + repair; whole-job deadline budgeting. Live re-proof 6.2
  (hook 3, voice 7, originality 4, sound 6, sound-off 8, night 9;
  18.16s, creator 0/6, premise 1/6, proof 1/6).
- **Batch 13 (14 Dec):** placeholder backslash fix; shorten-hook-with-
  stake (cap stays 28); triple-stake deterministic fallback; stance-first
  repair allocation; BGM regression fix (no-BGM was sound 7→6) + sound
  plan audit; premise partial floor 0.45→0.65 + presenter exclusions;
  originality lint visual-evidence credit. No live score (quota).
  Suite 1,632.
- **Sweep 14 Dec:** shareability/second-use/SAVE-beat audits, comedy
  pack gates, rate-by-importance, numeric-ledger gates, 5 prompt rules,
  5 KB entries. Suite 1,622 at integration point.
- **Batch 14 (14 Dec, in progress):** lane A average panel (8 fixed
  cells, dry proxy, live-panel spec), lane B cross-niche generality
  (wired into stage-2 prompt), lane C failure floors + first-3-seconds
  audit (not pipeline-wired yet), lane D this assessment.

For context, batches 2–8 (also unmerged) carry brain rules/fundamentals
judge/niche priors (2), BGM sourcing+arranger, voice direction, take
import, originality lint, hook tournament (3), buyer-detail loop +
caption lint + BGM mood ranking (4), detail anchoring by construction,
stance-first script, STT ears, stock vision, quota ledger (5), verdict
variants, TTS direction variants, concrete-scene originality (6),
creator visual lane, premise hook, guided recording, mid-point
interrupts (7), voice disclosure fix, guided-take flow, preview parity,
tight_words/long_scenes modes (8). The app is missing all of it.

## 6. Divergence table

Overall = mean of 6 sub-scores (`critiqueRules.evaluateStrangerCritique`),
so +1 on one sub-score = +0.17 overall. "Average impact" is the evidenced
or inferred effect on the app average if that row alone changed, n=1
finance cell unless stated; rows overlap, do not sum naively.

| Improvement | In local tree | In app | Average impact |
|---|---|---|---|
| Rapid-list format + pacing/word budget (PR #65 core) | Yes; classic 7×1.5s, verdict_5 5×2.4s tight | No (inference: 55–60s/7 scenes = unbounded TTS re-timing) | Fixes duration class; score effect alone small (B6 classic TTS 4.5 vs baseline 4.2–4.5): ~+0.0–0.3 |
| Brain rules, fundamentals judge, niche priors, KB (B2, sweeps) | Yes | No (inference) | B2 live: 3.5→4.0 with sub-scores flat; mostly prevents bad runs: ~+0.0–0.5, floor not ceiling |
| BGM sourcing/arranger + sound plan audit (B3, B13) | Yes | Unknown; TTS-only report suggests weak/absent | Sound 3→4 (B3), 6–7 when arranged+ducked, 6 when BGM missing (B11): up to +0.5 if app sound is ~3–4 |
| Voice direction for TTS (B3, B6) | Yes | Partial at best (inference) | Voice 1→3 once, then ceiling 2 confirmed: ~+0.0–0.17. Do not promise more |
| Human take import + guided re-record (B3–B5, B8, B10) | Yes (API + guided endpoints; UI exposure to verify) | No (fact: app runs TTS) | Voice 2→6/7 evidenced: ~+0.67–0.83. Largest single lever |
| Buyer-detail loop + anchoring (B4–B5) | Yes; empty = placeholders, never invented | No (inference: originality 1) | Originality 1→2 evidenced: ~+0.17, and it unlocks proof/stake rows below |
| Hook tournament + stake machinery (B3–B4, B9–B10, B13) | Yes; B13 fixes unproven live | No (inference) | Hook 2→3 evidenced; 3→4 unproven (hook 3 in B9–B12 live): ~+0.0–0.17 |
| Premise clip + vision gate (B7, B9, B11, B13) | Yes; licence unknown, approval gate | No (inference) | With proof card: originality 2→4 (B11/12): shared ~+0.33; alone unproven (B7/B10 originality stayed 2) |
| Proof card from buyer figures (B10) | Yes | No | Alone: originality unchanged at n=1 (B10): ~+0.0; combo value above |
| Creator lane + shot list (B7, B9, B11) | Yes; creator 0/6 in every live run | No | Unmeasured — no run has ever had creator material. Claimed impact would be fabrication; it is the named ceiling lever for hook+originality |
| STT ears + critique deadline floor (B5, B9, B3) | Yes | Unknown (inference: critique exists, ears unknown) | Measurement honesty; voice judged on audio (B5 voice 6 vs deaf 3): protects ~+0.5 from being scored blind |
| Deadline/quota budgeting (B12, B5 ledger) | Yes | No (inference) | Prevents JOB_TIMEOUT/no-score runs (2 in B11 attempts): floor protection for the average, no ceiling gain |
| Cross-niche generality (B14 lane B) | Yes, prompt-wired | No | Unmeasured; finance-tuned stake grammar misfires in fitness/food/etc. without it. Average-across-niches insurance, no number claimed |
| Average panel + failure floors (B14 lanes A/C) | Files present; not pipeline-wired | No | Zero direct score impact; they measure/floor the average (dry proxy 5.0) |
| Model seat (flash-lite text) | Intended default | Same (fact) | No divergence; no evidenced gain from forcing hydrogen |

## 7. Honest quantification

- App average 4.2–4.5 (Naman). With hook 3 + voice 2 + originality 1,
  the other three sub-scores sum to ~19–21 (mean ~6.5–7) — sound-off
  and night are presumably carrying the average, as locally (8 and 7–9).
- Finance live best cell 6.2 = (3+7+4+6+8+9)/6. Versus app midpoint
  ~4.35, the +1.85 gap is mostly voice (+5 → +0.83) and originality
  (+3 → +0.50), remainder sound/night/sound-off differences. Hook
  contributes nothing — it is 3 in both.
- Dry panel proxy 5.0 (batch 14 lane A) is a deterministic audit proxy
  over 8 fixture cells, explicitly not a judge score. Its use here: it
  sits between app 4.2–4.5 and finance-best 6.2, consistent with
  "average across niches/shapes is well below the best finance cell".
  Do not average it with live scores.
- Expected app average after merge, by input shape (inference anchored
  to local live runs, n=1 each, script variance confounds):
  - Same inputs as now (TTS, no detail, default normal reel):
    **~4.3–4.8.** Local equivalents: B5 baseline 4.5, B6 classic TTS 4.5,
    B6 verdict TTS + detail 4.3. Merge alone does not reach 5+.
  - + buyer detail supplied, proof/premise firing, still TTS:
    **~4.8–5.3** (originality 2–4, voice still 2; no exact local cell —
    labelled inference).
  - + human take + detail, verdict_5 tight_words: **5.8–6.2 evidenced**
    on the finance cell (B9/B10 5.8, B11/12 6.2); average across niches
    unknown until the live panel runs on a quota day.
- The 7.2 bar needs (7.2 − 4.35) × 6 ≈ **17 sub-score points** across
  the six dimensions from today's app shape. Even the 6.2 cell is
  6 points short of 7.2 (hook 3→7 alone would be 4 of them). No merge
  sequence closes that; creator material + hook visual + stance floor
  are the remaining named levers, all input-dependent.

## 8. Exact merge/capture sequence to close the divergence

Each step needs Naman's explicit approval where marked; nothing here
authorises push/PR/merge by itself.

1. **Freeze.** Stop editing both sides. Record current main SHA, PR #65
   head (`a70875da…` per snapshot manifest — re-verify), and local tree
   state (suite count, IMPLEMENTATION_RAPID_LIST.md tail).
2. **Capture the AI Studio prototype first (before any merge/sync).**
   Export or manually transcribe every app-only change: logo artwork,
   tagline placement, personal-mode banner, JSON fix (exact diff), any
   other unpushed edits. Diff against local equivalents
   (`ProofCutLogo.tsx`, App/Overview tagline, `personalMode.ts`) —
   similar is not identical. Land captures into the local tree as their
   own commit-sized change; screenshot the app Home/Studio before and
   after for the record. The vanished "Calibration Example" run is the
   precedent: app-only state with no backup is lost state.
3. **Back up the local tree** outside the working folder (it has no
   `.git`; the snapshot manifest + IMPLEMENTATION file are the history).
   Exclude `node_modules/`, `dist/`, `data/` runtime state, and any
   `.env`/secrets from anything that will be pushed.
4. **Reconcile onto current main in a real clone** (SSH/gh auth fixed by
   Naman, or connector snapshot-sync as before): branch from current
   main — re-check whether main moved past `0c5e5e8c` — apply the full
   local tree diff (batches 2–14 + prototype capture), not just PR #65's
   41 paths. Decide with Naman: update PR #65's branch
   `rapid-list-brain-sourcing` to the full tree, or supersede it with a
   new PR and close #65. One PR, one diff, reviewed as a whole; the diff
   is large (~358 files in src/server/scripts) and must not be split
   across a sync boundary.
5. **Verify locally before push:** full suite (`bun test src server
   desktop`, expect ≥1,632 pass modulo batch-14 lane wiring), `tsc
   --noEmit`, `vite build`, synthetic render QA. Confirm auto-publish
   OFF, human approval gate intact, personal-mode semantics unchanged
   (approval optional in personal mode is a product decision already in
   code — surface it, don't silently tighten or loosen it).
6. **Push + PR + merge — only on Naman's explicit approval each time**
   (standing rule). Merge to main; do not merge a partial tree.
7. **Sync the app from main** using AI Studio's normal sync. Never
   disconnect the repo link (permanently unlinks, per Naman's facts).
   Immediately verify the captured prototype items survived the sync
   (logo, tagline, banner, JSON behaviour) — if sync overwrote anything,
   the capture from step 2 is the restore source.
8. **Keys in the app's Secrets** (values entered by Naman in AI Studio;
   repo carries none): `GEMINI_API_KEY` (+ `_2` if used),
   `YOUTUBE_API_KEY` (premise/YouTube rung), `PEXELS_API_KEY` /
   `PIXABAY_API_KEY` (stock; note Pixabay key was invalid, Pexels none —
   honest status will say so), optional free seats (`GROQ_API_KEY`,
   `OPENROUTER_API_KEY`) and `ELEVENLABS_API_KEY` only if paid tier is
   intended. Madara-held keys do not populate AI Studio Secrets.
9. **Default-shape check in the app UI:** rapid-list toggle reachable and
   brain variant selection firing; buyer-detail field present;
   premise toggle present; human-take record/upload path present and
   usable (if only the API exists, that is a follow-up build, not a
   merge defect to hide). Decide with Naman whether rapid-list/verdict
   becomes the default shape for list topics — today it defaults off.
10. **One verification run, same inputs as an app draft** (TTS, no
    detail): expect duration in the planned band (not 55–60s), voice
    ~2, originality 1–2, overall ~4.3–4.8, approval blocked. Then one
    run with buyer detail + human take: expect the 5.8–6.2 shape.
    Record sub-scores, voice path, pacing source, visual shares.
    Only then run the batch-14 live panel on a fresh quota day to
    measure the average properly.

## 9. Risks

- **Prototype loss:** merging/syncing before capture overwrites the only
  copy of app-side work. Highest-severity, irreversible.
- **Partial merge:** merging PR #65 as-is lands 12 Dec morning code and
  creates a false "merged" state while batches 2–14 (the score-moving
  work) stay local; the next sync then diverges again.
- **Defaults gap:** merged code + unchanged defaults (rapid off, detail
  empty, premise off, TTS) reproduces ~4.5 and reads as "merge didn't
  work". The fix is input/default decisions, not more code.
- **Keys/quota in app:** missing Secrets silently degrade rungs
  (premise, stock vision, STT ears) to fallbacks; free-tier quota
  (~20/day class) caps live verification. Status must stay honest.
- **Licence:** meme cards and YouTube premise clips are licence-unknown;
  human approval is the control. Personal mode turning rights into
  warnings must not leak into agency/commercial mode.
- **Large-diff regression:** 3 days of unmerged batches touch pipeline,
  render, Studio and prompts simultaneously; suite is green locally but
  the app environment (AI Studio runtime, ffmpeg availability, egress
  approvals — the B11 googlevideo hang) is not identical.
- **Score inflation pressure:** hook 3 / originality ceilings invite
  weakening the judge or gates. Every batch so far kept judge/gates
  unchanged; keep it that way or the average stops meaning anything.

## 10. What NOT to do

- Do not disconnect the AI Studio repo link to "fix" sync.
- Do not merge PR #65, push batches, or sync the app before the
  prototype capture in step 2 is done and diffed.
- Do not push/PR/merge without Naman's explicit approval for that step.
- Do not claim 6.2 as the expected app average, or the dry 5.0 proxy as
  a critique score, or any average across niches before the live panel.
- Do not invent buyer detail, figures, creator material or premise
  credit to lift originality/hook; placeholders and blocked approval are
  the honest output when inputs are absent.
- Do not auto-publish; human approval gate stays on.
- Do not force gemini-4-hydrogen as a "quality fix" — no evidence, and
  it burns the binding quota.
- Do not weaken critique thresholds, stance floor, licence labelling or
  the ≤28-char hook cap to make the average look closer to 7.2.
- Do not put API keys, `.env`, `data/` runtime state or test-supplied
  buyer-detail fixtures into the repo or a buyer reel.
