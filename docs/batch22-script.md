# Batch 22D — Script writing + script→video (local only, dry)

Worker D. New files only: `src/lib/scriptCraft.ts`,
`src/lib/scriptToVideo.ts`, `src/lib/batch22d.test.ts`, this doc.
No existing file edited, no UI, no `captionGrammar` edit (import
only), no `averagePanel` touch, no push/merge/publish. Approval gate
on every output, auto-publish OFF, licence honesty throughout, dry
only (0 provider calls; quota design exported as data).

Context: dry panel v3 4.8 (hook ~2.5, originality ~2 binding), live
best 6.2, target 8–9 average. Existing machinery audited pieces
after generation (hook tournament, brain joins, stance detector,
originality lint). This lane owns the whole script as writing, then
its translation into scenes, extending those modules rather than
duplicating them.

## 1. Script writing (`scriptCraft.ts`)

- **Hook formulas per niche** (`HOOK_FORMULAS`, `planHookFormulas`):
  specific stake, curiosity gap, contrarian, number-led, each with
  per-niche notes for all 8 niches and a named failure mode.
  Specific-stake/number-led reuse `generateStakeHookCandidates`
  (same figure discipline: verbatim, placeholders stripped, ambiguous
  grouping never binds, generator's fitness count-of-total and
  business figure-pair exceptions honoured with disclosure).
  Curiosity/contrarian frame buyer anchors/clause only — framing
  words, no new figure or outcome; contrarian is withheld unless
  `detectStanceVerdict` reads it as a verdict. Without binding
  detail every formula returns `needs_buyer_input` with the exact
  ask; number-led without a buyer-chosen count is `unavailable`
  (a count is a format commitment, not a hook trick).
- **Five-line core** (`auditFiveLineCore`, `deriveFiveLineCore`):
  extends `fiveLineStoryCoreAudit` — conflict must carry an
  obstacle/verdict, change must differ from situation (token overlap
  > 0.8 fails), result must not repeat the hook.
- **Causality chain** (`auditCausalityChain`): per-join
  contrast/consequence/because vs sequence/unmarked, extending
  `classifyBeatJoin` with mid-line because/therefore detection.
  List/ranking structures exempt, mirroring `causalityChainAudit`.
- **Retention beats** (`planRetentionBeats`, `auditRetentionBeats`):
  planner puts open loop / pattern interrupt / re-hook on a ~4s grid
  with payoff in the final third; audit measures the longest
  uncovered stretch (device-beat end → next device start), flags
  gaps > 5.5s, declared-but-unwritten devices, and early payoff.
  Timing is supplied or word-share estimated and labelled.
- **Payoff delivery** (`auditPayoffDelivery`): hook figures must
  reappear at the payoff beat (digit on screen or spelled in voice,
  via `captionNumbers`); a numbered-promise count is form and is not
  demanded as payment; anchors must land; CTA-before-payoff and
  question-answered-with-question flagged. Verdict paid/partial/unpaid.
- **Voice anti-generic** (`auditVoice`): per-line stance verdict,
  concrete anchors, stock phrases (existing `lintOriginality`,
  reused not re-scored), hedge density, keyword stuffing, and
  generic-voice signals ("many people", "it is important to",
  "can help improve", "let's dive", …).
- **Spoken-line craft** (`auditSpokenLine`, `repairSpokenLine`,
  `breathMarkLine`): short sentences (>14 words warn, >18 fail), no
  digits/symbols in voiceover, breath marks at clause boundaries,
  TTS-hostile abbreviations/hashtags/URLs/ALL-CAPS/long words.
  Repair spells figures, expands abbreviations, strips tags, splits
  over-long sentences — words spelled/expanded/dropped/re-punctuated,
  never substituted with new claims; every change itemised.
- **Dry rubric + bounded repair** (`scoreScriptDry`,
  `repairScriptDry`): hook 3 / retention 2.5 / payoff 2.5 / voice 2.
  Penalty-shaped: components lose points for audited defects; no
  buyer stake caps hook at 1.2; unpaid payoff caps total at 5;
  total capped at 9 (writing alone cannot certify a 9+ reel).
  Repair loop is bounded (maxRounds clamped 1–5), deterministic,
  keeps the best draft, reverts a round that lowers the rubric, and
  returns remaining issues instead of papering over them. Repairs:
  spoken craft, greeting/delay strip, hook stake binding (original
  quoted for restore), sequence→but/so only when the line already
  carries the obstacle/consequence signal, payoff proof caption
  (buyer figure verbatim), CTA reorder after payoff.
