import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ReelScene } from '../types/studio';
import {
  VISION_SKIPPED_LABEL,
  buildPacingPromptSection,
  checkCaptionVoiceMismatch,
  enforcePacingPlan,
  isVisionSkipped,
  pacingAcceptance,
  planLearnedPacing,
  resolvePacingPlan,
  DEFAULT_PACING_BAND,
  repairCaptionVoiceScenes,
  repairLintFailuresOnce,
  spellOutDigitsInVoiceover,
  visionStatusLabel,
} from './generationQuality';
import { lintRunCoherence } from './coherenceLint';
import { buildLintInputs } from './lintInputs';
import { createRecipe } from './reelRecipe';

function scene(overrides: Partial<ReelScene> = {}): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 5,
    visualSourceType: 'licensed_stock',
    visualDescription: 'a phone showing a savings chart',
    onScreenCaption: 'slow money, quiet growth',
    voiceoverLine: 'Most people treat index funds like a casino',
    soundCue: 'none',
    safeZoneNote: 'center',
    concreteNouns: ['index fund', 'chart'],
    ...overrides,
  };
}

/** The live failure shape: 4 scenes, long lines, 4.6–5.2s each. */
function liveFailureScenes(): ReelScene[] {
  return [
    scene({
      sceneNumber: 1,
      durationSec: 4.6,
      onScreenCaption: 'not a casino',
      voiceoverLine: 'Most people treat index funds like a casino rather than a machine',
    }),
    scene({
      sceneNumber: 2,
      durationSec: 5.2,
      onScreenCaption: 'the slow engine',
      voiceoverLine: 'You put money in every month and let compounding quietly do the work',
    }),
    scene({
      sceneNumber: 3,
      durationSec: 4.8,
      onScreenCaption: 'boring wins',
      voiceoverLine: 'No timing the market and no checking the app every single hour',
    }),
    scene({
      sceneNumber: 4,
      durationSec: 5.1,
      onScreenCaption: 'let it run',
      voiceoverLine: 'The engine is slow because slow is exactly what makes it work',
    }),
  ];
}

describe('learned-style pacing plan (PR-A #1)', () => {
  it('turns a 2.8s/shot style into a 20–30s plan near 2.8s per scene', () => {
    const plan = planLearnedPacing(2.8);
    assert.ok(plan);
    assert.equal(plan.perSceneSec, 2.8);
    assert.equal(plan.targetSceneCount, 9);
    assert.ok(plan.targetTotalSec >= 20 && plan.targetTotalSec <= 30, `${plan.targetTotalSec}`);
    assert.equal(plan.totalInRange, true);
    assert.equal(plan.maxVoiceWordsPerScene, 7);
    assert.match(buildPacingPromptSection(plan), /exactly 9 scenes/);
  });

  it('clamps per-scene seconds to the existing 1.5–8.5s range', () => {
    assert.equal(planLearnedPacing(0.9)?.perSceneSec, 1.5);
    assert.equal(planLearnedPacing(14)?.perSceneSec, 8.5);
    assert.equal(planLearnedPacing(null), null);
    assert.equal(planLearnedPacing(Number.NaN), null);
    assert.equal(planLearnedPacing(0), null);
  });

  it('enforces 2.8s pacing on the live 4-scene/4.6–5.2s failure shape', () => {
    const plan = planLearnedPacing(2.8)!;
    const { scenes, repairs } = enforcePacingPlan(liveFailureScenes(), plan);
    assert.ok(repairs.length > 0);
    // Scenes near 2.8s, not 4.6–5.2s.
    for (const sc of scenes) {
      assert.ok(Math.abs(sc.durationSec - 2.8) < 0.01, `scene ${sc.sceneNumber} ${sc.durationSec}s`);
    }
    const acceptance = pacingAcceptance(scenes, plan);
    assert.equal(acceptance.passed, true);
    assert.ok(acceptance.avgSceneSec >= 2.1 && acceptance.avgSceneSec <= 3.5);
    assert.ok(acceptance.totalSec >= 20 && acceptance.totalSec <= 30, `${acceptance.totalSec}`);
    // Every spoken line now fits its cut.
    for (const sc of scenes) {
      assert.ok(
        sc.voiceoverLine.trim().split(/\s+/).length <= plan.maxVoiceWordsPerScene,
        sc.voiceoverLine
      );
    }
    // No words invented or dropped by splitting.
    const before = liveFailureScenes().map((s) => s.voiceoverLine).join(' ');
    const after = scenes.map((s) => s.voiceoverLine).join(' ');
    assert.equal(after.replace(/\s+/g, ' '), before.replace(/\s+/g, ' '));
  });

  it('acceptance check fails honestly when scenes average 4.9s under a 2.8s style', () => {
    const plan = planLearnedPacing(2.8)!;
    const acceptance = pacingAcceptance(liveFailureScenes(), plan);
    assert.equal(acceptance.passed, false);
    assert.match(acceptance.note, /FAIL/);
  });

  it('keeps a slow style slow instead of forcing fast cuts', () => {
    const plan = planLearnedPacing(8.82)!;
    assert.equal(plan.perSceneSec, 8.5);
    const { scenes } = enforcePacingPlan(liveFailureScenes(), plan);
    assert.ok(scenes.every((s) => s.durationSec === 8.5));
    assert.ok(scenes.length >= 3);
  });
});

