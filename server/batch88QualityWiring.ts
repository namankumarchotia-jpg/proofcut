// Batch 88 — wire the four batch88 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch88QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because kingfisher/snowdrop/tidepool/pinecone facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planPineconeScaleSpreadReveal,
  planKingfisherDiveSplashReveal,
  planSnowdropBellNodReveal,
  planTidepoolAnemoneOpenReveal,
  type StrictResult,
} from './batch88Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch88SectionId =
  | 'kingfisher_dive_splash_reveal'
  | 'snowdrop_bell_nod_reveal'
  | 'tidepool_anemone_open_reveal'
  | 'pinecone_scale_spread_reveal';

export interface Batch88QualitySection {
  id: Batch88SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch88QualityPlan {
  sections: Batch88QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch88QualityContext {
  kingfisher?: unknown;
  snowdrop?: unknown;
  tidepool?: unknown;
  pinecone?: unknown;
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
  id: Batch88SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch88QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch88SectionId, label: string, surface: string, reasons: string[],
): Batch88QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch88QualityForRun(
  run: unknown, ctx: Batch88QualityContext = {},
): Batch88QualityPlan {
  const disclosures: string[] = [
    'Batch88 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch88QualitySection = !buyerDetail
    ? blocked('kingfisher_dive_splash_reveal', 'Kingfisher dive splash reveal', 'hook / creator material plan', [stakeReason])
    : section('kingfisher_dive_splash_reveal', 'Kingfisher dive splash reveal', 'hook / creator material plan',
        planKingfisherDiveSplashReveal({ ...sub(context.kingfisher), buyerDetail }));

  const q2: Batch88QualitySection = !buyerDetail
    ? blocked('snowdrop_bell_nod_reveal', 'Snowdrop bell nod reveal', 'retention / sound-off plan', [stakeReason])
    : section('snowdrop_bell_nod_reveal', 'Snowdrop bell nod reveal', 'retention / sound-off plan',
        planSnowdropBellNodReveal({ ...sub(context.snowdrop), buyerDetail }));

  const q3: Batch88QualitySection = !buyerDetail
    ? blocked('tidepool_anemone_open_reveal', 'Tidepool anemone open reveal', 'hook / saveability plan', [stakeReason])
    : section('tidepool_anemone_open_reveal', 'Tidepool anemone open reveal', 'hook / saveability plan',
        planTidepoolAnemoneOpenReveal({ ...sub(context.tidepool), buyerDetail }));

  const q4: Batch88QualitySection = !buyerDetail
    ? blocked('pinecone_scale_spread_reveal', 'Pinecone scale spread reveal', 'originality / retention plan', [stakeReason])
    : section('pinecone_scale_spread_reveal', 'Pinecone scale spread reveal', 'originality / retention plan',
        planPineconeScaleSpreadReveal({ ...sub(context.pinecone), buyerDetail }));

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
export function batch88QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch88QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch88 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch88QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch88QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch88 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch88 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch88 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch88 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
