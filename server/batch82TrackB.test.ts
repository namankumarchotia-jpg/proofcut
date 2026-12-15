import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  FFPROBE_VERIFY_VERSION, isSafeLocalStagedPath, parseFfprobeJson,
  sanitizeProbeSummary, verifyProbeJson, verifyStagedMediaWithFfprobe,
} from './ffprobeVerify';
import {
  alignSegmentsToScenes, deriveSpeechSegments, importVoiceTake,
  parseSilenceDetectOutput, probeVoiceTake,
  VOICE_TAKE_MAX_SEGMENTS, VOICE_TAKE_MAX_SILENCE_SPANS,
} from './voiceTakeImport';
import {
  fetchPinnedHttps, isCredentialHeader, isSensitiveQueryParam,
  stripSensitiveQueryParams,
} from './dnsPin';
import { fetchSearchApi } from './searchApiFetch';
import { buildGroundingRunRecord } from '../src/lib/groundingPolicy';
import {
  buildCaptionBandFilter, buildLoudnessCorrectionFilter,
  buildMasterAudioChain, buildMotionCropForVideo,
  buildUnifiedPunchFilter, buildZoompanFilterForImage, focalCropFilter,
  parseRenderProbeJson, planStampVerdict, resolveLocalMediaFile,
} from './serverRender';
import { measureLoudnessWithFfmpeg } from './loudnessMeasure';
import {
  burnCaptionsIntoClip, detectShotCuts, detectSilenceStarts,
} from './videoReframe';

const PHONE = '9876543210';
const BEN = '৯৮৭৬৫৪৩২১০১';
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!text.includes(BEN), text.slice(0, 300));
  assert.ok(!/guaranteed/i.test(text), text.slice(0, 300));
  assert.ok(!text.includes('SECRET123'), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    get() { throw new Error(`boom guaranteed ${PHONE}`); },
  });
  return base;
};
const probe = {
  format: { format_name: 'mov,mp4', duration: '10', size: '1000' },
  streams: [
    {
      index: 0, codec_type: 'video', codec_name: 'h264', width: 1080,
      height: 1920, duration: '10', avg_frame_rate: '30/1', nb_frames: '300',
    },
    {
      index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2,
      sample_rate: '48000', duration: '10',
    },
  ],
};

