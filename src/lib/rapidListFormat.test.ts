import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  RAPID_LIST_DEFAULT_CONFIG,
  RAPID_LIST_MIN_TITLE_FONT_PX,
  buildRapidListRecord,
  countWrappedLines,
  fitRapidListTitle,
  lintRapidList,
  normalizeRapidListConfig,
  rapidListLayout,
  rapidListPacingPlan,
  rapidListPointsFromScenes,
  rapidListPromptBlock,
  rapidListScriptViolations,
  rapidListWordBudget,
  RAPID_LIST_VARIANTS,
  detectVerdictLine,
  lintRapidListStance,
  rapidListVariantConfig,
  rapidListVariantPromptBlock,
  rapidListVariantScriptViolations,
  rapidListVariantWordBudget,
  resolveRapidListVariant,
  VERDICT_BUDGET_AB_CONFIGS,
  rapidListConfigWordBudget,
  rapidListPreviewLayers,
  verdictBudgetModeConfig,
  verdictBudgetModeEvidence,
  shortenRapidListTitleForDisplay,
  type RapidListPoint,
} from './rapidListFormat';
import { deriveVoiceLineDurations, retimeScenesToVoice } from './coherenceLint';
import { TYPE_SCALE_PRESET_IDS } from './typeScale';

const goodPoints = (n = 7): RapidListPoint[] =>
  Array.from({ length: n }, (_, i) => ({
    index: i + 1,
    kind: i === n - 1 ? ('cta' as const) : ('point' as const),
    spokenLine:
      i === n - 1 ? 'you never follow me' : `point ${['one','two','three','four','five','six'][i] ?? 'x'} hurts you`,
    label: i === n - 1 ? 'follow for the fix' : `mistake ${['one','two','three','four','five','six'][i] ?? 'x'} hurts you`,
    visualQuery: `reaction face ${i + 1}`,
    cardAssetId: i === n - 1 ? undefined : `mat-${i + 1}`,
    cardLicence: 'licence unknown',
  }));

describe('normalizeRapidListConfig', () => {
  it('defaults: 7 points, 1.5s, Perfect Fourth, meme cards', () => {
    const { config, notes } = normalizeRapidListConfig(undefined);
    assert.deepEqual(config, RAPID_LIST_DEFAULT_CONFIG);
    assert.deepEqual(notes, []);
  });

  it('clamps out-of-range values with disclosure', () => {
    const { config, notes } = normalizeRapidListConfig({ pointCount: 20, perPointSec: 3 });
    assert.equal(config.pointCount, 12);
    assert.equal(config.perPointSec, 1.6);
    assert.equal(notes.length, 2);
  });

  it('rejects unknown preset/cardSource back to defaults', () => {
    const { config } = normalizeRapidListConfig({ typeScalePreset: 'huge', cardSource: 'giphy' });
    assert.equal(config.typeScalePreset, 'perfect_fourth');
    assert.equal(config.cardSource, 'meme');
  });
});

describe('rapidListPacingPlan', () => {
  it('point count × per-point seconds, split ceiling never splits a point', () => {
    const plan = rapidListPacingPlan(RAPID_LIST_DEFAULT_CONFIG);
    assert.equal(plan.targetSceneCount, 7);
    assert.equal(plan.perSceneSec, 1.5);
    assert.equal(plan.targetTotalSec, 10.5);
    // Split-avoidance ceiling only — the spoken budget is 4 (below).
    assert.equal(plan.maxVoiceWordsPerScene, 7);
    // 10.5s is honestly outside the 20–30s export range.
    assert.equal(plan.totalInRange, false);
  });

  it('12 points at 1.6s lands in the export range', () => {
    const plan = rapidListPacingPlan({ ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 12, perPointSec: 1.6 });
    assert.equal(plan.targetTotalSec, 19.2);
    assert.equal(plan.totalInRange, false); // still under 20 — flagged, gate unchanged
  });
});

describe('rapidListPromptBlock', () => {
  it('encodes format structure and content lessons', () => {
    const block = rapidListPromptBlock(RAPID_LIST_DEFAULT_CONFIG, { handle: '@creator' });
    assert.match(block, /Exactly 7 scenes = 7 numbered points/);
    assert.match(block, /strongest point LAST/);
    assert.match(block, /never basic\/generic/);
    assert.match(block, /pattern interrupt/);
    assert.match(block, /NEVER write "follow for more"/);
    assert.match(block, /no digits in the voiceover/);
    assert.match(block, /do NOT write the number yourself/);
    // Cadence budget (live test: 5–6 word lines stretched to ~2.7s/point).
    assert.match(block, /3–4 words, hard maximum 4 words/);
    assert.match(block, /at most 28 spoken words total/);
    // Title length budget (live test: 46-char hook rendered 4 lines).
    assert.match(block, /at most 28 characters/);
    assert.match(block, /fit 2 big lines/);
  });

  it('word budget fits the per-point cut at a brisk pace', () => {
    assert.equal(rapidListWordBudget(1.2).maxWords, 3);
    assert.equal(rapidListWordBudget(1.5).maxWords, 4);
    assert.equal(rapidListWordBudget(1.6).maxWords, 4);
    // 7 points × 4 words at the live test's calm measured pace
    // (36 words / 19.1s ≈ 1.89wps) is 14.8s raw; the capped tempo
    // correction (×1.18) brings it to ~12.5s = 1.79s/point, inside the
    // pacing acceptance band (1.5s ±25% = up to 1.875s).
    const rawSec = 28 / (36 / 19.1);
    assert.ok(rawSec / 1.18 / 7 <= 1.875, `avg ${(rawSec / 1.18 / 7).toFixed(2)}s/point`);
  });
});

