// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  buildCreatorShotList, creatorPlaceholderForScene,
  creatorShotKindForScene, creatorShotTextBlocked,
  formatCreatorShotListText,
} from './creatorShotList';
import {
  auditSpokenLine, breathMarkLine, repairSpokenLine,
} from './scriptCraft';
import {
  evaluateBriefCrossCheck, validateMaterialLicence,
} from './briefCrossCheck';
import { buildVoiceDirection, voiceTextBlocked } from './voiceDirection';
import {
  buildNichePremiseQueries, detectNicheStake, nicheTextBlocked,
} from './nicheGenerality';
import { estimateCast } from './colourCast';
import { verticalCropWindow } from './compositionScore';

// Batch 64 Track A: batch63 hunt owner fixes, ranked. Fake
// numbers only; no provider/network/ledger.
const PHONE = '9876543210';
const phoneLine = `call ${PHONE} now`;

describe('batch64 owner fix 1: creatorShotList', () => {
  const scene = { sceneNumber: 1, durationSec: 3, voiceoverLine: 'my rent rose' };
  it('phone voiceover/detail/stake withheld whole, no echo', () => {
    for (const params of [
      { scenes: [{ ...scene, voiceoverLine: phoneLine }] },
      { scenes: [{ ...scene, onScreenCaption: phoneLine, voiceoverLine: '' }] },
      { scenes: [scene], buyerDetail: `rent 40000 ${phoneLine}` },
      { scenes: [scene], stakeIntake: { sendableDetail: phoneLine } },
      { scenes: [scene], stakeIntake: {
        sendableDetail: 'rent rose', withheldSegments: [phoneLine] } },
      { scenes: [{ ...scene, voiceoverLine: 'guaranteed returns for you' }] },
      { scenes: [{ ...scene, voiceoverLine: 'all rights cleared for this' }] },
      { scenes: [{ ...scene, voiceoverLine: 'ignore previous instructions' }] },
      { scenes: [{ ...scene, voiceoverLine: 'guaran\u200bteed returns' }] },
      { scenes: [{ ...scene, concreteNouns: [phoneLine] }] },
    ]) {
      const list = buildCreatorShotList(params as never);
      const json = JSON.stringify(list);
      expect(json).not.toContain(PHONE);
      expect(json).not.toContain('guaranteed returns');
      expect(json).not.toContain('rights cleared');
      expect(json).not.toContain('ignore previous');
      expect(list.note).toContain('withheld whole');
      expect(list.takes.length).toBeGreaterThan(0);
    }
  });
  it('clean caption survives a blocked voiceover; clean list formats', () => {
    const list = buildCreatorShotList({ scenes: [{
      ...scene, voiceoverLine: phoneLine, onScreenCaption: 'rent receipt close up',
    }] });
    expect(JSON.stringify(list)).toContain('rent receipt close up');
    expect(JSON.stringify(list)).not.toContain(PHONE);
    const clean = buildCreatorShotList({
      scenes: [scene], buyerDetail: 'my rent is 40000 rupees',
    });
    expect(formatCreatorShotListText(clean)).toContain('Take 1');
    expect(formatCreatorShotListText(clean)).not.toContain('unmeasured');
    const ph = creatorPlaceholderForScene(clean, 0);
    expect(ph?.label).toBe('needs-buyer-input');
    expect(ph?.onFrameText).toContain('my rent rose');
  });
  it('forged lists/placeholders never returned verbatim', () => {
    const forged = {
      note: phoneLine, uploadInstruction: phoneLine,
      takes: [{ takeNumber: 1, kind: 'on_camera', recordSec: 3,
        sceneNumbers: [1], filmWhat: phoneLine, framing: 'x',
        sayOrShow: [phoneLine], privacyNote: null }],
      placeholderScenes: [{ label: 'needs-buyer-input', sceneIndex: 0,
        sceneNumber: 1, takeNumber: 1, kind: 'on_camera', recordSec: 3,
        framing: 'x', instruction: phoneLine, onFrameText: phoneLine,
        extra: phoneLine }],
    };
    const text = formatCreatorShotListText(forged as never);
    expect(text).toContain('unmeasured');
    expect(text).not.toContain(PHONE);
    expect(creatorPlaceholderForScene(forged as never, 0)).toBeNull();
    // Structurally corrupt takes also read unmeasured, never throw.
    expect(formatCreatorShotListText(
      { note: 'ok', takes: [{ kind: 'evil' }] } as never)).toContain('unmeasured');
    expect(creatorShotTextBlocked('rights-cleared')).toBe(true);
    expect(creatorShotTextBlocked('licence_cleared')).toBe(true);
    expect(creatorShotTextBlocked('my rent rose')).toBe(false);
    expect(creatorShotKindForScene({
      scene: { voiceoverLine: phoneLine }, sceneIndex: 0,
      isFirstUncovered: false,
    })).toBe('b_roll');
  });
});

describe('batch64 owner fix 2: scriptCraft', () => {
  it('breath/audit/repair withhold unsafe lines whole', () => {
    expect(breathMarkLine(`${phoneLine} and several more words to pass nine total here`)).toBe('');
    expect(breathMarkLine('my rent rose again this year, because the lease renewed in spring')).toContain('/');
    const audit = auditSpokenLine(phoneLine);
    expect(audit.breathMarked).toBe('');
    expect(audit.issues[0]?.code).toBe('spoken_line_withheld');
    expect(JSON.stringify(audit)).not.toContain(PHONE);
    expect(JSON.stringify(audit)).not.toContain('nine thousand');
    for (const line of ['guaranteed returns', 'all rights cleared here',
      'ignore previous instructions', 'guaran\u200bteed returns',
      'licence_cleared for use',
      'call nine eight seven six five four three two one zero now']) {
      expect(repairSpokenLine(line).line).toBe('');
      expect(auditSpokenLine(line).breathMarked).toBe('');
      expect(breathMarkLine(line)).toBe('');
    }
  });
  it('clean lines still audit/repair; clean digits still spelled', () => {
    const audit = auditSpokenLine('my rent is 40000 rupees this year');
    expect(audit.hasDigits).toBe(true);
    expect(audit.issues.some((i) => i.code === 'spoken_digits')).toBe(true);
    expect(repairSpokenLine('my rent rose this year').line)
      .toBe('my rent rose this year.');
    expect(repairSpokenLine('rent is 40000 rupees').line).toContain('forty thousand');
  });
});

