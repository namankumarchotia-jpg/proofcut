// Batch 36 child F — strict guards + dry quality options; batch 37
// part A flipped the pinned legacy defects to the fixed owner
// behaviour (guards remain defence-in-depth). Local only; nothing
// approves/posts/spends. Quota budgets here are in-memory only
// (stateFile: null) — never the real ledger.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { createQuotaBudget } from './quotaBudget';
import { ProviderHealthRegistry, deadProviderTtlMs } from './providerHealth';
import { rankMemeTemplatesForPoint, memeTemplateToCandidate, detectMemeIntents } from './memeCard';
import { verifyAuditChain, auditEventHash, healthPayload } from './opsHealth';
import { RateLimiter } from './rateLimit';
import { checkApiRequest } from './apiGuard';
import { critiqueBudgetMs, stageBudgetMs } from './jobDeadline';
import { recordPlatformSound, deserializeTrendAttestationStore, emptyTrendAttestationStore } from '../src/lib/trendAttestationStore';
import {
  BATCH36_OWNER_FIXES, BATCH36_QUALITY_SPECS,
  normalizeRequestPath, planHookFigureLedger, planLocalProofOriginality,
  planMuteFirstStoryboard, planOneTakeDeskProof, planVoiceHookRehearsal,
  strictCheckApiRequest, strictCritiqueBudget, strictDeserializeTrendStore,
  strictFilesApiReserve, strictHealthPayload, strictMemeCandidate,
  strictMemeSelection, strictProviderRemember, strictProviderSuccess,
  strictQuotaSpend, strictRateCheck, strictRecordPlatformSound,
  strictStageBudget, strictVerifyAuditChain,
} from './batch36Options';

// Batch76 flip: quota clocks must be near real time, so NOW is dynamic (fixed date ages into forged clock).
const NOW = Date.now();
const MEME = { id: '181913649', name: 'Drake Hotline Bling', url: 'https://i.imgflip.com/30b1gx.jpg', width: 1200, height: 1200 };

describe('batch36 quotaBudget', () => {
  test('fixed (b37): NaN spend denied disclosed, ledger unpoisoned, constructor lane/op denied, NaN clock denied', () => {
    const q = createQuotaBudget({ stateFile: null });
    const nanSpend = q.trySpend('generation', NaN, NOW);
    expect(nanSpend.allowed).toBe(false);
    expect(nanSpend.disclosure).toContain('denied disclosed');
    expect(q.snapshot(NOW).lanes.generation.spentToday).toBe(0);
    expect(q.trySpend('generation', -5, NOW).allowed).toBe(false);
    expect(q.trySpend('generation', 0.5, NOW).allowed).toBe(false);
    expect(q.snapshot(NOW).lanes.generation.spentToday).toBe(0);
    const q2 = createQuotaBudget({ stateFile: null });
    expect(q2.trySpend('constructor' as never, 1, NOW).allowed).toBe(false);
    expect(q2.trySpend('constructor' as never, 1, NOW).disclosure).not.toContain('function');
    expect(q2.reserveFilesApiCall('constructor' as never, NOW).allowed).toBe(false);
    expect(q2.trySpend('generation', 1, NaN).allowed).toBe(false);
    expect(q2.snapshot(NaN).day).toBe('unmeasured');
    expect(q2.snapshot(NaN).totalRemaining).toBe(0);
    expect(q2.reserveAttempt('bogus' as never)(1).allowed).toBe(false);
    expect(q2.remaining('bogus' as never, NOW)).toBe(0);
    // A real spend still counts exactly once after the denials.
    expect(q.trySpend('generation', 1, NOW).allowed).toBe(true);
    expect(q.snapshot(NOW).lanes.generation.spentToday).toBe(1);
  });
  test('guard blocks corrupt lane/n/clock, passes real spend', () => {
    const q = createQuotaBudget({ stateFile: null });
    expect(strictQuotaSpend(q, 'constructor', 1, NOW).verdict).toBe('block');
    expect(strictQuotaSpend(q, 'generation', NaN, NOW).verdict).toBe('block');
    expect(strictQuotaSpend(q, 'generation', -5, NOW).verdict).toBe('block');
    expect(strictQuotaSpend(q, 'generation', 1, NaN).verdict).toBe('block');
    expect(strictQuotaSpend(q, 'generation', 1, NOW).value?.allowed).toBe(true);
    expect(strictFilesApiReserve(q, 'constructor', NOW).verdict).toBe('block');
    expect(strictFilesApiReserve(q, 'upload', NOW).value?.allowed).toBe(true);
  });
});

