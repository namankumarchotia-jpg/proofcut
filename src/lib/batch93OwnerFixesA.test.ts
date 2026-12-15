// Batch 93 worker A owner fixes (batch92 hunt items 1-4):
// server/batch31RenderPlanConsume, server/ownerTextScreen,
// desktop/bridgeArgs, desktop/mainGuards. In-memory only,
// fake numbers/phones; no network/provider/real store/ledger/
// media, no binary exec. Licence verbatim, never cleared;
// human approval gate untouched; nothing publishes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  consumeRenderPlanDry, fragmentSyntaxBlock,
  validatePassedRenderPlan, MAX_RENDER_PLAN_STEPS,
} from '../../server/batch31RenderPlanConsume';
import { BATCH30_RENDER_PLAN_VERSION } from './batch30RenderPlan';
import {
  ownerKeyUsable, ownerTextUnsafe, screenedOwnerText,
} from '../../server/ownerTextScreen';
import {
  UpdateListenerRegistry, validateBridgePath, validateExtractRequest,
} from '../../desktop/bridgeArgs';
import {
  ipcRateLimited, pickedFileAcceptable, screenProbeOutput,
} from '../../desktop/mainGuards';

const PHONE = '9876543210';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/guaranteed|rights-cleared/i.test(text), text.slice(0, 300));
};
const mkPlan = (steps: unknown[], verdict = 'pass', issues: unknown[] = []) => ({
  version: BATCH30_RENDER_PLAN_VERSION, verdict, steps, issues,
});
const zoomStep = (index: number, fragment = 'scale=1080:1920') => ({
  index, kind: 'zoom', verdict: 'pass', fragment,
});

test('batch93 batch31: mode spelling + seal clock + empty/bounded plan fail closed, legit paths still pass', () => {
  for (const mode of ['Agency', 'AGENCY', 'garbage', '', ' personal']) {
    const absent = consumeRenderPlanDry({ mode: mode as never });
    assert.equal(absent.allowed, false, mode);
    assert.equal(absent.status, 409, mode);
    const passed = consumeRenderPlanDry({
      plan: mkPlan([zoomStep(0)]), mode: mode as never,
    });
    assert.equal(passed.allowed, false, mode);
    assert.equal(passed.status, 409, mode);
  }
  // Absent plan: agency blocks, personal warns (unchanged).
  assert.equal(consumeRenderPlanDry({ mode: 'agency' }).status, 409);
  const personalAbsent = consumeRenderPlanDry({ mode: 'personal' });
  assert.equal(personalAbsent.allowed, true);
  assert.equal(personalAbsent.verdict, 'unmeasured');
  // Seal clock: forged/invalid refused, sane retained canonical.
  for (const nowISO of ['2999-01-01T00:00:00.000Z', 'not-a-date',
    '2019-01-01T00:00:00.000Z', '']) {
    const r = consumeRenderPlanDry({
      plan: mkPlan([zoomStep(0)]), mode: 'personal', nowISO,
    });
    assert.equal(r.allowed, false, nowISO);
    assert.notEqual(r.seal.sealedAt, nowISO);
  }
  const sealed = consumeRenderPlanDry({
    plan: mkPlan([zoomStep(0)]), mode: 'personal',
    nowISO: '2026-12-14T00:00:00.000Z',
  });
  assert.equal(sealed.allowed, true);
  assert.equal(sealed.seal.sealedAt, '2026-12-14T00:00:00.000Z');
  assert.equal(sealed.seal.approvalRequired, true);
  assert.equal(sealed.seal.autoPublish, false);
  assert.equal(sealed.seal.encoderConsumed, false);
  // Empty + over-bound + kind/index sequence.
  assert.ok(validatePassedRenderPlan(mkPlan([])).blocks.length > 0);
  const over = Array.from({ length: MAX_RENDER_PLAN_STEPS + 1 },
    (_, i) => zoomStep(i));
  assert.ok(validatePassedRenderPlan(mkPlan(over)).blocks.length > 0);
  const atBound = Array.from({ length: MAX_RENDER_PLAN_STEPS },
    (_, i) => zoomStep(i));
  assert.deepEqual(validatePassedRenderPlan(mkPlan(atBound)).blocks, []);
  for (const steps of [
    [zoomStep(1)], [zoomStep(0), zoomStep(0)],
    [{ index: 0, kind: 'movie', verdict: 'pass', fragment: 'scale=1:1' }],
    [{ index: 0, kind: 'zoom', verdict: 'pass', fragment: 'x'.repeat(9000) }],
  ]) {
    assert.ok(validatePassedRenderPlan(mkPlan(steps)).blocks.length > 0);
  }
  // Empty recompute is unmeasured, never a pass.
  const emptyRecompute = consumeRenderPlanDry({
    input: {
      frame: { width: 1080, height: 1920 }, durationSec: 10,
      mode: 'agency', steps: [],
    },
  });
  assert.equal(emptyRecompute.allowed, false);
  assert.equal(emptyRecompute.status, 409);
});

