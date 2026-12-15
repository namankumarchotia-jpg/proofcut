// Batch 51 part C — wire the four batch51 quality options into
// the quality-plan surface, dry and advisory only (batch50
// pattern: planBatch51QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because locket/curtain/zipper/book facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planCurtainRodPullAside,
  planLocketHingeSwingOpen,
  planBookCoverFlipReveal,
  planZipperTeethPartReveal,
  type StrictResult,
} from './batch51Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch51SectionId =
  | 'locket_hinge_swing_open'
  | 'curtain_rod_pull_aside'
  | 'zipper_teeth_part_reveal'
  | 'book_cover_flip_reveal';

export interface Batch51QualitySection {
  id: Batch51SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch51QualityPlan {
  sections: Batch51QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch51QualityContext {
  locket?: unknown;
  curtain?: unknown;
  zipper?: unknown;
  book?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch51SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch51QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch51SectionId, label: string, surface: string, reasons: string[],
): Batch51QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch51QualityForRun(
  run: unknown, ctx: Batch51QualityContext = {},
): Batch51QualityPlan {
  const disclosures: string[] = [
    'Batch51 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch51QualitySection = !buyerDetail
    ? blocked('locket_hinge_swing_open', 'Locket hinge swing open', 'hook / creator material plan', [stakeReason])
    : section('locket_hinge_swing_open', 'Locket hinge swing open', 'hook / creator material plan',
        planLocketHingeSwingOpen({ ...sub(context.locket), buyerDetail }));

  const q2: Batch51QualitySection = !buyerDetail
    ? blocked('curtain_rod_pull_aside', 'Curtain rod pull aside', 'retention / saveability plan', [stakeReason])
    : section('curtain_rod_pull_aside', 'Curtain rod pull aside', 'retention / saveability plan',
        planCurtainRodPullAside({ ...sub(context.curtain), buyerDetail }));

  const q3: Batch51QualitySection = !buyerDetail
    ? blocked('zipper_teeth_part_reveal', 'Zipper teeth part reveal', 'originality / sound-off plan', [stakeReason])
    : section('zipper_teeth_part_reveal', 'Zipper teeth part reveal', 'originality / sound-off plan',
        planZipperTeethPartReveal({ ...sub(context.zipper), buyerDetail }));

  const q4: Batch51QualitySection = !buyerDetail
    ? blocked('book_cover_flip_reveal', 'Book cover flip reveal', 'creator material / hook plan', [stakeReason])
    : section('book_cover_flip_reveal', 'Book cover flip reveal', 'creator material / hook plan',
        planBookCoverFlipReveal({ ...sub(context.book), buyerDetail }));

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
export function batch51QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch51QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch51 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch51 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch51 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch51 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