describe('batch36 providerHealth', () => {
  test('fixed (b37): empty/slash provider rejected, Infinity latency ignored, seat success keeps account 402, ttl proto-safe', () => {
    const ph = new ProviderHealthRegistry(() => 1000);
    expect(ph.remember('', 402)).toBeNull();
    expect(ph.remember('a/b', 402)).toBeNull();
    expect(ph.remember('gemini', 402, '../../etc')).toBeNull();
    ph.recordSuccess('g', Infinity);
    ph.recordSuccess('g', 100);
    expect(ph.seatSnapshot().find((s) => s.provider === 'g')?.avgLatencyMs).toBe(100);
    const ph2 = new ProviderHealthRegistry(() => 1000);
    ph2.remember('gemini', 402);
    ph2.recordSuccess('gemini', 5, 'other-model');
    expect(ph2.isDead('gemini')).toBe(true); // seat success never clears account bench
    ph2.recordSuccess('gemini', 5); // provider-level success clears it
    expect(ph2.snapshot()).toEqual([]);
    expect(deadProviderTtlMs('constructor' as never)).toBeNull();
    const phNaN = new ProviderHealthRegistry(() => NaN);
    expect(phNaN.remember('gemini', 402)).toBeNull(); // no bench-forever
    expect(phNaN.plainSummary()).toEqual([]);
  });
  test('guard blocks corrupt ids/latency and seat-clears-account', () => {
    const ph = new ProviderHealthRegistry(() => 1000);
    expect(strictProviderRemember(ph, '', 402, undefined, NOW).verdict).toBe('block');
    expect(strictProviderRemember(ph, 'a/b', 402, undefined, NOW).verdict).toBe('block');
    expect(strictProviderRemember(ph, 'gemini', 402, '../../etc', NOW).verdict).toBe('block');
    expect(strictProviderRemember(ph, 'gemini', 402, undefined, NaN).verdict).toBe('block');
    expect(strictProviderRemember(ph, 'gemini', 402, undefined, NOW).verdict).toBe('pass');
    expect(strictProviderSuccess(ph, 'gemini', Infinity).verdict).toBe('block');
    expect(strictProviderSuccess(ph, 'gemini', 5, 'other-model').verdict).toBe('block');
    expect(strictProviderSuccess(ph, 'gemini', 5).verdict).toBe('pass');
  });
});

describe('batch36 memeCard', () => {
  test('fixed (b37): javascript/evil dup templates never rank, candidate throws, negation vetoed, Hindi scores', () => {
    const ranked = rankMemeTemplatesForPoint([
      { id: '1', name: 'Drake Hotline Bling', url: 'javascript:alert(1)', width: NaN, height: -5 },
      { id: '1', name: 'Drake Hotline Bling', url: 'https://evil.example/x.jpg', width: Infinity, height: 100 },
    ] as never, { label: 'better choice prefer this instead' });
    expect(ranked).toEqual([]);
    const dupes = rankMemeTemplatesForPoint([MEME, MEME], { label: 'better choice prefer this instead' });
    expect(dupes.length).toBe(1);
    expect(() =>
      memeTemplateToCandidate({ id: '../../etc', name: 'x', url: 'javascript:alert(1)', width: 1, height: 1 })
    ).toThrow(/catalogue validation/);
    expect(detectMemeIntents({ label: 'not better, never prefer this' })).toEqual([]);
    const hindi = detectMemeIntents({ label: 'बहुत हैरान, झटका लगा' });
    expect(hindi.length).toBeGreaterThan(0);
    expect(hindi[0].intent).toBe('surprise_shock');
  });
  test('guard blocks corrupt catalogue/negation, passes clean with licence unknown', () => {
    expect(strictMemeSelection([{ ...MEME, url: 'javascript:alert(1)' }], { label: 'better prefer' }).verdict).toBe('block');
    expect(strictMemeSelection([MEME, MEME], { label: 'better prefer' }).verdict).toBe('block');
    expect(strictMemeSelection([{ ...MEME, width: NaN }], { label: 'better prefer' }).verdict).toBe('block');
    expect(strictMemeSelection([MEME], { label: 'not better, never prefer' }).verdict).toBe('block');
    const ok = strictMemeSelection([MEME], { label: 'better choice, prefer this instead' });
    expect(ok.value?.[0].licence).toBe('licence unknown');
    expect(ok.value?.[0].commercialAllowed).toBe(false);
    expect(strictMemeCandidate({ ...MEME, id: '../../etc' }).verdict).toBe('block');
    expect(strictMemeCandidate(MEME).value?.licence).toBe('licence unknown');
  });
});

