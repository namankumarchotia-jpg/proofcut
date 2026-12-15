import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  STT_EARS_MODELS,
  classifySttError,
  parseSttEarsResponse,
  transcribeWavWithEarsLane,
  type SttEarsClient,
} from './sttEars';

const mockClient = (
  handler: (model: string) => Promise<{ text?: string }>
): (() => SttEarsClient) => () => ({
  models: {
    generateContent: async (req) => {
      // The lane must send real audio inline, not text-only.
      const parts = req.contents.parts as Array<Record<string, unknown>>;
      assert.ok(parts.some((p) => 'inlineData' in p), 'audio inlineData part present');
      return handler(req.model);
    },
  },
});

describe('STT ears lane (batch 5)', () => {
  it('primary lane is gemini-3.5-flash audio understanding, not the transcribe endpoint', () => {
    assert.equal(STT_EARS_MODELS[0], 'gemini-3.5-flash');
    assert.ok(!STT_EARS_MODELS.some((m) => m.includes('transcribe')));
    assert.ok(!STT_EARS_MODELS.some((m) => m.startsWith('gemini-2.5')));
  });

  it('mocked success: lines + delivery notes heard, engine named', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 6,
      clientFactory: mockClient(async () => ({
        text: JSON.stringify({
          lines: [
            { startSec: 0, endSec: 2.4, text: 'seven reasons your savings lose' },
            { startSec: 2.9, endSec: 5.8, text: 'rent eats your raises' },
          ],
          deliveryNotes: 'Measured opening, quicker and louder on the payoff.',
        }),
      })),
    });
    assert.equal(res.lines.length, 2);
    assert.equal(res.sttEngine, 'gemini/gemini-3.5-flash');
    assert.match(res.deliveryNotes ?? '', /quicker and louder/);
    assert.match(res.attemptedChain.join(' '), /OK \(2 line\(s\) heard\)/);
  });

  it('404 on primary falls through to flash-lite with the error NAMED in the chain', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 4,
      retryBackoffMs: 0,
      clientFactory: mockClient(async (model) => {
        if (model === 'gemini-3.5-flash') {
          throw Object.assign(new Error('404 NOT_FOUND model not found'), { status: 404 });
        }
        return { text: '{"lines":[{"startSec":0,"endSec":2,"text":"heard on fallback"}]}' };
      }),
    });
    assert.equal(res.lines.length, 1);
    assert.equal(res.sttEngine, 'gemini/gemini-3.1-flash-lite');
    assert.match(res.attemptedChain.join(' '), /HTTP 404 NOT_FOUND/); // chain[0] is batch-9 input-prep note
  });

  it('empty transcript is a failure, never a silent success', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 4,
      retryBackoffMs: 0,
      clientFactory: mockClient(async () => ({ text: '{"lines":[],"deliveryNotes":"no speech heard"}' })),
    });
    assert.equal(res.lines.length, 0);
    assert.match(res.sttEngine, /^Failed \(/);
    assert.match(res.sttEngine, /empty transcript/);
  });

  it('all models failing names every error (429 quota is not collapsed to "error")', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 4,
      retryBackoffMs: 0,
      clientFactory: mockClient(async () => {
        throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
      }),
    });
    assert.match(res.sttEngine, /HTTP 429 RESOURCE_EXHAUSTED/);
    assert.doesNotMatch(res.sttEngine, /FAIL \(error\)/);
  });

  it('classifySttError names timeouts and bare messages', () => {
    assert.match(classifySttError(new Error('gemini-3.5-flash transcription timed out after 30s')), /timeout/);
    assert.equal(classifySttError(new Error('socket hang up')), 'socket hang up');
  });

  it('parse: plain-text transcript splits by sentence; JSON lines sorted + clamped', () => {
    const plain = parseSttEarsResponse({
      rawText: 'First spoken line. Second spoken line!',
      model: 'gemini-3.5-flash',
      totalDurationSec: 4,
    });
    assert.equal(plain.lines.length, 2);
    assert.equal(plain.lines[1].startSec, 2);
    const json = parseSttEarsResponse({
      rawText: '{"lines":[{"startSec":3,"endSec":3.05,"text":"late"},{"startSec":0,"endSec":2,"text":"early"}]}',
      model: 'gemini-3.5-flash',
      totalDurationSec: 6,
    });
    assert.equal(json.lines[0].text, 'early');
    assert.ok(json.lines[1].endSec > json.lines[1].startSec);
  });
});

import {
  STT_FALLBACK_TIMEOUT_MS,
  STT_MAX_ATTEMPTS,
  STT_PRIMARY_TIMEOUT_MS,
  prepareSttWavInput,
} from './sttEars';
import { ThinkingLevel } from '@google/genai';

/** Build a PCM16 WAV fixture (no provider call, no quota). */
function wavFixture(sampleRate: number, channels: number, seconds: number): string {
  const frames = Math.round(sampleRate * seconds);
  const buf = Buffer.alloc(44 + frames * channels * 2);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + frames * channels * 2, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(frames * channels * 2, 40);
  for (let i = 0; i < frames * channels; i++) {
    buf.writeInt16LE(Math.round(8000 * Math.sin(i / 10)), 44 + i * 2);
  }
  return buf.toString('base64');
}

