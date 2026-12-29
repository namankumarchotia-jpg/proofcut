// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  lintAndRepairCaptions,
  lintCaption,
  sharpestPhrase,
} from '../src/lib/captionLint';
import {
  auditCaptionGate,
  captionTruncatesSpokenMeaning,
  deriveCaptionFromSpeech,
  selectCaptionGrammar,
} from '../src/lib/captionGrammar';
import {
  buildAssSubtitleForRun,
  planCaptionCues,
} from '../src/lib/assBuilder';
import { checkSoundOffCaptions } from './soundOffCaptionCheck';
import {
  canonicalPlanFingerprint,
  isPlanFingerprintShape,
  parseRenderProbeJson,
  planStampVerdict,
} from './serverRender';

// 20 Dec 2026 panel fitness scenes: abstract_filler replacement
// truncated the spoken line, sound-off scored 3.
const FITNESS = [
  { sceneNumber: 1, durationSec: 1.97, onScreenCaption: 'Fix sloppy squat mechanics', voiceoverLine: 'Twenty two squats wasted.' },
  { sceneNumber: 2, durationSec: 1.6, onScreenCaption: 'Stop the knee', voiceoverLine: 'Stop the knee cave.' },
  { sceneNumber: 3, durationSec: 2.26, onScreenCaption: 'Stop blaming tight', voiceoverLine: 'Stop blaming tight hips.' },
  { sceneNumber: 4, durationSec: 2.72, onScreenCaption: 'Skip useless band work', voiceoverLine: 'Skip useless band work.' },
  { sceneNumber: 5, durationSec: 1.85, onScreenCaption: 'Follow to fix squats', voiceoverLine: 'Follow, stop squat errors.' },
];
// 20 Dec finance render: stamp WAS in the file; QA read missing.
const FINANCE_STAMP = 'rpf-a03a22b57ed25189661919379ac85947';
const FITNESS_STAMP = 'rpf-fe6e907218e5e7fd2fa3a051980a5423';

describe('caption truncation (fix A)', () => {
  test('meaning-truncation detector catches panel captions, spares compression', () => {
    expect(captionTruncatesSpokenMeaning('Stop the knee', 'Stop the knee cave.')).toBe('cave');
    expect(captionTruncatesSpokenMeaning('Stop blaming tight', 'Stop blaming tight hips.')).toBe('hips');
    expect(captionTruncatesSpokenMeaning('2. Stop the knee', 'Stop the knee cave.')).toBe('cave');
    expect(captionTruncatesSpokenMeaning('Stop the knee cave', 'Stop the knee cave.')).toBeNull();
    expect(captionTruncatesSpokenMeaning('profit while you stay idle', 'Banks profit while you stay idle.')).toBeNull();
    expect(captionTruncatesSpokenMeaning('Stop blaming tight hips', 'Stop blaming tight hips for squats.')).toBeNull();
    expect(captionTruncatesSpokenMeaning('Inflation burns your cash', 'Stop letting inflation burn your cash')).toBeNull();
  });

  test('abstract_filler repair returns the complete spoken phrase, disclosed', () => {
    expect(sharpestPhrase('Stop the knee cave.')).toBe('Stop the knee cave');
    expect(sharpestPhrase('Stop blaming tight hips.')).toBe('Stop blaming tight hips');
    // Proper sub-phrase still preferred when meaning-whole.
    expect(sharpestPhrase('Idle accounts earn nothing')).toBe('accounts earn nothing');
    const repaired = lintAndRepairCaptions([
      { sceneNumber: 2, onScreenCaption: 'fitness form', voiceoverLine: 'Stop the knee cave.' },
      { sceneNumber: 3, onScreenCaption: 'mobility work', voiceoverLine: 'Stop blaming tight hips.' },
    ]);
    expect(repaired.scenes.map((s) => s.onScreenCaption)).toEqual([
      'Stop the knee cave',
      'Stop blaming tight hips',
    ]);
    expect(repaired.unresolved).toEqual([]);
    expect(repaired.repairs.join(' ')).toContain('complete spoken line');
    expect(repaired.repairs.join(' ')).toContain('disclosed');
  });

  test('lint + audit gate flag truncated captions (were clean)', () => {
    const flag = lintCaption({
      sceneNumber: 2, onScreenCaption: 'Stop the knee', voiceoverLine: 'Stop the knee cave.',
    });
    expect(flag?.code).toBe('truncated_caption');
    expect(flag?.repairCaption).toBe('Stop the knee cave');
    const gate = auditCaptionGate({
      caption: 'Stop blaming tight',
      voiceoverLine: 'Stop blaming tight hips.',
      durationSec: 2.26,
      grammar: selectCaptionGrammar({ niche: 'fitness' }),
    });
    expect(gate.passed).toBe(false);
    expect(gate.blocking.join(' ')).toContain('truncated caption');
    const derived = deriveCaptionFromSpeech(
      'Stop the knee cave.', selectCaptionGrammar({ niche: 'fitness' }),
    );
    expect(derived?.caption).toBe('Stop the knee cave');
  });

  test('sound-off check fails truncated headlines in rapid mode', () => {
    const r = checkSoundOffCaptions(FITNESS, { rapidList: true, xHeightRatio: 0.52 });
    expect(r.verdict).toBe('fail');
    const trunc = r.issues.filter((i) => i.code === 'caption-truncated-meaning');
    expect(trunc.map((i) => i.sceneNumber)).toEqual([2, 3]);
    const fixed = FITNESS.map((sc) => ({
      ...sc,
      onScreenCaption: sc.sceneNumber === 2 ? 'Stop the knee cave'
        : sc.sceneNumber === 3 ? 'Stop blaming tight hips' : sc.onScreenCaption,
    }));
    const ok = checkSoundOffCaptions(fixed, { rapidList: true, xHeightRatio: 0.52 });
    expect(ok.issues.some((i) => i.code === 'caption-truncated-meaning')).toBe(false);
    expect(ok.verdict).toBe('pass');
  });

  test('cue planner: split disclosed, CPS and band enforced', () => {
    const split = planCaptionCues({
      text: 'Banks profit while your idle cash sits in a savings account losing value every month',
      windowSec: 6,
      maxCharsPerLine: 34,
    });
    expect(split.ok).toBe(true);
    if (split.ok) {
      expect(split.split).toBe(true);
      for (const cue of split.cues) {
        expect(cue.text.split('\n').length).toBeLessThanOrEqual(2);
        expect(cue.cps).toBeLessThanOrEqual(20);
      }
      // Complete text carried across cues, nothing truncated.
      expect(split.cues.map((c) => c.text.replace(/\n/g, ' ')).join(' '))
        .toBe('Banks profit while your idle cash sits in a savings account losing value every month');
    }
    const fast = planCaptionCues({
      text: 'Stop letting inflation burn your cash today',
      windowSec: 1.5,
      maxCharsPerLine: 34,
    });
    expect(fast.ok).toBe(false);
    if (!fast.ok) expect(fast.reason).toContain('CPS');
  });

  test('ASS render path repairs truncated headline, splits long spoken, blocks fast CPS', () => {
    const run = {
      title: 'Squat form',
      karaokeStyle: 'quiet_11pm',
      scenes: [
        { sceneNumber: 1, durationSec: 1.6, onScreenCaption: 'Stop the knee', voiceoverLine: 'Stop the knee cave.' },
        { sceneNumber: 2, durationSec: 6, onScreenCaption: 'cash sits idle', voiceoverLine: 'Banks profit while your idle cash sits in a savings account losing value every month.' },
      ],
    } as never;
    const ass = buildAssSubtitleForRun({ run, karaokeStyle: 'quiet_11pm' });
    expect(ass).toContain('Stop the knee cave');
    expect(ass).not.toContain('Stop the knee\\N');
    expect(ass).toContain('repaired in render to the complete spoken phrase disclosed');
    expect(ass).toContain('split across');
    // Every SpokenSub cue <= 2 lines.
    for (const line of ass.split('\n').filter((l) => l.includes(',SpokenSub,'))) {
      const text = line.split('}').pop() ?? '';
      expect(text.split('\\N').length).toBeLessThanOrEqual(2);
    }
    const fastRun = {
      title: 'Fast',
      karaokeStyle: 'quiet_11pm',
      scenes: [
        { sceneNumber: 1, durationSec: 1.2, onScreenCaption: 'burns cash', voiceoverLine: 'Stop letting inflation burn your cash today.' },
      ],
    } as never;
    expect(() => buildAssSubtitleForRun({ run: fastRun, karaokeStyle: 'quiet_11pm' }))
      .toThrow(/CPS|chars\/sec/);
  });
});

