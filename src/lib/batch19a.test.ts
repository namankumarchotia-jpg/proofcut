import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAssSubtitleForRun,
  captionLayoutForFrame,
  measureRenderGeometry,
} from './assBuilder';
import {
  COVER_GRID_SAFE_BAND,
  SAFE_ZONES,
  coverGridCropViolations,
  safeZoneViolations,
} from './brainRules';
import { canvasCaptionColumn } from './canvasEffectsRenderer';
import { auditFirstThreeSeconds } from './failureFloor';
import { buildHookCardPlan, hookCardLayout } from './hookVisualMatch';
import {
  CAPTION_CENTER_Y_FRAC,
  COVER_BAND,
  SUBTITLE_CENTER_Y_FRAC,
  TEXT_SAFE_INSETS,
  coverSafeTextBox,
  safeTextBox,
} from './layoutSafeZones';
import { proofCardLayout, type ProofCardLine } from './proofCard';
import {
  RAPID_LIST_DEFAULT_CONFIG,
  buildRapidListRecord,
  rapidListLayout,
  rapidListVariantConfig,
} from './rapidListFormat';
import { creatorPlaceholderPreviewState } from './sceneCardPreview';
import {
  TEXT_CARD_SETTLE_TRAVEL_FRAC,
  textCardLayout,
  textCardScaledLayout,
} from './textCardTreatment';
import { TYPE_SCALE_PRESET_IDS } from './typeScale';

// Batch 19A — layout safe-zone redesign. Batch 18 measured the old
// geometry honestly FAILING the existing audits (rapid title
// y~134 above the cover band, subtitle centre 88% inside the
// bottom UI, caption marginL 76 / marginR 128 inside the safe
// insets, hook/proof paper x~87 w~907 bottom 85.5%, placeholder
// bottom 82%, text panel x~49 y~77). These tests measure the new
// geometry against the SAME audit functions — thresholds were
// not weakened; the layout moved inside them:
//   safe box  x 120..888, y 288..1248 (SAFE_ZONES.all)
//   cover∩safe x 120..888, y 480..1248 (all persistent text)

type Box = { x: number; y: number; width: number; height: number };
const box = (x: number, y: number, w: number, h: number): Box => ({
  x, y, width: w, height: h,
});
const assertSafeAndCover = (b: Box, label: string) => {
  assert.deepEqual(safeZoneViolations(b, 'all'), [], `${label} safe-zone`);
  assert.deepEqual(
    coverGridCropViolations([{ label, y: b.y, height: b.height }]),
    [],
    `${label} cover band`,
  );
};

describe('batch19a shared constants mirror the audits (no loosening)', () => {
  it('layoutSafeZones equals brainRules SAFE_ZONES.all + cover band', () => {
    assert.deepEqual({ ...TEXT_SAFE_INSETS }, { ...SAFE_ZONES.all });
    assert.equal(COVER_BAND.top, COVER_GRID_SAFE_BAND.top);
    assert.equal(COVER_BAND.bottom, COVER_GRID_SAFE_BAND.bottom);
    assert.deepEqual(coverSafeTextBox(1080, 1920), {
      x: 120, y: 480, w: 768, h: 768, right: 888, bottom: 1248,
    });
    assert.deepEqual(safeTextBox(1080, 1920), {
      x: 120, y: 288, w: 768, h: 960, right: 888, bottom: 1248,
    });
    // Canvas half-scale box is the same box halved (preview parity).
    assert.deepEqual(coverSafeTextBox(540, 960), {
      x: 60, y: 240, w: 384, h: 384, right: 444, bottom: 624,
    });
  });
});