describe('caption/voiceover guard (PR-A #3 / sell-ready #7)', () => {
  it('detects on-screen text copied from the voiceover', () => {
    const issues = checkCaptionVoiceMismatch(
      'most people treat index funds like a casino',
      'Most people treat index funds like a casino rather than a machine'
    );
    assert.equal(issues[0]?.kind, 'caption_copies_voiceover');
  });

  it('detects a partial copy: caption is the voice line with words dropped', () => {
    const issues = checkCaptionVoiceMismatch(
      'treat index funds like casino',
      'Most people treat index funds like a casino rather than a machine'
    );
    assert.equal(issues[0]?.kind, 'caption_copies_voiceover');
  });

  it('allows authored short text that merely shares a keyword', () => {
    assert.deepEqual(
      checkCaptionVoiceMismatch('not a casino', 'Most people treat index funds like a casino'),
      []
    );
  });

  it('detects and spells out digits in the voiceover', () => {
    assert.equal(
      checkCaptionVoiceMismatch('₹500 a month', 'Save 500 rupees a month')[0]?.kind,
      'digits_in_voiceover'
    );
    assert.equal(spellOutDigitsInVoiceover('Save ₹500 a month').text, 'Save five hundred rupees a month');
    assert.equal(spellOutDigitsInVoiceover('That is 12.5% a year').text, 'That is twelve point five percent a year');
    assert.equal(spellOutDigitsInVoiceover('the 1st rule').text, 'the first rule');
    assert.equal(spellOutDigitsInVoiceover('no digits here').changed, false);
    // Ordinals beyond the old hardcoded table, Indian units, Rs, multipliers.
    assert.equal(spellOutDigitsInVoiceover('the 22nd day').text, 'the twenty-second day');
    assert.equal(spellOutDigitsInVoiceover('the 23rd rule').text, 'the twenty-third rule');
    assert.equal(spellOutDigitsInVoiceover('the 100th day').text, 'the one hundredth day');
    assert.equal(spellOutDigitsInVoiceover('a ₹5 lakh goal').text, 'a five lakh rupees goal');
    assert.equal(spellOutDigitsInVoiceover('save Rs. 500 monthly').text, 'save five hundred rupees monthly');
    assert.equal(spellOutDigitsInVoiceover('growth 10x faster').text, 'growth ten times faster');
    for (const s of ['the 22nd day', 'a ₹5 lakh goal', 'growth 10x faster']) {
      assert.equal(spellOutDigitsInVoiceover(s).unrepaired, false, s);
    }
  });

  it('repairs copied captions with a sharp complete phrase and flags the unrepairable', () => {
    const copied = scene({
      onScreenCaption: 'most people treat index funds like a casino',
      voiceoverLine: 'Most people treat index funds like a casino rather than a machine',
    });
    const repaired = repairCaptionVoiceScenes([copied]);
    // Batch 7: noun-label fallback removed. Sharp phrase would copy the
    // voice, so the caption is flagged for rewrite, never replaced with
    // a noun label.
    assert.equal(repaired.scenes[0].onScreenCaption, copied.onScreenCaption);
    assert.equal(repaired.flags.length, 1);
    assert.ok(!repaired.scenes[0].onScreenCaption.includes('·'));

    // Batch 6: nouns no longer matter — repair comes from the spoken
    // line's sharp phrase. Unrepairable = no sharp complete phrase at all.
    const noNouns = repairCaptionVoiceScenes([{ ...copied, concreteNouns: [] }]);
    assert.equal(noNouns.flags.length, 1); // no nouns + sharp phrase copies voice = unrepairable, flagged
    const unrepairable = repairCaptionVoiceScenes([{
      ...copied,
      concreteNouns: [],
      onScreenCaption: 'the thing about money stuff',
      voiceoverLine: 'The thing about money stuff and everything',
    }]);
    assert.equal(unrepairable.flags.length, 1);
    assert.equal(unrepairable.scenes[0].onScreenCaption, 'the thing about money stuff');
  });

  it('fails lint rule C1 when the caption copies the voice or digits remain', () => {
    const recipe = createRecipe('serious_explainer', 'auto', 'test');
    const bad = scene({
      onScreenCaption: 'save 500 rupees every single month',
      voiceoverLine: 'Save 500 rupees every single month without fail',
      captionAnimation: recipe.caption.style,
      visualAssetId: 'mat-1',
    });
    const report = lintRunCoherence(
      buildLintInputs({
        scenes: [bad],
        materials: [
          {
            id: 'mat-1',
            title: 'chart',
            kind: 'licensed_stock',
            origin: 'licensed_stock',
            source: 'test',
            licence: 'test licence',
            commercialAllowed: true,
            addedAt: '2026-12-08T00:00:00.000Z',
            tags: ['index fund'],
            moodTag: 'finance',
          } as never,
        ],
        recipe,
        voiceTimingSource: 'none',
        hasVoiceTrack: false,
        isAssetVerified: () => true,
      })
    );
    assert.ok(report.failedRules.some((f) => f.rule === 'C1'), JSON.stringify(report.failedRules));
  });
});

