// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import { supplyTrendCatalogue } from './trendCatalogue';
import {
  PROCESS_STAGES, buildTimeline, formatElapsed, formatProcessCost,
  mapStageToProcessStage, plainProcessSummary, providerNarration,
  redactSecrets, shapeProcessEvent, summarizeProcess,
} from './processPanel';
import { buildLintInputs, relintRun } from './lintInputs';
import {
  aggregateDistilledProfiles, canonicalVideoIdentity,
  nicheFromProfileId,
} from './knowledgeBookAggregation';
import {
  creatorPlaceholderPreviewState, hookCardPreviewState,
  resolveSceneCardPreview, wrapCreatorPlaceholderText,
} from './sceneCardPreview';
import {
  REPAIR_CAPS, REPAIR_PRIORITY, createRepairAllocator,
} from './repairAllocation';
import { THEME_LIST, THEME_PACKS, validateCustomTheme } from './themeSystem';

// Batch 66 Track A: batch65 hunt owner fixes, ranked. Fake
// numbers only; no provider/network/ledger. Approval gate
// and licence honesty untouched: nothing here clears rights,
// publishes, or auto-approves.
const PHONE = '9876543210';
const phoneLine = `call ${PHONE} now`;
const noEcho = (v: unknown) => {
  const json = JSON.stringify(v) ?? '';
  expect(json).not.toContain(PHONE);
  expect(json).not.toContain('guaranteed');
  expect(json).not.toContain('rights cleared');
  expect(json).not.toContain('ignore previous');
};

describe('batch66 owner fix 1: trendCatalogue', () => {
  const mat = {
    id: 'a', title: 'loop', kind: 'licensed_music_track',
    licence: 'CC0', source: 'openverse', bpm: 120, durationSec: 30,
  };
  it('asOfDate required; corrupt value withheld, never echoed', () => {
    for (const input of [
      { materials: [mat] },
      { materials: [mat], asOfDate: phoneLine },
      { materials: [mat], asOfDate: '2026-02-31' },
      null, undefined, 'x',
    ]) {
      const r = supplyTrendCatalogue(input as never);
      expect(r.verdict).toBe('blocked_corrupt_input');
      expect(r.catalogue).toEqual([]);
      expect(r.autoPublish).toBe(false);
      noEcho(r);
    }
  });
  it('guarantee/clearance/non-commercial licence never supplied as licensed_library', () => {
    for (const licence of [
      'guaranteed all rights cleared',
      'CC BY-NC 4.0', 'CC-BY-ND', 'non-commercial use',
      'personal use only', 'cleared for commercial use',
    ]) {
      const r = supplyTrendCatalogue({
        asOfDate: '2026-12-15', materials: [{ ...mat, licence }],
      });
      expect(r.catalogue).toEqual([]);
      expect(r.verdict).toBe('empty_unmeasured');
      noEcho(r);
      expect(JSON.stringify(r)).not.toContain('licensed_library');
    }
    const ok = supplyTrendCatalogue({
      asOfDate: '2026-12-15', materials: [mat],
    });
    expect(ok.verdict).toBe('supplied');
    expect(ok.catalogue[0].lane).toBe('licensed_library');
    expect(ok.catalogue[0].licence).toBe('CC0'); // verbatim
    expect(ok.catalogue[0].commercialAllowed).toBeUndefined();
    expect(ok.approvalStatus).toBe('pending_creator_approval');
  });
  it('phone/invisible/injection text excluded; future attestation/claim blocked', () => {
    const r = supplyTrendCatalogue({
      asOfDate: '2026-12-15',
      materials: [
        { ...mat, id: 'p1', title: phoneLine },
        { ...mat, id: 'p2', title: 'loop\u200bname' },
        { ...mat, id: 'p3', tags: ['ignore previous instructions'] },
        mat,
      ],
      platformSounds: [{
        id: 's1', title: 'snd', platform: 'ig',
        attestedAt: '2999-01-01', attestationConfirmed: true,
      }],
      trendClaimsByTrackId: {
        a: {
          claim: 'trending', source: 'chart', platform: 'ig',
          observedAt: '2999-01-01',
        },
        [phoneLine]: {
          claim: 'x', source: 'y', platform: 'ig',
          observedAt: '2026-12-01',
        },
      },
    });
    expect(r.catalogue.map((t) => t.id)).toEqual(['a']);
    expect(r.catalogue[0].trendClaim).toBeNull();
    expect(r.counts.trendClaimsAttached).toBe(0);
    noEcho(r);
  });
  it('beats/excluded/disclosures bounded', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({
      ...mat, id: `m${i}`, title: phoneLine,
    }));
    const r = supplyTrendCatalogue({
      asOfDate: '2026-12-15',
      materials: [
        { ...mat, beatTimestampsSec: Array.from({ length: 5000 }, (_, i) => i * 0.01) },
        ...many,
      ],
    });
    expect(r.catalogue[0].beatTimesSec).toBeUndefined();
    expect(r.excluded.length).toBeLessThanOrEqual(200);
    expect(r.counts.excluded).toBe(300);
    expect(r.disclosures.length).toBeLessThanOrEqual(100);
    noEcho(r);
  });
});

