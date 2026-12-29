// Batch 41 part C — pinned owner defects + strict guards + quality.
// In-memory/temp-dir only; no real ledger/store/data file touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildAssetRegistry, toRegistryEntry } from '../src/lib/assetRegistry';
import {
  decideUploadReel, evaluateUploadCopy, missingUploadChunks,
  validateUploadMedia,
} from '../src/lib/uploadReel';
import { MakeReelJobStore, serializeMakeReelJob } from './makeReelJobs';
import { applyGuidedTakeToRun } from './guidedTake';
import { getStaticIntegrationChecks } from './setupChecks';
import {
  capTimeoutMs, createSourcingBudget, hostClassForUrl,
  isDownloadTimeoutError, raceWithBudget,
} from './sourcingDeadline';
import { capableProviders, PROVIDER_CAPABILITIES } from './providerCapabilities';
import {
  BATCH41_HUNT_QUALITY_SPECS, BATCH41_OWNER_FIXES,
  planLedgerPageTurnProof, planMenuBoardPointAndRead,
  planQueueTokenNumberCall, planRepairBenchBeforeAfterHands,
  strictAssetRegistry, strictCapTimeoutMs, strictCapableProviders,
  strictCreateSourcingBudget, strictDecideUploadReel,
  strictEvaluateUploadCopy, strictGuidedTakePreflight,
  strictGuidedTakeStaleness, strictHostClassForUrl,
  strictIsDownloadTimeoutError, strictJobStartParams,
  strictMissingUploadChunks, strictPersistedJobRecord,
  strictPlanUploadScenes, strictSerializeMakeReelJob,
  strictSetupIntegrationChecks, strictValidateUploadMedia,
} from './batch41HuntOptions';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const wavBytes = () => {
  const b = Buffer.alloc(64);
  b.write('RIFF', 0); b.write('WAVE', 8);
  return b;
};
const goodTake = (over: Record<string, unknown> = {}) => ({
  workspace: { id: 'creator1' },
  run: {
    id: 'run1', approvalStatus: 'pending_creator_approval',
    scenes: [{ sceneNumber: 1, durationSec: 3, voiceoverLine: 'hello world this is a line' }],
  },
  audioBytes: wavBytes(), mimeType: 'audio/wav', filename: 'take.wav',
  ...over,
});

