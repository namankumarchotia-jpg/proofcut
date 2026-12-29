// Batch 67 track B — wire the four batch67 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch67QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because lighthouse/ferris-wheel/drawbridge/tidepool facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planTidepoolStarfishUnfoldReveal,
  planLighthouseLampRotationReveal,
  planFerrisWheelGondolaCrestReveal,
  planDrawbridgeCounterweightLiftReveal,
  type StrictResult,
} from './batch67Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch67SectionId =
  | 'lighthouse_lamp_rotation_reveal'
  | 'ferris_wheel_gondola_crest_reveal'
  | 'drawbridge_counterweight_lift_reveal'
  | 'tidepool_starfish_unfold_reveal';

export interface Batch67QualitySection {
  id: Batch67SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch67QualityPlan {
  sections: Batch67QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch67QualityContext {
  lighthouse?: unknown;
  ferrisWheel?: unknown;
  drawbridge?: unknown;
  tidepool?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch67SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch67QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch67SectionId, label: string, surface: string, reasons: string[],
): Batch67QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch67QualityForRun(
  run: unknown, ctx: Batch67QualityContext = {},
): Batch67QualityPlan {
  const disclosures: string[] = [
    'Batch67 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch67QualitySection = !buyerDetail
    ? blocked('lighthouse_lamp_rotation_reveal', 'Lighthouse lamp sweep reveal', 'hook / sound-off plan', [stakeReason])
    : section('lighthouse_lamp_rotation_reveal', 'Lighthouse lamp sweep reveal', 'hook / sound-off plan',
        planLighthouseLampRotationReveal({ ...sub(context.lighthouse), buyerDetail }));

  const q2: Batch67QualitySection = !buyerDetail
    ? blocked('ferris_wheel_gondola_crest_reveal', 'Ferris wheel gondola crest reveal', 'retention / creator material plan', [stakeReason])
    : section('ferris_wheel_gondola_crest_reveal', 'Ferris wheel gondola crest reveal', 'retention / creator material plan',
        planFerrisWheelGondolaCrestReveal({ ...sub(context.ferrisWheel), buyerDetail }));

  const q3: Batch67QualitySection = !buyerDetail
    ? blocked('drawbridge_counterweight_lift_reveal', 'Drawbridge counterweight lift reveal', 'originality / saveability plan', [stakeReason])
    : section('drawbridge_counterweight_lift_reveal', 'Drawbridge counterweight lift reveal', 'originality / saveability plan',
        planDrawbridgeCounterweightLiftReveal({ ...sub(context.drawbridge), buyerDetail }));

  const q4: Batch67QualitySection = !buyerDetail
    ? blocked('tidepool_starfish_unfold_reveal', 'Tidepool starfish open reveal', 'hook / retention plan', [stakeReason])
    : section('tidepool_starfish_unfold_reveal', 'Tidepool starfish open reveal', 'hook / retention plan',
        planTidepoolStarfishUnfoldReveal({ ...sub(context.tidepool), buyerDetail }));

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
export function batch67QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch67QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch67 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch67 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch67 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch67 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
