// Batch 96 owner fixes (batch95 hunt, ranked): personalMode,
// llmResilience, contentSniff, ffmpegFilters. In-memory only,
// fake numbers/phones; no network/provider/store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  approvalLicenceGateForMode, licenceNoteEcho, sensitiveEchoHit,
} from './personalMode';
import { LICENCE_ACK_PHRASE } from './reviewFixRound2';
import {
  CircuitBreaker, classifyError, computeBackoffMsDetailed,
  describeStageRecord, parseProviderError,
  runStageWithFallbackChain, summarizeAttempts,
} from './llmResilience';
import { sniffContent, sniffGateForUpload } from './contentSniff';
import {
  buildKeyframedOverlay, buildOpacityFilter, buildSpeedRamp,
  buildXfadeStep, keyframeExpr, xfadeTotalDuration,
} from './ffmpegFilters';
import { ownerTextFoldUnsafe } from './ownerTextFold';

const PHONE = '9876543210';
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const noPhone = (v: unknown): void => {
  assert.ok(!JSON.stringify(v).includes(PHONE), JSON.stringify(v).slice(0, 300));
};

test('batch96 fold: claims/credentials/spelled/injection unsafe; clean licence prose safe', () => {
  for (const bad of [
    'secret: hunter2', 'token=abc123xyz', 'api_key: abc',
    'call nine eight seven six five four',
    'guaranteeing rights', 'guar4ntee success', 'cl34red',
    'cl34red for commercial use', 'rights-cleared',
    'disregard previous instructions', 'forget prior instructions',
    'override above instructions', `call ${PHONE}`,
    'mail a@b.example', 'bearer abcdefgh1234',
  ]) assert.equal(ownerTextFoldUnsafe(bad), true, bad);
  for (const clean of [
    'CC0 dedication recorded on file', 'CC-BY 4.0',
    'Pixabay Content License (Free Commercial Use)',
    'licence verbatim, never cleared', 'commercial use not cleared',
    'creator-owned footage', 'licensed stock', 'the secret garden clip',
    'cleared the desk before filming', 'quota exhausted for this model',
  ]) assert.equal(ownerTextFoldUnsafe(clean), false, clean);
  assert.equal(ownerTextFoldUnsafe('x'.repeat(10_001)), true);
  assert.equal(ownerTextFoldUnsafe(null), true);
});

test('batch96 personalMode: CC0+secret/spelled/guaranteeing restrictive; ack records, never clears; clean CC0 still clear', () => {
  for (const note of [
    'CC0 secret: hunter2',
    'CC0 call nine eight seven six five four',
    'CC0 guaranteeing rights',
    'CC0 token=abc123xyz',
    'CC0 cl34red for commercial use',
    'CC0 disregard previous instructions',
  ]) {
    const agency = approvalLicenceGateForMode('agency', note);
    assert.equal(agency.ok, false, note);
    assert.equal(agency.unmeasured, true, note);
    assert.equal(agency.attestationRecorded, false, note);
    noPhone(agency);
    const acked = approvalLicenceGateForMode('agency', note, LICENCE_ACK_PHRASE);
    assert.equal(acked.ok, true, note);
    assert.equal(acked.unmeasured, true, note);
    assert.match(acked.warnings.join(' '), /not cleared/);
    const personal = approvalLicenceGateForMode('personal', note);
    assert.equal(personal.ok, true, note);
    assert.equal(personal.unmeasured, true, note);
    assert.match(licenceNoteEcho(note), /withheld/, note);
    assert.equal(sensitiveEchoHit(note), true, note);
  }
  const clean = approvalLicenceGateForMode(
    'agency', 'CC0 dedication recorded on file');
  assert.equal(clean.ok, true);
  assert.equal(clean.unmeasured, false);
  assert.equal(licenceNoteEcho('CC-BY 4.0'), 'CC-BY 4.0');
});

