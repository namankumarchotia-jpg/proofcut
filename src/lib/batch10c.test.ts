import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  GUIDED_COUNTDOWN_SEC,
  assessGuidedMarksAlignment,
  assessGuidedTakeAlignment,
  buildGuidedRecordingPlan,
  estimateGuidedDrift,
  guidedCountdownState,
  guidedReadiness,
  guidedRetakeGuidance,
  guidedTeleprompterState,
} from './guidedRecording';
import {
  TEXT_CARD_RULE_SEGMENTS,
  isTextCardScene,
  relativeLuminance,
  textCardNightComfort,
  textCardRuleFilledSegments,
  textCardRuleFilledSegmentsAtElapsed,
  textCardScaleAt,
  textCardScaledLayout,
  textCardTreatmentState,
} from './textCardTreatment';

// Batch 10 lane C: guided re-record readiness (one-sitting
// teleprompter) + night-comfort text-card live use / parity.

const LINES = ['First line here now.', 'Second line follows it.', 'Third line ends it.'];
const plan = () => buildGuidedRecordingPlan({ lines: LINES, durationsSec: [2.4, 2.4, 2.4] });

describe('batch10c guided countdown + teleprompter', () => {
  it('countdown displays 3-2-1-Go and never goes negative', () => {
    assert.equal(GUIDED_COUNTDOWN_SEC, 3);
    assert.deepEqual(guidedCountdownState(0), { phase: 'countdown', remainingSec: 3, display: 3 });
    assert.equal(guidedCountdownState(1.2).display, 2);
    assert.equal(guidedCountdownState(2.9).display, 1);
    assert.deepEqual(guidedCountdownState(3), { phase: 'go', remainingSec: 0, display: 'Go' });
    assert.equal(guidedCountdownState(99).phase, 'go');
    assert.equal(guidedCountdownState(-5).display, 3);
  });

  it('teleprompter: current, next-line preview, progress, pause, done', () => {
    const p = plan(); // cues 0-2.4 (+0.5 pause), 2.9-5.3 (+0.5), 5.8-8.2
    const start = guidedTeleprompterState(p, 0);
    assert.equal(start.phase, 'reading');
    assert.equal(start.currentIndex, 0);
    assert.equal(start.next?.line, LINES[1]);
    assert.equal(start.overallProgress, 0);
    assert.equal(start.remainingSec, 8.2);

    const pause = guidedTeleprompterState(p, 2.6);
    assert.equal(pause.phase, 'pause');
    assert.equal(pause.currentIndex, 0);
    assert.equal(pause.nextIndex, 1);
    assert.equal(pause.pauseRemainingSec, 0.3);

    const mid = guidedTeleprompterState(p, 4.1);
    assert.equal(mid.currentIndex, 1);
    assert.equal(mid.lineProgress, 0.5);
    assert.ok(Math.abs(mid.overallProgress - 0.5) < 0.01);

    const done = guidedTeleprompterState(p, 8.2);
    assert.equal(done.phase, 'done');
    assert.equal(done.next, null);
    assert.equal(done.overallProgress, 1);
    assert.equal(done.remainingSec, 0);

    // Manual advance wins over the clock (prompt never fights reader).
    const manual = guidedTeleprompterState(p, 1, { manualIndex: 2 });
    assert.equal(manual.currentIndex, 2);
    assert.equal(manual.phase, 'reading');

    assert.equal(guidedTeleprompterState(buildGuidedRecordingPlan({ lines: [] }), 0).phase, 'empty');
  });
});

