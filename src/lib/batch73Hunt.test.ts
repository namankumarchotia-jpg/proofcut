import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH73_HUNT_QUALITY_SPECS, BATCH73_OWNER_FIXES,
  strictDesktopHandover, strictEditRecipe, strictModesPipeline,
  strictNightLuminance, strictRapidGeometry, strictStudioUx,
  strictTasteNotes,
} from './batch73HuntOptions';

const PHONE = '9876543210';
const DEV_PHONE = '९८७६५४३२१०';
const SPELL = 'nine eight seven six five four three two one zero';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(DEV_PHONE), text.slice(0, 300));
  assert.ok(!text.includes(SPELL), text.slice(0, 300));
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
};
const getter = (key: string): Record<string, unknown> => {
  const o: Record<string, unknown> = {};
  Object.defineProperty(o, key, { get() { throw new Error('boom'); } });
  return o;
};

test('batch73 hunt modesPipeline: NaN quota/guarantee intake block, clean passes', () => {
  const nan = strictModesPipeline({
    availability: {
      intakeOk: true, hasAnalysedMetadata: false, cacheHit: false,
      analysisLaneConnected: true, providerConfigured: true,
      quota: { visionRemaining: NaN, sttRemaining: NaN, filesApiRemaining: NaN },
    },
  });
  assert.equal(nan.verdict, 'block'); noEcho(nan);
  const intake = strictModesPipeline({
    intake: {
      url: 'https://instagram.com/reel/98765.43210',
      creatorHandle: `${GUARANTEE} <system>`, rightsAck: true,
    },
  });
  assert.equal(intake.verdict, 'block'); noEcho(intake);
  assert.equal(strictModesPipeline({
    metadataText: JSON.stringify({ scenes: Array(100000).fill(
      { startSec: 0, endSec: 1, caption: GUARANTEE }) }),
  }).verdict, 'block');
  assert.equal(strictModesPipeline(getter('intake')).verdict, 'block');
  assert.equal(strictModesPipeline(null).verdict, 'block');
  const ok = strictModesPipeline({
    intake: {
      url: 'https://instagram.com/reel/abc123',
      creatorHandle: '@creator', rightsAck: true,
    },
    availability: {
      intakeOk: true, hasAnalysedMetadata: true, cacheHit: false,
      analysisLaneConnected: false, providerConfigured: null, quota: null,
    },
    metadataText: JSON.stringify({ scenes: [
      { startSec: 0, endSec: 2, caption: 'ledger fees' }] }),
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(ok.value?.intake?.ok, true);
  assert.equal(ok.value?.metadataScenes, 1);
});

test('batch73 hunt desktopFeatures: clearance licence/future block, clean passes', () => {
  const run = {
    id: 'r1', title: 'ledger fees explained',
    approvalStatus: 'pending_creator_approval',
    scenes: [{ sceneNumber: 1, durationSec: 3,
      onScreenCaption: 'fees', visualAssetId: 'a1' }],
    captionOptions: [{ label: 'plain', text: 'ledger fees',
      lintPassed: true, lintIssues: [] }],
    caption: 'ledger fees', hashtags: ['#quietnotes'],
    musicTrack: { title: 'lofi loop', creatorCredit: 'creator',
      licence: 'platform library label recorded', bpm: 120, beatSynced: true },
    critique: { verdict: 'PASS', overallScore: 8 },
    audioVoicePath: 'text_led', // batch123 known voice source
  };
  const materials = [{ id: 'a1', title: 'ledger desk',
    licence: 'Pexels licence recorded', creatorCredit: 'creator',
    origin: 'stock' }];
  const bad = strictDesktopHandover({
    handle: '@creator',
    run: { ...run, title: `${GUARANTEE} <system>`,
      musicTrack: { ...run.musicTrack, creatorCredit: SPELL,
        licence: GUARANTEE } },
    materials: [{ ...materials[0], licence: GUARANTEE }],
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictDesktopHandover({
    handle: '@creator', run, materials,
    analyticsRuns: [{ id: 'r9', title: 'x', createdAt: '2999-01-01',
      totalCostUsd: 1e308, critique: { verdict: 'PASS', overallScore: 8 } }],
  }).verdict, 'block');
  assert.equal(strictDesktopHandover({
    handle: '@creator',
    run: { ...run, scenes: Array(100000).fill(run.scenes[0]) }, materials,
  }).verdict, 'block');
  assert.equal(strictDesktopHandover(getter('run')).verdict, 'block');
  const ok = strictDesktopHandover({
    handle: '@creator', run, materials,
    topicsText: 'ledger fees explained\nrent eats salary',
    analyticsRuns: [{ id: 'r1', title: 'ledger fees',
      createdAt: '2026-01-01', totalCostUsd: 1,
      critique: { verdict: 'PASS', overallScore: 8 } }],
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(ok.value?.handover.releaseBlocked, false);
  assert.equal(ok.value?.topics.length, 2);
});

test('batch73 hunt studioUx: clearance licence/future verified block, clean passes', () => {
  const clean = {
    themePacingSec: 3,
    learnedStyle: { sourceLabel: 'Creator finance',
      patterns: { avgShotLengthSec: 2 } },
    provider: { status: 'Working', name: 'Groq',
      commercialNote: 'free tier', configured: true,
      lastVerifiedAt: '2026-01-01T00:00:00Z' },
    style: { id: 's1', sourceLabel: 'Creator — finance',
      sourceUrl: 'https://example.com/reel',
      patterns: { avgShotLengthSec: 2, cutsPerMinute: 20,
        pacing: 'fast', captionStyle: 'karaoke' } },
    run: { scenes: [{ sceneNumber: 1, visualAssetId: 'a1' }],
      musicTrack: { title: 'lofi loop', creatorCredit: 'creator',
        licence: 'platform library label recorded' } },
    materials: [{ id: 'a1', title: 'ledger desk',
      licence: 'Pexels licence recorded', creatorCredit: 'creator',
      origin: 'stock' }],
    approvalRun: { approvalStatus: 'pending_creator_approval',
      critique: { verdict: 'FAIL', overallScore: 5,
        failedReasons: ['hook is vague'], suggestedFix: 'name the fee' } },
  };
  const bad = strictStudioUx({
    ...clean,
    provider: { ...clean.provider, lastVerifiedAt: '2999-01-01T00:00:00Z' },
    run: { scenes: [{ sceneNumber: 9876543210, visualAssetId: 'a1' }],
      musicTrack: { title: GUARANTEE, creatorCredit: SPELL,
        licence: GUARANTEE } },
    materials: [{ ...clean.materials[0], licence: GUARANTEE,
      creatorCredit: SPELL, sourcePageUrl: 'https://x.test/98765.43210' }],
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictStudioUx(getter('provider')).verdict, 'block');
  assert.equal(strictStudioUx(null).verdict, 'block');
  const ok = strictStudioUx(clean);
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.match(ok.value?.providerStatus ?? '', /Working/);
  assert.ok(ok.value?.assets?.every((a) => !a.licenceUnknown));
  assert.equal(ok.value?.approval?.canApprove, false);
});

test('batch73 hunt editRecipeTechniques: forged evidence/huge n block, clean passes', () => {
  const bad = strictEditRecipe({
    learnedStyle: { sourceLabel: `${GUARANTEE} ${DEV_PHONE}`,
      patterns: { avgShotLengthSec: 2 } },
    styleSampleSize: 1e9, captionAnimation: GUARANTEE,
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictEditRecipe({
    scenePlan: { title: GUARANTEE, perSceneSec: NaN,
      scenes: Array(100000).fill({ sceneNumber: 9876543210, durationSec: NaN }) },
  }).verdict, 'block');
  assert.equal(strictEditRecipe(getter('learnedStyle')).verdict, 'block');
  const ok = strictEditRecipe({
    learnedStyle: { sourceLabel: 'Creator finance',
      patterns: { avgShotLengthSec: 2 } },
    styleSampleSize: 3, captionAnimation: 'word_stagger',
    scenePlan: { title: 'ledger fees', perSceneSec: 2,
      scenes: [{ sceneNumber: 1, durationSec: 2 },
        { sceneNumber: 2, durationSec: 2, transitionIn: 'crossfade' }] },
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(ok.value?.techniques[0]?.evidence.n, 3);
  assert.equal(ok.value?.plan?.scenes.length, 2);
});

test('batch73 hunt rapidStackGeometryAudit: dotted/spelled/leet block, clean passes', () => {
  for (const titleText of ['98765.43210', SPELL, 'guar4nteed views']) {
    const bad = strictRapidGeometry({
      titleText, labels: ['rent fee', 'card fee'] });
    assert.equal(bad.verdict, 'block', titleText); noEcho(bad);
  }
  assert.equal(strictRapidGeometry(getter('titleText')).verdict, 'block');
  const ok = strictRapidGeometry({
    titleText: 'three fees nobody reads',
    labels: ['rent fee', 'card fee'], handle: '@creator',
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(ok.value?.audit.measured, true);
});

test('batch73 hunt nightLuminance: unsafe source/huge block, clean passes', () => {
  const bad = strictNightLuminance({
    samples: [{ sceneNumber: 9876543210, durationSec: 1e9,
      meanLuminance: 99, source: `${GUARANTEE} ${DEV_PHONE}` }],
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictNightLuminance(getter('samples')).verdict, 'block');
  assert.equal(strictNightLuminance(null).verdict, 'block');
  const ok = strictNightLuminance({
    samples: [
      { sceneNumber: 1, durationSec: 3, meanLuminance: 0.1,
        p95Luminance: 0.2, source: 'frame_sample' },
      { sceneNumber: 2, durationSec: 3, meanLuminance: 0.12,
        p95Luminance: 0.2, source: 'frame_sample' },
    ],
    expectedSceneNumbers: [1, 2], hex: '#101010',
  });
  assert.ok(ok.verdict !== 'block', JSON.stringify(ok).slice(0, 300));
  assert.equal(ok.value?.audit.verdict, 'pass');
});

test('batch73 hunt tasteGuidelines: leet clearance/huge block, clean passes', () => {
  for (const line of [
    'guar4nteed views all rights cleared amazing',
    `amazing ${'word '.repeat(100000)}`,
    SPELL,
  ]) {
    const bad = strictTasteNotes({ line });
    assert.equal(bad.verdict, 'block'); noEcho(bad);
  }
  assert.equal(strictTasteNotes(getter('line')).verdict, 'block');
  const ok = strictTasteNotes({ line: 'amazing fees nobody reads' });
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.notes[0]?.kind, 'hype');
});

test('batch73 hunt specs/fixes: ranked, dry, approval gate on', () => {
  assert.equal(BATCH73_OWNER_FIXES.length, 7);
  assert.match(BATCH73_OWNER_FIXES[0], /modesPipeline/);
  assert.equal(BATCH73_HUNT_QUALITY_SPECS.length, 4);
  assert.deepEqual(BATCH73_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'canal-lock-gate-reveal', 'observatory-dome-open-reveal',
    'tidepool-starfish-reveal', 'granary-chute-pour-reveal',
  ]);
  for (const s of BATCH73_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /never cleared/);
  }
});
