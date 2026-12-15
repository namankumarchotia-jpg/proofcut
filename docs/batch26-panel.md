# Batch 26E — panel fixtures incorporate script/modes/wiring signals (dry proxy v4)

Local only. No push/PR/merge/publish. Judge/gates unchanged — this
batch only makes the dry panel READ machinery batches 21–25 built.
Fixtures claim no live measurement; authored vs sampled distinction
preserved; sampled cells score through the same v4 machinery and are
never blended with authored.

## What changed

`DRY_SCORING_VERSION` is now `dry-proxy-v4-2026-12-14-batch26`.
v3 (`dry-proxy-v3-2026-12-14-batch20`) and v2 stay scored
side-by-side per cell (`v3Dimensions/v3Overall`, `v2Dimensions/
v2Overall`), following the batch 14/16/20 recalibration pattern.
`scoreDryFromAudits` is v4; `scoreDryFromAuditsV3` is the frozen
batch-20 formula.

Signals wired in `collectDryAuditInputs` (all deterministic, keyless):

| Signal | Source | Priced where | Delta rule |
|---|---|---|---|
| Script-gate payoff verdict | `auditScriptGate` recomputed over fixture scenes (agency) | hook | unpaid −0.30, partial −0.15, paid 0, absent −0.25 |
| Script-visual coherence, visual-flagged share | same gate, decomposed by cause | originality | −0.6 × share, absent −0.30 |
| Figure provenance untraced/weak | same gate (B24c checker) | originality | −(min(0.6, 0.3·untraced) + min(0.2, 0.1·weak)), absent −0.30 |
| Caption-grammar selection confidence | `selectCaptionGrammarWithProvenance` | soundOff | default_fallback −0.20, explicit 0, absent −0.20 (blocking share already priced in v3) |
| Audio-hook audit presence | `approvalAudits({hook})` (B25 wiring) | sound | pass 0, warn −0.15, fail −0.40, unmeasured/absent −0.20 |
| First-frame hook-text read | same approval read | hook | pass 0, warn −0.15, fail −0.40, unmeasured/absent −0.20 |
| Niche stake resolution | `panelNicheStakeRead` (new, nicheGenerality) | hook | unresolved/absent −0.20, resolved 0 |
| Script dry rubric | same gate | voice | disclosed delta 0 |
| Approval-audit completeness | 6 reads counted | originality | disclosed delta 0 |
| Mode availability (reference/template/clipfinder) | fixture/run-record presence | originality | disclosed delta 0 |

Disclosed-zero rationale (priced once, B26-3): rubric overlaps
stance/hook terms; completeness components are priced individually;
modes are production routes, not per-reel quality — an authored
fixture (or a sampled run with no mode-origin field) has no
copy-audit/template-licence/clip read to price, and absence is not
penalised as if reference-copy risk existed. Coherence caption-gate
flags are already priced via the v3 grammar gate and invented-figure
flags via figure provenance, so only the visual-flagged share is
priced in v4. Niche stake reachability is already priced via v3
intake binding; only unresolved niche (grammar would be borrowed)
fails closed.

Structural point count for figure provenance: fixture/run
declaration wins (sampled fixtures carry `run.rapidList.config.
pointCount` via the sampler); otherwise an explicit count in the
format string only (`verdict_5`, "5 points"), disclosed. Never
inferred from scene count.

Sampler (`panelFixtureSampler`): carries `scriptAuditRecorded`,
`scriptAuditBlockedCount`, `declaredPointCount`; missing-signal
provenance now names absent scriptAudit record and absent mode
origin. Persisted scriptAudit summary is never trusted — scoring
recomputes the gate from scenes, as at approval.

## Movement v3 -> v4 (same fixtures, recalibration)

Headline: avg **4.8 -> 4.6**, core ex-night **4.1 -> 3.9**, worst
quartile **4.3 -> 4.2** (comedy, tech-demo). Finance **5.4 -> 5.2**,
still ≤ live anchor 6.2 and at/below every live dimension
(hook 2.7≤3, voice 6.2≤7, originality 2.2≤4, sound 5.0≤6,
soundOff 6.4≤8, night 8.7≤9; n=1).

Per-dimension averages: hook 2.5->2.3, voice 4.4->4.4,
originality 1.9->1.5, sound 5.6->5.4, soundOff 6.1->6.1,
night 8.0->8.0.

Per cell (hook/voice/orig/sound/s-off/night, overall):