describe('batch19a standard / verdict caption + subtitle geometry', () => {
  it('every karaoke style, both margin presets: column inside safe box', () => {
    for (const baseFontSizePx of [28, 32, 33, 36]) {
      for (const extraMargin of [false, true]) {
        const l = captionLayoutForFrame({
          playResX: 1080, playResY: 1920, baseFontSizePx, extraMargin,
        });
        assert.ok(l.marginL >= 120, `marginL ${l.marginL}`);
        assert.ok(1080 - l.marginR <= 888, `right edge ${1080 - l.marginR}`);
        assert.equal(l.captionY, 1020);
        assert.equal(l.subtitleY, 1194);
        // Worst-case blocks: caption 3 lines at the style size,
        // subtitle 2-line zone — both inside cover∩safe.
        const capH = 3 * l.fontSizePx * 1.15;
        assertSafeAndCover(
          box(l.marginL, l.captionY - capH / 2, l.safeWidthPx, capH),
          `caption ${baseFontSizePx} extra=${extraMargin}`,
        );
        assertSafeAndCover(
          box(l.marginL, l.subtitleY - 54, l.safeWidthPx, 108),
          `subtitle ${baseFontSizePx} extra=${extraMargin}`,
        );
        // Backing band behind the caption, inside the safe column.
        const b = l.backing;
        assert.ok(b.xFrac * 1080 >= 120 && (b.xFrac + b.wFrac) * 1080 <= 888);
        assert.ok(b.yFrac * 1920 >= 480 && (b.yFrac + b.hFrac) * 1920 <= 1248);
      }
    }
  });

  it('verdict_5 first frame passes cover + sound-off audits on measured geometry', () => {
    const run = {
      title: 'Verdict geometry',
      karaokeStyle: 'quiet_11pm',
      scenes: [
        {
          sceneNumber: 1, durationSec: 2.4,
          onScreenCaption: '₹40,000 idle, zero earned',
          voiceoverLine: 'I kept forty thousand rupees idle',
        },
        {
          sceneNumber: 2, durationSec: 2.4,
          onScreenCaption: 'inflation eats idle cash',
          voiceoverLine: 'Inflation eats idle cash every year',
        },
      ],
    } as never;
    const geo = measureRenderGeometry({ run });
    assert.deepEqual(coverGridCropViolations(geo.coverBoxes), [],
      JSON.stringify(geo.coverBoxes));
    assert.ok(geo.captionBox);
    assert.deepEqual(safeZoneViolations(geo.captionBox!, 'all'), []);
    const audit = auditFirstThreeSeconds({
      shape: 'verdict_5',
      hook: '₹40,000 sat idle for a year',
      scene1: {
        voiceoverLine: 'I kept forty thousand rupees idle',
        onScreenCaption: '₹40,000 idle, zero earned',
        visualDescription: 'hands flipping a passbook, cash beside the idle balance',
        visualKind: 'premise',
      },
      scenes: [
        { durationSec: 2.4, visualKind: 'premise', caption: '₹40,000 idle, zero earned', hasMotion: true },
        { durationSec: 2.4, visualKind: 'proof', caption: 'inflation eats idle cash' },
      ],
      coverBoxes: geo.coverBoxes,
      captionBox: geo.captionBox ?? undefined,
      geometrySource: geo.source,
    });
    assert.equal(audit.checks.find((c) => c.id === 'cover_grid_safe')!.pass, true,
      audit.checks.find((c) => c.id === 'cover_grid_safe')!.evidence);
    assert.equal(audit.checks.find((c) => c.id === 'sound_off_legibility')!.pass, true,
      audit.checks.find((c) => c.id === 'sound_off_legibility')!.evidence);
  });

  it('long caption shrink-fit block stays inside the box', () => {
    const run = {
      title: 'Long',
      karaokeStyle: 'bold_pop',
      scenes: [{
        sceneNumber: 1, durationSec: 2.4,
        onScreenCaption: 'this caption is deliberately far too long for one line of the frame',
        voiceoverLine: 'spoken line here',
      }],
    } as never;
    const geo = measureRenderGeometry({ run });
    assert.ok(geo.captionBox);
    assertSafeAndCover(geo.captionBox!, 'long caption');
    assert.deepEqual(coverGridCropViolations(geo.coverBoxes), []);
  });
});

