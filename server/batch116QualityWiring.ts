// Batch 116 — wire the four batch116 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch116QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because civet/genet/hyrax/Viscacha facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planViscachaDuskGrazeReveal,
  planCivetMuskTrailReveal,
  planGenetSpotSlinkReveal,
  planHyraxRockBaskReveal,
  type StrictResult,
} from './batch116Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch116SectionId =
  | 'civet_musk_trail_reveal'
  | 'genet_spot_slink_reveal'
  | 'hyrax_rock_bask_reveal'
  | 'viscacha_dusk_graze_reveal';

export interface Batch116QualitySection {
  id: Batch116SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch116QualityPlan {
  sections: Batch116QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch116QualityContext {
  civet?: unknown;
  genet?: unknown;
  hyrax?: unknown;
  viscacha?: unknown;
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
  id: Batch116SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch116QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch116SectionId, label: string, surface: string, reasons: string[],
): Batch116QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch116QualityForRun(
  run: unknown, ctx: Batch116QualityContext = {},
): Batch116QualityPlan {
  const disclosures: string[] = [
    'Batch116 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch116QualitySection = !buyerDetail
    ? blocked('civet_musk_trail_reveal', 'Civet musk trail reveal', 'hook / creator material plan', [stakeReason])
    : section('civet_musk_trail_reveal', 'Civet musk trail reveal', 'hook / creator material plan',
        planCivetMuskTrailReveal({ ...sub(context.civet), buyerDetail }));

  const q2: Batch116QualitySection = !buyerDetail
    ? blocked('genet_spot_slink_reveal', 'Genet spot slink reveal', 'retention / sound-off plan', [stakeReason])
    : section('genet_spot_slink_reveal', 'Genet spot slink reveal', 'retention / sound-off plan',
        planGenetSpotSlinkReveal({ ...sub(context.genet), buyerDetail }));

  const q3: Batch116QualitySection = !buyerDetail
    ? blocked('hyrax_rock_bask_reveal', 'Hyrax rock bask reveal', 'hook / saveability plan', [stakeReason])
    : section('hyrax_rock_bask_reveal', 'Hyrax rock bask reveal', 'hook / saveability plan',
        planHyraxRockBaskReveal({ ...sub(context.hyrax), buyerDetail }));

  const q4: Batch116QualitySection = !buyerDetail
    ? blocked('viscacha_dusk_graze_reveal', 'Viscacha dusk graze reveal', 'originality / retention plan', [stakeReason])
    : section('viscacha_dusk_graze_reveal', 'Viscacha dusk graze reveal', 'originality / retention plan',
        planViscachaDuskGrazeReveal({ ...sub(context.viscacha), buyerDetail }));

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
export function batch116QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch116QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch116 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch116QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch116QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch116 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch116 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch116 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch116 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
