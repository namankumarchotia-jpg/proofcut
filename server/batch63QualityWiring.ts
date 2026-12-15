// Batch 63 track B — wire the four batch63 quality options into
// the quality-plan surface, dry and advisory only (batch62
// pattern: planBatch63QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because lighthouse/sourdough/violin/greenhouse facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planGreenhouseMistValveReveal,
  planLighthouseLensRotateReveal,
  planSourdoughScoreSlashReveal,
  planViolinBridgeStandReveal,
  type StrictResult,
} from './batch63Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch63SectionId =
  | 'lighthouse_lens_rotate_reveal'
  | 'sourdough_score_slash_reveal'
  | 'violin_bridge_stand_reveal'
  | 'greenhouse_mist_valve_reveal';

export interface Batch63QualitySection {
  id: Batch63SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch63QualityPlan {
  sections: Batch63QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch63QualityContext {
  lighthouse?: unknown;
  sourdough?: unknown;
  violin?: unknown;
  greenhouse?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch63SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch63QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch63SectionId, label: string, surface: string, reasons: string[],
): Batch63QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch63QualityForRun(
  run: unknown, ctx: Batch63QualityContext = {},
): Batch63QualityPlan {
  const disclosures: string[] = [
    'Batch63 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch63QualitySection = !buyerDetail
    ? blocked('lighthouse_lens_rotate_reveal', 'Lighthouse lens rotate reveal', 'hook / sound-off plan', [stakeReason])
    : section('lighthouse_lens_rotate_reveal', 'Lighthouse lens rotate reveal', 'hook / sound-off plan',
        planLighthouseLensRotateReveal({ ...sub(context.lighthouse), buyerDetail }));

  const q2: Batch63QualitySection = !buyerDetail
    ? blocked('sourdough_score_slash_reveal', 'Sourdough score slash reveal', 'retention / creator material plan', [stakeReason])
    : section('sourdough_score_slash_reveal', 'Sourdough score slash reveal', 'retention / creator material plan',
        planSourdoughScoreSlashReveal({ ...sub(context.sourdough), buyerDetail }));

  const q3: Batch63QualitySection = !buyerDetail
    ? blocked('violin_bridge_stand_reveal', 'Violin bridge stand reveal', 'originality / saveability plan', [stakeReason])
    : section('violin_bridge_stand_reveal', 'Violin bridge stand reveal', 'originality / saveability plan',
        planViolinBridgeStandReveal({ ...sub(context.violin), buyerDetail }));

  const q4: Batch63QualitySection = !buyerDetail
    ? blocked('greenhouse_mist_valve_reveal', 'Greenhouse mist valve reveal', 'hook / creator material plan', [stakeReason])
    : section('greenhouse_mist_valve_reveal', 'Greenhouse mist valve reveal', 'hook / creator material plan',
        planGreenhouseMistValveReveal({ ...sub(context.greenhouse), buyerDetail }));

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
export function batch63QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch63QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch63 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch63 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch63 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch63 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
