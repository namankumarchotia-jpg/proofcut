// Batch 47 — wire the four batch47 quality options into the
// quality-plan surface, dry and advisory only (batch46 pattern:
// planBatch47QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because lamp/notebook/mug/backpack facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planDeskLampClickGlow,
  planBackpackZipCloseCheck,
  planNotebookSpiralClose,
  planMugSteamRiseCheck,
  type StrictResult,
} from './batch47Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch47SectionId =
  | 'desk_lamp_click_glow'
  | 'notebook_spiral_close'
  | 'mug_steam_rise_check'
  | 'backpack_zip_close_check';

export interface Batch47QualitySection {
  id: Batch47SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch47QualityPlan {
  sections: Batch47QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch47QualityContext {
  lamp?: unknown;
  notebook?: unknown;
  mug?: unknown;
  backpack?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch47SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch47QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch47SectionId, label: string, surface: string, reasons: string[],
): Batch47QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch47QualityForRun(
  run: unknown, ctx: Batch47QualityContext = {},
): Batch47QualityPlan {
  const disclosures: string[] = [
    'Batch47 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch47QualitySection = !buyerDetail
    ? blocked('desk_lamp_click_glow', 'Desk lamp click glow', 'hook / creator material plan', [stakeReason])
    : section('desk_lamp_click_glow', 'Desk lamp click glow', 'hook / creator material plan',
        planDeskLampClickGlow({ ...sub(context.lamp), buyerDetail }));

  const q2: Batch47QualitySection = !buyerDetail
    ? blocked('notebook_spiral_close', 'Notebook spiral close', 'sound-off / originality plan', [stakeReason])
    : section('notebook_spiral_close', 'Notebook spiral close', 'sound-off / originality plan',
        planNotebookSpiralClose({ ...sub(context.notebook), buyerDetail }));

  const q3: Batch47QualitySection = !buyerDetail
    ? blocked('mug_steam_rise_check', 'Mug steam rise check', 'originality / saveability plan', [stakeReason])
    : section('mug_steam_rise_check', 'Mug steam rise check', 'originality / saveability plan',
        planMugSteamRiseCheck({ ...sub(context.mug), buyerDetail }));

  const q4: Batch47QualitySection = !buyerDetail
    ? blocked('backpack_zip_close_check', 'Backpack zip close check', 'creator material / hook plan', [stakeReason])
    : section('backpack_zip_close_check', 'Backpack zip close check', 'creator material / hook plan',
        planBackpackZipCloseCheck({ ...sub(context.backpack), buyerDetail }));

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
export function batch47QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch47QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch47 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch47 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch47 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch47 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