describe('rapidListLayout', () => {
  it('batch-19 stack inside the cover∩safe box, card in the safe top strip', () => {
    // Labels supplied as every production caller does; without
    // them rows size as worst-case 3-line labels, which honestly
    // cannot fit 3 visible rows in the 480..1248 stack.
    const layout = rapidListLayout({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleText: '7 reasons you are stuck',
      labels: Array.from({ length: 7 }, (_, i) =>
        i === 6 ? 'follow for the fix' : `mistake ${i + 1} costs you`),
      handle: '@creator',
      endCardCtaText: 'follow for the fix',
    });
    assert.equal(layout.frameW, 1080);
    assert.equal(layout.marginL, 120);
    assert.equal(layout.marginR, 192);
    assert.equal(layout.safeWidthPx, 768);
    assert.equal(layout.list.rows.length, 7);
    assert.equal(layout.title.y, 480, 'title top at the cover-band top');
    assert.ok(layout.title.y < layout.list.y);
    assert.ok(layout.captionZone!.y + layout.captionZone!.h <= 1248, 'subtitle zone bottom at safe edge');
    // Card image: safe top strip, right edge at the safe edge,
    // disjoint above the title.
    assert.ok(layout.card.y >= 288 && layout.card.y + layout.card.h <= layout.title.y);
    assert.equal(layout.card.x + layout.card.w, 1080 - layout.marginR);
    // Rows stack downward; once the visible window caps, landing
    // rows reuse the window's bottom slot (oldest fades) — y is
    // non-decreasing and every row stays above the end card.
    for (let i = 1; i < layout.list.rows.length; i++) {
      assert.ok(layout.list.rows[i].y >= layout.list.rows[i - 1].y);
    }
    for (const row of layout.list.rows) {
      assert.ok(row.y + row.h <= layout.endCard.y, `row ${row.index} into end card`);
    }
    // Type scale ordering inside the layout.
    assert.ok(layout.title.fontPx > layout.endCard.headingFontPx);
    // Labels may step below the caption size to the 36px readable
    // floor, never below it.
    assert.ok(layout.list.labelFontPx >= 36, `label ${layout.list.labelFontPx}px`);
    assert.equal(layout.fits, true);
  });

  it('12 points fit by stepping labels down, with a warning', () => {
    const layout = rapidListLayout({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 12 },
      titleText: '12 reasons you are stuck below a thousand',
    });
    assert.equal(layout.list.rows.length, 12);
    // Every row rect stays inside the reserved list zone, above the
    // end card — the old layout let rows run to 82%+ and clamped the
    // end card up over them.
    for (const row of layout.list.rows) {
      assert.ok(row.y >= layout.list.y, `row ${row.index} above list zone`);
      assert.ok(
        row.y + row.h <= layout.endCard.y,
        `row ${row.index} bottom ${row.y + row.h} vs end card top ${layout.endCard.y}`
      );
    }
    assert.ok(layout.list.labelFontPx >= 36, `label ${layout.list.labelFontPx}px`);
    assert.ok(
      layout.warnings.some((w) => /Labels fitted at|Only the latest/.test(w)),
      JSON.stringify(layout.warnings)
    );
  });
});

describe('lintRapidList', () => {
  const base = {
    config: RAPID_LIST_DEFAULT_CONFIG,
    titleHook: '7 reasons you are stuck',
    payoffLastDeclared: true,
  };

  it('passes a well-formed list (warnings allowed)', () => {
    const lint = lintRapidList({ ...base, points: goodPoints() });
    assert.equal(lint.passed, true, JSON.stringify(lint.issues));
  });

  it('fails when the hook number does not match the list', () => {
    const lint = lintRapidList({ ...base, titleHook: '9 reasons you are stuck', points: goodPoints() });
    assert.equal(lint.passed, false);
    assert.ok(lint.issues.some((i) => i.kind === 'hook_numbered_promise' && i.severity === 'fail'));
  });

  it('fails long spoken lines and digits in voiceover', () => {
    const points = goodPoints();
    points[0] = { ...points[0], spokenLine: 'this line has way too many spoken words in it' };
    points[1] = { ...points[1], spokenLine: 'you lose 500 rupees daily' };
    const lint = lintRapidList({ ...base, points });
    assert.equal(lint.passed, false);
    assert.ok(lint.issues.some((i) => i.kind === 'words_per_line' && i.severity === 'fail'));
    assert.ok(lint.issues.some((i) => i.kind === 'digits_in_voiceover'));
  });

  it('fails non-sequential labels and missing payoff flag', () => {
    const points = goodPoints();
    points[2] = { ...points[2], label: '5. wrong number' };
    const lint = lintRapidList({ ...base, points, payoffLastDeclared: false });
    assert.equal(lint.passed, false);
    assert.ok(lint.issues.some((i) => i.kind === 'labels_sequential'));
    assert.ok(lint.issues.some((i) => i.kind === 'payoff_last'));
  });

  it('fails banned CTA phrase and missing CTA', () => {
    const points = goodPoints();
    points[6] = { ...points[6], spokenLine: 'follow for more tips daily' };
    const lint = lintRapidList({ ...base, points });
    assert.equal(lint.passed, false);
    assert.ok(lint.issues.some((i) => i.kind === 'cta_present' && i.severity === 'fail'));

    const noCta = goodPoints().map((p) => ({ ...p, kind: 'point' as const }));
    assert.equal(lintRapidList({ ...base, points: noCta }).passed, false);
  });

  it('warns on missing meme cards and short totals, without failing', () => {
    const points = goodPoints().map((p) => ({ ...p, cardAssetId: undefined }));
    const lint = lintRapidList({ ...base, points });
    assert.equal(lint.passed, true);
    assert.ok(lint.issues.some((i) => i.kind === 'card_slots' && i.severity === 'warn'));
    assert.ok(lint.issues.some((i) => i.kind === 'total_duration' && i.severity === 'warn'));
  });
});

describe('points from scenes + record', () => {
  it('maps scenes to points, strips model-written numbers, marks CTA last', () => {
    const scenes = Array.from({ length: 5 }, (_, i) => ({
      onScreenCaption: `${i + 1}. headline ${i + 1}`,
      voiceoverLine: `spoken line ${['one', 'two', 'three', 'four', 'five'][i]}`,
      visualDescription: 'reaction face',
      concreteNouns: ['face'],
    }));
    const points = rapidListPointsFromScenes(scenes);
    assert.equal(points[0].label, 'headline 1');
    assert.equal(points[4].kind, 'cta');
    assert.equal(points[0].kind, 'point');
  });

  it('builds a record with layout, lint and payoff flag', () => {
    const record = buildRapidListRecord({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons you are stuck',
      handle: '@creator',
      points: goodPoints(),
      cardLaneNote: 'test lane',
      // Batch 90: payoff is caller-declared, never hardcoded.
      payoffLastDeclared: true,
    });
    assert.equal(record.formatId, 'rapid_numbered_list');
    assert.equal(record.payoffLastDeclared, true);
    assert.equal(record.lint.passed, true);
    assert.equal(record.layout.list.rows.length, 7);
  });
});

