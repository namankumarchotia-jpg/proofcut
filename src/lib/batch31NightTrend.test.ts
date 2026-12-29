// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  assembleNightSamples,
  planNightSampling,
  sanitizeNightSamplerRecord,
} from './nightSampler';
import { sanitizeNightLuminanceSamples } from './nightLuminance';
import { supplyTrendCatalogue, type RecordedMaterialLike } from './trendCatalogue';
import { buildReferenceEntry, parseReferenceIntake } from './modesPipeline';
import { batch30GateForRun } from './batch30Wiring';

const darkGrid = {
  width: 8,
  height: 8,
  luminance: Array(64).fill(0.05),
  provenance: 'test grid',
};
const brightGrid = {
  width: 8,
  height: 8,
  luminance: Array(64).fill(0.95),
  provenance: 'test grid',
};

describe('batch31 night sampler plan + assembly', () => {
  it('plans frame/card/unmeasured per scene and never assumes dark', () => {
    const plan = planNightSampling(
      [
        { sceneNumber: 1, durationSec: 3, visualAssetId: 'vid1', sourceStartSec: 2 },
        { sceneNumber: 2, durationSec: 3, visualIntent: 'textCard' },
        { sceneNumber: 3, durationSec: 3, creatorPlaceholder: { instruction: 'film' } },
        { sceneNumber: 4, durationSec: 3, visualAssetId: 'missing' },
        { sceneNumber: 5, durationSec: 0, visualAssetId: 'vid1' },
      ],
      [{ id: 'vid1', mediaKind: 'video', durationSec: 20 }],
      { cardSurfaceHex: '#0D0D0D' },
    );
    expect(plan.map((p) => p.action)).toEqual([
      'frame_extract',
      'card_colour',
      'unmeasured',
      'unmeasured',
      'unmeasured',
    ]);
    expect(plan[0].seekSec).toBe(3.5);
    expect(plan[2].reason).toContain('placeholder');
    expect(plan[4].reason).toContain('corrupt');
  });

  it('assembles measured samples; partial measurement cannot pass', () => {
    const plan = planNightSampling(
      [
        { sceneNumber: 1, durationSec: 3, visualAssetId: 'vid1' },
        { sceneNumber: 2, durationSec: 3, visualIntent: 'textCard' },
        { sceneNumber: 3, durationSec: 3 },
      ],
      [{ id: 'vid1', mediaKind: 'video', durationSec: 20 }],
      { cardSurfaceHex: '#0D0D0D' },
    );
    const result = assembleNightSamples(
      plan,
      new Map([[1, { grid: darkGrid }]]),
      { measuredAt: '2026-12-14T12:00:00.000Z' },
    );
    expect(result.samples[0].source).toBe('frame_sample');
    expect(result.samples[0].meanLuminance).toBe(0.05);
    expect(result.samples[1].source).toBe('card_colour');
    expect(result.samples[2].source).toBe('declared_only');
    expect(result.measuredScenes).toBe(2);
    expect(result.audit.verdict).toBe('fail'); // partial: scene 3 unmeasured
    expect(result.disclosure).toContain('zero provider quota');
    expect(result.disclosure).toContain('never assumed dark');
    expect(result.record.quota).toBe('zero_provider_quota_local_only');
    // Approval gate recomputes from the persisted raw samples.
    const gate = batch30GateForRun({
      scenes: plan.map((p) => ({ sceneNumber: p.sceneNumber, durationSec: p.durationSec })),
      nightLuminanceSamples: result.samples,
    });
    expect(gate.night.verdict).toBe('block');
    expect(gate.blockedReasons.join(' ')).toContain('Night luminance');
  });

  it('fully measured dark reel passes; bright frame is glare', () => {
    const plan = planNightSampling(
      [
        { sceneNumber: 1, durationSec: 3, visualAssetId: 'vid1' },
        { sceneNumber: 2, durationSec: 3, visualIntent: 'textCard' },
      ],
      [{ id: 'vid1', mediaKind: 'image' }],
      { cardSurfaceHex: '#0D0D0D' },
    );
    const dark = assembleNightSamples(plan, new Map([[1, { grid: darkGrid }]]), {
      measuredAt: '2026-12-14T12:00:00.000Z',
    });
    expect(dark.audit.verdict).toBe('pass');
    expect(dark.audit.brightShare).toBe(0);
    const bright = assembleNightSamples(plan, new Map([[1, { grid: brightGrid }]]), {
      measuredAt: '2026-12-14T12:00:00.000Z',
    });
    expect(bright.audit.verdict).toBe('fail');
    expect(bright.audit.glareScenes).toEqual([1]);
  });

  it('extraction failure degrades to unmeasured by name', () => {
    const plan = planNightSampling(
      [{ sceneNumber: 1, durationSec: 3, visualAssetId: 'vid1' }],
      [{ id: 'vid1', mediaKind: 'video', durationSec: 9 }],
      {},
    );
    const result = assembleNightSamples(
      plan,
      new Map([[1, { error: 'ffmpeg not available on this machine' }]]),
      { measuredAt: '2026-12-14T12:00:00.000Z' },
    );
    expect(result.samples[0].source).toBe('declared_only');
    expect(result.audit.verdict).toBe('unmeasured');
    expect(result.audit.brightShare).toBeNull();
    expect(result.record.scenes[0].reason).toContain('ffmpeg not available');
  });

  it('sanitize-on-load: samples unrepaired, record strict', () => {
    const corrupt = sanitizeNightLuminanceSamples([
      { sceneNumber: 1, durationSec: 0, source: 'invented', meanLuminance: 2, extra: 'x' },
    ]);
    // Batch74 pinned flip (justified): sanitize now bounds/rejects
    // corrupt values whole (duration 0, invented source, luminance
    // 2) so the record reads absent/unmeasured — fail-closed,
    // never a pass — instead of surviving to the strict gate.
    expect(corrupt).toBeUndefined();
    expect(sanitizeNightLuminanceSamples('nope')).toBeUndefined();
    expect(sanitizeNightLuminanceSamples([])).toBeUndefined();
    expect(sanitizeNightLuminanceSamples(Array(201).fill({}))).toBeUndefined();

    const plan = planNightSampling(
      [{ sceneNumber: 1, durationSec: 3, visualIntent: 'textCard' }],
      [],
      { cardSurfaceHex: '#FFFFFF' },
    );
    const { record } = assembleNightSamples(plan, new Map(), {
      measuredAt: '2026-12-14T12:00:00.000Z',
    });
    expect(sanitizeNightSamplerRecord(record)?.scenes.length).toBe(1);
    expect(sanitizeNightSamplerRecord({ ...record, quota: 'paid' })).toBeNull();
    expect(
      sanitizeNightSamplerRecord({
        ...record,
        scenes: [{ ...record.scenes[0], status: 'passed' }],
      }),
    ).toBeNull();
  });
});

