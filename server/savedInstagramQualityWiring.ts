// Saved-Instagram integration (15 Dec 2026) quality-plan wiring:
// advisory only, dry, no provider calls, approval gate unchanged.
import {
  desireHookAudit, emotionFirstShotPlan, authorityLadderAudit,
  ownWinnersPatternPlan, tonalPadKeyCheck, storyDiamondAudit,
  threeMoveAttentionArcCheck, wordTriggerEffectMap,
  humanizerPhrasePass, outlierRatioMiningPlan,
  SAVED_INSTAGRAM_TECHNIQUES, SAVED_IG_20261215_EVIDENCE,
} from '../src/lib/savedInstagramIntegration20261215';
import { planDeferredQualityForRun } from './deferredQualityWiring';

function obj(v: unknown): Record<string, any> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, any>) : {};
}

export function planSavedInstagramQualityForRun(
  _run: unknown, input: unknown,
) {
  const i = obj(input);
  try {
    return {
      advisoryOnly: true, approvalEffect: 'none',
      providerCalls: 0, publishes: false,
      evidenceLabel: SAVED_IG_20261215_EVIDENCE,
      techniques: SAVED_INSTAGRAM_TECHNIQUES,
      desireHook: desireHookAudit(obj(i.desireHook) as any),
      emotionFirst: emotionFirstShotPlan(obj(i.emotionFirst) as any),
      authorityLadder: authorityLadderAudit(obj(i.authorityLadder) as any),
      ownWinners: ownWinnersPatternPlan(obj(i.ownWinners) as any),
      tonalPads: tonalPadKeyCheck(obj(i.tonalPads) as any),
      storyDiamond: storyDiamondAudit(obj(i.storyDiamond) as any),
      attentionArc: threeMoveAttentionArcCheck(obj(i.attentionArc) as any),
      wordTriggers: wordTriggerEffectMap(obj(i.wordTriggers) as any),
      humanizer: humanizerPhrasePass(obj(i.humanizer) as any),
      outlierRatio: outlierRatioMiningPlan(obj(i.outlierRatio) as any),
      deferred: planDeferredQualityForRun(obj(i.deferred)),
    };
  } catch {
    return {
      advisoryOnly: true, approvalEffect: 'none',
      providerCalls: 0, publishes: false,
      evidenceLabel: SAVED_IG_20261215_EVIDENCE,
      techniques: SAVED_INSTAGRAM_TECHNIQUES,
      blocked: 'saved_instagram_unmeasured',
    };
  }
}
