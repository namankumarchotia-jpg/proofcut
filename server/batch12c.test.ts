import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditFirstSecondStake,
  repairFirstSecondStake,
} from '../src/lib/firstSecondStake';

// Batch 12 lane C: final first-second triple-stake audit + one-call repair.
// Fixtures are test shapes in the B10 finance mould, not live scripts.
const BUYER_DETAIL =
  'I kept 40,000 rupees idle in my savings account for two years and earned 1,600 rupees interest.';

// Stakeful hook text masking a generic spoken line + generic visual:
// the tournament scores candidate units, but the winner swap carries only
// hook text into scene 1 — this is the triple that actually renders.
const MASKED = {
  hook: '40,000 rupees sat idle',
  scene: {
    voiceoverLine: 'Inflation reduces purchasing power over time.',
    onScreenCaption: 'savings basics explained',
    visualDescription: 'A person thinking about money at home',
  },
};

const ALL_PASS = {
  hook: '5 reasons 40,000 rupees idle',
  scene: {
    voiceoverLine: 'Your savings are quietly losing.',
    onScreenCaption: '40,000 idle',
    visualDescription: 'Close-up hand flipping savings passbook pages, balance in frame',
  },
};

describe('batch12c first-second triple-stake audit', () => {
  it('catches the masked-channel failure: stakeful hook, generic spoken + visual', () => {
    const audit = auditFirstSecondStake(MASKED);
    assert.equal(audit.passed, false);
    assert.deepEqual(audit.failing, ['spoken', 'visual']);
    // On-screen passes via hook text alone — disclosed which surface.
    const onScreen = audit.channels.find((c) => c.channel === 'onScreen')!;
    assert.equal(onScreen.pass, true);
    assert.match(onScreen.evidence, /via hook text/);
    for (const c of audit.channels.filter((x) => !x.pass)) {
      assert.ok(c.directive.length > 20, `${c.channel} carries a repair directive`);
    }
  });

  it('passes when every channel carries its own stake (B10 shape)', () => {
    const audit = auditFirstSecondStake(ALL_PASS);
    assert.equal(audit.passed, true, JSON.stringify(audit.channels, null, 2));
    assert.deepEqual(audit.failing, []);
  });

  it('generic numbered hook + generic caption fails on-screen (form is not stake)', () => {
    const audit = auditFirstSecondStake({
      hook: '5 reasons your savings lose value',
      scene: { ...ALL_PASS.scene, onScreenCaption: 'savings tips' },
    });
    assert.deepEqual(audit.failing, ['onScreen']);
  });

  it('enemy/myth spoken line passes on contrast, not only on amount', () => {
    const audit = auditFirstSecondStake({
      hook: ALL_PASS.hook,
      scene: { ...ALL_PASS.scene, voiceoverLine: 'Banks count on you doing nothing.' },
    });
    assert.equal(audit.channels.find((c) => c.channel === 'spoken')!.pass, true);
  });

  it('hook card visual passes as a card, never claimed as footage', () => {
    const audit = auditFirstSecondStake({ ...MASKED, visualKind: 'hook_card' });
    const visual = audit.channels.find((c) => c.channel === 'visual')!;
    assert.equal(visual.pass, true);
    assert.match(visual.evidence, /designed hook card/);
    assert.match(visual.evidence, /not as footage/);
  });
});

