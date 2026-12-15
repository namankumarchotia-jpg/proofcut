// Batch 36 child A — BATCH35_OWNER_FIXES item 1 fixed at the source:
// creatorReviewGate + agencyApprovalToken fail closed on corrupt
// expiry/clock/fingerprint/platform/record shapes, issuance rejects
// empty ids and out-of-range ttl, and verification never throws.
// Legit flows (live link, legacy dual-verify, unbound legacy preview,
// explicit upload scope) must keep passing. Local only, dry.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  APPROVAL_TOKEN_MAX_TTL_MS, APPROVAL_TOKEN_MIN_TTL_MS,
  hashToken, issueApprovalToken, verifyApprovalToken,
} from './agencyApprovalToken';
import { creatorReviewGate, invalidateClientApprovalTokens } from './creatorReviewGate';

// Batch 76 flip: token/gate clocks must be near real time (a past
// clock revived expired tokens), so the fixture clock is dynamic
// instead of a fixed December date that ages into a forged clock.
const NOW = new Date();
const EXPECT = { clientId: 'c1', clipId: 'clip1' };

describe('batch36a agencyApprovalToken issue', () => {
  test('legit issue: default + boundary ttl, hash-only record', () => {
    const issued = issueApprovalToken({ ...EXPECT, now: NOW });
    expect(issued.record.clientId).toBe('c1');
    expect(issued.record.clipId).toBe('clip1');
    expect(issued.record.tokenHash).toBe(hashToken(issued.token));
    expect(issued.record.tokenHash).not.toContain(issued.token);
    expect(Date.parse(issued.record.expiresAt)).toBe(NOW.getTime() + 7 * 24 * 3600_000);
    expect(verifyApprovalToken(issued.record, issued.token, EXPECT, NOW).ok).toBe(true);
    const min = issueApprovalToken({ ...EXPECT, ttlMs: APPROVAL_TOKEN_MIN_TTL_MS, now: NOW });
    expect(Date.parse(min.record.expiresAt)).toBe(NOW.getTime() + APPROVAL_TOKEN_MIN_TTL_MS);
    const max = issueApprovalToken({ ...EXPECT, ttlMs: APPROVAL_TOKEN_MAX_TTL_MS, now: NOW });
    expect(Date.parse(max.record.expiresAt)).toBe(NOW.getTime() + APPROVAL_TOKEN_MAX_TTL_MS);
  });

  test('rejects empty/corrupt ids', () => {
    for (const bad of ['', '   ', 123, null, undefined, 'x'.repeat(129), 'a\u200bb']) {
      expect(() => issueApprovalToken({ clientId: bad as never, clipId: 'clip1', now: NOW })).toThrow();
      expect(() => issueApprovalToken({ clientId: 'c1', clipId: bad as never, now: NOW })).toThrow();
    }
    expect(() => issueApprovalToken(null as never)).toThrow();
    expect(() => issueApprovalToken(undefined as never)).toThrow();
  });

  test('rejects NaN/huge/out-of-range ttl and invalid clock', () => {
    for (const ttlMs of [NaN, Infinity, -Infinity, 0, -1, APPROVAL_TOKEN_MIN_TTL_MS - 1,
      APPROVAL_TOKEN_MAX_TTL_MS + 1, 100 * 365 * 24 * 3600_000, '7d' as never, null as never]) {
      expect(() => issueApprovalToken({ ...EXPECT, ttlMs, now: NOW })).toThrow();
    }
    expect(() => issueApprovalToken({ ...EXPECT, now: new Date(NaN) })).toThrow();
    expect(() => issueApprovalToken({ ...EXPECT, now: '2026-12-14' as never })).toThrow();
    expect(() => issueApprovalToken({ ...EXPECT, now: null as never })).toThrow();
  });
});

