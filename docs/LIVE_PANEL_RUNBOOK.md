# Live panel runbook (quota days)

Batch 18C, 14 Dec 2026. Operational companion to `LIVE_PANEL_SPEC`
in `src/lib/averagePanel.ts`. Local only; running the panel is a
separate, explicitly approved step. Judge and gates unchanged,
auto-publish OFF, human approval stays the gate, licence honesty
unchanged, n=1 per cell.

## Headline numbers

- **2 cells per quota day, 4 quota days** for the 8-cell panel.
- Clean cell: **about 7 Gemini provider calls** (human-take cell)
  to **about 8** (TTS cell). Estimate, from the pipeline code
  below; repair-heavy cells run higher.
- Shared free pool: **20 calls/day** (planning number, not a
  guarantee), of which **2 are reserve** for protected lanes only.
- Panel runs **before** the technique sweep (~10:12 IST) and ML
  distillation (~11:18 IST), or those jobs are deferred that day.

Why not the spec's 4 cells/day at 4 calls: that count covers only
generation + critique + STT + premise vision. The actual pipeline
also spends on stage-1 grounding, TTS (5 of 8 cells), eyes vision,
stock vision, and repair retries, and several of those are not
recorded in the quota ledger at all (see "Ledger vs provider").
Four cells a day would exhaust the vision lane (default cap 3/day)
on premise checks alone and starve critique/ears by cell three —
the exact failure shape of the B6–B10 live runs. Until
`LIVE_PANEL_SPEC` is revised, this runbook's rotation governs
operations; the spec's comparability and reporting rules still
apply in full.

## The panel cells

Fixed fixtures from `AVERAGE_PANEL_CELLS` (panel version
`average-panel-v1-2026-12-14`). Topic, format, niche, and voice
mode do not change between panel days or versions without a new
panel version.

| Day | Cell | Topic | Format | Niche | Voice |
|---|---|---|---|---|---|
| 1 | finance-verdict | Idle savings losing to inflation | verdict_5 rapid list (tight_words) | personal finance | human take |
| 1 | fitness-list | Squat form mistakes for beginners | mistake list, 5 points | fitness coaching | human take |
| 2 | food | Why home dosa batter fails in winter | single-tip explainer list | home cooking | TTS |
| 2 | tech-demo | Spreadsheet cleanup feature demo | screen demo, problem -> fix | saas / productivity tools | TTS |
| 3 | education | Compound interest explained with one example | concept explainer, worked example | education / exam prep | human take |
| 3 | comedy | Group chat planning a trip that never happens | relatable sketch, callback ending | comedy / relatable | TTS |
| 4 | business | Why discounting destroys a small cafe margin | verdict list for owners | small business / cafe owners | TTS |
| 4 | travel | Two days in Kasol on a small budget | itinerary list with costs | travel / budget trips | TTS |

Buyer detail per cell is the TEST-SUPPLIED fixture, labelled as
such in every run record; it is not a real buyer and must never
ship in a buyer reel. Decide the intake form before day 1 and
freeze it for all 8 cells: either the fixture detail as one
free-text string (binds a stake hook in 4/8 cells, batch 17) or
the structured per-field elicited answers composed by
`stakeIntake` (binds 8/8, batch 17/18). The elicited form is
recommended — it is what a buyer now actually gets — but it is a
changed input versus fixture-only runs and must be disclosed as
such, never pooled silently with them.

Creator material: 0 in every live run to date. If shot-list takes
are supplied, supply the same takes for every cell and record
creator share per cell; a cell that gains creator footage is a
changed input, disclosed, not a silent improvement.

## Exact calls per cell, by lane

Counts read from `server/geminiPipeline.ts`, `server/multiLlm.ts`,
`server/videoSourcing.ts`, `server/stockMedia.ts`,
`server/eyesAndEars.ts`, `server/sttEars.ts`,
`server/voiceChain.ts`, and `server/quotaBudget.ts` at batch 18.
"Chain call" means one `callMultiLlmChain` invocation; on failure
the chain can attempt further seats (2 Gemini keys x 2 models,
then non-Gemini providers if configured), so provider attempts
can exceed chain calls. Record attempts, not just successes.

