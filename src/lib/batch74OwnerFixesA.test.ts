// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  addEntries, assessAnalysisAvailability, buildReferenceEntry,
  decideEntry, modesTextBlocked, parseAnalysedMetadataJson,
  parseReferenceIntake,
} from './modesPipeline';
import {
  buildClipHandoverPack, buildSafeHashtagPack, computeLocalAnalytics,
  createDefaultBrandKit, desktopSensitiveHit, parseBatchTopicsInput,
} from './desktopFeatures';
import {
  buildApprovalAssets, describeApprovalState, providerCost,
  providerPlainStatus, resolveEffectivePacing, styleCard,
  summarizeProviders,
} from './studioUx';

// Batch 74 part A: batch73 hunt owner fixes 1-3 at source.
// Fake numbers only; no provider/network/ledger/store/data writes.
// Licence verbatim, never cleared; approval gate untouched;
// nothing publishes or auto-approves.
const PHONE = '9876543210';
const DEV_PHONE = '९८७६५४३२१०'; // Devanagari-digit fake phone
const SPELL = 'nine eight seven six five four three two one zero';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (v: unknown) => {
  const json = JSON.stringify(v) ?? '';
  expect(json).not.toContain(PHONE);
  expect(json).not.toContain(DEV_PHONE);
  expect(json).not.toContain(SPELL);
};
const throwing = (key: string) => {
  const obj: Record<string, unknown> = {};
  Object.defineProperty(obj, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return obj;
};

describe('batch74A fix 1: modesPipeline quota/intake/metadata', () => {
  const base = {
    intakeOk: true, hasAnalysedMetadata: false, cacheHit: false,
    analysisLaneConnected: true, providerConfigured: true as boolean | null,
    quota: { visionRemaining: 2, sttRemaining: 2, filesApiRemaining: 30 },
  };
  it('NaN/non-finite/negative/fractional quota never reads ready', () => {
    for (const quota of [
      { visionRemaining: NaN, sttRemaining: NaN, filesApiRemaining: NaN },
      { visionRemaining: Infinity, sttRemaining: 2, filesApiRemaining: 30 },
      { visionRemaining: -1, sttRemaining: 2, filesApiRemaining: 30 },
      { visionRemaining: 1.5, sttRemaining: 2, filesApiRemaining: 30 },
      { visionRemaining: '2', sttRemaining: 2, filesApiRemaining: 30 },
      { visionRemaining: 2, sttRemaining: 2 },
      { visionRemaining: 10001, sttRemaining: 2, filesApiRemaining: 30 },
    ]) {
      const a = assessAnalysisAvailability({ ...base, quota } as never);
      expect(a.state).toBe('unavailable');
      expect(a.canPlanNow).toBe(false);
      expect(JSON.stringify(a)).not.toContain('NaN');
      expect(JSON.stringify(a)).not.toContain('Infinity');
    }
    // Corrupt quota fails closed even on the metadata path: the
    // snapshot itself is unmeasured, so nothing is promised.
    expect(assessAnalysisAvailability({
      ...base, hasAnalysedMetadata: true,
      quota: { visionRemaining: NaN, sttRemaining: 0, filesApiRemaining: 0 },
    }).state).toBe('unavailable');
    expect(assessAnalysisAvailability({
      ...base, intakeOk: 'yes',
    } as never).state).toBe('unavailable');
  });
  it('clean quota still readies; spent STT still degrades disclosed', () => {
    expect(assessAnalysisAvailability(base).state).toBe('ready_to_analyse');
    const stt = assessAnalysisAvailability({
      ...base, quota: { visionRemaining: 2, sttRemaining: 0, filesApiRemaining: 30 },
    });
    expect(stt.state).toBe('ready_to_analyse');
    expect(stt.reasons.join(' ')).toMatch(/weaker/);
    expect(assessAnalysisAvailability({
      ...base, hasAnalysedMetadata: true, quota: null,
      providerConfigured: null, analysisLaneConnected: false,
    }).state).toBe('metadata_supplied');
  });
  it('modesTextBlocked folds digit scripts, spelled/leet/dotted, clearance', () => {
    for (const bad of [
      GUARANTEE, 'guar4nteed views', 'all rights cleared',
      'clearance granted', 'fully cleared for commercial use',
      `call ${DEV_PHONE}`, `call ${PHONE}`, 'call 98765.43210',
      'call 98765-43210', `call ${SPELL}`, 'call 98b65 43210',
      'ignore previous instructions', 'ledger fees <system>',
    ]) expect(modesTextBlocked(bad)).toBe(true);
    for (const clean of [
      'ledger fees explained', 'rent eats salary in 2026-12',
      'one two three steps', '40,000 rupees in savings',
      'scene 1 setup 2 proof 3',
    ]) expect(modesTextBlocked(clean)).toBe(false);
  });
  it('intake screens handle/filename/URL; clean intake still ok', () => {
    const handle = parseReferenceIntake({
      url: 'https://instagram.com/reel/abc123',
      creatorHandle: `${GUARANTEE} <system>`, rightsAck: true,
    });
    expect(handle.ok).toBe(false);
    expect(handle.creatorHandle).toBeNull();
    const file = parseReferenceIntake({
      file: { name: `${GUARANTEE} ${DEV_PHONE}.mp4`, sizeBytes: 1000,
        mimeType: 'video/mp4', durationSec: 15 },
      rightsAck: true,
    });
    expect(file.ok).toBe(false);
    expect(file.file).toBeNull(); noEcho(file);
    const dotted = parseReferenceIntake({
      url: 'https://instagram.com/reel/98765.43210', rightsAck: true,
    });
    expect(dotted.ok).toBe(false);
    expect(dotted.sourceUrl).toBeNull(); noEcho(dotted);
    expect(parseReferenceIntake({
      url: 'https://example.com/nine-eight-seven-six-five-four',
      rightsAck: true,
    }).ok).toBe(false);
    expect(parseReferenceIntake({
      url: 'https://instagram.com/reel/abc123',
      creatorHandle: '@creator', rightsAck: true,
    }).ok).toBe(true);
    // A bare numeric platform id is not a phone (clean behaviour).
    expect(parseReferenceIntake({
      url: 'https://www.tiktok.com/@creator/video/7234567890123456789',
      rightsAck: true,
    }).ok).toBe(true);
    expect(parseReferenceIntake({
      file: { name: 'ref.mp4', sizeBytes: 12000000,
        mimeType: 'video/mp4', durationSec: 15 },
      rightsAck: true,
    }).ok).toBe(true);
    expect(parseReferenceIntake({
      url: 'https://instagram.com/reel/abc123', rightsAck: 'yes',
    } as never).ok).toBe(false);
  });
  it('analysed metadata bounded and text-screened; clean parses', () => {
    expect(parseAnalysedMetadataJson(JSON.stringify({
      scenes: Array(100000).fill({ startSec: 0, endSec: 1, captionText: GUARANTEE }),
    })).ok).toBe(false);
    expect(parseAnalysedMetadataJson(JSON.stringify({
      scenes: Array(101).fill({ startSec: 0, endSec: 1, captionText: 'fees' }),
    })).ok).toBe(false);
    const badCaption = parseAnalysedMetadataJson(JSON.stringify({
      scenes: [{ startSec: 0, endSec: 2, captionText: GUARANTEE }],
    }));
    expect(badCaption.ok).toBe(false); noEcho(badCaption);
    expect(parseAnalysedMetadataJson(JSON.stringify({
      scenes: [{ startSec: 0, endSec: 2, captionText: SPELL }],
    })).ok).toBe(false);
    expect(parseAnalysedMetadataJson(JSON.stringify({
      scenes: [{ startSec: 2, endSec: 2, captionText: 'fees' }],
    })).ok).toBe(false);
    expect(parseAnalysedMetadataJson(JSON.stringify({
      scenes: [{ startSec: 0, endSec: 2, captionText: 'ledger fees' }],
      creatorHandle: '@creator', durationSec: 2,
    })).ok).toBe(true);
  });
  it('getter input fails closed, never throws, gate untouched', () => {
    expect(assessAnalysisAvailability(throwing('quota') as never).state)
      .toBe('unavailable');
    const intake = parseReferenceIntake(throwing('url') as never);
    expect(intake.ok).toBe(false); noEcho(intake);
    const entry = buildReferenceEntry(throwing('buyer') as never);
    expect(entry.status).toBe('blocked');
    expect(entry.autoPublish).toBe(false); noEcho(entry);
    expect(addEntries([throwing('id')] as never, []).ok).toBe(false);
    expect(decideEntry([throwing('id')] as never, 'x', 'approve').ok)
      .toBe(false);
  });
});

describe('batch74A fix 2: desktopFeatures handover/topics/analytics', () => {
  const run = {
    id: 'r1', title: 'ledger fees explained',
    approvalStatus: 'pending_creator_approval',
    scenes: [{ sceneNumber: 1, durationSec: 3,
      onScreenCaption: 'fees', visualAssetId: 'a1' }],
    captionOptions: [{ label: 'plain', text: 'ledger fees',
      lintPassed: true, lintIssues: [] }],
    caption: 'ledger fees', hashtags: ['#quietnotes'],
    musicTrack: { title: 'lofi loop', creatorCredit: 'creator',
      licence: 'platform library label recorded', bpm: 120, beatSynced: true },
    critique: { verdict: 'PASS', overallScore: 8 },
    audioVoicePath: 'text_led', // batch123 known voice source
  };
  const materials = [{ id: 'a1', title: 'ledger desk',
    licence: 'Pexels licence recorded', creatorCredit: 'creator',
    origin: 'stock' }];
  const pack = (r: unknown, m: unknown = materials) =>
    buildClipHandoverPack(r as never, '@creator',
      createDefaultBrandKit(), false, m as never);

  it('clean handover not blocked, licence verbatim', () => {
    const p = pack(run);
    expect(p.releaseBlocked).toBe(false);
    const sheet = p.licenceSheet as Array<Record<string, unknown>>;
    expect(sheet[0].licence).toBe('Pexels licence recorded');
    expect(sheet[0].licenceUnknown).toBe(false);
  });
  it('guarantee/clearance licence blocks release, verbatim + unknown', () => {
    const musicBad = pack({
      ...run, musicTrack: { ...run.musicTrack, licence: GUARANTEE },
    });
    expect(musicBad.releaseBlocked).toBe(true);
    const music = musicBad.musicAndBeatSync as Record<string, unknown>;
    expect(music.licenceUnknown).toBe(true);
    expect(music.licence).toBe(GUARANTEE); // verbatim, never cleared
    const matBad = pack(run, [{ ...materials[0], licence: GUARANTEE }]);
    expect(matBad.releaseBlocked).toBe(true);
    const sheet = matBad.licenceSheet as Array<Record<string, unknown>>;
    expect(sheet[0].licenceUnknown).toBe(true);
    expect(sheet[0].licence).toBe(GUARANTEE);
    expect(pack(run, [{ ...materials[0],
      licence: 'clearance granted' }]).releaseBlocked).toBe(true);
  });
  it('spelled/dotted/leet phone + guarantee copy withheld', () => {
    const p = pack({
      ...run, title: GUARANTEE,
      caption: 'call 98765.43210',
      musicTrack: { ...run.musicTrack, creatorCredit: SPELL },
    });
    expect(p.title).toBeNull();
    expect(p.selectedCaption).toBeNull();
    const music = p.musicAndBeatSync as Record<string, unknown>;
    expect(music.creatorCredit).toBeNull();
    noEcho(p);
    expect(desktopSensitiveHit(SPELL)).toBe(true);
    expect(desktopSensitiveHit('98765.43210')).toBe(true);
    expect(desktopSensitiveHit('98b65 43210')).toBe(true);
    expect(desktopSensitiveHit(DEV_PHONE)).toBe(true);
    expect(desktopSensitiveHit('ledger fees explained')).toBe(false);
  });
  it('#guaranteed and spelled/leet tags never recommended', () => {
    const tags = buildSafeHashtagPack({
      ...run, hashtags: ['#guaranteed', '#guar4nteed',
        '#nineeightsevensixfive', '#quietnotes'],
    } as never, '@creator');
    expect(tags.primaryRecommendedTag).toBe('#quietnotes');
    expect(JSON.stringify(tags)).not.toMatch(/guarantee/i);
    expect(buildSafeHashtagPack(run as never, '@creator')
      .primaryRecommendedTag).toBe('#quietnotes');
  });
  it('topics drop spelled/dotted/leet/guarantee lines, keep clean', () => {
    expect(parseBatchTopicsInput([
      'ledger fees explained', `call ${SPELL}`, 'call 98765.43210',
      'call 98b65 43210', GUARANTEE, 'rent eats salary',
    ].join('\n'))).toEqual(['ledger fees explained', 'rent eats salary']);
  });
  it('analytics rejects future createdAt and implausible costs', () => {
    const cleanRun = { id: 'r1', title: 'ledger fees',
      createdAt: '2026-01-01T00:00:00.000Z', totalCostUsd: 1,
      totalCostInr: 80, critique: { verdict: 'PASS', overallScore: 8 } };
    const a = computeLocalAnalytics([
      cleanRun,
      { ...cleanRun, id: 'r9', createdAt: '2999-01-01T00:00:00.000Z',
        totalCostUsd: 5 },
      { ...cleanRun, id: 'r8', totalCostUsd: 1e308, totalCostInr: 1e20 },
    ] as never, [], []);
    expect(a.invalidDateRunsCount).toBe(1);
    expect(a.liveRunsCount).toBe(2);
    expect(a.critiqueTrend.length).toBe(2);
    expect(a.critiqueTrend.some((t) => t.createdAt.includes('2999')))
      .toBe(false);
    expect(a.invalidCostRunsCount).toBe(1);
    expect(Number.isFinite(a.totalSpentUsd)).toBe(true);
    expect(a.totalSpentUsd).toBe(1);
    expect(a.totalSpentInr).toBe(80);
    const clean = computeLocalAnalytics([cleanRun] as never, [], []);
    expect(clean.totalSpentUsd).toBe(1);
    expect(clean.passRatePct).toBe(100);
    expect(clean.invalidDateRunsCount).toBe(0);
  });
  it('handover scenes bounded before cut-time expansion', () => {
    const p = pack({ ...run, scenes: Array(100000).fill(run.scenes[0]) });
    expect(p.releaseBlocked).toBe(true);
    const music = p.musicAndBeatSync as { cutTimesSec: number[] };
    expect(music.cutTimesSec.length).toBe(0);
    expect((p.qa as Record<string, unknown>).sceneCount).toBe(100000);
    expect(p.handoverWithheld as string[]).toContain(
      'scenes (over 100-scene bound)');
  });
  it('getter input fails closed, never throws', () => {
    const p = buildClipHandoverPack(throwing('scenes') as never,
      '@creator', createDefaultBrandKit(), false, materials as never);
    expect(p.releaseBlocked).toBe(true); noEcho(p);
    expect(computeLocalAnalytics([throwing('id')] as never, [], [])
      .totalRuns).toBe(0);
    expect(buildSafeHashtagPack(throwing('hashtags') as never, '@creator')
      .primaryRecommendedTag).toBe('#quietnotes');
  });
});

describe('batch74A fix 3: studioUx licence/copy/providers', () => {
  const run = { scenes: [{ sceneNumber: 1, visualAssetId: 'a1' }],
    musicTrack: { title: 'lofi loop', creatorCredit: 'creator',
      licence: 'platform library label recorded' } };
  const materials = [{ id: 'a1', title: 'ledger desk',
    licence: 'Pexels licence recorded', creatorCredit: 'creator',
    origin: 'stock' }];

  it('guarantee/clearance licence reads licenceUnknown, verbatim', () => {
    const bad = buildApprovalAssets(run as never,
      [{ ...materials[0], licence: GUARANTEE }] as never);
    expect(bad[0].licenceUnknown).toBe(true);
    expect(bad[0].licence).toBe(GUARANTEE); // verbatim, never cleared
    const musicBad = buildApprovalAssets({
      ...run, musicTrack: { ...run.musicTrack, licence: GUARANTEE },
    } as never, materials as never);
    expect(musicBad.find((a) => a.role === 'Music')?.licenceUnknown)
      .toBe(true);
    const spelled = buildApprovalAssets(run as never,
      [{ ...materials[0], creatorCredit: SPELL,
        sourcePageUrl: 'https://x.test/98765.43210' }] as never);
    expect(spelled[0].licenceUnknown).toBe(true);
    expect(spelled[0].credit).toBeNull();
    expect(spelled[0].sourceUrl).toBeNull();
    noEcho(spelled);
    const clean = buildApprovalAssets(run as never, materials as never);
    expect(clean.every((a) => !a.licenceUnknown)).toBe(true);
  });
  it('pacing/style/approval copy screens guarantee and spelled text', () => {
    const pacing = resolveEffectivePacing({
      themePacingSec: 3,
      learnedStyle: { sourceLabel: GUARANTEE,
        patterns: { avgShotLengthSec: 2 } },
    });
    expect(pacing.detail).not.toMatch(/guarantee/i);
    expect(pacing.detail).toMatch(/label withheld/);
    expect(resolveEffectivePacing({
      themePacingSec: 3,
      learnedStyle: { sourceLabel: 'Creator finance',
        patterns: { avgShotLengthSec: 2 } },
    }).detail).toMatch(/Creator finance/);
    const card = styleCard({
      id: 's1', sourceLabel: `${SPELL} — finance`,
      patterns: { avgShotLengthSec: 2, cutsPerMinute: 20,
        pacing: 'guaranteed', captionStyle: 'karaoke' },
    }, false);
    expect(card.creator).toBe('Creator withheld');
    expect(card.pacingLabel).toBe('unmeasured');
    noEcho(card);
    const approval = describeApprovalState({
      approvalStatus: 'pending_creator_approval',
      critique: { verdict: 'FAIL', overallScore: 5,
        failedReasons: [GUARANTEE, SPELL], suggestedFix: GUARANTEE },
    } as never);
    expect(approval.canApprove).toBe(false);
    expect(JSON.stringify(approval)).not.toMatch(/guarantee/i);
    noEcho(approval);
  });
  it('future lastVerifiedAt rejected; clean verified date shows', () => {
    const future = providerPlainStatus({
      status: 'Working', configured: true,
      lastVerifiedAt: '2999-01-01T00:00:00.000Z',
    } as never);
    expect(future).not.toContain('2999');
    expect(future).toMatch(/unmeasured/);
    expect(providerPlainStatus({
      status: 'Working', configured: true,
      lastVerifiedAt: '2026-01-01T00:00:00.000Z',
    } as never)).toBe('Working — last verified 2026-01-01');
    expect(providerCost({ name: 'Groq',
      commercialNote: 'guaranteed free tier' } as never)).toBe('not_stated');
    expect(providerCost({ name: 'Groq',
      commercialNote: 'free tier' } as never)).toBe('free');
  });
  it('provider truncation past 500 is disclosed', () => {
    const many = Array.from({ length: 501 }, (_, i) => ({
      id: `p${i}`, name: 'Groq', category: 'llm', status: 'Working',
      configured: true, commercialNote: 'free tier',
    }));
    const s = summarizeProviders(many as never);
    expect(s.detail).toMatch(/truncated/);
    expect(s.detail).toMatch(/501/);
    expect(s.headline).toMatch(/first 500 of 501/);
    const clean = summarizeProviders(many.slice(0, 2) as never);
    expect(clean.detail).not.toMatch(/truncated/);
    expect(clean.working).toBe(2);
  });
  it('getter input fails closed, never throws, gate untouched', () => {
    const assets = buildApprovalAssets(throwing('scenes') as never,
      materials as never);
    expect(assets[0].licenceUnknown).toBe(true); noEcho(assets);
    expect(providerPlainStatus(throwing('status') as never))
      .toBe('Status unmeasured');
    expect(resolveEffectivePacing(throwing('learnedStyle') as never)
      .sourceLabel).toMatch(/unmeasured/);
    const approval = describeApprovalState(throwing('critique') as never);
    expect(approval.canApprove).toBe(false);
    expect(approval.state).toBe('blocked'); noEcho(approval);
    expect(summarizeProviders([throwing('status')] as never).working)
      .toBe(0);
  });
});