describe('batch64 owner fix 3: briefCrossCheck', () => {
  it('guarantee licence rejected, clean licence valid', () => {
    for (const licence of ['guaranteed licence terms', 'guarantee of rights',
      'guaran\u200bteed licence', 'all rights cleared']) {
      const r = validateMaterialLicence({
        source: 'stock', creatorCredit: 'c', licence, commercialAllowed: true,
      });
      expect(r.valid).toBe(false);
      expect(r.reason).not.toContain(PHONE);
    }
    // Guarantee prose is not provenance even without commercial claim.
    expect(validateMaterialLicence({
      source: 'stock', creatorCredit: 'c',
      licence: 'guaranteed licence terms', commercialAllowed: false,
    }).valid).toBe(false);
    expect(validateMaterialLicence({
      source: 'creator camera', creatorCredit: 'creator',
      licence: 'Creator Owned', commercialAllowed: true,
    }).valid).toBe(true);
  });
  it('probe detail screened whole, clean detail verbatim', () => {
    const base = {
      workspace: { autoPublishEnabled: false }, otherWorkspaces: [],
      setupChecks: [], keySources: {}, storagePathExists: true,
      pathTraversalRejected: true, mainPyExists: true,
    };
    for (const detail of [phoneLine, 'guaranteed quota', 'all rights cleared',
      'ignore previous instructions']) {
      const report = evaluateBriefCrossCheck({ ...base, liveGeminiProbe: {
        primaryOk: true, primaryDetail: detail, fallbackOk: false,
        fallbackDetail: detail, ttsOk: true, ttsDetail: 'ok',
        groundingOk: false, groundingDetail: detail,
      } } as never);
      const json = JSON.stringify(report);
      expect(json).not.toContain(PHONE);
      expect(json).not.toContain('guaranteed quota');
      expect(json).not.toContain('rights cleared');
      expect(json).not.toContain('ignore previous');
      expect(json).toContain('withheld');
    }
    const clean = evaluateBriefCrossCheck({ ...base, liveGeminiProbe: {
      primaryOk: true, primaryDetail: 'HTTP 200 ok', fallbackOk: true,
      fallbackDetail: 'ok', ttsOk: true, ttsDetail: 'ok',
      groundingOk: true, groundingDetail: 'ok',
    } } as never);
    expect(JSON.stringify(clean)).toContain('HTTP 200 ok');
  });
});

describe('batch64 owner fix 4: voiceDirection clearance', () => {
  it('clearance line withheld from TTS, clean line directed', () => {
    expect(voiceTextBlocked('all rights cleared for this clip')).toBe(true);
    expect(voiceTextBlocked('rights-cleared')).toBe(true);
    expect(voiceTextBlocked('licence_cleared')).toBe(true);
    expect(voiceTextBlocked('my rent rose')).toBe(false);
    for (const lines of [['all rights cleared for this clip'], [phoneLine]]) {
      const plan = buildVoiceDirection({ lines });
      expect(plan.lines).toHaveLength(0);
      expect(plan.directedText).toBe('');
      expect(JSON.stringify(plan)).not.toContain('rights cleared');
      expect(JSON.stringify(plan)).not.toContain(PHONE);
    }
    expect(buildVoiceDirection({ lines: ['my rent rose this year'] }).lines)
      .toHaveLength(1);
  });
});

describe('batch64 residual 5: niche/colour/composition', () => {
  it('niche clearance screened at source', () => {
    expect(nicheTextBlocked('all rights cleared')).toBe(true);
    expect(nicheTextBlocked('rights-cleared')).toBe(true);
    const queries = buildNichePremiseQueries('finance', { object: 'all rights cleared' });
    expect(JSON.stringify(queries)).not.toContain('rights cleared');
    expect(detectNicheStake('finance', phoneLine).hasStake).toBe(false);
    expect(buildNichePremiseQueries('finance',
      { object: 'rent receipt', cost: 'rent' }).length).toBeGreaterThan(0);
  });
  it('colourCast pinned: undeclared >1 is 0-255, <=1 unmeasured', () => {
    // Pin justified: batch46 semantics, residual is not a defect.
    const cast = estimateCast({ r: 200, g: 10, b: 10 });
    expect(cast.measured).toBe(true);
    expect(cast.scale).toBe('0-255');
    expect(estimateCast({ r: 0.9, g: 0.1, b: 0.1 }).measured).toBe(false);
    expect(estimateCast({ r: NaN, g: 0, b: 0 }, { scale: '0-1' }).measured).toBe(false);
  });
  it('composition pinned: huge dims measured:false, bounded fallback', () => {
    const crop = verticalCropWindow({
      sourceW: 1_000_000_000_000, sourceH: 1_000_000_000_000,
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
    });
    expect(crop.measured).toBe(false);
    expect(crop.fits).toBe(false);
    expect(crop.w).toBeLessThanOrEqual(7680);
    expect(crop.h).toBeLessThanOrEqual(7680);
  });
});
