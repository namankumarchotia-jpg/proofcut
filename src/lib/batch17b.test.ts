import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deriveVoiceLineDurations,
  lintBlocksApproval,
  lintRunCoherence,
  lintSceneCoherence,
  retimeScenesToVoice,
  type LintSceneInput,
} from './coherenceLint';
import { buildLintInputs } from './lintInputs';
import { createRecipe } from './reelRecipe';
import {
  alignedKaraokeWordTimings,
  diffScriptAgainstHeard,
  resolveMeasuredSttRelabel,
} from './ttsEarsHarness';
import { computeKaraokeWordTimings, computeWordTimings } from './desktopFeatures';
import { buildAssSubtitleForRun, captionBandWindows } from './assBuilder';
import { auditCaptionGate, selectCaptionGrammar } from './captionGrammar';
import type { ReelRun, ReelScene } from '../types/studio';

// Batch 17B — rendered TTS diffed vs script, L1 not self-fulfilling,
// measured_stt only with alignment, pause-aware caption timing,
// karaoke from alignment. Dry fixtures only; no live run, no quota.

const recipe = createRecipe('serious_explainer', 'auto', 'test');
const SCRIPT = [
  'Your idle cash lost forty thousand rupees',
  'Savings accounts never beat inflation',
  'Move it and finally earn real growth',
];
const seg = (text: string, startSec: number, endSec: number) => ({ text, startSec, endSec });

describe('batch17b script-vs-heard diff + measured_stt gate', () => {
  it('matched segment transcript earns measured timings from alignment', () => {
    const diff = diffScriptAgainstHeard({
      scriptLines: SCRIPT,
      transcript: {
        engine: 'fixture-stt',
        segments: [seg(SCRIPT[0], 0, 2.4), seg(SCRIPT[1], 2.85, 5.0), seg(SCRIPT[2], 5.6, 8.0)],
      },
    });
    assert.equal(diff.status, 'matched');
    assert.equal(diff.wordErrorRate, 0);
    assert.equal(diff.measuredSource, 'measured_stt');
    assert.deepEqual(
      diff.measuredTimings?.map((t) => [t.startSec, t.endSec, t.estimated]),
      [
        [0, 2.4, false],
        [2.85, 5.0, false],
        [5.6, 8.0, false],
      ]
    );
  });

  it('same-count transcript saying different words is a mismatch, never measured', () => {
    // The old relabel rule (count equality) passed exactly this artefact.
    const diff = diffScriptAgainstHeard({
      scriptLines: SCRIPT,
      transcript: {
        engine: 'fixture-stt',
        segments: [
          seg('Cooking rice needs water and patience', 0, 2.4),
          seg('Trains arrive late during heavy rain', 2.7, 5.0),
          seg('Paint the wall blue before winter', 5.3, 8.0),
        ],
      },
    });
    assert.equal(diff.status, 'script_mismatch');
    assert.equal(diff.measuredTimings, null);
    assert.equal(diff.measuredSource, null);
    assert.ok(diff.timingReason.includes('No measured_stt relabel'));
  });

  it('one segment spanning two script lines stays timing-unknown (no retiming invented)', () => {
    const diff = diffScriptAgainstHeard({
      scriptLines: SCRIPT,
      transcript: {
        engine: 'fixture-stt',
        segments: [seg(`${SCRIPT[0]} ${SCRIPT[1]}`, 0, 5.0), seg(SCRIPT[2], 5.6, 8.0)],
      },
    });
    assert.equal(diff.status, 'matched');
    assert.equal(diff.measuredTimings, null);
    assert.ok(diff.timingReason.includes('share one heard segment'));
  });

  it('text-only transcript can match words but never earns measured timing', () => {
    const diff = diffScriptAgainstHeard({
      scriptLines: SCRIPT,
      transcript: { engine: 'fixture-stt', text: SCRIPT.join(' ') },
    });
    assert.equal(diff.status, 'matched');
    assert.equal(diff.measuredTimings, null);
    assert.ok(diff.timingReason.includes('no time marks'));
  });

  it('no transcript = unknown, and relabel gate downgrades unbacked measured_stt', () => {
    const relabel = resolveMeasuredSttRelabel({
      scriptLines: SCRIPT,
      transcript: null,
      currentSource: 'measured_stt',
    });
    assert.equal(relabel.diff.status, 'unknown');
    assert.equal(relabel.voiceTimingSource, 'none');
    assert.equal(relabel.measuredTimings, null);

    const kept = resolveMeasuredSttRelabel({
      scriptLines: SCRIPT,
      transcript: null,
      currentSource: 'estimated_from_measured_total',
    });
    assert.equal(kept.voiceTimingSource, 'estimated_from_measured_total');

    const earned = resolveMeasuredSttRelabel({
      scriptLines: SCRIPT,
      transcript: {
        engine: 'fixture-stt',
        segments: [seg(SCRIPT[0], 0, 2.4), seg(SCRIPT[1], 2.85, 5.0), seg(SCRIPT[2], 5.6, 8.0)],
      },
      currentSource: 'estimated_from_measured_total',
    });
    assert.equal(earned.voiceTimingSource, 'measured_stt');
    assert.equal(earned.measuredTimings?.length, 3);
  });

  it('numeral formatting difference is not a script mismatch', () => {
    const diff = diffScriptAgainstHeard({
      scriptLines: ['You lost forty thousand rupees'],
      transcript: { engine: 'fixture-stt', segments: [seg('You lost 40,000 rupees', 0, 2)] },
    });
    assert.equal(diff.status, 'matched');
    assert.ok(diff.measuredTimings);
  });
});

