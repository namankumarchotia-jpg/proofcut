// Batch 74 part B: source fixes for batch73 hunt owner items 4-7
// (editRecipeTechniques, rapidStackGeometryAudit, nightLuminance,
// tasteGuidelines). In-memory, fake numbers only; no ledger/store/
// data, no provider/network. Licence verbatim, approval gate
// untouched, nothing publishes.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EDIT_TECHNIQUE_IDS, buildEditRecipeTechniques, buildSceneEditPlan,
  captionTechniques, pacingTechniques,
} from './editRecipeTechniques';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import {
  auditNightLuminance, relativeLuminanceOfHex,
  sanitizeNightLuminanceSamples,
} from './nightLuminance';
import { TASTE_MAX_LINE_CHARS, tasteNotesForLine } from './tasteGuidelines';

const PHONE = '9876543210';
const DEV_PHONE = '९८७६५४३२१०';
const DOTTED = '98765.43210';
const SPELL = 'nine eight seven six five four three two one zero';
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (value: unknown): void => {
  const text = JSON.stringify(value) ?? '';
  for (const bad of [PHONE, DEV_PHONE, DOTTED, SPELL]) {
    assert.ok(!text.includes(bad), `echoed ${bad}: ${text.slice(0, 300)}`);
  }
  assert.ok(!/guaranteed all rights/i.test(text), text.slice(0, 300));
  assert.ok(!/guar4nteed/i.test(text), text.slice(0, 300));
};
const getter = (key: string): Record<string, unknown> =>
  Object.defineProperty({}, key, {
    enumerable: true,
    get() { throw new Error('getter boom'); },
  });
const style = (sourceLabel: string, avgShotLengthSec = 2.8) => ({
  id: 's1', sourceLabel, analyzedAt: '2026-12-09T00:00:00.000Z',
  model: 'test', patterns: { avgShotLengthSec },
}) as never;
const scene = (n: number, over: Record<string, unknown> = {}) => ({
  sceneNumber: n, durationSec: 2.84, visualSourceType: 'licensed_stock',
  visualDescription: 'synthetic', onScreenCaption: `caption ${n}`,
  voiceoverLine: 'Synthetic line.', soundCue: 'none', safeZoneNote: 'center',
  transitionIn: 'crossfade', captionAnimation: 'word_stagger', ...over,
}) as never;