describe('batch41 guidedTake', () => {
  test('fixed (batch42): traversal refused before write; posted lock case-insensitive; mime/ext/magic exact', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b41gt-'));
    try {
      const ws = { id: 'c1', materials: [], reelRuns: [] } as never;
      const scene = [{ sceneNumber: 1, durationSec: 3, voiceoverLine: 'hello world this is a line' }];
      const traversal = applyGuidedTakeToRun({
        workspace: ws,
        run: { id: '../escape-run', title: 'T', approvalStatus: 'Posted_Manually', scenes: scene },
        audioBytes: Buffer.from('garbage garbage garbage'),
        mimeType: 'video/mp4', filename: 'take.wav',
        creatorDataDir: path.join(dir, 'creator'),
      } as never);
      expect(traversal.ok).toBe(false);
      if (!traversal.ok) expect(traversal.code).toBe('TAKE_ID_UNSAFE');
      // Nothing written: no escape dir, no creator dir at all.
      expect(fs.existsSync(path.join(dir, 'creator'))).toBe(false);
      const base = {
        workspace: ws, audioBytes: wavBytes(),
        mimeType: 'audio/wav', filename: 'take.wav',
        creatorDataDir: path.join(dir, 'creator'),
      };
      const posted = applyGuidedTakeToRun({
        ...base,
        run: { id: 'run1', title: 'T', approvalStatus: ' Posted_Manually ', scenes: scene },
      } as never);
      expect(posted.ok).toBe(false);
      if (!posted.ok) expect(posted.code).toBe('RUN_POSTED');
      const mismatch = applyGuidedTakeToRun({
        ...base, mimeType: 'video/mp4',
        run: { id: 'run1', title: 'T', approvalStatus: 'pending_creator_approval', scenes: scene },
      } as never);
      expect(mismatch.ok).toBe(false);
      if (!mismatch.ok) expect(mismatch.code).toBe('TAKE_FORMAT');
      const exe = applyGuidedTakeToRun({
        ...base, filename: 'take.exe',
        run: { id: 'run1', title: 'T', approvalStatus: 'pending_creator_approval', scenes: scene },
      } as never);
      expect(exe.ok).toBe(false);
      if (!exe.ok) expect(exe.code).toBe('TAKE_FORMAT');
      const garbage = applyGuidedTakeToRun({
        ...base, audioBytes: Buffer.from('garbage garbage garbage'),
        run: { id: 'run1', title: 'T', approvalStatus: 'pending_creator_approval', scenes: scene },
      } as never);
      expect(garbage.ok).toBe(false);
      if (!garbage.ok) expect(garbage.code).toBe('TAKE_FORMAT');
      expect(fs.existsSync(path.join(dir, 'creator'))).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('guard: preflight blocks traversal/posted-variant/mismatch/garbage, passes clean wav', () => {
    expect(strictGuidedTakePreflight(goodTake()).verdict).toBe('pass');
    expect(strictGuidedTakePreflight(goodTake({
      run: { ...(goodTake().run), id: '../escape-run' },
    })).verdict).toBe('block');
    expect(strictGuidedTakePreflight(goodTake({
      run: { ...(goodTake().run), approvalStatus: ' Posted_Manually ' },
    })).verdict).toBe('block');
    expect(strictGuidedTakePreflight(goodTake({
      mimeType: 'video/mp4',
    })).verdict).toBe('block');
    expect(strictGuidedTakePreflight(goodTake({
      filename: 'take.exe',
    })).verdict).toBe('block');
    expect(strictGuidedTakePreflight(goodTake({
      audioBytes: Buffer.from('garbage garbage garbage'),
    })).verdict).toBe('block');
    expect(strictGuidedTakePreflight(null).verdict).toBe('block');
    expect(strictGuidedTakeStaleness({
      scenes: [null], guidedTake: { status: 'current', scriptHash: 'x' },
    }).verdict).toBe('block');
    expect(strictGuidedTakeStaleness({ scenes: [] }).verdict).toBe('warn');
  });
});

describe('batch41 makeReelJobs', () => {
  test('fixed (batch42): NaN/Infinity/fractional cap+watchdog rejected; idempotency hashed + kind-bound', async () => {
    const exec = async () => ({ statusCode: 200, body: {} });
    expect(() => new MakeReelJobStore(
      { dir: null, maxConcurrentPerCreator: Number.NaN })).toThrow();
    expect(() => new MakeReelJobStore(
      { dir: null, maxJobMs: Infinity })).toThrow();
    const store = new MakeReelJobStore({ dir: null });
    expect(() => store.start('c', exec,
      { maxConcurrentPerCreator: 1.5 })).toThrow();
    expect(() => store.start('c', exec, { maxJobMs: 0 })).toThrow();
    expect(() => store.start('c', exec,
      { maxJobMs: Number.NaN })).toThrow();
    const s2 = new MakeReelJobStore({ dir: null });
    const key = 'x'.repeat(128);
    const j1 = s2.start('c', exec, { idempotencyKey: `${key}-A` });
    await new Promise((r) => setTimeout(r, 10));
    // Distinct long keys no longer truncate into a collision, and a
    // rework reusing a generation key is a different job.
    const j2 = s2.start('c', exec,
      { idempotencyKey: `${key}-B-DIFFERENT`, kind: 'rework' });
    expect(j2.id).not.toBe(j1.id);
    expect(j2.kind).toBe('rework');
    await new Promise((r) => setTimeout(r, 10));
    const j3 = s2.start('c', exec, { idempotencyKey: `${key}-A` });
    expect(j3.id).toBe(j1.id);
    const j4 = s2.start('c', exec,
      { idempotencyKey: `${key}-A`, kind: 'rework' });
    expect(j4.id).not.toBe(j1.id);
  });
  test('fixed (batch42): forged persisted records never load; serialize degrades, never throws', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b41jobs-'));
    try {
      const base = {
        creatorId: 'c1', createdAt: NOW, finishedAt: NOW,
        progress: { stage: 'Done', progress: 999, updatedAt: NOW },
        providerAttempts: 'x', events: [], kind: 'garbage',
        result: { statusCode: 200, body: {} }, persistedVersion: 1,
      };
      fs.writeFileSync(path.join(dir, 'job-a.json'), JSON.stringify({
        ...base, id: '../../evil', status: 'approved_published',
        createdAt: NOW + 1e13, finishedAt: NOW + 1e13,
      }));
      fs.writeFileSync(path.join(dir, 'job-noprog.json'), JSON.stringify({
        id: 'job-noprog', creatorId: 'c1', status: 'running',
        createdAt: NOW, persistedVersion: 1,
      }));
      const store = new MakeReelJobStore({ dir, now: () => NOW });
      expect(store.get('c1', '../../evil')).toBeNull();
      expect(store.get('c1', 'job-noprog')).toBeNull();
      expect(() => serializeMakeReelJob(
        { id: 'job-noprog', creatorId: 'c1', status: 'error' } as never))
        .not.toThrow();
      expect(serializeMakeReelJob(null as never).status).toBe('error');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  test('guard: start params + persisted record + serialize fail closed', () => {
    expect(strictJobStartParams({ creatorId: 'c1' }).verdict).toBe('pass');
    expect(strictJobStartParams({
      creatorId: 'c1', maxConcurrentPerCreator: Number.NaN,
    }).verdict).toBe('block');
    expect(strictJobStartParams({
      creatorId: 'c1', maxConcurrentPerCreator: Infinity,
    }).verdict).toBe('block');
    expect(strictJobStartParams({ creatorId: '', }).verdict).toBe('block');
    expect(strictJobStartParams({
      creatorId: 'c1', maxJobMs: 0,
    }).verdict).toBe('block');
    expect(strictJobStartParams({
      creatorId: 'c1', idempotencyKey: 'x'.repeat(129),
    }).verdict).toBe('block');
    const good = {
      id: 'job-1-a', creatorId: 'c1', status: 'done', kind: 'generation',
      createdAt: NOW - 1000, finishedAt: NOW,
      progress: { stage: 'Done', progress: 100, updatedAt: NOW },
      providerAttempts: [], events: [],
      result: { statusCode: 200, body: {} },
    };
    expect(strictPersistedJobRecord(good, NOW).verdict).toBe('pass');
    expect(strictPersistedJobRecord(
      { ...good, id: '../../evil', status: 'approved_published' }, NOW,
    ).verdict).toBe('block');
    expect(strictSerializeMakeReelJob(good, NOW).verdict).toBe('pass');
    expect(strictSerializeMakeReelJob({
      ...good,
      progress: { ...good.progress, costUsd: -5, costCapUsd: Infinity },
    }, NOW).verdict).toBe('block');
    expect(strictSerializeMakeReelJob(
      { id: 'job-noprog', creatorId: 'c1', status: 'error' }, NOW,
    ).verdict).toBe('block');
  });
});

describe('batch41 assetRegistry', () => {
  test('fixed (batch42): restrictive prose caps, bidi/creds refused, non-string degrades, case-dup ambiguous, empty unmeasured', () => {
    expect(toRegistryEntry({ id: 'a', licence: 'CC0, do not sell this' })
      .commercialAllowed).toBe(false);
    const mr = toRegistryEntry({ id: 'a', licence: 'CC0 with model release unknown' });
    expect(mr.commercialAllowed).toBe(false);
    expect(mr.flags).toContain('licence_unknown');
    const bidi = toRegistryEntry({
      id: 'a', licence: 'CC BY', creatorCredit: '\u202eFake',
      sourcePageUrl: 'https://user:pass@example.com/x',
    });
    expect(bidi.commercialAllowed).toBe(false);
    expect(bidi.sourceUrl).toBeUndefined();
    expect(() => toRegistryEntry({ id: 'a', licence: 123 } as never))
      .not.toThrow();
    expect(toRegistryEntry({ id: 'a', licence: 123 } as never)
      .commercialAllowed).toBe(false);
    expect(buildAssetRegistry([]).unmeasured).toBe(true);
    const dup = buildAssetRegistry([
      { id: 'A', licence: 'CC0' }, { id: 'a', licence: 'CC BY-NC' },
    ]);
    expect(dup.entries).toHaveLength(2);
    expect(dup.entries.every((e) => !e.commercialAllowed
      && e.flags.includes('asset_identity_conflict'))).toBe(true);
  });
  test('guard: caps restrictive prose, blocks bidi/creds/case-dup/empty', () => {
    const capped = strictAssetRegistry([
      { id: 'a', licence: 'CC0, do not sell this' },
    ]);
    // Owner caps at source now (batch42), so the guard sees an
    // already-capped entry and passes it.
    expect(capped.verdict).toBe('pass');
    expect(capped.value?.entries[0].commercialAllowed).toBe(false);
    expect(strictAssetRegistry([
      { id: 'a', licence: 'CC0', sourcePageUrl: 'https://example.com/x' },
    ]).verdict).toBe('pass');
    expect(strictAssetRegistry([]).verdict).toBe('block');
    expect(strictAssetRegistry([
      { id: 'A', licence: 'CC0' }, { id: 'a', licence: 'CC BY-NC' },
    ]).verdict).toBe('block');
    expect(strictAssetRegistry([
      { id: 'a', licence: 'CC BY', creatorCredit: '\u202eFake' },
    ]).verdict).toBe('block');
    expect(strictAssetRegistry([
      { id: 'a', licence: 'CC0', sourcePageUrl: 'https://user:pass@example.com/x' },
    ]).verdict).toBe('block');
    expect(strictAssetRegistry([
      { id: 'a', licence: 123 },
    ]).verdict).toBe('block');
    expect(strictAssetRegistry([
      { id: 'a', licence: 'CC0', commercialAllowed: 'false' },
    ]).verdict).toBe('block');
  });
});

describe('batch41 uploadReel', () => {
  test('fixed (batch42): garbage action/lint refused, empty copy never passes, exact MIME, integer size, bounded chunks, null-safe', () => {
    expect(decideUploadReel(
      { status: 'pending_approval', lintPassed: true }, 'publish' as never,
    ).ok).toBe(false);
    expect(decideUploadReel(
      { status: 'pending_approval', lintPassed: 'yes' } as never, 'approve',
    ).ok).toBe(false);
    expect(evaluateUploadCopy({
      hook: '', scenes: [],
      postCaption: { lintPassed: true, lintIssues: [] },
    } as never).lintPassed).toBe(false);
    expect(validateUploadMedia({
      filename: 'a.png', mimeType: 'image/svg+xml', sizeBytes: 100,
    }).ok).toBe(false);
    expect(validateUploadMedia({
      filename: 'a.mp4', mimeType: 'video/mp4', sizeBytes: 0.5,
    }).ok).toBe(false);
    expect(() => missingUploadChunks(100_000, [])).toThrow();
    expect(() => missingUploadChunks(1e9, [])).toThrow();
    expect(validateUploadMedia(null as never).ok).toBe(false);
  });
  test('guard: exact decision/lint, bounded chunks, allowlisted mime', () => {
    expect(strictDecideUploadReel(
      { status: 'pending_approval', lintPassed: true }, 'approve',
    ).verdict).toBe('pass');
    expect(strictDecideUploadReel(
      { status: 'pending_approval', lintPassed: true }, 'publish',
    ).verdict).toBe('block');
    expect(strictDecideUploadReel(
      { status: 'pending_approval', lintPassed: 'yes' }, 'approve',
    ).verdict).toBe('block');
    expect(strictEvaluateUploadCopy({
      hook: '', scenes: [],
      postCaption: { lintPassed: true, lintIssues: [] },
    }).verdict).toBe('block');
    expect(strictValidateUploadMedia({
      filename: 'a.png', mimeType: 'image/svg+xml', sizeBytes: 100,
    }).verdict).toBe('block');
    expect(strictValidateUploadMedia({
      filename: 'a.mp4', mimeType: 'video/mp4', sizeBytes: 100,
    }).verdict).toBe('pass');
    expect(strictValidateUploadMedia({
      filename: '../../a.mp4', mimeType: 'video/mp4', sizeBytes: 100,
    }).verdict).toBe('block');
    expect(strictMissingUploadChunks(1e9, []).verdict).toBe('block');
    expect(strictMissingUploadChunks(3, [0, 2]).value?.missing).toEqual([1]);
    expect(strictPlanUploadScenes({
      isImage: false, durationSec: 24, detectedCutsSec: [Number.NaN, 999],
    }).verdict).toBe('block');
    expect(strictPlanUploadScenes({
      isImage: false, durationSec: 24, detectedCutsSec: [6, 12],
    }).verdict).toBe('pass');
  });
});

describe('batch41 sourcingDeadline', () => {
  test('fixed at owner (batch42): bounded budget, dot-boundary host class, scaled minAttempt honoured', async () => {
    const nan = createSourcingBudget({ budgetMs: Number.NaN, now: () => 1000 });
    expect(nan.exhausted()).toBe(true);
    expect(nan.capTimeoutMs(5000)).toBe(0);
    expect(capTimeoutMs(undefined, Infinity)).toBe(0);
    expect(hostClassForUrl('https://evilgooglevideo.com/x'))
      .toBe('evilgooglevideo.com');
    expect(hostClassForUrl('https://example.com/x', 'notyoutube'))
      .toBe('example.com');
    expect(hostClassForUrl('https://a.b.co.uk/x')).toBe('b.co.uk');
    expect(hostClassForUrl('https://127.0.0.1/x')).toBe('127.0.0.1');
    expect(isDownloadTimeoutError({ name: 'TimeoutError' })).toBe(false);
    await expect(raceWithBudget(
      Promise.resolve(42),
      createSourcingBudget({ budgetMs: 500, minAttemptMs: 1 }), 'x',
    )).resolves.toBe(42);
  });
  test('guard: bounded budget/cap, exact host class, real-Error timeouts', () => {
    expect(strictCreateSourcingBudget({ budgetMs: 60_000 }).verdict).toBe('pass');
    expect(strictCreateSourcingBudget({ budgetMs: Number.NaN }).verdict).toBe('block');
    expect(strictCreateSourcingBudget({ budgetMs: Infinity }).verdict).toBe('block');
    expect(strictCreateSourcingBudget({
      budgetMs: 60_000, minAttemptMs: -5,
    }).verdict).toBe('block');
    expect(strictCapTimeoutMs(undefined, Infinity).verdict).toBe('block');
    expect(strictCapTimeoutMs(undefined, 5000).value?.timeoutMs).toBe(5000);
    expect(strictHostClassForUrl('https://evilgooglevideo.com/x')
      .value?.hostClass).toBe('evilgooglevideo.com');
    expect(strictHostClassForUrl('https://a.b.co.uk/x')
      .value?.hostClass).toBe('b.co.uk');
    expect(strictHostClassForUrl('https://127.0.0.1/x')
      .value?.hostClass).toBe('127.0.0.1');
    expect(strictHostClassForUrl('https://example.com/x', 'notyoutube')
      .value?.hostClass).toBe('example.com');
    expect(strictIsDownloadTimeoutError({ name: 'TimeoutError' })
      .value?.isTimeout).toBe(false);
    const err = new Error('timed out'); err.name = 'TimeoutError';
    expect(strictIsDownloadTimeoutError(err).value?.isTimeout).toBe(true);
  });
});

describe('batch41 setupChecks', () => {
  test('fixed at owner (batch42): placeholder env never Working/Waiting', () => {
    const keys = ['INSTAGRAM_ACCESS_TOKEN', 'YOUTUBE_CLIENT_ID',
      'PEXELS_API_KEY', 'PIXABAY_API_KEY', 'ELEVENLABS_API_KEY',
      'OPENAI_API_KEY'];
    const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    try {
      for (const k of keys) process.env[k] = 'false';
      const checks = getStaticIntegrationChecks();
      expect(checks.find((c) => c.id === 'second-llm-provider')?.status)
        .toBe('Not connected yet');
      expect(checks.find((c) => c.id === 'instagram-api')?.status)
        .toBe('Not connected yet');
      expect(checks.find((c) => c.id === 'elevenlabs-api')?.status)
        .toBe('Not connected yet');
    } finally {
      for (const k of keys) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    }
  });
  test('guard: placeholders capped, presence never Working', () => {
    const checks = [
      { id: 'second-llm-provider', status: 'Working' },
      { id: 'instagram-api', status: 'Waiting' },
      { id: 'pexels-api', status: 'Waiting' },
    ];
    const capped = strictSetupIntegrationChecks(checks, {
      OPENAI_API_KEY: 'false', INSTAGRAM_ACCESS_TOKEN: 'TODO',
      PEXELS_API_KEY: 'real-looking-key-123',
    });
    // Guard still caps forged Working/placeholder rows itself and
    // warns (owner fix is separate; these rows are hand-forged).
    expect(capped.verdict).toBe('warn');
    expect(capped.value?.checks.map((c) => c.status)).toEqual([
      'Not connected yet', 'Not connected yet', 'Waiting',
    ]);
    const present = strictSetupIntegrationChecks(checks, {
      OPENAI_API_KEY: 'real-looking-key-123',
      INSTAGRAM_ACCESS_TOKEN: 'real-looking-token-123',
      PEXELS_API_KEY: 'real-looking-key-123',
    });
    expect(present.value?.checks[0].status).toBe('Waiting');
    expect(strictSetupIntegrationChecks([], {}).verdict).toBe('block');
    expect(strictSetupIntegrationChecks(checks, null).verdict).toBe('block');
  });
});

describe('batch41 providerCapabilities', () => {
  test('fixed at owner (batch42): corrupt need returns none; rows are copies of a frozen table', () => {
    expect(capableProviders('vision' as never)).toEqual([]);
    expect(capableProviders(null as never)).toEqual([]);
    const row = capableProviders({})[0];
    expect(PROVIDER_CAPABILITIES).not.toContain(row);
    expect(Object.isFrozen(PROVIDER_CAPABILITIES)).toBe(true);
    // Batch 97 flip: unconfirmed excluded from capable unless
    // explicitly included (then still flagged confirmed:false).
    expect(capableProviders({ freeOnly: true }).find(
      (p) => p.id === 'cloudflare-workers-ai')).toBeUndefined();
    expect(capableProviders({ freeOnly: true, includeUnconfirmed: true }).find(
      (p) => p.id === 'cloudflare-workers-ai')?.confirmed).toBe(false);
  });
  test('guard: exact need, frozen copies, unconfirmed flagged', () => {
    expect(strictCapableProviders(null).verdict).toBe('block');
    expect(strictCapableProviders('vision').verdict).toBe('block');
    expect(strictCapableProviders({ vision: 'yes' }).verdict).toBe('block');
    const vf = strictCapableProviders({ vision: true, freeOnly: true });
    expect(vf.value?.providers.map((p) => p.id)).toEqual(['gemini-flash-lite']);
    expect(Object.isFrozen(vf.value?.providers[0])).toBe(true);
    // Batch 97 flip: owner now excludes the unconfirmed seat, so
    // the guard passes clean instead of warning on it.
    const free = strictCapableProviders({ freeOnly: true });
    expect(free.verdict).toBe('pass');
    expect(free.value?.providers.find(
      (p) => p.id === 'cloudflare-workers-ai')).toBeUndefined();
    expect(free.value?.providers.every((p) => p.confirmed)).toBe(true);
  });
});

describe('batch41 hunt quality options + owner fixes', () => {
  const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
  test('4 new specs, advisory envelope; fixes ranked guidedTake first', () => {
    expect(BATCH41_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'ledger-page-turn-proof', 'queue-token-number-call',
      'repair-bench-before-after-hands', 'menu-board-point-and-read',
    ]);
    for (const s of BATCH41_HUNT_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
    expect(BATCH41_OWNER_FIXES).toHaveLength(7);
    expect(BATCH41_OWNER_FIXES[0]).toContain('guidedTake');
    expect(BATCH41_OWNER_FIXES[0]).toContain('escape-run');
  });
  test('planners pass on supplied stake, block invented/hook stake', () => {
    expect(planLedgerPageTurnProof({
      buyerDetail: STAKE, ledgerLine: 'rent 5000 rupees paid',
    }).verdict).toBe('pass');
    expect(planQueueTokenNumberCall({
      buyerDetail: STAKE, question: 'guess the rent?',
      tokenCard: 'token for 3000 rupees stall',
    }).verdict).toBe('pass');
    expect(planRepairBenchBeforeAfterHands({
      buyerDetail: STAKE, repairStep: 'tighten the stall hinge by hand',
      resultCaption: 'stall earned 3000 rupees',
    }).verdict).toBe('pass');
    expect(planMenuBoardPointAndRead({
      buyerDetail: STAKE, boardLine: 'stall thali 3000 rupees',
      captionText: 'rent was 5000 rupees',
    }).verdict).toBe('pass');
    expect(planLedgerPageTurnProof({
      buyerDetail: STAKE, ledgerLine: 'rent ९९९९ rupees',
    }).verdict).toBe('block');
    expect(planMenuBoardPointAndRead({
      buyerDetail: STAKE, boardLine: 'thali', captionText: 'earned five thousand rupees',
    }).verdict).toBe('block');
    expect(planQueueTokenNumberCall({
      hook: STAKE, question: 'guess?', tokenCard: 'token',
    }).verdict).toBe('block');
    expect(planRepairBenchBeforeAfterHands(null).verdict).toBe('block');
  });
});