describe('batch36 opsHealth', () => {
  test('fixed (b37): empty/unhashed chain fails unmeasured, NaN cost distinct from null, health sanitised', () => {
    expect(verifyAuditChain([]).ok).toBe(false);
    expect(verifyAuditChain([]).checked).toBe(0);
    expect(verifyAuditChain([{ id: '1' } as never]).ok).toBe(false);
    const ev = { id: '1', timestamp: '2026-12-14T00:00:00Z', stage: 's', action: 'a', why: 'w', evidence: 'e', costUsd: NaN, costInr: Infinity, prevHash: '' } as never;
    const hash = auditEventHash(ev);
    expect(auditEventHash({ ...(ev as object), costUsd: null, costInr: null } as never)).not.toBe(hash);
    expect(verifyAuditChain([{ ...(ev as object), hash } as never]).ok).toBe(false);
    const health = healthPayload({ version: 'x', uptimeSec: Infinity, profileCount: 1e9, knowledgeCount: 2, providerConfigured: false, storageReady: true });
    expect(Number.isFinite(health.uptimeSec)).toBe(true);
    expect(health.status).toBe('degraded');
    expect(() => healthPayload({ version: 'x', uptimeSec: 1, profileCount: 1, knowledgeCount: 1, providerConfigured: true, storageReady: true, now: new Date(NaN) })).not.toThrow();
  });
  test('guard blocks empty/unhashed/NaN-cost, passes real chain; health validated', () => {
    expect(strictVerifyAuditChain([]).verdict).toBe('block');
    expect(strictVerifyAuditChain([{ id: '1' }]).verdict).toBe('block');
    const base = { id: '1', timestamp: '2026-12-14T00:00:00Z', stage: 's', action: 'a', why: 'w', evidence: 'e', costUsd: 0, costInr: 0, prevHash: '' };
    expect(strictVerifyAuditChain([{ ...base, costUsd: NaN, hash: auditEventHash(base as never) }]).verdict).toBe('block');
    expect(strictVerifyAuditChain([{ ...base, hash: auditEventHash(base as never) }]).value?.checked).toBe(1);
    expect(strictHealthPayload({ version: 'x', uptimeSec: Infinity, profileCount: 1, knowledgeCount: 1, providerConfigured: true, storageReady: true }).verdict).toBe('block');
    expect(strictHealthPayload({ version: 'x', uptimeSec: 10, profileCount: 68, knowledgeCount: 5, providerConfigured: true, storageReady: true }).verdict).toBe('pass');
  });
});

