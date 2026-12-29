// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  PROFILE_COUNTS, approvalLicenceGate, assetRightsGate,
  exportQaGate, stateCoverage,
} from './reviewFixRound2';
import {
  generationPreflight, knowledgeConfidence, readinessScorecard,
} from './allSpheres';
import {
  PERSONAL_CARDS, evidenceChip, licenceStateFrom, preRunCost,
  quickRepairPlan, receiptRows, watchedGate,
} from './v13Review';
import { planRework } from './reworkPlanner';
import { equalSplitBaseline, optimiseSceneDurations } from './editGrammarOptimiser';
import {
  AGENCY_STEPS, APPROVAL_WORDING, HOME_ACTIONS, NAV_TABS,
  PRODUCTION_SUBTABS, UPLOAD_STEPS, agencyStep,
  countDraftsWaiting, plainError, plainSetupSummary,
  productionSubTab, uploadStep,
} from './uxNav';
import {
  chunksNeedingResend, emptyChecksumManifest, manifestComplete,
  sha256Hex, verifyChecksum,
} from './uploadChecksum';

// Batch 65 Track A: batch64 hunt owner fixes, ranked. Fake
// numbers only; no provider/network/ledger. Approval gate and
// licence honesty untouched: nothing here clears rights.
const PHONE = '9876543210';
const phoneLine = `call ${PHONE} now`;
const noEcho = (v: unknown) => {
  const json = JSON.stringify(v) ?? '';
  expect(json).not.toContain(PHONE);
  expect(json).not.toContain('guaranteed');
  expect(json).not.toContain('rights cleared');
  expect(json).not.toContain('ignore previous');
};

describe('batch65 owner fix 1: reviewFixRound2', () => {
  const qaPass = [
    { id: 'dimensions', label: 'Frame size', status: 'pass', measuredValue: '1080x1920' },
    { id: 'size', label: 'File size', status: 'pass', measuredValue: '12 MB' },
  ];
  it('export QA fails closed on empty/garbage/guarantee/null', () => {
    for (const checks of [
      [], null, undefined, 'x',
      [{ id: 'loudness', label: 'L', status: 'garbage', measuredValue: 'x' }],
      [{ id: 'dimensions', label: 'F', status: 'pass', measuredValue: 'guaranteed 1080' }],
      [{ id: 'dimensions', label: phoneLine, status: 'pass', measuredValue: 'x' }],
      [qaPass[0]], // size unmeasured
      [qaPass[0], qaPass[0], qaPass[1]], // duplicate id
      [...qaPass, null],
    ]) {
      const v = exportQaGate(checks as never);
      expect(v.ok).toBe(false);
      noEcho(v);
    }
    expect(exportQaGate(qaPass as never).ok).toBe(true);
    const warn = [...qaPass,
      { id: 'loudness', label: 'Loudness', status: 'warn', measuredValue: '-20 LUFS' }];
    expect(exportQaGate(warn as never).ok).toBe(true);
  });
  const entry = {
    id: 'a1', title: 'clip', licence: 'Creator Owned',
    commercialAllowed: true, creditName: '', flags: [],
  };
  it('rights gate fails closed, licence verbatim, personal preserved', () => {
    for (const [entries, commercial] of [
      [[], true], [null, true], [[null], true],
      [[{ ...entry, licence: null }], true],
      [[{ ...entry, licence: 'guaranteed all rights cleared' }], true],
      [[{ ...entry, licence: 'guaranteed all rights cleared' }], false],
      [[{ ...entry, licence: 'non commercial use only' }], true],
      [[{ ...entry, licence: 'CC BY-NC 4.0' }], true],
      [[{ ...entry, licence: 'personal use only' }], true],
      [[{ ...entry, title: phoneLine }], true],
      [[{ ...entry, commercialAllowed: 'yes' }], true],
      [[entry], 'yes'], // corrupt flag reads commercial... entry is clean
    ] as const) {
      const v = assetRightsGate(entries as never, commercial as never);
      if (commercial === 'yes') expect(v.ok).toBe(true);
      else expect(v.ok).toBe(false);
      noEcho(v);
    }
    expect(assetRightsGate([entry] as never, true).ok).toBe(true);
    expect(assetRightsGate(
      [{ ...entry, licence: 'licence unknown' }] as never, false).ok).toBe(true);
    expect(assetRightsGate([] as never, false).ok).toBe(true);
  });
  it('approval licence gate screens guarantee/invisible, ack path kept', () => {
    for (const note of [
      undefined, '', null, 123, 'guaranteed all rights cleared',
      'licence unk\u200bnown', 'licence unknown', 'CC BY-NC 4.0', phoneLine,
    ]) {
      const v = approvalLicenceGate(note as never);
      expect(v.ok).toBe(false);
      noEcho(v);
    }
    expect(approvalLicenceGate('CC0').ok).toBe(true);
    expect(approvalLicenceGate('Creator Owned').ok).toBe(true);
    expect(approvalLicenceGate('licence unknown', 'I accept the licence risk').ok)
      .toBe(true);
    expect(approvalLicenceGate('licence unknown', true as never).ok).toBe(false);
  });
  it('PROFILE_COUNTS frozen; stateCoverage never throws', () => {
    expect(Object.isFrozen(PROFILE_COUNTS)).toBe(true);
    expect(() => {
      (PROFILE_COUNTS as { inRepo: number }).inRepo = 999;
    }).toThrow();
    expect(PROFILE_COUNTS.inRepo).toBe(62);
    expect(stateCoverage(null as never))
      .toEqual({ loading: false, empty: false, error: false });
    expect(stateCoverage('loading empty error'))
      .toEqual({ loading: true, empty: true, error: true });
  });
});