describe('batch19a rapid-list stack geometry', () => {
  const labelsFor = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      i === n - 1 ? 'follow for the fix' : `mistake ${i + 1} costs you`);

  it('title/list/end/subtitle inside cover∩safe, card in safe top strip, disjoint', () => {
    for (const preset of TYPE_SCALE_PRESET_IDS) {
      for (const pointCount of [5, 7, 9, 12]) {
        const layout = rapidListLayout({
          config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount, typeScalePreset: preset },
          titleText: `${pointCount} reasons savings lose value`,
          labels: labelsFor(pointCount),
          handle: '@creator',
          endCardCtaText: 'follow for the fix',
        });
        const ctx = `${preset} ${pointCount}pts`;
        assert.equal(layout.fits, true, `${ctx}: ${layout.hardFailures?.join('; ')}`);
        assertSafeAndCover(box(layout.title.x, layout.title.y, layout.title.w, layout.title.h), `${ctx} title`);
        assertSafeAndCover(
          box(layout.list.x, layout.list.y, layout.list.w, layout.list.h ?? 0),
          `${ctx} list zone`,
        );
        for (const row of layout.list.rows) {
          assertSafeAndCover(box(row.x, row.y, row.w, row.h), `${ctx} row ${row.index}`);
          assert.ok(row.y + row.h <= layout.endCard.y, `${ctx} row ${row.index} into end card`);
        }
        assertSafeAndCover(
          box(layout.endCard.x, layout.endCard.y, layout.endCard.w, layout.endCard.h),
          `${ctx} end card`,
        );
        const cz = layout.captionZone!;
        assertSafeAndCover(box(cz.x, cz.y, cz.w, cz.h), `${ctx} subtitle zone`);
        assert.equal(cz.y + cz.h, 1248, `${ctx} subtitle zone bottom = safe edge`);
        // Card image: safe zone (below top HUD), above cover band.
        assert.deepEqual(
          safeZoneViolations(box(layout.card.x, layout.card.y, layout.card.w, layout.card.h), 'all'),
          [],
          `${ctx} card safe-zone`,
        );
        assert.ok(layout.card.y + layout.card.h <= layout.title.y, `${ctx} card disjoint above title`);
      }
    }
  });

  it('two-tier verdict captions (long labels) fit with >=3 visible rows', () => {
    const labels = [
      'Your savings account protects the bank',
      'Your landlord raises rent every year',
      'That subscription quietly eats your salary',
      'Minimum payments keep banks rich, you poor',
      'Budgeting apps profit when you quit',
      'Payday spending is the real trap',
      'Not following is your costliest mistake',
    ];
    const layout = rapidListLayout({
      config: rapidListVariantConfig('two_tier'),
      titleText: '7 reasons savings lose value',
      labels,
      handle: '@creator',
      endCardCtaText: labels[6],
    });
    assert.equal(layout.fits, true, layout.hardFailures?.join('; '));
    assert.ok(layout.list.visibleRowCap! >= 3, `cap ${layout.list.visibleRowCap}`);
    assertSafeAndCover(box(layout.title.x, layout.title.y, layout.title.w, layout.title.h), 'two-tier title');
    assertSafeAndCover(
      box(layout.captionZone!.x, layout.captionZone!.y, layout.captionZone!.w, layout.captionZone!.h),
      'two-tier subtitle zone',
    );
  });

  it('measured rapid geometry passes cover + caption safe-zone audits', () => {
    const points = labelsFor(5).map((label, i) => ({
      index: i + 1,
      kind: i === 4 ? ('cta' as const) : ('point' as const),
      spokenLine: i === 4 ? 'follow for the fix' : `point ${i + 1} hurts you`,
      label,
      visualQuery: `reaction ${i + 1}`,
    }));
    const record = buildRapidListRecord({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 5 },
      titleHook: '5 reasons your savings lose',
      handle: '@creator',
      points,
      cardLaneNote: 'test',
    });
    const run = {
      title: 'Rapid geometry',
      karaokeStyle: 'quiet_11pm',
      rapidList: record,
      scenes: points.map((pt, i) => ({
        sceneNumber: i + 1, durationSec: 1.5,
        onScreenCaption: pt.label, voiceoverLine: pt.spokenLine,
      })),
    } as never;
    const geo = measureRenderGeometry({ run });
    assert.deepEqual(coverGridCropViolations(geo.coverBoxes), [],
      JSON.stringify(geo.coverBoxes));
    assert.ok(geo.captionBox);
    assert.deepEqual(safeZoneViolations(geo.captionBox!, 'all'), []);
  });

  it('ASS rapid events anchor inside the safe column / stack', () => {
    const points = labelsFor(7).map((label, i) => ({
      index: i + 1,
      kind: i === 6 ? ('cta' as const) : ('point' as const),
      spokenLine: i === 6 ? 'follow for the fix' : `point ${i + 1} hurts you`,
      label,
      visualQuery: `reaction ${i + 1}`,
    }));
    const record = buildRapidListRecord({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons your savings lose',
      handle: '@creator',
      points,
      cardLaneNote: 'test',
    });
    const run = {
      title: 'Rapid ASS',
      karaokeStyle: 'quiet_11pm',
      rapidList: record,
      scenes: points.map((pt, i) => ({
        sceneNumber: i + 1, durationSec: 1.5,
        onScreenCaption: pt.label, voiceoverLine: pt.spokenLine,
      })),
    } as never;
    const ass = buildAssSubtitleForRun({ run });
    assert.ok(ass.includes('\\pos(120,480)'), 'title at cover top, safe margin');
    assert.ok(ass.includes('\\pos(120,1194)'), 'subtitle in subtitle zone');
    for (const line of ass.split('\n').filter((l) => l.includes(',RLLabel,'))) {
      const m = line.match(/\\pos\((\d+),(\d+)\)/);
      assert.ok(m, line);
      assert.equal(Number(m![1]), 120);
      assert.ok(Number(m![2]) >= 480 && Number(m![2]) < 992, `label y ${m![2]}`);
    }
  });
});

