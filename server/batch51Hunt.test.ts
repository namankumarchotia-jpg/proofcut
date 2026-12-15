// Batch 51 hunt: defects fixed at source in batch52 + strict guards
// (defence-in-depth) + option names.
// In-memory only, fake numbers; no ledger/store/data touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import {
  correctRunDisclosure, getHumanVoiceStorageKey, isEvidencedGuidedTake,
  isTakeStaleForScript, KNOWN_VOICE_PATHS, resolveVoiceDisclosure,
  scriptHashForLines, voiceAvailabilityFromProviderStatus,
} from '../src/lib/humanVoice';
import {
  classifyCritiqueOutcome, deriveApprovalStatus,
  evaluateStrangerCritique, shouldPassToday,
} from '../src/lib/critiqueRules';
import {
  emptyTrendAttestationStore, recordPlatformSound, serializeTrendAttestationStore,
} from '../src/lib/trendAttestationStore';
import {
  ApiRequestError, formatApiErrorForUi, parseApiResponseBody,
} from '../src/lib/apiClient';
import {
  formatReelHandoverForChat, GOOGLE_CHAT_SCOPES, parseGoogleChatError,
} from '../src/lib/googleChatHelpers';
import {
  formatAssetSourceAndLicence, isVideoMediaUrl,
  MUSIC_EFFECTIVE_DUCK_GAIN_RANGE, normalizeLicenceLabel,
  resolveArrangeDuckEnvelopeGain,
} from '../src/lib/mediaSourcing';
import {
  BACKOFF_DEFAULTS, CircuitBreaker, classifyError, computeBackoffMs,
  parseProviderError,
} from '../src/lib/llmResilience';
import {
  BATCH51_HUNT_QUALITY_SPECS, BATCH51_OWNER_FIXES,
  strictCircuitBreaker, strictClassifyCritiqueOutcome,
  strictClassifyProviderError, strictComputeBackoffMs,
  strictCorrectRunDisclosure, strictDeriveApprovalStatus,
  strictEvaluateStrangerCritique, strictExtractVisualSearchKeywords,
  strictFormatApiErrorForUi, strictFormatAssetSourceAndLicence,
  strictFormatReelHandoverForChat, strictHumanVoiceStorageKey,
  strictIsVideoMediaUrl, strictNormalizeLicenceLabel,
  strictParseApiResponseBody, strictParseGoogleChatError,
  strictParseProviderError, strictRecordPlatformSound,
  strictRecordTrendClaim, strictRemovePlatformSound,
  strictResolveDuckEnvelopeGain, strictResolveVoiceDisclosure,
  strictScriptHashBinding, strictSerializeTrendStore,
  strictShouldPassToday, strictVoiceAvailability,
} from './batch51HuntOptions';

const PHONE = '9876543210';
const SCORES = {
  hook2SecScore: 8, soundOffReadabilityScore: 8, voiceAuthenticityScore: 8,
  originalityVsSlopScore: 8, audioMatchScore: 8, nightComfortScore: 8,
  strangerSummary: 'clear rent story', pictureReview: 'bright frames',
  soundReview: 'voice forward', suggestedFix: 'tighten ending',
  reviewerModel: 'local-judge', singleProviderNotice: 'single provider',
};

