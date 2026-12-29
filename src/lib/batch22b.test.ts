/**
 * Batch 22B — problem-hunt fixes (batch-20 remaining):
 * 1. caption grammar mis-selection (fitness talking_head_finance,
 *    travel noun-label pass)
 * 2. fixture sampling from real run records (provenance, fail-closed)
 * 3. geometry/night measurement (rapid-stack audit, luminance night)
 * 4. ducking measurement (planned stack depth/timing, unmeasured
 *    disclosed)
 * 5. stock licence recording per pick persisted in run record
 * Local, dry, no provider calls. Judge/gates never weakened;
 * panel movement penalty-only / recalibration, reported honestly.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPTION_GRAMMARS,
  auditCaptionGate,
  selectCaptionGrammar,
  selectCaptionGrammarWithProvenance,
} from './captionGrammar';
import {
  AVERAGE_PANEL_CELLS,
  collectDryAuditInputs,
  runDryPanel,
  scoreDryFromAudits,
} from './averagePanel';
import {
  sampleFixtureFromRun,
  samplePanelFixtures,
} from './panelFixtureSampler';
import { auditNightLuminance, relativeLuminanceOfHex } from './nightLuminance';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import { auditDuckingPlan, auditSoundPlan } from './soundPlanAudit';
import {
  auditStockLicencePicks,
  buildStockLicencePicks,
  sanitizeStockLicencePicks,
} from './stockLicenceRecord';
import type { AssetProvenance, ReelRun, ReelScene } from '../types/studio';

describe('batch22b caption grammar mis-selection', () => {
  it('fitness mistake list selects list_verdict, not talking_head_finance', () => {
    const sel = selectCaptionGrammarWithProvenance({
      niche: 'fitness coaching',
      format: 'mistake list, 5 points',
      topic: 'Squat form mistakes for beginners',
      hasVoiceover: true,
    });
    assert.equal(sel.grammar.type, 'list_verdict');
    assert.equal(sel.confidence, 'explicit');
  });

  it('fitness form content without list shape selects tutorial_demo', () => {
    assert.equal(
      selectCaptionGrammar({ niche: 'fitness coaching', topic: 'squat form check' }).type,
      'tutorial_demo'
    );
  });

  it('travel itinerary/budget list selects list_verdict, not title-only', () => {
    const sel = selectCaptionGrammarWithProvenance({
      niche: 'travel / budget trips',
      format: 'itinerary list with costs',
      topic: 'Two days in Kasol on a small budget',
      hasVoiceover: true,
    });
    assert.equal(sel.grammar.type, 'list_verdict');
    assert.match(sel.disclosure, /itinerary/);
  });

  it('genuine cinematic travel stays travel_cinematic', () => {
    assert.equal(
      selectCaptionGrammar({ niche: 'travel destinations cinematic' }).type,
      'travel_cinematic'
    );
    assert.equal(
      selectCaptionGrammar({
        niche: 'travel',
        topic: 'mountain scenery',
        hasVoiceover: false,
      }).type,
      'travel_cinematic'
    );
  });

  it('unknown niche inherits finance only as disclosed default fallback', () => {
    const sel = selectCaptionGrammarWithProvenance({ niche: 'astrology readings' });
    assert.equal(sel.grammar.type, 'talking_head_finance');
    assert.equal(sel.confidence, 'default_fallback');
    assert.match(sel.disclosure, /DEFAULT/);
    const explicit = selectCaptionGrammarWithProvenance({ niche: 'personal finance' });
    assert.equal(explicit.confidence, 'explicit');
  });

  it('noun-label captions block in title-only grammar; spoken title passes', () => {
    const grammar = CAPTION_GRAMMARS.travel_cinematic;
    const nounLabel = auditCaptionGate({
      caption: 'river · dorm · cafes',
      voiceoverLine: 'Stay near the river and walk everywhere',
      grammar,
      durationSec: 3,
    });
    assert.equal(nounLabel.passed, false);
    assert.match(nounLabel.blocking.join(' '), /noun-label/);
    const title = auditCaptionGate({
      caption: 'Kasol · 2 days · guide',
      voiceoverLine: 'Kasol in two days, the full guide',
      grammar,
      durationSec: 3,
    });
    assert.equal(title.passed, true);
    const placeTitle = auditCaptionGate({
      caption: 'Kasol',
      voiceoverLine: 'The river bends below the town',
      grammar,
      durationSec: 3,
    });
    assert.equal(placeTitle.passed, true);
    const visualLabel = auditCaptionGate({
      caption: 'notebook',
      voiceoverLine: 'Index funds spread your risk widely',
      visualDescription: 'notebook and pen on a desk',
      grammar,
      durationSec: 3,
    });
    assert.equal(visualLabel.passed, false);
  });

  it('breaking travel captions to noun labels now raises blocking share', () => {
    const cell = AVERAGE_PANEL_CELLS.find((c) => c.id === 'travel')!;
    const original = collectDryAuditInputs(cell);
    const broken = collectDryAuditInputs(cell, {
      ...cell.currentTypical,
      scenes: cell.currentTypical.scenes.map((scene) => ({
        ...scene,
        onScreenCaption: 'river · dorm · cafes',
      })),
    });
    assert.ok(broken.captionGrammarBlockingShare! > original.captionGrammarBlockingShare!);
  });

  it('panel movement honest: 21 Dec caption figure recalibration, travel/fitness sound-off up on removed false positives', () => {
    const report = runDryPanel();
    // Batch-20 v3 baseline was avg 4.8 / core 4.1 / worst 4.3;
    // batch26E proxy v4 recalibration (penalty-only B21-B25 wiring)
    // moved the headline down honestly: 4.6 / 3.9 / 4.2.
    // Batch34 originality duplicate-evidence dedupe (hook repeated
    // as line 1 in food/tech cells counted once) moved core
    // 3.9 -> 4.0; avg and worst quartile unchanged.
    // 21 Dec caption figure value-normalisation: batch35 digit-only mismatch false-positived digit captions vs spelled-out voice figures of the same value (e.g. ₹40,000/forty thousand, 22 of 30/twenty two of thirty); true corruption still flags (two != 22). SoundOff-driven recalibration, not reel change; hook/originality unchanged weakest.
    assert.equal(report.stats.average, 4.6);
    assert.equal(report.coreExcludingNightAverage, 3.9);
    assert.equal(report.stats.worstQuartile.average, 4.1);
    const fitness = report.cells.find((c) => c.cellId === 'fitness-list')!;
    assert.equal(fitness.auditInputs.captionGrammarType, 'list_verdict');
    assert.equal(fitness.score.dimensions.soundOff, 4.9); // 21 Dec: '22 of 30'/'3' digit captions match spelled-out voice figures by value; fragment/noun-label flags remain
    const travel = report.cells.find((c) => c.cellId === 'travel')!;
    assert.equal(travel.auditInputs.captionGrammarType, 'list_verdict');
    assert.ok(travel.auditInputs.captionGrammarBlockingShare! > 1 / 6);
    assert.equal(travel.score.dimensions.soundOff, 6.4); // 21 Dec: ₹600/six hundred, ₹220/two hundred twenty, ₹3,400/thirty four hundred match by value; noun-label + truncated flags remain (grammar blocking above)
    for (const cell of report.cells) {
      for (const adj of cell.score.v3Adjustments ?? []) {
        assert.ok(adj.delta <= 0, `${cell.cellId} ${adj.signal}`);
      }
    }
  });
});

/* ---------------------------------------------------------------- */