function lintInput(overrides: Partial<LintSceneInput> = {}): LintSceneInput {
  return {
    sceneNumber: 1,
    sceneStartSec: 0,
    sceneEndSec: 2.61,
    voiceLineStartSec: 0.1,
    voiceLineEndSec: 2.4,
    voiceTimingSource: 'measured_stt',
    voiceScriptMatch: 'matched',
    concreteNouns: ['phone'],
    assetTags: ['phone'],
    captionStyle: recipe.caption.style,
    musicBpm: null,
    assetVerified: true,
    isTextCard: false,
    recipe,
    ...overrides,
  };
}
const l1 = (input: LintSceneInput) =>
  lintSceneCoherence(input).results.find((r) => r.rule === 'L1');

describe('batch17b coherence L1 not self-fulfilling', () => {
  it('estimated timing that fits by construction is unverified, not passed', () => {
    const r = l1(lintInput({ voiceTimingSource: 'estimated_from_measured_total', voiceScriptMatch: undefined }));
    assert.equal(r?.passed, false);
    assert.equal(r?.status, 'unverified');
    assert.ok(r?.reason.includes('pass by construction'));
    const report = lintRunCoherence([
      lintInput({ voiceTimingSource: 'estimated_from_measured_total', voiceScriptMatch: undefined }),
    ]);
    assert.equal(report.allPassed, false);
    assert.equal(lintBlocksApproval(report), true);
    assert.ok(report.unverifiedRules?.some((r) => r.rule === 'L1'));
  });

  it('measured_stt label without alignment evidence is unverified', () => {
    const r = l1(lintInput({ voiceScriptMatch: undefined }));
    assert.equal(r?.passed, false);
    assert.equal(r?.status, 'unverified');
    assert.ok(r?.reason.includes('not evidence'));
  });

  it('mismatched artefact fails L1 even when its window fits the scene', () => {
    const r = l1(lintInput({ voiceScriptMatch: 'mismatch', voiceScriptMatchDetail: 'WER 0.9' }));
    assert.equal(r?.passed, false);
    assert.equal(r?.status, 'fail');
    assert.ok(r?.reason.includes('does not say this script line'));
  });

  it('script-aligned measured timing inside the window passes; straddling fails', () => {
    assert.equal(l1(lintInput())?.passed, true);
    assert.equal(l1(lintInput())?.status, 'pass');
    const straddle = l1(lintInput({ voiceLineEndSec: 3.4 }));
    assert.equal(straddle?.passed, false);
    assert.equal(straddle?.status, 'fail');
  });

  it('segment-aligned take still passes on its real slot window', () => {
    const r = l1(lintInput({ voiceTimingSource: 'segment_aligned_take', voiceScriptMatch: undefined }));
    assert.equal(r?.passed, true);
  });

  it('buildLintInputs: same-count mismatched transcript fails L1 and strips the label', () => {
    const scenes = SCRIPT.map(
      (voiceoverLine, i): ReelScene =>
        ({
          sceneNumber: i + 1,
          durationSec: [2.85, 2.75, 2.4][i],
          visualSourceType: 'licensed_stock',
          visualDescription: '',
          onScreenCaption: 'cash',
          voiceoverLine,
          soundCue: '',
          safeZoneNote: '',
          captionAnimation: recipe.caption.style,
          concreteNouns: ['cash'],
          voiceLineStartSec: [0, 2.85, 5.6][i],
          voiceLineEndSec: [2.4, 5.0, 8.0][i],
        }) as ReelScene
    );
    const eyes = (texts: string[]) =>
      ({
        transcriptLines: texts.map((text, i) =>
          seg(text, [0, 2.85, 5.6][i], [2.4, 5.0, 8.0][i])
        ),
        frames: [],
        sttEngineUsed: 'fixture-stt',
      }) as never;

    const mismatched = buildLintInputs({
      scenes,
      materials: [],
      recipe,
      eyesAndEars: eyes(['Cooking rice needs water', 'Trains arrive late today', 'Paint the wall blue']),
      voiceTimingSource: 'measured_stt',
      hasVoiceTrack: true,
      isAssetVerified: () => true,
    });
    assert.ok(mismatched.every((s) => s.voiceTimingSource === 'none'));
    assert.ok(mismatched.every((s) => s.voiceScriptMatch === 'mismatch'));
    assert.ok(mismatched.every((s) => l1(s)?.passed === false && l1(s)?.status === 'fail'));

    const matched = buildLintInputs({
      scenes,
      materials: [],
      recipe,
      eyesAndEars: eyes(SCRIPT),
      voiceTimingSource: 'estimated_from_measured_total',
      hasVoiceTrack: true,
      isAssetVerified: () => true,
    });
    assert.ok(matched.every((s) => s.voiceTimingSource === 'measured_stt'));
    assert.ok(matched.every((s) => l1(s)?.passed === true));

    // No transcript at all: estimated stays estimated, L1 unverified.
    const unheard = buildLintInputs({
      scenes,
      materials: [],
      recipe,
      voiceTimingSource: 'estimated_from_measured_total',
      hasVoiceTrack: true,
      isAssetVerified: () => true,
    });
    assert.ok(unheard.every((s) => s.voiceTimingSource === 'estimated_from_measured_total'));
    assert.ok(unheard.every((s) => l1(s)?.status === 'unverified'));
  });
});

