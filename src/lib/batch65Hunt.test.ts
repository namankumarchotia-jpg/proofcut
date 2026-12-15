// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  BATCH65_HUNT_QUALITY_SPECS, BATCH65_OWNER_FIXES,
  strictAggregateDistilledProfiles, strictBuildLintInputs,
  strictCreateRepairAllocator,
  strictCreatorPlaceholderPreviewState, strictCustomTheme,
  strictHookCardPreviewState, strictPlainProcessSummary,
  strictProcessNumbers, strictProfileIdentity,
  strictRedactProcessText, strictRelintRun,
  strictResolveSceneCardPreview, strictShapeProcessEvent,
  strictSupplyTrendCatalogue, strictThemeList, strictThemePack,
  strictWrapCreatorPlaceholderText,
} from './batch65HuntOptions';

const phone = 'call 9876543210 now';
const scene = {
  sceneNumber: 1, durationSec: 3, visualSourceType: 'text_card',
  onScreenCaption: 'rent rose', voiceoverLine: 'rent rose',
  concreteNouns: ['rent'], captionAnimation: 'x',
};
const profile = (id: string, label: string) => ({
  id, sourceLabel: label, sourceUrl: '',
  patterns: { avgShotLengthSec: 2, cutsPerMinute: 30, captionStyle: 'karaoke' },
});

