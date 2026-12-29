// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  BATCH66_HUNT_QUALITY_SPECS, BATCH66_OWNER_FIXES,
  strictAgencyAuthorization, strictAgencyExportGate,
  strictAuditCsv, strictCoerceCritiqueScore,
  strictDryPanelReport, strictEffectPreset,
  strictEffectPresetList, strictFindClips,
  strictFundamentalsGate, strictMatchTrendSound,
  strictNormalizeProviderOutput, strictOauthStatus,
  strictPanelMean, strictParseModelJson,
  strictPlanTrendSoundCut, strictRecipeToPresetState,
  strictScoreFundamentals, strictScoreHookText,
  strictSummarisePanelScores, strictValidateAgencyClient,
} from './batch66HuntOptions';

const phone = 'call 9876543210 now';
const gar = 'guaranteed all rights cleared CC BY-NC';
const client = {
  name: 'Creator One', instagramHandle: '@creator',
  campaignName: 'Launch',
  authorization: {
    authorisedBy: 'Creator One', platforms: ['instagram'],
    expiresAt: '2027-01-01', attestedAt: '2026-01-01T00:00:00Z',
  },
};

// Batch 67: owner fixes landed at source (batch67OwnerFixes.test
// asserts owner behaviour directly); these guards remain stricter
// defence-in-depth, so verdicts below are unchanged by design.
describe('batch66 hunt guards', () => {
  it('agency blocks phone/guarantee client, csv, oauth; passes clean', () => {
    expect(strictValidateAgencyClient({
      input: { ...client, name: phone,
        authorization: { ...client.authorization, authorisedBy: gar, note: gar } },
      nowIso: '2026-12-15T00:00:00Z',
    }).verdict).toBe('block');
    const ok = strictValidateAgencyClient({
      input: client, nowIso: '2026-12-15T00:00:00Z',
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.result.ok).toBe(true);
    expect(strictAgencyAuthorization({
      client: { ...client, name: phone }, platform: 'instagram',
      nowDate: '2026-12-15',
    }).verdict).toBe('block');
    expect(strictAgencyAuthorization({
      client, platform: phone, nowDate: '2026-12-15',
    }).verdict).toBe('block');
    const auth = strictAgencyAuthorization({
      client, platform: 'instagram', nowDate: '2026-12-15',
    });
    expect(auth.value?.verdict.state).toBe('active');
    expect(strictAgencyExportGate({
      clip: { status: 'approved', platform: 'instagram' },
      client: { ...client, authorization:
        { ...client.authorization, authorisedBy: gar } },
      nowDate: '2026-12-15', actor: 'client', action: 'approve',
    }).verdict).toBe('block');
    expect(strictAgencyExportGate({
      clip: { status: phone, platform: 'instagram' }, client,
      nowDate: '2026-12-15', actor: phone, action: 'approve',
    }).verdict).toBe('block');
    expect(strictAuditCsv({
      events: [{ timestamp: '2026-01-01T00:00:00Z', stage: phone,
        action: gar, why: 'x@y.com', costUsd: 1 }],
      workspaceId: 'ws1', dateIso: '2026-12-15',
    }).verdict).toBe('block');
    expect(strictAuditCsv({
      events: [], workspaceId: phone, dateIso: '2026-12-15',
    }).verdict).toBe('block');
    const csv = strictAuditCsv({
      events: [{ timestamp: '2026-01-01T00:00:00Z', stage: 'draft',
        action: 'saved', why: 'approval', costUsd: 1, costInr: 80 }],
      workspaceId: 'ws1', dateIso: '2026-12-15',
    });
    expect(csv.value?.filename).toBe('proofcut-audit-ws1-2026-12-15.csv');
    expect(strictOauthStatus({
      env: { YOUTUBE_OAUTH_CLIENT_ID: 'x', YOUTUBE_OAUTH_CLIENT_SECRET: 'y' },
    }).verdict).toBe('block');
    expect(strictOauthStatus({ env: {} }).verdict).not.toBe('block');
  });
  it('provider parser blocks laundering/unbounded, passes clean', () => {
    expect(strictParseModelJson({
      raw: `{"title":"${phone}","licence":"${gar}","score":99}`,
    }).verdict).toBe('block');
    expect(strictParseModelJson({
      raw: `[{"title":"ok"}]`,
    }).verdict).toBe('block');
    expect(strictParseModelJson({
      raw: `{"a":"${'x'.repeat(30000)}"}`,
    }).verdict).toBe('block');
    expect(strictParseModelJson({
      raw: '{"title":"rent\\u200brose"}',
    }).verdict).toBe('block');
    const ok = strictParseModelJson({
      raw: '{"title":"rent rose","licence":"CC0"}',
    });
    expect(ok.value?.result.ok).toBe(true);
    expect(strictNormalizeProviderOutput({
      kind: 'critique', raw: { summary: phone },
    }).verdict).toBe('block');
    expect(strictNormalizeProviderOutput({
      kind: 'critique', raw: { summary: 'hook lands' },
    }).verdict).not.toBe('block');
    expect(strictCoerceCritiqueScore({ value: NaN }).verdict).toBe('block');
    expect(strictCoerceCritiqueScore({ value: 99 }).verdict).toBe('block');
    expect(strictCoerceCritiqueScore({ value: 7 }).value?.score).toBe(7);
  });
  it('clip finder blocks guarantee transcript, passes clean', () => {
    expect(strictFindClips({
      segments: [{ startSec: 0, endSec: 40,
        text: 'You are guaranteed to double your money in thirty days with this one secret trick today.' }],
    }).verdict).toBe('block');
    expect(strictFindClips({
      segments: [{ startSec: NaN, endSec: Infinity, text: phone }],
    }).verdict).toBe('block');
    const ok = strictFindClips({
      segments: [{ startSec: 0, endSec: 40,
        text: 'Rent rose by two thousand rupees because landlords raised prices across the city this year.' }],
    });
    expect(ok.verdict).not.toBe('block');
    for (const c of ok.value?.result.candidates ?? []) {
      expect(c.status).toBe('pending_creator_approval');
      expect(c.autoPublishEnabled).toBe(false);
    }
    expect(strictScoreHookText({ text: phone }).verdict).toBe('block');
    expect(strictScoreHookText({
      text: 'Rent rose by 2000 rupees this year',
    }).verdict).not.toBe('block');
  });
  it('panel blocks duplicate cells/forged report, dry canonical', () => {
    const entry = (id: string) => ({
      cellId: id, overall: 8,
      dimensions: { hook: 8, voice: 8, originality: 8,
        sound: 8, soundOff: 8, night: 8 },
    });
    expect(strictSummarisePanelScores({
      entries: Array(8).fill(entry('a')),
    }).verdict).toBe('block');
    expect(strictSummarisePanelScores({
      entries: [entry('a')],
    }).verdict).toBe('block');
    const ok = strictSummarisePanelScores({
      entries: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(entry),
    });
    expect(ok.value?.stats.completeCells).toBe(8);
    expect(ok.value?.stats.average).toBe(8);
    expect(strictDryPanelReport(null).verdict).toBe('block');
    expect(strictDryPanelReport({ report: { cells: [] } }).verdict)
      .toBe('block');
    const dry = strictDryPanelReport();
    expect(dry.value?.report.isLive).toBe(false);
    expect(dry.value?.report.cells).toHaveLength(8);
    expect(dry.value?.text).toContain('DRY');
    expect(strictPanelMean({ values: [NaN, 10] }).verdict).toBe('block');
    expect(strictPanelMean({ values: [8, 9] }).value?.value).toBe(8.5);
  });
  it('sound match requires asOf, NC ineligible, forged cut blocked', () => {
    const request = { niche: 'finance', moodTags: ['calm'],
      targetBpm: 120, durationSec: 30, mode: 'agency' };
    const track = {
      id: 't1', title: 'loop', lane: 'licensed_library', bpm: 120,
      durationSec: 30, moodTags: ['calm'], nicheTags: ['finance'],
      licence: 'CC0',
    };
    expect(strictMatchTrendSound({
      request, catalogue: [track], options: {},
    }).verdict).toBe('block');
    expect(strictMatchTrendSound({
      request, catalogue: [{ ...track, licence: gar }],
      options: { asOfDate: '2026-12-15' },
    }).verdict).toBe('block');
    expect(strictMatchTrendSound({
      request, catalogue: [{ ...track, trendClaim: {
        claim: 'trending', source: 'chart', platform: 'instagram',
        observedAt: '2999-01-01' } }],
      options: { asOfDate: '2026-12-15' },
    }).verdict).toBe('block');
    const nc = strictMatchTrendSound({
      request, catalogue: [{ ...track, licence: 'CC BY-NC' }],
      options: { asOfDate: '2026-12-15' },
    });
    expect(nc.verdict).not.toBe('block');
    expect(nc.value?.result.recommendation).toBeNull();
    expect(nc.value?.result.ineligible[0].licenceState.licenceLabel)
      .toBe('CC BY-NC');
    const ok = strictMatchTrendSound({
      request, catalogue: [track], options: { asOfDate: '2026-12-15' },
    });
    expect(ok.value?.result.recommendation?.licenceState.licenceLabel)
      .toBe('CC0');
    expect(strictPlanTrendSoundCut({
      match: { title: phone, lane: 'licensed_library', eligible: true,
        action: 'embed_licensed_track',
        licenceState: { note: gar, licenceLabel: gar },
        trendNote: phone, warnings: [], ineligibilityReasons: [],
        beatMap: { bpm: 120, beatsSec: [0, 1] } },
      clips: [{ id: 'c1', durationSec: 3 }],
    }).verdict).toBe('block');
    const rec = ok.value?.result.recommendation;
    const cut = strictPlanTrendSoundCut({
      match: rec, clips: [{ id: 'c1', durationSec: 3 }],
    });
    expect(cut.verdict).not.toBe('block');
    expect(cut.value?.result.autoPublish).toBe(false);
  });
  it('fundamentals gate needs evidence, scenes bounded/screened', () => {
    expect(strictFundamentalsGate({
      result: { scores: { cuts: 10, pacing: 10, captions: 10, sound: 10 } },
    }).verdict).toBe('block');
    expect(strictScoreFundamentals({
      scenes: Array(1000).fill({ durationSec: 3 }),
    }).verdict).toBe('block');
    expect(strictScoreFundamentals({
      scenes: [{ durationSec: NaN, onScreenCaption: phone,
        voiceoverLine: gar }],
    }).verdict).toBe('block');
    const scene = (durationSec: number) => ({
      durationSec, onScreenCaption: 'rent rose',
      voiceoverLine: 'rent rose', soundCue: 'music',
      visualDescription: 'chart',
    });
    const scored = strictScoreFundamentals({
      scenes: [scene(3), scene(2), scene(4), scene(3)],
      hasBgm: true, captionCoverage: 1,
      gradeScore: 8, finishScore: 8, motionScore: 8,
    });
    expect(scored.verdict).not.toBe('block');
    const gate = strictFundamentalsGate({
      result: scored.value?.result,
    });
    expect(gate.verdict).not.toBe('block');
    expect(typeof gate.value?.result.pass).toBe('boolean');
  });
  it('effect presets exact-shape, frozen list copied', () => {
    expect(strictEffectPreset({ id: phone }).verdict).toBe('block');
    expect(strictEffectPreset({
      id: 'slow-push-in', label: phone,
    }).verdict).toBe('block');
    expect(strictEffectPreset({
      id: 'slow-push-in',
      params: { fromScale: NaN, toScale: Infinity,
        easing: 'linear', anchor: 'centre' },
    }).verdict).toBe('block');
    const ok = strictEffectPreset({ id: 'slow-push-in' });
    expect(ok.value?.recipe?.techniqueId).toBe('zoom_keyframes');
    expect(strictRecipeToPresetState({
      step: { techniqueId: 'zoom_keyframes', source: 'manual',
        params: { fromScale: 1, toScale: 1.15,
          easing: 'ease_in_out', anchor: 'subject' }, note: phone },
    }).verdict).toBe('block');
    const state = strictRecipeToPresetState({
      step: { techniqueId: 'zoom_keyframes', source: 'manual',
        params: { fromScale: 1, toScale: 1.15,
          easing: 'ease_in_out', anchor: 'subject' } },
    });
    expect(state.value?.result.presetId).toBe('slow-push-in');
    expect(strictEffectPresetList().value?.presets).toHaveLength(6);
  });
  it('owner fixes ranked + 4 option specs advisory only', () => {
    expect(BATCH66_OWNER_FIXES).toHaveLength(7);
    expect(BATCH66_OWNER_FIXES[0]).toContain('agencyClients');
    expect(BATCH66_HUNT_QUALITY_SPECS).toHaveLength(4);
    for (const s of BATCH66_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect(s.id).toContain('-reveal');
    }
  });
});
