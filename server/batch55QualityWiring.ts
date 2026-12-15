// Batch 55 track C — wire the four batch55 quality options into
// the quality-plan surface, dry and advisory only (batch54
// pattern: planBatch55QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because microwave/tent/vinyl/aquarium facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planAquariumLidLiftReveal,
  planMicrowaveDoorPopOpen,
  planTentFlapPeelBackReveal,
  planVinylNeedleDropReveal,
  type StrictResult,
} from './batch55Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch55SectionId =
  | 'microwave_door_pop_open'
  | 'tent_flap_peel_back_reveal'
  | 'vinyl_needle_drop_reveal'
  | 'aquarium_lid_lift_reveal';

export interface Batch55QualitySection {
  id: Batch55SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch55QualityPlan {
  sections: Batch55QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch55QualityContext {
  microwave?: unknown;
  tent?: unknown;
  vinyl?: unknown;
  aquarium?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch55SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch55QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch55SectionId, label: string, surface: string, reasons: string[],
): Batch55QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch55QualityForRun(
  run: unknown, ctx: Batch55QualityContext = {},
): Batch55QualityPlan {
  const disclosures: string[] = [
    'Batch55 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch55QualitySection = !buyerDetail
    ? blocked('microwave_door_pop_open', 'Microwave door pop open', 'hook / sound-off plan', [stakeReason])
    : section('microwave_door_pop_open', 'Microwave door pop open', 'hook / sound-off plan',
        planMicrowaveDoorPopOpen({ ...sub(context.microwave), buyerDetail }));

  const q2: Batch55QualitySection = !buyerDetail
    ? blocked('tent_flap_peel_back_reveal', 'Tent flap peel back reveal', 'retention / creator material plan', [stakeReason])
    : section('tent_flap_peel_back_reveal', 'Tent flap peel back reveal', 'retention / creator material plan',
        planTentFlapPeelBackReveal({ ...sub(context.tent), buyerDetail }));

  const q3: Batch55QualitySection = !buyerDetail
    ? blocked('vinyl_needle_drop_reveal', 'Vinyl needle drop reveal', 'originality / saveability plan', [stakeReason])
    : section('vinyl_needle_drop_reveal', 'Vinyl needle drop reveal', 'originality / saveability plan',
        planVinylNeedleDropReveal({ ...sub(context.vinyl), buyerDetail }));

  const q4: Batch55QualitySection = !buyerDetail
    ? blocked('aquarium_lid_lift_reveal', 'Aquarium lid lift reveal', 'hook / creator material plan', [stakeReason])
    : section('aquarium_lid_lift_reveal', 'Aquarium lid lift reveal', 'hook / creator material plan',
        planAquariumLidLiftReveal({ ...sub(context.aquarium), buyerDetail }));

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
export function batch55QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch55QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch55 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch55 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch55 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch55 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
