// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  batch30ApprovalBlockReason,
  batch30GateForRun,
  batch30HardBlockReason,
  bundledDistilledEvidence,
  createGuardedRepairAllocator,
  distilledEvidenceDisclosure,
  guardedDistilledEvidence,
  guardedStockMatch,
  guardedTrendSoundMatch,
} from './batch30Wiring';
import { buildDuckingEnvelopeRecord } from './duckingEnvelope';
import { buildReferenceEntry, parseReferenceIntake } from './modesPipeline';
import type { VisualCandidate } from './stockSemanticMatch';

const scenes = [
  { sceneNumber: 1, durationSec: 3 },
  { sceneNumber: 2, durationSec: 3 },
];

describe('batch30 wiring: repair allocator', () => {
  it('corrupt remaining counter denies and latches (no provider call)', () => {
    let spends = 0;
    const alloc = createGuardedRepairAllocator({
      stanceGate: true,
      remainingInCap: () => Number.NaN,
      spendGeneration: () => {
        spends += 1;
        return { allowed: true, disclosure: 'ok' };
      },
    });
    expect(alloc.trySpend('stance').allowed).toBe(false);
    expect(alloc.trySpend('stance').allowed).toBe(false);
    expect(spends).toBe(0);
  });

  it('clean quota still grants within caps', () => {
    const alloc = createGuardedRepairAllocator({
      stanceGate: true,
      remainingInCap: () => 10,
      spendGeneration: () => ({ allowed: true, disclosure: 'ok' }),
    });
    expect(alloc.trySpend('stance').allowed).toBe(true);
    expect(alloc.spent('stance')).toBe(1);
  });
});

describe('batch30 wiring: stock + trend guards', () => {
  const candidate = (over: Partial<VisualCandidate> = {}): VisualCandidate => ({
    id: 'a1',
    title: 'car on road',
    rung: 'stock',
    tags: ['car', 'road'],
    licence: 'CC0',
    source: 'Pixabay',
    ...over,
  });

  it('duplicate candidate ids block with no pick', () => {
    const strict = guardedStockMatch(
      { sentence: 'the car drives', concreteNouns: ['car'] },
      [candidate(), candidate({ title: 'unrelated banana', licence: 'CC BY-NC' })],
      { mode: 'personal' },
    );
    expect(strict.verdict).toBe('block');
    expect(strict.result).toBeNull();
  });

  it('future attestation / NaN freshness block trend recommendation', () => {
    const track = {
      id: 't1',
      title: 'Loop',
      lane: 'platform_audio_library' as const,
      bpm: 100,
      energy: 0.4,
      durationSec: 30,
      attestation: { platform: 'instagram', attestedAt: '2999-01-01' },
    };
    const future = guardedTrendSoundMatch(
      { niche: 'finance', mode: 'personal' },
      [track],
      { asOfDate: '2026-12-14' },
    );
    expect(future.verdict).toBe('block');
    expect(future.result).toBeNull();

    const nanFresh = guardedTrendSoundMatch(
      { niche: 'finance' },
      [{ ...track, lane: 'licensed_library' as const, licence: 'CC-BY 4.0', attestation: null }],
      { trendFreshnessDays: Number.NaN },
    );
    expect(nanFresh.verdict).toBe('block');
  });
});

describe('batch30 wiring: distilled evidence', () => {
  it('bundled evidence: eligibility needs >=2 creators, disclosure names it', () => {
    const audit = bundledDistilledEvidence();
    for (const e of audit.evidence) {
      if (e.eligibleForPerNicheEntry) {
        expect(e.n).toBeGreaterThanOrEqual(3);
        expect(e.distinctCreators).toBeGreaterThanOrEqual(2);
      }
      if (e.singleCreatorPattern) expect(e.eligibleForPerNicheEntry).toBe(false);
    }
    const line = distilledEvidenceDisclosure(audit);
    expect(line).toContain('creator patterns');
    expect(line).toContain('licence unknown');
  });

  it('one video x3 URL forms does not inflate n', () => {
    const profile = (id: string, sourceUrl: string) => ({
      id,
      sourceUrl,
      sourceLabel: 'Creator One — Finance',
      patterns: { avgShotLengthSec: 3, cutsPerMinute: 20, captionStyle: 'karaoke' },
    }) as never;
    const audit = guardedDistilledEvidence([
      profile('learned-finance-AAAAAAAAAAA', 'https://www.youtube.com/watch?v=AAAAAAAAAAA'),
      profile('learned-finance-AAAAAAAAAAA', 'https://youtu.be/AAAAAAAAAAA'),
      profile('learned-finance-AAAAAAAAAAA', 'https://www.youtube.com/watch?v=AAAAAAAAAAA&utm_source=x'),
    ]);
    const finance = audit.evidence.find((e) => e.niche === 'finance');
    expect(finance?.n).toBe(1);
    expect(finance?.eligibleForPerNicheEntry).toBe(false);
    expect(audit.excluded.length).toBe(2);
  });
});

