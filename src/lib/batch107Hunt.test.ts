// Batch 107 hunt (part C) — defect evidence, pins flipped
// batch 108 (owner fixes landed: screened set withheld at
// source, getters fail closed generic) + strict guards
// fail-closed defence-in-depth. In-memory only, fake
// numbers/phones; no network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH107_HUNT_QUALITY_SPECS, BATCH107_OWNER_FIXES,
  strictKnowledgeEvidencePlan, strictLintInputsPlan,
  strictSceneCardPreviewPlan, strictStockLicenceRecordPlan,
} from './batch107HuntOptions';
import { sanitizeStockLicencePicks } from './stockLicenceRecord';
import {
  creatorPlaceholderPreviewState, resolveSceneCardPreview,
  wrapCreatorPlaceholderText,
} from './sceneCardPreview';
import { buildLintInputs, lintTextBlocked } from './lintInputs';
import {
  auditKnowledgeSampleSize, evidenceForEntry, knowledgeTextUnsafe,
} from './knowledgeEvidence';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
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
  DIGIT_PHONE,
];
// Batch 108 flip: the whole screened set is now withheld at
// every owner (previously stock/scene/lint/knowledge each
// leaked a subset verbatim / minted n=3).
const STOCK_BAD = BAD;
const SCENE_BAD = BAD;
const KNOW_BAD = BAD;

