/**
 * Batch 11B: stance verdict floor repair loop (src/lib/stanceRepair)
 * + stock relevance under vision-quota exhaustion (stockRelevance
 * unverified floor, stockMedia wiring). All provider/quota/fetch
 * calls mocked — no live quota spent.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  rapidListVariantConfig,
  type RapidListConfig,
} from '../src/lib/rapidListFormat';
import {
  repairStanceFloor,
  validateStanceRewrite,
  type StanceRewriteProvider,
} from '../src/lib/stanceRepair';
import {
  decideStockShipOrFallback,
  rankStockCandidates,
  scoreStockCandidateRelevance,
} from './stockRelevance';
import { sourceRealVisualsForScenes } from './stockMedia';
import type { CreatorWorkspace, ReelScene } from '../src/types/studio';

/* ------------------------------------------------------------------ */
/* Stance repair                                                       */
/* ------------------------------------------------------------------ */

const verdictConfig: RapidListConfig = rapidListVariantConfig('verdict_5', {
  verdictBudgetMode: 'tight_words',
});

/** B10 shape: verdicts 3/5, points 3–4 are topic labels. */
const threeOfFive = () => [
  { voiceoverLine: 'stop calling idle cash safe', onScreenCaption: 'idle cash is not safe' },
  { voiceoverLine: 'inflation eats your savings daily', onScreenCaption: 'inflation eats savings' },
  { voiceoverLine: 'savings account interest rates explained', onScreenCaption: 'interest rates basics' },
  { voiceoverLine: 'bank balance and monthly statements', onScreenCaption: 'monthly bank statements' },
  { voiceoverLine: 'follow or keep losing money', onScreenCaption: 'follow, stop losing' },
];

