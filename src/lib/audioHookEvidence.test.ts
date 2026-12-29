import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditAudioHookEvidence,
  auditAudioHookForRun,
  describeAudioHookEvidence,
  measureAudioHookEvidence,
  sanitizeAudioHookEvidence,
  type AudioHookEvidence,
} from './audioHookEvidence';
import { encodeWavPcm16 } from './audioProcessing';
import { approvalAudits, approvalAuditsForRun } from './batch25Wiring';
import { canApproveReel, deriveApprovalStatus } from './critiqueRules';
import type { ReelScene } from '../types/studio';

// Batch 26A — persisted audio-hook evidence + approval blocking.
// Dry fixtures only: no provider calls, no quota, nothing published.
// Measured fail blocks agency / warns personal; unmeasured warns
// disclosed; old runs without evidence degrade, never pass.

const HOOK = '40,000 in savings account';
const DETAIL =
  'I kept 40,000 rupees idle in my savings account for eight months while my rent rose.';

function goodScenes() {
  return [
    { voiceoverLine: 'Forty thousand rupees sat idle in my savings account.', onScreenCaption: '40,000 in savings account', visualDescription: 'Close-up pushes in on savings account passbook, hands holding it open, balance visible', durationSec: 2 },
    { voiceoverLine: 'I kept it there for eight months. Safe, I thought.', onScreenCaption: 'kept there eight months', visualDescription: 'Passbook on desk, hands closing it, calendar pages turning', durationSec: 2 },
    { voiceoverLine: 'But rent rose every quarter. The balance never moved.', onScreenCaption: 'rent rose, balance never moved', visualDescription: 'Rent receipt beside passbook, hands counting cash, balance dropping in frame', durationSec: 2 },
    { voiceoverLine: 'So why did safe money shrink? Prices did the cutting.', onScreenCaption: 'why did safe money shrink', visualDescription: 'Price tags rising on shelf, cash stack shrinking', durationSec: 2 },
    { voiceoverLine: 'That means idle cash had to move. I moved it where it earns.', onScreenCaption: 'idle cash had to move', visualDescription: 'Hands typing on banking app screen, cursor moving, transfer confirmed', durationSec: 2 },
    { voiceoverLine: 'Now the forty thousand works. It stopped waiting.', onScreenCaption: '40,000 works, stopped waiting', visualDescription: 'Proof card from buyer note, 40,000 figure readable, balance rising', durationSec: 2, proofCard: { sourceText: DETAIL } },
    { voiceoverLine: 'Check your idle balance tonight.', onScreenCaption: 'check your idle balance', visualDescription: 'Honest text card', durationSec: 2, visualIntent: 'textCard' },
  ];
}

const passingRun = (audioHookEvidence?: AudioHookEvidence, audioWavBase64?: string) => ({
  decision: 'made' as const,
  approvalStatus: 'pending_creator_approval' as const,
  critique: {
    verdict: 'PASS' as const, overallScore: 8, hook2SecScore: 8,
    soundOffReadabilityScore: 8, voiceAuthenticityScore: 7,
    originalityVsSlopScore: 7, audioMatchScore: 8, nightComfortScore: 8,
    strangerSummary: 'Strong', pictureReview: 'Strong', soundReview: 'Strong',
    failedReasons: [], suggestedFix: 'None.', reviewerModel: 'test', singleProviderNotice: 'test',
  },
  coherenceLint: { allPassed: true, failedRules: [], checkedAt: new Date().toISOString(), scenes: [{ sceneNumber: 1, passed: true, results: (['L1','L2','L3','L4','L5','L6','T1','C1'] as const).map((rule) => ({ rule, passed: true, status: 'pass' as const, reason: 'checked' })) }] } as never,
  hookScore: { score: 8, hookAppearsInFirst3Sec: true } as never,
  selectedThumbnailId: 'first_frame' as never,
  hook: HOOK,
  buyerDetail: DETAIL,
  audioVoicePath: 'gemini_tts' as const,
  audioVoiceName: 'Test TTS',
  aiDisclosure: { usesAiVoice: true, voiceCloned: false as const, disclosureText: 'AI voice (synthetic, not cloned).' },
  scenes: goodScenes() as unknown as ReelScene[],
  ...(audioHookEvidence ? { audioHookEvidence } : {}),
  ...(audioWavBase64 ? { audioWavBase64 } : {}),
});

