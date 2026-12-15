import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildVoiceDirection, type VoiceDirectionPlan } from './voiceDirection';
import {
  CANONICAL_TTS_DISCLOSURE,
  EARS_QUOTA_LANE_SPEC,
  TTS_EARS_HARNESS_SPEC,
  TTS_EARS_TOLERANCES,
  buildExpectedSceneTimings,
  fingerprintVoiceDirectionPlan,
  normalizeToken,
  planEarsQuotaSpend,
  runTtsEarsVerification,
  tokenizeWords,
  verifyTtsRenderAgainstPlan,
  type EarsTranscript,
  type EarsWordMark,
  type RenderedTtsArtefact,
} from './ttsEarsHarness';

// Batch 16 lane C — TTS rendered-audio ears harness. Dry fixtures
// only: no provider call, no file read, no live score claimed.
// Proxy is labelled NOT a judge score; unknown beats stay unknown.

function makePlan(): VoiceDirectionPlan {
  const line = (
    index: number,
    role: VoiceDirectionPlan['lines'][number]['role'],
    spokenLine: string,
    paceWpm: number,
    pauseBeforeSec: number,
    pauseAfterSec: number,
    emphasisWord: string,
    beatKind: NonNullable<VoiceDirectionPlan['lines'][number]['beat']>['kind']
  ): VoiceDirectionPlan['lines'][number] => ({
    index,
    role,
    sourceLine: spokenLine,
    spokenLine,
    directedLine: spokenLine,
    emotion: 'firm',
    energy: 3,
    paceWpm,
    pauseBeforeSec,
    pauseAfterSec,
    breathBefore: pauseBeforeSec >= 0.35,
    emphasis: [
      {
        word: emphasisWord,
        wordIndex: spokenLine.toLowerCase().split(/\s+/).indexOf(emphasisWord),
        reason: 'contrast',
      },
    ],
    styleClause: `line ${index + 1}`,
    beat: { kind: beatKind, reason: 'fixture' },
  });
  const lines = [
    line(0, 'hook', 'Your idle cash lost forty thousand rupees', 160, 0, 0.45, 'forty', 'hook_pause'),
    line(1, 'point', 'Savings accounts never beat inflation', 165, 0.18, 0.18, 'never', 'verdict_emphasis'),
    line(2, 'payoff', 'Move it and finally earn real growth', 140, 0.45, 0.3, 'finally', 'payoff'),
    line(3, 'cta', 'Follow for the next trap', 145, 0.4, 0, 'trap', 'cta'),
  ];
  return {
    lines,
    styleDirection: 'Beat direction (verdict emphasis): fixture.',
    directedText: lines.map((l) => l.spokenLine).join('. '),
    totalPauseSec: 1.3,
    warnings: [],
    beatProfile: 'finance:verdict emphasis',
  };
}

function makeArtefact(plan: VoiceDirectionPlan, over: Partial<RenderedTtsArtefact> = {}): RenderedTtsArtefact {
  return {
    artefactId: 'fixture-tts-1',
    path: 'renders/fixture-tts-1.wav',
    voicePath: 'gemini_tts',
    voiceName: 'FixtureVoice',
    providerModel: 'fixture-tts-model',
    durationSec: 10.59,
    planFingerprint: fingerprintVoiceDirectionPlan(plan),
    tempoFactor: 1,
    disclosure: 'Voice is synthetic TTS (prebuilt voice, no cloning). Fixture disclosure kept verbatim.',
    ...over,
  };
}

