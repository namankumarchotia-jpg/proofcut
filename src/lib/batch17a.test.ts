import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRapidListRecord,
  detectStanceVerdict,
  detectVerdictLine,
  lintRapidListStance,
  rapidListVariantConfig,
  type RapidListPoint,
} from './rapidListFormat';
import { deriveApprovalStatus } from './critiqueRules';
import { buildVoiceDirection } from './voiceDirection';
import {
  fingerprintVoiceDirectionPlan,
  verifyTtsFromTranscriptLines,
} from './ttsEarsHarness';
import {
  buildUploadReelDraft,
  evaluateUploadCopy,
  recomputeUploadReelLint,
} from './uploadReel';
import { buildLintInputs } from './lintInputs';
import { createRecipe } from './reelRecipe';
import type { ReelScene } from '../types/studio';

// Batch 17 lane A — pipeline wiring, zero extra quota. Dry/deterministic:
// no provider call, no live score claimed (n=1). Judge/gates never
// weakened: stuffed stance blocks approval, fingerprint mismatch
// refuses harness verdicts, transcript provenance is required.

const tightConfig = rapidListVariantConfig('verdict_5', { verdictBudgetMode: 'tight_words' });

function points(lines: string[]): RapidListPoint[] {
  return lines.map((spokenLine, i) => ({
    index: i + 1,
    kind: i === lines.length - 1 ? ('cta' as const) : ('point' as const),
    spokenLine,
    label: spokenLine,
    visualQuery: 'cash clock',
  }));
}

describe('batch17a stance gate adoption (rapidListFormat)', () => {
  it('adversarial: keyword-stuffed lines the base detector passes now BLOCK approval', () => {
    const stuffed = [
      'savings trap wrong costly waste drain',
      'bank trap overrated waste pointless lazy',
      'cash wrong backwards broken useless scam',
      'money trap costly drain waste rigged',
      'follow trap wrong costly waste drain',
    ];
    // Base detector passes the pile (the batch-16 known gap)...
    assert.ok(stuffed.every((l) => detectVerdictLine(l).verdict), 'base passes stuffed');
    assert.ok(stuffed.every((l) => detectStanceVerdict(l).keywordStuffed));
    // ...but the gate lint vetoes every point.
    const stance = lintRapidListStance({ variant: 'verdict_5', points: points(stuffed), verdictBudgetMode: 'tight_words' });
    assert.equal(stance.verdictPoints, 0);
    assert.equal(stance.passed, false);
    assert.equal(stance.vetoedPoints, 5);
    assert.ok(stance.issues.some((i) => i.kind === 'stance_ratio' && i.severity === 'fail'));
    assert.ok(stance.issues.some((i) => i.kind === 'stance_detector_divergence'));
    assert.match(stance.detectorDivergence, /vetoed as hedged\/keyword-stuffed/);
    assert.ok(stance.repairDirectives.some((d) => /keyword-stuffed/.test(d)));

    const record = buildRapidListRecord({
      config: tightConfig,
      titleHook: '5 reasons savings lose',
      handle: '@creator',
      points: points(stuffed),
      cardLaneNote: 'fixture',
      midPointInterrupts: [true, true, true, true, true],
    });
    assert.equal(record.lint.passed, false, 'format lint blocks');
    assert.equal(
      deriveApprovalStatus({
        critiqueVerdict: 'PASS',
        coherencePassed: true,
        pacingPassed: true,
        rapidLintPassed: record.lint.passed,
      }),
      'blocked_failed_format',
      'approval blocked on stuffed stance',
    );
  });

  it('novel verdicts count at the gate; base divergence disclosed', () => {
    const novel = [
      'idle cash quietly shrinks every year',
      'your savings are melting in silence',
      'banks love your forgotten balance',
      'that account is a queue with scenery',
      'follow or keep losing money daily',
    ];
    const stance = lintRapidListStance({ variant: 'verdict_5', points: points(novel), verdictBudgetMode: 'tight_words' });
    assert.equal(stance.verdictPoints, 5, JSON.stringify(stance.perPoint));
    assert.equal(stance.passed, true);
    assert.ok(stance.novelVerdictPoints >= 2, `novel-only ${stance.novelVerdictPoints}`);
    assert.ok(stance.baseVerdictPoints < 5, `base ${stance.baseVerdictPoints}`);
    assert.match(stance.detectorDivergence, /count only under extended vocabulary/);
  });

  it('hedged lines vetoed at the gate even with judgement words', () => {
    const hedged = [
      'maybe this account is a trap',
      'perhaps idle cash might be wrong',
      'could savings possibly be a waste',
      'somewhat costly and probably broken',
      'follow maybe this trap is wrong',
    ];
    const stance = lintRapidListStance({ variant: 'verdict_5', points: points(hedged), verdictBudgetMode: 'tight_words' });
    assert.equal(stance.verdictPoints, 0);
    assert.equal(stance.passed, false);
    assert.ok(stance.perPoint.every((p) => p.hedged));
  });
});

