// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { buildRenderPlan, type RenderPlanInput } from '../src/lib/batch30RenderPlan';
import { consumeRenderPlanDry, validatePassedRenderPlan } from './batch31RenderPlanConsume';
import { preRenderGateBatch31 } from './serverRender';

const input: RenderPlanInput = {
  frame: { width: 1080, height: 1920, fps: 25 },
  durationSec: 10,
  mode: 'agency',
  steps: [{
    kind: 'overlay',
    asset: { id: 'logo-1', title: 'Brand logo', source: 'creator upload', licence: 'creator-owned' },
    x: 120, y: 320, width: 240, height: 240, startSec: 0, endSec: 3,
  }],
};

describe('batch31 render-plan dry consumption (pure, zero quota)', () => {
  test('recomputed plan passes gate, seal fingerprints fragments, encoder not consumed', () => {
    const r = consumeRenderPlanDry({ input, nowISO: '2026-12-14T00:00:00.000Z' });
    expect(r.allowed).toBe(true); expect(r.status).toBe(200); expect(r.verdict).toBe('pass');
    expect(r.dryFragments[0].fragment).toContain('overlay=');
    expect(r.seal.source).toBe('recomputed');
    expect(r.seal.encoderConsumed).toBe(false);
    expect(r.seal.fragmentSha256[0]).toMatch(/^[a-f0-9]{64}$/);
    expect(r.seal.planFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(r.seal.licenceDisclosures.join(' ')).toContain('never cleared');
    expect(r.seal.disclosure).toContain('NOT spliced');
    // Deterministic seal for identical plan+issues.
    const again = consumeRenderPlanDry({ input, nowISO: '2026-12-15T00:00:00.000Z' });
    expect(again.seal.planFingerprint).toBe(r.seal.planFingerprint);
  });

  test('blocked recompute refuses render 409 with no fragment', () => {
    const bad: RenderPlanInput = {
      ...input,
      steps: [{ ...(input.steps[0] as object), kind: 'overlay', x: Number.NaN } as RenderPlanInput['steps'][0]],
    };
    const r = consumeRenderPlanDry({ input: bad });
    expect(r.allowed).toBe(false); expect(r.status).toBe(409); expect(r.verdict).toBe('block');
    expect(r.dryFragments[0].fragment).toBeNull();
  });

  test('passed plan cross-checked: tampered fragment blocks even when recompute passes', () => {
    const plan = buildRenderPlan(input);
    const honest = consumeRenderPlanDry({ input, plan });
    expect(honest.allowed).toBe(true);
    const tampered = JSON.parse(JSON.stringify(plan));
    tampered.steps[0].fragment = 'overlay=x=0:y=0';
    const r = consumeRenderPlanDry({ input, plan: tampered });
    expect(r.allowed).toBe(false); expect(r.status).toBe(409);
    expect(r.blocks.join(' ')).toContain('differs from recompute');
  });

  test('passed plan alone: agency refuses, personal consumes with unrecomputed warning', () => {
    const plan = buildRenderPlan({ ...input, mode: 'personal' });
    const agency = consumeRenderPlanDry({ plan, mode: 'agency' });
    expect(agency.allowed).toBe(false); expect(agency.status).toBe(409);
    expect(agency.blocks.join(' ')).toContain('only recomputed');
    const personal = consumeRenderPlanDry({ plan, mode: 'personal' });
    expect(personal.allowed).toBe(true);
    expect(personal.seal.source).toBe('passed-plan-unrecomputed');
    expect(personal.warnings.join(' ')).toContain('without recompute');
  });

  test('passed plan structural validation: shell fragment, verdict contradiction, stale version', () => {
    const plan = buildRenderPlan(input);
    const shell = JSON.parse(JSON.stringify(plan));
    shell.steps[0].fragment = 'overlay=0:0; rm -rf ~';
    expect(validatePassedRenderPlan(shell).blocks.join(' ')).toContain('shell');
    const contra = JSON.parse(JSON.stringify(plan));
    contra.verdict = 'warn';
    expect(validatePassedRenderPlan(contra).blocks.join(' ')).toContain('contradicts');
    const stale = { ...plan, version: 'batch29-whatever' };
    expect(validatePassedRenderPlan(stale).blocks.join(' ')).toContain('stale/foreign');
    expect(validatePassedRenderPlan(null).plan).toBeNull();
  });

  test('absent plan = unmeasured: agency 409, personal warns; pre-render gate aggregates probe', () => {
    expect(consumeRenderPlanDry({ mode: 'agency' }).status).toBe(409);
    const personal = consumeRenderPlanDry({ mode: 'personal' });
    expect(personal.allowed).toBe(true); expect(personal.verdict).toBe('unmeasured');
    const gate = preRenderGateBatch31({
      planInput: input, mode: 'agency',
      probeAssets: [{ assetId: 'a1', sidecar: null, expect: { declaredKind: 'video', mode: 'agency' } }],
    });
    expect(gate.allowed).toBe(false); expect(gate.status).toBe(409);
    expect(gate.blocks.join(' ')).toContain('a1');
    expect(gate.renderPlan.allowed).toBe(true);
    expect(gate.autoPublish).toBe(false);
  });
});