describe('batch10c drift estimate + retake guidance', () => {
  it('no marks and no manual advance: drift honestly unknown, not 0', () => {
    const d = estimateGuidedDrift(plan(), { elapsedSec: 4 });
    assert.equal(d.basis, 'none');
    assert.equal(d.currentDriftSec, null);
    assert.equal(d.status, 'unknown');
    assert.match(d.guidance, /tap Next line/);
  });

  it('line marks give per-line drift and status bands', () => {
    const onCue = estimateGuidedDrift(plan(), { elapsedSec: 6, lineStartMarksSec: [0, 3.1, 5.6] });
    assert.equal(onCue.basis, 'line-marks');
    assert.deepEqual(onCue.perLineDriftSec, [0, 0.2, -0.2]);
    assert.equal(onCue.status, 'on-cue');
    assert.equal(onCue.maxAbsDriftSec, 0.2);

    const behind = estimateGuidedDrift(plan(), { elapsedSec: 4, lineStartMarksSec: [0, 3.9] });
    assert.equal(behind.currentDriftSec, 1);
    assert.equal(behind.status, 'drifting');
    assert.match(behind.guidance, /shorten the silent pause/);

    const ahead = estimateGuidedDrift(plan(), { elapsedSec: 2, lineStartMarksSec: [0, 1.9] });
    assert.equal(ahead.currentDriftSec, -1);
    assert.match(ahead.guidance, /Hold the full silent pause/);

    const lost = estimateGuidedDrift(plan(), { elapsedSec: 6, lineStartMarksSec: [0, 4.9] });
    assert.equal(lost.status, 'retake-advised');
    assert.match(lost.guidance, /Restart the take/);
  });

  it('manual advance off-cue is itself a drift mark', () => {
    const d = estimateGuidedDrift(plan(), { elapsedSec: 1.9, manualIndex: 1 });
    assert.equal(d.basis, 'manual-advance');
    assert.equal(d.currentDriftSec, -1);
  });

  it('retake guidance never fakes a per-line splice', () => {
    assert.equal(
      guidedRetakeGuidance({ currentIndex: 0, totalLines: 3, currentDriftSec: 0.2 }).action,
      'keep-going',
    );
    assert.equal(
      guidedRetakeGuidance({ currentIndex: 1, totalLines: 3, currentDriftSec: 1 }).action,
      'resync-at-pause',
    );
    const restart = guidedRetakeGuidance({ currentIndex: 2, totalLines: 3, currentDriftSec: 2 });
    assert.equal(restart.action, 'restart-take');
    assert.match(restart.message, /single lines cannot be spliced/);
  });

  it('readiness: blockers vs warnings, sitting estimate includes countdown', () => {
    const ready = guidedReadiness({ lines: LINES, durationsSec: [2.4, 2.4, 2.4] });
    assert.equal(ready.ready, true);
    assert.equal(ready.totalTargetSec, 8.2);
    assert.equal(ready.estimatedSittingSec, 11.2);

    assert.equal(guidedReadiness({ lines: [] }).ready, false);
    assert.match(guidedReadiness({ lines: [] }).blockers[0], /No script lines/);
    assert.equal(guidedReadiness({ lines: LINES, micBlocked: true }).ready, false);

    const stale = guidedReadiness({ lines: LINES, takeStale: true });
    assert.equal(stale.ready, true);
    assert.match(stale.warnings.join(' '), /stale/);

    const longLine = guidedReadiness({ lines: ['word '.repeat(30).trim()] });
    assert.match(longLine.warnings.join(' '), /one breath/);
  });

  it('proof bridge: marks judged by the existing alignment helper', () => {
    const good = assessGuidedMarksAlignment(plan(), [0, 3.1, 5.6]);
    assert.equal(good.markedLines, 3);
    assert.equal(good.withinTarget, true);
    assert.equal(good.maxAbsDriftSec, 0.2);
    assert.match(good.note, /server alignment on upload is authoritative/);
    // Same verdict the existing helper gives on the same drift.
    assert.equal(
      good.withinTarget,
      assessGuidedTakeAlignment([{ driftSec: 0 }, { driftSec: 0.2 }, { driftSec: -0.2 }]).withinTarget,
    );

    const bad = assessGuidedMarksAlignment(plan(), [0, 4.5, 7]);
    assert.equal(bad.withinTarget, false);
    assert.equal(bad.maxAbsDriftSec, 1.6);

    const none = assessGuidedMarksAlignment(plan(), []);
    assert.equal(none.markedLines, 0);
    assert.match(none.note, /no drift estimate exists/);
  });
});

