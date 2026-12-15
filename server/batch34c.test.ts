/**
 * Batch 34 lane C — seam renderer apply, beat re-cut UI caller
 * plumbing (timeline op), remaining download/probe pinning.
 * Mock only: injected resolver/connector/fetch, zero network/quota.
 */
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';
import { downloadBgmCandidate, type BgmCandidate } from './bgmSourcing';
import { fetchImgflipMemes, _resetMemeCardCacheForTests } from './memeCard';
import { makeThumbnailFetcher } from './stockVision';
import { probeSingleProvider } from './providers';
import { checkElevenLabsBalanceBeforeRun } from './voiceChain';
import {
  planSeamRenderApply,
  seamRenderFingerprint,
  verifySeamRenderInstructions,
} from './seamRenderApply';
import type { SeamScene } from '../src/lib/seamLint';
import { applyTimelineOp } from '../src/lib/timelineEditor';
import { planBeatSnappedRecut, applyBeatSnappedRecut } from '../src/lib/beatSnappedRecut';
import type { ReelScene } from '../src/types/studio';

const publicResolver: DnsResolver = async () => [
  { address: '93.184.216.34', family: 4, ttlSec: 120 },
];

const connector = (
  handler: (req: Parameters<PinnedConnector>[0]) => { status: number; headers?: Record<string, string>; body?: string },
  seen?: Array<{ host: string; path: string; method?: string; headers: Record<string, string>; body?: string }>,
): PinnedConnector => async (req) => {
  seen?.push({ host: req.sniServername, path: req.path, method: req.method, headers: { ...req.headers }, body: req.body });
  const r = handler(req);
  return {
    status: r.status,
    headers: r.headers ?? { 'content-type': 'application/json' },
    body: new TextEncoder().encode(r.body ?? '{}'),
    connectedAddress: req.pinnedAddress,
    tlsServernameUsed: req.sniServername,
  };
};