describe('title fit (live-test defect: 4-line title)', () => {
  const liveHook = 'Seven reasons your savings lose to inflation.';

  it('shortens deterministically without dropping content words', () => {
    assert.equal(
      shortenRapidListTitleForDisplay(liveHook),
      '7 reasons your savings lose to inflation'
    );
  });

  it('word-wrap count matches the renderer (not ceil(length/chars))', () => {
    // At 15 chars/line the old estimator said ceil(46/15)=4→stepped to
    // "3"; greedy wrap of the display text is 3 lines, never 2.
    assert.equal(countWrappedLines('7 reasons your savings lose to inflation', 15), 3);
    assert.equal(countWrappedLines('7 reasons your savings lose to inflation', 23), 2);
  });

  it('live hook fits 2 lines at a readable size in the layout', () => {
    const layout = rapidListLayout({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleText: liveHook,
      labels: goodPoints().map((p) => p.label),
    });
    assert.equal(layout.title.text, '7 reasons your savings lose to inflation');
    assert.equal(layout.title.lines, 2);
    assert.ok(layout.title.fontPx >= RAPID_LIST_MIN_TITLE_FONT_PX, `font ${layout.title.fontPx}`);
    assert.equal(layout.title.h, Math.round(layout.title.fontPx * 1.15 * 2));
    assert.ok(layout.list.y >= layout.title.y + layout.title.h, 'list starts below the 2-line title');
    assert.ok(
      layout.warnings.some((w) => /Title fitted at \d+px in 2 line/.test(w)),
      JSON.stringify(layout.warnings)
    );
    // Rendered wrap at the fitted size really is 2 lines.
    assert.equal(
      countWrappedLines(layout.title.text!, layout.title.charsPerLine!),
      2
    );
  });

  it('short hook keeps a large size; unshortenable hook fails honestly at the floor', () => {
    const short = fitRapidListTitle({
      text: '7 reasons you are stuck',
      widthPx: 876,
      preferredFontPx: 114,
    });
    assert.equal(short.fits, true);
    assert.equal(short.lines, 2);
    assert.ok(short.fontPx > 85, `font ${short.fontPx}`);

    const huge = fitRapidListTitle({
      text: '7 reasons your savings keep losing value to inflation every single month you wait',
      widthPx: 876,
      preferredFontPx: 114,
    });
    assert.equal(huge.fits, false);
    assert.equal(huge.fontPx, RAPID_LIST_MIN_TITLE_FONT_PX, 'never shrinks below the readable floor');
    assert.ok(huge.lines > 2);
  });

  it('lint warns on the live hook and fails a title that cannot fit readably', () => {
    const base = { config: RAPID_LIST_DEFAULT_CONFIG, payoffLastDeclared: true };
    const live = lintRapidList({ ...base, titleHook: liveHook, points: goodPoints() });
    assert.ok(
      live.issues.some((i) => i.kind === 'title_fit' && i.severity === 'warn'),
      JSON.stringify(live.issues)
    );
    const huge = lintRapidList({
      ...base,
      titleHook: '7 reasons your savings keep losing value to inflation every single month you wait',
      points: goodPoints(),
    });
    assert.equal(huge.passed, false);
    assert.ok(huge.issues.some((i) => i.kind === 'title_fit' && i.severity === 'fail'));
  });
});

describe('cadence enforcement (live-test defect: ~2.7s/point)', () => {
  const liveLines = [
    'Seven reasons your savings lose value.',
    'Banks pay almost zero interest.',
    'Food costs rise every month.',
    'Your money buys much less.',
    'Time hurts your idle cash.',
    'Growth stays locked away today.',
    'Start building your wealth now.',
  ];

  it('live script violates the word budget and title limit (retry triggers)', () => {
    const violations = rapidListScriptViolations({
      config: RAPID_LIST_DEFAULT_CONFIG,
      hook: 'Seven reasons your savings lose to inflation.',
      spokenLines: liveLines,
    });
    // Every 5–6 word line is over the 4-word hard maximum, plus title.
    assert.equal(violations.filter((v) => /hard maximum is 4/.test(v)).length, 7);
    assert.ok(violations.some((v) => /maximum is 28/.test(v)), JSON.stringify(violations));
  });

  it('compliant script has no violations', () => {
    const violations = rapidListScriptViolations({
      config: RAPID_LIST_DEFAULT_CONFIG,
      hook: '7 reasons savings shrink',
      spokenLines: [
        'Savings shrink every month',
        'Banks pay almost nothing',
        'Food costs keep rising',
        'Cash buys less daily',
        'Waiting hurts idle cash',
        'Growth stays locked away',
        'You never follow me',
      ],
    });
    assert.deepEqual(violations, []);
  });

  it('lint fails 5-word lines at 1.5s/point (gate not weakened)', () => {
    const points = goodPoints();
    points[1] = { ...points[1], spokenLine: 'Banks pay almost zero interest.' };
    const lint = lintRapidList({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons you are stuck',
      points,
      payoffLastDeclared: true,
    });
    assert.equal(lint.passed, false);
    assert.ok(
      lint.issues.some(
        (i) => i.kind === 'words_per_line' && i.severity === 'fail' && /hard maximum is 4/.test(i.note)
      ),
      JSON.stringify(lint.issues)
    );
  });
});

describe('voice re-timing with the tightened budget', () => {
  it('budgeted lines + capped tempo retime inside the pacing band, speech never cut', () => {
    const lines = [
      'Savings shrink every month', 'Banks pay almost nothing',
      'Food costs keep rising', 'Cash buys less daily',
      'Waiting hurts idle cash', 'Growth stays locked away',
      'You never follow me',
    ];
    // 28 words at the live calm pace, capped tempo ×1.18 applied.
    const correctedSec = 28 / (36 / 19.1) / 1.18;
    const derived = deriveVoiceLineDurations(
      lines.map((text) => ({ text })),
      correctedSec
    );
    assert.ok(derived);
    const scenes = lines.map((voiceoverLine) => ({ durationSec: 1.5, voiceoverLine }));
    const retimed = retimeScenesToVoice(scenes, derived.timings, [], 1.5);
    const avg = retimed.scenes.reduce((n, sc) => n + sc.durationSec, 0) / retimed.scenes.length;
    assert.ok(avg <= 1.875, `avg ${avg.toFixed(2)}s/point vs pacing band max 1.875s`);
    assert.ok(avg >= 1.125, `avg ${avg.toFixed(2)}s/point vs pacing band min 1.125s`);
    // Re-timing still follows the voice: no scene ends before its line.
    let cursor = 0;
    retimed.scenes.forEach((sc, i) => {
      cursor += sc.durationSec;
      assert.ok(cursor + 0.01 >= derived.timings[i].endSec, `scene ${i + 1} cuts speech`);
    });
  });
});

