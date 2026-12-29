// Batch 38 worker E — owner defects (fixed batch 39) + strict guards + quality.
// In-memory only; no real ledger/store/data file touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { checkApiToken } from './apiAuth';
import { classifyLicenceNote, commercialAllowedForLicence } from '../src/lib/licenceRules';
import { escapeAssText, formatAssTimestamp } from '../src/lib/assBuilder';
import {
  auditFingerprintSafety, strictContentFingerprint, verifyApprovalBinding,
} from '../src/lib/approvalIntegrity';
import {
  bgmLicenceRank, parseOpenverseAudioResults, rankBgmCandidates, sniffAudioKind,
} from './bgmSourcing';
import { normalizeWorkspace } from './store';
import { sniffGateForUpload } from '../src/lib/contentSniff';
import {
  BATCH38_OWNER_FIXES, BATCH38E_QUALITY_SPECS,
  planObjectionCaptionFirst, planQuietThenNormalVoice,
  planSilentReceiptZoom, planTwoHandDemoLoop,
  strictApprovalContentAudit, strictAssTimestamp, strictCheckApiToken,
  strictClassifyLicenceNote, strictEscapeAssText, strictLicenceCommercial,
  strictParseBgmResults, strictRankBgmCandidates, strictSniffGate,
  strictStoredFingerprint, strictWorkspaceShape,
} from './batch38eOptions';

describe('batch38e apiAuth', () => {
  test('fixed batch39: bare/encoded/case api paths blocked owner-side; guard agrees', () => {
    for (const p of ['/api', '//api/x', '/API/x', '/api%2fx', '/api\\x']) {
      expect(checkApiToken({ bindHost: '0.0.0.0', desktopMode: false, method: 'GET', path: p }).allowed).toBe(false);
      expect(strictCheckApiToken({ bindHost: '0.0.0.0', desktopMode: false, method: 'GET', path: p }).verdict).toBe('block');
    }
    expect(checkApiToken({ bindHost: '0.0.0.0', desktopMode: false, method: 'GET', path: 123 as never }).allowed).toBe(false);
    expect(strictCheckApiToken({ bindHost: '0.0.0.0', method: 'GET', path: 123 }).verdict).toBe('block');
    expect(strictCheckApiToken({ bindHost: '127.0.0.1', method: 'GET', path: '/api/x' }).verdict).toBe('pass');
    expect(strictCheckApiToken({ bindHost: '0.0.0.0', method: 'GET', path: '/api/health/live' }).verdict).toBe('pass');
    expect(strictCheckApiToken({ bindHost: '0.0.0.0', method: 'POST', path: '/api/health/live' }).verdict).toBe('block');
    expect(strictCheckApiToken({ bindHost: '0.0.0.0', method: 'GET', path: '/api/x', apiToken: 's3', authorization: 'Bearer s3' }).verdict).toBe('pass');
  });
});

describe('batch38e licenceRules', () => {
  test('fixed batch39: expired/negated-brand/zero-width labels not commercial; guard agrees', () => {
    for (const s of ['CC-BY, licence expired', 'Not Pixabay - all rights reserved',
      'fake-pixabay-license', 'CC-BY 4.0 no\u200bcommercial use']) {
      expect(commercialAllowedForLicence(s)).toBe(false);
    }
    for (const s of ['CC-BY, licence expired', 'Not Pixabay - all rights reserved', 'fake-pixabay-license']) {
      expect(strictLicenceCommercial(s).value?.commercialAllowed).toBe(false);
      expect(strictLicenceCommercial(s).value?.licenceCleared).toBe(false);
    }
    expect(strictLicenceCommercial('CC-BY 4.0 no\u200bcommercial use').verdict).toBe('block');
    expect(strictLicenceCommercial('CC-BY 4.0').value?.commercialAllowed).toBe(true);
    expect(strictLicenceCommercial('CC-BY-NC 4.0').value?.commercialAllowed).toBe(false);
  });
  test('fixed batch39: negated notes read restrictive owner-side; guard agrees', () => {
    for (const s of ['not authorized', 'no permission granted', 'not licensed stock']) {
      expect(classifyLicenceNote(s).state).toBe('restrictive');
      expect(strictClassifyLicenceNote(s).value?.state).toBe('restrictive');
    }
    expect(strictClassifyLicenceNote('CC0 1.0').value?.licenceCleared).toBe(false);
  });
});