describe('batch12c bounded repair (one provider call, quota first)', () => {
  it('already passing: no provider call, no quota spend', async () => {
    let calls = 0;
    let spends = 0;
    const result = await repairFirstSecondStake({
      ...ALL_PASS,
      provider: async () => { calls += 1; return {}; },
      trySpendQuota: () => { spends += 1; return { allowed: true, disclosure: 'x' }; },
    });
    assert.equal(result.skippedReason, 'already_passing');
    assert.equal(calls, 0);
    assert.equal(spends, 0);
    assert.equal(result.after.passed, true);
  });

  it('repairs only failing channels in one call and re-audits with the same gate', async () => {
    let calls = 0;
    let spendBeforeCall = false;
    let spent = false;
    const result = await repairFirstSecondStake({
      ...MASKED,
      buyerDetail: BUYER_DETAIL,
      maxSpokenWords: 9,
      trySpendQuota: () => { spent = true; return { allowed: true, disclosure: 'generation lane 3/7' }; },
      provider: async (req) => {
        calls += 1;
        spendBeforeCall = spent;
        assert.deepEqual(req.failing, ['spoken', 'visual']);
        assert.match(req.prompt, /FAILING spoken/);
        assert.match(req.prompt, /FAILING visual/);
        assert.doesNotMatch(req.prompt, /FAILING onScreen/);
        return {
          voiceoverLine: 'Stop calling idle savings safe.',
          visualDescription: 'Close-up hand flipping the savings passbook, idle balance in frame',
          // Passing channel must be ignored even if the provider sends it.
          onScreenCaption: 'totally new caption here',
        };
      },
    });
    assert.equal(calls, 1);
    assert.equal(spendBeforeCall, true);
    assert.deepEqual(result.acceptedChannels, ['spoken', 'visual']);
    assert.equal(result.after.passed, true);
    assert.equal(result.scene.onScreenCaption, MASKED.scene.onScreenCaption);
    assert.ok(result.disclosures.some((d) => /passing onScreen channel; ignored/.test(d)));
  });

  it('quota denied: provider never called, failure disclosed not relabelled', async () => {
    let calls = 0;
    const result = await repairFirstSecondStake({
      ...MASKED,
      provider: async () => { calls += 1; return {}; },
      trySpendQuota: () => ({ allowed: false, disclosure: 'generation lane cap spent; reserve preserved' }),
    });
    assert.equal(calls, 0);
    assert.equal(result.skippedReason, 'quota_denied');
    assert.equal(result.after.passed, false);
    assert.deepEqual(result.scene, MASKED.scene);
    assert.ok(result.disclosures.some((d) => /critique reserve preserved/.test(d)));
  });

  it('no quota gate supplied: repair not attempted', async () => {
    let calls = 0;
    const result = await repairFirstSecondStake({
      ...MASKED,
      provider: async () => { calls += 1; return {}; },
    });
    assert.equal(calls, 0);
    assert.equal(result.skippedReason, 'no_quota_gate');
  });

  it('rejects invented figures and licence claims; batch13 fallback then enforces from buyer detail', async () => {
    const result = await repairFirstSecondStake({
      ...MASKED,
      buyerDetail: BUYER_DETAIL,
      trySpendQuota: () => ({ allowed: true, disclosure: 'generation lane 3/7' }),
      provider: async () => ({
        // Invents a figure not in hook/scene/buyer detail.
        voiceoverLine: 'Stop losing ninety thousand rupees yearly.',
        // Claims provenance a shot brief cannot claim.
        visualDescription: 'Licensed stock footage of a hand flipping the savings passbook',
      }),
    });
    assert.deepEqual(result.acceptedChannels, []);
    // Provider text is discarded whole; batch 13 enforcement then
    // applies the buyer-verbatim fallback instead of shipping generic.
    assert.doesNotMatch(result.scene.voiceoverLine, /ninety thousand/);
    assert.match(result.scene.voiceoverLine, /forty thousand rupees idle/i);
    assert.equal(result.scene.visualDescription, MASKED.scene.visualDescription);
    assert.ok(result.fallback?.hookCardPlan, 'visual enforced as hook card');
    assert.equal(result.after.passed, true);
    assert.ok(result.disclosures.some((d) => /spoken rewrite rejected.*invents/.test(d)));
    assert.ok(result.disclosures.some((d) => /visual rewrite rejected.*provenance/.test(d)));
    assert.ok(result.disclosures.some((d) => /fallback enforcement.*spoken line set to the buyer's own/.test(d)));
  });

  it('rejects a rewrite that drops the buyer detail from the script', async () => {
    const scene = {
      // Buyer figure present (spelled) but the line itself carries no
      // stake marker, so spoken is the failing channel.
      voiceoverLine: 'Forty thousand rupees sat in the account.',
      onScreenCaption: 'savings basics explained',
      visualDescription: ALL_PASS.scene.visualDescription,
    };
    const result = await repairFirstSecondStake({
      hook: 'Stop calling idle savings safe',
      scene,
      buyerDetail: BUYER_DETAIL,
      restOfScriptTexts: ['A generic second point about habits.'],
      trySpendQuota: () => ({ allowed: true, disclosure: 'generation lane 3/7' }),
      provider: async () => ({
        voiceoverLine: 'Stop calling idle savings safe.',
      }),
    });
    // The rewrite passes the stake audit on its own but would erase the
    // only appearance of the buyer figure, so it is rejected; batch 13
    // fallback then enforces a buyer-verbatim spoken line instead.
    assert.notEqual(result.scene.voiceoverLine, 'Stop calling idle savings safe.');
    assert.match(result.scene.voiceoverLine, /forty thousand rupees idle/i);
    assert.deepEqual(result.acceptedChannels, []);
    assert.ok(result.disclosures.some((d) => /buyer detail would no longer appear/.test(d)));
  });

  it('provider error keeps the original scene and discloses', async () => {
    const result = await repairFirstSecondStake({
      ...MASKED,
      trySpendQuota: () => ({ allowed: true, disclosure: 'generation lane 3/7' }),
      provider: async () => { throw new Error('provider 429'); },
    });
    assert.equal(result.skippedReason, 'provider_error');
    assert.equal(result.providerCalls, 1);
    assert.deepEqual(result.scene, MASKED.scene);
  });
});
