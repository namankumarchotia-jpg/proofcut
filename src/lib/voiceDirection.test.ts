import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditMonotone,
  auditVoiceProsody,
  buildVoiceDirection,
  buildVoiceLaneStatus,
  selectEmphasisWords,
  VOICE_PACE_MAX_WPM,
} from './voiceDirection';

const RAPID_LINES = [
  'Three money mistakes are quietly draining your salary',
  'First, your savings sit idle in a normal account',
  'Second, you pay card interest but earn nothing back',
  'Third, no emergency fund means one shock, full debt',
  'Fix these three and your money finally starts working',
  'Save this and check your account today',
];

describe('buildVoiceDirection', () => {
  it('assigns hook/point/payoff/cta roles and per-line clauses for rapid list', () => {
    const plan = buildVoiceDirection({
      lines: RAPID_LINES,
      plan: { suggestedFormat: 'rapid_list', structure: 'rapid_list', cadenceProfile: 'rapid', cta: { type: 'save', placement: 'final' } },
      targetEmotion: 'anxiety-relief',
      baseStyleDirection: 'Calm conversational voice, natural Indian English cadence',
    });
    assert.deepEqual(plan.lines.map((l) => l.role), ['hook', 'point', 'point', 'point', 'payoff', 'cta']);
    assert.match(plan.styleDirection, /^Calm conversational voice/);
    assert.match(plan.styleDirection, /line 1 \(hook\)/);
    assert.match(plan.styleDirection, /line 5 \(payoff\)/);
    assert.match(plan.styleDirection, /anxiety-relief/);
    // Rapid cadence: brisk pace, payoff slower than points.
    assert.ok(plan.lines[1].paceWpm >= 155);
    assert.ok(plan.lines[4].paceWpm < plan.lines[1].paceWpm);
  });

  it('pause rules: beat after hook, longest pause before payoff, short list gaps', () => {
    const plan = buildVoiceDirection({
      lines: RAPID_LINES,
      plan: { suggestedFormat: 'rapid_list', cta: { type: 'save', placement: 'final' } },
    });
    assert.ok(plan.lines[0].pauseAfterSec > plan.lines[1].pauseAfterSec);
    assert.ok(plan.lines[4].pauseBeforeSec >= 0.35);
    assert.equal(plan.lines[2].pauseBeforeSec, 0.18);
    assert.ok(plan.totalPauseSec > 0);
  });

  it('non-rapid: payoff pause is the full 0.6s anticipation beat, realised as ellipsis', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Your salary disappears before the month ends',
        'Rent, food and travel eat most of it quietly',
        'But one small habit changes the whole picture',
        'Send this to a friend who needs it',
      ],
      plan: { structure: 'open_loop', cadenceProfile: 'story', cta: { type: 'send', placement: 'final' } },
    });
    const payoff = plan.lines.find((l) => l.role === 'payoff')!;
    assert.equal(payoff.pauseBeforeSec, 0.6);
    assert.match(plan.directedText, /… But one small habit/);
  });

  it('never puts digits or bracket tags in spoken text; numbers are spelled out', () => {
    const plan = buildVoiceDirection({
      lines: ['Save ₹500 every month for 12 months', 'That is 6000 rupees without feeling it'],
    });
    assert.ok(!/\d/.test(plan.directedText), plan.directedText);
    assert.ok(!/\[[^\]]*\]/.test(plan.directedText));
    assert.match(plan.directedText, /five hundred/);
    assert.deepEqual(plan.warnings, []);
  });

  it('emphasis: numbers and contrast words win, capped per line, opener skipped', () => {
    const emphasis = selectEmphasisWords('But three mistakes cost you double every single year');
    assert.ok(emphasis.length <= 2);
    assert.equal(emphasis[0].word, 'three');
    assert.equal(emphasis[0].reason, 'number');
    assert.ok(!emphasis.some((e) => e.word === 'but'));
  });

  it('long lines get a breath before them', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Short hook here',
        'This is a much longer explanatory line that keeps going with detail after detail after detail',
        'Short payoff',
      ],
    });
    assert.equal(plan.lines[1].breathBefore, true);
    assert.ok(plan.lines[1].pauseBeforeSec >= 0.5);
  });

  it('empty input is safe and honest', () => {
    const plan = buildVoiceDirection({ lines: [] });
    assert.deepEqual(plan.lines, []);
    assert.equal(plan.directedText, '');
  });
});

