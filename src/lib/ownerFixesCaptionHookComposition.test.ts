// Batch 46 part B — owner fixes 5-7 at source (captionGrammar,
// hookScore, compositionScore). In-memory only, fake numbers.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  CAPTION_GRAMMARS,
  auditCaptionGate,
  captionAlignment,
  captionNumbers,
  deriveCaptionFromSpeech,
  isCanonicalCaptionGrammar,
  selectCaptionGrammarWithProvenance,
} from './captionGrammar';
import {
  buildThumbnailOptionsBlueprint,
  computeHookScore,
  computeRetentionRead,
  first3HookOverlapSec,
  truncateHookCaptionOverlay,
} from './hookScore';
import {
  SPIRAL_POINTS,
  THIRDS_POINTS,
  cropWindowForFocalPoint,
  focalTargetFrac,
  frameInFrameLayout,
  scoreComposition,
  verticalCropWindow,
} from './compositionScore';
import type { ReelScene } from '../types/studio';

const grammar = CAPTION_GRAMMARS.talking_head_finance;
const scene = (o: Record<string, unknown> = {}): ReelScene =>
  ({
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'creator_original',
    visualDescription: '',
    onScreenCaption: 'stall rent 5000 paid',
    voiceoverLine: 'stall rent 5000 paid today',
    soundCue: '',
    safeZoneNote: '',
    ...o,
  }) as ReelScene;

describe('owner fix 5: captionGrammar', () => {
  test('missing/corrupt duration blocks; good caption still passes', () => {
    const noDur = auditCaptionGate({
      caption: 'stall rent 5000 paid',
      voiceoverLine: 'stall rent 5000 paid today',
      grammar,
    });
    assert.equal(noDur.passed, false);
    assert.equal(noDur.charsPerSec, null);
    assert.match(noDur.blocking.join(' '), /durationSec missing/);
    const good = auditCaptionGate({
      caption: 'stall rent 5000 paid',
      voiceoverLine: 'stall rent 5000 paid today',
      grammar,
      durationSec: 3,
    });
    assert.equal(good.passed, true, JSON.stringify(good));
  });

  test('maxCharsPerLine bounded: Infinity never disables wrap check', () => {
    const gate = auditCaptionGate({
      caption: 'stall rent 5000 paid today morning counter extra words here',
      voiceoverLine:
        'stall rent 5000 paid today morning counter extra words here',
      grammar,
      durationSec: 10,
      maxCharsPerLine: Infinity,
    });
    assert.equal(gate.passed, false);
    assert.match(gate.blocking.join(' '), /maxCharsPerLine/);
  });

  test('forged grammar blocks and is judged canonically; table frozen', () => {
    assert.equal(Object.isFrozen(CAPTION_GRAMMARS), true);
    assert.equal(Object.isFrozen(grammar), true);
    assert.equal(isCanonicalCaptionGrammar(grammar), true);
    assert.equal(
      isCanonicalCaptionGrammar({ ...grammar, minAlignment: 0 }),
      false,
    );
    const gate = auditCaptionGate({
      caption: 'notebook pen desk',
      voiceoverLine: 'index fund returns compound yearly',
      grammar: {
        ...grammar,
        source: 'title_only',
        minAlignment: 0,
        maxWords: 99,
        maxCharsPerLine: 999,
        maxLines: 99,
        maxCharsPerSec: 9999,
      } as never,
      durationSec: 3,
    });
    assert.equal(gate.passed, false);
    assert.match(gate.blocking.join(' '), /canonical/);
    assert.equal(
      deriveCaptionFromSpeech('stall rent 5000 paid today', {
        ...grammar,
        minAlignment: 0,
      } as never),
      null,
    );
  });

  test('sensitive/invisible caption+voice block without echo', () => {
    const phone = auditCaptionGate({
      caption: 'call 9876543210 stall rent',
      voiceoverLine: 'call 9876543210 stall rent today',
      grammar,
      durationSec: 3,
    });
    assert.equal(phone.passed, false);
    assert.ok(!JSON.stringify(phone).includes('9876543210'));
    const invisible = auditCaptionGate({
      caption: 'stall rent\u202e 5000 paid',
      voiceoverLine: 'stall rent 5000 paid today',
      grammar,
      durationSec: 3,
    });
    assert.equal(invisible.passed, false);
  });

  test('non-ASCII digits tokenise as figures', () => {
    assert.deepEqual([...captionNumbers('rent ५०००')], [5000]);
    assert.ok(captionAlignment('rent ५००० stall', 'rent 9000 stall').score < 1);
    assert.equal(
      captionAlignment('rent ५००० stall', 'rent 5000 stall').score,
      1,
    );
  });

  test('exact booleans and null degrade', () => {
    assert.equal(
      selectCaptionGrammarWithProvenance({
        niche: 'finance',
        isRapidList: 'false',
      } as never).grammar.type,
      'talking_head_finance',
    );
    assert.equal(
      selectCaptionGrammarWithProvenance(null as never).confidence,
      'default_fallback',
    );
    assert.equal(auditCaptionGate(null as never).passed, false);
  });
});