/** PCM16 WAV base64: `silenceSec` of zeros, then a steady tone. */
function wavBase64(silenceSec: number, toneSec: number, amp = 0.5, sampleRate = 24000): string {
  const total = Math.round((silenceSec + toneSec) * sampleRate);
  const samples = new Int16Array(total);
  const start = Math.round(silenceSec * sampleRate);
  for (let i = start; i < total; i++) {
    samples[i] = Math.round(Math.sin((i / sampleRate) * 2 * Math.PI * 440) * amp * 32767);
  }
  return Buffer.from(encodeWavPcm16(samples, sampleRate)).toString('base64');
}

const MEASURED_AT = '2026-12-14T10:00:00.000Z';

const passEvidence = (): AudioHookEvidence =>
  measureAudioHookEvidence({
    onsetTimesSec: [0.02],
    firstWordStartSec: 0.1,
    hasBgm: true,
    bgmLevelDbfs: -30,
    voiceLevelDbfs: -16,
    hookPeakDbfs: -6,
    hookRmsDbfs: -14,
    coverageSec: 12,
    loudness: { integratedLufs: -14.2, truePeakDb: -1.1 },
    measuredAt: MEASURED_AT,
  });

const failEvidence = (): AudioHookEvidence =>
  measureAudioHookEvidence({
    onsetTimesSec: [0.6],
    firstWordStartSec: 0.6,
    hasBgm: false,
    voiceLevelDbfs: -16,
    hookPeakDbfs: -40,
    hookRmsDbfs: -50,
    coverageSec: 12,
    measuredAt: MEASURED_AT,
  });

