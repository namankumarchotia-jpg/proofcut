// Batch 57 track C — wire the four batch57 quality options into
// the quality-plan surface, dry and advisory only (batch56
// pattern: planBatch57QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because toaster/bathtub/bookshelf/piano facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planPianoLidPropOpenReveal,
  planToasterLeverPopUpReveal,
  planBathtubPlugChainPullReveal,
  planBookshelfLadderSlideReveal,
  type StrictResult,
} from './batch57Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch57SectionId =
  | 'toaster_lever_pop_up_reveal'
  | 'bathtub_plug_chain_pull_reveal'
  | 'bookshelf_ladder_slide_reveal'
  | 'piano_lid_prop_open_reveal';

export interface Batch57QualitySection {
  id: Batch57SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch57QualityPlan {
  sections: Batch57QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch57QualityContext {
  toaster?: unknown;
  bathtub?: unknown;
  bookshelf?: unknown;
  piano?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch57SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch57QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch57SectionId, label: string, surface: string, reasons: string[],
): Batch57QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch57QualityForRun(
  run: unknown, ctx: Batch57QualityContext = {},
): Batch57QualityPlan {
  const disclosures: string[] = [
    'Batch57 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch57QualitySection = !buyerDetail
    ? blocked('toaster_lever_pop_up_reveal', 'Toaster lever pop-up reveal', 'hook / sound-off plan', [stakeReason])
    : section('toaster_lever_pop_up_reveal', 'Toaster lever pop-up reveal', 'hook / sound-off plan',
        planToasterLeverPopUpReveal({ ...sub(context.toaster), buyerDetail }));

  const q2: Batch57QualitySection = !buyerDetail
    ? blocked('bathtub_plug_chain_pull_reveal', 'Bathtub plug chain pull reveal', 'retention / creator material plan', [stakeReason])
    : section('bathtub_plug_chain_pull_reveal', 'Bathtub plug chain pull reveal', 'retention / creator material plan',
        planBathtubPlugChainPullReveal({ ...sub(context.bathtub), buyerDetail }));

  const q3: Batch57QualitySection = !buyerDetail
    ? blocked('bookshelf_ladder_slide_reveal', 'Bookshelf ladder slide reveal', 'originality / saveability plan', [stakeReason])
    : section('bookshelf_ladder_slide_reveal', 'Bookshelf ladder slide reveal', 'originality / saveability plan',
        planBookshelfLadderSlideReveal({ ...sub(context.bookshelf), buyerDetail }));

  const q4: Batch57QualitySection = !buyerDetail
    ? blocked('piano_lid_prop_open_reveal', 'Piano lid prop open reveal', 'hook / creator material plan', [stakeReason])
    : section('piano_lid_prop_open_reveal', 'Piano lid prop open reveal', 'hook / creator material plan',
        planPianoLidPropOpenReveal({ ...sub(context.piano), buyerDetail }));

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
export function batch57QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch57QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch57 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch57 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch57 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch57 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