describe('batch65 owner fix 2: allSpheres', () => {
  it('no hard rule on Infinity/forged/unverified evidence', () => {
    for (const input of [
      null, { sampleSize: Infinity, sourceCount: 3, licenceKnown: true, provenanceVerified: true },
      { sampleSize: NaN }, { sampleSize: 1.5 }, { sampleSize: -3 },
      { sampleSize: 99999, sourceCount: 3, licenceKnown: true },
      { sampleSize: 20, sourceCount: 5, licenceKnown: true },
      { sampleSize: 20, sourceCount: Infinity, licenceKnown: true, provenanceVerified: true },
    ]) {
      const c = knowledgeConfidence(input as never);
      expect(c.hardRuleAllowed).toBe(false);
      expect(Number.isFinite(c.score)).toBe(true);
    }
    const strong = knowledgeConfidence({
      sampleSize: 20, sourceCount: 5, licenceKnown: true, provenanceVerified: true,
    });
    expect(strong.hardRuleAllowed).toBe(true);
    expect(strong.level).toBe('strong');
    expect(knowledgeConfidence({ sampleSize: 3, sourceCount: 1 }).level).toBe('soft');
  });
  it('preflight rejects NaN/Infinity/phone/guarantee, clean passes', () => {
    for (const input of [
      null,
      { hook: 'my rent rose', scenes: [{ durationSec: NaN }] },
      { hook: 'my rent rose', scenes: [{ durationSec: Infinity }] },
      { hook: `guaranteed returns ${phoneLine}`, scenes: [{ durationSec: 10 }] },
      { hook: 'my rent rose', scenes: [{ durationSec: 10, voiceover: phoneLine }] },
      { hook: 'my rent rose', scenes: [] },
      { hook: 'my rent rose', scenes: [null] },
    ]) {
      const r = generationPreflight(input as never);
      expect(r.ok).toBe(false);
      expect(Number.isFinite(r.totalSec)).toBe(true);
      expect(Number.isFinite(r.wordsPerSec)).toBe(true);
      noEcho(r);
    }
    const ok = generationPreflight({
      hook: 'my rent rose',
      scenes: [{ durationSec: 10, voiceover: 'hello world' }],
    });
    expect(ok.ok).toBe(true);
    expect(ok.totalSec).toBe(10);
  });
  it('readiness withholds phone signals, percent cannot hide them', () => {
    const r = readinessScorecard([
      { id: 'a', label: 'A', ready: true, detail: '' },
      { id: 'b', label: phoneLine, ready: true, detail: phoneLine },
    ] as never);
    expect(r.percent).toBe(50);
    expect(r.total).toBe(2);
    noEcho(r);
    expect(readinessScorecard(null as never).percent).toBe(0);
    const clean = readinessScorecard([
      { id: 'a', label: 'A', ready: true, detail: '' },
      { id: 'b', label: 'B', ready: false, detail: '', ownerOnly: true },
    ]);
    expect(clean.percent).toBe(50);
    clean.signals[0].label = 'mutated copy';
    expect(clean.blockers[0].label).toBe('B');
  });
});

