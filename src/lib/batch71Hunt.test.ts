import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH71_HUNT_QUALITY_SPECS, BATCH71_OWNER_FIXES,
  strictBeatRecut, strictInboxTriage, strictJudgeRecord,
  strictKnowledgeEvidence, strictRunAssetReferences,
  strictUploadDigest, strictVisualEvidence,
} from './batch71HuntOptions';

const PHONE = '9876543210';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
};

test('batch71 hunt inboxTriage: leet self-harm/spelled draft block, clean passes', () => {
  for (const message of ['k1ll myself', 'k i l l myself', 'suic1de tonight']) {
    const bad = strictInboxTriage({ message });
    assert.equal(bad.verdict, 'block', message); noEcho(bad);
  }
  const draft = strictInboxTriage({
    message: 'great reel, loved it',
    draft: 'call me at nine eight seven six five, price five thousand only',
  });
  assert.equal(draft.verdict, 'block'); noEcho(draft);
  assert.equal(strictInboxTriage(null).verdict, 'block');
  const ok = strictInboxTriage({
    message: 'great reel, loved the ledger breakdown',
    draft: 'thanks for watching, glad it helped',
  });
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.triage.aiDraftBlocked, false);
});

test('batch71 hunt runAssetReferences: case-twin/phone block, clean passes', () => {
  const twin = strictRunAssetReferences({
    run: { scenes: [], usedCreatorMaterialIds: ['A1'] },
    materials: [
      { id: 'A1', origin: 'creator_original' },
      { id: 'a1', origin: 'stock' },
    ],
  });
  assert.equal(twin.verdict, 'block'); noEcho(twin);
  const phone = strictRunAssetReferences({
    run: { scenes: [{ visualAssetId: PHONE }] }, materials: [],
  });
  assert.equal(phone.verdict, 'block'); noEcho(phone);
  assert.equal(strictRunAssetReferences(null).verdict, 'block');
  const ok = strictRunAssetReferences({
    run: { scenes: [{ visualAssetId: 'm1' }], usedCreatorMaterialIds: ['m2'] },
    materials: [{ id: 'm2', origin: 'creator_original' }],
  });
  assert.ok(ok.verdict !== 'block');
  assert.deepEqual(ok.value?.referenced, ['m1', 'm2']);
});

test('batch71 hunt judgeRecord: phone model blocks, clean passes', () => {
  for (const reviewerModel of [`${PHONE}a`, '98765/43210', PHONE]) {
    const bad = strictJudgeRecord({
      current: { reviewerModel, judgePromptHash: 'a'.repeat(12) },
    });
    assert.equal(bad.verdict, 'block', reviewerModel); noEcho(bad);
  }
  // Batch95: degenerate repeated-char hash refused at owner,
  // so clean fixture uses a realistic varied hash.
  const ok = strictJudgeRecord({
    current: { reviewerModel: 'gemini-2.5-flash', judgePromptHash: 'a1b2c3d4e5f6' },
    previous: { reviewerModel: 'gemini-2.5-flash', judgePromptHash: 'a1b2c3d4e5f6' },
  });
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.change, null);
});

test('batch71 hunt visualEvidence: future/huge/truncated block, clean passes', () => {
  const clean = {
    source: 'caller_measured', method: 'pixels measured on export frame',
    subjectBox: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
    canvasAspect: 0.5625,
    meanColour: { r: 10, g: 20, b: 30, scale: '0-255' },
    typeBasePx: 40,
    layoutRects: [{ label: 'caption', x: 0, y: 0, w: 100, h: 40 }],
    captionBand: { alpha: 0.6 },
    measuredAt: '2026-01-01T00:00:00Z',
    scenes: [{ sceneNumber: 1, durationSec: 3, onScreenCaption: 'ledger basics' }],
  };
  assert.equal(strictVisualEvidence({
    ...clean, measuredAt: '9999-01-01T00:00:00Z', canvasAspect: 1e9,
  }).verdict, 'block');
  assert.equal(strictVisualEvidence({
    ...clean,
    layoutRects: Array.from({ length: 100 }, (_, i) => (
      { label: `r${i}`, x: 0, y: 0, w: 10, h: 10 })),
  }).verdict, 'block');
  assert.equal(strictVisualEvidence({
    ...clean, method: `call ${PHONE} ${GUARANTEE}`,
  }).verdict, 'block');
  const ok = strictVisualEvidence(clean);
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.audit.verdict, 'pass');
});