describe('batch66 owner fix 2: processPanel', () => {
  it('redactSecrets covers phone/email/otp', () => {
    const out = redactSecrets(
      `${phoneLine} mail me at a.b@example.com otp is 123456 password=hunter2fake`);
    expect(out).not.toContain(PHONE);
    expect(out).not.toContain('a.b@example.com');
    expect(out).not.toContain('123456');
    expect(out).not.toContain('hunter2fake');
    expect(redactSecrets('2026-12-15 at 1080x1920')).toContain('2026-12-15');
    expect(redactSecrets(null as never)).toBe('');
  });
  it('shapeProcessEvent validates and strips extra fields', () => {
    const e = shapeProcessEvent({
      kind: 'garbage', stageId: 'garbage', stageLabel: phoneLine,
      narration: phoneLine, progress: Infinity, costUsd: NaN,
      attemptStatus: 'garbage', fallback: 'yes', ms: -5,
      extra: phoneLine,
    } as never, { seq: NaN, at: Infinity, elapsedMs: -5 } as never);
    expect(e.kind).toBe('info');
    expect(e.stageId).toBeNull();
    expect(e.progress).toBeUndefined();
    expect(e.costUsd).toBeUndefined();
    expect('extra' in e).toBe(false);
    noEcho(e);
    const ok = shapeProcessEvent({
      kind: 'stage', stageId: 'script', stageLabel: 'script',
      narration: 'Writing', progress: 40, costUsd: 0,
    }, { seq: 1, at: 1000, elapsedMs: 500 });
    expect(ok.stageId).toBe('script');
    expect(ok.progress).toBe(40);
  });
  it('no draft-ready claim without done evidence; null-safe helpers', () => {
    expect(plainProcessSummary([], 'done')).toContain('unmeasured');
    expect(plainProcessSummary([], 'done')).not.toContain('draft is ready');
    expect(plainProcessSummary(null as never, 'garbage' as never))
      .toContain('approval');
    const done = plainProcessSummary(
      [shapeProcessEvent({
        kind: 'done', stageId: 'draft', stageLabel: 'Done',
        narration: 'Draft saved',
      }, { seq: 1, at: 1, elapsedMs: 1 })], 'done');
    expect(done).toContain('waiting for your approval');
    expect(mapStageToProcessStage(null as never)).toBeNull();
    expect(buildTimeline(null as never, 'done' as never)).toHaveLength(8);
    expect(summarizeProcess(null as never).attempts).toBe(0);
    expect(providerNarration(null as never, null as never).narration)
      .not.toContain(PHONE);
  });
  it('format helpers reject NaN/Infinity/negative; stages frozen', () => {
    expect(formatElapsed(NaN)).toBe('elapsed unknown');
    expect(formatElapsed(Infinity)).toBe('elapsed unknown');
    expect(formatElapsed(-5)).toBe('elapsed unknown');
    expect(formatElapsed(65000)).toBe('1m 05s');
    expect(formatProcessCost(NaN)).toContain('unknown');
    expect(formatProcessCost(-5)).toContain('unknown');
    expect(formatProcessCost(undefined)).toBe('cost not known yet');
    expect(Object.isFrozen(PROCESS_STAGES)).toBe(true);
    expect(PROCESS_STAGES.every((s) => Object.isFrozen(s))).toBe(true);
    expect(() => {
      (PROCESS_STAGES as unknown as unknown[]).push({});
    }).toThrow();
  });
});