const libraryMaterial = (over: Partial<RecordedMaterialLike> = {}): RecordedMaterialLike => ({
  id: 'mat-1',
  title: 'Calm Piano Loop',
  kind: 'licensed_music_track',
  origin: 'licensed_audio',
  mediaKind: 'audio',
  licence: 'CC-BY 4.0',
  creatorCredit: 'Some Artist',
  source: 'Openverse Audio (freesound) — licence CC-BY 4.0',
  sourcePageUrl: 'https://example.invalid/sounds/1',
  bpm: 94,
  moodTag: 'calm',
  tags: ['openverse_audio', 'calm', 'cinematic'],
  durationSec: 36.5,
  beatTimestampsSec: [0, 0.64, 1.28],
  addedAt: '2026-12-13T02:00:00.000Z',
  ...over,
});

describe('batch31 trend catalogue supplier', () => {
  it('empty recorded input reads unmeasured, nothing invented', () => {
    const supply = supplyTrendCatalogue({ materials: [], asOfDate: '2026-12-14' });
    expect(supply.verdict).toBe('empty_unmeasured');
    expect(supply.catalogue).toEqual([]);
    expect(supply.disclosures.join(' ')).toContain('UNMEASURED');
    expect(supply.disclosures.join(' ')).toContain('nothing was seeded');
  });

  it('corrupt asOfDate blocks supply entirely', () => {
    const supply = supplyTrendCatalogue({
      materials: [libraryMaterial()],
      asOfDate: '2026-02-31',
    });
    expect(supply.verdict).toBe('blocked_corrupt_input');
    expect(supply.catalogue).toEqual([]);
  });

  it('seeds only from recorded materials, dedupes, no trend claim attached', () => {
    const supply = supplyTrendCatalogue({
      materials: [
        libraryMaterial(),
        libraryMaterial({ id: 'mat-1-dupe' }),
        libraryMaterial({
          id: 'mat-visual',
          mediaKind: 'video',
          kind: 'stock_fallback',
          title: 'A visual',
        }),
        libraryMaterial({
          id: 'mat-own',
          title: 'My Own Loop',
          origin: 'creator_original',
          licence: 'own recording',
          sourcePageUrl: 'https://example.invalid/own',
          bpm: 999,
          beatTimestampsSec: [2, 1],
        }),
      ],
      asOfDate: '2026-12-14',
    });
    expect(supply.verdict).toBe('supplied');
    expect(supply.catalogue.map((t) => t.id)).toEqual(['mat-1', 'mat-own']);
    expect(supply.counts.duplicatesCollapsed).toBe(1);
    const first = supply.catalogue[0];
    expect(first.lane).toBe('licensed_library');
    expect(first.licence).toBe('CC-BY 4.0');
    expect(first.commercialAllowed).toBeUndefined(); // never asserted
    expect(first.trendClaim).toBeNull();
    expect(first.moodTags).toEqual(['calm', 'cinematic']);
    expect(first.nicheTags).toEqual([]);
    expect(first.beatTimesSec).toEqual([0, 0.64, 1.28]);
    const own = supply.catalogue[1];
    expect(own.lane).toBe('buyer_supplied');
    expect(own.bpm).toBeNull(); // corrupt BPM unmeasured, not clamped
    expect(own.beatTimesSec).toBeUndefined(); // corrupt beats dropped
    expect(supply.disclosures.join(' ')).toContain('not clamped');
  });

  it('platform sounds need real attestation; trend claims need evidence', () => {
    const supply = supplyTrendCatalogue({
      materials: [libraryMaterial()],
      platformSounds: [
        { id: 'p1', title: 'In-app sound', platform: 'instagram', attestedAt: '2026-12-10', attestationConfirmed: true },
        { id: 'p2', title: 'No attestation', platform: 'instagram' },
        { id: 'p3', title: 'Future', platform: 'instagram', attestedAt: '2026-12-20' },
      ],
      trendClaimsByTrackId: {
        'mat-1': { claim: 'trending', source: 'buyer observation', platform: 'instagram', observedAt: '2026-12-12' },
        p1: { claim: 'viral' },
        ghost: { source: 'x', platform: 'instagram', observedAt: '2026-12-12' },
      },
      asOfDate: '2026-12-14',
    });
    expect(supply.catalogue.map((t) => t.id)).toEqual(['mat-1', 'p1']);
    expect(supply.catalogue[1].lane).toBe('platform_audio_library');
    expect(supply.catalogue[1].attestation).toEqual({
      platform: 'instagram',
      attestedAt: '2026-12-10',
    });
    expect(supply.excluded.map((e) => e.id)).toContain('p2');
    expect(supply.excluded.map((e) => e.id)).toContain('p3');
    expect(supply.counts.trendClaimsAttached).toBe(1);
    expect(supply.counts.trendClaimsRejected).toBe(2);
    expect(supply.catalogue[0].trendClaim?.observedAt).toBe('2026-12-12');
    expect(supply.catalogue[1].trendClaim).toBeNull();
  });
});

