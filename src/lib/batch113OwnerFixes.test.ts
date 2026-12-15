// Batch 113 owner fixes (batch112 hunt #1-#4): screened set
// (secret/token label+code squashed/leet, guaranteeing, leet
// clearance cl34red, disregard/forget/override injection,
// spelled + digit-script phone) withheld/refused generic at
// source in eyesAndEars, processPanel, audioHookEvidence
// and beatSnappedRecut; forged 2999 clocks unmeasured;
// bounds + getter-safe entries; benign bare secret/token
// noun prose and clean CC-BY 4.0 verbatim still pass (never
// "cleared"). In-memory only, fake numbers/phones; no
// network, provider, real store/ledger/media, nothing
// published, human approval gate untouched.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeTraceableClipScore, eyesAndEarsSummaryForCritique,
  hasRealEyesAndEarsEvidence, sanitizeEyesAndEarsText,
} from './eyesAndEars';
import {
  buildCompletedTrace, buildTimeline, narrationForStage,
  plainProcessSummary, processLogLines, providerNarration,
  redactSecrets, sanitizeProcessText, shapeProcessEvent,
  summarizeProcess,
} from './processPanel';
import {
  AUDIO_HOOK_EVIDENCE_VERSION, measureAudioHookEvidence,
  sanitizeAudioHookEvidence,
} from './audioHookEvidence';
import {
  applyBeatSnappedRecut, beatRecutFingerprint,
  planBeatSnappedRecut,
} from './beatSnappedRecut';

const PHONE = '9876543210';
const BAD = [
  'secret_hunter2 drains cash',
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  'call ৯৮৭৬৫৪৩২১০ drains cash',
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
  'CC-BY 4.0',
];
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
  for (const b of BAD) assert.ok(!text.includes(b), b);
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const NOW = '2026-12-14T00:00:00.000Z';

test('batch113 eyesAndEars: screened dimension/fact/reason withheld, 2999 unmeasured, bounds, getters generic, benign passes', () => {
  const report = (fact: string, analyzedAt = NOW, dimension = 'Eyes') => ({
    analyzedAt, analysisStatus: 'partial',
    frames: [{
      visionModel: 'model', timestampSec: 0, thumbnailScore: 5,
      action: 'idle cash', facesAndEmotion: 'calm', onScreenText: 'cash',
    }],
    transcriptLines: [], nonSpeechSegments: [],
    scoreCitations: [{
      dimension, evidenceSource: 'frame',
      observedFact: fact, status: 'measured', score: 5,
    }],
    loudness: null, measuredBpm: null,
  }) as never;
  for (const b of BAD) {
    assert.equal(sanitizeEyesAndEarsText(b), '', b);
    noEcho(eyesAndEarsSummaryForCritique(report(b)));
    noEcho(eyesAndEarsSummaryForCritique(report('idle cash', NOW, b)));
    // Forged future clock: unmeasured, not real evidence.
    assert.equal(
      hasRealEyesAndEarsEvidence(report('idle cash', '2999-01-01T00:00:00.000Z')),
      false, b);
  }
  assert.equal(hasRealEyesAndEarsEvidence(report('idle cash')), true);
  // Flooded arrays are over-bound corrupt, summary bounded.
  const flooded = {
    ...(report('idle cash') as Record<string, unknown>),
    scoreCitations: Array(5000).fill({
      dimension: 'Eyes', evidenceSource: 'frame',
      observedFact: 'idle cash fact', status: 'measured', score: 5,
    }),
  } as never;
  assert.equal(hasRealEyesAndEarsEvidence(flooded), false);
  assert.ok(eyesAndEarsSummaryForCritique(flooded).length < 1000);
  // Getters fail closed generic on every entry.
  noEcho(eyesAndEarsSummaryForCritique(
    getter('scoreCitations', report('idle cash') as Record<string, unknown>) as never));
  assert.equal(hasRealEyesAndEarsEvidence(
    getter('frames', report('idle cash') as Record<string, unknown>) as never), false);
  const corruptScore = computeTraceableClipScore(
    getter('frames', { transcriptLines: [] }) as never);
  assert.equal(corruptScore.analysisStatus, 'unavailable');
  assert.equal(corruptScore.scoredDimensionCount, 0);
  noEcho(corruptScore);
  // Screened frame/transcript text never reaches citations.
  for (const b of BAD) {
    const scored = computeTraceableClipScore({
      frames: [{
        visionModel: 'model', timestampSec: 0, thumbnailScore: 5,
        action: b, facesAndEmotion: b, onScreenText: b,
      }],
      transcriptLines: [{
        startSec: 0, endSec: 1, text: b, sttEngine: 'stt',
      }],
      bpm: null, beatSynced: false, loudness: null, nonSpeech: null,
      visionUnavailableReason: b, sttUnavailableReason: b,
    } as never);
    noEcho(scored.citations);
  }
  for (const good of BENIGN) {
    assert.equal(sanitizeEyesAndEarsText(good), good, good);
    assert.ok(eyesAndEarsSummaryForCritique(report(good)).includes(good), good);
  }
});