- `scriptWritingPromptBlock()` + `SCRIPT_CRAFT_QUOTA_DESIGN`:
  1 generation call carries the block + formula plan; dry repair
  first (0 calls); only remaining issues go to at most 1 provider
  repair call on the existing repair lane, denial disclosed.

## 2. Script→video (`scriptToVideo.ts`)

- **Scene per beat** (`planScriptToVideo`): one visual job per beat
  (hook shows stake, conflict shows obstacle, change shows the
  action, payoff shows proof/result, CTA shows next step), shot
  instruction, source ladder (creator > premise > proof > stock >
  honest text, per role). A shot spec is never claimed footage;
  licence note on every scene.
- **Visual verb matching** (`extractVisualVerb`, `matchVisualVerb`):
  21-verb lexicon mapping spoken verb → shown action + synonyms
  (kept→hands holding/closing, paid→card/cash/receipt, lost→level
  dropping, waited→queue/clock, …). A talking head does not show it.
- **Caption grammar per beat**: `selectCaptionGrammarWithProvenance`
  (import only), supplied caption audited by `auditCaptionGate`;
  a hook caption repeating the title (noun label under speech
  grammars) or any blocking supplied caption is replaced in the plan
  by a speech-derived caption, with the supplied block disclosed in
  warnings — the supplied caption does not ship silently.
- **Cut-on-word timing** (`planCutOnWordTiming`): sanitized
  TTS/STT word marks (`sanitizeEarsWordMarks`) aligned sequentially
  to script tokens; measured only at ≥50% alignment, cut lands on
  the first spoken word of the next beat; otherwise word-share
  estimates labelled estimated, per beat.
- **B-roll relevance** (`assessBrollRelevance`): concrete-noun
  coverage via the shared `matchNouns` (lint L2's matcher; verbs
  excluded from the denominator, judged separately) + verb match.
  Floor 0.34; licence unknown is its own verdict — relevant but not
  clearable, never upgraded.
- **Proof placement** (`placeProofDetail`): buyer figures verbatim
  (`parseBuyerFigures`) on the payoff/proof beat; detail without a
  figure shown verbatim; no detail = honest needs-buyer-input
  placeholder, no figure.
- **Sound design** (`planSoundDesignBeats`): whoosh only on pattern
  interrupts, riser under conflict/escalation, 0.4s silence before
  payoff, sting on payoff, bed ducked under voice. Every beat
  `plan_only_licence_required` until licensed audio attaches.
- **Coherence gate** (`auditScriptVisualCoherence`): every line
  shown (verb/noun/B-roll match), proved (proof on beat), or honest
  text (declared/applied text card) — else flagged and blocking.
  Invented on-screen figures block outright; a merely *planned*
  placeholder does not auto-cover a line. Passing is not approval.

## 3. Before/after dry fixtures (real rubric output)

Rubric scores below are the dry writing rubric only — not the judge,
not the dry panel, not a retention prediction. The rubric saturates
at its 9 cap on crafted fixtures (see Gaps); its proven use here is
separating generic from stake-bound writing and itemising defects.

### Finance — buyer detail: "I kept 40,000 rupees idle in my savings account for eight months while my rent rose."

Hook formulas bound 4/4: specific stake `40,000 in savings account`;
curiosity `Why 40,000 rupees in savings account?`; contrarian
`Not safe: 40,000 rupees` (stance read: enemy_myth, claim_verb);
number-led `3 reasons 40,000 idle`. Without the detail: 0/4 bound,
all needs-input/unavailable, nothing invented.

Before (generic, no buyer detail in script):

> Hook title "5 reasons your savings lose value" / "Hey guys, in this
> video we will talk about savings and money." → "Many people keep
> money in a bank account and it is important to understand inflation
> in today's world." → "And then prices go up and then…" → "And then
> you should maybe consider various options that can help improve
> your returns." → payoff "So follow for more finance tips and let's
> dive into the next topic."