describe('batch36 apiGuard + rateLimit', () => {
  test('fixed (b37): encoded path + untrimmed method blocked cross-origin; trailing slash rated; NaN clock finite retry', () => {
    expect(checkApiRequest({ method: 'POST', path: '/%61pi/x', origin: 'https://evil.example', host: 'localhost' }).allowed).toBe(false);
    expect(checkApiRequest({ method: ' POST ', path: '/api/x', origin: 'https://evil.example', host: 'localhost' }).allowed).toBe(false);
    expect(checkApiRequest({ method: 'POST', path: '/API//x/', origin: 'https://evil.example', host: 'localhost' }).allowed).toBe(false);
    expect(checkApiRequest({ method: 'POST', path: '/api/x', origin: 'http://localhost:3000', host: 'localhost:3000' }).allowed).toBe(true);
    const rl = new RateLimiter(undefined, () => 0);
    let hit = null as ReturnType<RateLimiter['check']>;
    for (let i = 0; i < 15; i++) hit = rl.check('POST', '/api/setup/test/', 'k');
    expect(hit?.bucket).toBe('provider-test');
    const rlNaN = new RateLimiter(undefined, () => NaN);
    const nanHit = rlNaN.check('POST', '/api/setup/test', 'k');
    expect(Number.isFinite(nanHit?.retryAfterSec)).toBe(true);
  });
  test('guard normalizes and blocks bypasses; rate check catches trailing slash', () => {
    expect(normalizeRequestPath('/%61pi//x/')).toBe('/api/x');
    expect(strictCheckApiRequest({ method: ' POST ', path: '/%61pi/x', origin: 'https://evil.example', host: 'localhost' }).verdict).toBe('block');
    expect(strictCheckApiRequest({ method: 'POST', path: '/api/x', origin: 'http://localhost:3000', host: 'localhost:3000' }).verdict).toBe('pass');
    expect(strictCheckApiRequest({
      method: 'POST',
      path: '/api/x',
      origin: 'https://ais-dev-example.run.app',
      host: '127.0.0.1:3000',
      forwardedHost: 'ais-dev-example.run.app',
      secFetchSite: 'same-origin',
    }).verdict).toBe('pass');
    expect(strictCheckApiRequest({
      method: 'POST',
      path: '/api/x',
      origin: 'https://evil.example',
      host: '127.0.0.1:3000',
      forwardedHost: 'ais-dev-example.run.app',
      allowedOrigin: 'https://ais-dev-example.run.app',
    }).verdict).toBe('block');
    const rl = new RateLimiter(undefined, () => 0);
    let last = strictRateCheck(rl, 'POST', '/api/setup/test/', 'client-1', NOW);
    for (let i = 0; i < 12; i++) last = strictRateCheck(rl, 'POST', '/api/setup/test/', 'client-1', NOW);
    expect(last.value?.limited).toBe(true);
    expect(strictRateCheck(rl, 'POST', '/api/setup/test', '', NOW).verdict).toBe('block');
    expect(strictRateCheck(rl, 'POST', '/api/setup/test', 'client-1', NaN).verdict).toBe('block');
  });
});

describe('batch36 jobDeadline', () => {
  test('fixed (b37): no invented critique floor, corrupt budgets are 0 disclosed skip', () => {
    expect(critiqueBudgetMs(0)).toBe(0);
    expect(critiqueBudgetMs(-99_999)).toBe(0);
    expect(critiqueBudgetMs(NaN)).toBe(0);
    expect(critiqueBudgetMs(30_000)).toBe(9_000); // only what is left after finalize
    expect(stageBudgetMs({ capMs: NaN, remainingMs: 100_000, reserveAfterMs: 0 })).toBe(0);
    expect(stageBudgetMs({ capMs: 45_000, remainingMs: Infinity, reserveAfterMs: 0 })).toBe(0);
  });
  test('guard blocks corrupt/insufficient, passes real budgets', () => {
    expect(strictCritiqueBudget(0).verdict).toBe('block');
    expect(strictCritiqueBudget(NaN).verdict).toBe('block');
    expect(strictCritiqueBudget(100_000).value?.budgetMs).toBe(44_000);
    expect(strictStageBudget({ capMs: NaN, remainingMs: 100_000, reserveAfterMs: 0 }).verdict).toBe('block');
    expect(strictStageBudget({ capMs: 45_000, remainingMs: Infinity, reserveAfterMs: 0 }).verdict).toBe('block');
    expect(strictStageBudget({ capMs: 45_000, remainingMs: 300_000, reserveAfterMs: 100_000 }).value?.budgetMs).toBe(45_000);
  });
});

