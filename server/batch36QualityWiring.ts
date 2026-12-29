// Batch 36 child E — wire the batch35 quality options into the
// real pipeline/UI surfaces, dry and advisory only.
//
// Surfaces (found by grep, 2026-12-14):
//   Q1 first-3s stake echo   -> hook / scene-1 plan (TimelineEditorPanel
//                               hook section + quality-plan endpoint)
//   Q2 originality 2nd use   -> material selection context: prior hooks
//                               are the creator's other runs' hooks
//   Q3 creator micro-takes   -> shot-list UI (CreatorShotListPanel
//                               optional prop; TimelineEditorPanel list)
//   Q4 sound-off ladder      -> QA / review surface (TimelineEditorPanel)
//   Q5 voice-duck rehearsal  -> audio/BGM plan (brain soundPlan intro +
//                               persisted duckingEnvelope windows/gains +
//                               music licence resolved from materials)
//
// Hard rules: advisory only — this adapter never approves, posts,
// publishes, spends, renders or calls a provider; approvalEffect is
// always 'none_advisory_only' and the human approval gate elsewhere
// is untouched. Corrupt input fails closed per section (block with
// reasons, never a throw, never a silent pass). Licence text is
// carried verbatim, never cleared. No judge score is emitted or
// implied; directives are repair advice from supplied words only.
// Owner modules (creatorReviewGate, agencyApprovalToken,
// exportManifest, costLedger, bgmArranger, distillation,
// eyesAndEars) and batch35Options.ts itself are NOT edited here.
import {
  planCreatorMicroTakes,
  planFirstThreeSeconds,
  planOriginalitySecondUse,
  planSoundOffLadder,
  planVoiceDuckRehearsal,
  strictRecordedTake,
  type FirstThreeSeconds,
  type MicroTake,
  type OriginalitySecondUse,
  type SceneLine,
  type SoundOffLadder,
  type StrictResult,
  type VoiceDuckRehearsal,
} from './batch35Options';

export type QualitySectionId =
  | 'first_three_seconds'
  | 'originality_second_use'
  | 'creator_micro_takes'
  | 'sound_off_ladder'
  | 'voice_duck_rehearsal';

export interface QualitySection<T> {
  id: QualitySectionId;
  label: string;
  verdict: 'pass' | 'warn' | 'block';
  reasons: string[];
  warnings: string[];
  value: T | null;
  /** Where this section is meant to be read in the product. */
  surface: string;
}

export interface MicroTakesSectionValue {
  takes: MicroTake[];
  totalMaxSec: number;
  /** strictRecordedTake verdicts for caller-supplied recorded takes. */
  recordedTakeChecks: Array<{
    sceneIndex: number | null;
    verdict: 'pass' | 'warn' | 'block';
    reasons: string[];
    warnings: string[];
  }>;
}

export interface Batch36QualityPlan {
  sections: [
    QualitySection<FirstThreeSeconds>,
    QualitySection<OriginalitySecondUse>,
    QualitySection<MicroTakesSectionValue>,
    QualitySection<SoundOffLadder>,
    QualitySection<VoiceDuckRehearsal>,
  ];
  /** Advisory only: this plan cannot approve, block approval, post or spend. */
  approvalEffect: 'none_advisory_only';
  publishes: false;
  providerCalls: 0;
  disclosures: string[];
}

