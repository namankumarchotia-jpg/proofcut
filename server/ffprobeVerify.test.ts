// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  buildFfprobeArgs, parseFfprobeJson, sanitizeProbeSummary,
  verifyProbeJson, verifyStagedMediaWithFfprobe, type FfprobeRunner,
} from './ffprobeVerify';

const goodVideo = {
  format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '12.5', size: '1234567' },
  streams: [
    { index: 0, codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '30000/1001', nb_frames: '375', duration: '12.5', disposition: { attached_pic: 0 } },
    { index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2, sample_rate: '48000', duration: '12.4' },
  ],
};
const runnerReturning = (stdout: string, exitCode = 0): FfprobeRunner =>
  async () => ({ stdout, exitCode, stderr: exitCode ? 'Invalid data found' : '' });

describe('ffprobeVerify (batch30 dry, injected runner, zero quota)', () => {
  test('arg array, filename never shell-interpolated', () => {
    expect(buildFfprobeArgs('/tmp/a; rm -rf ~.mp4')).toEqual(
      ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', '/tmp/a; rm -rf ~.mp4']);
  });
  test('good video verifies with summary', async () => {
    const r = await verifyStagedMediaWithFfprobe({
      stagedPath: '/tmp/staged.mp4', filename: 'clip.mp4', declaredKind: 'video',
      sniffedFamily: 'mp4', expectAudio: true, runner: runnerReturning(JSON.stringify(goodVideo)),
    });
    expect(r.verdict).toBe('verified'); expect(r.verified).toBe(true);
    expect(r.summary?.hasMotionVideo).toBe(true); expect(r.summary?.hasAudio).toBe(true);
    expect(r.summary?.streams[0].fps).toBeCloseTo(29.97, 2);
    expect(r.autoPublish).toBe(false);
  });
  test('missing ffprobe = named unmeasured, never pass', async () => {
    const enoent: FfprobeRunner = async () => { const e = new Error('spawn ffprobe ENOENT') as Error & { code: string }; e.code = 'ENOENT'; throw e; };
    const r = await verifyStagedMediaWithFfprobe({ stagedPath: '/tmp/x.mp4', declaredKind: 'video', runner: enoent });
    expect(r.verdict).toBe('unmeasured'); expect(r.verified).toBe(false);
    expect(r.warnings.join(' ')).toContain('missing ffprobe');
  });
  test('timeout and option-like path read unmeasured', async () => {
    const hang: FfprobeRunner = () => new Promise(() => {});
    const r = await verifyStagedMediaWithFfprobe({ stagedPath: '/tmp/x.mp4', declaredKind: 'video', runner: hang, timeoutMs: 20 });
    expect(r.verdict).toBe('unmeasured'); expect(r.warnings.join(' ')).toContain('timed out');
    const r2 = await verifyStagedMediaWithFfprobe({ stagedPath: '-i', declaredKind: 'video', runner: runnerReturning('{}') });
    expect(r2.verdict).toBe('unmeasured');
  });
  test('non-zero exit blocks; oversized output blocks; garbage JSON unmeasured', async () => {
    const bad = await verifyStagedMediaWithFfprobe({ stagedPath: '/tmp/x.mp4', declaredKind: 'video', runner: runnerReturning('', 1) });
    expect(bad.verdict).toBe('blocked');
    const big = await verifyStagedMediaWithFfprobe({ stagedPath: '/tmp/x.mp4', declaredKind: 'video', runner: runnerReturning('x'.repeat(5000)), maxOutputBytes: 100 });
    expect(big.verdict).toBe('blocked');
    const garb = await verifyStagedMediaWithFfprobe({ stagedPath: '/tmp/x.mp4', declaredKind: 'video', runner: runnerReturning('not json') });
    expect(garb.verdict).toBe('unmeasured'); expect(garb.verified).toBe(false);
    expect(() => parseFfprobeJson('x'.repeat(10), 5)).toThrow('cap');
  });
  test('attached-pic-only / audio-only passed off as video blocks', () => {
    const cover = { format: { format_name: 'mp3', duration: '30', size: '999' }, streams: [
      { codec_type: 'audio', codec_name: 'mp3', channels: 2, sample_rate: '44100' },
      { codec_type: 'video', codec_name: 'mjpeg', width: 500, height: 500, disposition: { attached_pic: 1 } }] };
    const r = verifyProbeJson(cover, { declaredKind: 'video', filename: 'song.mp4', sniffedFamily: 'mp3' });
    expect(r.verdict).toBe('blocked'); expect(r.blocks.join(' ')).toContain('no motion video');
  });
  test('container/sniff/extension mismatch, corrupt shapes, codec and bounds block', () => {
    expect(verifyProbeJson(goodVideo, { declaredKind: 'video', filename: 'clip.webm', sniffedFamily: 'webm' }).verdict).toBe('blocked');
    expect(verifyProbeJson({}, { declaredKind: 'video' }).verdict).toBe('blocked');
    expect(verifyProbeJson({ format: { format_name: 'mp4', duration: 'NaN' }, streams: goodVideo.streams }, { declaredKind: 'video' }).verdict).toBe('blocked');
    const weird = structuredClone(goodVideo); (weird.streams[0] as any).codec_name = 'unknown_codec'; (weird.streams[0] as any).width = 99999;
    const r = verifyProbeJson(weird, { declaredKind: 'video' });
    expect(r.verdict).toBe('blocked'); expect(r.blocks.length).toBeGreaterThanOrEqual(2);
    const still = structuredClone(goodVideo); (still.streams[0] as any).nb_frames = '1';
    expect(verifyProbeJson(still, { declaredKind: 'video' }).blocks.join(' ')).toContain('still image');
    const truncated = structuredClone(goodVideo); (truncated.streams[0] as any).duration = '99';
    expect(verifyProbeJson(truncated, { declaredKind: 'video' }).verdict).toBe('blocked');
  });
  test('audio presence: expected-but-absent blocks, unspecified warns', () => {
    const silent = { format: goodVideo.format, streams: [goodVideo.streams[0]] };
    expect(verifyProbeJson(silent, { declaredKind: 'video', expectAudio: true }).verdict).toBe('blocked');
    const r = verifyProbeJson(silent, { declaredKind: 'video' });
    expect(r.verdict).toBe('verified'); expect(r.warnings.join(' ')).toContain('silent source');
  });
  test('persisted summary sanitize: round-trip ok, tamper -> null unmeasured', () => {
    const r = verifyProbeJson(goodVideo, { declaredKind: 'video', nowISO: '2026-12-14T00:00:00.000Z' });
    expect(sanitizeProbeSummary(JSON.parse(JSON.stringify(r.summary)))?.container).toBe('mov');
    expect(sanitizeProbeSummary({ ...r.summary, version: 'other' })).toBeNull();
    expect(sanitizeProbeSummary({ ...r.summary, streams: [] })).toBeNull();
    expect(sanitizeProbeSummary(null)).toBeNull();
  });
});
