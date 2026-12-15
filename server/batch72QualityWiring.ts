// Batch 72 part C — wire the four batch72 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch72QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because portcullis/turnstile/trapdoor/harbour-lock facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planHarbourLockGateSwingReveal,
  planPortcullisGateRiseReveal,
  planTurnstileArmRotateReveal,
  planTrapdoorPanelDropReveal,
  type StrictResult,
} from './batch72Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch72SectionId =
  | 'portcullis_gate_rise_reveal'
  | 'turnstile_arm_rotate_reveal'
  | 'trapdoor_panel_drop_reveal'
  | 'harbour_lock_gate_swing_reveal';

export interface Batch72QualitySection {
  id: Batch72SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch72QualityPlan {
  sections: Batch72QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch72QualityContext {
  portcullis?: unknown;
  turnstile?: unknown;
  trapdoor?: unknown;
  harbourLock?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch72SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch72QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch72SectionId, label: string, surface: string, reasons: string[],
): Batch72QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch72QualityForRun(
  run: unknown, ctx: Batch72QualityContext = {},
): Batch72QualityPlan {
  const disclosures: string[] = [
    'Batch72 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch72QualitySection = !buyerDetail
    ? blocked('portcullis_gate_rise_reveal', 'Portcullis gate rise reveal', 'hook / sound-off plan', [stakeReason])
    : section('portcullis_gate_rise_reveal', 'Portcullis gate rise reveal', 'hook / sound-off plan',
        planPortcullisGateRiseReveal({ ...sub(context.portcullis), buyerDetail }));

  const q2: Batch72QualitySection = !buyerDetail
    ? blocked('turnstile_arm_rotate_reveal', 'Turnstile arm rotate reveal', 'retention / creator material plan', [stakeReason])
    : section('turnstile_arm_rotate_reveal', 'Turnstile arm rotate reveal', 'retention / creator material plan',
        planTurnstileArmRotateReveal({ ...sub(context.turnstile), buyerDetail }));

  const q3: Batch72QualitySection = !buyerDetail
    ? blocked('trapdoor_panel_drop_reveal', 'Trapdoor panel drop reveal', 'originality / saveability plan', [stakeReason])
    : section('trapdoor_panel_drop_reveal', 'Trapdoor panel drop reveal', 'originality / saveability plan',
        planTrapdoorPanelDropReveal({ ...sub(context.trapdoor), buyerDetail }));

  const q4: Batch72QualitySection = !buyerDetail
    ? blocked('harbour_lock_gate_swing_reveal', 'Harbour lock gate swing reveal', 'hook / retention plan', [stakeReason])
    : section('harbour_lock_gate_swing_reveal', 'Harbour lock gate swing reveal', 'hook / retention plan',
        planHarbourLockGateSwingReveal({ ...sub(context.harbourLock), buyerDetail }));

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
export function batch72QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch72QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch72 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch72 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch72 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch72 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
