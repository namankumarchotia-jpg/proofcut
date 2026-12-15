// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  auditDuckingEnvelopeForRun,
  buildDuckingEnvelopeRecord,
  duckingEnvelopePoints,
  duckingPlanFingerprint,
  sanitizeDuckingEnvelope,
} from './duckingEnvelope';

const scenes = [{ durationSec: 3 }, { durationSec: 3 }, { durationSec: 4 }];
const record = () =>
  buildDuckingEnvelopeRecord({
    source: 'arranged_envelope',
    hasBgm: true,
    hasVoice: true,
    envelopeGain: 0.875,
    renderGain: 0.08,
    rampMs: 80,
    reelDurationSec: 10,
    voiceWindows: [
      { startSec: 0, endSec: 3 },
      { startSec: 3, endSec: 6 },
      { startSec: 6, endSec: 10 },
    ],
    scenes,
    licensedMusicAssetId: 'music-1',
    recordedAt: '2026-12-14T10:00:00.000Z',
  })!;

const runWith = (over: Record<string, unknown> = {}) => ({
  scenes,
  licensedMusicAssetId: 'music-1',
  musicTrack: { volumeRatio: 0.08 },
  audioWavBase64: 'UklGRg==',
  duckingEnvelope: record(),
  ...over,
});

describe('batch30 ducking envelope persistence', () => {
  it('builds points from inputs and round-trips sanitize', () => {
    const r = record();
    expect(r.points[0]).toEqual({ tSec: 0, gain: 1 });
    expect(r.points.some((p) => p.gain === 0.875)).toBe(true);
    // Voice runs to the reel end, so the curve honestly ends ducked.
    expect(r.points[r.points.length - 1]).toEqual({ tSec: 10, gain: 0.875 });
    const clean = sanitizeDuckingEnvelope(JSON.parse(JSON.stringify(r)));
    expect(clean?.envelopeGain).toBe(0.875);
    expect(clean?.planFingerprint).toBe(r.planFingerprint);
  });

  it('corrupt inputs are not persisted as measured', () => {
    expect(buildDuckingEnvelopeRecord({
      source: 'arranged_envelope', hasBgm: true, hasVoice: true,
      envelopeGain: Number.NaN, renderGain: 0.08,
      reelDurationSec: 10, voiceWindows: [],
    })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord({
      source: 'arranged_envelope', hasBgm: true, hasVoice: true,
      envelopeGain: 0.875, renderGain: 1.5,
      reelDurationSec: 10, voiceWindows: [],
    })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord({
      source: 'arranged_envelope', hasBgm: true, hasVoice: true,
      envelopeGain: 0.875, renderGain: 0.08,
      reelDurationSec: 10,
      voiceWindows: [{ startSec: 8, endSec: 12 }],
    })).toBeUndefined();
  });

  it('tampered points or gains drop on sanitize (unmeasured)', () => {
    const r = record();
    const tamperedPoints = {
      ...r,
      points: r.points.map((p) => ({ ...p, gain: 1 })),
    };
    expect(sanitizeDuckingEnvelope(tamperedPoints)).toBeUndefined();
    const tamperedGain = { ...r, envelopeGain: 0.2 };
    expect(sanitizeDuckingEnvelope(tamperedGain)).toBeUndefined();
    expect(sanitizeDuckingEnvelope({ ...r, version: 'x' })).toBeUndefined();
    expect(sanitizeDuckingEnvelope(null)).toBeUndefined();
  });

  it('approval recompute passes the derived stack 0.875 x 0.08 = 0.07', () => {
    const audit = auditDuckingEnvelopeForRun(runWith());
    expect(audit.verdict).toBe('pass');
    expect(audit.audit?.effectiveGainUnderVoice).toBe(0.07);
    expect(audit.blocks).toEqual([]);
  });

  it('absent, stale and tampered records read unmeasured, named', () => {
    const absent = auditDuckingEnvelopeForRun(runWith({ duckingEnvelope: null }));
    expect(absent.verdict).toBe('unmeasured');
    expect(absent.warns.join(' ')).toContain('no envelope persisted');

    const stale = auditDuckingEnvelopeForRun(runWith({
      scenes: [{ durationSec: 5 }, { durationSec: 5 }],
    }));
    expect(stale.verdict).toBe('unmeasured');
    expect(stale.warns.join(' ')).toContain('stale');

    const tampered = auditDuckingEnvelopeForRun(runWith({
      duckingEnvelope: { ...record(), envelopeGain: 0.1 },
    }));
    expect(tampered.verdict).toBe('unmeasured');
    expect(tampered.warns.join(' ')).toContain('tampered');
  });

  it('measured depth fail blocks (quality), no BGM/voice is n/a', () => {
    const deep = buildDuckingEnvelopeRecord({
      source: 'arranged_envelope', hasBgm: true, hasVoice: true,
      envelopeGain: 0.35, renderGain: 0.08, reelDurationSec: 10,
      voiceWindows: [{ startSec: 0, endSec: 10 }],
      scenes, licensedMusicAssetId: 'music-1',
    })!;
    const audit = auditDuckingEnvelopeForRun(runWith({ duckingEnvelope: deep }));
    expect(audit.verdict).toBe('block');
    expect(audit.blocks.join(' ')).toContain('below the');

    expect(auditDuckingEnvelopeForRun({ scenes }).verdict).toBe('not_applicable');
    expect(auditDuckingEnvelopeForRun(runWith({ audioWavBase64: null })).verdict)
      .toBe('not_applicable');
  });

  it('masking cross-check: applied-gain disagreement warns unmeasured', () => {
    const agree = auditDuckingEnvelopeForRun(runWith({
      audioHookEvidence: { bgmStemLevelDbfs: -30, bgmGainApplied: 0.07, voiceLevelDbfs: -18 },
    }));
    expect(agree.verdict).toBe('pass');

    const disagree = auditDuckingEnvelopeForRun(runWith({
      audioHookEvidence: { bgmStemLevelDbfs: -30, bgmGainApplied: 0.5, voiceLevelDbfs: -18 },
    }));
    expect(disagree.verdict).toBe('warn');
    expect(disagree.warns.join(' ')).toContain('masking unmeasured');
  });

  it('points merge overlapping windows at the deeper duck', () => {
    const points = duckingEnvelopePoints({
      voiceWindows: [
        { startSec: 1, endSec: 4 },
        { startSec: 3, endSec: 6 },
      ],
      envelopeGain: 0.5,
      rampMs: 100,
      reelDurationSec: 8,
    });
    expect(points.filter((p) => p.gain === 0.5).length).toBeGreaterThan(0);
    expect(points[points.length - 1]).toEqual({ tSec: 8, gain: 1 });
    expect(points.every((p, i) => i === 0 || p.tSec > points[i - 1].tSec)).toBe(true);
  });
});

