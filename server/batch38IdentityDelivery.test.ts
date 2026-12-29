// Batch 38 worker A — workspaceIdentity + deliveryAuth source fixes
// (batch37 owner fixes 1-2). Temp dirs / in-memory only; no real
// ledger/store/data file touched; nothing approves/posts/publishes.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
  authorizeIdentity, identityConfigured, normalizeIdentityPath,
  parseIdentityConfig, resolveIdentity, roleFor,
} from './workspaceIdentity';
import {
  deliveryFilenameProblem, deliveryGate, findLinkedAgencyClips,
  normalizeDeliveryFilename, resolveDeliveryFile,
} from './deliveryAuth';

const NOW = new Date('2026-12-14T12:00:00Z');
const cfg = () => parseIdentityConfig({
  PROOFCUT_USER_TOKENS: 'alice:tokA-1234567890ab,bob:tokB-1234567890ab,vera:tokV-1234567890ab',
  PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner;ws1:bob:editor;ws1:vera:viewer',
});
const auth = (over: Record<string, unknown>) => authorizeIdentity({
  cfg: cfg(), method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1', ...over,
} as never);

describe('batch38 workspaceIdentity path/method normalization', () => {
  test('encoded, double-encoded, dot-segment, backslash and case variants need a member token', () => {
    for (const p of [
      '/api/%63reators/ws1', '/api/%2563reators/ws1',
      '/api/review/../creators/ws1', '/api/./creators/ws1',
      '/api\\creators\\ws1', '/API/CREATORS/ws1',
      '/api/creators//ws1/', '/api/creators/ws1?x=1',
    ]) {
      expect(auth({ method: 'POST', path: p }).allowed, p).toBe(false);
      expect(auth({ method: 'POST', path: p, presentedToken: 'tokB-1234567890ab' }).allowed, p).toBe(true);
    }
    expect(normalizeIdentityPath('/api/review/../creators/ws1')).toBe('/api/creators/ws1');
    expect(normalizeIdentityPath('/api/%25252563reators/ws1')).toBe('/api/creators/ws1');
    expect(normalizeIdentityPath('/api/creators/ws1/%zz')).toBeNull();
  });
  test('editor cannot reach owner-only routes in any encoding; owner can', () => {
    for (const p of [
      '/api/creators/ws1/agency/clips/c1/approval-token',
      '/api/creators/ws1/%61pproval-token',
      '/api/creators/ws1/agency/clips/c1/APPROVAL-TOKEN',
      '/api/creators/ws1/agency/clips/c1/approval-token/',
    ]) {
      expect(auth({ method: 'POST', path: p, presentedToken: 'tokB-1234567890ab' }).allowed, p).toBe(false);
      expect(auth({ method: 'POST', path: p, presentedToken: 'tokA-1234567890ab' }).allowed, p).toBe(true);
    }
    // Delete-workspace is owner-only; deleting a sub-resource is editor work.
    expect(auth({ method: 'DELETE', path: '/api/creators/ws1', presentedToken: 'tokB-1234567890ab' }).allowed).toBe(false);
    expect(auth({ method: 'DELETE', path: '/api/creators/ws1/materials/m1', presentedToken: 'tokB-1234567890ab' }).allowed).toBe(true);
    // Viewer stays read-only under untrimmed/lowercase methods.
    expect(auth({ method: ' post ', path: '/api/creators/ws1/materials', presentedToken: 'tokV-1234567890ab' }).allowed).toBe(false);
    expect(auth({ method: 'get', presentedToken: 'tokV-1234567890ab' }).allowed).toBe(true);
    expect(auth({ method: 'GE T', presentedToken: 'tokA-1234567890ab' }).allowed).toBe(false);
  });
  test('path workspace is authoritative: missing/mismatched caller id cannot widen access', () => {
    expect(auth({ method: 'POST', workspaceId: null }).allowed).toBe(false); // no token, scoped path
    expect(auth({ method: 'POST', workspaceId: null, presentedToken: 'tokB-1234567890ab' }).allowed).toBe(true); // derived from path
    expect(auth({ presentedToken: 'tokA-1234567890ab', workspaceId: 'ws2' }).allowed).toBe(false); // mismatch
    expect(auth({ presentedToken: 'tokA-1234567890ab', path: '/api/creators/ws2', workspaceId: 'ws2' }).allowed).toBe(false); // non-member
  });
  test('exemptions survive normalization but cannot be smuggled', () => {
    expect(auth({ path: '/api/review/ws1/clip1', workspaceId: null }).allowed).toBe(true);
    expect(auth({ path: '/api/%72eview/ws1/clip1', workspaceId: null }).allowed).toBe(true);
    expect(auth({ path: '/api/health/live', workspaceId: null }).allowed).toBe(true);
    expect(auth({ method: 'POST', path: '/api/creators/ws1/agency/clips/c1/decision' }).allowed).toBe(true); // capability-scoped
    expect(auth({ method: 'POST', path: '/api/creators/ws1/agency/clips/c1/%64ecision' }).allowed).toBe(true);
    expect(auth({ method: 'GET', path: '/api/creators/ws1/agency/clips/c1/decision' }).allowed).toBe(false); // GET is not the decision route
    expect(auth({ path: '/api/creatorsXYZ', workspaceId: null }).allowed).toBe(true); // not a creators route
  });
});