/** Word marks exactly on plan: planned pace, planned gaps, emphasis lifted. */
function onPlanWordMarks(plan: VoiceDirectionPlan, opts: { gapScale?: number; emphasisLiftDb?: number; paceScale?: number } = {}): EarsWordMark[] {
  const expected = buildExpectedSceneTimings(plan);
  const marks: EarsWordMark[] = [];
  let cursor = 0;
  plan.lines.forEach((line, i) => {
    if (i > 0) cursor += expected[i].plannedPauseBeforeSec * (opts.gapScale ?? 1);
    const words = line.spokenLine.split(/\s+/);
    const wordDur = 60 / (line.paceWpm * (opts.paceScale ?? 1));
    words.forEach((word, wi) => {
      const stressed = line.emphasis.some((e) => e.wordIndex === wi);
      marks.push({
        word,
        startSec: Math.round(cursor * 1000) / 1000,
        endSec: Math.round((cursor + wordDur) * 1000) / 1000,
        rmsDb: stressed ? -18 + (opts.emphasisLiftDb ?? 6) : -18,
      });
      cursor += wordDur;
    });
  });
  return marks;
}

describe('batch16c pairing + spec', () => {
  it('spec: quota lane is capped, reserve never borrowed, 429 never retried', () => {
    assert.equal(EARS_QUOTA_LANE_SPEC.lane, 'stt');
    assert.equal(EARS_QUOTA_LANE_SPEC.defaultDailyCap, 2);
    assert.equal(EARS_QUOTA_LANE_SPEC.reserveDrawableByEars, false);
    assert.equal(EARS_QUOTA_LANE_SPEC.callsPerVerification, 1);
    assert.equal(EARS_QUOTA_LANE_SPEC.retryOn429, false);
    assert.equal(EARS_QUOTA_LANE_SPEC.spendCountedBeforeCall, true);
    assert.equal(TTS_EARS_HARNESS_SPEC.autoPublish, false);
    assert.match(TTS_EARS_HARNESS_SPEC.proxy, /NOT a judge score/);
    assert.ok(TTS_EARS_TOLERANCES.maxWordErrorRate > 0);
  });

  it('fingerprint is deterministic and plan-sensitive', () => {
    const plan = makePlan();
    assert.equal(fingerprintVoiceDirectionPlan(plan), fingerprintVoiceDirectionPlan(makePlan()));
    const changed = makePlan();
    changed.lines[0].pauseAfterSec = 0.1;
    assert.notEqual(fingerprintVoiceDirectionPlan(plan), fingerprintVoiceDirectionPlan(changed));
  });

  it('expected timings: planned pauses and pace produce scene starts', () => {
    const expected = buildExpectedSceneTimings(makePlan());
    assert.equal(expected.length, 4);
    assert.equal(expected[0].plannedStartSec, 0);
    assert.equal(expected[1].plannedPauseBeforeSec, 0.45);
    assert.ok(expected[1].plannedStartSec > 3 && expected[1].plannedStartSec < 3.2);
    assert.equal(expected[2].plannedPauseBeforeSec, 0.45);
    assert.equal(expected[2].beatKind, 'payoff');
  });

  it('tempo factor scales planned pauses down and cadence up', () => {
    const expected = buildExpectedSceneTimings(makePlan(), 1.18);
    assert.ok(expected[1].plannedPauseBeforeSec < 0.45);
    assert.equal(expected[0].plannedPaceWpm, Math.round(160 * 1.18));
  });

  it('human take and text-led artefacts are refused, no score claimed', () => {
    const plan = makePlan();
    for (const voicePath of ['human_take', 'text_led']) {
      const v = verifyTtsRenderAgainstPlan({
        artefact: makeArtefact(plan, { voicePath }),
        plan,
        transcript: { engine: 'fixture-stt', text: plan.directedText },
      });
      assert.equal(v.status, 'unpaired');
      assert.equal(v.pairing, 'refused_not_tts');
      assert.equal(v.proxyScore, null);
      assert.ok(v.pauseBeats.every((p) => p.verdict === 'unknown'));
    }
  });

  it('fingerprint mismatch refuses beat verdicts', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan, { planFingerprint: 'vdp-deadbeef' }),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan) },
    });
    assert.equal(v.status, 'unpaired');
    assert.equal(v.pairing, 'fingerprint_mismatch');
    assert.equal(v.proxyScore, null);
    assert.ok(v.scenes.every((s) => s.driftSec === null));
  });

  it('unstamped artefact pairs as asserted only, flagged in issues', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan, { planFingerprint: undefined }),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan) },
    });
    assert.equal(v.pairing, 'asserted_no_fingerprint');
    assert.ok(v.issues.some((i) => /asserted by caller/.test(i)));
  });
});

