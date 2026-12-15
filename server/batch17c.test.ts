/**
 * Batch 17 child C — failure floor enforcement, voice direction
 * dilution, eyes&ears constants, silent TTS fallbacks, intake
 * elicitation. Local/dry only: no provider calls, no quota.
 * Judge/gates never weakened; auto-publish OFF; licence honesty;
 * n=1 labelling preserved.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  auditFailureFloor,
  auditFirstThreeSeconds,
  enforceFailureFloor,
  failureFloorRecord,
  type FloorRunRecord,
} from '../src/lib/failureFloor';
import { canApproveReel, deriveApprovalStatus } from '../src/lib/critiqueRules';
import {
  boundStyleDirection,
  buildVoiceDirection,
  composeTtsStyleDirection,
} from '../src/lib/voiceDirection';
import {
  computeTraceableClipScore,
  eyesAndEarsSummaryForCritique,
} from '../src/lib/eyesAndEars';
import {
  assessStakeIntake,
  buildStakeIntakePlan,
  composeElicitedBuyerDetail,
} from '../src/lib/stakeIntake';
import { AVERAGE_PANEL_CELLS } from '../src/lib/averagePanel';
import { generateVoiceoverWithChain } from './voiceChain';

const GOOD: FloorRunRecord = {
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
    { durationSec: 2.4, visualKind: 'proof', caption: 'the passbook shows it plainly' },
    { durationSec: 2.4, visualKind: 'stock', caption: 'inflation eats idle cash' },
    { durationSec: 2.4, visualKind: 'text_card', caption: 'idle cash is a slow loss' },
    { durationSec: 2.4, visualKind: 'text_card', caption: 'move it or lose it' },
  ],
  bgm: { present: true, bpm: 94, mood: 'calm', duckGain: 0.08, hasVoice: true },
  stance: { verdictLines: 4, totalLines: 5 },
  durationSec: 12,
  loudnessLufs: -15,
  loudnessSource: 'measured',
};

describe('batch17c failure floor: real inputs, enforced blocks', () => {
  it('estimated or unlabelled loudness cannot pass as measured', () => {
    for (const loudnessSource of ['estimated', 'unknown', undefined] as const) {
      const audit = auditFailureFloor({ ...GOOD, loudnessSource });
      const loud = audit.guarantees.find((g) => g.id === 'loudness_band')!;
      assert.equal(loud.pass, false, String(loudnessSource));
      assert.match(loud.evidence, /estimate|unlabelled/);
    }
    assert.equal(auditFailureFloor(GOOD).floorMet, true);
  });

  it('unknown voice/duck, invalid stance and duration fail honestly', () => {
    const duckUnknown = auditFailureFloor({
      ...GOOD,
      bgm: { present: true, bpm: 94, hasVoice: true },
    });
    assert.equal(
      duckUnknown.guarantees.find((g) => g.id === 'audible_bed_or_disclosed_silence')!.pass,
      false
    );
    const voiceUnknown = auditFailureFloor({
      ...GOOD,
      bgm: { present: true, bpm: 94, duckGain: 0.08 },
    });
    assert.equal(
      voiceUnknown.guarantees.find((g) => g.id === 'audible_bed_or_disclosed_silence')!.pass,
      false
    );
    // 0/0 stance "disclosed" is not a pass; neither is 6/5.
    for (const stance of [
      { verdictLines: 0, totalLines: 0, disclosed: true },
      { verdictLines: 6, totalLines: 5, disclosed: true },
    ]) {
      const audit = auditFailureFloor({ ...GOOD, stance });
      assert.equal(
        audit.guarantees.find((g) => g.id === 'stance_disclosed')!.pass,
        false
      );
    }
    const noDuration = auditFailureFloor({ ...GOOD, durationSec: 0 });
    assert.equal(
      noDuration.guarantees.find((g) => g.id === 'duration_band')!.pass,
      false
    );
  });

  it('sound-off legibility requires real caption geometry', () => {
    const base = {
      shape: 'verdict_5',
      hook: GOOD.hook,
      scene1: GOOD.scene1,
      scenes: GOOD.scenes,
      coverBoxes: [{ label: 'hook text', y: 700, height: 200 }],
    };
    const noBox = auditFirstThreeSeconds(base);
    assert.equal(
      noBox.checks.find((c) => c.id === 'sound_off_legibility')!.pass,
      false
    );
    const withBox = auditFirstThreeSeconds({
      ...base,
      captionBox: { x: 140, y: 1100, width: 700, height: 120 },
    });
    assert.equal(
      withBox.checks.find((c) => c.id === 'sound_off_legibility')!.pass,
      true
    );
  });

  it('catastrophic floor blocks approval; major-only discloses', () => {
    const catastrophic = auditFailureFloor({ ...GOOD, bgm: { present: false } });
    const enforcement = enforceFailureFloor(catastrophic);
    assert.equal(enforcement.action, 'block_approval');
    assert.equal(enforcement.approvalBlocked, true);
    assert.match(enforcement.disclosure, /approval blocked/);
    assert.equal(
      deriveApprovalStatus({
        critiqueVerdict: 'PASS',
        coherencePassed: true,
        pacingPassed: true,
        rapidLintPassed: true,
        failureFloorPassed: false,
      }),
      'blocked_failed_lint'
    );
    const record = failureFloorRecord(catastrophic);
    const gate = canApproveReel({
      decision: 'made',
      approvalStatus: 'pending_creator_approval',
      critique: { verdict: 'PASS' } as never,
      coherenceLint: { allPassed: true, failedRules: [], checkedAt: new Date().toISOString(), scenes: [{ sceneNumber: 1, passed: true, results: (['L1','L2','L3','L4','L5','L6','T1','C1'] as const).map((rule) => ({ rule, passed: true, status: 'pass' as const, reason: 'checked' })) }] } as never,
      failureFloor: record,
    });
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? '', /catastrophic/);

    const majorOnly = auditFailureFloor({
      ...GOOD,
      loudnessSource: 'estimated',
    });
    const majorEnforcement = enforceFailureFloor(majorOnly);
    assert.equal(majorEnforcement.action, 'disclose_major_failures');
    assert.equal(majorEnforcement.approvalBlocked, false);
  });

  it('pipeline floor inputs are real, not assumed/hardcoded', () => {
    const pipeline = fs.readFileSync(
      path.resolve(process.cwd(), 'server/geminiPipeline.ts'),
      'utf8'
    );
    assert.doesNotMatch(pipeline, /disclosed: true, \/\/ stance/);
    assert.doesNotMatch(pipeline, /hasMotion: floorKind\(sc\) !==/);
    assert.doesNotMatch(pipeline, /Math\.max\(1, originalityResult\?\.counts\.claimLines/);
    assert.match(pipeline, /loudnessSource: audioLoudness \? 'estimated' : 'unknown'/);
    assert.match(pipeline, /silenceByDesign: params\.bgmSourcing === false/);
    assert.match(pipeline, /failureFloor: failureFloorRunRecord/);
    assert.match(pipeline, /failureFloorPassed:/);
  });
});

describe('batch17c voice direction dilution', () => {
  it('no quiet-night prepend and no duplicated workspace base', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Your savings account feels safe but it is not.',
        'Inflation is a tax nobody votes for.',
        'Move idle cash or watch it shrink.',
      ],
      baseStyleDirection: 'Warm conversational voice, clear Hindi pronunciation',
      niche: 'finance',
      beatDirection: true,
    });
    const composed = composeTtsStyleDirection({ plan, rapidList: false });
    assert.doesNotMatch(composed.styleDirection, /talking quietly at night/);
    assert.equal(
      composed.styleDirection.split('Warm conversational voice').length - 1,
      1,
      'base appears exactly once'
    );
    const pipeline = fs.readFileSync(
      path.resolve(process.cwd(), 'server/geminiPipeline.ts'),
      'utf8'
    );
    assert.doesNotMatch(pipeline, /talking quietly at night/);
    assert.match(pipeline, /composeTtsStyleDirection/);
  });

  it('beat direction keeps base + arc (not just first sentence)', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Your savings account feels safe but it is not.',
        'Inflation is a tax nobody votes for.',
        'Move idle cash or watch it shrink.',
      ],
      baseStyleDirection: 'Warm voice. Clear Hindi pronunciation',
      niche: 'finance',
      beatDirection: true,
    });
    assert.match(plan.styleDirection, /Warm voice\. Clear Hindi pronunciation/);
    assert.match(plan.styleDirection, /Beat direction/);
    // Arc survives the beat rewrite.
    assert.match(plan.styleDirection, /delivery|arc|pace/i);
  });

  it('bounding drops whole clauses, prioritises hook/payoff, discloses', () => {
    const clauses = Array.from(
      { length: 12 },
      (_, i) => `line ${i + 1} (point): crisp delivery with a long clause ${'x'.repeat(120)}`
    );
    const bounded = boundStyleDirection({
      head: 'Base style. Natural human delivery arc.',
      lineClauses: clauses,
      capChars: 900,
    });
    assert.ok(bounded.styleDirection.length <= 900);
    assert.ok(bounded.truncation);
    assert.ok(bounded.truncation!.includedLineClauses.includes(1), 'hook kept');
    assert.ok(bounded.truncation!.includedLineClauses.includes(12), 'CTA kept');
    assert.ok(bounded.truncation!.droppedLineClauses.length > 0);
    assert.match(bounded.truncation!.note, /dropped whole/);
    assert.match(bounded.truncation!.note, /Disclosed, not silent/);
    // No clause is cut mid-word: every included clause is verbatim.
    for (const n of bounded.truncation!.includedLineClauses) {
      assert.ok(bounded.styleDirection.includes(clauses[n - 1]));
    }
  });

  it('long plans carry truncation record + warning, never silent slice', () => {
    const lines = Array.from(
      { length: 20 },
      (_, i) => `Point number ${i + 1} says something specific about money and rent and fees today.`
    );
    const plan = buildVoiceDirection({
      lines,
      baseStyleDirection: `Warm voice ${'with detail '.repeat(40)}`.trim(),
      niche: 'finance',
      beatDirection: true,
    });
    assert.ok(plan.styleDirection.length <= 1800);
    if (plan.styleDirectionTruncation) {
      assert.ok(
        plan.warnings.some((w) => /bounded to 1800/.test(w)),
        plan.warnings.join(' | ')
      );
    }
  });
});

describe('batch17c eyes & ears constants removed', () => {
  const frames = [
    {
      frameIndex: 0, timestampSec: 0, action: 'phone glow', facesAndEmotion: 'none',
      onScreenText: 'hook text', sceneChangeDetected: true, thumbnailScore: 6,
      visualHookNote: 'note', visionModel: 'vision-x', visionProvider: 'gemini',
    },
  ] as never[];

  it('observed dimensions are unknown-scored; overall is vision-only mean', () => {
    const res = computeTraceableClipScore({
      frames,
      transcriptLines: [
        { startSec: 0, endSec: 3, text: 'one two three four five six seven eight nine ten eleven twelve thirteen', sttEngine: 'stt-x' },
      ],
      bpm: 120,
      beatSynced: true,
      loudness: {
        preRmsDb: -20, prePeakDb: -2, preClipped: 0, rmsDb: -19,
        estimatedLufs: -16, peakDb: -2, clippedSamples: 0, normalized: true, durationSec: 10,
      },
      nonSpeech: null,
    });
    // Vision average plainly (6), no bonus/floor/constant blend.
    assert.equal(res.overallScore, 6);
    assert.equal(res.scoredDimensionCount, 1);
    for (const citation of res.citations.slice(1)) {
      assert.equal(citation.score, null, citation.dimension);
      assert.equal(citation.status, 'unknown', citation.dimension);
    }
  });

  it('text-led and no-music carry no invented score', () => {
    const res = computeTraceableClipScore({
      frames: [],
      transcriptLines: [],
      bpm: null,
      beatSynced: false,
      loudness: null,
      nonSpeech: null,
      visionUnavailableReason: 'no frames',
    });
    assert.equal(res.scoredDimensionCount, 0);
    assert.equal(res.overallScore, 0);
    assert.ok(res.citations.every((c) => c.score === null));
  });

  it('critique summary contains facts only, no scores', () => {
    const summary = eyesAndEarsSummaryForCritique({
      analyzedAt: new Date().toISOString(),
      analysisStatus: 'partial',
      frames: frames as never,
      transcriptLines: [],
      loudness: null,
      measuredBpm: 120,
      nonSpeechSegments: [],
      traceableOverallScore: 9.9,
      scoredDimensionCount: 1,
      scoreCitations: [
        {
          dimension: 'Ears: Tempo & Beat-Sync Grid', score: null, status: 'unknown',
          evidenceSource: 'PCM', observedFact: 'Measured 120 BPM; cuts locked.',
        },
      ],
    } as never);
    assert.doesNotMatch(summary, /9\.9|\/10/);
    assert.match(summary, /quality unknown/);
    assert.match(summary, /do not treat evidence presence as quality/);
    const pipeline = fs.readFileSync(
      path.resolve(process.cwd(), 'server/geminiPipeline.ts'),
      'utf8'
    );
    assert.match(pipeline, /eyesAndEarsSummaryForCritique\(eyesAndEars\)/);
    assert.doesNotMatch(pipeline, /score \$\{eyesAndEars\.traceableOverallScore\}/);
  });
});

describe('batch17c silent TTS fallbacks disclosed', () => {
  it('text-led result carries fallback notes incl. no-key skip', async () => {
    const saved = {
      eleven: process.env.ELEVENLABS_API_KEY,
      gemini: process.env.GEMINI_API_KEY,
      google: process.env.GOOGLE_API_KEY,
    };
    delete process.env.ELEVENLABS_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    try {
      const out = await generateVoiceoverWithChain({
        text: 'seven reasons your savings lose value',
        styleDirection: 'calm conversational',
        preferElevenLabs: true,
        totalBudgetMs: 0,
      });
      assert.equal(out.voicePath, 'text_led');
      assert.ok(out.fallbackNotes.length > 0);
      assert.match(out.voicePathDetail, /Text-led fallback/);
    } finally {
      if (saved.eleven != null) process.env.ELEVENLABS_API_KEY = saved.eleven;
      if (saved.gemini != null) process.env.GEMINI_API_KEY = saved.gemini;
      if (saved.google != null) process.env.GOOGLE_API_KEY = saved.google;
    }
  });

  it('pipeline discloses fallback notes and budget-denied TTS', () => {
    const pipeline = fs.readFileSync(
      path.resolve(process.cwd(), 'server/geminiPipeline.ts'),
      'utf8'
    );
    assert.match(pipeline, /Voice fallback disclosed:/);
    assert.match(pipeline, /TTS stage budget denied/);
    const chain = fs.readFileSync(
      path.resolve(process.cwd(), 'server/voiceChain.ts'),
      'utf8'
    );
    assert.match(chain, /Fallback\(s\) taken before this voice/);
    assert.doesNotMatch(chain, /normalized \$\{normalized\.report\.rmsDb\} dBFS, 0 clipped/);
  });
});

describe('batch17c intake elicitation', () => {
  it('panel fixtures stay 4/8 ready without elicitation (no gaming)', () => {
    const ready = AVERAGE_PANEL_CELLS.filter((cell) => {
      const detail = cell.buyerDetailFixture.replace('TEST-SUPPLIED: ', '');
      return assessStakeIntake({
        niche: cell.niche,
        topic: cell.topic,
        buyerDetail: detail,
      }).bindingReady;
    });
    assert.equal(ready.length, 4);
  });

  it('elicited buyer-shaped answers bind 8/8, figures fixture-only', () => {
    // Answers simulate what the intake prompts ask the BUYER to
    // type: stake tokens (dish/place/setup/belief) supplied by the
    // buyer, every figure taken from the panel fixture detail.
    // Nothing is copied from the topic by the code under test.
    const elicited: Record<string, Record<string, string>> = {
      'finance-verdict': {
        figure: '40,000 rupees',
        named_cost_or_object:
          'kept in a savings account for a year and earned 1,600 rupees interest while prices rose faster',
      },
      'fitness-list': {
        measurable_before_after:
          'coach filmed 30 beginner squats in one week and 22 had knees caving in before depth',
      },
      food: {
        named_dish: 'dosa batter',
        time_cost_or_texture_outcome:
          'sat 14 hours in a cold kitchen and barely rose; the same batter doubled in 7 hours near the stove',
      },
      'tech-demo': {
        named_workflow: 'spreadsheet cleanup',
        before_after_contrast:
          'a 4,000-row sheet with duplicate emails took 2 hours to clean by hand and 40 seconds with the feature',
      },
      education: {
        misconception: 'doubling money takes 10 years',
        correction: 'about 7 years at 10 percent',
      },
      comedy: {
        everyday_setup: 'the whatsapp group',
        benign_violation:
          'pretended the Goa trip was booked while 214 unread messages sat there since 2023 and nobody has booked anything',
      },
      business: {
        business_object: 'cafe',
        named_cost:
          'a 20 percent discount week lifted orders 9 percent but cut weekly profit from 18,000 to 11,500 rupees',
      },
      travel: {
        named_place: 'Kasol',
        constraint:
          'two days cost 3,400 rupees total including a 600-rupee dorm bed; the riverside cafe meal was 220 rupees',
      },
    };
    for (const cell of AVERAGE_PANEL_CELLS) {
      const assessment = assessStakeIntake({
        niche: cell.niche,
        topic: cell.topic,
        answers: elicited[cell.id],
      });
      assert.equal(
        assessment.bindingReady,
        true,
        `${cell.id}: ${assessment.disclosure}`
      );
      assert.equal(assessment.status, 'ready_bound', cell.id);
      // Every figure in the composed detail exists in the fixture.
      const fixtureFigures = new Set(
        (cell.buyerDetailFixture.match(/\d[\d,]*/g) ?? []).map((f) =>
          f.replace(/,/g, '')
        )
      );
      for (const figure of assessment.detail.match(/\d[\d,]*/g) ?? []) {
        assert.ok(
          fixtureFigures.has(figure.replace(/,/g, '')),
          `${cell.id}: invented figure ${figure}`
        );
      }
    }
  });

  it('vague, placeholder and lowercase-place detail stays non-binding disclosed', () => {
    const vague = assessStakeIntake({
      niche: 'home cooking',
      topic: 'Why home dosa batter fails in winter',
      buyerDetail: 'tasty recipe',
    });
    assert.equal(vague.bindingReady, false);
    assert.ok(vague.missingSlots.includes('named_dish'));
    assert.match(vague.disclosure, /non-binding disclosed/);
    // Topic token "dosa" was NOT copied into the detail.
    assert.doesNotMatch(vague.detail, /dosa/i);

    const placeholder = assessStakeIntake({
      niche: 'finance',
      answers: { figure: '[your amount] rupees', named_cost_or_object: 'savings account' },
    });
    assert.equal(placeholder.bindingReady, false);
    assert.ok(placeholder.validationErrors.length > 0);

    const lowercasePlace = assessStakeIntake({
      niche: 'travel',
      answers: { named_place: 'kasol', constraint: 'two days cost 3,400 rupees' },
    });
    assert.equal(lowercasePlace.bindingReady, false);
    assert.match(lowercasePlace.validationErrors.join(' '), /not capitalised/);
  });

  it('plan prompts name the missing tokens; composition is verbatim', () => {
    const plan = buildStakeIntakePlan({
      niche: 'travel',
      topic: 'Two days in Kasol on a small budget',
    });
    assert.deepEqual(
      plan.fields.map((f) => f.key),
      ['named_place', 'constraint']
    );
    assert.match(plan.instruction, /never copies it from the topic/);
    const composed = composeElicitedBuyerDetail('education', {
      misconception: 'doubling money takes 10 years',
      correction: 'about 7 years at 10 percent',
    });
    assert.equal(
      composed,
      'Most students think doubling money takes 10 years; actually about 7 years at 10 percent.'
    );
  });
});