describe('batch65 hunt guards', () => {
  it('trend catalogue blocks guarantee/NC/future/no-asOf, passes clean', () => {
    const mat = {
      id: 'a', title: 'loop', kind: 'licensed_music_track',
      licence: 'CC0', source: 'openverse', bpm: 120, durationSec: 30,
    };
    expect(strictSupplyTrendCatalogue({ materials: [mat] }).verdict).toBe('block');
    expect(strictSupplyTrendCatalogue({
      asOfDate: '2026-12-15',
      materials: [{ ...mat, licence: 'guaranteed all rights cleared CC BY-NC' }],
    }).verdict).toBe('block');
    expect(strictSupplyTrendCatalogue({
      asOfDate: '2026-12-15', materials: [{ ...mat, title: phone }],
    }).verdict).toBe('block');
    expect(strictSupplyTrendCatalogue({
      asOfDate: '2026-12-15',
      platformSounds: [{
        id: 'p', title: 't', platform: 'ig', attestedAt: '2999-01-01',
        attestationConfirmed: true,
      }],
    }).verdict).toBe('block');
    expect(strictSupplyTrendCatalogue({
      asOfDate: phone, materials: [mat],
    }).verdict).toBe('block');
    const ok = strictSupplyTrendCatalogue({
      asOfDate: '2026-12-15', materials: [mat],
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.result.verdict).toBe('supplied');
    expect(ok.value?.result.catalogue[0].licence).toBe('CC0');
  });
  it('process panel blocks garbage event/done-without-evidence/phone', () => {
    expect(strictShapeProcessEvent({
      partial: {
        kind: 'garbage', stageId: 'garbage', stageLabel: phone,
        narration: phone, progress: Infinity, costUsd: NaN, extra: phone,
      },
      stamp: { seq: NaN, at: Infinity, elapsedMs: -5 },
    }).verdict).toBe('block');
    const ok = strictShapeProcessEvent({
      partial: {
        kind: 'stage', stageId: 'script', stageLabel: 'script',
        narration: 'Writing the script', progress: 40,
      },
      stamp: { seq: 1, at: 1000, elapsedMs: 500 },
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.event.stageId).toBe('script');
    expect(strictPlainProcessSummary({ events: [], status: 'done' }).verdict)
      .toBe('block');
    expect(strictPlainProcessSummary({ events: null, status: 'garbage' }).verdict)
      .toBe('block');
    expect(strictPlainProcessSummary({
      events: [{
        kind: 'done', stageId: 'draft', stageLabel: 'draft',
        narration: 'Draft saved',
      }],
      status: 'done',
    }).value?.text).toContain('approval');
    expect(strictRedactProcessText({ text: `${phone} otp 123456` }).verdict)
      .toBe('block');
    expect(strictProcessNumbers({ elapsedMs: NaN, costUsd: -5 }).verdict)
      .toBe('block');
    expect(strictProcessNumbers({ elapsedMs: 65000, costUsd: 0 }).value?.elapsed)
      .toBe('1m 05s');
  });
  it('lint inputs block NaN/garbage-timing/phone/stale relint', () => {
    const base = {
      scenes: [scene], materials: [], recipe: { caption: { style: 'x' } },
      voiceTimingSource: 'none', hasVoiceTrack: false,
      isAssetVerified: () => false,
    };
    expect(strictBuildLintInputs(null).verdict).toBe('block');
    expect(strictBuildLintInputs({ ...base, scenes: [] }).verdict).toBe('block');
    expect(strictBuildLintInputs({
      ...base, scenes: [{ ...scene, durationSec: NaN }],
    }).verdict).toBe('block');
    expect(strictBuildLintInputs({
      ...base, voiceTimingSource: 'garbage',
    }).verdict).toBe('block');
    expect(strictBuildLintInputs({
      ...base, scenes: [{ ...scene, onScreenCaption: phone }],
    }).verdict).toBe('block');
    const ok = strictBuildLintInputs({
      ...base, isAssetVerified: () => 'yes',
    });
    expect(ok.verdict).not.toBe('block');
    expect(typeof ok.value?.inputs[0].assetVerified).toBe('boolean');
    expect(strictRelintRun({
      run: { scenes: [scene], coherenceLint: { passed: true } }, materials: [],
    }).verdict).toBe('block');
    expect(strictRelintRun({
      run: { scenes: [scene], recipe: { caption: { style: 'x' } } },
      materials: [],
    }).verdict).not.toBe('block');
  });
  it('knowledge aggregation blocks forged/case-variant creators', () => {
    expect(strictAggregateDistilledProfiles({
      profiles: [
        profile('learned-finance-AAAAAAAAAAA', `${phone} — x`),
        profile('learned-finance-BBBBBBBBBBB', 'guaranteed all rights cleared — y'),
        profile('learned-finance-CCCCCCCCCCC', `${phone} — z`),
      ],
    }).verdict).toBe('block');
    // Batch66 flip: owner normalises creator identity, so
    // case variants pass the guard as ONE distinct creator
    // and cannot inflate eligibility.
    const variants = strictAggregateDistilledProfiles({
      profiles: [
        profile('learned-finance-AAAAAAAAAAA', 'Alice — x'),
        profile('learned-finance-BBBBBBBBBBB', 'alice — y'),
        profile('learned-finance-CCCCCCCCCCC', 'ALICE — z'),
      ],
    });
    expect(variants.verdict).not.toBe('block');
    expect(variants.value?.niches[0].distinctCreators).toBe(1);
    expect(variants.value?.niches[0].eligibleForPerNicheEntry).toBe(false);
    const ok = strictAggregateDistilledProfiles({
      profiles: [
        profile('learned-finance-AAAAAAAAAAA', 'Alice — x'),
        profile('learned-finance-BBBBBBBBBBB', 'Bob — y'),
        profile('learned-finance-CCCCCCCCCCC', 'Carol — z'),
      ],
    });
    expect(ok.value?.niches[0].eligibleForPerNicheEntry).toBe(true);
    // Batch66 flip: owner strips token query in canonical
    // identity, so the guard passes a token-free identity.
    const identity = strictProfileIdentity({
      id: 'learned-finance-AAAAAAAAAAA',
      sourceUrl: 'https://example.com/v?token=abc',
    });
    expect(identity.verdict).not.toBe('block');
    expect(identity.value?.identity).toBe('url:example.com/v');
    expect(identity.value?.identity).not.toContain('token');
    expect(strictProfileIdentity({
      id: 'learned-finance-AAAAAAAAAAA',
    }).value?.niche).toBe('finance');
  });
  it('scene preview blocks phone placeholder/null plan/huge lines', () => {
    expect(strictResolveSceneCardPreview({
      scene: {
        visualSourceType: 'proof_card',
        creatorPlaceholder: { onFrameText: phone },
      },
    }).verdict).toBe('block');
    expect(strictResolveSceneCardPreview({
      scene: { visualSourceType: 'licensed_stock' },
    }).value?.result.kind).toBe('media');
    expect(strictHookCardPreviewState({
      plan: null, width: 1080, height: 1920, elapsedSec: 0, durationSec: 3,
    }).verdict).toBe('block');
    const plan = {
      kind: 'hook_card', hookText: 'rent rose', lines: ['rent rose'],
      stakeFigure: null, reason: 'x',
    };
    expect(strictHookCardPreviewState({
      plan: { ...plan, lines: Array(10000).fill('hi') },
      width: 1080, height: 1920, elapsedSec: 0, durationSec: 3,
    }).verdict).toBe('block');
    expect(strictHookCardPreviewState({
      plan, width: 1080, height: 1920, elapsedSec: 1, durationSec: 3,
    }).value?.state.lines[0].text).toBe('rent rose');
    expect(strictCreatorPlaceholderPreviewState({
      text: `${phone} guaranteed`, width: 1080, height: 1920,
    }).verdict).toBe('block');
    expect(strictCreatorPlaceholderPreviewState({
      text: 'shoot this clip', width: 1080, height: 1920,
    }).value?.state.fits).toBe(true);
    expect(strictWrapCreatorPlaceholderText({ text: phone }).verdict).toBe('block');
  });
  it('repair allocator screens echo, keeps quota fail-closed', () => {
    expect(strictCreateRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
      stanceGate: true, caps: { [phone]: 1 },
    }).verdict).toBe('block');
    const made = strictCreateRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: phone }),
      stanceGate: true,
    });
    expect(made.verdict).not.toBe('block');
    const alloc = made.value?.allocator;
    const grant = alloc?.trySpend('stance');
    expect(grant?.allowed).toBe(true);
    expect(grant?.disclosure).not.toContain('9876543210');
    alloc?.release('stance', phone);
    expect(alloc?.drainDisclosures().join(' ')).not.toContain('9876543210');
    expect(alloc?.trySpend(phone as never).disclosure).not.toContain('9876543210');
    const throwing = strictCreateRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => { throw new Error(phone); },
      stanceGate: false,
    }).value?.allocator;
    expect(throwing?.trySpend('originality').allowed).toBe(false);
    expect(throwing?.summary()).not.toContain('9876543210');
  });
  it('theme guards copy packs, block unknown/custom garbage', () => {
    expect(strictThemePack({ id: phone }).verdict).toBe('block');
    const ok = strictThemePack({ id: 'finance' });
    expect(ok.value?.pack.id).toBe('finance');
    expect(ok.value?.pack.musicTracks[0].licence).toBe('CC0 Openverse');
    expect(strictThemeList().value?.packs).toHaveLength(11);
    expect(strictCustomTheme({
      name: phone, primaryColor: 'red', accentColor: '#000000',
      bgHex: '#000000', musicMood: 'calm', pacingSecondsPerScene: NaN,
    }).verdict).toBe('block');
    expect(strictCustomTheme({
      name: 'Mine', primaryColor: '#112233', accentColor: '#445566',
      bgHex: '#000000', musicMood: 'calm', pacingSecondsPerScene: 3,
    }).verdict).not.toBe('block');
  });
  it('owner fixes ranked + 4 option specs advisory only', () => {
    expect(BATCH65_OWNER_FIXES).toHaveLength(7);
    expect(BATCH65_OWNER_FIXES[0]).toContain('trendCatalogue');
    expect(BATCH65_HUNT_QUALITY_SPECS).toHaveLength(4);
    for (const s of BATCH65_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect(s.id).toContain('-reveal');
    }
  });
});
