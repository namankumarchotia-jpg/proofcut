import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canBuildFootageDraft,
  checkAuthorization,
  decideAgencyClip,
  nextImportStatus,
  normalizeInstagramHandle,
  normalizeYouTubeChannel,
  oauthConfigStatus,
  validateAgencyClientInput,
  validateClipSegment,
} from './agencyClients';
import type { AgencyClientRecord } from '../types/studio';

const NOW = new Date('2026-12-08T12:00:00Z');

function clientWith(auth: AgencyClientRecord['authorization']): AgencyClientRecord {
  return {
    id: 'agency-client-1',
    name: 'Test Creator',
    youtubeChannel: '@testcreator',
    instagramHandle: 'test.creator',
    campaignName: 'December push',
    authorization: auth,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
  };
}

const activeAuth = {
  authorisedBy: 'Test Creator',
  platforms: ['youtube', 'instagram'] as const,
  expiresAt: '2027-01-31',
  attestedAt: NOW.toISOString(),
};

describe('agency client validation', () => {
  it('accepts a client with authorization and normalizes handles', () => {
    const out = validateAgencyClientInput(
      {
        name: 'Test Creator',
        youtubeChannel: 'https://www.youtube.com/@testcreator',
        instagramHandle: 'https://www.instagram.com/test.creator/',
        campaignName: 'December push',
        authorization: {
          authorisedBy: 'Test Creator',
          platforms: ['youtube', 'instagram'],
          expiresAt: '2027-01-31',
        },
      },
      NOW.toISOString()
    );
    assert.equal(out.ok, true);
    assert.equal(out.client?.youtubeChannel, '@testcreator');
    assert.equal(out.client?.instagramHandle, 'test.creator');
    assert.equal(out.client?.authorization?.attestedAt, NOW.toISOString());
  });

  it('rejects missing name, missing channels, and incomplete authorization', () => {
    const out = validateAgencyClientInput(
      { name: '', authorization: { authorisedBy: '', platforms: [], expiresAt: 'soon' } },
      NOW.toISOString()
    );
    assert.equal(out.ok, false);
    assert.ok(out.errors.length >= 4);
  });

  it('normalizes handle forms', () => {
    assert.equal(normalizeInstagramHandle('@some.creator'), 'some.creator');
    assert.equal(normalizeInstagramHandle('not a handle!'), '');
    assert.equal(normalizeYouTubeChannel('@somechannel'), '@somechannel');
    assert.equal(
      normalizeYouTubeChannel('https://www.youtube.com/channel/UC1234567890abc'),
      'https://www.youtube.com/channel/UC1234567890abc'
    );
  });
});

describe('authorization gate', () => {
  it('blocks when no authorization is on file', () => {
    const verdict = checkAuthorization(clientWith(null), 'youtube', NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.state, 'missing');
  });

  it('blocks expired authorization, allows expiry day itself', () => {
    const expired = checkAuthorization(
      clientWith({ ...activeAuth, platforms: [...activeAuth.platforms], expiresAt: '2026-12-07' }),
      'youtube',
      NOW
    );
    assert.equal(expired.ok, false);
    assert.equal(expired.state, 'expired');
    const lastDay = checkAuthorization(
      clientWith({ ...activeAuth, platforms: [...activeAuth.platforms], expiresAt: '2026-12-08' }),
      'youtube',
      NOW
    );
    assert.equal(lastDay.ok, true);
  });

  it('enforces platform scope', () => {
    const ytOnly = clientWith({ ...activeAuth, platforms: ['youtube'] });
    assert.equal(checkAuthorization(ytOnly, 'youtube', NOW).ok, true);
    const ig = checkAuthorization(ytOnly, 'instagram', NOW);
    assert.equal(ig.ok, false);
    assert.equal(ig.state, 'platform_not_covered');
    assert.equal(checkAuthorization(ytOnly, 'upload', NOW).ok, true);
  });
});

describe('clip segment validation', () => {
  it('requires start before end', () => {
    assert.equal(validateClipSegment(30, 10).ok, false);
    assert.equal(validateClipSegment(10, 10).ok, false);
    assert.equal(validateClipSegment(undefined, 10).ok, false);
  });

  it('rejects segments beyond known duration', () => {
    const out = validateClipSegment(80, 95, 90);
    assert.equal(out.ok, false);
    assert.match(out.error ?? '', /90s long/);
  });

  it('accepts a valid segment and warns on long ones', () => {
    const ok = validateClipSegment(65, 90, 600);
    assert.equal(ok.ok, true);
    assert.equal(ok.durationSec, 25);
    const long = validateClipSegment(0, 90, 600);
    assert.equal(long.ok, true);
    assert.ok(long.warnings.length > 0);
  });
});