describe('batch38e assBuilder', () => {
  test('fixed batch39: bidi/control stripped owner-side, absurd timestamp throws; guard agrees', () => {
    expect(escapeAssText('a\u202eevil\u0007')).not.toContain('\u202e');
    expect(escapeAssText('a\u202eevil\u0007')).not.toContain('\u0007');
    expect(() => formatAssTimestamp(1e12)).toThrow();
    expect(strictEscapeAssText('a\u202eevil').verdict).toBe('block');
    expect(strictEscapeAssText('hello {\\pos(0,0)}').value?.escaped).not.toContain('{');
    expect(strictAssTimestamp(1e12).verdict).toBe('block');
    expect(strictAssTimestamp(NaN).verdict).toBe('block');
    expect(strictAssTimestamp(61.5).value?.timestamp).toBe('0:01:01.50');
  });
});

describe('batch38e approvalIntegrity', () => {
  test('fixed batch39: hidden props throw + audit corrupt; guard agrees', () => {
    const sym = Symbol('x');
    const a: Record<string | symbol, unknown> = { hook: 'h' }; a[sym] = 'evil';
    expect(() => strictContentFingerprint(a)).toThrow();
    expect(auditFingerprintSafety(a).safe).toBe(false);
    expect(auditFingerprintSafety(a).corruptPaths.length).toBeGreaterThan(0);
    const arr: unknown[] & { evil?: string } = [1, 2]; arr.evil = 'x';
    expect(() => strictContentFingerprint(arr)).toThrow();
    const ne: Record<string, unknown> = { hook: 'h' };
    Object.defineProperty(ne, 'evil', { value: 'x', enumerable: false });
    expect(() => strictContentFingerprint(ne)).toThrow();
    for (const v of [a, arr, ne]) expect(strictApprovalContentAudit(v).verdict).toBe('block');
    expect(strictApprovalContentAudit({ hook: 'h', scenes: [{ durationSec: 3 }] }).verdict).toBe('pass');
    expect(verifyApprovalBinding('', 'abc')).toBe('bound_mismatch');
    expect(verifyApprovalBinding(undefined, 'abc')).toBe('unbound_legacy');
    expect(strictStoredFingerprint('').verdict).toBe('block');
    expect(strictStoredFingerprint('0123456789abcdef').verdict).toBe('pass');
  });
});

const cand = (over: Record<string, unknown> = {}) => ({
  id: 'x', title: 'corporate upbeat', mediaUrl: 'https://e.com/a.mp3',
  sourcePageUrl: 'https://e.com', creatorCredit: 'c', provider: 'p',
  licence: 'CC-BY 4.0', licenceCode: 'by', durationSec: 60,
  genres: [], tags: [], ...over,
});
describe('batch38e bgmSourcing', () => {
  test('fixed batch39: parse drops corrupt/Infinity/bidi, rank label-first/NaN dropped; guard agrees', () => {
    const base = { url: 'https://example.com/a.mp3', license: 'by', title: 't' };
    expect(parseOpenverseAudioResults({ results: [{ ...base, title: 123 }] })).toEqual([]);
    expect(parseOpenverseAudioResults({ results: [{ ...base, genres: {} }] })).toEqual([]);
    expect(parseOpenverseAudioResults({ results: [{ ...base, duration: Infinity }] })).toEqual([]);
    expect(parseOpenverseAudioResults({ results: [{ ...base, title: '\u202eevil' }] })).toEqual([]);
    const cleaned = strictParseBgmResults({ results: [
      { ...base, title: 123 }, { ...base, duration: Infinity }, base,
    ] });
    expect(cleaned.value?.candidates.length).toBe(1);
    expect(cleaned.value?.dropped).toBe(2);
    expect(bgmLicenceRank(cand({ licence: 'CC-BY-NC 4.0', licenceCode: 'cc0' }) as never)).toBe(4);
    expect(rankBgmCandidates([cand({ durationSec: NaN })] as never, { mode: 'agency' }).length).toBe(0);
    const ranked = strictRankBgmCandidates([
      cand({ durationSec: NaN }),
      cand({ id: 'y', licence: 'CC-BY-NC 4.0', licenceCode: 'cc0' }),
      cand({ id: 'z' }), cand({ id: 'z', title: 'dupe' }),
    ], { mode: 'agency' });
    expect(ranked.value?.ranked.map((c) => c.id)).toEqual(['z']);
    expect(strictRankBgmCandidates([], { mode: 'Agency' }).verdict).toBe('block');
    expect(sniffAudioKind(Buffer.from([0, 0, 0, 24, ...Buffer.from('ftypisom')]))).toBe(false);
    expect(sniffAudioKind(Buffer.from([0, 0, 0, 24, ...Buffer.from('ftypM4A ')]))).toBe(true);
    expect(sniffAudioKind(null as never)).toBe(false);
  });
});

