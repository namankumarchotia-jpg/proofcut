// Batch 111 owner fixes (batch110 hunt #1-#4): screened set
// (secret/token label+code squashed/leet, spelled + digit-script
// phone, guaranteeing, cl34red clearance, disregard/forget/
// override injection) withheld/flagged at source in brainRules,
// approvalIntegrity, critiqueRules and referenceReel; getters
// fail closed generic; benign bare secret/token noun prose and
// clean CC-BY licence verbatim still pass (never cleared).
// In-memory only, fake numbers/phones; no network, provider,
// real store/ledger/media, nothing published.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  brainPromptBlock, brainTextBlocked, selectBrainPlan,
} from './brainRules';
import {
  agencyClipApprovalContent, agencyDecisionGate,
  auditFingerprintSafety, reelRunApprovalContent,
  uploadReelApprovalContent,
} from './approvalIntegrity';
import {
  buildTechnicalChecks, classifyCritiqueOutcome,
  evaluateStrangerCritique, shouldPassToday, unavailableCritique,
} from './critiqueRules';
import {
  auditRecreation, buyerFigureTokens, extractReferenceStructure,
  licenceCapsCommercial, planRecreation,
} from './referenceReel';

const PHONE = '9876543210';
const BAD = [
  'secret_hunter2 drains cash',
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  'call ৯৮৭৬৫৪৩২১০ drains cash',
];
const BENIGN = [
  'the secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
];
const noEcho = (r: unknown): void => {
  const text = typeof r === 'string' ? r : JSON.stringify(r);
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
  for (const b of BAD) assert.ok(!text.includes(b), b);
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return base;
};

test('batch111 brainRules: screened flagged/withheld everywhere, benign steers, forged plan vocabulary-checked, getter generic', () => {
  for (const b of BAD) {
    assert.equal(brainTextBlocked(b), true, b);
    for (const field of ['topic', 'niche', 'goal', 'referenceFormat']) {
      const plan = selectBrainPlan(
        { topic: 'idle cash', [field]: b } as never);
      assert.ok(
        plan.reasons.some((r) => r.includes('flagged')), `${field} ${b}`);
      noEcho(plan);
    }
    // Screened textAnimation reason alone falls back whole.
    const forged = {
      ...selectBrainPlan({ topic: 'idle cash' }),
      textAnimation: {
        presetId: 'word_stagger', role: 'title', reason: b,
      },
    } as never;
    noEcho(brainPromptBlock(forged));
  }
  for (const b of BENIGN) {
    assert.equal(brainTextBlocked(b), false, b);
    const plan = selectBrainPlan(
      { topic: b, referenceFormat: 'rapid list format' } as never);
    assert.equal(plan.structure, 'format_remix', b);
    assert.ok(!plan.reasons.some((r) => r.includes('flagged')), b);
  }
  // Non-vocabulary forged fields are never quoted to a provider,
  // even when they carry no screened text.
  const nonsense = {
    ...selectBrainPlan({ topic: 'idle cash' }),
    hookFamily: 'banana drains cash',
  } as never;
  assert.ok(!brainPromptBlock(nonsense).includes('banana'));
  // Clean plan prompt unchanged in shape, bounded.
  const clean = brainPromptBlock(selectBrainPlan({ topic: 'idle cash' }));
  assert.match(clean, /ENGINE BRAIN RULES/);
  assert.ok(clean.length < 10_000);
  // Getters: captionMode / hookTriggers element / cta.
  noEcho(selectBrainPlan(getter('captionMode', { topic: 'idle cash' }) as never));
  const triggerGetter = {
    ...selectBrainPlan({ topic: 'idle cash' }),
    hookTriggers: getter('0', { length: 2 }),
  } as never;
  noEcho(brainPromptBlock(triggerGetter));
  noEcho(brainPromptBlock(getter('cta', {
    ...selectBrainPlan({ topic: 'idle cash' }),
  }) as never));
});

