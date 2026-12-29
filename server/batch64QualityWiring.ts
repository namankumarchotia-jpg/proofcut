// Batch 64 track B — wire the four batch64 quality options into
// the quality-plan surface, dry and advisory only (batch63
// pattern: planBatch64QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because tide-chart/marionette/seed-tray/ferris-wheel facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planFerrisWheelCabinSwingReveal,
  planTideChartUnrollReveal,
  planMarionetteCrossbarLiftReveal,
  planSeedTrayDomeLiftReveal,
  type StrictResult,
} from './batch64Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch64SectionId =
  | 'tide_chart_unroll_reveal'
  | 'marionette_crossbar_lift_reveal'
  | 'seed_tray_dome_lift_reveal'
  | 'ferris_wheel_cabin_swing_reveal';

export interface Batch64QualitySection {
  id: Batch64SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch64QualityPlan {
  sections: Batch64QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch64QualityContext {
  tideChart?: unknown;
  marionette?: unknown;
  seedTray?: unknown;
  ferrisWheel?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch64SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch64QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch64SectionId, label: string, surface: string, reasons: string[],
): Batch64QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch64QualityForRun(
  run: unknown, ctx: Batch64QualityContext = {},
): Batch64QualityPlan {
  const disclosures: string[] = [
    'Batch64 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch64QualitySection = !buyerDetail
    ? blocked('tide_chart_unroll_reveal', 'Tide chart unroll reveal', 'hook / sound-off plan', [stakeReason])
    : section('tide_chart_unroll_reveal', 'Tide chart unroll reveal', 'hook / sound-off plan',
        planTideChartUnrollReveal({ ...sub(context.tideChart), buyerDetail }));

  const q2: Batch64QualitySection = !buyerDetail
    ? blocked('marionette_crossbar_lift_reveal', 'Marionette crossbar lift reveal', 'retention / creator material plan', [stakeReason])
    : section('marionette_crossbar_lift_reveal', 'Marionette crossbar lift reveal', 'retention / creator material plan',
        planMarionetteCrossbarLiftReveal({ ...sub(context.marionette), buyerDetail }));

  const q3: Batch64QualitySection = !buyerDetail
    ? blocked('seed_tray_dome_lift_reveal', 'Seed tray dome lift reveal', 'originality / saveability plan', [stakeReason])
    : section('seed_tray_dome_lift_reveal', 'Seed tray dome lift reveal', 'originality / saveability plan',
        planSeedTrayDomeLiftReveal({ ...sub(context.seedTray), buyerDetail }));

  const q4: Batch64QualitySection = !buyerDetail
    ? blocked('ferris_wheel_cabin_swing_reveal', 'Ferris wheel cabin swing reveal', 'hook / creator material plan', [stakeReason])
    : section('ferris_wheel_cabin_swing_reveal', 'Ferris wheel cabin swing reveal', 'hook / creator material plan',
        planFerrisWheelCabinSwingReveal({ ...sub(context.ferrisWheel), buyerDetail }));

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
export function batch64QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch64QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch64 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch64 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch64 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch64 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
