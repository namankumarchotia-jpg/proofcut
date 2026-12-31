import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFasterWhisperRequest,
  buildSarvamRequestSpec,
  createFasterWhisperProvider,
  createSarvamProvider,
  getCaptionsStatus,
  normalizeCaptionWords,
  parseFasterWhisperResult,
  parseSarvamResponse,
  resolveCaptionLanguage,
} from './captions';

const ENABLED = { PROOFCUT_ADAPTER_CAPTIONS: '1' };
// Obvious fake for mock-fetch assertions only — not a real credential.
const FAKE_KEY = 'test-key-not-real';

describe('caption language mapping', () => {
  it('maps Hindi/Hinglish/English/auto for both rungs', () => {
    assert.deepEqual(resolveCaptionLanguage('hinglish'), { fasterWhisper: 'hi', sarvam: 'hi-IN' });
    assert.deepEqual(resolveCaptionLanguage('hindi'), { fasterWhisper: 'hi', sarvam: 'hi-IN' });
    assert.deepEqual(resolveCaptionLanguage('english'), { fasterWhisper: 'en', sarvam: 'en-IN' });
    assert.deepEqual(resolveCaptionLanguage('auto'), { fasterWhisper: null, sarvam: 'unknown' });
  });

  it('normalises words: trims, drops corrupt timings, sorts', () => {
    assert.deepEqual(
      normalizeCaptionWords([
        { text: ' duniya ', startSec: 1, endSec: 1.4, confidence: 0.9 },
        { text: 'yeh', startSec: 0, endSec: 0.3 },
        { text: 'bad', startSec: Number.NaN, endSec: 2 },
        { text: '', startSec: 2, endSec: 2.2 },
        { text: 'reversed', startSec: 3, endSec: 2.5 },
      ]),
      [
        { text: 'yeh', startSec: 0, endSec: 0.3 },
        { text: 'duniya', startSec: 1, endSec: 1.4, confidence: 0.9 },
      ],
    );
  });
});

describe('faster-whisper rung (mock runner)', () => {
  it('builds a word-timestamp transcribe request', () => {
    assert.deepEqual(buildFasterWhisperRequest('voice.wav', 'hinglish'), {
      inputPath: 'voice.wav',
      model: 'small',
      language: 'hi',
      task: 'transcribe',
      wordTimestamps: true,
      vadFilter: true,
    });
  });

  it('parses segments into word-level timings', () => {
    const result = parseFasterWhisperResult(
      {
        language: 'hi',
        segments: [{
          text: 'yeh duniya',
          words: [
            { word: ' yeh', start: 0, end: 0.3, probability: 0.95 },
            { word: ' duniya', start: 0.3, end: 0.8, probability: 0.9 },
          ],
        }],
      },
      'hinglish',
    );
    assert.equal(result.provider, 'faster-whisper');
    assert.equal(result.text, 'yeh duniya');
    assert.deepEqual(result.words.map((word) => word.text), ['yeh', 'duniya']);
  });

  it('is disabled without flag, missing without runner, ok with mock runner', async () => {
    const off = createFasterWhisperProvider({ env: {} });
    assert.equal(off.status().status, 'disabled');
    assert.equal((await off.transcribe({ inputPath: 'a.wav' })).status, 'disabled');

    const noRunner = createFasterWhisperProvider({ env: ENABLED });
    assert.equal(noRunner.status().status, 'missing');
    assert.equal((await noRunner.transcribe({ inputPath: 'a.wav' })).status, 'missing');

    let seenLanguage: string | null = 'unset';
    const wired = createFasterWhisperProvider({
      env: ENABLED,
      runner: async (request) => {
        seenLanguage = request.language;
        return { segments: [{ text: 'namaste', words: [{ word: 'namaste', start: 0, end: 0.5 }] }] };
      },
    });
    assert.equal(wired.status().status, 'available');
    const outcome = await wired.transcribe({ inputPath: 'a.wav', language: 'hindi' });
    assert.equal(seenLanguage, 'hi');
    assert.equal(outcome.status, 'ok');
    if (outcome.status === 'ok') assert.equal(outcome.result.words[0].text, 'namaste');
  });
});

