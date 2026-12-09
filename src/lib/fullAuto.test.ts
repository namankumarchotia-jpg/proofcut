import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildNicheSignals,
  chooseFullAutoConcept,
  fullAutoMakeReelPayload,
  nextFullAutoConcept,
} from './fullAuto';
import { listDistilledStyles } from './distilledStyles';

describe('Full Auto concept engine', () => {
  it('is deterministic for a seed and decides every creative field', () => {
    const a = chooseFullAutoConcept({ seed: 42 });
    const b = chooseFullAutoConcept({ seed: 42 });
    assert.deepEqual(a, b);
    for (const field of [a.niche, a.topic, a.hook, a.themeId, a.learnedStyleId, a.formatId, a.karaokeStyle, a.musicDirection]) {
      assert.ok(field.length > 0);
    }
    assert.ok(a.pacingSecondsPerScene >= 1.4 && a.pacingSecondsPerScene <= 5);
    assert.ok(a.sceneCount >= 5 && a.sceneCount <= 14);
    assert.ok(a.hook.split(/\s+/).length <= 9);
    assert.ok(a.effects.length >= 1);
  });

  it('uses only repo evidence: 47 profiles, no health niche invented', () => {
    const signals = buildNicheSignals();
    assert.equal(signals.reduce((sum, s) => sum + s.n, 0), 47);
    assert.equal(listDistilledStyles().length, 47);
    assert.ok(!signals.some((s) => /health|huberman/i.test(s.niche)));
    for (let seed = 1; seed <= 60; seed++) {
      const concept = chooseFullAutoConcept({ seed });
      assert.ok(!/health|huberman/i.test(concept.niche));
      assert.ok(concept.evidence.length >= 2);
      assert.ok(concept.evidence[0].sampleSize !== null && concept.evidence[0].sampleSize >= 1);
      assert.match(concept.evidence[0].detail, /Internal measured data/);
      assert.doesNotMatch(concept.directive, /trending now|going viral|million views/i);
    }
  });

  it('trendsetter slot is roughly 1 in 5 and labelled as an experiment', () => {
    let trendsetters = 0;
    for (let seed = 1; seed <= 100; seed++) {
      if (chooseFullAutoConcept({ seed }).mode === 'trendsetter-experiment') trendsetters++;
    }
    assert.ok(trendsetters >= 10 && trendsetters <= 32, `trendsetters=${trendsetters}/100`);

    const experiment = chooseFullAutoConcept({ seed: 3, forceMode: 'trendsetter-experiment' });
    assert.ok(experiment.trendsetter);
    assert.match(experiment.trendsetter.hypothesis, /experiment/i);
    assert.match(experiment.trendsetter.hypothesis, /no evidence claim/i);
    assert.ok(experiment.trendsetter.successCriteria.length >= 2);

    const following = chooseFullAutoConcept({ seed: 3, forceMode: 'trend-following' });
    assert.equal(following.trendsetter, null);
  });

  it('brain suggestion always carries rationale, execution honesty and evidence', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) {
      const { brainSuggestion } = chooseFullAutoConcept({ seed });
      kinds.add(brainSuggestion.kind);
      assert.ok(brainSuggestion.title.length > 0);
      assert.ok(brainSuggestion.rationale.length > 0);
      assert.ok(['implemented', 'partial', 'recorded-only'].includes(brainSuggestion.execution));
      if (brainSuggestion.execution === 'recorded-only') {
        assert.match(brainSuggestion.executionNote, /Recorded in the plan\/directive only/);
      }
      assert.ok(brainSuggestion.evidence.source.length > 0);
    }
    assert.ok(kinds.size >= 3, `brain kinds seen: ${[...kinds].join(',')}`);
  });

  it('approval gate unchanged: draft only, human approval, auto-publish off', () => {
    const concept = chooseFullAutoConcept({ seed: 7 });
    assert.deepEqual(concept.approval, {
      draftOnly: true,
      humanApprovalRequired: true,
      autoPublish: false,
    });
    assert.match(concept.directive, /human approval required/i);
    assert.match(concept.directive, /auto-publish OFF/);
    const payload = fullAutoMakeReelPayload(concept);
    assert.equal(payload.topic, concept.topic);
    assert.equal(payload.learnedStyleId, concept.learnedStyleId);
    assert.equal(payload.themeId, concept.themeId);
    assert.equal(payload.targetPacingSec, concept.pacingSecondsPerScene);
    assert.ok(!('autoPublish' in payload));
  });

  it('optional broad goal steers the pick; regenerate avoids the same niche', () => {
    const goalConcept = chooseFullAutoConcept({ seed: 11, goal: 'something funny comedy sketch' });
    assert.equal(goalConcept.goal, 'something funny comedy sketch');
    assert.match(goalConcept.why[0], /steered the pick/);

    const first = chooseFullAutoConcept({ seed: 5 });
    const next = nextFullAutoConcept(first);
    assert.notEqual(next.niche, first.niche);
    assert.notEqual(next.seed, first.seed);
  });
});