function scene(partial: Partial<ReelScene>): ReelScene {
  return {
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'licensed_stock',
    visualDescription: 'stock gym',
    onScreenCaption: 'knees cave first',
    voiceoverLine: 'Your knees cave in before depth',
    soundCue: '',
    safeZoneNote: '',
    fallbackRung: 'candidate',
    ...partial,
  } as ReelScene;
}

function run(partial: Partial<ReelRun>): ReelRun {
  return {
    id: 'run-1',
    createdAt: '2026-12-14T10:00:00.000Z',
    hook: '22 of 30 beginners did this',
    buyerDetail: 'coach filmed 30 beginner squats and 22 had knees caving in',
    audioVoicePath: 'human_take',
    approvalStatus: 'blocked_failed_critique',
    decision: 'made',
    scenes: [
      scene({ sceneNumber: 1, visualAssetId: 'asset-1' }),
      scene({
        sceneNumber: 2,
        visualSourceType: 'text_card',
        fallbackRung: 'text_card',
        onScreenCaption: 'brace, then sit back',
        voiceoverLine: 'Brace first, then sit between your heels',
      }),
    ],
    stockLicencePicks: [
      {
        sceneNumber: 1,
        assetId: 'asset-1',
        rung: 'candidate',
        visualSourceType: 'licensed_stock',
        licence: 'Pexels License',
        licenceUnknown: false,
        commercialAllowed: true,
        nonCommercial: false,
        noDerivatives: false,
        source: 'Pexels',
        creatorCredit: 'A. Creator',
        sourcePageUrl: null,
        provenanceNote: 'verbatim',
      },
    ],
    ...partial,
  } as ReelRun;
}