test('batch82 ffprobe: strict kind, motion-as-image, 2999 clamp, URL path, sanitize no-mint', async () => {
  assert.equal(verifyProbeJson(probe, {
    declaredKind: `guaranteed-${BEN}` as never, filename: 'x.mp4',
  }).verdict, 'blocked');
  // Motion video declared as image now blocks (was verified).
  const asImage = verifyProbeJson(probe, { declaredKind: 'image', filename: 'x.mp4' });
  assert.equal(asImage.verdict, 'blocked'); noEcho(asImage);
  // Still image declared as video blocks; legit image verifies.
  const still = {
    format: { format_name: 'image2', duration: '0.04', size: '1000' },
    streams: [{
      index: 0, codec_type: 'video', codec_name: 'png', width: 1080,
      height: 1920, duration: '0.04', avg_frame_rate: '25/1', nb_frames: '1',
    }],
  };
  assert.equal(verifyProbeJson(still, { declaredKind: 'video' }).verdict, 'blocked');
  assert.equal(verifyProbeJson(still, { declaredKind: 'image' }).verdict, 'verified');
  assert.equal(verifyProbeJson(probe, { declaredKind: 'video', filename: 'x.mp4' }).verdict, 'verified');
  // 2999 / sensitive clocks clamp to server time, disclosed.
  const future = verifyProbeJson(probe, {
    declaredKind: 'video', nowISO: '2999-01-01T00:00:00Z',
  });
  assert.notEqual(future.summary?.measuredAt, '2999-01-01T00:00:00Z');
  assert.ok(future.warnings.join(' ').includes('clamped'));
  const sensitiveClock = verifyProbeJson(probe, {
    declaredKind: 'video', nowISO: `guaranteed ${BEN}`,
  });
  noEcho(sensitiveClock);
  assert.ok(sensitiveClock.warnings.join(' ').includes('clamped'));
  // Unknown container / bad codec fail closed, never echoed.
  const unknown = structuredClone(probe);
  unknown.format.format_name = `guaranteed-${BEN},x`;
  const unknownRes = verifyProbeJson(unknown, { declaredKind: 'video' });
  assert.equal(unknownRes.verdict, 'blocked'); noEcho(unknownRes);
  const badCodec = structuredClone(probe);
  badCodec.streams[0].codec_name = `guaranteed-${BEN}`;
  const badCodecRes = verifyProbeJson(badCodec, { declaredKind: 'video' });
  assert.equal(badCodecRes.verdict, 'blocked'); noEcho(badCodecRes);
  // Parse cap must be finite/integer.
  assert.throws(() => parseFfprobeJson('{}', NaN));
  assert.throws(() => parseFfprobeJson('{}', Infinity));
  assert.throws(() => parseFfprobeJson(JSON.stringify({ a: 'x'.repeat(2000) }), 100));
  // Sanitize: implausible/forged summary rejected; legit summary
  // never mints hasMotionVideo.
  assert.equal(sanitizeProbeSummary({
    method: 'ffprobe-json', version: FFPROBE_VERIFY_VERSION,
    measuredAt: '2999-01-01T00:00:00Z',
    container: `guaranteed-${BEN}${'x'.repeat(5000)}`,
    durationSec: 10, sizeBytes: 1e18,
    streams: [{
      index: -5.5, codecType: 'video', codecName: `guaranteed-${BEN}`,
      width: 100, height: 100, durationSec: -99999, fps: 30,
      attachedPic: false, channels: 99999, sampleRate: 1e12,
    }],
  }), null);
  const legit = verifyProbeJson(probe, { declaredKind: 'video' }).summary!;
  assert.equal(legit.hasMotionVideo, true); // verified probe sets it
  const sanitized = sanitizeProbeSummary(JSON.parse(JSON.stringify(legit)));
  assert.equal(sanitized?.hasMotionVideo, false); // sanitize never mints
  assert.equal(sanitizeProbeSummary(getter('container', {
    method: 'ffprobe-json', version: FFPROBE_VERIFY_VERSION,
  })), null);
  // https / protocol / dash / screened staged paths never reach runner.
  for (const badPath of [
    `https://example.invalid/guaranteed-${BEN}.mp4`,
    'pipe:0', 'concat:/etc/passwd', '-i', ` /tmp/guaranteed-${BEN}.mp4`,
    `/tmp/${PHONE}.mp4`, '//evil/share/x.mp4', '/tmp/x\u202e.mp4',
  ]) {
    let called = false;
    const staged = await verifyStagedMediaWithFfprobe({
      declaredKind: 'video', stagedPath: badPath,
      runner: async () => { called = true; return { stdout: JSON.stringify(probe), exitCode: 0 }; },
    });
    assert.equal(called, false, badPath);
    assert.equal(staged.verdict, 'unmeasured'); noEcho(staged);
  }
  assert.equal(isSafeLocalStagedPath('/tmp/clip.mp4'), true);
  assert.equal(isSafeLocalStagedPath('C:\\media\\clip.mp4'), true);
  // Runner throw / stderr never echo.
  const runnerThrow = await verifyStagedMediaWithFfprobe({
    declaredKind: 'video', stagedPath: '/tmp/x.mp4',
    runner: async () => { throw new Error(`guaranteed ${BEN} Bearer SECRET123`); },
  });
  noEcho(runnerThrow);
  const stderrEcho = await verifyStagedMediaWithFfprobe({
    declaredKind: 'video', stagedPath: '/tmp/x.mp4',
    runner: async () => ({
      stdout: '', stderr: `guaranteed ${BEN} Bearer SECRET123`, exitCode: 1,
    }),
  });
  assert.equal(stderrEcho.verdict, 'blocked'); noEcho(stderrEcho);
  // Getter probe blocks generically, does not throw.
  const getterRes = verifyProbeJson(getter('format') as never, { declaredKind: 'video' });
  assert.equal(getterRes.verdict, 'blocked'); noEcho(getterRes);
});