describe('import status state machine', () => {
  it('metadata-only cannot build a footage draft without a file', () => {
    const out = canBuildFootageDraft({ importStatus: 'metadata_only' }, false);
    assert.equal(out.ok, false);
    assert.equal(out.mode, 'clip_plan');
    assert.equal(canBuildFootageDraft({ importStatus: 'import_pending' }, false).ok, false);
  });

  it('supplied file unlocks footage draft', () => {
    assert.equal(canBuildFootageDraft({ importStatus: 'metadata_only' }, true).ok, true);
    assert.equal(canBuildFootageDraft({ importStatus: 'file_supplied' }, false).ok, true);
  });

  it('transitions never downgrade a built draft', () => {
    assert.equal(nextImportStatus('metadata_only', 'oauth_connected'), 'import_pending');
    assert.equal(nextImportStatus('import_pending', 'file_supplied'), 'file_supplied');
    assert.equal(nextImportStatus('file_supplied', 'draft_built'), 'draft_built');
    assert.equal(nextImportStatus('draft_built', 'file_supplied'), 'draft_built');
  });
});

describe('two-stage client approval', () => {
  it('internal approval precedes client approval', () => {
    assert.deepEqual(
      decideAgencyClip({ status: 'pending_internal_approval' }, 'internal', 'approve'),
      { ok: true, status: 'pending_client_approval' }
    );
    assert.equal(
      decideAgencyClip({ status: 'pending_internal_approval' }, 'client', 'approve').ok,
      false
    );
    assert.deepEqual(
      decideAgencyClip({ status: 'pending_client_approval' }, 'client', 'approve'),
      { ok: true, status: 'approved' }
    );
    assert.equal(
      decideAgencyClip({ status: 'pending_client_approval' }, 'internal', 'approve').ok,
      false
    );
  });

  it('clip plans cannot be approved; rejected/approved are terminal', () => {
    assert.equal(decideAgencyClip({ status: 'clip_plan' }, 'internal', 'approve').ok, false);
    assert.equal(decideAgencyClip({ status: 'rejected' }, 'client', 'approve').ok, false);
    assert.equal(decideAgencyClip({ status: 'approved' }, 'client', 'rework').ok, false);
    assert.deepEqual(
      decideAgencyClip({ status: 'pending_client_approval' }, 'client', 'rework'),
      { ok: true, status: 'rework_requested' }
    );
  });
});

describe('OAuth config detection', () => {
  it('reports not connected with exact missing secret names, no values', () => {
    const out = oauthConfigStatus({ YOUTUBE_API_KEY: 'present-but-not-oauth' });
    const yt = out.find((p) => p.platform === 'youtube');
    assert.equal(yt?.configured, false);
    assert.deepEqual(yt?.missingSecrets, [
      'YOUTUBE_OAUTH_CLIENT_ID',
      'YOUTUBE_OAUTH_CLIENT_SECRET',
    ]);
    assert.match(yt?.statusLine ?? '', /not connected/);
    const ig = out.find((p) => p.platform === 'instagram');
    assert.deepEqual(ig?.missingSecrets, ['META_APP_ID', 'META_APP_SECRET']);
    assert.ok(!JSON.stringify(out).includes('present-but-not-oauth'));
  });

  it('configured only when both secrets present, still no account claimed', () => {
    // Batch 67 flip: 1-char values no longer read configured
    // (batch66 hunt) — plausible-length secrets are required.
    const out = oauthConfigStatus({
      YOUTUBE_OAUTH_CLIENT_ID: 'yt-client-id-123456',
      YOUTUBE_OAUTH_CLIENT_SECRET: 'yt-client-secret-123456',
      META_APP_ID: 'meta-app-id-123456',
    });
    assert.equal(out.find((p) => p.platform === 'youtube')?.configured, true);
    assert.match(
      out.find((p) => p.platform === 'youtube')?.statusLine ?? '',
      /No account is connected until a creator grants access/
    );
    assert.equal(out.find((p) => p.platform === 'instagram')?.configured, false);
  });
});

