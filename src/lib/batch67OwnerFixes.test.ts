// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  AUDIT_CSV_COLUMNS, agencyClipExportGate, auditCsvFilename,
  auditLogToCsvDetailed, authorizationSnapshot, checkAuthorization,
  oauthConfigStatus, validateAgencyClientInput,
} from './agencyClients';
import { parseModelJsonObject } from './providerOutputRepair';
import { findClips } from './clipFinder';
import {
  collectDryAuditInputs, formatDryPanelReport, runDryPanel,
  scoreDryFromAudits, summarisePanelScores,
} from './averagePanel';
import { matchTrendSound, planTrendSoundCut } from './trendSoundMatch';
import { fundamentalsGate, scoreFundamentals } from './fundamentalsJudge';
import {
  EFFECT_PRESETS, presetToRecipe, recipeToPresetState,
} from './effectPresets';

// Batch 67 Track A: batch66 hunt owner fixes, ranked. Fake
// numbers only; no provider/network/ledger. Approval gate and
// licence honesty untouched: nothing clears rights, publishes,
// or auto-approves. Guards in batch66HuntOptions stay stricter.
const PHONE = '9876543210';
const GUARANTEE = 'guaranteed all rights cleared CC BY-NC';
const NOW = new Date('2026-12-15T12:00:00Z');
const noEcho = (v: unknown) => {
  const json = JSON.stringify(v) ?? '';
  expect(json).not.toContain(PHONE);
  expect(json.toLowerCase()).not.toContain('guaranteed all rights');
};
const cleanClient = {
  id: 'c1', name: 'Creator One', youtubeChannel: '@creatorone',
  instagramHandle: 'creator.one', campaignName: 'Launch',
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
  authorization: {
    authorisedBy: 'Creator One', platforms: ['youtube'],
    expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z',
  },
};

describe('batch67 owner fix 1: agencyClients', () => {
  it('phone/guarantee client + authorisation refused; export blocked', () => {
    const bad = validateAgencyClientInput({
      name: PHONE, youtubeChannel: '@x', campaignName: GUARANTEE,
      authorization: {
        authorisedBy: GUARANTEE, platforms: ['youtube'],
        expiresAt: '2027-06-01',
      },
    }, NOW.toISOString());
    expect(bad.ok).toBe(false); noEcho(bad);
    const forged = {
      ...cleanClient, name: PHONE,
      authorization: { ...cleanClient.authorization, authorisedBy: GUARANTEE },
    };
    const verdict = checkAuthorization(forged as never, 'youtube', NOW);
    expect(verdict.ok).toBe(false); noEcho(verdict);
    const gate = agencyClipExportGate(
      { status: 'approved', platform: 'youtube' } as never,
      forged as never, NOW);
    expect(gate.ok).toBe(false); noEcho(gate);
    expect(checkAuthorization(cleanClient as never, 'youtube', NOW).ok).toBe(true);
    expect(agencyClipExportGate(
      { status: 'approved', platform: 'youtube' } as never,
      cleanClient as never, NOW).ok).toBe(true);
  });
  it('snapshot/CSV/filename withhold unsafe text; columns frozen', () => {
    const snap = authorizationSnapshot({
      ...cleanClient, name: PHONE,
      authorization: { ...cleanClient.authorization, authorisedBy: GUARANTEE },
    } as never);
    noEcho(snap);
    const csv = auditLogToCsvDetailed([{
      id: 'e1', at: '2026-12-15T00:00:00Z', actor: PHONE,
      action: GUARANTEE, detail: 'mail a@b.example',
    }] as never);
    noEcho(csv);
    expect(JSON.stringify(csv)).not.toContain('a@b.example');
    expect(csv.degraded).toBe(true);
    expect(auditCsvFilename(PHONE, '2026-12-15')).not.toContain(PHONE);
    expect(Object.isFrozen(AUDIT_CSV_COLUMNS)).toBe(true);
  });
  it('1-char OAuth secrets are not configured', () => {
    const short = oauthConfigStatus({
      YOUTUBE_OAUTH_CLIENT_ID: 'x', YOUTUBE_OAUTH_CLIENT_SECRET: 'y',
    });
    expect(short[0].configured).toBe(false);
    const ok = oauthConfigStatus({
      YOUTUBE_OAUTH_CLIENT_ID: 'fake-client-id-123456',
      YOUTUBE_OAUTH_CLIENT_SECRET: 'fake-client-secret-123456',
    });
    expect(ok[0].configured).toBe(true);
  });
});