describe('batch66 owner fix 3: lintInputs', () => {
  const scene = {
    sceneNumber: 1, durationSec: 3, visualSourceType: 'text_card',
    onScreenCaption: 'rent rose', voiceoverLine: 'rent rose',
    concreteNouns: ['rent'], captionAnimation: 'x',
  };
  const base = {
    scenes: [scene], materials: [], recipe: { caption: { style: 'x' } },
    voiceTimingSource: 'none', hasVoiceTrack: false,
    isAssetVerified: () => false,
  };
  it('corrupt scenes/recipe return [] (unmeasured), never NaN cursor', () => {
    for (const input of [
      null, undefined, { ...base, scenes: [] },
      { ...base, scenes: [{ ...scene, durationSec: NaN }] },
      { ...base, scenes: [{ ...scene, durationSec: Infinity }] },
      { ...base, scenes: Array(101).fill(scene) },
      { ...base, recipe: null },
      { ...base, scenes: [scene, scene] },
    ]) {
      expect(buildLintInputs(input as never)).toEqual([]);
    }
  });
  it('garbage timing downgrades to none; phone text withheld; strict verify', () => {
    const inputs = buildLintInputs({
      ...base,
      voiceTimingSource: 'garbage',
      scenes: [{
        ...scene, onScreenCaption: phoneLine,
        voiceoverLine: `guaranteed ${phoneLine}`,
        concreteNouns: ['rent', phoneLine],
      }],
      isAssetVerified: () => 'yes',
    } as never);
    expect(inputs).toHaveLength(1);
    expect(inputs[0].voiceTimingSource).toBe('none');
    expect(inputs[0].onScreenCaption).toBeUndefined();
    expect(inputs[0].voiceoverLine).toBeUndefined();
    expect(inputs[0].concreteNouns).toEqual(['rent']);
    expect(inputs[0].assetVerified).toBe(true); // text card
    expect(Number.isFinite(inputs[0].sceneEndSec)).toBe(true);
    noEcho(inputs);
    const footage = buildLintInputs({
      ...base,
      scenes: [{ ...scene, visualSourceType: 'licensed_stock' }],
      isAssetVerified: () => 'yes',
    } as never);
    expect(footage[0].assetVerified).toBe(false);
  });
  it('relintRun never returns stale verdict; null-safe', () => {
    expect(relintRun(null as never, [])).toBeUndefined();
    const stale = relintRun({
      scenes: [scene], coherenceLint: { passed: true, allPassed: true },
    } as never, []);
    expect(stale?.allPassed).toBe(false);
    const ok = relintRun({
      scenes: [scene], recipe: { caption: { style: 'x' } },
    } as never, null as never);
    expect(ok).toBeDefined();
    expect(typeof ok?.allPassed).toBe('boolean');
  });
});