describe('batch17a TTS ears harness pipeline wiring (zero extra quota)', () => {
  const plan = buildVoiceDirection({
    lines: [
      'Stop calling idle cash safe',
      'Inflation eats your savings daily',
      'Banks profit while you wait quietly',
      'Your balance is a trap not safety',
      'Follow or keep losing money',
    ],
    niche: 'finance',
    topic: 'idle savings',
    beatDirection: true,
    format: 'rapid_list',
  });
  const transcriptLines = plan.lines.map((l, i) => ({
    startSec: i * 2.2,
    endSec: i * 2.2 + 1.9,
    text: l.spokenLine,
    sttEngine: 'gemini/gemini-3.5-flash',
  }));

  it('verifies from existing transcriptLines, segment marks, zero-quota disclosure', () => {
    const res = verifyTtsFromTranscriptLines({
      artefact: {
        artefactId: 'run-fixture',
        voicePath: 'gemini_tts',
        voiceName: 'Charon',
        durationSec: 11,
        tempoFactor: 1,
        disclosure: 'prebuilt synthetic voice (Charon, never cloned)',
      },
      plan,
      transcriptLines,
      sttEngine: 'gemini/gemini-3.5-flash',
    });
    assert.equal(res.pairing, 'asserted_no_fingerprint', 'no post-hoc fingerprint faked');
    assert.equal(res.marksLevel, 'segment');
    assert.equal(res.wordMatch.wordErrorRate, 0);
    assert.match(res.quotaDisclosure ?? '', /zero extra STT calls/);
    assert.match(res.disclosure, /NOT a judge score/);
    assert.ok(res.proxyScore !== null && res.proxyScore > 0);
  });

  it('adversarial: fingerprint mismatch refuses verdicts in the pipeline path', () => {
    const res = verifyTtsFromTranscriptLines({
      artefact: {
        artefactId: 'run-fixture',
        voicePath: 'gemini_tts',
        durationSec: 11,
        tempoFactor: 1,
        // Stamped for a DIFFERENT plan at render time.
        planFingerprint: 'vdp-deadbeef',
        disclosure: 'prebuilt synthetic voice (never cloned)',
      },
      plan,
      transcriptLines,
      sttEngine: 'gemini/gemini-3.5-flash',
    });
    assert.notEqual('vdp-deadbeef', fingerprintVoiceDirectionPlan(plan));
    assert.equal(res.status, 'unpaired');
    assert.equal(res.pairing, 'fingerprint_mismatch');
    assert.equal(res.proxyScore, null);
    assert.ok(res.pauseBeats.every((b) => b.verdict === 'unknown'));
    assert.ok(res.scenes.every((s) => s.driftSec === null));
  });

  it('no transcript (quota denied upstream) = ears unavailable, score null, never invented', () => {
    const res = verifyTtsFromTranscriptLines({
      artefact: { artefactId: 'run-fixture', voicePath: 'gemini_tts', tempoFactor: 1, disclosure: 'synthetic TTS voice' },
      plan,
      transcriptLines: [],
      sttEngine: 'Unavailable (quota budget denied)',
      earsUnavailableReason: 'STT ears quota lane denied the call before any provider request.',
      quotaDisclosure: 'STT ears skipped for quota budget: lane 2/2 used today.',
    });
    assert.equal(res.status, 'ears_unavailable');
    assert.equal(res.proxyScore, null);
    assert.match(res.quotaDisclosure ?? '', /zero extra STT calls/);
    assert.match(res.quotaDisclosure ?? '', /skipped for quota/);
  });
});