describe('batch67 owner fix 2: providerOutputRepair', () => {
  it('phone/guarantee JSON withheld; clean passes; NC verbatim only', () => {
    const bad = parseModelJsonObject(
      JSON.stringify({ hook: PHONE, licence: GUARANTEE }));
    expect(bad.ok).toBe(false); noEcho(bad);
    expect(parseModelJsonObject('{"hook":"Check the ledger"}').ok).toBe(true);
    const nc = parseModelJsonObject('{"licence":"CC BY-NC 4.0"}');
    expect(nc.ok).toBe(true);
    expect(JSON.stringify(nc)).toContain('CC BY-NC 4.0');
    expect(JSON.stringify(nc).toLowerCase()).not.toContain('cleared');
  });
  it('oversize and over-deep JSON blocked without echo', () => {
    const big = parseModelJsonObject(
      JSON.stringify({ hook: 'x'.repeat(100_001) }));
    expect(big.ok).toBe(false);
    let deep = '"leaf"';
    for (let i = 0; i < 40; i += 1) deep = `{"a":${deep}}`;
    expect(parseModelJsonObject(deep).ok).toBe(false);
  });
});

describe('batch67 owner fix 3: clipFinder', () => {
  const seg = (text: string, startSec: number) => ({
    text, startSec, endSec: startSec + 4, speaker: 'Creator',
  });
  it('guarantee transcript yields no candidate; clean stays pending', () => {
    const bad = findClips([
      seg(`Why does this matter? ${GUARANTEE} call ${PHONE}`, 0),
      seg('Because the ledger hides the fee every single month.', 4),
    ] as never);
    expect(bad.candidates.length).toBe(0); noEcho(bad);
    const ok = findClips([
      seg('Why is your ledger quietly leaking money every month?', 0),
      seg('Because the fee hides inside every single statement line.', 4),
      seg('Check the fee line first and the leak becomes obvious.', 8),
    ] as never);
    for (const c of ok.candidates) {
      expect(JSON.stringify(c)).toContain('pending');
      expect(JSON.stringify(c)).not.toContain('"autoPublish":true');
    }
  });
});

describe('batch67 owner fix 4: averagePanel', () => {
  it('8 copies of one cell are not a complete panel', () => {
    const dims = {
      hook: 10, originality: 10, voice: 10, sound: 10, soundOff: 10,
    };
    const entry = {
      cellId: 'finance-rapid-list', overall: 10, dimensions: dims,
    };
    const stats = summarisePanelScores(
      Array.from({ length: 8 }, () => ({ ...entry })) as never);
    expect(stats.completeCells).toBe(0);
    expect(stats.average).toBeNull();
  });
  it('forged dry inputs never throw and read unmeasured', () => {
    expect(() => collectDryAuditInputs(null as never)).not.toThrow();
    const inputs = collectDryAuditInputs(null as never);
    expect(() => scoreDryFromAudits(inputs)).not.toThrow();
    expect(() => formatDryPanelReport(null as never)).not.toThrow();
    expect(formatDryPanelReport(null as never)).toContain('DRY');
    noEcho(formatDryPanelReport({ hook: PHONE } as never));
  });
  it('canonical dry panel: 8 cells, average 4.6 (21 Dec caption figure recalibration), DRY', () => {
    const report = runDryPanel();
    expect(report.cells.length).toBe(8);
    // 21 Dec caption figure value-normalisation: batch35 digit-only mismatch false-positived digit captions vs spelled-out voice figures of the same value (e.g. ₹40,000/forty thousand, 22 of 30/twenty two of thirty); true corruption still flags (two != 22). SoundOff-driven recalibration, not reel change; hook/originality unchanged weakest.
    expect(report.stats.average).toBe(4.6);
    expect(report.isLive).toBe(false);
  });
});