| cell | v3 dims | v4 dims | overall |
|---|---|---|---|
| finance-verdict | 2.8/6.2/2.9/5.2/6.4/8.7 | 2.7/6.2/2.2/5.0/6.4/8.7 | 5.4->5.2 |
| fitness-list | 2.6/5.5/1.2/6.8/4.2/8.3 | 2.3/5.5/1.0/6.6/4.2/8.3 | 4.8->4.7 |
| food | 2.4/3.9/1.9/6.8/7.5/7.8 | 2.1/3.9/1.6/6.6/7.5/7.8 | 5.1->4.9 |
| tech-demo | 3.2/3.5/1.8/4.0/5.6/8.3 | 3.1/3.5/1.6/3.8/5.6/8.3 | 4.4->4.3 |
| education | 1.9/5.5/1.2/4.0/7.5/7.8 | 1.6/5.5/1.0/3.8/7.5/7.8 | 4.7->4.5 |
| comedy | 1.9/3.5/1.8/6.8/2.4/8.3 | 1.9/3.5/1.4/6.6/2.4/8.3 | 4.1->4.0 |
| business | 2.7/3.3/1.8/4.4/8.8/7.8 | 2.6/3.3/1.0/4.2/8.8/7.8 | 4.8->4.6 |
| travel | 2.2/3.5/2.4/6.8/6.4/7.3 | 2.2/3.5/1.9/6.6/6.4/7.3 | 4.8->4.7 |

Drivers observed on fixtures: script gate agency-BLOCKS 8/8 cells;
payoff unpaid fitness/food/education, partial finance/tech/business,
paid comedy/travel. Figure provenance block finance/fitness/comedy/
business (finance: ambiguous "₹1,600," grouping in caption; fitness:
hook promises 3 against declared 5 points; comedy: spelled year
"twenty twenty three" vs detail 2023; business: "eleven five"
shorthand vs 11,500), warn travel (2 weak), pass food/tech/education.
Coherence visual-flagged 17–67% of beats. Audio-hook and first-frame
frame evidence unmeasured 8/8 (no rendered mix/frame in a fixture;
hook-text read passes 8/8). Approval completeness 4/6 reads measured
8/8. Grammar selection explicit 8/8 (no default fallback — the −0.20
only bites unknown-niche sampled cells). Niche resolved 8/8; stake
present finance/tech/business, missing slots in the other five
(disclosed; intake already prices reachability). Originality hits
the 1.0 clamp floor in fitness/education/business — compression
disclosed, movement there understates the penalty stack.

## Penalty-only proof

By construction `scoreDryFromAudits` starts from frozen v3
dimensions and applies only adjustments with delta ≤ 0 (clamp floor
1.0 can only compress, never raise). Test-asserted in
`src/lib/batch26e.test.ts`: v4 ≤ v3 and v4 ≤ v2 on every dimension
of every cell; every v4 adjustment delta ≤ 0; all-green B21–B25
signals reproduce v3 exactly (passing earns no bonus); absent v4
signals score strictly below measured ones with fail-closed
evidence text. Anchors in code: `CALIBRATION_ANCHORS_B26`.

## Recalibration disclosure text (for IMPLEMENTATION_RAPID_LIST.md)

> ### Panel proxy v4 (averagePanel, panelFixtureSampler, sampledPanelScoring, nicheGenerality)
> Fixtures now read B21-B25 machinery: script audit gate recomputed
> over fixture scenes (payoff verdict -> hook, coherence
> visual-flagged share -> originality, dry rubric disclosed delta
> 0), figure provenance (untraced/weak -> originality; structural
> point count only where fixture/run/format declares it, never
> inferred), caption-grammar selection confidence (default-fallback
> -> soundOff; blocking share already priced v3), audio-hook /
> first-frame audit presence (no rendered evidence in fixtures =
> unmeasured fail-closed small; hook-text read priced), approval-
> audit completeness 4/6 and mode availability (reference/template/
> clipfinder, no mode entry on fixtures/run records) disclosed
> delta 0 — components priced once, modes are production routes
> not per-reel quality. Niche stake read wired; unresolved niche
> fails closed, resolved disclosed (intake already prices stake
> reachability). Every v4 adjustment penalty-or-zero — v4 <= v3
> every dimension by construction, passing earns no bonus; absent
> signals fail closed. Honest movement DOWN: avg 4.8 -> 4.6, core
> 4.1 -> 3.9, worst quartile 4.3 -> 4.2 (recalibration, not reel
> change). Drivers: script gate blocks 8/8, payoff unpaid/partial
> 6/8, figure provenance block 4/8 + warn 1/8, coherence
> visual-flagged 17-67%, audio/frame evidence unmeasured 8/8.
> Finance v4 5.2 <= live anchor 6.2, every dimension at/below live
> counterpart (n=1). Sampled fixtures score through v4 with
> declared point count + scriptAudit presence carried as
> provenance (summary never trusted, gate recomputed); authored vs
> sampled still reported separately, never blended.

## Remaining gaps (honest)

- Audio-hook/first-frame frame evidence cannot exist in authored
  fixtures; sampled runs persist none either. The −0.20 unmeasured
  sound penalty is uniform until rendered-mix/frame evidence is
  persisted on run records and sampled.
- Mode availability stays disclosed-zero until run records carry a
  mode-origin field (and copy-audit/template-licence reads) to price.
- Originality floor compression (3 cells at 1.0) hides penalty-stack
  differences; a cleaner v5 would price each defect once from a
  single audit (batch-20 problem hunt #8, still open).
- Live panel still never run; all calibration rests on the n=1
  finance anchor. Dry movement <0.3/cell is noise, as live.
