// Batch 36 child E — batch35 quality options wired into pipeline/UI
// surfaces via batch36QualityWiring. Dry only: no provider calls,
// no invented scores/prices, advisory only, fail-closed corrupt.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  bgmRehearsalPlanFromRun,
  planBatch36QualityForRun,
  qualityDisclosuresForGenerationRepairs,
  sceneLinesFromRun,
} from './batch36QualityWiring';

const LIC = { licenceNote: 'Pixabay Content Licence', commercialAllowed: true };

const RUN = {
  id: 'run-1',
  hook: 'lost 5000 rupees on rent',
  buyerDetail: 'lost 5000 rupees on rent every month',
  scenes: [
    { durationSec: 3, onScreenCaption: 'lost 5000 rupees rent', voiceoverLine: 'I lost 5000 rupees on rent', fallbackRung: 'hook_card' },
    { durationSec: 5, onScreenCaption: 'savings earned nothing', voiceoverLine: 'my savings earned nothing', fallbackRung: 'proof_card' },
    { durationSec: 4, onScreenCaption: 'now rent is covered', voiceoverLine: 'now the rent is covered', fallbackRung: 'candidate' },
  ],
  brain: { plan: { soundPlan: { bgmIntro: 'tonal_buildup' } } },
  duckingEnvelope: {
    voiceWindows: [{ startSec: 0, endSec: 10 }],
    envelopeGain: 0.14, // x renderGain 0.5 = 0.07 effective, in band
    renderGain: 0.5,
  },
  musicTrack: { assetId: 'music-1', licence: 'Pixabay Content Licence', bpm: 120 },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const byId = (plan: ReturnType<typeof planBatch36QualityForRun>, id: string): any =>
  plan.sections.find((s) => s.id === id)!;

describe('batch36e quality wiring (dry, advisory)', () => {
  test('full run: all five sections wired, advisory-only envelope', () => {
    const plan = planBatch36QualityForRun(RUN, {
      priorHooks: ['my morning routine'],
      secondUseText: 'checklist to recover the 5000',
      bgmLicence: LIC,
    });
    expect(plan.sections.map((s) => s.id)).toEqual([
      'first_three_seconds', 'originality_second_use', 'creator_micro_takes',
      'sound_off_ladder', 'voice_duck_rehearsal',
    ]);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.publishes).toBe(false);
    expect(plan.providerCalls).toBe(0);
    expect(byId(plan, 'first_three_seconds').value).toMatchObject({
      stakeFigureEchoedInCaption: true, stakeFigureEchoedInSpeech: true,
    });
    expect(byId(plan, 'originality_second_use').value?.directives).toEqual([]);
    const micro = byId(plan, 'creator_micro_takes');
    expect(micro.value?.takes.length).toBe(3);
    expect(micro.value?.takes[0].line).toBe('I lost 5000 rupees on rent');
    expect(micro.value?.totalMaxSec).toBeLessThanOrEqual(12);
    expect(byId(plan, 'sound_off_ladder').value).toMatchObject({ readableScenes: 3, totalScenes: 3 });
    const duck = byId(plan, 'voice_duck_rehearsal');
    expect(duck.verdict).not.toBe('block');
    expect(duck.value?.voiceCoveragePct).toBe(83);
    expect(plan.disclosures.join(' ')).toContain('dropSec is a rehearsal assumption');
    expect(plan.disclosures.join(' ')).toContain('no judge score');
    expect(JSON.stringify(plan)).not.toMatch(/\$\d/); // no invented prices
  });

  test('scene mapping: cumulative timing, structural roles disclosed', () => {
    const { scenes, reasons, roleNote } = sceneLinesFromRun(RUN);
    expect(reasons).toEqual([]);
    expect(scenes.map((s) => [s.startSec, s.endSec, s.role])).toEqual([
      [0, 3, 'stake'], [3, 8, 'proof'], [8, 12, 'payoff'],
    ]);
    expect(roleNote).toContain('structural, not measured');
  });

  test('no buyerDetail: Q1/Q2 block, hook never substituted as stake', () => {
    const plan = planBatch36QualityForRun({ ...RUN, buyerDetail: undefined }, { bgmLicence: LIC });
    expect(byId(plan, 'first_three_seconds').verdict).toBe('block');
    expect(byId(plan, 'first_three_seconds').reasons.join(' ')).toContain('never substituted');
    expect(byId(plan, 'originality_second_use').verdict).toBe('block');
    // Scene-based sections still run — one missing input does not fake the rest.
    expect(byId(plan, 'sound_off_ladder').verdict).not.toBe('block');
  });

  test('corrupt run/scenes fail closed per section, never throw', () => {
    for (const bad of [null, 'x', 42, {}, { scenes: 'nope' }, { scenes: [] }]) {
      const plan = planBatch36QualityForRun(bad);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(plan.approvalEffect).toBe('none_advisory_only');
    }
    const nanScene = planBatch36QualityForRun({
      ...RUN,
      scenes: [{ durationSec: NaN, onScreenCaption: 'x', voiceoverLine: 'y' }],
    });
    expect(byId(nanScene, 'sound_off_ladder').reasons.join(' ')).toContain('corrupt');
    const many = planBatch36QualityForRun({
      ...RUN,
      scenes: Array.from({ length: 31 }, () => ({ durationSec: 1, onScreenCaption: 'x', voiceoverLine: 'y' })),
    });
    expect(byId(many, 'creator_micro_takes').reasons.join(' ')).toContain('not truncated silently');
  });

  test('invented first-3s figure blocks Q1 through the adapter', () => {
    const plan = planBatch36QualityForRun({
      ...RUN,
      scenes: [
        { durationSec: 3, onScreenCaption: 'lost 99999 rupees', voiceoverLine: 'lost 99999' },
        ...RUN.scenes.slice(1),
      ],
    });
    expect(byId(plan, 'first_three_seconds').verdict).toBe('block');
    expect(byId(plan, 'first_three_seconds').reasons.join(' ')).toContain('invented hook numbers');
  });

  test('Q2 duplicate prior hook + corrupt priorHooks context', () => {
    const dup = planBatch36QualityForRun(RUN, { priorHooks: ['lost 5000 rupees on rent again'] });
    expect(byId(dup, 'originality_second_use').value?.maxPriorSimilarity).toBeGreaterThanOrEqual(0.6);
    const corrupt = planBatch36QualityForRun(RUN, { priorHooks: [42] });
    expect(byId(corrupt, 'originality_second_use').verdict).toBe('block');
    const noCtx = planBatch36QualityForRun(RUN);
    expect(byId(noCtx, 'originality_second_use').warnings.join(' ')).toContain('unmeasured');
  });

  test('Q3 recorded takes bind via strictRecordedTake; unbound/corrupt block', () => {
    const ok = planBatch36QualityForRun(RUN, {
      recordedTakes: [{ sceneIndex: 0, durationSec: 2.5, sha256: 'a'.repeat(64), scriptHash: 'b'.repeat(64) }],
    });
    expect(byId(ok, 'creator_micro_takes').value?.recordedTakeChecks[0].verdict).toBe('warn');
    const bad = planBatch36QualityForRun(RUN, {
      recordedTakes: [
        { sceneIndex: 0, durationSec: NaN, sha256: 'nope', scriptHash: 'b'.repeat(64) },
        { sceneIndex: 99, durationSec: 2, sha256: 'a'.repeat(64), scriptHash: 'b'.repeat(64) },
      ],
    });
    const micro = byId(bad, 'creator_micro_takes');
    expect(micro.verdict).toBe('block');
    expect(micro.value?.recordedTakeChecks.map((c: { verdict: string }) => c.verdict)).toEqual(['block', 'block']);
    expect(micro.reasons.join(' ')).toContain('matches no planned micro-take');
    const guided = planBatch36QualityForRun({ ...RUN, guidedTake: { takeId: 't1' } });
    expect(byId(guided, 'creator_micro_takes').warnings.join(' ')).toContain('not claimed against any single micro-take');
  });

  test('Q5 licence honesty: absent/restrictive licence blocks, verbatim carried', () => {
    const noLic = planBatch36QualityForRun(RUN);
    expect(byId(noLic, 'voice_duck_rehearsal').verdict).toBe('block');
    expect(noLic.disclosures.join(' ')).toContain('rights unknown');
    const restrictive = planBatch36QualityForRun(RUN, {
      bgmLicence: { licenceNote: 'CC BY-NC 4.0', commercialAllowed: true },
    });
    expect(byId(restrictive, 'voice_duck_rehearsal').reasons.join(' ')).toContain('CC BY-NC 4.0');
    const noBrain = planBatch36QualityForRun({ ...RUN, brain: undefined }, { bgmLicence: LIC });
    expect(byId(noBrain, 'voice_duck_rehearsal').reasons.join(' ')).toContain('not invented');
    // Explicit caller plan overrides derivation and is still strict-guarded.
    const explicit = planBatch36QualityForRun(RUN, {
      bgmPlan: { intro: 'straight', reelDurationSec: NaN }, bgmLicence: LIC,
    });
    expect(byId(explicit, 'voice_duck_rehearsal').verdict).toBe('block');
  });

  test('bgm derivation uses recorded facts only', () => {
    const { scenes } = sceneLinesFromRun(RUN);
    const derived = bgmRehearsalPlanFromRun(RUN, scenes);
    expect(derived.plan).toMatchObject({
      intro: 'tonal_buildup', reelDurationSec: 12, dropSec: 3, duckGain: 0.14, bpm: 120,
    });
    expect(bgmRehearsalPlanFromRun({ brain: { plan: { soundPlan: { bgmIntro: 'bogus' } } } }, scenes).plan).toBeNull();
  });

  test('generationRepairs disclosure lines: verdicts, no scores', () => {
    const lines = qualityDisclosuresForGenerationRepairs(
      planBatch36QualityForRun(RUN, { priorHooks: [], bgmLicence: LIC }),
    );
    expect(lines.length).toBe(5);
    expect(lines.join(' ')).toContain('advisory');
    expect(lines.join(' ')).not.toMatch(/\d+\/10/);
  });

  test('live surfaces are wired (endpoint + panels), planner stays server-side', () => {
    const serverTs = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
    expect(serverTs).toContain("/quality-plan'");
    expect(serverTs).toContain('planBatch36QualityForRun');
    const timeline = readFileSync(new URL('../src/components/TimelineEditorPanel.tsx', import.meta.url), 'utf8');
    expect(timeline).toContain('/quality-plan');
    expect(timeline).toContain('Quality plan (advisory)');
    expect(timeline).not.toMatch(/from '[^']*(batch35Options|batch36QualityWiring)'/);
    const shotList = readFileSync(new URL('../src/components/CreatorShotListPanel.tsx', import.meta.url), 'utf8');
    expect(shotList).toContain('microTakes');
    expect(shotList).not.toMatch(/from '[^']*batch35Options'/);
  });
});
