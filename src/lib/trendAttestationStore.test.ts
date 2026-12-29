// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  deserializeTrendAttestationStore,
  emptyTrendAttestationStore,
  recordPlatformSound,
  recordTrendClaim,
  removePlatformSound,
  serializeTrendAttestationStore,
} from './trendAttestationStore';
import { supplyTrendCatalogue } from './trendCatalogue';

const asOfDate = '2026-12-14';
const soundInput = {
  title: 'Midnight Drive (sped up)',
  artist: 'Example Artist',
  platform: 'Instagram',
  attestedAt: '2026-12-13',
  attestedBy: '@buyer',
  attestationConfirmed: true,
  licence: 'Instagram audio library — personal use note as shown',
  bpm: 128,
  moodTags: ['Night Drive'],
  nicheTags: ['finance'],
};

describe('batch32 trend attestation recording (zero quota, approval gate on)', () => {
  test('records an attested platform sound verbatim and supplies it to the catalogue', () => {
    const r = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.store.platformSounds).toHaveLength(1);
    expect(r.store.platformSounds[0].licence).toBe(soundInput.licence);
    expect(r.disclosure).toContain('licence recorded verbatim');
    expect(r.disclosure).toContain('approves nothing');
    const supply = supplyTrendCatalogue({
      platformSounds: r.store.platformSounds,
      trendClaimsByTrackId: r.store.trendClaimsByTrackId,
      asOfDate,
    });
    expect(supply.verdict).toBe('supplied');
    expect(supply.catalogue[0].lane).toBe('platform_audio_library');
    expect(supply.catalogue[0].licence).toBe(soundInput.licence);
    expect(supply.catalogue[0].attestation).toEqual({ platform: 'Instagram', attestedAt: '2026-12-13' });
    expect(supply.catalogue[0].trendClaim).toBeNull();
  });

  test('unattested / future / anonymous / guessed-BPM records are refused, nothing stored', () => {
    for (const bad of [
      { ...soundInput, attestationConfirmed: false },
      { ...soundInput, attestedAt: '2026-12-15' },
      { ...soundInput, attestedAt: '2026-02-31' },
      { ...soundInput, attestedBy: ' ' },
      { ...soundInput, platform: '' },
      { ...soundInput, bpm: 999 },
      { ...soundInput, title: '' },
    ]) {
      const r = recordPlatformSound(emptyTrendAttestationStore(), bad, { asOfDate });
      expect(r.ok).toBe(false);
    }
    const once = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    if (!once.ok) throw new Error('setup');
    const dupe = recordPlatformSound(once.store, soundInput, { asOfDate });
    expect(dupe.ok).toBe(false);
    if (!dupe.ok) expect(dupe.errors.join(' ')).toContain('never silently overwritten');
  });

  test('evidenced claim attaches via supplier; unevidenced/unknown/future claims refused', () => {
    const base = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    if (!base.ok) throw new Error('setup');
    const trackId = base.store.platformSounds[0].id;
    const claim = recordTrendClaim(
      base.store,
      {
        trackId,
        claim: 'trending audio this week',
        source: 'Instagram trending-audio list, seen by me',
        platform: 'Instagram',
        observedAt: '2026-12-14',
        metric: 'shown in top 10 as displayed',
      },
      { asOfDate, knownTrackIds: [trackId, 'material-1'] },
    );
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    const supply = supplyTrendCatalogue({
      platformSounds: claim.store.platformSounds,
      trendClaimsByTrackId: claim.store.trendClaimsByTrackId,
      asOfDate,
    });
    expect(supply.counts.trendClaimsAttached).toBe(1);
    expect(supply.catalogue[0].trendClaim?.claim).toBe('trending audio this week');
    expect(supply.catalogue[0].trendClaim?.metric).toBe('shown in top 10 as displayed');

    for (const bad of [
      { trackId: 'nope', claim: 'trending', source: 'chart', platform: 'Instagram', observedAt: '2026-12-14' },
      { trackId, claim: '', source: 'chart', platform: 'Instagram', observedAt: '2026-12-14' },
      { trackId, claim: 'trending', source: '', platform: 'Instagram', observedAt: '2026-12-14' },
      { trackId, claim: 'trending', source: 'chart', platform: 'Instagram', observedAt: '2026-12-20' },
      { trackId, claim: 'trending', source: 'chart', platform: 'Instagram', observedAt: '14/12/2026' },
    ]) {
      const r = recordTrendClaim(base.store, bad, { asOfDate, knownTrackIds: [trackId] });
      expect(r.ok).toBe(false);
    }
  });

  test('serialize/deserialize round-trips; corrupt entries drop by name, never repaired', () => {
    const base = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    if (!base.ok) throw new Error('setup');
    const round = deserializeTrendAttestationStore(serializeTrendAttestationStore(base.store));
    expect(round.report).toEqual([]);
    expect(round.store.platformSounds).toHaveLength(1);

    const corrupt = deserializeTrendAttestationStore(JSON.stringify({
      platformSounds: [
        { id: 'bad-date', title: 'X', platform: 'Instagram', attestedAt: '2026-02-31', attestedBy: '@b' },
        { id: 'no-attester', title: 'Y', platform: 'Instagram', attestedAt: '2026-12-01', attestedBy: '' },
      ],
      trendClaimsByTrackId: {
        'bad-date': { claim: 'trending', source: '', platform: 'Instagram', observedAt: '2026-12-01' },
      },
    }));
    expect(corrupt.store.platformSounds).toHaveLength(0);
    expect(Object.keys(corrupt.store.trendClaimsByTrackId)).toHaveLength(0);
    expect(corrupt.report.join(' ')).toContain('bad-date');
    expect(deserializeTrendAttestationStore('not json').report.join(' ')).toContain('unmeasured');
    expect(deserializeTrendAttestationStore(null).store.platformSounds).toEqual([]);
  });

  test('removing a sound removes its claim; empty store supplies unmeasured', () => {
    const base = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    if (!base.ok) throw new Error('setup');
    const trackId = base.store.platformSounds[0].id;
    const withClaim = recordTrendClaim(
      base.store,
      { trackId, claim: 'trending', source: 'chart', platform: 'Instagram', observedAt: '2026-12-14' },
      { asOfDate, knownTrackIds: [trackId] },
    );
    if (!withClaim.ok) throw new Error('setup');
    const removed = removePlatformSound(withClaim.store, trackId);
    expect(removed.platformSounds).toEqual([]);
    expect(removed.trendClaimsByTrackId).toEqual({});
    const supply = supplyTrendCatalogue({
      platformSounds: removed.platformSounds,
      trendClaimsByTrackId: removed.trendClaimsByTrackId,
      asOfDate,
    });
    expect(supply.verdict).toBe('empty_unmeasured');
    expect(supply.catalogue).toEqual([]);
  });
});

