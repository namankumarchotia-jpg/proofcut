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
  it('word budget 30s', () => { assert.deepEqual(spokenWordBudget(30),{min:66,max:75}); });
  it('beat sheet + structures', () => { assert.equal(beatSheet('pas',30)[0].tag,'loop-open'); assert.equal(beatSheet('map',30).length,6); });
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
