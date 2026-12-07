# IMPLEMENTATION — Round 15 (canned-hook fix) via Gemini

Date: 7 December 2026. Base: branch `r13-step2`, commit `4365e3d7`
(`~/workspace/proofcut-local-grind/r13-verify-full/`, untouched).
Working dir: `~/workspace/proofcut-local-grind/r15-gemini/`.
Zip: `~/workspace/proofcut-r15-gemini.zip` (9 changed/new source files).

## What the bug was (Round 14 diagnosis)

The reel's hook was primed by the theme pack's first sample hook, so the LLM
paraphrased it instead of writing a fresh hook. `buildHookLine` returned
`pack.sampleHooks[0]`; run settings set `sceneCaption` and `primaryHookTemplate`
from it; the directive labelled the canned line "Sample line". Finance
`sampleHooks[0]` = "Here is why 90% of savers lose money to inflation without
knowing it." — which is why "Why 90% of savers lose to inflation" and
"Index Fund Realism" felt like the same example.

## Files changed

| File | Change |
| --- | --- |
| `src/lib/themeSystem.ts` | `sampleHooks` → `hookExemplars`, `sampleScriptLines` → `scriptStyleExemplars` (interface + 11 packs). Doc comments state they are LLM style exemplars only. |
| `src/lib/autoTheme.ts` | `buildHookLine` deleted, replaced by `buildHookAngleBrief` (returns `angle: <label> · topic: <topic>`, never a finished hook). `primaryHookTemplate` removed. `hookStyleExemplars: string[]` and `hookAngle: string` added; `sourceTopic` now required. `buildRunSettingsFromSuggestion` sets hookAngle/hookStyleExemplars/sourceTopic and passes `sceneCaption: undefined`. `applyManualThemeSelection(prev, themeId, custom?, topic?)` carries the topic forward and resets exemplars/angle from the new pack on switch; custom branch no longer uses the "Custom hook opening" placeholder. `formatAutoThemeDirectiveForPrompt` throws `TopicRequiredError` when sourceTopic is empty and returns a structured TOPIC / HOOK STYLE / HOOK ANGLE / STYLE EXEMPLARS directive with a never-reuse rule. `hasReelTopic` and `TopicRequiredError` added. `canStartGeneration` now also requires a topic. |
| `src/lib/hookGuard.ts` | NEW, complete. Exports: `DIRECTIVE_TOPIC_LABEL`, `DIRECTIVE_EXEMPLARS_LABEL`, `extractTopicFromDirective`, `stripTopicLineFromDirective`, `stripStyleExemplarsBlock`, `collectAllPackExemplars`, `measureSimilarity` (token-set Jaccard), `HOOK_SIMILARITY_THRESHOLD = 0.5`, `HOOK_MIN_SHARED_WORD_RUN = 6`, `longestCommonWordRun`, `isTooSimilar`, `HookFreshnessError` (with `reason` and `offendingExemplar`), `topicKeywords`, `assertHookIsFresh`, `runWithHookGuard` (one retry, then fail closed), `buildTopicPromptSection`. |
| `server/geminiPipeline.ts` | `generateFullReelRun` takes an optional first-class `topic?: string` (separate from `focusPrompt`); `reelTopic` is derived from `topic` or `extractTopicFromDirective(focusPrompt)`, with `hookExemplars` and `topicPromptSection` built after `safeFocus`. Stage 2 prompt: when a topic exists, the `<untrusted_creator_note>` "topic guidance only" block is replaced by a required TOPIC section (built with `buildTopicPromptSection`); hardcoded council literals replaced ("Indian 18-28 night scrollers" → `workspace.voiceProfile.audience`; "@dead_deeds quiet 11 PM friend voice" → the workspace handle/tone). Stage 2 call extracted into a local `runStage2Once` helper; the hook-freshness guard runs after the council pass check — a rejected hook triggers one Stage 2 retry with the rejected hook quoted as "do not repeat", and a second failure throws `PipelineStageError` (`HOOK_NOT_FRESH`, HTTP 502). The guard does not run when the council votes pass (nothing ships) or when there is no topic/hook. `stage2Multi` (provider/resilience) is threaded through `runStage2Once` so the later Stranger Critique notice and `stageResilience` still work. |
| `server.ts` | make-reel endpoint parses a `topic` string from the request body and forwards it to `generateFullReelRun`. |
| `src/components/StudioView.tsx` | Both make-reel POST bodies (`handleReworkFailedRun`, `handleGenerateWithConfirmedTheme`) send `topic: runSettings?.sourceTopic`; both handlers are guarded by `hasReelTopic`. Custom pack now uses `hookExemplars: []` / `scriptStyleExemplars: []`. Run Settings drawer gains a "Reel Topic" text input bound to `runSettings.sourceTopic` and a read-only "Hook direction (examples, not your hook)" block showing `hookAngle` and `hookStyleExemplars`. Generate button is disabled when there is no topic. |
| `src/components/AutoThemePanel.tsx` | Label changed from "Sample Hook:" to "Hook direction (not the hook):". |
| `src/lib/themeSystem.test.ts` | Renamed field assertions to `hookExemplars` / `scriptStyleExemplars`. |
| `src/lib/autoTheme.hook.test.ts` | NEW — the 4 regression tests from the Round 14 spec (see below). Uses `node:test` + `node:assert/strict` (project convention). |

