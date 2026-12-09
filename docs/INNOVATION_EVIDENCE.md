# Innovative method: edit-grammar optimiser — evidence, honestly

Method: learned pacing/style rules as constraints; search/allocate scene
durations against hook + beat + pacing-band constraints (edit-plan DSL),
instead of equal-split or purely generated timing.

Measured (deterministic, in-repo tests):
- Constraint satisfaction vs equal-split baseline: hook 10/47 -> 47/47,
  beat distance 0.190s -> 0.082s, pacing MSE cost 0.062 -> 2.876
  (tradeoff: satisfying hook/beat costs pacing-band fit; reported, not hidden).
- Leave-one-out over 47 measured profiles: niche-median pacing MAE 4.137s
  (n=31), global median 3.760s (n=47), optimiser mean duration 3.705s (n=47).
  Same-niche peers predict WORSE than the global median at current n.

Verdict: the optimiser is a constraint allocator, not a predictor. It beats
baseline on constraint satisfaction, does not yet prove predictive pacing.
Do not market learned pacing as predictive until the 42 queued profiles land
(9/10/11 Dec batches) and LOO is re-measured. Status: documented experiment
wired into generation edit-plan nodes; no retention-outcome claim.