describe('auditMonotone', () => {
  it('flags a flat script with repair directives', () => {
    const audit = auditMonotone([
      'This is a line about money today',
      'This is a line about saving today',
      'This is a line about spending today',
      'This is a line about investing today',
    ]);
    assert.equal(audit.grade, 'flat');
    const codes = audit.issues.map((i) => i.code);
    assert.ok(codes.includes('flat_line_lengths'));
    assert.ok(codes.includes('repeated_opener'));
    assert.ok(audit.issues.every((i) => i.repairDirective.length > 10));
  });

  it('passes a varied script', () => {
    const audit = auditMonotone([
      'Three mistakes are draining your salary?',
      'First, your savings sit completely idle in a normal account earning almost nothing at all',
      'But idle money loses to inflation — every single year',
      'Fix just these three… and it finally works.',
    ]);
    assert.ok(audit.score >= 80, `score ${audit.score}: ${JSON.stringify(audit.issues)}`);
    assert.equal(audit.grade, 'varied');
  });

  it('flags all-long lines as fail', () => {
    const long = 'word '.repeat(16).trim();
    const audit = auditMonotone([long, long + ' more', long + ' again']);
    assert.ok(audit.issues.some((i) => i.code === 'all_long_lines' && i.severity === 'fail'));
  });
});

describe('buildVoiceLaneStatus', () => {
  it('human take wins and every lane reports honestly', () => {
    const report = buildVoiceLaneStatus({
      humanTake: { audioDataUrl: `data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJ8${'A'.repeat(40_000)}`, mimeType: 'audio/webm', durationSeconds: 30.5, recordedAt: '2026-12-07T00:00:00Z' },
      elevenLabs: 'free',
      geminiTtsAvailable: true,
      edgeTtsAvailable: false,
    });
    assert.equal(report.selectedSource, 'human');
    assert.match(report.displayLabel, /Human take \(recorded, 31s\)/);
    const eleven = report.lanes.find((l) => l.id === 'elevenlabs')!;
    assert.equal(eleven.status, 'blocked');
    assert.match(eleven.detail, /non-commercial/);
    assert.equal(report.lanes.filter((l) => l.selected).length, 1);
  });

  it('free ElevenLabs never selected; Gemini is the current lane', () => {
    const report = buildVoiceLaneStatus({ elevenLabs: 'free', geminiTtsAvailable: true });
    assert.equal(report.selectedSource, 'gemini_tts');
    assert.match(report.summary, /Gemini TTS/);
  });

  it('batch40: omitted availability invents no lane; evidenced file is human', () => {
    const none = buildVoiceLaneStatus({});
    assert.equal(none.selectedSource, 'none');
    assert.equal(none.lanes.filter((l) => l.selected).length, 0);
    assert.equal(none.lanes.find((l) => l.id === 'gemini_tts')!.status, 'unavailable');
    const guidance = buildTtsLaneGuidance({});
    assert.equal(guidance.selectedSource, 'none');
    assert.match(guidance.headline, /No voice source is configured/);
    assert.doesNotMatch(guidance.body, /will be voiced by/);
    const evidenced = buildVoiceLaneStatus({ humanTakeEvidenced: true });
    assert.equal(evidenced.selectedSource, 'human');
    assert.match(evidenced.displayLabel, /recorded file supplied/);
  });

  it('paid ElevenLabs beats Gemini; edge only when Gemini is down', () => {
    assert.equal(buildVoiceLaneStatus({ elevenLabs: 'paid' }).selectedSource, 'elevenlabs');
    assert.equal(
      buildVoiceLaneStatus({ elevenLabs: 'unconfigured', geminiTtsAvailable: false, edgeTtsAvailable: true }).selectedSource,
      'edge_tts'
    );
  });
});

import {
  auditAntiMonotone,
  buildAllVoiceDirectionVariants,
  buildTtsLaneGuidance,
  buildVoiceDirectionVariant,
  selectVoiceDirectionStyle,
  VOICE_DIRECTION_STYLES,
} from './voiceDirection';

