// Batch 52 part C — wire the four batch52 quality options into
// the quality-plan surface, dry and advisory only (batch51
// pattern: planBatch52QualityForRun sections + advisory lines). This
// adapter never approves, posts, publishes, spends, renders or
// calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted.
// Caller-supplied facts only — nothing is derived from scenes,
// because envelope/kettle/umbrella/drawer facts cannot be read off a
// caption honestly; absent input blocks its section unmeasured.
// Licence text is carried verbatim, never cleared. No judge
// score is emitted or implied.
import {
  planKettleLidSteamBurst,
  planEnvelopeFlapLiftReveal,
  planDrawerSlideProofPull,
  planUmbrellaCanopyPopOpen,
  type StrictResult,
} from './batch52Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch52SectionId =
  | 'envelope_flap_lift_reveal'
  | 'kettle_lid_steam_burst'
  | 'umbrella_canopy_pop_open'
  | 'drawer_slide_proof_pull';

export interface Batch52QualitySection {
  id: Batch52SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch52QualityPlan {
  sections: Batch52QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs, one object per option. Anything
 * absent blocks its section honestly (unmeasured, not passed);
 * nothing is invented or scene-derived here. */
export interface Batch52QualityContext {
  envelope?: unknown;
  kettle?: unknown;
  umbrella?: unknown;
  drawer?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function section(
  id: Batch52SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch52QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch52SectionId, label: string, surface: string, reasons: string[],
): Batch52QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

export function planBatch52QualityForRun(
  run: unknown, ctx: Batch52QualityContext = {},
): Batch52QualityPlan {
  const disclosures: string[] = [
    'Batch52 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; declared levels/sources are not measured; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const context = isRec(ctx) ? ctx : {};
  const sub = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

  const q1: Batch52QualitySection = !buyerDetail
    ? blocked('envelope_flap_lift_reveal', 'Envelope flap lift reveal', 'hook / creator material plan', [stakeReason])
    : section('envelope_flap_lift_reveal', 'Envelope flap lift reveal', 'hook / creator material plan',
        planEnvelopeFlapLiftReveal({ ...sub(context.envelope), buyerDetail }));

  const q2: Batch52QualitySection = !buyerDetail
    ? blocked('kettle_lid_steam_burst', 'Kettle lid steam burst', 'retention / saveability plan', [stakeReason])
    : section('kettle_lid_steam_burst', 'Kettle lid steam burst', 'retention / saveability plan',
        planKettleLidSteamBurst({ ...sub(context.kettle), buyerDetail }));

  const q3: Batch52QualitySection = !buyerDetail
    ? blocked('umbrella_canopy_pop_open', 'Umbrella canopy pop open', 'originality / sound-off plan', [stakeReason])
    : section('umbrella_canopy_pop_open', 'Umbrella canopy pop open', 'originality / sound-off plan',
        planUmbrellaCanopyPopOpen({ ...sub(context.umbrella), buyerDetail }));

  const q4: Batch52QualitySection = !buyerDetail
    ? blocked('drawer_slide_proof_pull', 'Drawer slide proof pull', 'creator material / hook plan', [stakeReason])
    : section('drawer_slide_proof_pull', 'Drawer slide proof pull', 'creator material / hook plan',
        planDrawerSlideProofPull({ ...sub(context.drawer), buyerDetail }));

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
export function batch52QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch52QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 4
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch52 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch52 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 4) {
    return [sanitizeAdvisoryLine(
      'Batch52 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch52 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
