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
  shortenRapidListTitleForDisplay,
  type RapidListPoint,
} from './rapidListFormat';
import { deriveVoiceLineDurations, retimeScenesToVoice } from './coherenceLint';

const goodPoints = (n = 7): RapidListPoint[] =>
  Array.from({ length: n }, (_, i) => ({
    index: i + 1,
    kind: i === n - 1 ? ('cta' as const) : ('point' as const),
    spokenLine:
      i === n - 1 ? 'you never follow me' : `point ${['one','two','three','four','five','six'][i] ?? 'x'} hurts you`,
    label: i === n - 1 ? 'follow for the fix' : `mistake ${['one','two','three','four','five','six'][i] ?? 'x'}`,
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
  it('title top, list left accumulating, card upper-right inside safe margins', () => {
    const layout = rapidListLayout({
      config: RAPID_LIST_DEFAULT_CONFIG,
      titleText: '7 reasons you are stuck',
    });
    assert.equal(layout.frameW, 1080);
    assert.equal(layout.marginL, 76);
    assert.equal(layout.marginR, 128);
    assert.equal(layout.list.rows.length, 7);
    assert.ok(layout.title.y < layout.list.y);
    assert.ok(layout.card.x > layout.list.x + layout.list.w - 1);
    assert.ok(layout.card.x + layout.card.w <= 1080 - layout.marginR);
    // Rows stack downward without overlap.
    for (let i = 1; i < layout.list.rows.length; i++) {
      assert.ok(layout.list.rows[i].y > layout.list.rows[i - 1].y);
    }
    // Type scale ordering inside the layout.
    assert.ok(layout.title.fontPx > layout.endCard.headingFontPx);
    assert.ok(layout.list.labelFontPx >= layout.typeScale.sizes.caption);
  });

  it('12 points fit by stepping labels down, with a warning', () => {
    const layout = rapidListLayout({
      config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 12 },
      titleText: '12 reasons you are stuck below a thousand',
    });
    assert.equal(layout.list.rows.length, 12);
    const lastRow = layout.list.rows[11];
    assert.ok(lastRow.y + lastRow.h <= Math.round(1920 * 0.82) + layout.list.rowH);
    assert.ok(layout.list.labelFontPx >= layout.typeScale.sizes.caption);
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
