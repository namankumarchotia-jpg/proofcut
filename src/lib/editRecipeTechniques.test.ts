import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildEditRecipeTechniques, EDIT_TECHNIQUE_IDS } from './editRecipeTechniques';
import { HOOK_MAX_WORDS } from './hookGuard';

describe('declarative edit-recipe techniques', () => {
  it('expresses learned pacing with source + n, hook and caption techniques by stable id', () => {
    const techniques = buildEditRecipeTechniques({
      learnedStyle: {
        id: 's1',
        sourceLabel: 'Synthetic style label',
        analyzedAt: '2026-12-09T00:00:00.000Z',
        model: 'test',
        patterns: { avgShotLengthSec: 2.8 },
      } as never,
      styleSampleSize: 3,
      captionAnimation: 'word_stagger',
      karaokeStyle: 'quiet_11pm',
    });
    const byId = new Map(techniques.map((t) => [t.id, t]));
    const pacing = byId.get('pacing.learned_shot_length');
    assert.ok(pacing);
    assert.equal(pacing.parameters.perSceneSec, 2.8);
    assert.equal(pacing.evidence.n, 3);
    assert.match(pacing.evidence.label, /n=3/);
    assert.match(pacing.evidence.source, /Synthetic style label/);
    assert.equal(byId.get('hook.max_words')?.parameters.maxWords, HOOK_MAX_WORDS);
    assert.ok(
      (byId.get('hook.banned_openers')?.parameters.openers as string[]).includes('most people')
    );
    assert.equal(byId.get('caption.animation')?.parameters.animation, 'word_stagger');
    assert.equal(byId.get('caption.voice_separation')?.parameters.digitsInVoiceover, false);
    for (const t of techniques) assert.ok(EDIT_TECHNIQUE_IDS.includes(t.id), t.id);
  });

  it('never invents n: unknown sample size and human target are labelled', () => {
    const unknownN = buildEditRecipeTechniques({
      learnedStyle: {
        id: 's1', sourceLabel: 'Style', analyzedAt: '2026-12-09T00:00:00.000Z',
        model: 'test', patterns: { avgShotLengthSec: 4 },
      } as never,
    });
    const pacing = unknownN.find((t) => t.id === 'pacing.learned_shot_length');
    assert.equal(pacing?.evidence.n, null);
    assert.match(pacing?.evidence.label ?? '', /not recorded/);

    const human = buildEditRecipeTechniques({ targetPacingSec: 3.5 });
    const humanPacing = human.find((t) => t.id === 'pacing.learned_shot_length');
    assert.equal(humanPacing?.evidence.n, null);
    assert.match(humanPacing?.evidence.label ?? '', /human-chosen/);

    // No style/target: no pacing technique claimed at all.
    assert.equal(
      buildEditRecipeTechniques({}).some((t) => t.category === 'pacing'),
      false
    );
  });
});