describe('batch 6 direction variants', () => {
  it('catalogue has at least the three named styles with distinct direction', () => {
    const ids = VOICE_DIRECTION_STYLES.map((s) => s.id);
    for (const id of ['conversational_confident', 'urgent_direct', 'warm_storyteller']) {
      assert.ok(ids.includes(id as never), id);
    }
    const variants = buildAllVoiceDirectionVariants({ lines: RAPID_LINES });
    const urgent = variants.find((v) => v.style.id === 'urgent_direct')!.plan;
    const warm = variants.find((v) => v.style.id === 'warm_storyteller')!.plan;
    // Urgent is faster and tighter; warm is slower with longer beats.
    assert.ok(urgent.lines[1].paceWpm > warm.lines[1].paceWpm);
    assert.ok(warm.totalPauseSec > urgent.totalPauseSec);
    assert.ok(urgent.lines[0].energy >= warm.lines[0].energy);
    for (const { plan } of variants) {
      assert.ok(plan.directionStyle);
      assert.equal(plan.markupLines!.length, RAPID_LINES.length);
      // Markup never leaks into provider text; digits never spoken.
      assert.ok(!/\[[^\]]*\]/.test(plan.directedText), plan.directedText);
      assert.ok(!/\d/.test(plan.directedText));
      assert.match(plan.markupLines![0].markupLine, /\[pace \d+wpm · energy \d\/5\]/);
    }
    // Warm storyteller caps emphasis at one word per line.
    assert.ok(warm.lines.every((l) => l.emphasis.length <= 1));
  });

  it('selection is deterministic by niche/goal/plan, explicit style wins', () => {
    assert.equal(
      selectVoiceDirectionStyle({ niche: 'personal finance', goal: 'leads' }).style.id,
      'urgent_direct'
    );
    assert.equal(
      selectVoiceDirectionStyle({ niche: 'relatable story vlog', goal: 'community' }).style.id,
      'warm_storyteller'
    );
    assert.equal(
      selectVoiceDirectionStyle({ topic: 'how compound interest works, tutorial' }).style.id,
      'calm_explainer'
    );
    assert.equal(selectVoiceDirectionStyle({}).style.id, 'conversational_confident');
    assert.equal(
      selectVoiceDirectionStyle({ niche: 'finance', styleId: 'warm_storyteller' }).style.id,
      'warm_storyteller'
    );
    assert.equal(
      selectVoiceDirectionStyle({ plan: { suggestedFormat: 'rapid_list' } }).style.id,
      'urgent_direct'
    );
    const a = selectVoiceDirectionStyle({ niche: 'finance', goal: 'sales' });
    assert.deepEqual(a, selectVoiceDirectionStyle({ niche: 'finance', goal: 'sales' }));
    assert.ok(a.reasons.length >= 2);
  });

  it('buildVoiceDirection opt-in: niche applies style, no inputs = legacy plan', () => {
    const legacy = buildVoiceDirection({ lines: RAPID_LINES });
    assert.equal(legacy.directionStyle, undefined);
    assert.equal(legacy.markupLines, undefined);
    const styled = buildVoiceDirection({ lines: RAPID_LINES, niche: 'finance', goal: 'leads' });
    assert.equal(styled.directionStyle, 'urgent_direct');
    assert.ok(styled.styleSelectionReasons!.length > 0);
    assert.match(styled.styleDirection, /Urgent and direct/);
    const variant = buildVoiceDirectionVariant({ lines: RAPID_LINES });
    assert.equal(variant.directionStyle, 'conversational_confident');
  });

  it('anti-monotone audit checks pace/energy/pause spread and emphasis distribution', () => {
    const varied = auditAntiMonotone(buildVoiceDirectionVariant({ lines: [
      'Three mistakes are draining your salary?',
      'First, your savings sit completely idle in a normal account earning almost nothing at all',
      'But idle money loses to inflation — every single year',
      'Fix just these three… and it finally works.',
    ], styleId: 'urgent_direct' }));
    assert.ok(varied.paceRangeWpm >= 12, `pace range ${varied.paceRangeWpm}`);
    assert.ok(varied.emphasisLineRatio > 0);
    assert.match(varied.label, /not TTS voice quality/);

    const flat = auditAntiMonotone([
      'This is a line about money today',
      'This is a line about saving today',
      'This is a line about spending today',
      'This is a line about investing today',
    ]);
    assert.equal(flat.grade, 'flat');
    const codes = flat.issues.map((i) => i.code);
    assert.ok(codes.includes('flat_line_lengths'));
    assert.ok(flat.issues.every((i) => i.repairDirective.length > 10));
  });

  it('honest lane guidance: TTS recommends recorded take with labelled evidence', () => {
    const tts = buildTtsLaneGuidance({ elevenLabs: 'free', geminiTtsAvailable: true, directionStyle: 'urgent_direct' });
    assert.equal(tts.selectedSource, 'gemini_tts');
    assert.equal(tts.showRecordedTakeRecommendation, true);
    assert.match(tts.headline, /recorded take/i);
    assert.match(tts.evidenceNote, /small sample/);
    assert.match(tts.evidenceNote, /human take scored voice 6\/10/);
    assert.match(tts.evidenceNote, /1–2\/10/);
    assert.match(tts.evidenceNote, /not a benchmark/);
    assert.equal(tts.evidence.humanTakeVoiceScore, 6);
    assert.deepEqual(tts.evidence.ttsVoiceScoreRange, [1, 2]);
    assert.match(tts.disclosure, /No voice cloning/);
    assert.match(tts.disclosure, /Nothing publishes automatically/);

    const human = buildTtsLaneGuidance({
      humanTake: { audioDataUrl: `data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJ8${'A'.repeat(40_000)}`, mimeType: 'audio/webm', durationSeconds: 30, recordedAt: '2026-12-07T00:00:00Z' },
      elevenLabs: 'free',
    });
    assert.equal(human.selectedSource, 'human');
    assert.equal(human.showRecordedTakeRecommendation, false);
  });
});

