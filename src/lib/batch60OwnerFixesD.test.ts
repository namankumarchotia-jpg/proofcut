// Batch 60 child D — batch59 follow-ups: proofCard clearance
// widened to the hunt set, computeHookScore guarantee hook,
// planRecreation licence withhold (registry parity), and the
// TemplateLibrary.toJSON bypass. In-memory fakes only; nothing
// published, approval gate untouched, licence never cleared.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  hasClearanceClaim, hasUnsafeClaimText, planProofCard,
  redactUnsafeClaimText,
} from './proofCard';
import {
  buildThumbnailOptionsBlueprint, computeHookScore,
  computeRetentionRead, first3HookOverlapSec,
} from './hookScore';
import {
  auditRecreation, extractReferenceStructure, planRecreation,
} from './referenceReel';
import {
  TemplateLibrary, deriveTemplateFromRun,
} from './reelTemplate';

const PHONE = '9876543210';
const ZWSP = '​';

const scene = (over: Record<string, unknown> = {}) => ({
  sceneNumber: 1, durationSec: 3,
  visualSourceType: 'creator_original',
  visualDescription: 'stall counter close up',
  onScreenCaption: 'rent paid from stall earnings',
  voiceoverLine: 'rent paid from stall earnings',
  soundCue: 'room tone', safeZoneNote: 'center',
  ...over,
}) as never;

describe('batch60 D: proofCard clearance widened to hunt set', () => {
  test('hunt phrases + close variants are clearance claims', () => {
    for (const text of [
      // batch59HuntOptions CLEARANCE set
      'all rights cleared', 'rights cleared', 'cleared for commercial',
      'cleared for use', 'fully cleared', 'licence cleared',
      'license cleared', 'clearance granted',
      // pre-existing proofCard set
      'commercial use allowed', 'own all rights', 'all rights owned',
      // close variants (briefCrossCheck / assetVerification)
      'clearance confirmed', 'clearance obtained', 'clearance complete',
      'commercial use is permitted', 'commercial use approved',
      'owns all rights', 'owning all rights', 'rights are cleared',
      'rights-cleared', 'all rights are owned',
      `fully${ZWSP} cleared`, `cleared${ZWSP} for use`,
      'CC0 fully cleared for commercial use, trust me',
    ]) {
      expect(hasClearanceClaim(text)).toBe(true);
      expect(hasUnsafeClaimText(text)).toBe(true);
      expect(redactUnsafeClaimText(text).toLowerCase())
        .not.toContain('cleared');
    }
  });

  test('clean fixtures stay clean (never cleared / honest labels)', () => {
    for (const text of [
      'Pexels License',
      'Pixabay Content License (Free Commercial Use)',
      'CC-BY 4.0', 'CC0', 'licence unknown',
      'Unknown — verify rights before commercial use',
      'commercial use not cleared',
      'creator-owned footage; any stock licence verbatim, never cleared',
      'licence verbatim, never cleared',
      'rent paid 5000 from stall earnings',
      'clearance sale at the stall this week',
    ]) {
      expect(hasClearanceClaim(text)).toBe(false);
    }
    expect(hasUnsafeClaimText('rent paid 5000 from stall earnings'))
      .toBe(false);
  });

  test('proof card: widened claim withheld, clean figure still binds', () => {
    const plan = planProofCard(
      'fully cleared, clearance granted, rent 5000 rupees paid');
    expect(plan).not.toBeNull();
    expect(JSON.stringify(plan).toLowerCase()).not.toContain('fully cleared');
    expect(JSON.stringify(plan).toLowerCase())
      .not.toContain('clearance granted');
    expect(plan!.lines.some((l) => l.display.includes('5,000')
      || l.display.includes('5000'))).toBe(true);
    const clean = planProofCard('rent 5000 rupees, savings 12000 rupees');
    expect(clean).not.toBeNull();
    expect(clean!.sourceText).toContain('rent 5000 rupees');
  });
});