describe('batch17b pause-aware word-share timing', () => {
  const lines = SCRIPT.map((text) => ({ text }));

  it('directed pauses shift later cues and shrink the speech pool', () => {
    const plain = deriveVoiceLineDurations(lines, 9)!;
    const directed = deriveVoiceLineDurations(
      [
        { text: SCRIPT[0], pauseAfterSec: 0.9 },
        { text: SCRIPT[1], pauseBeforeSec: 0.18, pauseAfterSec: 0.18 },
        { text: SCRIPT[2], pauseBeforeSec: 0.6 },
      ],
      9
    )!;
    assert.equal(directed.pauseSource, 'directed');
    assert.equal(directed.pausesAppliedSec, 1.5);
    // Line 2 starts after the 0.9s hook beat, later than the 0.3s default.
    assert.ok(directed.timings[1].startSec > plain.timings[1].startSec);
    assert.equal(directed.timings[1].pauseBeforeSec, 0.9);
    assert.equal(directed.timings[2].pauseBeforeSec, 0.6);
    // Still tiles the measured total.
    assert.ok(Math.abs(directed.timings[2].endSec - 9) < 0.05);
    // Retimed scene 1 now contains the directed pause, so the caption
    // cue for line 2 lands in scene 2 instead of drifting into scene 1.
    const scenes = SCRIPT.map((voiceoverLine) => ({ durationSec: 3, voiceoverLine }));
    const retimed = retimeScenesToVoice(scenes, directed.timings, []).scenes;
    assert.ok(Math.abs(retimed[0].durationSec - directed.timings[1].startSec) < 0.02);
  });

  it('short directed list gaps pull cues earlier than the default pause', () => {
    const plain = deriveVoiceLineDurations(lines, 9)!;
    const rapid = deriveVoiceLineDurations(
      lines.map((l, i) => ({ ...l, pauseBeforeSec: i === 0 ? 0 : 0.15, pauseAfterSec: 0.15 })),
      9
    )!;
    assert.ok(rapid.timings[1].startSec < plain.timings[1].startSec);
    assert.ok(Math.abs(rapid.timings[2].endSec - 9) < 0.05);
  });

  it('slower directed pace earns a larger speech share', () => {
    // Batch 102: filler words changed — 'one two three four
    // five' is a spelled-phone-shaped sequence and coherenceLint
    // now withholds it like every other owner screen; the pace
    // assertion itself is unchanged.
    const out = deriveVoiceLineDurations(
      [
        { text: 'rent keeps rising every month', paceWpm: 200 },
        { text: 'rent keeps rising every month', paceWpm: 100 },
      ],
      6
    )!;
    const d0 = out.timings[0].endSec - out.timings[0].startSec;
    const d1 = out.timings[1].endSec - out.timings[1].startSec;
    assert.ok(d1 > d0 * 1.8, `${d1} vs ${d0}`);
  });

  it('pauses eating the whole artefact return null, not invented timing', () => {
    assert.equal(
      deriveVoiceLineDurations(
        [
          { text: SCRIPT[0], pauseAfterSec: 2 },
          { text: SCRIPT[1], pauseBeforeSec: 2 },
        ],
        1.5
      ),
      null
    );
  });
});