describe('batch34 fetchPinnedDownload', () => {
  test('pinned attested; key in query never disclosed', async () => {
    const notes: string[] = [];
    const r = await fetchPinnedDownload('https://pixabay.com/api/?key=SECRETKEY&q=x', {
      label: 'Pixabay provider probe', timeoutMs: 5_000, maxBytes: 1024,
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => ({ status: 200, body: '{"ok":true}' })),
      onDisclosure: (n) => notes.push(n),
    });
    expect(r.fetchReady).toBe(true);
    expect(r.transport).toBe('dns_pinned');
    expect(r.json()).toEqual({ ok: true });
    expect(notes.join(' ')).not.toContain('SECRETKEY');
    expect(r.disclosure).not.toContain('SECRETKEY');
  });

  test('cross-host redirect strips sensitive headers AND query key, re-plans hop', async () => {
    const seen: Array<{ host: string; path: string; headers: Record<string, string> }> = [];
    let hop = 0;
    const r = await fetchPinnedDownload('https://api.example.com/probe?key=SECRETKEY&q=x', {
      label: 'Probe', timeoutMs: 5_000, maxBytes: 1024,
      headers: { Authorization: 'Bearer SECRETKEY', 'xi-api-key': 'SECRETKEY', 'X-Ok': '1' },
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => (++hop === 1
        ? { status: 302, headers: { location: 'https://cdn.other.example.net/probe?key=SECRETKEY&q=x' }, body: '' }
        : { status: 200, body: '{"ok":true}' }), seen),
    });
    expect(r.ok).toBe(true);
    expect(seen.length).toBe(2);
    expect(seen[1].host).toBe('cdn.other.example.net');
    expect(seen[1].path).not.toContain('SECRETKEY');
    expect(seen[1].headers.Authorization).toBeUndefined();
    expect(seen[1].headers['xi-api-key']).toBeUndefined();
    expect(seen[1].headers['X-Ok']).toBe('1');
  });

  test('POST redirect: 302 blocked, 307 followed with body preserved', async () => {
    const blocked = fetchPinnedDownload('https://mcp.example.com/mcp', {
      label: 'Cardboard MCP provider probe', method: 'POST', body: '{"jsonrpc":"2.0"}',
      timeoutMs: 5_000, maxBytes: 1024,
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => ({ status: 302, headers: { location: 'https://mcp.example.com/other' }, body: '' })),
    });
    await expect(blocked).rejects.toThrow(/only 307\/308/);

    const seen: Array<{ method?: string; body?: string }> = [];
    let hop = 0;
    const r = await fetchPinnedDownload('https://mcp.example.com/mcp', {
      label: 'Cardboard MCP provider probe', method: 'POST', body: '{"jsonrpc":"2.0"}',
      timeoutMs: 5_000, maxBytes: 1024,
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => (++hop === 1
        ? { status: 307, headers: { location: 'https://mcp.example.com/other' }, body: '' }
        : { status: 200, body: '{"ok":true}' }), seen as never),
    });
    expect(r.ok).toBe(true);
    expect(seen[1].method).toBe('POST');
    expect(seen[1].body).toBe('{"jsonrpc":"2.0"}');
  });

  test('injected fetch disclosed unpinned; private redirect blocked; cap refused', async () => {
    const notes: string[] = [];
    const okFetch = (async () => new Response('hello', {
      status: 200, headers: { 'content-type': 'text/plain' },
    })) as unknown as typeof fetch;
    const r = await fetchPinnedDownload('https://cdn.example.com/a.bin', {
      label: 'BGM download', timeoutMs: 5_000, maxBytes: 1024,
      fetchImpl: okFetch, onDisclosure: (n) => notes.push(n),
    });
    expect(r.transport).toBe('injected_unpinned');
    expect(r.fetchReady).toBe(false);
    expect(notes.join(' ')).toContain('unpinned');

    const evilFetch = (async () => new Response('', {
      status: 302, headers: { location: 'https://169.254.169.254/latest/meta-data' },
    })) as unknown as typeof fetch;
    await expect(fetchPinnedDownload('https://cdn.example.com/a.bin', {
      label: 'BGM download', timeoutMs: 5_000, maxBytes: 1024, fetchImpl: evilFetch,
    })).rejects.toThrow(/redirect hop 1 blocked/);

    const bigFetch = (async () => new Response('x'.repeat(5000), { status: 200 })) as unknown as typeof fetch;
    await expect(fetchPinnedDownload('https://cdn.example.com/a.bin', {
      label: 'BGM download', timeoutMs: 5_000, maxBytes: 1024, fetchImpl: bigFetch,
    })).rejects.toThrow(/byte cap/);
  });
});