const spec = {
  cellId: 'fitness-list',
  niche: 'fitness coaching',
  format: 'mistake list, 5 points',
  topic: 'Squat form mistakes',
};

describe('batch22b fixture sampling from run records', () => {
  it('samples a fixture with provenance; failures are eligible', () => {
    const result = sampleFixtureFromRun(run({}), spec);
    assert.ok('fixture' in result);
    if (!('fixture' in result)) return;
    const f = result.fixture;
    assert.equal(f.provenance.source, 'sampled_from_run_record');
    assert.equal(f.provenance.runId, 'run-1');
    assert.equal(f.provenance.approvalStatus, 'blocked_failed_critique');
    assert.equal(f.voiceMode, 'human_take');
    assert.equal(f.scenes[0].stockLicence, 'Pexels License');
    assert.equal(f.scenes[0].brightVisual, null); // night unmeasured, not invented
    assert.match(f.provenance.disclosure, /never ships/);
    assert.ok(!f.buyerDetail.includes('TEST-SUPPLIED'));
  });

  it('fail-closed: missing buyerDetail / voice path / scenes reject with named signals', () => {
    const noDetail = sampleFixtureFromRun(run({ buyerDetail: undefined }), spec);
    assert.ok('rejection' in noDetail);
    if ('rejection' in noDetail) {
      assert.match(noDetail.rejection.missingSignals.join(' '), /buyerDetail/);
    }
    const textLed = sampleFixtureFromRun(run({ audioVoicePath: 'text_led' }), spec);
    assert.ok('rejection' in textLed);
    const noScenes = sampleFixtureFromRun(run({ scenes: [] }), spec);
    assert.ok('rejection' in noScenes);
    const noNiche = sampleFixtureFromRun(run({}), { ...spec, niche: '' });
    assert.ok('rejection' in noNiche);
  });

  it('old run without licence snapshot samples with unrecorded disclosure', () => {
    const result = sampleFixtureFromRun(run({ stockLicencePicks: undefined }), spec);
    assert.ok('fixture' in result);
    if (!('fixture' in result)) return;
    assert.equal(result.fixture.scenes[0].stockLicence, null);
    assert.match(result.fixture.provenance.missingSignals.join(' '), /licence snapshot/);
  });

  it('panel sampling: deterministic, no substitution, empty cells named', () => {
    const older = run({ id: 'run-old', createdAt: '2026-12-13T10:00:00.000Z' });
    const newer = run({ id: 'run-new', createdAt: '2026-12-14T10:00:00.000Z' });
    const result = samplePanelFixtures([older, newer], [
      spec,
      { cellId: 'travel', niche: 'travel', format: 'itinerary list', topic: 'Kasol', runId: 'missing-run' },
    ]);
    assert.equal(result.fixtures.length, 1);
    assert.equal(result.fixtures[0].provenance.runId, 'run-new');
    assert.deepEqual(result.emptyCellIds, ['travel']);
    assert.match(result.disclosure, /not substituted/);
  });

  it('premise vision relevance below 0.65 samples as partial, absent too', () => {
    const partial = sampleFixtureFromRun(
      run({
        scenes: [
          scene({ fallbackRung: 'premise_youtube', visionRelevance: 0.6 }),
          scene({ sceneNumber: 2, fallbackRung: 'premise_youtube' }),
          scene({ sceneNumber: 3, fallbackRung: 'premise_youtube', visionRelevance: 0.9 }),
        ],
      }),
      spec
    );
    assert.ok('fixture' in partial);
    if (!('fixture' in partial)) return;
    assert.deepEqual(
      partial.fixture.scenes.map((s) => s.visualKind),
      ['premise_partial', 'premise_partial', 'premise_verified']
    );
  });
});

/* ---------------------------------------------------------------- */