describe('end-card overlap defect (batch-2 live test: end card over label 7)', () => {
  type Rect = { x: number; y: number; w: number; h: number };
  const intersects = (a: Rect, b: Rect) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // Label lengths calibrated to wrap 1 / 2 / 3 lines at the 36px label
  // floor (24 chars/line in the 543px list column); at larger fitted
  // sizes they wrap more, which the row heights must also absorb.
  const labelForLines = (lines: number) =>
    lines === 1
      ? 'idle cash shrinks'
      : lines === 2
        ? 'abcdefghij abcdefghij abcdefghij'
        : 'abcdefghij abcdefghij abcdefghij abcdefghij abcdefghij';

  const assertGeometry = (
    layout: ReturnType<typeof rapidListLayout>,
    pointCount: number,
    ctx: string
  ) => {
    assert.equal(layout.fits, true, `${ctx}: fits (${layout.hardFailures?.join('; ')})`);
    assert.ok(layout.list.labelFontPx >= 36, `${ctx}: label ${layout.list.labelFontPx}px below floor`);
    assert.ok(layout.captionZone, `${ctx}: caption zone reserved`);
    const zones: Record<string, Rect> = {
      title: layout.title,
      list: { x: layout.list.x, y: layout.list.y, w: layout.list.w, h: layout.list.h ?? 0 },
      card: layout.card,
      endCard: layout.endCard,
      caption: layout.captionZone!,
    };
    const names = Object.keys(zones);
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        assert.ok(
          !intersects(zones[names[i]], zones[names[j]]),
          `${ctx}: ${names[i]} ${JSON.stringify(zones[names[i]])} intersects ${names[j]} ${JSON.stringify(zones[names[j]])}`
        );
      }
    }
    assert.ok(layout.endCard.y + layout.endCard.h <= layout.captionZone!.y, `${ctx}: end card into caption zone`);
    assert.ok(layout.captionZone!.y + layout.captionZone!.h <= 1920, `${ctx}: caption zone off-frame`);
    assert.equal(layout.captionZone!.centerY, 1194, `${ctx}: caption centre (batch-19 subtitle zone)`);
    const cap = layout.list.visibleRowCap!;
    assert.ok(cap >= 3 && cap <= pointCount, `${ctx}: visible cap ${cap}`);
    if (cap < pointCount) {
      assert.ok(
        layout.warnings.some((w) => /Only the latest/.test(w)),
        `${ctx}: cap tradeoff disclosed`
      );
    }
    // Per phase: the visible window's rows stack disjointly inside the
    // list zone, clear of title above and end card below.
    for (let phase = 0; phase < pointCount; phase++) {
      const start = Math.max(0, phase - cap + 1);
      let y = layout.list.y;
      for (let i = start; i <= phase; i++) {
        const row = { x: layout.list.x, y, w: layout.list.w, h: layout.list.rows[i].h };
        assert.ok(!intersects(row, layout.title), `${ctx} phase ${phase + 1}: row ${i + 1} into title`);
        assert.ok(!intersects(row, layout.endCard), `${ctx} phase ${phase + 1}: row ${i + 1} into end card`);
        assert.ok(!intersects(row, layout.captionZone!), `${ctx} phase ${phase + 1}: row ${i + 1} into caption`);
        assert.ok(!intersects(row, layout.card), `${ctx} phase ${phase + 1}: row ${i + 1} into card slot`);
        y += layout.list.rows[i].h;
      }
      assert.ok(y <= layout.endCard.y, `${ctx} phase ${phase + 1}: window bottom ${y} past end card top ${layout.endCard.y}`);
    }
  };

  it('worst-case matrix: points 5/7/9/12 × label lines 1/2/3 × every preset, no zone intersections', () => {
    for (const preset of TYPE_SCALE_PRESET_IDS) {
      for (const pointCount of [5, 7, 9, 12]) {
        for (const lines of [1, 2, 3]) {
          const layout = rapidListLayout({
            config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount, typeScalePreset: preset },
            titleText: `${pointCount} reasons savings lose value`,
            labels: Array.from({ length: pointCount }, () => labelForLines(lines)),
            handle: '@creator',
            endCardCtaText: 'follow for the fix daily',
          });
          assertGeometry(layout, pointCount, `${preset} ${pointCount}pts ${lines}-line`);
        }
      }
    }
  });

  it('base-size extremes (32px and 72px) keep disjoint zones with 3-line labels', () => {
    for (const preset of TYPE_SCALE_PRESET_IDS) {
      for (const pointCount of [7, 12]) {
        for (const typeScaleBasePx of [32, 72]) {
          const layout = rapidListLayout({
            config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount, typeScalePreset: preset, typeScaleBasePx },
            titleText: `${pointCount} reasons savings lose value`,
            labels: Array.from({ length: pointCount }, () => labelForLines(3)),
            handle: '@creator',
            endCardCtaText: 'follow for the fix daily',
          });
          assertGeometry(layout, pointCount, `${preset} base${typeScaleBasePx} ${pointCount}pts 3-line`);
        }
      }
    }
  });

  it('defect case: 7 points, long labels — visible window capped, end card clear of label 7 and captions', () => {
    const labels = Array.from({ length: 7 }, () => labelForLines(3));
    const layout = rapidListLayout({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleText: '7 reasons savings lose value',
      labels,
      handle: '@creator',
      endCardCtaText: 'follow abcdefghij abcdefghij abcdefghij abcdefghij',
    });
    assertGeometry(layout, 7, 'defect case');
    // Batch 19: full-width list wraps these labels to 2 lines, and
    // the 480..1248 stack caps the visible window (disclosed)
    // instead of overlapping — at least the 3-row minimum stays.
    assert.ok(layout.list.visibleRowCap! >= 3, `visible cap ${layout.list.visibleRowCap}`);
    const lastRowBottom = layout.list.rows[6].y + layout.list.rows[6].h;
    assert.ok(layout.endCard.y >= lastRowBottom, `end card ${layout.endCard.y} vs label 7 bottom ${lastRowBottom}`);
    const chars = Math.floor(layout.list.w / (layout.list.labelFontPx * 0.62));
    assert.equal(countWrappedLines(`7. ${labels[6]}`, chars), 2);
    assert.ok(
      layout.warnings.some((w) => /Labels fitted at/.test(w)),
      'step-down disclosed, not silent'
    );
  });

  it('genuinely impossible labels hard-fail the layout and the lint blocks approval', () => {
    const hugeLabel = Array.from({ length: 24 }, () => 'abcdefghij').join(' ');
    const points: RapidListPoint[] = Array.from({ length: 7 }, (_, i) => ({
      index: i + 1,
      kind: i === 6 ? ('cta' as const) : ('point' as const),
      spokenLine: i === 6 ? 'you never follow me' : 'idle cash hurts you',
      label: i === 6 ? `follow ${hugeLabel}` : hugeLabel,
      visualQuery: `reaction ${i + 1}`,
      cardAssetId: `mat-${i + 1}`,
    }));
    const layout = rapidListLayout({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleText: '7 reasons savings lose value',
      labels: points.map((p) => p.label),
      handle: '@creator',
      endCardCtaText: points[6].label,
    });
    assert.equal(layout.fits, false);
    assert.ok((layout.hardFailures ?? []).length > 0);
    // Lint derives the layout itself when none is passed — the gate
    // cannot be bypassed by omitting it.
    const lint = lintRapidList({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons savings lose value',
      points,
      payoffLastDeclared: true,
      handle: '@creator',
    });
    assert.equal(lint.passed, false);
    assert.ok(
      lint.issues.some((i) => i.kind === 'layout_fit' && i.severity === 'fail'),
      JSON.stringify(lint.issues)
    );
  });

  it('visible-row cap is surfaced as a lint warning, not a silent overlap', () => {
    const points: RapidListPoint[] = Array.from({ length: 12 }, (_, i) => ({
      index: i + 1,
      kind: i === 11 ? ('cta' as const) : ('point' as const),
      spokenLine: i === 11 ? 'you never follow me' : 'idle cash hurts you',
      label:
        i === 11
          ? 'follow abcdefghij abcdefghij abcdefghij abcdefghij'
          : labelForLines(3),
      visualQuery: `reaction ${i + 1}`,
      cardAssetId: `mat-${i + 1}`,
    }));
    const record = buildRapidListRecord({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 12 },
      titleHook: '12 reasons savings lose value',
      handle: '@creator',
      points,
      cardLaneNote: 'test',
    });
    assert.equal(record.layout.fits, true);
    assert.ok(record.layout.list.visibleRowCap! < 12);
    assert.ok(
      record.lint.issues.some((i) => i.kind === 'layout_fit' && i.severity === 'warn'),
      JSON.stringify(record.lint.issues)
    );
    assert.ok(
      !record.lint.issues.some((i) => i.kind === 'layout_fit' && i.severity === 'fail')
    );
  });
});

