import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assessTakeScriptBinding,
  buildVoiceScriptBinding,
  declaredTakeScriptHash,
  scriptHashForLines,
  voiceScriptBindingBlockReason,
} from './humanVoice';
import {
  AVERAGE_PANEL_CELLS,
  panelCellVoiceFixture,
  panelVoiceFixtureProblems,
} from './averagePanel';

// 20 Dec panel fix simulation: the finance human take heard under
// the fitness (squat) script must block fail-closed; a take bound
// to the cell's own script passes. Quota 0: pure functions only.

const finance = AVERAGE_PANEL_CELLS.find((c) => c.id === 'finance-verdict')!;
const fitness = AVERAGE_PANEL_CELLS.find((c) => c.id === 'fitness-list')!;
const financeLines = finance.currentTypical.scenes.map((s) => s.voiceoverLine);
const fitnessLines = fitness.currentTypical.scenes.map((s) => s.voiceoverLine);
const financeHash = scriptHashForLines(financeLines);
const fitnessHash = scriptHashForLines(fitnessLines);

describe('per-cell take/TTS script binding (20 Dec finance-under-fitness)', () => {
  it('fixture hashes differ per cell and are stored in fixture metadata', () => {
    assert.notEqual(financeHash, fitnessHash);
    assert.equal(panelCellVoiceFixture(finance).scriptHash, financeHash);
    assert.equal(panelCellVoiceFixture(fitness).scriptHash, fitnessHash);
  });

  it('finance take under fitness script is refused at import assessment', () => {
    const assessed = assessTakeScriptBinding({
      boundScriptHash: declaredTakeScriptHash({ scriptLines: financeLines }),
      runLines: fitnessLines,
    });
    assert.equal(assessed.matched, false);
    assert.equal(assessed.boundScriptHash, financeHash);
    assert.equal(assessed.runScriptHash, fitnessHash);
    assert.match(assessed.reason, /mismatch/);
  });

  it('finance take under finance script matches and passes', () => {
    const assessed = assessTakeScriptBinding({
      boundScriptHash: declaredTakeScriptHash({ scriptLines: financeLines }),
      runLines: financeLines,
    });
    assert.equal(assessed.matched, true);
    const binding = buildVoiceScriptBinding({
      source: 'human_take',
      boundScriptHash: assessed.boundScriptHash,
      runLines: financeLines,
    });
    assert.equal(binding.status, 'matched');
    assert.equal(
      voiceScriptBindingBlockReason({
        scenes: financeLines.map((voiceoverLine) => ({ voiceoverLine })),
        audioWavBase64: 'AAAA',
        audioVoicePath: 'human_take',
        voiceScriptBinding: binding,
      }),
      null
    );
  });

  it('stored mismatched binding blocks approval/render gate', () => {
    const binding = buildVoiceScriptBinding({
      source: 'human_take',
      boundScriptHash: financeHash,
      runLines: fitnessLines,
    });
    assert.equal(binding.status, 'mismatched');
    const reason = voiceScriptBindingBlockReason({
      scenes: fitnessLines.map((voiceoverLine) => ({ voiceoverLine })),
      audioWavBase64: 'AAAA',
      audioVoicePath: 'human_take',
      voiceScriptBinding: binding,
    });
    assert.match(reason ?? '', /blocked fail-closed/);
    assert.match(reason ?? '', new RegExp(financeHash));
    assert.match(reason ?? '', new RegExp(fitnessHash));
  });

  it('unbound human audio (the 20 Dec run shape) blocks; undeclared take refused', () => {
    assert.equal(declaredTakeScriptHash({}), null);
    assert.equal(
      assessTakeScriptBinding({ boundScriptHash: null, runLines: fitnessLines }).matched,
      false
    );
    const reason = voiceScriptBindingBlockReason({
      scenes: fitnessLines.map((voiceoverLine) => ({ voiceoverLine })),
      audioWavBase64: 'AAAA',
      audioVoicePath: 'human_take',
      // no voiceScriptBinding, no guidedTake: legacy shared-take shape
    });
    assert.match(reason ?? '', /Unbound human voice audio/);
  });

  it('disclosed TTS binding matched passes; rejected take disclosed on record', () => {
    const binding = buildVoiceScriptBinding({
      source: 'tts',
      runLines: fitnessLines,
      rejectedTake: { boundScriptHash: financeHash, reason: 'take refused: mismatch' },
    });
    assert.equal(binding.status, 'matched');
    assert.equal(binding.scriptHash, fitnessHash);
    assert.equal(binding.rejectedTake?.boundScriptHash, financeHash);
    assert.match(binding.disclosure, /Disclosed synthetic TTS/);
    assert.equal(
      voiceScriptBindingBlockReason({
        scenes: fitnessLines.map((voiceoverLine) => ({ voiceoverLine })),
        audioWavBase64: 'AAAA',
        audioVoicePath: 'gemini_tts',
        voiceScriptBinding: binding,
      }),
      null
    );
  });

  it('script edited after voicing blocks (binding hash no longer matches scenes)', () => {
    const binding = buildVoiceScriptBinding({ source: 'tts', runLines: fitnessLines });
    const edited = [...fitnessLines];
    edited[0] = 'A completely different opening line';
    assert.match(
      voiceScriptBindingBlockReason({
        scenes: edited.map((voiceoverLine) => ({ voiceoverLine })),
        audioWavBase64: 'AAAA',
        audioVoicePath: 'gemini_tts',
        voiceScriptBinding: binding,
      }) ?? '',
      /blocked fail-closed/
    );
  });

  it('panel validator: shared finance take across finance+fitness blocks both ways', () => {
    const problems = panelVoiceFixtureProblems({
      'finance-verdict': { voiceMode: 'human_take', takeId: 'Recording__5.m4a', boundScriptHash: financeHash },
      'fitness-list': { voiceMode: 'human_take', takeId: 'Recording__5.m4a', boundScriptHash: financeHash },
    }, [finance, fitness]);
    assert.ok(problems.some((p) => p.includes('fitness-list') && p.includes('mismatched take blocks')));
    assert.ok(problems.some((p) => p.includes('must not serve two cells')));
  });

  it('panel validator: finance matched human + fitness disclosed TTS passes', () => {
    const problems = panelVoiceFixtureProblems({
      'finance-verdict': { voiceMode: 'human_take', takeId: 'Recording__5.m4a', boundScriptHash: financeHash },
      'fitness-list': { voiceMode: 'tts' },
    }, [finance, fitness]);
    assert.deepEqual(problems, []);
  });

  it('panel validator: human cell with no assignment blocks with TTS alternative named', () => {
    const problems = panelVoiceFixtureProblems({}, [fitness]);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /disclosed TTS fixture path/);
  });
});
