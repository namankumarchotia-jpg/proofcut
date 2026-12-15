import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  brainPromptBlock,
  causalityChainAudit,
  classifyBeatJoin,
  coverGridCropViolations,
  fiveLineStoryCoreAudit,
  flashSafetyAudit,
  materialEditAudit,
  selectBrainPlan,
  subtitleCueAudit,
} from './brainRules';
import { KNOWLEDGE_BOOK_ENTRIES } from '../data/knowledgeBook';

// Sweep 2026-12-13 integration tests (technique backlog 13 Dec 2026).

describe('causality chain audit', () => {
  it('classifies joins', () => {
    assert.equal(classifyBeatJoin('But the bank said no'), 'contrast');
    assert.equal(classifyBeatJoin('So he sold the car'), 'consequence');
    assert.equal(classifyBeatJoin('And then he went home'), 'sequence');
    assert.equal(classifyBeatJoin('The shop was empty'), 'unmarked');
  });

  it('flags sequence-dominant story beats, exempts rapid list', () => {
    const lines = ['He opened the shop', 'And then customers came', 'Then sales grew', 'And then he hired staff'];
    const issues = causalityChainAudit(lines, 'open_loop');
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, 'causality_sequence_dominant');
    assert.equal(causalityChainAudit(lines, 'rapid_list').length, 0);
  });

  it('passes but/therefore chains', () => {
    const lines = ['He opened the shop', 'But nobody came', 'So he changed the menu', 'Therefore regulars returned'];
    assert.equal(causalityChainAudit(lines, 'open_loop').length, 0);
  });
});

describe('five-line story core', () => {
  it('fails when conflict or change is missing', () => {
    const issues = fiveLineStoryCoreAudit({ situation: 's', desire: 'd', result: 'r' });
    assert.equal(issues.length, 1);
    assert.equal(issues[0].severity, 'fail');
    assert.match(issues[0].message, /conflict/);
  });

  it('passes a complete core', () => {
    assert.equal(
      fiveLineStoryCoreAudit({ situation: 's', desire: 'd', conflict: 'c', change: 'ch', result: 'r' }).length,
      0
    );
  });
});

describe('cover grid-crop band', () => {
  it('flags boxes outside rows 480-1640 only', () => {
    const issues = coverGridCropViolations([
      { label: 'title', y: 200, height: 120 },
      { label: 'face', y: 700, height: 500 },
      { label: 'cta', y: 1600, height: 120 },
    ]);
    assert.deepEqual(issues.map((i) => i.code), ['cover_grid_crop', 'cover_grid_crop']);
  });
});

describe('flash safety (WCAG 2.3.1)', () => {
  const strobe = Array.from({ length: 12 }, (_, i) => ({
    tMs: i * 100,
    luminance: i % 2 === 0 ? 0.9 : 0.1,
  }));

  it('fails a strobe above 3 flashes per second', () => {
    const issues = flashSafetyAudit(strobe);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].severity, 'fail');
  });

  it('passes gentle luminance drift', () => {
    const calm = Array.from({ length: 20 }, (_, i) => ({ tMs: i * 100, luminance: 0.5 + i * 0.01 }));
    assert.equal(flashSafetyAudit(calm).length, 0);
  });
});

describe('material-edit originality', () => {
  it('warns with no material layer, fails on watermark, warns over 3 min', () => {
    const issues = materialEditAudit({
      hasNarrationOrCommentary: false,
      hasNewInformation: false,
      restructured: false,
      watermarkFree: false,
      durationSec: 240,
    });
    assert.deepEqual(
      issues.map((i) => i.code).sort(),
      ['export_watermark', 'material_edit_missing', 'recommendation_length']
    );
  });

  it('passes a narrated watermark-free short', () => {
    assert.equal(
      materialEditAudit({
        hasNarrationOrCommentary: true,
        hasNewInformation: false,
        restructured: false,
        watermarkFree: true,
        durationSec: 45,
      }).length,
      0
    );
  });
});

describe('subtitle cue audit', () => {
  it('flags long vertical lines and sub-1s gaps', () => {
    const issues = subtitleCueAudit([
      { startMs: 0, endMs: 2000, lines: ['this subtitle line is far too long for vertical'] },
      { startMs: 2400, endMs: 4000, lines: ['short line'] },
      { startMs: 6000, endMs: 8000, lines: ['after a real pause'] },
    ]);
    assert.deepEqual(
      issues.map((i) => i.code).sort(),
      ['subtitle_gap_flicker', 'subtitle_line_long']
    );
  });
});

describe('sweep prompt + knowledge book wiring', () => {
  it('brain prompt carries the 13 Dec rules', () => {
    const plan = selectBrainPlan({ topic: 'finance story for beginners', niche: 'finance' });
    const prompt = brainPromptBlock(plan);
    assert.match(prompt, /Causality, not sequence/);
    assert.match(prompt, /Idea legos/);
    assert.match(prompt, /Material edit/);
    assert.match(prompt, /Meme inserts are background-removed cutouts/);
  });

  it('knowledge book has the nine kb-brain4 entries with pattern rules', () => {
    const entries = KNOWLEDGE_BOOK_ENTRIES.filter((e) => e.id.startsWith('kb-brain4-'));
    assert.equal(entries.length, 9);
    for (const entry of entries) {
      assert.ok((entry.patternRules ?? []).length > 0, `${entry.id} patternRules`);
      assert.match(entry.sourceLabel, /13 Dec 2026/, `${entry.id} sourceLabel`);
    }
  });
});