// ---------------------------------------------------------------------------
// Batch 6 module A: verdict-line variants + stance lint fixtures
// ---------------------------------------------------------------------------

const topicListPoints = (): RapidListPoint[] =>
  [
    'inflation reduces purchasing power',
    'interest rates affect savings',
    'diversification spreads investment risk',
    'budgeting helps track spending',
    'compound interest grows money',
    'emergency funds cover surprises',
    'follow for financial tips',
  ].map((spokenLine, i) => ({
    index: i + 1,
    kind: i === 6 ? ('cta' as const) : ('point' as const),
    spokenLine,
    label: i === 6 ? 'follow for tips' : `topic ${['one', 'two', 'three', 'four', 'five', 'six'][i]}`,
    visualQuery: `reaction ${i + 1}`,
    cardAssetId: `mat-${i + 1}`,
    cardLicence: 'licence unknown',
  }));

const verdictPoints = (): RapidListPoint[] =>
  [
    ['Stop calling your savings account safe money', 'savings is not safe'],
    ['Banks profit while your money sits idle', 'banks profit, you wait'],
    ['Your landlord raises rent, you fund it', 'rent rises, you pay'],
    ['That subscription quietly eats your monthly salary', 'subscription eats salary'],
    ['Not following me is your costliest mistake', 'follow the fix'],
  ].map(([spokenLine, label], i) => ({
    index: i + 1,
    kind: i === 4 ? ('cta' as const) : ('point' as const),
    spokenLine,
    label,
    visualQuery: `verdict reaction ${i + 1}`,
    cardAssetId: `mat-${i + 1}`,
    cardLicence: 'licence unknown',
  }));

const twoTierPoints = (): RapidListPoint[] =>
  [
    ['savings account safety', 'Your savings account protects the bank'],
    ['rent hikes yearly', 'Your landlord raises rent every year'],
    ['subscription creep monthly', 'That subscription quietly eats your salary'],
    ['credit card minimums', 'Minimum payments keep banks rich, you poor'],
    ['budgeting apps unused', 'Budgeting apps profit when you quit'],
    ['salary day spending', 'Payday spending is the real trap'],
    ['you never follow me', 'Not following is your costliest mistake'],
  ].map(([spokenLine, label], i) => ({
    index: i + 1,
    kind: i === 6 ? ('cta' as const) : ('point' as const),
    spokenLine,
    label,
    visualQuery: `two tier reaction ${i + 1}`,
    cardAssetId: `mat-${i + 1}`,
    cardLicence: 'licence unknown',
  }));

