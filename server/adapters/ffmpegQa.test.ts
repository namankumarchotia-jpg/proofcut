import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildBlackDetectArgs,
  buildContactSheetArgs,
  buildExportArgs,
  buildFfprobeArgs,
  buildFreezeDetectArgs,
  buildLoudnormApplyFilter,
  buildLoudnormMeasureArgs,
  buildSilenceDetectArgs,
  evaluateExportQa,
  getFfmpegQaStatus,
  parseBlackDetect,
  parseFfprobeJson,
  parseFreezeDetect,
  parseLoudnormJson,
  parseSilenceDetect,
} from './ffmpegQa';
import { isAdapterEnabled } from './adapterFlags';
import { formatCsvRow, parseCsv } from './csv';

const MEASURED = {
  inputI: -20.5,
  inputTp: -3.2,
  inputLra: 7.1,
  inputThresh: -31.4,
  targetOffset: 6.5,
};

function binaryAvailable(binary: string): boolean {
  try {
    execFileSync(binary, ['-version'], { stdio: 'ignore', timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}
const hasFfmpegTools = binaryAvailable('ffmpeg') && binaryAvailable('ffprobe');
// CI lesson: ffmpeg-dependent tests skip cleanly, never fail, when absent.
const integrationIt = hasFfmpegTools ? it : it.skip;

describe('adapterFlags + csv helpers', () => {
  it('flags are off by default and only explicit truthy values enable', () => {
    assert.equal(isAdapterEnabled('ffmpegQa', {}), false);
    assert.equal(isAdapterEnabled('ffmpegQa', { PROOFCUT_ADAPTER_FFMPEG_QA: '0' }), false);
    assert.equal(isAdapterEnabled('ffmpegQa', { PROOFCUT_ADAPTER_FFMPEG_QA: 'yes-please' }), false);
    assert.equal(isAdapterEnabled('ffmpegQa', { PROOFCUT_ADAPTER_FFMPEG_QA: '1' }), true);
    assert.equal(isAdapterEnabled('ffmpegQa', { PROOFCUT_ADAPTER_FFMPEG_QA: ' TRUE ' }), true);
  });

  it('csv round-trips quoted commas, quotes and newlines', () => {
    const row = formatCsvRow(['a,b', 'say "hi"', 'line1\nline2', 42, null]);
    assert.deepEqual(parseCsv(`${row}\r\nplain,row`), [
      ['a,b', 'say "hi"', 'line1\nline2', '42', ''],
      ['plain', 'row'],
    ]);
  });
});

describe('ffmpegQa command builders (no ffmpeg needed)', () => {
  it('export preset is 1080x1920 H.264 CFR 30 AAC 48kHz faststart', () => {
    const args = buildExportArgs({ inputPath: 'in.mp4', outputPath: 'out.mp4' });
    const joined = args.join(' ');
    assert.match(joined, /scale=1080:1920/);
    assert.match(joined, /pad=1080:1920/);
    assert.match(joined, /fps=30/);
    assert.ok(args.includes('libx264'));
    assert.deepEqual(args.slice(args.indexOf('-fps_mode'), args.indexOf('-fps_mode') + 2),
      ['-fps_mode', 'cfr']);
    assert.deepEqual(args.slice(args.indexOf('-c:a'), args.indexOf('-c:a') + 2), ['-c:a', 'aac']);
    assert.deepEqual(args.slice(args.indexOf('-ar'), args.indexOf('-ar') + 2), ['-ar', '48000']);
    assert.ok(args.includes('+faststart'));
    assert.equal(args[args.length - 1], 'out.mp4');
    assert.ok(!args.includes('-af'), 'no loudnorm filter without measured values');
  });

  it('two-pass loudnorm: measure args, apply filter, export wiring', () => {
    const measure = buildLoudnormMeasureArgs('in.mp4').join(' ');
    assert.match(measure, /loudnorm=I=-14:TP=-1\.5:LRA=11:print_format=json/);
    const filter = buildLoudnormApplyFilter(MEASURED);
    assert.match(filter, /^loudnorm=I=-14:TP=-1\.5:LRA=11:measured_I=-20\.5/);
    assert.match(filter, /measured_thresh=-31\.4:offset=6\.5:linear=true$/);
    const args = buildExportArgs({
      inputPath: 'in.mp4', outputPath: 'out.mp4', loudnormMeasured: MEASURED,
    });
    assert.equal(args[args.indexOf('-af') + 1], filter);
  });

  it('rejects option-shaped paths and corrupt loudnorm numbers', () => {
    assert.throws(() => buildExportArgs({ inputPath: '-i', outputPath: 'out.mp4' }), /inputPath/);
    assert.throws(() => buildFfprobeArgs(''), /inputPath/);
    assert.throws(
      () => buildLoudnormApplyFilter({ ...MEASURED, inputI: Number.NaN }),
      RangeError,
    );
  });

  it('detector and contact-sheet builders carry their filters', () => {
    assert.match(buildBlackDetectArgs('in.mp4').join(' '), /blackdetect=d=0\.5/);
    assert.match(buildFreezeDetectArgs('in.mp4').join(' '), /freezedetect=n=-60dB:d=2/);
    assert.match(buildSilenceDetectArgs('in.mp4').join(' '), /silencedetect=noise=-50dB:d=0\.5/);
    const sheet = buildContactSheetArgs({ inputPath: 'in.mp4', outputPath: 'sheet.jpg' });
    assert.match(sheet.join(' '), /fps=1\/5,scale=270:-1,tile=4x4/);
    assert.equal(sheet[sheet.length - 1], 'sheet.jpg');
  });
});

describe('ffmpegQa parsers', () => {
  it('parses loudnorm JSON from stderr and returns null on garbage', () => {
    const stderr = [
      '[Parsed_loudnorm_0 @ 0x0] ',
      JSON.stringify({
        input_i: '-20.50', input_tp: '-3.20', input_lra: '7.10',
        input_thresh: '-31.40', output_i: '-14.02', target_offset: '6.50',
      }, null, 2),
    ].join('\n');
    assert.deepEqual(parseLoudnormJson(stderr), MEASURED);
    assert.equal(parseLoudnormJson('no json here'), null);
    assert.equal(parseLoudnormJson('{"input_i":"-inf"}'), null);
  });

  it('parses ffprobe JSON and the QA gate passes a conforming export', () => {
    const probe = parseFfprobeJson(JSON.stringify({
      streams: [
        { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '30/1' },
        { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 },
      ],
      format: { duration: '31.5', format_name: 'mov,mp4' },
    }));
    assert.deepEqual(probe?.video, { codec: 'h264', width: 1080, height: 1920, fps: 30 });
    assert.deepEqual(probe?.audio, { codec: 'aac', sampleRateHz: 48000, channels: 2 });
    const gate = evaluateExportQa(probe);
    assert.equal(gate.pass, true);
    assert.ok(gate.checks.every((check) => check.pass));
  });

  it('QA gate fails by name on wrong size/fps and on missing probe', () => {
    const probe = parseFfprobeJson({
      streams: [
        { codec_type: 'video', codec_name: 'vp9', width: 720, height: 1280, avg_frame_rate: '24/1' },
      ],
      format: { duration: '10' },
    });
    const gate = evaluateExportQa(probe);
    assert.equal(gate.pass, false);
    const failed = gate.checks.filter((check) => !check.pass).map((check) => check.name);
    assert.deepEqual(failed, ['dimensions', 'video-codec', 'frame-rate', 'audio-stream']);
    assert.equal(evaluateExportQa(null).pass, false);
    assert.equal(parseFfprobeJson('not json'), null);
  });

  it('parses black, freeze and silence detector output', () => {
    assert.deepEqual(
      parseBlackDetect('[blackdetect @ 0x0] black_start:1.5 black_end:3.0 black_duration:1.5'),
      [{ startSec: 1.5, endSec: 3, durationSec: 1.5 }],
    );
    assert.deepEqual(
      parseFreezeDetect([
        '[freezedetect @ 0x0] lavfi.freezedetect.freeze_start: 4.0',
        '[freezedetect @ 0x0] lavfi.freezedetect.freeze_duration: 2.5',
        '[freezedetect @ 0x0] lavfi.freezedetect.freeze_end: 6.5',
      ].join('\n')),
      [{ startSec: 4, endSec: 6.5, durationSec: 2.5 }],
    );
    assert.deepEqual(
      parseSilenceDetect([
        '[silencedetect @ 0x0] silence_start: 2.25',
        '[silencedetect @ 0x0] silence_end: 4.0 | silence_duration: 1.75',
      ].join('\n')),
      [{ startSec: 2.25, endSec: 4, durationSec: 1.75 }],
    );
    assert.deepEqual(parseBlackDetect('clean output'), []);
  });

  it('closes freeze/silence running to EOF at the probed duration', () => {
    // Real ffmpeg behaviour (verified 31 Dec 2026): freeze to EOF has
    // no freeze_end line; without a duration it stays unreported
    // rather than guessed, with one it is closed exactly.
    const freezeEof = [
      '[freezedetect @ 0x0] lavfi.freezedetect.freeze_start: 4.0',
      '[freezedetect @ 0x0] lavfi.freezedetect.freeze_duration: 3.0',
    ].join('\n');
    assert.deepEqual(parseFreezeDetect(freezeEof), []);
    assert.deepEqual(parseFreezeDetect(freezeEof, 7),
      [{ startSec: 4, endSec: 7, durationSec: 3 }]);
    const silenceEof = '[silencedetect @ 0x0] silence_start: 5.0';
    assert.deepEqual(parseSilenceDetect(silenceEof), []);
    assert.deepEqual(parseSilenceDetect(silenceEof, 7),
      [{ startSec: 5, endSec: 7, durationSec: 2 }]);
  });

  it('status is disabled without probing, missing by name, available when probed', () => {
    let probed = false;
    const off = getFfmpegQaStatus({}, () => { probed = true; return 'ffmpeg version x'; });
    assert.equal(off.status, 'disabled');
    assert.equal(probed, false);
    const missing = getFfmpegQaStatus({ PROOFCUT_ADAPTER_FFMPEG_QA: '1' }, () => {
      throw new Error('ENOENT');
    });
    assert.equal(missing.status, 'missing');
    assert.match(missing.detail, /ffmpeg and ffprobe not found/);
    const ok = getFfmpegQaStatus(
      { PROOFCUT_ADAPTER_FFMPEG_QA: '1' },
      (binary) => `${binary} version 7.0`,
    );
    assert.equal(ok.status, 'available');
  });
});

describe('ffmpegQa integration (skips when ffmpeg absent)', () => {
  integrationIt('exports a synthetic clip and the QA gate passes it', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-ffmpeg-qa-'));
    try {
      const input = path.join(dir, 'input.mp4');
      const output = path.join(dir, 'output.mp4');
      execFileSync('ffmpeg', [
        '-hide_banner', '-y',
        '-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=24:duration=1',
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=1',
        '-shortest', input,
      ], { stdio: 'ignore', timeout: 60_000 });
      execFileSync('ffmpeg', buildExportArgs({ inputPath: input, outputPath: output }),
        { stdio: 'ignore', timeout: 60_000 });
      const probeText = execFileSync('ffprobe', buildFfprobeArgs(output), {
        encoding: 'utf8', timeout: 30_000,
      });
      const gate = evaluateExportQa(parseFfprobeJson(probeText));
      assert.equal(gate.pass, true, JSON.stringify(gate.checks, null, 2));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
