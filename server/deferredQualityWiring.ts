// Integration cycle 3 deferred techniques quality-plan wiring:
// advisory only, dry, providerCalls 0, approval gate unchanged.
// Nested under savedInstagram.deferred to avoid res.json pin churn.
import {
  commentPersonaOpenAudit, applicationContentPlan, edlBatchPlan,
  quoteSearchSourcingPlan, tellThenShowAudit, aRollLockPlan,
  nineShotCoverageAudit, sortedBarRevealPlan, twinDivergenceAudit,
  scaleLadderAudit, musicStopMuffledPlan, caseByLengthAudit,
  colourVisionAudit, sunlightPreviewPlan, scamperVariantPlan,
  morphologicalBoxPlan, pipZoomPhotoPlan, diegeticWallTextPlan,
  depthTransitionPlan, mangaPanelPlan, phoneCinematicPreset,
  relightPassPlan, DEFERRED_TECHNIQUES, DEFERRED_20261215_EVIDENCE,
} from '../src/lib/deferredTechniques20261215';

function obj(v: unknown): Record<string, any> {
  return v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, any>) : {};
}

export function planDeferredQualityForRun(input: unknown) {
  const i = obj(input);
  try {
    return {
      advisoryOnly: true, approvalEffect: 'none',
      providerCalls: 0, publishes: false,
      evidenceLabel: DEFERRED_20261215_EVIDENCE,
      techniques: DEFERRED_TECHNIQUES,
      commentPersona: commentPersonaOpenAudit(obj(i.commentPersona)),
      applicationContent: applicationContentPlan(obj(i.applicationContent)),
      edlBatch: edlBatchPlan(obj(i.edlBatch)),
      quoteSearch: quoteSearchSourcingPlan(obj(i.quoteSearch)),
      tellThenShow: tellThenShowAudit(obj(i.tellThenShow)),
      aRollLock: aRollLockPlan(obj(i.aRollLock)),
      nineShot: nineShotCoverageAudit(obj(i.nineShot)),
      sortedBars: sortedBarRevealPlan(obj(i.sortedBars)),
      twinDivergence: twinDivergenceAudit(obj(i.twinDivergence)),
      scaleLadder: scaleLadderAudit(obj(i.scaleLadder)),
      musicStop: musicStopMuffledPlan(obj(i.musicStop)),
      caseByLength: caseByLengthAudit(obj(i.caseByLength)),
      colourVision: colourVisionAudit(obj(i.colourVision)),
      sunlight: sunlightPreviewPlan(obj(i.sunlight)),
      scamper: scamperVariantPlan(obj(i.scamper)),
      morphological: morphologicalBoxPlan(obj(i.morphological)),
      pipZoom: pipZoomPhotoPlan(obj(i.pipZoom)),
      wallText: diegeticWallTextPlan(obj(i.wallText)),
      depthTransition: depthTransitionPlan(obj(i.depthTransition)),
      mangaPanel: mangaPanelPlan(obj(i.mangaPanel)),
      phoneCinematic: phoneCinematicPreset(obj(i.phoneCinematic)),
      relight: relightPassPlan(obj(i.relight)),
    };
  } catch {
    return {
      advisoryOnly: true, approvalEffect: 'none',
      providerCalls: 0, publishes: false,
      evidenceLabel: DEFERRED_20261215_EVIDENCE,
      techniques: DEFERRED_TECHNIQUES,
      blocked: 'deferred_unmeasured',
    };
  }
}
