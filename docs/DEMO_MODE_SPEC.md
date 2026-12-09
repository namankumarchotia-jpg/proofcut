# Honest demo mode — spec (prepared 9 Dec 2026, not yet implemented)

Audit finding: ProofCut has **no demo mode** today. A first-run user with no
provider keys cannot see a finished reel, an approval decision, or a
blocked draft without generating one. This spec is the prepare-only design;
implementation touches the Studio UI (outside Worker 7's file ownership)
and needs coordinator scheduling.

## Rules (non-negotiable)

1. Every demo artefact is labelled **"Recorded sample — not generated
   live"** wherever it appears: list, preview, approval screen, export
   sheet. No sample may look like a fresh generation.
2. Samples are real past outputs with their real measured numbers (cost,
   duration, critique score, lint result), or clearly synthetic fixtures
   labelled synthetic. Never invent metrics for a sample.
3. Include at least one **blocked** sample (e.g. the first generated reel,
   "Index Funds: The Slow Engine", 17.7s, critique 5.2/10, lint failed on
   Scene 4 timing, blocked from approval) so the approval gate is demoed
   honestly, not just the happy path.
4. Demo mode never publishes, never calls a provider, never consumes
   quota, and never writes into the creator's real drafts/approvals.
   Approving a demo sample is either disabled or clearly marked as a
   no-op rehearsal.
5. Auto-publish stays off; human approval stays required — demo mode must
   reinforce, not bypass, that flow.
6. Learned-style claims in demo copy cite source + sample size exactly as
   the Knowledge Book does (e.g. "travel pacing, n=3, one creator"), and
   long-form sources stay labelled long-form.

## Minimum sample set

| Sample | Shows | Label |
| --- | --- | --- |
| Approved-ready reel | Preview, captions, credit line, export sheet | Recorded sample + date |
| Blocked reel (critique/lint fail) | Why approval is refused, what to fix | Recorded sample + date |
| Learned style card | Distilled profile with n and source | Gemini-measured, licence unknown |

## Acceptance checks for whoever implements it

- Fresh profile, no keys: demo reachable in <=2 clicks, zero network
  generation calls.
- Every sample surface carries the recorded-sample label (test-asserted).
- Demo actions create no real draft, approval, or publish record
  (test-asserted).
- Blocked sample cannot be approved even in demo.