const goodRewrites: StanceRewriteProvider = async () => [
  { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' },
  { index: 4, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power keeps shrinking' },
];
const quotaOk = () => ({ allowed: true, disclosure: 'generation lane 3/7 (fake)' });

describe('stance repair loop (batch 11B)', () => {
  it('3/5 below the 80% floor: targeted rewrite of non-verdict points only, re-linted to 5/5', async () => {
    const scenes = threeOfFive();
    let seenIndexes: number[] = [];
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      trySpendQuota: quotaOk,
      provider: async (req) => {
        seenIndexes = req.pointsToRewrite.map((p) => p.index);
        assert.match(req.prompt, /DO NOT TOUCH/);
        assert.match(req.prompt, /Never invent numbers/);
        return goodRewrites(req);
      },
    });
    assert.deepEqual(seenIndexes, [3, 4]);
    assert.equal(out.before.verdictPoints, 3);
    assert.equal(out.after.verdictPoints, 5);
    assert.equal(out.floorMet, true);
    assert.equal(out.providerCalls, 1);
    // Verdict points untouched (same object identity).
    assert.equal(out.scenes[0], scenes[0]);
    assert.equal(out.scenes[1], scenes[1]);
    assert.equal(out.scenes[4], scenes[4]);
    assert.ok(out.disclosures.some((d) => d.includes('point 3 rewritten and re-linted')));
    assert.ok(out.disclosures.some((d) => d.includes('floor met')));
  });

  it('already passing: no provider call, no quota spend', async () => {
    let calls = 0;
    const scenes = threeOfFive();
    scenes[2] = { voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' };
    scenes[3] = { voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power keeps shrinking' };
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      trySpendQuota: () => { calls += 1; return quotaOk(); },
      provider: async () => { calls += 1; return []; },
    });
    assert.equal(calls, 0);
    assert.equal(out.skippedReason, 'already_passing');
    assert.equal(out.floorMet, true);
  });

  it('quota denied (generation lane exhausted): repair skipped disclosed, provider never called, ships below floor', async () => {
    let providerCalls = 0;
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      trySpendQuota: () => ({ allowed: false, disclosure: 'generation skipped for quota budget: lane 7/7 used today (fake)' }),
      provider: async () => { providerCalls += 1; return []; },
    });
    assert.equal(providerCalls, 0);
    assert.equal(out.skippedReason, 'quota_denied');
    assert.equal(out.after.verdictPoints, 3);
    assert.equal(out.floorMet, false);
    assert.ok(out.disclosures.some((d) => d.includes('generation lane exhausted')));
    assert.ok(out.disclosures.some((d) => d.includes('gate unchanged')));
  });

  it('rewrite that still reads as a topic label is rejected; bounded attempts, originals kept, disclosed below floor', async () => {
    let calls = 0;
    const scenes = threeOfFive();
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      trySpendQuota: quotaOk,
      provider: async () => {
        calls += 1;
        return [
          { index: 3, voiceoverLine: 'savings accounts and interest basics', onScreenCaption: 'interest basics' },
          { index: 4, voiceoverLine: 'monthly statements and bank balances', onScreenCaption: 'bank balances' },
        ];
      },
    });
    assert.equal(calls, 2); // default bound
    assert.equal(out.attemptsUsed, 2);
    assert.equal(out.after.verdictPoints, 3);
    assert.deepEqual(out.scenes.map((s) => s.voiceoverLine), scenes.map((s) => s.voiceoverLine));
    assert.ok(out.disclosures.some((d) => d.includes('still does not read as a verdict')));
    assert.ok(out.disclosures.some((d) => d.includes('still below floor')));
    assert.ok(out.records.every((r) => !r.accepted));
  });

  it('second attempt receives previous rejections and can earn the floor', async () => {
    let attempt = 0;
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      trySpendQuota: quotaOk,
      provider: async (req) => {
        attempt += 1;
        if (attempt === 1) {
          return [{ index: 3, voiceoverLine: 'stop trusting banks with idle cash today now please', onScreenCaption: 'banks profit' }];
        }
        assert.ok(req.previousRejections.some((r) => r.includes('hard maximum')));
        return goodRewrites(req);
      },
    });
    assert.equal(out.floorMet, true);
    assert.equal(out.providerCalls, 2);
    assert.ok(out.disclosures.some((d) => d.includes('hard maximum')));
  });

  it('provider rewriting a verdict point, duplicates and unknown points are rejected disclosed', async () => {
    const scenes = threeOfFive();
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      maxAttempts: 1,
      trySpendQuota: quotaOk,
      provider: async () => [
        { index: 1, voiceoverLine: 'stop calling idle cash safe now', onScreenCaption: 'not safe' },
        { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' },
        { index: 3, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'shrinking' },
        { index: 99, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'shrinking' },
      ],
    });
    assert.equal(out.scenes[0], scenes[0]);
    assert.ok(out.disclosures.some((d) => d.includes('already reads as a verdict')));
    assert.ok(out.disclosures.some((d) => d.includes('duplicate')));
    assert.ok(out.disclosures.some((d) => d.includes('unknown point 99')));
    assert.ok(out.disclosures.some((d) => d.includes('no rewrite for non-verdict point 4')));
  });

  it('buyer detail verbatim: dropping the supplied figure from the scene rejects the rewrite', async () => {
    const scenes = threeOfFive();
    scenes[2] = { voiceoverLine: 'savings account interest rates explained', onScreenCaption: '40,000 rupees sat idle' };
    const buyerDetail = 'I kept 40,000 rupees idle and earned 1,600';
    const dropped = validateStanceRewrite({
      config: verdictConfig,
      index: 3,
      kind: 'point',
      original: scenes[2],
      proposed: { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' },
      buyerDetail,
    });
    assert.equal(dropped.ok, false);
    if (!dropped.ok) assert.ok(dropped.reasons.some((r) => r.includes('40,000')));

    const kept = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      buyerDetail,
      maxAttempts: 1,
      trySpendQuota: quotaOk,
      provider: async () => [
        { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: '40,000 rupees sat idle' },
        { index: 4, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power keeps shrinking' },
      ],
    });
    assert.equal(kept.floorMet, true);
    assert.ok(kept.scenes[2].onScreenCaption.includes('40,000'));
  });

  it('invented numbers/trends and over-budget lines are rejected', () => {
    const original = threeOfFive()[2];
    const invented = validateStanceRewrite({
      config: verdictConfig, index: 3, kind: 'point', original,
      proposed: { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'returns beat 9 percent' },
    });
    assert.equal(invented.ok, false);
    if (!invented.ok) assert.ok(invented.reasons.some((r) => r.includes('invents figure "9"')));

    const trend = validateStanceRewrite({
      config: verdictConfig, index: 3, kind: 'point', original,
      proposed: { index: 3, voiceoverLine: 'stop trusting banks, everyone knows', onScreenCaption: 'banks profit' },
    });
    assert.equal(trend.ok, false);
    if (!trend.ok) assert.ok(trend.reasons.some((r) => r.includes('everyone')));

    const overBudget = validateStanceRewrite({
      config: verdictConfig, index: 3, kind: 'point', original,
      proposed: { index: 3, voiceoverLine: 'stop trusting banks with your idle cash today', onScreenCaption: 'banks profit' },
    });
    assert.equal(overBudget.ok, false);
    if (!overBudget.ok) assert.ok(overBudget.reasons.some((r) => r.includes('hard maximum is 6')));
  });

  it('CTA rewrite must still say follow, never "follow for more"', () => {
    const original = { voiceoverLine: 'follow for more savings tips daily', onScreenCaption: 'savings tips' };
    const noFollow = validateStanceRewrite({
      config: verdictConfig, index: 5, kind: 'cta', original,
      proposed: { index: 5, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'shrinking' },
    });
    assert.equal(noFollow.ok, false);
    if (!noFollow.ok) assert.ok(noFollow.reasons.some((r) => r.includes('"follow"')));
    const good = validateStanceRewrite({
      config: verdictConfig, index: 5, kind: 'cta', original,
      proposed: { index: 5, voiceoverLine: 'follow or keep losing money', onScreenCaption: 'follow, stop losing' },
    });
    assert.equal(good.ok, true);
  });

  it('provider error: originals kept, disclosed, no retry burn', async () => {
    const scenes = threeOfFive();
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes,
      trySpendQuota: quotaOk,
      provider: async () => { throw new Error('429 quota'); },
    });
    assert.equal(out.skippedReason, 'provider_error');
    assert.equal(out.providerCalls, 1);
    assert.deepEqual(out.scenes.map((s) => s.voiceoverLine), scenes.map((s) => s.voiceoverLine));
    assert.ok(out.disclosures.some((d) => d.includes('429')));
  });

  it('two-tier: caption surface repaired, spoken line never changed', async () => {
    const config = rapidListVariantConfig('two_tier');
    const scenes = [
      { voiceoverLine: 'idle cash loses', onScreenCaption: 'idle cash protects them, not you' },
      { voiceoverLine: 'inflation eats savings', onScreenCaption: 'inflation eats your savings daily' },
      { voiceoverLine: 'interest rates explained', onScreenCaption: 'interest rates basics' },
      { voiceoverLine: 'monthly bank statements', onScreenCaption: 'bank statements monthly' },
      { voiceoverLine: 'follow for verdicts', onScreenCaption: 'not following costs you most' },
      { voiceoverLine: 'savings account safety', onScreenCaption: 'savings account safety' },
      { voiceoverLine: 'buying power shrinking', onScreenCaption: 'buying power keeps shrinking daily' },
    ];
    const out = await repairStanceFloor({
      config,
      scenes,
      maxAttempts: 1,
      trySpendQuota: quotaOk,
      provider: async (req) => {
        assert.equal(req.surface, 'caption');
        return req.pointsToRewrite.map((p) => ({
          index: p.index,
          voiceoverLine: 'provider tries changing voice',
          onScreenCaption: 'banks profit while you wait',
        }));
      },
    });
    assert.ok(out.after.verdictPoints > out.before.verdictPoints);
    assert.deepEqual(out.scenes.map((s) => s.voiceoverLine), scenes.map((s) => s.voiceoverLine));
    assert.ok(out.disclosures.some((d) => d.includes('spoken line; ignored')));
  });

  it('classic_terse keeps its 50% warn floor (80% is the verdict-variant contract)', async () => {
    const config = rapidListVariantConfig('classic_terse');
    const scenes = [
      { voiceoverLine: 'stop calling cash safe', onScreenCaption: 'cash is not safe' },
      { voiceoverLine: 'inflation eats savings', onScreenCaption: 'inflation eats savings' },
      { voiceoverLine: 'interest rates explained', onScreenCaption: 'interest basics' },
      { voiceoverLine: 'monthly bank statements', onScreenCaption: 'bank statements' },
      { voiceoverLine: 'savings account safety', onScreenCaption: 'account safety' },
      { voiceoverLine: 'buying power shrinking', onScreenCaption: 'shrinking power' },
      { voiceoverLine: 'follow, stop losing', onScreenCaption: 'follow, stop losing' },
    ];
    let calls = 0;
    const out = await repairStanceFloor({
      config, scenes, trySpendQuota: quotaOk,
      provider: async () => { calls += 1; return []; },
    });
    // 3/7 verdicts is below classic 50% — repair is attempted, gate as-is.
    assert.equal(out.before.verdictPoints, 3);
    assert.equal(out.before.passed, false);
    assert.ok(calls >= 1);
  });
});

