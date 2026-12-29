// Batch 113 — wire the four batch113 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch113QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because clouded leopard/sunda clouded leopard/asian golden cat/Chinese mountain cat facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planChineseMountainCatSteppeProwlReveal,
  planCloudedLeopardBranchDropReveal,
  planSundaCloudedLeopardTailSwayReveal,
  planAsianGoldenCatCoatFlashReveal,
  type StrictResult,
} from './batch113Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch113SectionId =
  | 'clouded_leopard_branch_drop_reveal'
  | 'sunda_clouded_leopard_tail_sway_reveal'
  | 'asian_golden_cat_coat_flash_reveal'
  | 'chinese_mountain_cat_steppe_prowl_reveal';

export interface Batch113QualitySection {
  id: Batch113SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch113QualityPlan {
  sections: Batch113QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch113QualityContext {
  cloudedLeopard?: unknown;
  sundaCloudedLeopard?: unknown;
  asianGoldenCat?: unknown;
  chineseMountainCat?: unknown;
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
  id: Batch113SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch113QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch113SectionId, label: string, surface: string, reasons: string[],
): Batch113QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch113QualityForRun(
  run: unknown, ctx: Batch113QualityContext = {},
): Batch113QualityPlan {
  const disclosures: string[] = [
    'Batch113 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch113QualitySection = !buyerDetail
    ? blocked('clouded_leopard_branch_drop_reveal', 'Clouded leopard branch drop reveal', 'hook / creator material plan', [stakeReason])
    : section('clouded_leopard_branch_drop_reveal', 'Clouded leopard branch drop reveal', 'hook / creator material plan',
        planCloudedLeopardBranchDropReveal({ ...sub(context.cloudedLeopard), buyerDetail }));

  const q2: Batch113QualitySection = !buyerDetail
    ? blocked('sunda_clouded_leopard_tail_sway_reveal', 'Sunda clouded leopard tail sway reveal', 'retention / sound-off plan', [stakeReason])
    : section('sunda_clouded_leopard_tail_sway_reveal', 'Sunda clouded leopard tail sway reveal', 'retention / sound-off plan',
        planSundaCloudedLeopardTailSwayReveal({ ...sub(context.sundaCloudedLeopard), buyerDetail }));

  const q3: Batch113QualitySection = !buyerDetail
    ? blocked('asian_golden_cat_coat_flash_reveal', 'Asian golden cat coat flash reveal', 'hook / saveability plan', [stakeReason])
    : section('asian_golden_cat_coat_flash_reveal', 'Asian golden cat coat flash reveal', 'hook / saveability plan',
        planAsianGoldenCatCoatFlashReveal({ ...sub(context.asianGoldenCat), buyerDetail }));

  const q4: Batch113QualitySection = !buyerDetail
    ? blocked('chinese_mountain_cat_steppe_prowl_reveal', 'Chinese mountain cat steppe prowl reveal', 'originality / retention plan', [stakeReason])
    : section('chinese_mountain_cat_steppe_prowl_reveal', 'Chinese mountain cat steppe prowl reveal', 'originality / retention plan',
        planChineseMountainCatSteppeProwlReveal({ ...sub(context.chineseMountainCat), buyerDetail }));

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
export function batch113QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch113QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch113 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch113QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch113QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch113 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch113 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch113 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch113 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