describe('prosody pace band + breath (19 Dec voice fix)', () => {
  it('urgent rapid hook pace clamps to the band cap, never 185', () => {
    const plan = buildVoiceDirection({
      lines: RAPID_LINES, styleId: 'urgent_direct', beatDirection: true,
      plan: { suggestedFormat: 'rapid_list', cadenceProfile: 'rapid', cta: { type: 'save', placement: 'final' } },
    });
    assert.ok(plan.lines.every((l) => l.paceWpm <= VOICE_PACE_MAX_WPM), JSON.stringify(plan.lines.map((l) => l.paceWpm)));
  });

  it('long line with no punctuation gains one breath comma, words unchanged', () => {
    const line = 'Your money sits idle while prices keep rising and every single month the same salary quietly buys less and less for your family';
    const plan = buildVoiceDirection({ lines: ['Short hook here', line, 'Fix it today'] });
    const directed = plan.lines[1].directedLine;
    assert.match(directed, /, (and|while|when) /);
    assert.equal(directed.replace(/,/g, '').replace(/\.$/, ''), line);
  });

  it('auditVoiceProsody: clean rapid plan in band; corrupt plan unmeasured', () => {
    const plan = buildVoiceDirection({
      lines: RAPID_LINES, beatDirection: true,
      plan: { suggestedFormat: 'rapid_list', cadenceProfile: 'rapid', cta: { type: 'save', placement: 'final' } },
    });
    const audit = auditVoiceProsody(plan);
    assert.ok(audit.estimatedOverallWpm !== null && audit.estimatedOverallWpm >= 115 && audit.estimatedOverallWpm <= 175,
      `overall ${audit.estimatedOverallWpm}`);
    assert.ok(!audit.issues.some((i) => i.code === 'pace_out_of_band' || i.code === 'overall_pace_out_of_band'));
    const bad = auditVoiceProsody({ ...plan, lines: plan.lines.map((l, i) => i === 1 ? { ...l, paceWpm: 220 } : l) });
    assert.ok(bad.issues.some((i) => i.code === 'pace_out_of_band'));
    assert.equal(auditVoiceProsody(null as never).estimatedOverallWpm, null);
  });
});