| Stage | Gemini calls (clean cell) | Worst case in code | Ledger lane |
|---|---|---|---|
| Stage 1 grounding (search radar) | 1 (0 if same creator/day/niche cached) | +1 retry, per-minute 429 only, backoff <=10s | none recorded |
| Stage 2 script | 1 chain call | +1 JSON-shape retry; loop retries: rapid-list cadence 1, hook guard 1, originality/buyer-detail 1 (allocator-capped) | generation: 1 recorded after sourcing, +1 per granted repair |
| Stance floor repair (rapid list) | 0–1 | 2 (allocator cap) | generation |
| First-second stake repair | 0–1 | 1 (allocator cap) | generation |
| Premise vision verification | 1 | 2 (`PREMISE_VISION_MAX_CALLS`) | vision, spent before stock vision |
| Generic hook vision (scene 1) | 0–1 | 1, no 429 retry | vision |
| Stock vision relevance | 0–1 batched per scene with tag-passing candidates | 1 per such scene until vision cap denies | vision |
| TTS voiceover (TTS cells only) | 1 | +1 on second key after failure | none recorded |
| Eyes vision inspection | 1 chain call | chain attempts on failure | none recorded |
| STT ears | 1 | 2 attempts (`STT_MAX_ATTEMPTS`); 429 never retries | stt, reserved before every attempt |
| Stranger critique | 1 chain call | chain attempts on failure | critique: 1 recorded before eyes/ears |

Clean-cell estimate: grounding 1 + script 1 + premise 1 + stock
vision 1 + eyes 1 + ears 1 + critique 1 = **7** (human take);
TTS cells add TTS 1 = **8**. A cell needing stance + first-second
+ originality repairs adds up to 4 more. These are estimates for
planning; the run record's attempted chains are the evidence.

### Ledger vs provider (read this before trusting the ledger)

The quota ledger (`data/cache/quota_budget.json`, UTC day keys)
records: generation 1 per run plus granted repair spends,
critique 1 per run, vision spends in sourcing, STT attempt
reservations. It does **not** record stage-1 grounding, TTS, eyes
vision, chain fallback attempts, or the external sweep/ML jobs
(unless their runner records spend against the same file). So the
provider can return 429 while the ledger still shows room — this
happened to premise vision in B10. The ledger is a budgeting
tool, not a provider meter. Default caps: generation 7, critique
4, vision 3, stt 2, sweep_ml 2, reserve 2 (sum 18 + 2 = 20).
Protected lanes (generation, critique) may draw the reserve;
capped lanes (vision, stt, sweep_ml) never may.

Panel-day caps (env only, defaults unchanged), sized for 2 cells:

```
PROOFCUT_QUOTA_GENERATION_CAP=8
PROOFCUT_QUOTA_CRITIQUE_CAP=2
PROOFCUT_QUOTA_VISION_CAP=4
PROOFCUT_QUOTA_SETUP_CAP=1
PROOFCUT_PANEL_VERIFIED_FALLBACKS_ONLY=1
PROOFCUT_QUOTA_STT_CAP=3
PROOFCUT_QUOTA_SWEEP_ML_CAP=0
PROOFCUT_QUOTA_RESERVE=2
PROOFCUT_QUOTA_TOTAL_DAILY=20
```

