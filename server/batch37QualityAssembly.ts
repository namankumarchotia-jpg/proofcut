// Batch 37 child B — pipeline quality assembly (local only, dry).
//
// Wires the batch36 quality adapter into the generation pipeline's
// generationRepairs audit trail as ADVISORY lines only:
//   - approvalEffect is always 'none_advisory_only'; this module
//     cannot approve, block approval, post, publish, render or spend.
//   - providerCalls is always 0; no provider/network/ledger is touched.
//   - Fail-closed: any throw or corrupt plan envelope becomes one
//     disclosed block line, never a silent pass and never a pipeline
//     crash. Section-level corruption already blocks inside
//     planBatch36QualityForRun.
//   - Stake = persisted buyerDetail only (enforced by the batch36
//     adapter: the generated hook is never substituted).
//   - Licence text is carried verbatim by the caller/adapter, never
//     cleared here. No judge score or price is emitted or implied.
import {
  planBatch36QualityForRun,
  qualityDisclosuresForGenerationRepairs,
  type Batch36QualityContext,
  type Batch36QualityPlan,
} from './batch36QualityWiring';

export interface PipelineQualityAdvisory {
  /** Null only when assembly itself failed closed. */
  plan: Batch36QualityPlan | null;
  /** Advisory lines for generationRepairs (always non-empty). */
  lines: string[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
}

const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]/g;
const MAX_LINE_CHARS = 600;

/** Strip invisible/bidi controls and bound length before a line
 * enters the persisted audit trail (directives quote supplied words). */
export function sanitizeAdvisoryLine(line: unknown): string {
  if (typeof line !== 'string') return '';
  const clean = line.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
  return clean.length > MAX_LINE_CHARS ? `${clean.slice(0, MAX_LINE_CHARS - 1)}…` : clean;
}

function failedClosed(reason: string): PipelineQualityAdvisory {
  return {
    plan: null,
    lines: [
      sanitizeAdvisoryLine(
        `Batch37 quality assembly (advisory): block — ${reason}; quality plan unmeasured, ` +
        'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
      ),
    ],
    approvalEffect: 'none_advisory_only',
    publishes: false,
    providerCalls: 0,
  };
}

/**
 * Assemble the advisory quality plan for a run snapshot taken at
 * generation time (scenes/hook/buyerDetail/brain/music as they will
 * be persisted) and return generationRepairs-ready lines. Pure and
 * dry: reads only the supplied snapshot/context.
 */
export function assemblePipelineQualityAdvisory(input: {
  run: unknown;
  context?: Batch36QualityContext;
}): PipelineQualityAdvisory {
  let plan: Batch36QualityPlan;
  try {
    plan = planBatch36QualityForRun(input?.run, input?.context ?? {});
  } catch (err) {
    return failedClosed(
      `quality adapter threw (${err instanceof Error ? err.message : 'error'})`,
    );
  }
  // Defence in depth: never relay a plan whose envelope claims an
  // approval effect, publishing, provider spend, or a section count
  // other than the five wired sections.
  if (
    !plan || plan.approvalEffect !== 'none_advisory_only' ||
    plan.publishes !== false || plan.providerCalls !== 0 ||
    !Array.isArray(plan.sections) || plan.sections.length !== 5 ||
    plan.sections.some((s) => !s || !['pass', 'warn', 'block'].includes(s.verdict))
  ) {
    return failedClosed('quality adapter returned a corrupt advisory envelope');
  }
  const lines = qualityDisclosuresForGenerationRepairs(plan)
    .map(sanitizeAdvisoryLine)
    .filter(Boolean);
  if (lines.length !== 5) {
    return failedClosed('quality disclosures were incomplete');
  }
  return {
    plan,
    lines: [
      ...lines,
      'Batch37 quality assembly (advisory): dry plan only — approvalEffect none, ' +
      '0 provider calls, nothing published; stake read from buyerDetail only, ' +
      'licence carried verbatim, no score claimed.',
    ],
    approvalEffect: 'none_advisory_only',
    publishes: false,
    providerCalls: 0,
  };
}