describe('batch31 modesPipeline trend catalogue wiring', () => {
  const entryInput = () => ({
    intake: parseReferenceIntake({
      url: 'https://www.instagram.com/reel/EXAMPLE/',
      rightsAck: true,
    }),
    analysis: {
      sourceUrl: 'https://www.instagram.com/reel/EXAMPLE/',
      creatorHandle: '@someone',
      durationSec: 6,
      scenes: [
        { startSec: 0, endSec: 3, captionText: 'Your savings account is quietly losing money', spokenText: 'your savings account is quietly losing money', captionPosition: 'lower_third', captionSizeClass: 'large', captionAnimation: 'word_stagger', textZones: ['lower_center'], sourceAssetId: 'ref-1' },
        { startSec: 3, endSec: 6, captionText: 'Here is the receipt from last year', spokenText: 'here is the receipt from last year', captionPosition: 'bottom', captionSizeClass: 'medium', captionAnimation: 'static', textZones: ['bottom_center'], sourceAssetId: 'ref-2' },
      ],
      beatMap: { bpm: 94, beatTimesSec: [0, 0.64, 1.28, 1.92], confidence: 0.9, method: 'local_dsp' },
      music: { assetId: 'ref-music-1', title: 'Reference Song', licence: 'licence unknown' },
    } as never,
    buyer: {
      topic: 'idle savings vs inflation',
      detail: 'I kept 40,000 rupees in savings and earned 1,200 rupees interest',
      scriptLines: ['My savings sat idle while prices climbed', 'Here is my own statement as proof'],
      captionLines: ['My savings sat idle while prices climbed', 'Here is my own statement as proof'],
      footageSlots: [
        { id: 'mine-1', rung: 'creator' as const, title: 'my take 1', licence: 'own footage', commercialAllowed: true, durationSec: 3 },
        { id: 'mine-2', rung: 'creator' as const, title: 'my take 2', licence: 'own footage', commercialAllowed: true, durationSec: 3 },
      ],
      music: { assetId: 'my-track', title: 'My Licensed Track', licence: 'licensed library', commercialAllowed: true, bpm: 94 },
      alignToBeats: true,
    } as never,
    now: '2026-12-14T10:00:00.000Z',
  });

  it('supplier-fed catalogue runs the strict match on recorded tracks', () => {
    const entry = buildReferenceEntry({
      ...entryInput(),
      trendCatalogue: {
        materials: [libraryMaterial()],
        niche: 'finance',
        moodTags: ['calm'],
        mode: 'agency',
        asOfDate: '2026-12-14',
      },
    });
    const trend = entry.reference?.trendSound;
    expect(trend?.catalogueSupply?.verdict).toBe('supplied');
    expect(trend?.catalogueSupply?.catalogueTrackIds).toEqual(['mat-1']);
    expect(trend?.result?.recommendation?.trackId).toBe('mat-1');
    expect(trend?.result?.recommendation?.trendStatus).toBe('unknown');
    expect(entry.disclosures.join(' ')).toContain('Trend catalogue:');
    expect(entry.autoPublish).toBe(false);
  });

  it('empty catalogue reads unmeasured: warning, no recommendation, no pass', () => {
    const entry = buildReferenceEntry({
      ...entryInput(),
      trendCatalogue: { materials: [], niche: 'finance', asOfDate: '2026-12-14' },
    });
    const trend = entry.reference?.trendSound;
    expect(trend?.verdict).toBe('unmeasured');
    expect(trend?.result).toBeNull();
    expect(entry.warnings.join(' ')).toContain('trend catalogue unmeasured');
    expect(entry.blockers.join(' ')).not.toContain('Trend sound blocked');
  });

  it('corrupt supply and ambiguous double supply block', () => {
    const corrupt = buildReferenceEntry({
      ...entryInput(),
      trendCatalogue: {
        materials: [libraryMaterial()],
        niche: 'finance',
        asOfDate: '2026-02-31',
      },
    });
    expect(corrupt.reference?.trendSound?.verdict).toBe('block');
    expect(corrupt.blockers.join(' ')).toContain('Trend sound blocked');

    const both = buildReferenceEntry({
      ...entryInput(),
      trendSound: { request: { niche: 'finance' }, catalogue: [] },
      trendCatalogue: { materials: [], niche: 'finance', asOfDate: '2026-12-14' },
    });
    expect(both.reference?.trendSound?.verdict).toBe('block');
    expect(both.blockers.join(' ')).toContain('ambiguous catalogue provenance');
  });
});

