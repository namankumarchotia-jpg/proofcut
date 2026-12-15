// Batch 41 — wire the four batch41 quality options into the
// quality-plan surface, dry and advisory only (batch40 pattern:
// planBatch41QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because tag/shelf/paper/doorstep facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planDoorstepOneStepDemo,
  planPaperAnswerFoldOpen,
  planPriceTagCoverReveal,
  planShelfScanThreeSeconds,
  type StrictResult,
} from './batch41Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch41SectionId =
  | 'price_tag_cover_reveal'
  | 'shelf_scan_three_seconds'
  | 'paper_answer_fold_open'
  | 'doorstep_one_step_demo';

export interface Batch41QualitySection {
  id: Batch41SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch41QualityPlan {
  sections: Batch41QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch41QualityContext {
  priceTagReveal?: unknown;
  shelfScan?: unknown;
  paperAnswer?: unknown;
  doorstepDemo?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch41SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch41QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch41SectionId, label: string, surface: string, reasons: string[],
): Batch41QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch41QualityForRun(
  run: unknown, ctx: Batch41QualityContext = {},
): Batch41QualityPlan {
  const disclosures: string[] = [
    'Batch41 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch41QualitySection = !buyerDetail
    ? blocked('price_tag_cover_reveal', 'Price-tag cover reveal', 'hook / saveability plan', [stakeReason])
    : section('price_tag_cover_reveal', 'Price-tag cover reveal', 'hook / saveability plan',
        planPriceTagCoverReveal({ ...sub(context.priceTagReveal), buyerDetail }));

  const q2: Batch41QualitySection = !buyerDetail
    ? blocked('shelf_scan_three_seconds', 'Shelf scan, three seconds', 'sound-off / originality plan', [stakeReason])
    : section('shelf_scan_three_seconds', 'Shelf scan, three seconds', 'sound-off / originality plan',
        planShelfScanThreeSeconds({ ...sub(context.shelfScan), buyerDetail }));

  const q3: Batch41QualitySection = !buyerDetail
    ? blocked('paper_answer_fold_open', 'Paper answer fold-open', 'originality / hook plan', [stakeReason])
    : section('paper_answer_fold_open', 'Paper answer fold-open', 'originality / hook plan',
        planPaperAnswerFoldOpen({ ...sub(context.paperAnswer), buyerDetail }));

  const q4: Batch41QualitySection = !buyerDetail
    ? blocked('doorstep_one_step_demo', 'Doorstep one-step demo', 'creator material / shot list', [stakeReason])
    : section('doorstep_one_step_demo', 'Doorstep one-step demo', 'creator material / shot list',
        planDoorstepOneStepDemo({ ...sub(context.doorstepDemo), buyerDetail }));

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
export function batch41QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch41QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch41 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch41 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch41 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch41 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
