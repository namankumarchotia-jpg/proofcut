import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assessBlackFreeze, buildAssCaptions, buildShotSegments,
  buildSinglePassLoudnormFilter, buildTwoPassLoudnormFilter,
  cloudflareConfigDetail, estimateFocalFromGrayFrames, isLoudnormFailure,
  parseBlackDetectOutput, parseFreezeDetectOutput, parseLoudnormJson,
  parseSceneDetectOutput, snapSegmentBoundaries,
} from './qualityPipeline';
import {
  PROVIDER_GROUP_LABELS, buildApprovalAssets, describeApprovalState,
  generateButtonState, groupProviders, pacingPreview, parseTargetLengthSec,
  providerCost, providerGroup, providerPlainStatus, providerSetupHint,
  resolveEffectivePacing, styleCard, summarizeProviders,
} from './studioUx';
import {
  assessGuidedMarksAlignment, assessGuidedTakeAlignment,
  buildGuidedRecordingPlan, estimateGuidedDrift, guidedCountdownState,
  guidedReadiness, guidedRetakeGuidance, guidedSegmentAtElapsed,
  guidedTeleprompterState,
} from './guidedRecording';
import {
  GOLDEN_SET_CASES, buildAgreementReport, evaluateGoldenCase, runGoldenSet,
} from './goldenSet';

const PHONE = 'call 98765 43210 now';
const segs = (bounds: number[]) => bounds.slice(0, -1).map((start, i) => ({
  startSec: start, endSec: bounds[i + 1], durationSec: bounds[i + 1] - start,
}));