describe('batch16c word match', () => {
  it('numerals in STT expand to digit-spelled script words', () => {
    assert.deepEqual(normalizeToken('40,000'), ['forty', 'thousand']);
    assert.deepEqual(normalizeToken('3.5%'), ['three', 'point', 'five', 'percent']);
    assert.deepEqual(tokenizeWords('well-known trap'), ['well', 'known', 'trap']);
  });

  it('on-plan render: words match, beats land, drift ~0, verified', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan) },
    });
    assert.equal(v.status, 'verified_within_tolerance');
    assert.equal(v.pairing, 'verified_fingerprint');
    assert.equal(v.marksLevel, 'word');
    assert.equal(v.wordMatch.wordErrorRate, 0);
    assert.equal(v.wordMatch.matchedWords, v.wordMatch.scriptWordCount);
    assert.ok(v.pauseBeats.every((p) => p.verdict === 'landed'));
    assert.ok(v.emphasisBeats.every((e) => e.verdict === 'landed'));
    assert.ok(v.scenes.every((s) => s.driftSec !== null && Math.abs(s.driftSec) <= 0.05));
    assert.ok(v.scenes.every((s) => s.cadenceVerdict === 'landed'));
    assert.equal(v.proxyScore, 100);
    assert.deepEqual(v.proxyCoverage, ['word_match', 'pause_beats', 'emphasis_beats', 'cadence']);
    assert.match(v.disclosure, /NOT a judge score/);
    assert.match(v.disclosure, /n=1/);
  });

  it('substitutions, deletions and insertions are named per line', () => {
    const plan = makePlan();
    const text =
      'Your idle cash lost forty thousand dollars savings accounts beat inflation ' +
      'move it and finally earn real growth follow for the next trap um';
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', text },
    });
    assert.ok(v.wordMatch.substitutions.some((s) => s.script === 'rupees' && s.heard === 'dollars'));
    assert.ok(v.wordMatch.deletions.some((d) => d.script === 'never'));
    assert.ok(v.wordMatch.insertions.includes('um'));
    assert.ok((v.wordMatch.wordErrorRate ?? 0) > 0);
    assert.equal(v.wordMatch.perLine.length, 4);
  });

  it('heavy divergence is script_mismatch with caption warning', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', text: 'completely different words about cooking rice tonight' },
    });
    assert.equal(v.status, 'script_mismatch');
    assert.ok(v.issues.some((i) => /Captions derived from the script may not match/.test(i)));
  });
});

