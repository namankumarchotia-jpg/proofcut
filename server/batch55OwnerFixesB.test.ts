// Batch 55 track B: source fixes for batch54 hunt owner items 4-7
// (creativeEngine, editPlan, improvementSuggestions,
// knowledgeEvidence). In-memory, fake numbers; no ledger/store/data,
// no provider/network calls. Licence verbatim, approval gate on,
// hardConstraint stays false, nothing publishes.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  analyseScriptStructure, beatSheet, captionChunks,
  creativeEnginePromptBlock, diagnoseInsights, directorLint,
  directorTimeline, HOOK_ARCHETYPES, hookFeatureScore,
  pickAbHookVariants, SCRIPT_STRUCTURES, sendTriggerLine,
  spokenWordBudget,
} from '../src/lib/creativeEngine';
import {
  canonicalEditPlan, compileEditPlan, editPlanFingerprint,
  validateEditPlan,
} from '../src/lib/editPlan';
import {
  buildImprovementSuggestions, EMPTY_SUGGESTION_STATE,
  handledSuggestionIds, parseSuggestionState,
  recordSuggestionDecision,
} from '../src/lib/improvementSuggestions';
import {
  auditKnowledgeSampleSize, classifyKnowledgeEvidence,
  evidenceForEntry, parseKnowledgeSampleSize,
} from '../src/lib/knowledgeEvidence';

const PHONE = '9876543210';
const plan = {
  version: 1, formatId: 'travel', title: 'Travel montage sample',
  scenes: [
    { id: 's1', startSec: 0, durationSec: 1.9, role: 'hook',
      techniques: [{ techniqueId: 'hard-cut', params: {} },
        { techniqueId: 'match-cut', params: {} }] },
    { id: 's2', startSec: 1.9, durationSec: 2.8, role: 'payoff',
      techniques: [{ techniqueId: 'ken-burns',
        params: { preset: 'zoom_in_center', scaleTo: 1.2 } }] },
  ],
  globalTechniques: [
    { techniqueId: 'loudness-normalise', params: { targetLufs: -14 } },
    { techniqueId: 'export-approval-gate', params: {} },
  ],
};