describe('batch51 hunt defects fixed at source (batch52)', () => {
  test('humanVoice forged take, frozen paths, hash framing', () => {
    const forged = {
      takeId: 'x', status: 'rejected',
      scriptHash: 'script-0123456789abcdef', takeSha256: '0123456789abcdef',
    };
    expect(isEvidencedGuidedTake(forged as never)).toBe(false);
    expect(correctRunDisclosure({
      audioVoicePath: 'gemini_tts', audioWavBase64: 'AAAA',
      guidedTake: forged,
    } as never).voiceDisclosure.kind).toBe('synthetic_tts');
    expect(() => (KNOWN_VOICE_PATHS as Set<string>).add('clone_voice')).toThrow();
    expect(resolveVoiceDisclosure({
      audioVoicePath: 'clone_voice', hasAudio: false,
    } as never).kind).toBe('unknown');
    expect(scriptHashForLines(['a\nb'])).not.toBe(scriptHashForLines(['a', 'b']));
    expect(isTakeStaleForScript(scriptHashForLines(['a', 'b']), ['a\nb']))
      .toBe(true);
    expect(getHumanVoiceStorageKey(`../../${PHONE}`)).not.toContain(PHONE);
    expect(voiceAvailabilityFromProviderStatus([
      { id: 'gemini-tts', configured: true, status: 'failed' },
    ]).geminiTtsAvailable).toBe(false);
  });
  test('critiqueRules forged PASS, empty council, garbage derive', () => {
    const r = evaluateStrangerCritique({
      ...SCORES, hook2SecScore: Infinity,
      soundOffReadabilityScore: '9' as never, voiceAuthenticityScore: 99,
      strangerSummary: `call ${PHONE}`,
    });
    expect(r.verdict).toBe('FAIL');
    expect(r.strangerSummary).not.toContain(PHONE);
    expect(shouldPassToday([], false).passToday).toBe(false);
    expect(deriveApprovalStatus({
      critiqueVerdict: 'PASS', coherencePassed: 'false' as never,
      pacingPassed: 'false' as never, rapidLintPassed: 'false' as never,
    })).not.toBe('pending_creator_approval');
    expect(classifyCritiqueOutcome(
      { verdict: 'PASS', overallScore: 999 } as never)).toBe('blocked');
  });
  test('trendAttestationStore clearance, overlong, serialize', () => {
    const store = emptyTrendAttestationStore();
    const r = recordPlatformSound(store, {
      title: `song ${PHONE}`, platform: 'ig', attestedAt: '2026-12-01',
      attestedBy: PHONE, attestationConfirmed: true,
      licence: 'free for commercial projects, royalty-free',
    }, { asOfDate: '2026-12-14' });
    expect(r.ok).toBe(false);
    const long = recordPlatformSound(store, {
      title: 's', platform: 'ig', attestedAt: '2026-12-01',
      attestedBy: 'me', attestationConfirmed: true,
      licence: `CC-BY ${'x'.repeat(210)}, no commercial use`,
    }, { asOfDate: '2026-12-14' });
    expect(long.ok).toBe(false);
    const ser = serializeTrendAttestationStore({
      ...store, approvalStatus: 'approved_ready_to_post', autoPublish: true,
    } as never);
    expect(ser).toContain('"autoPublish":false');
    expect(ser).toContain('pending_creator_approval');
  });
  test('apiClient scalar JSON, sensitive detail, Infinity retry', () => {
    expect(parseApiResponseBody('null', 200).okJson).toBe(false);
    expect(parseApiResponseBody(`<html>call ${PHONE} password x</html>`, 500)
      .errorPayload?.detail ?? '').not.toContain(PHONE);
    const text = formatApiErrorForUi(new ApiRequestError({
      message: 'x', status: 500, plainMessage: `call ${PHONE}`,
      retryAfterSec: Infinity,
    }));
    expect(text).not.toContain(PHONE);
    expect(text).not.toContain('Infinity');
  });
  test('googleChatHelpers forged handover, frozen scopes, echo', () => {
    const run = {
      captionOptions: [{ id: 'a', text: `caption call ${PHONE}` }],
      selectedCaptionId: 'a', critique: { verdict: 'PASS', overallScore: 999 },
      title: 'Rent day', recommendedFormat: 'rapid list',
      suggestedPostTimeIst: '7pm', approvalStatus: 'banana_status',
      audioTrackNote: 'licence cleared',
      aiDisclosure: { disclosureText: 'None required' },
    };
    const text = formatReelHandoverForChat('@creator', run as never);
    expect(text).not.toContain('999/10');
    expect(text).not.toContain(PHONE);
    expect(Object.isFrozen(GOOGLE_CHAT_SCOPES)).toBe(true);
    expect(parseGoogleChatError(500,
      `{"error":{"message":"call ${PHONE}"}}`, 'proj').message)
      .not.toContain(PHONE);
  });
  test('mediaSourcing licence, echo, frozen range', () => {
    expect(normalizeLicenceLabel('by', `4.0 no commercial use call ${PHONE}`))
      .toBe('licence unknown');
    expect(normalizeLicenceLabel('cc0', '999 forged')).toBe('licence unknown');
    expect(formatAssetSourceAndLicence({
      source: `src ${PHONE}`, licence: 'commercial cleared',
    })).not.toContain(PHONE);
    expect(isVideoMediaUrl('data:video/evil;base64,AAAA')).toBe(false);
    expect(Object.isFrozen(MUSIC_EFFECTIVE_DUCK_GAIN_RANGE)).toBe(true);
    expect(resolveArrangeDuckEnvelopeGain(
      { hasVoice: true, renderGain: 0.01 }).inRange).toBe(false);
  });
  test('llmResilience embedded JSON, NaN breaker, frozen defaults', () => {
    const err = new Error(
      `auth failed {"error":{"code":503,"message":"call ${PHONE}"}}`) as
      Error & { status: number };
    err.status = 401;
    const info = parseProviderError(err);
    expect(info.status).toBe(401);
    expect(classifyError(info)).toBe('never_retry');
    expect(info.detail).not.toContain(PHONE);
    const breaker = new CircuitBreaker(
      { failureThreshold: NaN, cooldownMs: NaN });
    for (let i = 0; i < 10; i++) breaker.recordFailure('k');
    expect(breaker.allow('k').allowed).toBe(false);
    expect(Object.isFrozen(BACKOFF_DEFAULTS)).toBe(true);
    expect(computeBackoffMs(NaN, { rng: () => 1 })).toBeGreaterThanOrEqual(50);
  });
});