describe('batch49b qualityPipeline (owner fix 4)', () => {
  it('ASS: sensitive caption and PlayRes injection are withheld, legit burns', () => {
    assert.throws(() => buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 2, onScreenCaption: PHONE }], totalDurationSec: 2,
    }), /withheld/);
    assert.throws(() => buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 2, onScreenCaption: 'hello' }],
      totalDurationSec: 2, playResX: '1080\nDialogue: 0,evil' as never,
    }), /withheld/);
    assert.throws(() => buildAssCaptions({
      scenes: [{ startSec: Number.NaN, endSec: 2, onScreenCaption: 'hello' }],
      totalDurationSec: 2,
    }), /withheld/);
    const ass = buildAssCaptions({
      scenes: [{ startSec: 0, endSec: 2, onScreenCaption: 'save {now}\nplease' }],
      totalDurationSec: 2,
    });
    assert.match(ass, /PlayResX: 1080/);
    assert.doesNotMatch(ass, /98765/);
  });

  it('loudnorm: NaN/absurd/corrupt never parse or reach a filter', () => {
    const good = '{"input_i":"-23.50","input_tp":"-4.20","input_lra":"6.10","input_thresh":"-34.00","target_offset":"0.30"}';
    assert.equal(parseLoudnormJson(good)?.inputI, -23.5);
    assert.equal(parseLoudnormJson(good.replace('"-23.50"', '"9999"')), null);
    assert.equal(parseLoudnormJson(good.replace(',"target_offset":"0.30"', '')), null);
    assert.equal(parseLoudnormJson(good.replace('"-34.00"', '"loud"')), null);
    assert.equal(parseLoudnormJson(null as never), null);
    assert.throws(() => buildTwoPassLoudnormFilter(
      { inputI: Number.NaN, inputTp: Infinity, inputLra: 6, inputThresh: -34, targetOffset: 0 }, 10));
    assert.throws(() => buildSinglePassLoudnormFilter(Number.NaN));
    assert.throws(() => buildSinglePassLoudnormFilter(-5));
    assert.match(buildSinglePassLoudnormFilter(10), /atrim=end=10\.000/);
  });

  it('bounds: focal/shot/snap/scene-detect cannot loop or keep absurd values', () => {
    assert.equal(estimateFocalFromGrayFrames([new Uint8Array(16)], 1e9, 1e9), null);
    assert.equal(estimateFocalFromGrayFrames(null as never, 64, 36), null);
    assert.equal(buildShotSegments(Infinity, 2.8, [3, 6]), null);
    assert.equal(buildShotSegments(3600, 0.01, [3, 6]), null);
    assert.ok(buildShotSegments(24, 2.8, [6, 12, 18]));
    assert.deepEqual(parseSceneDetectOutput('pts_time:3 pts_time:999999999 pts_time:6'), [3, 6]);
    assert.deepEqual(parseSceneDetectOutput(null as never), []);
    const grid = segs([0, 3, 6, 9]);
    assert.equal(snapSegmentBoundaries(grid, [Number.NaN]).snappedCount, 0);
    assert.deepEqual(snapSegmentBoundaries(grid, [Number.NaN]).segments, grid);
    assert.equal(snapSegmentBoundaries(null as never, [3]).segments.length, 0);
    assert.equal(snapSegmentBoundaries(grid, [3.1], Number.NaN).snappedCount, 0);
  });

  it('black/freeze: reversed 999s dropped; NaN assessment warns, "yes" does not suppress', () => {
    const stderr = 'black_start:10 black_end:5 black_duration:999 '
      + 'black_start:1 black_end:3 black_duration:2 '
      + 'freeze_start: 4 freeze_duration: 999 freeze_end: 7';
    assert.deepEqual(parseBlackDetectOutput(stderr),
      [{ startSec: 1, endSec: 3, durationSec: 2 }]);
    assert.deepEqual(parseFreezeDetectOutput(stderr), []);
    const nan = assessBlackFreeze({
      black: [{ startSec: 0, endSec: Number.NaN, durationSec: Number.NaN }],
      freeze: [], totalDurationSec: Number.NaN,
    });
    assert.equal(nan.warnings.length, 1);
    assert.match(nan.warnings[0], /unmeasured/);
    const yes = assessBlackFreeze({
      black: [], freeze: [{ startSec: 0, endSec: 4, durationSec: 4 }],
      totalDurationSec: 12, expectFreeze: 'yes' as never,
    });
    assert.ok(yes.warnings.some((w) => /unmeasured/.test(w)));
    assert.equal(assessBlackFreeze({ black: [], freeze: [], totalDurationSec: 12 }).warnings.length, 0);
  });

  it('cloudflare "false" is not present; loudnorm failure shapes are exact', () => {
    assert.doesNotMatch(cloudflareConfigDetail('false' as never, true), /present in server env/);
    assert.match(cloudflareConfigDetail(true, true), /present/);
    assert.equal(isLoudnormFailure({ stderr: "No such filter: 'loudnorm'", killed: 'false' }), false);
    assert.equal(isLoudnormFailure({ stderr: "No such filter: 'loudnorm'" }), true);
    assert.equal(isLoudnormFailure(null), false);
  });
});