describe('batch38 workspaceIdentity config duplicates fail closed', () => {
  test('duplicate token: dropped for both users, config invalid, workspace routes closed', () => {
    const dup = parseIdentityConfig({
      PROOFCUT_USER_TOKENS: 'alice:tokA-1234567890ab,bob:tokB-1234567890ab,carol:tokA-1234567890ab',
      PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner;ws1:bob:editor',
    });
    expect(dup.errors?.length).toBeGreaterThan(0);
    expect(resolveIdentity(dup, 'tokA-1234567890ab')).toBeNull();
    expect(resolveIdentity(dup, 'tokB-1234567890ab')).toBe('bob');
    expect(identityConfigured(dup)).toBe(true);
    const v = authorizeIdentity({ cfg: dup, presentedToken: 'tokB-1234567890ab', method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' });
    expect(v.allowed).toBe(false);
    if (!v.allowed) expect(v.code).toBe('IDENTITY_CONFIG_INVALID');
    // Health/review exemptions still work so the box stays diagnosable.
    expect(authorizeIdentity({ cfg: dup, method: 'GET', path: '/api/health/live', workspaceId: null }).allowed).toBe(true);
  });
  test('duplicate user and duplicate membership are dropped, never last-wins', () => {
    const dupUser = parseIdentityConfig({
      PROOFCUT_USER_TOKENS: 'alice:tok1-1234567890ab,alice:tok2-1234567890ab',
      PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner',
    });
    expect(resolveIdentity(dupUser, 'tok1-1234567890ab')).toBeNull();
    expect(resolveIdentity(dupUser, 'tok2-1234567890ab')).toBeNull();
    const dupMember = parseIdentityConfig({
      PROOFCUT_USER_TOKENS: 'bob:tokB-1234567890ab',
      PROOFCUT_WORKSPACE_MEMBERS: 'ws1:bob:editor;ws1:bob:viewer',
    });
    expect(dupMember.errors?.length).toBeGreaterThan(0);
    expect(roleFor(dupMember, 'ws1', 'bob')).toBeNull(); // not silently viewer (or editor)
  });
  test('malformed / members-only config counts as configured (no legacy fallback)', () => {
    for (const env of [
      { PROOFCUT_USER_TOKENS: 'not-a-pair' },
      { PROOFCUT_USER_TOKENS: 'alice:' },
      { PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:owner' },
      { PROOFCUT_USER_TOKENS: 'alice:tokA-1234567890ab', PROOFCUT_WORKSPACE_MEMBERS: 'ws1:ghost:owner' },
      { PROOFCUT_USER_TOKENS: 'alice:tokA-1234567890ab', PROOFCUT_WORKSPACE_MEMBERS: 'ws1:alice:superuser' },
    ]) {
      const c = parseIdentityConfig(env);
      expect(c.errors?.length, JSON.stringify(env)).toBeGreaterThan(0);
      expect(identityConfigured(c)).toBe(true);
      expect(authorizeIdentity({ cfg: c, presentedToken: 'tokA-1234567890ab', method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' }).allowed).toBe(false);
    }
    const empty = parseIdentityConfig({});
    expect(empty.errors).toEqual([]);
    expect(identityConfigured(empty)).toBe(false);
    expect(authorizeIdentity({ cfg: empty, method: 'GET', path: '/api/creators/ws1', workspaceId: 'ws1' }).allowed).toBe(true);
  });
  test('hand-built config with a shared token hash resolves to nobody', () => {
    const hash = createHash('sha256').update('shared').digest('hex');
    const manual = { tokenHashes: new Map([['alice', hash], ['carol', hash]]), memberships: new Map() };
    expect(resolveIdentity(manual, 'shared')).toBeNull();
  });
});

const client = (id: string, revoked = false) => ({
  id, name: id,
  authorization: {
    authorisedBy: id, platforms: ['youtube'], expiresAt: '2027-06-01',
    attestedAt: '2026-12-01T00:00:00Z',
    ...(revoked ? { revokedAt: '2026-12-11T09:00:00Z', revokedBy: id } : {}),
  },
});
const wsWith = (clips: unknown[], file = 'out.mp4', extra: Record<string, unknown> = {}) => ({
  agencyClients: [client('c1'), client('c2', true)],
  agencyClipDrafts: clips,
  uploadReels: [{ id: 'r1', clip: { outputFilename: file } }],
  materials: [], reelRuns: [], ...extra,
}) as never;
const approved = { id: 'clip1', clientId: 'c1', status: 'approved', platform: 'youtube', uploadReelId: 'r1' };

describe('batch38 deliveryAuth filename gate', () => {
  test('empty/traversal/encoded/ADS/extensionless names fail closed, never cacheable', () => {
    for (const f of ['', '   ', '../../etc/passwd', '..\\..\\etc\\passwd', '/etc/passwd',
      'sub/out.mp4', 'out.mp4:evil', 'out%2emp4', 'out%252emp4', 'passwd', '.mp4', 'out.']) {
      const v = deliveryGate(wsWith([]), f, NOW);
      expect(v.ok, f).toBe(false);
      expect(v.cacheControl, f).toBe('no-store');
      expect(deliveryFilenameProblem(f), f).not.toBeNull();
    }
    expect(deliveryGate(wsWith([]), 'personal.mp4', NOW)).toMatchObject({ ok: true, agencyLinked: false });
  });
  test('NFD request hits the NFC-linked clip (approved serves no-store, draft blocks)', () => {
    const nfd = 'cafe\u0301.mp4';
    expect(normalizeDeliveryFilename(nfd)).toBe('café.mp4');
    expect(deliveryGate(wsWith([approved], 'café.mp4'), nfd, NOW))
      .toMatchObject({ ok: true, agencyLinked: true, cacheControl: 'no-store' });
    const draft = { ...approved, status: 'draft' };
    expect(deliveryGate(wsWith([draft], 'café.mp4'), nfd, NOW).ok).toBe(false);
    // Stored refs in NFD / encoded URL form match an NFC request too.
    expect(findLinkedAgencyClips(wsWith([approved], nfd), 'café.mp4').length).toBe(1);
  });
  test('duplicate linked clips block ambiguous even when both look approved', () => {
    const revokedSecond = wsWith([approved, { ...approved, id: 'clip2', clientId: 'c2' }]);
    const v = deliveryGate(revokedSecond, 'out.mp4', NOW);
    expect(v).toMatchObject({ ok: false, code: 'AMBIGUOUS_DELIVERY_LINK', cacheControl: 'no-store' });
    const bothApproved = wsWith([approved, { ...approved, id: 'clip2' }]);
    expect(deliveryGate(bothApproved, 'OUT.MP4', NOW).ok).toBe(false);
    expect(deliveryGate(wsWith([approved]), 'out.mp4', NOW).ok).toBe(true);
  });
  test('conflicting duplicate manifests block; corrupt workspace/clock fail closed', () => {
    const manifest = (fp: string) => ({ outputFilename: 'out.mp4', fingerprint: fp, outputSha256: fp, assets: [] });
    const conflict = wsWith([], 'out.mp4', {
      reelRuns: [{ lastExport: { manifest: manifest('a'.repeat(64)) } }, { lastExport: { manifest: manifest('b'.repeat(64)) } }],
    });
    expect(deliveryGate(conflict, 'out.mp4', NOW)).toMatchObject({ ok: false, code: 'AMBIGUOUS_DELIVERY_LINK' });
    expect(deliveryGate({ agencyClipDrafts: 'corrupt' } as never, 'out.mp4', NOW))
      .toMatchObject({ ok: false, status: 503, code: 'WORKSPACE_UNREADABLE' });
    expect(deliveryGate(wsWith([]), 'out.mp4', new Date(NaN)).ok).toBe(false);
    expect(deliveryGate(null, 'out.mp4', NOW)).toMatchObject({ ok: false, status: 503 });
  });
});

describe('batch38 resolveDeliveryFile containment', () => {
  test('symlink escape refused, internal symlink canonicalized, variants resolved', () => {
    const td = fs.mkdtempSync(path.join(os.tmpdir(), 'b38-deliv-'));
    try {
      const real = fs.realpathSync(td);
      fs.writeFileSync(path.join(td, 'out.mp4'), 'x');
      fs.writeFileSync(path.join(td, 'cafe\u0301.mp4'), 'y'); // NFD on disk
      fs.symlinkSync('/etc/hostname', path.join(td, 'escape.mp4'));
      fs.symlinkSync(path.join(td, 'out.mp4'), path.join(td, 'alias.mp4'));
      fs.mkdirSync(path.join(td, 'dir.mp4'));
      expect(resolveDeliveryFile(td, 'escape.mp4')).toBeNull();
      expect(resolveDeliveryFile(td, 'alias.mp4')).toBe(path.join(real, 'out.mp4'));
      expect(resolveDeliveryFile(td, 'OUT.MP4')).toBe(path.join(real, 'out.mp4'));
      expect(resolveDeliveryFile(td, 'out.mp4.')).toBe(path.join(real, 'out.mp4'));
      expect(resolveDeliveryFile(td, 'café.mp4')).toBe(path.join(real, 'cafe\u0301.mp4'));
      expect(resolveDeliveryFile(td, 'dir.mp4')).toBeNull();
      expect(resolveDeliveryFile(td, 'missing.mp4')).toBeNull();
      for (const f of ['', '../../etc/passwd', 'out%2emp4', 'out.mp4:evil', 'sub/out.mp4']) {
        expect(resolveDeliveryFile(td, f), f).toBeNull();
      }
      // Ambiguous casing on a case-sensitive fs resolves to nothing.
      fs.writeFileSync(path.join(td, 'Case.mp4'), '1');
      fs.writeFileSync(path.join(td, 'CASE.mp4'), '2');
      expect(resolveDeliveryFile(td, 'case.mp4')).toBeNull();
      expect(resolveDeliveryFile(td, 'Case.mp4')).toBe(path.join(real, 'Case.mp4'));
    } finally { fs.rmSync(td, { recursive: true, force: true }); }
  });
});