describe('batch52 owner fixes: clearance prose, overlong, serialize', () => {
  const PHONE = '9876543210';
  test('widened clearance prose needs https evidence; restrictive notes record', () => {
    for (const licence of [
      'free for commercial projects',
      'royalty-free track',
      'unlimited commercial rights',
      'monetise your videos with this',
      'for commercial use',
    ]) {
      const r = recordPlatformSound(emptyTrendAttestationStore(),
        { ...soundInput, licence }, { asOfDate });
      expect(r.ok).toBe(false);
      const evidenced = recordPlatformSound(emptyTrendAttestationStore(),
        { ...soundInput, licence, licenceEvidenceUrl: 'https://example.com/licence' },
        { asOfDate });
      expect(evidenced.ok).toBe(true);
    }
    for (const licence of [
      'not cleared for commercial use',
      'personal use only — no commercial rights',
      'Instagram audio library note as shown',
    ]) {
      const r = recordPlatformSound(emptyTrendAttestationStore(),
        { ...soundInput, licence }, { asOfDate });
      expect(r.ok).toBe(true);
    }
  });

  test('overlong licence/title/claim/source rejected, never truncated', () => {
    const longLicence = recordPlatformSound(emptyTrendAttestationStore(),
      { ...soundInput, licence: `CC-BY ${'x'.repeat(210)}, no commercial use` },
      { asOfDate });
    expect(longLicence.ok).toBe(false);
    const longTitle = recordPlatformSound(emptyTrendAttestationStore(),
      { ...soundInput, title: 't'.repeat(301) }, { asOfDate });
    expect(longTitle.ok).toBe(false);
    const base = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    if (!base.ok) throw new Error('setup');
    const trackId = base.store.platformSounds[0].id;
    for (const bad of [
      { trackId, claim: 'c'.repeat(121), source: 'chart', platform: 'Instagram', observedAt: asOfDate },
      { trackId, claim: 'trending', source: 's'.repeat(201), platform: 'Instagram', observedAt: asOfDate },
    ]) {
      expect(recordTrendClaim(base.store, bad,
        { asOfDate, knownTrackIds: [trackId] }).ok).toBe(false);
    }
  });

  test('tag chars and phone title/attester rejected, not echoed', () => {
    const tagged = recordPlatformSound(emptyTrendAttestationStore(),
      { ...soundInput, title: 'song\u{E0041}' }, { asOfDate });
    expect(tagged.ok).toBe(false);
    const phoned = recordPlatformSound(emptyTrendAttestationStore(),
      { ...soundInput, title: `song ${PHONE}`, attestedBy: PHONE }, { asOfDate });
    expect(phoned.ok).toBe(false);
    if (!phoned.ok) expect(phoned.errors.join(' ')).not.toContain(PHONE);
  });

  test('serialize validates forged gate fields; remove(null) is safe', () => {
    const base = recordPlatformSound(emptyTrendAttestationStore(), soundInput, { asOfDate });
    if (!base.ok) throw new Error('setup');
    const forged = {
      ...base.store,
      approvalStatus: 'approved_ready_to_post',
      autoPublish: true,
      platformSounds: [
        ...base.store.platformSounds,
        { id: 'evil', title: `song ${PHONE}`, platform: 'ig', attestedAt: '2026-12-01', attestedBy: PHONE, attestationConfirmed: true, licence: 'royalty-free' },
      ],
    };
    const serialized = serializeTrendAttestationStore(forged as never);
    expect(serialized).not.toContain('"autoPublish":true');
    expect(serialized).not.toContain('approved_ready_to_post');
    expect(serialized).not.toContain(PHONE);
    const round = deserializeTrendAttestationStore(serialized, { asOfDate });
    expect(round.store.autoPublish).toBe(false);
    expect(round.store.approvalStatus).toBe('pending_creator_approval');
    expect(round.store.platformSounds).toHaveLength(1);
    expect(removePlatformSound(null as never, 'x').platformSounds).toEqual([]);
    expect(removePlatformSound(base.store, null as never).platformSounds).toHaveLength(1);
  });
});
