// Batch 116 owner fixes (batch115 hunt #1-#4): uxNav,
// apiClient, desktopFeatures and groundingPolicy belted
// with the ownerTextFold/proofCard category screen at
// source. In-memory only, fake numbers/phones; no
// network/provider/real store/ledger/media. Screened
// text withholds generic; bare secret/token noun prose,
// clean CC-BY 4.0 and bare secret NAMES stay stateable
// (never cleared, approval gate untouched).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainError, plainSetupSummary } from './uxNav';
import {
  ApiRequestError, formatApiErrorForUi, parseApiResponseBody,
  sensitiveApiText,
} from './apiClient';
import {
  buildClipHandoverPack, buildSafeHashtagPack,
  desktopSensitiveHit, parseBatchTopicsInput, sanitizeBrandKit,
} from './desktopFeatures';
import {
  buildGroundingRunRecord, describeGroundingProbe,
  groundingTextSensitive, isValidGroundingProbe,
  screenGroundingReason,
} from './groundingPolicy';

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
const SECRET_NAMES = ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'CLOUDFLARE_API_TOKEN'];
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch116 uxNav: screened error/setup withheld generic, benign + secret names stateable', () => {
  for (const b of BAD) {
    assert.match(plainError(b), /Something went wrong/, b);
    const summary = plainSetupSummary([{
      name: b, category: 'model', status: 'Needs key',
      missingRequirement: b,
    }] as never);
    assert.ok(!JSON.stringify(summary).includes(b), b);
    assert.match(JSON.stringify(summary), /name withheld/, b);
  }
  for (const b of [...BENIGN, ...SECRET_NAMES]) {
    assert.equal(plainError(b), b, b);
    const summary = plainSetupSummary([{
      name: 'Gemini', category: 'model', status: 'Needs key',
      missingRequirement: b,
    }] as never);
    assert.ok(JSON.stringify(summary).includes(b), b);
  }
  // A secret name followed by a code value is not a name.
  assert.ok(!plainError('GEMINI_API_KEY hunter2').includes('hunter2'));
  // Getter-safe snapshot: throwing name/status/category
  // getters fail closed generic, never throw echoing.
  for (const key of ['name', 'status', 'category', 'missingRequirement']) {
    const summary = plainSetupSummary([getter(key, {
      name: 'Gemini', category: 'model', status: 'Needs key',
      missingRequirement: 'GEMINI_API_KEY',
    })] as never);
    assert.ok(!JSON.stringify(summary).includes(PHONE), key);
  }
  // Oversize generic + list bound kept.
  assert.match(plainError('x'.repeat(5000)), /Something went wrong/);
  const many = plainSetupSummary(Array.from({ length: 5000 }, () => ({
    name: 'Gemini', category: 'model', status: 'Working',
  })) as never);
  assert.equal(
    (JSON.stringify(many).match(/Gemini/g) ?? []).length, 1000);
});

test('batch116 apiClient: screened fields withheld generic, benign + secret names stateable', () => {
  for (const b of BAD) {
    assert.equal(sensitiveApiText(b), true, b);
    assert.ok(!formatApiErrorForUi(new Error(b)).includes(b), b);
    const err = new ApiRequestError({
      message: b, status: 500, stage: b, model: b, provider: b,
      plainMessage: b, nextStep: b, code: b, detail: b,
    });
    assert.ok(!formatApiErrorForUi(err).includes(b), b);
    const payload = parseApiResponseBody(JSON.stringify({
      error: b, stage: b, model: b, provider: b,
      plainMessage: b, nextStep: b, code: b, detail: b,
    }), 500).errorPayload;
    assert.deepEqual(
      [payload?.error, payload?.stage, payload?.model,
        payload?.provider, payload?.plainMessage,
        payload?.nextStep, payload?.code, payload?.detail],
      [undefined, undefined, undefined, undefined,
        undefined, undefined, undefined, undefined], b);
    assert.ok(!parseApiResponseBody(`<html>${b}</html>`, 500)
      .errorPayload?.detail?.includes(b), b);
  }
  // Screened text buried past the fold scan bound in a
  // non-JSON body still withholds the snippet whole.
  const buried = `<html>${'clean words '.repeat(2000)}secret hunter2</html>`;
  assert.ok(!parseApiResponseBody(buried, 500)
    .errorPayload?.detail?.includes('hunter2'));
  for (const b of [...BENIGN, ...SECRET_NAMES]) {
    assert.equal(sensitiveApiText(b), false, b);
    assert.equal(formatApiErrorForUi(new Error(b)), b, b);
    assert.equal(parseApiResponseBody(
      JSON.stringify({ error: b }), 500).errorPayload?.error, b, b);
  }
  assert.equal(sensitiveApiText('GEMINI_API_KEY hunter2'), true);
  // Byte cap, retry bound, getter fail-closed kept.
  assert.equal(parseApiResponseBody(
    'x'.repeat(8_000_001), 500).errorPayload?.code,
  'RESPONSE_TOO_LARGE');
  assert.equal(parseApiResponseBody(JSON.stringify(
    { error: 'x', retryAfterSec: 999999999 }), 429,
  ).errorPayload?.retryAfterSec, undefined);
  assert.ok(!formatApiErrorForUi(getter('message', {})).includes(PHONE));
});

