// Batch 108 — wire the four batch108 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch108QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because fossa/bilby/bandicoot/wombat facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planWombatBurrowTurnReveal,
  planFossaShoulderProwlReveal,
  planBilbyEarTwitchReveal,
  planBandicootNoseSniffReveal,
  type StrictResult,
} from './batch108Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch108SectionId =
  | 'fossa_shoulder_prowl_reveal'
  | 'bilby_ear_twitch_reveal'
  | 'bandicoot_nose_sniff_reveal'
  | 'wombat_burrow_turn_reveal';

export interface Batch108QualitySection {
  id: Batch108SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch108QualityPlan {
  sections: Batch108QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch108QualityContext {
  fossa?: unknown;
  bilby?: unknown;
  bandicoot?: unknown;
  wombat?: unknown;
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
  id: Batch108SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch108QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch108SectionId, label: string, surface: string, reasons: string[],
): Batch108QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch108QualityForRun(
  run: unknown, ctx: Batch108QualityContext = {},
): Batch108QualityPlan {
  const disclosures: string[] = [
    'Batch108 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch108QualitySection = !buyerDetail
    ? blocked('fossa_shoulder_prowl_reveal', 'Fossa shoulder prowl reveal', 'hook / creator material plan', [stakeReason])
    : section('fossa_shoulder_prowl_reveal', 'Fossa shoulder prowl reveal', 'hook / creator material plan',
        planFossaShoulderProwlReveal({ ...sub(context.fossa), buyerDetail }));

  const q2: Batch108QualitySection = !buyerDetail
    ? blocked('bilby_ear_twitch_reveal', 'Bilby ear twitch reveal', 'retention / sound-off plan', [stakeReason])
    : section('bilby_ear_twitch_reveal', 'Bilby ear twitch reveal', 'retention / sound-off plan',
        planBilbyEarTwitchReveal({ ...sub(context.bilby), buyerDetail }));

  const q3: Batch108QualitySection = !buyerDetail
    ? blocked('bandicoot_nose_sniff_reveal', 'Bandicoot nose sniff reveal', 'hook / saveability plan', [stakeReason])
    : section('bandicoot_nose_sniff_reveal', 'Bandicoot nose sniff reveal', 'hook / saveability plan',
        planBandicootNoseSniffReveal({ ...sub(context.bandicoot), buyerDetail }));

  const q4: Batch108QualitySection = !buyerDetail
    ? blocked('wombat_burrow_turn_reveal', 'Wombat burrow turn reveal', 'originality / retention plan', [stakeReason])
    : section('wombat_burrow_turn_reveal', 'Wombat burrow turn reveal', 'originality / retention plan',
        planWombatBurrowTurnReveal({ ...sub(context.wombat), buyerDetail }));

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
export function batch108QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch108QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch108 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch108QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch108QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch108 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch108 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch108 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch108 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
