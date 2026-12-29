// Batch 71 part C — wire the four batch71 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch71QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because revolving-door/elevator/garage-door/accordion facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planAccordionBellowsExpandReveal,
  planRevolvingDoorPanelTurnReveal,
  planElevatorDoorPartReveal,
  planGarageDoorPanelLiftReveal,
  type StrictResult,
} from './batch71Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch71SectionId =
  | 'revolving_door_panel_turn_reveal'
  | 'elevator_door_part_reveal'
  | 'garage_door_panel_lift_reveal'
  | 'accordion_bellows_expand_reveal';

export interface Batch71QualitySection {
  id: Batch71SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch71QualityPlan {
  sections: Batch71QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch71QualityContext {
  revolvingDoor?: unknown;
  elevator?: unknown;
  garageDoor?: unknown;
  accordion?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch71SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch71QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch71SectionId, label: string, surface: string, reasons: string[],
): Batch71QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch71QualityForRun(
  run: unknown, ctx: Batch71QualityContext = {},
): Batch71QualityPlan {
  const disclosures: string[] = [
    'Batch71 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch71QualitySection = !buyerDetail
    ? blocked('revolving_door_panel_turn_reveal', 'Revolving-door panel turn reveal', 'hook / sound-off plan', [stakeReason])
    : section('revolving_door_panel_turn_reveal', 'Revolving-door panel turn reveal', 'hook / sound-off plan',
        planRevolvingDoorPanelTurnReveal({ ...sub(context.revolvingDoor), buyerDetail }));

  const q2: Batch71QualitySection = !buyerDetail
    ? blocked('elevator_door_part_reveal', 'Elevator door part reveal', 'retention / creator material plan', [stakeReason])
    : section('elevator_door_part_reveal', 'Elevator door part reveal', 'retention / creator material plan',
        planElevatorDoorPartReveal({ ...sub(context.elevator), buyerDetail }));

  const q3: Batch71QualitySection = !buyerDetail
    ? blocked('garage_door_panel_lift_reveal', 'Garage-door panel lift reveal', 'originality / saveability plan', [stakeReason])
    : section('garage_door_panel_lift_reveal', 'Garage-door panel lift reveal', 'originality / saveability plan',
        planGarageDoorPanelLiftReveal({ ...sub(context.garageDoor), buyerDetail }));

  const q4: Batch71QualitySection = !buyerDetail
    ? blocked('accordion_bellows_expand_reveal', 'Accordion bellows expand reveal', 'hook / retention plan', [stakeReason])
    : section('accordion_bellows_expand_reveal', 'Accordion bellows expand reveal', 'hook / retention plan',
        planAccordionBellowsExpandReveal({ ...sub(context.accordion), buyerDetail }));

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
export function batch71QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch71QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch71 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch71 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch71 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch71 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
