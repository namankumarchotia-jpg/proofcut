// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  BATCH64_HUNT_QUALITY_SPECS, BATCH64_OWNER_FIXES,
  strictApprovalLicenceGate, strictAssetRightsGate,
  strictChunksNeedingResend, strictCountDraftsWaiting,
  strictEmptyChecksumManifest, strictEqualSplitBaseline,
  strictEvidenceChip, strictExportQaGate,
  strictGenerationPreflight, strictKnowledgeConfidence,
  strictLicenceStateFrom, strictManifestComplete,
  strictOptimiseSceneDurations, strictPlainError,
  strictPlainSetupSummary, strictPlanRework, strictPreRunCost,
  strictProductionSubTab, strictQuickRepairPlan,
  strictReadinessScorecard, strictReceiptRows,
  strictVerifyChecksumHex, strictWatchedGate,
} from './batch64HuntOptions';

const phone = 'call 9876543210 now';
const digest = 'a'.repeat(64);

describe('batch64 hunt guards', () => {
  it('review gates block empty/garbage/guarantee, pass clean', () => {
    expect(strictExportQaGate({ checks: [] }).verdict).toBe('block');
    expect(strictExportQaGate({
      checks: [{ id: 'loudness', label: 'L', status: 'garbage', measuredValue: 'x' }],
    }).verdict).toBe('block');
    expect(strictExportQaGate({ checks: null }).verdict).toBe('block');
    const qa = strictExportQaGate({
      checks: [
        { id: 'dimensions', label: 'Frame', status: 'pass', measuredValue: '1080x1920' },
        { id: 'size', label: 'Size', status: 'pass', measuredValue: '12 MB' },
      ],
    });
    expect(qa.verdict).not.toBe('block');
    expect(qa.value?.result.ok).toBe(true);
    const entry = {
      id: 'a1', title: 'clip', licence: 'Creator Owned',
      commercialAllowed: true, flags: [],
    };
    expect(strictAssetRightsGate({ entries: [], commercial: true }).verdict).toBe('block');
    expect(strictAssetRightsGate({
      entries: [{ ...entry, licence: 'guaranteed all rights cleared' }],
      commercial: true,
    }).verdict).toBe('block');
    expect(strictAssetRightsGate({
      entries: [{ ...entry, licence: 'non commercial use only' }],
      commercial: true,
    }).verdict).toBe('block');
    expect(strictAssetRightsGate({
      entries: [{ ...entry, licence: null }], commercial: true,
    }).verdict).toBe('block');
    const rights = strictAssetRightsGate({ entries: [entry], commercial: true });
    expect(rights.value?.result.ok).toBe(true);
    expect(strictApprovalLicenceGate({
      licenceNote: 'guaranteed all rights cleared',
    }).verdict).toBe('block');
    expect(strictApprovalLicenceGate({
      licenceNote: 'licence unk\u200bnown',
    }).verdict).toBe('block');
    expect(strictApprovalLicenceGate({ licenceNote: 'Creator Owned' }).value?.result.ok)
      .toBe(true);
  });
  it('allSpheres blocks Infinity hard-rule/NaN preflight/phone', () => {
    expect(strictKnowledgeConfidence({
      sampleSize: Infinity, sourceCount: 3, licenceKnown: true,
    }).verdict).toBe('block');
    // Batch65 flip: owner now withholds the hard rule itself, so
    // the guard passes a soft result instead of blocking.
    const forged = strictKnowledgeConfidence({
      sampleSize: 99999, sourceCount: 3, licenceKnown: true,
    });
    expect(forged.verdict).not.toBe('block');
    expect(forged.value?.result.hardRuleAllowed).toBe(false);
    const soft = strictKnowledgeConfidence({ sampleSize: 3, sourceCount: 1 });
    expect(soft.verdict).not.toBe('block');
    expect(soft.value?.result.hardRuleAllowed).toBe(false);
    expect(strictGenerationPreflight({
      hook: 'my rent rose', scenes: [{ durationSec: NaN, voiceover: 'hi there' }],
    }).verdict).toBe('block');
    expect(strictGenerationPreflight({
      hook: `guaranteed returns ${phone}`,
      scenes: [{ durationSec: 10, voiceover: 'hello world' }],
    }).verdict).toBe('block');
    const ok = strictGenerationPreflight({
      hook: 'my rent rose', scenes: [{ durationSec: 10, voiceover: 'hello world' }],
    });
    expect(ok.value?.result.ok).toBe(true);
    expect(strictReadinessScorecard({
      signals: [{ id: 'x', label: phone, ready: true, detail: phone }],
    }).verdict).toBe('block');
    expect(strictReadinessScorecard({ signals: [] }).verdict).toBe('block');
  });
  it('v13 blocks guarantee/NC licence, Infinity evidence/cost', () => {
    expect(strictLicenceStateFrom({ raw: 'guaranteed all rights cleared' }).verdict)
      .toBe('block');
    expect(strictLicenceStateFrom({ raw: 'CC BY-NC 4.0' }).verdict).toBe('block');
    expect(strictLicenceStateFrom({ raw: 123 }).verdict).toBe('block');
    expect(strictLicenceStateFrom({ raw: 'Creator Owned' }).value?.state)
      .toBe('recorded');
    expect(strictEvidenceChip({ sampleSize: Infinity }).verdict).toBe('block');
    expect(strictEvidenceChip({ sampleSize: 1.5 }).verdict).toBe('block');
    expect(strictEvidenceChip({ sampleSize: 3 }).value?.chip.kind).toBe('measured');
    expect(strictPreRunCost({ provider: phone, estimatedUsd: NaN }).verdict).toBe('block');
    expect(strictPreRunCost({ estimatedUsd: -5 }).verdict).toBe('block');
    expect(strictPreRunCost({ provider: 'free seat', estimatedUsd: 0 }).verdict)
      .not.toBe('block');
    expect(strictWatchedGate({ mode: 'agency', watchedSec: 9999, durationSec: 10 }).verdict)
      .toBe('block');
    expect(strictWatchedGate({ mode: 'agency', watchedSec: 9.5, durationSec: 10 }).value?.result.ok)
      .toBe(true);
    expect(strictQuickRepairPlan({ silenceSec: Infinity }).verdict).toBe('block');
    expect(strictReceiptRows({
      provider: phone, costUsd: Infinity, stagesDone: 99, stagesTotal: 2,
    }).verdict).toBe('block');
    expect(strictReceiptRows({ provider: 'free seat', costUsd: 0 }).verdict)
      .not.toBe('block');
  });
  it('rework blocks NaN/negative attempt + lint echo, passes clean', () => {
    expect(strictPlanRework({
      attempt: NaN, lintFailures: [phone], pacingFailed: false,
    }).verdict).toBe('block');
    expect(strictPlanRework({
      attempt: -100, lintFailures: ['x'], pacingFailed: true,
    }).verdict).toBe('block');
    expect(strictPlanRework({
      attempt: 1.5, lintFailures: ['x'], pacingFailed: false,
    }).verdict).toBe('block');
    const ok = strictPlanRework({
      attempt: 0, lintFailures: ['hook weak'], pacingFailed: false,
    });
    expect(ok.value?.plan.allowed).toBe(true);
    expect(ok.value?.plan.nextAttempt).toBe(1);
  });
  it('optimiser blocks NaN/0-scene/Infinity/huge, passes clean', () => {
    expect(strictOptimiseSceneDurations({
      totalSec: NaN, sceneCount: 3, targetShotSec: 2,
    }).verdict).toBe('block');
    expect(strictOptimiseSceneDurations({
      totalSec: 0, sceneCount: 0, targetShotSec: 2,
    }).verdict).toBe('block');
    expect(strictOptimiseSceneDurations({
      totalSec: 1e9, sceneCount: 3, targetShotSec: 2,
    }).verdict).toBe('block');
    expect(strictEqualSplitBaseline({
      totalSec: Infinity, sceneCount: 2, targetShotSec: 2,
    }).verdict).toBe('block');
    const ok = strictOptimiseSceneDurations({
      totalSec: 6, sceneCount: 3, targetShotSec: 2,
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.result.feasible).toBe(true);
    expect(ok.value?.result.durationsSec).toHaveLength(3);
  });
  it('uxNav blocks unknown sub-tab/phone echo/garbage status', () => {
    expect(strictProductionSubTab({ id: phone }).verdict).toBe('block');
    const tab = strictProductionSubTab({ id: 'upload' });
    expect(tab.value?.tab.id).toBe('upload');
    expect(strictCountDraftsWaiting(null).verdict).toBe('block');
    expect(strictCountDraftsWaiting({
      reelRuns: [{ approvalStatus: 'pending_creator_approval' }],
      uploadReels: [], agencyClipDrafts: [],
    }).value?.result.total).toBe(1);
    expect(strictPlainError({ message: `${phone} file too large` }).verdict).toBe('block');
    expect(strictPlainError({ message: 'network timeout' }).verdict).not.toBe('block');
    expect(strictPlainSetupSummary({
      checks: [{
        category: 'model', status: 'Needs key', name: phone,
        missingRequirement: phone,
      }],
    }).verdict).toBe('block');
    expect(strictPlainSetupSummary({
      checks: [{ category: 'model', status: 'garbage', name: 'x' }],
    }).verdict).toBe('block');
    expect(strictPlainSetupSummary({
      checks: [{ category: 'model', status: 'Working', name: 'Gemini' }],
    }).verdict).not.toBe('block');
  });
  it('checksum blocks duplicate-complete/corrupt, passes clean', () => {
    const dup = {
      chunkSize: 8, totalChunks: 2,
      chunkSha256: [digest, digest], wholeFileSha256: digest,
    };
    // Batch65 flip: owner manifestComplete now incorporates the
    // duplicate warnings (complete:false), so the guard warns
    // with the warnings instead of blocking a false complete.
    const dupResult = strictManifestComplete({ manifest: dup, sizeBytes: 16 });
    expect(dupResult.verdict).toBe('warn');
    expect(dupResult.value?.complete).toBe(false);
    expect(dupResult.value?.warnings.length).toBeGreaterThan(0);
    expect(strictManifestComplete({ manifest: dup }).verdict).toBe('block');
    const clean = {
      chunkSize: 8, totalChunks: 2,
      chunkSha256: [digest, 'b'.repeat(64)],
      wholeFileSha256: 'c'.repeat(64),
    };
    expect(strictManifestComplete({ manifest: clean, sizeBytes: 16 }).value?.complete)
      .toBe(true);
    expect(strictChunksNeedingResend({ manifest: null }).verdict).toBe('block');
    expect(strictEmptyChecksumManifest({ sizeBytes: NaN, chunkSize: 8 }).verdict)
      .toBe('block');
    expect(strictEmptyChecksumManifest({ sizeBytes: 16, chunkSize: 8 }).value?.manifest.totalChunks)
      .toBe(2);
    expect(strictVerifyChecksumHex({
      actualHex: digest, expectedHex: digest,
    }).value?.match).toBe(true);
    expect(strictVerifyChecksumHex({
      actualHex: 'nope', expectedHex: digest,
    }).verdict).toBe('block');
  });
  it('owner fixes ranked + 4 option specs advisory only', () => {
    expect(BATCH64_OWNER_FIXES).toHaveLength(7);
    expect(BATCH64_OWNER_FIXES[0]).toContain('reviewFixRound2');
    expect(BATCH64_HUNT_QUALITY_SPECS).toHaveLength(4);
    for (const s of BATCH64_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect(s.id).toContain('-reveal');
    }
  });
});