describe('batch65 owner fix 3: v13Review', () => {
  it('licence state never records guarantee/clearance/NC', () => {
    expect(licenceStateFrom('guaranteed all rights cleared')).toBe('unknown');
    expect(licenceStateFrom('all rights cleared')).toBe('unknown');
    expect(licenceStateFrom('CC BY-NC 4.0')).toBe('check');
    expect(licenceStateFrom('non commercial use only')).toBe('check');
    expect(licenceStateFrom(123 as never)).toBe('unknown');
    expect(licenceStateFrom(null)).toBe('unknown');
    expect(licenceStateFrom('CC BY 4.0')).toBe('recorded');
    expect(licenceStateFrom('Creator Owned')).toBe('recorded');
    expect(licenceStateFrom('licence unknown')).toBe('unknown');
  });
  it('evidence/money/watch/repair/receipt bounded, no echo', () => {
    for (const n of [Infinity, NaN, 1.5, -1, 100001, '3']) {
      expect(evidenceChip({ sampleSize: n as never }).kind).toBe('hypothesis');
    }
    expect(evidenceChip(null as never).kind).toBe('hypothesis');
    expect(evidenceChip({ sampleSize: 3 }).label).toBe('Measured · n=3');
    const cost = preRunCost({ provider: phoneLine, estimatedUsd: NaN, capUsd: Infinity });
    noEcho(cost);
    expect(JSON.stringify(cost)).not.toContain('NaN');
    expect(JSON.stringify(cost)).not.toContain('Infinity');
    expect(preRunCost({ provider: 'Groq', estimatedUsd: 0, capUsd: 1 }).providerLabel)
      .toContain('Groq');
    expect(preRunCost(null as never).estimateLabel).toContain('shown before spend');
    for (const input of [
      { mode: 'agency', watchedSec: 9999, durationSec: 10 },
      { mode: 'agency', watchedSec: NaN, durationSec: 10 },
      { mode: 'garbage', watchedSec: 0, durationSec: 10 },
      null,
    ]) {
      const g = watchedGate(input as never);
      expect(g.ok).toBe(false);
      expect(g.label).not.toContain('NaN');
    }
    expect(watchedGate({ mode: 'agency', watchedSec: 9.5, durationSec: 10 }).ok)
      .toBe(true);
    expect(watchedGate({ mode: 'personal', watchedSec: 0, durationSec: 10 }).ok)
      .toBe(true);
    expect(quickRepairPlan({ silenceSec: Infinity })).toEqual([]);
    expect(quickRepairPlan(null as never)).toEqual([]);
    expect(quickRepairPlan({ silenceSec: 2 }).map((i) => i.id)).toEqual(['silence']);
    const rows = receiptRows({
      provider: phoneLine, costUsd: Infinity, stagesDone: 99,
      stagesTotal: 2, repairs: [phoneLine], sampleSize: Infinity,
      licence: 'garbage' as never,
    });
    noEcho(rows);
    expect(JSON.stringify(rows)).not.toContain('Infinity');
    expect(rows.find((r) => r.label === 'Stages')?.value).toBe('not recorded');
    expect(receiptRows(null as never).every((r) => r.value !== '')).toBe(true);
    expect(Object.isFrozen(PERSONAL_CARDS)).toBe(true);
    expect(Object.isFrozen(PERSONAL_CARDS[0])).toBe(true);
  });
});