test('batch116 desktopFeatures: screened topic/title dropped/withheld, benign + secret names stateable', () => {
  for (const b of BAD) {
    assert.equal(desktopSensitiveHit(b), true, b);
    assert.ok(!parseBatchTopicsInput(b).includes(b), b);
    assert.ok(!parseBatchTopicsInput(
      `idle cash loses value\n${b}`).includes(b), b);
    const pack = (buildClipHandoverPack as
      (...a: unknown[]) => Record<string, unknown>)(
      { title: b, hook: b, caption: b });
    assert.ok(!JSON.stringify(pack).includes(b), b);
    assert.equal(pack.title, null, b);
  }
  for (const b of [...BENIGN, ...SECRET_NAMES]) {
    assert.equal(desktopSensitiveHit(b), false, b);
    assert.ok(parseBatchTopicsInput(b).includes(b), b);
  }
  assert.equal(desktopSensitiveHit('GEMINI_API_KEY hunter2'), true);
  // Topic cap, brand-kit/hashtag withholding kept.
  assert.equal(parseBatchTopicsInput(
    Array.from({ length: 500 }, (_, i) => `topic ${i}`).join('\n'),
  ).length, 20);
  const kit = sanitizeBrandKit({
    backgroundHex: 'secret hunter2',
    fontFamily: 'EvilFont',
  } as never);
  assert.ok(!JSON.stringify(kit).includes('hunter2'));
  const tags = buildSafeHashtagPack(
    { hashtags: ['#secrethunter2', '#guaranteeing'] } as never, '@creator');
  assert.ok(!JSON.stringify(tags).includes('hunter2'));
  assert.ok(!JSON.stringify(tags).includes('guaranteeing'));
  assert.ok(!JSON.stringify((buildClipHandoverPack as
    (...a: unknown[]) => unknown)(getter('title', {}))).includes(PHONE));
});

test('batch116 groundingPolicy: secret/token reason withheld detail, benign + secret names stateable', () => {
  for (const b of BAD) {
    assert.equal(groundingTextSensitive(b), true, b);
    assert.match(screenGroundingReason(b), /detail withheld/, b);
    const record = buildGroundingRunRecord(
      { topic: 'idle cash', reason: b } as never);
    assert.ok(!JSON.stringify(record).includes(b), b);
  }
  for (const b of [...BENIGN, ...SECRET_NAMES]) {
    assert.equal(groundingTextSensitive(b), false, b);
    assert.equal(screenGroundingReason(b), b, b);
  }
  assert.equal(groundingTextSensitive('GEMINI_API_KEY hunter2'), true);
  // Forged-clock rejection + getter fail-closed kept.
  for (const at of ['2999-01-01T00:00:00.000Z', '1999-01-01T00:00:00.000Z']) {
    assert.equal(isValidGroundingProbe(
      { topicKey: 'x', checkedAt: at, grounded: true } as never), false, at);
    assert.equal(describeGroundingProbe(
      { topicKey: 'x', checkedAt: at, grounded: true } as never,
    ).status, 'Unavailable', at);
  }
  assert.ok(!JSON.stringify(buildGroundingRunRecord(
    getter('reason', { topic: 'x' }) as never)).includes(PHONE));
});
