// Batch 45 — wire the four batch45 quality options into the
// quality-plan surface, dry and advisory only (batch44 pattern:
// planBatch45QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because tape/lock/kettle/curtain facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planTapeMeasurePullLock,
  planCurtainOpenWindowLight,
  planPadlockClickOpenCheck,
  planKettleSteamWhistleCut,
  type StrictResult,
} from './batch45Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch45SectionId =
  | 'tape_measure_pull_lock'
  | 'padlock_click_open_check'
  | 'kettle_steam_whistle_cut'
  | 'curtain_open_window_light';

export interface Batch45QualitySection {
  id: Batch45SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch45QualityPlan {
  sections: Batch45QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch45QualityContext {
  tapeMeasure?: unknown;
  padlock?: unknown;
  kettle?: unknown;
  curtain?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch45SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch45QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch45SectionId, label: string, surface: string, reasons: string[],
): Batch45QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch45QualityForRun(
  run: unknown, ctx: Batch45QualityContext = {},
): Batch45QualityPlan {
  const disclosures: string[] = [
    'Batch45 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch45QualitySection = !buyerDetail
    ? blocked('tape_measure_pull_lock', 'Tape measure pull lock', 'hook / creator material plan', [stakeReason])
    : section('tape_measure_pull_lock', 'Tape measure pull lock', 'hook / creator material plan',
        planTapeMeasurePullLock({ ...sub(context.tapeMeasure), buyerDetail }));

  const q2: Batch45QualitySection = !buyerDetail
    ? blocked('padlock_click_open_check', 'Padlock click open check', 'sound-off / originality plan', [stakeReason])
    : section('padlock_click_open_check', 'Padlock click open check', 'sound-off / originality plan',
        planPadlockClickOpenCheck({ ...sub(context.padlock), buyerDetail }));

  const q3: Batch45QualitySection = !buyerDetail
    ? blocked('kettle_steam_whistle_cut', 'Kettle steam whistle cut', 'originality / saveability plan', [stakeReason])
    : section('kettle_steam_whistle_cut', 'Kettle steam whistle cut', 'originality / saveability plan',
        planKettleSteamWhistleCut({ ...sub(context.kettle), buyerDetail }));

  const q4: Batch45QualitySection = !buyerDetail
    ? blocked('curtain_open_window_light', 'Curtain open window light', 'creator material / hook plan', [stakeReason])
    : section('curtain_open_window_light', 'Curtain open window light', 'creator material / hook plan',
        planCurtainOpenWindowLight({ ...sub(context.curtain), buyerDetail }));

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
export function batch45QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch45QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch45 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch45 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch45 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch45 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