describe('batch26a audio evidence measurement + persistence', () => {
  it('measures onset/peak/voice level from the voice WAV; first word from word marks', () => {
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(0.05, 1.5),
      eyesAndEars: { wordMarks: [{ startSec: 0.08 }], transcriptLines: [{ startSec: 0, text: 'Forty thousand' }] },
      hasBgm: false,
      audioLoudness: { rmsDb: -19, peakDb: -3, estimatedLufs: -16 },
      measuredAt: MEASURED_AT,
    });
    assert.equal(ev.source, 'voice_stem');
    assert.ok(ev.onsetTimesSec && Math.abs(ev.onsetTimesSec[0] - 0.05) < 0.01, `onset ${ev.onsetTimesSec}`);
    assert.equal(ev.firstWordStartSec, 0.08);
    assert.equal(ev.firstWordSource, 'ears_word_marks');
    assert.ok(ev.hookPeakDbfs !== null && ev.hookPeakDbfs > -12);
    assert.ok(ev.voiceLevelDbfs !== null);
    assert.equal(ev.bgmLevelDbfs, null);
    assert.ok(!ev.unmeasured.includes('bgmLevelDbfs'), 'no BGM: masking not applicable, not unmeasured');
    assert.equal(ev.loudness?.estimatedLufs, -16);
    assert.equal(ev.loudness?.integratedLufs, null, 'RMS estimate never dressed as loudnorm');
    assert.match(ev.loudness?.method ?? '', /estimate, not loudnorm/);
    assert.ok(ev.audioFingerprint);
    assert.equal(auditAudioHookEvidence(ev).verdict, 'pass');
  });

  it('absent artefacts stay null and named unmeasured — nothing fabricated', () => {
    const ev = measureAudioHookEvidence({ measuredAt: MEASURED_AT });
    assert.equal(ev.source, 'none');
    assert.equal(ev.onsetTimesSec, null);
    assert.equal(ev.firstWordStartSec, null);
    assert.equal(ev.loudness, null);
    for (const f of ['onsetTimesSec', 'firstWordStartSec', 'hasBgm', 'voiceLevelDbfs', 'hookPeakDbfs', 'coverageSec', 'loudness']) {
      assert.ok(ev.unmeasured.includes(f), f);
    }
    assert.equal(auditAudioHookEvidence(ev).verdict, 'unmeasured');
  });

  it('persistence round-trip: JSON save/load + sanitize preserves measurements', () => {
    const ev = passEvidence();
    const loaded = sanitizeAudioHookEvidence(JSON.parse(JSON.stringify({ audioHookEvidence: ev })).audioHookEvidence);
    assert.deepEqual(loaded, ev);
    assert.equal(auditAudioHookEvidence(loaded).verdict, 'pass');
  });

  it('corrupt stored fields degrade to unmeasured; unverifiable record dropped', () => {
    const corrupt = sanitizeAudioHookEvidence({
      ...passEvidence(),
      onsetTimesSec: 'soon',
      firstWordStartSec: -5,
      bgmLevelDbfs: 'loud',
      hookPeakDbfs: Number.NaN,
      verdict: 'pass',
    });
    assert.ok(corrupt);
    assert.equal(corrupt.onsetTimesSec, null);
    assert.equal(corrupt.firstWordStartSec, null);
    assert.equal(corrupt.bgmLevelDbfs, null);
    assert.equal(corrupt.hookPeakDbfs, null);
    assert.ok(!('verdict' in corrupt), 'no stored verdict survives sanitize');
    assert.equal(auditAudioHookEvidence(corrupt).verdict, 'unmeasured');
    assert.equal(sanitizeAudioHookEvidence({ version: 'other', measuredAt: MEASURED_AT, source: 'mix' }), undefined);
    assert.equal(sanitizeAudioHookEvidence(null), undefined);
    assert.equal(sanitizeAudioHookEvidence('evidence'), undefined);
  });

  it('measured silence is a fail, not unmeasured', () => {
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(1.2, 0),
      hasBgm: false,
      measuredAt: MEASURED_AT,
    });
    assert.deepEqual(ev.onsetTimesSec, []);
    const audit = auditAudioHookEvidence(ev);
    assert.equal(audit.verdict, 'fail');
    assert.ok(audit.issues.some((i) => /measured silence/.test(i)));
  });

  it('voice-stem late onset with BGM degrades dead-air to unmeasured; masking unmeasured disclosed', () => {
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(0.4, 1.5),
      eyesAndEars: { wordMarks: [{ startSec: 0.42 }] },
      hasBgm: true,
      measuredAt: MEASURED_AT,
    });
    const audit = auditAudioHookEvidence(ev);
    // First word at 420ms still fails on its own; dead air must not
    // double-count as a mix fail when the bed may fill t=0.
    const deadAir = audit.subchecks.find((s) => s.name === 'dead_air');
    assert.equal(deadAir?.status, 'unmeasured');
    assert.match(deadAir?.detail ?? '', /mix dead air unmeasured/);
    const masking = audit.subchecks.find((s) => s.name === 'bgm_masking');
    assert.equal(masking?.status, 'unmeasured');
    assert.ok(ev.unmeasured.includes('bgmLevelDbfs'));
  });
});

