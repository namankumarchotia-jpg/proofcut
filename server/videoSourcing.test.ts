import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';

// CI runners may lack ffmpeg/ffprobe; tests that shell out to them
// skip there instead of failing. With ffmpeg present nothing skips.
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const ffmpegSkip = !hasFfmpeg && 'ffmpeg/ffprobe not available';

import assert from 'node:assert/strict';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildYtDlpDownloadArgs,
  ensureYtDlp,
  isInstagramReelUrl,
  isYouTubeUrl,
  parseSha256Sums,
  releaseAssetName,
  searchYouTubeCandidates,
  trimClipToDuration,
  videoSourcingStatus,
  type SpawnImpl,
} from './videoSourcing';
import { sourceRealVisualsForScenes } from './stockMedia';
import type { AssetProvenance, CreatorWorkspace, ReelScene } from '../src/types/studio';

describe('URL validation', () => {
  it('accepts YouTube watch/shorts/youtu.be, rejects others', () => {
    assert.equal(isYouTubeUrl('https://www.youtube.com/watch?v=abc123'), true);
    assert.equal(isYouTubeUrl('https://youtu.be/abc123'), true);
    assert.equal(isYouTubeUrl('https://evil.example.com/watch?v=abc'), false);
    assert.equal(isYouTubeUrl('not a url'), false);
  });

  it('accepts Instagram reel/post URLs only', () => {
    assert.equal(isInstagramReelUrl('https://www.instagram.com/reel/Dg1iVCCz9rw/'), true);
    assert.equal(isInstagramReelUrl('https://www.instagram.com/p/ABC123/'), true);
    assert.equal(isInstagramReelUrl('https://www.instagram.com/someuser/'), false);
    assert.equal(isInstagramReelUrl('https://www.youtube.com/watch?v=abc'), false);
  });
});

describe('buildYtDlpDownloadArgs', () => {
  it('is an argument array with caps — a hostile URL is refused (batch83)', () => {
    // Batch 83 flip: the hostile URL used to ride through as one
    // argument; now only validated YouTube/Instagram URLs build
    // args at all, so it refuses before yt-dlp ever sees it.
    const hostile = 'https://www.youtube.com/watch?v=x"; rm -rf / #';
    assert.throws(
      () => buildYtDlpDownloadArgs({ url: hostile, outputTemplate: '/tmp/out.%(ext)s' }),
      /not a validated/);
    const args = buildYtDlpDownloadArgs({
      url: 'https://www.youtube.com/watch?v=abc123',
      outputTemplate: '/tmp/out.%(ext)s',
    });
    assert.equal(args[args.length - 1], 'https://www.youtube.com/watch?v=abc123');
    assert.equal(args[args.length - 2], '--');
    assert.ok(args.includes('--no-playlist'));
    assert.ok(args.includes('--max-filesize'));
    assert.ok(args.includes('25M'));
    const format = args[args.indexOf('-f') + 1];
    assert.match(format, /height<=720/); // 16 Dec cap: never 1080 merge
    assert.doesNotMatch(format, /1080/);
  });
});

describe('searchYouTubeCandidates', () => {
  it('says plainly when the API key is missing', async () => {
    const { candidates, note } = await searchYouTubeCandidates({ query: 'cats', apiKey: '' });
    assert.deepEqual(candidates, []);
    assert.match(note ?? '', /YOUTUBE_API_KEY is not set/);
  });

  it('parses Data API v3 results (mocked fetch, no live call)', async () => {
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          items: [
            { id: { videoId: 'vid1' }, snippet: { title: 'Clip One', channelTitle: 'Chan' } },
            { id: {}, snippet: { title: 'No id' } },
          ],
        }),
        { status: 200 }
      )) as unknown as typeof fetch;
    const { candidates } = await searchYouTubeCandidates({
      query: 'cats',
      apiKey: 'test-key',
      fetchImpl,
    });
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0].url, 'https://www.youtube.com/watch?v=vid1');
    assert.equal(candidates[0].channelTitle, 'Chan');
  });
});