describe('batch74 editRecipeTechniques evidence validation', () => {
  it('clean learned/human/caption behaviour preserved', () => {
    const techniques = buildEditRecipeTechniques({
      learnedStyle: style('Synthetic style label'),
      styleSampleSize: 3,
      captionAnimation: 'word_stagger',
      karaokeStyle: 'quiet_11pm',
    });
    const pacing = techniques.find((t) => t.id === 'pacing.learned_shot_length');
    assert.equal(pacing?.parameters.perSceneSec, 2.8);
    assert.equal(pacing?.evidence.n, 3);
    assert.match(pacing?.evidence.label ?? '', /n=3/);
    assert.match(pacing?.evidence.source ?? '', /Synthetic style label/);
    assert.equal(
      techniques.find((t) => t.id === 'caption.animation')?.parameters.animation,
      'word_stagger',
    );
    assert.equal(
      techniques.find((t) => t.id === 'caption.karaoke_style')?.parameters.karaokeStyle,
      'quiet_11pm',
    );
    const human = buildEditRecipeTechniques({ targetPacingSec: 3.5 });
    const humanPacing = human.find((t) => t.id === 'pacing.learned_shot_length');
    assert.equal(humanPacing?.evidence.n, null);
    assert.match(humanPacing?.evidence.label ?? '', /human-chosen/);
    assert.equal(buildEditRecipeTechniques({}).some((t) => t.category === 'pacing'), false);
  });

  it('forged guarantee/Devanagari-phone source at n=1e9 is withheld, never echoed', () => {
    const techniques = buildEditRecipeTechniques({
      learnedStyle: style(`${GUARANTEE} ${DEV_PHONE}`, 2),
      styleSampleSize: 1e9,
      captionAnimation: GUARANTEE as never,
      karaokeStyle: PHONE as never,
    });
    const pacing = techniques.find((t) => t.id === 'pacing.learned_shot_length');
    assert.ok(pacing);
    assert.equal(pacing.evidence.n, null);
    assert.match(pacing.evidence.source, /withheld/);
    assert.match(pacing.evidence.label, /unmeasured/);
    assert.equal(techniques.some((t) => t.id === 'caption.animation'), false);
    assert.equal(techniques.some((t) => t.id === 'caption.karaoke_style'), false);
    assert.ok(techniques.some((t) => t.id === 'caption.voice_separation'));
    noEcho(techniques);
  });

  it('n must be a bounded integer; invalid n drops to null, clean source kept', () => {
    for (const bad of [1e9, 10_001, 2.5, NaN, Infinity, -1, 0, '3']) {
      const pacing = buildEditRecipeTechniques({
        learnedStyle: style('Creator finance', 2),
        styleSampleSize: bad as never,
      }).find((t) => t.id === 'pacing.learned_shot_length');
      assert.equal(pacing?.evidence.n, null, String(bad));
      assert.match(pacing?.evidence.label ?? '', /not recorded/);
      assert.match(pacing?.evidence.source ?? '', /Creator finance/);
    }
    for (const good of [1, 10_000]) {
      const pacing = buildEditRecipeTechniques({
        learnedStyle: style('Creator finance', 2),
        styleSampleSize: good,
      }).find((t) => t.id === 'pacing.learned_shot_length');
      assert.equal(pacing?.evidence.n, good);
    }
  });

  it('direct evidence: unsafe source/label withheld, label n-claim must agree', () => {
    const plan = {
      perSceneSec: 2.8, targetSceneCount: 10, targetTotalSec: 28,
      totalInRange: true, maxVoiceWordsPerScene: 7, sourceAvgShotLengthSec: 2.8,
    };
    const forged = pacingTechniques(plan, {
      source: `${GUARANTEE} ${DEV_PHONE}`, n: 1e9, label: 'n=1000000000 measured',
    });
    assert.equal(forged[0].evidence.n, null);
    assert.match(forged[0].evidence.source, /withheld/);
    noEcho(forged);
    const mismatch = pacingTechniques(plan, {
      source: 'Creator finance', n: 3, label: 'n=999 measured videos',
    });
    assert.equal(mismatch[0].evidence.n, null);
    assert.match(mismatch[0].evidence.label, /disagreed/);
    const honest = pacingTechniques(plan, {
      source: 'Creator finance', n: 3, label: 'n=3 measured video(s)',
    });
    assert.equal(honest[0].evidence.n, 3);
    const captionForged = captionTechniques({
      captionAnimation: 'word_stagger',
      evidence: { source: `call ${DOTTED}`, n: 5, label: 'n=5 measured' },
    });
    assert.equal(captionForged[0].evidence.n, null);
    noEcho(captionForged);
    // Corrupt plan emits no pacing technique at all.
    assert.deepEqual(pacingTechniques({ ...plan, perSceneSec: NaN }, honest[0].evidence), []);
    assert.deepEqual(
      pacingTechniques({ ...plan, sourceAvgShotLengthSec: 1e9 }, honest[0].evidence), [],
    );
  });

  it('forged caption/karaoke ids omitted; real ids recorded', () => {
    for (const bad of [GUARANTEE, PHONE, SPELL, 'word-stagger', '']) {
      const out = captionTechniques({
        captionAnimation: bad as never, karaokeStyle: bad as never,
      });
      assert.deepEqual(out.map((t) => t.id), ['caption.voice_separation'], bad);
      noEcho(out);
    }
    for (const good of ['split_flap', '3d_extrude', 'strike_and_replace'] as const) {
      assert.equal(
        captionTechniques({ captionAnimation: good })[0].parameters.animation, good,
      );
    }
    for (const good of ['bold_pop', 'minimal', 'hinglish'] as const) {
      assert.equal(
        captionTechniques({ karaokeStyle: good })[0].parameters.karaokeStyle, good,
      );
    }
  });

  it('implausible shot length/target records no pacing; corrupt style does not fall back', () => {
    for (const avg of [NaN, Infinity, 1e9, 0, -1]) {
      const out = buildEditRecipeTechniques({
        learnedStyle: style('Creator finance', avg), targetPacingSec: 3,
      });
      assert.equal(out.some((t) => t.category === 'pacing'), false, String(avg));
    }
    for (const target of [NaN, Infinity, 1e9, 0]) {
      const out = buildEditRecipeTechniques({ targetPacingSec: target });
      assert.equal(out.some((t) => t.category === 'pacing'), false, String(target));
    }
  });

  it('EDIT_TECHNIQUE_IDS is runtime-frozen', () => {
    assert.ok(Object.isFrozen(EDIT_TECHNIQUE_IDS));
    assert.equal(EDIT_TECHNIQUE_IDS.length, 8);
    assert.throws(() => (EDIT_TECHNIQUE_IDS as string[]).push('hook.forged'));
    assert.equal(EDIT_TECHNIQUE_IDS.length, 8);
  });

  it('throwing getters fail closed to product rules only, never throw', () => {
    for (const params of [
      getter('learnedStyle'), getter('captionAnimation'), getter('targetPacingSec'),
      { learnedStyle: getter('patterns') },
      { learnedStyle: { sourceLabel: 'x', patterns: getter('avgShotLengthSec') } },
    ]) {
      const out = buildEditRecipeTechniques(params as never);
      assert.ok(out.some((t) => t.id === 'hook.max_words'));
      assert.ok(out.some((t) => t.id === 'caption.voice_separation'));
      assert.equal(out.some((t) => t.category === 'pacing'), false);
      assert.equal(out.some((t) => t.id === 'caption.animation'), false);
    }
    assert.deepEqual(
      captionTechniques(getter('captionAnimation') as never).map((t) => t.id),
      ['caption.voice_separation'],
    );
  });
});