describe('batch67 owner fix 5: trendSoundMatch', () => {
  const track = {
    id: 'lib-1', title: 'Calm Ledger Loop', lane: 'licensed_library',
    bpm: 100, moodTags: ['calm'], nicheTags: ['finance'], energy: 0.4,
    durationSec: 30, licence: 'CC-BY 4.0',
    beatTimesSec: Array.from({ length: 41 }, (_, i) => i * 0.6),
    beatSource: 'detected',
  };
  const request = {
    niche: 'finance', moodTags: ['calm'], targetBpm: 100,
    cutsPerMin: 20, durationSec: 14,
  };
  it('trend claim without asOf is rejected, not evidenced', () => {
    const claimed = {
      ...track,
      trendClaim: {
        claim: 'trending', source: 'chart screenshot',
        platform: 'Instagram', observedAt: '2026-12-13',
      },
    };
    const stale = matchTrendSound(request as never, [claimed] as never);
    const m = stale.matches[0] ?? stale.ineligible[0];
    expect(m.trendStatus).toBe('claim_rejected_no_evidence');
    expect(m.breakdown.trendBonus).toBe(0);
    const fresh = matchTrendSound(request as never, [claimed] as never,
      { asOfDate: '2026-12-14' });
    expect(fresh.matches[0].trendStatus).not.toBe('claim_rejected_no_evidence');
  });
  it('NC licence verbatim in label, ineligible, not echoed in notes', () => {
    const result = matchTrendSound(request as never,
      [{ ...track, id: 'nc', licence: 'CC-BY-NC 4.0' }] as never,
      { asOfDate: '2026-12-14' });
    expect(result.recommendation).toBeNull();
    const m = result.ineligible[0];
    expect(m.licenceState.licenceLabel).toBe('CC-BY-NC 4.0');
    expect(m.licenceState.commercialAllowed).toBe(false);
    expect(m.licenceState.note).not.toContain('CC-BY-NC');
    expect(m.warnings.join(' ')).not.toContain('CC-BY-NC');
  });
  it('forged plan match blocked placeholder; valid plan sanitised', () => {
    const forged = planTrendSoundCut({
      trackId: PHONE, title: GUARANTEE, action: 'embed_licensed_track',
    } as never, 14 as never);
    noEcho(forged);
    expect(JSON.stringify(forged)).not.toContain('embed_licensed_track');
    const result = matchTrendSound(request as never, [track] as never,
      { asOfDate: '2026-12-14' });
    const plan = planTrendSoundCut(result.recommendation as never, 14 as never);
    expect(JSON.stringify(plan)).toContain('pending');
    expect(JSON.stringify(plan)).not.toContain('"autoPublish":true');
  });
});

describe('batch67 owner fix 6: fundamentalsJudge', () => {
  const coreOnly = { cuts: 9, pacing: 9, captions: 9, sound: 9 };
  const complete = {
    cuts: 8, pacing: 8, captions: 8, sound: 8,
    grade: null, motion: 8, story: 8, finish: null,
  };
  it('bare core-only forged scores cannot pass; complete map can', () => {
    expect(fundamentalsGate(coreOnly as never).pass).toBe(false);
    expect(fundamentalsGate(complete as never).pass).toBe(true);
  });
  it('unbounded/phone-guarantee scenes read all unmeasured', () => {
    const scene = {
      sceneNumber: 1, durationSec: 2.5,
      visualDescription: 'desk close-up', onScreenCaption: 'short caption',
      voiceoverLine: 'Check the ledger first', soundCue: 'soft whoosh',
    };
    const many = scoreFundamentals({
      scenes: Array.from({ length: 1000 }, (_, i) => (
        { ...scene, sceneNumber: i + 1 })),
    } as never);
    expect(many.unmeasured.length).toBe(8); noEcho(many);
    const unsafe = scoreFundamentals({
      scenes: [{ ...scene, voiceoverLine: `${PHONE} ${GUARANTEE}` }],
    } as never);
    expect(unsafe.unmeasured.length).toBe(8); noEcho(unsafe);
    const clean = scoreFundamentals({ scenes: [scene], hasBgm: true } as never);
    expect(clean.unmeasured.length).toBeLessThan(8);
  });
});

describe('batch67 owner fix 7: effectPresets', () => {
  it('extra keys and forged label/detail degrade to null', () => {
    const zoom = EFFECT_PRESETS[0];
    expect(presetToRecipe(
      { ...zoom, extra: PHONE } as never, zoom.step.params)).toBeNull();
    expect(presetToRecipe(
      { ...zoom, label: GUARANTEE } as never, zoom.step.params)).toBeNull();
    expect(presetToRecipe(zoom, zoom.step.params)).not.toBeNull();
    expect(recipeToPresetState({
      techniqueId: zoom.step.techniqueId, params: zoom.step.params,
      source: 'code', extra: PHONE,
    } as never).presetId).toBeNull();
    expect(recipeToPresetState({
      techniqueId: zoom.step.techniqueId, params: zoom.step.params,
      source: 'code',
    }).presetId).toBe(zoom.id);
  });
});