describe('batch19a hook / proof / text card / placeholder geometry', () => {
  it('hook card paper inside cover∩safe, clear of caption centre', () => {
    for (const hook of [
      '₹40,000 sat idle for a year and earned nothing',
      '5 reasons your savings lose to inflation every single year you wait',
      'stop doing this',
    ]) {
      const layout = hookCardLayout(1080, 1920, buildHookCardPlan(hook, 'test'));
      assertSafeAndCover(
        box(layout.paper.x, layout.paper.y, layout.paper.w, layout.paper.h),
        `hook paper "${hook.slice(0, 24)}"`,
      );
      assert.ok(layout.paper.y + layout.paper.h <= 880, 'paper in card zone');
      // Offset sheet edge (+6/+8) also inside the safe box.
      assert.ok(layout.paper.x + layout.paper.w + 6 <= 888);
      for (const y of layout.lineYs) assert.ok(y >= 480 && y < 880, `line y ${y}`);
    }
  });

  it('proof card paper (1-4 lines, both placements) inside cover∩safe', () => {
    const mk = (n: number): ProofCardLine[] =>
      Array.from({ length: n }, (_, i) => ({
        label: `figure ${i + 1}`, display: `₹${(i + 1) * 1000}`,
        unitKey: 'inr', barFrac: i / Math.max(1, n - 1),
      })) as ProofCardLine[];
    for (const n of [1, 2, 3, 4]) {
      for (const placement of ['upper', 'lower'] as const) {
        const layout = proofCardLayout(1080, 1920, mk(n), placement);
        assertSafeAndCover(
          box(layout.paper.x, layout.paper.y, layout.paper.w, layout.paper.h),
          `proof ${placement} ${n} lines`,
        );
        assert.ok(layout.paper.x + layout.paper.w + 6 <= 888, 'offset edge inside');
        if (placement === 'upper') {
          assert.ok(layout.paper.y + layout.paper.h <= 880,
            `upper ${n}-line paper bottom ${layout.paper.y + layout.paper.h} clear of caption`);
        } else {
          assert.equal(layout.paper.y + layout.paper.h, 1248);
        }
        for (const row of layout.rows) {
          assert.ok(row.labelX >= 120 && row.figureRightX <= 888);
        }
      }
    }
  });

  it('text card panel + hairlines inside the box at rest, settle and full scale', () => {
    const base = textCardLayout(1080, 1920);
    assertSafeAndCover(box(base.panel.x, base.panel.y, base.panel.w, base.panel.h), 'panel');
    const settlePx = Math.round(1920 * TEXT_CARD_SETTLE_TRAVEL_FRAC);
    assertSafeAndCover(
      box(base.panel.x, base.panel.y + settlePx, base.panel.w, base.panel.h),
      'panel during settle',
    );
    const scaled = textCardScaledLayout(1080, 1920, 1);
    assertSafeAndCover(
      box(scaled.panel.x, scaled.panel.y, scaled.panel.w, scaled.panel.h),
      'panel at full scale',
    );
    for (const layout of [base, scaled]) {
      assert.ok(layout.hairline.x >= 120);
      assert.ok(layout.hairline.x + layout.hairline.w <= 888);
      for (const y of layout.hairline.ys) assert.ok(y >= 480 && y <= 1248, `hairline y ${y}`);
    }
    // Preview half-scale parity: panel halves exactly.
    const half = textCardLayout(540, 960);
    assert.equal(half.panel.x * 2, base.panel.x);
    assert.equal(half.panel.y * 2, base.panel.y);
  });

  it('creator placeholder block inside cover∩safe, fitted type', () => {
    for (const text of [
      'NEEDS YOUR CLIP — scene 1: film yourself holding the passbook (about 5s, portrait). No footage was invented for this scene.',
      'NEEDS YOUR CLIP — scene 3: record your screen showing the savings account balance and the interest credited this year, then say the line to camera. No footage was invented for this scene.',
    ]) {
      const ph = creatorPlaceholderPreviewState({ text, width: 1080, height: 1920 });
      const blockH = ph.lines.length * ph.lineHeightPx;
      const longest = Math.max(...ph.lines.map((l) => l.length));
      const estW = longest * ph.fontPx * 0.6;
      assertSafeAndCover(
        box(ph.centreX - estW / 2, ph.bottomY - blockH, estW, blockH),
        'placeholder block',
      );
      assert.equal(ph.bottomY, 880);
    }
  });

  it('measureRenderGeometry includes first-frame card/panel/placeholder boxes', () => {
    const baseScene = {
      sceneNumber: 1, durationSec: 2.4,
      onScreenCaption: '₹40,000 idle, zero earned',
      voiceoverLine: 'I kept forty thousand rupees idle',
    };
    const hookRun = {
      title: 'Hook', karaokeStyle: 'quiet_11pm',
      scenes: [{ ...baseScene, hookCard: buildHookCardPlan('₹40,000 sat idle for a year', 'test') }],
    } as never;
    const proofRun = {
      title: 'Proof', karaokeStyle: 'quiet_11pm',
      scenes: [{
        ...baseScene,
        proofCard: {
          kind: 'proof_card', header: 'FROM YOUR NOTE',
          lines: [{ label: 'idle', display: '₹40,000', unitKey: 'inr', barFrac: 1 }],
        },
      }],
    } as never;
    const placeholderRun = {
      title: 'Placeholder', karaokeStyle: 'quiet_11pm',
      scenes: [{
        ...baseScene,
        visualSourceType: 'text_card', fallbackRung: 'text_card', visualIntent: 'textCard',
        creatorPlaceholder: {
          onFrameText: 'NEEDS YOUR CLIP — scene 1: film yourself (about 5s, portrait). No footage was invented for this scene.',
        },
      }],
    } as never;
    for (const [name, run] of [['hook', hookRun], ['proof', proofRun], ['placeholder', placeholderRun]] as const) {
      const geo = measureRenderGeometry({ run });
      assert.deepEqual(coverGridCropViolations(geo.coverBoxes), [],
        `${name}: ${JSON.stringify(geo.coverBoxes)}`);
      assert.ok(geo.captionBox && safeZoneViolations(geo.captionBox, 'all').length === 0,
        `${name} caption safe`);
    }
    const phGeo = measureRenderGeometry({ run: placeholderRun });
    assert.ok(phGeo.coverBoxes.some((b) => b.label === 'creator placeholder text'));
    assert.ok(phGeo.coverBoxes.some((b) => b.label === 'text card panel'));
  });
});

