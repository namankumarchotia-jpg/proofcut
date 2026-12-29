import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditBeatSoundPlan, auditFfmpegFilterPlan, auditNormalizeParams, auditRemoteMediaUrl,
  auditSplitFraction, auditStockLicenceSnapshotIntegrity, auditTimelineIntegrity,
  auditWavHeader, strictExportQa,
} from './batch28Options';
import { buildXfadeStep, easingExpr } from './ffmpegFilters';
import { captionWindowSec, exportQa, EXPORT_PRESETS, splitTextAtFraction, totalDurationSec } from './timelineEditor';
import { planBeatSyncCut } from './beatSyncCut';
import { auditDuckingPlan, auditSoundPlan } from './soundPlanAudit';
import { auditStockLicencePicks, sanitizeStockLicencePicks } from './stockLicenceRecord';
import { encodeWavPcm16, isSafeRemoteMediaUrl, normalizeWavBase64, parseWavPcm16 } from './audioProcessing';

// Batch 28 piece D — dry fixtures only; no network/quota/publish.
// Each block pins a probed defect from docs/batch28-new-options.md.

describe('auditFfmpegFilterPlan (NaN filters / injection / silent clamps)', () => {
  it('source throws on NaN geometry (batch29 fix); audit blocks and builds nothing', () => {
    assert.throws(() => buildXfadeStep({ transition: 'fade', accumulatedSec: NaN, nextClipSec: 5 }), /finite/);
    const r = auditFfmpegFilterPlan({ xfade: { transition: 'fade', accumulatedSec: NaN, nextClipSec: 5 } });
    assert.equal(r.verdict, 'block');
    assert.equal(r.filters.xfade, null);
  });
  it('blocks unescaped expression variables, empty zoom keyframes, unknown transition', () => {
    assert.throws(() => easingExpr('ease_in', 'p);movie=/etc/passwd[p'), /not allow-listed/);
    assert.equal(auditFfmpegFilterPlan({ expressionVars: ['p);movie=/etc/passwd[p'] }).verdict, 'block');
    assert.equal(auditFfmpegFilterPlan({ zoom: { keyframes: [], durationSec: 5 } }).verdict, 'block');
    assert.equal(auditFfmpegFilterPlan({ xfade: { transition: 'nope', accumulatedSec: 5, nextClipSec: 5 } }).verdict, 'block');
  });
  it('blocks overlapping/negative/NaN-speed segments; gaps warn', () => {
    const bad = auditFfmpegFilterPlan({
      speedSegments: [
        { startSec: -5, endSec: 5, speed: 1 },
        { startSec: 3, endSec: 8, speed: NaN },
      ],
    });
    assert.equal(bad.verdict, 'block');
    assert.equal(bad.filters.speedRamp, null);
    const gap = auditFfmpegFilterPlan({
      speedSegments: [{ startSec: 0, endSec: 2, speed: 1 }, { startSec: 4, endSec: 6, speed: 2 }],
    });
    assert.equal(gap.verdict, 'warn');
    assert.ok(gap.filters.speedRamp);
  });
  it('passes a clean plan and builds every section', () => {
    const r = auditFfmpegFilterPlan({
      xfade: { transition: 'fade', accumulatedSec: 5, nextClipSec: 5, durationSec: 0.4 },
      focalCrop: { srcWidth: 1920, srcHeight: 1080 },
      opacity: { constantAlpha: 0.9, fadeInSec: 0.3 },
      guides: { outWidth: 1080, outHeight: 1920 },
    });
    assert.equal(r.verdict, 'pass');
    assert.ok(r.filters.xfade && r.filters.focalCrop && r.filters.opacity && r.filters.guides);
    assert.doesNotMatch(JSON.stringify(r.filters), /NaN/);
    // Batch 48A: guides with no explicit frame dims block, never default.
    assert.equal(auditFfmpegFilterPlan({ guides: {} }).verdict, 'block');
    assert.equal(auditFfmpegFilterPlan({ opacity: {} }).verdict, 'block');
  });
});