describe('batch22b geometry + night measurement', () => {
  it('rapid-stack audit measures list cells; visible cap + glyph stress disclosed', () => {
    const report = runDryPanel();
    for (const id of ['finance-verdict', 'fitness-list', 'business', 'travel']) {
      const cell = report.cells.find((c) => c.cellId === id)!;
      assert.equal(cell.auditInputs.rapidGeometryVerdict, 'pass', id);
      assert.ok(cell.auditInputs.rapidVisibleRowCap !== null, id);
      assert.match(cell.auditInputs.rapidGeometryDisclosure!, /not rendered pixels/);
    }
    const comedy = report.cells.find((c) => c.cellId === 'comedy')!;
    assert.equal(comedy.auditInputs.rapidGeometryVerdict, null);
  });

  it('rapid audit fails on impossible stack (long labels, many points)', () => {
    const audit = auditRapidStackGeometry({
      titleText: 'A very long hook title that keeps going and going here',
      labels: Array.from({ length: 12 }, () =>
        'an extremely long label that wraps over many lines of text indeed'
      ),
    });
    assert.equal(audit.verdict, 'fail');
    assert.ok(audit.hardFailures.length > 0 || !audit.fits);
  });

  it('rapid geometry failure is priced penalty-only in panel scoring', () => {
    const base = collectDryAuditInputs(AVERAGE_PANEL_CELLS[0]);
    const pass = scoreDryFromAudits({ ...base, rapidGeometryVerdict: 'pass' });
    const fail = scoreDryFromAudits({ ...base, rapidGeometryVerdict: 'fail' });
    assert.ok(fail.dimensions.soundOff! < pass.dimensions.soundOff!);
    const { rapidGeometryVerdict: _drop, ...stripped } = base;
    const unmeasured = scoreDryFromAudits(stripped);
    assert.ok(unmeasured.dimensions.soundOff! < pass.dimensions.soundOff!);
  });

  it('night luminance: no samples = unmeasured, never a pass', () => {
    const audit = auditNightLuminance([
      { sceneNumber: 1, durationSec: 3, source: 'declared_only' },
    ]);
    assert.equal(audit.measured, false);
    assert.equal(audit.brightShare, null);
    assert.equal(audit.verdict, 'unmeasured');
    const report = runDryPanel();
    for (const cell of report.cells) {
      assert.equal(cell.auditInputs.nightLuminanceMeasured, false, cell.cellId);
      assert.match(cell.auditInputs.nightLuminanceDisclosure!, /UNMEASURED/);
    }
  });

  it('night luminance: glare share, jumps and partial measurement fail closed', () => {
    const audit = auditNightLuminance([
      { sceneNumber: 1, durationSec: 3, meanLuminance: 0.2, source: 'frame_sample' },
      { sceneNumber: 2, durationSec: 3, meanLuminance: 0.85, p95Luminance: 0.97, source: 'frame_sample' },
      { sceneNumber: 3, durationSec: 3, source: 'declared_only' },
    ]);
    assert.equal(audit.measured, true);
    assert.deepEqual(audit.glareScenes, [2]);
    assert.equal(audit.brightShare, 0.5);
    assert.equal(audit.luminanceJumps.length, 1);
    assert.deepEqual(audit.unmeasuredScenes, [3]);
    assert.equal(audit.verdict, 'fail');
    const calm = auditNightLuminance([
      { sceneNumber: 1, durationSec: 3, meanLuminance: 0.25, source: 'frame_sample' },
      { sceneNumber: 2, durationSec: 3, cardSurfaceLuminance: relativeLuminanceOfHex('#111111'), source: 'card_colour' },
    ]);
    assert.equal(calm.verdict, 'pass');
    assert.equal(calm.brightShare, 0);
    assert.ok(relativeLuminanceOfHex('#ffffff')! > 0.99);
    assert.equal(relativeLuminanceOfHex('not-a-colour'), null);
  });
});

/* ---------------------------------------------------------------- */

describe('batch22b ducking measurement', () => {
  it('stacked envelope x render gain is measured: 0.35 x 0.08 = 0.028 fails floor', () => {
    const audit = auditDuckingPlan({
      hasBgm: true,
      hasVoice: true,
      renderGain: 0.08,
      arrangeEnvelopeGain: 0.35,
      voiceWindows: [{ startSec: 0, endSec: 17 }],
      reelDurationSec: 17,
    });
    assert.equal(audit.measured, true);
    assert.equal(audit.effectiveGainUnderVoice, 0.028);
    assert.equal(audit.verdict, 'fail');
    assert.match(audit.issues.join(' '), /vanish/);
    assert.match(audit.disclosure, /Unmeasured: actual bed-vs-voice loudness/);
    assert.equal(audit.voiceWindowCoverageShare, 1);
  });

  it('in-range stack passes; unknown envelope is unmeasured, not assumed', () => {
    const ok = auditDuckingPlan({
      hasBgm: true,
      hasVoice: true,
      renderGain: 0.2,
      arrangeEnvelopeGain: 0.35,
      voiceWindows: [{ startSec: 0, endSec: 15 }],
      reelDurationSec: 17,
    });
    assert.equal(ok.effectiveGainUnderVoice, 0.07);
    assert.equal(ok.verdict, 'pass');
    const unknown = auditDuckingPlan({
      hasBgm: true,
      hasVoice: true,
      renderGain: 0.08,
    });
    assert.equal(unknown.verdict, 'unmeasured');
    assert.equal(unknown.effectiveGainUnderVoice, null);
    const noBgm = auditDuckingPlan({ hasBgm: false, hasVoice: true });
    assert.equal(noBgm.verdict, 'not_applicable');
  });

  it('sound-plan audit judges the stack when envelope supplied', () => {
    const stacked = auditSoundPlan({
      hasBgm: true,
      bpm: 94,
      mood: 'calm',
      hasVoice: true,
      duckGain: 0.08,
      arrangeEnvelopeGain: 0.35,
      voiceWindows: [{ startSec: 0, endSec: 17 }],
      reelDurationSec: 17,
      sceneCount: 6,
      soundCueCount: 6,
      sfxArcCount: 1,
    });
    assert.equal(stacked.pass, false);
    assert.match(stacked.note, /0\.028/);
    const legacy = auditSoundPlan({
      hasBgm: true,
      bpm: 94,
      mood: 'calm',
      hasVoice: true,
      duckGain: 0.08,
      sceneCount: 6,
      soundCueCount: 6,
      sfxArcCount: 1,
    });
    assert.match(legacy.note, /envelope unknown/);
  });
});

