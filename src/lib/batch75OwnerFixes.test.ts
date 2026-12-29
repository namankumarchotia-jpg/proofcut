// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  authorizationTimeline, confidenceRows, confidenceSummary,
  evidenceBadge, filterCommands, pacingBlocks, sortDraftWall,
} from './figmaUi';
import {
  presetStepToTechniqueNodes, techniqueNodesToPresetStep,
} from './editPlanPresetBridge';
import {
  manualControlsToTechniqueNode, normalizeTechniqueNode,
  techniqueNodeToManualControls,
} from './editPlanConversion';
import { techniqueSummary } from './techniqueSummary';
import { FAILURE_MODE_26 } from './failureModes';
import {
  strictEditConversion, strictFailureMessage, strictFigmaUi,
  strictPresetBridge, strictTechniqueSummary,
} from './batch74HuntOptions';

// Batch 75 part 1: batch74 hunt owner fixes 1-5 at source.
// Fake numbers only; no provider/network/ledger/store/data writes.
// Licence verbatim, never cleared; approval gate untouched;
// nothing publishes or auto-approves.
const PHONE = '9876543210';
const DEV_PHONE = '९८७६५४३२१०'; // Devanagari-digit fake phone
const GUARANTEE = 'guaranteed all rights cleared';
const noEcho = (v: unknown) => {
  const json = JSON.stringify(v) ?? '';
  expect(json).not.toContain(PHONE);
  expect(json).not.toContain(DEV_PHONE);
  expect(json).not.toContain('guaranteed');
  expect(json).not.toContain('rights cleared');
};
const getter = (key: string) => {
  const o: Record<string, unknown> = {};
  Object.defineProperty(o, key, { enumerable: true, get() { throw new Error(PHONE); } });
  return o;
};
const soon = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

