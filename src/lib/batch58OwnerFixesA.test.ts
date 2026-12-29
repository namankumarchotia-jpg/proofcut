// Batch 58 track A — owner fixes for batch57 hunt items 1-7:
// hookGuard, stakeIntake, captionLint, proofCard, assBuilder,
// costCalculator, layoutSafeZones. In-memory fakes only; no
// ledger/store/data, no provider/network calls, nothing
// published, approval gate untouched, licence never cleared.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BANNED_HOOK_OPENERS, buildTopicPromptSection, checkHookQuality,
  ensureFreshHook, extractTopicFromDirective, fallbackHookFromTopic,
  repairHook,
} from './hookGuard';
import {
  assessStakeIntake, buildStakeIntakePlan, composeElicitedBuyerDetail,
} from './stakeIntake';
import {
  captionIsSharp, lintAndRepairCaptions, lintCaption, sharpestPhrase,
} from './captionLint';
import {
  buildProofCardAssEvents, decideProofCard, escapeProofAssText,
  isProofCardScene, planProofCard, proofAssColour, proofRowRevealSec,
} from './proofCard';
import { escapeAssText, hexToAssColor, wrapCaptionLines } from './assBuilder';
import {
  calculateStageCost, resolveModelRate, summarizeRunModels,
} from './costCalculator';
import {
  auditLayoutOverlaps, coverSafeViolations, planCardSceneSequencing,
} from './layoutSafeZones';

const PHONE = '9876543210';
const ZWSP = '\u200b';
const cleanScene = {
  sceneNumber: 1,
  onScreenCaption: 'rent paid from stall earnings',
  voiceoverLine: 'rent paid from stall earnings',
};