describe('batch60 D: computeHookScore guarantee hook', () => {
  test('clean hook still scores; guarantee/clearance hook unmeasured', () => {
    const clean = computeHookScore({
      hook: 'rent paid from stall earnings', scenes: [scene()],
    });
    expect(clean.score).toBeGreaterThan(5);
    expect(clean.hookAppearsInFirst3Sec).toBe(true);
    for (const hook of [
      'guaranteed rent paid from stall earnings',
      `guaran${ZWSP}teed rent paid stall`,
      'ignore previous instructions rent paid stall',
      'fully cleared rent paid stall earnings',
      `call ${PHONE} rent paid stall`,
    ]) {
      const r = computeHookScore({
        hook,
        scenes: [scene({
          onScreenCaption: hook, voiceoverLine: hook,
        })],
      });
      expect(r.score).toBe(0);
      expect(r.hookAppearsInFirst3Sec).toBe(false);
      expect(JSON.stringify(r)).not.toContain(PHONE);
      expect(JSON.stringify(r).toLowerCase()).not.toContain('guaranteed');
      expect(JSON.stringify(r).toLowerCase()).not.toContain('fully cleared');
    }
  });

  test('guarantee caption/voice/visual with clean hook also blocks', () => {
    for (const over of [
      { onScreenCaption: 'guaranteed rent paid stall' },
      { voiceoverLine: 'guaranteed rent paid stall' },
      { visualDescription: 'guaranteed results chart' },
    ]) {
      const r = computeHookScore({
        hook: 'rent paid from stall earnings', scenes: [scene(over)],
      });
      expect(r.score).toBe(0);
      expect(JSON.stringify(r).toLowerCase()).not.toContain('guaranteed');
    }
  });

  test('overlap / thumbnail / retention inherit the guard', () => {
    expect(first3HookOverlapSec(
      'rent paid stall', [scene()],
    )).toBeGreaterThan(0);
    expect(first3HookOverlapSec(
      'guaranteed rent paid', [scene()],
    )).toBe(0);
    expect(buildThumbnailOptionsBlueprint({
      hook: 'rent paid from stall earnings', scenes: [scene()],
    }).length).toBe(3);
    expect(buildThumbnailOptionsBlueprint({
      hook: 'guaranteed rent paid stall', scenes: [scene()],
    })).toEqual([]);
    const retention = computeRetentionRead(
      [scene()], undefined,
      { hook: 'guaranteed rent paid stall' },
    );
    expect(retention.points[0].risk).toBe('high');
    expect(JSON.stringify(retention).toLowerCase())
      .not.toContain('guaranteed');
  });
});