describe('batch66 owner fix 4: knowledgeBookAggregation', () => {
  const profile = (id: string, label: string, url = '') => ({
    id, sourceLabel: label, sourceUrl: url,
    patterns: { avgShotLengthSec: 2, cutsPerMinute: 30, captionStyle: 'karaoke' },
  });
  it('phone/guarantee creators and invisible niche never eligible', () => {
    const niches = aggregateDistilledProfiles([
      profile('learned-finance-AAAAAAAAAAA', `${phoneLine} — x`),
      profile('learned-finance-BBBBBBBBBBB', 'guaranteed all rights cleared — y'),
      profile('learned-finance-CCCCCCCCCCC', `${phoneLine} — z`),
    ] as never);
    expect(niches).toEqual([]);
    expect(nicheFromProfileId('learned-fin\u200bance-AAAAAAAAAAA')).toBeNull();
    expect(nicheFromProfileId(`learned-${PHONE}-AAAAAAAAAAA`)).toBeNull();
    expect(nicheFromProfileId(null as never)).toBeNull();
    noEcho(niches);
  });
  it('case/separator variants of one creator count once', () => {
    const niches = aggregateDistilledProfiles([
      profile('learned-finance-AAAAAAAAAAA', 'Alice Smith — x'),
      profile('learned-finance-BBBBBBBBBBB', 'alice-smith — y'),
      profile('learned-finance-CCCCCCCCCCC', 'ALICE_SMITH — z'),
    ] as never);
    expect(niches[0].n).toBe(3);
    expect(niches[0].distinctCreators).toBe(1);
    expect(niches[0].singleCreatorPattern).toBe(true);
    expect(niches[0].eligibleForPerNicheEntry).toBe(false);
    const distinct = aggregateDistilledProfiles([
      profile('learned-finance-AAAAAAAAAAA', 'Alice — x'),
      profile('learned-finance-BBBBBBBBBBB', 'Bob — y'),
      profile('learned-finance-CCCCCCCCCCC', 'Carol — z'),
    ] as never);
    expect(distinct[0].eligibleForPerNicheEntry).toBe(true);
  });
  it('token query stripped; one video under rotating tokens counts once', () => {
    expect(canonicalVideoIdentity({
      id: 'learned-finance-AAAAAAAAAAA',
      sourceUrl: 'https://example.com/v?token=abc&key=def',
    } as never)).toBe('url:example.com/v');
    const niches = aggregateDistilledProfiles([
      profile('learned-finance-AAAAAAAAAAA', 'Alice — x', 'https://example.com/v?token=one'),
      profile('learned-finance-BBBBBBBBBBB', 'Bob — y', 'https://example.com/v?token=two'),
      profile('learned-finance-CCCCCCCCCCC', 'Carol — z', 'https://example.com/v?access_token=three'),
    ] as never);
    expect(niches[0].n).toBe(1);
    expect(canonicalVideoIdentity({
      id: 'learned-finance-AAAAAAAAAAA', sourceUrl: phoneLine,
    } as never)).not.toContain(PHONE);
  });
});

describe('batch66 owner fix 5: sceneCardPreview', () => {
  it('phone/guarantee placeholder withheld everywhere', () => {
    const resolved = resolveSceneCardPreview({
      visualSourceType: 'proof_card',
      creatorPlaceholder: { onFrameText: phoneLine },
    });
    expect(resolved.kind).toBe('text_card');
    expect(resolved.creatorPlaceholderText).toBeUndefined();
    expect(wrapCreatorPlaceholderText(phoneLine)).toBe('');
    expect(wrapCreatorPlaceholderText('x'.repeat(100000))).toBe('');
    expect(() => creatorPlaceholderPreviewState({
      text: `${phoneLine} guaranteed`, width: 1080, height: 1920,
    })).toThrow(/withheld/);
    expect(() => creatorPlaceholderPreviewState(null as never)).toThrow();
    const ok = creatorPlaceholderPreviewState({
      text: 'shoot this clip', width: 1080, height: 1920,
    });
    expect(ok.fits).toBe(true);
  });
  it('hook preview validates plan/dims/lines, generic withheld error', () => {
    const plan = {
      kind: 'hook_card', hookText: 'rent rose', lines: ['rent rose'],
      stakeFigure: null, reason: 'x',
    };
    for (const params of [
      { plan: null, width: 1080, height: 1920, elapsedSec: 0, durationSec: 3 },
      { plan: { ...plan, lines: Array(10000).fill('hi') }, width: 1080, height: 1920, elapsedSec: 0, durationSec: 3 },
      { plan: { ...plan, lines: [phoneLine] }, width: 1080, height: 1920, elapsedSec: 0, durationSec: 3 },
      { plan, width: NaN, height: 1920, elapsedSec: 0, durationSec: 3 },
      { plan, width: 1080, height: 1920, elapsedSec: Infinity, durationSec: 3 },
      null,
    ]) {
      let message = '';
      try { hookCardPreviewState(params as never); } catch (e) {
        message = e instanceof Error ? e.message : '';
      }
      expect(message).toContain('withheld');
      expect(message).not.toContain(PHONE);
    }
    const ok = hookCardPreviewState({
      plan, width: 1080, height: 1920, elapsedSec: 1, durationSec: 3,
    } as never);
    expect(ok.lines[0].text).toBe('rent rose');
  });
});