describe('batch17b karaoke from alignment', () => {
  it('word marks set cue windows exactly, directed pause is a real gap', () => {
    const words = [
      { word: 'Move', startSec: 5.6, endSec: 5.85 },
      { word: 'it', startSec: 5.87, endSec: 5.98 },
      { word: 'and', startSec: 6.0, endSec: 6.15 },
      // 0.6s directed beat before the payoff word:
      { word: 'finally', startSec: 6.75, endSec: 7.1 },
      { word: 'earn', startSec: 7.12, endSec: 7.35 },
    ];
    const aligned = alignedKaraokeWordTimings({
      text: 'Move it and finally earn',
      transcript: { engine: 'fixture-stt', words },
    });
    assert.equal(aligned.source, 'word_alignment');
    assert.deepEqual(
      aligned.timings?.map((t) => t.startSec),
      [5.6, 5.87, 6.0, 6.75, 7.12]
    );
    // Even/weighted spread over the same window would start 'finally'
    // far earlier — that was the drift.
    const spread = computeWordTimings('Move it and finally earn', 1.75, 5.6);
    assert.ok(spread[3].startSec < 6.75 - 0.3);
  });

  it('segment marks anchor cues to the heard speech window, not the scene cut', () => {
    const out = computeKaraokeWordTimings({
      text: SCRIPT[2],
      windowStartSec: 5.0, // scene cut; speech actually starts at 5.6 after the pause
      windowDurationSec: 3.0,
      transcript: { engine: 'fixture-stt', segments: [seg(SCRIPT[2], 5.6, 8.0)] },
    });
    assert.equal(out.source, 'segment_window');
    assert.equal(out.timings[0].startSec, 5.6);
    assert.equal(out.timings[out.timings.length - 1].endSec, 8.0);
  });

  it('unmatched caption text is refused alignment and labelled estimated', () => {
    const aligned = alignedKaraokeWordTimings({
      text: 'notebook pen desk',
      transcript: { engine: 'fixture-stt', segments: [seg(SCRIPT[0], 0, 2.4)] },
    });
    assert.equal(aligned.timings, null);
    assert.equal(aligned.source, 'unknown');
    const out = computeKaraokeWordTimings({
      text: 'notebook pen desk',
      windowStartSec: 0,
      windowDurationSec: 2.61,
      transcript: { engine: 'fixture-stt', segments: [seg(SCRIPT[0], 0, 2.4)] },
    });
    assert.equal(out.source, 'estimated_spread');
    assert.ok(out.reason.includes('Estimated spread fallback'));
  });

  it('object-label caption gate still blocks (captions from speech only)', () => {
    const grammar = selectCaptionGrammar({ niche: 'finance', format: 'explainer' });
    const gate = auditCaptionGate({
      caption: 'notebook · pen',
      voiceoverLine: SCRIPT[0],
      grammar,
      durationSec: 2.61,
      concreteNouns: ['notebook', 'pen'],
      visualDescription: 'a notebook and pen on a desk',
    });
    assert.equal(gate.passed, false);
    assert.ok(gate.blocking.length > 0, JSON.stringify(gate));
  });
});

