// Batch 70 track B — wire the four batch70 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch70QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because cable-car/drawbridge/escalator/folding-bicycle facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planFoldingBicycleFrameLockReveal,
  planCableCarGondolaDockReveal,
  planDrawbridgeCounterweightDropReveal,
  planEscalatorStepFlattenReveal,
  type StrictResult,
} from './batch70Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch70SectionId =
  | 'cable_car_gondola_dock_reveal'
  | 'drawbridge_counterweight_drop_reveal'
  | 'escalator_step_flatten_reveal'
  | 'folding_bicycle_frame_lock_reveal';

export interface Batch70QualitySection {
  id: Batch70SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch70QualityPlan {
  sections: Batch70QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch70QualityContext {
  cableCar?: unknown;
  drawbridge?: unknown;
  escalator?: unknown;
  foldingBicycle?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch70SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch70QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch70SectionId, label: string, surface: string, reasons: string[],
): Batch70QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch70QualityForRun(
  run: unknown, ctx: Batch70QualityContext = {},
): Batch70QualityPlan {
  const disclosures: string[] = [
    'Batch70 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch70QualitySection = !buyerDetail
    ? blocked('cable_car_gondola_dock_reveal', 'Cable-car gondola dock reveal', 'hook / sound-off plan', [stakeReason])
    : section('cable_car_gondola_dock_reveal', 'Cable-car gondola dock reveal', 'hook / sound-off plan',
        planCableCarGondolaDockReveal({ ...sub(context.cableCar), buyerDetail }));

  const q2: Batch70QualitySection = !buyerDetail
    ? blocked('drawbridge_counterweight_drop_reveal', 'Drawbridge counterweight drop reveal', 'retention / creator material plan', [stakeReason])
    : section('drawbridge_counterweight_drop_reveal', 'Drawbridge counterweight drop reveal', 'retention / creator material plan',
        planDrawbridgeCounterweightDropReveal({ ...sub(context.drawbridge), buyerDetail }));

  const q3: Batch70QualitySection = !buyerDetail
    ? blocked('escalator_step_flatten_reveal', 'Escalator step flatten reveal', 'originality / saveability plan', [stakeReason])
    : section('escalator_step_flatten_reveal', 'Escalator step flatten reveal', 'originality / saveability plan',
        planEscalatorStepFlattenReveal({ ...sub(context.escalator), buyerDetail }));

  const q4: Batch70QualitySection = !buyerDetail
    ? blocked('folding_bicycle_frame_lock_reveal', 'Folding bicycle frame lock reveal', 'hook / retention plan', [stakeReason])
    : section('folding_bicycle_frame_lock_reveal', 'Folding bicycle frame lock reveal', 'hook / retention plan',
        planFoldingBicycleFrameLockReveal({ ...sub(context.foldingBicycle), buyerDetail }));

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
export function batch70QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch70QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch70 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch70 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch70 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch70 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
