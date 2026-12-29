/**
 * Batch 23B — ducking fix (local, dry, no provider calls).
 *
 * Batch 22 measured: render gain 0.08 x arrange envelope 0.35 =
 * 0.028 effective (~-31 dB), below the 0.05 floor — bed vanishes
 * under speech. Fix: single source of truth in mediaSourcing;
 * envelope derived as target/render (0.07/0.08 = 0.875) so the
 * stack lands ~0.07. Audit floor/ceiling unchanged; a forced
 * 0.028 stack still fails. Solo/no-voice and loudness targets
 * unchanged. Judge/gates not weakened; no fabricated scores.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import {
  MUSIC_DUCKED_GAIN,
  MUSIC_EFFECTIVE_DUCK_GAIN_RANGE,
  MUSIC_EFFECTIVE_DUCK_TARGET_GAIN,
  MUSIC_SOLO_GAIN,
  computeMusicDuckingGain,
  resolveArrangeDuckEnvelopeGain,
} from './mediaSourcing';
import {
  SOUND_PLAN_DUCK_GAIN_RANGE,
  SOUND_PLAN_DUCK_TARGET_GAIN,
  auditDuckingPlan,
  auditSoundPlan,
} from './soundPlanAudit';
import { arrangeBgm, buildBgmFilterGraph, measureAudioSegmentDb } from '../../server/bgmArranger';

const [LO, HI] = MUSIC_EFFECTIVE_DUCK_GAIN_RANGE;
const windows = [{ startSec: 0, endSec: 17 }];

describe('batch23b ducking derivation (pipeline defaults)', () => {
  it('envelope derived from render gain: 0.07 / 0.08 = 0.875, effective 0.07 in range', () => {
    const r = resolveArrangeDuckEnvelopeGain({
      hasVoice: true,
      renderGain: computeMusicDuckingGain(true),
    });
    assert.equal(r.renderGain, 0.08);
    assert.equal(r.envelopeGain, 0.875);
    assert.equal(r.effectiveGainUnderVoice, 0.07);
    assert.ok(r.effectiveGainUnderVoice! >= LO && r.effectiveGainUnderVoice! <= HI);
    assert.equal(r.effectiveGainOutsideVoice, 0.08); // outside level unchanged
    assert.equal(r.clamped, false);
    assert.equal(r.inRange, true);
    assert.match(r.disclosure, /envelope 0\.875 derived as target 0\.07 \/ render gain 0\.08/);
    // Defaults (no args) are the pipeline values too.
    assert.equal(resolveArrangeDuckEnvelopeGain().effectiveGainUnderVoice, 0.07);
    assert.equal(MUSIC_EFFECTIVE_DUCK_TARGET_GAIN, 0.07);
    assert.deepEqual([...MUSIC_EFFECTIVE_DUCK_GAIN_RANGE], [0.05, 0.1]);
  });

  it('audit passes in-range for the real pipeline values', () => {
    const r = resolveArrangeDuckEnvelopeGain({ hasVoice: true, renderGain: MUSIC_DUCKED_GAIN });
    const ducking = auditDuckingPlan({
      hasBgm: true,
      hasVoice: true,
      renderGain: r.renderGain,
      arrangeEnvelopeGain: r.envelopeGain,
      voiceWindows: windows,
      reelDurationSec: 17,
    });
    assert.equal(ducking.effectiveGainUnderVoice, 0.07);
    assert.equal(ducking.targetEffectiveGain, 0.07);
    assert.equal(ducking.verdict, 'pass');
    assert.deepEqual(ducking.issues, []);
    const plan = auditSoundPlan({
      hasBgm: true,
      bpm: 94,
      mood: 'calm',
      hasVoice: true,
      duckGain: MUSIC_DUCKED_GAIN,
      arrangeEnvelopeGain: r.envelopeGain,
      voiceWindows: windows,
      reelDurationSec: 17,
      sceneCount: 6,
      soundCueCount: 6,
      sfxArcCount: 1,
    });
    assert.equal(plan.pass, true, plan.note);
    assert.match(plan.note, /effective gain 0\.07 under voice/);
  });

  it('arranger graph bakes the derived envelope and discloses the math', () => {
    for (const intro of ['straight', 'tonal_buildup', 'diegetic_arc'] as const) {
      const g = buildBgmFilterGraph({
        intro,
        reelDurationSec: 12,
        voiceWindows: [{ startSec: 1, endSec: 11 }],
        renderGain: MUSIC_DUCKED_GAIN,
      });
      assert.equal(g.ducking, 'pre-ducked-envelope', intro);
      assert.equal(g.duckEnvelopeGain, 0.875, intro);
      assert.equal(g.duckRenderGain, 0.08, intro);
      assert.equal(g.effectiveDuckGainUnderVoice, 0.07, intro);
      assert.match(g.description, /effective gain under voice 0\.07/, intro);
      assert.match(g.filterComplex, /0\.875/, intro);
    }
    // No explicit renderGain: defaults to the pipeline render gain.
    const g = buildBgmFilterGraph({
      intro: 'straight',
      reelDurationSec: 10,
      voiceWindows: [{ startSec: 1, endSec: 9 }],
    });
    assert.equal(g.duckEnvelopeGain, 0.875);
    assert.equal(g.effectiveDuckGainUnderVoice, 0.07);
  });
});

describe('batch23b edge render gains + clamps (honest, audit still flags)', () => {
  it('derivation lands on target across plausible render gains', () => {
    for (const renderGain of [0.07, 0.08, 0.1, 0.14, 0.2, 0.38, 0.5, 1]) {
      const r = resolveArrangeDuckEnvelopeGain({ hasVoice: true, renderGain });
      assert.equal(r.effectiveGainUnderVoice, 0.07, `render ${renderGain}`);
      assert.equal(r.inRange, true, `render ${renderGain}`);
      assert.ok(r.envelopeGain > 0 && r.envelopeGain <= 1);
    }
    // Render already at/below target: envelope caps at 1 (never boosts).
    const atFloor = resolveArrangeDuckEnvelopeGain({ hasVoice: true, renderGain: 0.05 });
    assert.equal(atFloor.envelopeGain, 1);
    assert.equal(atFloor.effectiveGainUnderVoice, 0.05);
    assert.equal(atFloor.inRange, true);
    assert.equal(atFloor.clamped, true);
  });

  it('render too low: no boost invented, below-floor product disclosed + audit flags', () => {
    const r = resolveArrangeDuckEnvelopeGain({ hasVoice: true, renderGain: 0.03 });
    assert.equal(r.envelopeGain, 1);
    assert.equal(r.effectiveGainUnderVoice, 0.03);
    assert.equal(r.inRange, false);
    assert.match(r.disclosure, /CLAMPED/);
    assert.match(r.disclosure, /OUT of range/);
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.03, arrangeEnvelopeGain: r.envelopeGain,
      voiceWindows: windows, reelDurationSec: 17,
    });
    assert.equal(audit.verdict, 'fail');
  });

  it('render absurdly high: corrupt scale unmeasured (batch 52), ceiling breach still flagged', () => {
    const r = resolveArrangeDuckEnvelopeGain({ hasVoice: true, renderGain: 10 });
    assert.equal(r.envelopeGain, 1);
    assert.equal(r.renderGain, null);
    assert.equal(r.effectiveGainUnderVoice, null);
    assert.equal(r.inRange, null);
    assert.match(r.disclosure, /unmeasured/);
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 10, arrangeEnvelopeGain: r.envelopeGain,
      voiceWindows: windows, reelDurationSec: 17,
    });
    assert.equal(audit.verdict, 'fail');
    assert.match(audit.issues.join(' '), /above the 0\.1 ceiling/);
  });

  it('invalid render gain: envelope 1, effective unmeasured, no pass claimed', () => {
    for (const renderGain of [0, -1, Number.NaN, null]) {
      const r = resolveArrangeDuckEnvelopeGain({ hasVoice: true, renderGain });
      assert.equal(r.envelopeGain, 1);
      assert.equal(r.effectiveGainUnderVoice, null);
      assert.equal(r.inRange, null);
      assert.match(r.disclosure, /unmeasured/);
    }
    // Out-of-range target requests clamp into the audit range
    // (target 0.5 -> 0.10; envelope still caps at 1, so 0.08).
    const clampedTarget = resolveArrangeDuckEnvelopeGain({
      hasVoice: true, renderGain: 0.08, targetEffectiveGain: 0.5,
    });
    assert.equal(clampedTarget.targetEffectiveGain, 0.1);
    assert.equal(clampedTarget.envelopeGain, 1);
    assert.equal(clampedTarget.effectiveGainUnderVoice, 0.08);
    assert.equal(clampedTarget.inRange, true);
  });
});

describe('batch23b no-voice / solo unchanged', () => {
  it('no voice: envelope 1, solo render gain 0.38 untouched', () => {
    const r = resolveArrangeDuckEnvelopeGain({ hasVoice: false });
    assert.equal(r.envelopeGain, 1);
    assert.equal(r.renderGain, MUSIC_SOLO_GAIN);
    assert.equal(r.effectiveGainOutsideVoice, 0.38);
    assert.equal(r.effectiveGainUnderVoice, null);
    assert.equal(computeMusicDuckingGain(false), 0.38);
    assert.equal(computeMusicDuckingGain(true), 0.08);
    const g = buildBgmFilterGraph({ intro: 'straight', reelDurationSec: 10 });
    assert.equal(g.ducking, 'none');
    assert.equal(g.duckEnvelopeGain, 1);
    assert.equal(g.effectiveDuckGainUnderVoice, null);
    assert.match(g.description, /no voice windows/);
    const audit = auditDuckingPlan({ hasBgm: true, hasVoice: false, renderGain: 0.38, arrangeEnvelopeGain: 1 });
    assert.equal(audit.verdict, 'not_applicable');
  });

  it('raw-track fallback (envelope 1 x render 0.08) stays in range', () => {
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 1,
      voiceWindows: windows, reelDurationSec: 17,
    });
    assert.equal(audit.effectiveGainUnderVoice, 0.08);
    assert.equal(audit.verdict, 'pass');
  });
});

describe('batch23b judge not weakened', () => {
  it('forced old stack 0.35 x 0.08 = 0.028 still fails floor (audit + plan)', () => {
    const audit = auditDuckingPlan({
      hasBgm: true, hasVoice: true, renderGain: 0.08, arrangeEnvelopeGain: 0.35,
      voiceWindows: windows, reelDurationSec: 17,
    });
    assert.equal(audit.effectiveGainUnderVoice, 0.028);
    assert.equal(audit.verdict, 'fail');
    assert.match(audit.issues.join(' '), /below the 0\.05 floor/);
    assert.match(audit.issues.join(' '), /vanish/);
    const plan = auditSoundPlan({
      hasBgm: true, bpm: 94, mood: 'calm', hasVoice: true, duckGain: 0.08,
      arrangeEnvelopeGain: 0.35, voiceWindows: windows, reelDurationSec: 17,
      sceneCount: 6, soundCueCount: 6, sfxArcCount: 1,
    });
    assert.equal(plan.pass, false);
    assert.match(plan.note, /0\.028/);
    // Explicit arranger override is honoured verbatim, not silently fixed.
    const g = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10,
      voiceWindows: [{ startSec: 1, endSec: 9 }], duckGain: 0.35, renderGain: 0.08,
    });
    assert.equal(g.duckEnvelopeGain, 0.35);
    assert.equal(g.effectiveDuckGainUnderVoice, 0.028);
    assert.match(g.duckingDisclosure, /explicit envelope 0\.35/);
  });

  it('range/target single-sourced: audit constants are the mediaSourcing values', () => {
    assert.deepEqual([...SOUND_PLAN_DUCK_GAIN_RANGE], [0.05, 0.1]);
    assert.equal(SOUND_PLAN_DUCK_TARGET_GAIN, MUSIC_EFFECTIVE_DUCK_TARGET_GAIN);
    // Unknown envelope remains unmeasured, never assumed.
    const unknown = auditDuckingPlan({ hasBgm: true, hasVoice: true, renderGain: 0.08 });
    assert.equal(unknown.verdict, 'unmeasured');
    assert.equal(unknown.effectiveGainUnderVoice, null);
  });
});

/* Synthetic tone proof: arranged straight bed, voice window 2-4s.
 * Inside/outside ratio must match the 0.875 envelope (-1.16 dB),
 * and with the render gain 0.08 applied the inside level vs the
 * raw tone must sit in the 0.05-0.10 effective band (straight
 * base level 0.82 x 0.875 x 0.08 = 0.0574). Dry, /tmp only. */
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe('batch23b synthetic tone mix measurement', { skip: !hasFfmpeg && 'ffmpeg not available' }, () => {
  it('measured inside-voice level lands in effective band with render gain applied', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-23b-'));
    try {
      const tonePath = path.join(dir, 'tone.wav');
      execFileSync('ffmpeg', [
        '-y', '-v', 'error', '-f', 'lavfi',
        '-i', 'sine=frequency=440:sample_rate=48000:duration=6',
        '-af', 'volume=0.5,pan=stereo|c0=c0|c1=c0',
        '-c:a', 'pcm_s16le', tonePath,
      ]);
      const arrangedPath = path.join(dir, 'arranged.wav');
      const arranged = await arrangeBgm({
        musicPath: tonePath,
        outputPath: arrangedPath,
        plan: {
          intro: 'straight',
          reelDurationSec: 6,
          voiceWindows: [{ startSec: 2, endSec: 4 }],
          renderGain: MUSIC_DUCKED_GAIN,
          analyzeBeats: false,
        },
      });
      assert.equal(arranged.duckEnvelopeGain, 0.875);
      assert.equal(arranged.effectiveDuckGainUnderVoice, 0.07);

      const raw = await measureAudioSegmentDb({ filePath: tonePath, startSec: 1, endSec: 2 });
      const outside = await measureAudioSegmentDb({ filePath: arrangedPath, startSec: 1, endSec: 1.9 });
      const inside = await measureAudioSegmentDb({
        filePath: arrangedPath, startSec: 2.5, endSec: 3.5, preFilter: `volume=${MUSIC_DUCKED_GAIN}`,
      });
      assert.ok(raw.meanDb !== null && outside.meanDb !== null && inside.meanDb !== null);
      // Envelope dip alone: inside (pre-render-gain) vs outside = 0.875.
      const insideNoRender = await measureAudioSegmentDb({
        filePath: arrangedPath, startSec: 2.5, endSec: 3.5,
      });
      const dipDb = insideNoRender.meanDb! - outside.meanDb!;
      assert.ok(Math.abs(dipDb - 20 * Math.log10(0.875)) < 0.6, `dip ${dipDb} dB`);
      // Effective vs raw tone with render gain: 0.82 x 0.875 x 0.08.
      const effective = Math.pow(10, (inside.meanDb! - raw.meanDb!) / 20);
      assert.ok(effective >= LO && effective <= HI, `effective ${effective}`);
      assert.ok(Math.abs(effective - 0.0574) < 0.008, `effective ${effective}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
