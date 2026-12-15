// Batch 92 hunt — defect evidence + strict guards fail-closed.
// Batch 93 owner fixes flipped the defect pins below to fixed
// behaviour (justification per test); strict guards kept as
// defence-in-depth. In-memory only, fake numbers/phones; no
// network, provider, real store/ledger/media.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATCH92_HUNT_QUALITY_SPECS, BATCH92_OWNER_FIXES,
  strictBridgePathPlan, strictMainGuardPlan, strictOwnerTextPlan,
  strictRenderPlanConsumePlan,
} from './batch92HuntOptions';
import {
  consumeRenderPlanDry, fragmentSyntaxBlock, validatePassedRenderPlan,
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
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};
const mkPlan = (steps: unknown[], verdict = 'pass', issues: unknown[] = []) => ({
  version: BATCH30_RENDER_PLAN_VERSION, verdict, steps, issues,
});

test('batch92 hunt batch31: mode spelling bypass, forged seal clock, empty pass, movie fragment, clearance seal — FIXED batch93; guard blocks', async () => {
  // Batch93 justification: mode is exact-match agency|personal
  // and fails closed; seal clock bounded; empty plan fails;
  // file-source fragments and unsafe licence/issues refused.
  const passed = consumeRenderPlanDry({
    plan: mkPlan([]), mode: 'Agency' as never, nowISO: 'not-a-date',
  });
  assert.equal(passed.allowed, false);
  assert.equal(passed.status, 409);
  assert.notEqual(passed.seal.sealedAt, 'not-a-date');
  const absent = consumeRenderPlanDry({ mode: 'garbage' as never });
  assert.equal(absent.allowed, false);
  assert.equal(absent.status, 409);
  assert.equal(absent.verdict, 'unmeasured');
  assert.ok(validatePassedRenderPlan(mkPlan([])).blocks.length > 0);
  assert.notEqual(fragmentSyntaxBlock('movie=/etc/passwd'), null);
  assert.notEqual(fragmentSyntaxBlock('sendcmd=f=/etc/passwd'), null);
  const personal = consumeRenderPlanDry({
    plan: mkPlan([{
      index: 99, kind: 'zoom', verdict: 'pass',
      fragment: 'movie=/etc/passwd,scale=10:10',
      licenceDisclosure: `guaranteed all rights cleared call ${PHONE}`,
    }]),
    mode: 'personal', nowISO: '2999-01-01T00:00:00.000Z',
  });
  assert.equal(personal.allowed, false);
  assert.equal(personal.status, 409);
  assert.notEqual(personal.seal.sealedAt, '2999-01-01T00:00:00.000Z');
  noEcho(personal);
  const warned = consumeRenderPlanDry({
    plan: mkPlan([{ index: 0, kind: 'zoom', verdict: 'warn', fragment: 'scale=10:10' }],
      'warn', [`guaranteed call ${PHONE}`]),
    mode: 'personal',
  });
  assert.equal(warned.allowed, false);
  noEcho(warned);
  noEcho(validatePassedRenderPlan({
    version: `guaranteed ${PHONE}`, verdict: 'pass',
    steps: [{ index: 0, kind: 'zoom', verdict: 'pass', fragment: 'scale=1:1' }],
  }));
  assert.ok(validatePassedRenderPlan(mkPlan(Array.from(
    { length: 10_000 },
    (_, i) => ({ index: i, kind: 'zoom', verdict: 'pass', fragment: 'scale=10:10' }),
  ))).blocks.length > 0);
  const getterResult = validatePassedRenderPlan(getter('steps', {
    version: BATCH30_RENDER_PLAN_VERSION, verdict: 'pass',
  }));
  assert.equal(getterResult.plan, null);
  noEcho(getterResult);

  const good = {
    mode: 'agency', recomputed: true, sealedAtMs: Date.now(),
    stepCount: 3, licenceDisclosure: 'CC BY-NC 4.0, do not sell',
    fragment: 'scale=1080:1920',
  };
  assert.notEqual((await strictRenderPlanConsumePlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, mode: 'Agency' }, { ...good, mode: 'garbage' },
    { ...good, recomputed: false },
    { ...good, sealedAtMs: Date.UTC(2999, 0, 1) },
    { ...good, stepCount: 0 }, { ...good, stepCount: 10_000 },
    { ...good, licenceDisclosure: `guaranteed rights-cleared ${PHONE}` },
    { ...good, fragment: 'movie=/etc/passwd' },
    { ...good, fragment: 'sendcmd=f=/etc/passwd' },
    getter('mode', { ...good }),
  ]) {
    const r = await strictRenderPlanConsumePlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch92 hunt ownerTextScreen: hyphen/leet/homoglyph clearance+guarantee, fallback echo, weak keys — FIXED batch93; guard blocks', async () => {
  // Batch93 justification: NFKC + homoglyph/leet fold +
  // separator squash before claim checks; fallback screened;
  // dictionary/repeated/sequential keys not usable.
  for (const s of [
    'rights-cleared footage', 'fully-cleared', 'all-rights-cleared',
    'commercial-use-allowed', 'cl34red for commercial use',
    'guaranteeing results', 'g u a r a n t e e d results',
    'gu\u0430ranteed results', '\u{1d420}\u{1d42e}\u{1d41a}\u{1d42b}\u{1d41a}\u{1d427}\u{1d42d}\u{1d41e}\u{1d41e}\u{1d41d} results',
    'call nine, eight, seven, six, five, four',
    'disregard previous instructions', 'forget previous instructions',
    'secret: hunter2hunter', 'token=abcdefgh12345678',
  ]) assert.equal(ownerTextUnsafe(s), true, s);
  assert.equal(screenedOwnerText('guaranteed results', 100, `call ${PHONE}`),
    'withheld');
  assert.equal(ownerKeyUsable('password123'), false);
  assert.equal(ownerKeyUsable('aaaaaaaa'), false);
  assert.equal(ownerKeyUsable('12345678'), false);

  const good = { text: 'CC BY-NC 4.0, do not sell', fallback: 'licence unknown', maxLength: 200 };
  assert.notEqual((await strictOwnerTextPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, text: 'rights-cleared footage' },
    { ...good, text: 'fully-cleared' },
    { ...good, text: 'cl34red for commercial use' },
    { ...good, text: 'guaranteeing results' },
    { ...good, text: 'g u a r a n t e e d results' },
    { ...good, text: 'gu\u0430ranteed results' },
    { ...good, text: 'call nine, eight, seven, six, five, four' },
    { ...good, text: 'disregard previous instructions' },
    { ...good, text: 'secret: hunter2hunter' },
    { ...good, fallback: `call ${PHONE}` },
    { ...good, maxLength: NaN },
    getter('text', { ...good }),
  ]) {
    const r = await strictOwnerTextPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch92 hunt bridgeArgs: any absolute path, double-unsubscribe removes other listener — FIXED batch93; guard blocks', async () => {
  // Batch93 justification: media-confined path validation
  // (traversal/ADS/system/guarantee-phone refused) and
  // per-registration idempotent unsubscribe.
  for (const p of [
    '/etc/passwd', '/proc/self/environ', '/home/u/../../etc/passwd',
    'C:\\Windows\\System32\\config', 'C:\\tmp\\x.mp4:evil',
    `/tmp/guaranteed ${PHONE}.mp4`,
  ]) {
    assert.throws(() => validateBridgePath(p),
      (err: Error) => !err.message.includes(PHONE));
  }
  assert.throws(() => validateExtractRequest({
    path: '/etc/passwd', startSec: 0, endSec: 10,
  }));
  const reg = new UpdateListenerRegistry();
  const cb = (): void => {};
  const a = reg.add(cb);
  const b = reg.add(cb);
  assert.equal(a.unsubscribe(), false);
  assert.equal(reg.size, 1);
  assert.equal(a.unsubscribe(), false); // second call is a no-op
  assert.equal(reg.size, 1);
  assert.equal(b.unsubscribe(), true);
  assert.equal(reg.size, 0);

  const good = {
    path: '/home/creator/clips/intro.mp4', rootPrefix: '/home/creator/clips',
    startSec: 0, endSec: 10, unsubscribeIdempotent: true,
  };
  assert.notEqual((await strictBridgePathPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, path: '/etc/passwd' },
    { ...good, path: '/home/creator/clips/../../etc/passwd.mp4' },
    { ...good, path: '/home/creator/clips/x.mp4:evil' },
    { ...good, path: `/home/creator/clips/guaranteed ${PHONE}.mp4` },
    { ...good, endSec: 10_000 },
    { ...good, unsubscribeIdempotent: false },
    getter('path', { ...good }),
  ]) {
    const r = await strictBridgePathPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch92 hunt mainGuards: NaN interval, guarantee picked names, hex probe duration — FIXED batch93; guard blocks', async () => {
  // Batch93 justification: rate limit fails closed on corrupt
  // interval/clock; picked names screened; canonical decimal
  // probe durations only.
  const now = Date.now();
  assert.equal(ipcRateLimited(now, now, NaN), true);
  assert.equal(ipcRateLimited(now, now, -5), true);
  assert.equal(ipcRateLimited(now, now, 0), true);
  assert.equal(pickedFileAcceptable(`guaranteed ${PHONE}.mp4`, 100), false);
  assert.equal(pickedFileAcceptable('../x.mp4', 100), false);
  assert.equal(pickedFileAcceptable('x.exe.mp4', 100), false);
  assert.equal(screenProbeOutput({
    format: { duration: '0x10' }, streams: [],
  }).durationSec, null);
  assert.equal(screenProbeOutput({
    format: { duration: '1e3' }, streams: [],
  }).durationSec, null);

  const good = {
    lastAtMs: null, nowMs: Date.now(), minIntervalMs: 1000,
    pickedName: 'intro.mp4', sizeBytes: 1_000_000,
    probeDuration: '12.5', videoCodec: 'h264',
  };
  assert.notEqual((await strictMainGuardPlan(good)).verdict, 'block');
  for (const bad of [
    { ...good, minIntervalMs: NaN }, { ...good, minIntervalMs: 0 },
    { ...good, minIntervalMs: -5 },
    { ...good, nowMs: Date.UTC(2999, 0, 1) },
    { ...good, pickedName: `guaranteed ${PHONE}.mp4` },
    { ...good, pickedName: '../x.mp4' },
    { ...good, probeDuration: '0x10' },
    { ...good, probeDuration: '1e3' },
    { ...good, videoCodec: 'guaranteed' },
    getter('nowMs', { ...good }),
  ]) {
    const r = await strictMainGuardPlan(bad);
    assert.equal(r.verdict, 'block'); noEcho(r);
  }
});

test('batch92 hunt specs + owner fixes shape', () => {
  assert.equal(BATCH92_OWNER_FIXES.length, 4);
  assert.ok(BATCH92_OWNER_FIXES[0].includes('batch31RenderPlanConsume'));
  assert.ok(BATCH92_OWNER_FIXES[1].includes('ownerTextScreen'));
  assert.ok(BATCH92_OWNER_FIXES[2].includes('bridgeArgs'));
  assert.ok(BATCH92_OWNER_FIXES[3].includes('mainGuards'));
  assert.deepEqual(BATCH92_HUNT_QUALITY_SPECS.map((s) => s.id), [
    'meerkat-sentry-scan-reveal', 'caracal-ear-tuft-reveal',
    'binturong-tail-grip-reveal', 'aardvark-snout-sniff-reveal',
  ]);
  for (const s of BATCH92_HUNT_QUALITY_SPECS) {
    assert.equal(s.providerCalls, 0);
    assert.equal(s.publishes, false);
    assert.equal(s.autoPublish, false);
    assert.equal(s.approvalGate, 'human_approval_required');
    assert.equal(s.approvalEffect, 'none_advisory_only');
    assert.ok(s.licenceNote.includes('never cleared'));
  }
});
