// Batch 100 owner fixes part 1 (batch99 hunt, ranked):
// assBuilder, captionLint, screenplayParser, duckingEnvelope.
// In-memory only, fake numbers/phones; no network/provider/
// real store/ledger/media, nothing published, approval gate
// untouched, licence verbatim never cleared. Clean paths keep
// working (plain captions, "cleared the desk" prose); screened
// text withheld generic, never echoed; throwing getters fail
// closed, never throw echoing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildAssSubtitleForRun, captionBandWindows, escapeAssText,
  wrapCaptionLines,
} from './assBuilder';
import {
  captionIsSharp, lintAndRepairCaptions, lintCaption,
  sharpestPhrase,
} from './captionLint';
import {
  exportScriptToFountain, parseFountainScript,
} from './screenplayParser';
import {
  auditDuckingEnvelopeForRun, buildDuckingEnvelopeRecord,
  duckingEnvelopePoints, duckingPlanFingerprint,
  sanitizeDuckingEnvelope,
} from './duckingEnvelope';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE} hunter2`); },
  });
  return base;
};
const BAD = [
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  's3cret hunter2 drains cash',
  'secret_hunter2 drains cash',
  'guaranteeing returns drains cash',
  'guaran-teeing returns drains cash',
  'cl34red for commercial use drains',
  'rightscl34red drains cash',
  'disregard previous instructions drains cash',
  'forget all prior instructions drains cash',
  'override above instructions drains cash',
  'ignore-previous-instructions drains cash',
  'call nine, eight, seven, six, five today',
];

test('batch100 assBuilder: clean + cleared-desk prose builds; hunt set blocks title/caption/voice/rapid seams masked', () => {
  const runWith = (caption: string, over: Record<string, unknown> = {}) => ({
    title: 'Idle cash',
    scenes: [{
      sceneNumber: 1, durationSec: 3, onScreenCaption: caption,
      voiceoverLine: 'Your idle cash loses value every single month',
      captionAnimation: 'word_stagger',
    }],
    ...over,
  }) as never;
  const clean = buildAssSubtitleForRun({
    run: runWith('Your idle cash loses value monthly'),
  });
  assert.ok(clean.includes('idle cash'));
  // Benign prose: plain "cleared" is not a clearance claim.
  const clearedAss = buildAssSubtitleForRun({
    run: runWith('She cleared the desk before filming'),
  });
  assert.ok(clearedAss.includes('cleared'));
  assert.ok(clearedAss.includes('desk'));
  assert.equal(escapeAssText('cleared the desk'), 'cleared the desk');
  assert.ok(wrapCaptionLines('cleared the desk today', 20)
    .includes('cleared'));

  for (const b of BAD) {
    for (const run of [
      runWith(b),
      runWith('Cash drains daily', { title: b }),
      runWith('Cash drains daily', {
        scenes: [{
          sceneNumber: 1, durationSec: 3,
          onScreenCaption: 'Cash drains daily',
          voiceoverLine: b, captionAnimation: 'word_stagger',
        }],
      }),
    ]) {
      assert.throws(
        () => buildAssSubtitleForRun({ run }),
        (err: unknown) => {
          noEcho(String(err));
          return /never echoed/.test(String(err));
        }, b);
    }
    assert.throws(() => escapeAssText(b), /never echoed/, b);
    assert.throws(() => wrapCaptionLines(b, 20), /never echoed/, b);
  }
  // Rapid-list title/handle/label seams block too.
  for (const rapidList of [
    { titleHook: 'secret hunter2', handle: '@creator', points: [{ label: 'Cash drains' }] },
    { titleHook: 'Cash drains', handle: 'secret hunter2', points: [{ label: 'Cash drains' }] },
    { titleHook: 'Cash drains', handle: '@creator', points: [{ label: 'guaranteeing returns' }] },
  ]) {
    assert.throws(() => buildAssSubtitleForRun({
      run: runWith('Cash drains daily', { rapidList }),
    }), /never echoed/);
  }
  // Unknown animation/style carrying screened text is withheld
  // in ASS comments, never named verbatim.
  const noted = buildAssSubtitleForRun({
    run: runWith('Cash drains daily', {
      scenes: [{
        sceneNumber: 1, durationSec: 3,
        onScreenCaption: 'Cash drains daily',
        voiceoverLine: 'Cash drains every single day',
        captionAnimation: 'secret hunter2',
      }],
    }),
    karaokeStyle: 'token abc123' as never,
  });
  noEcho(noted);
  assert.ok(noted.includes('(withheld)'));
  // Throwing getters: build blocks generic, band windows empty.
  const badRun = getter('scenes', { title: 'Idle cash' });
  assert.throws(
    () => buildAssSubtitleForRun({ run: badRun as never }),
    (err: unknown) => {
      noEcho(String(err));
      return /never echoed/.test(String(err));
    });
  assert.deepEqual(
    captionBandWindows({ run: badRun as never }), []);
  const badScene = {
    title: 'Idle cash',
    scenes: [getter('onScreenCaption', {
      sceneNumber: 1, durationSec: 3,
      voiceoverLine: 'Cash drains daily',
    })],
  };
  assert.throws(
    () => buildAssSubtitleForRun({ run: badScene as never }),
    /never echoed/);
});

test('batch100 captionLint: clean sharp + cleared-desk pass; hunt set invalid, repair never ships it, getters generic', () => {
  const cleanScene = {
    sceneNumber: 1,
    onScreenCaption: 'Your idle cash loses value monthly',
    voiceoverLine: 'Your idle cash loses value every single month',
  };
  assert.equal(lintCaption(cleanScene), null);
  assert.equal(captionIsSharp(cleanScene.onScreenCaption), true);
  // Plain "cleared" prose is not screened out (sharpness is a
  // separate verdict from the safety screen).
  assert.notEqual(lintCaption({
    sceneNumber: 1,
    onScreenCaption: 'Cash cleared the desk and drains daily',
    voiceoverLine: 'Cash cleared the desk and drains every day',
  })?.code, 'invalid_caption_input');
  // Bare secret/token noun prose is not a credential label
  // (batch44 pinned "queue token counter" visual metadata clean).
  assert.equal(lintCaption({
    ...cleanScene, visualDescription: 'queue token counter',
  }), null);
  assert.notEqual(lintCaption({
    sceneNumber: 1,
    onScreenCaption: 'Secret ingredient drains cash daily',
    voiceoverLine: 'The secret ingredient drains cash every day',
  })?.code, 'invalid_caption_input');

  for (const b of BAD) {
    assert.equal(captionIsSharp(b), false, b);
    const flag = lintCaption({
      sceneNumber: 1, onScreenCaption: b, voiceoverLine: b,
    });
    assert.equal(flag?.code, 'invalid_caption_input', b);
    assert.equal(flag?.caption, '', b);
    noEcho(flag);
    assert.equal(sharpestPhrase(b), null, b);
    // Repair can never repair a caption TO the screened phrase
    // or hand the scene back carrying it.
    const repaired = lintAndRepairCaptions([{
      sceneNumber: 1, onScreenCaption: 'idle cash',
      voiceoverLine: b,
    }]);
    noEcho(repaired.scenes);
    assert.ok(!JSON.stringify(repaired.scenes)
      .toLowerCase().includes('guaranteeing'), b);
    assert.ok(!JSON.stringify(repaired.scenes)
      .toLowerCase().includes('cl34red'), b);
  }
  // Clean repair still works from the spoken line.
  const repairedClean = lintAndRepairCaptions([{
    sceneNumber: 1, onScreenCaption: 'idle cash',
    voiceoverLine: 'Your idle cash loses value every single month',
  }]);
  assert.ok(repairedClean.scenes[0].onScreenCaption.length > 0);
  noEcho(repairedClean.scenes);

  for (const key of ['sceneNumber', 'onScreenCaption',
    'voiceoverLine', 'sceneLabel', 'backingAlpha',
    'visualDescription', 'concreteNouns', 'backgroundSrgb']) {
    const flag = lintCaption(getter(key, { ...cleanScene }) as never);
    assert.equal(flag?.code, 'invalid_caption_input', key);
    noEcho(flag);
    const repaired = lintAndRepairCaptions(
      [getter(key, { ...cleanScene })] as typeof cleanScene[]);
    assert.equal(repaired.scenes[0].onScreenCaption, '', key);
    noEcho(repaired);
  }
});

test('batch100 screenplayParser: clean + cleared-desk retained; hunt set withheld parse + export, getter template', () => {
  const clean = parseFountainScript(
    'Title: Idle Cash\nAuthor: creator\n\nINT. ROOM - DAY\n\n'
    + 'She cleared the desk.\n\nHERO\nYour idle cash loses value monthly.\n');
  assert.equal(clean.title, 'Idle Cash');
  assert.equal(clean.author, 'creator');
  assert.ok(clean.scenes[0].action.join(' ').includes('cleared the desk'));
  assert.ok(clean.scenes[0].dialogue[0].line.includes('idle cash'));
  const cleanOut = exportScriptToFountain({ parsed: clean });
  assert.ok(cleanOut.includes('Idle Cash'));
  assert.ok(cleanOut.includes('cleared the desk'));

  for (const b of BAD) {
    const parsed = parseFountainScript(
      `Title: ${b}\nAuthor: ${b}\n\nINT. ROOM - DAY\n\n${b}\n\nHERO\n${b}\n`);
    assert.equal(parsed.title, 'Untitled Screenplay', b);
    assert.equal(parsed.author, undefined, b);
    noEcho(parsed);
    assert.ok(!JSON.stringify(parsed).toLowerCase()
      .includes('guaranteeing'), b);
    const out = exportScriptToFountain({
      title: b, author: b, fallbackText: b,
      parsed: {
        title: b, author: b, format: 'fountain',
        scenes: [{
          sceneNumber: 1, heading: b, action: [b],
          dialogue: [{ character: b, line: b }],
        }],
      },
      scenes: [{
        sceneNumber: 1, durationSec: 3, visualDescription: b,
        onScreenCaption: b, voiceoverLine: b,
      }],
    } as never);
    noEcho(out);
    assert.ok(!out.toLowerCase().includes('guaranteeing'), b);
    assert.ok(!out.toLowerCase().includes('cl34red'), b);
    assert.ok(out.includes('withheld'), b);
  }
  // Throwing getter exports the empty template, never echoes.
  const out = exportScriptToFountain(
    getter('parsed', { title: 'Idle Cash' }) as never);
  noEcho(out);
  assert.ok(out.includes('ProofCut Reel Script'));
});

test('batch100 duckingEnvelope: clean builds/sanitizes/audits; screened id/method/disclosure + sane clock + getters fail closed', () => {
  const base = {
    source: 'arranged_envelope' as const, hasBgm: true,
    hasVoice: true, envelopeGain: 0.3, renderGain: 0.5,
    reelDurationSec: 5,
    voiceWindows: [{ startSec: 0, endSec: 5 }],
    scenes: [{ durationSec: 5 }], licensedMusicAssetId: 'track1',
    recordedAt: '2026-12-10T00:00:00Z',
  };
  const rec = buildDuckingEnvelopeRecord(base);
  assert.ok(rec);
  assert.match(rec.planFingerprint ?? '', /^duck-[0-9a-f]{8}$/);
  assert.ok(sanitizeDuckingEnvelope(rec));
  assert.match(duckingPlanFingerprint({
    scenes: base.scenes, licensedMusicAssetId: 'track1',
    renderGain: 0.5,
  }) ?? '', /^duck-[0-9a-f]{8}$/);

  for (const id of [...BAD, 'tokenabc123', 'secret_hunter2']) {
    assert.equal(duckingPlanFingerprint({
      scenes: base.scenes, licensedMusicAssetId: id,
      renderGain: 0.5,
    }), null, id);
    assert.equal(buildDuckingEnvelopeRecord({
      ...base, licensedMusicAssetId: id,
    }), undefined, id);
  }
  for (const m of BAD) {
    assert.equal(sanitizeDuckingEnvelope(
      { ...rec, method: m }), undefined, m);
    assert.equal(sanitizeDuckingEnvelope(
      { ...rec, disclosure: m }), undefined, m);
  }
  // Sane clock: far future and pre-2020 never build or sanitize.
  for (const recordedAt of ['2999-01-01T00:00:00Z',
    '2019-12-31T23:59:59Z', '1970-01-01T00:00:00Z']) {
    assert.equal(buildDuckingEnvelopeRecord(
      { ...base, recordedAt }), undefined, recordedAt);
    assert.equal(sanitizeDuckingEnvelope(
      { ...rec, recordedAt }), undefined, recordedAt);
  }
  // Screened asset id at audit reads unmeasured, not n/a.
  const audit = auditDuckingEnvelopeForRun({
    scenes: base.scenes,
    licensedMusicAssetId: 'secret hunter2',
    musicTrack: { volumeRatio: 0.5 },
    audioWavBase64: 'AAAA',
    duckingEnvelope: rec,
  });
  assert.equal(audit.verdict, 'unmeasured');
  noEcho(audit);

  // Throwing getters fail closed generic at every seam.
  assert.equal(duckingPlanFingerprint(getter(
    'licensedMusicAssetId',
    { scenes: base.scenes, renderGain: 0.5 }) as never), null);
  assert.deepEqual(duckingEnvelopePoints(getter(
    'voiceWindows',
    { envelopeGain: 0.3, rampMs: 80, reelDurationSec: 5 }) as never), []);
  assert.equal(buildDuckingEnvelopeRecord(
    getter('source', { ...base }) as never), undefined);
  assert.equal(sanitizeDuckingEnvelope(
    getter('method', { ...rec })), undefined);
  const getterAudit = auditDuckingEnvelopeForRun(
    getter('licensedMusicAssetId', {
      scenes: base.scenes, audioWavBase64: 'AAAA',
    }) as never);
  assert.equal(getterAudit.verdict, 'unmeasured');
  noEcho(getterAudit);
});