describe('batch10c text-card live use + parity', () => {
  it('isTextCardScene catches every marker, including intent-only', () => {
    assert.equal(isTextCardScene({ visualSourceType: 'text_card' }), true);
    assert.equal(isTextCardScene({ fallbackRung: 'text_card' }), true);
    // The live gap: script-marked / older runs carrying only intent.
    assert.equal(isTextCardScene({ visualIntent: 'textCard' }), true);
    assert.equal(isTextCardScene({ visualSourceType: 'licensed_stock', visualIntent: 'literal' }), false);
    assert.equal(isTextCardScene({}), false);
    assert.equal(isTextCardScene(null), false);
    assert.equal(isTextCardScene(undefined), false);
  });

  it('rule fill matches server timeline enables exactly (not off by one)', () => {
    // Server: segment i enabled from t=i*dur/12.
    assert.equal(textCardRuleFilledSegmentsAtElapsed(4.8, 0), 1);
    assert.equal(textCardRuleFilledSegmentsAtElapsed(4.8, 0.39), 1);
    assert.equal(textCardRuleFilledSegmentsAtElapsed(4.8, 0.4), 2);
    assert.equal(textCardRuleFilledSegmentsAtElapsed(4.8, 2.4), 7);
    assert.equal(textCardRuleFilledSegmentsAtElapsed(4.8, 4.79), 12);
    assert.equal(textCardRuleFilledSegmentsAtElapsed(4.8, 4.8), TEXT_CARD_RULE_SEGMENTS);
    // The older progress approximation disagrees at t=0 and half —
    // documented so nobody "fixes" the preview back to it.
    assert.equal(textCardRuleFilledSegments(0), 0);
    assert.equal(textCardRuleFilledSegments(0.5), 6);
  });

  it('treatment state: beats, hairlines, settle, scale in one call', () => {
    const early = textCardTreatmentState({ durationSec: 4.31, elapsedSec: 0.1, width: 540, height: 960 });
    assert.equal(early.hairlinesVisible, 1);
    assert.ok(early.settleOffsetFrac > 0);
    assert.ok(early.beatPlan.maxStaticGapSec <= 1.6);
    assert.equal(early.filledSegments, 1);

    const late = textCardTreatmentState({ durationSec: 4.31, elapsedSec: 4.31, width: 540, height: 960 });
    assert.equal(late.progress, 1);
    assert.equal(late.filledSegments, 12);
    assert.equal(late.settleOffsetFrac, 0);
    assert.equal(late.scale, 1.025);
    assert.equal(textCardScaleAt(0), 1);
    assert.equal(textCardScaleAt(2), 1.025); // clamped
  });

  it('scaled panel stays clear of the 88% subtitle band at full scale', () => {
    for (const [w, h] of [[1080, 1920], [540, 960]] as const) {
      const l = textCardScaledLayout(w, h, 1);
      assert.ok((l.panel.y + l.panel.h) / h < 0.86, `bottom ${(l.panel.y + l.panel.h) / h}`);
      assert.ok(l.panel.y > 0 && l.panel.x > 0);
      assert.ok(l.panel.x + l.panel.w < w);
    }
  });

  it('night comfort measured: warm charcoal, no pure black, AA+ type', () => {
    const nc = textCardNightComfort();
    assert.equal(nc.pureBlack, false);
    assert.ok(nc.matteLuminance > 0 && nc.panelLuminance > nc.matteLuminance);
    assert.ok(nc.whiteTypeContrastOnPanel >= 7, `contrast ${nc.whiteTypeContrastOnPanel}`);
    assert.equal(relativeLuminance('#000000'), 0);
    assert.equal(Math.round(relativeLuminance('#FFFFFF') * 100) / 100, 1);
  });

  it('player + recorder actually use the helpers live (source wiring)', () => {
    const root = process.cwd();
    const player = fs.readFileSync(path.join(root, 'src/components/ReelCanvasPlayer.tsx'), 'utf8');
    // Text-card precedence over stale media + intent-only cards.
    assert.match(player, /const currentCardKind = resolveSceneCardPreview\(currentItem\.scene\)\.kind;/); // batch12b resolver (proof>hook>text>media)
    assert.match(player, /(?:if|else if) \(currentIsTextCard\) \{[\s\S]{0,200}drawTextCard\(/);
    assert.match(player, /resolveSceneCardPreview\(prevItem\.scene\)/); // outgoing seam
    assert.match(player, /if \(resolveSceneCardPreview\(item\.scene\)\.kind !== 'media'\) continue;/); // no stale preload
    assert.match(player, /textCardTreatmentState\(/);
    assert.doesNotMatch(player, /visualSourceType === 'text_card' \|\|\s*\n?\s*currentItem\.scene\.fallbackRung/);

    const recorder = fs.readFileSync(path.join(root, 'src/components/VoiceRecorder.tsx'), 'utf8');
    assert.match(recorder, /guidedCountdownState\(/);
    assert.match(recorder, /countdown silence is not recorded/);
    assert.match(recorder, /guidedTeleprompterState\(/);
    assert.match(recorder, /Next: \$\{teleprompter\.next\.line\}/); // next-line preview
    assert.match(recorder, /estimateGuidedDrift\(/);
    assert.match(recorder, /Restart take \(retake\)/);
    assert.match(recorder, /assessGuidedMarksAlignment\(/);
    assert.match(recorder, /role="progressbar"/);
  });
});
