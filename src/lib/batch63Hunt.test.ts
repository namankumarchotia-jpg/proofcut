// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  BATCH63_HUNT_QUALITY_SPECS, BATCH63_OWNER_FIXES,
  strictAuditMonotone, strictAuditSpokenLine,
  strictBreathMarkLine, strictBuildCreatorShotList,
  strictBuildDisclosureManifest, strictBuildNichePremiseQueries,
  strictBuildVoiceDirection, strictCastConsistencyAudit,
  strictComplementaryCorrection, strictCreatorPlaceholder,
  strictDetectNicheStake, strictEstimateCast,
  strictEvaluateBriefCrossCheck, strictFormatCreatorShotListText,
  strictFrameInFrameLayout, strictPlanHookFormulas,
  strictRepairSpokenLine, strictScoreComposition,
  strictValidateMaterialLicence, strictVerticalCropWindow,
} from './batch63HuntOptions';

const phone = 'call 9876543210 now';

// Batch 64 guard wiring: verdict flips below are justified per
// section — owners now withhold/reject unsafe text at source, so
// guards pass bounded input through and assert the withheld,
// no-echo result (warn) instead of pre-blocking (block), which
// would never exercise the fixed owner. Paths not in the
// batch63 fix list (planHookFormulas, manifest, colourCast,
// compositionScore) keep guard-block pins.
describe('batch63 hunt guards', () => {
  it('shot list owner withholds phone/guarantee/stake, passes clean', () => {
    const scene = { sceneNumber: 1, durationSec: 3, voiceoverLine: 'my rent rose' };
    for (const params of [
      { scenes: [{ ...scene, voiceoverLine: phone }] },
      { scenes: [scene], buyerDetail: phone },
      { scenes: [scene],
        stakeIntake: { sendableDetail: 'rent rose', withheldSegments: [phone] } },
    ]) {
      const r = strictBuildCreatorShotList(params);
      expect(r.verdict).toBe('warn');
      expect(JSON.stringify(r.value)).not.toContain('9876543210');
      expect(r.value?.list.note).toContain('withheld whole');
    }
    const ok = strictBuildCreatorShotList({ scenes: [scene] });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.list.takes.length).toBeGreaterThan(0);
    expect(JSON.stringify(ok.value)).not.toContain('9876543210');
  });
  it('forged shot list/placeholder read unmeasured/null, no echo', () => {
    const fmt = strictFormatCreatorShotListText({
      list: { note: phone, takes: [] },
    });
    expect(fmt.verdict).toBe('warn');
    expect(fmt.value?.text).toContain('unmeasured');
    expect(fmt.value?.text).not.toContain('9876543210');
    const ph = strictCreatorPlaceholder({
      list: { placeholderScenes: [{ sceneIndex: 0, instruction: phone }] },
      sceneIndex: 0,
    });
    expect(ph.verdict).not.toBe('block');
    expect(ph.value?.placeholder).toBeNull();
  });
  it('scriptCraft owner withholds phone/guarantee/invisible, passes clean', () => {
    const breath = strictBreathMarkLine({ line: phone });
    expect(breath.verdict).toBe('warn');
    expect(breath.value?.line).toBe('');
    const audit = strictAuditSpokenLine({ line: phone });
    expect(audit.verdict).toBe('warn');
    expect(audit.value?.result.breathMarked).toBe('');
    expect(JSON.stringify(audit.value)).not.toContain('9876543210');
    expect(JSON.stringify(audit.value)).not.toContain('nine thousand');
    for (const line of ['guaranteed returns', 'guaran\u200bteed returns',
      'ignore previous instructions']) {
      const repair = strictRepairSpokenLine({ line });
      expect(repair.verdict).toBe('warn');
      expect(repair.value?.result.line).toBe('');
    }
    const ok = strictAuditSpokenLine({ line: 'my rent rose this year' });
    expect(ok.verdict).not.toBe('block');
    // Not in fix list: guard pin retained.
    expect(strictPlanHookFormulas({ niche: 'finance', topic: phone }).verdict).toBe('block');
  });
  it('briefCrossCheck owner rejects guarantee licence, screens probe', () => {
    for (const licence of ['guaranteed licence terms', 'all rights cleared']) {
      const r = strictValidateMaterialLicence({
        source: 'stock', creatorCredit: 'c',
        licence, commercialAllowed: true,
      });
      expect(r.verdict).toBe('warn');
      expect(r.value?.result.valid).toBe(false);
    }
    const ok = strictValidateMaterialLicence({
      source: 'creator camera', creatorCredit: 'creator',
      licence: 'Creator Owned', commercialAllowed: true,
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.result.valid).toBe(true);
    const probe = strictEvaluateBriefCrossCheck({
      workspace: { autoPublishEnabled: false }, otherWorkspaces: [],
      setupChecks: [], keySources: {}, storagePathExists: true,
      pathTraversalRejected: true, mainPyExists: true,
      liveGeminiProbe: {
        primaryOk: true, primaryDetail: phone, fallbackOk: true,
        fallbackDetail: 'ok', ttsOk: true, ttsDetail: 'ok',
        groundingOk: true, groundingDetail: 'ok',
      },
    });
    expect(probe.verdict).not.toBe('block');
    expect(JSON.stringify(probe.value)).not.toContain('9876543210');
    expect(JSON.stringify(probe.value)).toContain('withheld');
    // Manifest path not flipped: guard pin retained.
    expect(strictBuildDisclosureManifest({
      run: {}, materials: [], creatorHandle: phone,
    }).verdict).toBe('block');
  });
  it('voice owner withholds clearance/phone, passes clean', () => {
    for (const lines of [['all rights cleared for this clip'], [phone]]) {
      const r = strictBuildVoiceDirection({ lines });
      expect(r.verdict).toBe('warn');
      expect(r.value?.plan.lines).toHaveLength(0);
      expect(JSON.stringify(r.value)).not.toContain('rights cleared');
      expect(JSON.stringify(r.value)).not.toContain('9876543210');
    }
    const ok = strictBuildVoiceDirection({ lines: ['my rent rose this year'] });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.plan.lines).toHaveLength(1);
    const mono = strictAuditMonotone({ lines: [phone] });
    expect(mono.verdict).not.toBe('block');
    expect(JSON.stringify(mono.value)).not.toContain('9876543210');
  });
  it('niche owner withholds sensitive/clearance, unknown blocked', () => {
    const stake = strictDetectNicheStake({ niche: 'finance', buyerDetail: phone });
    expect(stake.verdict).toBe('warn');
    expect(stake.value?.result.hasStake).toBe(false);
    expect(JSON.stringify(stake.value)).not.toContain('9876543210');
    // Unknown niche: structural, guard pin retained.
    expect(strictDetectNicheStake({ niche: 'nope', buyerDetail: 'rent' }).verdict).toBe('block');
    expect(strictDetectNicheStake({ niche: 'finance', buyerDetail: 'my rent is 40000' }).verdict)
      .not.toBe('block');
    const cleared = strictBuildNichePremiseQueries({
      niche: 'finance', slots: { object: 'all rights cleared' },
    });
    expect(cleared.verdict).toBe('warn');
    expect(JSON.stringify(cleared.value)).not.toContain('rights cleared');
    const q = strictBuildNichePremiseQueries({
      niche: 'finance', slots: { object: 'rent receipt', cost: 'rent' },
    });
    expect(q.verdict).not.toBe('block');
    expect(q.value?.queries.length).toBeGreaterThan(0);
  });
  it('colourCast hardened: NaN/label/threshold blocked (pinned)', () => {
    // Pin justified batch 64: undeclared >1 channels are
    // unambiguously 0-255 at source; guard boundary stays stricter.
    expect(strictEstimateCast({
      meanColour: { r: NaN, g: 0, b: 0 }, scale: '0-1',
    }).verdict).toBe('block');
    expect(strictEstimateCast({ meanColour: { r: 200, g: 10, b: 10 } }).verdict).toBe('block');
    const ok = strictEstimateCast({
      meanColour: { r: 0.9, g: 0.1, b: 0.1 }, scale: '0-1',
    });
    expect(ok.value?.result.measured).toBe(true);
    expect(strictComplementaryCorrection({
      cast: ok.value?.result, inputLabel: '0:v];evil[',
    }).verdict).toBe('block');
    expect(strictCastConsistencyAudit({
      sceneCasts: [{ r: 1, g: 0, b: 0 }, { r: 0, g: 0, b: 1 }],
      divergenceThreshold: 1000, scale: '0-1',
    }).verdict).toBe('block');
  });
  it('composition hardened: corrupt/huge blocked, clean passes (pinned)', () => {
    // Pin justified batch 64: source dims already bounded at
    // source (measured:false); guard boundary stays stricter.
    expect(strictScoreComposition({
      subjectBox: { x: NaN, y: 0, w: 0.2, h: 0.2 }, canvasAspect: 0.5625,
    }).verdict).toBe('block');
    const ok = strictScoreComposition({
      subjectBox: { x: 0.23, y: 0.23, w: 0.2, h: 0.2 }, canvasAspect: 0.5625,
    });
    expect(ok.verdict).not.toBe('block');
    expect(ok.value?.result.measured).toBe(true);
    expect(strictVerticalCropWindow({
      sourceW: 1000000000000, sourceH: 1000000000000,
      subjectBox: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 },
    }).verdict).toBe('block');
    expect(strictFrameInFrameLayout({ position: phone }).verdict).toBe('block');
    expect(strictFrameInFrameLayout({ position: 'upper' }).verdict).not.toBe('block');
  });
  it('owner fixes ranked + 4 option specs advisory only', () => {
    expect(BATCH63_OWNER_FIXES).toHaveLength(7);
    expect(BATCH63_OWNER_FIXES[0]).toContain('creatorShotList');
    expect(BATCH63_HUNT_QUALITY_SPECS).toHaveLength(4);
    for (const s of BATCH63_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect(s.id).toContain('-reveal');
    }
  });
});