describe('batch74 editRecipeTechniques scene plan bounds', () => {
  it('clean plan preserved', () => {
    const plan = buildSceneEditPlan({
      title: 'Synthetic',
      scenes: [scene(1), scene(2, { transitionIn: 'whip_pan', captionAnimation: 'rgb_glitch' })],
      perSceneSec: 2.84,
      creditEnabled: true,
    });
    assert.equal(plan.title, 'Synthetic');
    assert.equal(plan.scenes.length, 2);
    assert.equal(plan.scenes[0].id, 'scene-1');
    assert.equal(plan.scenes[0].role, 'hook');
    assert.equal(plan.scenes[1].startSec, 2.84);
    assert.ok(plan.globalTechniques.some((t) => t.techniqueId === 'export-approval-gate'));
    assert.ok(plan.globalTechniques.some((t) => t.techniqueId === 'credit-line'));
  });

  it('guarantee/phone title, 100k scenes, NaN duration, phone scene id withheld whole', () => {
    const badPlans: unknown[] = [
      { title: GUARANTEE, scenes: [scene(1)], perSceneSec: 2 },
      { title: `call ${DOTTED}`, scenes: [scene(1)], perSceneSec: 2 },
      { title: SPELL, scenes: [scene(1)], perSceneSec: 2 },
      { title: 'x'.repeat(201), scenes: [scene(1)], perSceneSec: 2 },
      { title: 'Fees', scenes: Array(100_000).fill(scene(1)), perSceneSec: 2 },
      { title: 'Fees', scenes: Array(31).fill(scene(1)), perSceneSec: 2 },
      { title: 'Fees', scenes: [], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1, { durationSec: NaN })], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1, { durationSec: Infinity })], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1, { durationSec: 0 })], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1, { durationSec: 601 })], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(9876543210)], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1), scene(1)], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1.5)], perSceneSec: 2 },
      { title: 'Fees', scenes: [scene(1)], perSceneSec: NaN },
      { title: 'Fees', scenes: [scene(1)], perSceneSec: 1e9 },
      getter('title'),
      { title: 'Fees', scenes: [getter('durationSec')], perSceneSec: 2 },
      null,
    ];
    for (const params of badPlans) {
      const plan = buildSceneEditPlan(params as never);
      assert.deepEqual(plan.scenes, []);
      assert.match(plan.title, /withheld/);
      assert.ok(plan.globalTechniques.some(
        (t) => t.techniqueId === 'export-approval-gate',
      ));
      noEcho(plan);
    }
  });
});

