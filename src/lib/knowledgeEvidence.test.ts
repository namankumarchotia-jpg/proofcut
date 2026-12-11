import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyKnowledgeEvidence,
  evidenceForEntry,
  parseKnowledgeSampleSize,
} from './knowledgeEvidence';
import { KNOWLEDGE_BOOK_ENTRIES } from '../data/knowledgeBook';
import { PER_NICHE_KNOWLEDGE_BOOK_ENTRIES } from '../data/perNicheKnowledgeBook';
import { DISTILLED_KNOWLEDGE_BOOK_ENTRIES } from '../data/distilledKnowledgeBook';

describe('knowledge n<10 soft-suggestion behaviour', () => {
  it('n=1..9 are suggestions, never hard constraints, always labelled with n', () => {
    for (const n of [1, 3, 5, 9]) {
      const ev = classifyKnowledgeEvidence(n);
      assert.equal(ev.strength, 'suggestion');
      assert.equal(ev.hardConstraint, false);
      assert.equal(ev.constraintEligible, false);
      assert.match(ev.label, new RegExp(`n=${n}`));
      assert.match(ev.directive, /never fail a check/i);
    }
  });

  it('n>=10 is only constraint-eligible; still not enforced, still labelled', () => {
    const ev = classifyKnowledgeEvidence(12);
    assert.equal(ev.strength, 'constraint-eligible');
    assert.equal(ev.hardConstraint, false);
    assert.match(ev.label, /n=12/);
  });

  it('missing n is unmeasured, never invented', () => {
    for (const n of [null, undefined, 0]) {
      const ev = classifyKnowledgeEvidence(n);
      assert.equal(ev.strength, 'unmeasured');
      assert.equal(ev.n, null);
      assert.equal(ev.hardConstraint, false);
    }
    assert.equal(parseKnowledgeSampleSize({ name: 'split flap' }), null);
  });

  it('sample size parses from name, exact keyword, then provenance', () => {
    assert.equal(parseKnowledgeSampleSize({ name: 'Distilled: X pacing (n=3, one creator)' }), 3);
    assert.equal(parseKnowledgeSampleSize({ keywords: ['pacing', 'n=9'] }), 9);
    assert.equal(parseKnowledgeSampleSize({ whereItComesFrom: 'measured, n=4 videos' }), 4);
  });

  it('every real distilled/per-niche entry in the repo is a soft suggestion', () => {
    const measured = [...PER_NICHE_KNOWLEDGE_BOOK_ENTRIES, ...DISTILLED_KNOWLEDGE_BOOK_ENTRIES];
    assert.ok(measured.length > 0);
    for (const entry of measured) {
      const ev = evidenceForEntry(entry);
      assert.ok(ev.n !== null && ev.n < 10, `${entry.id} n=${ev.n}`);
      assert.equal(ev.strength, 'suggestion', entry.id);
      assert.equal(ev.hardConstraint, false, entry.id);
    }
    // Nothing in the whole book may claim hard-constraint status.
    for (const entry of KNOWLEDGE_BOOK_ENTRIES) {
      assert.equal(evidenceForEntry(entry).hardConstraint, false, entry.id);
    }
  });
});