test('batch111 approvalIntegrity: screened issues/keys withheld, benign shown, builders + gate getter generic', () => {
  // Benign identifier keys stay readable in audit paths.
  for (const key of ['secretIngredient', 'tokenCount', 'clearedDesk',
    'scene_caption']) {
    const audit = auditFingerprintSafety({ [key]: NaN });
    assert.ok(JSON.stringify(audit).includes(`$.${key}`), key);
  }
  // Spelled-phone underscore key withheld (batch110 fix list).
  const spelledKey = 'call_nine_eight_seven_six_five_four_drains';
  assert.ok(!JSON.stringify(
    auditFingerprintSafety({ [spelledKey]: NaN })).includes(spelledKey));

  const clip = {
    id: 'clip1', clientId: 'c1', platform: 'youtube', sourceUrl: '',
    segmentStartSec: 0, segmentEndSec: 20, caption: 'c',
    descriptionText: 'd', status: 'pending_internal_approval',
    authorizationSnapshot: {
      authorisedBy: 'Creator One', platforms: ['youtube'],
      expiresAt: '2027-06-01',
    },
  } as never;
  const client = {
    name: 'Creator One',
    authorization: {
      authorisedBy: 'Creator One', platforms: ['youtube'],
      expiresAt: '2027-06-01', attestedAt: '2026-12-01T00:00:00Z',
    },
  } as never;
  const gate = (linkedReel: unknown) => agencyDecisionGate({
    clip, client, linkedReel: linkedReel as never,
    actor: 'internal', action: 'approve',
    now: new Date('2026-12-11T12:00:00Z'),
  });
  for (const b of BAD) {
    const r = gate({
      lintPassed: false, blockingIssues: ['caption too long', b],
      status: 'pending_approval',
    });
    assert.equal(r.ok, false, b);
    assert.ok(r.error?.includes('caption too long'), b);
    noEcho(r);
  }
  for (const b of BENIGN) {
    const r = gate({
      lintPassed: false, blockingIssues: [b], status: 'pending_approval',
    });
    assert.ok(r.error?.includes(b), b);
  }
  // Gate getters fail closed generic.
  const getterGate = gate(getter('blockingIssues', {
    lintPassed: false, status: 'pending_approval',
  }));
  assert.equal(getterGate.ok, false); noEcho(getterGate);
  const getterClipGate = agencyDecisionGate({
    clip: getter('platform', {
      status: 'pending_internal_approval',
    }) as never,
    client, linkedReel: {
      lintPassed: true, blockingIssues: [], status: 'pending_approval',
    } as never,
    actor: 'internal', action: 'approve',
    now: new Date('2026-12-11T12:00:00Z'),
  });
  assert.equal(getterClipGate.ok, false); noEcho(getterClipGate);

  // Content builders: unreadable fields read corrupt, no echo.
  const reelContent = reelRunApprovalContent(getter('scenes', {
    title: 't', hook: 'h', caption: 'c', hashtags: [], musicTrack: null,
  }) as never, 'reel_run_v2');
  assert.ok(Number.isNaN(reelContent.scenes as number));
  noEcho(reelContent);
  const uploadContent = uploadReelApprovalContent(getter('title', {
    hook: 'h', scenes: [], licenceNote: 'n', totalDurationSec: 10,
  }) as never, 'upload_reel_v2');
  assert.ok(Number.isNaN(uploadContent.title as number));
  noEcho(uploadContent);
  const agencyContent = agencyClipApprovalContent(
    getter('caption', { clientId: 'c1' }) as never, 'agency_clip_v2');
  assert.ok(Number.isNaN(agencyContent.caption as number));
  noEcho(agencyContent);
});

test('batch111 critiqueRules: screened council cannot pass today, benign council passes, getters generic', () => {
  const council = (argument: string, keyRisk = 'weak hook') => [
    { role: 'Audience Strategist', stance: 'pass', argument, keyRisk },
    { role: 'Voice Editor', stance: 'pass', argument: 'flat', keyRisk },
    { role: 'Cold Skeptic', stance: 'make', argument: 'fresh', keyRisk },
  ] as never;
  for (const b of BAD) {
    assert.equal(shouldPassToday(council(b), false).passToday, false, b);
    assert.equal(
      shouldPassToday(council('stale angle', b), false).passToday,
      false, b);
    noEcho(shouldPassToday(council(b), false));
  }
  for (const b of BENIGN) {
    assert.equal(shouldPassToday(council(b), false).passToday, true, b);
  }
  // Strict-mode skeptic veto on screened argument: no decision.
  const skepticBad = [
    { role: 'Audience Strategist', stance: 'make', argument: 'ok', keyRisk: 'x' },
    { role: 'Voice Editor', stance: 'revise', argument: 'ok', keyRisk: 'x' },
    { role: 'Cold Skeptic', stance: 'pass', argument: BAD[6], keyRisk: 'x' },
  ] as never;
  assert.equal(shouldPassToday(skepticBad, true).passToday, false);

  const scores = {
    hook2SecScore: 9, soundOffReadabilityScore: 9,
    voiceAuthenticityScore: 9, originalityVsSlopScore: 9,
    audioMatchScore: 9, nightComfortScore: 9,
    strangerSummary: 'ok', pictureReview: 'ok', soundReview: 'ok',
    suggestedFix: 'ok', reviewerModel: 'm', singleProviderNotice: 'n',
  };
  assert.equal(evaluateStrangerCritique(scores as never).verdict, 'PASS');
  const getterEval = evaluateStrangerCritique(
    getter('hook2SecScore', { ...scores }) as never);
  assert.equal(getterEval.verdict, 'FAIL'); noEcho(getterEval);
  const getterUnavailable = unavailableCritique(
    getter('reason', { reviewerModel: 'm' }) as never);
  assert.equal(getterUnavailable.verdict, 'FAIL');
  noEcho(getterUnavailable);
  assert.equal(classifyCritiqueOutcome(
    getter('verdict', { overallScore: 9 }) as never), 'blocked');
  const getterTech = buildTechnicalChecks({
    scenes: [getter('onScreenCaption', { durationSec: 3 })],
    hasLicensedMusic: false, usedMaterials: [],
  } as never);
  assert.equal(getterTech.overallPassed, false); noEcho(getterTech);
});

