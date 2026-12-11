import assert from 'node:assert/strict';
import { describe, it as test } from 'node:test';
import {
  assessRepetition,
  buildCandidatePool,
  historyEntryFromConcept,
  nextPowerhouseConcept,
  noveltyScore,
  parseInstructions,
  selectPowerhouseConcept,
} from './powerhouse';
import { fullAutoMakeReelPayload } from './fullAuto';

describe('Creative Powerhouse', () => {
  test('candidate pool spans many archetypes and topics', () => {
    const pool = buildCandidatePool({ seed: 42, poolSize: 48 });
    const archetypes = new Set(pool.map((c) => (c as any)._archetype?.id));
    const topics = new Set(pool.map((c) => c.topic));
    assert.ok(pool.length > 30);
    assert.ok(archetypes.size >= 8);
    assert.ok(topics.size > 20);
  });

  test('selection carries novelty, why-fresh and instructions in directive', () => {
    const concept = selectPowerhouseConcept({ seed: 7, instructions: 'make it a challenge, avoid list format' });
    assert.ok(concept.powerhouse);
    assert.ok(concept.powerhouse!.noveltyScore >= 0);
    assert.ok(String(concept.powerhouse!.noveltyLabel).includes('not an engagement prediction'));
    assert.ok(String(concept.directive).includes('USER INSTRUCTIONS (highest creative constraint'));
    assert.ok(String(concept.directive).includes('avoid list format'));
    const payload = fullAutoMakeReelPayload(concept);
    assert.ok(String(payload.instructions).includes('challenge'));
    assert.equal(payload.powerhouse?.archetype, concept.powerhouse!.archetype);
  });

  test('requested archetype in instructions wins', () => {
    const concept = selectPowerhouseConcept({ seed: 11, instructions: 'I want a confession style video' });
    assert.equal(concept.powerhouse!.archetype, 'confession');
  });

  test('avoid terms are parsed and honoured', () => {
    const parsed = parseInstructions('avoid list format, no slang, keep it funny');
    assert.ok(String(parsed.avoidTerms).includes('list format'));
    assert.ok(String(parsed.avoidTerms).includes('slang'));
    const concept = selectPowerhouseConcept({ seed: 3, instructions: 'avoid challenge, avoid list' });
    assert.notEqual(concept.powerhouse!.archetype, 'challenge');
    assert.notEqual(concept.powerhouse!.archetype, 'list');
  });

  test('novelty drops against similar history, cooldown on recent', () => {
    const first = selectPowerhouseConcept({ seed: 21 });
    const history = [historyEntryFromConcept(first)];
    const shape = {
      niche: first.niche, topic: first.topic, hook: first.hook,
      archetype: first.powerhouse!.archetype, formatId: first.formatId,
      structure: first.powerhouse!.structure,
      pacingSecondsPerScene: first.pacingSecondsPerScene,
      visualGrammar: first.powerhouse!.visualGrammar,
      captionStyle: 'x', musicDirection: 'y',
    };
    assert.equal(noveltyScore(shape, []), 100);
    assert.ok(noveltyScore(shape, history) < 60);
    assert.equal(assessRepetition(shape, history).verdict, 'exact-duplicate');
  });

  test('another idea is materially different', () => {
    const first = selectPowerhouseConcept({ seed: 99 });
    const next = nextPowerhouseConcept(first);
    assert.notEqual(next.niche, first.niche);
    assert.notEqual(next.powerhouse!.archetype, first.powerhouse!.archetype);
    assert.ok(next.powerhouse!.noveltyScore >= 55);
    assert.notEqual(next.topic, first.topic);
  });

  test('repeated selection with growing history keeps rotating archetypes', () => {
    let history: ReturnType<typeof historyEntryFromConcept>[] = [];
    const archetypes: string[] = [];
    for (let i = 0; i < 6; i++) {
      const c = selectPowerhouseConcept({ seed: 1000 + i * 131, level: 'wild', history });
      archetypes.push(c.powerhouse!.archetype);
      history = [historyEntryFromConcept(c), ...history];
    }
    assert.ok(new Set(archetypes).size >= 4);
  });

  test('empty instructions = free mind, labelled', () => {
    const concept = selectPowerhouseConcept({ seed: 5 });
    assert.ok(String(concept.directive).includes('No user instructions: invent freely'));
    assert.equal(concept.powerhouse!.instructions, '');
  });
});