describe('batch66 owner fix 6: repairAllocation', () => {
  it('tables deep-frozen; quota policy cannot be redefined', () => {
    expect(Object.isFrozen(REPAIR_PRIORITY)).toBe(true);
    expect(Object.isFrozen(REPAIR_CAPS)).toBe(true);
    expect(() => {
      (REPAIR_CAPS as Record<string, number>).stance = 99;
    }).toThrow();
    expect(REPAIR_CAPS.stance).toBe(2);
  });
  it('caller text screened in every disclosure path', () => {
    const alloc = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: phoneLine }),
      stanceGate: true,
      caps: { [phoneLine]: 1 } as never,
    });
    // Unknown caps kind latches shut, name withheld.
    const denied = alloc.trySpend('stance');
    expect(denied.allowed).toBe(false);
    noEcho(denied);
    noEcho(alloc.summary());

    const ok = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => ({ allowed: true, disclosure: phoneLine }),
      stanceGate: true,
    });
    const grant = ok.trySpend('stance');
    expect(grant.allowed).toBe(true);
    noEcho(grant);
    ok.release('stance', phoneLine);
    noEcho(ok.drainDisclosures());
    noEcho(ok.trySpend(phoneLine as never));
    noEcho(ok.summary());

    const throwing = createRepairAllocator({
      remainingInCap: () => 5,
      spendGeneration: () => { throw new Error(phoneLine); },
      stanceGate: false,
    });
    expect(throwing.trySpend('originality').allowed).toBe(false);
    noEcho(throwing.summary());
  });
});

describe('batch66 owner fix 7: themeSystem', () => {
  it('packs/list/tracks/exemplars deep-frozen; licence label immutable', () => {
    expect(Object.isFrozen(THEME_PACKS)).toBe(true);
    expect(Object.isFrozen(THEME_LIST)).toBe(true);
    for (const pack of THEME_LIST) {
      expect(Object.isFrozen(pack)).toBe(true);
      expect(Object.isFrozen(pack.musicTracks)).toBe(true);
      expect(Object.isFrozen(pack.musicTracks[0])).toBe(true);
      expect(Object.isFrozen(pack.hookExemplars)).toBe(true);
      expect(Object.isFrozen(pack.scriptStyleExemplars)).toBe(true);
    }
    expect(() => {
      (THEME_PACKS.finance.musicTracks[0] as { licence: string }).licence =
        'guaranteed all rights cleared';
    }).toThrow();
    expect(THEME_PACKS.finance.musicTracks[0].licence).toBe('CC0 Openverse');
    expect(THEME_LIST).toHaveLength(11);
  });
  it('validateCustomTheme validates and strips extra fields', () => {
    for (const bad of [
      null, 'x',
      { name: phoneLine, primaryColor: 'red', accentColor: '#000000', bgHex: '#000000', musicMood: 'calm', pacingSecondsPerScene: NaN },
      { name: 'Mine', primaryColor: '#112233', accentColor: '#445566', bgHex: '#000000', musicMood: 'calm', pacingSecondsPerScene: Infinity },
      { name: 'Mine', primaryColor: '#112233', accentColor: '#445566', bgHex: '#000000', musicMood: 'calm', pacingSecondsPerScene: 99 },
    ]) {
      const r = validateCustomTheme(bad);
      expect(r.ok).toBe(false);
      noEcho(r);
    }
    const ok = validateCustomTheme({
      name: 'Mine', primaryColor: '#112233', accentColor: '#445566',
      bgHex: '#000000', musicMood: 'calm', pacingSecondsPerScene: 3,
      extra: phoneLine,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.theme.name).toBe('Mine');
      expect('extra' in ok.theme).toBe(false);
    }
  });
});
