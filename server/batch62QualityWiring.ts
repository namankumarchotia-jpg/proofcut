// Batch 62 track C — wire the four batch62 quality options into
// the quality-plan surface, dry and advisory only (batch61
// pattern: planBatch62QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because tidepool/windmill/observatory/canal-lock facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planCanalLockPaddleWindReveal,
  planTidepoolSluiceGateLiftReveal,
  planWindmillBrakeLeverPullReveal,
  planObservatoryDomeShutterSlideReveal,
  type StrictResult,
} from './batch62Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch62SectionId =
  | 'tidepool_sluice_gate_lift_reveal'
  | 'windmill_brake_lever_pull_reveal'
  | 'observatory_dome_shutter_slide_reveal'
  | 'canal_lock_paddle_wind_reveal';

export interface Batch62QualitySection {
  id: Batch62SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch62QualityPlan {
  sections: Batch62QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch62QualityContext {
  tidepool?: unknown;
  windmill?: unknown;
  observatory?: unknown;
  canalLock?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch62SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch62QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch62SectionId, label: string, surface: string, reasons: string[],
): Batch62QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch62QualityForRun(
  run: unknown, ctx: Batch62QualityContext = {},
): Batch62QualityPlan {
  const disclosures: string[] = [
    'Batch62 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch62QualitySection = !buyerDetail
    ? blocked('tidepool_sluice_gate_lift_reveal', 'Tidepool sluice gate lift reveal', 'hook / sound-off plan', [stakeReason])
    : section('tidepool_sluice_gate_lift_reveal', 'Tidepool sluice gate lift reveal', 'hook / sound-off plan',
        planTidepoolSluiceGateLiftReveal({ ...sub(context.tidepool), buyerDetail }));

  const q2: Batch62QualitySection = !buyerDetail
    ? blocked('windmill_brake_lever_pull_reveal', 'Windmill brake lever pull reveal', 'retention / creator material plan', [stakeReason])
    : section('windmill_brake_lever_pull_reveal', 'Windmill brake lever pull reveal', 'retention / creator material plan',
        planWindmillBrakeLeverPullReveal({ ...sub(context.windmill), buyerDetail }));

  const q3: Batch62QualitySection = !buyerDetail
    ? blocked('observatory_dome_shutter_slide_reveal', 'Observatory dome shutter slide reveal', 'originality / saveability plan', [stakeReason])
    : section('observatory_dome_shutter_slide_reveal', 'Observatory dome shutter slide reveal', 'originality / saveability plan',
        planObservatoryDomeShutterSlideReveal({ ...sub(context.observatory), buyerDetail }));

  const q4: Batch62QualitySection = !buyerDetail
    ? blocked('canal_lock_paddle_wind_reveal', 'Canal lock paddle wind reveal', 'hook / creator material plan', [stakeReason])
    : section('canal_lock_paddle_wind_reveal', 'Canal lock paddle wind reveal', 'hook / creator material plan',
        planCanalLockPaddleWindReveal({ ...sub(context.canalLock), buyerDetail }));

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
export function batch62QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch62QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch62 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch62 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch62 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch62 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