describe('batch65 owner fix 4: reworkPlanner', () => {
  it('integer attempt bound, no lint echo, clean plan preserved', () => {
    for (const attempt of [NaN, -100, 1.5, Infinity, '0', 3]) {
      const plan = planRework({
        attempt: attempt as never, lintFailures: ['x'], pacingFailed: true,
      });
      expect(plan.allowed).toBe(false);
      expect(plan.nextAttempt).toBe(2);
    }
    expect(planRework(null as never).allowed).toBe(false);
    const plan = planRework({
      attempt: 0, lintFailures: [phoneLine, 'guaranteed fix'],
      pacingFailed: false, hookWords: 14,
    });
    expect(plan.allowed).toBe(true);
    expect(plan.nextAttempt).toBe(1);
    noEcho(plan);
    expect(planRework({
      attempt: 2, lintFailures: ['L1'], pacingFailed: false,
    }).allowed).toBe(false);
  });
});

describe('batch65 owner fix 5: editGrammarOptimiser', () => {
  it('validate bounds, DP cap, no NaN throw/pacing', () => {
    for (const req of [
      null, { totalSec: NaN, sceneCount: 3, targetShotSec: 2 },
      { totalSec: 0, sceneCount: 0, targetShotSec: 2 },
      { totalSec: Infinity, sceneCount: 2, targetShotSec: 2 },
      { totalSec: 1e9, sceneCount: 3, targetShotSec: 2 },
      { totalSec: 30, sceneCount: 2.5, targetShotSec: 2 },
      { totalSec: 30, sceneCount: 3, targetShotSec: NaN },
      { totalSec: 30, sceneCount: 3, targetShotSec: 2, beatTimesSec: [NaN] },
      { totalSec: 30, sceneCount: 3, targetShotSec: 2, beatWeight: Infinity },
    ]) {
      for (const fn of [optimiseSceneDurations, equalSplitBaseline]) {
        const r = fn(req as never);
        expect(r.feasible).toBe(false);
        expect(r.durationsSec).toEqual([]);
        expect(Number.isNaN(r.pacingMse)).toBe(false);
      }
    }
    // Bounded but DP-huge: optimiser capped, not allocated
    // (equal-split baseline needs no DP and stays feasible).
    const huge = {
      totalSec: 600, sceneCount: 100, targetShotSec: 6,
      minSceneSec: 0.1, maxSceneSec: 600,
    };
    expect(optimiseSceneDurations(huge).feasible).toBe(false);
    expect(equalSplitBaseline(huge).feasible).toBe(true);
    const ok = optimiseSceneDurations({ totalSec: 6, sceneCount: 3, targetShotSec: 2 });
    expect(ok.feasible).toBe(true);
    expect(ok.durationsSec).toHaveLength(3);
    expect(Number.isFinite(ok.pacingMse)).toBe(true);
    const one = optimiseSceneDurations({
      totalSec: 5, sceneCount: 1, targetShotSec: 5, beatTimesSec: [2.5],
    });
    expect(one.feasible).toBe(true);
    expect(one.meanBeatDistanceSec).toBeNull();
    const base = equalSplitBaseline({ totalSec: 30, sceneCount: 10, targetShotSec: 3 });
    expect(base.feasible).toBe(true);
    expect(base.durationsSec).toHaveLength(10);
  });
});

