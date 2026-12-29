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
  it('primary lane is fast flash-lite (19 Dec: 3.5-flash hung 45s both panel cells), not the transcribe endpoint', () => {
    assert.equal(STT_EARS_MODELS[0], 'gemini-3.1-flash-lite');
    assert.equal(STT_EARS_MODELS[1], 'gemini-3.5-flash');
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
    assert.equal(res.sttEngine, 'gemini/gemini-3.1-flash-lite');
    assert.match(res.deliveryNotes ?? '', /quicker and louder/);
    assert.match(res.attemptedChain.join(' '), /OK \(2 line\(s\) heard\)/);
  });

  it('404 on primary falls through to 3.5-flash fallback with the error NAMED in the chain', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: 'UklGRg==',
      keySource: 'platform',
      totalDurationSec: 4,
      retryBackoffMs: 0,
      clientFactory: mockClient(async (model) => {
        if (model === 'gemini-3.1-flash-lite') {
          throw Object.assign(new Error('404 NOT_FOUND model not found'), { status: 404 });
        }
        return { text: '{"lines":[{"startSec":0,"endSec":2,"text":"heard on fallback"}]}' };
      }),
    });
    assert.equal(res.lines.length, 1);
    assert.equal(res.sttEngine, 'gemini/gemini-3.5-flash');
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
    // 19 Dec: explicit no-speech is heard-empty (no retry burned),
    // but zero lines still fails the ear — never a silent success.
    assert.match(res.attemptedChain.join(' '), /no speech heard in this range/);
    assert.match(res.attemptedChain.join(' '), /judge must treat voice as NOT HEARD/);
    assert.equal(res.providerAttempts, 1);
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
    assert.equal((seen as { config: Record<string, unknown> }).config.maxOutputTokens, 1024);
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
        'test-primary-key:gemini-3.1-flash-lite',
        'test-secondary-key:gemini-3.1-flash-lite',
      ]);
      assert.equal(res.lines.length, 1);
    } finally {
      if (prevA === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevA;
      if (prevB === undefined) delete process.env.USER_GEMINI_API_KEY;
      else process.env.USER_GEMINI_API_KEY = prevB;
    }
  });

  it('per-chunk deadlines leave room for the fallback inside the 45s lane cap (19 Dec)', () => {
    assert.ok(STT_PRIMARY_TIMEOUT_MS + STT_FALLBACK_TIMEOUT_MS < 45_000,
      'primary hang can no longer eat the whole lane budget');
    assert.equal(STT_MAX_ATTEMPTS, 2);
  });
});

import {
  STT_CHUNK_SEC,
  localWhisperStatus,
  splitSttWavChunks,
} from './sttEars';