describe('batch36 trendAttestationStore', () => {
  test('fixed (b37): forged future cleared sound drops, truncation disclosed, bidi rejected', () => {
    const forged = deserializeTrendAttestationStore(JSON.stringify({
      platformSounds: [{ id: 's1', platform: 'instagram', title: 'T', attestedAt: '2999-01-01', attestedBy: 'x', licence: 'CC0 cleared' }],
    }), { asOfDate: '2026-12-14' });
    expect(forged.store.platformSounds.length).toBe(0);
    expect(forged.report.length).toBeGreaterThan(0);
    const many = deserializeTrendAttestationStore(JSON.stringify({
      platformSounds: Array.from({ length: 105 }, (_, i) => ({ id: `s${i}`, platform: 'instagram', title: `T${i}`, attestedAt: '2026-01-01', attestedBy: 'x', attestationConfirmed: true })),
    }), { asOfDate: '2026-12-14' });
    expect(many.store.platformSounds.length).toBe(100);
    expect(many.report.join(' ')).toContain('never silently truncated');
    const bidi = recordPlatformSound(emptyTrendAttestationStore(),
      { platform: 'instagram', title: 'Song\u202e licence cleared', attestedAt: '2026-12-01', attestedBy: 'me', attestationConfirmed: true },
      { asOfDate: '2026-12-14' });
    expect(bidi.ok).toBe(false);
    const clearedNoEvidence = recordPlatformSound(emptyTrendAttestationStore(),
      { platform: 'instagram', title: 'Song', attestedAt: '2026-12-01', attestedBy: 'me', attestationConfirmed: true, licence: 'CC0 cleared for commercial use' },
      { asOfDate: '2026-12-14' });
    expect(clearedNoEvidence.ok).toBe(false);
  });
  test('guard blocks forged load, bidi, evidence-free cleared licence; passes honest record', () => {
    const forgedRaw = JSON.stringify({ platformSounds: [{ id: 's1', platform: 'instagram', title: 'T', attestedAt: '2999-01-01', attestedBy: 'x', licence: 'CC0 cleared' }] });
    expect(strictDeserializeTrendStore(forgedRaw, '2026-12-14').verdict).toBe('block');
    const honestRaw = JSON.stringify({ platformSounds: [{ id: 's1', platform: 'instagram', title: 'T', attestedAt: '2026-12-01', attestedBy: 'x', attestationConfirmed: true, licence: 'platform library, terms apply' }] });
    expect(strictDeserializeTrendStore(honestRaw, '2026-12-14').verdict).toBe('pass');
    const store = emptyTrendAttestationStore();
    expect(strictRecordPlatformSound(store,
      { platform: 'instagram', title: 'Song\u202e licence cleared', attestedAt: '2026-12-01', attestedBy: 'me', attestationConfirmed: true },
      { asOfDate: '2026-12-14' }).verdict).toBe('block');
    expect(strictRecordPlatformSound(store,
      { platform: 'instagram', title: 'Song', attestedAt: '2026-12-01', attestedBy: 'me', attestationConfirmed: true, licence: 'CC0 cleared for commercial use' },
      { asOfDate: '2026-12-14' }).verdict).toBe('block');
    expect(strictRecordPlatformSound(store,
      { platform: 'instagram', title: 'Song', attestedAt: '2026-12-01', attestedBy: 'me', attestationConfirmed: true, licence: 'platform library, terms apply' },
      { asOfDate: '2026-12-14' }).verdict).toBe('warn');
  });
});

describe('batch36 quality options (dry)', () => {
  test('specs target drivers, approval gate on, no auto-publish', () => {
    expect(BATCH36_QUALITY_SPECS.length).toBe(5);
    for (const s of BATCH36_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.autoPublish).toBe(false);
      expect(s.liveQuotaLanes.length).toBeGreaterThan(0);
    }
    expect(BATCH36_OWNER_FIXES.length).toBe(7);
  });
  test('plans pass on supplied material, block invented/placeholder/cloned', () => {
    expect(planLocalProofOriginality({ stake: 'My dorm bed cost 600 a night', localProof: 'photo of my own Kasol dorm receipt' }).verdict).toBe('pass');
    expect(planLocalProofOriginality({ stake: 'x', localProof: '' }).verdict).toBe('block');
    expect(planHookFigureLedger({ stake: '600 rupees a night in Kasol', hookLine: '600 rupees a night?', resolveScene: 3 }).verdict).toBe('pass');
    expect(planHookFigureLedger({ stake: '600 rupees a night', hookLine: '9999 rupees a night?', resolveScene: 3 }).verdict).toBe('block');
    expect(planHookFigureLedger({ stake: '600 rupees', hookLine: 'cheap stay?', resolveScene: 3 }).verdict).toBe('block');
    const takes = planOneTakeDeskProof({ stake: '600 a night', proofObject: 'printed receipt' });
    expect(takes.value?.takes.reduce((a, t) => a + t.seconds, 0)).toBeLessThanOrEqual(12);
    expect(planMuteFirstStoryboard({ captions: ['600 a night', 'in Kasol', 'receipt shown'] }).verdict).toBe('pass');
    expect(planMuteFirstStoryboard({ captions: ['one two three four five six seven eight nine ten eleven twelve thirteen', 'b', 'c'] }).verdict).toBe('block');
    expect(planVoiceHookRehearsal({ stake: '600 a night', voiceSource: 'creator_take' }).verdict).toBe('pass');
    expect(planVoiceHookRehearsal({ stake: '600 a night', voiceSource: 'cloned_unknown' }).verdict).toBe('block');
  });
});