describe('auditTimelineIntegrity + strictExportQa', () => {
  it('source totals/windows read unmeasured on corrupt durations (batch 68 no-throw); audit reads null and blocks', () => {
    assert.ok(Number.isNaN(totalDurationSec([{ durationSec: Infinity }, { durationSec: -5 }] as never)));
    assert.equal(
      captionWindowSec({ durationSec: 5, captionOffsetSec: NaN, captionDurationSec: NaN } as never).durationSec,
      0,
    );
    const r = auditTimelineIntegrity([
      { sceneNumber: 1, durationSec: Infinity },
      { sceneNumber: 1, durationSec: 3, captionOffsetSec: NaN, captionDurationSec: 1 },
    ]);
    assert.equal(r.verdict, 'block');
    assert.equal(r.totalSec, null);
    assert.equal(r.startsSec, null);
  });
  it('clean timeline totals; long caption warns about silent truncation', () => {
    const r = auditTimelineIntegrity([
      { sceneNumber: 1, durationSec: 2.5, onScreenCaption: 'x'.repeat(2500) },
      { sceneNumber: 2, durationSec: 2.5 },
    ]);
    assert.equal(r.verdict, 'warn');
    assert.equal(r.totalSec, 5);
    assert.deepEqual(r.startsSec, [0, 2.5]);
  });
  it('split fraction NaN blocks (source withholds both halves, batch 68)', () => {
    assert.deepEqual(splitTextAtFraction('one two three four', NaN), ['', '']);
    assert.equal(auditSplitFraction(NaN).verdict, 'block');
    assert.equal(auditSplitFraction(0.5).verdict, 'pass');
  });
  it('source exportQa fails +5 dBTP and negative size (batch29 fix); strict fails both', () => {
    const legacy = exportQa({
      preset: EXPORT_PRESETS[0], measuredWidth: 1080, measuredHeight: 1920,
      measuredDurationSec: 10, sceneTotalSec: 10, sceneCount: 2,
      measuredLufs: -14, measuredTruePeakDb: 5, sizeBytes: -1024,
    });
    assert.equal(legacy.find((c) => c.id === 'loudness')?.status, 'fail');
    assert.equal(legacy.find((c) => c.id === 'size')?.status, 'fail');
    const strict = strictExportQa({
      presetWidth: 1080, presetHeight: 1920, measuredWidth: 1080, measuredHeight: 1920,
      measuredDurationSec: 10, sceneTotalSec: 10, sceneCount: 2,
      measuredLufs: -14, measuredTruePeakDb: 5, sizeBytes: -1024,
    });
    assert.equal(strict.verdict, 'block');
    assert.equal(strict.checks.find((c) => c.id === 'loudness')?.status, 'fail');
    assert.equal(strict.checks.find((c) => c.id === 'size')?.status, 'fail');
  });
  it('unmeasured stays unmeasured; clean render passes', () => {
    assert.equal(strictExportQa({ presetWidth: 1080, presetHeight: 1920, sceneTotalSec: 10, sceneCount: 2 }).verdict, 'warn');
    assert.equal(strictExportQa({
      presetWidth: 1080, presetHeight: 1920, measuredWidth: 1080, measuredHeight: 1920,
      measuredDurationSec: 10.2, sceneTotalSec: 10, sceneCount: 2,
      measuredLufs: -14.5, measuredTruePeakDb: -1.5, sizeBytes: 204800,
    }).verdict, 'pass');
  });
});

describe('auditBeatSoundPlan (NaN opts / counts / stacked gains)', () => {
  it('beat planner fails closed on NaN opts and negative target (batch29 source fix); audit blocks', () => {
    const clips = [{ id: 'a', durationSec: 10 }];
    const beatMap = { bpm: 120, beatsSec: [1, 2, 3], source: 'declared' as const };
    assert.equal(planBeatSyncCut(clips, beatMap, { minShotSec: NaN, maxShotSec: NaN, hookHoldSec: NaN }).ok, false);
    assert.equal(planBeatSyncCut(clips, { bpm: null, beatsSec: [], source: 'none' }, { targetDurationSec: -5 }).ok, false);
    assert.equal(auditBeatSoundPlan({ beat: { clips, beatMap, opts: { minShotSec: NaN } } }).verdict, 'block');
    assert.equal(auditBeatSoundPlan({ beat: { clips, beatMap, opts: { targetDurationSec: -5 } } }).verdict, 'block');
    assert.equal(auditBeatSoundPlan({ beat: { clips: [...clips, ...clips], beatMap } }).verdict, 'block');
  });
  it('sound floor fails NaN counts and 99/2 cues (batch29 source fix); audit blocks', () => {
    assert.equal(auditSoundPlan({ hasBgm: true, bpm: 80, mood: 'calm', hasVoice: false, sceneCount: NaN, soundCueCount: NaN }).pass, false);
    assert.equal(auditSoundPlan({ hasBgm: true, bpm: 80, mood: 'calm', hasVoice: false, sceneCount: 2, soundCueCount: 99 }).pass, false);
    assert.equal(auditBeatSoundPlan({ sound: { hasBgm: true, bpm: 80, mood: 'calm', hasVoice: false, sceneCount: NaN, soundCueCount: NaN } }).verdict, 'block');
    assert.equal(auditBeatSoundPlan({ sound: { hasBgm: true, bpm: 80, mood: 'calm', hasVoice: false, sceneCount: 2, soundCueCount: 99 } }).verdict, 'block');
  });
  it('ducking fails renderGain 2 (batch29 source fix); audit blocks gains above unity and stray windows', () => {
    assert.equal(auditDuckingPlan({ hasBgm: true, hasVoice: true, renderGain: 2, arrangeEnvelopeGain: 0.035 }).verdict, 'fail');
    assert.equal(auditBeatSoundPlan({ ducking: { hasBgm: true, hasVoice: true, renderGain: 2, arrangeEnvelopeGain: 0.035 } }).verdict, 'block');
    assert.equal(auditBeatSoundPlan({
      ducking: {
        hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.875,
        voiceWindows: [{ startSec: -10, endSec: 100 }], reelDurationSec: 10,
      },
    }).verdict, 'block');
  });
  it('clean beat+sound+ducking plan passes with delegated audits', () => {
    const r = auditBeatSoundPlan({
      beat: { clips: [{ id: 'a', durationSec: 10 }], beatMap: { bpm: 120, beatsSec: [2.5, 5, 7.5], source: 'declared' } },
      sound: { hasBgm: true, bpm: 80, mood: 'calm', hasVoice: true, duckGain: 0.08, arrangeEnvelopeGain: 0.875, sceneCount: 4, soundCueCount: 4, sfxArcCount: 2 },
      ducking: { hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.875, voiceWindows: [{ startSec: 0, endSec: 9 }], reelDurationSec: 10 },
    });
    assert.equal(r.verdict, 'pass');
    assert.ok(r.beatPlan?.ok && r.soundAudit?.pass && r.duckingAudit?.verdict === 'pass');
  });
});