describe('Sarvam Saaras rung (shape verified live 31 Dec 2026; tests mock fetch)', () => {
  it('request spec names the header and fields, never a key value', () => {
    const spec = buildSarvamRequestSpec('hinglish');
    assert.equal(spec.url, 'https://api.sarvam.ai/speech-to-text');
    assert.deepEqual(spec.headerNames, ['api-subscription-key']);
    assert.equal(spec.formFields.model, 'saaras:v3');
    assert.equal(spec.formFields.language_code, 'hi-IN');
    assert.equal(spec.formFields.mode, 'transcribe');
    assert.equal(spec.formFields.with_timestamps, 'true');
    assert.ok(!JSON.stringify(spec).includes(FAKE_KEY));
  });

  it('without a key: missing status, and transcribe never calls fetch', async () => {
    let fetchCalled = false;
    const provider = createSarvamProvider({
      env: ENABLED,
      fetchImpl: (async () => {
        fetchCalled = true;
        return new Response('{}', { status: 200 });
      }) as typeof fetch,
    });
    assert.equal(provider.status().status, 'missing');
    assert.match(provider.status().detail, /SARVAM_API_KEY unset/);
    const outcome = await provider.transcribe({
      audio: { fileName: 'a.wav', bytes: new Uint8Array([1, 2, 3]) },
    });
    assert.equal(outcome.status, 'missing');
    assert.equal(fetchCalled, false);
  });

  it('with a mock key + mock fetch: sends header, parses word timestamps', async () => {
    let seenUrl = '';
    let seenHeader: string | null = null;
    let seenLanguage: unknown = null;
    const provider = createSarvamProvider({
      env: { ...ENABLED, SARVAM_API_KEY: FAKE_KEY },
      fetchImpl: (async (input: unknown, init?: RequestInit) => {
        seenUrl = String(input);
        seenHeader = new Headers(init?.headers).get('api-subscription-key');
        seenLanguage = (init?.body as FormData).get('language_code');
        return new Response(JSON.stringify({
          transcript: 'yeh duniya',
          timestamps: {
            words: ['yeh', 'duniya'],
            start_time_seconds: [0, 0.3],
            end_time_seconds: [0.3, 0.8],
          },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }) as typeof fetch,
    });
    assert.equal(provider.status().status, 'available');
    assert.ok(!provider.status().detail.includes(FAKE_KEY), 'status must not echo the key');
    const outcome = await provider.transcribe({
      audio: { fileName: 'a.wav', bytes: new Uint8Array([1, 2, 3]) },
      language: 'hinglish',
    });
    assert.equal(seenUrl, 'https://api.sarvam.ai/speech-to-text');
    assert.equal(seenHeader, FAKE_KEY);
    assert.equal(seenLanguage, 'hi-IN');
    assert.equal(outcome.status, 'ok');
    if (outcome.status === 'ok') {
      assert.deepEqual(outcome.result.words, [
        { text: 'yeh', startSec: 0, endSec: 0.3 },
        { text: 'duniya', startSec: 0.3, endSec: 0.8 },
      ]);
    }
  });

  it('HTTP failure and unknown shapes read as honest errors', async () => {
    const failing = createSarvamProvider({
      env: { ...ENABLED, SARVAM_API_KEY: FAKE_KEY },
      fetchImpl: (async () => new Response('nope', { status: 401 })) as typeof fetch,
    });
    const outcome = await failing.transcribe({
      audio: { fileName: 'a.wav', bytes: new Uint8Array([1]) },
    });
    assert.equal(outcome.status, 'error');
    if (outcome.status === 'error') assert.match(outcome.detail, /HTTP 401/);
    assert.equal(parseSarvamResponse({ unexpected: true }, 'hindi'), null);
    assert.equal(parseSarvamResponse(null, 'hindi'), null);
  });

  it('combined status: disabled by default, missing with flag but no rungs', () => {
    assert.equal(getCaptionsStatus({}).status, 'disabled');
    const missing = getCaptionsStatus(ENABLED);
    assert.equal(missing.status, 'missing');
    assert.equal(missing.rungs['faster-whisper'].status, 'missing');
    assert.equal(missing.rungs['sarvam-saaras'].status, 'missing');
  });
});
