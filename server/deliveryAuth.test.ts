import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deliveryGate, findLinkedAgencyClip } from './deliveryAuth';
import { buildExportManifest, manifestGate } from './exportManifest';

const NOW = new Date('2026-12-11T12:00:00Z');
function ws(status: string, revoked = false) {
  return {
    agencyClients: [{
      id: 'c1', name: 'Creator One',
      authorization: {
        authorisedBy: 'Creator One', platforms: ['youtube'], expiresAt: '2027-06-01',
        attestedAt: '2026-12-01T00:00:00Z',
        ...(revoked ? { revokedAt: '2026-12-11T09:00:00Z', revokedBy: 'Creator One' } : {}),
      },
    }],
    agencyClipDrafts: [{ id: 'clip1', clientId: 'c1', status, platform: 'youtube', uploadReelId: 'r1' }],
    uploadReels: [{ id: 'r1', clip: { mediaUrl: '/api/creators/x/media/out.mp4', outputFilename: 'out.mp4', audioUrl: '/api/creators/x/audio/out.mp3' } }],
  };
}

describe('central delivery authorization', () => {
  it('unlinked personal files pass with private cache', () => {
    const v = deliveryGate(ws('approved'), 'other.mp4', NOW);
    assert.equal(v.ok, true); assert.equal(v.agencyLinked, false);
    assert.match(v.cacheControl, /private/);
  });
  it('agency file blocked before both approvals on every route name', () => {
    for (const f of ['out.mp4', 'out.mp3']) {
      const v = deliveryGate(ws('pending_client_approval'), f, NOW);
      assert.equal(v.ok, false, f); assert.equal(v.code, 'EXPORT_GATE_BLOCKED');
      assert.equal(v.cacheControl, 'no-store');
    }
  });
  it('approved agency file passes but is never cacheable', () => {
    const v = deliveryGate(ws('approved'), 'out.mp4', NOW);
    assert.equal(v.ok, true); assert.equal(v.cacheControl, 'no-store');
  });
  it('revocation blocks direct delivery immediately', () => {
    assert.equal(deliveryGate(ws('approved', true), 'out.mp4', NOW).ok, false);
  });
  it('finds linked clip by output filename', () => {
    assert.equal(findLinkedAgencyClip(ws('approved'), 'out.mp4')?.id, 'clip1');
    assert.equal(findLinkedAgencyClip(null, 'out.mp4'), null);
  });
});

describe('export manifest rights/QA', () => {
  const qa = [{ id: 'dimensions', label: 'Frame size', status: 'pass' as const, measuredValue: '1080x1920' }];
  it('agency manifest blocks unknown licence; personal warns', () => {
    const entries: any = [{ id: 'a1', title: 'Clip A', origin: 'upload', source: 'user', licence: 'unknown', commercialAllowed: false, flags: [] }];
    const agency = buildExportManifest({ mode: 'agency', entries, qaChecks: qa, now: NOW });
    assert.equal(manifestGate(agency, entries).ok, false);
    const personal = buildExportManifest({ mode: 'personal', entries, qaChecks: qa, now: NOW });
    const v = manifestGate(personal, entries);
    assert.equal(v.ok, true); assert.ok(v.warnings.length > 0);
  });
  it('fingerprint is stable for same inputs', () => {
    const a = buildExportManifest({ mode: 'agency', entries: [], qaChecks: qa, now: NOW });
    const b = buildExportManifest({ mode: 'agency', entries: [], qaChecks: qa, now: NOW });
    assert.equal(a.fingerprint, b.fingerprint);
  });
});