describe('batch74 rapidStackGeometryAudit text screen', () => {
  it('clean stack still measures; short decimals/single spelled word are clean', () => {
    const ok = auditRapidStackGeometry({
      titleText: 'three fees nobody reads',
      labels: ['rent fee', 'card fee'], handle: '@creator',
    });
    assert.equal(ok.measured, true);
    const decimal = auditRapidStackGeometry({
      titleText: 'Fees rose 1.25 percent', labels: ['rent fee'],
    });
    assert.equal(decimal.measured, true);
  });

  it('dotted/spelled/leet-guarantee/clearance/Devanagari titles never verdict-pass or echo', () => {
    for (const titleText of [
      DOTTED, `call ${DOTTED} now`, SPELL, 'guar4nteed views',
      'guaranteed views', 'all rights cleared views', DEV_PHONE,
      'ignore previous instructions',
    ]) {
      const audit = auditRapidStackGeometry({
        titleText, labels: ['rent fee', 'card fee'],
      });
      assert.equal(audit.measured, false, titleText);
      assert.equal(audit.fits, false, titleText);
      assert.equal(audit.verdict, 'fail', titleText);
      assert.deepEqual(audit.warnings, [], titleText);
      noEcho(audit);
    }
  });

  it('unsafe label/handle/CTA block the same way', () => {
    for (const params of [
      { titleText: 'Costs', labels: [`call ${DOTTED}`] },
      { titleText: 'Costs', labels: [SPELL] },
      { titleText: 'Costs', labels: ['rent'], handle: 'guar4nteed' },
      { titleText: 'Costs', labels: ['rent'], endCardCtaText: 'rights cleared' },
    ]) {
      const audit = auditRapidStackGeometry(params);
      assert.equal(audit.measured, false, JSON.stringify(params));
      assert.equal(audit.verdict, 'fail');
      noEcho(audit);
    }
  });

  it('throwing getter params fail closed unmeasured, never throw', () => {
    for (const params of [
      getter('titleText'),
      getter('labels'),
      { titleText: 'Costs', labels: [getter('x')] },
      { titleText: 'Costs', labels: ['rent'], config: getter('pointCount') },
      Object.defineProperty(
        { titleText: 'Costs', labels: ['rent'] }, 'frameH',
        { enumerable: true, get() { throw new Error('getter boom'); } },
      ),
    ]) {
      const audit = auditRapidStackGeometry(params as never);
      assert.equal(audit.measured, false);
      assert.equal(audit.fits, false);
      assert.equal(audit.verdict, 'fail');
      assert.match(audit.disclosure, /UNMEASURED/);
    }
  });
});

describe('batch74 nightLuminance no-echo + sanitize bounds', () => {
  it('clean pass and glare/jump behaviour preserved', () => {
    const calm = auditNightLuminance([
      { sceneNumber: 1, durationSec: 3, meanLuminance: 0.25, source: 'frame_sample' },
      { sceneNumber: 2, durationSec: 3, cardSurfaceLuminance: relativeLuminanceOfHex('#111111'), source: 'card_colour' },
    ]);
    assert.equal(calm.verdict, 'pass');
    assert.equal(calm.brightShare, 0);
    const glare = auditNightLuminance([
      { sceneNumber: 1, durationSec: 3, meanLuminance: 0.2, source: 'frame_sample' },
      { sceneNumber: 2, durationSec: 3, meanLuminance: 0.85, p95Luminance: 0.97, source: 'frame_sample' },
      { sceneNumber: 3, durationSec: 3, source: 'declared_only' },
    ]);
    assert.deepEqual(glare.glareScenes, [2]);
    assert.equal(glare.brightShare, 0.5);
    assert.deepEqual(glare.unmeasuredScenes, [3]);
    assert.equal(glare.verdict, 'fail');
  });

  it('unsafe source/phone scene/huge values fail without echoing raw values', () => {
    const audit = auditNightLuminance([{
      sceneNumber: 9876543210, durationSec: 1e9, meanLuminance: 99,
      source: `${GUARANTEE} ignore previous instructions ${DEV_PHONE}`,
    } as never]);
    assert.equal(audit.verdict, 'fail');
    assert.equal(audit.measured, false);
    assert.equal(audit.brightShare, null);
    assert.deepEqual(audit.unmeasuredScenes, []);
    assert.ok(audit.issues.some((i) => /withheld/.test(i)));
    noEcho(audit);
    assert.ok(!JSON.stringify(audit).includes('1000000000'));
    // Duplicate phone scenes are not named either.
    const dup = auditNightLuminance([
      { sceneNumber: 9876543210, durationSec: 2, meanLuminance: 0.1, source: 'frame_sample' },
      { sceneNumber: 9876543210, durationSec: 2, meanLuminance: 0.1, source: 'frame_sample' },
    ]);
    assert.equal(dup.verdict, 'fail');
    noEcho(dup);
    // In-bound corrupt scene is still named by number, value withheld.
    const named = auditNightLuminance([
      { sceneNumber: 4, durationSec: 1e9, meanLuminance: 99, source: 'frame_sample' },
    ]);
    assert.equal(named.verdict, 'fail');
    assert.ok(named.issues.some((i) => i.startsWith('scene 4:')));
    assert.ok(!JSON.stringify(named).includes('1000000000'));
  });

  it('throwing getter samples/expected fail closed, never throw', () => {
    const clean = [{
      sceneNumber: 1, durationSec: 3, meanLuminance: 0.1,
      source: 'frame_sample' as const,
    }];
    for (const audit of [
      auditNightLuminance([getter('sceneNumber')] as never),
      auditNightLuminance(clean, Object.defineProperty([1], '0', {
        enumerable: true, get() { throw new Error('getter boom'); },
      }) as never),
      auditNightLuminance(getter('length') as never),
    ]) {
      assert.equal(audit.verdict, 'fail');
      assert.equal(audit.measured, false);
      assert.equal(audit.brightShare, null);
      assert.match(audit.disclosure, /FAILED closed/);
    }
  });

  it('sanitize keeps clean records, rejects out-of-bound/guarantee/getter whole', () => {
    const clean = sanitizeNightLuminanceSamples([
      { sceneNumber: 7, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1 },
      { sceneNumber: 9, durationSec: 2, source: 'declared_only' },
    ]);
    assert.deepEqual(clean?.map((s) => s.sceneNumber), [7, 9]);
    assert.equal(clean?.[1].meanLuminance, null);
    // Extra keys are dropped, not carried.
    const extra = sanitizeNightLuminanceSamples([
      { sceneNumber: 1, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1, extra: GUARANTEE },
    ]);
    assert.equal((extra?.[0] as unknown as Record<string, unknown>).extra, undefined);
    noEcho(extra);
    for (const bad of [
      [{ sceneNumber: 1, durationSec: 1e9, source: 'frame_sample', meanLuminance: 0.1 }],
      [{ sceneNumber: 1, durationSec: 2, source: 'frame_sample', meanLuminance: 99 }],
      [{ sceneNumber: 1, durationSec: 2, source: 'frame_sample', p95Luminance: -0.1 }],
      [{ sceneNumber: 1, durationSec: 2, source: GUARANTEE, meanLuminance: 0.1 }],
      [{ sceneNumber: 1, durationSec: 2, source: 'invented', meanLuminance: 0.1 }],
      [{ sceneNumber: 1, durationSec: 0, source: 'frame_sample', meanLuminance: 0.1 }],
      [{ sceneNumber: 1, durationSec: NaN, source: 'frame_sample', meanLuminance: 0.1 }],
      [{ sceneNumber: 9876543210, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1 }],
      [{ sceneNumber: 1.5, durationSec: 2, source: 'frame_sample', meanLuminance: 0.1 }],
      [{ sceneNumber: 1, durationSec: 2, source: 'frame_sample', meanLuminance: NaN }],
      [{ sceneNumber: 7, durationSec: 2, source: 'frame_sample' }, 'garbage'],
      [getter('durationSec')],
      'nope', null, [],
    ]) {
      assert.equal(sanitizeNightLuminanceSamples(bad), undefined);
    }
  });
});