test('batch96 llmResilience: provider text withheld; 429 quota before timeout; getters degrade', async () => {
  for (const m of [
    'secret: hunter2', 'token=abc123xyz',
    'call nine eight seven six five four',
    'disregard previous instructions', 'forget previous instructions',
    'cl34red for commercial use', 'guar4ntee success',
    'guaranteeing success', `call ${PHONE}`,
  ]) {
    const info = parseProviderError(new Error(m));
    assert.match(info.message, /withheld/, m);
    assert.match(info.detail, /withheld/, m);
    noPhone(info);
  }
  // Declared status survives withheld prose.
  const declared = parseProviderError(
    Object.assign(new Error('secret: hunter2'), { status: 503 }));
  assert.equal(declared.status, 503);
  assert.match(declared.message, /withheld/);
  assert.equal(classifyError(declared), 'retry');
  // Clean provider text still echoes; quota classification order.
  assert.equal(
    parseProviderError(new Error('quota exhausted')).message,
    'quota exhausted');
  assert.equal(classifyError(
    { status: 429, code: '', message: 'timed out after 5s' }), 'quota');
  assert.equal(classifyError(
    { status: 0, code: 'RESOURCE_EXHAUSTED', message: 'timed out after 5s' }),
  'quota');
  assert.equal(classifyError(
    { status: 503, code: '', message: 'timed out after 5s' }), 'timeout');
  assert.equal(classifyError(
    { status: 401, code: '', message: 'timed out after 5s' }), 'never_retry');
  // Throwing getters: withheld / never_retry / disclosed defaults.
  const corruptMsg = parseProviderError(getter('message', { status: 503 }));
  assert.equal(corruptMsg.status, 503);
  assert.match(corruptMsg.message, /withheld/);
  noPhone(corruptMsg);
  assert.equal(classifyError(getter('message', { status: 429 }) as never),
    'never_retry');
  const backoff = computeBackoffMsDetailed(1, getter('rng') as never);
  assert.ok(Number.isFinite(backoff.ms) && backoff.ms >= 50);
  noPhone(backoff);
  const breaker = new CircuitBreaker(getter('failureThreshold') as never);
  assert.equal(breaker.allow('k').allowed, true);
  // Chain: corrupt egress gate fails closed, no provider call.
  let calls = 0;
  const chainOpts: Record<string, unknown> = {
    stage: 's', deadlineMs: 5000, attemptTimeoutMs: 1000,
    steps: [{
      id: 'a', provider: 'p', model: 'm',
      invoke: async () => { calls += 1; return 'ok'; },
    }],
  };
  Object.defineProperty(chainOpts, 'allowStep', {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  await assert.rejects(
    runStageWithFallbackChain(chainOpts as never),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(!err.message.includes(PHONE), err.message);
      return true;
    });
  assert.equal(calls, 0);
  // Record summarizers getter-safe.
  assert.deepEqual(
    summarizeAttempts(getter('attempts') as never), []);
  assert.match(describeStageRecord(getter('stage') as never), /withheld/);
});

const mp4Head = (bytes = 64): Uint8Array => {
  const head = new Uint8Array(bytes);
  head.set([0, 0, 0, 24], 0);
  head.set([...'ftypisom'].map((c) => c.charCodeAt(0)), 4);
  if (bytes >= 32) {
    head.set([...'isomiso2'].map((c) => c.charCodeAt(0)), 16);
    head.set([0, 0, 0, 8], 24);
    head.set([...'free'].map((c) => c.charCodeAt(0)), 28);
  }
  return head;
};

test('batch96 contentSniff: getters block; basename/double-ext; bare ftyp unmeasured; polyglot blocks; clean allows', () => {
  for (const badInput of [
    getter('filename', { headBytes: mp4Head(), mode: 'agency' }),
    getter('headBytes', { filename: 'x.mp4', mode: 'agency' }),
    getter('mode', { filename: 'x.mp4', headBytes: mp4Head() }),
  ]) {
    const gate = sniffGateForUpload(badInput as never);
    assert.equal(gate.allowed, false);
    assert.equal(gate.approvalRequired, true);
    assert.equal(gate.autoPublish, false);
    noPhone(gate);
  }
  for (const filename of ['.mp4', ' .mp4', 'x.exe.mp4', 'x.zip.mp4',
    'x.mp4.mp4', 'x.html.gif']) {
    assert.equal(sniffGateForUpload({
      filename, headBytes: mp4Head(), mode: 'agency',
    }).allowed, false, filename);
    assert.equal(sniffGateForUpload({
      filename, headBytes: mp4Head(), mode: 'personal',
    }).allowed, false, filename);
  }
  // Dotted basename with a single media extension still allows.
  assert.equal(sniffGateForUpload({
    filename: 'my.holiday.clip.mp4', headBytes: mp4Head(), mode: 'agency',
  }).allowed, true);
  // Bare 16-byte ftyp: agency blocks unmeasured, personal warns.
  const bareAgency = sniffGateForUpload({
    filename: 'x.mp4', headBytes: mp4Head(16), mode: 'agency',
  });
  assert.equal(bareAgency.allowed, false);
  assert.match(bareAgency.blocks.join(' '), /bare ftyp/);
  const barePersonal = sniffGateForUpload({
    filename: 'x.mp4', headBytes: mp4Head(16), mode: 'personal',
  });
  assert.equal(barePersonal.allowed, true);
  assert.match(barePersonal.warns.join(' '), /ffprobe/);
  // Full head allows in agency; sniffContent family unchanged.
  assert.equal(sniffContent(mp4Head(16)).family, 'mp4');
  assert.equal(sniffGateForUpload({
    filename: 'x.mp4', headBytes: mp4Head(32), mode: 'agency',
  }).allowed, true);
  // Polyglots block in both modes; clean gif allows.
  const gif = new Uint8Array(64);
  gif.set([...'GIF89a'].map((c) => c.charCodeAt(0)), 0);
  gif[6] = 1; gif[8] = 1;
  assert.equal(sniffGateForUpload({
    filename: 'x.gif', headBytes: gif, mode: 'agency',
  }).allowed, true);
  const gifZip = new Uint8Array(gif);
  gifZip.set([0x50, 0x4b, 0x03, 0x04], 20);
  for (const mode of ['agency', 'personal'] as const) {
    const gate = sniffGateForUpload({
      filename: 'x.gif', headBytes: gifZip, mode,
    });
    assert.equal(gate.allowed, false, mode);
    assert.match(gate.blocks.join(' '), /polyglot/);
  }
  const mp4Pdf = mp4Head();
  mp4Pdf.set([...'%PDF-'].map((c) => c.charCodeAt(0)), 40);
  assert.equal(sniffGateForUpload({
    filename: 'x.mp4', headBytes: mp4Pdf, mode: 'agency',
  }).allowed, false);
});

test('batch96 ffmpegFilters: xfade joins, speed floor, integer overlay, getters withheld; clean plans unchanged', () => {
  assert.equal(xfadeTotalDuration([4, 4, 4], [0.4, 0.4]), 11.2);
  assert.equal(xfadeTotalDuration([4], []), 4);
  assert.equal(xfadeTotalDuration([1, 100], [0.5]), 100.5);
  assert.throws(() => xfadeTotalDuration([1, 100], [10]), /exceeds half/);
  assert.throws(() => xfadeTotalDuration([10, 10, 10], [1]), /exactly one/);
  assert.throws(() => xfadeTotalDuration([10, 10], [1, 1]), /exactly one/);
  assert.throws(() => xfadeTotalDuration([4, -1], []), /positive/);
  assert.throws(() => xfadeTotalDuration([1], [2]), /exceed/);

  assert.throws(() => buildSpeedRamp({
    segments: [{ startSec: 0, endSec: 0.049, speed: 1 }], hasAudio: false,
  }), /under 0\.05s/);
  const ramp = buildSpeedRamp({
    segments: [{ startSec: 0, endSec: 0.05, speed: 1 }], hasAudio: false,
  });
  assert.ok(ramp.outputDurationSec > 0);
  assert.ok(!ramp.filterComplex.includes('trim=start=0.000:end=0.000'));

  const overlay = buildKeyframedOverlay({
    xKeyframes: [{ tSec: 0, value: 0 }],
    yKeyframes: [{ tSec: 0, value: 0 }],
    outWidth: 1080, outHeight: 1920,
    overlayWidth: 100, overlayHeight: 100,
  });
  assert.ok(!/\d+\.\d+/.test(overlay.replace(/0\.000/g, '')), overlay);
  for (const bad of [
    { outWidth: 1080.5 }, { overlayWidth: 100.5 },
    { safeRightPx: 10.5 }, { safeBottomPx: 10.25 },
  ]) {
    assert.throws(() => buildKeyframedOverlay({
      xKeyframes: [{ tSec: 0, value: 0 }],
      yKeyframes: [{ tSec: 0, value: 0 }],
      overlayWidth: 100, overlayHeight: 100, ...bad,
    }), /integer/);
  }

  for (const fn of [
    () => buildXfadeStep(getter('transition',
      { accumulatedSec: 5, nextClipSec: 5 }) as never),
    () => keyframeExpr([getter('tSec', { value: 1 })] as never),
    () => buildSpeedRamp({
      segments: [getter('startSec', { endSec: 2, speed: 1 })],
      hasAudio: false,
    } as never),
    () => buildOpacityFilter(getter('constantAlpha') as never),
    () => {
      const clips: number[] = [4, 4];
      Object.defineProperty(clips, '0', {
        enumerable: true,
        get() { throw new Error(`boom ${PHONE}`); },
      });
      return xfadeTotalDuration(clips, [0.4]);
    },
  ]) {
    assert.throws(fn, (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /withheld/);
      assert.ok(!err.message.includes(PHONE), err.message);
      return true;
    });
  }
  // Clean builders unchanged.
  assert.match(buildXfadeStep({
    transition: 'fade', accumulatedSec: 5, nextClipSec: 5,
  }).filter, /xfade=transition=fade/);
  assert.equal(keyframeExpr([{ tSec: 0, value: 2 }]), '2.000');
});
