// Route-level delivery + API-token tests (Claude Fix 1A/6A).
// Boots the real server.ts as a subprocess (server/testing/serverHarness)
// and exercises /media, /videos, /audio over HTTP: approved, pending,
// revoked, unlinked, query-string, case-variant and trailing-dot
// names, unreadable/missing workspace, and the non-loopback token gate.
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { startTestServer, type ServerHarness } from './testing/serverHarness';

describe('delivery routes (real HTTP)', () => {
  let h: ServerHarness;
  const wsFile = () => path.join(h.tmp, 'data', 'creators', 'ws_alpha', 'workspace.json');

  function seedAgency(status: string, revoked = false) {
    const ws = JSON.parse(fs.readFileSync(wsFile(), 'utf8'));
    ws.agencyClients = [{
      id: 'c1', name: 'Creator One', youtubeChannel: '@creatorone',
      authorization: {
        authorisedBy: 'Creator One', platforms: ['youtube'], expiresAt: '2027-06-01',
        attestedAt: '2026-12-01T00:00:00Z',
        ...(revoked ? { revokedAt: '2026-12-11T09:00:00Z', revokedBy: 'Creator One' } : {}),
      },
    }];
    ws.uploadReels = [{
      id: 'r1', status: 'pending_approval', scenes: [], checks: [],
      clip: {
        outputFilename: 'out.mp4',
        mediaUrl: '/api/creators/ws_alpha/media/out.mp4',
        audioUrl: '/api/creators/ws_alpha/audio/out.mp3',
      },
    }];
    ws.agencyClipDrafts = [{
      id: 'clip1', clientId: 'c1', clientName: 'Creator One', platform: 'youtube',
      sourceTitle: 'Src', status, uploadReelId: 'r1',
    }];
    fs.writeFileSync(wsFile(), JSON.stringify(ws));
  }

  before(async () => {
    h = await startTestServer();
    assert.equal((await h.call('POST', '/api/creators', {
      body: { id: 'ws_alpha', handle: 'alpha', displayName: 'Alpha' },
    })).status, 201);
    for (const [dir, file, body] of [
      ['media', 'out.mp4', 'FAKE-MP4'], ['media', 'personal.mp4', 'PERSONAL'],
      ['audio', 'out.mp3', 'FAKE-MP3'], ['videos', 'out.mp4', 'FAKE-VIDEO'],
    ] as const) {
      const d = path.join(h.tmp, 'data', 'creators', 'ws_alpha', dir);
      fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(path.join(d, file), body);
    }
  });
  after(async () => { await h?.stop(); });

  it('T1 unlinked personal file serves with private cache; missing file 404', async () => {
    seedAgency('pending_client_approval');
    const ok = await h.call('GET', '/api/creators/ws_alpha/media/personal.mp4');
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('cache-control') ?? '', /private/);
    assert.equal((await h.call('GET', '/api/creators/ws_alpha/media/nope.mp4')).status, 404);
  });

  it('T2-T7 pending agency file blocked on every route and name variant, no-store', async () => {
    seedAgency('pending_client_approval');
    const blocked = [
      '/api/creators/ws_alpha/media/out.mp4',
      '/api/creators/ws_alpha/media/out.mp4?download=1', // query string
      '/api/creators/ws_alpha/media/OUT.MP4', // case variant (Windows/macOS)
      '/api/creators/ws_alpha/media/out.mp4.', // trailing dot (Windows)
      '/api/creators/ws_alpha/audio/out.mp3',
      '/api/creators/ws_alpha/audio/OUT.MP3',
      '/api/creators/ws_alpha/videos/out.mp4',
      '/api/creators/ws_alpha/videos/OUT.MP4',
      '/api/creators/ws_alpha/videos/out.mp4.',
    ];
    for (const p of blocked) {
      const r = await h.call('GET', p);
      assert.equal(r.status, 409, p);
      assert.equal(r.json.code, 'EXPORT_GATE_BLOCKED', p);
      assert.equal(r.headers.get('cache-control'), 'no-store', p);
    }
  });

  it('T8 approved agency file serves (incl. case variant) but never cacheable', async () => {
    seedAgency('approved');
    for (const p of ['/api/creators/ws_alpha/media/out.mp4', '/api/creators/ws_alpha/media/OUT.MP4']) {
      const r = await h.call('GET', p);
      assert.equal(r.status, 200, p);
      assert.equal(r.headers.get('cache-control'), 'no-store', p);
    }
  });

  it('T9 revocation blocks direct delivery immediately', async () => {
    seedAgency('approved', true);
    const r = await h.call('GET', '/api/creators/ws_alpha/media/out.mp4');
    assert.equal(r.status, 409);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  it('T10 missing workspace with orphan file fails closed 503', async () => {
    const d = path.join(h.tmp, 'data', 'creators', 'ws_orphan', 'media');
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'orphan.mp4'), 'ORPHAN');
    const r = await h.call('GET', '/api/creators/ws_orphan/media/orphan.mp4');
    assert.equal(r.status, 503);
    assert.equal(r.json.code, 'WORKSPACE_UNREADABLE');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  it('T11 corrupt workspace fails closed 503, not 500/fail-open', async () => {
    seedAgency('approved');
    fs.writeFileSync(wsFile(), '{not json');
    fs.rmSync(wsFile() + '.bak', { force: true });
    const r = await h.call('GET', '/api/creators/ws_alpha/media/out.mp4');
    assert.equal(r.status, 503);
    assert.equal(r.json.code, 'WORKSPACE_UNREADABLE');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });
});

describe('API token gate over HTTP (Claude Fix 6A)', () => {
  it('non-loopback, no token: 503 + loud boot message; health open', { timeout: 30_000 }, async () => {
    const h = await startTestServer({ HOST: '0.0.0.0' });
    try {
      assert.equal((await h.call('GET', '/api/health/live')).status, 200);
      const r = await h.call('GET', '/api/creators');
      assert.equal(r.status, 503);
      assert.equal(r.json.code, 'API_TOKEN_NOT_CONFIGURED');
      assert.match(h.log(), /API token gate is CLOSED/);
      assert.match(h.log(), /HOST=127\.0\.0\.1/);
    } finally { await h.stop(); }
  });

  it('preview opt-out allows + warns; requireToken wins over opt-out', { timeout: 30_000 }, async () => {
    const open = await startTestServer({ HOST: '0.0.0.0', PROOFCUT_ALLOW_UNAUTHENTICATED_API: '1' });
    try {
      assert.equal((await open.call('GET', '/api/creators')).status, 200);
      assert.match(open.log(), /bound beyond loopback with no PROOFCUT_API_TOKEN/);
    } finally { await open.stop(); }
    const closed = await startTestServer({
      HOST: '0.0.0.0', PROOFCUT_ALLOW_UNAUTHENTICATED_API: '1', PROOFCUT_REQUIRE_API_TOKEN: '1',
    });
    try {
      assert.equal((await closed.call('GET', '/api/creators')).status, 503);
    } finally { await closed.stop(); }
  });

  it('token set: 401 without, 200 with Bearer, personal loopback unaffected', { timeout: 30_000 }, async () => {
    const h = await startTestServer({ HOST: '0.0.0.0', PROOFCUT_API_TOKEN: 'test-token-value' });
    try {
      assert.equal((await h.call('GET', '/api/creators')).status, 401);
      assert.equal((await h.call('GET', '/api/creators', { token: 'wrong' })).status, 401);
      assert.equal((await h.call('GET', '/api/creators', { token: 'test-token-value' })).status, 200);
      assert.equal((await h.call('GET', '/api/creators', {
        headers: { 'x-proofcut-api-token': 'test-token-value' },
      })).status, 200);
    } finally { await h.stop(); }
    const local = await startTestServer(); // HOST=127.0.0.1 personal path
    try {
      assert.equal((await local.call('GET', '/api/creators')).status, 200);
      assert.doesNotMatch(local.log(), /API token gate is CLOSED/);
    } finally { await local.stop(); }
  });
});
