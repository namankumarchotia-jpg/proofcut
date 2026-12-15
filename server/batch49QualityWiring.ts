// Batch 49 part B — wire the four batch49 quality options into
// the quality-plan surface, dry and advisory only (batch48
// pattern: planBatch49QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because receipt/gate/printer/fridge facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planPhotoPrintSlideOut,
  planReceiptTapeTearReveal,
  planFridgeDoorSealOpen,
  planGardenGateLatchOpen,
  type StrictResult,
} from './batch49Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch49SectionId =
  | 'receipt_tape_tear_reveal'
  | 'garden_gate_latch_open'
  | 'photo_print_slide_out'
  | 'fridge_door_seal_open';

export interface Batch49QualitySection {
  id: Batch49SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch49QualityPlan {
  sections: Batch49QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch49QualityContext {
  receipt?: unknown;
  gate?: unknown;
  printer?: unknown;
  fridge?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch49SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch49QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch49SectionId, label: string, surface: string, reasons: string[],
): Batch49QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch49QualityForRun(
  run: unknown, ctx: Batch49QualityContext = {},
): Batch49QualityPlan {
  const disclosures: string[] = [
    'Batch49 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch49QualitySection = !buyerDetail
    ? blocked('receipt_tape_tear_reveal', 'Receipt tape tear reveal', 'hook / creator material plan', [stakeReason])
    : section('receipt_tape_tear_reveal', 'Receipt tape tear reveal', 'hook / creator material plan',
        planReceiptTapeTearReveal({ ...sub(context.receipt), buyerDetail }));

  const q2: Batch49QualitySection = !buyerDetail
    ? blocked('garden_gate_latch_open', 'Garden gate latch open', 'originality / sound-off plan', [stakeReason])
    : section('garden_gate_latch_open', 'Garden gate latch open', 'originality / sound-off plan',
        planGardenGateLatchOpen({ ...sub(context.gate), buyerDetail }));

  const q3: Batch49QualitySection = !buyerDetail
    ? blocked('photo_print_slide_out', 'Photo print slide out', 'retention / saveability plan', [stakeReason])
    : section('photo_print_slide_out', 'Photo print slide out', 'retention / saveability plan',
        planPhotoPrintSlideOut({ ...sub(context.printer), buyerDetail }));

  const q4: Batch49QualitySection = !buyerDetail
    ? blocked('fridge_door_seal_open', 'Fridge door seal open', 'creator material / hook plan', [stakeReason])
    : section('fridge_door_seal_open', 'Fridge door seal open', 'creator material / hook plan',
        planFridgeDoorSealOpen({ ...sub(context.fridge), buyerDetail }));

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
export function batch49QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch49QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch49 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch49 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch49 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch49 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
