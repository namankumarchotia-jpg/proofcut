import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScdet, parseSilencedetect, parseBlackdetect, parseLoudnormJson, assertAllowedFilter, analysisArgs, summarizeAnalysis, loudnormApplyFilter } from './ffmpegAnalysis';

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
