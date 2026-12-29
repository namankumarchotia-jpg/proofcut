// Batch 109 — wire the four batch109 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch109QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because tenrec/desman/hirola/dibbler facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planDibblerTailFlickReveal,
  planTenrecSpineBristleReveal,
  planDesmanTrunkDipReveal,
  planHirolaHornTurnReveal,
  type StrictResult,
} from './batch109Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch109SectionId =
  | 'tenrec_spine_bristle_reveal'
  | 'desman_trunk_dip_reveal'
  | 'hirola_horn_turn_reveal'
  | 'dibbler_tail_flick_reveal';

export interface Batch109QualitySection {
  id: Batch109SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch109QualityPlan {
  sections: Batch109QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch109QualityContext {
  tenrec?: unknown;
  desman?: unknown;
  hirola?: unknown;
  dibbler?: unknown;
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
  id: Batch109SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch109QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch109SectionId, label: string, surface: string, reasons: string[],
): Batch109QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch109QualityForRun(
  run: unknown, ctx: Batch109QualityContext = {},
): Batch109QualityPlan {
  const disclosures: string[] = [
    'Batch109 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch109QualitySection = !buyerDetail
    ? blocked('tenrec_spine_bristle_reveal', 'Tenrec spine bristle reveal', 'hook / creator material plan', [stakeReason])
    : section('tenrec_spine_bristle_reveal', 'Tenrec spine bristle reveal', 'hook / creator material plan',
        planTenrecSpineBristleReveal({ ...sub(context.tenrec), buyerDetail }));

  const q2: Batch109QualitySection = !buyerDetail
    ? blocked('desman_trunk_dip_reveal', 'Desman trunk dip reveal', 'retention / sound-off plan', [stakeReason])
    : section('desman_trunk_dip_reveal', 'Desman trunk dip reveal', 'retention / sound-off plan',
        planDesmanTrunkDipReveal({ ...sub(context.desman), buyerDetail }));

  const q3: Batch109QualitySection = !buyerDetail
    ? blocked('hirola_horn_turn_reveal', 'Hirola horn turn reveal', 'hook / saveability plan', [stakeReason])
    : section('hirola_horn_turn_reveal', 'Hirola horn turn reveal', 'hook / saveability plan',
        planHirolaHornTurnReveal({ ...sub(context.hirola), buyerDetail }));

  const q4: Batch109QualitySection = !buyerDetail
    ? blocked('dibbler_tail_flick_reveal', 'Dibbler tail flick reveal', 'originality / retention plan', [stakeReason])
    : section('dibbler_tail_flick_reveal', 'Dibbler tail flick reveal', 'originality / retention plan',
        planDibblerTailFlickReveal({ ...sub(context.dibbler), buyerDetail }));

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
export function batch109QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch109QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch109 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch109QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch109QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch109 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch109 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch109 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch109 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
