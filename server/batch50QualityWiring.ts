// Batch 50 part C — wire the four batch50 quality options into
// the quality-plan surface, dry and advisory only (batch49
// pattern: planBatch50QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because envelope/drawer/blind/toolbox facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planWindowBlindTiltOpen,
  planEnvelopeSealTearOpen,
  planToolboxLatchFlipOpen,
  planDrawerSlideOutProof,
  type StrictResult,
} from './batch50Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch50SectionId =
  | 'envelope_seal_tear_open'
  | 'drawer_slide_out_proof'
  | 'window_blind_tilt_open'
  | 'toolbox_latch_flip_open';

export interface Batch50QualitySection {
  id: Batch50SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch50QualityPlan {
  sections: Batch50QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch50QualityContext {
  envelope?: unknown;
  drawer?: unknown;
  blind?: unknown;
  toolbox?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch50SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch50QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch50SectionId, label: string, surface: string, reasons: string[],
): Batch50QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch50QualityForRun(
  run: unknown, ctx: Batch50QualityContext = {},
): Batch50QualityPlan {
  const disclosures: string[] = [
    'Batch50 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch50QualitySection = !buyerDetail
    ? blocked('envelope_seal_tear_open', 'Envelope seal tear open', 'hook / creator material plan', [stakeReason])
    : section('envelope_seal_tear_open', 'Envelope seal tear open', 'hook / creator material plan',
        planEnvelopeSealTearOpen({ ...sub(context.envelope), buyerDetail }));

  const q2: Batch50QualitySection = !buyerDetail
    ? blocked('drawer_slide_out_proof', 'Drawer slide out proof', 'originality / sound-off plan', [stakeReason])
    : section('drawer_slide_out_proof', 'Drawer slide out proof', 'originality / sound-off plan',
        planDrawerSlideOutProof({ ...sub(context.drawer), buyerDetail }));

  const q3: Batch50QualitySection = !buyerDetail
    ? blocked('window_blind_tilt_open', 'Window blind tilt open', 'retention / saveability plan', [stakeReason])
    : section('window_blind_tilt_open', 'Window blind tilt open', 'retention / saveability plan',
        planWindowBlindTiltOpen({ ...sub(context.blind), buyerDetail }));

  const q4: Batch50QualitySection = !buyerDetail
    ? blocked('toolbox_latch_flip_open', 'Toolbox latch flip open', 'creator material / hook plan', [stakeReason])
    : section('toolbox_latch_flip_open', 'Toolbox latch flip open', 'creator material / hook plan',
        planToolboxLatchFlipOpen({ ...sub(context.toolbox), buyerDetail }));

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
export function batch50QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch50QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch50 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch50 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch50 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch50 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
