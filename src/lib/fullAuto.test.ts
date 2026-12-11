import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildNicheSignals,
  chooseFullAutoConcept,
  fullAutoMakeReelPayload,
  nextFullAutoConcept,
  topicKeywords,
  articleFor,
} from './fullAuto';
import { TECHNIQUE_BY_ID } from '../data/editingTaxonomy';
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

  it('uses only repo evidence: 62 profiles, health n=1 thin only', () => {
    const signals = buildNicheSignals();
    assert.equal(signals.reduce((sum, s) => sum + s.n, 0), 62);
    assert.equal(listDistilledStyles().length, 62);
    const health = signals.find((s) => /health/i.test(s.niche));
    assert.equal(health?.n, 1); // one 35s Huberman short; original missing
    for (let seed = 1; seed <= 60; seed++) {
      const concept = chooseFullAutoConcept({ seed });
      if (/health/i.test(concept.niche)) {
        // n=1 thin evidence must be labelled; no health-strength claim.
        assert.equal(concept.evidence[0].sampleSize, 1);
        assert.match(concept.evidence[0].detail, /Thin standalone evidence \(n=1\)/);
        assert.doesNotMatch(concept.directive, /clinically|proven to|boosts|cures/i);
      }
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

  it('hooks name the topic, stay within nine words, never generic filler', () => {
    const banned = [
      'this changes everything you thought',
      'stop scrolling for this one',
      'nobody tells you this part',
      'watch what happens next',
      'you have been doing this wrong',
    ];
    for (let seed = 1; seed <= 200; seed++) {
      const concept = chooseFullAutoConcept({ seed });
      assert.ok(concept.hook.split(/\s+/).length <= 9, `seed ${seed}: ${concept.hook}`);
      assert.ok(!banned.includes(concept.hook.toLowerCase()), `seed ${seed}: ${concept.hook}`);
      const keywords = topicKeywords(concept.topic);
      const hits = keywords.filter((w) => concept.hook.toLowerCase().includes(w));
      assert.ok(hits.length >= 2, `seed ${seed}: hook "${concept.hook}" vs topic "${concept.topic}"`);
    }
    // Live defect regression: Dating / green flags once shipped with a
    // generic hook that never mentioned the topic.
    const dating = chooseFullAutoConcept({ seed: 11, goal: 'dating relationships green flags' });
    assert.equal(dating.topic, 'green flags people overlook');
    assert.match(dating.hook.toLowerCase(), /green flags/);
  });

  it('music direction follows the measured majority and cites both counts', () => {
    const signals = new Map(buildNicheSignals().map((s) => [s.niche, s]));
    for (let seed = 1; seed <= 200; seed++) {
      const concept = chooseFullAutoConcept({ seed });
      const signal = signals.get(concept.niche)!;
      assert.equal(signal.onBeatCount + signal.offBeatCount, signal.n);
      assert.ok(
        concept.musicDirection.includes(`on-beat ${signal.onBeatCount}/${signal.n}`),
        `seed ${seed}: ${concept.musicDirection}`
      );
      assert.ok(
        concept.musicDirection.includes(`off-beat ${signal.offBeatCount}/${signal.n}`),
        `seed ${seed}: ${concept.musicDirection}`
      );
      if (signal.onBeatCount > signal.offBeatCount) {
        assert.match(concept.musicDirection, /cuts on the beat/);
        assert.doesNotMatch(concept.musicDirection, /cuts off-beat/);
      } else if (signal.offBeatCount > signal.onBeatCount) {
        assert.match(concept.musicDirection, /cuts off-beat/);
        assert.doesNotMatch(concept.musicDirection, /cuts on the beat/);
      } else {
        assert.match(concept.musicDirection, /no majority to copy/);
      }
    }
    // Live defect regression: Dating is off-beat 2/3, on-beat 1/3 — the
    // direction must say so, not cite only the minority count.
    const dating = chooseFullAutoConcept({ seed: 11, goal: 'dating relationships green flags' });
    assert.match(dating.musicDirection, /cuts off-beat/);
    assert.match(dating.musicDirection, /off-beat 2\/3, on-beat 1\/3/);
    assert.match(dating.musicDirection, /following the measured majority/);
  });

  it('concept surface is internally consistent (duration, captions, brain, evidence)', () => {
    const signals = new Map(buildNicheSignals().map((s) => [s.niche, s]));
    for (let seed = 1; seed <= 200; seed++) {
      const concept = chooseFullAutoConcept({ seed });
      const signal = signals.get(concept.niche)!;
      // Duration is the exact pacing × scenes product (rounded).
      assert.equal(
        concept.targetDurationSec,
        Math.round(concept.pacingSecondsPerScene * concept.sceneCount),
        `seed ${seed}`
      );
      // Caption counts match the measured signal; no kinetic claim as measured.
      assert.ok(concept.captionDirection.includes(`${signal.captionCount}/${signal.n}`), `seed ${seed}`);
      assert.doesNotMatch(concept.captionDirection, /captions measured in/);
      // Brain loop add never contradicts a clean-payoff ending.
      if (concept.loopStrategy === 'clean_payoff_end') {
        assert.notEqual(concept.brainSuggestion.kind, 'loop-ending', `seed ${seed}`);
      }
      // A claimed format fit must exist in the taxonomy.
      const brain = concept.brainSuggestion;
      if (/Fits the .* format/.test(brain.rationale) && brain.techniqueId) {
        assert.ok(
          TECHNIQUE_BY_ID.get(brain.techniqueId)!.formatIds.includes(concept.formatId),
          `seed ${seed}: ${brain.title} vs ${concept.formatId}`
        );
      }
      // Effects execution labels match taxonomy status.
      for (const effect of concept.effects) {
        const technique = TECHNIQUE_BY_ID.get(effect.techniqueId!)!;
        const expected =
          technique.execution.status === 'implemented'
            ? 'implemented'
            : technique.execution.status === 'partial'
              ? 'partial'
              : 'recorded-only';
        assert.equal(effect.execution, expected, `seed ${seed}: ${effect.title}`);
        assert.ok(technique.formatIds.includes(concept.formatId), `seed ${seed}: ${effect.title}`);
      }
      // Pacing-band evidence carries its n and only inside its measured range.
      const band = concept.evidence.find((e) => e.source.startsWith('Knowledge Book:'));
      if (band) {
        assert.ok(band.sampleSize !== null && band.sampleSize >= 1, `seed ${seed}: ${band.source}`);
        const p = concept.pacingSecondsPerScene;
        assert.ok(p < 2 || (p >= 2.5 && p <= 3.6) || (p >= 4.4 && p <= 5.9), `seed ${seed}: pacing ${p}`);
      }
    }
  });
});

describe('Full Auto grammar (11 Dec P3)', () => {
  it('articleFor picks a/an by first letter', () => {
    assert.equal(articleFor('Education & Learning'), 'an');
    assert.equal(articleFor('Art & Design'), 'an');
    assert.equal(articleFor('History & Documentary'), 'a');
    assert.equal(articleFor('Fitness & Gym'), 'a');
  });
  it('no hook or hypothesis contains the old grammar breaks, across seeds', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const c = chooseFullAutoConcept({ seed, forceMode: 'trendsetter-experiment' });
      assert.doesNotMatch(c.hook, /works nobody notices/i, `seed ${seed}: ${c.hook}`);
      assert.doesNotMatch(c.trendsetter?.hypothesis ?? '', /\ba [AEIOU]/, `seed ${seed}: ${c.trendsetter?.hypothesis}`);
      assert.doesNotMatch(c.trendsetter?.hypothesis ?? '', /\ban [BCDFGHJKLMNPQRSTVWXYZ]/, `seed ${seed}`);
    }
  });
});
