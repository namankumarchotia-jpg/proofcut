// Batch 42 — wire the four batch42 quality options into the
// quality-plan surface, dry and advisory only (batch41 pattern:
// planBatch42QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because ledger/token/repair/board facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planLedgerPageTurnProof,
  planMenuBoardPointAndRead,
  planQueueTokenNumberCall,
  planRepairBenchBeforeAfterHands,
  type StrictResult,
} from './batch42Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch42SectionId =
  | 'ledger_page_turn_proof'
  | 'queue_token_number_call'
  | 'repair_bench_before_after_hands'
  | 'menu_board_point_and_read';

export interface Batch42QualitySection {
  id: Batch42SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch42QualityPlan {
  sections: Batch42QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch42QualityContext {
  ledgerPageTurn?: unknown;
  queueToken?: unknown;
  repairBench?: unknown;
  menuBoard?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch42SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch42QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch42SectionId, label: string, surface: string, reasons: string[],
): Batch42QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch42QualityForRun(
  run: unknown, ctx: Batch42QualityContext = {},
): Batch42QualityPlan {
  const disclosures: string[] = [
    'Batch42 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch42QualitySection = !buyerDetail
    ? blocked('ledger_page_turn_proof', 'Ledger page-turn proof', 'originality / saveability plan', [stakeReason])
    : section('ledger_page_turn_proof', 'Ledger page-turn proof', 'originality / saveability plan',
        planLedgerPageTurnProof({ ...sub(context.ledgerPageTurn), buyerDetail }));

  const q2: Batch42QualitySection = !buyerDetail
    ? blocked('queue_token_number_call', 'Queue token number call', 'hook / creator material plan', [stakeReason])
    : section('queue_token_number_call', 'Queue token number call', 'hook / creator material plan',
        planQueueTokenNumberCall({ ...sub(context.queueToken), buyerDetail }));

  const q3: Batch42QualitySection = !buyerDetail
    ? blocked('repair_bench_before_after_hands', 'Repair bench before/after hands', 'sound-off / originality plan', [stakeReason])
    : section('repair_bench_before_after_hands', 'Repair bench before/after hands', 'sound-off / originality plan',
        planRepairBenchBeforeAfterHands({ ...sub(context.repairBench), buyerDetail }));

  const q4: Batch42QualitySection = !buyerDetail
    ? blocked('menu_board_point_and_read', 'Menu board point-and-read', 'creator material / hook plan', [stakeReason])
    : section('menu_board_point_and_read', 'Menu board point-and-read', 'creator material / hook plan',
        planMenuBoardPointAndRead({ ...sub(context.menuBoard), buyerDetail }));

  return {
    sections: [q1, q2, q3, q4],
    approvalEffect: 'none_advisory_only',
    publishes: false,
    providerCalls: 0,
    disclosures,
  };
}

/** Advisory lines for a generationRepairs-style audit trail.
 * Fail-closed: a corrupt plan envelope becomes one disclosed block
 * line, never a silent pass. Lines are sanitised/bounded via the
 * batch37 assembly helper before entering any persisted trail. */
export function batch42QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch42QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch42 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch42 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch42 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch42 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