function syntheticWav(seconds: number): Buffer {
  const sampleRate = 8000;
  const samples = Math.floor(sampleRate * seconds);
  const data = Buffer.alloc(samples * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8); header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const bgmCandidate = (): BgmCandidate => ({
  id: 'bgm-1', title: 'Test Track', creatorCredit: 'Test Creator',
  licence: 'CC-BY 4.0', licenceCode: 'by', licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
  sourcePageUrl: 'https://example.com/track', provider: 'jamendo',
  mediaUrl: 'https://cdn.example.com/track.wav', durationSec: 30,
  filetype: 'wav', genres: [], tags: [],
} as BgmCandidate);

describe('batch34 BGM download pinning', () => {
  test('pinned connector download attested + disclosed', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm34-'));
    const wav = syntheticWav(1);
    const notes: string[] = [];
    const { asset, downloadTransport } = await downloadBgmCandidate({
      creatorId: 'creator-34', candidate: bgmCandidate(), dataRoot,
      pinnedResolver: publicResolver,
      pinnedConnector: async (req) => ({
        status: 200, headers: { 'content-type': 'audio/wav' }, body: wav,
        connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
      }),
      onDisclosure: (n) => notes.push(n),
    });
    expect(asset.kind).toBe('licensed_music_track');
    expect(downloadTransport).toContain('DNS-pinned');
    expect(notes.join(' ')).toContain('DNS-pinned');
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  test('injected fetchFn disclosed unpinned', async () => {
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bgm34-'));
    const { downloadTransport } = await downloadBgmCandidate({
      creatorId: 'creator-34', candidate: bgmCandidate(), dataRoot,
      fetchFn: (async () => new Response(new Uint8Array(syntheticWav(1)), {
        status: 200, headers: { 'content-type': 'audio/wav' },
      })) as never,
    });
    expect(downloadTransport).toContain('unpinned');
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });
});

describe('batch34 Imgflip + thumbnail pinning', () => {
  test('Imgflip catalogue via pinned connector; injected disclosed', async () => {
    _resetMemeCardCacheForTests();
    process.env.PROOFCUT_MEME_CACHE_FILE = `/tmp/imgflip34-${Date.now()}.json`;
    const notes: string[] = [];
    const memes = await fetchImgflipMemes(undefined, Date.now(), 5_000, {
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => ({
        status: 200,
        body: JSON.stringify({ success: true, data: { memes: [{ id: '1', name: 'Drake', url: 'https://i.imgflip.com/1.jpg', width: 10, height: 10 }] } }),
      })),
      onDisclosure: (n) => notes.push(n),
    });
    expect(memes.length).toBe(1);
    expect(notes.join(' ')).toContain('Imgflip catalogue DNS-pinned');
    _resetMemeCardCacheForTests();
    delete process.env.PROOFCUT_MEME_CACHE_FILE;
  });

  test('thumbnail fetcher pinned; private-resolving host returns null, never fetched around', async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1024, 1), Buffer.from([0xff, 0xd9])]); // batch89 EOI
    const fetchThumb = makeThumbnailFetcher({
      pinnedResolver: publicResolver,
      pinnedConnector: async (req) => ({
        status: 200, headers: { 'content-type': 'image/jpeg' }, body: jpeg,
        connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername,
      }),
    });
    const thumb = await fetchThumb('https://images.example.com/thumb.jpg');
    expect(thumb?.mimeType).toBe('image/jpeg');

    let connected = false;
    const blocked = makeThumbnailFetcher({
      pinnedResolver: async () => [{ address: '10.0.0.5', family: 4, ttlSec: 60 }],
      pinnedConnector: async (req) => {
        connected = true;
        return { status: 200, headers: {}, body: jpeg, connectedAddress: req.pinnedAddress, tlsServernameUsed: req.sniServername };
      },
    });
    expect(await blocked('https://images.example.com/thumb.jpg')).toBeNull();
    expect(connected).toBe(false);
  });
});