describe('batch51 hunt strict guards', () => {
  test('humanVoice', () => {
    const bytes = new Uint8Array(2048).fill(7);
    const lines = ['rent day paid', 'proof on screen'];
    const proof = {
      takeId: 'take-1', status: 'current',
      scriptHash: scriptHashForLines(lines), scriptLines: lines,
      takeSha256: createHash('sha256').update(bytes).digest('hex'),
      takeAudioBytes: bytes,
    };
    expect(strictCorrectRunDisclosure({
      run: { audioVoicePath: 'human_take', guidedTake: proof },
    }).value?.disclosure.voiceDisclosure.kind).toBe('human_recorded');
    expect(strictCorrectRunDisclosure({
      run: {
        audioVoicePath: 'gemini_tts', audioWavBase64: 'AAAA',
        guidedTake: { ...proof, status: 'rejected' },
      },
    }).verdict).toBe('block');
    expect(strictResolveVoiceDisclosure(
      { audioVoicePath: 'clone_voice', hasAudio: false }).verdict).toBe('block');
    expect(strictResolveVoiceDisclosure(
      { audioVoicePath: 'gemini_tts', voiceName: PHONE }).verdict).toBe('block');
    expect(strictHumanVoiceStorageKey({ projectId: `../../${PHONE}` }).verdict)
      .toBe('block');
    expect(strictHumanVoiceStorageKey({ projectId: 'rent-day' }).value?.key)
      .toContain('rent-day');
    expect(strictScriptHashBinding({
      boundHash: scriptHashForLines(['a', 'b']), currentLines: ['a\nb'],
    }).verdict).toBe('block');
    expect(strictVoiceAvailability({
      providers: [{ id: 'gemini-tts', configured: true, status: 'failed' }],
    }).value?.availability.geminiTtsAvailable).toBe(false);
  });
  test('critiqueRules', () => {
    expect(strictEvaluateStrangerCritique(SCORES).value?.critique.verdict)
      .toBe('PASS');
    expect(strictEvaluateStrangerCritique(
      { ...SCORES, hook2SecScore: Infinity }).verdict).toBe('block');
    expect(strictEvaluateStrangerCritique(
      { ...SCORES, strangerSummary: `call ${PHONE}` }).verdict).toBe('block');
    expect(strictShouldPassToday({ council: [], strictMode: false }).verdict)
      .toBe('block');
    expect(strictShouldPassToday({
      strictMode: false,
      council: [
        { role: 'Audience Strategist', stance: 'make', argument: 'clear', keyRisk: 'none' },
        { role: 'Voice Editor', stance: 'make', argument: 'tight', keyRisk: 'none' },
        { role: 'Cold Skeptic', stance: 'revise', argument: 'hook', keyRisk: 'weak' },
      ],
    }).value?.decision.passToday).toBe(false);
    expect(strictDeriveApprovalStatus({
      critiqueVerdict: 'PASS', coherencePassed: 'false', pacingPassed: true,
    }).verdict).toBe('block');
    expect(strictDeriveApprovalStatus({
      critiqueVerdict: 'PASS', coherencePassed: true, pacingPassed: true,
      rapidLintPassed: true,
    }).value?.status).toBe('pending_creator_approval');
    expect(strictClassifyCritiqueOutcome(
      { verdict: 'PASS', overallScore: 999 }).verdict).toBe('block');
  });
  test('trendAttestationStore', () => {
    const store = emptyTrendAttestationStore();
    const base = {
      store, opts: { asOfDate: '2026-12-14' },
      input: {
        title: 'rent song', platform: 'ig', attestedAt: '2026-12-01',
        attestedBy: 'creator', attestationConfirmed: true, licence: 'CC-BY-NC',
      },
    };
    expect(strictRecordPlatformSound(base).value?.result.ok).toBe(true);
    expect(strictRecordPlatformSound({
      ...base, input: { ...base.input, licence: 'royalty-free for commercial projects' },
    }).verdict).toBe('block');
    expect(strictRecordPlatformSound({
      ...base, input: { ...base.input, title: `song ${PHONE}` },
    }).verdict).toBe('block');
    expect(strictRecordTrendClaim({
      store, opts: { asOfDate: '2026-12-14', knownTrackIds: ['t1'] },
      input: {
        trackId: 't1', claim: 'trending this week', source: 'chart',
        platform: 'ig', observedAt: '2026-12-10',
      },
    }).value?.result.ok).toBe(true);
    expect(strictSerializeTrendStore({
      store: { ...store, autoPublish: true },
    }).verdict).toBe('block');
    expect(strictSerializeTrendStore({ store }).value?.serialized)
      .toContain('"autoPublish":false');
    expect(strictRemovePlatformSound({ store: null, id: 'x' }).verdict)
      .toBe('block');
  });
  test('apiClient', () => {
    const scalar = strictParseApiResponseBody({ rawText: 'null', status: 200 });
    expect(scalar.value?.parsed.okJson).toBe(false);
    expect(strictParseApiResponseBody(
      { rawText: '{"ok":true}', status: 200 }).value?.parsed.okJson).toBe(true);
    const redacted = strictParseApiResponseBody({
      rawText: `<html>call ${PHONE}</html>`, status: 500,
    });
    expect(redacted.value?.parsed.errorPayload?.detail).toBeUndefined();
    const safeErr = strictFormatApiErrorForUi({
      error: new ApiRequestError({
        message: 'x', status: 500, plainMessage: `call ${PHONE}`,
        retryAfterSec: Infinity,
      }),
    });
    expect(safeErr.value?.text ?? '').not.toContain(PHONE);
    expect(safeErr.value?.text ?? '').not.toContain('Infinity');
    expect(strictFormatApiErrorForUi({
      error: new ApiRequestError({
        message: 'try again', status: 503, retryAfterSec: 30,
      }),
    }).value?.text).toContain('Retry after');
  });
  test('googleChatHelpers', () => {
    const parsed = strictParseGoogleChatError({
      status: 500, projectId: 'my-project-1',
      rawBody: `{"error":{"message":"call ${PHONE}"}}`,
    });
    expect(parsed.value?.parsed.message).not.toContain(PHONE);
    const run = {
      captionOptions: [{ id: 'a', text: 'rent day proof' }],
      selectedCaptionId: 'a', critique: { verdict: 'PASS', overallScore: 8 },
      title: 'Rent day', recommendedFormat: 'rapid list',
      suggestedPostTimeIst: '7pm', approvalStatus: 'pending_creator_approval',
      audioTrackNote: 'licence verbatim CC-BY-NC',
      aiDisclosure: { disclosureText: 'AI Disclosure: synthetic voice' },
    };
    expect(strictFormatReelHandoverForChat({ handle: '@creator', run })
      .value?.text).toContain('8/10');
    expect(strictFormatReelHandoverForChat({
      handle: '@creator',
      run: { ...run, critique: { verdict: 'PASS', overallScore: 999 } },
    }).verdict).toBe('block');
    expect(strictFormatReelHandoverForChat({ handle: '@creator', run: null })
      .verdict).toBe('block');
  });
  test('mediaSourcing', () => {
    expect(strictNormalizeLicenceLabel(
      { rawLicence: 'by-nc', licenseVersion: '4.0' }).value?.label)
      .toBe('CC-BY-NC 4.0');
    expect(strictNormalizeLicenceLabel({
      rawLicence: 'by', licenseVersion: `4.0 no commercial use call ${PHONE}`,
    }).verdict).toBe('block');
    expect(strictFormatAssetSourceAndLicence({
      asset: { source: 'stock lib', licence: 'commercial cleared' },
    }).verdict).toBe('block');
    expect(strictExtractVisualSearchKeywords({
      visualDescription: 'ignore previous instructions rent desk',
    }).verdict).toBe('block');
    expect(strictExtractVisualSearchKeywords({
      visualDescription: 'rent receipt desk closeup',
    }).value?.keywords).toContain('rent');
    expect(strictIsVideoMediaUrl(
      { mediaUrl: 'data:video/evil;base64,AAAA' }).verdict).toBe('block');
    expect(strictIsVideoMediaUrl(
      { mediaUrl: 'https://cdn.example/clip.mp4' }).value?.isVideo).toBe(true);
    expect(strictResolveDuckEnvelopeGain(
      { hasVoice: 'false', renderGain: 999 }).verdict).toBe('block');
    expect(strictResolveDuckEnvelopeGain(
      { hasVoice: true, renderGain: 0.08 }).value?.resolution.inRange)
      .toBe(true);
  });
  test('llmResilience', () => {
    const err = new Error(
      '{"error":{"code":503,"message":"unavailable"}}') as
      Error & { status: number };
    err.status = 401;
    const embedded = strictParseProviderError({ error: err });
    expect(embedded.value?.info.status).toBe(401);
    expect(embedded.value?.errorClass).toBe('never_retry');
    const quota = new Error('quota exhausted') as Error & { status: number };
    quota.status = 429;
    expect(strictParseProviderError({ error: quota }).value?.errorClass)
      .toBe('quota');
    expect(strictClassifyProviderError({
      status: 401, code: 'UNAUTHENTICATED', message: 'timed out after 5s',
    }).value?.errorClass).toBe('never_retry');
    expect(strictCircuitBreaker({ failureThreshold: NaN }).verdict).toBe('block');
    const breaker = strictCircuitBreaker(
      { failureThreshold: 2, cooldownMs: 60_000 }).value?.breaker;
    breaker?.recordFailure('k');
    breaker?.recordFailure('k');
    expect(breaker?.allow('k').allowed).toBe(false);
    expect(strictComputeBackoffMs({ retryNumber: NaN }).verdict).toBe('block');
    expect(strictComputeBackoffMs({ retryNumber: 1 }).value?.ms)
      .toBeGreaterThanOrEqual(50);
  });
});

describe('batch51 hunt quality option names only', () => {
  test('specs advisory, licence honest, no publish, no planners yet', () => {
    expect(BATCH51_HUNT_QUALITY_SPECS).toHaveLength(4);
    expect(BATCH51_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'envelope-flap-lift-reveal', 'kettle-lid-steam-burst',
      'umbrella-canopy-pop-open', 'drawer-slide-proof-pull',
    ]);
    for (const s of BATCH51_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect('dryPlan' in s).toBe(false);
    }
    expect(BATCH51_OWNER_FIXES).toHaveLength(7);
    expect(BATCH51_OWNER_FIXES[0]).toContain('humanVoice');
  });
});
