import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  agencyClipExportGate,
  auditCsvFilename,
  auditLogToCsv,
  checkAuthorization,
  validateAgencyClientInput,
} from './agencyClients';
import { agencyDecisionGate } from './approvalIntegrity';
import type { AgencyClientRecord, AuditEvent } from '../types/studio';

const NOW = new Date('2026-12-11T12:00:00Z');
function client(revoked: boolean): AgencyClientRecord {
  return {
    id: 'c1', name: 'Creator One', campaignName: 'Launch',
    createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    authorization: {
      authorisedBy: 'Creator One', platforms: ['youtube'],
      expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z',
      ...(revoked ? { revokedAt: '2026-12-11T09:00:00Z', revokedBy: 'Creator One' } : {}),
    },
  };
}

describe('agency revocation blocks clip/approval/export immediately', () => {
  it('revoked beats a future expiry date', () => {
    assert.equal(checkAuthorization(client(false), 'youtube', NOW).ok, true);
    const verdict = checkAuthorization(client(true), 'youtube', NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.state, 'revoked');
    assert.match(verdict.error!, /revoked.*blocked/i);
  });

  it('approved clip cannot be exported after revocation; can before', () => {
    const clip = { status: 'approved' as const, platform: 'youtube' as const };
    assert.equal(agencyClipExportGate(clip, client(false), NOW).ok, true);
    const blocked = agencyClipExportGate(clip, client(true), NOW);
    assert.equal(blocked.ok, false);
    assert.match(blocked.error!, /Export is blocked/);
    // Unapproved never exports even with valid authorization.
    assert.equal(
      agencyClipExportGate({ status: 'pending_client_approval', platform: 'youtube' }, client(false), NOW).ok,
      false
    );
  });

  it('approval gate blocks approve after revocation, still allows reject', () => {
    const clip = {
      id: 'clip1', clientId: 'c1', clientName: 'Creator One', libraryItemId: 'l1',
      platform: 'youtube' as const, sourceUrl: '', sourceTitle: 'Video',
      segmentStartSec: 0, segmentEndSec: 20, topic: 't', caption: 'c', status: 'pending_internal_approval' as const,
      authorizationSnapshot: { authorisedBy: 'Creator One', platforms: ['youtube' as const], expiresAt: '2027-06-01' },
      licenceNote: 'n', honestyNotes: [], descriptionText: 'd', autoPublishEnabled: false as const,
      createdAt: '2026-12-01T00:00:00Z',
    };
    const reel = { lintPassed: true, blockingIssues: [], status: 'pending_approval' as const };
    const approve = agencyDecisionGate({ clip, client: client(true), linkedReel: reel, actor: 'internal', action: 'approve', now: NOW });
    assert.equal(approve.ok, false);
    assert.match(approve.error!, /revoked/i);
    const reject = agencyDecisionGate({ clip, client: client(true), linkedReel: reel, actor: 'internal', action: 'reject', now: NOW });
    assert.equal(reject.ok, true, 'stopping is always permitted');
  });

  it('revocation round-trips through client validation (existing PUT path)', () => {
    const v = validateAgencyClientInput(
      {
        name: 'Creator One', youtubeChannel: '@creatorone', campaignName: 'Launch',
        authorization: {
          authorisedBy: 'Creator One', platforms: ['youtube'], expiresAt: '2027-06-01',
          revokedAt: '2026-12-11T09:00:00Z', revokedBy: 'Creator One',
        },
      },
      NOW.toISOString()
    );
    assert.equal(v.ok, true);
    assert.equal(v.client?.authorization?.revokedAt, '2026-12-11T09:00:00Z');
  });
});

