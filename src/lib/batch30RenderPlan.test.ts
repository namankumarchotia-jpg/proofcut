// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import { auditEditPlanRender, buildRenderPlan } from './batch30RenderPlan';
import { compileEditPlan, type EditPlan } from './editPlan';

const frame = { width: 1080, height: 1920, fps: 25 };
const asset = {
  id: 'logo-1',
  title: 'Brand logo',
  source: 'creator upload',
  licence: 'creator-owned',
};

describe('batch30 render plan: overlay', () => {
  it('clean overlay passes with fragment + licence disclosure', () => {
    const plan = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'overlay', asset, x: 120, y: 320, width: 240, height: 240,
        startSec: 0, endSec: 3,
      }],
    });
    expect(plan.verdict).toBe('pass');
    expect(plan.steps[0].fragment).toContain('overlay=');
    expect(plan.steps[0].licenceDisclosure).toContain('never cleared');
    expect(plan.autoPublish).toBe(false);
  });

  it('NaN placement, off-frame and rail/tray crossings block, no fragment', () => {
    for (const step of [
      { x: Number.NaN, y: 320, width: 240, height: 240 },
      { x: 1000, y: 320, width: 240, height: 240 },
      { x: 760, y: 320, width: 240, height: 240 }, // right rail
      { x: 120, y: 1500, width: 240, height: 240 }, // bottom tray
    ]) {
      const plan = buildRenderPlan({
        frame, durationSec: 10,
        steps: [{ kind: 'overlay', asset, ...step, startSec: 0, endSec: 3 }],
      });
      expect(plan.verdict).toBe('block');
      expect(plan.steps[0].fragment).toBeNull();
    }
  });

  it('caption-band overlap warns; unknown licence blocks agency, warns personal', () => {
    const caption = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'overlay', asset, x: 300, y: 1000, width: 240, height: 240,
        startSec: 0, endSec: 3,
      }],
    });
    expect(caption.verdict).toBe('warn');
    expect(caption.issues.join(' ')).toContain('caption');

    const unknown = { ...asset, licence: 'licence unknown', commercialAllowed: true };
    const agency = buildRenderPlan({
      frame, durationSec: 10, mode: 'agency',
      steps: [{
        kind: 'overlay', asset: unknown, x: 120, y: 320, width: 240, height: 240,
        startSec: 0, endSec: 3,
      }],
    });
    expect(agency.verdict).toBe('block');
    expect(agency.issues.join(' ')).toContain('claim not trusted');

    const personal = buildRenderPlan({
      frame, durationSec: 10, mode: 'personal',
      steps: [{
        kind: 'overlay', asset: unknown, x: 120, y: 320, width: 240, height: 240,
        startSec: 0, endSec: 3,
      }],
    });
    expect(personal.verdict).toBe('warn');
    expect(personal.steps[0].fragment).not.toBeNull();
  });

  it('missing source blocks both modes', () => {
    const plan = buildRenderPlan({
      frame, durationSec: 10, mode: 'personal',
      steps: [{
        kind: 'overlay', asset: { ...asset, source: '' },
        x: 120, y: 320, width: 240, height: 240, startSec: 0, endSec: 3,
      }],
    });
    expect(plan.verdict).toBe('block');
    expect(plan.issues.join(' ')).toContain('provenance unrecorded');
  });
});