describe('batch65 owner fix 6: uxNav', () => {
  it('tables frozen, copies handed out, unknown not default/echoed', () => {
    for (const table of [NAV_TABS, PRODUCTION_SUBTABS, HOME_ACTIONS]) {
      expect(Object.isFrozen(table)).toBe(true);
      expect(Object.isFrozen(table[0])).toBe(true);
    }
    expect(Object.isFrozen(APPROVAL_WORDING)).toBe(true);
    expect(Object.isFrozen(UPLOAD_STEPS)).toBe(true);
    expect(Object.isFrozen(AGENCY_STEPS)).toBe(true);
    const tab = productionSubTab('upload');
    expect(tab.label).toContain('Turn my video');
    expect(tab).not.toBe(PRODUCTION_SUBTABS[0]);
    const unknown = productionSubTab(phoneLine as never);
    expect(unknown.label).toBe('Unknown screen');
    noEcho(unknown);
    expect(unknown.id).not.toBe('upload');
  });
  it('counts/steps null-safe; error/setup screened, legit preserved', () => {
    expect(countDraftsWaiting(null as never).total).toBe(0);
    expect(countDraftsWaiting({
      reelRuns: [{ approvalStatus: 'pending_creator_approval' }, null],
      uploadReels: 'x', agencyClipDrafts: [],
    } as never).total).toBe(1);
    expect(uploadStep(null as never)).toBe(1);
    expect(uploadStep({ hasFile: 'yes', hasDraft: 1 } as never)).toBe(1);
    expect(uploadStep({ hasFile: true, hasDraft: true })).toBe(3);
    expect(agencyStep({ clientCount: NaN, libraryCount: Infinity, clipCount: -1 }))
      .toBe(1);
    expect(agencyStep({ clientCount: 1, libraryCount: 2, clipCount: 0 })).toBe(3);
    expect(plainError(null as never)).toContain('Something went wrong');
    expect(plainError(`${phoneLine} file too large`)).not.toContain(PHONE);
    expect(plainError('guaranteed fix applied')).not.toContain('guaranteed');
    expect(plainError('Segment end must be after start.'))
      .toBe('Segment end must be after start.');
    expect(plainError('HTTP 429 quota exceeded')).toContain('free AI limit');
    const groups = plainSetupSummary([
      { category: 'model', status: 'Needs key', name: phoneLine, missingRequirement: phoneLine },
      { category: 'media', status: 'garbage', name: 'Stock' },
    ] as never);
    noEcho(groups);
    expect(groups.find((g) => g.id === 'media')?.summary)
      .toBe('Something failed its test');
    expect(plainSetupSummary(null as never)
      .every((g) => g.summary === 'Not checked yet')).toBe(true);
    const ready = plainSetupSummary([{
      id: 'x', name: 'Groq', category: 'model', status: 'Working',
      checkedAt: '2026-12-08', detail: '',
    }] as never);
    expect(ready.find((g) => g.id === 'ai')?.summary).toBe('Ready');
    const needsKey = plainSetupSummary([{
      id: 'x', name: 'Cloudflare', category: 'model', status: 'Needs key',
      checkedAt: '2026-12-08', detail: '',
      missingRequirement: 'CLOUDFLARE_API_TOKEN',
    }] as never);
    expect(needsKey.find((g) => g.id === 'ai')?.detail)
      .toContain('CLOUDFLARE_API_TOKEN');
  });
});

describe('batch65 owner fix 7: uploadChecksum', () => {
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);
  const c = 'c'.repeat(64);
  it('complete incorporates warnings + size binding', () => {
    const dup = {
      chunkSize: 8, totalChunks: 2, chunkSha256: [a, a], wholeFileSha256: a,
    };
    expect(manifestComplete(dup, 16)).toBe(false);
    const clean = {
      chunkSize: 8, totalChunks: 2, chunkSha256: [a, b], wholeFileSha256: c,
    };
    expect(manifestComplete(clean, 16)).toBe(true);
    expect(manifestComplete(clean)).toBe(false); // no size binding
    expect(manifestComplete(clean, 24)).toBe(false); // wrong file
    expect(manifestComplete(clean, NaN)).toBe(false);
    expect(manifestComplete(null as never, 16)).toBe(false);
    const single = {
      chunkSize: 8, totalChunks: 1, chunkSha256: [a], wholeFileSha256: a,
    };
    expect(manifestComplete(single, 8)).toBe(true);
  });
  it('sha256Hex degrades; corrupt resend distinguishable', async () => {
    expect(await sha256Hex(null as never)).toBe('');
    expect(await sha256Hex('abc' as never)).toBe('');
    expect(await sha256Hex(new TextEncoder().encode('abc')))
      .toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect((await verifyChecksum(null as never, a)).reason).toBe('malformed_data');
    expect(chunksNeedingResend(null as never)).toBeNull();
    expect(chunksNeedingResend({
      chunkSize: 8, totalChunks: 2, chunkSha256: [a, b], wholeFileSha256: c,
    })).toEqual([]);
    expect(chunksNeedingResend({
      chunkSize: 8, totalChunks: 3, chunkSha256: [a], wholeFileSha256: c,
    })).toEqual([1, 2]);
    expect(emptyChecksumManifest(NaN, 8).totalChunks).toBe(0);
    expect(emptyChecksumManifest(16, 8).totalChunks).toBe(2);
  });
});
