// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  deserializeTrendAttestationStore, emptyTrendAttestationStore,
  recordPlatformSound, recordTrendClaim, removePlatformSound,
  serializeTrendAttestationStore,
} from './trendAttestationStore';
import {
  AUDIO_HOOK_EVIDENCE_VERSION, auditAudioHookEvidence,
  describeAudioHookEvidence, measureAudioHookEvidence,
  sanitizeAudioHookEvidence,
} from './audioHookEvidence';
import {
  formatReelHandoverForChat, parseGoogleChatError,
} from './googleChatHelpers';
import {
  matchSentenceVisual, matchSentencesVisual, scoreCandidate,
} from './stockSemanticMatch';

// Batch 73 part A: batch72 hunt owner fixes 1-4 at source.
// Fake numbers only; no provider/network/ledger/store/data writes.
// Licence verbatim, never cleared; approval gate untouched;
// nothing publishes or auto-approves.
const PHONE = '9876543210';
const DEV_PHONE = '९८७६५४३२१०'; // Devanagari-digit fake phone
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (v: unknown) => {
  const json = JSON.stringify(v) ?? '';
  expect(json).not.toContain(PHONE);
  expect(json).not.toContain(DEV_PHONE);
  expect(json.toLowerCase()).not.toContain('guaranteed all rights');
};
const throwing = (key: string) => {
  const obj: Record<string, unknown> = {};
  Object.defineProperty(obj, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return obj;
};

describe('batch73A fix 1: trendAttestationStore', () => {
  const sound = {
    title: 'lofi loop', platform: 'instagram',
    attestedAt: '2026-01-01', attestedBy: 'creator',
    attestationConfirmed: true,
    licence: 'platform library label recorded',
  };
  it('guarantee claim blocked; clearance licence needs https evidence', () => {
    const claim = recordTrendClaim(emptyTrendAttestationStore(), {
      trackId: 't1', claim: 'guaranteed trending guaranteed views',
      source: 'chart', platform: 'instagram', observedAt: '2026-01-01',
    }, { asOfDate: '2026-01-02', knownTrackIds: ['t1'] });
    expect(claim.ok).toBe(false); noEcho(claim);
    for (const licence of [
      'clearance granted, rights-clear', 'guaranteed licence',
      'all rights cleared',
    ]) {
      const r = recordPlatformSound(emptyTrendAttestationStore(),
        { ...sound, licence }, { asOfDate: '2026-01-02' });
      expect(r.ok).toBe(false);
    }
    // With https evidence the verbatim label records — still never
    // cleared here (disclosure says so).
    const evidenced = recordPlatformSound(emptyTrendAttestationStore(),
      { ...sound, licence: 'clearance granted, rights-clear',
        licenceEvidenceUrl: 'https://example.com/licence' },
      { asOfDate: '2026-01-02' });
    expect(evidenced.ok).toBe(true);
    if (evidenced.ok) expect(evidenced.disclosure).toContain('never cleared');
  });
  it('Devanagari phone attester/title rejected, not stored', () => {
    for (const patch of [
      { attestedBy: DEV_PHONE }, { title: `song ${DEV_PHONE}` },
      { attestedBy: '98765.43210' },
    ]) {
      const r = recordPlatformSound(emptyTrendAttestationStore(),
        { ...sound, ...patch }, { asOfDate: '2026-01-02' });
      expect(r.ok).toBe(false); noEcho(r);
    }
  });
  it('tags/knownTrackIds/deserialize bounded before scanning', () => {
    const tags = recordPlatformSound(emptyTrendAttestationStore(),
      { ...sound, moodTags: Array(200_000).fill('calm') },
      { asOfDate: '2026-01-02' });
    expect(tags.ok).toBe(false);
    const known = recordTrendClaim(emptyTrendAttestationStore(), {
      trackId: 't1', claim: 'trending', source: 'chart',
      platform: 'instagram', observedAt: '2026-01-01',
    }, { asOfDate: '2026-01-02',
      knownTrackIds: Array(200_000).fill('t1') });
    expect(known.ok).toBe(false);
    const loaded = deserializeTrendAttestationStore('x'.repeat(200_001),
      { asOfDate: '2026-01-02' });
    expect(loaded.store.platformSounds).toEqual([]);
    expect(loaded.report.join(' ')).toContain('cap');
  });
  it('getter input fails closed; clean sound+claim still record', () => {
    const bad = recordPlatformSound(emptyTrendAttestationStore(),
      throwing('title') as never, { asOfDate: '2026-01-02' });
    expect(bad.ok).toBe(false); noEcho(bad);
    expect(recordTrendClaim(emptyTrendAttestationStore(),
      throwing('claim') as never,
      { asOfDate: '2026-01-02', knownTrackIds: ['t1'] }).ok).toBe(false);
    expect(() => removePlatformSound(throwing('platformSounds') as never, 'x'))
      .not.toThrow();
    expect(() => serializeTrendAttestationStore(
      throwing('platformSounds') as never)).not.toThrow();
    const okSound = recordPlatformSound(emptyTrendAttestationStore(),
      sound, { asOfDate: '2026-01-02' });
    expect(okSound.ok).toBe(true);
    if (!okSound.ok) return;
    const id = okSound.store.platformSounds[0].id;
    const okClaim = recordTrendClaim(okSound.store, {
      trackId: id, claim: 'trending audio this week',
      source: 'platform chart', platform: 'instagram',
      observedAt: '2026-01-01',
    }, { asOfDate: '2026-01-02', knownTrackIds: [id] });
    expect(okClaim.ok).toBe(true);
    expect(okSound.store.autoPublish).toBe(false);
  });
});

describe('batch73A fix 2: audioHookEvidence', () => {
  it('future/garbage measuredAt and 1e9 caller values rejected', () => {
    const ev = measureAudioHookEvidence({
      measuredAt: '2999-01-01T00:00:00Z', firstWordStartSec: 1e9,
      onsetTimesSec: [1e9], hookPeakDbfs: 1e9, hookRmsDbfs: 1e9,
      voiceLevelDbfs: 1e9, bgmLevelDbfs: 1e9, coverageSec: 1e9,
      hasBgm: false,
    });
    expect(ev.measuredAt).not.toContain('2999');
    expect(ev.disclosure).toContain('rejected');
    expect(ev.firstWordStartSec).toBeNull();
    expect(ev.onsetTimesSec).toBeNull();
    expect(ev.hookPeakDbfs).toBeNull();
    expect(ev.coverageSec).toBeNull();
    const garbage = measureAudioHookEvidence({ measuredAt: 'not-a-date' });
    expect(Number.isFinite(Date.parse(garbage.measuredAt))).toBe(true);
    expect(garbage.disclosure).toContain('rejected');
  });
  it('marks/lines/onsets/base64 bounded; phone loudness method screened', () => {
    const ev = measureAudioHookEvidence({
      eyesAndEars: {
        wordMarks: Array(200_000).fill({ startSec: 0.1 }),
        transcriptLines: Array(200_000).fill({ startSec: 0.1, text: 'hi' }),
      },
      onsetTimesSec: Array(200_000).fill(0.1),
      audioWavBase64: 'A'.repeat(8_000_001),
      loudness: { integratedLufs: -14, method: `call ${PHONE} ${GUARANTEE}` },
    });
    expect(ev.firstWordStartSec).toBeNull();
    expect(ev.onsetTimesSec).toBeNull();
    expect(ev.audioFingerprint).toBeNull();
    noEcho(ev);
    expect(ev.loudness?.method).not.toContain(PHONE);
  });
  it('sanitize drops year-9999, screens method/disclosure/fingerprint', () => {
    const base = {
      version: AUDIO_HOOK_EVIDENCE_VERSION, source: 'caller_measured',
      onsetTimesSec: [0.1], firstWordStartSec: 0.1,
      firstWordSource: 'caller_measured', hasBgm: false,
      hookPeakDbfs: -6, coverageSec: 2,
    };
    expect(sanitizeAudioHookEvidence(
      { ...base, measuredAt: '9999-01-01T00:00:00Z' })).toBeUndefined();
    expect(sanitizeAudioHookEvidence(
      { ...base, measuredAt: 'garbage' })).toBeUndefined();
    const cleaned = sanitizeAudioHookEvidence({
      ...base, measuredAt: '2026-01-01T00:00:00Z',
      method: `call ${DEV_PHONE} ${GUARANTEE}`,
      disclosure: `call ${PHONE} guaranteed views`,
      audioFingerprint: `call-${PHONE}`,
      onsetTimesSec: Array(200_000).fill(0.1),
      loudness: { integratedLufs: -14, method: `call ${PHONE}`,
        source: GUARANTEE },
    });
    expect(cleaned).toBeDefined();
    noEcho(cleaned);
    expect(cleaned?.onsetTimesSec).toBeNull();
    expect(cleaned?.audioFingerprint).toBeNull();
  });
  it('getter input fails closed; clean evidence still passes audit', () => {
    const ev = measureAudioHookEvidence(throwing('measuredAt') as never);
    expect(ev.source).toBe('none'); noEcho(ev);
    expect(sanitizeAudioHookEvidence(throwing('version'))).toBeUndefined();
    expect(auditAudioHookEvidence(throwing('source') as never).verdict)
      .toBe('unmeasured');
    expect(describeAudioHookEvidence(throwing('onsetTimesSec') as never,
      auditAudioHookEvidence(null))).toContain('unmeasured');
    const clean = measureAudioHookEvidence({
      measuredAt: '2026-01-01T00:00:00Z', firstWordStartSec: 0.1,
      onsetTimesSec: [0.1], hookPeakDbfs: -6, coverageSec: 2,
      hasBgm: false,
    });
    expect(clean.firstWordStartSec).toBe(0.1);
    expect(auditAudioHookEvidence(clean).verdict).toBe('pass');
    expect(sanitizeAudioHookEvidence(clean)?.measuredAt)
      .toBe('2026-01-01T00:00:00Z');
  });
});

describe('batch73A fix 3: googleChatHelpers', () => {
  const run = {
    title: 'ledger basics', recommendedFormat: 'reel',
    suggestedPostTimeIst: '7pm IST',
    approvalStatus: 'pending_creator_approval',
    critique: { verdict: 'PASS', overallScore: 8 },
    audioTrackNote: 'original audio recorded',
    aiDisclosure: { disclosureText: 'AI-assisted edit' },
    captionOptions: [{ id: 'c1', text: 'ledger basics explained' }],
    selectedCaptionId: 'c1',
  };
  it('guarantee/Devanagari-phone title and year-2999 slot not stated', () => {
    const handover = formatReelHandoverForChat('@creator', {
      ...run, title: `guaranteed views call ${DEV_PHONE}`,
      suggestedPostTimeIst: '2999-01-01 guaranteed',
      captionOptions: [{ id: 'c1', text: GUARANTEE }],
    } as never);
    noEcho(handover);
    expect(handover).not.toContain('2999');
    expect(handover).toContain('(title withheld)');
    expect(handover).toContain('slot unmeasured');
    expect(handover).toContain('Auto-publish is OFF');
  });
  it('guarantee provider error not echoed; error body bounded', () => {
    const parsed = parseGoogleChatError(500,
      JSON.stringify({ error: { message: GUARANTEE } }), 'my-project-1');
    noEcho(parsed);
    expect(parsed.message).toContain('HTTP 500');
    const huge = parseGoogleChatError(500, 'x'.repeat(200_000), '');
    expect(huge.message).toContain('HTTP 500');
    expect(huge.message.length).toBeLessThan(100);
  });
  it('captions bounded; getter run withheld; clean handover passes', () => {
    const huge = formatReelHandoverForChat('@creator', {
      ...run, captionOptions: Array(200_000).fill({ id: 'x', text: 'hi' }),
    } as never);
    expect(huge).toContain('Caption withheld');
    const getter = formatReelHandoverForChat('@creator',
      throwing('title') as never);
    expect(getter).toContain('withheld'); noEcho(getter);
    const clean = formatReelHandoverForChat('@creator', run as never);
    expect(clean).toContain('ledger basics');
    expect(clean).toContain('7pm IST');
    expect(clean).toContain('Auto-publish is OFF');
  });
});

describe('batch73A fix 4: stockSemanticMatch', () => {
  const candidate = {
    id: 'a1', title: 'ledger cash hands', rung: 'stock' as const,
    tags: ['ledger', 'cash'], source: 'pexels',
    licence: 'Pexels licence recorded',
  };
  const need = { sentence: 'ledger cash hands', concreteNouns: ['ledger'] };
  it('Devanagari phone title not picked; dotted phone id refused', () => {
    const phoneTitle = matchSentenceVisual(need,
      [{ ...candidate, title: `ledger cash ${DEV_PHONE}` }]);
    expect(phoneTitle.pick).toBeNull(); noEcho(phoneTitle);
    const dotted = matchSentenceVisual(need,
      [{ ...candidate, id: '98765.43210' }]);
    expect(dotted.pick).toBeNull(); noEcho(dotted);
    expect(dotted.ranked[0].candidateId).toBe('[redacted candidate id]');
  });
  it('guarantee/clearance licence withheld from reasons and pick', () => {
    const scored = scoreCandidate(need,
      { ...candidate, licence: GUARANTEE }, 'personal');
    noEcho(scored);
    expect(scored.licence).toContain('withheld');
    const matched = matchSentenceVisual(need,
      [{ ...candidate, licence: GUARANTEE }], { mode: 'personal' });
    noEcho(matched);
    if (matched.pick) expect(matched.pick.licence).toContain('withheld');
  });
  it('truncation past 200 disclosed; getter candidate fails closed', () => {
    const needs = Array.from({ length: 250 }, () => need);
    const per = Array.from({ length: 250 }, () => [candidate]);
    const results = matchSentencesVisual(needs, per);
    expect(results.length).toBe(200);
    expect(results[0].notes.join(' ')).toContain('batch truncated');
    expect(results[0].notes.join(' ')).toContain('250');
    const getter = matchSentenceVisual(need,
      [throwing('title') as never]);
    expect(getter.pick).toBeNull();
    expect(getter.rung).toBe('text'); noEcho(getter);
    expect(scoreCandidate(need, throwing('id') as never).eligible)
      .toBe(false);
  });
  it('clean candidate still picked with licence verbatim', () => {
    const ok = matchSentenceVisual(need, [candidate]);
    expect(ok.pick?.candidateId).toBe('a1');
    expect(ok.pick?.licence).toBe('Pexels licence recorded');
  });
});