describe('batch16c beats, drift, unknown honesty', () => {
  it('collapsed pauses read short; stretched pauses read long', () => {
    const plan = makePlan();
    const short = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan, { gapScale: 0.05 }) },
    });
    assert.ok(short.pauseBeats.some((p) => p.verdict === 'short'));
    assert.equal(short.status, 'beats_missed');
    const long = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan, { gapScale: 4 }) },
    });
    assert.ok(long.pauseBeats.some((p) => p.verdict === 'long'));
    assert.ok(long.scenes.some((s) => (s.driftSec ?? 0) > 1));
  });

  it('flat emphasis (no energy lift) reads flat, not landed', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan, { emphasisLiftDb: 0 }) },
    });
    assert.ok(v.emphasisBeats.every((e) => e.verdict === 'flat'));
    assert.equal(v.status, 'beats_missed');
  });

  it('burst segment overlap lands emphasis without word energy', () => {
    const plan = makePlan();
    const words = onPlanWordMarks(plan).map(({ rmsDb: _rms, ...w }) => w);
    const never = words.find((w) => w.word === 'never')!;
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: {
        engine: 'fixture-stt',
        words,
        acousticSegments: [
          { startSec: never.startSec, endSec: never.endSec, kind: 'emphasis_or_burst', rmsDb: -10 },
        ],
      },
    });
    const beat = v.emphasisBeats.find((e) => e.word === 'never')!;
    assert.equal(beat.verdict, 'landed');
    assert.ok(v.emphasisBeats.filter((e) => e.word !== 'never').every((e) => e.verdict === 'unknown'));
  });

  it('STT casing is not emphasis evidence', () => {
    const plan = makePlan();
    const words = onPlanWordMarks(plan).map(({ rmsDb: _rms, ...w }) => ({
      ...w,
      word: plan.lines.some((l) => l.emphasis.some((e) => e.word === w.word.toLowerCase()))
        ? w.word.toUpperCase()
        : w.word,
    }));
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', words },
    });
    assert.ok(v.emphasisBeats.every((e) => e.verdict === 'unknown'));
    assert.equal(v.status, 'partially_verified');
    assert.ok(!v.proxyCoverage.includes('emphasis_beats'));
  });

  it('rushed delivery reads fast cadence and negative drift', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan, { paceScale: 1.6 }) },
    });
    assert.ok(v.scenes.some((s) => s.cadenceVerdict === 'fast'));
    assert.ok((v.scenes[3].driftSec ?? 0) < -1);
  });

  it('text-only transcript: word match measured, every beat/drift unknown', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', text: plan.lines.map((l) => l.spokenLine).join(' ') },
    });
    assert.equal(v.marksLevel, 'none');
    assert.equal(v.wordMatch.wordErrorRate, 0);
    assert.ok(v.pauseBeats.every((p) => p.verdict === 'unknown' && p.observedSec === null));
    assert.ok(v.scenes.every((s) => s.driftSec === null && s.cadenceVerdict === 'unknown'));
    assert.equal(v.status, 'partially_verified');
    assert.deepEqual(v.proxyCoverage, ['word_match']);
    assert.match(v.disclosure, /max scene drift unknown/);
  });

  it('segment marks give segment-level pause/drift, emphasis still unknown', () => {
    const plan = makePlan();
    const expected = buildExpectedSceneTimings(plan);
    const transcript: EarsTranscript = {
      engine: 'fixture-stt',
      segments: plan.lines.map((l, i) => ({
        startSec: expected[i].plannedStartSec,
        endSec: expected[i].plannedEndSec,
        text: l.spokenLine,
        sttEngine: 'fixture-stt',
      })),
    };
    const v = verifyTtsRenderAgainstPlan({ artefact: makeArtefact(plan), plan, transcript });
    assert.equal(v.marksLevel, 'segment');
    assert.ok(v.pauseBeats.every((p) => p.verdict === 'landed'));
    assert.ok(v.pauseBeats.every((p) => /segment-level/.test(p.reason)));
    assert.ok(v.scenes.every((s) => s.driftSec !== null && Math.abs(s.driftSec) <= 0.05));
    assert.ok(v.emphasisBeats.every((e) => e.verdict === 'unknown'));
  });

  it('no transcript: ears_unavailable, proxy null, nothing invented', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: null,
      earsUnavailableReason: 'quota spent (fixture).',
    });
    assert.equal(v.status, 'ears_unavailable');
    assert.equal(v.proxyScore, null);
    assert.deepEqual(v.proxyCoverage, []);
    assert.equal(v.wordMatch.wordErrorRate, null);
    assert.match(v.disclosure, /proxy score null/);
  });
});

describe('batch16c disclosure preservation', () => {
  it('artefact disclosure preserved verbatim', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan),
      plan,
      transcript: { engine: 'fixture-stt', text: plan.directedText },
    });
    assert.equal(v.disclosurePreserved, true);
    assert.match(v.ttsDisclosure, /Fixture disclosure kept verbatim/);
  });

  it('missing disclosure flagged and canonical attached, never dropped', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan, { disclosure: undefined }),
      plan,
      transcript: null,
    });
    assert.equal(v.disclosurePreserved, false);
    assert.equal(v.ttsDisclosure, CANONICAL_TTS_DISCLOSURE);
    assert.ok(v.issues.some((i) => /no TTS disclosure/.test(i)));
    assert.match(v.disclosure, /synthetic TTS/);
  });

  it('non-synthetic disclosure kept plus canonical, gap flagged', () => {
    const plan = makePlan();
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan, { disclosure: 'Great voice, trust us.' }),
      plan,
      transcript: null,
    });
    assert.equal(v.disclosurePreserved, false);
    assert.match(v.ttsDisclosure, /Great voice, trust us\./);
    assert.match(v.ttsDisclosure, /synthetic TTS/);
  });
});

