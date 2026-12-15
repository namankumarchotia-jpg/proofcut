// Batch 73 part B — wire the four batch73 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch73QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because drawbridge/funicular/aqueduct/lighthouse facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planLighthouseLampRotateReveal,
  planDrawbridgeChainHoistReveal,
  planFunicularCarClimbReveal,
  planAqueductArchFlowReveal,
  type StrictResult,
} from './batch73Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch73SectionId =
  | 'drawbridge_chain_hoist_reveal'
  | 'funicular_car_climb_reveal'
  | 'aqueduct_arch_flow_reveal'
  | 'lighthouse_lamp_rotate_reveal';

export interface Batch73QualitySection {
  id: Batch73SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch73QualityPlan {
  sections: Batch73QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch73QualityContext {
  drawbridge?: unknown;
  funicular?: unknown;
  aqueduct?: unknown;
  lighthouse?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch73SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch73QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch73SectionId, label: string, surface: string, reasons: string[],
): Batch73QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch73QualityForRun(
  run: unknown, ctx: Batch73QualityContext = {},
): Batch73QualityPlan {
  const disclosures: string[] = [
    'Batch73 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch73QualitySection = !buyerDetail
    ? blocked('drawbridge_chain_hoist_reveal', 'Drawbridge chain hoist reveal', 'hook / sound-off plan', [stakeReason])
    : section('drawbridge_chain_hoist_reveal', 'Drawbridge chain hoist reveal', 'hook / sound-off plan',
        planDrawbridgeChainHoistReveal({ ...sub(context.drawbridge), buyerDetail }));

  const q2: Batch73QualitySection = !buyerDetail
    ? blocked('funicular_car_climb_reveal', 'Funicular car climb reveal', 'retention / creator material plan', [stakeReason])
    : section('funicular_car_climb_reveal', 'Funicular car climb reveal', 'retention / creator material plan',
        planFunicularCarClimbReveal({ ...sub(context.funicular), buyerDetail }));

  const q3: Batch73QualitySection = !buyerDetail
    ? blocked('aqueduct_arch_flow_reveal', 'Aqueduct arch flow reveal', 'originality / saveability plan', [stakeReason])
    : section('aqueduct_arch_flow_reveal', 'Aqueduct arch flow reveal', 'originality / saveability plan',
        planAqueductArchFlowReveal({ ...sub(context.aqueduct), buyerDetail }));

  const q4: Batch73QualitySection = !buyerDetail
    ? blocked('lighthouse_lamp_rotate_reveal', 'Lighthouse lamp rotate reveal', 'hook / retention plan', [stakeReason])
    : section('lighthouse_lamp_rotate_reveal', 'Lighthouse lamp rotate reveal', 'hook / retention plan',
        planLighthouseLampRotateReveal({ ...sub(context.lighthouse), buyerDetail }));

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
export function batch73QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch73QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch73 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch73 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch73 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch73 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