Caps sum 18 + reserve 2 = 20. REVISED 16 Dec 2026 after finance
burned generation 4 (grounding 1 + script x2 + first-second 1)
and fitness failed reserve (remaining 2 < 3): planned cell burn
is generation 4, so generation 8 = 2 cells x 4, funded from
vision 7 -> 5 (premise 1 + stock/hook 1 per cell + 1 spare;
premise second candidate uses the spare, denied disclosed);
stt 3 = 2 clean ears + 1 retry. Cell 1 runs with
PROOFCUT_PANEL_NEXT_CELL_GENERATION_FLOOR=4 (cell 2: 0) so cell-1
extras deny disclosed instead of starving cell 2. Reserve check
is panelReserveCheck (server/panelQuota.ts): generation >=
4 x cells remaining today, critique >= cells, vision >= 2 x
cells, stt >= cells, reserve untouched unless critique funded.
Premise download bounded 16 Dec: <=720p, <=25MB watchdogged,
section-only needed seconds, 60s hard cap/clip, partial cleanup,
sourcing total <=120s (premise <=75s, per-scene YouTube <=45s),
fallback stock/proof/text disclosed. An invalid combination falls back to
the defaults whole, silently — so verify the effective caps from
the first run's quota snapshot disclosure before starting cell 2,
and record the env used. Past live runs reallocated the same way
(vision 8–9, sweep_ml 0); this is the established pattern, not a
new invention.

## Order of the day (reserve first)

Quota day is the UTC day; it rolls over at 05:30 IST. The sweep
(~10:12 IST) and ML distillation (~11:18 IST) draw the same
provider pool. Panel first, always:

1. **Preflight, before any provider call.** Confirm: same engine
   build for all 4 panel days (record batch/commit identity);
   dry panel and test suite green; ledger file shows a fresh UTC
   day with 0 spent (or account for every prior spend); panel-day
   env caps set; sweep/ML crons deferred for the day or confirmed
   not to run before the panel finishes — setting
   `sweep_ml` cap 0 does not stop an external runner, it only
   stops ledger accounting, so the deferral must be real.
   Do not run `probeGeminiConnection` or any connection test on a
   panel day: it makes real generateContent calls that no lane
   records.
2. **Reserve check before starting each cell.** Start a cell only
   if the remaining ledger can fund the whole cell: generation
   >=3, critique >=1, vision >=3, stt >=2, with the 2-call reserve
   still untouched for protected-lane overrun. Critique, ears,
   and premise vision are funded before generation starts, never
   hoped for afterwards. If the check fails, the cell waits for
   the next quota day; a half-funded cell that generates a script
   but cannot afford its critique or ears is a wasted cell.
3. **Run cell 1 end to end.** Inside the run the pipeline already
   orders premise vision before stock vision, and eyes/ears
   before critique. Do not start cell 2 in parallel; parallel
   cells race the same lanes and neither critique is protected.
4. **Record cell 1 evidence (below), then re-run the reserve
   check for cell 2.** Finance runs first on day 1: it is the
   only cell with a live baseline (B11/B12 6.2, n=1) to
   sanity-check the day.
5. **After both cells**, release the day: sweep/ML may use what
   remains, or stay deferred. Record final ledger snapshot.

If the engine changes between panel days, the panel is invalid
and restarts from day 1. Do not average across builds.

## 429 and 503 handling

What the code already does — do not improvise around it:

- `callGeminiStage` never retries 429 (or 400/403/404). Transient
  errors (503 class) retry once (`maxAttempts` 2) with 1–2s
  backoff, inside the stage deadline.
- The multi-LLM chain stops a provider group on 429, tries the
  next model/key seat, and marks dead seats in provider health so
  later runs skip them during the TTL. At most two attempt
  windows per chain call.
- STT ears: 429 means no retry on the second key or fallback
  model; spend already counted; ears unavailable, disclosed. Auth
  failures may retry on the second key, counted. Hard cap 2
  attempts, each reserved in the ledger before the call; denial
  means no call is made.
- Premise and hook vision: one attempt, no 429 retry. Denied or
  failed premise vision falls back to the designed hook card,
  disclosed, with no premise credit.
- Stock vision: quota counted before the call; denial or 429
  applies the unverified relevance floor to tag evidence,
  disclosed per scene.