describe('batch51 trend catalogue attestation/truncation/dedupe/claim', () => {
  it('unconfirmed attestation, overlong licence, dup ids excluded; empty claim not invented', () => {
    const supply = supplyTrendCatalogue({
      asOfDate: '2026-12-14',
      materials: [
        { id: 'dup', title: 'one', mediaKind: 'audio', licence: 'CC0', source: 's' },
        { id: 'dup', title: 'two', mediaKind: 'audio', licence: 'CC-BY-NC', source: 's' },
        {
          id: 'long', title: 'three', mediaKind: 'audio', source: 's',
          licence: `CC-BY ${'x'.repeat(210)}, no commercial use`,
        },
      ],
      platformSounds: [
        { id: 'p1', title: 'snd', platform: 'ig', attestedAt: '2026-12-01', attestationConfirmed: false },
        { id: 'p2', title: 'snd2', platform: 'ig', attestedAt: '2026-12-01' },
        { id: 'p3', title: 'snd3', platform: 'ig', attestedAt: '2026-12-01', attestationConfirmed: true },
      ],
      trendClaimsByTrackId: {
        dup: { claim: '', source: 'chart', platform: 'ig', observedAt: '2026-12-01' },
        p3: { claim: 'rising', source: 'chart', platform: 'ig', observedAt: '2026-12-01' },
      },
    });
    expect(supply.catalogue.map((t) => t.id)).toEqual(['dup', 'p3']);
    expect(supply.excluded.map((e) => e.id)).toEqual(
      expect.arrayContaining(['dup', 'long', 'p1', 'p2'])
    );
    expect(supply.catalogue[0].licence).toBe('CC0');
    expect(supply.catalogue[0].trendClaim).toBeNull();
    expect(supply.catalogue[1].trendClaim?.claim).toBe('rising');
    expect(supply.counts.trendClaimsAttached).toBe(1);
    expect(supply.counts.trendClaimsRejected).toBe(1);
  });
});
