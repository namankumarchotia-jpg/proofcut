// Batch 98 — wire the four batch98 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch98QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because saola/vaquita/markhor/solenodon facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planSolenodonSnoutProbeReveal,
  planSaolaHornGlintReveal,
  planVaquitaSurfaceRollReveal,
  planMarkhorHornSpiralReveal,
  type StrictResult,
} from './batch98Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch98SectionId =
  | 'saola_horn_glint_reveal'
  | 'vaquita_surface_roll_reveal'
  | 'markhor_horn_spiral_reveal'
  | 'solenodon_snout_probe_reveal';

export interface Batch98QualitySection {
  id: Batch98SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch98QualityPlan {
  sections: Batch98QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch98QualityContext {
  saola?: unknown;
  vaquita?: unknown;
  markhor?: unknown;
  solenodon?: unknown;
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
  id: Batch98SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch98QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch98SectionId, label: string, surface: string, reasons: string[],
): Batch98QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch98QualityForRun(
  run: unknown, ctx: Batch98QualityContext = {},
): Batch98QualityPlan {
  const disclosures: string[] = [
    'Batch98 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch98QualitySection = !buyerDetail
    ? blocked('saola_horn_glint_reveal', 'Saola horn glint reveal', 'hook / creator material plan', [stakeReason])
    : section('saola_horn_glint_reveal', 'Saola horn glint reveal', 'hook / creator material plan',
        planSaolaHornGlintReveal({ ...sub(context.saola), buyerDetail }));

  const q2: Batch98QualitySection = !buyerDetail
    ? blocked('vaquita_surface_roll_reveal', 'Vaquita surface roll reveal', 'retention / sound-off plan', [stakeReason])
    : section('vaquita_surface_roll_reveal', 'Vaquita surface roll reveal', 'retention / sound-off plan',
        planVaquitaSurfaceRollReveal({ ...sub(context.vaquita), buyerDetail }));

  const q3: Batch98QualitySection = !buyerDetail
    ? blocked('markhor_horn_spiral_reveal', 'Markhor horn spiral reveal', 'hook / saveability plan', [stakeReason])
    : section('markhor_horn_spiral_reveal', 'Markhor horn spiral reveal', 'hook / saveability plan',
        planMarkhorHornSpiralReveal({ ...sub(context.markhor), buyerDetail }));

  const q4: Batch98QualitySection = !buyerDetail
    ? blocked('solenodon_snout_probe_reveal', 'Solenodon snout probe reveal', 'originality / retention plan', [stakeReason])
    : section('solenodon_snout_probe_reveal', 'Solenodon snout probe reveal', 'originality / retention plan',
        planSolenodonSnoutProbeReveal({ ...sub(context.solenodon), buyerDetail }));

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
export function batch98QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch98QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch98 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch98QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch98QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch98 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch98 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch98 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch98 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