describe('batch30 gate: night + ducking at approval', () => {
  it('absent samples/envelope warn unmeasured by name, never block/pass', () => {
    const gate = batch30GateForRun({
      scenes,
      licensedMusicAssetId: 'm1',
      musicTrack: { volumeRatio: 0.08 },
      audioWavBase64: 'UklGRg==',
    });
    expect(gate.blockedReasons).toEqual([]);
    expect(gate.night.verdict).toBe('unmeasured');
    expect(gate.ducking.verdict).toBe('unmeasured');
    expect(gate.warnings.join(' ')).toContain('Night luminance unmeasured');
    expect(gate.warnings.join(' ')).toContain('Ducking envelope unmeasured');
    expect(gate.autoPublish).toBe(false);
  });

  it('corrupt night samples hard-block personal too', () => {
    const run = {
      scenes,
      nightLuminanceSamples: [
        { sceneNumber: 1, durationSec: 0, meanLuminance: 0.1, source: 'frame_sample' as const },
        { sceneNumber: 2, durationSec: 3, meanLuminance: 0.1, source: 'frame_sample' as const },
      ],
    };
    expect(batch30HardBlockReason(run)).toContain('Night luminance integrity');
    expect(batch30GateForRun(run, { mode: 'personal' }).blockedReasons.length)
      .toBeGreaterThan(0);
    expect(batch30ApprovalBlockReason(run)).toContain('Batch-30');
  });

  it('measured glare blocks agency, warns personal', () => {
    const run = {
      scenes,
      nightLuminanceSamples: [
        { sceneNumber: 1, durationSec: 3, meanLuminance: 0.95, source: 'frame_sample' as const },
        { sceneNumber: 2, durationSec: 3, meanLuminance: 0.95, source: 'frame_sample' as const },
      ],
    };
    expect(batch30GateForRun(run, { mode: 'agency' }).blockedReasons.length)
      .toBeGreaterThan(0);
    const personal = batch30GateForRun(run, { mode: 'personal' });
    expect(personal.blockedReasons).toEqual([]);
    expect(personal.warnings.join(' ')).toContain('Personal mode warning');
    expect(batch30HardBlockReason(run)).toBeNull();
  });

  it('persisted envelope recomputes: pass at target, fail blocks agency', () => {
    const envelope = (gain: number) => buildDuckingEnvelopeRecord({
      source: 'arranged_envelope', hasBgm: true, hasVoice: true,
      envelopeGain: gain, renderGain: 0.08, reelDurationSec: 6,
      voiceWindows: [{ startSec: 0, endSec: 6 }],
      scenes, licensedMusicAssetId: 'm1',
    })!;
    const base = {
      scenes,
      licensedMusicAssetId: 'm1',
      musicTrack: { volumeRatio: 0.08 },
      audioWavBase64: 'UklGRg==',
    };
    const pass = batch30GateForRun({ ...base, duckingEnvelope: envelope(0.875) });
    expect(pass.ducking.verdict).toBe('pass');
    expect(pass.blockedReasons).toEqual([]);

    const fail = batch30GateForRun({ ...base, duckingEnvelope: envelope(0.35) });
    expect(fail.ducking.verdict).toBe('block');
    expect(fail.blockedReasons.join(' ')).toContain('Ducking envelope');
    const personal = batch30GateForRun(
      { ...base, duckingEnvelope: envelope(0.35) },
      { mode: 'personal' },
    );
    expect(personal.blockedReasons).toEqual([]);
  });
});

describe('batch30 wiring: modes pipeline entry', () => {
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
      beatMap: { bpm: 120, beatTimesSec: [0, 0.5, 1, 1.5, 2, 2.5, 3], confidence: 0.9, method: 'local_dsp' },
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
      music: { assetId: 'my-track', title: 'My Licensed Track', licence: 'licensed library', commercialAllowed: true, bpm: 120 },
      alignToBeats: true,
    } as never,
    now: '2026-12-14T10:00:00.000Z',
  });

  it('blocked trend catalogue becomes an entry blocker, recommends nothing', () => {
    const entry = buildReferenceEntry({
      ...entryInput(),
      trendSound: {
        request: { niche: 'finance', mode: 'personal' },
        catalogue: [{
          id: 't1', title: 'Loop', lane: 'platform_audio_library',
          attestation: { platform: 'instagram', attestedAt: '2999-01-01' },
        }],
        options: { asOfDate: '2026-12-14' },
      },
    });
    expect(entry.blockers.join(' ')).toContain('Trend sound blocked');
    expect(entry.reference?.trendSound?.result).toBeNull();
    expect(entry.status).toBe('blocked');
    expect(entry.autoPublish).toBe(false);
  });
});