describe('verdict variants (batch 6)', () => {
  it('specs pin budgets, pacing and honest export-QA flags', () => {
    assert.deepEqual(RAPID_LIST_VARIANTS.verdict_5.pointCount, { min: 5, default: 5, max: 8 });
    assert.deepEqual(RAPID_LIST_VARIANTS.verdict_5.perPointSec, { min: 2.2, default: 2.4, max: 2.6 });
    assert.deepEqual(RAPID_LIST_VARIANTS.verdict_5.spokenWords, { min: 7, target: 8, max: 9 });
    assert.equal(RAPID_LIST_VARIANTS.verdict_5.totalSec.default, 12);
    assert.match(RAPID_LIST_VARIANTS.verdict_5.exportQaNote, /below the 20–30s export QA/);
    assert.match(RAPID_LIST_VARIANTS.verdict_5.interruptNote, /above the ~2s/);
    assert.equal(RAPID_LIST_VARIANTS.two_tier.captionRole, 'verdict_phrase');
    assert.deepEqual(RAPID_LIST_VARIANTS.two_tier.captionWords, { min: 5, max: 9 });
    assert.equal(RAPID_LIST_VARIANTS.classic_terse.stanceSeverity, 'warn');
    assert.equal(RAPID_LIST_VARIANTS.verdict_5.stanceSeverity, 'fail');
    assert.equal(RAPID_LIST_VARIANTS.two_tier.stanceSeverity, 'fail');
  });

  it('normalize keeps a valid variant with variant ranges, discloses unknown', () => {
    const verdict = normalizeRapidListConfig({ variant: 'verdict_5' });
    assert.equal(verdict.config.variant, 'verdict_5');
    assert.equal(verdict.config.pointCount, 5);
    assert.equal(verdict.config.perPointSec, 2.4);
    const clamped = normalizeRapidListConfig({ variant: 'verdict_5', pointCount: 12, perPointSec: 1.5 });
    assert.equal(clamped.config.pointCount, 8);
    assert.equal(clamped.config.perPointSec, 2.2);
    assert.equal(clamped.notes.length, 2);
    const unknown = normalizeRapidListConfig({ variant: 'huge' });
    assert.equal(unknown.config.variant, undefined);
    assert.equal(unknown.config.pointCount, 7);
    assert.match(unknown.notes[0], /Unknown rapid-list variant/);
    // Classic configs round-trip without the field (back-compat).
    assert.equal('variant' in normalizeRapidListConfig(undefined).config, false);
    assert.equal(resolveRapidListVariant(undefined), 'classic_terse');
  });

  it('variant config + pacing: split ceiling never splits a verdict point', () => {
    const config = rapidListVariantConfig('verdict_5', { cardSource: 'stock' });
    assert.deepEqual(
      { n: config.pointCount, s: config.perPointSec, v: config.variant, c: config.cardSource },
      { n: 5, s: 2.4, v: 'verdict_5', c: 'stock' }
    );
    const plan = rapidListPacingPlan(config);
    assert.equal(plan.maxVoiceWordsPerScene, 10);
    assert.equal(plan.targetTotalSec, 12);
    assert.equal(plan.totalInRange, false); // flagged, gate unchanged
    assert.deepEqual(rapidListVariantWordBudget('verdict_5', 2.4), {
      minWords: 7,
      targetWords: 8,
      maxWords: 9,
      effectiveWordsPerSec: 3.33,
    });
    assert.equal(rapidListVariantWordBudget('two_tier', 1.5).maxWords, 4);
  });

  it('detectVerdictLine: topic labels read 0, verdicts register signals', () => {
    for (const line of [
      'inflation reduces purchasing power',
      'diversification spreads investment risk',
      'compound interest grows money',
    ]) {
      assert.equal(detectVerdictLine(line).verdict, false, line);
    }
    assert.ok(detectVerdictLine('Stop calling your savings account safe').signals.includes('claim_verb'));
    assert.ok(detectVerdictLine('Banks profit while your money sits idle').signals.includes('enemy_myth'));
    assert.ok(detectVerdictLine('That subscription eats your salary').signals.includes('judgement'));
    assert.equal(detectVerdictLine('Your savings account protects the bank').completePhrase, true);
    assert.equal(detectVerdictLine('savings account trap').completePhrase, false);
  });

  it('stance fixtures: topic list 0, verdict 5/5, two-tier captions counted', () => {
    const topic = lintRapidListStance({ variant: 'classic_terse', points: topicListPoints() });
    assert.equal(topic.verdictPoints, 0);
    assert.equal(topic.totalPoints, 7);
    assert.equal(topic.ratio, 0);
    assert.equal(topic.passed, false);
    assert.equal(topic.issues[0].severity, 'warn'); // classic budget honesty
    assert.match(topic.repairDirectives[0], /switch the reel to the verdict_5 \/ two_tier/);

    const verdict = lintRapidListStance({ variant: 'verdict_5', points: verdictPoints() });
    assert.equal(verdict.verdictPoints, 5);
    assert.equal(verdict.totalPoints, 5);
    assert.equal(verdict.ratio, 1);
    assert.equal(verdict.passed, true);
    assert.deepEqual(verdict.issues, []);

    const twoTier = lintRapidListStance({ variant: 'two_tier', points: twoTierPoints() });
    assert.equal(twoTier.verdictPoints, 7);
    assert.equal(twoTier.ratio, 1);
    assert.equal(twoTier.passed, true);
    // Spoken lines alone would not carry it — captions are the surface.
    assert.ok(twoTier.perPoint.some((p) => !p.spokenVerdict && p.verdict));
  });

  it('two-tier noun-fragment caption fails as fragment, not counted', () => {
    const points = twoTierPoints();
    points[0] = { ...points[0], label: 'savings account trap' };
    const stance = lintRapidListStance({ variant: 'two_tier', points });
    assert.equal(stance.perPoint[0].verdict, false);
    assert.ok(stance.issues.some((i) => i.kind === 'verdict_caption_fragment' && i.severity === 'fail'));
    assert.match(stance.repairDirectives[0], /complete verdict phrase/);
  });

  it('topic lines inside the verdict variant fail the format lint', () => {
    const config = rapidListVariantConfig('verdict_5');
    const points = topicListPoints().slice(0, 5).map((p, i) => ({
      ...p,
      kind: i === 4 ? ('cta' as const) : ('point' as const),
    }));
    const lint = lintRapidList({
      config,
      titleHook: '5 money verdicts',
      points,
      payoffLastDeclared: true,
    });
    assert.equal(lint.passed, false);
    assert.ok(lint.issues.some((i) => i.kind === 'stance_ratio' && i.severity === 'fail'));
    assert.ok(lint.issues.some((i) => i.kind === 'words_per_line' && i.severity === 'fail'));
  });

  it('verdict fixture passes format lint with honest duration/interrupt warnings', () => {
    const record = buildRapidListRecord({
      config: rapidListVariantConfig('verdict_5'),
      titleHook: '5 money verdicts',
      handle: '@creator',
      points: verdictPoints(),
      cardLaneNote: 'test',
      payoffLastDeclared: true,
    });
    assert.equal(record.variant, 'verdict_5');
    assert.equal(record.stance?.ratio, 1);
    assert.equal(record.lint.passed, true, JSON.stringify(record.lint.issues));
    assert.ok(record.lint.issues.some((i) => i.kind === 'total_duration' && i.severity === 'warn'));
    assert.ok(record.lint.issues.some((i) => i.kind === 'interrupt_cadence' && i.severity === 'warn'));
  });

  it('two-tier fixture passes format lint; classic topic list only warns on stance', () => {
    const twoTier = lintRapidList({
      config: rapidListVariantConfig('two_tier'),
      titleHook: '7 reasons savings lose value',
      points: twoTierPoints(),
      payoffLastDeclared: true,
    });
    assert.equal(twoTier.passed, true, JSON.stringify(twoTier.issues));
    assert.ok(!twoTier.issues.some((i) => i.kind === 'stance_ratio'));

    const classic = lintRapidList({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleHook: '7 reasons savings lose value',
      points: topicListPoints(),
      payoffLastDeclared: true,
    });
    assert.ok(classic.issues.some((i) => i.kind === 'stance_ratio' && i.severity === 'warn'));
    assert.ok(!classic.issues.some((i) => i.kind === 'stance_ratio' && i.severity === 'fail'));
    assert.ok(classic.issues.some((i) => i.kind === 'noun_label' && i.severity === 'fail')); // batch 7
  });

  it('prompt blocks export per-variant budgets and verdict shapes', () => {
    const classic = rapidListVariantPromptBlock(RAPID_LIST_DEFAULT_CONFIG, { handle: '@creator' });
    assert.equal(classic, rapidListPromptBlock(RAPID_LIST_DEFAULT_CONFIG, { handle: '@creator' }));

    const verdict = rapidListVariantPromptBlock(rapidListVariantConfig('verdict_5'), { handle: '@creator' });
    assert.match(verdict, /VERDICT VARIANT/);
    assert.match(verdict, /Exactly 5 scenes/);
    assert.match(verdict, /7–9 words/);
    assert.match(verdict, /chapter heading is a failed point/);
    assert.match(verdict, /NEVER write "follow for more"/);
    assert.match(verdict, /mid-point interrupt/);

    const twoTier = rapidListVariantPromptBlock(rapidListVariantConfig('two_tier'), { handle: '@creator' });
    assert.match(twoTier, /TWO-TIER VARIANT/);
    assert.match(twoTier, /complete verdict phrase of 5–9 words/);
    assert.match(twoTier, /noun fragment/);
    assert.match(twoTier, /muted viewers read the argument/);
  });

  it('variant script violations send topic scripts back before TTS', () => {
    const verdictConfig = rapidListVariantConfig('verdict_5');
    const topicViolations = rapidListVariantScriptViolations({
      config: verdictConfig,
      hook: '5 money verdicts',
      spokenLines: topicListPoints().slice(0, 5).map((p) => p.spokenLine),
    });
    assert.ok(topicViolations.some((v) => /Stance: only 0\/5/.test(v)));
    assert.ok(topicViolations.some((v) => /Point 1: rewrite the spoken line as a 7–9-word verdict/.test(v)));

    const good = rapidListVariantScriptViolations({
      config: verdictConfig,
      hook: '5 money verdicts',
      spokenLines: verdictPoints().map((p) => p.spokenLine),
    });
    assert.deepEqual(good, []);

    const noCaptions = rapidListVariantScriptViolations({
      config: rapidListVariantConfig('two_tier'),
      hook: '7 reasons savings lose value',
      spokenLines: twoTierPoints().map((p) => p.spokenLine),
    });
    assert.ok(noCaptions.some((v) => /needs on-screen captions/.test(v)));

    const twoTierGood = rapidListVariantScriptViolations({
      config: rapidListVariantConfig('two_tier'),
      hook: '7 reasons savings lose value',
      spokenLines: twoTierPoints().map((p) => p.spokenLine),
      captions: twoTierPoints().map((p) => p.label),
    });
    assert.deepEqual(twoTierGood, []);
  });
});


