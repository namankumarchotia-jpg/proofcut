# Generation Guard Audit (v4, child C)

Baseline: main `6f43e9d276`, 590 tests. Scope: every throw / hard-fail /
approval-block in the generation stages (`server/geminiPipeline.ts`,
`server/multiLlm.ts`, `server/voiceChain.ts`, `server/stockMedia.ts`,
`server/eyesAndEars.ts`, `server/makeReelJobs.ts` and the `src/lib`
generation pipeline they call). Distillation / Knowledge Book / batch
code was audited for classification only and not touched.

Classification:

- **Terminal-justified** — auth, quota, no provider, invalid input, cost
  cap, or a state where continuing would invent content/evidence or ship
  an unverified artefact. The failure is honest and labelled.
- **Repairable** — a provider syntax/shape defect or quality check that
  can be fixed deterministically, or degraded to a labelled fallback
  draft, without inventing content. Approval gates are never weakened:
  every fallback below still needs critique PASS + lint PASS + pacing
  PASS + human approval; auto-publish stays off.
- **Already repaired** — pre-v4 repair/fallback verified in this audit.

## Guard catalogue

| # | Guard (location) | Trigger | Class | Behaviour after v4 |
|---|---|---|---|---|
| 1 | Budget guard pre-check / before Stage 2 / before Stage 4 (`geminiPipeline`) | Cost cap would be exceeded | Terminal-justified (cost) | Returns labelled `stopped_cost_limit` run; no provider call made. Unchanged. |
| 2 | Stage 1 grounding failure / 429 / no Gemini key / no search sources | Search grounding unavailable | Already repaired | Falls back to creator material, trends emptied (never invented), labelled in `trendFreshnessNote`/grounding record. |
| 3 | Stage 1 JSON parse | Malformed trend JSON | Repairable → repaired | Syntax repair via `parseModelJsonObject`; unrecoverable still lands in the Stage 1 fallback (row 2). |
| 4 | Provider chain per-seat HTTP errors, non-JSON body, empty content (`multiLlm`) | 401/402/403/429/5xx, empty reply | Already repaired | Seat fails, chain moves to next provider/model; circuit breaker + health benching. |
| 5 | Provider chain exhausted at Stage 2 (`StageChainError`) | No configured provider can produce a script | Terminal-justified (no provider / auth / quota) | Structured `PipelineStageError` with attempts + plain next step. No script exists to repair from. |
| 6 | Stage 2 malformed JSON (`INVALID_MODEL_JSON`) | Fences/prose/trailing commas/unquoted keys/single quotes/Python literals/raw newlines/truncation | Repairable → **repaired (v4)** | Deterministic syntax repair (`providerOutputRepair.parseModelJsonObject`), disclosed in `generationRepairs`. Values never invented. |
| 7 | Stage 2 unrecoverable JSON / no script text | Garbage reply, or JSON with no scenes/hook/title/caption | Repairable once, then terminal-justified | One bounded retry with explicit JSON-only instruction (costed); second failure is terminal — repairing further would invent the reel. |
| 8 | Stage 2 shape drift (aliases, `{result:{…}}` envelope, scenes-as-object, numeric text, single caption, captions array, string id list) | Provider ignores schema shape | Repairable → **repaired (v4)** | `normalizeStage2Output` coerces shape; every coercion labelled in `generationRepairs`. Previously several of these crashed on `.trim()`/`.map()`. |
| 9 | Stage 2 missing scene caption / voice / both | Partial scene objects | Repairable → **repaired (v4)** | Caption filled from the scene's own concrete nouns/hook/visual (never copies voice); missing voice = text-led scene (caption never read aloud); scene with neither is dropped, labelled. |
| 10 | Stage 2 no usable scenes but hook/caption text present | Scenes missing/empty | Repairable → **repaired (v4)** | Labelled text-card scenes built solely from provider hook/caption text; critique+lint still gate. |
| 11 | Stage 2 council missing/empty | Provider omits council | Repairable → **repaired (v4)** | No viewpoints invented; draft proceeds to critique gate, disclosed. Previously read as "nothing worth making". A real council pass vote still returns `passed_no_reel` (honest decision, not a failure). |
| 12 | Hook freshness/quality guard (`hookGuard`) | Canned/generic/long/no-topic-keyword hook | Already repaired (v3) | One Stage 2 retry, then deterministic `repairHook` labelled fallback. Verified. |
| 13 | Caption/voice guard (`generationQuality.repairCaptionVoiceScenes`) | Digits in voiceover, caption copies voice | Already repaired | Digits spelled out; copied caption replaced from nouns or flagged for lint C1. |
| 14 | Pacing enforcement (`enforcePacingPlan`) | Voice lines too long/short for learned cut | Already repaired | Split/merge within speech-integrity limits; unfixable counts labelled, never squeezed. |
| 15 | Visual sourcing: no candidate/download/verification per scene (`stockMedia`) | Stock providers return nothing usable | Already repaired when recipe allows text cards; **repaired (v4)** when it does not | Labelled text-card fallback in both cases, disclosed via `visualFallbackNotes` → `generationRepairs`. Recipe preference no longer kills generation. |
| 16 | Visual sourcing final on-disk verification | Recorded asset missing/corrupt at final check | Repairable → **repaired (v4)** | Scene becomes labelled text card instead of terminal throw. Black screen still impossible. |
| 17 | Visual sourcing unexpected throw (outage/disk) in pipeline | `sourceRealVisualsForScenes` throws | Repairable → **repaired (v4)** | All scenes become labelled text cards; draft continues to voice/critique/lint. `NO_SCENE_VISUALS_FOUND` terminal removed. |
| 18 | Stock download safety guards (unsafe URL/redirect, content-type, size cap, empty file) | Hostile/oversized/non-media download | Terminal per candidate (security), already repaired per scene | Candidate rejected, next candidate/query tried, then row 15. Security guards unchanged. |
| 19 | Voice chain: ElevenLabs balance/HTTP, Gemini TTS empty, edge-tts missing (`voiceChain`) | TTS provider failures | Already repaired | Falls through seats to labelled text-led; never a half-finished track. |
| 20 | Voice re-timing (`deriveVoiceLineDurations`/`retimeScenesToVoice`) | No measured audio duration | Already repaired | Keeps pacing-plan durations; timing source labelled (`none`/estimated/measured). |
| 21 | Eyes & Ears inspection failure / vision JSON parse (`eyesAndEars`) | Vision/STT providers fail | Already repaired; parse now syntax-repaired (v4) | Degrades to "vision unavailable — skipped"; no visual score invented. |
| 22 | Coherence lint L1/L4/T1/C1 (`repairLintFailuresOnce`) | Timing straddle, recipe craft, transition overlap, caption/voice | Already repaired | One deterministic repair pass, re-lint, disclosed. |
| 23 | Coherence lint L2/L3/L5/L6 | Picture mismatch, mood, BPM, on-disk verification | Terminal for approval (justified), not for generation | Draft returned `blocked_failed_lint`; repairing would invent evidence. Unchanged. |
| 24 | Pacing acceptance (±25%) | Average scene length outside learned band | Terminal for approval (justified), not for generation | Draft returned `blocked_failed_pacing` with measured note. Unchanged. |
| 25 | Post-caption lint (`captionRules`) | Numbered list, colon heading, banned hype, hashtag stack, >420 chars | Repairable → **repaired (v4)** | Deterministic strip/remove/truncate, labelled in `CaptionOption.repairNotes` → `generationRepairs`; wording never replaced with invented copy. |
| 26 | Stage 4 provider chain exhausted | No provider can critique | Repairable → **repaired (v4)** | Draft returned `blocked_failed_critique` with labelled unavailable critique (0 = not measured). Previously terminal after script/visuals/voice succeeded. |
| 27 | Stage 4 malformed JSON | Same syntax defects as row 6 | Repairable → **repaired (v4)** | Syntax repair, disclosed; unrecoverable → row 26 fallback instead of `INVALID_MODEL_JSON` terminal. |
| 28 | Stage 4 missing/non-numeric scores, nested `scores{}`, `"8/10"` strings | Provider shape drift | Repairable → **repaired (v4)** | Numeric strings/nesting coerced+labelled; genuinely missing scores → row 26. Previously missing scores silently clamped to an invented 1/10. |
| 29 | Critique verdict FAIL (thresholds in `critiqueRules`) | Weak hook/sound-off/overall/criterion | Terminal for approval (justified), not for generation | Draft returned blocked with failed reasons; calibration fixtures (below) prove boundary behaviour. |
| 30 | Targeted edit: missing Gemini key | Groq-only local setup | Repairable → **repaired (v4)** | Removed unused `getAiClient()` construction that threw before the multi-provider chain was tried. |
| 31 | Targeted edit: malformed JSON / missing scene fields | Provider shape drift | Repairable → **repaired (v4)** | Syntax repair + field coercion; missing edit fields keep original scene text, labelled. Previously uncaught parse throw / `.trim()` crash. |
| 32 | Targeted edit: hook guard rejection | Edited hook long/generic/canned | Repairable → **repaired (v4)** | Same `repairHook` labelled repair as generation instead of terminal rejection. |
| 33 | Job concurrency cap (`makeReelJobs`) | Creator already has max running jobs | Terminal-justified (backpressure) | `MakeReelJobBusyError` with running job id; idempotency dedupe already prevents double-spend. |
| 34 | Pipeline deadline / stage timeouts (`callGeminiStage`, chain budget) | Stage exceeds bounded budget | Terminal-justified per stage; Stage 1/3B/4 degrade (rows 2/21/26), Stage 2 terminal (row 5) | Bounded retries only for transient errors; 429/auth never retried blindly. |
| 35 | TTS preview empty audio (`generateTtsPreview`) | Explicit preview request returns no audio | Terminal-justified | Preview has no draft to fall back to; structured stage error. Main generation voice path is row 19. |
| 36 | Inbox safe-reply guard (`validateSafeInboxDraft`) | Draft contains links/payment/promises | Already repaired | Unsafe content stripped + warnings returned; not a generation stage. |
| 37 | Full Auto with no distilled profiles (`fullAuto`) | No measured evidence loaded | Terminal-justified | Refuses to invent trends. Unchanged (distillation untouched). |
| 38 | Auto Theme topic required (`autoTheme`) | Invalid input | Terminal-justified | Caller must supply a topic. |
| 39 | Unknown technique id (`editPlanConversion`, UI panel only) | Invalid input from UI state | Terminal-justified, not in generation pipeline | Generation edit plan (`buildSceneEditPlan`) does not call it. |
| 40 | Speed-ramp with zero segments (`ffmpegFilters`) | Invalid input | Terminal-justified | Caller bug, not provider output. |
| 41 | Export/render QA (`serverRender`, `videoReframe`) | Rendered file wrong size/codec/duration, audio lost | Terminal-justified | Export artefact is wrong; shipping it would be dishonest. Not a generation stage; draft itself survives for re-export. |
| 42 | Upload guards (`videoReframe`: empty/oversize/path confinement) | Invalid/unsafe input | Terminal-justified (input/security) | Plain-language rejection. |
| 43 | Store/auth guards (`store`, `apiAuth`, `apiGuard`, rate limit) | Invalid creator id, traversal, unauthenticated | Terminal-justified (security) | Unchanged. |
| 44 | Distillation / video-learning parse+validation (`distillation`, `videoLearning`) | Invalid analysis payload | Terminal-justified; out of scope | Boundary: not touched in v4. A bad measurement must not enter the Knowledge Book. |
| 45 | Screenplay parser (`screenplayParser`) | Invalid .fdx input | Terminal-justified (invalid input) | Not a generation stage. |

## Critique calibration fixtures

`CRITIQUE_CALIBRATION_FIXTURES` + `runCritiqueCalibration()` in
`src/lib/critiqueRules.ts`: 10 deterministic fixtures with expected
**pass / check / blocked** outcomes — strong pass, exact-boundary pass
(hook 7.0, sound-off 7.0, overall 7.2), just-under-overall (7.1),
generous-praise-weak-hook, weak hook+sound-off, one slop dimension,
all-mediocre, generic slop, over-range scores (clamped), and critique
unavailable. Fixture scores are inputs on/around the bars, never
presented as measured scores. `check`/`blocked` both remain verdict
FAIL and cannot be approved; the band only distinguishes "human rework
worthwhile" from "slop/unavailable" and catches threshold drift in tests.

## Disclosure

Every v4 repair lands in `generationRepairs` on the run (Stage 2 JSON/
shape, visual text-card fallbacks, caption repairs, critique
unavailable) or, for targeted edits, in the edited run's
`generationRepairs`. Nothing is silently fixed, and no fallback can
reach `pending_creator_approval` without critique PASS + lint PASS +
pacing PASS.
