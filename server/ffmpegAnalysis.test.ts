import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScdet, parseSilencedetect, parseBlackdetect, parseLoudnormJson, assertAllowedFilter, analysisArgs, summarizeAnalysis, loudnormApplyFilter, loudnormMeasureArgs, MAX_ANALYSIS_SPANS } from './ffmpegAnalysis';

const LOG = [
  '[Parsed_scdet_0 @ 0x1] lavfi.scd.time: 2.800', '[Parsed_scdet_0 @ 0x1] lavfi.scd.score: 14.200',
  '[Parsed_scdet_0 @ 0x1] lavfi.scd.time: 5.600', '[Parsed_scdet_0 @ 0x1] lavfi.scd.score: 18.900',
  '[silencedetect @ 0x2] silence_start: 6.0',
  '[silencedetect @ 0x2] silence_end: 7.5 | silence_duration: 1.5',
  '[blackdetect @ 0x3] black_start:0 black_end:0.6 black_duration:0.6',
].join('\n');

test('ffmpeg analysis parsers read real log shapes', () => {
  assert.deepEqual(parseScdet(LOG).map((c) => c.timeSec), [2.8, 5.6]);
  assert.equal(parseSilencedetect(LOG)[0].durationSec, 1.5);
  assert.equal(parseBlackdetect(LOG)[0].durationSec, 0.6);
  const s = summarizeAnalysis(LOG, 8.4);
  assert.equal(s.avgShotSec, 2.8);
  assert.equal(s.totalSilenceSec, 1.5);
});

test('loudnorm json parse + two-pass filter', () => {
  const m = parseLoudnormJson('noise\n{\n"input_i":"-27.20","input_tp":"-9.10","input_lra":"1.80","input_thresh":"-37.20","target_offset":"0.50"\n}');
  assert.equal(m?.inputI, -27.2);
  assert.match(loudnormApplyFilter(m!), /measured_I=-27\.2/);
  assert.equal(parseLoudnormJson('no json'), null);
});

test('GPL filters excluded, allowlist enforced', () => {
  assert.throws(() => assertAllowedFilter('cropdetect'), /GPL/);
  assert.throws(() => assertAllowedFilter('eq=brightness=1'), /GPL/);
  assert.throws(() => assertAllowedFilter('drawtext=text=x'), /allowlist/);
  assert.ok(analysisArgs('in.mp4').join(' ').includes('scdet'));
});

const BEN = '৯৮৭৬৫৪৩২১০১';
const generic = (e: Error): boolean => !e.message.includes(BEN)
  && !/guaranteed/i.test(e.message) && !e.message.includes('/etc/passwd')
  && !e.message.includes('drawtext') && !e.message.includes('SECRET123');

test('batch81: whole filter string allowlisted — no filtergraph injection', () => {
  for (const ok of [
    'scdet', 'scdet=threshold=10', 'silencedetect=noise=-35dB:d=0.5',
    'silencedetect=noise=-35:d=0.5:mono=true',
    'blackdetect=d=0.5:pix_th=0.10',
    'loudnorm=I=-14:TP=-1:LRA=11:print_format=json',
    'loudnorm=I=-14:TP=-1:LRA=11:measured_I=-27.2:measured_TP=-9.1:measured_LRA=1.8:measured_thresh=-37.2:offset=0.5:linear=true',
    'astats=metadata=1:reset=0',
  ]) assert.equal(assertAllowedFilter(ok), ok);
  for (const bad of [
    'scdet=threshold=10,movie=/etc/passwd', 'movie=/etc/passwd',
    'amovie=/etc/passwd', 'loudnorm=I=-14,drawtext=text=x',
    'drawtext=textfile=/etc/passwd', 'scdet=threshold=10;movie=x',
    'scdet=threshold=10[0]', "scdet=threshold='10'",
    'scdet=threshold=10\\,movie=x', 'scdet=threshold=10 movie=x',
    'scdet=threshold=999', 'scdet=threshold=-1', 'scdet=threshold=NaN',
    'scdet=threshold=Infinity', 'scdet=threshold=1e2',
    'scdet=threshold=10:threshold=11', 'scdet=foo=1', 'scdet=10',
    'loudnorm=I=-14:linear=yes', 'loudnorm=print_format=text',
    'silencedetect=noise=-35dB:d=999', 'blackdetect=pix_th=2',
    'astats=reset=1.5', '', ' scdet=threshold=10',
    `guaranteed-${BEN}`, 'scdet=threshold=10,guaranteed-SECRET123',
  ]) assert.throws(() => assertAllowedFilter(bad), generic, bad);
  assert.throws(() => assertAllowedFilter(42 as never), generic);
  assert.throws(() => assertAllowedFilter('cropdetect'), /GPL/);
});

