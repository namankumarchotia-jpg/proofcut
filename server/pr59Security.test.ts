import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseIdentityConfig, authorizeIdentity } from './workspaceIdentity';
import { creatorReviewGate, invalidateClientApprovalTokens } from './creatorReviewGate';
import { issueApprovalToken } from './agencyApprovalToken';
import { buildExportManifest, finalizeExportManifest, manifestGate, verifyManifestFingerprint } from './exportManifest';
import { buildAssetRegistry } from '../src/lib/assetRegistry';

const NOW = new Date('2026-12-11T12:00:00Z');
const qa = [{ id: 'qa', label: 'QA', status: 'pass' as const, measuredValue: 'ok' }];

describe('PR59 workspace identity/membership', () => {
  const cfg = parseIdentityConfig({
    PROOFCUT_USER_TOKENS: 'alice:tok-a,bob:tok-b',
    PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner;ws1:bob:viewer;ws2:bob:editor',
  });
  it('no token / wrong token / non-member / viewer mutate all fail closed', () => {
    assert.equal(authorizeIdentity({ cfg, method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' }).allowed, false);
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'nope', method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' }).allowed, false);
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'tok-a', method: 'GET', path: '/api/creators/ws2', workspaceId: 'ws2' }).allowed, false);
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'tok-b', method: 'POST', path: '/api/creators/ws1/materials', workspaceId: 'ws1' }).allowed, false);
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'tok-b', method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' }).allowed, true);
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'tok-b', method: 'POST', path: '/api/creators/ws2/materials', workspaceId: 'ws2' }).allowed, true);
    // editor cannot issue creator tokens; owner can
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'tok-b', method: 'POST', path: '/api/creators/ws2/agency/clips/c/approval-token', workspaceId: 'ws2' }).allowed, false);
    assert.equal(authorizeIdentity({ cfg, presentedToken: 'tok-a', method: 'POST', path: '/api/creators/ws1/agency/clips/c/approval-token', workspaceId: 'ws1' }).allowed, true);
  });
  it('unconfigured identity preserves legacy local shape; review links exempt', () => {
    const empty = parseIdentityConfig({});
    assert.equal(authorizeIdentity({ cfg: empty, method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' }).allowed, true);
    assert.equal(authorizeIdentity({ cfg, method: 'GET', path: '/api/review/ws1/clip1', workspaceId: null }).allowed, true);
  });
});

describe('PR59 creator journey revocation gate', () => {
  function fixture(revoked = false, status = 'pending_client_approval') {
    const issued = issueApprovalToken({ clientId: 'c1', clipId: 'clip1', now: NOW });
    const ws: any = {
      agencyClients: [{ id: 'c1', name: 'Creator', authorization: { authorisedBy: 'Creator', platforms: ['youtube'], expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z', ...(revoked ? { revokedAt: '2026-12-11T09:00:00Z' } : {}) } }],
      agencyClipDrafts: [],
    };
    const record: any = { id: 'clip1', clientId: 'c1', platform: 'youtube', status, approvalTokenRecord: issued.record };
    ws.agencyClipDrafts = [record];
    return { ws, record, token: issued.token };
  }
  it('live only while pending + authorized; revocation and decided status close it', () => {
    const a = fixture();
    assert.equal(creatorReviewGate({ ws: a.ws, record: a.record, presentedToken: a.token, now: NOW }).ok, true);
    const b = fixture(true);
    const v = creatorReviewGate({ ws: b.ws, record: b.record, presentedToken: b.token, now: NOW });
    assert.equal(v.ok, false); assert.match(v.code ?? '', /REVOKED/);
    const c = fixture(false, 'approved');
    assert.equal(creatorReviewGate({ ws: c.ws, record: c.record, presentedToken: c.token, now: NOW }).ok, false);
    const d = fixture();
    d.record.internalApprovedFingerprint = 'aaa';
    assert.equal(creatorReviewGate({ ws: d.ws, record: d.record, presentedToken: d.token, linkedReelFingerprint: 'bbb', now: NOW }).ok, false);
  });
  it('revocation cascade kills outstanding tokens', () => {
    const a = fixture();
    assert.equal(invalidateClientApprovalTokens(a.ws, 'c1'), 1);
    assert.equal(a.record.approvalTokenRecord, undefined);
  });
});

describe('PR59 immutable asset identity + authoritative manifest', () => {
  const good = { id: 'a1', title: 'Clip', origin: 'licensed_stock', source: 'Pixabay', licence: 'Pixabay Content Licence', commercialAllowed: true, creatorCredit: 'Jane' };
  it('missing/conflicting identity fails closed', () => {
    assert.equal(buildAssetRegistry([{ ...good, id: undefined }]).entries[0].commercialAllowed, false);
    const conflict = buildAssetRegistry([good, { ...good, licence: 'CC0' }]);
    assert.equal(conflict.entries[0].commercialAllowed, false);
    assert.ok(conflict.entries[0].flags.includes('asset_identity_conflict'));
    const same = buildAssetRegistry([good, { ...good }]);
    assert.equal(same.entries.length, 1);
  });
  it('manifest covers referenced assets only; missing referenced blocks agency', () => {
    const entries = buildAssetRegistry([good, { id: 'unused', title: 'X', licence: 'licence unknown', commercialAllowed: false }]).entries;
    const m = buildExportManifest({ mode: 'agency', entries, referencedAssetIds: ['a1'], qaChecks: qa, now: NOW });
    assert.equal(m.assets.length, 1);
    assert.equal(manifestGate(m, entries).ok, true);
    const missing = buildExportManifest({ mode: 'agency', entries, referencedAssetIds: ['ghost'], qaChecks: qa, now: NOW });
    assert.equal(manifestGate(missing, entries).ok, false);
  });
  it('identity drift, tampered manifest and file-hash mismatch block agency delivery', () => {
    const entries = buildAssetRegistry([good]).entries;
    const sealed = finalizeExportManifest(
      buildExportManifest({ mode: 'agency', entries, referencedAssetIds: ['a1'], qaChecks: qa, now: NOW }),
      { outputFilename: 'out.mp4', outputSha256: 'abc', qaChecks: qa, now: NOW },
    );
    assert.equal(verifyManifestFingerprint(sealed), true);
    assert.equal(manifestGate(sealed, entries, { fileSha256: 'abc' }).ok, true);
    assert.equal(manifestGate(sealed, entries, { fileSha256: 'tampered' }).ok, false);
    const drifted = buildAssetRegistry([{ ...good, licence: 'CC0' }]).entries;
    assert.equal(manifestGate(sealed, drifted, { fileSha256: 'abc' }).ok, false);
    assert.equal(manifestGate({ ...sealed, assets: [] }, entries).ok, false); // fingerprint tamper
  });
});

// ── Adversarial HTTP: real server, real routes ─────────────────────
describe('PR59 adversarial HTTP', () => {
  let proc: ChildProcess;
  let base = '';
  let tmp = '';
  let port = 0;
  const H = (token?: string) => ({ 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) });
  async function call(method: string, p: string, token?: string, body?: unknown) {
    const r = await fetch(base + p, { method, headers: H(token), body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* file */ }
    return { status: r.status, json, text };
  }
  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-pr59-'));
    port = await new Promise<number>((resolve) => {
      const srv = net.createServer();
      srv.listen(0, '127.0.0.1', () => { const a = srv.address() as net.AddressInfo; srv.close(() => resolve(a.port)); });
    });
    base = `http://127.0.0.1:${port}`;
    const repo = path.resolve(import.meta.dirname, '..');
    proc = spawn(path.join(repo, 'node_modules', '.bin', 'tsx'), [path.join(repo, 'server.ts')], {
      cwd: tmp,
      env: {
        ...process.env, NODE_ENV: 'production', HOST: '127.0.0.1', PORT: String(port),
        PROOFCUT_USER_TOKENS: 'alice:tok-a,bob:tok-b,carol:tok-c',
        PROOFCUT_WORKSPACE_MEMBERS: 'ws_alpha:alice:owner;ws_alpha:bob:viewer;ws_beta:carol:owner',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let bootLog = '';
    proc.stdout?.on('data', (d) => { bootLog += d; });
    proc.stderr?.on('data', (d) => { bootLog += d; });
    for (let i = 0; i < 200; i++) {
      try { const r = await fetch(base + '/api/health/live'); if (r.ok) return; } catch { /* boot */ }
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error('server did not boot: ' + bootLog.slice(-2000));
  });
  after(() => { proc?.kill('SIGKILL'); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('identity, membership, roles, immutable identity, revocation, manifest delivery', async () => {
    assert.equal((await call('GET', '/api/creators')).status, 401);
    assert.equal((await call('POST', '/api/creators', 'tok-a', { id: 'ws_alpha', handle: 'alpha', displayName: 'Alpha' })).status, 201);
    assert.equal((await call('POST', '/api/creators', 'tok-c', { id: 'ws_beta', handle: 'beta', displayName: 'Beta' })).status, 201);
    // squatting a workspace you do not own
    assert.equal((await call('POST', '/api/creators', 'tok-a', { id: 'ws_gamma', handle: 'g', displayName: 'G' })).status, 403);
    // enumeration filtered; cross-workspace forbidden
    const list = await call('GET', '/api/creators', 'tok-a');
    assert.deepEqual(list.json.creators.map((c: any) => c.id), ['ws_alpha']);
    assert.equal((await call('GET', '/api/creators/ws_beta', 'tok-a')).status, 403);
    assert.equal((await call('GET', '/api/creators/ws_alpha', 'tok-b')).status, 200);
    // viewer read-only
    assert.equal((await call('POST', '/api/creators/ws_alpha/materials', 'tok-b', { title: 'X' })).status, 403);
    // immutable asset identity
    const mat = await call('POST', '/api/creators/ws_alpha/materials', 'tok-a', {
      title: 'Stock clip', kind: 'stock_fallback', origin: 'licensed_stock', source: 'Pixabay',
      creatorCredit: 'Jane', licence: 'Pixabay Content Licence', commercialAllowed: true,
    });
    assert.equal(mat.status, 201);
    const matId = mat.json.material.id;
    assert.match(matId, /^mat-[0-9a-f-]{36}$/);
    assert.equal((await call('PUT', `/api/creators/ws_alpha/materials/${matId}`, 'tok-a', { licence: 'CC0' })).status, 409);
    assert.equal((await call('PUT', `/api/creators/ws_alpha/materials/${matId}`, 'tok-a', { title: 'Renamed' })).status, 200);

    // Seed agency journey + sealed manifest directly in workspace file
    const wsFile = path.join(tmp, 'data', 'creators', 'ws_alpha', 'workspace.json');
    const ws = JSON.parse(fs.readFileSync(wsFile, 'utf8'));
    const mediaDir = path.join(tmp, 'data', 'creators', 'ws_alpha', 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(path.join(mediaDir, 'out.mp4'), 'FAKE-MP4-BYTES');
    const entries = buildAssetRegistry(ws.materials).entries;
    const sealed = finalizeExportManifest(
      buildExportManifest({ mode: 'agency', entries, referencedAssetIds: [matId], qaChecks: qa }),
      { outputFilename: 'out.mp4', outputSha256: createHash('sha256').update('FAKE-MP4-BYTES').digest('hex'), qaChecks: qa },
    );
    ws.agencyClients = [{ id: 'c1', name: 'Creator One', youtubeChannel: '@creatorone', authorization: { authorisedBy: 'Creator One', platforms: ['youtube'], expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z' } }];
    ws.uploadReels = [{ id: 'r1', status: 'pending_approval', clip: { outputFilename: 'out.mp4', mediaUrl: '/api/creators/ws_alpha/media/out.mp4' }, scenes: [], checks: [] }];
    ws.agencyClipDrafts = [{ id: 'clip1', clientId: 'c1', clientName: 'Creator One', platform: 'youtube', sourceTitle: 'Src', status: 'pending_client_approval', uploadReelId: 'r1' }];
    ws.reelRuns = [{ id: 'run1', title: 'T', lastExport: { manifest: sealed } }];
    fs.writeFileSync(wsFile, JSON.stringify(ws));

    // manifest delivery: member ok, tampered bytes blocked
    assert.equal((await call('GET', '/api/creators/ws_alpha/media/out.mp4', 'tok-a')).status, 409); // agency clip not yet approved
    const issued = await call('POST', '/api/creators/ws_alpha/agency/clips/clip1/approval-token', 'tok-a', {});
    assert.equal(issued.status, 200);
    const token = issued.json.approvalToken;
    // token out of URL: query-string token rejected, header accepted
    assert.equal((await call('GET', `/api/review/ws_alpha/clip1/preview?token=${encodeURIComponent(token)}`)).status, 403);
    const preview = await fetch(base + '/api/review/ws_alpha/clip1/preview', { headers: { 'x-proofcut-review-token': token } });
    assert.equal(preview.status, 200);
    // viewer cannot issue tokens; internal decision needs member identity
    assert.equal((await call('POST', '/api/creators/ws_alpha/agency/clips/clip1/approval-token', 'tok-b', {})).status, 403);
    assert.equal((await call('POST', '/api/creators/ws_alpha/agency/clips/clip1/decision', undefined, { actor: 'internal', action: 'approve' })).status, 403);
    // revoke authorization -> preview + decision die immediately
    const revoked = await call('PUT', '/api/creators/ws_alpha/agency/clients/c1', 'tok-a', {
      name: 'Creator One', youtubeChannel: '@creatorone',
      authorization: { authorisedBy: 'Creator One', platforms: ['youtube'], expiresAt: '2027-06-01', revokedAt: new Date().toISOString(), revokedBy: 'Creator One' },
    });
    assert.equal(revoked.status, 200);
    const previewAfter = await fetch(base + '/api/review/ws_alpha/clip1/preview', { headers: { 'x-proofcut-review-token': token } });
    assert.equal(previewAfter.status, 403);
    assert.equal((await call('POST', '/api/creators/ws_alpha/agency/clips/clip1/decision', undefined, { actor: 'client', action: 'approve', approvalToken: token })).status, 403);
    // tampered delivered bytes vs sealed manifest
    fs.writeFileSync(path.join(mediaDir, 'out.mp4'), 'TAMPERED');
    const tampered = await call('GET', '/api/creators/ws_alpha/media/out.mp4', 'tok-a');
    assert.equal(tampered.status, 409);
    assert.equal(tampered.json.code, 'MANIFEST_GATE_BLOCKED');
  });
});