test('batch111 referenceReel: screened detail/audit withheld + reject, benign figures bind, clean CC-BY verbatim never cleared', () => {
  const structure = extractReferenceStructure({
    scenes: [0, 1, 2, 3, 4].map((i) => ({
      startSec: i * 3, endSec: i * 3 + 3, captionText: 'a b c d',
    })),
  } as never);
  assert.equal(structure.ok, true);

  for (const b of BAD) {
    assert.deepEqual(buyerFigureTokens(`${b} loses 500 rupees`), [], b);
    const plan = planRecreation(structure, {
      topic: 'idle cash', detail: `${b} loses 500 rupees`,
    } as never);
    assert.equal(plan.ok, false, b);
    assert.deepEqual(plan.buyerFiguresUsed, [], b);
    noEcho(plan);
  }
  for (const b of BENIGN) {
    assert.deepEqual(
      buyerFigureTokens(`${b} loses 500 rupees`), ['500 rupees'], b);
    const plan = planRecreation(structure, {
      topic: 'idle cash', detail: `${b} loses 500 rupees monthly`,
    } as never);
    assert.equal(plan.ok, true, b);
  }
  // Established batch59 semantics: ASCII phone span excised,
  // clean figure elsewhere still binds.
  assert.deepEqual(
    buyerFigureTokens(`call ${PHONE} paid 5000 rent`), ['5000']);

  // Clean CC-BY licence stays verbatim (never "cleared").
  assert.equal(licenceCapsCommercial('CC-BY 4.0'), false);
  const cleanPlan = planRecreation(structure, {
    topic: 'idle cash', detail: 'idle cash loses 500 rupees monthly',
    footageSlots: [{
      id: 'slot1', rung: 'creator', title: 'desk', source: 'creator',
      licence: 'CC-BY 4.0', commercialAllowed: true,
    }],
  } as never);
  assert.equal(cleanPlan.ok, true);
  assert.equal(cleanPlan.scenes[0]?.visual.licence, 'CC-BY 4.0');
  assert.ok(!JSON.stringify(cleanPlan).includes('cleared'));
  const cleanAudit = auditRecreation(
    structure, cleanPlan, 'idle cash loses 500 rupees monthly');
  assert.notEqual(cleanAudit.verdict, 'reject');
  assert.ok(cleanAudit.transformationCredit
    .some((c) => c.includes('idle cash')));

  // Forged screened caption/topic/figures/instruction reject.
  for (const b of BAD) {
    const forged = JSON.parse(JSON.stringify(cleanPlan)) as
      Record<string, unknown>;
    forged.topic = b;
    forged.buyerFiguresUsed = [b];
    const scenes = forged.scenes as Array<Record<string, unknown>>;
    scenes[0].captionText = b;
    const visual = scenes[0].visual as Record<string, unknown>;
    visual.isPlaceholder = true;
    visual.placeholderInstruction = b;
    const audit = auditRecreation(structure, forged as never, b);
    assert.equal(audit.verdict, 'reject', b);
    assert.equal(audit.blocked, true, b);
    noEcho(audit);
  }

  // Getters fail closed generic.
  noEcho(extractReferenceStructure(getter('scenes') as never));
  const getterDetailPlan = planRecreation(
    structure, getter('detail', { topic: 'idle cash' }) as never);
  noEcho(getterDetailPlan);
  const getterAudit = auditRecreation(
    structure,
    getter('topic', JSON.parse(JSON.stringify(cleanPlan))) as never,
    'idle cash loses 500 rupees monthly');
  noEcho(getterAudit);
});
