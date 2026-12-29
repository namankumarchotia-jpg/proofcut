import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH70_HUNT_QUALITY_SPECS, BATCH70_OWNER_FIXES,
  strictContentSniff, strictCreatorLanePlan, strictCreatorLaneRole,
  strictEditPlan, strictEditPlanText, strictFirstSecondFragment,
  strictFirstSecondPrompt, strictGenerationQualityPacing,
  strictGenerationQualityText, strictPersonalModeGate,
  strictScriptToVideo,
} from './batch70HuntOptions';

const PHONE = '9876543210';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
};

test('batch70 hunt firstSecondStake: phone prompt/NaN budget block, clean passes', () => {
  const clean = {
    hook: 'your savings account is losing money',
    scene: {
      voiceoverLine: 'your savings sat idle losing money',
      onScreenCaption: 'savings losing money',
      visualDescription: 'hands counting cash on a ledger',
    },
    audit: { channels: [{
      channel: 'spoken', pass: false,
      evidence: 'no stake', directive: 'name the cost', judged: 'line',
    }] },
    buyerDetail: 'savings sat idle in my account',
    maxSpokenWords: 12,
  };
  const bad = strictFirstSecondPrompt({
    ...clean, hook: `call ${PHONE} ${GUARANTEE}`,
    buyerDetail: PHONE, maxSpokenWords: NaN,
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictFirstSecondPrompt(null).verdict, 'block');
  assert.ok(strictFirstSecondPrompt(clean).verdict !== 'block');
  assert.equal(strictFirstSecondFragment({
    buyerDetail: `call ${PHONE}`, originalText: GUARANTEE,
  }).verdict, 'block');
  assert.ok(strictFirstSecondFragment({
    buyerDetail: 'my savings sat idle losing money in the account',
    originalText: 'savings losing money',
  }).verdict !== 'block');
});

test('batch70 hunt generationQuality: phone spelled/guarantee/NaN block, clean passes', () => {
  const scenes = [{
    voiceoverLine: 'savings sat idle losing money',
    onScreenCaption: 'savings idle', durationSec: 3,
  }];
  const bad = strictGenerationQualityText({
    voiceoverLine: `call ${PHONE} ${GUARANTEE}`, scenes,
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.ok(strictGenerationQualityText({
    voiceoverLine: 'you save 5000 rupees monthly', scenes,
  }).verdict !== 'block');
  assert.equal(strictGenerationQualityPacing({
    learnedAvgShotLengthSec: NaN,
    scenes: [{ voiceoverLine: PHONE, durationSec: NaN }],
  }).verdict, 'block');
  assert.ok(strictGenerationQualityPacing({
    learnedAvgShotLengthSec: 2.8, scenes,
  }).verdict !== 'block');
});

test('batch70 hunt creatorVisualLane: forged role/unbounded materials block, clean passes', () => {
  assert.equal(strictCreatorLaneRole({
    role: PHONE, scenes: [{ visualSourceType: 'stock' }],
  }).verdict, 'block');
  assert.ok(strictCreatorLaneRole({
    role: 'b_roll', scenes: [{ visualSourceType: 'stock' }],
  }).verdict !== 'block');
  assert.equal(strictCreatorLanePlan(null).verdict, 'block');
  assert.equal(strictCreatorLanePlan({
    lane: 'auto', materials: Array(100000).fill({ id: 'm1' }),
    scenes: [{ durationSec: 3 }],
  }).verdict, 'block');
  const ok = strictCreatorLanePlan({
    lane: 'auto', materials: [], scenes: [{ durationSec: 3 }],
  });
  assert.ok(ok.verdict !== 'block');
});

test('batch70 hunt editPlan: phone/unbounded block, clean passes', () => {
  const plan = {
    version: 1, formatId: 'travel', title: 'Travel montage sample',
    scenes: [{
      id: 's1', startSec: 0, durationSec: 1.9, role: 'hook',
      techniques: [{ techniqueId: 'hard-cut', params: {} }],
    }],
    globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }],
  };
  const bad = strictEditPlan({
    plan: { ...plan, title: `call ${PHONE} ${GUARANTEE}` },
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.equal(strictEditPlan({
    plan: { ...plan, scenes: Array(100000).fill(plan.scenes[0]) },
  }).verdict, 'block');
  assert.ok(strictEditPlan({ plan }).verdict !== 'block');
  assert.equal(strictEditPlanText({ text: PHONE }).verdict, 'block');
  assert.ok(strictEditPlanText({ text: 'ledger basics' }).verdict !== 'block');
});

test('batch70 hunt contentSniff: phone name/huge head block, clean passes', () => {
  const mp4 = new Uint8Array(64);
  mp4.set([0, 0, 0, 24], 0);
  mp4.set([...'ftypisom'].map((c) => c.charCodeAt(0)), 4);
  assert.equal(strictContentSniff({
    filename: `${PHONE}.mp4`, headBytes: mp4,
  }).verdict, 'block');
  assert.equal(strictContentSniff({
    filename: 'clip.mp4', headBytes: new Uint8Array(5_000_000),
  }).verdict, 'block');
  const ok = strictContentSniff({ filename: 'clip.mp4', headBytes: mp4 });
  assert.ok(ok.verdict !== 'block' && ok.value?.gate.allowed === true);
});

test('batch70 hunt personalMode: corrupt/guarantee block, clean passes', () => {
  const clean = {
    mode: 'agency', licenceNote: 'CC BY 4.0, credit given',
    entries: [{ id: 'a1' }], commercial: true,
    reasons: ['hook is generic'], serverContext: {},
  };
  const bad = strictPersonalModeGate({
    ...clean, mode: PHONE, licenceNote: GUARANTEE, entries: null,
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.ok(strictPersonalModeGate(clean).verdict !== 'block');
});

test('batch70 hunt scriptToVideo: phone beats block, clean passes', () => {
  const draft = {
    topic: 'savings', buyerDetail: 'savings sat idle',
    beats: [{
      spokenLine: 'show the ledger losing money',
      captionText: 'ledger losing money',
      visualDescription: 'hands counting cash', role: 'hook',
    }],
  };
  const bad = strictScriptToVideo({
    draft: { ...draft, beats: [{ spokenLine: `call ${PHONE} ${GUARANTEE}` }] },
    spokenLine: PHONE,
  });
  assert.equal(bad.verdict, 'block'); noEcho(bad);
  assert.ok(strictScriptToVideo({
    draft, spokenLine: 'show the ledger losing money',
  }).verdict !== 'block');
});

test('batch70 hunt specs/fixes: ranked, dry, approval gate on', () => {
  assert.equal(BATCH70_OWNER_FIXES.length, 7);
  assert.match(BATCH70_OWNER_FIXES[0], /firstSecondStake/);
  assert.equal(BATCH70_HUNT_QUALITY_SPECS.length, 4);
  for (const s of BATCH70_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /never cleared/);
  }
});