describe('batch49b studioUx (owner fix 5)', () => {
  it('providerCost: "not free" / trial-then-bills are never free; null degrades', () => {
    assert.equal(providerCost({ name: 'X', commercialNote: 'Not free.' }), 'paid');
    assert.equal(providerCost({ name: 'X', commercialNote: 'Free trial, then bills monthly.' }), 'paid');
    assert.equal(providerCost({ name: 'X', commercialNote: 'Free tier.' }), 'free');
    assert.equal(providerCost(null as never), 'not_stated');
    assert.equal(providerCost({ name: PHONE, commercialNote: 'Free tier.' }), 'not_stated');
  });

  it('pacing: 9999/Infinity/phone label withheld; no source is a disclosed default', () => {
    const absurd = resolveEffectivePacing({ themePacingSec: 9999, learnedStyle: null });
    assert.equal(absurd.seconds, 3.5);
    assert.match(absurd.detail, /unmeasured/);
    assert.doesNotMatch(absurd.detail, /9999/);
    const inf = resolveEffectivePacing({
      themePacingSec: 3.5,
      learnedStyle: { sourceLabel: PHONE, patterns: { avgShotLengthSec: Infinity } },
    });
    assert.equal(inf.seconds, 3.5);
    assert.doesNotMatch(inf.detail, /98765/);
    const phoneLabel = resolveEffectivePacing({
      themePacingSec: null,
      learnedStyle: { sourceLabel: PHONE, patterns: { avgShotLengthSec: 2.8 } },
    });
    assert.equal(phoneLabel.seconds, 2.8);
    assert.doesNotMatch(phoneLabel.detail, /98765/);
    assert.match(resolveEffectivePacing({ themePacingSec: null, learnedStyle: null }).detail,
      /not measured from the theme/);
    assert.equal(resolveEffectivePacing(null as never).seconds, 3.5);
    assert.equal(parseTargetLengthSec('99999s'), null);
    assert.equal(parseTargetLengthSec('15-30s'), 22.5);
    assert.equal(pacingPreview(Infinity, '15-30s'), null);
    assert.doesNotMatch(pacingPreview(2.8, PHONE)?.label ?? '', /98765/);
  });

  it('exact booleans: "false" generate flags disable; elapsed Infinity omitted', () => {
    const base = { generating: false, pipelineUnlocked: true, systemPaused: false, hasTopic: true };
    assert.equal(generateButtonState({ ...base, generating: 'false' as never }).disabled, true);
    assert.equal(generateButtonState(null as never).disabled, true);
    assert.doesNotMatch(
      generateButtonState({ ...base, generating: true, elapsedSec: Infinity }).label, /Infinity/);
    assert.equal(generateButtonState(base).disabled, false);
  });

  it('approval state: null blocks, phone critique withheld, NaN score never prints', () => {
    assert.equal(describeApprovalState(null as never).canApprove, false);
    assert.equal(describeApprovalState(null as never).state, 'blocked');
    const run = {
      decision: 'made', approvalStatus: 'pending_creator_approval',
      critique: {
        verdict: 'FAIL', overallScore: Number.NaN, failedReasons: [PHONE],
        suggestedFix: PHONE,
      },
      hookScore: undefined, selectedThumbnailId: undefined,
      coherenceLint: undefined, pacingAcceptance: undefined,
      rapidList: undefined, failureFloor: undefined,
    } as never;
    const state = describeApprovalState(run);
    assert.equal(state.canApprove, false);
    assert.doesNotMatch(JSON.stringify(state), /98765|NaN/);
  });

  it('providers: phone date/status withheld, null rows need attention, labels frozen', () => {
    assert.equal(providerPlainStatus({
      status: 'Working', configured: true, lastVerifiedAt: PHONE,
    } as never), 'Working');
    assert.equal(providerPlainStatus(null as never), 'Status unmeasured');
    assert.equal(providerPlainStatus({ status: PHONE, configured: true } as never),
      'Status unmeasured');
    assert.equal(providerGroup({ status: 'Not connected yet', configured: 'false' } as never),
      'optional');
    assert.equal(providerGroup(null as never), 'needs_attention');
    const summary = summarizeProviders([null, {
      id: 'g', name: 'Groq', category: 'llm', status: 'Working',
      configured: true, commercialNote: 'Free tier.',
    }] as never);
    assert.equal(summary.working, 1);
    assert.equal(summary.needsAttention, 1);
    assert.equal(groupProviders(null as never).working.length, 0);
    assert.ok(Object.isFrozen(PROVIDER_GROUP_LABELS));
    assert.throws(() => {
      (PROVIDER_GROUP_LABELS as Record<string, string>).working = 'Hacked';
    });
    assert.equal(PROVIDER_GROUP_LABELS.working, 'Working now');
  });

  it('approval assets: dup NC twin flagged worst-licence, credential URL + missing listed', () => {
    const assets = buildApprovalAssets(
      {
        scenes: [
          { sceneNumber: 1, visualAssetId: 'dup' },
          { sceneNumber: 2, visualAssetId: 'missing-id' },
          { sceneNumber: 3, visualAssetId: 'cred' },
        ],
        usedCreatorMaterialIds: [], musicTrack: undefined,
        audioTrackNote: '', rapidList: undefined, licensedMusicAssetId: undefined,
      } as never,
      [
        { id: 'dup', title: 'Clip', licence: 'CC-BY-NC 2.0', creatorCredit: PHONE, origin: 'licensed_stock' },
        { id: 'dup', title: 'Clip', licence: 'CC0', creatorCredit: '', origin: 'licensed_stock' },
        {
          id: 'cred', title: 'Stock', licence: 'CC0', creatorCredit: '',
          sourcePageUrl: 'https://user:secret@example.com/clip', origin: 'stock',
        },
      ] as never,
    );
    assert.equal(assets.length, 3);
    assert.equal(assets[0].licence, 'CC-BY-NC 2.0');
    assert.equal(assets[0].licenceUnknown, true);
    assert.doesNotMatch(JSON.stringify(assets), /98765|secret@/);
    assert.match(assets[1].title, /missing from licence sheet/);
    assert.equal(assets[1].licenceUnknown, true);
    assert.equal(assets[2].sourceUrl, null);
    assert.equal(assets[2].licenceUnknown, true);
    assert.equal(buildApprovalAssets(null as never, null as never)[0].licenceUnknown, true);
  });

  it('setup hint is a copy; style card withholds credential URL/phone creator', () => {
    const hint = providerSetupHint({ id: 'groq', status: 'Needs key' })!;
    hint.secretNames.push('EVIL');
    assert.deepEqual(
      providerSetupHint({ id: 'groq', status: 'Needs key' })?.secretNames,
      ['GROQ_API_KEY']);
    assert.equal(providerSetupHint(null as never), null);
    const card = styleCard({
      id: 's1', sourceLabel: PHONE, sourceUrl: 'https://user:secret@example.com/v',
      patterns: { avgShotLengthSec: Number.NaN, cutsPerMinute: Infinity, pacing: 'fast', captionStyle: 'bold' },
    }, 'false' as never);
    assert.doesNotMatch(JSON.stringify(card), /98765|secret@|NaN|Infinity/);
    assert.equal(card.sourceUrl, null);
    assert.equal(card.isDistilled, false);
  });
});