test('batch71 hunt uploadDigestRecord: phone/future/corrupt block, clean passes', () => {
  const digest = 'b'.repeat(64);
  const clean = {
    uploadId: 'upload-1', filename: 'clip.mp4', sizeBytes: 10,
    totalChunks: 1, chunkSize: 10, chunkSha256: [digest],
    expectedWholeFileSha256: digest, assembledWholeFileSha256: digest,
    chunksReverified: true, recordedAt: '2026-01-01T00:00:00Z',
  };
  const bad = strictUploadDigest({
    ...clean, uploadId: PHONE, filename: `${PHONE}.mp4`,
    recordedAt: '2999-01-01T00:00:00Z',
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictUploadDigest({
    ...clean, sizeBytes: NaN, totalChunks: '1',
  }).verdict, 'block');
  assert.equal(strictUploadDigest({
    ...clean, totalChunks: 1_000_000, chunkSha256: [],
  }).verdict, 'block');
  const ok = strictUploadDigest(clean);
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.record.digestVerified, true);
});

test('batch71 hunt knowledgeEvidence: digit-script conflict/unbounded block, clean passes', () => {
  const conflict = strictKnowledgeEvidence({
    entry: {
      name: 'hook rule (n=3)', keywords: ['n=3'],
      whereItComesFrom: 'measured across n=९९९९९ videos',
    },
  });
  assert.equal(conflict.verdict, 'block'); noEcho(conflict);
  assert.equal(strictKnowledgeEvidence({
    entry: { name: 'hook rule (n=3)', keywords: Array(200000).fill('n=3') },
  }).verdict, 'block');
  const ok = strictKnowledgeEvidence({
    entry: {
      name: 'hook rule (n=3)', keywords: ['n=3'],
      whereItComesFrom: 'measured across n=3 videos',
    },
  });
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.n, 3);
  assert.equal(ok.value?.evidence.hardConstraint, false);
});

test('batch71 hunt beatSnappedRecut: phone id/unbounded block, clean passes', () => {
  const beatMap = { source: 'declared', bpm: null, beatsSec: [3], downbeatsSec: [3] };
  const bad = strictBeatRecut({
    scenes: [{ id: PHONE, durationSec: 3 }, { id: 's2', durationSec: 3 }],
    beatMap,
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictBeatRecut({
    scenes: Array(100000).fill({ id: 's1', durationSec: 1 }), beatMap,
  }).verdict, 'block');
  assert.equal(strictBeatRecut(null).verdict, 'block');
  const ok = strictBeatRecut({
    scenes: [{ id: 's1', durationSec: 3 }, { id: 's2', durationSec: 3 }],
    beatMap,
  });
  assert.ok(ok.verdict !== 'block');
  assert.equal(ok.value?.plan.approvalRequired, true);
  assert.equal(ok.value?.plan.autoApply, false);
});

test('batch71 hunt specs/fixes: ranked, dry, approval gate on', () => {
  assert.equal(BATCH71_OWNER_FIXES.length, 7);
  assert.match(BATCH71_OWNER_FIXES[0], /inboxTriage/);
  assert.equal(BATCH71_HUNT_QUALITY_SPECS.length, 4);
  assert.deepEqual(BATCH71_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'portcullis-gate-rise-reveal', 'turnstile-arm-rotate-reveal',
    'trapdoor-panel-drop-reveal', 'harbour-lock-gate-swing-reveal',
  ]);
  for (const s of BATCH71_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /never cleared/);
  }
});
