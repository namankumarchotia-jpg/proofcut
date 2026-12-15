/**
 * Batch 30 piece C — problem hunt + new options; batch 31 lane A
 * moved every guard to its source module and deduped this file onto
 * those exports. It is now a thin verdict translation only — no
 * validation logic lives here, so the strict read can never drift
 * from the production read:
 *  1. specialists.captionQc / beatGridPlan / lutFilter fail closed.
 *  2. knowledgeEvidence audits n agreement/plausibility/context.
 *  3. judgeRecord trims identity; blank is unrecorded.
 *  4. improvementSuggestions audits/dedupes its own signals.
 *  5. stanceDetector vetoes negated judgement/harm signals.
 * All pure/local, zero quota, licence surfaced never cleared, human
 * approval gate on (auto-publish OFF). No score movement claimed.
 */
import { captionQc, beatGridPlan, lutFilter, type CaptionCue } from './specialists';
import {
  auditKnowledgeSampleSize, classifyKnowledgeEvidence, isPlausibleKnowledgeN,
  KNOWLEDGE_N_PLAUSIBLE_MAX, type KnowledgeEvidence,
} from './knowledgeEvidence';
import {
  describeJudgeChange, normalizeJudgeIdentity, JUDGE_UNKNOWN_LABEL, type JudgeIdentity,
} from './judgeRecord';
import {
  auditSuggestionSignals, auditSuggestionState, buildImprovementSuggestions,
  type ImprovementSuggestion, type SuggestionInput, type SuggestionState,
} from './improvementSuggestions';
import { detectStanceVerdict, type StanceVerdictRead } from './stanceDetector';

export const BATCH30_OPTIONS_VERSION = 'batch30-options-v2-2026-12-14-source-fixed';
export { KNOWLEDGE_N_PLAUSIBLE_MAX };
const GATE = 'Human approval gate applies; auto-publish OFF. Zero quota (pure local audit).';
export type StrictVerdict = 'pass' | 'block' | 'unmeasured';

/* ── 1. specialists (source: captionQc / beatGridPlan / lutFilter) ── */
export interface StrictCaptionQc {
  verdict: StrictVerdict; blocks: string[]; warnings: string[];
  result: ReturnType<typeof captionQc> | null; disclosure: string;
}
export function strictCaptionQc(cues: CaptionCue[], opts?: Parameters<typeof captionQc>[1]): StrictCaptionQc {
  const result = captionQc(cues, opts);
  const blocks = result.issues.filter((i) => i.severity === 'error').map((i) => i.detail);
  const warnings = result.issues.filter((i) => i.severity === 'warn').map((i) => i.detail);
  return { verdict: blocks.length ? 'block' : 'pass', blocks, warnings, result,
    disclosure: `Caption QC fails closed at source: corrupt timing/options are errors, never a pass. ${GATE}` };
}

export interface StrictBeatGrid {
  verdict: StrictVerdict; blocks: string[]; warnings: string[];
  plan: ReturnType<typeof beatGridPlan> | null; disclosure: string;
}
export function strictBeatGridPlan(input: Parameters<typeof beatGridPlan>[0]): StrictBeatGrid {
  const plan = beatGridPlan(input);
  return { verdict: plan.blocked ? 'block' : 'pass', blocks: plan.blocks, warnings: [],
    plan: plan.blocked ? null : plan,
    disclosure: `Beat grid fails closed at source: corrupt tempo/duration blocks; no invented BPM, no silent clamp. ${GATE}` };
}

export interface StrictLutFilter {
  verdict: StrictVerdict; blocks: string[]; filter: string | null; label: string | null; disclosure: string;
}
export function strictLutFilter(presetId: string, cubePath?: string | null): StrictLutFilter {
  const built = lutFilter(presetId, cubePath);
  return { verdict: built.blocked ? 'block' : 'pass', blocks: built.blocks,
    filter: built.blocked ? null : built.filter, label: built.blocked ? null : built.label,
    disclosure: `LUT filter fails closed at source: LGPL lut3d/curves only, preset and path validated. ${GATE}` };
}