describe('batch32 agency fail-closed source fixes', () => {
  it('unknown status/actor/action can never approve', async () => {
    const { decideAgencyClip: decide } = await import('./agencyClients');
    assert.equal(decide({ status: 'whatever' } as never, 'client', 'approve').ok, false);
    assert.equal(decide(null as never, 'client', 'approve').ok, false);
    assert.equal(decide({ status: 'pending_client_approval' }, 'nobody' as never, 'approve').ok, false);
    assert.equal(decide({ status: 'pending_client_approval' }, 'client', 'whatever' as never).ok, false);
  });

  it('authorization: invalid clock, string platforms, Feb-31, junk revocation, missing authoriser all block', () => {
    const base = { ...activeAuth, platforms: [...activeAuth.platforms] };
    assert.equal(checkAuthorization(clientWith(base), 'youtube', new Date('junk')).state, 'invalid');
    assert.equal(
      checkAuthorization(clientWith({ ...base, platforms: 'youtube' as never }), 'tube' as never, NOW).ok,
      false
    );
    assert.equal(
      checkAuthorization(clientWith({ ...base, expiresAt: '2099-02-31' }), 'youtube', NOW).state,
      'invalid'
    );
    assert.equal(
      checkAuthorization(clientWith({ ...base, revokedAt: 'garbage' }), 'youtube', NOW).ok,
      false
    );
    assert.equal(
      checkAuthorization(clientWith({ ...base, authorisedBy: '' }), 'youtube', NOW).ok,
      false
    );
    assert.equal(checkAuthorization(clientWith(base), 'youtube', NOW).ok, true);
  });

  it('intake: expired/Feb-31/junk dates and fake-host identity refused; attestedAt preserved on round-trip', () => {
    const auth = { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2027-06-01' };
    assert.equal(validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { ...auth, expiresAt: '2020-01-01' } },
      NOW.toISOString()).ok, false);
    assert.equal(validateAgencyClientInput(
      { name: 'C', youtubeChannel: 'https://fakeyoutube.com/@creator' }, NOW.toISOString()).ok, false);
    assert.equal(validateAgencyClientInput(
      { name: 'C', instagramHandle: 'https://instagram.com/p/ABC123' }, NOW.toISOString()).ok, false);
    assert.equal(validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { ...auth, platforms: ['youtube', 'tiktok'] } },
      NOW.toISOString()).ok, false);
    const roundTrip = validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { ...auth, attestedAt: '2026-01-01T00:00:00Z' } },
      NOW.toISOString());
    assert.equal(roundTrip.ok, true);
    assert.equal(roundTrip.client?.authorization?.attestedAt, '2026-01-01T00:00:00Z');
    const noAuth = validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator' }, NOW.toISOString());
    assert.equal(noAuth.ok, true);
    assert.ok(noAuth.warnings.length > 0);
  });

  it('segment: no coercion, corrupt known duration blocks, absent duration warns unmeasured', () => {
    assert.equal(validateClipSegment(null, true, NaN).ok, false);
    assert.equal(validateClipSegment(0, 9999, NaN).ok, false);
    assert.equal(validateClipSegment('5', 9, 30).ok, false);
    const unmeasured = validateClipSegment(1, 9);
    assert.equal(unmeasured.ok, true);
    assert.match(unmeasured.warnings.join(' '), /unmeasured/);
  });
});

describe('batch41 agency fail-closed source fixes', () => {
  it('future attestation and implausible expiry horizon never active or stored', () => {
    const future = clientWith({
      authorisedBy: 'C', platforms: ['youtube'],
      expiresAt: '9999-12-31', attestedAt: '2999-01-01T00:00:00Z',
    });
    assert.equal(checkAuthorization(future, 'youtube', NOW).ok, false);
    const intake = validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2027-06-01', attestedAt: '2999-01-01T00:00:00Z' } },
      NOW.toISOString());
    assert.equal(intake.ok, false);
    assert.equal(normalizeInstagramHandle('a..b'), '');
    assert.equal(oauthConfigStatus({ YOUTUBE_OAUTH_CLIENT_ID: 'false', YOUTUBE_OAUTH_CLIENT_SECRET: 'TODO' })[0].configured, false);
    assert.equal(nextImportStatus('metadata_only', 'draft_built'), 'metadata_only');
    assert.equal(nextImportStatus('metadata_only', 'draft_built', { fileSupplied: true }), 'draft_built');
  });
});