describe('batch46 owner fixes: fingerprint / build validation', () => {
  const base = {
    source: 'arranged_envelope' as const, hasBgm: true, hasVoice: true,
    envelopeGain: 0.2, renderGain: 0.5, reelDurationSec: 9,
    voiceWindows: [{ startSec: 0, endSec: 9 }],
    scenes: [{ durationSec: 3 }, { durationSec: 3 }, { durationSec: 3 }],
    licensedMusicAssetId: 'track1', recordedAt: '2026-12-14T00:00:00Z',
  };

  it('stripped/null fingerprint reads unmeasured, swapped track never passes', () => {
    const rec = buildDuckingEnvelopeRecord(base)!;
    const run = {
      scenes: base.scenes, licensedMusicAssetId: 'OTHER',
      musicTrack: { volumeRatio: 0.5 }, audioWavBase64: 'x',
      duckingEnvelope: { ...rec, planFingerprint: null },
    };
    expect(auditDuckingEnvelopeForRun(run as never).verdict).toBe('unmeasured');
    expect(sanitizeDuckingEnvelope({ ...rec, planFingerprint: null }))
      .toBeUndefined();
    expect(sanitizeDuckingEnvelope(
      { ...rec, planFingerprint: 'x\u202e9876543210' })).toBeUndefined();
  });

  it('garbage source/recordedAt, zero windows, tiny gains do not build', () => {
    expect(buildDuckingEnvelopeRecord(
      { ...base, source: 'banana\u202e9876543210' } as never)).toBeUndefined();
    expect(buildDuckingEnvelopeRecord(
      { ...base, recordedAt: 'not-a-date' })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord(
      { ...base, voiceWindows: [] })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord(
      { ...base, envelopeGain: 0.00001 })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord(
      { ...base, renderGain: 0.00001 })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord(
      { ...base, licensedMusicAssetId: null })).toBeUndefined();
    expect(buildDuckingEnvelopeRecord(null as never)).toBeUndefined();
  });

  it('null scenes/run degrade instead of throwing; bounds hold', () => {
    expect(duckingPlanFingerprint({ scenes: [null] } as never)).toBeNull();
    expect(duckingPlanFingerprint(null as never)).toBeNull();
    expect(auditDuckingEnvelopeForRun(null as never).verdict).toBe('unmeasured');
    expect(buildDuckingEnvelopeRecord({
      ...base,
      scenes: Array.from({ length: 31 }, () => ({ durationSec: 3 })),
    })).toBeUndefined();
    expect(duckingEnvelopePoints({
      voiceWindows: [null], envelopeGain: 0.5, rampMs: 80, reelDurationSec: 9,
    } as never)).toEqual([]);
  });
});