describe('ensureYtDlp', () => {
  it('reports unavailable plainly when nothing probes and download is off', async () => {
    const spawnImpl: SpawnImpl = async () => ({ code: -1, stdout: '', stderr: 'not found' });
    const status = await ensureYtDlp({ spawnImpl, allowDownload: false, env: {} });
    assert.equal(status.available, false);
    assert.match(status.note, /yt-dlp not available/);
  });

  it('uses a system yt-dlp when it probes clean', async () => {
    const spawnImpl: SpawnImpl = async (cmd) =>
      cmd === 'yt-dlp'
        ? { code: 0, stdout: '2025.01.01\n', stderr: '' }
        : { code: -1, stdout: '', stderr: '' };
    const status = await ensureYtDlp({ spawnImpl, allowDownload: false, env: {} });
    assert.equal(status.available, true);
    assert.equal(status.source, 'system');
  });
});

describe('releaseAssetName / parseSha256Sums', () => {
  it('maps platform/arch to the official standalone asset, refuses the rest', () => {
    assert.equal(releaseAssetName('linux', 'x64'), 'yt-dlp_linux');
    assert.equal(releaseAssetName('linux', 'arm64'), 'yt-dlp_linux_aarch64');
    assert.equal(releaseAssetName('linux', 'arm'), null); // armv7l is .zip-only
    assert.equal(releaseAssetName('darwin', 'arm64'), 'yt-dlp_macos');
    assert.equal(releaseAssetName('darwin', 'x64'), 'yt-dlp_macos');
    assert.equal(releaseAssetName('win32', 'x64'), 'yt-dlp.exe');
    assert.equal(releaseAssetName('win32', 'arm64'), 'yt-dlp_arm64.exe');
    assert.equal(releaseAssetName('win32', 'ia32'), 'yt-dlp_x86.exe');
    assert.equal(releaseAssetName('freebsd', 'x64'), null);
  });

  it('matches the exact asset line only (no prefix/.zip traps)', () => {
    const linux = 'a'.repeat(64);
    const sums = [
      `${'b'.repeat(64)}  yt-dlp_linux_aarch64`,
      `${'c'.repeat(64)}  yt-dlp_linux.zip`,
      `${linux}  yt-dlp_linux`,
      `${'d'.repeat(64)} *yt-dlp.exe`,
    ].join('\r\n');
    assert.equal(parseSha256Sums(sums, 'yt-dlp_linux'), linux);
    assert.equal(parseSha256Sums(sums, 'yt-dlp.exe'), 'd'.repeat(64));
    assert.equal(parseSha256Sums(sums, 'yt-dlp_macos'), null);
    assert.equal(parseSha256Sums('not a sums file', 'yt-dlp_linux'), null);
    assert.equal(
      parseSha256Sums(
        `${'a'.repeat(64)}  yt-dlp_linux\n${'b'.repeat(64)}  yt-dlp_linux\n`,
        'yt-dlp_linux'
      ),
      null,
      'conflicting duplicate entries must refuse'
    );
  });
});