describe('batch30 render plan: zoom + speed', () => {
  it('ken burns on a still passes; on video blocks (first-frame freeze)', () => {
    const still = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'zoom', zoomKind: 'ken_burns', sourceKind: 'still',
        scaleFrom: 1, scaleTo: 1.15, startSec: 0, endSec: 3,
      }],
    });
    expect(still.verdict).toBe('pass');
    expect(still.steps[0].fragment).toContain('zoompan');

    const video = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'zoom', zoomKind: 'ken_burns', sourceKind: 'video',
        scaleFrom: 1, scaleTo: 1.15, startSec: 0, endSec: 3,
      }],
    });
    expect(video.verdict).toBe('block');
    expect(video.steps[0].fragment).toBeNull();
  });

  it('zoom out-of-range / NaN focal blocks', () => {
    for (const step of [
      { scaleFrom: 0.8, scaleTo: 1.2 },
      { scaleFrom: 1, scaleTo: 4 },
      { scaleFrom: 1, scaleTo: Number.NaN },
    ]) {
      const plan = buildRenderPlan({
        frame, durationSec: 10,
        steps: [{
          kind: 'zoom', zoomKind: 'punch_in', sourceKind: 'still',
          ...step, startSec: 0, endSec: 2,
        }],
      });
      expect(plan.verdict).toBe('block');
    }
    const focal = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'zoom', zoomKind: 'punch_in', sourceKind: 'still',
        scaleFrom: 1, scaleTo: 1.2, startSec: 0, endSec: 2, focalXNorm: 1.5,
      }],
    });
    expect(focal.verdict).toBe('block');
  });

  it('speed ramp: output duration, atempo honesty, voice warning', () => {
    const plan = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'speed',
        segments: [
          { startSec: 0, endSec: 5, speed: 1 },
          { startSec: 5, endSec: 10, speed: 0.5 },
        ],
        hasAudio: true, audioKind: 'voice',
      }],
    });
    expect(plan.steps[0].outputDurationSec).toBe(15);
    expect(plan.steps[0].fragment).toContain('atempo');
    expect(plan.issues.join(' ')).toContain('pitch is preserved');
    expect(plan.issues.join(' ')).toContain('intelligibility');
  });

  it('speed corrupt/overlap/out-of-range blocks; extreme speed warns artefacts', () => {
    for (const segments of [
      [{ startSec: 0, endSec: 5, speed: Number.NaN }],
      [{ startSec: 0, endSec: 5, speed: 8 }],
      [
        { startSec: 0, endSec: 6, speed: 1 },
        { startSec: 5, endSec: 10, speed: 1 },
      ],
      [{ startSec: 0, endSec: 12, speed: 1 }],
    ]) {
      const plan = buildRenderPlan({
        frame, durationSec: 10,
        steps: [{ kind: 'speed', segments, hasAudio: true }],
      });
      expect(plan.verdict).toBe('block');
      expect(plan.steps[0].fragment).toBeNull();
    }
    const extreme = buildRenderPlan({
      frame, durationSec: 10,
      steps: [{
        kind: 'speed',
        segments: [{ startSec: 0, endSec: 10, speed: 4 }],
        hasAudio: true, audioKind: 'music',
      }],
    });
    expect(extreme.verdict).toBe('warn');
    expect(extreme.issues.join(' ')).toContain('artefacts');
    expect(extreme.issues.join(' ')).toContain('atempo=2.000,atempo=2.000');
  });

  it('corrupt frame/duration blocks before steps', () => {
    const plan = buildRenderPlan({
      frame: { width: Number.NaN, height: 1920 }, durationSec: 10, steps: [],
    });
    expect(plan.verdict).toBe('block');
    expect(plan.steps).toEqual([]);
  });
});

describe('batch30 render plan: edit-plan wiring', () => {
  const planWith = (techniqueId: string, params: Record<string, number | string>): EditPlan => ({
    version: 1,
    formatId: 'travel',
    title: 't',
    scenes: [{
      id: 's1', startSec: 0, durationSec: 4,
      techniques: [{ techniqueId, params }],
    }],
    globalTechniques: [{ techniqueId: 'export-approval-gate', params: {} }],
  });

  it('compile surfaces render-plan warnings for PiP licence-unrecorded', () => {
    const issues = auditEditPlanRender(planWith('picture-in-picture', { sizePct: 28 }));
    expect(issues.some((i) => i.code === 'render_plan_overlay')).toBe(true);
    expect(issues.map((i) => i.message).join(' ')).toContain('licence');
  });

  it('compileEditPlan includes render-plan issues without crashing', () => {
    const compiled = compileEditPlan(planWith('speed-ramp', { speedFrom: 1, speedTo: 0.25 }));
    expect(compiled.steps.length).toBeGreaterThan(0);
    expect(compiled.issues.some((i) => i.code === 'render_plan_speed')).toBe(true);
  });
});