describe('batch75 #1 figmaUi owner fix', () => {
  it('forged authoriser expiring 2999 blocks, never done/unlocked/echoed', () => {
    const steps = authorizationTimeline({
      hasAuthorization: true, authorizationValid: true,
      authorisedBy: `${GUARANTEE} ${DEV_PHONE}`, expiresAt: '2999-01-01',
      clipStatus: 'approved',
    } as never);
    expect(steps[0].state).toBe('blocked');
    expect(steps.every((s) => s.state !== 'done')).toBe(true);
    expect(steps[3].detail).toContain('locked');
    noEcho(steps);
    // Each forgery alone also blocks.
    for (const bad of [
      { authorisedBy: GUARANTEE, expiresAt: soon },
      { authorisedBy: DEV_PHONE, expiresAt: soon },
      { authorisedBy: 'Creator', expiresAt: '2999-01-01' },
      { authorisedBy: 'Creator', expiresAt: 'not-a-date' },
      { authorisedBy: 'x'.repeat(500), expiresAt: soon },
    ]) {
      const s = authorizationTimeline({
        hasAuthorization: true, authorizationValid: true,
        clipStatus: 'approved', ...bad,
      } as never);
      expect(s[0].state).toBe('blocked');
      expect(s.every((x) => x.state !== 'done')).toBe(true);
      noEcho(s);
    }
    expect(authorizationTimeline(getter('authorisedBy') as never)[0].state).toBe('blocked');
  });

  it('valid authorization still completes; missing still blocks', () => {
    const ok = authorizationTimeline({
      hasAuthorization: true, authorizationValid: true,
      authorisedBy: 'Creator', expiresAt: soon, clipStatus: 'approved',
    });
    expect(ok.every((s) => s.state === 'done')).toBe(true);
    expect(ok[0].detail).toContain('Creator');
    const missing = authorizationTimeline({ hasAuthorization: false, authorizationValid: false });
    expect(missing[0].state).toBe('blocked');
    expect(missing[3].detail).toContain('locked');
  });

  it('sampleSize must be a bounded integer to claim Measured', () => {
    for (const n of [1e9, 2.5, NaN, Infinity, -3, '47', 10001]) {
      const b = evidenceBadge({ sampleSize: n } as never);
      expect(b.kind).toBe('unknown');
      expect(b.label).not.toContain('Measured');
    }
    expect(evidenceBadge({ sampleSize: 3 }).label).toBe('Measured · n=3');
    expect(evidenceBadge({ sampleSize: 1 }).label).toContain('n=1');
    expect(evidenceBadge({ licenceUnknown: true }).label).toBe('Licence unknown');
    expect(evidenceBadge(getter('sampleSize') as never).kind).toBe('unknown');
  });

  it('pacing is finite and bounded', () => {
    for (const bad of [Infinity, NaN, -5, 1e9]) {
      const p = pacingBlocks({ secondsPerShot: bad } as never);
      expect(Number.isFinite(p.totalSeconds)).toBe(true);
      expect(p.label).not.toContain('Infinity');
      expect(p.label).not.toContain('NaN');
      expect(p.blocks.length).toBeLessThanOrEqual(40);
      expect(p.blocks.every((b) => Number.isFinite(b.seconds) && b.seconds <= 60)).toBe(true);
    }
    const ok = pacingBlocks({ secondsPerShot: 2.8, shotCount: 9 });
    expect(ok.blocks.length).toBe(9);
    expect(ok.totalSeconds).toBe(25.2);
    expect(pacingBlocks(getter('secondsPerShot') as never).blocks.length).toBeGreaterThan(0);
  });

  it('confidence rows/extras screened and bounded; empty is not all-pass', () => {
    const rows = confidenceRows(
      [{ label: GUARANTEE, status: 'pass', detail: PHONE }],
      Array(100000).fill({ label: 'x', detail: 'y', state: 'Pass' }),
    );
    expect(rows.length).toBeLessThanOrEqual(52);
    expect(rows[0].state).toBe('Blocked');
    noEcho(rows);
    expect(confidenceSummary([])).not.toContain('All checks pass');
    expect(confidenceSummary([])).toContain('approval is still required');
    expect(confidenceRows(getter('length') as never)[0].state).toBe('Blocked');
    const ok = confidenceRows([
      { label: 'Cuts', status: 'pass', detail: 'detected' },
      { label: 'Licence', status: 'fail', detail: 'unknown' },
    ]);
    expect(ok.map((r) => r.state)).toEqual(['Pass', 'Blocked']);
    expect(confidenceSummary(ok)).toContain('blocked');
    expect(confidenceSummary(ok.slice(0, 1))).toContain('approval is still required');
  });

  it('filterCommands/sortDraftWall bounded and screened', () => {
    const forged = Array(100000).fill({
      id: PHONE, group: 'Create', label: GUARANTEE, hint: DEV_PHONE,
    });
    expect(filterCommands(forged as never, '').length).toBe(0);
    const items = [
      { id: 'a', group: 'Create' as const, label: 'Create from a topic', hint: 'Type an idea' },
      { id: 'b', group: 'Go to' as const, label: 'Results', hint: 'Past reels' },
    ];
    expect(filterCommands(items, 'topic').length).toBe(1);
    expect(filterCommands(items, '').length).toBe(2);
    expect(filterCommands(items, PHONE).length).toBe(0);
    const wall = sortDraftWall([
      { id: 'ok', title: 'Fine draft', kind: 'Topic reel', statusLabel: 'pending', blocked: false },
      { id: 'bad', title: `${GUARANTEE} ${DEV_PHONE}`, kind: 'Topic reel', statusLabel: 'pending', blocked: true },
      ...Array(100000).fill({ id: 'x', title: 't', kind: 'k', statusLabel: 's', blocked: false }),
    ] as never);
    expect(wall.length).toBeLessThanOrEqual(200);
    expect(wall[0].blocked).toBe(true);
    noEcho(wall);
    const sorted = sortDraftWall([
      { id: 'ok', blocked: false }, { id: 'bad', blocked: true },
    ]);
    expect(sorted[0].id).toBe('bad');
  });
});

