import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  ensureYtDlpBinary,
  parseSha256Sums,
  resolveYtDlpAssetForHost,
} from './ytDlpManager';

describe('ytDlpManager', () => {
  it('resolves official release asset names by platform/arch and rejects unsupported hosts', () => {
    assert.deepEqual(resolveYtDlpAssetForHost('linux', 'x64'), { ok: true, assetName: 'yt-dlp_linux' });
    assert.deepEqual(resolveYtDlpAssetForHost('linux', 'arm64'), { ok: true, assetName: 'yt-dlp_linux_aarch64' });
    assert.deepEqual(resolveYtDlpAssetForHost('darwin', 'arm64'), { ok: true, assetName: 'yt-dlp_macos' });
    assert.deepEqual(resolveYtDlpAssetForHost('win32', 'x64'), { ok: true, assetName: 'yt-dlp.exe' });
    const bad = resolveYtDlpAssetForHost('freebsd' as NodeJS.Platform, 'x64');
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.match(bad.reason, /Unsupported platform/);
  });

  it('parses SHA2-256SUMS entries cleanly', () => {
    const hash = 'a'.repeat(64);
    const sums = [
      `${'b'.repeat(64)}  yt-dlp`,
      `${hash} *./yt-dlp_linux`,
    ].join('\n');
    assert.equal(parseSha256Sums(sums, 'yt-dlp_linux'), hash);
    assert.equal(parseSha256Sums(sums, 'yt-dlp_macos'), null);
  });

  it('rejects SHA-256 mismatch, deletes any file, and never executes unverified binary', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-mismatch-'));
    let execCalled = false;
    try {
      const payload = Buffer.from('#!/bin/sh\necho bad\n');
      const expectedOtherHash = 'c'.repeat(64);
      const fakeFetch = (async (input: unknown) => {
        const url = String(input);
        if (url.endsWith('/SHA2-256SUMS')) {
          return new Response(`${expectedOtherHash}  yt-dlp_linux\n`, { status: 200 });
        }
        return new Response(payload, { status: 200 });
      }) as typeof fetch;

      const state = await ensureYtDlpBinary({
        binDir: dir,
        platform: 'linux',
        arch: 'x64',
        fetchImpl: fakeFetch,
        execProbe: () => {
          execCalled = true;
          return '2026.12.01';
        },
      });
      assert.equal(state.status, 'unavailable');
      assert.match(state.error ?? '', /SHA-256 checksum mismatch/);
      assert.equal(execCalled, false);
      assert.deepEqual(fs.readdirSync(dir), []);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('downloads, verifies SHA-256, chmod +x, and records probed --version', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-ok-'));
    try {
      const payload = Buffer.from('#!/bin/sh\necho 2026.12.14\n');
      const sha = crypto.createHash('sha256').update(payload).digest('hex');
      const fakeFetch = (async (input: unknown) => {
        const url = String(input);
        if (url.endsWith('/SHA2-256SUMS')) {
          return new Response(`${sha}  yt-dlp_linux\n`, { status: 200 });
        }
        return new Response(payload, { status: 200 });
      }) as typeof fetch;

      const state = await ensureYtDlpBinary({
        binDir: dir,
        platform: 'linux',
        arch: 'x64',
        fetchImpl: fakeFetch,
        execProbe: (bin) => {
          const stat = fs.statSync(bin);
          assert.ok((stat.mode & 0o111) !== 0, 'binary should be executable');
          return '2026.12.14';
        },
      });
      assert.equal(state.status, 'available');
      assert.equal(state.version, '2026.12.14');
      assert.equal(state.sha256, sha);
      assert.equal(state.binaryPath, path.join(dir, 'yt-dlp_linux'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('surfaces exact execution error when sandbox blocks binary execution', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-noexec-'));
    try {
      const payload = Buffer.from('binary-bytes');
      const sha = crypto.createHash('sha256').update(payload).digest('hex');
      const fakeFetch = (async (input: unknown) => {
        const url = String(input);
        if (url.endsWith('/SHA2-256SUMS')) {
          return new Response(`${sha}  yt-dlp_linux\n`, { status: 200 });
        }
        return new Response(payload, { status: 200 });
      }) as typeof fetch;

      const state = await ensureYtDlpBinary({
        binDir: dir,
        platform: 'linux',
        arch: 'x64',
        fetchImpl: fakeFetch,
        execProbe: () => {
          const err = new Error('spawn EACCES (noexec mount)') as Error & { code: string };
          err.code = 'EACCES';
          throw err;
        },
      });
      assert.equal(state.status, 'unavailable');
      assert.match(state.error ?? '', /EACCES/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