- Grounding: one retry only for a clear per-minute 429 with
  retry-after <=10s; otherwise trends are skipped honestly.
- Repair allocator: stance (cap 2) before first-second (cap 1)
  before originality (cap 1), generation lane only, protected
  critique reserve never drawn for repairs. Denied repairs are
  disclosed and deterministic fallbacks run.

Operator rules on top:

- First 429 in a protected lane (script or critique): stop the
  panel day. The cell is incomplete and reruns as the same cell
  on the next quota day. Do not burn the reserve retrying it, do
  not switch keys manually to evade the limit, do not start the
  next cell hoping it fares better.
- 429 confined to a capped lane (vision/stt): the cell finishes
  disclosed (hook card / ears unavailable). It still counts as a
  completed cell only if critique produced all six sub-scores;
  record the blindness/deafness next to the score, as B6–B9 did.
  If ears or eyes were unavailable, say so in the headline, not a
  footnote.
- Repeated 503 across two chain calls: stop the day. Provider
  overload is not a measurement condition; scores gathered through
  it are not comparable.
- Any quota denial disclosure in the run record is evidence, not
  noise: copy it into the cell record verbatim.

## Evidence to record per cell

One record per cell, filled before the next cell starts:

- Cell id, panel version, date (IST and UTC), engine build/batch.
- Inputs: topic, format, niche, voice mode, buyer-detail form
  (fixture free-text or elicited fields) with the test-supplied
  label, creator share (e.g. 0/6), premise hook on/off.
- Ledger: snapshot before and after (per lane spent/cap, reserve
  drawn), env caps used, repair grants/skips per kind.
- Provider reality: attempted chain per stage (script, repairs,
  vision, TTS, eyes, ears, critique) with provider/model and
  attempt count; every 429/503 and denial disclosure.
- Scores: six sub-scores (hook, voice, originality, sound,
  sound-off, night), overall, verdict, approval status and block
  reason. Approval blocked is a result, not a failure to record.
- Evidence quality: eyes available or not, ears transcript lines
  heard or NOT HEARD, premise vision verified/rejected/denied,
  stock vision scored or floor-applied, licence-unknown share
  (premise/meme/stock), BGM present or failed, render QA
  (dimensions, LUFS) where rendered.
- Artefacts: run id, MP4/frames paths if rendered. Nothing
  publishes; panel reels are measurement artefacts.

## Computing the average

- Cell overall = mean of the six sub-scores, exactly as
  `critiqueRules.evaluateStrangerCritique` computes it. Use the
  recorded overall; do not recompute with different weights.
- Panel average = mean of the 8 cell overalls. Headline against
  the 8–9 target and the previous panel version.
- Worst quartile = mean of the worst 2 cell overalls, cells named.
- Core average = per cell, mean of the five dimensions excluding
  night; then mean across cells. Reported alongside the headline
  so night/sound-off strength cannot mask hook/originality.
- Per-dimension averages across the 8 cells, weakest first, with
  gap to 8 and cells under 5 named. The weakest dimension is the
  next batch's brief.
- Incomplete cells (timeout, protected-lane 429, missing
  critique) are **never scored zero** and never replaced by the
  dry proxy. The panel average is not reported until all 8 cells
  complete; a partial average may be shown only labelled partial
  with n stated (e.g. "partial, n=5/8").
- n=1 per cell: script variance confounds. Movement under ~0.5
  on a cell is noise until repeated; the panel average and worst
  quartile are the headline, not any single cell. The dry proxy
  (4.9 avg at batch 17) is not comparable to any live number and
  must never be averaged with one.

## Stop rules

Stop the panel day (remaining cells move to the next quota day)
when any of these holds:

1. Protected-lane 429 (script or critique) AFTER disclosed
   fallbacks are exhausted (first-script fallback, verified seats),
   or critique unavailable for any reason. REVISED 17 Dec: a retry
   chain failure with a usable first script no longer stops the
   cell/day — it falls back disclosed and lint/critique judge it.
   If finance still ends incomplete but reserve check funds
   fitness and the failure was lane/provider-specific, fitness MAY
   run labelled; finance reruns next quota day, never pooled.