describe('auditStockLicenceSnapshotIntegrity (trusted flags / dilution)', () => {
  const scenes = [{ sceneNumber: 1, visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'a1' }];
  const pick = (over: Record<string, unknown> = {}) => ({
    sceneNumber: 1, assetId: 'a1', rung: 'candidate', visualSourceType: 'licensed_stock',
    licence: 'CC0 1.0', licenceUnknown: false, commercialAllowed: true,
    nonCommercial: false, noDerivatives: false, source: 'stock', creatorCredit: null,
    sourcePageUrl: 'https://example.com/a', provenanceNote: 'x', ...over,
  }) as never;

  it('source audit recomputes tampered flags (batch29 fix); integrity audit blocks', () => {
    const tampered = pick({ licence: 'licence unknown', licenceUnknown: false, commercialAllowed: true });
    assert.equal(auditStockLicencePicks({ scenes: scenes as never, picks: [tampered] }).unknownShare, 1);
    const r = auditStockLicenceSnapshotIntegrity({ scenes, picks: [tampered] });
    assert.equal(r.verdict, 'block');
    assert.equal(r.unknownShareOverNeeded, 1);
  });
  it('extra clean picks cannot dilute the share; empty picks read share 1', () => {
    const extras = Array.from({ length: 99 }, (_, i) => pick({ sceneNumber: 100 + i }));
    const unknown = pick({ licence: 'licence unknown', licenceUnknown: true, commercialAllowed: false });
    assert.equal(auditStockLicencePicks({ scenes: scenes as never, picks: [unknown, ...extras] }).unknownShare, 1);
    assert.equal(auditStockLicenceSnapshotIntegrity({ scenes, picks: [unknown, ...extras] }).unknownShareOverNeeded, 1);
    assert.equal(auditStockLicencePicks({ scenes: scenes as never, picks: [] }).unknownShare, 1);
    const empty = auditStockLicenceSnapshotIntegrity({ scenes, picks: [] });
    assert.equal(empty.verdict, 'block');
    assert.equal(empty.unknownShareOverNeeded, 1);
  });
  it('duplicates, javascript: URLs and misclassified asset scenes surface', () => {
    const sanitized = sanitizeStockLicencePicks([
      { sceneNumber: 1, licence: 'CC-BY 4.0', sourcePageUrl: 'javascript:alert(1)' },
      { sceneNumber: 1, licence: 'licence unknown' },
    ]);
    assert.equal(sanitized.length, 1); // deduped, most restrictive wins
    assert.equal(sanitized[0].sourcePageUrl, null); // javascript: URL dropped
    const r = auditStockLicenceSnapshotIntegrity({
      scenes: [...scenes, { sceneNumber: 2, visualSourceType: 'Licensed_Stock', visualAssetId: 'a2' }],
      picks: [pick(), pick({ sourcePageUrl: 'javascript:alert(1)' })],
    });
    assert.equal(r.verdict, 'block'); // duplicate pick
    assert.ok(r.warnings.some((w) => w.includes('javascript') || w.includes('not https')));
    // Batch29: 'Licensed_Stock' is recognised at source, so scene 2 is
    // a needed scene missing its pick (block), not a misclassification.
    assert.ok(r.neededScenes.includes(2));
    assert.ok(r.blocks.some((b) => b.includes('scene 2')));
  });
  it('clean CC0 snapshot passes; NC blocks agency, warns personal', () => {
    assert.equal(auditStockLicenceSnapshotIntegrity({ scenes, picks: [pick()] }).verdict, 'pass');
    const nc = pick({ licence: 'CC BY-NC 4.0', commercialAllowed: false, nonCommercial: true });
    assert.equal(auditStockLicenceSnapshotIntegrity({ scenes, picks: [nc], mode: 'agency' }).verdict, 'block');
    assert.equal(auditStockLicenceSnapshotIntegrity({ scenes, picks: [nc], mode: 'personal' }).verdict, 'warn');
  });
});

