/**
 * Batch 29 piece B — owner-module fixes for batch28 defects 3-4
 * (beatSyncCut / soundPlanAudit / stockLicenceRecord). Corrupt
 * inputs fail closed at source; legitimate inputs keep their
 * previous behaviour (asserted alongside each guard).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planBeatSyncCut } from './beatSyncCut';
import { auditDuckingPlan, auditSoundPlan } from './soundPlanAudit';
import {
  auditStockLicencePicks,
  buildStockLicencePicks,
  sanitizeStockLicencePicks,
  sceneNeedsLicenceRecord,
} from './stockLicenceRecord';

const clips = [{ id: 'a', durationSec: 10 }];
const beatMap = { bpm: 120, beatsSec: [2.5, 5, 7.5], source: 'declared' as const };

describe('batch29b beatSyncCut fail-closed options', () => {
  it('NaN/Infinity opts, negative target, NaN rhythm/BPM/drop all fail', () => {
    for (const opts of [
      { minShotSec: NaN }, { maxShotSec: NaN }, { hookHoldSec: NaN },
      { beatToleranceSec: NaN }, { beatToleranceSec: 2 },
      { targetDurationSec: -5 }, { targetDurationSec: NaN },
      { templateRhythmSec: [2.5, NaN] }, { templateRhythmSec: [0] },
      { minShotSec: 5, maxShotSec: 2 }, { hookHoldSec: -1 },
    ]) {
      const plan = planBeatSyncCut(clips, beatMap, opts);
      assert.equal(plan.ok, false, JSON.stringify(opts));
      assert.ok(plan.errors.length > 0);
      assert.equal(plan.shots.length, 0);
    }
    assert.equal(planBeatSyncCut(clips, { ...beatMap, bpm: NaN }).ok, false);
    assert.equal(planBeatSyncCut(clips, { ...beatMap, beatsSec: [1, NaN] }).ok, false);
    assert.equal(planBeatSyncCut(clips, { ...beatMap, dropSec: NaN }).ok, false);
    assert.equal(planBeatSyncCut(clips, { ...beatMap, dropSec: 99 }).ok, false);
  });

  it('duplicate clip ids are traced by name', () => {
    const plan = planBeatSyncCut([...clips, ...clips], beatMap);
    assert.equal(plan.ok, false);
    assert.match(plan.errors.join(' '), /clip id "a" is duplicated/);
  });

  it('clean plan unchanged', () => {
    const plan = planBeatSyncCut(clips, beatMap);
    assert.equal(plan.ok, true, plan.errors.join('; '));
    assert.equal(plan.totalDurationSec, 10);
    assert.ok(plan.shots.length > 1);
  });
});

describe('batch29b soundPlanAudit fail-closed counts/gains/windows/ramp', () => {
  const cleanSound = {
    hasBgm: true, bpm: 80, mood: 'calm', hasVoice: false,
    sceneCount: 2, soundCueCount: 2,
  };

  it('NaN counts and cues exceeding scenes fail; clean counts pass', () => {
    assert.equal(auditSoundPlan({ ...cleanSound, sceneCount: NaN, soundCueCount: NaN }).pass, false);
    assert.equal(auditSoundPlan({ ...cleanSound, soundCueCount: 99 }).pass, false);
    assert.equal(auditSoundPlan({ ...cleanSound, sceneCount: 2.5 }).pass, false);
    assert.equal(auditSoundPlan({ ...cleanSound, sfxArcCount: NaN }).pass, false);
    assert.equal(auditSoundPlan({ ...cleanSound, bpm: NaN }).pass, false);
    assert.equal(auditSoundPlan(cleanSound).pass, true);
  });

  it('renderGain above unity fails even when the stack lands in range', () => {
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 2, arrangeEnvelopeGain: 0.035,
    });
    assert.equal(audit.verdict, 'fail');
    assert.match(audit.issues.join(' '), /renderGain 2 outside \(0,1\]/);
    assert.equal(auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 2,
    }).verdict, 'fail');
    assert.equal(auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: NaN, arrangeEnvelopeGain: 0.875,
    }).verdict, 'fail');
    // Absent gains stay unmeasured, never pass.
    assert.equal(auditDuckingPlan({ hasBgm: true, hasVoice: true }).verdict, 'unmeasured');
  });

  it('voice windows outside the reel fail and do not inflate coverage', () => {
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.875,
      voiceWindows: [{ startSec: -10, endSec: 100 }], reelDurationSec: 10,
    });
    assert.equal(audit.verdict, 'fail');
    assert.equal(audit.voiceWindowCoverageShare, null);
    assert.equal(auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.875,
      voiceWindows: [{ startSec: 0, endSec: 9 }],
    }).verdict, 'fail'); // no reel duration to verify against
  });

  it('NaN ramp fails and never prints "ramp NaNms"', () => {
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.875,
      voiceWindows: [{ startSec: 0, endSec: 9 }], reelDurationSec: 10, rampMs: NaN,
    });
    assert.equal(audit.verdict, 'fail');
    assert.doesNotMatch(audit.disclosure, /ramp NaNms/);
    assert.equal(auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.875,
      voiceWindows: [{ startSec: 0, endSec: 9 }], reelDurationSec: 10, rampMs: 80,
    }).verdict, 'pass');
  });

  it('sound audit stacked path inherits gain/window failures', () => {
    assert.equal(auditSoundPlan({
      hasBgm: true, bpm: 80, mood: 'calm', hasVoice: true, duckGain: 2,
      arrangeEnvelopeGain: 0.035, sceneCount: 2, soundCueCount: 2,
    }).pass, false);
  });
});

describe('batch29b stockLicenceRecord recompute/share/sanitize/classify', () => {
  const scenes = [{
    sceneNumber: 1, visualSourceType: 'licensed_stock',
    fallbackRung: 'candidate', visualAssetId: 'a1',
  }] as never[];
  const pick = (over: Record<string, unknown> = {}) => ({
    sceneNumber: 1, assetId: 'a1', rung: 'candidate',
    visualSourceType: 'licensed_stock', licence: 'CC0 1.0',
    licenceUnknown: false, commercialAllowed: true, nonCommercial: false,
    noDerivatives: false, source: 'stock', creatorCredit: null,
    sourcePageUrl: 'https://example.com/a', provenanceNote: 'x', ...over,
  }) as never;

  it('audit recomputes flags from the label, never trusts stored flags', () => {
    const tampered = pick({ licence: 'licence unknown', licenceUnknown: false, commercialAllowed: true });
    const audit = auditStockLicencePicks({ scenes, picks: [tampered] });
    assert.equal(audit.unknownShare, 1);
    assert.deepEqual(audit.unknownLicenceScenes, [1]);
    const nc = pick({ licence: 'CC BY-NC 4.0', nonCommercial: false, commercialAllowed: true });
    assert.deepEqual(
      auditStockLicencePicks({ scenes, picks: [nc] }).nonCommercialScenes, [1]);
  });

  it('share is over needed scenes only; empty picks read share 1', () => {
    const extras = Array.from({ length: 99 }, (_, i) => pick({ sceneNumber: 100 + i }));
    const unknown = pick({ licence: 'licence unknown', licenceUnknown: true, commercialAllowed: false });
    assert.equal(
      auditStockLicencePicks({ scenes, picks: [unknown, ...extras] }).unknownShare, 1);
    const empty = auditStockLicencePicks({ scenes, picks: [] });
    assert.equal(empty.unknownShare, 1);
    assert.deepEqual(empty.unrecordedScenes, [1]);
    assert.equal(auditStockLicencePicks({ scenes, picks: [pick()] }).unknownShare, 0);
    // Duplicate records resolve worst-case.
    assert.equal(
      auditStockLicencePicks({ scenes, picks: [pick(), unknown] }).unknownShare, 1);
  });

  it('sanitize dedupes (most restrictive wins) and drops non-https URLs', () => {
    const clean = sanitizeStockLicencePicks([
      { sceneNumber: 1, licence: 'CC-BY 4.0', sourcePageUrl: 'javascript:alert(1)' },
      { sceneNumber: 1, licence: 'licence unknown' },
      { sceneNumber: 2, licence: 'CC0 1.0', sourcePageUrl: 'https://example.com/x' },
      { sceneNumber: 3, licence: 'CC0 1.0', sourcePageUrl: 'http://example.com/x' },
    ]);
    assert.equal(clean.length, 3);
    assert.equal(clean[0].licence, 'licence unknown');
    assert.equal(clean[0].sourcePageUrl, null);
    assert.equal(clean[1].sourcePageUrl, 'https://example.com/x');
    assert.equal(clean[2].sourcePageUrl, null);
  });

  it('case variants and asset-carrying unclassified scenes need a record', () => {
    const needs = (s: Record<string, unknown>) =>
      sceneNeedsLicenceRecord(s as never);
    assert.equal(needs({ visualSourceType: 'Licensed_Stock', visualAssetId: 'a2' }), true);
    assert.equal(needs({ visualSourceType: 'licensed-stock' }), true);
    assert.equal(needs({ visualSourceType: 'mystery_source', visualAssetId: 'a3' }), true);
    assert.equal(needs({ visualSourceType: 'mystery_source' }), false);
    assert.equal(needs({ visualSourceType: 'creator_original', visualAssetId: 'a4' }), false);
    assert.equal(needs({ visualSourceType: 'text_card', fallbackRung: 'text_card' }), false);
    assert.equal(needs({ visualSourceType: 'text_card', fallbackRung: 'YouTube', visualAssetId: 'a5' }), true);
  });

  it('build drops javascript: provenance URLs from assets', () => {
    const picks = buildStockLicencePicks({
      scenes,
      assets: [{
        id: 'a1', licence: 'CC0 1.0', source: 'stock', creatorCredit: '',
        sourcePageUrl: 'javascript:alert(1)',
      } as never],
    });
    assert.equal(picks.length, 1);
    assert.equal(picks[0].sourcePageUrl, null);
    assert.equal(picks[0].commercialAllowed, true);
  });
});