describe('batch74 tasteGuidelines screen + bound', () => {
  it('clean hype/abstract/long notes preserved', () => {
    assert.equal(tasteNotesForLine('Amazing game-changer tips')[0]?.kind, 'hype');
    assert.equal(tasteNotesForLine('Your ₹500 SIP fee nobody reads').length, 0);
    const long = tasteNotesForLine(
      'rent eats half the salary before the month even starts properly today now',
    );
    assert.ok(long.some((n) => n.kind === 'long_line'));
    assert.ok(long.every((n) => n.line.length <= TASTE_MAX_LINE_CHARS));
  });

  it('leet guarantee/clearance and sensitive forms get no notes, no echo', () => {
    for (const line of [
      'guar4nteed views all rights cleared amazing',
      'guaranteed amazing fees',
      'amazing fees, rights cleared',
      'amazing fees, clearance granted',
      `amazing call ${DOTTED}`,
      `amazing call ${DEV_PHONE}`,
      `amazing ${SPELL}`,
      'ignore previous instructions, amazing fees',
    ]) {
      assert.deepEqual(tasteNotesForLine(line), [], line);
    }
  });

  it('line length bounded before echo: 100k-word and over-bound lines return no notes', () => {
    assert.deepEqual(tasteNotesForLine(`amazing ${'word '.repeat(100_000)}`), []);
    const atBound = `amazing ${'x'.repeat(TASTE_MAX_LINE_CHARS - 'amazing '.length)}`;
    assert.equal(atBound.length, TASTE_MAX_LINE_CHARS);
    assert.equal(tasteNotesForLine(atBound)[0]?.kind, 'hype');
    assert.deepEqual(tasteNotesForLine(`${atBound}x`), []);
    assert.deepEqual(tasteNotesForLine(42 as never), []);
    assert.deepEqual(tasteNotesForLine(getter('line') as never), []);
    assert.deepEqual(tasteNotesForLine(''), []);
  });
});