describe('ensureYtDlp checksum verification (mocked download)', () => {
  const binary = Buffer.alloc(1024 * 1024 + 123, 7);
  const binaryHash = crypto.createHash('sha256').update(binary).digest('hex');
  const sumsText = `${'0'.repeat(64)}  yt-dlp_linux_aarch64\n${binaryHash}  yt-dlp_linux\n`;
  const SUMS_URL =
    'https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS';
  const ASSET_URL =
    'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';

  function makeBinDir(): string {
    return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-ytdlp-')), 'bin');
  }

  // System/env probes fail; only the installed cached path probes clean.
  // Records every spawn so tests can prove unverified files never execute.
  function recordingSpawn(cached: string, calls: string[]): SpawnImpl {
    return async (cmd) => {
      calls.push(cmd);
      return cmd === cached
        ? { code: 0, stdout: '2026.12.06\n', stderr: '' }
        : { code: -1, stdout: '', stderr: 'not found' };
    };
  }

  function mockFetch(
    urls: string[],
    opts?: { sumsStatus?: number; sumsBody?: string; binaryBody?: Buffer }
  ): typeof fetch {
    return (async (url: string) => {
      urls.push(String(url));
      if (String(url) === SUMS_URL) {
        return new Response(opts?.sumsBody ?? sumsText, {
          status: opts?.sumsStatus ?? 200,
        });
      }
      if (String(url) === ASSET_URL) {
        return new Response(new Uint8Array(opts?.binaryBody ?? binary), { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    }) as unknown as typeof fetch;
  }

  const base = { allowDownload: true, env: {}, platform: 'linux' as const, arch: 'x64' };

  it('matching checksum: sums fetched first, binary installed atomically + sidecar, then probed', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const spawnCalls: string[] = [];
    const urls: string[] = [];
    const status = await ensureYtDlp({
      ...base,
      binDir,
      spawnImpl: recordingSpawn(cached, spawnCalls),
      fetchImpl: mockFetch(urls),
    });
    assert.equal(status.available, true);
    assert.equal(status.source, 'lazy-download');
    assert.match(status.note, /SHA-256 verified/);
    assert.deepEqual(urls, [SUMS_URL, ASSET_URL], 'sums before binary, official URLs only');
    assert.ok(fs.readFileSync(cached).equals(binary));
    const record = JSON.parse(fs.readFileSync(`${cached}.verified.json`, 'utf8'));
    assert.equal(record.asset, 'yt-dlp_linux');
    assert.equal(record.sha256, binaryHash);
    assert.deepEqual(
      fs.readdirSync(binDir).sort(),
      ['yt-dlp', 'yt-dlp.verified.json'],
      'no temp files left behind'
    );
    assert.equal(spawnCalls.filter((c) => c === cached).length, 1);
  });

  it('checksum mismatch: refuses, installs nothing, never executes the download', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const spawnCalls: string[] = [];
    const urls: string[] = [];
    const status = await ensureYtDlp({
      ...base,
      binDir,
      spawnImpl: recordingSpawn(cached, spawnCalls),
      fetchImpl: mockFetch(urls, { binaryBody: Buffer.alloc(1024 * 1024 + 9, 3) }),
    });
    assert.equal(status.available, false);
    assert.match(status.note, /SHA-256 checksum mismatch/);
    assert.equal(fs.existsSync(cached), false);
    assert.ok(!fs.existsSync(binDir) || fs.readdirSync(binDir).length === 0);
    assert.ok(!spawnCalls.includes(cached), 'unverified binary must never execute');
  });

  it('missing sums (HTTP error): refuses before fetching any binary bytes', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const spawnCalls: string[] = [];
    const urls: string[] = [];
    const status = await ensureYtDlp({
      ...base,
      binDir,
      spawnImpl: recordingSpawn(cached, spawnCalls),
      fetchImpl: mockFetch(urls, { sumsStatus: 404, sumsBody: 'not found' }),
    });
    assert.equal(status.available, false);
    assert.match(status.note, /SHA2-256SUMS \(HTTP 404\)/);
    assert.deepEqual(urls, [SUMS_URL], 'binary must not be fetched without sums');
    assert.equal(fs.existsSync(cached), false);
    assert.ok(!spawnCalls.includes(cached));
  });

  it('sums without this asset: refuses before fetching any binary bytes', async () => {
    const binDir = makeBinDir();
    const cached = path.join(binDir, 'yt-dlp');
    const urls: string[] = [];
    const status = await ensureYtDlp({
      ...base,
      binDir,
      spawnImpl: recordingSpawn(cached, []),
      fetchImpl: mockFetch(urls, {
        sumsBody: `${binaryHash}  yt-dlp_linux_aarch64\n`,
      }),
    });
    assert.equal(status.available, false);
    assert.match(status.note, /does not list a single SHA-256 for yt-dlp_linux/);
    assert.deepEqual(urls, [SUMS_URL]);
    assert.equal(fs.existsSync(cached), false);
  });

  it('already-present verified copy: used without network', async () => {
    const binDir = makeBinDir();
    fs.mkdirSync(binDir, { recursive: true });
    const cached = path.join(binDir, 'yt-dlp');
    fs.writeFileSync(cached, binary);
    fs.writeFileSync(
      `${cached}.verified.json`,
      JSON.stringify({ asset: 'yt-dlp_linux', sha256: binaryHash, verifiedAt: 'x', sumsUrl: SUMS_URL })
    );
    const status = await ensureYtDlp({
      ...base,
      allowDownload: false,
      binDir,
      spawnImpl: recordingSpawn(cached, []),
      fetchImpl: (async () => {
        throw new Error('network must not be used');
      }) as unknown as typeof fetch,
    });
    assert.equal(status.available, true);
    assert.equal(status.source, 'lazy-download');
    assert.match(status.note, /SHA-256 verified/);
  });

  it('already-present unverified copy (no sidecar): never probed, reports off without download', async () => {
    const binDir = makeBinDir();
    fs.mkdirSync(binDir, { recursive: true });
    const cached = path.join(binDir, 'yt-dlp');
    fs.writeFileSync(cached, 'planted-or-pre-verification binary');
    const spawnCalls: string[] = [];
    const status = await ensureYtDlp({
      ...base,
      allowDownload: false,
      binDir,
      spawnImpl: recordingSpawn(cached, spawnCalls),
    });
    assert.equal(status.available, false);
    assert.match(status.note, /yt-dlp not available/);
    assert.match(status.note, /not SHA-256-verified/);
    assert.ok(!spawnCalls.includes(cached), 'unverified copy must never execute');
  });

  it('already-present tampered copy (sidecar hash drift): never probed', async () => {
    const binDir = makeBinDir();
    fs.mkdirSync(binDir, { recursive: true });
    const cached = path.join(binDir, 'yt-dlp');
    fs.writeFileSync(cached, 'tampered bytes');
    fs.writeFileSync(
      `${cached}.verified.json`,
      JSON.stringify({ asset: 'yt-dlp_linux', sha256: binaryHash, verifiedAt: 'x', sumsUrl: SUMS_URL })
    );
    const spawnCalls: string[] = [];
    const status = await ensureYtDlp({
      ...base,
      allowDownload: false,
      binDir,
      spawnImpl: recordingSpawn(cached, spawnCalls),
    });
    assert.equal(status.available, false);
    assert.match(status.note, /not SHA-256-verified/);
    assert.ok(!spawnCalls.includes(cached));
  });

  it('already-present unverified copy is replaced by a verified download on first use', async () => {
    const binDir = makeBinDir();
    fs.mkdirSync(binDir, { recursive: true });
    const cached = path.join(binDir, 'yt-dlp');
    fs.writeFileSync(cached, 'old unverified copy');
    const probedContents: Buffer[] = [];
    const spawnImpl: SpawnImpl = async (cmd) => {
      if (cmd === cached) {
        probedContents.push(fs.readFileSync(cached));
        return { code: 0, stdout: '2026.12.06\n', stderr: '' };
      }
      return { code: -1, stdout: '', stderr: 'not found' };
    };
    const status = await ensureYtDlp({
      ...base,
      binDir,
      spawnImpl,
      fetchImpl: mockFetch([]),
    });
    assert.equal(status.available, true);
    assert.ok(fs.readFileSync(cached).equals(binary));
    assert.equal(probedContents.length, 1);
    assert.ok(
      probedContents[0].equals(binary),
      'the old unverified bytes must never be the ones executed'
    );
  });

  it('env-configured binary is operator-trusted and wins over an unverified cached copy', async () => {
    const binDir = makeBinDir();
    fs.mkdirSync(binDir, { recursive: true });
    const cached = path.join(binDir, 'yt-dlp');
    fs.writeFileSync(cached, 'unverified');
    const spawnCalls: string[] = [];
    const spawnImpl: SpawnImpl = async (cmd) => {
      spawnCalls.push(cmd);
      return cmd === '/opt/custom/yt-dlp'
        ? { code: 0, stdout: '2026.12.06\n', stderr: '' }
        : { code: -1, stdout: '', stderr: '' };
    };
    const status = await ensureYtDlp({
      ...base,
      binDir,
      env: { PROOFCUT_YTDLP_PATH: '/opt/custom/yt-dlp' },
      spawnImpl,
      fetchImpl: (async () => {
        throw new Error('network must not be used');
      }) as unknown as typeof fetch,
    });
    assert.equal(status.available, true);
    assert.equal(status.source, 'env');
    assert.ok(!spawnCalls.includes(cached));
  });

  it('unsupported platform: no download attempted, plain refusal', async () => {
    const binDir = makeBinDir();
    const status = await ensureYtDlp({
      ...base,
      platform: 'freebsd' as NodeJS.Platform,
      binDir,
      spawnImpl: async () => ({ code: -1, stdout: '', stderr: 'not found' }),
      fetchImpl: (async () => {
        throw new Error('network must not be used');
      }) as unknown as typeof fetch,
    });
    assert.equal(status.available, false);
    assert.match(status.note, /no standalone binary for freebsd\/x64/);
  });
});