/* ------------------------------------------------------------------ */
/* Stock relevance under quota exhaustion                              */
/* ------------------------------------------------------------------ */

describe('stock unverified floor (batch 11B)', () => {
  it('related-field-only evidence passes tag threshold but never ships unseen', () => {
    const r = scoreStockCandidateRelevance(
      { title: 'Finance budget calculator', tags: ['finance', 'budget', 'calculator'] },
      { concreteNouns: ['money', 'savings'] }
    );
    assert.equal(r.passesThreshold, true);
    assert.equal(r.anchor, 'related_field');
    assert.equal(r.unverifiedFloor.passes, false);
    assert.match(r.unverifiedFloor.reason, /needs vision/);
  });

  it('lone core synonym needs vision; corroborated core synonyms ship unseen', () => {
    const lone = scoreStockCandidateRelevance(
      { title: 'Paycheck in envelope', tags: ['paycheck', 'envelope'] },
      { concreteNouns: ['salary'] }
    );
    assert.equal(lone.passesThreshold, true);
    assert.equal(lone.anchor, 'core_synonym');
    assert.equal(lone.unverifiedFloor.passes, false);

    const corroborated = scoreStockCandidateRelevance(
      { title: 'Coins and piggy bank', tags: ['coins', 'piggy bank', 'finance'] },
      { concreteNouns: ['money', 'savings'] }
    );
    assert.equal(corroborated.unverifiedFloor.passes, true);
  });

  it('exact specific noun ships unseen; foreign-concept dominance is penalised', () => {
    const exact = scoreStockCandidateRelevance(
      { title: 'Cash money closeup', tags: ['cash', 'money'] },
      { concreteNouns: ['cash', 'money'] }
    );
    assert.equal(exact.anchor, 'exact_noun');
    assert.equal(exact.unverifiedFloor.passes, true);
    assert.equal(exact.nounCoverage, 1);

    const foreign = scoreStockCandidateRelevance(
      { title: 'Cash guitar concert', tags: ['cash', 'guitar', 'concert'] },
      { concreteNouns: ['cash', 'savings'] }
    );
    assert.ok(foreign.disjointConcepts.includes('music'));
    assert.ok(foreign.score < exact.score);
  });

  it('ranking: unverified-floor pass outranks higher-scoring related-only candidate', () => {
    const ranked = rankStockCandidates(
      [
        { title: 'Finance budget debt loan', tags: ['finance', 'budget', 'debt', 'loan'] },
        { title: 'Cash', tags: ['cash'] },
      ],
      {
        concreteNouns: ['cash', 'savings'],
        onScreenCaption: 'budget debt loan finance',
        voiceoverLine: 'budget debt loan finance',
      }
    );
    assert.equal(ranked[0].candidate.title, 'Cash');
    assert.equal(ranked[0].relevance.unverifiedFloor.passes, true);
    assert.equal(ranked[1].relevance.anchor, 'related_field');
  });

  it('decideStockShipOrFallback: vision spent + held back = designed fallback, disclosed', () => {
    const ranked = rankStockCandidates(
      [{ title: 'Finance budget calculator', tags: ['finance', 'budget', 'calculator'] }],
      { concreteNouns: ['money', 'savings'] }
    );
    const text = decideStockShipOrFallback({ ranked, visionState: 'unavailable' });
    assert.equal(text.ship.length, 0);
    assert.equal(text.heldBack.length, 1);
    assert.equal(text.fallback, 'text_card');
    assert.match(text.note, /designed text card fallback instead of generic stock/);

    const proof = decideStockShipOrFallback({ ranked, visionState: 'unavailable', proofCardAvailable: true });
    assert.equal(proof.fallback, 'proof_card');

    const scored = decideStockShipOrFallback({ ranked, visionState: 'scored' });
    assert.equal(scored.ship.length, 1);
    assert.equal(scored.fallback, null);
  });
});

