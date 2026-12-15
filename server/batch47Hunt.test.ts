// Batch 47 hunt: owner defects FIXED batch 48A + strict guards + quality.
// In-memory only, fake numbers; no ledger/store/data touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { auditRapidStackGeometry } from '../src/lib/rapidStackGeometryAudit';
import { deriveTypeScale, typeScaleSize } from '../src/lib/typeScale';
import { resolveModelRate } from '../src/lib/costCalculator';
import { buildOpacityFilter } from '../src/lib/ffmpegFilters';
import { parseHex } from '../src/lib/contrast';
import { textCardScaleAt } from '../src/lib/textCardTreatment';
import {
  BATCH47_HUNT_QUALITY_SPECS, BATCH47_OWNER_FIXES,
  planClockHandsSpinPayoff, planKeyHookDoorOpen,
  planShutterRollUpOpen, planUmbrellaOpenRainCheck,
  strictAtempo, strictBlurFill, strictComposite, strictContrastRatio,
  strictCostLimits, strictEasing, strictFfmpegColor, strictFormatMoney,
  strictHexLuminance, strictLumaKey, strictLuminance, strictMonthlyCost,
  strictNightAudit, strictOpacityFilter, strictParseCssAlpha,
  strictParseHex, strictPickReadable, strictRapidGeometry,
  strictResolveModelRate, strictRuleSegments, strictSafeGuides,
  strictSanitizeNight, strictSpeedRamp, strictSpendTotals,
  strictStageCost, strictTextCardBeats, strictTextCardLayout,
  strictTextCardScale, strictTypeScale, strictTypeScaleSize,
  strictXfade,
} from './batch47HuntOptions';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';

describe('batch47 hunt: owner defects fixed at source (batch 48A)', () => {
  test('rapid geometry blocks phone title, 500 labels fail', () => {
    const a = auditRapidStackGeometry({
      titleText: 'Call 9876543210 now', labels: ['a', 'b', 'c'],
    });
    expect(a.measured).toBe(false); expect(a.fits).toBe(false);
    expect(a.verdict).toBe('fail');
    expect(a.hardFailures.join(' ')).not.toContain('9876543210');
    expect(auditRapidStackGeometry({
      titleText: 'T', labels: Array(500).fill('x'),
    }).verdict).toBe('fail');
  });
  test('typeScale garbage preset unmeasured; level 100 NaN', () => {
    const s = deriveTypeScale({ basePx: 40, preset: 'evil' as never });
    expect(s.measured).toBe(false);
    expect(Number.isNaN(s.sizes.hookTitle)).toBe(true);
    expect(Number.isNaN(typeScaleSize(40, 1.333, 100))).toBe(true);
  });
  test('unknown model rate NaN not free; opacity empty throws; degrade null/NaN', () => {
    const r = resolveModelRate('evil-model-xyz');
    expect(Number.isNaN(r.rate.inputPerMillionUsd)).toBe(true);
    expect(r.known).toBe(false); expect(r.free).toBe(false);
    expect(r.rate.sourceNote).not.toContain('Free');
    expect(() => buildOpacityFilter({ constantAlpha: NaN })).toThrow();
    expect(() => buildOpacityFilter({})).toThrow(/no-op/);
    expect(parseHex('nothex')).toBeNull();
    // Batch 61 flip (batch60 hunt #6): NaN scale throws, no NaN geometry.
    expect(() => textCardScaleAt(NaN)).toThrow(RangeError);
  });
});

