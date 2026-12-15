import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  auditFirstSecondStake,
  buyerStakeFragment,
  repairFirstSecondStake,
} from '../src/lib/firstSecondStake';
import { buildHookCardPlan, buildHookCardAssEvents } from '../src/lib/hookVisualMatch';
import {
  createRepairAllocator,
  REPAIR_CAPS,
  REPAIR_PRIORITY,
} from '../src/lib/repairAllocation';
import { repairStanceFloor } from '../src/lib/stanceRepair';
import {
  rapidListVariantConfig,
  type RapidListConfig,
} from '../src/lib/rapidListFormat';
import {
  canApproveReel,
  deriveApprovalStatus,
  stanceBelowFloorBlockReason,
} from '../src/lib/critiqueRules';

// Batch 13 lane B: hook triple-stake enforcement + stance allocation.
// All provider/quota calls mocked — no live quota spent. Fixtures are
// test shapes in the B10 finance mould, not live scripts (n=1 live
// evidence is in the implementation note, not claimed here).
const BUYER_DETAIL =
  'I kept 40,000 rupees idle in my savings account for two years and earned 1,600 rupees interest.';

const GENERIC = {
  hook: '5 reasons savings lose value',
  scene: {
    voiceoverLine: 'Inflation reduces purchasing power over time.',
    onScreenCaption: 'savings basics explained',
    visualDescription: 'A person thinking about money at home',
  },
};

function fakeAllocator(remaining: number, stanceGate = true) {
  let left = remaining;
  const allocator = createRepairAllocator({
    stanceGate,
    remainingInCap: () => left,
    spendGeneration: () => {
      if (left <= 0) return { allowed: false, disclosure: 'generation lane cap spent (fake)' };
      left -= 1;
      return { allowed: true, disclosure: `generation lane fake, ${left} left` };
    },
  });
  return { allocator, left: () => left };
}