2. Reserve check fails before a cell, or the reserve has been
   drawn and critique for the next cell is not yet funded.
3. Two chain calls in a row fail with 503/overload.
4. Ledger snapshot disagrees with the env caps set (fallback to
   defaults) or shows unexplained prior spend.
5. Sweep/ML ran first and ate into the pool: do not "make do"
   with a partial panel and call it an average.
6. Engine, fixture, intake form, voice mode, or provider/model
   would have to change mid-panel to continue. That is a new
   panel version; restart cleanly instead.

Never, on a panel day: weaken a gate to complete a cell, score an
incomplete cell, substitute the dry proxy, publish a panel reel,
upgrade licence-unknown material because it scored well, or spend
the reserve on repairs, sweep, or ML. Auto-publish OFF throughout.

## 16 Dec 2026 rerun — quota-first, post sourcing fix

15 Dec day-1 partial (finance-verdict 5.7, n=1/8) ran after
sweep/ML and with sourcing total failure. Root causes fixed
15 Dec (see IMPLEMENTATION_RAPID_LIST.md sourcing-fix entry):
operator-proxy fake-IP DNS (198.18/15) blocked every pinned
fetch; CDN asset-ID digit runs screened as phones; Pexels not
in auto pool; no ytsearch fallback; script retries ate repair
reserve. Proof: finance 5/5, fitness 3/5 valid stock downloads
(+1 HTTP 429, +1 no candidate), ytsearch 5 candidates/cell,
zero Gemini quota spent on proof.

Exact order Wed 16 Dec 2026:
1. 05:30 IST UTC quota rollover. Panel BEFORE technique sweep
   (~10:12 IST) and ML distillation (~11:18 IST); defer both
   until panel cells finish. sweep_ml cap 0 alone does not stop
   external runners — deferral must be real.
2. Preflight: same build all cells (record identity), suite/tsc
   green, ledger fresh UTC day, panel-day env caps (above),
   sourcing smoke WITHOUT Gemini spend: one Openverse +
   Wikimedia search and one ytsearch must return candidates
   (proxy_unpinned disclosure expected on this machine).
3. Reserve check per cell via panelReserveCheck (generation >=4/cell remaining, critique >=1,
   vision >=3, stt >=2, reserve untouched). Finance-verdict
   reruns first (changed sourcing = changed input vs 15 Dec,
   disclose; do not pool 15 Dec 5.7 into the new panel),
   then fitness-list. Sequential, never parallel.
4. Record per-cell evidence (above) incl. material shares
   (creator/premise/stock/text/proof), transport disclosures,
   repair grants. Stop rules unchanged.


## 17 Dec 2026 429 fix — rerun Fri 18 Dec quota-first

Finance died: grounding 429 (fresh ledger), script OK, cadence
retry denied Gemini by reserve floor 7 > remaining 6, fell to
OpenRouter 503 timeout + OpenAI no-balance 429. Fixes local:
grounding isolated on setup lane (cap 1/day, vision 5->4 funds it;
PROOFCUT_SKIP_GROUNDING=1 skips disclosed), retry reserve holds
1/repair (floor 6, fits), logical Stage-2 counting, failed retry
falls back to first usable script disclosed, panel-day
OpenRouter/OpenAI only if live-verified (recent success or
PROOFCUT_VERIFIED_FALLBACKS after real preflight) else skipped
disclosed, no-balance 429 benches account 30m, OpenRouter attempt
cap 15s. Dry 429-chain simulation tests:
server/panel429Resilience.test.ts. Rerun Fri 18 Dec ~06:30 IST
quota-first, panel before sweep/ML, caps gen8/crit2/vision4/stt3/
setup1, floor 4 finance / 0 fitness, reserve check per cell.
Engine change restarts panel day 1 cleanly; 15 Dec 5.7 not pooled.