describe('WAV / normalize / remote-media intake', () => {
  function mkWav(chunks: [string, Uint8Array][]): Uint8Array {
    let len = 12;
    for (const [, d] of chunks) len += 8 + d.length + (d.length % 2);
    const out = new Uint8Array(len);
    const v = new DataView(out.buffer);
    out.set([82, 73, 70, 70], 0); v.setUint32(4, len - 8, true); out.set([87, 65, 86, 69], 8);
    let o = 12;
    for (const [id, d] of chunks) {
      for (let i = 0; i < 4; i++) out[o + i] = id.charCodeAt(i);
      v.setUint32(o + 4, d.length, true); out.set(d, o + 8);
      o += 8 + d.length + (d.length % 2);
    }
    return out;
  }
  const data = new Uint8Array(4800);

  it('parser no longer invents fmt for data-only WAV (batch29); audit blocks', () => {
    const noFmt = mkWav([['data', data]]);
    assert.equal(parseWavPcm16(noFmt), null);
    assert.equal(auditWavHeader(noFmt).verdict, 'block');
  });
  it('blocks absurd channels/rate and truncated data; clean WAV passes with duration', () => {
    const fmt = new Uint8Array(16);
    const fv = new DataView(fmt.buffer);
    fv.setUint16(0, 1, true); fv.setUint16(2, 255, true); fv.setUint32(4, 1, true); fv.setUint16(14, 16, true);
    assert.equal(parseWavPcm16(mkWav([['fmt ', fmt], ['data', data]])), null);
    assert.equal(auditWavHeader(mkWav([['fmt ', fmt], ['data', data]])).verdict, 'block');

    const clean = encodeWavPcm16(new Int16Array(24000).fill(1000), 24000, 1);
    const ok = auditWavHeader(clean);
    assert.equal(ok.verdict, 'pass');
    assert.equal(ok.durationSec, 1);
    assert.equal(auditWavHeader(clean.slice(0, clean.length - 1000)).verdict, 'block');
  });
  it('normalize NaN no longer silences voice as normalized:true (batch29); params audit blocks first', () => {
    const b64 = Buffer.from(encodeWavPcm16(new Int16Array(24000).fill(10000), 24000, 1)).toString('base64');
    const legacy = normalizeWavBase64(b64, { targetRmsDb: NaN, peakCeilingDb: NaN });
    assert.equal(legacy.report.normalized, false);
    assert.ok(legacy.report.rmsDb > -96);
    assert.equal(legacy.normalizedBase64, b64);
    assert.equal(auditNormalizeParams({ targetRmsDb: NaN, peakCeilingDb: NaN }).verdict, 'block');
    assert.equal(auditNormalizeParams({ peakCeilingDb: 10 }).verdict, 'block');
    assert.equal(auditNormalizeParams({}).verdict, 'pass');
  });
  it('URL guard now blocks localhost./CGNAT/multicast (batch29); audit blocks, never fetch-ready', () => {
    for (const u of ['https://foo.localhost/x.mp4', 'https://localhost./x.mp4', 'https://100.64.0.1/x.mp4', 'https://224.0.0.1/x.mp4', 'https://255.255.255.255/x.mp4']) {
      assert.equal(isSafeRemoteMediaUrl(u), false, u);
      assert.equal(auditRemoteMediaUrl(u).verdict, 'block', u);
    }
    const ok = auditRemoteMediaUrl('https://cdn.example.com/clip.mp4');
    assert.equal(ok.verdict, 'pass');
    assert.equal(ok.fetchReady, false);
    assert.match(ok.requiredVerification, /DNS/);
    assert.equal(auditRemoteMediaUrl('https://cdn.example.com:8443/clip.mp4').verdict, 'warn');
  });
});
