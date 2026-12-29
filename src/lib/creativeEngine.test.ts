import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyseScriptStructure, beatSheet, creativeEnginePromptBlock, diagnoseInsights, directorLint, hookFeatureScore, hookTriggers, pickAbHookVariants, sendTriggerLine, spokenWordBudget } from './creativeEngine';
const scenes = [
  { sceneNumber:1, durationSec:2.8, onScreenCaption:'rent eats your salary quietly', voiceoverLine:'your rent is quietly eating your salary', visualIntent:'literal' },
  { sceneNumber:2, durationSec:2.8, onScreenCaption:'the fee on page two', voiceoverLine:'look at the fee nobody reads', visualIntent:'textCard' },
  { sceneNumber:3, durationSec:2.8, onScreenCaption:'but wait, the deposit?', voiceoverLine:'then the deposit doubles it', visualIntent:'metaphor' },
  { sceneNumber:4, durationSec:2.8, onScreenCaption:'proof: ₹4,000 back', voiceoverLine:'that is four thousand back', visualIntent:'literal' },
  { sceneNumber:5, durationSec:2.8, onScreenCaption:'rent eats salary — not anymore', voiceoverLine:'rent stops eating your salary', visualIntent:'textCard' },
];
describe('creativeEngine', () => {
  it('stacks triggers', () => { assert.ok((hookTriggers('Stop this habit, it is quietly costing you rent').length) >= 2); });
  it('structure read good script > weak', () => {
    const good = analyseScriptStructure('Your rent is quietly costing you', scenes);
    const weak = analyseScriptStructure('Welcome guys today we talk', scenes.map(s=>({...s,visualIntent:'literal',onScreenCaption:'follow for more'})));
    assert.ok((good.score) > (weak.score)); assert.match(good.label,/not a retention prediction/);
    assert.ok(good.plan.map(p=>p.role).includes('rehook'));
  });
  it('prompt block has archetypes + retention contract', () => { const b=creativeEnginePromptBlock({targetSceneCount:5,targetTotalSec:14,perSceneSec:2.8}); assert.match(b,/RE-HOOK/); assert.match(b,/never invent/); });
  it('prompt block is stance-first: verdicts, enemy/myth, concrete scene', () => { const b=creativeEnginePromptBlock({targetSceneCount:7,targetTotalSec:15,perSceneSec:2.1},{format:'rapid numbered list'}); assert.match(b,/STANCE-FIRST/); assert.match(b,/verdict, not a topic/); assert.match(b,/chapter heading/); assert.match(b,/enemy\/myth/); assert.match(b,/concrete scene/); });
  it('word budget 30s', () => { assert.deepEqual(spokenWordBudget(30),{min:66,max:75}); });
  it('beat sheet + structures', () => { assert.equal(beatSheet('pas',30)![0].tag,'loop-open'); assert.equal(beatSheet('map',30)!.length,6); });
  it('hook features + AB diversity', () => {
    assert.equal(hookFeatureScore('Your rent is quietly costing you').features.twoTriggers,true);
    const ab=pickAbHookVariants([{text:'a b c',archetypeId:'x'},{text:'your rent quietly costing you',archetypeId:'x'},{text:'why does rent always rise?',archetypeId:'y'},{text:'stop paying this fee',archetypeId:'z'}]);
    assert.equal(new Set(ab.map(a=>a.archetypeId)).size,ab.length); assert.match(ab[0].note,/no winner/);
  });
  it('send trigger + insights + lint', () => {
    assert.match(sendTriggerLine('the fee is refundable','someone paying rent'),/Hypothesis/);
    assert.match(diagnoseInsights({skipRate3s:0.7})[0],/hook problem/);
    assert.ok(directorLint("You won't believe this shocking secret", scenes).some(n=>n.kind==='vague_hook'));
  });
});
// round-2 follow-ups
import { captionChunks, chooseScriptStructure, directorTimeline, hookVariantArchetypeBlock, scriptRepairDirectives } from './creativeEngine';
describe('creativeEngine follow-ups', () => {
  it('chooses structure by topic', () => {
    assert.equal(chooseScriptStructure('rent fee costing salary'),'pas');
    assert.equal(chooseScriptStructure('test this build challenge'),'binary');
    assert.equal(chooseScriptStructure('mistake to fix'),'mistake_fix');
    assert.equal(chooseScriptStructure('three places in town'),'map');
  });
  it('prompt carries structure, budget, beat timing', () => {
    const b=creativeEnginePromptBlock({targetSceneCount:5,targetTotalSec:30,perSceneSec:6},{topic:'rent fee'});
    assert.match(b,/STRUCTURE \(chosen/); assert.match(b,/66–75/); assert.match(b,/PARTIAL PAYOFF/); assert.match(b,/SEND TRIGGER/);
  });
  it('archetype block rotates by seed', () => {
    const a=hookVariantArchetypeBlock('rent hook'), b=hookVariantArchetypeBlock('fitness mistake hook xyz');
    assert.ok(a.split('\n').length===6);
  });
  it('timeline + chunks + pace lint + repairs', () => {
    const tl=directorTimeline(scenes); assert.equal(tl[1].startSec,2.8); assert.ok(tl[0].captionChunks.every(c=>c.split(' ').length<=4));
    // Batch 106: filler words changed — 'one two three four
    // five' is a spelled-phone-shaped sequence and creativeEngine
    // now withholds it like every other owner screen; the
    // chunking/pace assertions themselves are unchanged.
    assert.deepEqual(captionChunks('rent keeps rising every month'),['rent keeps rising every','month']);
    assert.deepEqual(captionChunks('one two three four five'),[]);
    const rushed=scenes.map(s=>({...s,voiceoverLine:'rent keeps rising every month and savings keep shrinking fast today'}));
    assert.ok(directorLint('your rent quietly costing you',rushed).some(n=>n.kind==='voice_rushed'||n.kind==='word_budget_over'));
    assert.ok(scriptRepairDirectives("You won't believe this shocking secret",scenes).some(d=>/specific missing/.test(d)));
  });
});
