# Batch 26 piece D — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. New files only:
`src/lib/batch26Options.ts`, `src/lib/batch26Options.test.ts`, this doc.
No existing file edited. Approval gate on; licence honesty; no invented
metrics (thresholds are disclosed planning defaults). Suite baseline
2503, dry 4.8, live best 6.2 — nothing here claims score movement.

Read first: batch23/24/25 new-options docs + IMPLEMENTATION tail, to
avoid rebuilds. Hunted outside parallel-owned areas (batch24*,
scriptAuditGate, batch25Wiring, ModesPanel, batch25Calendar, panel
fixtures, run records): `costCalculator`, `licenceRules`, `contrast`,
`assBuilder`, `approvalIntegrity`, `agencyClients` (already guarded —
CSV formula-injection and authorization expiry fail closed; no defect).

## Defects found (all probed with a throwaway script, not guessed)

Fail-open validation again, in older modules this time:

1. **costCalculator caps fail open on NaN — quota miscount, highest
   priority.** `checkCostLimits` with `estimatedNextStepUsd: NaN` and
   $999 already spent returns `{allowed: true}`; NaN spent and NaN
   limits also allow; a negative estimate (−$100) allows. Root cause:
   `Math.max(0, NaN)` is NaN and every `>` comparison is false.
   `calculateStageCost` with NaN tokens records `costUsd: NaN`, which
   poisons `sumCostBreakdown` to NaN totals; Infinity tokens record
   Infinity cost. `computeSpendTotals` with an unparseable `nowIso`
   returns $0 today/month (keys are string slices). `computeCapProgressPct`
   returns NaN; `formatUsd(NaN)` prints `$NaN`, `formatUsd(-5)` prints
   `$-5.000000`; `projectMonthlyCreatorCost` with a negative average
   yields a negative suggested floor price. One corrupt usage record
   silently disables every spend cap downstream.
2. **licenceRules prose restrictions leak.** Only NC/ND tokens and the
   spellings "non-commercial"/"no derivatives" are caught. All of
   these read `commercialAllowed: true`: `"CC-BY 4.0, no commercial
   use"`, `"CC-BY 4.0 - commercial use prohibited"`, `"CC-BY 4.0,
   personal use only"`, `"CC-BY 4.0 editorial use only"`, `"Pixabay
   License - editorial use only"`, `"CC BY 4.0, derivatives not
   allowed"`, `"Public Domain, commercial use prohibited"`, `"CC0 - do
   not use commercially"`. Real stock/donor labels carry exactly this
   prose; a permissive token plus restrictive prose is a contradiction
   that must block agency use, not clear it.
3. **assBuilder silent caption loss + silent substitution.**
   `wrapCaptionLines('hello world', NaN)` returns `""` — the caption
   vanishes with no error (Math.max(8, NaN) is NaN, chunk loop never
   runs). `hexToAssColor('red')` silently becomes white
   (`&H00FFFFFF&`); alpha `'ZZ'` passes through into invalid ASS
   (`&HZZFFFFFF&`). `formatAssTimestamp(NaN | Infinity | -5)` all emit
   `0:00:00.00` silently.
4. **contrast impossible ratios.** `parseCssRgbAlpha('rgb(999 999 999 /
   2)')` is accepted; `contrastRatio` against black returns 482.97
   (WCAG ratio is bounded 1–21). Alpha `"1.2.3"` parses to NaN and
   `compositeOver` returns NaN channels. Any audit consuming these
   without range checks can pass on impossible numbers.
5. **approvalIntegrity fingerprint collisions.** `stableStringify`
   maps NaN, Infinity, −Infinity and null to the identical token
   `{"a":null}`, and undefined to a missing key. A scene whose
   `durationSec` corrupts to NaN therefore keeps the fingerprint of
   `durationSec: null` — approval binding cannot see the corruption.
   (Circular input throws, which is at least loud.)

Fixes for 1–5 are built in the new file as strict wrappers/audits;
the owning modules should adopt the guards at source in a later batch
(especially costCalculator and licenceRules, where every caller
benefits). Nothing existing was edited here, per ownership.

## Built dry: `src/lib/batch26Options.ts` (+ tests, 18 pass)

Design rule carried from batch 25: invalid/NaN/unparseable input
blocks or reads unmeasured, never passes; nothing silently truncates
or substitutes; unknown cost is a lower bound, never an exact total.

1. **Strict cost ledger + cap preflight** — `auditCostLedger`,
   `strictCheckCostLimits`. Reconciles stage costs vs declared total,
   blocks corrupt (NaN/Infinity/negative) costs, flags unknown-rate
   $0 stages as "total is a lower bound" (genuinely free seats —
   `:free`, edge-tts — not flagged), future/unparseable timestamps
   named. Cap wrapper blocks any non-finite/negative spent, estimate
   or limit before delegating to `checkCostLimits`; explicit 0 keeps
   its existing "cap disabled" meaning. Driver: buyers on free keys
   with hard caps — a cap that fails open on one corrupt record is a
   billing incident. Quota/cost: none (pure). Licence: n/a. Approval:
   ledger verdict is an approval-surface input; nothing auto-spends.
