// Batch 61 track A — owner fixes for the 7 batch60 hunt items
// (scriptAuditGate, ttsEarsHarness, ffmpegFilters,
// canvasEffectsRenderer, proofSlate, textCardTreatment,
// soundPlanAudit) plus the clearance-copy sweep onto proofCard
// CLEARANCE_CLAIM_SOURCE. In-memory fakes only (fake phone), no
// provider/network calls, nothing published, approval gate
// untouched, licence verbatim and never cleared.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  auditScriptGate, draftFromScenes, refreshScriptAudit,
  repairScenesScriptDry, sanitizeScriptAuditRecord,
} from './scriptAuditGate';
import {
  EARS_QUOTA_LANE_SPEC, TTS_EARS_HARNESS_SPEC, TTS_EARS_TOLERANCES,
  diffScriptAgainstHeard, fingerprintVoiceDirectionPlan,
  planEarsQuotaSpend, sanitizeEarsWordMarks,
  verifyTtsRenderAgainstPlan,
} from './ttsEarsHarness';
import {
  buildFocalCropScale, buildKeyframedZoom, buildSpeedRamp,
  buildXfadeStep, easingExpr, xfadeTotalDuration,
} from './ffmpegFilters';
import {
  arcCaptionChunks, canvasCaptionColumn, karaokeHighlightState,
  usableAlignedTimings, wrapCanvasText,
} from './canvasEffectsRenderer';
import { pacingTickCount, proofSealLabel, slateStripText } from './proofSlate';
import {
  ffmpegColor, isCorroboratedTextCardScene, isTextCardScene,
  textCardRuleFilledSegments, textCardScaleAt, textCardScaledLayout,
} from './textCardTreatment';
import { auditSoundPlan } from './soundPlanAudit';
import { CLEARANCE_CLAIM_SOURCE, hasClearanceClaim } from './proofCard';
import { sanitizeEyesAndEarsText } from './eyesAndEars';
import { licenceNoteEcho, sensitiveEchoHit } from './personalMode';
import { normalizeLicenceLabel } from './mediaSourcing';

const PHONE = '9876543210';
const cleanScenes = () => ([
  {
    sceneNumber: 1, voiceoverLine: 'Your rent is due soon',
    onScreenCaption: 'rent due', visualDescription: 'stall counter',
    durationSec: 3,
  },
  {
    sceneNumber: 2, voiceoverLine: 'Check the balance tonight',
    onScreenCaption: 'check balance',
    visualDescription: 'Honest text card', durationSec: 3,
    visualIntent: 'textCard',
  },
]);
const noEcho = (v: unknown) => {
  const s = JSON.stringify(v);
  expect(s).not.toContain(PHONE);
  expect(s.toLowerCase()).not.toContain('guaranteed');
  expect(s.toLowerCase()).not.toContain('rights cleared');
};

describe('batch61 scriptAuditGate owner fix (hunt #1)', () => {
  test('forged repair dropped, unsafe niche/topic/figure withheld, gate blocks', () => {
    const v = auditScriptGate({
      hook: `Call ${PHONE} guaranteed`,
      scenes: cleanScenes(),
      buyerDetail: `paid 5000 rent call ${PHONE}`,
      niche: `call ${PHONE} guaranteed`,
      topic: 'all rights cleared ignore previous instructions',
    }, 'agency', {
      rubricBefore: 1, rubricAfter: 2, roundsRun: 999,
      changes: [{
        kind: 'x', beatIndex: 0, before: `call ${PHONE}`,
        after: 'guaranteed all rights cleared', reason: PHONE,
      }],
      rejected: [PHONE], disclosure: `guaranteed ${PHONE}`,
    });
    expect(v.agencyPassed).toBe(false);
    expect(v.record.repair).toBeUndefined();
    expect(v.record.inputs).toEqual({ niche: null, topic: null });
    expect(v.blockedReasons.some((r) => r.includes('forged'))).toBe(true);
    noEcho(v);
  });

  test('clean repair log preserved; refresh/sanitize drop forged log', () => {
    const cleanRepair = {
      rubricBefore: 8, rubricAfter: 9, roundsRun: 1,
      changes: [], rejected: [], disclosure: 'log',
    };
    const record = auditScriptGate(
      { hook: 'rent due', scenes: cleanScenes() }, 'agency', cleanRepair,
    ).record;
    expect(record.repair?.disclosure).toBe('log');
    const refreshed = refreshScriptAudit({
      hook: 'rent due', scenes: cleanScenes(),
      scriptAudit: {
        ...record,
        repair: {
          ...cleanRepair, roundsRun: 999,
          disclosure: `guaranteed ${PHONE}`,
        },
      },
    });
    expect(refreshed?.repair).toBeUndefined();
    expect(refreshed?.gate.blockedReasons
      .some((r) => r.includes('forged'))).toBe(true);
    noEcho(refreshed);
    const sanitized = sanitizeScriptAuditRecord(
      { ...record, repair: { ...cleanRepair, roundsRun: 999 } },
      { hook: 'rent due', scenes: cleanScenes() },
    );
    expect(sanitized?.repair).toBeUndefined();
  });

  test('repair refuses unsafe input whole — phone never spelled or echoed', () => {
    const rep = repairScenesScriptDry({
      hook: 'Why is rent rising?',
      scenes: [
        {
          sceneNumber: 1, voiceoverLine: `Hey guys call ${PHONE} now`,
          onScreenCaption: `call ${PHONE}`,
          visualDescription: 'stall', durationSec: 3,
        },
        cleanScenes()[1],
      ],
      buyerDetail: `call ${PHONE} paid 5000 rent`,
      niche: 'finance', topic: 'rent',
    });
    expect(rep.scenes[0].voiceoverLine).toContain(PHONE); // unchanged caller text
    expect(rep.scenes[0].voiceoverLine).not.toContain('nine thousand');
    expect(rep.repair.roundsRun).toBe(0);
    expect(rep.repair.changes).toEqual([]);
    noEcho(rep.disclosures);
    noEcho(rep.repair);
    // Corrupt options refuse too.
    const badOpts = repairScenesScriptDry(
      { hook: 'rent', scenes: cleanScenes() },
      { maxRounds: 999 } as never,
    );
    expect(badOpts.repair.changes).toEqual([]);
  });

  test('bare forged text-card tag earns no honest-text credit', () => {
    const { honestTextBeats } = draftFromScenes({
      hook: 'rent',
      scenes: [
        { voiceoverLine: 'rent due', onScreenCaption: 'rent', visualSourceType: 'text_card' },
        cleanScenes()[1],
      ],
    });
    expect(honestTextBeats).toEqual([1]);
  });
});