describe('one deterministic lint-repair pass (PR-A #2 / sell-ready #2)', () => {
  const recipe = createRecipe('serious_explainer', 'auto', 'test');

  function lint(scenes: ReelScene[], stt?: Array<{ startSec: number; endSec: number }>) {
    return lintRunCoherence(
      buildLintInputs({
        scenes,
        materials: scenes.map(
          (s) =>
            ({
              id: s.visualAssetId,
              title: 'chart',
              kind: 'licensed_stock',
              origin: 'licensed_stock',
              source: 'test',
              licence: 'test licence',
              commercialAllowed: true,
              addedAt: '2026-12-08T00:00:00.000Z',
              tags: ['index fund'],
              moodTag: 'finance',
            }) as never
        ),
        recipe,
        eyesAndEars: stt
          ? ({
              transcriptLines: stt.map((l, i) => ({ ...l, text: scenes[i].voiceoverLine })),
              frames: [],
            } as never)
          : undefined,
        voiceTimingSource: stt ? 'measured_stt' : 'estimated_from_measured_total',
        hasVoiceTrack: true,
        isAssetVerified: () => true,
      })
    );
  }

  it('repairs the live Scene-4 L1 timing failure by re-tiling from STT windows, then re-lint passes', () => {
    const scenes = liveFailureScenes().map((s, i) => ({
      ...s,
      durationSec: [4.6, 4.4, 4.4, 4.3][i], // 17.7s total, as live
      visualAssetId: `mat-${i + 1}`,
      captionAnimation: recipe.caption.style,
      transitionIn: i === 0 ? undefined : ('crossfade' as const),
      kenBurnsPreset: recipe.edit.kenBurns[0],
      voiceLineStartSec: [0, 4.6, 9.0, 13.4][i],
      voiceLineEndSec: [4.4, 8.8, 13.2, 17.5][i],
    }));
    // Measured STT: last line actually ends at 18.4s, past the 17.7s reel.
    const stt = [
      { startSec: 0, endSec: 4.4 },
      { startSec: 4.6, endSec: 8.8 },
      { startSec: 9.0, endSec: 13.2 },
      { startSec: 13.4, endSec: 18.4 },
    ];
    const before = lint(scenes, stt);
    assert.ok(before.failedRules.some((f) => f.rule === 'L1' && f.sceneNumber === 4));

    const { scenes: repaired, repairs } = repairLintFailuresOnce({
      scenes,
      report: before,
      recipe,
      voiceWindows: stt,
      voiceAlreadyRecorded: true,
    });
    assert.ok(repairs.some((r) => r.includes('L1 repaired once')));
    const after = lint(repaired, stt);
    assert.equal(after.failedRules.some((f) => f.rule === 'L1'), false, JSON.stringify(after.failedRules));
    // Last scene extended to cover the spoken line; speech never cut.
    const total = repaired.reduce((sum, s) => sum + s.durationSec, 0);
    assert.ok(total >= 18.4, `${total}`);
  });

  it('repairs L4 craft back to recipe values', () => {
    const scenes = [
      scene({
        visualAssetId: 'mat-1',
        captionAnimation: 'rgb_glitch', // punchy only, recipe is serious
        transitionIn: 'whip_pan', // not in serious_explainer set
        kenBurnsPreset: 'zoom_in_top', // not in serious_explainer set
        voiceLineStartSec: 0.1,
        voiceLineEndSec: 4.5,
      }),
    ];
    const before = lint(scenes);
    assert.ok(before.failedRules.some((f) => f.rule === 'L4'));
    const { scenes: repaired, repairs } = repairLintFailuresOnce({
      scenes,
      report: before,
      recipe,
      voiceAlreadyRecorded: true,
    });
    assert.ok(repairs.some((r) => r.includes('L4 repaired once')));
    assert.equal(repaired[0].captionAnimation, recipe.caption.style);
    assert.equal(lint(repaired).failedRules.some((f) => f.rule === 'L4'), false);
  });

  it('does not fake-repair L2/L5/L6 — they stay blocking with a reason', () => {
    const scenes = [
      scene({
        visualAssetId: 'mat-1',
        concreteNouns: ['volcano'],
        captionAnimation: recipe.caption.style,
        voiceLineStartSec: 0.1,
        voiceLineEndSec: 4.5,
      }),
    ];
    const before = lint(scenes);
    assert.ok(before.failedRules.some((f) => f.rule === 'L2'));
    const { unrepaired } = repairLintFailuresOnce({
      scenes,
      report: before,
      recipe,
      voiceAlreadyRecorded: true,
    });
    assert.ok(unrepaired.some((u) => u.includes('L2') && u.includes('not auto-repaired')));
  });

  it('flags digits after TTS instead of silently changing recorded speech', () => {
    const scenes = [
      scene({
        visualAssetId: 'mat-1',
        captionAnimation: recipe.caption.style,
        voiceoverLine: 'Save 500 rupees every month',
        voiceLineStartSec: 0.1,
        voiceLineEndSec: 4.5,
      }),
    ];
    const before = lint(scenes);
    assert.ok(before.failedRules.some((f) => f.rule === 'C1'));
    const { scenes: repaired, unrepaired } = repairLintFailuresOnce({
      scenes,
      report: before,
      recipe,
      voiceAlreadyRecorded: true,
    });
    assert.equal(repaired[0].voiceoverLine, 'Save 500 rupees every month');
    assert.ok(unrepaired.some((u) => u.includes('already recorded')));
  });
});