describe('batch34 provider probe pinning', () => {
  test('openverse probe pinned, disclosure in detail', async () => {
    const result = await probeSingleProvider('openverse', 'platform', {
      pinnedResolver: publicResolver,
      pinnedConnector: connector(() => ({ status: 200, body: '{"results":[]}' })),
    });
    expect(result.status).toBe('Working');
    expect(result.detail).toContain('DNS-pinned');
  });

  test('pexels probe injected fetch disclosed unpinned, key not in detail', async () => {
    const saved = process.env.PEXELS_API_KEY;
    process.env.PEXELS_API_KEY = 'SECRETKEY';
    try {
      const result = await probeSingleProvider('pexels', 'platform', {
        fetchImpl: (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch,
      });
      expect(result.status).toBe('Working');
      expect(result.detail).toContain('unpinned');
      expect(result.detail).not.toContain('SECRETKEY');
    } finally {
      if (saved === undefined) delete process.env.PEXELS_API_KEY; else process.env.PEXELS_API_KEY = saved;
    }
  });

  test('elevenlabs balance probe pinned, key not in message', async () => {
    const saved = process.env.ELEVENLABS_API_KEY;
    process.env.ELEVENLABS_API_KEY = 'SECRETKEY';
    try {
      const check = await checkElevenLabsBalanceBeforeRun(100, 5_000, {
        pinnedResolver: publicResolver,
        pinnedConnector: connector(() => ({
          status: 200,
          body: JSON.stringify({ tier: 'free', character_count: 0, character_limit: 10000 }),
        })),
      });
      expect(check.configured).toBe(true);
      expect(check.plainMessage).toContain('DNS-pinned');
      expect(check.plainMessage).not.toContain('SECRETKEY');
    } finally {
      if (saved === undefined) delete process.env.ELEVENLABS_API_KEY; else process.env.ELEVENLABS_API_KEY = saved;
    }
  });
});

const head = (extra: Partial<SeamScene> = {}): SeamScene => ({
  durationSec: 3, visualSourceType: 'talking_head', voiceoverLine: 'line', ...extra,
});

describe('batch34 seam renderer apply', () => {
  test('approved + fingerprint: jl seam becomes dry-verified xfade instruction', () => {
    const scenes = [head(), head(), head({ visualSourceType: 'stock' })];
    const fp = seamRenderFingerprint(scenes);
    const r = planSeamRenderApply({
      scenes, approved: true, expectedFingerprint: fp, hasVoiceTrack: true,
    });
    expect(r.applied).toBe(true);
    expect(r.dryVerification.ok).toBe(true);
    expect(r.xfadeDurationBySeam[1]).toBeGreaterThan(0);
    const ins = r.instructionsToApply.find((i) => i.seamIndex === 1);
    expect(ins?.kind).toBe('jl_cover_xfade');
    expect(ins?.xfadeOffsetSec).toBe(3);
    expect(ins?.filterFragment).toContain('xfade=transition=fade');
    expect(ins?.reason).toContain('no B-roll asset was supplied or claimed');
  });

  test('unapproved / stale fingerprint: nothing to splice', () => {
    const scenes = [head(), head()];
    const unapproved = planSeamRenderApply({ scenes, hasVoiceTrack: true });
    expect(unapproved.applied).toBe(false);
    expect(unapproved.status).toBe('blocked_unapproved');
    expect(unapproved.instructionsToApply).toEqual([]);
    expect(unapproved.plannedInstructions.length).toBe(1);

    const stale = planSeamRenderApply({
      scenes, approved: true, expectedFingerprint: 'deadbeef', hasVoiceTrack: true,
    });
    expect(stale.status).toBe('blocked_fingerprint_mismatch');
    expect(stale.instructionsToApply).toEqual([]);
  });

  test('honest unavailable: no voice track, needs_cover without asset, needs_review', () => {
    const noVoice = planSeamRenderApply({
      scenes: [head(), head()], approved: true,
      expectedFingerprint: seamRenderFingerprint([head(), head()]), hasVoiceTrack: false,
    });
    expect(noVoice.instructionsToApply).toEqual([]);
    expect(noVoice.plannedInstructions[0].kind).toBe('unavailable');
    expect(noVoice.disclosures.join(' ')).toContain('no voice track');

    const unvoiced = [head({ voiceoverLine: '' }), head({ voiceoverLine: '' })];
    const needsCover = planSeamRenderApply({
      scenes: unvoiced, approved: true,
      expectedFingerprint: seamRenderFingerprint(unvoiced), hasVoiceTrack: true,
    });
    expect(needsCover.plannedInstructions[0].kind).toBe('unavailable');
    expect(needsCover.disclosures.join(' ')).toContain('no cover invented');

    const withCover = planSeamRenderApply({
      scenes: unvoiced, approved: true,
      expectedFingerprint: seamRenderFingerprint(unvoiced), hasVoiceTrack: true,
      coverAssetIds: { 1: 'mat-cover-1' },
    });
    expect(withCover.instructionsToApply[0]?.kind).toBe('cover_overlay');
    expect(withCover.instructionsToApply[0]?.coverAssetId).toBe('mat-cover-1');

    const unknown = [head({ visualSourceType: 'mystery_rig' }), head()];
    const review = planSeamRenderApply({
      scenes: unknown, approved: true,
      expectedFingerprint: seamRenderFingerprint(unknown), hasVoiceTrack: true,
    });
    expect(review.plannedInstructions[0].kind).toBe('unavailable');
    expect(review.status).toBe('applied_with_unavailable_seams');
  });

  test('dry verification catches tampered instructions', () => {
    const scenes = [head(), head()];
    const r = planSeamRenderApply({
      scenes, approved: true,
      expectedFingerprint: seamRenderFingerprint(scenes), hasVoiceTrack: true,
    });
    const tampered = r.plannedInstructions.map((i) => ({ ...i, boundarySec: 99 }));
    expect(verifySeamRenderInstructions(scenes, tampered).ok).toBe(false);
  });
});

const reelScene = (durationSec: number, i: number): ReelScene => ({
  sceneNumber: i + 1, durationSec, visualSourceType: 'licensed_stock',
  visualDescription: 'x', onScreenCaption: 'cap', voiceoverLine: 'line',
  soundCue: '', safeZoneNote: '',
} as ReelScene);

describe('batch34 beat re-cut timeline op (UI caller persistence)', () => {
  test('approved plan applies through op; total preserved', () => {
    const scenes = [3, 2, 2].map(reelScene);
    const recutScenes = scenes.map((sc, i) => ({ id: `scene-${i + 1}`, durationSec: sc.durationSec }));
    const plan = planBeatSnappedRecut(recutScenes, {
      bpm: 120, beatsSec: [3, 5], downbeatsSec: [3, 5], source: 'declared',
    });
    expect(plan.applyable).toBe(true);
    const applied = applyBeatSnappedRecut(recutScenes, plan, { approved: true });
    expect(applied.applied).toBe(true);
    const result = applyTimelineOp(scenes, {
      type: 'beat_recut',
      durationsSec: applied.scenes.map((s) => s.durationSec),
      inputFingerprint: plan.inputFingerprint,
      approved: true,
    });
    expect(result.ok).toBe(true);
    expect(result.scenes.reduce((a, s) => a + s.durationSec, 0)).toBe(7);
  });

  test('unapproved / stale / total-changing ops leave originals unchanged', () => {
    const scenes = [2.8, 2.2, 2].map(reelScene);
    const recutScenes = scenes.map((sc, i) => ({ id: `scene-${i + 1}`, durationSec: sc.durationSec }));
    const plan = planBeatSnappedRecut(recutScenes, {
      bpm: 120, beatsSec: [3, 5], downbeatsSec: [3, 5], source: 'declared',
    });
    const durations = plan.scenes.map((s) => s.proposedDurationSec);

    const unapproved = applyTimelineOp(scenes, {
      type: 'beat_recut', durationsSec: durations,
      inputFingerprint: plan.inputFingerprint, approved: false,
    });
    expect(unapproved.ok).toBe(false);
    expect(unapproved.scenes.map((s) => s.durationSec)).toEqual([2.8, 2.2, 2]);

    const stale = applyTimelineOp(scenes, {
      type: 'beat_recut', durationsSec: durations,
      inputFingerprint: 'stale', approved: true,
    });
    expect(stale.ok).toBe(false);
    expect(stale.scenes.map((s) => s.durationSec)).toEqual([2.8, 2.2, 2]);

    const totalChanged = applyTimelineOp(scenes, {
      type: 'beat_recut', durationsSec: [3, 2, 3],
      inputFingerprint: plan.inputFingerprint, approved: true,
    });
    expect(totalChanged.ok).toBe(false);
  });

  test('UI caller is wired: planner + approval checkbox + blocked disclosure', () => {
    const ui = fs.readFileSync(
      path.join(import.meta.dirname, '..', 'src', 'components', 'TimelineEditorPanel.tsx'), 'utf8',
    );
    expect(ui).toContain('planBeatSnappedRecut');
    expect(ui).toContain('applyBeatSnappedRecut');
    expect(ui).toContain('I approve this beat re-cut');
    expect(ui).toContain('originals unchanged');
    expect(ui).toContain("type: 'beat_recut'");
    const server = fs.readFileSync(path.join(import.meta.dirname, '..', 'server.ts'), 'utf8');
    expect(server).toContain("'beat_recut'");
    const render = fs.readFileSync(path.join(import.meta.dirname, 'serverRender.ts'), 'utf8');
    expect(render).toContain('planSeamRenderApply');
    expect(render).toContain('xfadeDurationBySeam');
  });
});