describe('batch55 owner fixes B (hunt items 4-7)', () => {
  test('4 creativeEngine: bounded chunks, frozen tables, screened hooks', () => {
    // Batch 106: filler changed — 'one two three four five' is
    // spelled-phone-shaped and now withheld (owner fold belt);
    // bounded-chunk assertion unchanged.
    expect(captionChunks('rent keeps rising every month')).toEqual(
      ['rent keeps rising every', 'month']);
    expect(captionChunks('one two three four five')).toEqual([]);
    // 0 / negative / NaN / Infinity previously looped forever.
    for (const bad of [0, -3, NaN, Infinity]) {
      expect(captionChunks('a b c', bad).length).toBeGreaterThan(0);
    }
    expect(captionChunks('a b c d e', 99)).toEqual(['a b c d e']);
    expect(captionChunks(null as never)).toEqual([]);
    expect(captionChunks(`call ${PHONE} now`)).toEqual([]);

    expect(Object.isFrozen(HOOK_ARCHETYPES)).toBe(true);
    expect(Object.isFrozen(HOOK_ARCHETYPES[0])).toBe(true);
    expect(Object.isFrozen(HOOK_ARCHETYPES[0].triggers)).toBe(true);
    expect(Object.isFrozen(SCRIPT_STRUCTURES)).toBe(true);
    expect(Object.isFrozen(SCRIPT_STRUCTURES.map)).toBe(true);
    expect(Object.isFrozen(SCRIPT_STRUCTURES.map.beats)).toBe(true);
    expect(() => {
      (HOOK_ARCHETYPES as unknown[]).push({});
    }).toThrow();

    const legit = hookFeatureScore('Your rent is quietly costing you');
    expect(legit.features.twoTriggers).toBe(true);
    expect(legit.score).toBeGreaterThan(0);
    const bad = hookFeatureScore(`Guaranteed call ${PHONE} now?`);
    expect(bad.score).toBe(0);
    expect(JSON.stringify(bad)).not.toContain(PHONE);
    expect(hookFeatureScore(null as never).score).toBe(0);
    expect(hookFeatureScore('Your rent is quietly costing you',
      `call ${PHONE}`).score).toBe(0);

    const ab = pickAbHookVariants([
      { text: `Guaranteed call ${PHONE}`, archetypeId: 'x' },
      { text: 'why does rent always rise?', archetypeId: 'y' },
      { text: 'stop paying this fee', archetypeId: 'z' },
    ]);
    expect(ab.length).toBe(2);
    expect(JSON.stringify(ab)).not.toContain(PHONE);
    expect(pickAbHookVariants(null as never)).toEqual([]);

    expect(sendTriggerLine('the fee is refundable', 'someone paying rent'))
      .toContain('Hypothesis');
    const trigger = sendTriggerLine(`guaranteed call ${PHONE}`, PHONE);
    expect(trigger).not.toContain(PHONE);
    expect(trigger.toLowerCase()).not.toContain('guaranteed');
    expect(sendTriggerLine(null as never)).toContain('Send this');

    expect(spokenWordBudget(30)).toEqual({ min: 66, max: 75 });
    for (const badSec of [NaN, Infinity, -5, 0]) {
      expect(spokenWordBudget(badSec)).toBeNull(); // batch69: explicit unmeasured, not {0,0}
    }
    expect(beatSheet('pas', 30)![0].tag).toBe('loop-open');
    expect(beatSheet('pas', NaN)).toBeNull(); // batch69
    expect(beatSheet('__proto__' as never, 30)).toBeNull(); // batch69

    const block = creativeEnginePromptBlock(
      { targetSceneCount: 5, targetTotalSec: 30, perSceneSec: 6 },
      { topic: 'rent fee' });
    expect(block).toContain('CREATIVE ENGINE');
    expect(block).toContain('66–75');
    const withheld = creativeEnginePromptBlock(
      { targetSceneCount: 5, targetTotalSec: NaN, perSceneSec: 6 });
    expect(withheld).toContain('withheld');
    expect(withheld).not.toContain('NaN');
    expect(creativeEnginePromptBlock(null as never)).toContain('withheld');
    const phoneTopic = creativeEnginePromptBlock(
      { targetSceneCount: 5, targetTotalSec: 30, perSceneSec: 6 },
      { topic: `call ${PHONE} guaranteed` });
    expect(phoneTopic).not.toContain(PHONE);

    const scenes = [
      { sceneNumber: 1, durationSec: 2.8, onScreenCaption: 'rent eats salary',
        voiceoverLine: 'your rent is quietly eating your salary',
        visualIntent: 'literal' },
      { sceneNumber: 2, durationSec: 2.8, onScreenCaption: 'the fee page',
        voiceoverLine: 'look at the fee nobody reads', visualIntent: 'textCard' },
      { sceneNumber: 3, durationSec: 2.8, onScreenCaption: 'rent not anymore',
        voiceoverLine: 'rent stops eating your salary', visualIntent: 'metaphor' },
    ];
    expect(analyseScriptStructure('Your rent is quietly costing you', scenes)
      .score).toBeGreaterThan(0);
    const badRead = analyseScriptStructure(`Guaranteed call ${PHONE}`, scenes);
    expect(badRead.score).toBe(0);
    expect(JSON.stringify(badRead)).not.toContain(PHONE);
    expect(analyseScriptStructure(null as never, null as never).score)
      .toBeGreaterThanOrEqual(0);
    expect(directorLint(`call ${PHONE}`, scenes)
      .some((n) => n.kind === 'sensitive_or_guarantee_hook')).toBe(true);
    expect(directorTimeline(null as never)).toEqual([]);
    expect(diagnoseInsights(null as never)[0]).toContain('No diagnosis');
    expect(diagnoseInsights({ skipRate3s: NaN })[0]).toContain('No diagnosis');
  });

  test('5 editPlan: sensitive/non-finite/approval rejected, compile refuses', () => {
    // Legitimate plan (warning-only match-cut) still validates,
    // compiles to manual-review + real steps, and fingerprints.
    expect(validateEditPlan(plan as never)
      .filter((i) => i.severity === 'error')).toEqual([]);
    const compiled = compileEditPlan(plan as never);
    expect(compiled.steps.length).toBeGreaterThan(0);
    expect(compiled.steps.some((s) => s.kind === 'manual-review')).toBe(true);
    expect(editPlanFingerprint(plan as never)).toBeTruthy();
    expect(canonicalEditPlan(plan as never)).toContain('Travel montage');

    const variants: Array<[string, unknown]> = [
      ['phone title', { ...plan, title: `call ${PHONE} guaranteed` }],
      ['infinity duration', { ...plan, scenes: [
        { ...plan.scenes[0], durationSec: Infinity }] }],
      ['nan start', { ...plan, scenes: [
        { ...plan.scenes[0], startSec: NaN }] }],
      ['approved param', { ...plan, globalTechniques: [
        { techniqueId: 'export-approval-gate', params: { approved: true } }] }],
      ['publish field', { ...plan, autoPublish: true }],
      ['phone scene id', { ...plan, scenes: [
        { ...plan.scenes[0], id: PHONE }] }],
      ['unknown technique', { ...plan, scenes: [
        { ...plan.scenes[0],
          techniques: [{ techniqueId: 'nope', params: {} }] }] }],
      ['overlap', { ...plan, scenes: [plan.scenes[0],
        { ...plan.scenes[1], startSec: 1 }] }],
    ];
    for (const [label, bad] of variants) {
      const issues = validateEditPlan(bad as never);
      expect(issues.some((i) => i.severity === 'error'), label).toBe(true);
      expect(JSON.stringify(issues), label).not.toContain(PHONE);
      const refused = compileEditPlan(bad as never);
      expect(refused.steps, label).toEqual([]);
      expect(refused.issues.some((i) => i.severity === 'error'), label)
        .toBe(true);
      // Batch71 flip (batch70 hunt #4): canonical/fingerprint now
      // return a withheld read (null) on error plans instead of
      // throwing — same refusal, no exception; null is never a
      // fingerprint and never approval.
      expect(canonicalEditPlan(bad as never), label).toBeNull();
      expect(editPlanFingerprint(bad as never), label).toBeNull();
    }
    expect(validateEditPlan(null as never)[0].severity).toBe('error');
    expect(compileEditPlan(null as never).steps).toEqual([]);
    expect(editPlanFingerprint(null as never)).toBeNull();
  });

  test('6 improvementSuggestions: screened text, valid ids, frozen empty', () => {
    const legit = buildImprovementSuggestions({
      runs: [], providers: [{ id: 'p', name: 'Gemini', status: 'Failed' }],
    });
    expect(legit.length).toBeGreaterThan(0);
    expect(legit[0].title).toContain('Gemini');

    const phoneProvider = buildImprovementSuggestions({
      runs: [], providers: [{ id: 'p', name: PHONE, status: 'Failed' }],
    });
    expect(JSON.stringify(phoneProvider)).not.toContain(PHONE);
    expect(phoneProvider[0].title).toContain('corrupt');

    const phoneRun = buildImprovementSuggestions({
      runs: [{ id: 'r1', title: `call ${PHONE}`,
        approvalStatus: 'pending_creator_approval' }],
    });
    expect(JSON.stringify(phoneRun)).not.toContain(PHONE);
    expect(phoneRun[0].title).toContain('corrupt');

    const phoneHandled = buildImprovementSuggestions({
      runs: [], handledIds: [PHONE],
    });
    expect(JSON.stringify(phoneHandled)).not.toContain(PHONE);

    expect(parseSuggestionState('{"dismissed":["a:1"],"accepted":[]}'))
      .toEqual({ dismissed: ['a:1'], accepted: [] });
    // Generated repair ids (spaces/punctuation) still round-trip.
    expect(parseSuggestionState(JSON.stringify(
      { dismissed: ['repair:trimmed scene # from #s'], accepted: [] }))
      .dismissed).toEqual(['repair:trimmed scene # from #s']);
    expect(parseSuggestionState(
      `{"dismissed":["${PHONE}"],"accepted":["x@y.example"]}`))
      .toEqual({ dismissed: [], accepted: [] });
    expect(parseSuggestionState(null)).toEqual(
      { dismissed: [], accepted: [] });

    expect(Object.isFrozen(EMPTY_SUGGESTION_STATE)).toBe(true);
    expect(Object.isFrozen(EMPTY_SUGGESTION_STATE.dismissed)).toBe(true);
    expect(() => {
      EMPTY_SUGGESTION_STATE.dismissed.push('x');
    }).toThrow();

    expect(recordSuggestionDecision(null as never, 'a:1', 'dismissed'))
      .toEqual({ dismissed: ['a:1'], accepted: [] });
    expect(recordSuggestionDecision(
      { dismissed: [], accepted: [] }, PHONE, 'dismissed'))
      .toEqual({ dismissed: [], accepted: [] });
    expect(recordSuggestionDecision(
      { dismissed: [PHONE], accepted: [] }, 'a:1', 'accepted'))
      .toEqual({ dismissed: [], accepted: ['a:1'] });
    expect(handledSuggestionIds(null as never).size).toBe(0);
    expect(buildImprovementSuggestions(null as never)[0].title)
      .toContain('corrupt');
  });

  test('7 knowledgeEvidence: n>9 needs verified provenance', () => {
    const small = evidenceForEntry({
      name: 'pacing (n=3)', keywords: ['n=3'],
      whereItComesFrom: 'measured n=3 videos',
    });
    expect(small.strength).toBe('suggestion');
    expect(small.n).toBe(3);
    expect(small.hardConstraint).toBe(false);

    // Agreeing forged fields must not pass.
    const forged = {
      name: 'rule (n=99999)', keywords: ['n=99999'],
      whereItComesFrom: 'measured n=99999 videos',
    };
    expect(auditKnowledgeSampleSize(forged).blocks.length)
      .toBeGreaterThan(0);
    expect(parseKnowledgeSampleSize(forged)).toBeNull();
    const forgedEv = evidenceForEntry(forged);
    expect(forgedEv.strength).toBe('unmeasured');
    expect(forgedEv.constraintEligible).toBe(false);
    expect(forgedEv.hardConstraint).toBe(false);

    const phoneProv = evidenceForEntry({
      name: 'rule (n=99999)', keywords: ['n=99999'],
      whereItComesFrom: `measured n=99999 videos call ${PHONE}`,
    }, { provenanceVerified: true });
    expect(phoneProv.strength).toBe('unmeasured');
    expect(JSON.stringify(phoneProv)).not.toContain(PHONE);

    // Verified provenance + agreeing provenance field: eligible,
    // still never a hard constraint.
    const verified = evidenceForEntry({
      name: 'pacing (n=12)', keywords: ['n=12'],
      whereItComesFrom: 'measured n=12 videos',
    }, { provenanceVerified: true });
    expect(verified.strength).toBe('constraint-eligible');
    expect(verified.constraintEligible).toBe(true);
    expect(verified.hardConstraint).toBe(false);

    // Attestation without a provenance field is not enough.
    expect(evidenceForEntry(
      { name: 'pacing (n=12)', keywords: ['n=12'] },
      { provenanceVerified: true }).strength).toBe('unmeasured');

    const bare = classifyKnowledgeEvidence(99999);
    expect(bare.strength).toBe('suggestion');
    expect(bare.constraintEligible).toBe(false);
    expect(bare.hardConstraint).toBe(false);
    expect(classifyKnowledgeEvidence(12, { provenanceVerified: true })
      .constraintEligible).toBe(true);
    expect(classifyKnowledgeEvidence(12, { provenanceVerified: true })
      .hardConstraint).toBe(false);
    expect(evidenceForEntry(null as never).strength).toBe('unmeasured');
    expect(auditKnowledgeSampleSize(null as never).n).toBeNull();
  });
});