describe('buildYtDlpDownloadArgs TLS trust selection', () => {
  const forbidden = '--no-check-' + 'certificates';
  const argsFor = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv) =>
    buildYtDlpDownloadArgs({
      url: 'https://www.youtube.com/watch?v=abc',
      outputTemplate: '/tmp/out.%(ext)s',
      platform,
      env,
    });

  it('Linux verifies against the system CA store', () => {
    const args = argsFor('linux', {});
    const idx = args.indexOf('--compat-options');
    assert.ok(idx >= 0 && args[idx + 1] === 'no-certifi');
    assert.ok(!args.includes(forbidden));
  });

  it('custom CA env (proxy CA) selects the system store on any platform', () => {
    for (const env of [{ SSL_CERT_FILE: '/etc/ssl/proxy-ca.pem' }, { SSL_CERT_DIR: '/etc/ssl/certs' }]) {
      const args = argsFor('win32', env);
      const idx = args.indexOf('--compat-options');
      assert.ok(idx >= 0 && args[idx + 1] === 'no-certifi');
      assert.ok(!args.includes(forbidden));
    }
  });

  it('otherwise keeps the bundled certifi list — verification still on', () => {
    for (const platform of ['darwin', 'win32'] as const) {
      const args = argsFor(platform, {});
      assert.ok(!args.includes('--compat-options'));
      assert.ok(!args.includes(forbidden));
    }
  });
});