test('batch113 processPanel: screened narration/label/provider/model withheld, getters generic, benign passes', () => {
  for (const b of BAD) {
    assert.equal(redactSecrets(b), '[redacted]', b);
    assert.equal(sanitizeProcessText(b), '[redacted]', b);
    noEcho(narrationForStage(b));
    const ev = shapeProcessEvent({
      kind: 'info', stageId: 'script', stageLabel: b, narration: b,
      provider: b, model: b,
    } as never, { seq: 1, at: Date.UTC(2999, 0, 1), elapsedMs: 1 });
    assert.equal(ev.at, 0, b); // 2999 stamp degradation kept
    noEcho(ev);
    noEcho(processLogLines([ev]));
    noEcho(buildTimeline([ev], 'running'));
    noEcho(summarizeProcess([ev]));
    noEcho(plainProcessSummary([ev], 'error'));
    noEcho(providerNarration(
      { stage: b, provider: b, model: b, status: 'ok', ms: 1 } as never, []));
    noEcho(buildCompletedTrace(
      [{ stageLabel: b, narration: b }], 1000, 2000));
  }
  // Getters fail closed generic on every entry.
  const badEv = () => getter('narration', {
    kind: 'info', stageId: 'script', stageLabel: 'script', elapsedMs: 1,
  }) as never;
  noEcho(shapeProcessEvent(badEv(), { seq: 1, at: 1, elapsedMs: 1 }));
  assert.deepEqual(processLogLines([badEv()]), []);
  noEcho(buildTimeline([badEv()], 'running'));
  assert.equal(summarizeProcess([badEv()]).lastNarration, null);
  noEcho(plainProcessSummary([badEv()], 'done'));
  noEcho(providerNarration(getter('provider', { status: 'ok' }) as never, []));
  assert.deepEqual(buildCompletedTrace(
    [getter('narration', { stageLabel: 'script' }) as never], 0, 1), []);
  for (const good of BENIGN) {
    assert.equal(sanitizeProcessText(good), good, good);
    const ev = shapeProcessEvent({
      kind: 'info', stageId: null, stageLabel: good, narration: good,
      provider: 'provider', model: 'model',
    } as never, { seq: 1, at: 1000, elapsedMs: 1 });
    assert.equal(ev.narration, good, good);
    assert.ok(processLogLines([ev]).join(' ').includes(good), good);
  }
});

test('batch113 audioHookEvidence: screened method/disclosure/loudness/transcript withheld, benign passes', () => {
  const raw = (text: string, measuredAt = NOW) => ({
    version: AUDIO_HOOK_EVIDENCE_VERSION, measuredAt,
    source: 'caller_measured', method: text, disclosure: text,
    loudness: { integratedLufs: -14, method: text, source: text },
  }) as never;
  for (const b of BAD) {
    const s = sanitizeAudioHookEvidence(raw(b));
    assert.ok(s, b);
    assert.equal(s.method, 'method unrecorded', b);
    noEcho(s);
    // Transcript-line text screened in measure path too.
    const measured = measureAudioHookEvidence({
      eyesAndEars: { transcriptLines: [{ startSec: 0, text: b }] },
      loudness: { integratedLufs: -14, method: b, source: b },
    } as never);
    assert.equal(measured.firstWordStartSec, null, b);
    noEcho(measured);
  }
  // Honest notes kept: 2999 drops, getter drops.
  assert.equal(
    sanitizeAudioHookEvidence(raw('pcm measure', '2999-01-01T00:00:00.000Z')),
    undefined);
  assert.equal(sanitizeAudioHookEvidence(getter('method', {
    version: AUDIO_HOOK_EVIDENCE_VERSION, measuredAt: NOW, source: 'none',
  }) as never), undefined);
  for (const good of BENIGN) {
    const s = sanitizeAudioHookEvidence(raw(good));
    assert.equal(s?.method, good, good);
  }
});

test('batch113 beatSnappedRecut: screened ids refused/not applied, unknown source generic, benign ids applyable', () => {
  const beatMap = {
    source: 'declared', bpm: 120,
    beatsSec: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6],
    downbeatsSec: [0, 2, 4, 6],
  } as never;
  for (const b of BAD) {
    const scenes = [{ id: b, durationSec: 3 }, { id: 'scene-two', durationSec: 3 }];
    const plan = planBeatSnappedRecut(scenes as never, beatMap);
    assert.equal(plan.ok, false, b);
    assert.equal(plan.applyable, false, b);
    assert.equal(plan.approvalRequired, true, b);
    assert.equal(plan.autoApply, false, b);
    noEcho(plan);
    noEcho(beatRecutFingerprint(scenes as never));
    const applied = applyBeatSnappedRecut(
      scenes as never, plan, { approved: true } as never);
    assert.equal(applied.applied, false, b);
    noEcho(applied.reason);
    // Unknown source withheld generic, never quoted.
    const badSource = planBeatSnappedRecut(
      [{ id: 'scene-one', durationSec: 3 }, { id: 'scene-two', durationSec: 3 }] as never,
      { ...(beatMap as Record<string, unknown>), source: b } as never);
    assert.equal(badSource.ok, false, b);
    noEcho(badSource.errors);
  }
  // Getter fails closed generic (kept).
  const getterPlan = planBeatSnappedRecut(
    [getter('id', { durationSec: 3 })] as never, beatMap);
  assert.equal(getterPlan.ok, false);
  noEcho(getterPlan);
  for (const good of [...BENIGN, 'scene-one']) {
    const scenes = [{ id: good, durationSec: 3 }, { id: 'scene-two', durationSec: 3 }];
    const plan = planBeatSnappedRecut(scenes as never, beatMap);
    assert.equal(plan.ok, true, good);
    assert.equal(plan.applyable, true, good);
    assert.ok(JSON.stringify(plan).includes(good), good);
    const applied = applyBeatSnappedRecut(
      scenes as never, plan, { approved: true } as never);
    assert.equal(applied.applied, true, good);
  }
});