export interface Batch36QualityContext {
  /** Creator's own prior hooks (e.g. other runs in the workspace). */
  priorHooks?: unknown;
  /** Creator-supplied second-use beat text, if any. Never invented. */
  secondUseText?: unknown;
  /** Caller-supplied recorded-take metadata to bind via strictRecordedTake. */
  recordedTakes?: unknown;
  /** Explicit BGM arrange plan; overrides the run-derived rehearsal plan. */
  bgmPlan?: unknown;
  /** Licence for the BGM track, verbatim + commercial flag as recorded. */
  bgmLicence?: { licenceNote?: unknown; commercialAllowed?: unknown };
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function section<T>(
  id: QualitySectionId, label: string, surface: string, r: StrictResult<T>,
): QualitySection<T> {
  return { id, label, surface, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings, value: r.value };
}
function blocked<T>(
  id: QualitySectionId, label: string, surface: string, reasons: string[], warnings: string[] = [],
): QualitySection<T> {
  return { id, label, surface, verdict: 'block', reasons, warnings, value: null };
}

/**
 * Map persisted ReelScene records to batch35 SceneLines. Cumulative
 * timing from durationSec; caption/spoken verbatim. Roles are NOT
 * invented from copy: scene 1 = stake (hook position), a proof_card
 * or creator-material scene = proof, last scene = payoff — a
 * structural mapping, disclosed in the plan. Anything corrupt
 * (non-finite/non-positive duration, non-string caption/voiceover,
 * >30 scenes) blocks every scene-based section instead of being
 * clamped or truncated silently.
 */
export function sceneLinesFromRun(run: unknown): { scenes: SceneLine[]; reasons: string[]; roleNote: string } {
  const roleNote =
    'Scene roles are structural, not measured: scene 1 = stake, proof_card/creator-material scene = proof, last scene = payoff.';
  if (!isRec(run)) return { scenes: [], reasons: ['run is not an object — quality plan is unmeasured, not passed'], roleNote };
  const raw = run.scenes;
  if (!Array.isArray(raw) || raw.length === 0) {
    return { scenes: [], reasons: ['run has no scenes — quality plan is unmeasured, not passed'], roleNote };
  }
  if (raw.length > 30) {
    return { scenes: [], reasons: [`run has ${raw.length} scenes (>30 planner bound) — not truncated silently; plan blocked`], roleNote };
  }
  const reasons: string[] = [];
  const scenes: SceneLine[] = [];
  let t = 0;
  raw.forEach((sc, i) => {
    if (!isRec(sc)) { reasons.push(`scene ${i + 1} is not an object`); return; }
    if (!fin(sc.durationSec) || sc.durationSec <= 0 || sc.durationSec > 600) {
      reasons.push(`scene ${i + 1} durationSec ${String(sc.durationSec)} is corrupt — timing is unmeasured`);
      return;
    }
    if (typeof sc.onScreenCaption !== 'string') { reasons.push(`scene ${i + 1} onScreenCaption is not a string`); return; }
    if (sc.voiceoverLine !== undefined && typeof sc.voiceoverLine !== 'string') {
      reasons.push(`scene ${i + 1} voiceoverLine is not a string`);
      return;
    }
    const role = i === 0 ? 'stake'
      : sc.fallbackRung === 'proof_card' || sc.fallbackRung === 'creator' ? 'proof'
      : i === raw.length - 1 ? 'payoff'
      : undefined;
    scenes.push({
      startSec: Math.round(t * 1000) / 1000,
      endSec: Math.round((t + sc.durationSec) * 1000) / 1000,
      caption: sc.onScreenCaption,
      spoken: typeof sc.voiceoverLine === 'string' ? sc.voiceoverLine : undefined,
      role,
    });
    t += sc.durationSec;
  });
  if (reasons.length) return { scenes: [], reasons, roleNote };
  return { scenes, reasons: [], roleNote };
}

function stakeTextFromRun(run: Record<string, unknown>): string | null {
  // Only the creator-supplied persisted buyerDetail counts as the
  // stake. The generated hook is never substituted for it.
  return typeof run.buyerDetail === 'string' && run.buyerDetail.trim() ? run.buyerDetail : null;
}

/**
 * Derive a dry voice-duck rehearsal plan from recorded run facts
 * only: brain soundPlan intro, total scene duration, persisted
 * duckingEnvelope voice windows/gains. dropSec is not recorded on
 * the run, so scene 2's start is used as a disclosed rehearsal
 * assumption (the pipeline's own default shape), never claimed as
 * the arranged fact. Returns null + reason when facts are absent.
 */
export function bgmRehearsalPlanFromRun(
  run: unknown, scenes: SceneLine[],
): { plan: Record<string, unknown> | null; reasons: string[]; notes: string[] } {
  if (!isRec(run)) return { plan: null, reasons: ['run is not an object'], notes: [] };
  const notes: string[] = [];
  const brain = isRec(run.brain) && isRec(run.brain.plan) ? run.brain.plan : null;
  const soundPlan = brain && isRec(brain.soundPlan) ? brain.soundPlan : null;
  const intro = soundPlan?.bgmIntro;
  if (!['tonal_buildup', 'diegetic_arc', 'straight'].includes(intro as string)) {
    return {
      plan: null,
      reasons: ['no recorded brain soundPlan.bgmIntro on this run — BGM intro is unmeasured, rehearsal not invented'],
      notes,
    };
  }
  if (!scenes.length) return { plan: null, reasons: ['no usable scenes — reel duration unmeasured'], notes };
  const totalSec = scenes[scenes.length - 1].endSec;
  const plan: Record<string, unknown> = { intro, reelDurationSec: totalSec };
  if (scenes.length > 1) {
    plan.dropSec = scenes[1].startSec;
    notes.push('dropSec is a rehearsal assumption (scene 2 start); the arranged drop is not recorded on the run');
  }
  const env = isRec(run.duckingEnvelope) ? run.duckingEnvelope : null;
  if (env) {
    if (Array.isArray(env.voiceWindows)) plan.voiceWindows = env.voiceWindows;
    if (env.envelopeGain !== undefined) plan.duckGain = env.envelopeGain;
    if (env.renderGain !== undefined) plan.renderGain = env.renderGain;
    notes.push('voice windows/gains from the persisted duckingEnvelope record (re-validated by the strict guard, not trusted)');
  } else {
    notes.push('no persisted duckingEnvelope — voice windows/gains unmeasured on this run');
  }
  const music = isRec(run.musicTrack) ? run.musicTrack : null;
  if (music && music.bpm !== undefined && music.bpm !== null) plan.bpm = music.bpm;
  return { plan, reasons: [], notes };
}

export function planBatch36QualityForRun(
  run: unknown, ctx: Batch36QualityContext = {},
): Batch36QualityPlan {
  const disclosures: string[] = [
    'Advisory dry plan only: no provider calls, no render, no approval change, nothing published. Directives are repair advice from supplied words/figures; no judge score is claimed.',
  ];
  const { scenes, reasons: sceneReasons, roleNote } = sceneLinesFromRun(run);
  disclosures.push(roleNote);
  const runRec = isRec(run) ? run : {};
  const stakeText = stakeTextFromRun(runRec);
  const stakeReason = 'no creator-supplied stake (persisted buyerDetail) on this run — the generated hook is never substituted for the creator\'s stake';

  // Q1 — first 3 seconds, hook / scene-1 plan.
  const q1: QualitySection<FirstThreeSeconds> = sceneReasons.length
    ? blocked('first_three_seconds', 'First 3 seconds (stake echo)', 'hook / scene-1 plan', sceneReasons)
    : !stakeText
      ? blocked('first_three_seconds', 'First 3 seconds (stake echo)', 'hook / scene-1 plan', [stakeReason])
      : section('first_three_seconds', 'First 3 seconds (stake echo)', 'hook / scene-1 plan',
          planFirstThreeSeconds({ stakeText, scenes }));

  // Q2 — originality second use, material-selection context.
  let q2: QualitySection<OriginalitySecondUse>;
  if (!stakeText) {
    q2 = blocked('originality_second_use', 'Originality (second use)', 'material selection', [stakeReason]);
  } else if (typeof runRec.hook !== 'string' || !runRec.hook.trim()) {
    q2 = blocked('originality_second_use', 'Originality (second use)', 'material selection',
      ['run hook is absent/corrupt — originality is unmeasured, not passed']);
  } else if (ctx.priorHooks !== undefined
    && (!Array.isArray(ctx.priorHooks) || ctx.priorHooks.length > 200
      || ctx.priorHooks.some((h) => typeof h !== 'string'))) {
    q2 = blocked('originality_second_use', 'Originality (second use)', 'material selection',
      ['priorHooks context is corrupt (must be <=200 hook strings) — duplicate check blocked, not skipped']);
  } else {
    q2 = section('originality_second_use', 'Originality (second use)', 'material selection',
      planOriginalitySecondUse({
        hookText: runRec.hook,
        stakeText,
        priorHooks: ctx.priorHooks ?? [],
        secondUseText: ctx.secondUseText,
      }));
    if (ctx.priorHooks === undefined) {
      q2.warnings.push('no prior-hooks context supplied by the caller — duplicate check unmeasured (endpoint supplies other runs\' hooks)');
    }
  }

  // Q3 — creator micro-takes, shot-list UI (+ recorded-take binding).
  let q3: QualitySection<MicroTakesSectionValue>;
  if (sceneReasons.length) {
    q3 = blocked('creator_micro_takes', 'Creator micro-takes', 'creator shot list', sceneReasons);
  } else {
    const planned = planCreatorMicroTakes({ scenes });
    if (planned.verdict === 'block' || !planned.value) {
      q3 = blocked('creator_micro_takes', 'Creator micro-takes', 'creator shot list', planned.reasons, planned.warnings);
    } else {
      const checks: MicroTakesSectionValue['recordedTakeChecks'] = [];
      const extraWarnings = [...planned.warnings];
      if (ctx.recordedTakes !== undefined) {
        if (!Array.isArray(ctx.recordedTakes) || ctx.recordedTakes.length > 12) {
          checks.push({ sceneIndex: null, verdict: 'block', reasons: ['recordedTakes must be an array (<=12) of take metadata'], warnings: [] });
        } else {
          for (const take of ctx.recordedTakes) {
            const idx = isRec(take) && Number.isInteger(take.sceneIndex) ? (take.sceneIndex as number) : null;
            const match = idx === null ? undefined : planned.value.takes.find((t) => t.sceneIndex === idx);
            if (!match) {
              checks.push({ sceneIndex: idx, verdict: 'block', reasons: [`recorded take sceneIndex ${String(idx)} matches no planned micro-take — unbound audio is not claimed`], warnings: [] });
            } else {
              const r = strictRecordedTake(take, match);
              checks.push({ sceneIndex: idx, verdict: r.verdict, reasons: r.reasons, warnings: r.warnings });
            }
          }
        }
      }
      if (isRec(runRec.guidedTake)) {
        extraWarnings.push('a guided take is bound to this run\'s script, but it carries no scene index — not claimed against any single micro-take here');
      }
      const anyCheckBlocked = checks.some((c) => c.verdict === 'block');
      q3 = {
        id: 'creator_micro_takes', label: 'Creator micro-takes', surface: 'creator shot list',
        verdict: anyCheckBlocked ? 'block' : planned.verdict,
        reasons: anyCheckBlocked ? checks.flatMap((c) => c.reasons) : [],
        warnings: extraWarnings,
        value: { takes: planned.value.takes, totalMaxSec: planned.value.totalMaxSec, recordedTakeChecks: checks },
      };
    }
  }

  // Q4 — sound-off ladder, QA / review surface.
  const q4: QualitySection<SoundOffLadder> = sceneReasons.length
    ? blocked('sound_off_ladder', 'Sound-off caption ladder', 'QA / review', sceneReasons)
    : section('sound_off_ladder', 'Sound-off caption ladder', 'QA / review',
        planSoundOffLadder({ scenes }));

  // Q5 — voice-duck rehearsal, audio/BGM plan.
  let q5: QualitySection<VoiceDuckRehearsal>;
  const licence = ctx.bgmLicence ?? {};
  if (ctx.bgmPlan !== undefined) {
    q5 = section('voice_duck_rehearsal', 'Voice-duck rehearsal', 'audio / BGM plan',
      planVoiceDuckRehearsal(ctx.bgmPlan, licence));
  } else if (sceneReasons.length) {
    q5 = blocked('voice_duck_rehearsal', 'Voice-duck rehearsal', 'audio / BGM plan', sceneReasons);
  } else {
    const derived = bgmRehearsalPlanFromRun(run, scenes);
    disclosures.push(...derived.notes.map((n) => `Voice-duck: ${n}.`));
    q5 = derived.plan
      ? section('voice_duck_rehearsal', 'Voice-duck rehearsal', 'audio / BGM plan',
          planVoiceDuckRehearsal(derived.plan, licence))
      : blocked('voice_duck_rehearsal', 'Voice-duck rehearsal', 'audio / BGM plan', derived.reasons);
  }
  if (licence.licenceNote === undefined) {
    disclosures.push('Voice-duck: no BGM licence supplied to the adapter — rights unknown, carried as such, never cleared.');
  }

  return {
    sections: [q1, q2, q3, q4, q5],
    approvalEffect: 'none_advisory_only',
    publishes: false,
    providerCalls: 0,
    disclosures,
  };
}

/**
 * Plain disclosure lines for the generationRepairs audit trail.
 * Adapter-only today: geminiPipeline assembly is not edited by this
 * child (provider path, sibling-owned); the endpoint/UI surface is
 * the live consumer. Lines state verdicts/directives, never scores.
 */
export function qualityDisclosuresForGenerationRepairs(plan: Batch36QualityPlan): string[] {
  return plan.sections.map((s) => {
    const detail = s.verdict === 'block'
      ? s.reasons.join(' ')
      : (s.value && 'directives' in s.value ? (s.value.directives as string[]).join(' ') : s.warnings.join(' '));
    return `Batch36 quality (${s.label}, advisory): ${s.verdict}${detail ? ` — ${detail}` : ''}`;
  });
}
