// Batch 38 worker D — wire the five batch38 quality options into
// the quality-plan surface, dry and advisory only (batch36/37
// pattern: planBatch36QualityForRun sections + batch37 assembly
// lines). This adapter never approves, posts, publishes, spends,
// renders or calls a provider; approvalEffect is always
// 'none_advisory_only' and the human approval gate elsewhere is
// untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Stake = persisted
// buyerDetail only; the generated hook is never substituted (its
// figures are still gated against buyerDetail where reused as a
// hook line). Licence text is carried verbatim, never cleared.
// No judge score is emitted or implied.
import {
  planCommentQuestionColdOpen,
  planEndCardLoopBack,
  planLocalLanguageCaptionDualTrack,
  planSilentFirstFramePoster,
  planTwoNumberTensionHook,
  type StrictResult,
} from './batch38Options';
import { sanitizeAdvisoryLine } from './batch37QualityAssembly';

export type Batch38SectionId =
  | 'comment_question_cold_open'
  | 'two_number_tension_hook'
  | 'silent_first_frame_poster'
  | 'local_language_caption_dual_track'
  | 'end_card_loop_back';

export interface Batch38QualitySection {
  id: Batch38SectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: unknown;
  surface: string;
}

export interface Batch38QualityPlan {
  sections: Batch38QualitySection[];
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

/** Caller-supplied dry inputs. Anything absent blocks its section
 * honestly (unmeasured, not passed); nothing is invented here. */
export interface Batch38QualityContext {
  suppliedComments?: unknown;
  chosenCommentIndex?: unknown;
  commentAnswerScene?: unknown;
  /** Overrides the scene-1 caption as the two-number hook line. */
  twoNumberHookLine?: unknown;
  poster?: unknown;
  dualTrack?: unknown;
  endCard?: unknown;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function section(
  id: Batch38SectionId, label: string, surface: string, r: StrictResult<unknown>,
): Batch38QualitySection {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked(
  id: Batch38SectionId, label: string, surface: string, reasons: string[],
): Batch38QualitySection {
  return { id, label, surface, verdict: 'block', reasons, warnings: [], value: null };
}

interface SceneFact { caption: string; durationSec: number }

/** Scene facts from the persisted run; corrupt scenes block the
 * scene-derived sections instead of being clamped silently. */
function sceneFacts(run: Record<string, unknown>): { scenes: SceneFact[]; reasons: string[] } {
  const raw = run.scenes;
  if (!Array.isArray(raw) || raw.length === 0) {
    return { scenes: [], reasons: ['run has no scenes — batch38 scene-derived sections are unmeasured, not passed'] };
  }
  if (raw.length > 30) {
    return { scenes: [], reasons: [`run has ${raw.length} scenes (>30 planner bound) — not truncated silently; sections blocked`] };
  }
  const reasons: string[] = [];
  const scenes: SceneFact[] = [];
  raw.forEach((sc, i) => {
    if (!isRec(sc)) { reasons.push(`scene ${i + 1} is not an object`); return; }
    if (!fin(sc.durationSec) || sc.durationSec <= 0 || sc.durationSec > 600) {
      reasons.push(`scene ${i + 1} durationSec ${String(sc.durationSec)} is corrupt — timing is unmeasured`);
      return;
    }
    if (typeof sc.onScreenCaption !== 'string') {
      reasons.push(`scene ${i + 1} onScreenCaption is not a string`);
      return;
    }
    scenes.push({ caption: sc.onScreenCaption, durationSec: sc.durationSec });
  });
  return reasons.length ? { scenes: [], reasons } : { scenes, reasons: [] };
}

export function planBatch38QualityForRun(
  run: unknown, ctx: Batch38QualityContext = {},
): Batch38QualityPlan {
  const disclosures: string[] = [
    'Batch38 advisory dry plan only: no provider calls, no render, no approval change, nothing published. Stake read from buyerDetail only; licence carried verbatim; no judge score is claimed.',
  ];
  const runRec = isRec(run) ? run : {};
  const buyerDetail = typeof runRec.buyerDetail === 'string' && runRec.buyerDetail.trim()
    ? runRec.buyerDetail : undefined;
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';
  const { scenes, reasons: sceneReasons } = sceneFacts(runRec);
  const context = isRec(ctx) ? ctx : {};

  // Q1 — comment cold open: supplied comments only, never derived.
  const q1: Batch38QualitySection = !buyerDetail
    ? blocked('comment_question_cold_open', 'Comment-question cold open', 'hook / scene-1 plan', [stakeReason])
    : section('comment_question_cold_open', 'Comment-question cold open', 'hook / scene-1 plan',
        planCommentQuestionColdOpen({
          buyerDetail,
          suppliedComments: context.suppliedComments,
          chosenIndex: context.chosenCommentIndex,
          answerScene: context.commentAnswerScene,
        }));

  // Q2 — two-number tension: caller hook line, else scene-1 caption
  // (figures gated against buyerDetail either way).
  const hookLine = context.twoNumberHookLine !== undefined
    ? context.twoNumberHookLine
    : scenes[0]?.caption;
  const q2: Batch38QualitySection = !buyerDetail
    ? blocked('two_number_tension_hook', 'Two-number tension hook', 'hook / scene-1 plan', [stakeReason])
    : context.twoNumberHookLine === undefined && sceneReasons.length
      ? blocked('two_number_tension_hook', 'Two-number tension hook', 'hook / scene-1 plan', sceneReasons)
      : section('two_number_tension_hook', 'Two-number tension hook', 'hook / scene-1 plan',
          planTwoNumberTensionHook({ buyerDetail, hookLine }));

  // Q3 — silent poster: caller-supplied frame facts only.
  const poster = isRec(context.poster) ? context.poster : {};
  const q3: Batch38QualitySection = !buyerDetail
    ? blocked('silent_first_frame_poster', 'Silent first-frame poster', 'QA / review', [stakeReason])
    : section('silent_first_frame_poster', 'Silent first-frame poster', 'QA / review',
        planSilentFirstFramePoster({ buyerDetail, ...poster }));

  // Q4 — dual-track captions: caller-supplied pairs only.
  const dual = isRec(context.dualTrack) ? context.dualTrack : {};
  const q4: Batch38QualitySection = !buyerDetail
    ? blocked('local_language_caption_dual_track', 'Local-language caption dual track', 'QA / review', [stakeReason])
    : section('local_language_caption_dual_track', 'Local-language caption dual track', 'QA / review',
        planLocalLanguageCaptionDualTrack({ buyerDetail, ...dual }));

  // Q5 — end-card loop-back: caller end card, else last caption +
  // its recorded duration as the hold (blocked honestly if the
  // recorded hold is outside 0.8-2.0s).
  const end = isRec(context.endCard) ? context.endCard : {};
  const q5: Batch38QualitySection = !buyerDetail
    ? blocked('end_card_loop_back', 'End-card loop-back', 'timeline / end card', [stakeReason])
    : sceneReasons.length
      ? blocked('end_card_loop_back', 'End-card loop-back', 'timeline / end card', sceneReasons)
      : section('end_card_loop_back', 'End-card loop-back', 'timeline / end card',
          planEndCardLoopBack({
            buyerDetail,
            openingCaption: scenes[0].caption,
            endCardText: end.endCardText !== undefined ? end.endCardText : scenes[scenes.length - 1].caption,
            holdSec: end.holdSec !== undefined ? end.holdSec : scenes[scenes.length - 1].durationSec,
          }));
  if (context.endCard === undefined && !sceneReasons.length) {
    disclosures.push('End-card: derived from the last scene caption/duration as recorded; supply endCard {endCardText, holdSec} to plan a dedicated card.');
  }

  return {
    sections: [q1, q2, q3, q4, q5],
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
export function batch38QualityAdvisoryLines(plan: unknown): string[] {
  const p = plan as Batch38QualityPlan | null;
  if (
    !isRec(p) || p.approvalEffect !== 'none_advisory_only'
    || p.publishes !== false || p.providerCalls !== 0
    || !Array.isArray(p.sections) || p.sections.length !== 5
    || p.sections.some((s) => !isRec(s) || !['pass', 'warn', 'block'].includes(s.verdict as string))
  ) {
    return [sanitizeAdvisoryLine(
      'Batch38 quality (advisory): block — corrupt advisory envelope; quality plan unmeasured, ' +
      'not passed. Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  const lines = p.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : [...s.warnings,
          ...(isRec(s.value) && Array.isArray(s.value.steps) ? (s.value.steps as string[]) : [])].join(' ');
    return sanitizeAdvisoryLine(
      `Batch38 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`,
    );
  }).filter(Boolean);
  if (lines.length !== 5) {
    return [sanitizeAdvisoryLine(
      'Batch38 quality (advisory): block — quality disclosures were incomplete; not passed. ' +
      'Approval gate unchanged, nothing published, 0 provider calls.',
    )];
  }
  return [
    ...lines,
    'Batch38 quality assembly (advisory): dry plan only — approvalEffect none, ' +
    '0 provider calls, nothing published; stake read from buyerDetail only, ' +
    'licence carried verbatim, no score claimed.',
  ];
}