describe('batch36a agencyApprovalToken verify', () => {
  const issued = issueApprovalToken({ ...EXPECT, now: NOW });

  test('legit verify passes; wrong token/clip/used/expired still rejected', () => {
    expect(verifyApprovalToken(issued.record, issued.token, EXPECT, NOW)).toEqual({ ok: true });
    expect(verifyApprovalToken(issued.record, 'wrong-token', EXPECT, NOW).ok).toBe(false);
    expect(verifyApprovalToken(issued.record, issued.token, { clientId: 'c1', clipId: 'other' }, NOW).ok).toBe(false);
    expect(verifyApprovalToken({ ...issued.record, usedAt: NOW.toISOString() }, issued.token, EXPECT, NOW).ok).toBe(false);
    const after = new Date(Date.parse(issued.record.expiresAt) + 1);
    expect(verifyApprovalToken(issued.record, issued.token, EXPECT, after).ok).toBe(false);
  });

  test('garbage expiresAt fails closed (was ok:true forever)', () => {
    for (const expiresAt of ['garbage', '', '2027-01-01', '2027-01-01T00:00:00', null, undefined, 123, NaN]) {
      const v = verifyApprovalToken({ ...issued.record, expiresAt: expiresAt as never }, issued.token, EXPECT, NOW);
      expect(v.ok).toBe(false);
    }
  });

  test('NaN/invalid clock fails closed (was ok:true)', () => {
    for (const now of [new Date(NaN), null, 'now', 123]) {
      expect(verifyApprovalToken(issued.record, issued.token, EXPECT, now as never).ok).toBe(false);
    }
  });

  test('never throws on non-string presented / null record / corrupt shapes', () => {
    for (const presented of [123, null, undefined, {}, [], '', 'x'.repeat(513)]) {
      expect(() => verifyApprovalToken(issued.record, presented as never, EXPECT, NOW)).not.toThrow();
      expect(verifyApprovalToken(issued.record, presented as never, EXPECT, NOW).ok).toBe(false);
    }
    for (const record of [null, undefined, 'record', 42, []]) {
      expect(() => verifyApprovalToken(record as never, issued.token, EXPECT, NOW)).not.toThrow();
      expect(verifyApprovalToken(record as never, issued.token, EXPECT, NOW).ok).toBe(false);
    }
    for (const expectArg of [null, undefined, {}, { clientId: '', clipId: 'clip1' }]) {
      expect(verifyApprovalToken(issued.record, issued.token, expectArg as never, NOW).ok).toBe(false);
    }
    // Corrupt hash / present-but-garbage usedAt are spent, not unused.
    expect(verifyApprovalToken({ ...issued.record, tokenHash: 'garbage' }, issued.token, EXPECT, NOW).ok).toBe(false);
    expect(verifyApprovalToken({ ...issued.record, tokenHash: issued.record.tokenHash.toUpperCase() }, issued.token, EXPECT, NOW).ok).toBe(false);
    for (const usedAt of ['', null, 'garbage', 0]) {
      expect(verifyApprovalToken({ ...issued.record, usedAt: usedAt as never }, issued.token, EXPECT, NOW).ok).toBe(false);
    }
  });
});