describe('batch38e store shape', () => {
  test('fixed batch39: normalize degrades disclosed / caps restored; guard quarantines shape', () => {
    const degraded = normalizeWorkspace({ id: 'ab', reelRuns: [] } as never);
    expect(degraded.voiceProfile).toBeTruthy();
    expect(degraded.autoPublishEnabled).toBe(false);
    const ws = { id: 'ab', reelRuns: [], voiceProfile: {},
      costLimits: { maxPerReelUsd: Infinity, maxDailyUsd: 1e308, maxMonthlyUsd: 5 } };
    const capped = normalizeWorkspace(ws as never).costLimits;
    expect(Number.isFinite(capped.maxPerReelUsd)).toBe(true);
    expect(Number.isFinite(capped.maxDailyUsd)).toBe(true);
    expect(capped.maxMonthlyUsd).toBe(5);
    expect(strictWorkspaceShape({ id: 'ab', reelRuns: [] }).verdict).toBe('block');
    expect(strictWorkspaceShape(ws).verdict).toBe('block');
    expect(strictWorkspaceShape({ id: '../etc', voiceProfile: {} }).verdict).toBe('block');
    const ok = strictWorkspaceShape({ id: 'ab', voiceProfile: {}, reelRuns: [{}],
      autoPublishEnabled: true });
    expect(ok.value?.autoPublishEnabled).toBe(false);
    expect(ok.warnings.length).toBe(1);
  });
});

describe('batch38e contentSniff', () => {
  const bmff = new Uint8Array(32);
  bmff.set([0, 0, 0, 24]); bmff.set(Buffer.from('ftypxxxx'), 4);
  test('fixed batch39: mode typo blocks, unknown brand agency-blocked; guard agrees', () => {
    expect(sniffGateForUpload({ filename: 'x.mp4', headBytes: new Uint8Array([1, 2, 3, 4, 5]),
      mode: 'Agency' as never }).allowed).toBe(false);
    expect(sniffGateForUpload({ filename: 'x.mp4', headBytes: bmff, mode: 'agency' }).allowed).toBe(false);
    expect(sniffGateForUpload({ filename: 'x.mp4', headBytes: bmff, mode: 'personal' }).allowed).toBe(true);
    expect(strictSniffGate({ filename: 'x.mp4', headBytes: new Uint8Array([1, 2, 3, 4, 5]), mode: 'Agency' }).verdict).toBe('block');
    expect(strictSniffGate({ filename: 'x.mp4', headBytes: bmff, mode: 'agency' }).verdict).toBe('block');
    expect(strictSniffGate({ filename: 'x.mp4', headBytes: bmff, mode: 'personal' }).verdict).toBe('warn');
    const ebml = new Uint8Array(64);
    ebml.set([0x1a, 0x45, 0xdf, 0xa3]); ebml.set(Buffer.from('matroska .... webm'), 10);
    expect(strictSniffGate({ filename: 'x.webm', headBytes: ebml, mode: 'agency' }).verdict).toBe('block');
    expect(strictSniffGate({ filename: '../x.mp4', headBytes: bmff, mode: 'agency' }).verdict).toBe('block');
  });
});

describe('batch38e quality options', () => {
  test('dry/advisory, stake+figure gates', () => {
    expect(BATCH38E_QUALITY_SPECS.length).toBe(4);
    for (const s of BATCH38E_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
    const stake = 'saved 400 rupees on fees';
    expect(planSilentReceiptZoom({ buyerDetail: stake, proofDetail: 'fee line 400' }).verdict).toBe('pass');
    expect(planSilentReceiptZoom({ buyerDetail: stake, proofDetail: 'fee line 900' }).verdict).toBe('block');
    expect(planObjectionCaptionFirst({ hook: 'x', objection: 'too costly', answer: 'no' }).verdict).toBe('block');
    expect(planTwoHandDemoLoop({ buyerDetail: stake, action: 'fold the form' }).verdict).toBe('pass');
    expect(planQuietThenNormalVoice({ buyerDetail: stake, payoffLine: 'that is 400 back' }).verdict).toBe('pass');
    expect(BATCH38_OWNER_FIXES.length).toBe(7);
  });
});