## 18 Dec defects fix — rerun Sat 19 Dec quota-first
Engine changed: restart panel day 1, do not pool 18 Dec 4.7/3.5.
Caps gen8/crit2/vision6/stt3/setup0/reserve1 (19+1=20); grounding
skipped disclosed both cells. Floors cell1 gen4+vision3, cell2 0/0.
Vision 3/cell = premise+stock+eyes; eyes flash-lite first.
Preflight: sourcing smoke scripts/sourcing-smoke.ts (Openverse 429
anonymous throttling expected; Wikimedia fallback must return),
sound-off caption check in generationRepairs, stock asset-id +
licence verbatim in scenes before render. Panel before sweep/ML.

## 19 Dec STT/voice/hook fix — rerun Sun 20 Dec quota-first
Engine changed: restart panel day 1, do not pool 19 Dec 5.0/4.8.
STT: flash-lite primary, <=12s chunks, 18s/15s per-chunk deadlines
inside 45s lane, partial ears disclosed; >12s clip = 2 stt spends,
so finance(2)+fitness(1)=stt cap 3 exactly — any retry denial =
partial ears disclosed, never fabricated. No local whisper on box;
optional localFallback seam only if caller wires a vetted binary.
Voice: pace band 115-175 wpm, prosody lint, measured TTS pace and
human-take quality/caption windows disclosed (planned vs measured
labelled). Hook: generic list hooks eliminated in tournament and
agency-blocked unless stance/mechanism/buyer-traced figure in title;
scene-1 text card while sourced material exists later blocks agency.
Caps gen8/crit2/vision6/stt3/setup0/reserve1, floors gen4+vision3
cell1, 0/0 cell2, grounding skipped disclosed, panel before sweep.

## 20 Dec defects fix — rerun Mon 21 Dec quota-first
Engine+fixture changed: restart day 1, do not pool 20 Dec 4.8/2.8.
Caps gen8/crit2/vision4/stt3/tts2/setup0/reserve1 (19+1=20);
grounding skipped disclosed, premise lane OFF panel (0/10,
licence unknown; vision funds stock+eyes 2/cell, floor 2/0).
Voice: disclosed TTS fixture BOTH cells bound by script hash
(no exact-script human take; shared take blocks fail-closed);
creator material 0/8 ceiling disclosed, voice scores are TTS scores.
Hook: generic numbered-list blocked even with stance/figure/
mechanism alone. Captions: truncation blocks approval, render
cue planner CPS<=20/2-line. Stamp: canonical rpf- verified or
approval/export blocked. Harness ~/workspace/proofcut-panel-2026-12-21/
run_panel.py, panel before sweep, floors gen4+vision2 cell1, 0/0 cell2.

## 21 Dec defects fix — rerun Tue 22 Dec quota-first
Engine changed: restart day 1, do not pool 21 Dec 4.3/3.3 mean3.8.
Hook: generation/injection/tournament/lint consistent; generic
numbered-list never emitted (replaced non-generic or disclosed
placeholder), prompts state gate rule. Caption figures: word/digit/
scale normalised, mismatch vs script blocks agency approval.
Sourcing smoke: concrete-noun ladder first, API-error zero named,
spacing+backoff retry live only; smoke must return >0 or disclosed
throttle reason before cells. Voice: disclosed-TTS ceiling labelled
never human; per-scene human-take intake ready (script-hash bound,
caption windows consumed by render); originality stance+mechanism
required in script body. Creator material 0/8 ceiling unchanged.
Caps gen8/crit2/vision4/stt3/tts2/setup0/reserve1, floors gen4+
vision2 cell1, 0/0 cell2, grounding skipped disclosed, panel
before sweep. Dry panel recalibrated 4.6 (caption figure false
positives removed; hook2.3/originality1.5 still weakest).
