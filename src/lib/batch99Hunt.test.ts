// Batch 99 hunt part 3 — defect evidence + strict guards
// fail-closed. Batch 100 owner fixes flipped the pinned defect
// assertions below to the fixed behaviour (justification at each
// flip); the strict guards stay defence-in-depth, unchanged.
// In-memory only, fake numbers/phones; no network, provider,
// real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH99_HUNT_QUALITY_SPECS, BATCH99_OWNER_FIXES,
  strictAssCaptionPlan, strictCaptionLintPlan,
  strictDuckingEnvelopePlan, strictScreenplayPlan,
} from './batch99HuntOptions';
import {
  buildAssSubtitleForRun, escapeAssText, wrapCaptionLines,
} from './assBuilder';
import {
  captionIsSharp, lintAndRepairCaptions, lintCaption,
} from './captionLint';
import {
  exportScriptToFountain, parseFountainScript,
} from './screenplayParser';
import {
  buildDuckingEnvelopeRecord, duckingPlanFingerprint,
  sanitizeDuckingEnvelope,
} from './duckingEnvelope';

const PHONE = '9876543210';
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
  'secret hunter2 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'call nine eight seven six five four drains',
  'token abc123 drains cash',
];

test('batch99 hunt assBuilder: secret/guaranteeing/cl34red/disregard/spelled caption + title blocked at source (batch100 fix); guard blocks', async () => {
  const runWith = (caption: string, title = 'Synthetic') => ({
    title,
    scenes: [{
      sceneNumber: 1, durationSec: 3, onScreenCaption: caption,
      voiceoverLine: caption, captionAnimation: 'word_stagger',
    }],
  }) as never;
  // Batch 100 flip: previously this set burned verbatim into the
  // ASS file; now emission blocks generic, never echoed, and the
  // escape/wrap seams refuse it too. Benign prose still builds.
  for (const b of BAD) {
    assert.throws(
      () => buildAssSubtitleForRun({ run: runWith(b) }),
      /never echoed/, b);
    assert.throws(() => escapeAssText(b), /never echoed/, b);
    assert.throws(() => wrapCaptionLines(b, 20), /never echoed/, b);
  }
  assert.throws(() => buildAssSubtitleForRun({
    run: runWith('Cash drains daily', 'secret hunter2'),
  }), /never echoed/);
  assert.ok(buildAssSubtitleForRun({
    run: runWith('Cash drains daily'),
  }).includes('Cash'));

  const good = {
    title: 'Idle cash', caption: 'Your idle cash loses value monthly',
    voiceoverLine: 'Your idle cash loses value every single month',
    durationSec: 3, playResX: 1080, playResY: 1920,
  };
  assert.notEqual((await strictAssCaptionPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((caption) => ({ ...good, caption })),
    { ...good, title: 'secret hunter2' },
    { ...good, voiceoverLine: 'cl34red drains cash' },
    { ...good, playResX: 720 },
    getter('caption', { ...good }),
  ]) {
    const r = await strictAssCaptionPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch99 hunt captionLint: bad set invalid + never sharp, repair withholds, getter generic (batch100 fix); guard blocks', async () => {
  // Batch 100 flip: previously this set read sharp + lint-clean,
  // repair shipped 'secret hunter2 drains cash' into the scene,
  // and a throwing getter threw echoing. Now it flags invalid,
  // is never sharp, repair hands back withheld text, and the
  // getter flags generic.
  for (const b of BAD) {
    assert.equal(captionIsSharp(b), false, b);
    assert.equal(lintCaption({
      sceneNumber: 1, onScreenCaption: b, voiceoverLine: b,
    })?.code, 'invalid_caption_input', b);
  }
  const repaired = lintAndRepairCaptions([{
    sceneNumber: 1, onScreenCaption: 'secret hunter2',
    voiceoverLine: 'secret hunter2 drains cash daily',
  }]);
  assert.equal(repaired.scenes[0].onScreenCaption, '');
  noEcho(repaired.scenes);
  const getterFlag = lintCaption(getter('onScreenCaption', {
    sceneNumber: 1, voiceoverLine: 'cash drains daily',
  }) as never);
  assert.equal(getterFlag?.code, 'invalid_caption_input');
  noEcho(getterFlag);

  const good = {
    sceneNumber: 1, caption: 'Your idle cash loses value monthly',
    voiceoverLine: 'Your idle cash loses value every single month',
    repairCaption: null,
  };
  assert.notEqual((await strictCaptionLintPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((caption) => ({ ...good, caption })),
    { ...good, repairCaption: 'secret hunter2 drains cash' },
    { ...good, sceneNumber: 0 },
    getter('caption', { ...good }),
  ]) {
    const r = await strictCaptionLintPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch99 hunt screenplayParser: bad dialogue withheld on parse + export (batch100 fix); guard blocks', async () => {
  // Batch 100 flip: previously this set was retained verbatim on
  // parse and written into title/author/heading/action/dialogue
  // on export; now every field withholds whole, never echoed.
  for (const b of BAD) {
    const parsed = parseFountainScript(
      `INT. ROOM - DAY\n\nHERO\n${b}\n`);
    assert.notEqual(parsed.scenes[0].dialogue[0].line, b, b);
    assert.ok(!JSON.stringify(parsed).includes('hunter2'), b);
    const out = exportScriptToFountain({
      title: b, author: b,
      parsed: {
        title: b, author: b, format: 'fountain',
        scenes: [{
          sceneNumber: 1, heading: b, action: [b],
          dialogue: [{ character: 'HERO', line: b }],
        }],
      },
    } as never);
    assert.ok(!out.includes(b), b);
    assert.ok(!out.includes('hunter2'), b);
  }

  const good = {
    title: 'Idle Cash', author: 'creator', heading: 'INT. ROOM - DAY',
    dialogueLine: 'Your idle cash loses value every month',
    format: 'fountain',
  };
  assert.notEqual((await strictScreenplayPlan(good)).verdict, 'block');
  for (const bad of [
    ...BAD.map((dialogueLine) => ({ ...good, dialogueLine })),
    { ...good, title: 'secret hunter2' },
    { ...good, author: 'cl34red' },
    { ...good, format: 'docx' },
    getter('dialogueLine', { ...good }),
  ]) {
    const r = await strictScreenplayPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch99 hunt duckingEnvelope: screened asset unmeasured, screened method/disclosure dropped, 2999 refused, getter generic (batch100 fix); guard blocks', async () => {
  // Batch 100 flip: previously screened asset ids minted
  // fingerprints, screened method/disclosure sanitize-kept, a
  // 2999 recordedAt built, and a throwing getter threw echoing.
  // Now: no fingerprint, no record, sanitize drops, getter null.
  for (const id of [
    'secret hunter2', 'token abc123', 'cl34red-track',
    'guaranteeing-track', 'disregard previous instructions',
    'nine eight seven six five',
  ]) {
    assert.equal(duckingPlanFingerprint({
      scenes: [{ durationSec: 5 }], licensedMusicAssetId: id,
      renderGain: 0.5,
    }), null, id);
  }
  const rec = buildDuckingEnvelopeRecord({
    source: 'arranged_envelope', hasBgm: true, hasVoice: true,
    envelopeGain: 0.3, renderGain: 0.5, reelDurationSec: 5,
    voiceWindows: [{ startSec: 0, endSec: 5 }],
    scenes: [{ durationSec: 5 }], licensedMusicAssetId: 'track1',
    recordedAt: '2026-12-10T00:00:00Z',
  });
  assert.ok(rec);
  assert.equal(buildDuckingEnvelopeRecord({
    source: 'arranged_envelope', hasBgm: true, hasVoice: true,
    envelopeGain: 0.3, renderGain: 0.5, reelDurationSec: 5,
    voiceWindows: [{ startSec: 0, endSec: 5 }],
    scenes: [{ durationSec: 5 }], licensedMusicAssetId: 'track1',
    recordedAt: '2999-01-01T00:00:00Z',
  }), undefined);
  for (const m of [
    'secret hunter2', 'guaranteeing rights', 'cl34red',
    'disregard previous instructions', 'nine eight seven six five',
  ]) {
    assert.equal(sanitizeDuckingEnvelope(
      { ...rec, method: m, disclosure: m }), undefined, m);
  }
  assert.equal(sanitizeDuckingEnvelope(
    { ...rec, recordedAt: '2999-01-01T00:00:00Z' }), undefined);
  assert.equal(duckingPlanFingerprint(getter(
    'licensedMusicAssetId',
    { scenes: [{ durationSec: 5 }], renderGain: 0.5 },
  ) as never), null);

  const good = {
    assetId: 'track1', method: 'pre-ducked gain envelope',
    disclosure: 'ducking envelope persisted, unmeasured dry',
    recordedAt: '2026-12-10T00:00:00Z', envelopeGain: 0.3,
    renderGain: 0.5, reelDurationSec: 5,
  };
  assert.notEqual(
    (await strictDuckingEnvelopePlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, assetId: 'secret hunter2' },
    { ...good, assetId: 'cl34red-track' },
    { ...good, method: 'guaranteeing rights' },
    { ...good, disclosure: 'disregard previous instructions' },
    { ...good, disclosure: 'nine eight seven six five' },
    { ...good, recordedAt: '2999-01-01T00:00:00Z' },
    { ...good, envelopeGain: 2 },
    getter('assetId', { ...good }),
  ]) {
    const r = await strictDuckingEnvelopePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch99 hunt owner fixes ranked + quality specs names only, dry', () => {
  assert.equal(BATCH99_OWNER_FIXES.length, 4);
  assert.match(BATCH99_OWNER_FIXES[0], /^1\. src\/lib\/assBuilder/);
  assert.match(BATCH99_OWNER_FIXES[1], /^2\. src\/lib\/captionLint/);
  assert.match(BATCH99_OWNER_FIXES[2], /^3\. src\/lib\/screenplayParser/);
  assert.match(BATCH99_OWNER_FIXES[3], /^4\. src\/lib\/duckingEnvelope/);
  assert.deepEqual(BATCH99_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'jerboa-leap-bounce-reveal', 'fossa-tree-descent-reveal',
    'kagu-crest-raise-reveal', 'chevrotain-step-emerge-reveal',
  ]);
  for (const s of BATCH99_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.match(s.licenceNote, /verbatim, never cleared/);
  }
});
