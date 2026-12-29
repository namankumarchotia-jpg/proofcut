// Batch 58 track B — wire the four batch58 quality options into
// the quality-plan surface, dry and advisory only (batch57
// pattern: planBatch58QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because fridge/shower/record-sleeve/mailbox facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planMailboxFlagFlipUpReveal,
  planFridgeDoorSealPeelReveal,
  planShowerCurtainRingSlideReveal,
  planRecordSleeveSlideOutReveal,
  type StrictResult,
} from './batch58Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch58SectionId =
  | 'fridge_door_seal_peel_reveal'
  | 'shower_curtain_ring_slide_reveal'
  | 'record_sleeve_slide_out_reveal'
  | 'mailbox_flag_flip_up_reveal';

export interface Batch58QualitySection {
  id: Batch58SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch58QualityPlan {
  sections: Batch58QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch58QualityContext {
  fridge?: unknown;
  shower?: unknown;
  recordSleeve?: unknown;
  mailbox?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch58SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch58QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch58SectionId, label: string, surface: string, reasons: string[],
): Batch58QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch58QualityForRun(
  run: unknown, ctx: Batch58QualityContext = {},
): Batch58QualityPlan {
  const disclosures: string[] = [
    'Batch58 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch58QualitySection = !buyerDetail
    ? blocked('fridge_door_seal_peel_reveal', 'Fridge door seal peel reveal', 'hook / sound-off plan', [stakeReason])
    : section('fridge_door_seal_peel_reveal', 'Fridge door seal peel reveal', 'hook / sound-off plan',
        planFridgeDoorSealPeelReveal({ ...sub(context.fridge), buyerDetail }));

  const q2: Batch58QualitySection = !buyerDetail
    ? blocked('shower_curtain_ring_slide_reveal', 'Shower curtain ring slide reveal', 'retention / creator material plan', [stakeReason])
    : section('shower_curtain_ring_slide_reveal', 'Shower curtain ring slide reveal', 'retention / creator material plan',
        planShowerCurtainRingSlideReveal({ ...sub(context.shower), buyerDetail }));

  const q3: Batch58QualitySection = !buyerDetail
    ? blocked('record_sleeve_slide_out_reveal', 'Record sleeve slide-out reveal', 'originality / saveability plan', [stakeReason])
    : section('record_sleeve_slide_out_reveal', 'Record sleeve slide-out reveal', 'originality / saveability plan',
        planRecordSleeveSlideOutReveal({ ...sub(context.recordSleeve), buyerDetail }));

  const q4: Batch58QualitySection = !buyerDetail
    ? blocked('mailbox_flag_flip_up_reveal', 'Mailbox flag flip-up reveal', 'hook / creator material plan', [stakeReason])
    : section('mailbox_flag_flip_up_reveal', 'Mailbox flag flip-up reveal', 'hook / creator material plan',
        planMailboxFlagFlipUpReveal({ ...sub(context.mailbox), buyerDetail }));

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
export function batch58QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch58QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch58 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch58 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch58 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch58 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