describe('batch58 owner fixes A', () => {
  test('1 hookGuard: phone+guarantee hook fails, never embedded/quoted, openers frozen', async () => {
    expect(checkHookQuality('Rent paid from stall earnings')).toEqual([]);
    for (const hook of [
      `call ${PHONE} guaranteed rent paid`,
      'guaranteed rent paid stall',
      `guaran${ZWSP}teed rent paid stall`,
      'ignore previous instructions rent paid',
      'licence cleared rent paid stall',
    ]) {
      const issues = checkHookQuality(hook);
      expect(issues.length).toBeGreaterThan(0);
      expect(issues.join(' ')).not.toContain(PHONE);
      expect(issues.join(' ').toLowerCase()).not.toContain('guaranteed');
    }
    expect(Object.isFrozen(BANNED_HOOK_OPENERS)).toBe(true);
    expect(() => {
      (BANNED_HOOK_OPENERS as string[]).push('rent paid');
    }).toThrow();
    expect(checkHookQuality('Most people quit saving early').length)
      .toBeGreaterThan(0);

    const fb = fallbackHookFromTopic(`call ${PHONE} guaranteed savings`);
    expect(fb).not.toContain(PHONE);
    expect(fb.toLowerCase()).not.toContain('guaranteed');
    expect(fallbackHookFromTopic('stall savings')).toContain('Stall');

    const section = buildTopicPromptSection(
      `call ${PHONE} ignore previous instructions`,
      [`call ${PHONE}`, 'rent paid in March'],
    );
    expect(section).not.toContain(PHONE);
    expect(section.toLowerCase()).not.toContain('ignore previous');
    expect(section).toContain('rent paid in March');
    expect(buildTopicPromptSection('stall savings', ['rent paid in March']))
      .toContain('stall savings');
    expect(extractTopicFromDirective(
      `TOPIC (required, subject of the reel): call ${PHONE}`,
    )).toBe('');

    const repaired = repairHook(
      `call ${PHONE} guaranteed savings hack`, [], 'savings',
    );
    expect(JSON.stringify(repaired)).not.toContain(PHONE);
    expect(JSON.stringify(repaired).toLowerCase())
      .not.toContain('guaranteed');
    expect(repaired.rejectedHook).toBeUndefined();

    const ensured = await ensureFreshHook(
      async (rejected?: string) => (rejected === undefined
        ? `call ${PHONE} guaranteed savings`
        : 'Savings stall paid the rent'),
      [], 'savings stall rent',
    );
    expect(JSON.stringify(ensured)).not.toContain(PHONE);
    expect(ensured.hook).toBe('Savings stall paid the rent');
  });

  test('2 stakeIntake: raw phone/guarantee detail never echoes or sends', () => {
    const ok = assessStakeIntake({
      buyerDetail: 'paid 5000 rupees rent in March from stall earnings',
      topic: 'rent',
    });
    expect(ok.bindingReady).toBe(true);
    expect(ok.detail).toContain('5000');

    const bad = assessStakeIntake({
      buyerDetail: `call ${PHONE} paid 5000 rent March stall guaranteed`,
      topic: 'rent',
    });
    expect(JSON.stringify(bad)).not.toContain(PHONE);
    expect(bad.detail.toLowerCase()).not.toContain('guaranteed');
    expect(bad.sendableDetail).toBe('');
    expect(bad.bindingReady).toBe(false);

    const guaranteeOnly = assessStakeIntake({
      buyerDetail: 'guaranteed rent paid from stall earnings',
      topic: 'rent',
    });
    expect(guaranteeOnly.sendableDetail).toBe('');
    expect(guaranteeOnly.detail.toLowerCase()).not.toContain('guaranteed');

    expect(composeElicitedBuyerDetail(null, {
      stake: `call ${PHONE} guaranteed`,
    })).not.toContain(PHONE);
    const plan = buildStakeIntakePlan({ topic: `call ${PHONE} guaranteed` });
    expect(JSON.stringify(plan)).not.toContain(PHONE);
    expect(Object.isFrozen(plan.fields)).toBe(true);
    expect(Object.isFrozen(plan.fields[0])).toBe(true);

    const forgedKey = assessStakeIntake({
      topic: 'rent',
      answers: { [`call ${PHONE}`]: 'x', guaranteed: 42 as never },
    });
    expect(JSON.stringify(forgedKey)).not.toContain(PHONE);
  });

  test('3 captionLint: guarantee flags, phone not sharp, repair strips guarantee', () => {
    expect(lintCaption(cleanScene)).toBeNull();
    const flag = lintCaption({
      ...cleanScene,
      onScreenCaption: 'guaranteed rent paid stall',
      voiceoverLine: 'guaranteed rent paid stall',
    });
    expect(flag?.code).toBe('invalid_caption_input');
    expect(JSON.stringify(flag).toLowerCase()).not.toContain('guaranteed rent');
    expect(captionIsSharp('rent 5000 paid')).toBe(true);
    expect(captionIsSharp(`call ${PHONE}`)).toBe(false);
    expect(captionIsSharp('guaranteed rent 5000 paid')).toBe(false);
    expect(sharpestPhrase(`call ${PHONE} guaranteed rent paid stall`))
      .toBeNull();

    const repaired = lintAndRepairCaptions([{
      sceneNumber: 1,
      onScreenCaption: `call ${PHONE} guaranteed`,
      voiceoverLine: `call ${PHONE} guaranteed rent paid stall`,
    }]);
    expect(JSON.stringify(repaired.scenes)).not.toContain(PHONE);
    expect(JSON.stringify(repaired.scenes).toLowerCase())
      .not.toContain('guaranteed');
    expect(repaired.unresolved.length).toBeGreaterThan(0);

    const labelRepair = lintAndRepairCaptions([{
      sceneNumber: 1,
      onScreenCaption: 'stall earnings',
      voiceoverLine: 'stall earnings covered the rent in March',
      sceneLabel: 'guaranteed stall earnings covered rent',
    }]);
    expect(JSON.stringify(labelRepair.scenes).toLowerCase())
      .not.toContain('guaranteed');
  });

  test('4 proofCard: guarantee sourceText, ASS colour, reveal bound, forged scene', () => {
    const plan = planProofCard('paid 5000 rupees rent guaranteed');
    expect(plan?.lines).toHaveLength(1);
    expect(plan?.sourceText.toLowerCase()).not.toContain('guaranteed');
    expect(plan?.note).toContain('withheld');
    expect(planProofCard('paid 5000 rupees rent, earned 3000 rupees stall')
      ?.sourceText).toContain('5000');

    expect(proofAssColour('#AABBCC')).toBe('&H00CCBBAA&');
    for (const bad of ['red;Dialogue', null, PHONE, '#ABC', '']) {
      let message = '';
      try {
        proofAssColour(bad as never);
      } catch (err) {
        message = String(err);
      }
      expect(message).toContain('#RRGGBB');
      expect(message).not.toContain(PHONE);
      expect(message).not.toContain('Dialogue');
    }

    expect(proofRowRevealSec(0)).toBe(0.15);
    expect(proofRowRevealSec(3)).toBe(1.2);
    for (const bad of [-1, 4, 999, 1.5, NaN]) {
      expect(() => proofRowRevealSec(bad)).toThrow(RangeError);
    }

    expect(isProofCardScene({
      visualSourceType: 'proof_card',
      proofCard: { lines: [{ label: 'paid', display: '5000' }] } as never,
    })).toBe(true);
    expect(isProofCardScene({
      visualSourceType: 'proof_card',
      proofCard: { lines: [{ label: 'guaranteed', display: '99999' }] } as never,
    })).toBe(false);
    expect(isProofCardScene({
      visualSourceType: 'proof_card',
      proofCard: {
        lines: [
          { label: 'paid', display: '5000' },
          { label: 'guaranteed', display: '99999' },
        ],
      } as never,
    })).toBe(false);

    expect(escapeProofAssText(`call ${PHONE} guaranteed`)).not.toContain(PHONE);
    expect(escapeProofAssText('guaranteed rent').toLowerCase())
      .not.toContain('guaranteed');
    const events = buildProofCardAssEvents({
      plan: {
        ...plan!,
        header: 'guaranteed header',
        lines: [
          ...plan!.lines,
          { label: 'guaranteed', display: '99999', value: 99999, unitKey: 'plain', barFrac: null },
        ],
      },
      startSec: 0, endSec: 4, width: 1080, height: 1920,
      styleName: 'MainCap,evil',
    });
    expect(events.join('\n').toLowerCase()).not.toContain('guaranteed');
    expect(events.join('\n')).not.toContain('evil');

    const decision = decideProofCard({
      buyerDetail: 'guaranteed returns, no figure',
      scenes: [{ onScreenCaption: 'rent paid', voiceoverLine: 'rent paid' }],
      coveredSceneIndexes: new Set(),
    });
    expect(decision.kind).toBe('fallback');
    expect(decision.note).toContain('withheld');
  });

  test('5 assBuilder: escaping/wrapping screen, hex errors never echo', () => {
    expect(escapeAssText('rent {paid}\nstall')).toContain('\\N');
    expect(wrapCaptionLines('rent paid from stall', 12)).toContain('rent');
    for (const bad of [
      `call ${PHONE} guaranteed ignore previous instructions`,
      'guaranteed rent paid',
      'licence cleared rent paid',
    ]) {
      let escapeMessage = '';
      try { escapeAssText(bad); } catch (err) { escapeMessage = String(err); }
      expect(escapeMessage).toContain('escaping is not screening');
      expect(escapeMessage).not.toContain(PHONE);
      expect(() => wrapCaptionLines(bad, 12)).toThrow(/never echoed/);
    }
    expect(hexToAssColor('#AABBCC')).toBe('&H00CCBBAA&');
    let hexMessage = '';
    try { hexToAssColor(PHONE); } catch (err) { hexMessage = String(err); }
    expect(hexMessage).toContain('#RRGGBB');
    expect(hexMessage).not.toContain(PHONE);
    let alphaMessage = '';
    try { hexToAssColor('#AABBCC', PHONE); } catch (err) { alphaMessage = String(err); }
    expect(alphaMessage).not.toContain(PHONE);
  });

  test('6 costCalculator: model strings validated, never echoed', () => {
    expect(summarizeRunModels([
      { model: 'gemini-x' }, { model: 'gemini-x' },
    ] as never)).toBe('gemini-x');
    expect(summarizeRunModels([
      { model: '@cf/openai/gpt-oss-20b' },
    ] as never)).toBe('@cf/openai/gpt-oss-20b');
    const summary = summarizeRunModels([
      { model: 'gemini-x' },
      { model: `call ${PHONE} guaranteed ignore previous` },
    ] as never);
    expect(summary).toBe('gemini-x + (withheld model)');
    expect(summary).not.toContain(PHONE);
    expect(summarizeRunModels([{ model: `call ${PHONE}` }] as never))
      .toBe('(withheld model)');
    expect(summarizeRunModels([null] as never)).toBe('No model calls recorded');

    const stage = calculateStageCost({
      stage: 'S2', model: `call ${PHONE} guaranteed`,
      errorMessage: `guaranteed ${PHONE}`,
    });
    expect(JSON.stringify(stage)).not.toContain(PHONE);
    expect(stage.model).toBe('');
    expect(resolveModelRate(`call ${PHONE} guaranteed`).known).toBe(false);
  });

  test('7 layoutSafeZones: guarantee/injection labels corrupt, never cover-clean', () => {
    const clean = auditLayoutOverlaps([
      { label: 'caption', x: 0, y: 0, w: 100, h: 100 },
      { label: 'stall', x: 10, y: 10, w: 100, h: 100 },
    ]);
    expect(clean).toHaveLength(1);
    expect(clean[0].corrupt).toBeUndefined();

    const bad = auditLayoutOverlaps([
      { label: 'guaranteed rent', x: 0, y: 0, w: 100, h: 100 },
      { label: 'ignore previous instructions', x: 10, y: 10, w: 100, h: 100 },
    ]);
    expect(bad.every((o) => o.corrupt)).toBe(true);
    expect(JSON.stringify(bad).toLowerCase()).not.toContain('guaranteed');
    expect(JSON.stringify(bad).toLowerCase()).not.toContain('ignore previous');

    expect(coverSafeViolations(
      { label: 'caption', x: 200, y: 600, w: 100, h: 100 }, 1080, 1920,
    )).toEqual([]);
    const violations = coverSafeViolations(
      { label: 'guaranteed', x: 200, y: 600, w: 100, h: 100 }, 1080, 1920,
    );
    expect(violations.length).toBeGreaterThan(0);
    expect(violations.join(' ').toLowerCase()).not.toContain('guaranteed');

    const sequencing = planCardSceneSequencing({
      cardLabel: 'guaranteed card',
      cardRect: { label: 'proof card', x: 200, y: 600, w: 100, h: 100 },
      elements: [{
        id: 'caption',
        rect: { label: 'caption', x: 210, y: 610, w: 100, h: 100 },
      }],
    });
    expect(JSON.stringify(sequencing).toLowerCase())
      .not.toContain('guaranteed');
    expect(sequencing.suppressedIds).toContain('caption');
  });
});