describe('batch17a relint transcript provenance', () => {
  it('draft carries transcriptTexts + provenance; relint with them passes subtitle scenes', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4',
      isImage: false,
      durationSec: 24,
      title: 'Idle cash',
      topic: 'idle cash',
      transcript: [
        'I kept forty thousand rupees idle for a year',
        'Inflation quietly ate the balance every month',
        'Moving it took ten minutes in the end',
        'The account finally earns real growth now',
      ],
    });
    assert.equal(draft.transcriptProvenance, 'supplied_transcript');
    assert.ok(draft.transcriptTexts.some(Boolean));
    const relint = recomputeUploadReelLint({
      hook: draft.hook,
      scenes: draft.scenes,
      postCaption: draft.postCaption,
      checks: draft.checks,
      transcriptTexts: draft.transcriptTexts,
      transcriptProvenance: draft.transcriptProvenance,
    });
    assert.equal(relint.lintPassed, draft.lintPassed, JSON.stringify(relint.blockingIssues));
  });

  it('adversarial: transcriptTexts without provenance never unblocks the authored guard', () => {
    const speech = 'I kept forty thousand rupees idle for a year';
    const scenes = [{
      sceneNumber: 1, startSec: 0, endSec: 4, durationSec: 4,
      onScreenCaption: speech, voiceoverLine: speech, visualNote: 'fixture',
    }];
    const postCaption = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, title: 'Idle cash', topic: 'idle cash',
    }).postCaption;
    const noProvenance = evaluateUploadCopy({
      hook: 'Idle cash loses', scenes, postCaption, transcriptTexts: [speech],
    });
    assert.equal(noProvenance.lintPassed, false, 'unprovenanced texts ignored, guard in full');
    const wrongProvenance = evaluateUploadCopy({
      hook: 'Idle cash loses', scenes, postCaption,
      transcriptTexts: [speech], transcriptProvenance: 'none',
    });
    assert.equal(wrongProvenance.lintPassed, false);
    const provenanced = evaluateUploadCopy({
      hook: 'Idle cash loses', scenes, postCaption,
      transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
    });
    assert.ok(
      !provenanced.blockingIssues.some((b) => /copies the voiceover/.test(b)),
      `subtitle distinction applies only with provenance: ${JSON.stringify(provenanced.blockingIssues)}`,
    );
  });

  it('no transcript draft records provenance none', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, title: 'Idle cash', topic: 'idle cash',
    });
    assert.equal(draft.transcriptProvenance, 'none');
    assert.ok(draft.transcriptTexts.every((t) => t === ''));
  });

  it('relint provenance: stale voice does not reuse old STT timing as measured', () => {
    const recipe = createRecipe('serious_explainer', 'auto', 'test');
    const scene = (n: number, extra: Partial<ReelScene> = {}): ReelScene => ({
      sceneNumber: n, durationSec: 3, visualSourceType: 'text_card', visualDescription: '',
      onScreenCaption: 'x', voiceoverLine: 'x', soundCue: '', safeZoneNote: '',
      captionAnimation: recipe.caption.style, voiceLineStartSec: 0, voiceLineEndSec: 2.5, ...extra,
    });
    const eyesAndEars = {
      transcriptLines: [
        { startSec: 0, endSec: 2.5, text: 'old line one', sttEngine: 'gemini/fixture' },
        { startSec: 3, endSec: 5.5, text: 'old line two', sttEngine: 'gemini/fixture' },
      ],
      frames: [],
    } as never;
    const fresh = buildLintInputs({
      scenes: [
        scene(1, { voiceoverLine: 'old line one' }),
        scene(2, { voiceoverLine: 'old line two' }),
      ], materials: [], recipe, eyesAndEars,
      voiceTimingSource: 'estimated_from_measured_total', hasVoiceTrack: true, isAssetVerified: () => true,
    });
    assert.equal(fresh[0].voiceTimingSource, 'measured_stt');
    const stale = buildLintInputs({
      scenes: [
        scene(1, { voiceoverLine: 'old line one' }),
        scene(2, { voiceStale: true, voiceoverLine: 'completely different edited words here' }),
      ], materials: [], recipe, eyesAndEars,
      voiceTimingSource: 'estimated_from_measured_total', hasVoiceTrack: true, isAssetVerified: () => true,
    });
    assert.notEqual(stale[0].voiceTimingSource, 'measured_stt', 'stale transcript not labelled measured');
    assert.equal(stale[0].voiceTimingSource, 'estimated_from_measured_total');
  });
});
