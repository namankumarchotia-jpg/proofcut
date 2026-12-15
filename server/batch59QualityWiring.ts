// Batch 59 track B — wire the four batch59 quality options into
// the quality-plan surface, dry and advisory only (batch58
// pattern: planBatch59QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because elevator/escalator/velcro/drawbridge facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planDrawbridgeChainLiftReveal,
  planElevatorDoorPartReveal,
  planEscalatorStepEmergeReveal,
  planVelcroStrapPeelApartReveal,
  type StrictResult,
} from './batch59Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch59SectionId =
  | 'elevator_door_part_reveal'
  | 'escalator_step_emerge_reveal'
  | 'velcro_strap_peel_apart_reveal'
  | 'drawbridge_chain_lift_reveal';

export interface Batch59QualitySection {
  id: Batch59SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch59QualityPlan {
  sections: Batch59QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch59QualityContext {
  elevator?: unknown;
  escalator?: unknown;
  velcro?: unknown;
  drawbridge?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch59SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch59QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch59SectionId, label: string, surface: string, reasons: string[],
): Batch59QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch59QualityForRun(
  run: unknown, ctx: Batch59QualityContext = {},
): Batch59QualityPlan {
  const disclosures: string[] = [
    'Batch59 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch59QualitySection = !buyerDetail
    ? blocked('elevator_door_part_reveal', 'Elevator door part reveal', 'hook / sound-off plan', [stakeReason])
    : section('elevator_door_part_reveal', 'Elevator door part reveal', 'hook / sound-off plan',
        planElevatorDoorPartReveal({ ...sub(context.elevator), buyerDetail }));

  const q2: Batch59QualitySection = !buyerDetail
    ? blocked('escalator_step_emerge_reveal', 'Escalator step emerge reveal', 'retention / creator material plan', [stakeReason])
    : section('escalator_step_emerge_reveal', 'Escalator step emerge reveal', 'retention / creator material plan',
        planEscalatorStepEmergeReveal({ ...sub(context.escalator), buyerDetail }));

  const q3: Batch59QualitySection = !buyerDetail
    ? blocked('velcro_strap_peel_apart_reveal', 'Velcro strap peel-apart reveal', 'originality / saveability plan', [stakeReason])
    : section('velcro_strap_peel_apart_reveal', 'Velcro strap peel-apart reveal', 'originality / saveability plan',
        planVelcroStrapPeelApartReveal({ ...sub(context.velcro), buyerDetail }));

  const q4: Batch59QualitySection = !buyerDetail
    ? blocked('drawbridge_chain_lift_reveal', 'Drawbridge chain lift reveal', 'hook / creator material plan', [stakeReason])
    : section('drawbridge_chain_lift_reveal', 'Drawbridge chain lift reveal', 'hook / creator material plan',
        planDrawbridgeChainLiftReveal({ ...sub(context.drawbridge), buyerDetail }));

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
export function batch59QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch59QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch59 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch59 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch59 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch59 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