describe('batch26a approval wiring (block / warn / pass / unmeasured)', () => {
  it('measured pass passes: no audio block or warning, reel approvable', () => {
    const ev = passEvidence();
    const a = approvalAudits({ hook: HOOK, audioEvidence: ev }, 'agency');
    assert.equal(a.audio.verdict, 'pass');
    assert.ok(!a.blockedReasons.some((r) => /Audio hook/.test(r)));
    assert.ok(!a.warnings.some((w) => /Audio hook/.test(w)));
    assert.equal(canApproveReel(passingRun(ev)).allowed, true);
    assert.match(describeAudioHookEvidence(ev, a.audio), /Audio hook: pass/);
    assert.match(describeAudioHookEvidence(ev, a.audio), /-14\.2 LUFS \(loudnorm\)/);
  });

  it('measured fail blocks agency, warns personal, blocks canApproveReel', () => {
    const ev = failEvidence();
    const agency = approvalAuditsForRun({ hook: HOOK, scenes: goodScenes(), audioHookEvidence: ev }, {}, 'agency');
    assert.equal(agency.audio.verdict, 'fail');
    assert.ok(agency.blockedReasons.some((r) => /Audio hook audit failed/.test(r)));
    const personal = approvalAuditsForRun({ hook: HOOK, scenes: goodScenes(), audioHookEvidence: ev }, {}, 'personal');
    assert.deepEqual(personal.blockedReasons, []);
    assert.ok(personal.warnings.some((w) => /Audio hook audit failed/.test(w)));
    const gate = canApproveReel(passingRun(ev));
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? '', /Audio hook audit failed/);
  });

  it('BGM masking fail (margin under 6 dB) blocks agency', () => {
    const ev = measureAudioHookEvidence({
      onsetTimesSec: [0.02], firstWordStartSec: 0.1, hasBgm: true,
      bgmLevelDbfs: -19, voiceLevelDbfs: -16,
      hookPeakDbfs: -6, hookRmsDbfs: -14, coverageSec: 12,
      measuredAt: MEASURED_AT,
    });
    const a = approvalAudits({ hook: HOOK, audioEvidence: ev }, 'agency');
    assert.equal(a.audio.verdict, 'fail');
    assert.equal(a.audio.bgmMarginDb, 3);
    assert.ok(a.blockedReasons.some((r) => /masks the first word/.test(r)));
  });

  it('old run without evidence: unmeasured warn disclosed, approval not blocked, never a pass', () => {
    const a = approvalAuditsForRun({ hook: HOOK, scenes: goodScenes() }, {}, 'agency');
    assert.equal(a.audio.verdict, 'unmeasured');
    assert.ok(a.warnings.some((w) => /Audio hook audit unmeasured/.test(w)));
    assert.ok(!a.blockedReasons.some((r) => /Audio hook/.test(r)));
    assert.match(a.audio.disclosure, /No audio-hook evidence recorded/);
    assert.equal(canApproveReel(passingRun()).allowed, true);
    assert.match(describeAudioHookEvidence(undefined, a.audio), /unmeasured — no audio evidence/);
  });

  it('stale evidence (voice replaced) degrades to unmeasured instead of trusting old numbers', () => {
    const wavA = wavBase64(0.6, 1.5);
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavA,
      eyesAndEars: { wordMarks: [{ startSec: 0.62 }] },
      hasBgm: false,
      measuredAt: MEASURED_AT,
    });
    assert.equal(auditAudioHookEvidence(ev).verdict, 'fail');
    const wavB = wavBase64(0.02, 1.5);
    const audit = auditAudioHookForRun({ audioHookEvidence: ev, audioWavBase64: wavB });
    assert.equal(audit.verdict, 'unmeasured');
    assert.match(audit.disclosure, /stale/);
    assert.equal(canApproveReel(passingRun(ev, wavB)).allowed, true);
    // Same WAV: evidence stands and blocks.
    assert.equal(canApproveReel(passingRun(ev, wavA)).allowed, false);
  });

  it('a stored "pass" claim cannot unblock: verdict recomputes from measurements', () => {
    const tampered = { ...failEvidence(), verdict: 'pass' } as unknown as AudioHookEvidence;
    const gate = canApproveReel(passingRun(tampered));
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? '', /Audio hook audit failed/);
  });

  it('deriveApprovalStatus: measured audit fail blocks as failed lint, unmeasured does not', () => {
    const base = { critiqueVerdict: 'PASS' as const, coherencePassed: true, pacingPassed: true, rapidLintPassed: null, scriptGatePassed: true };
    assert.equal(deriveApprovalStatus({ ...base, approvalAuditPassed: false }), 'blocked_failed_lint');
    assert.equal(deriveApprovalStatus({ ...base, approvalAuditPassed: true }), 'pending_creator_approval');
    assert.equal(deriveApprovalStatus(base), 'pending_creator_approval');
  });

  it('first-frame fail blocks canApproveReel on its own (batch 25 gap closed)', () => {
    const run = {
      ...passingRun(passEvidence()),
      hook: 'your savings account balance keeps shrinking while rent keeps rising every quarter',
    };
    const gate = canApproveReel(run);
    assert.equal(gate.allowed, false);
    assert.match(gate.reason ?? '', /First frame audit failed/);
  });
});