describe('owner fix 6: hookScore', () => {
  test('hook figure itself must appear in first 3s', () => {
    const mismatch = computeHookScore({
      hook: 'stall rent 5000 paid today',
      scenes: [
        scene({
          onScreenCaption: 'stall rent 9999 paid today',
          voiceoverLine: 'stall rent 9999 paid today',
        }),
      ],
    });
    assert.equal(mismatch.hookAppearsInFirst3Sec, false);
    assert.ok(mismatch.score < 9.7, `score ${mismatch.score}`);
    assert.match(
      mismatch.reasons[2].evidence,
      /figure\(s\) 5000 absent/,
    );
    const good = computeHookScore({
      hook: 'stall rent 5000 paid today',
      scenes: [scene()],
    });
    assert.equal(good.hookAppearsInFirst3Sec, true);
    // Devanagari hook figure matches its ASCII rendering on screen.
    assert.equal(
      computeHookScore({ hook: 'stall rent ५००० paid', scenes: [scene()] })
        .hookAppearsInFirst3Sec,
      true,
    );
  });

  test('sensitive/invisible/placeholder blocks; summaries never echo raw', () => {
    const phone = computeHookScore({
      hook: 'call 9876543210 stall rent',
      scenes: [
        scene({
          onScreenCaption: 'call 9876543210 stall rent',
          voiceoverLine: 'call 9876543210 stall rent today',
        }),
      ],
    });
    assert.equal(phone.score, 0);
    assert.ok(!JSON.stringify(phone).includes('9876543210'));
    const good = computeHookScore({
      hook: 'stall rent 5000 paid today',
      scenes: [scene()],
    });
    assert.ok(!good.screenSummary.includes('stall rent'));
    assert.ok(!good.audioSummary.includes('stall rent'));
    assert.equal(truncateHookCaptionOverlay('call 9876543210 now'), '');
  });

  test('thumbnail blueprint invents no contrast scan without frames', () => {
    const thumbs = buildThumbnailOptionsBlueprint({
      hook: 'stall rent paid',
      scenes: [scene(), scene({ sceneNumber: 2 })],
    });
    assert.equal(thumbs.length, 3);
    assert.match(thumbs[1].reason, /contrast unmeasured/);
    assert.ok(!thumbs[1].reason.includes('checked for luminance contrast'));
    assert.ok(!thumbs[1].reason.includes('canvas scan'));
    assert.match(thumbs[1].label, /contrast unmeasured/);
  });

  test('retention does not trust a supplied score object; recomputes', () => {
    const forged = computeRetentionRead([scene()], {
      score: 9,
      hookAppearsInFirst3Sec: true,
    } as never);
    assert.notEqual(forged.points[0].risk, 'low');
    const recomputed = computeRetentionRead(
      [
        scene({
          onScreenCaption: 'other words here now',
          voiceoverLine: 'other words here now',
        }),
      ],
      { score: 9, hookAppearsInFirst3Sec: true } as never,
      { hook: 'stall rent 5000 paid' },
    );
    assert.equal(recomputed.points[0].risk, 'high');
  });

  test('distinct hook terms only; bounds and null degrade', () => {
    assert.equal(
      first3HookOverlapSec('rent trap', [
        scene({ onScreenCaption: 'rent rent', voiceoverLine: '' }),
      ]),
      0,
    );
    assert.equal(computeHookScore(null as never).score, 0);
    assert.deepEqual(buildThumbnailOptionsBlueprint(null as never), []);
    assert.equal(computeRetentionRead(null as never).points[0].risk, 'high');
    const many = Array.from({ length: 31 }, (_, i) =>
      scene({ sceneNumber: i + 1 }),
    );
    assert.equal(
      computeHookScore({ hook: 'stall rent paid', scenes: many }).score,
      0,
    );
  });
});

describe('owner fix 7: compositionScore', () => {
  test('caption band in-frame and clear for tall inner pictures', () => {
    for (const position of ['centre', 'upper', 'lower'] as const) {
      for (const innerAspect of [0.1, 0.2, 0.5625, 1, 10]) {
        const l = frameInFrameLayout({
          innerWidthFrac: 0.94,
          innerAspect,
          canvasAspect: 9 / 16,
          position,
        });
        const b = l.captionBand;
        const i = l.inner;
        assert.ok(b.y >= 0 && b.y + b.h <= 1, `${position} ${innerAspect}`);
        assert.ok(i.y >= 0 && i.y + i.h <= 1, `${position} ${innerAspect}`);
        assert.ok(
          !(b.y < i.y + i.h && i.y < b.y + b.h),
          `band overlaps inner ${position} ${innerAspect}`,
        );
      }
    }
    const def = frameInFrameLayout();
    assert.equal(def.measured, true);
    assert.ok(def.captionBand.y >= def.inner.y + def.inner.h);
  });

  test('position validated; focal points frozen', () => {
    const garbage = frameInFrameLayout({
      innerWidthFrac: 0.94,
      innerAspect: 0.1,
      position: 'garbage' as never,
    });
    assert.equal(garbage.measured, false);
    assert.ok(garbage.captionBand.y + garbage.captionBand.h <= 1);
    assert.equal(Object.isFrozen(THIRDS_POINTS), true);
    assert.equal(Object.isFrozen(THIRDS_POINTS[0]), true);
    assert.equal(Object.isFrozen(SPIRAL_POINTS), true);
    assert.equal(Object.isFrozen(SPIRAL_POINTS[0]), true);
  });

  test('crop bounds and honest fits; focal validation; null degrade', () => {
    const extreme = verticalCropWindow({
      sourceW: 1000000000,
      sourceH: 10,
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
      targetAspect: 1000,
    });
    assert.equal(extreme.measured, false);
    assert.equal(extreme.fits, false);
    const wide = verticalCropWindow({
      sourceW: 1920,
      sourceH: 1080,
      subjectBox: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 },
    });
    assert.equal(wide.measured, true);
    assert.equal(wide.fits, false);
    assert.ok(Number.isNaN(focalTargetFrac({ x: NaN, y: NaN }).x));
    assert.equal(scoreComposition(null as never).measured, false);
    assert.equal(verticalCropWindow(null as never).measured, false);
    assert.equal(cropWindowForFocalPoint(null as never).measured, false);
    assert.equal(
      scoreComposition({
        subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
        canvasAspect: 1000,
      }).measured,
      false,
    );
  });
});