describe('batch47 strict guards fail closed', () => {
  test('rapid geometry', () => {
    expect(strictRapidGeometry({
      titleText: 'Call 9876543210 now', labels: ['a'],
    }).verdict).toBe('block');
    expect(strictRapidGeometry({
      titleText: 'T', labels: Array(500).fill('x'),
    }).verdict).toBe('block');
    expect(strictRapidGeometry(null).verdict).toBe('block');
    expect(strictRapidGeometry({
      titleText: 'Stall costs', labels: ['rent', 'stock', 'help'],
    }).verdict).not.toBe('block');
  });
  test('type scale', () => {
    expect(strictTypeScale({ basePx: 40, preset: 'evil' }).verdict).toBe('block');
    expect(strictTypeScale({ basePx: NaN }).verdict).toBe('block');
    expect(strictTypeScale({ basePx: 40 }).verdict).not.toBe('block');
    expect(strictTypeScaleSize(40, 1.333, 100).verdict).toBe('block');
    expect(strictTypeScaleSize(40, 1.333, 2).verdict).toBe('pass');
  });
  test('cost', () => {
    expect(strictResolveModelRate('evil-model-xyz').verdict).toBe('block');
    expect(strictStageCost({
      stage: 'script', model: 'evil', inputTokens: -5,
    }).verdict).toBe('block');
    expect(strictCostLimits(null).verdict).toBe('block');
    expect(strictSpendTotals([{ costUsd: NaN }]).verdict).toBe('block');
    expect(strictMonthlyCost({ reelsPerMonth: -5, avgCostPerReelUsd: NaN }).verdict).toBe('block');
    expect(strictMonthlyCost({ reelsPerMonth: 30, avgCostPerReelUsd: 0.05, inboxDraftsPerMonth: 10, avgCostPerInboxDraftUsd: 0.01, hostingOverheadPerCreatorUsd: 2 }).verdict).toBe('pass');
    expect(strictFormatMoney(NaN, 'inr').verdict).toBe('block');
    expect(strictFormatMoney(500, 'inr').verdict).toBe('pass');
  });
  test('ffmpeg filters', () => {
    expect(strictOpacityFilter(NaN).verdict).toBe('block');
    expect(strictOpacityFilter(0.5).verdict).toBe('pass');
    expect(strictBlurFill({ outWidth: -5, outHeight: 0 }).verdict).toBe('block');
    expect(strictLumaKey({ threshold: 5 }).verdict).toBe('block');
    expect(strictSafeGuides({ outWidth: 720, outHeight: 1280 }).verdict).toBe('block');
    expect(strictSafeGuides({ outWidth: 1080, outHeight: 1920 }).verdict).toBe('pass');
    expect(strictAtempo(0).verdict).toBe('block');
    expect(strictAtempo(1.5).verdict).toBe('pass');
    expect(strictEasing('evil;rm', 'p').verdict).toBe('block');
    expect(strictEasing('linear', 'p);evil(').verdict).toBe('block');
    expect(strictXfade({ transition: 'evil' }).verdict).toBe('block');
    expect(strictSpeedRamp({ segments: [] }).verdict).toBe('block');
  });
  test('contrast', () => {
    expect(strictParseHex('nothex').verdict).toBe('block');
    expect(strictParseHex('#171410').verdict).toBe('pass');
    expect(strictContrastRatio({ r: 999, g: 0, b: 0 }, { r: 0, g: 0, b: 0 }).verdict).toBe('block');
    expect(strictContrastRatio({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }).value?.ratio).toBe(21);
    expect(strictComposite({ fill: { r: 0, g: 0, b: 0 }, alpha: NaN, backdrop: { r: 1, g: 1, b: 1 } }).verdict).toBe('block');
    expect(strictPickReadable({ background: { r: 0, g: 0, b: 0 }, candidates: {} }).verdict).toBe('block');
    expect(strictLuminance({ r: NaN, g: 0, b: 0 }).verdict).toBe('block');
    expect(strictParseCssAlpha('red').verdict).toBe('block');
  });
  test('night + text card', () => {
    expect(strictNightAudit([]).verdict).toBe('block');
    expect(strictSanitizeNight('x').verdict).toBe('block');
    expect(strictHexLuminance('#zzz').verdict).toBe('block');
    expect(strictHexLuminance('#ffffff').value?.luminance).toBe(1);
    expect(strictTextCardScale(NaN).verdict).toBe('block');
    expect(strictTextCardScale(0.5).verdict).toBe('pass');
    expect(strictRuleSegments(99).verdict).toBe('block');
    expect(strictRuleSegments(0.5).verdict).toBe('pass');
    expect(strictTextCardLayout({ width: 1e9, height: 1e9 }).verdict).toBe('block');
    expect(strictTextCardBeats({ durationSec: NaN }).verdict).toBe('block');
    expect(strictFfmpegColor('#fff;evil').verdict).toBe('block');
    expect(strictFfmpegColor('#171410').verdict).toBe('pass');
  });
});

describe('batch47 hunt quality options', () => {
  test('specs advisory, licence honest, no publish', () => {
    expect(BATCH47_HUNT_QUALITY_SPECS).toHaveLength(4);
    for (const s of BATCH47_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
    expect(BATCH47_OWNER_FIXES).toHaveLength(7);
    expect(BATCH47_OWNER_FIXES[0]).toContain('rapidStackGeometryAudit');
  });
  test('plans stake-bound, invented figures/sensitive block', () => {
    expect(planKeyHookDoorOpen({
      buyerDetail: STAKE, captionText: 'rent 5000, earned 3000',
    }).verdict).toBe('pass');
    expect(planKeyHookDoorOpen({
      buyerDetail: STAKE, captionText: 'earn 9000 guaranteed',
    }).verdict).toBe('block');
    expect(planUmbrellaOpenRainCheck({
      buyerDetail: STAKE, captionText: 'call 9876543210', payoffLine: 'dry',
    }).verdict).toBe('block');
    expect(planClockHandsSpinPayoff({
      captionText: 'time', payoffLine: 'now',
    }).verdict).toBe('block');
    expect(planShutterRollUpOpen({
      buyerDetail: STAKE, captionText: 'open again',
    }).verdict).toBe('pass');
  });
});
