// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  BATCH62_HUNT_QUALITY_SPECS, BATCH62_OWNER_FIXES,
  strictAuditDuckingEnvelope, strictAuditSeams, strictContrastRatio,
  strictDetectStanceVerdict, strictHookTournamentPromptBlock,
  strictLintBlocksApproval, strictParseCssRgbAlpha, strictParseHex,
  strictPickReadableText, strictPlanBeatSyncCut, strictRankCandidates,
  strictRetimeScenesToVoice, strictRunHookTournament,
  strictSanitizeBeats, strictSanitizeDuckingEnvelope, strictSeamPlan,
  strictSeamPlanDisclosures,
} from './batch62HuntOptions';

const phone = 'call 9876543210 now';

describe('batch62 hunt guards', () => {
  it('hook prompt blocks phone/guarantee, passes clean', () => {
    expect(strictHookTournamentPromptBlock({ topic: phone }).verdict).toBe('block');
    expect(strictHookTournamentPromptBlock({ topic: 'idle cash', buyerDetail: phone }).verdict).toBe('block');
    expect(strictHookTournamentPromptBlock({ topic: 'guaranteed returns' }).verdict).toBe('block');
    const ok = strictHookTournamentPromptBlock({ topic: 'idle cash in savings' });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.prompt).not.toContain('9876543210');
  });
  it('hook tournament blocks empty/sensitive', () => {
    expect(strictRunHookTournament({ candidates: [] }).verdict).toBe('block');
    expect(strictRunHookTournament({ candidates: [{ text: phone }] }).verdict).toBe('block');
  });
  it('rank candidates blocks phone id/guarantee tag, passes clean', () => {
    expect(strictRankCandidates({
      candidates: [{ id: phone, tags: ['cat'] }], concreteNouns: ['cat'],
    }).verdict).toBe('block');
    expect(strictRankCandidates({
      candidates: [{ id: 'a', tags: ['guaranteed returns'] }],
      concreteNouns: ['guaranteed'],
    }).verdict).toBe('block');
    const ok = strictRankCandidates({
      candidates: [{ id: 'a', tags: ['cat'] }], concreteNouns: ['cat'],
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.ranked[0]?.overlapCount).toBe(1);
  });
  it('retime blocks phone line/NaN, lint approval fail-closed', () => {
    expect(strictRetimeScenesToVoice({
      scenes: [{ durationSec: 3, voiceoverLine: phone }],
      voiceLineTimings: [], beatTimestampsSec: [],
    }).verdict).toBe('block');
    expect(strictLintBlocksApproval({ report: null }).verdict).toBe('block');
    expect(strictLintBlocksApproval({ report: { note: phone } }).verdict).toBe('block');
  });
  it('beat sync blocks corrupt, passes clean plan', () => {
    expect(strictPlanBeatSyncCut({ clips: [], beatMap: null }).verdict).toBe('block');
    expect(strictPlanBeatSyncCut({
      clips: [{ id: phone, durationSec: 5 }],
      beatMap: { bpm: 120, beatsSec: [0, 1, 2], source: 'declared' },
    }).verdict).toBe('block');
    const ok = strictPlanBeatSyncCut({
      clips: [{ id: 'a', durationSec: 5 }],
      beatMap: { bpm: 120, beatsSec: [0.5, 1, 1.5, 2, 2.5, 3], source: 'declared' },
    });
    expect(ok.verdict).not.toBe('block');
    expect(strictSanitizeBeats({ beats: [0, 1, 99], totalSec: 5 }).value?.beats)
      .toEqual([1]);
    expect(strictSanitizeBeats({ beats: [0], totalSec: Infinity }).verdict).toBe('block');
  });
  it('ducking forged/corrupt unmeasured, never pass', () => {
    const forged = strictSanitizeDuckingEnvelope({
      raw: { version: 'ducking-envelope-v1-2026-12-14-batch30', source: 'measured' },
    });
    expect(forged.value?.record).toBeNull();
    expect(strictAuditDuckingEnvelope({ run: null }).verdict).toBe('block');
    expect(strictSanitizeDuckingEnvelope({ raw: { note: phone } }).verdict).toBe('block');
  });
  it('seam guards block corrupt/sensitive, pass clean', () => {
    const scenes = [
      { durationSec: 3, visualSourceType: 'broll', soundCue: 'j-cut' },
      { durationSec: 3, visualSourceType: 'broll' },
    ];
    expect(strictAuditSeams({ scenes }).verdict).not.toBe('block');
    expect(strictSeamPlan({ scenes }).verdict).not.toBe('block');
    expect(strictAuditSeams({
      scenes: [{ ...scenes[0], soundCue: phone }, scenes[1]],
    }).verdict).toBe('block');
    expect(strictSeamPlanDisclosures({
      plans: [{ type: 'hard_cut_ok', reason: phone }],
    }).verdict).toBe('block');
  });
  it('stance blocks sensitive/guarantee', () => {
    expect(strictDetectStanceVerdict({ text: `verdict ${phone}` }).verdict).toBe('block');
    expect(strictDetectStanceVerdict({ text: 'guaranteed verdict' }).verdict).toBe('block');
    expect(strictDetectStanceVerdict({ text: 'my verdict: cash drags' }).verdict)
      .not.toBe('block');
  });
  it('contrast guards pin hardened behaviour', () => {
    expect(strictParseHex({ hex: '#ffffff' }).value?.rgb).toEqual({ r: 255, g: 255, b: 255 });
    expect(strictParseHex({ hex: '#zzz' }).verdict).toBe('block');
    expect(strictContrastRatio({
      a: { r: NaN, g: 0, b: 0 }, b: { r: 255, g: 255, b: 255 },
    }).verdict).toBe('block');
    expect(strictContrastRatio({
      a: { r: 0, g: 0, b: 0 }, b: { r: 255, g: 255, b: 255 },
    }).value?.ratio).toBeCloseTo(21, 0);
    expect(strictParseCssRgbAlpha({ css: 'rgba(0,0,0,2)' }).value?.result).toBeNull();
    const pick = strictPickReadableText({
      background: { r: 255, g: 255, b: 255 },
      candidates: { ink: { r: 255, g: 255, b: 255 }, paper: { r: 254, g: 254, b: 254 } },
    });
    expect(pick.value?.result).toBeNull();
  });
  it('owner fixes ranked + 4 option specs advisory only', () => {
    expect(BATCH62_OWNER_FIXES).toHaveLength(7);
    expect(BATCH62_OWNER_FIXES[0]).toContain('hookTournament');
    expect(BATCH62_HUNT_QUALITY_SPECS).toHaveLength(4);
    for (const s of BATCH62_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});
