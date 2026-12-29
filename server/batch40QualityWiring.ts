// Batch 40 — wire the four batch40 quality options into the
// quality-plan surface, dry and advisory only (batch40 pattern:
// planBatch40QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because proof/checklist/object/question facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planBeforeYouPayPause,
  planHandCountChecklist,
  planOneObjectOneClaim,
  planReceiptReadAloud,
  type StrictResult,
} from './batch40Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch40SectionId =
  | 'receipt_read_aloud'
  | 'hand_count_checklist'
  | 'one_object_one_claim'
  | 'before_you_pay_pause';

export interface Batch40QualitySection {
  id: Batch40SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch40QualityPlan {
  sections: Batch40QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch40QualityContext {
  receiptReadAloud?: unknown;
  handCount?: unknown;
  oneObject?: unknown;
  beforeYouPay?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch40SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch40QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch40SectionId, label: string, surface: string, reasons: string[],
): Batch40QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch40QualityForRun(
  run: unknown, ctx: Batch40QualityContext = {},
): Batch40QualityPlan {
  const disclosures: string[] = [
    'Batch40 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch40QualitySection = !buyerDetail
    ? blocked('receipt_read_aloud', 'Receipt read aloud', 'voice / hook plan', [stakeReason])
    : section('receipt_read_aloud', 'Receipt read aloud', 'voice / hook plan',
        planReceiptReadAloud({ ...sub(context.receiptReadAloud), buyerDetail }));

  const q2: Batch40QualitySection = !buyerDetail
    ? blocked('hand_count_checklist', 'Hand-count checklist', 'creator material / shot list', [stakeReason])
    : section('hand_count_checklist', 'Hand-count checklist', 'creator material / shot list',
        planHandCountChecklist({ ...sub(context.handCount), buyerDetail }));

  const q3: Batch40QualitySection = !buyerDetail
    ? blocked('one_object_one_claim', 'One object, one claim', 'hook / scene-1 plan', [stakeReason])
    : section('one_object_one_claim', 'One object, one claim', 'hook / scene-1 plan',
        planOneObjectOneClaim({ ...sub(context.oneObject), buyerDetail }));

  const q4: Batch40QualitySection = !buyerDetail
    ? blocked('before_you_pay_pause', 'Before-you-pay pause', 'hook / saveability plan', [stakeReason])
    : section('before_you_pay_pause', 'Before-you-pay pause', 'hook / saveability plan',
        planBeforeYouPayPause({ ...sub(context.beforeYouPay), buyerDetail }));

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
export function batch40QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch40QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch40 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch40 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch40 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch40 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
