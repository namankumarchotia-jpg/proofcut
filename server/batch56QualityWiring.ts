// Batch 56 track B — wire the four batch56 quality options into
// the quality-plan surface, dry and advisory only (batch56
// pattern: planBatch56QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because kettle/umbrella/typewriter/greenhouse facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planGreenhouseDoorCreakOpen,
  planKettleSpoutSteamWhistle,
  planUmbrellaRibSnapOpen,
  planTypewriterCarriageReturnDing,
  type StrictResult,
} from './batch56Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch56SectionId =
  | 'kettle_spout_steam_whistle'
  | 'umbrella_rib_snap_open'
  | 'typewriter_carriage_return_ding'
  | 'greenhouse_door_creak_open';

export interface Batch56QualitySection {
  id: Batch56SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch56QualityPlan {
  sections: Batch56QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch56QualityContext {
  kettle?: unknown;
  umbrella?: unknown;
  typewriter?: unknown;
  greenhouse?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch56SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch56QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch56SectionId, label: string, surface: string, reasons: string[],
): Batch56QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch56QualityForRun(
  run: unknown, ctx: Batch56QualityContext = {},
): Batch56QualityPlan {
  const disclosures: string[] = [
    'Batch56 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch56QualitySection = !buyerDetail
    ? blocked('kettle_spout_steam_whistle', 'Kettle spout steam whistle', 'hook / sound-off plan', [stakeReason])
    : section('kettle_spout_steam_whistle', 'Kettle spout steam whistle', 'hook / sound-off plan',
        planKettleSpoutSteamWhistle({ ...sub(context.kettle), buyerDetail }));

  const q2: Batch56QualitySection = !buyerDetail
    ? blocked('umbrella_rib_snap_open', 'Umbrella rib snap open', 'retention / creator material plan', [stakeReason])
    : section('umbrella_rib_snap_open', 'Umbrella rib snap open', 'retention / creator material plan',
        planUmbrellaRibSnapOpen({ ...sub(context.umbrella), buyerDetail }));

  const q3: Batch56QualitySection = !buyerDetail
    ? blocked('typewriter_carriage_return_ding', 'Typewriter carriage return ding', 'originality / saveability plan', [stakeReason])
    : section('typewriter_carriage_return_ding', 'Typewriter carriage return ding', 'originality / saveability plan',
        planTypewriterCarriageReturnDing({ ...sub(context.typewriter), buyerDetail }));

  const q4: Batch56QualitySection = !buyerDetail
    ? blocked('greenhouse_door_creak_open', 'Greenhouse door creak open', 'hook / creator material plan', [stakeReason])
    : section('greenhouse_door_creak_open', 'Greenhouse door creak open', 'hook / creator material plan',
        planGreenhouseDoorCreakOpen({ ...sub(context.greenhouse), buyerDetail }));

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
export function batch56QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch56QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch56 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch56 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch56 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch56 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
