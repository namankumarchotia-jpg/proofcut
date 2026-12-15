import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { encoderArgs, parseFfmpegEncoders, selectEncoder } from './encoder';
import { ALLOWLIST_MAX_ENTRIES, DesktopPathAllowlist, validateSegment } from './allowlist';
import { formatFileSize, getDesktopBridge, isDesktopBridge } from '../src/lib/desktopBridge';

const ENCODERS_OUTPUT = `
Encoders:
 V..... = Video
 ------
 V....D libx264              libx264 H.264 / AVC
 V....D h264_nvenc           NVIDIA NVENC H.264 encoder
 V..... h264_qsv             H.264 (Intel Quick Sync)
 A..... aac                  AAC (Advanced Audio Coding)
`;

describe('desktop encoder selection', () => {
  it('parses ffmpeg -encoders output', () => {
    const names = parseFfmpegEncoders(ENCODERS_OUTPUT);
    assert.ok(names.has('libx264'));
    assert.ok(names.has('h264_nvenc'));
    // Batch 88: audio-flag lines are not video encoders.
    assert.ok(!names.has('aac'));
  });

  it('prefers NVENC on Windows/Linux, VideoToolbox on macOS', () => {
    const all = new Set(['libx264', 'h264_nvenc', 'h264_qsv', 'h264_videotoolbox']);
    assert.equal(selectEncoder('win32', all).selected, 'h264_nvenc');
    assert.equal(selectEncoder('linux', all).selected, 'h264_nvenc');
    assert.equal(selectEncoder('darwin', all).selected, 'h264_videotoolbox');
    assert.equal(selectEncoder('win32', all).hardware, true);
  });

  it('falls back to libx264 when no hardware encoder is listed', () => {
    const s = selectEncoder('win32', new Set(['libx264']));
    assert.equal(s.selected, 'libx264');
    assert.equal(s.hardware, false);
    // Batch 88: honest empty state, no claimed libx264.
    assert.equal(selectEncoder('linux', new Set()).selected, null);
  });

  it('gives each encoder valid ffmpeg args', () => {
    for (const e of ['h264_nvenc', 'h264_qsv', 'h264_videotoolbox', 'h264_mf', 'libx264'] as const) {
      const args = encoderArgs(e);
      assert.equal(args[0], '-c:v');
      assert.equal(args[1], e);
      assert.ok(args.includes('yuv420p'));
    }
  });
});