describe('batch16c quota-gated runner (mockable, dry)', () => {
  it('quota decision: reserve one under cap, deny at cap and after 429', () => {
    assert.equal(planEarsQuotaSpend({ spentToday: 0 }).allowed, true);
    assert.equal(planEarsQuotaSpend({ spentToday: 0 }).callsReserved, 1);
    assert.equal(planEarsQuotaSpend({ spentToday: 2 }).allowed, false);
    assert.equal(planEarsQuotaSpend({ spentToday: 0, blockedBy429: true }).allowed, false);
    assert.match(planEarsQuotaSpend({ spentToday: 2 }).disclosure, /never borrowed/);
  });

  it('quota denied: provider never called, beats unknown', async () => {
    const plan = makePlan();
    let calls = 0;
    const v = await runTtsEarsVerification({
      artefact: makeArtefact(plan),
      plan,
      quota: { spentToday: 2 },
      provider: async () => {
        calls++;
        return { engine: 'fixture-stt', text: plan.directedText };
      },
    });
    assert.equal(calls, 0);
    assert.equal(v.status, 'ears_unavailable');
    assert.equal(v.proxyScore, null);
    assert.match(v.quotaDisclosure ?? '', /cap reached/);
  });

  it('429: provider called exactly once, no retry, unknown reported', async () => {
    const plan = makePlan();
    let calls = 0;
    const v = await runTtsEarsVerification({
      artefact: makeArtefact(plan),
      plan,
      quota: { spentToday: 0 },
      provider: async () => {
        calls++;
        throw new Error('HTTP 429 RESOURCE_EXHAUSTED');
      },
    });
    assert.equal(calls, 1);
    assert.equal(v.status, 'ears_unavailable');
    assert.ok(v.issues.some((i) => /429/.test(i) && /no retry/.test(i)));
  });

  it('provider success: exactly one call, verification returned', async () => {
    const plan = makePlan();
    let calls = 0;
    const v = await runTtsEarsVerification({
      artefact: makeArtefact(plan),
      plan,
      quota: { spentToday: 1 },
      provider: async () => {
        calls++;
        return { engine: 'fixture-stt', words: onPlanWordMarks(plan) };
      },
    });
    assert.equal(calls, 1);
    assert.equal(v.status, 'verified_within_tolerance');
    assert.match(v.quotaDisclosure ?? '', /1 STT call reserved/);
  });
});

describe('batch16c integration with real voiceDirection plan', () => {
  it('beat-directed finance plan verifies against on-plan fixture marks', () => {
    const plan = buildVoiceDirection({
      lines: [
        'Your idle cash lost forty thousand rupees this year',
        'Savings accounts never beat inflation',
        'Index funds quietly beat idle cash',
        'Move it and finally earn real growth',
        'Follow for the next trap',
      ],
      niche: 'finance',
      topic: 'idle cash finance',
      beatDirection: true,
      format: 'rapid_list',
    });
    assert.match(plan.beatProfile ?? '', /finance/);
    const v = verifyTtsRenderAgainstPlan({
      artefact: makeArtefact(plan, { durationSec: undefined }),
      plan,
      transcript: { engine: 'fixture-stt', words: onPlanWordMarks(plan) },
    });
    assert.equal(v.nicheProfile, plan.beatProfile);
    assert.equal(v.wordMatch.wordErrorRate, 0);
    assert.ok(v.pauseBeats.every((p) => p.verdict === 'landed'));
    assert.ok(v.emphasisBeats.length > 0);
    assert.ok(v.emphasisBeats.every((e) => e.verdict === 'landed'));
  });
});