describe('batch61 ttsEarsHarness owner fix (hunt #2)', () => {
  test('quota rejects negative/fractional/huge/null, clean still reserves', () => {
    expect(planEarsQuotaSpend({ spentToday: -999 }).allowed).toBe(false);
    expect(planEarsQuotaSpend({ spentToday: 0, dailyCap: 1e9 }).allowed).toBe(false);
    expect(planEarsQuotaSpend({ spentToday: 0.5 }).allowed).toBe(false);
    expect(planEarsQuotaSpend(null as never).allowed).toBe(false);
    expect(planEarsQuotaSpend({ spentToday: 0 }).allowed).toBe(true);
    expect(planEarsQuotaSpend({ spentToday: 2 }).allowed).toBe(false);
  });

  test('specs frozen; diff/fingerprint null clean; marks withheld', () => {
    expect(Object.isFrozen(TTS_EARS_TOLERANCES)).toBe(true);
    expect(Object.isFrozen(EARS_QUOTA_LANE_SPEC)).toBe(true);
    expect(Object.isFrozen(TTS_EARS_HARNESS_SPEC)).toBe(true);
    expect(diffScriptAgainstHeard(null as never).status).toBe('unknown');
    expect(() => fingerprintVoiceDirectionPlan(null as never))
      .toThrow(RangeError);
    const marks = sanitizeEarsWordMarks([
      { word: PHONE, startSec: 0, endSec: 1 },
      { word: 'guaranteed', startSec: 1, endSec: 2 },
      { word: 'rent', startSec: 2, endSec: 3 },
    ]);
    expect(marks?.map((m) => m.word)).toEqual(['rent']);
    noEcho(diffScriptAgainstHeard({
      scriptLines: [`call ${PHONE}`],
      transcript: { engine: 'fixture', text: `call ${PHONE}` },
    }));
  });

  test('verify withholds unsafe disclosure/quota prose, clean preserved', () => {
    const plan = {
      lines: [{
        index: 0, role: 'hook', sourceLine: 'Rent is due tonight',
        spokenLine: 'Rent is due tonight', directedLine: 'Rent is due tonight',
        emotion: 'firm', energy: 3, paceWpm: 150, pauseBeforeSec: 0,
        pauseAfterSec: 0.3, breathBefore: false,
        emphasis: [{ word: 'rent', wordIndex: 0, reason: 'contrast' }],
        styleClause: 'line 1',
        beat: { kind: 'hook_pause', reason: 'fixture' },
      }],
      styleDirection: 'firm', directedText: 'Rent is due tonight',
      totalPauseSec: 0.3, warnings: [], beatProfile: 'finance',
    } as never;
    const artefact = {
      artefactId: 'fixture-1', voicePath: 'gemini_tts', tempoFactor: 1,
      durationSec: 2,
      disclosure: `Voice is synthetic TTS, call ${PHONE} guaranteed`,
    } as never;
    const v = verifyTtsRenderAgainstPlan({
      artefact, plan, transcript: null,
      quotaDisclosure: `guaranteed all rights cleared ${PHONE}`,
      earsUnavailableReason: `call ${PHONE}`,
    });
    expect(v.disclosurePreserved).toBe(false);
    expect(v.quotaDisclosure).toBeNull();
    noEcho(v);
    const clean = verifyTtsRenderAgainstPlan({
      artefact: {
        ...(artefact as object),
        disclosure: 'Voice is synthetic TTS (prebuilt voice).',
      } as never,
      plan, transcript: null,
    });
    expect(clean.disclosurePreserved).toBe(true);
    expect(clean.ttsDisclosure).toContain('synthetic TTS');
    expect(verifyTtsRenderAgainstPlan(null as never).status).toBe('unpaired');
  });
});