/* ------------------------------------------------------------------ */
/* stockMedia wiring (mocked fetch + quota)                            */
/* ------------------------------------------------------------------ */

describe('stockMedia unverified floor wiring (batch 11B)', () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 7), Buffer.from([0xff, 0xd9])]) // batch89 EOI tail;

  async function runStock(params: {
    workspaceId: string;
    candidate: { title: string; tags: string[] };
    concreteNouns: string[];
    visionQuotaSpend?: () => { allowed: boolean; disclosure: string };
    stockVision?: boolean;
  }) {
    const realFetch = globalThis.fetch;
    const savedPixabay = process.env.PIXABAY_API_KEY;
    delete process.env.PIXABAY_API_KEY;
    // Batch 18: the vision reservation is asked only at the point a
    // provider call would actually be made (after the key check), so
    // a fake key must be present for the quota path to be reached.
    const savedGemini = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'batch11b-fake-key';
    globalThis.fetch = (async (input: unknown) => {
      const url = new URL(String(input));
      if (url.hostname === 'commons.wikimedia.org') {
        return new Response(JSON.stringify({ query: { pages: {} } }), { status: 200 });
      }
      if (url.hostname === 'api.openverse.org') {
        return new Response(
          JSON.stringify({
            results: [{
              id: 'cand1',
              title: params.candidate.title,
              creator: 'Test Creator',
              license: 'by',
              license_version: '4.0',
              foreign_landing_url: 'https://example.com/photos/cand1',
              url: 'https://images.example.com/cand1.jpg',
              thumbnail: 'https://images.example.com/cand1-thumb.jpg',
              tags: params.candidate.tags.map((name) => ({ name })),
            }],
          }),
          { status: 200 }
        );
      }
      return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }) as typeof fetch;
    const workspace = { id: params.workspaceId, materials: [] } as unknown as CreatorWorkspace;
    const scene = {
      sceneNumber: 1, durationSec: 3, visualSourceType: 'licensed_stock',
      visualDescription: 'savings scene', onScreenCaption: 'savings verdict',
      voiceoverLine: 'idle savings lose value', soundCue: '', safeZoneNote: '',
      concreteNouns: params.concreteNouns,
    } as ReelScene;
    try {
      return await sourceRealVisualsForScenes({
        workspace,
        scenes: [scene],
        reelTitle: 'Savings',
        stockVision: params.stockVision,
        visionQuotaSpend: params.visionQuotaSpend,
        fetchImpl: globalThis.fetch,
      });
    } finally {
      globalThis.fetch = realFetch;
      if (savedPixabay != null) process.env.PIXABAY_API_KEY = savedPixabay;
      if (savedGemini != null) process.env.GEMINI_API_KEY = savedGemini;
      else delete process.env.GEMINI_API_KEY;
      fs.rmSync(path.resolve(process.cwd(), 'data', 'creators', params.workspaceId), {
        recursive: true, force: true,
      });
    }
  }

  it('vision quota exhausted + related-only stock = text card, disclosed, quota asked once per scene', async () => {
    let spends = 0;
    const out = await runStock({
      workspaceId: 'test-ws-11b-related',
      candidate: { title: 'Finance budget calculator', tags: ['finance', 'budget', 'calculator'] },
      concreteNouns: ['money', 'savings'],
      visionQuotaSpend: () => {
        spends += 1;
        return { allowed: false, disclosure: 'stock vision skipped for quota budget: lane 3/3 used today (fake)' };
      },
    });
    assert.deepEqual(out.textCardScenes, [1]);
    assert.equal(out.scenes[0].fallbackRung, 'text_card');
    assert.equal(out.fetchedAssets.length, 0);
    assert.equal(spends, 1);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('unverified floor')));
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('generic stock not shipped')));
  });

  it('vision quota exhausted + exact-noun stock ships disclosed as tag evidence only', async () => {
    const out = await runStock({
      workspaceId: 'test-ws-11b-exact',
      candidate: { title: 'Cash money closeup', tags: ['cash', 'money'] },
      concreteNouns: ['cash', 'money'],
      visionQuotaSpend: () => ({ allowed: false, disclosure: 'lane 3/3 used today (fake)' }),
    });
    assert.deepEqual(out.textCardScenes, []);
    assert.equal(out.fetchedAssets.length, 1);
    assert.ok(out.visualFallbackNotes.some((n) => n.includes('picture not seen')));
  });

  it('quota is not spent when vision disabled or no tag-passing candidate exists', async () => {
    let spends = 0;
    const spend = () => { spends += 1; return { allowed: true, disclosure: 'fake' }; };
    const disabled = await runStock({
      workspaceId: 'test-ws-11b-disabled',
      candidate: { title: 'Cash money closeup', tags: ['cash', 'money'] },
      concreteNouns: ['cash', 'money'],
      stockVision: false,
      visionQuotaSpend: spend,
    });
    assert.equal(disabled.fetchedAssets.length, 1); // exact noun clears unverified floor
    assert.equal(spends, 0);

    const irrelevant = await runStock({
      workspaceId: 'test-ws-11b-irrelevant',
      candidate: { title: 'Tapir at the zoo', tags: ['tapir', 'animal', 'zoo'] },
      concreteNouns: ['cash', 'money'],
      visionQuotaSpend: spend,
    });
    assert.deepEqual(irrelevant.textCardScenes, [1]);
    assert.equal(spends, 0);
  });
});