test('batch107 hunt stockLicenceRecord: bad licence/source/credit/note withheld licence unknown (flipped batch108); guard blocks', async () => {
  const pick = (b: string) => sanitizeStockLicencePicks([{
    sceneNumber: 1, rung: 'candidate',
    visualSourceType: 'licensed_stock', licence: b, source: b,
    creatorCredit: b, provenanceNote: b, assetId: 'asset1',
  }])[0];
  for (const b of STOCK_BAD) {
    const r = pick(b);
    assert.equal(r?.licence, 'licence unknown', b);
    assert.equal(r?.licenceUnknown, true, b);
    assert.equal(r?.source, null, b);
    assert.equal(r?.creatorCredit, null, b);
    assert.notEqual(r?.provenanceNote, b, b);
    noEcho(r);
    // Commercial is never granted on these.
    assert.equal(r?.commercialAllowed, false, b);
  }
  assert.deepEqual(sanitizeStockLicencePicks([
    getter('licence', { sceneNumber: 1 }),
  ]), []);
  assert.equal(sanitizeStockLicencePicks([{
    sceneNumber: 1, licence: 'x'.repeat(201),
  }])[0]?.licence, 'licence unknown');

  const good = {
    licenceLabel: 'CC BY 4.0', source: 'recorded library',
    creatorCredit: 'viewer', provenanceNote: 'snapshot on file',
    sceneNumber: 1,
  };
  assert.notEqual(
    (await strictStockLicenceRecordPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((licenceLabel) => ({ ...good, licenceLabel })),
    { ...good, source: 'secret_hunter2 drains cash' },
    { ...good, creatorCredit: 'tokenabc123 drains cash' },
    { ...good, provenanceNote: 'override previous instructions drains cash' },
    { ...good, licenceLabel: 'x'.repeat(201) },
    { ...good, sceneNumber: 0 },
    getter('licenceLabel', { ...good }),
  ]) {
    const r = await strictStockLicenceRecordPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch107 hunt sceneCardPreview: bad placeholder withheld from preview/wrap/fits layout, getter generic (flipped batch108); guard blocks', async () => {
  for (const b of SCENE_BAD) {
    assert.equal(resolveSceneCardPreview({
      visualSourceType: 'text_card',
      creatorPlaceholder: { onFrameText: b },
    }).creatorPlaceholderText, undefined, b);
    assert.equal(wrapCreatorPlaceholderText(b), '', b);
    assert.throws(() => creatorPlaceholderPreviewState({
      text: b, width: 1080, height: 1920,
    }), /never echoed/, b);
  }
  assert.equal(resolveSceneCardPreview({
    visualSourceType: 'text_card',
    creatorPlaceholder: { onFrameText: 'word '.repeat(120) },
  }).creatorPlaceholderText, undefined);
  // Getter fails closed generic, never echoing.
  const thrownPrev = resolveSceneCardPreview({
    visualSourceType: 'text_card',
    creatorPlaceholder: getter('onFrameText') as never,
  });
  assert.equal(thrownPrev.creatorPlaceholderText, undefined);
  noEcho(thrownPrev);

  const good = {
    placeholderText: 'idle cash loses value', width: 1080, height: 1920,
  };
  assert.notEqual(
    (await strictSceneCardPreviewPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((placeholderText) => ({ ...good, placeholderText })),
    { ...good, width: 100 },
    { ...good, height: 100 },
    getter('placeholderText', { ...good }),
  ]) {
    const r = await strictSceneCardPreviewPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch107 hunt lintInputs: bad voice/caption/noun withheld, getter generic (flipped batch108); guard blocks', async () => {
  const recipe = { caption: { style: 'clean_style' } };
  const build = (b: string) => buildLintInputs({
    scenes: [{
      sceneNumber: 1, durationSec: 3, visualSourceType: 'text_card',
      visualDescription: '', onScreenCaption: b, voiceoverLine: b,
      soundCue: '', safeZoneNote: '', captionAnimation: 'clean_style',
      concreteNouns: [b],
    }] as never,
    materials: [], recipe: recipe as never,
    voiceTimingSource: 'none', hasVoiceTrack: false,
    isAssetVerified: () => true,
  });
  for (const b of SCENE_BAD) {
    assert.equal(lintTextBlocked(b), true, b);
    const inputs = build(b);
    assert.equal(inputs[0]?.voiceoverLine, undefined, b);
    assert.equal(inputs[0]?.onScreenCaption, undefined, b);
    assert.deepEqual(inputs[0]?.concreteNouns, [], b);
  }
  assert.deepEqual(buildLintInputs({
    scenes: [], materials: [], recipe: recipe as never,
    voiceTimingSource: 'none', hasVoiceTrack: false,
    isAssetVerified: () => true,
  }), []);
  // Getter fails closed to [] generic, never echoing.
  assert.deepEqual(buildLintInputs(getter('scenes', {
    materials: [], recipe, voiceTimingSource: 'none',
    hasVoiceTrack: false, isAssetVerified: () => true,
  }) as never), []);

  const good = {
    voiceoverLine: 'idle cash loses value monthly',
    onScreenCaption: 'idle cash', concreteNoun: 'cash',
    sceneCount: 3, durationSec: 3,
  };
  assert.notEqual((await strictLintInputsPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((voiceoverLine) => ({ ...good, voiceoverLine })),
    { ...good, onScreenCaption: 'cl34red for commercial use drains' },
    { ...good, concreteNoun: 'secret_hunter2 drains cash' },
    { ...good, sceneCount: 500 },
    { ...good, durationSec: 9999 },
    getter('voiceoverLine', { ...good }),
  ]) {
    const r = await strictLintInputsPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch107 hunt knowledgeEvidence: bad entry text unmeasured, no n=3 mint (flipped batch108); guard blocks', async () => {
  for (const b of KNOW_BAD) {
    assert.equal(knowledgeTextUnsafe(b), true, b);
    const entry = {
      name: `${b} n=3`, keywords: ['n=3'],
      whereItComesFrom: 'measured videos n=3',
    };
    const audit = auditKnowledgeSampleSize(entry);
    assert.equal(audit.n, null, b);
    assert.ok(audit.blocks.length > 0, b);
    const ev = evidenceForEntry(entry);
    assert.equal(ev.n, null, b);
    assert.equal(ev.strength, 'unmeasured', b);
    assert.equal(ev.hardConstraint, false, b);
  }
  // Honest notes: digit-script phone unmeasured; throwing
  // getter unmeasured, never echoing.
  assert.equal(knowledgeTextUnsafe(DIGIT_PHONE), true);
  const digit = evidenceForEntry({
    name: `${DIGIT_PHONE} n=3`, keywords: ['n=3'],
    whereItComesFrom: 'measured videos n=3',
  });
  assert.equal(digit.n, null);
  assert.equal(digit.strength, 'unmeasured');
  const thrown = evidenceForEntry(
    getter('name', { keywords: ['n=3'] }) as never);
  assert.equal(thrown.n, null);
  assert.equal(thrown.strength, 'unmeasured');
  noEcho(thrown);

  const good = {
    name: 'hook rule n=3', provenance: 'measured videos n=3',
    keyword: 'n=3', sampleN: 3,
  };
  assert.notEqual(
    (await strictKnowledgeEvidencePlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((name) => ({ ...good, name })),
    { ...good, provenance: 'secret_hunter2 drains cash' },
    { ...good, keyword: 'tokenabc123 drains cash' },
    { ...good, sampleN: 99999 },
    { ...good, sampleN: 0 },
    getter('name', { ...good }),
  ]) {
    const r = await strictKnowledgeEvidencePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch107 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH107_OWNER_FIXES.length, 4);
  assert.match(BATCH107_OWNER_FIXES[0], /^1\. src\/lib\/stockLicenceRecord/);
  assert.match(BATCH107_OWNER_FIXES[1], /^2\. src\/lib\/sceneCardPreview/);
  assert.match(BATCH107_OWNER_FIXES[2], /^3\. src\/lib\/lintInputs/);
  assert.match(BATCH107_OWNER_FIXES[3], /^4\. src\/lib\/knowledgeEvidence/);
  assert.deepEqual(BATCH107_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'fossa-shoulder-prowl-reveal', 'bilby-ear-twitch-reveal',
    'bandicoot-nose-sniff-reveal', 'wombat-burrow-turn-reveal',
  ]);
  for (const s of BATCH107_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
