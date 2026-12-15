// Batch 79 — wire the four batch79 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch79QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because monsoon/baobab/icecave/dune facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planDuneCrestSandfallReveal,
  planMonsoonDrainSwirlReveal,
  planBaobabShadowSweepReveal,
  planIceCaveDripEchoReveal,
  type StrictResult,
} from './batch79Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch79SectionId =
  | 'monsoon_drain_swirl_reveal'
  | 'baobab_shadow_sweep_reveal'
  | 'ice_cave_drip_echo_reveal'
  | 'dune_crest_sandfall_reveal';

export interface Batch79QualitySection {
  id: Batch79SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch79QualityPlan {
  sections: Batch79QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch79QualityContext {
  monsoon?: unknown;
  baobab?: unknown;
  icecave?: unknown;
  dune?: unknown;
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
  id: Batch79SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch79QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch79SectionId, label: string, surface: string, reasons: string[],
): Batch79QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch79QualityForRun(
  run: unknown, ctx: Batch79QualityContext = {},
): Batch79QualityPlan {
  const disclosures: string[] = [
    'Batch79 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch79QualitySection = !buyerDetail
    ? blocked('monsoon_drain_swirl_reveal', 'Monsoon drain swirl reveal', 'hook / sound-off plan', [stakeReason])
    : section('monsoon_drain_swirl_reveal', 'Monsoon drain swirl reveal', 'hook / sound-off plan',
        planMonsoonDrainSwirlReveal({ ...sub(context.monsoon), buyerDetail }));

  const q2: Batch79QualitySection = !buyerDetail
    ? blocked('baobab_shadow_sweep_reveal', 'Baobab shadow sweep reveal', 'retention / originality plan', [stakeReason])
    : section('baobab_shadow_sweep_reveal', 'Baobab shadow sweep reveal', 'retention / originality plan',
        planBaobabShadowSweepReveal({ ...sub(context.baobab), buyerDetail }));

  const q3: Batch79QualitySection = !buyerDetail
    ? blocked('ice_cave_drip_echo_reveal', 'Ice cave drip echo reveal', 'hook / saveability plan', [stakeReason])
    : section('ice_cave_drip_echo_reveal', 'Ice cave drip echo reveal', 'hook / saveability plan',
        planIceCaveDripEchoReveal({ ...sub(context.icecave), buyerDetail }));

  const q4: Batch79QualitySection = !buyerDetail
    ? blocked('dune_crest_sandfall_reveal', 'Dune crest sandfall reveal', 'creator material / retention plan', [stakeReason])
    : section('dune_crest_sandfall_reveal', 'Dune crest sandfall reveal', 'creator material / retention plan',
        planDuneCrestSandfallReveal({ ...sub(context.dune), buyerDetail }));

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
export function batch79QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch79QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch79 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch79QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch79QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch79 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch79 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch79 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch79 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