describe('desktop path allowlist', () => {
  it('only allows dialog-chosen paths', () => {
    const list = new DesktopPathAllowlist();
    assert.equal(list.has('/home/user/video.mp4'), false);
    list.add('/home/user/video.mp4');
    assert.equal(list.has('/home/user/video.mp4'), true);
    assert.equal(list.has('/home/user/../user/video.mp4'), true); // normalised
    assert.equal(list.has('/etc/passwd'), false);
    assert.throws(() => list.assertAllowed('/etc/passwd'), /file picker/);
  });

  it('expires entries', () => {
    // Batch 87: clocks must be sane (2020..now+skew); fake epoch
    // clocks like 0/500 are refused, so anchor at real now.
    const base = Date.now();
    const list = new DesktopPathAllowlist(1000);
    list.add('/tmp/a.mp4', base);
    assert.equal(list.has('/tmp/a.mp4', base + 500), true);
    assert.equal(list.has('/tmp/a.mp4', base + 2000), false);
  });

  it('validates segments against duration', () => {
    assert.equal(validateSegment({ startSec: 5, endSec: 20 }, 60).ok, true);
    assert.equal(validateSegment({ startSec: 20, endSec: 5 }, 60).ok, false);
    assert.equal(validateSegment({ startSec: 0, endSec: 90 }, 60).ok, false);
    // Batch 87: a finite probed duration is required — null used
    // to skip the bound entirely (startSec 1e12 passed).
    assert.equal(validateSegment({ startSec: 0, endSec: 30 }, null).ok, false);
    assert.equal(validateSegment({ startSec: 0, endSec: 601 }, null).ok, false);
    assert.equal(validateSegment({ startSec: 0, endSec: 601 }, 3600).ok, false);
    assert.equal(validateSegment({ startSec: Number.NaN, endSec: 30 }, 60).ok, false);
  });

  it('rejects relative paths and caps its size', () => {
    const list = new DesktopPathAllowlist();
    list.add('/home/user/video.mp4');
    assert.equal(list.has('video.mp4'), false);
    assert.equal(list.has('../user/video.mp4'), false);
    assert.throws(() => list.add('relative.mp4'), /not usable/);
    for (let i = 0; i < ALLOWLIST_MAX_ENTRIES + 10; i++) list.add(`/tmp/v${i}.mp4`);
    assert.equal(list.size, ALLOWLIST_MAX_ENTRIES);
    assert.equal(list.has('/home/user/video.mp4'), false); // evicted oldest
  });

  it('normalises Windows paths case-insensitively', () => {
    const list = new DesktopPathAllowlist(60_000, 'win32');
    list.add('C:\\Users\\Shiv\\Video.MP4');
    assert.equal(list.has('c:\\users\\shiv\\video.mp4'), true);
    assert.equal(list.has('C:\\Users\\Shiv\\other.mp4'), false);
    assert.equal(list.has('Users\\Shiv\\Video.MP4'), false);
  });

  it('offers Media Foundation on Windows (ARM64 GPU path), never elsewhere', () => {
    const withMf = new Set(['libx264', 'h264_mf']);
    const win = selectEncoder('win32', withMf);
    assert.equal(win.selected, 'h264_mf');
    assert.equal(win.hardware, true);
    assert.match(win.label, /Media Foundation/);
    // NVENC/QSV still win on Windows when present.
    assert.equal(
      selectEncoder('win32', new Set(['h264_mf', 'h264_qsv', 'libx264'])).selected,
      'h264_qsv',
    );
    assert.equal(selectEncoder('linux', withMf).selected, 'libx264');
    assert.equal(selectEncoder('darwin', withMf).selected, 'libx264');
    const args = encoderArgs('h264_mf');
    assert.deepEqual(args.slice(0, 2), ['-c:v', 'h264_mf']);
    assert.ok(args.includes('12M'));
  });

  it('reports no encoder honestly instead of faking libx264', () => {
    const s = selectEncoder('win32', new Set());
    assert.deepEqual(s.available, []);
    assert.equal(s.selected, null);
    assert.equal(s.hardware, false);
    assert.match(s.label, /No H\.264 encoder/);
  });
});

describe('desktop bridge shape', () => {
  const bridge = {
    openVideoFile: async () => null,
    probeLocalFile: async () => ({}),
    extractSegment: async () => ({}),
    revealInFolder: async () => undefined,
    encoderStatus: async () => ({}),
    appInfo: async () => ({}),
    updateStatus: async () => ({}),
    checkForUpdates: async () => ({}),
    installUpdate: async () => false,
    onUpdateState: () => () => undefined,
  };

  it('accepts a complete bridge, rejects partial/web', () => {
    assert.equal(isDesktopBridge(bridge), true);
    assert.equal(isDesktopBridge({ openVideoFile: bridge.openVideoFile }), false);
    assert.equal(isDesktopBridge(undefined), false);
    assert.equal(getDesktopBridge(undefined), null);
    assert.equal(getDesktopBridge({}), null);
    const snapshot = getDesktopBridge({ proofcutDesktop: bridge });
    assert.ok(snapshot);
    assert.notEqual(snapshot, bridge);
    assert.equal(Object.isFrozen(snapshot), true);
    assert.equal(snapshot.openVideoFile, bridge.openVideoFile);
  });

  it('formats multi-GB sizes plainly', () => {
    assert.equal(formatFileSize(3 * 1024 ** 3), '3.00 GB');
    assert.equal(formatFileSize(12 * 1024 ** 2), '12.0 MB');
  });
});