/* ---------------------------------------------------------------- */

describe('batch22b stock licence per pick in run record', () => {
  const asset = (partial: Partial<AssetProvenance>): AssetProvenance =>
    ({
      id: 'asset-1',
      title: 'gym',
      kind: 'stock_fallback',
      origin: 'licensed_stock',
      source: 'Pexels',
      creatorCredit: 'A. Creator',
      licence: 'Pexels License',
      commercialAllowed: true,
      addedAt: '2026-12-14',
      tags: [],
      ...partial,
    }) as AssetProvenance;

  it('builds verbatim picks; missing asset/licence = unknown, never commercial', () => {
    const picks = buildStockLicencePicks({
      scenes: [
        scene({ sceneNumber: 1, visualAssetId: 'asset-1' }),
        scene({ sceneNumber: 2, visualAssetId: 'gone' }),
        scene({ sceneNumber: 3, visualSourceType: 'third_party_reference', fallbackRung: 'youtube', visualAssetId: 'asset-2' }),
        scene({ sceneNumber: 4, visualSourceType: 'text_card', fallbackRung: 'text_card' }),
      ],
      assets: [asset({}), asset({ id: 'asset-2', licence: '', source: 'YouTube' })],
    });
    assert.equal(picks.length, 3); // text card is not a stock pick
    assert.equal(picks[0].licence, 'Pexels License');
    assert.equal(picks[0].commercialAllowed, true);
    assert.equal(picks[1].licence, 'licence unknown');
    assert.equal(picks[1].commercialAllowed, false);
    assert.match(picks[1].provenanceNote, /fail-closed/);
    assert.equal(picks[2].licence, 'licence unknown');
  });

  it('NC licence recorded verbatim and flagged non-commercial', () => {
    const picks = buildStockLicencePicks({
      scenes: [scene({ visualAssetId: 'asset-1' })],
      assets: [asset({ licence: 'CC-BY-NC 4.0', commercialAllowed: true })],
    });
    assert.equal(picks[0].nonCommercial, true);
    assert.equal(picks[0].commercialAllowed, false); // derived, not copied flag
  });

  it('audit: absent snapshot fails closed; present snapshot counts unknowns', () => {
    const scenes = [scene({ sceneNumber: 1 }), scene({ sceneNumber: 2 })];
    const absent = auditStockLicencePicks({ scenes, picks: undefined });
    assert.equal(absent.recorded, false);
    assert.equal(absent.unknownShare, 1);
    assert.deepEqual(absent.unrecordedScenes, [1, 2]);
    const picks = buildStockLicencePicks({
      scenes,
      assets: [asset({})],
    });
    // scene 1 has no visualAssetId in this helper -> unknown pick.
    const present = auditStockLicencePicks({ scenes, picks });
    assert.equal(present.recorded, true);
    assert.equal(present.pickCount, 2);
    assert.equal(present.unknownLicenceScenes.length, 2);
  });

  it('sanitizer recomputes flags: tampered commercialAllowed cannot survive', () => {
    const clean = sanitizeStockLicencePicks([
      {
        sceneNumber: 1,
        assetId: 'x',
        licence: 'licence unknown',
        commercialAllowed: true,
        licenceUnknown: false,
      },
      { sceneNumber: 'nope', licence: 'Pexels License' },
      'garbage',
    ]);
    assert.equal(clean.length, 1);
    assert.equal(clean[0].commercialAllowed, false);
    assert.equal(clean[0].licenceUnknown, true);
    assert.deepEqual(sanitizeStockLicencePicks(null), []);
  });
});