describe('verdict budget modes (batch 8)', () => {
  const labels = [
    'savings accounts protect banks',
    'banks profit, you wait',
    'subscriptions eat your salary',
    'card minimums trap you',
    'skipping follow costs most',
  ];
  const mk = (lines: string[]): RapidListPoint[] =>
    lines.map((spokenLine, i) => ({
      index: i + 1,
      kind: i === lines.length - 1 ? ('cta' as const) : ('point' as const),
      spokenLine,
      label: labels[i],
      visualQuery: `reaction ${i + 1}`,
      cardAssetId: i === lines.length - 1 ? undefined : `mat-${i + 1}`,
      cardLicence: 'licence unknown',
    }));
  const tightLines = [
    'Stop calling savings accounts safe',
    'Your bank profits while you wait',
    'That subscription quietly eats your salary',
    'Card minimums are the real trap',
    'Follow me, skipping is costliest mistake',
  ];
  const longLines = [
    'Stop calling your savings account safe today',
    'Your bank profits while your money sits idle',
    'That subscription quietly eats your salary monthly',
    'Minimum payments keep banks rich, you poor',
    'Not following me is your costliest mistake',
  ];

  it('budgets derive from effective rate; legacy unchanged', () => {
    assert.deepEqual(rapidListConfigWordBudget(VERDICT_BUDGET_AB_CONFIGS.tight_words), {
      minWords: 5, targetWords: 6, maxWords: 6, effectiveWordsPerSec: 2.5,
    });
    assert.deepEqual(rapidListConfigWordBudget(VERDICT_BUDGET_AB_CONFIGS.long_scenes), {
      minWords: 7, targetWords: 8, maxWords: 8, effectiveWordsPerSec: 2.67,
    });
    assert.equal(rapidListConfigWordBudget(rapidListVariantConfig('verdict_5')).maxWords, 9);
    assert.equal(VERDICT_BUDGET_AB_CONFIGS.long_scenes.perPointSec, 3.0);
    assert.equal(VERDICT_BUDGET_AB_CONFIGS.tight_words.perPointSec, 2.4);
  });

  it('normalize/variantConfig carry mode, clamp to mode range, disclose misuse', () => {
    const long = normalizeRapidListConfig({ variant: 'verdict_5', verdictBudgetMode: 'long_scenes' });
    assert.equal(long.config.verdictBudgetMode, 'long_scenes');
    assert.equal(long.config.perPointSec, 3.0);
    const clamped = normalizeRapidListConfig({ variant: 'verdict_5', verdictBudgetMode: 'long_scenes', perPointSec: 2.4 });
    assert.equal(clamped.config.perPointSec, 2.8);
    assert.match(clamped.notes[0], /long scenes/);
    const misuse = normalizeRapidListConfig({ verdictBudgetMode: 'tight_words' });
    assert.equal(misuse.config.verdictBudgetMode, undefined);
    assert.match(misuse.notes[0], /only applies to the verdict_5/);
    // Classic base seconds are not a mode choice: mode default wins.
    assert.equal(verdictBudgetModeConfig('long_scenes', { perPointSec: 1.5 }).perPointSec, 3.0);
    assert.equal(verdictBudgetModeConfig('tight_words', { perPointSec: 2.6 }).perPointSec, 2.6);
  });

  it('both modes: stance floor + format lint pass with mid-point interrupts', () => {
    for (const [mode, lines] of [['tight_words', tightLines], ['long_scenes', longLines]] as const) {
      const config = verdictBudgetModeConfig(mode);
      const points = mk(lines);
      const stance = lintRapidListStance({ variant: 'verdict_5', points, verdictBudgetMode: mode });
      assert.equal(stance.passed, true, `${mode} stance ${stance.verdictPoints}/${stance.totalPoints}`);
      const lint = lintRapidList({
        config, titleHook: '5 money verdicts', points, payoffLastDeclared: true,
        midPointInterrupts: [true, true, true, true, true],
      });
      assert.equal(lint.passed, true, `${mode}: ${JSON.stringify(lint.issues)}`);
      assert.ok(!lint.issues.some((i) => i.kind === 'interrupt_cadence'), mode);
      assert.deepEqual(
        rapidListVariantScriptViolations({ config, hook: '5 money verdicts', spokenLines: lines, captions: labels }),
        [], mode
      );
      const prompt = rapidListVariantPromptBlock(config, { handle: '@creator' });
      assert.match(prompt, new RegExp(`Budget mode: Verdict, ${mode === 'tight_words' ? 'tight words' : 'long scenes'}`));
    }
    // Cross-mode lines are sent back: long lines break tight budget.
    const cross = rapidListVariantScriptViolations({
      config: verdictBudgetModeConfig('tight_words'), hook: '5 money verdicts', spokenLines: longLines,
    });
    assert.ok(cross.some((v) => /hard maximum is 6/.test(v)));
    // Long scenes without interrupts warn; beyond 3.2s fails.
    const noPunch = lintRapidList({
      config: verdictBudgetModeConfig('long_scenes'), titleHook: '5 money verdicts',
      points: mk(longLines), payoffLastDeclared: true,
    });
    assert.ok(noPunch.issues.some((i) => i.kind === 'interrupt_cadence' && i.severity === 'warn'));
  });

  it('A/B evidence: both modes at/under effective rate, pacing + tempo pass', () => {
    const ev = verdictBudgetModeEvidence();
    const byMode = Object.fromEntries(ev.map((r) => [r.mode, r]));
    assert.equal(byMode.legacy.impliedWpmTarget, 200); // the tension
    assert.equal(byMode.tight_words.impliedWpmTarget, 150);
    assert.equal(byMode.long_scenes.impliedWpmTarget, 160);
    assert.ok(byMode.tight_words.impliedWpmMax <= 162);
    assert.ok(byMode.long_scenes.impliedWpmMax <= 162);
    for (const mode of ['tight_words', 'long_scenes'] as const) {
      assert.equal(byMode[mode].pacingPassAtEffectiveRate, true, mode);
      assert.ok(byMode[mode].tempoMaxGapSec <= 1.6, mode);
    }
    assert.equal(byMode.tight_words.totalSec, 12);
    assert.equal(byMode.long_scenes.totalSec, 15);
  });
});

