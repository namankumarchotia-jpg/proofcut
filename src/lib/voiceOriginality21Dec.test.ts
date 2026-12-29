import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVoiceScriptBinding,
  correctRunDisclosure,
  resolveVoiceCeiling,
} from './humanVoice';
import { evaluateStrangerCritique } from './critiqueRules';
import {
  applyPerSceneTakeWindows,
  assessPerSceneTakes,
  buildPerSceneTakePlan,
} from './perSceneTakeIntake';
import { captionBandWindows } from './assBuilder';
import {
  assessScriptBodyStanceMechanism,
  lintOriginality,
} from './originalityLint';

// 21 Dec panel: voice 2/10, originality 2/10 both cells, disclosed
// TTS, creator material 0/8. Quota 0: pure functions only.

const scenes: Array<{
  sceneNumber: number; durationSec: number; voiceoverLine: string;
  onScreenCaption: string; fallbackRung: string;
  captionOffsetSec?: number; captionDurationSec?: number;
  voiceLineStartSec?: number; voiceLineEndSec?: number;
}> = [
  { sceneNumber: 1, durationSec: 4, voiceoverLine: 'Stop calling idle savings safe.', onScreenCaption: 'Idle savings', fallbackRung: 'text_card' },
  { sceneNumber: 2, durationSec: 5, voiceoverLine: 'The bank charges the fee because idle money earns it the spread.', onScreenCaption: 'The fee', fallbackRung: 'text_card' },
];

describe('disclosed-TTS ceiling labelled, never human', () => {
  it('TTS ceiling applies, names creator coverage, forbids human claim', () => {
    const ceiling = resolveVoiceCeiling({
      audioVoicePath: 'gemini_tts', hasAudio: true, scenes,
    });
    assert.equal(ceiling.ceilingApplies, true);
    assert.equal(ceiling.humanClaimAllowed, false);
    assert.equal(ceiling.creatorMaterialScenes, 0);
    assert.match(ceiling.label, /Disclosed-TTS ceiling/);
    assert.match(ceiling.label, /never a human take/);
    assert.match(ceiling.label, /0\/2 scene/);
    assert.match(ceiling.nextStep, /per scene/);
  });

  it('human take has no TTS ceiling; unknown stays blocked, not human', () => {
    const human = resolveVoiceCeiling({ audioVoicePath: 'human_take', hasAudio: true, scenes });
    assert.equal(human.ceilingApplies, false);
    assert.equal(human.humanClaimAllowed, true);
    const unknown = resolveVoiceCeiling({ hasAudio: true });
    assert.equal(unknown.humanClaimAllowed, false);
    assert.match(unknown.label, /BLOCKED/);
  });

  it('run disclosure + binding carry the ceiling; legacy TTS text repaired', () => {
    const fixed = correctRunDisclosure({
      audioVoicePath: 'gemini_tts',
      audioWavBase64: 'AAAA',
      audioVoiceName: 'Charon',
      scenes,
      aiDisclosure: {
        usesAiVisuals: false, usesAiVoice: true, voiceCloned: false as const,
        disclosureText: 'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned). Keep platform AI disclosure enabled when uploading.',
        platformFlags: [],
      },
    });
    assert.equal(fixed.corrected, true);
    assert.match(fixed.aiDisclosure.disclosureText, /Disclosed-TTS ceiling/);
    assert.equal(fixed.voiceCeiling.ceilingApplies, true);
    const binding = buildVoiceScriptBinding({
      source: 'tts', runLines: scenes.map((s) => s.voiceoverLine),
    });
    assert.match(binding.disclosure, /Disclosed-TTS ceiling/);
    assert.match(binding.disclosure, /never a human take/);
  });

  it('critique carries the ceiling label verbatim', () => {
    const label = resolveVoiceCeiling({
      audioVoicePath: 'edge_tts', hasAudio: true, scenes,
    }).label;
    const critique = evaluateStrangerCritique({
      hook2SecScore: 5, soundOffReadabilityScore: 6, voiceAuthenticityScore: 2,
      originalityVsSlopScore: 2, audioMatchScore: 5, nightComfortScore: 6,
      strangerSummary: 'Generic list read by a synthetic voice.',
      pictureReview: 'Text cards only.', soundReview: 'Flat synthetic read.',
      suggestedFix: 'Record a human take and add creator proof.',
      reviewerModel: 'test', singleProviderNotice: 'test',
      voiceCeilingLabel: label,
    });
    assert.equal(critique.voiceCeilingLabel, label);
    assert.equal(critique.verdict, 'FAIL');
  });
});

