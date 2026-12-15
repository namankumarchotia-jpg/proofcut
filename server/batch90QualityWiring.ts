// Batch 90 — wire the four batch90 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch90QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because fennec/okapi/kakapo/saiga facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planSaigaNoseLiftReveal,
  planFennecEarSwivelReveal,
  planOkapiStripeStepReveal,
  planKakapoBoomCallReveal,
  type StrictResult,
} from './batch90Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch90SectionId =
  | 'fennec_ear_swivel_reveal'
  | 'okapi_stripe_step_reveal'
  | 'kakapo_boom_call_reveal'
  | 'saiga_nose_lift_reveal';

export interface Batch90QualitySection {
  id: Batch90SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch90QualityPlan {
  sections: Batch90QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch90QualityContext {
  fennec?: unknown;
  okapi?: unknown;
  kakapo?: unknown;
  saiga?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
/** Getter-safe bounded snapshot: a throwing getter or oversized
 * object becomes {} so its section blocks fail-closed. */
const snapRec = (v: unknown): Record<string, unknown> => {
  if (!isRec(v)) return {};
  try {
    return Object.keys(v).length > 64 ? {} : { ...v };
  } catch { return {}; }
};

function section(
  id: Batch90SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch90QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch90SectionId, label: string, surface: string, reasons: string[],
): Batch90QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch90QualityForRun(
  run: unknown, ctx: Batch90QualityContext = {},
): Batch90QualityPlan {
  const disclosures: string[] = [
    'Batch90 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch90QualitySection = !buyerDetail
    ? blocked('fennec_ear_swivel_reveal', 'Fennec ear swivel reveal', 'hook / creator material plan', [stakeReason])
    : section('fennec_ear_swivel_reveal', 'Fennec ear swivel reveal', 'hook / creator material plan',
        planFennecEarSwivelReveal({ ...sub(context.fennec), buyerDetail }));

  const q2: Batch90QualitySection = !buyerDetail
    ? blocked('okapi_stripe_step_reveal', 'Okapi stripe step reveal', 'retention / sound-off plan', [stakeReason])
    : section('okapi_stripe_step_reveal', 'Okapi stripe step reveal', 'retention / sound-off plan',
        planOkapiStripeStepReveal({ ...sub(context.okapi), buyerDetail }));

  const q3: Batch90QualitySection = !buyerDetail
    ? blocked('kakapo_boom_call_reveal', 'Kakapo boom call reveal', 'hook / saveability plan', [stakeReason])
    : section('kakapo_boom_call_reveal', 'Kakapo boom call reveal', 'hook / saveability plan',
        planKakapoBoomCallReveal({ ...sub(context.kakapo), buyerDetail }));

  const q4: Batch90QualitySection = !buyerDetail
    ? blocked('saiga_nose_lift_reveal', 'Saiga nose lift reveal', 'originality / retention plan', [stakeReason])
    : section('saiga_nose_lift_reveal', 'Saiga nose lift reveal', 'originality / retention plan',
        planSaigaNoseLiftReveal({ ...sub(context.saiga), buyerDetail }));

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
export function batch90QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch90QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch90 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch90QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch90QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch90 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((raw) => {
    const s = snapRec(raw);
    const detail = s.verdict === 'block'
      ? (Array.isArray(s.reasons) ? s.reasons.join(' ') : '')
      : [...(Array.isArray(s.warnings) ? s.warnings : []),
          ...(isRec(s.value) && Array.isArray(snapRec(s.value).steps) ? (snapRec(s.value).steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch90 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch90 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch90 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