describe('batch49b guidedRecording (owner fix 6)', () => {
  const lines = ['First line here now', 'Second line here now', 'Third line here now'];
  const plan = () => buildGuidedRecordingPlan({ lines, durationsSec: [2.4, 2.4, 2.4] });

  it('alignment is measured-only: empty/no-marks/partial never withinTarget', () => {
    assert.equal(assessGuidedTakeAlignment([]).withinTarget, false);
    assert.equal(assessGuidedTakeAlignment(null as never).withinTarget, false);
    assert.equal(assessGuidedTakeAlignment([{ driftSec: 0.1, trimmedSec: -2 }]).withinTarget, false);
    assert.equal(assessGuidedTakeAlignment([{ driftSec: Number.NaN }]).withinTarget, false);
    assert.equal(assessGuidedTakeAlignment([{ driftSec: 0.1 }]).withinTarget, true);
    assert.equal(assessGuidedMarksAlignment(plan(), []).withinTarget, false);
    const partial = assessGuidedMarksAlignment(plan(), [0, 2.9]);
    assert.equal(partial.withinTarget, false);
    assert.match(partial.note, /partial/);
    assert.equal(assessGuidedMarksAlignment(plan(), [0, 2.9, 5.8]).withinTarget, true);
  });

  it('NaN plan/countdown/teleprompter/retake degrade without throwing or garbling', () => {
    const nanPlan = buildGuidedRecordingPlan({
      lines, durationsSec: [Number.NaN, Infinity, -1], pauseAfterSec: Number.NaN,
    });
    assert.ok(nanPlan.segments.every((x) => Number.isFinite(x.cueEndSec)));
    assert.match(nanPlan.instruction, /Pause value was corrupt/);
    // batch70 flip: NaN countdown reads unknown, never silent restart at 3
    assert.equal(guidedCountdownState(Number.NaN).phase, 'unknown');
    assert.equal(guidedCountdownState(0, Number.NaN).phase, 'unknown');
    const tp = guidedTeleprompterState(plan(), Number.NaN, { manualIndex: Number.NaN });
    assert.equal(tp.currentIndex, 0);
    assert.equal(guidedTeleprompterState(plan(), 1, { manualIndex: Infinity }).currentIndex, 0);
    assert.equal(guidedSegmentAtElapsed(plan(), Number.NaN), 0);
    const retake = guidedRetakeGuidance(
      { currentIndex: Number.NaN, totalLines: Number.NaN, currentDriftSec: Number.NaN });
    assert.doesNotMatch(retake.message, /NaN|within the/);
    assert.match(retake.message, /unmeasured/);
    assert.match(guidedRetakeGuidance(
      { currentIndex: 0, totalLines: 3, currentDriftSec: null }).message, /unmeasured/);
    const drift = estimateGuidedDrift(plan(),
      { elapsedSec: Number.NaN, manualIndex: Number.NaN, lineStartMarksSec: [99999] });
    assert.equal(drift.status, 'unknown');
    assert.equal(drift.currentDriftSec, null);
  });

  it('exact booleans and sensitive lines: "false" mic is unmeasured, phone line withheld', () => {
    const mic = guidedReadiness({ lines, micBlocked: 'false' as never });
    assert.equal(mic.ready, false);
    assert.match(mic.blockers.join(' '), /unmeasured/);
    assert.doesNotMatch(mic.blockers.join(' '), /unavailable or blocked/);
    const phonePlan = buildGuidedRecordingPlan({ lines: [PHONE, lines[1]] });
    assert.equal(phonePlan.segments.length, 1);
    assert.doesNotMatch(JSON.stringify(phonePlan), /98765/);
    const phoneReady = guidedReadiness({ lines: [PHONE, lines[1]] });
    assert.equal(phoneReady.ready, false);
    assert.equal(guidedReadiness({ lines }).ready, true);
    assert.equal(guidedReadiness(null as never).ready, false);
  });
});

