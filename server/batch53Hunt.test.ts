// Batch 53 hunt: strict guards + option names only. In-memory,
// fake numbers; no ledger/store/data, no provider/network calls.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  BATCH53_HUNT_QUALITY_SPECS, BATCH53_OWNER_FIXES,
  strictAuditFailureFloor, strictAuditVisualEvidence,
  strictBuildAfterEffects, strictBuildPremiereXml,
  strictCoerceCritiqueScore, strictCritiqueScoreKeys,
  strictEnforceFailureFloor, strictEstimateBeatTimings,
  strictNormalizeCritique, strictNormalizeStage2, strictParseModelJson,
  strictPlanHookFormulas, strictRunHookTournament,
  strictSanitizeVisualEvidence, strictScoreHookCandidate,
  strictValidatePanelCells, strictWorstQuartile, strictXmlEscape,
} from './batch53HuntOptions';
import { AVERAGE_PANEL_CELLS } from '../src/lib/averagePanel';
import { VISUAL_EVIDENCE_VERSION } from '../src/lib/visualEvidence';

const PHONE = '9876543210';
const cand = (id: string) => ({
  id, text: 'My savings sat idle for a year', family: 'specific_stake',
  firstSpokenLine: 'My savings sat idle while prices rose',
  firstVisualDescription: 'hands open a notebook on a desk',
});
const timeline = {
  title: 'Savings check', fps: 30, width: 1080, height: 1920,
  clips: [{ id: 'c1', name: 'notebook', startSec: 0, durationSec: 5 }],
};

describe('batch53 hunt strict guards', () => {
  test('providerOutputRepair', () => {
    expect(strictParseModelJson({ raw: '{"hook":"savings sat idle"}' }).verdict).toBe('pass');
    expect(strictParseModelJson({ raw: '{"__proto__":{"x":1}}' }).verdict).toBe('block');
    expect(strictParseModelJson({ raw: `{"hook":"call ${PHONE}"}` }).verdict).toBe('block');
    expect(strictNormalizeStage2({ raw: { hook: `call ${PHONE} guaranteed` } }).verdict).toBe('block');
    expect(strictNormalizeCritique({ raw: { strangerSummary: `call ${PHONE}` } }).verdict).toBe('block');
    expect(strictCoerceCritiqueScore({ value: 9 }).value?.score).toBe(9);
    expect(strictCoerceCritiqueScore({ value: 99 }).verdict).toBe('block');
    expect(strictCritiqueScoreKeys().verdict).toBe('pass');
  });
  test('hookTournament', () => {
    expect(strictScoreHookCandidate({ candidate: cand('h1') }).value?.scored).toBeTruthy();
    expect(strictScoreHookCandidate({
      candidate: { ...cand('h1'), firstSpokenLine: `call ${PHONE} now` },
    }).verdict).toBe('block');
    expect(strictScoreHookCandidate({
      candidate: { ...cand('h1'), text: 'I saved a fortune guaranteed' },
    }).verdict).toBe('block');
    expect(strictRunHookTournament({ candidates: [cand('a')] }).verdict).toBe('block');
    expect(strictRunHookTournament({
      candidates: [cand('a'), cand('b'), cand('c')],
    }).value?.result.winner).toBeTruthy();
  });
  test('timelineExport', () => {
    expect(strictBuildPremiereXml({ input: timeline }).value?.xml).toContain('<xmeml');
    expect(strictBuildPremiereXml({
      input: { ...timeline, title: `call ${PHONE}` },
    }).verdict).toBe('block');
    expect(strictBuildPremiereXml({
      input: { ...timeline, clips: [] },
    }).verdict).toBe('block');
    expect(strictBuildAfterEffects({ input: timeline }).value?.script).toContain('After Effects');
    expect(strictXmlEscape({ value: 'a<b' }).value?.text).toBe('a&lt;b');
    expect(strictXmlEscape({ value: PHONE }).verdict).toBe('block');
  });
  test('failureFloor', () => {
    const run = {
      hook: 'savings sat idle',
      scene1: { voiceoverLine: 'a', onScreenCaption: 'b', visualDescription: 'c' },
      scenes: [{ durationSec: 5, visualKind: 'creator_take', caption: 'hi' }],
      bgm: { present: false, silenceByDesign: true, silenceDisclosed: true },
      stance: { verdictLines: 4, totalLines: 5 },
      durationSec: 30,
    };
    expect(strictAuditFailureFloor({ run }).value?.audit).toBeTruthy();
    expect(strictAuditFailureFloor({ run: {} }).verdict).toBe('block');
    expect(strictEnforceFailureFloor({ audit: { floorMet: true } }).verdict).toBe('block');
  });
  test('visualEvidence', () => {
    const ev = {
      version: VISUAL_EVIDENCE_VERSION, measuredAt: '2026-12-14T00:00:00Z',
      source: 'none', method: 'no measurement', subjectBox: null,
      canvasAspect: null, meanColour: null, typeBasePx: null,
      layoutRects: null, captionBand: null, scenesFingerprint: null,
      unmeasured: ['subjectBox'], disclosure: 'unmeasured, disclosed',
    };
    expect(strictSanitizeVisualEvidence({ raw: ev }).verdict).not.toBe('block');
    expect(strictSanitizeVisualEvidence({
      raw: { ...ev, method: `call ${PHONE}` },
    }).verdict).toBe('block');
    expect(strictAuditVisualEvidence({
      evidence: { version: VISUAL_EVIDENCE_VERSION, source: 'caller_measured' },
    }).verdict).toBe('block');
  });
  test('scriptCraft', () => {
    expect(strictEstimateBeatTimings({
      beats: [{ role: 'hook', text: 'savings sat idle' }],
    }).value?.timings.length).toBe(1);
    expect(strictEstimateBeatTimings({
      beats: [{ role: 'hook', text: 'x'.repeat(5000) }],
    }).verdict).toBe('block');
    expect(strictPlanHookFormulas({
      input: { topic: `call ${PHONE}` },
    }).verdict).toBe('block');
  });
  test('averagePanel', () => {
    expect(strictValidatePanelCells({ cells: AVERAGE_PANEL_CELLS }).value?.problems).toEqual([]);
    expect(strictValidatePanelCells({ cells: [] }).value?.problems.length).toBeGreaterThan(0);
    expect(strictWorstQuartile({ values: [4, 5, 6, 7] }).value?.result).toBeTruthy();
    expect(strictWorstQuartile({ values: [99] }).verdict).toBe('block');
  });
  test('owner fixes + specs', () => {
    expect(BATCH53_OWNER_FIXES.length).toBe(7);
    expect(BATCH53_OWNER_FIXES[0]).toContain('providerOutputRepair');
    expect(BATCH53_HUNT_QUALITY_SPECS.length).toBe(4);
    for (const s of BATCH53_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
    }
  });
});
