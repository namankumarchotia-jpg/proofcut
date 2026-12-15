// Batch 46 — wire the four batch46 quality options into the
// quality-plan surface, dry and advisory only (batch45 pattern:
// planBatch46QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because mirror/shoe/book/plant facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planMirrorWipeReveal,
  planPlantWaterPourCheck,
  planShoeLaceTieCheck,
  planBookPageFlipPayoff,
  type StrictResult,
} from './batch46Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch46SectionId =
  | 'mirror_wipe_reveal'
  | 'shoe_lace_tie_check'
  | 'book_page_flip_payoff'
  | 'plant_water_pour_check';

export interface Batch46QualitySection {
  id: Batch46SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch46QualityPlan {
  sections: Batch46QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch46QualityContext {
  mirror?: unknown;
  shoe?: unknown;
  book?: unknown;
  plant?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch46SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch46QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch46SectionId, label: string, surface: string, reasons: string[],
): Batch46QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch46QualityForRun(
  run: unknown, ctx: Batch46QualityContext = {},
): Batch46QualityPlan {
  const disclosures: string[] = [
    'Batch46 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch46QualitySection = !buyerDetail
    ? blocked('mirror_wipe_reveal', 'Mirror wipe reveal', 'hook / creator material plan', [stakeReason])
    : section('mirror_wipe_reveal', 'Mirror wipe reveal', 'hook / creator material plan',
        planMirrorWipeReveal({ ...sub(context.mirror), buyerDetail }));

  const q2: Batch46QualitySection = !buyerDetail
    ? blocked('shoe_lace_tie_check', 'Shoe lace tie check', 'sound-off / originality plan', [stakeReason])
    : section('shoe_lace_tie_check', 'Shoe lace tie check', 'sound-off / originality plan',
        planShoeLaceTieCheck({ ...sub(context.shoe), buyerDetail }));

  const q3: Batch46QualitySection = !buyerDetail
    ? blocked('book_page_flip_payoff', 'Book page flip payoff', 'originality / saveability plan', [stakeReason])
    : section('book_page_flip_payoff', 'Book page flip payoff', 'originality / saveability plan',
        planBookPageFlipPayoff({ ...sub(context.book), buyerDetail }));

  const q4: Batch46QualitySection = !buyerDetail
    ? blocked('plant_water_pour_check', 'Plant water pour check', 'creator material / hook plan', [stakeReason])
    : section('plant_water_pour_check', 'Plant water pour check', 'creator material / hook plan',
        planPlantWaterPourCheck({ ...sub(context.plant), buyerDetail }));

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
export function batch46QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch46QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch46 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch46 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch46 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch46 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