describe('per-scene human-take intake', () => {
  const plan = buildPerSceneTakePlan(scenes);
  const goodTake = (i: number) => ({
    sceneIndex: i,
    source: 'record' as const,
    scriptHash: plan.scriptHash,
    lineHash: plan.items[i].lineHash,
    durationSec: 3,
    byteSize: 50_000,
    mimeType: 'audio/webm',
    alignment: { startSec: 0.4, endSec: 3.4 },
  });

  it('plan binds each scene line + whole script, hashes differ per line', () => {
    assert.notEqual(plan.items[0].lineHash, plan.items[1].lineHash);
    assert.equal(plan.items[0].scriptHash, plan.scriptHash);
    assert.match(plan.label, /never labelled human/);
  });

  it('bound takes accepted; windows land on scenes and render consumes them', () => {
    const assessment = assessPerSceneTakes({ scenes, takes: [goodTake(0), goodTake(1)] });
    assert.equal(assessment.intakeComplete, true);
    assert.equal(assessment.accepted.length, 2);
    assert.match(assessment.label, /never relabels the voice human/);
    const applied = applyPerSceneTakeWindows(scenes, assessment);
    assert.equal(applied[0].captionOffsetSec, 0.4);
    assert.equal(applied[0].captionDurationSec, 3);
    assert.equal(applied[1].voiceLineStartSec, 4.4);
    // Render seam: caption band windows follow the measured window,
    // not the whole scene.
    const windows = captionBandWindows({ run: { scenes: applied } as never });
    assert.equal(windows[0].startSec, 0.4);
    assert.equal(windows[0].endSec, 3.4);
    assert.equal(windows[1].startSec, 4.4);
  });

  it('swapped-line, wrong-script, unbound and out-of-slot takes refused', () => {
    const swapped = assessPerSceneTakes({
      scenes,
      takes: [{ ...goodTake(0), lineHash: plan.items[1].lineHash }],
    });
    assert.equal(swapped.accepted.length, 0);
    assert.match(swapped.rejected[0].reasons.join(' '), /line hash mismatch/);

    const wrongScript = assessPerSceneTakes({
      scenes,
      takes: [{ ...goodTake(0), scriptHash: 'script-0000000000000000' }],
    });
    assert.match(wrongScript.rejected[0].reasons.join(' '), /script hash mismatch/);

    const unbound = assessPerSceneTakes({
      scenes,
      takes: [{ sceneIndex: 0, source: 'upload' as const, durationSec: 3 }],
    });
    assert.match(unbound.rejected[0].reasons.join(' '), /unbound/);

    const outOfSlot = assessPerSceneTakes({
      scenes,
      takes: [{ ...goodTake(0), alignment: { startSec: 3.5, endSec: 6 } }],
    });
    assert.equal(outOfSlot.accepted.length, 0);
    assert.match(outOfSlot.rejected[0].reasons.join(' '), /outside the scene slot/);
    assert.deepEqual(outOfSlot.missingSceneIndexes, [0, 1]);
  });

  it('partial intake keeps the ceiling label honest', () => {
    const partial = assessPerSceneTakes({ scenes, takes: [goodTake(0)] });
    assert.equal(partial.intakeComplete, false);
    assert.deepEqual(partial.missingSceneIndexes, [1]);
    assert.match(partial.label, /ceiling stays/);
  });
});

describe('originality stance+mechanism in script body, not title only', () => {
  const genericBody = [
    'Saving money is important for everyone in the long run.',
    'There are several factors to consider about your finances.',
    'Consistency and discipline help you reach your goals over time.',
  ];

  it('stance+mechanism in title only fails the body gate', () => {
    const gate = assessScriptBodyStanceMechanism({
      title: 'Stop calling savings safe — the bank charges you because idle money earns it the spread',
      lines: genericBody,
    });
    assert.equal(gate.passed, false);
    assert.equal(gate.bodyStance, false);
    assert.equal(gate.bodyMechanism, false);
    const lint = lintOriginality({
      title: 'Stop calling savings safe — the bank charges you because idle money earns it the spread',
      lines: genericBody,
    });
    assert.ok(lint.flags.some((f) => f.code === 'no_body_stance' && f.severity === 'fail'));
    assert.ok(lint.flags.some((f) => f.code === 'no_body_mechanism' && f.severity === 'fail'));
    assert.equal(lint.bodyGate.passed, false);
  });

  it('specific stance+mechanism in body passes', () => {
    const lines = [
      'Stop calling idle savings safe — safe for the bank, not for you.',
      'The bank charges the fee because idle money earns it the spread on your account.',
      'I moved my salary account after I checked the statement at the branch counter.',
    ];
    const gate = assessScriptBodyStanceMechanism({ title: 'Savings', lines });
    assert.equal(gate.passed, true);
    assert.ok(gate.stanceLines.length > 0);
    assert.ok(gate.mechanismLines.length > 0);
    const lint = lintOriginality({ title: 'Savings', lines });
    assert.equal(lint.bodyGate.passed, true);
    assert.ok(!lint.flags.some((f) => f.code === 'no_body_stance' || f.code === 'no_body_mechanism'));
  });

  it('untraced figure alone is not a mechanism; traced figure can be', () => {
    const lines = [
      'Stop calling idle savings safe — safe for the bank, not for you.',
      'Inflation shrinks 40000 rupees because prices keep rising every year.',
      'That is the trap most people never check on their statement.',
    ];
    const untraced = assessScriptBodyStanceMechanism({ lines });
    assert.equal(untraced.bodyMechanism, false);
    assert.deepEqual(untraced.untracedFigureLines, [2]);
    assert.match(untraced.repair, /never invent a number/);
    const traced = assessScriptBodyStanceMechanism({
      lines,
      buyerDetail: 'I keep 40000 rupees in my savings account.',
    });
    assert.equal(traced.bodyMechanism, true);
  });

  it('hook/title fragment without body is not applicable, not a pass claim', () => {
    const gate = assessScriptBodyStanceMechanism({ title: 'Anything', lines: [] });
    assert.equal(gate.applicable, false);
  });
});