test('batch82 voiceTake: caps, 1e12 refuse, path/detail echo screened', () => {
  const stderr = Array.from({ length: 20000 }, (_, i) =>
    `silence_start: ${i * 0.4}\nsilence_end: ${i * 0.4 + 0.1}`).join('\n');
  assert.throws(() => parseSilenceDetectOutput(stderr, 10000),
    new RegExp(`${VOICE_TAKE_MAX_SILENCE_SPANS}`));
  const manySpans = Array.from({ length: VOICE_TAKE_MAX_SILENCE_SPANS + 1 }, (_, i) => ({
    startSec: i * 2, endSec: i * 2 + 0.5,
  }));
  assert.throws(() => deriveSpeechSegments(manySpans, 10000));
  const segments = Array.from({ length: 2000 }, (_, i) => ({
    index: i, startSec: i * 2, endSec: i * 2 + 1, durationSec: 1,
  }));
  assert.throws(() => alignSegmentsToScenes(
    segments, [{ durationSec: 2 }, { durationSec: 2 }]),
    new RegExp(`${VOICE_TAKE_MAX_SEGMENTS}`));
  assert.throws(() => alignSegmentsToScenes(
    [{ index: 0, startSec: 0, endSec: 1e12, durationSec: 1e12 }],
    [{ durationSec: 2 }]));
  assert.throws(() => parseSilenceDetectOutput(
    'silence_start: 1\nsilence_end: 2', `guaranteed-${BEN}` as never),
    (e: Error) => !e.message.includes(BEN) && !/guaranteed/i.test(e.message));
  assert.throws(() => deriveSpeechSegments(
    [getter('startSec', { endSec: 1 }) as never], 10));
  // Path echo screened.
  const notFound = importVoiceTake(`/tmp/guaranteed-${BEN}.wav`, [{ durationSec: 2 }]);
  assert.equal(notFound.ok, false); noEcho(notFound);
  const urlPath = importVoiceTake('https://example.invalid/take.wav', [{ durationSec: 2 }]);
  assert.equal(urlPath.ok, false); noEcho(urlPath);
  assert.equal(probeVoiceTake(`https://example.invalid/${PHONE}.wav`).ok, false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'batch82-voice-'));
  try {
    const file = path.join(dir, 'take.wav');
    fs.writeFileSync(file, 'not audio');
    const getterRes = importVoiceTake(
      file, [{ durationSec: 2 }], getter('outputWavPath') as never);
    assert.equal(getterRes.ok, false); noEcho(getterRes);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('batch82 dnsPin/searchApi: shape strip latched, label/timeout bounds', async () => {
  assert.equal(isCredentialHeader('x-goog-api-key'), true);
  assert.equal(isCredentialHeader('x-rapidapi-key'), true);
  assert.equal(isCredentialHeader('x-rapidapi-host'), false);
  assert.equal(isCredentialHeader('x-custom', 'Bearer SECRET123'), true);
  assert.equal(isSensitiveQueryParam('auth'), true);
  assert.equal(isSensitiveQueryParam('X-Amz-Signature'), true);
  assert.equal(isSensitiveQueryParam('q'), false);
  const u = new URL('https://example.com/a?auth=SECRET123&q=city&sig=x#token=y&keep=1');
  assert.equal(stripSensitiveQueryParams(u), 3);
  assert.ok(!u.toString().includes('SECRET123') && u.toString().includes('q=city'));

  // Pinned redirect A->B->B: shape credentials strip cross-host and
  // stay stripped on the same-host hop after crossing.
  const seen: Array<{ host: string; path: string; headers: Record<string, string> }> = [];
  const resolver = async () => [{ address: '93.184.216.34', family: 4 as const, ttl: 60 }];
  let hop = 0;
  const connector = async (req: {
    sniServername: string; path: string; headers: Record<string, string>;
    pinnedAddress: string;
  }) => {
    seen.push({ host: req.sniServername, path: req.path, headers: req.headers });
    hop += 1;
    const base = {
      connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
      body: new Uint8Array([1]),
    };
    if (hop === 1) {
      return { ...base, status: 302, headers: { location: 'https://b.example.net/x?auth=SECRET123&q=1' } };
    }
    if (hop === 2) {
      return { ...base, status: 302, headers: { location: 'https://b.example.net/y?sig=SECRET123&q=2' } };
    }
    return { ...base, status: 200, headers: {} };
  };
  const pinned = await fetchPinnedHttps({
    url: 'https://a.example.com/start?auth=SECRET123&q=0',
    resolver: resolver as never, connector: connector as never,
    headers: { 'x-goog-api-key': 'SECRET123', 'x-request-id': 'keep-me' },
    maxBytes: 1024, timeoutMs: 5000,
  });
  assert.equal(pinned.fetchReady, true);
  assert.equal(seen[0].headers['x-goog-api-key'], 'SECRET123'); // intended host
  for (const later of seen.slice(1)) {
    assert.equal(later.headers['x-goog-api-key'], undefined);
    assert.equal(later.headers['x-request-id'], 'keep-me');
    assert.ok(!later.path.includes('SECRET123'), later.path);
  }
  noEcho({ blocks: pinned.blocks, warnings: pinned.warnings, finalUrl: pinned.finalUrl });

  // Label screened/bounded; timeout/maxBytes finite+capped.
  await assert.rejects(fetchSearchApi('https://example.com/x', {
    label: `guaranteed ${BEN} Bearer SECRET123`, timeoutMs: 1000,
    fetchImpl: async () => { throw new Error('should not fetch'); },
  }), (e: Error) => { noEcho(e.message); return true; });
  for (const bad of [
    { label: 'Pixabay', timeoutMs: NaN },
    { label: 'Pixabay', timeoutMs: Infinity },
    { label: 'Pixabay', timeoutMs: 1e12 },
    { label: 'Pixabay', timeoutMs: 1000, maxBytes: NaN },
    { label: 'Pixabay', timeoutMs: 1000, maxBytes: 1e12 },
  ]) {
    await assert.rejects(fetchSearchApi('https://example.com/x', {
      ...bad, fetchImpl: async () => new Response('{}'),
    }), (e: Error) => !e.message.includes('x'.repeat(100)));
  }
  // Oversize label: withheld + disclosed, never echoed.
  const longLabel = await fetchSearchApi('https://example.com/x', {
    label: 'x'.repeat(500), timeoutMs: 1000,
    fetchImpl: async () => new Response('{}'),
  });
  assert.ok(longLabel.disclosure.includes('label withheld'));
  assert.ok(!longLabel.disclosure.includes('x'.repeat(100)));
});

test('batch82 grounding reason screened; ffmpeg builders bounded', async () => {
  const rec = buildGroundingRunRecord({
    status: 'ok', reason: `guaranteed rights cleared ${BEN} Bearer SECRET123`,
    callsMade: 1,
  });
  noEcho(rec);
  const rec2 = buildGroundingRunRecord({
    status: `guaranteed-${BEN}` as never, reason: 'fine', callsMade: 0,
  });
  noEcho(rec2);
  assert.equal(buildGroundingRunRecord({
    status: 'ok', reason: 'search completed', callsMade: 1,
  }).reason, 'search completed');

  // serverRender builders: injection shapes refused/withheld.
  assert.throws(() => focalCropFilter('1080,movie=/etc/passwd' as never, 1920));
  assert.throws(() => buildZoompanFilterForImage({
    preset: 'zoom_in_center', clipDurationSec: 1e12, punchInAtSec: null,
  }));
  assert.throws(() => buildZoompanFilterForImage({
    preset: 'zoom_in_center', clipDurationSec: NaN, punchInAtSec: null,
  }));
  assert.throws(() => buildMotionCropForVideo({
    preset: 'zoom_in_center', clipDurationSec: Infinity, punchInAtSec: null,
  }));
  assert.throws(() => buildLoudnessCorrectionFilter(NaN));
  assert.throws(() => buildLoudnessCorrectionFilter(1e12));
  const chain = buildMasterAudioChain({
    integratedLufs: -20, truePeakDb: 'x,movie=/etc/passwd' as never,
    loudnessRangeLu: 5,
  });
  assert.ok(!chain.includes('movie=') && !chain.includes('measured_I'));
  assert.ok(buildMasterAudioChain({
    integratedLufs: -20, truePeakDb: -3, loudnessRangeLu: 5,
    inputThresh: -30, targetOffset: 1,
  }).includes('measured_I=-20'));
  assert.equal(buildCaptionBandFilter({
    inputLabel: '[v0]', backing: { xFrac: 0.1, yFrac: 0.5, wFrac: 0.8, hFrac: 0.1 },
    alpha: '0.5,movie=/etc/passwd', windows: [{ startSec: 0, endSec: 1, sceneNumber: 1, text: 'x' }],
  }), null);
  assert.equal(buildCaptionBandFilter({
    inputLabel: '[v0];movie=/etc/passwd',
    backing: { xFrac: 0.1, yFrac: 0.5, wFrac: 0.8, hFrac: 0.1 },
    alpha: '0.50', windows: [{ startSec: 0, endSec: 1, sceneNumber: 1, text: 'x' }],
  }), null);
  assert.ok(buildCaptionBandFilter({
    inputLabel: '[v0]', backing: { xFrac: 0.1, yFrac: 0.5, wFrac: 0.8, hFrac: 0.1 },
    alpha: '0.50', windows: [{ startSec: 0, endSec: 1, sceneNumber: 1, text: 'x' }],
  })?.includes('drawbox'));
  assert.throws(() => buildUnifiedPunchFilter([1], '1080,movie=x' as never, 1920));
  const parsed = parseRenderProbeJson(JSON.stringify({
    streams: [{ codec_type: 'video', codec_name: `guaranteed-${BEN}`, width: 1e18, height: 1920 }],
    format: { duration: '1e12', tags: { proofcut_plan_fingerprint: `guaranteed ${BEN}` } },
  }));
  noEcho(parsed);
  assert.equal(parsed.width, 0);
  noEcho(planStampVerdict(`guaranteed ${BEN}`, `guaranteed ${PHONE}`));
  // resolveLocalMediaFile: creator traversal / idx injection refused.
  assert.equal(resolveLocalMediaFile(
    '../etc', '/api/creators/../etc/images/x.png', '/tmp', 0), null);
  assert.equal(resolveLocalMediaFile(
    'creator1', 'data:image/png;base64,AAAA', '/tmp', '../../x' as never), null);

  // loudnessMeasure: target injection + URL path + label echo.
  const loud = measureLoudnessWithFfmpeg(
    '/tmp/nonexistent.wav', `guaranteed ${BEN}`, 'x,movie=/etc/passwd' as never);
  assert.equal(loud.measurement, null); noEcho(loud);
  const loudUrl = measureLoudnessWithFfmpeg('https://example.invalid/a.wav', 'music');
  assert.equal(loudUrl.measurement, null);

  // videoReframe: URL input / corrupt trims never reach ffmpeg.
  assert.deepEqual(await detectShotCuts('https://example.invalid/a.mp4', 0, 10), []);
  assert.deepEqual(await detectSilenceStarts('/tmp/a.mp4', NaN, 1e12), []);
  const clip = {
    id: `x,movie=/etc/passwd`, mimeType: 'video/mp4',
    outputFilename: 'x.mp4', captionsBurned: true, captionBurnNote: '',
  };
  const burned = await burnCaptionsIntoClip('creator1', clip as never, []);
  assert.equal(burned.captionsBurned, false);
});