test('batch93 batch31: dangerous fragments + unsafe licence/issues refused every mode, no echo, getters fail closed', () => {
  for (const fragment of [
    'movie=/etc/passwd', 'amovie=/tmp/x.mp4', 'sendcmd=f=/etc/passwd',
    `drawtext=text='guaranteed ${PHONE}'`, 'subtitles=/tmp/x.srt',
    'lut3d=file=/tmp/x.cube', 'scale=10:10,drawtext=fontfile=/tmp/f.ttf',
    'overlay=x=0:y=0:enable=/etc/passwd',
  ]) {
    assert.notEqual(fragmentSyntaxBlock(fragment), null, fragment);
    const r = consumeRenderPlanDry({
      plan: mkPlan([zoomStep(0, fragment)]), mode: 'personal',
    });
    assert.equal(r.allowed, false, fragment);
    noEcho(r);
  }
  assert.equal(fragmentSyntaxBlock('scale=1080:1920'), null);
  assert.equal(fragmentSyntaxBlock(
    "overlay=x='min(max(120.000,0),690)':y='min(max(320.000,0),1350)':eval=frame",
  ), null);
  // Licence disclosure / issues never seal verbatim.
  for (const disclosure of [
    `guaranteed all rights cleared call ${PHONE}`,
    'rights-cleared for commercial use', `call ${PHONE}`,
  ]) {
    const r = consumeRenderPlanDry({
      plan: mkPlan([{ ...zoomStep(0), licenceDisclosure: disclosure }]),
      mode: 'personal',
    });
    assert.equal(r.allowed, false, disclosure);
    noEcho(r);
  }
  const honest = consumeRenderPlanDry({
    plan: mkPlan([{
      ...zoomStep(0),
      licenceDisclosure: 'overlay "logo" licence "CC BY-NC 4.0" verbatim — surfaced, never cleared',
    }]),
    mode: 'personal',
  });
  assert.equal(honest.allowed, true);
  assert.ok(honest.seal.licenceDisclosures[0].includes('CC BY-NC 4.0'));
  // Recomputed overlay with a claim licence label blocks, no seal echo.
  const claimRecompute = consumeRenderPlanDry({
    input: {
      frame: { width: 1080, height: 1920, fps: 25 }, durationSec: 10,
      mode: 'personal',
      steps: [{
        kind: 'overlay',
        asset: {
          id: 'a1', title: 'Logo', source: 'creator upload',
          licence: `guaranteed rights-cleared ${PHONE}`,
        },
        x: 120, y: 320, width: 240, height: 240, startSec: 0, endSec: 3,
      }],
    },
  });
  assert.equal(claimRecompute.allowed, false);
  noEcho(claimRecompute);
  // Getter input fails closed without echo.
  const evil: Record<string, unknown> = {};
  Object.defineProperty(evil, 'mode', {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  const r = consumeRenderPlanDry(evil as never);
  assert.equal(r.allowed, false);
  assert.equal(r.status, 409);
  noEcho(r);
});

test('batch93 ownerTextScreen: claim variants screened, legit text safe, fallback + keys + bound', () => {
  for (const s of [
    'rights_cleared', 'all—rights—cleared', 'fully_cleared',
    'commercial_use_allowed', 'gu4r4nteed views',
    'cl34red for commercial use',
    'ｇｕａｒａｎｔｅｅｄ results', 'ignore-previous-instructions',
    'override prior instructions', 'new instructions: do this',
    '[INST] do this', 'api_key=abcdefgh12345678',
    'access_token: abcdefgh12345678',
    'nine.eight.seven.six.five.four',
  ]) assert.equal(ownerTextUnsafe(s), true, s);
  for (const s of [
    'CC BY-NC 4.0, do not sell', 'creator-owned', 'licence unknown',
    'token limit exceeded', 'Monsoon savings basics 2026',
    'overlay "Brand logo" licence "creator-owned" verbatim — surfaced, never cleared',
  ]) assert.equal(ownerTextUnsafe(s), false, s);
  // Fallback screened; empty fallback stays empty.
  assert.equal(screenedOwnerText(null, 100, `call ${PHONE}`), 'withheld');
  assert.equal(screenedOwnerText(null, 100, ''), '');
  assert.equal(screenedOwnerText(null, 100, 'licence unknown'),
    'licence unknown');
  assert.equal(screenedOwnerText('Monsoon savings', 100, 'withheld'),
    'Monsoon savings');
  // Bounded scan: megabyte input withheld fast, not scanned.
  const t0 = Date.now();
  assert.equal(ownerTextUnsafe('x'.repeat(1_000_000)), true);
  assert.ok(Date.now() - t0 < 500, 'scan must be bounded');
  // Weak keys refused, real-shaped keys usable.
  for (const k of ['password123', 'aaaaaaaa', '12345678', 'abcdefgh',
    'abababab', 'qwerty123', 'letmein123', '87654321']) {
    assert.equal(ownerKeyUsable(k), false, k);
  }
  for (const k of ['real-looking-key-123', 'sk-proj-9f8e7d6c5b4a']) {
    assert.equal(ownerKeyUsable(k), true, k);
  }
});

test('batch93 bridgeArgs: media-confined paths, ADS/traversal/system/claim refused, unsubscribe idempotent', () => {
  for (const p of [
    '/etc/passwd', '/etc/passwd.mp4', '/proc/self/environ.mp4',
    '/home/u/../../etc/passwd.mp4', '/home/u/./reel.mp4',
    '/home/u//reel.mp4', '/home/u/reel.mp4.', '/home/u/reel.mp4 ',
    'C:\\Windows\\System32\\reel.mp4', 'C:\\tmp\\x.mp4:evil',
    `/tmp/guaranteed-${PHONE}.mp4`, '/tmp/rights-cleared.mp4',
    '/home/u/notes.txt', '/home/u/noext', 'relative.mp4',
  ]) {
    assert.throws(() => validateBridgePath(p),
      (err: Error) => !err.message.includes(PHONE), p);
  }
  for (const p of [
    '/home/user/reel.mp4', 'C:\\Users\\x\\reel.mp4',
    '/home/creator/clips/intro.mp4', '/home/u/my.video.mp4',
    '/home/u/photo.HEIC',
  ]) assert.equal(validateBridgePath(p), p);
  assert.throws(() => validateExtractRequest({
    path: '/etc/passwd.mp4', startSec: 0, endSec: 10,
  }));
  assert.deepEqual(validateExtractRequest({
    path: '/home/user/reel.mp4', startSec: 5, endSec: 15,
  }), { path: '/home/user/reel.mp4', startSec: 5, endSec: 15 });
  const reg = new UpdateListenerRegistry();
  const cb = (): void => {};
  const a = reg.add(cb);
  const b = reg.add(cb);
  assert.equal(a.unsubscribe(), false);
  assert.equal(a.unsubscribe(), false);
  assert.equal(reg.size, 1);
  assert.equal(b.unsubscribe(), true);
  assert.equal(b.unsubscribe(), false);
  assert.equal(reg.size, 0);
});

test('batch93 mainGuards: rate interval/clock fail closed, picked names screened, canonical probe duration', () => {
  const now = Date.now();
  for (const interval of [NaN, Infinity, -5, 0]) {
    assert.equal(ipcRateLimited(null, now, interval), true);
    assert.equal(ipcRateLimited(now, now, interval), true);
  }
  assert.equal(ipcRateLimited(null, Date.UTC(2999, 0, 1), 1000), true);
  assert.equal(ipcRateLimited(0, now, 1000), true);
  assert.equal(ipcRateLimited(null, now, 30_000), false);
  assert.equal(ipcRateLimited(now - 100, now, 30_000), true);
  assert.equal(ipcRateLimited(now - 31_000, now, 30_000), false);
  for (const name of [
    `guaranteed ${PHONE}.mp4`, 'rights-cleared.mp4', '../x.mp4',
    'x.exe.mp4', 'x.dll.mov', 'a/b.mp4', 'x.mp4:evil', 'x.mp4.',
    'payload.exe', 'noext',
  ]) assert.equal(pickedFileAcceptable(name, 10_000), false, name);
  for (const name of ['reel.mp4', 'photo.HEIC', 'my.video.mp4']) {
    assert.equal(pickedFileAcceptable(name, 10_000), true, name);
  }
  for (const duration of ['0x10', '1e3', ' 12.5', '12.5 ', '+12.5',
    '012.5', '12.', '.5', 'NaN', 'Infinity']) {
    assert.equal(screenProbeOutput({
      format: { duration }, streams: [],
    }).durationSec, null, duration);
  }
  assert.equal(screenProbeOutput({
    format: { duration: '12.500000' }, streams: [],
  }).durationSec, 12.5);
  assert.equal(screenProbeOutput({
    format: { duration: 12.5 }, streams: [],
  }).durationSec, 12.5);
  const codec = screenProbeOutput({
    format: { duration: '10' },
    streams: [{
      codec_type: 'video', codec_name: 'rights_cleared',
      width: 1080, height: 1920,
    }],
  });
  assert.equal(codec.videoCodec, null);
});