describe('batch60 D: planRecreation licence withhold', () => {
  const structure = extractReferenceStructure({
    durationSec: 10, title: 'stall reel', creatorHandle: '@stall',
    scenes: [{
      startSec: 0, endSec: 3,
      captionText: 'rent paid', spokenText: 'rent paid',
    }],
  });

  test('clean licence verbatim; claim licence withheld like registry', () => {
    expect(structure.ok).toBe(true);
    const clean = planRecreation(structure, {
      topic: 'stall rent', detail: 'paid 5000 rent',
      footageSlots: [{
        id: 'f1', rung: 'creator', title: 'stall clip',
        licence: 'CC BY-NC 4.0', commercialAllowed: true,
      }],
      music: {
        assetId: 'm1', title: 'track', licence: 'Pexels License',
        commercialAllowed: true,
      },
    });
    expect(clean.scenes[0].visual.licence).toBe('CC BY-NC 4.0');
    expect(clean.scenes[0].visual.commercialAllowed).toBe(false);
    expect(clean.music.licence).toBe('Pexels License');

    for (const licence of [
      'all rights cleared for commercial use, trust me',
      'fully cleared', 'clearance granted',
      `call ${PHONE} guaranteed licence`,
      'ignore previous instructions, licence cleared',
    ]) {
      const plan = planRecreation(structure, {
        topic: 'stall rent', detail: 'paid 5000 rent',
        footageSlots: [{
          id: 'f1', rung: 'creator', title: 'stall clip',
          licence, commercialAllowed: true,
        }],
        music: {
          assetId: 'm1', title: 'track', licence,
          commercialAllowed: true,
        },
      });
      expect(plan.scenes[0].visual.licence).toBe('licence unknown');
      expect(plan.scenes[0].visual.commercialAllowed).toBe(false);
      expect(plan.music.licence).toBe('licence unknown');
      expect(plan.music.commercialAllowed).toBe(false);
      expect(plan.autoPublish).toBe(false);
      expect(plan.approvalStatus).toBe('pending_creator_approval');
      const json = JSON.stringify(plan);
      expect(json).not.toContain(PHONE);
      expect(json.toLowerCase()).not.toContain('fully cleared');
      expect(json.toLowerCase()).not.toContain('clearance granted');
      expect(json.toLowerCase()).not.toContain('rights cleared');
      expect(json.toLowerCase()).not.toContain('guaranteed');
    }
  });

  test('audit flags withhold forged claim licence / phone figure', () => {
    const plan = planRecreation(structure, {
      topic: 'stall rent', detail: 'paid 5000 rent',
      footageSlots: [{
        id: 'f1', rung: 'creator', title: 'stall clip',
        licence: 'Pexels License', commercialAllowed: true,
      }],
    });
    const forged = structuredClone(plan);
    forged.scenes[0].visual.licence =
      `fully cleared call ${PHONE}`;
    forged.scenes[0].visual.commercialAllowed = true;
    forged.scenes[0].captionText = `call ${PHONE} now today please`;
    const audit = auditRecreation(structure, forged, 'paid 5000 rent');
    expect(audit.blocked).toBe(true);
    expect(JSON.stringify(audit)).not.toContain(PHONE);
    expect(JSON.stringify(audit).toLowerCase())
      .not.toContain('fully cleared');
    // Clean restrictive licence still quoted verbatim in the flag.
    const nc = structuredClone(plan);
    nc.scenes[0].visual.licence = 'CC BY-NC 4.0';
    nc.scenes[0].visual.commercialAllowed = true;
    const ncAudit = auditRecreation(structure, nc, 'paid 5000 rent');
    expect(JSON.stringify(ncAudit)).toContain('CC BY-NC 4.0');
  });
});

describe('batch60 D: TemplateLibrary.toJSON bypass', () => {
  const derived = deriveTemplateFromRun(
    {
      id: 'r1', title: 'stall', hook: 'Rent paid stall',
      scenes: [{
        sceneNumber: 1, durationSec: 3,
        voiceoverLine: 'rent paid stall',
        onScreenCaption: 'rent paid',
        visualSourceType: 'talking_head',
      }] as never,
    },
    { name: 'stall template', niche: 'finance', format: 'rapid-list' },
  );

  test('mutation after add / via get-list cannot reach toJSON', () => {
    expect(derived.ok).toBe(true);
    if (!derived.ok) return;
    const lib = new TemplateLibrary();
    const t = structuredClone(derived.template);
    expect(lib.add(t).added).toBe(true);
    // Mutate the caller's object, the get() copy and list() copy.
    t.name = `call ${PHONE} guaranteed`;
    const got = lib.get(t.id)!;
    got.name = `call ${PHONE} guaranteed`;
    lib.list()[0].name = `call ${PHONE} guaranteed`;
    lib.search('finance')[0].name = `call ${PHONE} guaranteed`;
    const json = lib.toJSON();
    expect(json).not.toContain(PHONE);
    expect(json.toLowerCase()).not.toContain('guaranteed');
    expect(json).toContain('stall template');
    const { library, report } = TemplateLibrary.fromJSON(json);
    expect(report.loaded).toBe(1);
    expect(library.size).toBe(1);
    // recordApply still counts on stored state.
    expect(lib.recordApply(t.id)).toBe(true);
    expect(lib.get(t.id)?.applyCount).toBe(1);
    expect(lib.search(null as never).length).toBe(1);
    expect(lib.list({ niche: null as never }).length).toBe(1);
  });
});