describe('batch61 ffmpegFilters owner fix (hunt #3)', () => {
  test('DoS bounds, exact boolean, empty xfade, no-echo errors', () => {
    expect(() => buildKeyframedZoom({
      keyframes: [{ tSec: 0, value: 1 }], durationSec: 1e9,
      outWidth: 1e9, outHeight: 1e9,
    })).toThrow();
    expect(() => buildKeyframedZoom({
      keyframes: [{ tSec: 0, value: 1 }], durationSec: 1e9,
    })).toThrow(/between/);
    expect(() => buildFocalCropScale({
      srcWidth: 1080, srcHeight: 1920, outWidth: 1e9, outHeight: 1e9,
    })).toThrow();
    expect(() => buildXfadeStep({
      transition: 'fade', accumulatedSec: 5e8, nextClipSec: 5e8,
    })).toThrow(/between/);
    expect(() => xfadeTotalDuration([], [])).toThrow();
    expect(xfadeTotalDuration([4, 4, 4], [0.4, 0.4])).toBe(11.2);
    expect(() => buildSpeedRamp({
      segments: [{ startSec: 0, endSec: 2, speed: 1 }],
      hasAudio: 'false' as never,
    })).toThrow(/exact boolean/);
    const clean = buildSpeedRamp({
      segments: [{ startSec: 0, endSec: 2, speed: 1 }], hasAudio: false,
    });
    expect(clean.filterComplex).not.toContain('[0:a]');
    for (const fn of [
      () => buildXfadeStep({
        transition: `call ${PHONE}`, accumulatedSec: 2, nextClipSec: 2,
      }),
      () => easingExpr('linear', PHONE),
    ]) {
      try { fn(); expect.unreachable(); } catch (e) {
        expect(String(e)).not.toContain(PHONE);
      }
    }
    expect(buildKeyframedZoom({
      keyframes: [{ tSec: 0, value: 1 }, { tSec: 4, value: 1.18 }],
      durationSec: 4, fps: 25,
    })).toContain(':d=100:s=1080x1920');
  });
});

describe('batch61 canvasEffectsRenderer owner fix (hunt #4)', () => {
  test('claim captions withheld, karaoke NaN throws, preset no-echo', () => {
    const ctx = { measureText: (s: string) => ({ width: s.length * 10 }) };
    expect(() => wrapCanvasText(ctx as never, `call ${PHONE} guaranteed`, 200))
      .toThrow(/withheld/);
    expect(wrapCanvasText(ctx as never, 'rent paid tonight', 200))
      .toEqual(['rent paid tonight']);
    expect(() => arcCaptionChunks('guaranteed all rights cleared'))
      .toThrow(/withheld/);
    expect(arcCaptionChunks('rent paid tonight')).toEqual(['rent paid tonight']);
    expect(usableAlignedTimings(
      [{ word: 'call', startSec: 0, endSec: 1 },
        { word: PHONE, startSec: 1, endSec: 2 }] as never,
      `call ${PHONE}`,
    )).toBeNull();
    expect(() => karaokeHighlightState(
      [{ startSec: 0, endSec: 1 }], Number.NaN)).toThrow(/unmeasured/);
    expect(karaokeHighlightState([{ startSec: 0.5, endSec: 1 }], 0.2).currentIdx)
      .toBe(-1);
    try {
      canvasCaptionColumn(`call ${PHONE}` as never);
      expect.unreachable();
    } catch (e) { expect(String(e)).not.toContain(PHONE); }
  });
});