function reviewFixture(mut: (ws: any, rec: any) => void = () => {}) {
  const issued = issueApprovalToken({ ...EXPECT, now: NOW });
  const record: any = {
    id: 'clip1', clientId: 'c1', platform: 'youtube', status: 'pending_client_approval',
    approvalTokenRecord: issued.record, internalApprovedFingerprint: 'fp-12345678',
  };
  const ws: any = {
    agencyClients: [{
      id: 'c1', name: 'Creator',
      authorization: { authorisedBy: 'Creator', platforms: ['youtube'], expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z' },
    }],
    agencyClipDrafts: [record],
  };
  mut(ws, record);
  return { ws, record, token: issued.token };
}
const gate = (f: ReturnType<typeof reviewFixture>, extra: Record<string, unknown> = {}) =>
  creatorReviewGate({ ws: f.ws, record: f.record, presentedToken: f.token, linkedReelFingerprint: 'fp-12345678', now: NOW, ...extra });

describe('batch36a creatorReviewGate legit flows', () => {
  test('live bound link passes; explicit upload scope passes any active authorization', () => {
    expect(gate(reviewFixture())).toEqual({ ok: true, status: 200 });
    const upload = reviewFixture((_w, r) => { r.platform = 'upload'; });
    expect(gate(upload).ok).toBe(true);
  });

  test('unbound legacy (no stored fingerprint) still previews', () => {
    const f = reviewFixture((_w, r) => { delete r.internalApprovedFingerprint; });
    expect(creatorReviewGate({ ws: f.ws, record: f.record, presentedToken: f.token, now: NOW }).ok).toBe(true);
  });

  test('legacy fingerprint dual-verifies only when safety-audited safe', () => {
    const f = reviewFixture((_w, r) => { r.internalApprovedFingerprint = 'legacy-fp'; });
    const base = { ws: f.ws, record: f.record, presentedToken: f.token, linkedReelFingerprint: 'v2-fp', legacyLinkedReelFingerprint: 'legacy-fp', now: NOW };
    expect(creatorReviewGate({ ...base, legacyBindingSafe: true }).ok).toBe(true);
    expect(creatorReviewGate({ ...base, legacyBindingSafe: false }).ok).toBe(false);
    expect(creatorReviewGate(base).ok).toBe(false);
  });

  test('revoked authorization and decided status still close the link', () => {
    const revoked = reviewFixture((w) => { w.agencyClients[0].authorization.revokedAt = '2026-12-14T09:00:00Z'; });
    expect(gate(revoked).ok).toBe(false);
    const decided = reviewFixture((_w, r) => { r.status = 'approved'; });
    expect(gate(decided).ok).toBe(false);
  });
});

describe('batch36a creatorReviewGate fail-closed fixes', () => {
  test('stored fingerprint with omitted current fingerprint fails (was ok:true)', () => {
    const f = reviewFixture();
    for (const linkedReelFingerprint of [undefined, null, '', '   ', 123]) {
      const v = creatorReviewGate({
        ws: f.ws, record: f.record, presentedToken: f.token,
        linkedReelFingerprint: linkedReelFingerprint as never, now: NOW,
      });
      expect(v.ok).toBe(false);
      expect(v.code).toBe('REVIEW_FINGERPRINT_UNVERIFIED');
    }
    // A legacy match does not rescue a missing current fingerprint.
    const legacy = reviewFixture((_w, r) => { r.internalApprovedFingerprint = 'legacy-fp'; });
    expect(creatorReviewGate({
      ws: legacy.ws, record: legacy.record, presentedToken: legacy.token,
      legacyLinkedReelFingerprint: 'legacy-fp', legacyBindingSafe: true, now: NOW,
    }).ok).toBe(false);
    // Changed current content and corrupt stored fingerprint also fail.
    expect(gate(reviewFixture(), { linkedReelFingerprint: 'fp-other999' }).code).toBe('REVIEW_CONTENT_CHANGED');
    for (const stored of ['', '   ', null, 123]) {
      const corrupt = reviewFixture((_w, r) => { r.internalApprovedFingerprint = stored; });
      expect(gate(corrupt).ok).toBe(false);
    }
  });

  test('missing/unknown platform gets no upload default (was ok:true)', () => {
    for (const platform of [undefined, null, '', 'tiktok', 'YOUTUBE', 123]) {
      const f = reviewFixture((_w, r) => { r.platform = platform; });
      const v = gate(f);
      expect(v.ok).toBe(false);
      expect(v.code).toBe('REVIEW_PLATFORM_INVALID');
    }
    // Instagram clip under a youtube-only authorization stays closed.
    const ig = reviewFixture((_w, r) => { r.platform = 'instagram'; });
    expect(gate(ig).ok).toBe(false);
  });

  test('orphan and duplicate records fail (orphan was ok:true)', () => {
    const orphan = reviewFixture((w) => { w.agencyClipDrafts = []; });
    expect(gate(orphan).ok).toBe(false);
    expect(gate(orphan).status).toBe(404);
    const noDrafts = reviewFixture((w) => { delete w.agencyClipDrafts; });
    expect(gate(noDrafts).ok).toBe(false);
    const dup = reviewFixture((w, r) => { w.agencyClipDrafts = [r, { ...r }]; });
    expect(gate(dup).code).toBe('REVIEW_RECORD_DUPLICATE');
    const dupOtherClient = reviewFixture((w, r) => { w.agencyClipDrafts = [r, { ...r, clientId: 'c2' }]; });
    expect(gate(dupOtherClient).ok).toBe(false);
    const dupClient = reviewFixture((w) => { w.agencyClients = [w.agencyClients[0], { ...w.agencyClients[0] }]; });
    expect(gate(dupClient).code).toBe('REVIEW_CLIENT_DUPLICATE');
    const noClient = reviewFixture((w) => { w.agencyClients = []; });
    expect(gate(noClient).ok).toBe(false);
  });

  test('stored draft is authoritative over a tampered supplied copy', () => {
    const f = reviewFixture((_w, r) => { r.status = 'approved'; });
    const tamperedCopy = { ...f.record, status: 'pending_client_approval' };
    expect(creatorReviewGate({
      ws: f.ws, record: tamperedCopy, presentedToken: f.token,
      linkedReelFingerprint: 'fp-12345678', now: NOW,
    }).ok).toBe(false);
    const g = reviewFixture();
    const wrongClientCopy = { ...g.record, clientId: 'someone-else' };
    expect(creatorReviewGate({
      ws: g.ws, record: wrongClientCopy, presentedToken: g.token,
      linkedReelFingerprint: 'fp-12345678', now: NOW,
    }).ok).toBe(false);
  });

  test('garbage token expiry / NaN clock / non-string token close the link, never throw', () => {
    const garbage = reviewFixture((_w, r) => { r.approvalTokenRecord = { ...r.approvalTokenRecord, expiresAt: 'garbage' }; });
    expect(gate(garbage).ok).toBe(false);
    const f = reviewFixture();
    expect(gate(f, { now: new Date(NaN) }).code).toBe('REVIEW_CLOCK_INVALID');
    expect(() => gate(f, { presentedToken: 123 })).not.toThrow();
    expect(gate(f, { presentedToken: 123 }).ok).toBe(false);
    expect(gate(f, { presentedToken: null }).ok).toBe(false);
  });

  test('corrupt gate input never throws', () => {
    for (const input of [null, undefined, {}, { ws: null, record: null }, { ws: {}, record: {} }]) {
      expect(() => creatorReviewGate(input as never)).not.toThrow();
      expect(creatorReviewGate(input as never).ok).toBe(false);
    }
  });

  test('revocation cascade tolerates corrupt drafts and empty clientId', () => {
    const f = reviewFixture((w) => { w.agencyClipDrafts = [null, 'junk', w.agencyClipDrafts[0]]; });
    expect(invalidateClientApprovalTokens(f.ws, 'c1')).toBe(1);
    expect(f.record.approvalTokenRecord).toBeUndefined();
    expect(invalidateClientApprovalTokens(f.ws, '')).toBe(0);
    expect(invalidateClientApprovalTokens(null, 'c1')).toBe(0);
    expect(invalidateClientApprovalTokens({}, 'c1')).toBe(0);
  });
});
