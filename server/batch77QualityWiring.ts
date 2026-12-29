// Batch 77 — wire the four batch77 quality options into
// the quality-plan surface, dry and advisory only (batch65
// pattern: planBatch77QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because desert/coral/bog/mycelium facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planMyceliumNetworkGlowReveal,
  planDesertRainLilyBloomReveal,
  planCoralSpawnNightReveal,
  planPeatBogSundewCloseReveal,
  type StrictResult,
} from './batch77Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch77SectionId =
  | 'desert_rain_lily_bloom_reveal'
  | 'coral_spawn_night_reveal'
  | 'peat_bog_sundew_close_reveal'
  | 'mycelium_network_glow_reveal';

export interface Batch77QualitySection {
  id: Batch77SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch77QualityPlan {
  sections: Batch77QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch77QualityContext {
  desert?: unknown;
  coral?: unknown;
  bog?: unknown;
  mycelium?: unknown;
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
  id: Batch77SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch77QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch77SectionId, label: string, surface: string, reasons: string[],
): Batch77QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch77QualityForRun(
  run: unknown, ctx: Batch77QualityContext = {},
): Batch77QualityPlan {
  const disclosures: string[] = [
    'Batch77 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = snapRec(run);
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = snapRec(ctx);
  const sub = (v: unknown): Record<string, unknown> => snapRec(v);

  const q1: Batch77QualitySection = !buyerDetail
    ? blocked('desert_rain_lily_bloom_reveal', 'Desert rain lily bloom reveal', 'hook / sound-off plan', [stakeReason])
    : section('desert_rain_lily_bloom_reveal', 'Desert rain lily bloom reveal', 'hook / sound-off plan',
        planDesertRainLilyBloomReveal({ ...sub(context.desert), buyerDetail }));

  const q2: Batch77QualitySection = !buyerDetail
    ? blocked('coral_spawn_night_reveal', 'Coral spawn night reveal', 'retention / originality plan', [stakeReason])
    : section('coral_spawn_night_reveal', 'Coral spawn night reveal', 'retention / originality plan',
        planCoralSpawnNightReveal({ ...sub(context.coral), buyerDetail }));

  const q3: Batch77QualitySection = !buyerDetail
    ? blocked('peat_bog_sundew_close_reveal', 'Peat-bog sundew close reveal', 'hook / saveability plan', [stakeReason])
    : section('peat_bog_sundew_close_reveal', 'Peat-bog sundew close reveal', 'hook / saveability plan',
        planPeatBogSundewCloseReveal({ ...sub(context.bog), buyerDetail }));

  const q4: Batch77QualitySection = !buyerDetail
    ? blocked('mycelium_network_glow_reveal', 'Mycelium network glow reveal', 'creator material / retention plan', [stakeReason])
    : section('mycelium_network_glow_reveal', 'Mycelium network glow reveal', 'creator material / retention plan',
        planMyceliumNetworkGlowReveal({ ...sub(context.mycelium), buyerDetail }));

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
export function batch77QualityAdvisoryLines(plan: unknown): string[] {
  try {
    return batch77QualityAdvisoryLinesInner(plan);
  } catch {
    return [sanitizeAdvisoryLine(
      'Batch77 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
}

function batch77QualityAdvisoryLinesInner(plan: unknown): string[] {
  const p = plan as Batch77QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(snapRec(s).verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch77 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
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
      `Batch77 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch77 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch77 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