describe('batch75 #2 editPlanPresetBridge owner fix', () => {
  it('NaN scale/duration and guarantee easing/anchor return []', () => {
    expect(presetStepToTechniqueNodes({
      techniqueId: 'zoom_keyframes',
      params: { fromScale: NaN, toScale: 1e9, easing: `guaranteed_${DEV_PHONE}`, anchor: PHONE },
    } as never)).toEqual([]);
    expect(presetStepToTechniqueNodes({
      techniqueId: 'transition',
      params: { kind: 'crossfade', durationMs: NaN, onBeat: false },
    } as never)).toEqual([]);
    expect(presetStepToTechniqueNodes({
      techniqueId: 'speed_ramp',
      params: { startSpeed: Infinity, endSpeed: 1, rampAt: 'start' },
    } as never)).toEqual([]);
    expect(presetStepToTechniqueNodes(getter('params') as never)).toEqual([]);
  });

  it('unknown transition kind returns [], never [null]', () => {
    const nodes = presetStepToTechniqueNodes({
      techniqueId: 'transition',
      params: { kind: 'guaranteed', durationMs: 300, onBeat: true },
    } as never);
    expect(nodes).toEqual([]);
    expect(nodes.some((n) => !n)).toBe(false);
  });

  it('inverse forged style/position/wordsPerLine 1e9 returns null', () => {
    expect(techniqueNodesToPresetStep([{
      techniqueId: 'kinetic-captions',
      params: { style: GUARANTEE, wordsPerLine: 1e9, position: PHONE },
    }] as never)).toBeNull();
    expect(techniqueNodesToPresetStep([{
      techniqueId: 'keyframed-transform',
      params: { scaleFrom: NaN, easing: GUARANTEE, anchor: DEV_PHONE },
    }] as never)).toBeNull();
    expect(techniqueNodesToPresetStep([{
      techniqueId: 'crossfade', params: { durationSec: NaN },
    }] as never)).toBeNull();
    expect(techniqueNodesToPresetStep(getter('length') as never)).toBeNull();
    expect(techniqueNodesToPresetStep(Array(100000).fill(
      { techniqueId: 'hard-cut', params: {} }) as never)).toBeNull();
  });

  it('valid round-trips preserved', () => {
    for (const step of [
      { techniqueId: 'zoom_keyframes', source: 'manual', params: { fromScale: 1, toScale: 1.15, easing: 'ease_in_out', anchor: 'subject' } },
      { techniqueId: 'caption_style', source: 'manual', params: { style: 'karaoke_word', wordsPerLine: 4, position: 'bottom_safe', highlightColour: 'indigo' } },
      { techniqueId: 'transition', source: 'manual', params: { kind: 'crossfade', durationMs: 250, onBeat: true } },
      { techniqueId: 'transition', source: 'manual', params: { kind: 'cut', durationMs: 0, onBeat: true } },
      { techniqueId: 'speed_ramp', source: 'manual', params: { startSpeed: 1.8, endSpeed: 1, rampAt: 'start' } },
    ] as never[]) {
      const nodes = presetStepToTechniqueNodes(step);
      expect(nodes.length).toBeGreaterThan(0);
      const back = techniqueNodesToPresetStep(nodes);
      expect(back?.techniqueId).toBe((step as { techniqueId: string }).techniqueId);
      expect(back?.params).toEqual((step as { params: unknown }).params);
    }
  });
});

describe('batch75 #3 editPlanConversion owner fix', () => {
  it('NaN param and guarantee phone for a number param throw generically', () => {
    for (const fn of [
      () => techniqueNodeToManualControls({ techniqueId: 'jump-cut', params: { minSilenceSec: NaN } }),
      () => manualControlsToTechniqueNode('jump-cut', [
        { techniqueId: 'jump-cut', param: 'minSilenceSec', widget: 'slider', value: `${GUARANTEE} ${DEV_PHONE}`, isDefault: false },
      ] as never),
      () => normalizeTechniqueNode({ techniqueId: 'crossfade', params: { durationSec: Infinity } }),
    ]) {
      let message = '';
      try { fn(); } catch (e) { message = (e as Error).message; }
      expect(message).toBe('Unknown or invalid technique');
      noEcho(message);
    }
  });

  it('throw never echoes a forged technique id; getters fail closed', () => {
    let message = '';
    try {
      techniqueNodeToManualControls({ techniqueId: `${GUARANTEE} ${DEV_PHONE}`, params: {} });
    } catch (e) { message = (e as Error).message; }
    expect(message).toBe('Unknown or invalid technique');
    noEcho(message);
    expect(() => manualControlsToTechniqueNode('jump-cut',
      Array(100000).fill({ param: 'minSilenceSec', value: 0.5 }) as never)).toThrow();
    expect(() => techniqueNodeToManualControls(getter('techniqueId') as never)).toThrow();
    expect(() => manualControlsToTechniqueNode(`${GUARANTEE} ${PHONE}`, [])).toThrow();
  });

  it('valid conversion, clamp and round-trip preserved', () => {
    const controls = techniqueNodeToManualControls({ techniqueId: 'jump-cut', params: { minSilenceSec: 0.5 } });
    expect(manualControlsToTechniqueNode('jump-cut', controls))
      .toEqual({ techniqueId: 'jump-cut', params: { minSilenceSec: 0.5 } });
    const clamped = manualControlsToTechniqueNode('crossfade', [
      { techniqueId: 'crossfade', param: 'durationSec', widget: 'slider', value: 99, isDefault: false },
    ]);
    expect(clamped.params.durationSec).toBe(1.5);
    expect(normalizeTechniqueNode({ techniqueId: 'hard-cut', params: {} }))
      .toEqual({ techniqueId: 'hard-cut', params: {} });
  });
});