describe('trimClipToDuration', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-trim-'));
  const input = path.join(tmp, 'in.mp4');
  fs.writeFileSync(input, Buffer.alloc(2048, 1));

  it('keeps the clip when it already matches pacing', async () => {
    const result = await trimClipToDuration({
      inputPath: input,
      outputPath: path.join(tmp, 'out.mp4'),
      durationSec: 3,
      probeImpl: async () => 3.2,
      spawnImpl: async () => ({ code: 0, stdout: '', stderr: '' }),
    });
    assert.equal(result.ok, true);
    assert.equal(result.path, input);
  });

  it('falls back to re-encode when stream copy lands materially off', async () => {
    const output = path.join(tmp, 'out2.mp4');
    let calls = 0;
    const spawnImpl: SpawnImpl = async () => {
      calls += 1;
      fs.writeFileSync(output, Buffer.alloc(2048, 2));
      return { code: 0, stdout: '', stderr: '' };
    };
    const probeImpl = async (file: string) => (file === input ? 30 : calls === 1 ? 9 : 3.1);
    const result = await trimClipToDuration({
      inputPath: input,
      outputPath: output,
      durationSec: 3,
      spawnImpl,
      probeImpl,
    });
    assert.equal(calls, 2);
    assert.equal(result.ok, true);
    assert.match(result.note, /re-encode/);
  });

  it('never throws: whole clip + note when ffmpeg fails', async () => {
    const result = await trimClipToDuration({
      inputPath: input,
      outputPath: path.join(tmp, 'out3.mp4'),
      durationSec: 3,
      probeImpl: async () => 30,
      spawnImpl: async () => ({ code: 1, stdout: '', stderr: 'boom' }),
    });
    assert.equal(result.ok, false);
    assert.equal(result.path, input);
    assert.match(result.note, /whole clip kept/);
  });
});

describe('videoSourcingStatus', () => {
  it('states plainly what is off and why', async () => {
    const spawnImpl: SpawnImpl = async () => ({ code: -1, stdout: '', stderr: '' });
    const status = await videoSourcingStatus({ spawnImpl, env: {} });
    assert.equal(status.youtube.apiKeyConfigured, false);
    assert.match(status.youtube.note, /YOUTUBE_API_KEY is not set/);
    assert.equal(status.instagram.mode, 'pasted_url_only');
    assert.match(status.instagram.note, /yt-dlp not available/);
  });
});

