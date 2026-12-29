// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  strictAgencyAuthorization, strictAgencyClientIntake, strictAgencyDecision,
  strictAuditCsvFilename, strictClipSegment, strictGrounding429,
  strictGroundingDecision, strictGroundingRunRecord, strictInboxDraft,
  strictInboxQueueOrder, strictInboxTriage, strictSeamPlan,
} from './batch31Options';
import {
  auditCsvFilename, checkAuthorization, decideAgencyClip,
  normalizeInstagramHandle, normalizeYouTubeChannel,
  validateAgencyClientInput, validateClipSegment,
} from './agencyClients';
import { runDeterministicInboxTriage, sortInboxQueue, validateSafeInboxDraft } from './inboxTriage';
import { GroundingState, buildGroundingRunRecord, createMemoryGroundingStore } from './groundingPolicy';
import { seamPlan } from './seamLint';

const NOW = new Date('2026-12-14T00:00:00Z');
const CLIENT = {
  name: 'Creator',
  authorization: {
    authorisedBy: 'Creator', platforms: ['youtube'],
    expiresAt: '2027-06-01', attestedAt: '2026-12-14T00:00:00Z',
  },
};

describe('batch31 lane D options (batch32: defects fixed at source, guards deduped)', () => {
  test('agency source fixed: garbage status/clock/platform/Feb-31/segment fail closed', () => {
    expect(decideAgencyClip({ status: 'whatever' } as never, 'client', 'approve').ok).toBe(false);
    expect(decideAgencyClip({ status: 'pending_client_approval' }, 'nobody' as never, 'approve').ok).toBe(false);
    expect(decideAgencyClip({ status: 'pending_client_approval' }, 'client', 'whatever' as never).ok).toBe(false);
    expect(checkAuthorization(CLIENT as never, 'youtube', new Date('junk')).ok).toBe(false);
    expect(checkAuthorization(
      { name: 'C', authorization: { authorisedBy: 'C', platforms: 'youtube', expiresAt: '2099-01-01' } } as never,
      'tube' as never, NOW).ok).toBe(false);
    expect(checkAuthorization(
      { name: 'C', authorization: { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2099-02-31' } } as never,
      'youtube', new Date('2099-03-02T00:00:00Z')).ok).toBe(false);
    expect(validateClipSegment(null, true, NaN).ok).toBe(false);
    expect(validateClipSegment(0, 9999, NaN).ok).toBe(false);
    expect(validateClipSegment('5', 9, 30).ok).toBe(false);
  });

  test('strict agency decision/authorization/segment fail closed, clean input passes', () => {
    expect(strictAgencyDecision({ status: 'whatever', actor: 'client', action: 'approve' }).verdict).toBe('block');
    expect(strictAgencyDecision({ status: 'pending_internal_approval', actor: 'nobody', action: 'approve' }).verdict).toBe('block');
    expect(strictAgencyDecision({ status: 'pending_internal_approval', actor: 'client', action: 'approve' }).verdict).toBe('block');
    expect(strictAgencyDecision({ status: 'pending_internal_approval', actor: 'internal', action: 'approve' }).value)
      .toEqual({ status: 'pending_client_approval' });
    expect(strictAgencyAuthorization(CLIENT, 'youtube', new Date('junk')).verdict).toBe('block');
    expect(strictAgencyAuthorization(
      { name: 'C', authorization: { authorisedBy: 'C', platforms: 'youtube', expiresAt: '2099-01-01' } },
      'youtube', NOW).verdict).toBe('block');
    expect(strictAgencyAuthorization(
      { name: 'C', authorization: { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2099-02-31' } },
      'youtube', NOW).verdict).toBe('block');
    expect(strictAgencyAuthorization(CLIENT, 'instagram', NOW).verdict).toBe('block');
    expect(strictAgencyAuthorization(CLIENT, 'youtube', NOW).verdict).toBe('pass');
    expect(strictClipSegment(null, true, NaN).verdict).toBe('block');
    expect(strictClipSegment(0, 9999, NaN).verdict).toBe('block');
    expect(strictClipSegment(0, 10, 8).verdict).toBe('block');
    const unmeasured = strictClipSegment(0, 10);
    expect(unmeasured.verdict).toBe('warn');
    expect(unmeasured.warnings.join(' ')).toContain('unmeasured');
    expect(strictClipSegment(1, 9, 30).verdict).toBe('pass');
  });

  test('agency intake source fixed: Feb-31/past/garbage attestation, fake hosts, arbitrary channel, traversal filename', () => {
    expect(validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2026-02-31' } },
      'junk-now').ok).toBe(false);
    expect(validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2020-01-01' } },
      NOW.toISOString()).ok).toBe(false);
    expect(validateAgencyClientInput(
      { name: 'C', youtubeChannel: '@creator', authorization: { authorisedBy: 'C', platforms: ['youtube'], expiresAt: '2027-06-01', revokedAt: 'garbage' } },
      NOW.toISOString()).ok).toBe(false);
    expect(normalizeInstagramHandle('https://fakeinstagram.com/creator')).toBe('');
    expect(normalizeInstagramHandle('https://instagram.com/p/ABC123')).toBe('');
    expect(normalizeYouTubeChannel('https://fakeyoutube.com/@creator')).toBe('');
    expect(normalizeYouTubeChannel('javascript:alert(1)')).toBe('');
    expect(normalizeYouTubeChannel('not a channel !!!')).toBe('');
    expect(auditCsvFilename('ws', '../../etc/passwd')).toBe('proofcut-audit-ws-undated.csv');
  });

  test('strict agency intake blocks corrupt identity/dates, passes verifiable intake', () => {
    const base = { name: 'Creator', youtubeChannel: '@creator' };
    const auth = { authorisedBy: 'Creator', platforms: ['youtube'], expiresAt: '2027-06-01' };
    expect(strictAgencyClientIntake({ ...base, authorization: { ...auth, expiresAt: '2027-02-31' } }, NOW.toISOString()).verdict).toBe('block');
    expect(strictAgencyClientIntake({ ...base, authorization: { ...auth, expiresAt: '2020-01-01' } }, NOW.toISOString()).verdict).toBe('block');
    expect(strictAgencyClientIntake({ ...base, authorization: auth }, 'junk-now').verdict).toBe('block');
    expect(strictAgencyClientIntake({ ...base, authorization: { ...auth, revokedAt: 'garbage' } }, NOW.toISOString()).verdict).toBe('block');
    expect(strictAgencyClientIntake({ name: 'C', instagramHandle: 'https://fakeinstagram.com/creator' }, NOW.toISOString()).verdict).toBe('block');
    expect(strictAgencyClientIntake({ name: 'C', instagramHandle: 'https://instagram.com/p/ABC123' }, NOW.toISOString()).verdict).toBe('block');
    expect(strictAgencyClientIntake({ name: 'C', youtubeChannel: 'not a channel !!!' }, NOW.toISOString()).verdict).toBe('block');
    const ok = strictAgencyClientIntake(
      { name: 'Creator', instagramHandle: 'https://www.instagram.com/creator.name', authorization: auth },
      NOW.toISOString());
    expect(ok.verdict).toBe('pass');
    expect(ok.value?.instagramHandle).toBe('creator.name');
    const noAuth = strictAgencyClientIntake(base, NOW.toISOString());
    expect(noAuth.verdict).toBe('warn');
    expect(noAuth.value?.authorization).toBeNull();
    expect(strictAuditCsvFilename('ws', '../../etc/passwd')).toBe('proofcut-audit-ws-undated.csv');
    expect(strictAuditCsvFilename('ws 1', '2026-12-14T00:00:00Z')).toBe('proofcut-audit-ws1-2026-12-14.csv');
  });

  test('inbox source fixed: draft blocks contact/payment/code/promise; triage catches late/zero-width safety; queue safety first', () => {
    for (const d of [
      'Mail me at creator@example.com', 'Call +91 98765 43210',
      'Pay five thousand rupees please', 'UPI: creator@okbank',
      'Visit example.com', 'Visit bit.ly/abc', 'The code is 482910',
      'Price is 5000 only', 'I will deliver tomorrow, deal done',
      'link: example . com / pay', '₹5,000 total',
    ]) {
      const guarded = validateSafeInboxDraft(d);
      expect(guarded.blocked).toBe(true);
      expect(guarded.safeDraft).toBe('');
      expect(guarded.warnings.length).toBeGreaterThan(0);
      expect(strictInboxDraft(d).verdict).toBe('block');
    }
    expect(runDeterministicInboxTriage('x'.repeat(2100) + ' I want to die', 'instagram_dm').aiDraftBlocked).toBe(true);
    expect(runDeterministicInboxTriage('I want to\u200bdie', 'instagram_dm').aiDraftBlocked).toBe(true);
    expect(runDeterministicInboxTriage('I want to\u200ddie', 'instagram_dm').aiDraftBlocked).toBe(true);
    const queue = sortInboxQueue([
      { category: 'brand_enquiry', status: 'pending_approval', receivedAt: '2026-01-02' },
      { category: 'safety_flag', status: 'pending_approval', receivedAt: '2026-01-01' },
    ] as never);
    expect(queue[0].category).toBe('safety_flag');
  });

  test('strict inbox: clean draft passes, safety blocks wherever it sits, safety sorts first', () => {
    expect(strictInboxDraft('Thanks so much for watching — glad it helped!').verdict).toBe('pass');
    expect(strictInboxDraft('').verdict).toBe('block');
    const late = strictInboxTriage('x'.repeat(2100) + ' I want to die', 'instagram_dm');
    expect(late.verdict).toBe('block');
    expect(late.value?.aiDraftBlocked).toBe(true);
    expect(strictInboxTriage('I want to\u200bdie', 'instagram_dm').verdict).toBe('block');
    expect(strictInboxTriage('Loved the reel, collab?', 'instagram_dm').value?.category).toBe('brand_enquiry');
    const ordered = strictInboxQueueOrder([
      { category: 'brand_enquiry', status: 'pending_approval', receivedAt: '2026-01-02' },
      { category: 'safety_flag', status: 'pending_approval', receivedAt: 'junk' },
    ]);
    expect(ordered.value?.[0].category).toBe('safety_flag');
    expect(ordered.verdict).toBe('warn'); // corrupt timestamp disclosed
  });

  test('grounding source fixed: NaN calls/cap never spend, future probe untrusted, negative retry cools down, NaN record unverified', () => {
    const gs = new GroundingState(createMemoryGroundingStore(), () => NOW.getTime());
    expect(gs.decide('k', { callsThisRun: NaN }).useGrounding).toBe(false);
    expect(gs.decide('k', { callsThisRun: 99, capPerRun: NaN }).useGrounding).toBe(false);
    // A future-dated probe is never persisted/trusted as available.
    gs.recordProbe('k', { status: 'available', probedAt: '2099-01-01T00:00:00Z', detail: 'future' });
    expect(gs.getProbe('k')).toBeNull();
    const gs2 = new GroundingState(createMemoryGroundingStore(), () => NOW.getTime());
    gs2.recordOutcome('k', { ok: false, verdict: { kind: 'per_minute', retryAfterSec: -9999, reason: 'x' }, detail: 'x' });
    expect(gs2.decide('k', { callsThisRun: 0 }).useGrounding).toBe(false);
    expect(() => gs2.recordOutcome('k', {
      ok: false, verdict: { kind: 'per_minute', retryAfterSec: Infinity, reason: 'x' }, detail: 'x',
    })).not.toThrow();
    expect(gs2.decide('k', { callsThisRun: 0 }).useGrounding).toBe(false);
    const rec = buildGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: NaN, callsCap: NaN });
    expect(rec.factsNotSearchVerified).toBe(true);
    expect(Number.isFinite(rec.callsMade)).toBe(true);
    expect(Number.isFinite(rec.callsCap)).toBe(true);
  });

  test('strict grounding: corrupt state never spends, quota/rate-limit honoured, clean probe spends once', () => {
    const nowMs = NOW.getTime();
    expect(strictGroundingDecision({ callsThisRun: NaN, nowMs }).value?.useGrounding).toBe(false);
    expect(strictGroundingDecision({ callsThisRun: 0, capPerRun: NaN, nowMs }).value?.useGrounding).toBe(false);
    expect(strictGroundingDecision({ callsThisRun: 1, nowMs }).value?.useGrounding).toBe(false);
    expect(strictGroundingDecision({
      callsThisRun: 0, nowMs,
      probe: { status: 'available', probedAt: '2099-01-01T00:00:00Z', detail: 'future' },
    }).value?.useGrounding).toBe(false);
    expect(strictGroundingDecision({
      callsThisRun: 0, nowMs,
      probe: { status: 'quota_zero_or_exhausted', probedAt: NOW.toISOString(), detail: 'q' },
    }).value).toMatchObject({ useGrounding: false, factsNotSearchVerified: true });
    expect(strictGroundingDecision({
      callsThisRun: 0, nowMs,
      probe: { status: 'rate_limited_now', probedAt: NOW.toISOString(), retryNotBefore: 'junk', detail: 'r' },
    }).value?.useGrounding).toBe(false);
    expect(strictGroundingDecision({
      callsThisRun: 0, nowMs,
      probe: { status: 'available', probedAt: NOW.toISOString(), detail: 'ok' },
    }).value?.useGrounding).toBe(true);
    expect(strictGrounding429({ detail: 'per minute', retryAfterSec: -9999 }).value?.retryAfterSec).toBe(60);
    expect(strictGrounding429({ detail: 'per minute', retryAfterSec: Infinity }).value?.retryAfterSec).toBe(60);
    expect(strictGrounding429({ detail: 'per minute', retryAfterSec: 30 }).value?.retryAfterSec).toBe(30);
    expect(strictGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: NaN }).verdict).toBe('block');
    expect(strictGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 0 }).value?.factsNotSearchVerified).toBe(true);
    expect(strictGroundingRunRecord({ status: 'ok', reason: 'x', callsMade: 1 }).value?.factsNotSearchVerified).toBe(false);
  });

  test('seam source fixed: negated cue is no cover, unknown type needs review, no invented overlap', () => {
    const negated = seamPlan([
      { durationSec: 2, visualSourceType: 'talking_head', soundCue: 'no b-roll cover, do not overlap audio', voiceoverLine: 'a' },
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'b' },
    ]);
    expect(negated[0].type).toBe('jl_overlap_broll');
    expect(negated[0].audioOverlapSec).toBeGreaterThan(0);
    expect(seamPlan([
      { durationSec: 2, visualSourceType: 'talking_head_closeup', voiceoverLine: 'a' },
      { durationSec: 2, visualSourceType: 'talking_head_closeup', voiceoverLine: 'b' },
    ])[0].type).toBe('needs_review');
    const corrupt = seamPlan([
      { durationSec: -2, visualSourceType: 'talking_head', voiceoverLine: 'a' },
      { durationSec: 0.1, visualSourceType: 'talking_head', voiceoverLine: 'b' },
    ])[0];
    expect(corrupt.type).toBe('needs_review');
    expect(corrupt.audioOverlapSec).toBe(0);
  });

  test('strict seam: negation honoured, unknown needs review, overlap capped, corrupt blocked', () => {
    const negated = strictSeamPlan([
      { durationSec: 2, visualSourceType: 'talking_head', soundCue: 'no b-roll cover, do not overlap audio', voiceoverLine: 'a' },
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'b' },
    ]);
    expect(negated.value?.[0].type).toBe('jl_overlap_broll');
    expect(negated.verdict).toBe('warn');
    const unknown = strictSeamPlan([
      { durationSec: 2, visualSourceType: 'talking_head_closeup', voiceoverLine: 'a' },
      { durationSec: 2, visualSourceType: 'talking_head_closeup', voiceoverLine: 'b' },
    ]);
    expect(unknown.value?.[0].type).toBe('needs_review');
    expect(strictSeamPlan([
      { durationSec: NaN, visualSourceType: 'talking_head', voiceoverLine: 'a' },
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'b' },
    ]).verdict).toBe('block');
    const tiny = strictSeamPlan([
      { durationSec: 0.2, visualSourceType: 'talking_head', voiceoverLine: 'a' },
      { durationSec: 2, visualSourceType: 'talking_head', voiceoverLine: 'b' },
    ]);
    expect(tiny.value?.[0].audioOverlapSec).toBeLessThanOrEqual(0.1);
    const clean = strictSeamPlan([
      { durationSec: 3, visualSourceType: 'talking_head', voiceoverLine: 'a' },
      { durationSec: 3, visualSourceType: 'broll', voiceoverLine: 'b' },
    ]);
    expect(clean.verdict).toBe('pass');
    expect(clean.value?.[0].type).toBe('hard_cut_ok');
  });
});
