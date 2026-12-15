// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  probeApprovalSurface,
  probeGateForVerification,
  probeStagedUpload,
  readProbeSidecar,
  recomputeProbeGate,
  sanitizeProbeSidecar,
} from './batch31ProbeWiring';
import type { FfprobeRunner } from './ffprobeVerify';
import { downloadAndCacheStockAsset } from './stockMedia';

const goodVideo = {
  format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '12.5', size: '1234567' },
  streams: [
    { index: 0, codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, avg_frame_rate: '30/1', nb_frames: '375', duration: '12.5', disposition: { attached_pic: 0 } },
    { index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2, sample_rate: '48000', duration: '12.4' },
  ],
};
const runnerReturning = (stdout: string, exitCode = 0): FfprobeRunner =>
  async () => ({ stdout, exitCode, stderr: exitCode ? 'Invalid data' : '' });
const enoentRunner: FfprobeRunner = async () => {
  const e = new Error('spawn ffprobe ENOENT') as Error & { code: string };
  e.code = 'ENOENT'; throw e;
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'batch31-probe-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('batch31 probe wiring (injected runner, zero quota)', () => {
  test('verified intake writes sidecar; resolve recompute passes and binds size/digest', async () => {
    const staged = path.join(tmp, 'staged-1-src.mp4');
    fs.writeFileSync(staged, Buffer.alloc(1024, 7));
    const gate = await probeStagedUpload({
      dir: tmp, uploadId: 'staged-1', stagedPath: staged, filename: 'clip.mp4',
      declaredKind: 'video', sniffedFamily: 'mp4', sizeBytes: 1024,
      wholeFileSha256: 'a'.repeat(64), mode: 'agency',
      runner: runnerReturning(JSON.stringify(goodVideo)),
    });
    expect(gate.allowed).toBe(true); expect(gate.status).toBe(200);
    expect(gate.verdict).toBe('verified'); expect(gate.sidecarWritten).toBe(true);
    const sidecar = readProbeSidecar(tmp, 'staged-1');
    expect(sidecar?.summary?.hasMotionVideo).toBe(true);
    const ok = recomputeProbeGate(sidecar, {
      declaredKind: 'video', mode: 'agency', sizeBytes: 1024, wholeFileSha256: 'a'.repeat(64),
    });
    expect(ok.allowed).toBe(true); expect(ok.verdict).toBe('verified');
    // Bytes changed since probing -> stale = unmeasured, agency blocks.
    const stale = recomputeProbeGate(sidecar, { declaredKind: 'video', mode: 'agency', sizeBytes: 2048 });
    expect(stale.allowed).toBe(false); expect(stale.status).toBe(409); expect(stale.verdict).toBe('unmeasured');
    const stalePersonal = recomputeProbeGate(sidecar, { declaredKind: 'video', mode: 'personal', sizeBytes: 2048 });
    expect(stalePersonal.allowed).toBe(true); expect(stalePersonal.warnings.join(' ')).toContain('agency would block');
    // Kind changed after probing blocks both modes.
    const kindSwap = recomputeProbeGate(sidecar, { declaredKind: 'audio', mode: 'personal' });
    expect(kindSwap.allowed).toBe(false); expect(kindSwap.verdict).toBe('blocked');
  });

  test('blocked probe = 409 both modes, no sidecar written', async () => {
    const staged = path.join(tmp, 'staged-2-src.mp4');
    fs.writeFileSync(staged, Buffer.alloc(512, 1));
    for (const mode of ['agency', 'personal'] as const) {
      const gate = await probeStagedUpload({
        dir: tmp, uploadId: 'staged-2', stagedPath: staged, filename: 'clip.mp4',
        declaredKind: 'video', sniffedFamily: 'mp4', sizeBytes: 512, mode,
        runner: runnerReturning('', 1),
      });
      expect(gate.allowed).toBe(false); expect(gate.status).toBe(409); expect(gate.verdict).toBe('blocked');
      expect(gate.sidecarWritten).toBe(false);
    }
    expect(readProbeSidecar(tmp, 'staged-2')).toBeNull();
  });

  test('unmeasured (missing ffprobe): agency 409, personal warns; sidecar records reason', async () => {
    const staged = path.join(tmp, 'staged-3-src.mp4');
    fs.writeFileSync(staged, Buffer.alloc(512, 2));
    const agency = await probeStagedUpload({
      dir: tmp, uploadId: 'staged-3', stagedPath: staged, filename: 'clip.mp4',
      declaredKind: 'video', sniffedFamily: 'mp4', sizeBytes: 512, mode: 'agency', runner: enoentRunner,
    });
    expect(agency.allowed).toBe(false); expect(agency.status).toBe(409); expect(agency.verdict).toBe('unmeasured');
    const personal = await probeStagedUpload({
      dir: tmp, uploadId: 'staged-3', stagedPath: staged, filename: 'clip.mp4',
      declaredKind: 'video', sniffedFamily: 'mp4', sizeBytes: 512, mode: 'personal', runner: enoentRunner,
    });
    expect(personal.allowed).toBe(true); expect(personal.warnings.join(' ')).toContain('NOT probe-verified');
    const sidecar = readProbeSidecar(tmp, 'staged-3');
    expect(sidecar?.summary).toBeNull();
    expect(sidecar?.unmeasuredReason).toContain('missing ffprobe');
    // Resolve in agency still blocks from the recorded unmeasured sidecar.
    expect(recomputeProbeGate(sidecar, { declaredKind: 'video', mode: 'agency' }).allowed).toBe(false);
  });

  test('no sidecar (old upload) = unmeasured, never backfilled; tampered summary poisons record', () => {
    expect(recomputeProbeGate(null, { declaredKind: 'video', mode: 'agency' }).status).toBe(409);
    expect(recomputeProbeGate(null, { declaredKind: 'video', mode: 'personal' }).allowed).toBe(true);
    const sidecar = readProbeSidecar(tmp, 'staged-1')!;
    const tampered = JSON.parse(JSON.stringify(sidecar));
    tampered.summary.hasMotionVideo = true; // batch82: stored boolean never trusted
    tampered.summary.streams = tampered.summary.streams.map((st: any) => ({ ...st, codecName: st.codecType === 'video' ? 'mjpeg' : st.codecName, durationSec: 0.5 }));
    const clean = sanitizeProbeSidecar(tampered);
    expect(clean?.summary?.hasMotionVideo).toBe(false); // derived from streams, not minted
    // Recompute derives motion from the stream list itself.
    expect(recomputeProbeGate(clean, { declaredKind: 'video', mode: 'agency' }).verdict).toBe('blocked');
    expect(recomputeProbeGate(sidecar, { declaredKind: 'video', mode: 'agency' }).verdict).toBe('verified');
    const poisoned = JSON.parse(JSON.stringify(sidecar));
    poisoned.summary.streams = [];
    expect(sanitizeProbeSidecar(poisoned)).toBeNull();
    expect(sanitizeProbeSidecar({ ...sidecar, uploadId: '../etc' })).toBeNull();
  });

  test('approval surface aggregates; empty surface is unmeasured not verified', () => {
    const sidecar = readProbeSidecar(tmp, 'staged-1');
    const surface = probeApprovalSurface({
      assets: [
        { assetId: 'a1', sidecar, expect: { declaredKind: 'video', mode: 'agency', sizeBytes: 1024 } },
        { assetId: 'a2', sidecar: null, expect: { declaredKind: 'video', mode: 'agency' } },
      ],
    });
    expect(surface.allowed).toBe(false); expect(surface.verdict).toBe('unmeasured');
    expect(surface.blocks.join(' ')).toContain('a2');
    expect(probeApprovalSurface({ assets: [] }).verdict).toBe('unmeasured');
    expect(probeGateForVerification(
      { verdict: 'verified', verified: true, blocks: [], warnings: [], summary: sidecar!.summary, disclosure: 'ok', approvalRequired: true, autoPublish: false },
      'agency',
    ).allowed).toBe(true);
  });

  test('stock download: pinned transport + probe sidecar; blocked probe deletes asset', async () => {
    const creatorId = `batch31-test-${Date.now()}`;
    const mediaDir = path.resolve(process.cwd(), 'data', 'creators', creatorId, 'media');
    // Minimal PNG header so verifyAssetOnDisk sniff passes; probe is injected.
    const body = Buffer.alloc(2048, 3);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(body, 0);
    body.write('IEND', body.length - 8); // batch89 structural tail
    const goodImage = {
      format: { format_name: 'png_pipe', size: '2048' },
      streams: [{ index: 0, codec_type: 'video', codec_name: 'png', width: 1080, height: 1920, disposition: { attached_pic: 0 } }],
    };
    const candidate = {
      id: 'pxv-1', title: 't', mediaUrl: 'https://cdn.example.com/clip.png',
      sourcePageUrl: 'https://example.com/', creatorCredit: 'c',
      provider: 'Pixabay Photo' as const, mediaType: 'image' as const,
      licence: 'Pixabay Content License (Free Commercial Use)', tags: [],
    };
    try {
      const disclosures: string[] = [];
      const asset = await downloadAndCacheStockAsset({
        creatorId, candidate, sceneNumber: 1, mode: 'agency',
        pinnedResolver: async () => [{ address: '93.184.216.34', family: 4, ttlSec: 120 }],
        pinnedConnector: async (req) => {
          expect(req.pinnedAddress).toBe('93.184.216.34');
          expect(req.sniServername).toBe('cdn.example.com');
          expect(req.hostHeader).toBe('cdn.example.com');
          return {
            status: 200, headers: { 'content-type': 'image/png' }, body,
            connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
          };
        },
        probeRunner: runnerReturning(JSON.stringify(goodImage)),
        onDisclosure: (n) => disclosures.push(n),
      });
      expect(asset.licence).toContain('Pixabay');
      expect(fs.existsSync(path.join(mediaDir, `${asset.id}.probe.json`))).toBe(true);
      expect(disclosures.join(' ')).toContain('DNS-pinned');

      // Blocked probe: asset refused and file deleted.
      await expect(downloadAndCacheStockAsset({
        creatorId, candidate, sceneNumber: 2, mode: 'agency',
        pinnedResolver: async () => [{ address: '93.184.216.34', family: 4, ttlSec: 120 }],
        pinnedConnector: async (req) => ({
          status: 200, headers: { 'content-type': 'image/png' }, body,
          connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
        }),
        probeRunner: runnerReturning('', 1),
      })).rejects.toThrow('ffprobe gate');
      const leftovers = fs.readdirSync(mediaDir).filter((f) => f.endsWith('.png'));
      expect(leftovers.length).toBe(1); // only the verified asset remains
    } finally {
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', creatorId), { recursive: true, force: true });
    }
  });
});