describe('vision graceful degradation (PR-A #4 / sell-ready #11)', () => {
  it('labels all-providers-failed vision as skipped, never FAILED', () => {
    const report = {
      visionModelUsed: 'unavailable',
      frames: [{ visionModel: 'unavailable' }, { visionModel: 'unavailable' }],
    };
    assert.equal(visionStatusLabel(report), VISION_SKIPPED_LABEL);
    assert.equal(visionStatusLabel(report), 'vision unavailable — skipped');
    assert.equal(isVisionSkipped(report), true);
    assert.equal(visionStatusLabel({ visionModelUsed: 'none', frames: [] }), VISION_SKIPPED_LABEL);
    assert.equal(visionStatusLabel({}), VISION_SKIPPED_LABEL);
  });

  it('names the real vision model when frames were actually inspected', () => {
    const report = {
      visionModelUsed: 'gemini/gemini-3.1-flash-lite',
      frames: [{ visionModel: 'gemini-3.1-flash-lite' }],
    };
    assert.equal(visionStatusLabel(report), 'vision: gemini/gemini-3.1-flash-lite');
    assert.equal(isVisionSkipped(report), false);
  });
});

describe('pacing plan resolution (unstyled default)', () => {
  it('unstyled runs get the cited cross-niche medium band (n=9), not 4 hardcoded scenes', () => {
    const { plan, source, citation } = resolvePacingPlan({});
    assert.equal(source, 'default_medium_band');
    assert.equal(plan.perSceneSec, DEFAULT_PACING_BAND.avgShotLengthSec);
    assert.equal(DEFAULT_PACING_BAND.sampleSize, 9);
    assert.match(citation, /n=9/);
    assert.ok(plan.targetSceneCount >= 8, `${plan.targetSceneCount} scenes`);
    assert.ok(plan.targetTotalSec >= 20 && plan.targetTotalSec <= 30);
  });
  it('learned style and explicit target still win over the default', () => {
    assert.equal(resolvePacingPlan({ learnedAvgShotLengthSec: 4.96 }).source, 'learned_style');
    assert.equal(resolvePacingPlan({ targetPacingSec: 3.5 }).source, 'explicit_target');
    assert.equal(resolvePacingPlan({ learnedAvgShotLengthSec: 0 }).source, 'default_medium_band');
  });
});