describe('batch61 proofSlate + textCardTreatment owner fixes (hunt #5/#6)', () => {
  test('seal/strip reject guarantee/clearance; absurd pacing unmeasured', () => {
    expect(proofSealLabel(
      'approved', 'guaranteed all rights cleared',
      { humanApprovalAttested: true },
    )).toBe('Approved');
    expect(proofSealLabel('evidence', 'n=3')).toBe('Evidence · n=3');
    expect(() => slateStripText([['STATE', 'guaranteed']])).toThrow(RangeError);
    expect(() => slateStripText([['LICENCE', 'all rights cleared']]))
      .toThrow(RangeError);
    expect(slateStripText([['Gate', 'Approval'], ['n=', '3']]))
      .toBe('Gate Approval / n= 3');
    expect(Number.isNaN(pacingTickCount(1e-9))).toBe(true);
    expect(Number.isNaN(pacingTickCount(1e9))).toBe(true);
    expect(pacingTickCount(3)).toBe(10);
    expect(pacingTickCount(0.5)).toBe(24);
    expect(pacingTickCount(60)).toBe(3);
  });

  test('NaN geometry throws; forged tag not corroborated; colour no-echo', () => {
    expect(() => textCardScaledLayout(1080, 1920, Number.NaN)).toThrow(RangeError);
    expect(() => textCardScaleAt(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => textCardRuleFilledSegments(Number.NaN)).toThrow(RangeError);
    expect(textCardScaleAt(0)).toBe(1);
    expect(textCardScaleAt(2)).toBe(1.025); // disclosed finite clamp kept
    expect(isTextCardScene({ visualSourceType: 'text_card' })).toBe(true);
    expect(isCorroboratedTextCardScene({ visualSourceType: 'text_card' }))
      .toBe(false);
    expect(isCorroboratedTextCardScene({
      visualIntent: 'textCard', visualDescription: 'Honest text card',
    })).toBe(true);
    expect(isCorroboratedTextCardScene({
      visualSourceType: 'text_card', fallbackRung: 'text_card',
      visualIntent: 'textCard',
    })).toBe(true);
    try { ffmpegColor(PHONE); expect.unreachable(); } catch (e) {
      expect(String(e)).not.toContain(PHONE);
    }
    expect(ffmpegColor('#C8A165')).toBe('0xC8A165');
  });
});

describe('batch61 soundPlanAudit owner fix (hunt #7)', () => {
  const clean = {
    hasBgm: true, bpm: 70, mood: 'calm', hasVoice: true,
    duckGain: 0.08, arrangeEnvelopeGain: 1, sceneCount: 2,
    soundCueCount: 2, sfxArcCount: 1,
  };
  test('clearance/guarantee note fails every use and is withheld', () => {
    for (const use of ['personal', 'agency'] as const) {
      const r = auditSoundPlan({
        ...clean, bgmLicenceNote: 'all rights cleared',
        bgmLicenceUse: use,
      });
      expect(r.pass).toBe(false);
      expect(r.licenceNote).toBeNull();
      expect(r.licenceCleared).toBe(false);
      noEcho(r);
    }
    const g = auditSoundPlan({
      ...clean, bgmLicenceNote: 'guaranteed licence',
      bgmLicenceUse: 'personal',
    });
    expect(g.pass).toBe(false);
    noEcho(g);
    const ok = auditSoundPlan({
      ...clean, bgmLicenceNote: 'CC0 via workspace library',
      bgmLicenceUse: 'agency',
    });
    expect(ok.pass).toBe(true);
    expect(ok.licenceNote).toBe('CC0 via workspace library');
  });
});

describe('batch61 clearance-copy sweep', () => {
  test('single source covers hunt set; clean fixtures preserved', () => {
    const re = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
    for (const claim of [
      'all rights cleared', 'fully cleared', 'cleared for use',
      'clearance granted', 'licence cleared', 'commercial use allowed',
      'own all rights', 'rights-cleared',
    ]) expect(re.test(claim)).toBe(true);
    for (const cleanText of [
      'Pixabay Content License (Free Commercial Use)',
      'CC-BY 4.0', 'licence verbatim, never cleared',
      'commercial use not cleared',
    ]) expect(hasClearanceClaim(cleanText)).toBe(false);
  });

  test('unified modules now catch widened phrases', () => {
    // eyesAndEars + personalMode carried the narrow 7-phrase copy.
    expect(sanitizeEyesAndEarsText('fully cleared for use')).toBe('');
    expect(sanitizeEyesAndEarsText('clearance granted')).toBe('');
    expect(sanitizeEyesAndEarsText('rent paid tonight')).toBe('rent paid tonight');
    expect(sensitiveEchoHit('clearance granted')).toBe(true);
    expect(licenceNoteEcho('fully cleared')).toContain('withheld');
    expect(licenceNoteEcho('CC-BY 4.0')).toBe('CC-BY 4.0');
  });

  test('broader local semantics deliberately not unified', () => {
    // mediaSourcing provenance: royalty-free still withholds as a
    // claim label even though the shared pattern does not carry it.
    expect(hasClearanceClaim('royalty-free')).toBe(false);
    expect(normalizeLicenceLabel('royalty-free guaranteed'))
      .not.toContain('guaranteed');
  });
});