describe('STT ears chunking (19 Dec panel deaf-cell fix, mocked only)', () => {
  it('splits 17.4s mono-16k into 12s + 5.4s chunks; 10.1s stays one chunk', () => {
    const finance = splitSttWavChunks(wavFixture(16000, 1, 17.4), 17.4);
    assert.equal(finance.chunks.length, 2);
    assert.equal(finance.chunks[0].durationSec, STT_CHUNK_SEC);
    assert.equal(finance.chunks[1].startSec, 12);
    assert.ok(Math.abs(finance.chunks[1].durationSec - 5.4) < 0.01);
    const fitness = splitSttWavChunks(wavFixture(16000, 1, 10.1), 10.1);
    assert.equal(fitness.chunks.length, 1);
    // Each chunk payload is a valid standalone WAV header.
    const c0 = Buffer.from(finance.chunks[0].wavBase64, 'base64');
    assert.equal(c0.toString('ascii', 0, 4), 'RIFF');
    assert.equal(c0.readUInt32LE(24), 16000);
    assert.equal(c0.length, 44 + 12 * 16000 * 2);
  });

  it('ears HEARD across chunks: lines offset into whole-clip time, quota reserved per chunk', async () => {
    let calls = 0;
    const reserved: number[] = [];
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(24000, 1, 17.4), // panel finance shape
      keySource: 'platform',
      totalDurationSec: 17.4,
      retryBackoffMs: 0,
      totalBudgetMs: 45_000, // eyesAndEars lane cap
      reserveAttempt: (n) => { reserved.push(n); return { allowed: true, disclosure: 'counted (fake)' }; },
      clientFactory: () => ({
        models: {
          generateContent: async (req) => {
            calls += 1;
            assert.equal(req.model, 'gemini-3.1-flash-lite', 'fast model first');
            return {
              text: JSON.stringify({
                lines: [{ startSec: 0.5, endSec: 2, text: `heard chunk ${calls}` }],
                deliveryNotes: 'steady pace',
              }),
            };
          },
        },
      }),
    });
    assert.equal(calls, 2, 'one call per chunk, no retry needed');
    assert.deepEqual(reserved, [1, 2], 'quota reserved before each chunk call');
    assert.equal(res.lines.length, 2);
    assert.equal(res.lines[0].startSec, 0.5);
    assert.equal(res.lines[1].startSec, 12.5, 'second chunk offset by 12s');
    assert.equal(res.sttEngine, 'gemini/gemini-3.1-flash-lite');
    assert.match(res.attemptedChain.join(' '), /chunking: 2 chunk\(s\)/);
    assert.match(res.attemptedChain.join(' '), /ears coverage: heard chunk\(s\) \[1,2\] of 2; full audio heard/);
  });

  it('partial coverage kept + disclosed when chunk 2 fails on both models', async () => {
    let calls = 0;
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(16000, 1, 17.4),
      keySource: 'platform',
      totalDurationSec: 17.4,
      retryBackoffMs: 0,
      clientFactory: () => ({
        models: {
          generateContent: async () => {
            calls += 1;
            if (calls === 1) {
              return { text: '{"lines":[{"startSec":0,"endSec":2,"text":"first half heard"}]}' };
            }
            throw Object.assign(new Error('503 UNAVAILABLE'), { status: 503 });
          },
        },
      }),
    });
    assert.equal(res.lines.length, 1, 'heard chunk not thrown away');
    assert.equal(res.providerAttempts, 3, 'chunk1 once + chunk2 primary/fallback');
    assert.match(res.attemptedChain.join(' '), /NOT HEARD range\(s\): 12\.0-17\.4s/);
  });

  it('quota denial on chunk 2 keeps chunk 1, makes no denied call', async () => {
    let calls = 0;
    let reservations = 0;
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(16000, 1, 17.4),
      keySource: 'platform',
      totalDurationSec: 17.4,
      retryBackoffMs: 0,
      reserveAttempt: () => {
        reservations += 1;
        return reservations === 1
          ? { allowed: true, disclosure: 'counted (fake)' }
          : { allowed: false, disclosure: 'stt cap reached (fake)' };
      },
      clientFactory: () => ({
        models: {
          generateContent: async () => {
            calls += 1;
            return { text: '{"lines":[{"startSec":0,"endSec":2,"text":"heard before cap"}]}' };
          },
        },
      }),
    });
    assert.equal(calls, 1, 'denied chunk made no provider call');
    assert.equal(res.lines.length, 1);
    assert.equal(res.quotaDenied, true);
    assert.match(res.attemptedChain.join(' '), /ears quota DENIED for chunk 2\/2/);
  });

  it('hung primary no longer eats the lane: fallback hears inside budget', async () => {
    const seen: string[] = [];
    const t0 = Date.now();
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(16000, 1, 10.1), // panel fitness shape
      keySource: 'platform',
      totalDurationSec: 10.1,
      timeoutMs: 60,
      retryBackoffMs: 0,
      totalBudgetMs: 5_000,
      clientFactory: () => ({
        models: {
          generateContent: async (req) => {
            seen.push(req.model);
            if (req.model === 'gemini-3.1-flash-lite') {
              return new Promise<never>(() => undefined); // hang
            }
            return { text: '{"lines":[{"startSec":0,"endSec":2,"text":"fallback heard it"}]}' };
          },
        },
      }),
    });
    assert.deepEqual(seen, ['gemini-3.1-flash-lite', 'gemini-3.5-flash']);
    assert.equal(res.lines.length, 1);
    assert.ok(Date.now() - t0 < 2_000);
  });

  it('no-speech chunk is heard-empty, no retry quota burned', async () => {
    let calls = 0;
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(16000, 1, 17.4),
      keySource: 'platform',
      totalDurationSec: 17.4,
      retryBackoffMs: 0,
      clientFactory: () => ({
        models: {
          generateContent: async () => {
            calls += 1;
            return calls === 1
              ? { text: '{"lines":[{"startSec":0,"endSec":2,"text":"speech here"}]}' }
              : { text: '{"lines":[],"deliveryNotes":"no speech heard"}' };
          },
        },
      }),
    });
    assert.equal(calls, 2, 'silent chunk accepted, not retried');
    assert.equal(res.lines.length, 1);
    assert.match(res.attemptedChain.join(' '), /no speech heard in this range/);
  });

  it('local fallback hears when Gemini fails all, disclosed; absent whisper named', async () => {
    const res = await transcribeWavWithEarsLane({
      wavBase64: wavFixture(16000, 1, 6),
      keySource: 'platform',
      totalDurationSec: 6,
      retryBackoffMs: 0,
      clientFactory: () => ({
        models: {
          generateContent: async () => {
            throw Object.assign(new Error('503 UNAVAILABLE'), { status: 503 });
          },
        },
      }),
      localFallback: async () => ({
        lines: [{ startSec: 0, endSec: 2, text: 'locally heard words' }],
        engineLabel: 'whisper.cpp-test',
      }),
    });
    assert.equal(res.lines.length, 1);
    assert.equal(res.sttEngine, 'local/whisper.cpp-test');
    assert.match(res.attemptedChain.join(' '), /ears fallback: Gemini heard nothing; local transcriber/);
    const status = localWhisperStatus();
    assert.equal(typeof status.available, 'boolean');
    assert.match(status.note, /local whisper/);
  });
});