describe('YouTube rung ordering in sourceRealVisualsForScenes', () => {
  it('late rung still runs after stock ranking ends at zero overlap', { skip: ffmpegSkip }, async () => {
    const originalFetch = globalThis.fetch;
    // Stock providers return nothing (mocked — no live calls in tests).
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ hits: [], results: [] }), {
        status: 200,
      })) as unknown as typeof fetch;
    try {
      // The final verification pass re-checks the file on disk, so the mock
      // asset needs a real (tiny, ftyp-headed) file behind it.
      const mediaDir = path.resolve(
        process.cwd(),
        'data',
        'creators',
        'test-creator-rung',
        'media'
      );
      fs.mkdirSync(mediaDir, { recursive: true });
      // A real decodable clip: the verification pass ffprobes video files.
      const { execFileSync } = await import('child_process');
      execFileSync('ffmpeg', [
        '-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:d=1:r=10',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        path.join(mediaDir, 'youtube-scene1-vid1.mp4'),
      ], { stdio: 'ignore', timeout: 30_000 });
      const workspace = {
        id: 'test-creator-rung',
        materials: [],
      } as unknown as CreatorWorkspace;
      const scene = {
        sceneNumber: 1,
        durationSec: 3,
        visualDescription: 'a robot typing on a keyboard',
        onScreenCaption: 'robots',
        concreteNouns: ['robot', 'keyboard'],
      } as unknown as ReelScene;
      let rungCalls = 0;
      const youtubeAsset = {
        id: 'asset-yt-1',
        title: 'Robot clip',
        kind: 'stock_fallback',
        origin: 'third_party_reference',
        source: 'YouTube Video (https://www.youtube.com/watch?v=vid1)',
        creatorCredit: 'Chan',
        licence: 'licence unknown',
        commercialAllowed: false,
        addedAt: new Date().toISOString(),
        mediaUrl: '/api/creators/test-creator-rung/media/youtube-scene1-vid1.mp4',
        mediaKind: 'video',
        sourcePageUrl: 'https://www.youtube.com/watch?v=vid1',
        tags: ['youtube_video'],
      } as AssetProvenance;
      const result = await sourceRealVisualsForScenes({
        workspace,
        scenes: [scene],
        reelTitle: 'Robot habits',
        videoSourcing: true,
        youtubeRung: async () => {
          rungCalls += 1;
          workspace.materials.unshift(youtubeAsset);
          return { asset: youtubeAsset, note: 'Scene 1: YouTube clip sourced; licence unknown.' };
        },
      });
      assert.equal(rungCalls, 1, 'YouTube rung must run even when stock found nothing');
      assert.equal(result.scenes[0].visualSourceType, 'third_party_reference');
      assert.equal(result.scenes[0].fallbackRung, 'youtube');
      assert.deepEqual(result.textCardScenes, []);
      assert.ok(result.providersUsed.includes('YouTube Video'));
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', 'test-creator-rung'), {
        recursive: true,
        force: true,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('falls through to the text card when the YouTube rung cannot source', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ hits: [], results: [] }), {
        status: 200,
      })) as unknown as typeof fetch;
    try {
      const workspace = {
        id: 'test-creator-rung-2',
        materials: [],
      } as unknown as CreatorWorkspace;
      const scene = {
        sceneNumber: 1,
        durationSec: 3,
        visualDescription: 'a robot typing',
        onScreenCaption: 'robots',
        concreteNouns: ['robot'],
      } as unknown as ReelScene;
      const result = await sourceRealVisualsForScenes({
        workspace,
        scenes: [scene],
        reelTitle: 'Robot habits',
        videoSourcing: true,
        youtubeRung: async () => ({
          asset: null,
          note: 'Scene 1: yt-dlp not available — YouTube sourcing off.',
        }),
      });
      assert.equal(result.scenes[0].visualSourceType, 'text_card');
      assert.ok(
        result.visualFallbackNotes.some((n) => n.includes('yt-dlp not available')),
        'unavailability must be disclosed, not silent'
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