Dry rubric **4.3** (hook 1.2/3 capped — no binding stake; retention
1.5/2.5, longest uncovered gap 17.78s, sequence-dominant joins;
payoff 0.3/2.5 **unpaid**; voice 1.3/2, five generic-voice signals).
Script-visual coherence: **0/6 lines covered, all flagged**.

After (same detail, stake-bound, but/because joins, device grid):

> "Forty thousand rupees sat idle in my savings account." → "I kept
> it there for eight months. Safe, I thought." → "But rent rose
> every quarter. The balance never moved." → "So why did safe money
> shrink? Prices did the cutting." → "That means idle cash had to
> move. I moved it where it earns." → payoff "Now the forty
> thousand works. It stopped waiting." (caption `40,000 works,
> stopped waiting`, proof detail verbatim) → CTA "Check your idle
> balance tonight."

Dry rubric **9.0 capped** (hook 2.6/3 — four-mistake irrelevance
still deducted, no audience signal; retention 2.5/2.5, gap 3.71s,
causal joins; payoff 2.5/2.5 **paid**, figure 40000 matched; voice
2/2). Coherence: **shown ×5, proved ×1, honest_text ×1 — gate
passes** (approval still required). Scene plan captions are
talking_head_finance; hook caption derived from speech
("Forty thousand rupees sat idle") because the supplied caption
repeated the title. Sound plan: duck@0s, whoosh+riser@7.04s,
riser@10.37s, silence@18.49s, sting@18.89s (estimated timing).

Deterministic repair of the before script *with* the detail
supplied: rubric 4.9 → 7.9 in 1 round, changes
`hook_stake_binding` + `payoff_proof_caption` (both disclosed,
original hook quoted). Remaining issues honestly returned:
retention gap, sequence-dominant joins, generic voice, two long
sentences — those need buyer/human/provider rewrite, not cosmetics.

### Fitness — buyer detail: "I filmed 30 beginner squats and 22 had knees caving in week one."

Count-of-total stake binds via the generator exception: specific
stake `22 of 30 squats`, curiosity `Why 22 of 30 squats?`,
contrarian `Not safe: 22 of 30 squats`; number-led unavailable (no
buyer-chosen count). After-script (hook → conflict → re-hook →
because-change → payoff `22 of 30 hold the line` with proof detail
verbatim) pays its promise; rubric hook is not capped (the rubric
honours the generator binding). Pinned in tests.

## 4. Dry panel implications (honest)

`averagePanel` was **not touched** and no panel movement is claimed:
panel fixtures do not read this machinery, so expected dry panel
movement is zero until the coordinator integrates. Suggested
integration, penalty-only like v3: feed `scoreScriptDry` deductions
and `auditScriptVisualCoherence` flags as penalty-or-zero
adjustments on hook/originality/sound-off dimensions; passing earns
no bonus. Do not feed the rubric total as a dimension score — it
saturates at cap on crafted fixtures and is uncalibrated (n=1
priors). Live proof still needs quota days + creator material
(originality ceiling unchanged by writing machinery).

## 5. Gaps / coordinator wiring owed

1. Not wired into generation/UI/approval queue: coordinator to call
   `planHookFormulas` + prompt block pre-generation, `repairScriptDry`
   post-generation (dry first), `planScriptToVideo` +
   coherence gate pre-approval. Quota design exported as data.
2. Rubric calibration: saturates on crafted fixtures; calibrate
   against panel fixtures penalty-only, never by gaming fixtures.
3. Retention device detection is textual (declared/question/contrast/
   re-hook phrasing); visual-only interrupts need render evidence.
4. Visual verb lexicon is 21 verbs; novel niche verbs fall back to
   noun/proof/honest-text judgement, disclosed per line.
5. Curiosity/contrarian framing is proposed stance — buyer must
   confirm it is theirs before approval (stated in evidence).
6. Sound beats are plan-only; SFX rendering/licensing is the sound
   lane's existing gap, not solved here.

## Verification

- `bun test src/lib/batch22d.test.ts`: 55 pass / 0 fail.
- `tsc --noEmit`: clean at time of writing (coordinator re-runs full
  suite; other batch-22 workers are editing in parallel).