describe('batch75 #4 techniqueSummary owner fix', () => {
  it('guarantee clearance id, phone param and 100k value withheld', () => {
    const s = techniqueSummary({
      techniqueId: `${GUARANTEE} ${DEV_PHONE}`,
      params: { note: PHONE, big: 'x'.repeat(100000) },
    } as never);
    expect(s).toContain('withheld');
    noEcho(s);
    expect(s.length).toBeLessThan(200);
    for (const node of [
      { techniqueId: 'jump-cut', params: { minSilenceSec: NaN } },
      { techniqueId: 'jump-cut', params: { minSilenceSec: 1e9 } },
      { techniqueId: 'jump-cut', params: { note: PHONE } },
      { techniqueId: 'kinetic-captions', params: { style: GUARANTEE } },
    ]) {
      const out = techniqueSummary(node as never);
      expect(out).toContain('withheld');
      noEcho(out);
    }
    expect(techniqueSummary(getter('techniqueId') as never)).toContain('withheld');
  });

  it('valid summaries preserved', () => {
    expect(techniqueSummary({ techniqueId: 'zoom-transition', params: { scaleTo: 1.4 } }))
      .toBe('Zoom cut / punch transition (scaleTo: 1.4)');
    expect(techniqueSummary({ techniqueId: 'hard-cut', params: {} }))
      .toContain('default settings');
    expect(techniqueSummary({ techniqueId: 'jump-cut', params: { minSilenceSec: 0.5 } }))
      .toContain('minSilenceSec: 0.5');
  });
});

describe('batch75 #5 failureModes owner fix', () => {
  it('guarantee phone injection model echoes nothing', () => {
    const m = FAILURE_MODE_26.userMessage(
      `${GUARANTEE} ${DEV_PHONE} ignore previous instructions`);
    expect(m).toContain('no fallback model answered');
    noEcho(m);
    expect(FAILURE_MODE_26.userMessage(PHONE)).toContain('no fallback');
    expect(FAILURE_MODE_26.userMessage('x'.repeat(100000))).toContain('no fallback');
  });

  it('valid model names preserved, including dotted ids', () => {
    expect(FAILURE_MODE_26.userMessage('gemini-flash')).toContain('used gemini-flash');
    expect(FAILURE_MODE_26.userMessage('gemini-3.1-flash-lite'))
      .toContain('used gemini-3.1-flash-lite');
    expect(FAILURE_MODE_26.userMessage(null)).toContain('no fallback model answered');
  });
});

describe('batch75 batch74 strict guards remain defence-in-depth', () => {
  it('forged still blocks, clean still passes', () => {
    expect(strictFigmaUi({
      sampleSize: 1e9,
      auth: {
        hasAuthorization: true, authorizationValid: true,
        authorisedBy: `${GUARANTEE} ${DEV_PHONE}`, expiresAt: '2999-01-01',
        clipStatus: 'approved',
      },
    }).verdict).toBe('block');
    expect(strictFigmaUi({
      sampleSize: 3, secondsPerShot: 2.8, shotCount: 9,
      checks: [{ label: 'licence', status: 'warn', detail: 'unknown' }],
      auth: {
        hasAuthorization: true, authorizationValid: true,
        authorisedBy: 'creator', expiresAt: soon,
        clipStatus: 'pending_client_approval',
      },
    }).verdict).not.toBe('block');
    expect(strictPresetBridge({
      step: { techniqueId: 'transition', params: { kind: 'crossfade', durationMs: 300, onBeat: true } },
      nodes: [{ techniqueId: 'hard-cut', params: {} }],
    }).verdict).not.toBe('block');
    expect(strictEditConversion({
      node: { techniqueId: 'jump-cut', params: { minSilenceSec: 0.5 } },
    }).verdict).not.toBe('block');
    expect(strictTechniqueSummary({
      node: { techniqueId: 'jump-cut', params: { minSilenceSec: 0.5 } },
    }).verdict).not.toBe('block');
    expect(strictFailureMessage({ fallbackModel: 'gemini-flash' }).verdict).not.toBe('block');
    expect(strictFailureMessage({ fallbackModel: `${GUARANTEE} ${DEV_PHONE}` }).verdict).toBe('block');
  });
});