describe('render stamp QA (fix B)', () => {
  const probeJson = (stamp: string) => JSON.stringify({
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920 }],
    format: { duration: '17.37', tags: { proofcut_plan_fingerprint: stamp } },
  });

  test('finance stamp with phone-shaped digit run reads back and verifies', () => {
    for (const stamp of [FINANCE_STAMP, FITNESS_STAMP]) {
      const probe = parseRenderProbeJson(probeJson(stamp));
      expect(probe.stampedPlanFingerprint).toBe(stamp);
      const verdict = planStampVerdict(probe.stampedPlanFingerprint, stamp);
      expect(verdict.verified).toBe(true);
      expect(verdict.note).toContain(stamp);
    }
  });

  test('missing/mismatched stamp fails QA disclosed as approval/export block', () => {
    const missing = planStampVerdict(null, FINANCE_STAMP);
    expect(missing.verified).toBe(false);
    expect(missing.note).toContain('MISSING');
    expect(missing.note).toContain(FINANCE_STAMP);
    expect(missing.note).toContain('approval/export blocked');
    const mismatch = planStampVerdict(FITNESS_STAMP, FINANCE_STAMP);
    expect(mismatch.verified).toBe(false);
    expect(mismatch.note).toContain('MISMATCH');
    // Forged non-shape stamp never verifies, never echoes raw.
    const forged = planStampVerdict('call-me-now', FINANCE_STAMP);
    expect(forged.verified).toBe(false);
  });

  test('variant suffixes fold into canonical shape', () => {
    const canonical = canonicalPlanFingerprint(FINANCE_STAMP, ['lut-warm', 'fmt-pip-abc']);
    expect(isPlanFingerprintShape(canonical)).toBe(true);
    expect(canonical).not.toBe(FINANCE_STAMP);
    expect(canonicalPlanFingerprint(FINANCE_STAMP, [])).toBe(FINANCE_STAMP);
    const probe = parseRenderProbeJson(probeJson(canonical));
    expect(planStampVerdict(probe.stampedPlanFingerprint, canonical).verified).toBe(true);
  });
});