describe('batch17b ASS caption anchoring', () => {
  function runWithTranscript(): ReelRun {
    const scenes = SCRIPT.map(
      (voiceoverLine, i): ReelScene =>
        ({
          sceneNumber: i + 1,
          durationSec: [2.85, 2.75, 2.4][i],
          visualSourceType: 'licensed_stock',
          visualDescription: '',
          onScreenCaption: ['idle cash', 'never beat inflation', 'finally earn'][i],
          voiceoverLine,
          soundCue: '',
          safeZoneNote: '',
          captionAnimation: 'word_stagger',
          concreteNouns: ['cash'],
        }) as ReelScene
    );
    return {
      title: 'fixture',
      scenes,
      karaokeStyle: 'quiet_11pm',
      eyesAndEars: {
        sttEngineUsed: 'fixture-stt',
        transcriptLines: SCRIPT.map((text, i) =>
          seg(text, [0, 2.85, 5.6][i], [2.4, 5.0, 8.0][i])
        ),
        frames: [],
      },
    } as unknown as ReelRun;
  }

  it('caption band starts at measured speech start after the directed pause', () => {
    const windows = captionBandWindows({ run: runWithTranscript() });
    // Scene 2 cut is 2.85 but speech starts 2.85; scene 3 cut is 5.6,
    // speech 5.6 — use scene 2's pause: speech ends 5.0, next starts
    // 5.6. Band for scene 2 must end at 5.0, not run to the 5.6 cut.
    assert.equal(windows.length, 3);
    assert.equal(windows[1].startSec, 2.85);
    assert.equal(windows[1].endSec, 5.0);
    assert.equal(windows[2].startSec, 5.6);
  });

  it('ASS events use the anchored window; mismatched transcript does not anchor', () => {
    const ass = buildAssSubtitleForRun({ run: runWithTranscript() });
    assert.ok(ass.includes('0:00:05.00'), ass.split('\n').filter((l) => l.startsWith('Dialogue')).join('\n'));

    const bad = runWithTranscript();
    (bad.eyesAndEars as never as { transcriptLines: unknown[] }).transcriptLines = [
      seg('Cooking rice needs water', 0, 2.4),
      seg('Trains arrive late today', 2.85, 5.0),
      seg('Paint the wall blue', 5.6, 8.0),
    ];
    const windows = captionBandWindows({ run: bad });
    // No alignment = no anchoring claim; scene window estimate remains.
    assert.equal(windows[1].endSec, 5.6);
  });

  it('ASS karaoke spans include the directed-pause gap between aligned words', () => {
    const run = runWithTranscript();
    run.scenes = [run.scenes[2]];
    run.scenes[0].durationSec = 2.4;
    run.scenes[0].onScreenCaption = 'Move finally earn';
    (run.eyesAndEars as never as { transcriptLines: unknown[] }).transcriptLines = [
      seg(SCRIPT[2], 0, 2.0), // window obeys the 20 CPS render ceiling
    ];
    const ass = buildAssSubtitleForRun({
      run,
      wordMarks: [
        { word: 'Move', startSec: 0, endSec: 0.25 },
        { word: 'finally', startSec: 0.85, endSec: 1.2 },
        { word: 'earn', startSec: 1.22, endSec: 1.45 },
      ],
    });
    // Move's karaoke span runs to finally's start: 85cs incl. the gap,
    // not 25cs of word duration with the pause collapsed.
    assert.ok(ass.includes('{\\kf85}Move'), ass.split('\n').filter((l) => l.includes('Move')).join('\n'));
    assert.ok(ass.includes('{\\kf37}finally'));
  });
});