## Verification (all run in `r15-gemini/`)

- `bun test` — **159 pass, 0 fail** across 27 files (baseline was 155; +4 new regression tests).
- `npx tsc --noEmit` — **clean** (no errors).
- `npx vite build` — **succeeds** (built in 5.60s; only the pre-existing >500 kB chunk-size warning).

Regression tests (`src/lib/autoTheme.hook.test.ts`, all 4 pass):
1. No sample leakage in the directive — all 11 themes × goals balanced/saves/reach_shares/followers × low-arousal on/off: `primaryHookTemplate` absent, topic present, no exemplar outside the STYLE EXEMPLARS block (via `stripStyleExemplarsBlock`), topic round-trips through `extractTopicFromDirective`.
2. New topic gives a new hook — `runWithHookGuard` with a deterministic fake: two topics give different hooks, each differs from every exemplar (`isTooSimilar` false, similarity < 0.5), each contains a topic keyword; topic appears exactly once as TOPIC; directives for two topics differ.
3. Guard rejects canned output — finance `hookExemplars[0]` verbatim throws `HookFreshnessError`; `runWithHookGuard` with a fake that always returns it throws after exactly two calls with `offendingExemplar` set; empty hook and no-topic-keyword cases also throw.
4. Manual path keeps the topic — topic set on manual finance pick, directive TOPIC is the topic (not "Finance Explainers"), topic carried forward on switch to fitness with exemplars/angle reset, `TopicRequiredError` when no topic, custom theme keeps the topic with empty exemplars.

## Acceptance criteria (Round 14 spec)

- `primaryHookTemplate` gone — **met** (no references remain in the working dir; test 1 asserts it).
- Directive contains the topic on every path — **met** (auto + manual + custom; `TopicRequiredError` otherwise).
- Manual path never falls back to the theme name — **met** (test 4).
- Hook contains a topic keyword — **met** for the guard (`assertHookIsFresh` enforces it; test 2/3 cover it).
- Two topics on the same theme give different hooks — **met** at the guard/directive level (test 2, deterministic fake).
- Guard fails closed — **met** (one retry, then `HOOK_NOT_FRESH` 502; test 3).
- No exemplar string in `ReelRun.hook` / captions / voiceover for all 11 themes + custom — **partially verified, not live-proven.** The directive no longer leaks an exemplar outside the STYLE EXEMPLARS block (test 1) and the hook is guard-checked at runtime, but no live generation run was performed in this task, so a live `ReelRun`'s hook/captions/voiceover were not observed. The next step is a live run (after the Round 15 code lands in the app) and checking the produced run's hook/captions/voiceover against the exemplar list.

## Deviations from the task brief (with reasons)

1. **Gemini API became unavailable mid-task; the remaining files were implemented directly from the spec.** `gemini-3-flash-preview` worked for themeSystem, the autoTheme diff, and hookGuard, then returned 503 (overloaded) repeatedly, including after a 180-second wait. `gemini-pro-latest` returned 429 (free-tier input-token quota exhausted, retry in ~18 hours) — not retried in a loop. `gemini-flash-latest`, `gemini-3.5-flash`, `gemini-3.8-flash`, and `gemini-flash-lite-latest` all returned 503. So `server/geminiPipeline.ts` (Stage 2 restructure), `src/components/StudioView.tsx`, and `src/lib/autoTheme.hook.test.ts` were written directly from the Round 14 spec + the re-creation brief's edit descriptions, and verified by running `bun test` / `tsc` / `vite build` (all pass). No Claude was used for any part of this.
2. **Test convention:** the brief's partial used `bun:test`; the new test file uses `node:test` + `node:assert/strict`, matching the project's existing test files.
3. **Spec wording:** the brief says the topic parameter goes on "makeReel"; the actual function is `generateFullReelRun` (at line 910) — the parameter was added there. `server.ts` forwards `topic` from the request body to it.
4. **Test 4 wording:** the hook angle is built as `angle: <label> · topic: <topic>` (label is goal-based, not pack-based), so after a theme switch the angle string still contains the carried-forward topic. The test asserts the angle does not reference the finance pack name ("Finance Explainers") and contains no finance exemplar, rather than asserting it contains no "finance" substring (the topic itself contains that word).
5. **Leftovers removed:** the `autoTheme.ts.orig` backup created during patch application was deleted; `dist/` build output and the `prompts/` working notes are not in the zip.

## Not done / not in scope

- No GitHub push/branch/PR and no Google AI Studio app change (per hard rules).
- No lower-priority items (music fallback, fixed caption styles, fixed four-scene shape, templated directive instructions, anti-repetition history).
- No live generation run to observe a real `ReelRun` (see acceptance criteria note above).
- The `prompts/` working notes and Gemini transcripts live under `r15-gemini/prompts/` for reference.