test('batch81: builders finite/range-check options, measured values, input', () => {
  assert.ok(analysisArgs('in.mp4', { sceneThreshold: 12.5 }).join(' ')
    .includes('scdet=threshold=12.5'));
  for (const badOpts of [
    { sceneThreshold: '10,blackdetect=d=0' }, { silenceDb: NaN },
    { silenceMinSec: Infinity }, { sceneThreshold: 101 },
    { silenceDb: 5 }, { silenceMinSec: -1 }, { bogus: 1 },
  ]) {
    assert.throws(() => analysisArgs('in.mp4', badOpts as never), generic);
  }
  const getterOpts = Object.defineProperty({}, 'silenceDb', {
    get() { throw new Error(`boom guaranteed ${BEN}`); },
  });
  assert.throws(() => analysisArgs('in.mp4', getterOpts as never), generic);
  for (const badInput of [
    `-guaranteed-${BEN}`, `guaranteed-${BEN}.mp4`, 'clip\n.mp4', '',
    'Bearer SECRET123.mp4',
  ]) {
    assert.throws(() => analysisArgs(badInput), generic, badInput);
    assert.throws(() => loudnormMeasureArgs(badInput), generic, badInput);
  }
  for (const badMeasure of [
    { inputI: '0,drawtext=text=x', inputTp: 0, inputLra: 0, inputThresh: 0, targetOffset: 0 },
    { inputI: NaN, inputTp: 0, inputLra: 0, inputThresh: 0, targetOffset: 0 },
    { inputI: -20, inputTp: Infinity, inputLra: 0, inputThresh: 0, targetOffset: 0 },
    { inputI: -20, inputTp: 0, inputLra: 999, inputThresh: 0, targetOffset: 0 },
    null,
  ]) {
    assert.throws(() => loudnormApplyFilter(badMeasure as never), generic);
  }
});

test('batch81: loudnorm parse requires every field finite/in range', () => {
  const base = { input_i: '-20', input_tp: '-1', input_lra: '7', input_thresh: '-30', target_offset: '0.5' };
  assert.equal(parseLoudnormJson(JSON.stringify(base))?.inputLra, 7);
  for (const patch of [
    { input_lra: 'NaN' }, { input_thresh: 'x' }, { target_offset: '1e999' },
    { input_i: '-inf' }, { input_tp: '999' }, { input_lra: undefined },
    { input_i: true }, { input_i: '' },
  ]) {
    assert.equal(parseLoudnormJson(JSON.stringify({ ...base, ...patch })), null);
  }
});

test('batch81: parsers capped, corrupt entries dropped, duration finite', () => {
  const many = Array.from({ length: 20000 },
    (_, i) => `lavfi.scd.time: ${i}\nlavfi.scd.score: 50`).join('\n');
  assert.equal(parseScdet(many).length, MAX_ANALYSIS_SPANS);
  assert.equal(summarizeAnalysis(many, Infinity).avgShotSec, null);
  assert.equal(summarizeAnalysis(many, NaN).avgShotSec, null);
  assert.ok(Number.isFinite(summarizeAnalysis(many, 30).avgShotSec));
  // Absurd score/time entries are corrupt, not kept.
  assert.equal(parseScdet('lavfi.scd.time: 1\nlavfi.scd.score: 999').length, 0);
  assert.equal(parseScdet('lavfi.scd.time: 99999999\nlavfi.scd.score: 50').length, 0);
  const silence = Array.from({ length: 20000 },
    (_, i) => `silence_start: ${i}\nsilence_end: ${i}.5 | silence_duration: 0.5`).join('\n');
  assert.equal(parseSilencedetect(silence).length, MAX_ANALYSIS_SPANS);
  const black = Array.from({ length: 20000 },
    (_, i) => `black_start:${i} black_end:${i}.5 black_duration:0.5`).join('\n');
  assert.equal(parseBlackdetect(black).length, MAX_ANALYSIS_SPANS);
  assert.equal(parseBlackdetect('black_start:5 black_end:2 black_duration:1').length, 0);
  assert.deepEqual(parseScdet(null as never), []);
});
