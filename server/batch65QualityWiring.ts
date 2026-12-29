// Batch 65 track B — wire the four batch65 quality options into
// the quality-plan surface, dry and advisory only (batch64
// pattern: planBatch65QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because harbour-crane/theatre-fly-tower/apiary/glacier facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planGlacierCrevasseBridgeCrossReveal,
  planHarbourCraneHookLiftReveal,
  planTheatreFlyTowerDropReveal,
  planApiaryFrameLiftReveal,
  type StrictResult,
} from './batch65Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch65SectionId =
  | 'harbour_crane_hook_lift_reveal'
  | 'theatre_fly_tower_drop_reveal'
  | 'apiary_frame_lift_reveal'
  | 'glacier_crevasse_bridge_cross_reveal';

export interface Batch65QualitySection {
  id: Batch65SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch65QualityPlan {
  sections: Batch65QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch65QualityContext {
  harbourCrane?: unknown;
  theatreFlyTower?: unknown;
  apiary?: unknown;
  glacier?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch65SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch65QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch65SectionId, label: string, surface: string, reasons: string[],
): Batch65QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch65QualityForRun(
  run: unknown, ctx: Batch65QualityContext = {},
): Batch65QualityPlan {
  const disclosures: string[] = [
    'Batch65 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch65QualitySection = !buyerDetail
    ? blocked('harbour_crane_hook_lift_reveal', 'Harbour crane hook lift reveal', 'hook / creator material plan', [stakeReason])
    : section('harbour_crane_hook_lift_reveal', 'Harbour crane hook lift reveal', 'hook / creator material plan',
        planHarbourCraneHookLiftReveal({ ...sub(context.harbourCrane), buyerDetail }));

  const q2: Batch65QualitySection = !buyerDetail
    ? blocked('theatre_fly_tower_drop_reveal', 'Theatre fly tower drop reveal', 'retention / sound-off plan', [stakeReason])
    : section('theatre_fly_tower_drop_reveal', 'Theatre fly tower drop reveal', 'retention / sound-off plan',
        planTheatreFlyTowerDropReveal({ ...sub(context.theatreFlyTower), buyerDetail }));

  const q3: Batch65QualitySection = !buyerDetail
    ? blocked('apiary_frame_lift_reveal', 'Apiary frame lift reveal', 'originality / saveability plan', [stakeReason])
    : section('apiary_frame_lift_reveal', 'Apiary frame lift reveal', 'originality / saveability plan',
        planApiaryFrameLiftReveal({ ...sub(context.apiary), buyerDetail }));

  const q4: Batch65QualitySection = !buyerDetail
    ? blocked('glacier_crevasse_bridge_cross_reveal', 'Glacier crevasse bridge cross reveal', 'hook / retention plan', [stakeReason])
    : section('glacier_crevasse_bridge_cross_reveal', 'Glacier crevasse bridge cross reveal', 'hook / retention plan',
        planGlacierCrevasseBridgeCrossReveal({ ...sub(context.glacier), buyerDetail }));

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
export function batch65QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch65QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch65 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch65 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch65 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch65 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