2. **Licence-prose restriction audit** — `auditLicenceProse(label,
   mode)`. Detects no-commercial-use, personal/editorial-use-only,
   no-derivatives prose, no-resale, attribution-required beyond the
   NC/ND tokens licenceRules already catches. Permissive token +
   restrictive prose = contradiction, restrictive term wins: agency
   blocks, personal warns (attestation lane). Attribution-required
   warns only (satisfiable; CC-BY implies it). Driver: agency buyers
   shipping client reels — editorial/personal-use stock in a paid
   client reel is the takedown scenario. Quota/cost: none. Licence:
   surfaces records, never clears rights. Approval: block verdict
   must gate approval/export when wired.
3. **Caption render-integrity audit** — `strictWrapCaption`,
   `auditAssPrimitives`, `auditContrastInputs`. Wrap that proves
   every non-space character survives and blocks corrupt width
   instead of returning ""; bidi/zero-width controls block; ASS
   colour/alpha/timestamp inputs validated instead of silent white /
   invalid alpha / 0:00:00.00; contrast channels/alpha range-checked
   so impossible ratios cannot pass an audit. Driver: sound-off
   legibility is scored; a silently empty or white-on-white caption
   is a render defect discovered after posting. Quota/cost: none.
   Licence: n/a. Approval: block = do not render/approve.
4. **Strict approval fingerprint** — `auditFingerprintSafety`,
   `strictStableStringify`. Safety audit names paths holding values
   the legacy stringify collapses (NaN/Infinity/undefined/function/
   circular) before approval binds to them. Strict stringify
   distinguishes NaN/Infinity/−Infinity/−0/undefined/missing and
   throws on circular. Driver: approval integrity is the product's
   trust core. Quota/cost: none. Licence: n/a. Approval interaction:
   adopting the strict stringify changes every fingerprint — it is a
   migration (version the fingerprint kind, re-bind approvals), NOT a
   drop-in swap; the safety audit is safe to wire immediately.
5. **Self-duplicate catalogue audit** — `auditSelfDuplicate`. 5-word
   shingle Jaccard of a draft script vs the buyer's own prior reels
   (block ≥ 0.85, warn ≥ 0.60, disclosed planning defaults — not
   platform thresholds), identical hook warns alone, empty draft
   blocks, empty catalogue entries excluded with a finding rather
   than assumed distinct. Distinct from 24D recycle planning (age/
   licence of a deliberate repost) and reference copy-audit (external
   sources): this catches the accidental near-copy of your own reel.
   Driver: wasted post + spam read for returning viewers; also
   protects originality scoring from self-plagiarism. Quota/cost:
   none; buyer-supplied catalogue only, nothing fetched. Licence:
   n/a. Approval: block = materially re-edit or route through the
   recycle planner deliberately.

## Specced, not built

- **Fingerprint migration** — version `kind: 'reel_run_v2'` with
  `strictStableStringify`, dual-verify legacy approvals once, then
  re-bind. Needs run-record/store ownership (parallel-owned this
  batch) and a decision on legacy approvals that fail the safety
  audit. Zero quota; approval-gated by definition.
- **Cost-ledger buyer receipt** — per-reel receipt (stages, models,
  unknown-cost disclosure, cap headroom) from `auditCostLedger`
  output for agency invoicing. Specced because pricing/invoice copy
  is a product decision; the reconciliation it depends on is built.
  Zero quota. Must never present a lower-bound total as exact.

## Rejected (honest rebuilds)

- **Regulated-claims / disclaimer audit** (guaranteed returns, medical
  claims) — rejected for now: figure provenance (24C/25R) already
  blocks untraced numbers, and claim-risk wording without a cited
  policy source per niche would invent compliance norms. Revisit
  with a sourced rule set, not keyword vibes.
- **Another retention/hook scorer** — rejected: retention-cliff
  predictor (23D), hook tournament, script rubric already exist;
  binding ceilings are creator material and live data, not dry
  scorers. A sixth heuristic would inflate confidence, not quality.

## Verification

`bun test src/lib/batch26Options.test.ts` — 18 pass, 0 fail.
Strict `tsc` on the two new files (`--strict --types node`, matching
project settings) — clean. Defect probes were run against the real
modules before building; each test block pins one probed defect.
No live score claimed; wiring into generation/UI/approval is a later
batch. Recommended owner fixes at source: costCalculator NaN guards,
licenceRules prose terms, assBuilder wrap/colour/timestamp validation,
contrast range checks.