describe('rapid-list preview layers (batch 8 parity)', () => {
  const record = () => buildRapidListRecord({
    config: verdictBudgetModeConfig('tight_words'),
    titleHook: '5 money verdicts',
    handle: '@creator',
    points: [
      'Stop calling savings accounts safe',
      'Your bank profits while you wait',
      'That subscription quietly eats your salary',
      'Card minimums are the real trap',
      'Follow me, skipping is costliest mistake',
    ].map((spokenLine, i) => ({
      index: i + 1,
      kind: i === 4 ? ('cta' as const) : ('point' as const),
      spokenLine,
      label: ['savings accounts protect banks', 'banks profit, you wait', 'subscriptions eat your salary', 'card minimums trap you', 'skipping follow costs most'][i],
      visualQuery: `reaction ${i + 1}`,
      cardAssetId: i === 4 ? undefined : `mat-${i + 1}`,
    })),
    cardLaneNote: 'test',
  });
  const durations = [2.4, 2.4, 2.4, 2.4, 2.4];
  // Caption text only inside scene 2's timing window (offset/duration).
  const bandWindows = [{ startSec: 2.9, endSec: 4.4, text: 'Your bank profits while you wait' }];
  const at = (t: number) => rapidListPreviewLayers({
    record: record(), sceneDurationsSec: durations, timeSec: t, captionBandWindows: bandWindows,
  });

  it('title persists; labels accumulate with active accent state', () => {
    assert.equal(at(0.1).title.visible, true);
    assert.equal(at(11.9).title.visible, true);
    assert.deepEqual(at(0.1).labels.map((l) => [l.index, l.active]), [[1, true]]);
    assert.deepEqual(
      at(5.0).labels.map((l) => [l.index, l.active]),
      [[1, false], [2, false], [3, true]]
    );
    assert.equal(at(11.9).labels.length, 5);
    assert.equal(at(11.9).labels[4].active, true);
  });

  it('meme card per point window, never on CTA; end card only final point', () => {
    assert.deepEqual([at(0.1).card.visible, at(0.1).card.cardAssetId], [true, 'mat-1']);
    assert.equal(at(2.5).card.cardAssetId, 'mat-2');
    assert.equal(at(10.0).card.visible, false); // CTA window
    assert.equal(at(9.5).endCard.visible, false);
    const end = at(10.0).endCard;
    assert.equal(end.visible, true);
    assert.equal(end.handle, '@creator');
    assert.equal(end.ctaText, 'skipping follow costs most');
  });

  it('caption band only while caption text shows', () => {
    assert.equal(at(2.5).captionBand.visible, false); // scene 2, before caption offset
    assert.deepEqual(at(3.0).captionBand, { visible: true, text: 'Your bank profits while you wait' });
    assert.equal(at(4.5).captionBand.visible, false); // after caption duration
    assert.equal(at(0.1).captionBand.visible, false);
  });
});

describe('hook title consistency (21 Dec 2026 panel)', () => {
  it('prompts no longer demand the generic numbered template', () => {
    for (const block of [
      rapidListPromptBlock(RAPID_LIST_DEFAULT_CONFIG, { handle: '@creator' }),
      rapidListVariantPromptBlock(rapidListVariantConfig('verdict_5'), { handle: '@creator' }),
    ]) {
      assert.doesNotMatch(block, /numbered promise in mistakes\/reasons framing/);
      assert.doesNotMatch(block, /number in the hook MUST be/);
      assert.match(block, /numbered-list title .* is GENERIC and eliminated unless/);
      assert.match(block, /non-numbered specific hook/);
      assert.match(block, /Never invent a mechanism or figure/);
    }
  });

  it('lint: specific figure title makes no count promise; mismatched list promise still fails', () => {
    const base = {
      config: RAPID_LIST_DEFAULT_CONFIG,
      payoffLastDeclared: true,
      points: goodPoints(),
    };
    for (const titleHook of [
      '22 of 30 cave knees',
      '40,000 in savings account',
      'Stop calling savings safe',
      '7 reasons you are stuck',
    ]) {
      const lint = lintRapidList({ ...base, titleHook });
      assert.equal(
        lint.issues.some((i) => i.kind === 'hook_numbered_promise'),
        false, titleHook,
      );
    }
    const mismatch = lintRapidList({ ...base, titleHook: '5 ways 40k savings trap you' });
    assert.ok(mismatch.issues.some(
      (i) => i.kind === 'hook_numbered_promise' && i.severity === 'fail',
    ));
  });
});