describe('STT ears reliability (batch 9, mocked transport only)', () => {
  it('downsamples 24kHz stereo PCM16 to 16kHz mono (-33% bytes, header honest)', () => {
    const input = wavFixture(24000, 2, 1);
    const prep = prepareSttWavInput(input);
    assert.equal(prep.downsampled, true);
    const out = Buffer.from(prep.wavBase64, 'base64');
    assert.equal(out.readUInt16LE(22), 1, 'mono');
    assert.equal(out.readUInt32LE(24), 16000, '16kHz');
    assert.equal(out.length, 44 + 16000 * 2);
    assert.match(prep.note, /24000Hz\/2ch.*16000Hz mono/);
  });

  it('already-16kHz mono and non-WAV inputs pass through unchanged, reason named', () => {
    const ok = wavFixture(16000, 1, 0.5);
    const prep = prepareSttWavInput(ok);
    assert.equal(prep.downsampled, false);
    assert.equal(prep.wavBase64, ok);
    assert.match(prep.note, /already 16000Hz mono/);
    const junk = prepareSttWavInput(Buffer.from('not audio').toString('base64'));
    assert.equal(junk.downsampled, false);
    assert.match(junk.note, /not a RIFF\/WAVE/);
  });

  it('ears call carries thinking cap, temp 0, output cap, abort signal, downsampled audio', async () => {
    let seen: { config?: Record<string, unknown>; dataLen: number } | null = null;
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(24000, 1, 12),
      keySource: 'platform',
      totalDurationSec: 12,
      clientFactory: () => ({
        models: {
          generateContent: async (req) => {
            const part = (req.contents.parts as Array<Record<string, unknown>>).find(
              (p) => 'inlineData' in p
            ) as { inlineData: { data: string } };
            seen = { config: req.config, dataLen: Buffer.from(part.inlineData.data, 'base64').length };
            return { text: '{"lines":[{"startSec":0,"endSec":2,"text":"heard"}],"deliveryNotes":"steady"}' };
          },
        },
      }),
    });
    assert.equal(res.lines.length, 1);
    assert.ok(seen);
    assert.deepEqual((seen as { config: Record<string, unknown> }).config.thinkingConfig, {
      thinkingLevel: ThinkingLevel.LOW,
    });
    assert.equal((seen as { config: Record<string, unknown> }).config.temperature, 0);
    assert.equal((seen as { config: Record<string, unknown> }).config.maxOutputTokens, 2048);
    assert.ok(
      (seen as { config: Record<string, unknown> }).config.abortSignal instanceof AbortSignal
    );
    // 12s at 16kHz mono PCM16, not the 576KB 24kHz B6 payload.
    assert.equal((seen as { dataLen: number }).dataLen, 44 + 12 * 16000 * 2);
    assert.match(res.attemptedChain[0], /input prep: 24000Hz\/1ch/);
  });

  it('timeout aborts the SDK call, retries ONCE on fallback, then discloses not-heard', async () => {
    const signals: AbortSignal[] = [];
    let calls = 0;
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(24000, 1, 1),
      keySource: 'platform',
      totalDurationSec: 1,
      timeoutMs: 20,
      retryBackoffMs: 0,
      clientFactory: () => ({
        models: {
          generateContent: async (req) => {
            calls += 1;
            signals.push(req.config?.abortSignal as AbortSignal);
            return new Promise(() => {}); // hangs: B6/B7 shape
          },
        },
      }),
    });
    assert.equal(calls, STT_MAX_ATTEMPTS, 'hard attempt cap, no 2x2 grid');
    assert.ok(signals.every((s) => s.aborted), 'timed-out calls actually aborted');
    assert.equal(res.lines.length, 0);
    assert.match(res.sttEngine, /timed out after 0s \(aborted\)/);
    assert.match(res.attemptedChain.join(' '), /judge must treat voice as NOT HEARD/);
  });

  it('auth failure (401) retries primary model on secondary key, still capped at 2 (429 never retries — batch 17)', async () => {
    const prevA = process.env.GEMINI_API_KEY;
    const prevB = process.env.USER_GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-primary-key';
    process.env.USER_GEMINI_API_KEY = 'test-secondary-key';
    try {
      const seenKeys: string[] = [];
      const res = await transcribeWavWithEarsLane({
        wavBase64: wavFixture(16000, 1, 1),
        keySource: 'platform',
        totalDurationSec: 1,
        retryBackoffMs: 0,
        clientFactory: (apiKey) => ({
          models: {
            generateContent: async (req) => {
              seenKeys.push(`${apiKey}:${req.model}`);
              if (apiKey === 'test-primary-key') {
                throw Object.assign(new Error('401 UNAUTHENTICATED'), { status: 401 });
              }
              return { text: '{"lines":[{"startSec":0,"endSec":1,"text":"heard on key two"}]}' };
            },
          },
        }),
      });
      assert.deepEqual(seenKeys, [
        'test-primary-key:gemini-3.5-flash',
        'test-secondary-key:gemini-3.5-flash',
      ]);
      assert.equal(res.lines.length, 1);
    } finally {
      if (prevA === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevA;
      if (prevB === undefined) delete process.env.USER_GEMINI_API_KEY;
      else process.env.USER_GEMINI_API_KEY = prevB;
    }
  });

  it('per-model deadlines: primary gets more than the old flat 30s both models missed', () => {
    assert.ok(STT_PRIMARY_TIMEOUT_MS > 30_000);
    assert.equal(STT_FALLBACK_TIMEOUT_MS, 30_000);
    assert.equal(STT_MAX_ATTEMPTS, 2);
  });
});