describe('batch49b goldenSet (owner fix 7)', () => {
  it('cases are deep-frozen and cannot be pushed/mutated into calibration', () => {
    assert.ok(Object.isFrozen(GOLDEN_SET_CASES));
    assert.ok(GOLDEN_SET_CASES.every((c) => Object.isFrozen(c)
      && (c.scores === null || Object.isFrozen(c.scores))));
    assert.throws(() => {
      (GOLDEN_SET_CASES as unknown[]).push(GOLDEN_SET_CASES[0]);
    });
    assert.equal(GOLDEN_SET_CASES.length, 20);
    assert.equal(runGoldenSet().length, 20);
  });

  it('canonical-only evaluation: forged 99/NaN/null cases block, equal copy resolves', () => {
    const canonical = GOLDEN_SET_CASES[0];
    assert.equal(evaluateGoldenCase({ ...canonical }).case, canonical);
    // Batch 60 flip (batch59 hunt item 7): null/forged single-case
    // evaluation no longer throws — it returns a blocked, unmeasured
    // result. Full-set runners below still refuse forged sets.
    for (const forged of [
      { ...canonical, scores: [99, 99, 99, 99, 99, 99] },
      { ...canonical, scores: [Number.NaN, 8, 8, 8, 8, 8] },
      null,
    ]) {
      const blocked = evaluateGoldenCase(forged as never);
      assert.equal(blocked.systemOutcome, 'blocked');
      assert.equal(blocked.overallScore, 0);
      assert.equal(blocked.agreed, false);
    }
    assert.throws(() => runGoldenSet([canonical]), /full canonical/);
    assert.throws(() => runGoldenSet(
      [...GOLDEN_SET_CASES.slice(0, 19), GOLDEN_SET_CASES[0]]), /duplicate/);
  });

  it('forged agreement blocked: one-row 100%, arbitrary/phone basis, flipped flags', () => {
    const results = runGoldenSet();
    assert.equal(buildAgreementReport(results).agreementPct, 100);
    assert.throws(() => buildAgreementReport(results.slice(0, 1)), /full canonical/);
    assert.throws(() => buildAgreementReport(results, 'real labelled reels'), /disclose fixtures/);
    assert.throws(() => buildAgreementReport(results, `fixtures ${PHONE}`), /disclose fixtures/);
    const forgedOutcome = results.map((r, i) => (i === 0
      ? { ...r, systemOutcome: 'blocked' as const, agreed: false } : r));
    assert.throws(() => buildAgreementReport(forgedOutcome), /forged agreement blocked/);
  });
});