describe('batch19a canvas preview parity', () => {
  it('canvas column + centres are exactly half the ASS geometry', () => {
    for (const preset of ['instagram_reels_standard', 'extra_margin_night'] as const) {
      const layout = captionLayoutForFrame({
        playResX: 1080, playResY: 1920, baseFontSizePx: 32,
        extraMargin: preset === 'extra_margin_night',
      });
      const col = canvasCaptionColumn(preset);
      assert.equal(col.leftPad * 2, layout.marginL);
      assert.equal(col.safeMaxW * 2, layout.safeWidthPx);
      assert.equal((540 - col.leftPad - col.safeMaxW) * 2, layout.marginR);
    }
    assert.equal(Math.round(960 * CAPTION_CENTER_Y_FRAC) * 2, 1020);
    assert.equal(Math.round(960 * SUBTITLE_CENTER_Y_FRAC) * 2, 1194);
    // Hook/proof paper halves exactly at preview size.
    const plan = buildHookCardPlan('₹40,000 sat idle for a year and earned nothing', 'test');
    const full = hookCardLayout(1080, 1920, plan).paper;
    const half = hookCardLayout(540, 960, plan).paper;
    assert.equal(half.x * 2, full.x);
    assert.equal(half.y * 2, full.y);
    assert.ok(Math.abs(half.w * 2 - full.w) <= 2);
    assert.ok(Math.abs(half.h * 2 - full.h) <= 2);
  });
});