describe('audit-log CSV export', () => {
  const events: AuditEvent[] = [
    { id: '2', timestamp: '2026-12-11T10:00:00Z', stage: 'Agency', action: 'Built clip, "final" cut', why: 'line1\nline2', evidence: 'https://example.com/v', model: 'm', costUsd: 0.01, costInr: 0.9 },
    { id: '1', timestamp: '2026-12-11T09:00:00Z', stage: 'Agency', action: '=SUM(A1:A9) injected', why: 'w', evidence: 'e', costUsd: 0, costInr: 0 },
  ];

  it('chronological, RFC4180-quoted, formula-injection guarded', () => {
    const csv = auditLogToCsv(events);
    const lines = csv.split('\r\n');
    assert.equal(lines[0], 'timestamp,stage,action,why,evidence,model,cost_usd,cost_inr,prev_hash,hash');
    assert.ok(lines[1].startsWith('2026-12-11T09:00:00Z'), 'oldest first');
    assert.ok(csv.includes("'=SUM(A1:A9) injected"), 'formula cell neutralised');
    assert.ok(csv.includes('"Built clip, ""final"" cut"'), 'comma+quotes escaped');
    assert.ok(csv.includes('"line1\nline2"'), 'embedded newline quoted');
    assert.ok(csv.endsWith('\r\n'));
  });

  it('empty log still exports a header; filename is safe', () => {
    assert.equal(auditLogToCsv([]).trim(), 'timestamp,stage,action,why,evidence,model,cost_usd,cost_inr,prev_hash,hash');
    assert.equal(auditCsvFilename('ws/../evil', '2026-12-11T00:00:00Z'), 'proofcut-audit-wsevil-2026-12-11.csv');
  });
});

describe('batch40 audit CSV: corrupt rows degrade disclosed, formula guard robust', () => {
  it('never throws on corrupt log/rows; NaN/Infinity/absurd costs export unknown', async () => {
    const { auditLogToCsvDetailed } = await import('./agencyClients');
    for (const bad of [null, undefined, 'abc', 42, {}]) {
      const out = auditLogToCsvDetailed(bad);
      assert.equal(out.degraded, true, String(bad));
      assert.equal(out.eventCount, 0);
      assert.ok(out.csv.includes('CORRUPT_AUDIT_RECORD'));
      assert.ok(!/\bNaN\b|\bInfinity\b/.test(out.csv));
    }
    const rows = auditLogToCsvDetailed([null, 42, 'x', []]);
    assert.equal(rows.eventCount, 4);
    assert.equal(rows.degraded, true);
    const ev = { timestamp: '2026-12-14T00:00:00Z', stage: 's', action: 'a', why: 'w', evidence: 'e', costUsd: NaN, costInr: Infinity };
    const out = auditLogToCsvDetailed([ev, { ...ev, costUsd: 1e308, costInr: -5 }]);
    assert.ok(out.csv.includes('unknown,unknown'));
    assert.ok(!/\bNaN\b|\bInfinity\b|1e\+308/.test(out.csv));
    assert.ok(out.csv.includes('export note: corrupt cost exported as unknown'));
    assert.equal(out.degraded, true);
  });

  it('formula guard sees through pad/invisible/bidi and covers + - @ | % DDE fullwidth', async () => {
    const { auditLogToCsvDetailed } = await import('./agencyClients');
    const starters = [
      '=cmd', '+cmd', '-cmd', '@SUM(1)', '|calc', '%calc',
      '  =cmd', '\t=cmd', '\r=cmd', '\u00a0=cmd', '\u2003=cmd',
      '\u200b=cmd', '\u202e=cmd', '\ufeff=cmd', '\u2060+cmd',
      'cmd|calc', 'MSEXCEL|calc', '＝cmd', '＋cmd', '＠SUM(1)',
    ];
    for (const action of starters) {
      const out = auditLogToCsvDetailed([
        { timestamp: '2026-12-14T00:00:00Z', stage: 's', action, why: 'w', evidence: 'e', costUsd: 0, costInr: 0 },
      ]);
      const row = out.csv.split('\r\n')[1];
      assert.ok(!/[\u200b\u202e\ufeff\u2060]/.test(out.csv), JSON.stringify(action));
      assert.ok(row.includes("'"), `${JSON.stringify(action)} neutralised: ${row}`);
      assert.equal(out.degraded, true, JSON.stringify(action));
    }
    // Clean row stays byte-identical shape, not degraded.
    const clean = auditLogToCsvDetailed([
      { timestamp: '2026-12-14T00:00:00Z', stage: 'Agency', action: 'approved', why: 'checked', evidence: 'e', costUsd: 0.1, costInr: 8.5 },
    ]);
    assert.equal(clean.degraded, false);
    assert.ok(clean.csv.includes('2026-12-14T00:00:00Z,Agency,approved,checked,e,,0.1,8.5,,'));
  });
});