describe('batch13b repair allocation policy', () => {
  it('priority is stance (gate) > first-second (hook ceiling) > originality (advisory)', () => {
    assert.deepEqual([...REPAIR_PRIORITY], ['stance', 'first_second', 'originality']);
    assert.deepEqual(REPAIR_CAPS, { stance: 2, first_second: 1, originality: 1 });
  });

  it('originality cannot spend the protected stance + first-second reserve', () => {
    const { allocator, left } = fakeAllocator(3);
    const denied = allocator.trySpend('originality');
    assert.equal(denied.allowed, false);
    assert.match(denied.disclosure, /protected reserve for higher-priority stance floor repair \+ first-second stake repair/);
    assert.equal(left(), 3, 'denied spend counts nothing');
    // The protected repairs can still spend what originality could not.
    assert.equal(allocator.trySpend('stance').allowed, true);
    assert.equal(allocator.trySpend('stance').allowed, true);
    assert.equal(allocator.trySpend('first_second').allowed, true);
    assert.equal(left(), 0);
    assert.match(allocator.summary(), /stance floor repair 2\/2, first-second stake repair 1\/1, originality\/buyer-detail script retry 0\/1/);
    assert.match(allocator.summary(), /skips: originality/);
  });

  it('originality spends only cap above the reserves, once', () => {
    const { allocator } = fakeAllocator(4);
    assert.equal(allocator.trySpend('originality').allowed, true);
    const second = allocator.trySpend('originality');
    assert.equal(second.allowed, false);
    assert.match(second.disclosure, /per-repair cap reached \(1\/1/);
    // Reserves survived the originality spend.
    assert.equal(allocator.trySpend('stance').allowed, true);
    assert.equal(allocator.trySpend('stance').allowed, true);
    assert.equal(allocator.trySpend('first_second').allowed, true);
  });

  it('first-second cannot spend the stance reserve until stance releases it', () => {
    const { allocator } = fakeAllocator(2);
    assert.equal(allocator.trySpend('first_second').allowed, false);
    allocator.release('stance', 'stance floor met at 4/5');
    assert.equal(allocator.trySpend('first_second').allowed, true);
    assert.ok(
      allocator.drainDisclosures().some((d) => /stance floor repair reserve released/.test(d))
    );
  });

  it('warn-only stance holds no reserve; first-second reserve still protected', () => {
    const { allocator } = fakeAllocator(1, false);
    const denied = allocator.trySpend('originality');
    assert.equal(denied.allowed, false);
    assert.match(denied.disclosure, /protected reserve for higher-priority first-second/);
    assert.doesNotMatch(denied.disclosure, /stance floor repair \+/);
    assert.match(allocator.summary(), /stance reserve not held/);
  });

  it('per-repair caps and lane exhaustion are disclosed skips, deduped', () => {
    const { allocator } = fakeAllocator(0);
    const a = allocator.trySpend('stance');
    const b = allocator.trySpend('stance');
    assert.equal(a.allowed, false);
    assert.match(a.disclosure, /generation lane cap spent/);
    assert.match(a.disclosure, /critique reserve preserved/);
    assert.equal(b.allowed, false);
    const disclosures = allocator.drainDisclosures();
    assert.equal(disclosures.length, 1, 'same skip disclosed once');
  });
});

describe('batch13b first-second fallback enforcement', () => {
  it('quota denied: all three channels enforced from buyer detail verbatim, re-audited', async () => {
    let providerCalls = 0;
    const result = await repairFirstSecondStake({
      ...GENERIC,
      buyerDetail: BUYER_DETAIL,
      minSpokenWords: 7,
      maxSpokenWords: 9,
      minCaptionWords: 2,
      maxCaptionWords: 6,
      provider: async () => { providerCalls += 1; return {}; },
      trySpendQuota: () => ({
        allowed: false,
        disclosure: 'repair allocation: first-second stake repair skipped — generation lane cap spent',
      }),
    });
    assert.equal(providerCalls, 0);
    assert.equal(result.skippedReason, 'quota_denied');
    assert.deepEqual(result.fallback?.applied, ['spoken', 'onScreen', 'visual']);
    assert.equal(result.after.passed, true, JSON.stringify(result.after.channels));
    // Spoken: buyer's words, figures spelled, inside the format budget.
    assert.match(result.scene.voiceoverLine, /forty thousand rupees idle/i);
    assert.doesNotMatch(result.scene.voiceoverLine, /\d/);
    const spokenWords = result.scene.voiceoverLine.split(/\s+/).length;
    assert.ok(spokenWords >= 7 && spokenWords <= 9, `spoken ${spokenWords} words`);
    // On-screen: verbatim buyer words (digits kept for muted viewers).
    assert.match(result.scene.onScreenCaption, /40,000 rupees idle/);
    assert.ok(BUYER_DETAIL.includes(result.scene.onScreenCaption.replace(/\.$/, '')));
    // Visual: enforced hook card with stake figure + stake line.
    const plan = result.fallback!.hookCardPlan!;
    assert.equal(plan.stakeFigure, '40,000');
    assert.match(plan.stakeLine ?? '', /40,000 rupees idle/);
    assert.ok(plan.lines.join(' ').includes('40,000 rupees idle'));
    assert.match(plan.note, /no stock\/premise credit claimed/);
    // Every enforcement disclosed for generationRepairs.
    for (const channel of ['spoken line set', 'on-screen stake line', 'visual channel enforced']) {
      assert.ok(
        result.disclosures.some((d) => d.includes('fallback enforcement') && d.includes(channel)),
        `disclosure for ${channel}`
      );
    }
    assert.ok(result.disclosures.some((d) => /after fallback enforcement: all three channels pass/.test(d)));
  });

  it('no buyer detail and generic hook: nothing enforced, nothing invented, still failing', async () => {
    const result = await repairFirstSecondStake({
      ...GENERIC,
      provider: null,
    });
    assert.deepEqual(result.fallback?.applied, []);
    assert.equal(result.fallback?.hookCardPlan, null);
    assert.deepEqual(result.scene, GENERIC.scene);
    assert.equal(result.after.passed, false);
    assert.ok(result.disclosures.some((d) => /spoken channel NOT enforced — no buyer detail/.test(d)));
    assert.ok(result.disclosures.some((d) => /visual channel NOT enforced/.test(d)));
    assert.ok(result.disclosures.some((d) => /still failing.*not relabelled/.test(d)));
  });

  it('stakeful hook without buyer detail: visual enforced as card, spoken honestly not', async () => {
    const result = await repairFirstSecondStake({
      hook: '40,000 rupees sat idle',
      scene: GENERIC.scene,
      provider: null,
    });
    assert.deepEqual(result.fallback?.applied, ['visual']);
    assert.equal(result.fallback?.hookCardPlan?.stakeFigure, '40,000');
    assert.equal(result.after.channels.find((c) => c.channel === 'visual')!.pass, true);
    assert.equal(result.after.channels.find((c) => c.channel === 'spoken')!.pass, false);
    assert.equal(result.after.passed, false);
  });

  it('hook card audit is strict: generic hook on paper fails without a stake line', () => {
    const bare = auditFirstSecondStake({ ...GENERIC, visualKind: 'hook_card' });
    assert.equal(bare.channels.find((c) => c.channel === 'visual')!.pass, false);
    const withStake = auditFirstSecondStake({
      ...GENERIC,
      visualKind: 'hook_card',
      hookCardText: '40,000 rupees idle',
    });
    assert.equal(withStake.channels.find((c) => c.channel === 'visual')!.pass, true);
  });

  it('spoken fallback guard can refuse a fragment that would break the stance gate', async () => {
    const result = await repairFirstSecondStake({
      ...GENERIC,
      buyerDetail: BUYER_DETAIL,
      provider: null,
      spokenFallbackGuard: () => 'original line is a verdict, fragment is not',
    });
    assert.ok(!result.fallback?.applied.includes('spoken'));
    assert.equal(result.scene.voiceoverLine, GENERIC.scene.voiceoverLine);
    assert.ok(result.disclosures.some((d) => /rejected by format guard/.test(d)));
  });

  it('buyerStakeFragment: verbatim window or null, never invented', () => {
    const fragment = buyerStakeFragment(BUYER_DETAIL, {
      minWords: 2,
      maxWords: 6,
      requireSharpCaption: true,
    });
    assert.ok(fragment);
    assert.ok(BUYER_DETAIL.includes(fragment!), `fragment "${fragment}" is buyer-verbatim`);
    assert.equal(
      buyerStakeFragment('I like saving money and thinking about the future.', {
        minWords: 2,
        maxWords: 6,
      }),
      null
    );
    assert.equal(buyerStakeFragment(undefined, { minWords: 2, maxWords: 6 }), null);
  });

  it('hook card plan carries stake line into render text (ASS), figure verbatim', () => {
    const plan = buildHookCardPlan(GENERIC.hook, 'test enforcement', {
      stakeLine: '40,000 rupees idle',
    });
    assert.equal(plan.stakeFigure, '40,000');
    const events = buildHookCardAssEvents({
      plan,
      startSec: 0,
      endSec: 2.4,
      width: 1080,
      height: 1920,
    }).join('\n');
    assert.match(events, /40,000 rupees idle/);
    // No stake line = batch 11 behaviour unchanged.
    const plain = buildHookCardPlan('40,000 rupees sat idle', 'test');
    assert.equal(plain.stakeLine, null);
    assert.deepEqual(plain.lines, ['40,000 rupees sat', 'idle']);
  });
});

describe('batch13b stance allocation + below-floor disclosure end to end', () => {
  const verdictConfig: RapidListConfig = rapidListVariantConfig('verdict_5', {
    verdictBudgetMode: 'tight_words',
  });
  const threeOfFive = () => [
    { voiceoverLine: 'stop calling idle cash safe', onScreenCaption: 'idle cash is not safe' },
    { voiceoverLine: 'inflation eats your savings daily', onScreenCaption: 'inflation eats savings' },
    { voiceoverLine: 'savings account interest rates explained', onScreenCaption: 'interest rates basics' },
    { voiceoverLine: 'bank balance and monthly statements', onScreenCaption: 'monthly bank statements' },
    { voiceoverLine: 'follow or keep losing money', onScreenCaption: 'follow, stop losing' },
  ];

  it('no quota gate: stance provider never called (unaccounted calls refused)', async () => {
    let providerCalls = 0;
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      provider: async () => { providerCalls += 1; return []; },
    });
    assert.equal(providerCalls, 0);
    assert.equal(out.skippedReason, 'no_quota_gate');
    assert.equal(out.floorMet, false);
    assert.ok(out.disclosures.some((d) => /no quota gate supplied.*NOT attempted/.test(d)));
  });

  it('allocation protects stance: originality denied first, stance repair then funded', async () => {
    const { allocator } = fakeAllocator(3);
    assert.equal(allocator.trySpend('originality').allowed, false);
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      maxAttempts: REPAIR_CAPS.stance,
      trySpendQuota: () => allocator.trySpend('stance'),
      provider: async () => [
        { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' },
        { index: 4, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power keeps shrinking' },
      ],
    });
    assert.equal(out.floorMet, true);
    assert.equal(allocator.spent('stance'), 1);
    assert.equal(allocator.spent('originality'), 0);
  });

  it('below floor: generationRepairs disclosure + approval block reason + status', async () => {
    // Simulate the pipeline path: allocator exhausted, stance repair
    // skipped disclosed, disclosures land in generationRepairs.
    const { allocator } = fakeAllocator(0);
    const out = await repairStanceFloor({
      config: verdictConfig,
      scenes: threeOfFive(),
      maxAttempts: REPAIR_CAPS.stance,
      trySpendQuota: () => allocator.trySpend('stance'),
      provider: async () => [],
    });
    assert.equal(out.skippedReason, 'quota_denied');
    assert.equal(out.after.verdictPoints, 3);
    const generationRepairs = [
      ...allocator.drainDisclosures(),
      ...out.disclosures,
      allocator.summary(),
    ];
    assert.ok(generationRepairs.some((d) => /verdicts 3\/5 below the 80% floor/.test(d)));
    assert.ok(generationRepairs.some((d) => /Repair allocation summary/.test(d)));

    const rapidList = {
      lint: {
        passed: false,
        issues: [
          {
            kind: 'stance_ratio',
            severity: 'fail',
            note: 'Stance: 3/5 spoken verdict lines (60%) — Verdict (5-point, longer spoken lines) floor is 80%.',
          },
        ],
      },
      stance: { verdictPoints: 3, totalPoints: 5, ratio: 0.6, passed: false },
    } as never;
    const reason = stanceBelowFloorBlockReason({ rapidList });
    assert.match(reason ?? '', /Stance floor not met \(verdicts 3\/5\)/);
    assert.match(reason ?? '', /blocked_failed_format/);

    assert.equal(
      deriveApprovalStatus({
        critiqueVerdict: 'PASS',
        coherencePassed: true,
        pacingPassed: true,
        rapidLintPassed: false,
      }),
      'blocked_failed_format'
    );

    const baseRun = {
      decision: 'made',
      approvalStatus: 'blocked_failed_format',
      critique: { verdict: 'PASS' },
      coherenceLint: { allPassed: true, failedRules: [], checkedAt: new Date().toISOString(), scenes: [{ sceneNumber: 1, passed: true, results: (['L1','L2','L3','L4','L5','L6','T1','C1'] as const).map((rule) => ({ rule, passed: true, status: 'pass' as const, reason: 'checked' })) }] },
      pacingAcceptance: { passed: true, avgSceneSec: 2.4, toleranceSec: [2.2, 2.6] },
      hookScore: { score: 8, hookAppearsInFirst3Sec: true },
      selectedThumbnailId: 'thumb-1',
      rapidList,
    } as never;
    const gate = canApproveReel(baseRun);
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? '', /Stance: 3\/5/);

    // Earlier critique failure must not mask the stance gate.
    const critiqueFail = canApproveReel({
      ...(baseRun as object),
      critique: { verdict: 'FAIL' },
      approvalStatus: 'blocked_failed_critique',
    } as never);
    assert.equal(critiqueFail.allowed, false);
    assert.match(critiqueFail.reason ?? '', /Failed Stranger Critique/);
    assert.match(critiqueFail.reason ?? '', /Stance floor not met \(verdicts 3\/5\)/);
  });

  it('pipeline wiring: allocator spends, fallback card, summary, approval derivation', () => {
    const pipeline = fs.readFileSync(
      path.join(process.cwd(), 'server/geminiPipeline.ts'),
      'utf8'
    );
    assert.match(pipeline, /createGuardedRepairAllocator\(/); // batch30 strict allocator wiring
    assert.match(pipeline, /repairAllocator\.trySpend\('originality'\)/);
    assert.match(pipeline, /repairAllocator\.trySpend\('stance'\)/);
    assert.match(pipeline, /repairAllocator\.trySpend\('first_second'\)/);
    assert.match(pipeline, /repairAllocator\.summary\(\)/);
    assert.match(pipeline, /firstSecondHookCardPlan = firstSecond\.fallback\?\.hookCardPlan/);
    assert.match(pipeline, /First-second fallback enforcement applied/);
    assert.match(pipeline, /enforced hook card superseded by/);
    assert.match(pipeline, /Stance below floor end-to-end/);
    assert.match(pipeline, /approvalStatus: deriveApprovalStatus\(/);
  });
});
