// Batch 66 track B — wire the four batch66 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch66QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because sundial/tide-mill/balloon/waterwheel facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planWaterwheelSluiceOpenReveal,
  planSundialGnomonShadowSweepReveal,
  planTideMillWheelTurnReveal,
  planHotAirBalloonBurnerFlareReveal,
  type StrictResult,
} from './batch66Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch66SectionId =
  | 'sundial_gnomon_shadow_sweep_reveal'
  | 'tide_mill_wheel_turn_reveal'
  | 'hot_air_balloon_burner_flare_reveal'
  | 'waterwheel_sluice_open_reveal';

export interface Batch66QualitySection {
  id: Batch66SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch66QualityPlan {
  sections: Batch66QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch66QualityContext {
  sundial?: unknown;
  tideMill?: unknown;
  hotAirBalloon?: unknown;
  waterwheel?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch66SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch66QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch66SectionId, label: string, surface: string, reasons: string[],
): Batch66QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch66QualityForRun(
  run: unknown, ctx: Batch66QualityContext = {},
): Batch66QualityPlan {
  const disclosures: string[] = [
    'Batch66 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch66QualitySection = !buyerDetail
    ? blocked('sundial_gnomon_shadow_sweep_reveal', 'Sundial gnomon shadow sweep reveal', 'hook / sound-off plan', [stakeReason])
    : section('sundial_gnomon_shadow_sweep_reveal', 'Sundial gnomon shadow sweep reveal', 'hook / sound-off plan',
        planSundialGnomonShadowSweepReveal({ ...sub(context.sundial), buyerDetail }));

  const q2: Batch66QualitySection = !buyerDetail
    ? blocked('tide_mill_wheel_turn_reveal', 'Tide mill wheel turn reveal', 'retention / creator material plan', [stakeReason])
    : section('tide_mill_wheel_turn_reveal', 'Tide mill wheel turn reveal', 'retention / creator material plan',
        planTideMillWheelTurnReveal({ ...sub(context.tideMill), buyerDetail }));

  const q3: Batch66QualitySection = !buyerDetail
    ? blocked('hot_air_balloon_burner_flare_reveal', 'Hot air balloon burner flare reveal', 'originality / saveability plan', [stakeReason])
    : section('hot_air_balloon_burner_flare_reveal', 'Hot air balloon burner flare reveal', 'originality / saveability plan',
        planHotAirBalloonBurnerFlareReveal({ ...sub(context.hotAirBalloon), buyerDetail }));

  const q4: Batch66QualitySection = !buyerDetail
    ? blocked('waterwheel_sluice_open_reveal', 'Waterwheel sluice open reveal', 'hook / retention plan', [stakeReason])
    : section('waterwheel_sluice_open_reveal', 'Waterwheel sluice open reveal', 'hook / retention plan',
        planWaterwheelSluiceOpenReveal({ ...sub(context.waterwheel), buyerDetail }));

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
export function batch66QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch66QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch66 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch66 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch66 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch66 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