/* ── 2. knowledgeEvidence (source: auditKnowledgeSampleSize) ─────── */
export interface StrictKnowledgeEvidence {
  verdict: StrictVerdict; blocks: string[]; warnings: string[];
  evidence: KnowledgeEvidence; sources: { name: number | null; keyword: number | null; provenance: number | null };
  disclosure: string;
}
export function strictKnowledgeEvidence(entry: {
  name?: string; keywords?: string[]; whereItComesFrom?: string;
}): StrictKnowledgeEvidence {
  const audit = auditKnowledgeSampleSize(entry);
  return { verdict: audit.blocks.length ? 'block' : audit.n === null ? 'unmeasured' : 'pass',
    blocks: audit.blocks, warnings: audit.warnings,
    evidence: classifyKnowledgeEvidence(audit.n), sources: audit.sources,
    disclosure: `Knowledge evidence fails closed at source: conflicting/implausible n reads unmeasured, never promoted. ${GATE}` };
}
export function strictClassifyKnowledgeN(n: number | null | undefined): StrictKnowledgeEvidence {
  const blocks = n !== null && n !== undefined && !isPlausibleKnowledgeN(n)
    ? [`n=${n} is not a positive integer within 1..${KNOWLEDGE_N_PLAUSIBLE_MAX} (no flooring 0.5 -> n=0 suggestion)`]
    : [];
  return { verdict: blocks.length ? 'block' : n == null ? 'unmeasured' : 'pass', blocks, warnings: [],
    evidence: classifyKnowledgeEvidence(blocks.length ? null : n),
    sources: { name: null, keyword: null, provenance: null },
    disclosure: `Knowledge evidence (direct n) fails closed at source. ${GATE}` };
}

/* ── 3. judgeRecord (source: describeJudgeChange) ────────────────── */
export interface StrictJudgeComparability {
  comparable: boolean; verdict: StrictVerdict; label: string | null; disclosure: string;
}
export function strictJudgeComparability(current: JudgeIdentity, previous: JudgeIdentity): StrictJudgeComparability {
  const label = describeJudgeChange(current, previous);
  const recorded = normalizeJudgeIdentity(current).recorded && normalizeJudgeIdentity(previous).recorded;
  if (!recorded) {
    return { comparable: false, verdict: 'unmeasured', label: JUDGE_UNKNOWN_LABEL,
      disclosure: `Judge identity blank/missing on a side — scores not comparable. ${GATE}` };
  }
  return { comparable: label === null, verdict: label === null ? 'pass' : 'block', label,
    disclosure: `Judge comparability after whitespace normalisation at source; model/hash remain case-sensitive. ${GATE}` };
}

/* ── 4. improvementSuggestions (source: auditSuggestionSignals) ──── */
export interface StrictSuggestions {
  verdict: StrictVerdict; blocks: string[]; warnings: string[];
  suggestions: ImprovementSuggestion[]; disclosure: string;
}
export function strictImprovementSuggestions(input: SuggestionInput): StrictSuggestions {
  const audit = auditSuggestionSignals(input);
  if (audit.blocks.length) {
    return { verdict: 'block', blocks: audit.blocks, warnings: audit.warnings, suggestions: [],
      disclosure: `Suggestions fail closed at source: corrupt signals block the feed rather than miscounting. ${GATE}` };
  }
  return { verdict: audit.warnings.length ? 'unmeasured' : 'pass', blocks: [], warnings: audit.warnings,
    suggestions: buildImprovementSuggestions(input),
    disclosure: `Suggestions bounded/duplicate-flagged at source (batch69); corrupt export QA disclosed. Suggestions never approve/post/spend. ${GATE}` };
}
export function strictParseSuggestionState(raw: string | null | undefined): { state: SuggestionState; warnings: string[] } {
  return auditSuggestionState(raw);
}

/* ── 5. stanceDetector (source: detectStanceVerdict) ─────────────── */
export interface StrictStanceRead {
  verdict: StrictVerdict; blocks: string[]; warnings: string[];
  read: StanceVerdictRead; negatedSignal: boolean; disclosure: string;
}
export function strictStanceVerdict(text: string): StrictStanceRead {
  const read = detectStanceVerdict(text ?? '');
  const blocks: string[] = []; const warnings: string[] = [];
  if (!String(text ?? '').trim()) blocks.push('empty line — no stance to read');
  else if (read.negatedSignal && !read.verdict) {
    blocks.push('judgement/harm signal is negated in the line ("not a trap" shape) — verdict withheld at source; rewrite with an unnegated verdict or accept no-stance');
  } else if (read.negatedSignal && read.verdict) {
    warnings.push('negated judgement present, but an unnegated signal elsewhere carries the verdict');
  }
  if (read.hedged) warnings.push('hedged line — never a verdict (source veto retained)');
  if (read.keywordStuffed) warnings.push('keyword-stuffed line — never a verdict (source veto retained)');
  return { verdict: blocks.length ? 'block' : read.verdict ? 'pass' : 'unmeasured',
    blocks, warnings, read, negatedSignal: read.negatedSignal,
    disclosure: `Stance negation veto lives in the detector; negated judgement words do not count as a verdict. Heuristic read, n=1 labelling retained. ${GATE}` };
}
