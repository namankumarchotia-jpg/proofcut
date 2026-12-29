// Batch 86 — wire the four batch86 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch86QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because axolotl/quokka/narwhal/pangolin facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planPangolinScaleUnfurlReveal,
  planAxolotlGillFlutterReveal,
  planQuokkaDawnGrazeReveal,
  planNarwhalIceLeadReveal,
  type StrictResult,
} from './batch86Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch86SectionId =
  | 'axolotl_gill_flutter_reveal'
  | 'quokka_dawn_graze_reveal'
  | 'narwhal_ice_lead_reveal'
  | 'pangolin_scale_unfurl_reveal';

export interface Batch86QualitySection {
  id: Batch86SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch86QualityPlan {
  sections: Batch86QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch86QualityContext {
  axolotl?: unknown;
  quokka?: unknown;
  narwhal?: unknown;
  pangolin?: unknown;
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
  id: Batch86SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch86QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch86SectionId, label: string, surface: string, reasons: string[],
): Batch86QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch86QualityForRun(
  run: unknown, ctx: Batch86QualityContext = {},
): Batch86QualityPlan {
  const disclosures: string[] = [
    'Batch86 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch86QualitySection = !buyerDetail
    ? blocked('axolotl_gill_flutter_reveal', 'Axolotl gill flutter reveal', 'hook / sound-off plan', [stakeReason])
    : section('axolotl_gill_flutter_reveal', 'Axolotl gill flutter reveal', 'hook / sound-off plan',
        planAxolotlGillFlutterReveal({ ...sub(context.axolotl), buyerDetail }));

  const q2: Batch86QualitySection = !buyerDetail
    ? blocked('quokka_dawn_graze_reveal', 'Quokka dawn graze reveal', 'retention / originality plan', [stakeReason])
    : section('quokka_dawn_graze_reveal', 'Quokka dawn graze reveal', 'retention / originality plan',
        planQuokkaDawnGrazeReveal({ ...sub(context.quokka), buyerDetail }));

  const q3: Batch86QualitySection = !buyerDetail
    ? blocked('narwhal_ice_lead_reveal', 'Narwhal ice lead reveal', 'hook / saveability plan', [stakeReason])
    : section('narwhal_ice_lead_reveal', 'Narwhal ice lead reveal', 'hook / saveability plan',
        planNarwhalIceLeadReveal({ ...sub(context.narwhal), buyerDetail }));

  const q4: Batch86QualitySection = !buyerDetail
    ? blocked('pangolin_scale_unfurl_reveal', 'Pangolin scale unfurl reveal', 'creator material / retention plan', [stakeReason])
    : section('pangolin_scale_unfurl_reveal', 'Pangolin scale unfurl reveal', 'creator material / retention plan',
        planPangolinScaleUnfurlReveal({ ...sub(context.pangolin), buyerDetail }));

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
export function batch86QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch86QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch86 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch86QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch86QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch86 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch86 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch86 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch86 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