describe('batch27c BGM stem + premix measurement', () => {
  it('measures BGM stem level, in-mix level, mix onset and masking from stems', () => {
    // Voice starts late (0.4s) but the BGM bed fills t=0 at render
    // gain: mix dead air must pass on the premix onset, while the
    // first-word check still stands on its own.
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(0.4, 1.6, 0.5),
      bgmWavBase64: wavBase64(0, 2.5, 0.5),
      bgmGain: 0.08,
      voiceGain: 1,
      eyesAndEars: { wordMarks: [{ startSec: 0.42 }] },
      hasBgm: true,
      measuredAt: MEASURED_AT,
    });
    assert.equal(ev.source, 'mix');
    assert.ok(ev.bgmStemLevelDbfs != null && ev.bgmStemLevelDbfs > -12, `stem ${ev.bgmStemLevelDbfs}`);
    assert.equal(ev.bgmGainApplied, 0.08);
    // In-mix = stem + 20log10(0.08) ≈ stem - 21.9 dB.
    assert.ok(ev.bgmLevelDbfs !== null && Math.abs(ev.bgmLevelDbfs - ((ev.bgmStemLevelDbfs ?? 0) - 21.9)) < 0.2);
    assert.ok(ev.mixOnsetTimesSec && ev.mixOnsetTimesSec[0] <= 0.01, `mix onset ${ev.mixOnsetTimesSec}`);
    assert.deepEqual(ev.onsetTimesSec, ev.mixOnsetTimesSec);
    assert.ok(ev.mixHookPeakDbfs !== null && ev.mixCoverageSec != null && ev.mixCoverageSec >= 0.5);
    assert.ok(ev.bgmFingerprint);
    assert.ok(!ev.unmeasured.includes('bgmLevelDbfs'));
    assert.ok(!ev.unmeasured.includes('mixOnsetTimesSec'));
    const audit = auditAudioHookEvidence(ev);
    assert.equal(audit.subchecks.find((s) => s.name === 'dead_air')?.status, 'pass');
    const masking = audit.subchecks.find((s) => s.name === 'bgm_masking');
    assert.notEqual(masking?.status, 'unmeasured');
    assert.ok(audit.bgmMarginDb !== null && audit.bgmMarginDb >= 12, `margin ${audit.bgmMarginDb}`);
    // First word at 420ms still fails on its own — BGM filling t=0
    // does not rescue a late spoken hook.
    assert.equal(audit.verdict, 'fail');
    assert.match(describeAudioHookEvidence(ev, audit), /mix first onset/);
    assert.match(describeAudioHookEvidence(ev, audit), /BGM stem .* x gain 0\.08/);
    // Persistence round-trip keeps the stem/mix measurements.
    const loaded = sanitizeAudioHookEvidence(JSON.parse(JSON.stringify(ev)));
    assert.deepEqual(loaded, ev);
    assert.equal(auditAudioHookEvidence(loaded).bgmMarginDb, audit.bgmMarginDb);
  });

  it('loud BGM at render gain masks the first word: approval recompute blocks agency', () => {
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(0.02, 1.6, 0.2),
      bgmWavBase64: wavBase64(0, 2.5, 0.9),
      bgmGain: 0.38,
      eyesAndEars: { wordMarks: [{ startSec: 0.05 }] },
      hasBgm: true,
      measuredAt: MEASURED_AT,
    });
    const a = approvalAudits({ hook: HOOK, audioEvidence: ev }, 'agency');
    assert.equal(a.audio.verdict, 'fail');
    assert.ok(a.audio.bgmMarginDb !== null && a.audio.bgmMarginDb < 6, `margin ${a.audio.bgmMarginDb}`);
    assert.ok(a.blockedReasons.some((r) => /masks the first word/.test(r)));
  });

  it('stem without render gain: stem level measured, in-mix/mix unmeasured disclosed', () => {
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(0.02, 1.6),
      bgmWavBase64: wavBase64(0, 2.5, 0.5),
      eyesAndEars: { wordMarks: [{ startSec: 0.05 }] },
      hasBgm: true,
      measuredAt: MEASURED_AT,
    });
    assert.equal(ev.source, 'voice_stem');
    assert.ok(ev.bgmStemLevelDbfs !== null);
    assert.equal(ev.bgmLevelDbfs, null, 'no gain supplied: in-mix level never assumed');
    assert.equal(ev.mixOnsetTimesSec, null);
    assert.ok(ev.unmeasured.includes('bgmLevelDbfs'));
    assert.ok(ev.unmeasured.includes('mixOnsetTimesSec'));
    assert.equal(
      auditAudioHookEvidence(ev).subchecks.find((s) => s.name === 'bgm_masking')?.status,
      'unmeasured',
    );
  });

  it('no stem supplied: masking and mix onset unmeasured, disclosed, never a pass', () => {
    const ev = measureAudioHookEvidence({
      audioWavBase64: wavBase64(0.02, 1.6),
      eyesAndEars: { wordMarks: [{ startSec: 0.05 }] },
      hasBgm: true,
      measuredAt: MEASURED_AT,
    });
    assert.equal(ev.bgmStemLevelDbfs, null);
    assert.equal(ev.mixOnsetTimesSec, null);
    for (const f of ['bgmLevelDbfs', 'bgmStemLevelDbfs', 'mixOnsetTimesSec']) {
      assert.ok(ev.unmeasured.includes(f), f);
    }
    assert.equal(auditAudioHookEvidence(ev).verdict, 'unmeasured');
    assert.match(
      describeAudioHookEvidence(ev, auditAudioHookEvidence(ev)),
      /mix onset unmeasured/,
    );
  });

  it('pre-27 stored record loads with stem/mix null + unmeasured, measurements intact', () => {
    const legacy = { ...passEvidence() } as Record<string, unknown>;
    delete legacy.bgmStemLevelDbfs;
    delete legacy.bgmGainApplied;
    delete legacy.mixOnsetTimesSec;
    delete legacy.mixHookPeakDbfs;
    delete legacy.mixHookRmsDbfs;
    delete legacy.mixCoverageSec;
    delete legacy.bgmFingerprint;
    const loaded = sanitizeAudioHookEvidence(legacy);
    assert.ok(loaded);
    assert.equal(loaded.bgmStemLevelDbfs, null);
    assert.equal(loaded.mixOnsetTimesSec, null);
    assert.ok(loaded.unmeasured.includes('bgmStemLevelDbfs'));
    assert.ok(loaded.unmeasured.includes('mixOnsetTimesSec'));
    // Caller-measured in-mix level from the old record still stands.
    assert.equal(loaded.bgmLevelDbfs, -30);
    assert.equal(auditAudioHookEvidence(loaded).verdict, 'pass');
  });

  it('tampered source=mix without mix measurements downgrades on sanitize', () => {
    const tampered = sanitizeAudioHookEvidence({
      ...passEvidence(),
      source: 'mix',
      mixOnsetTimesSec: null,
      mixHookPeakDbfs: null,
    });
    assert.ok(tampered);
    assert.notEqual(tampered.source, 'mix');
    assert.ok(tampered.unmeasured.includes('mixOnsetTimesSec'));
  });
});
