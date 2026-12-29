// Batch 62 owner fixes track A (batch61 hunt #1, #2, #4, #6):
// licenceRules missed restrictive prose, timelineExport narrow
// regex + truncating licence + forged AE spec, uploadLicenceAck
// condition-note prompt, stockLicenceRecord sensitive labels +
// duplicate scenes/assets. In-memory only, fake numbers.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  classifyLicenceNote, commercialAllowedForLicence,
  licenceRestrictions, licenceUsableForMode,
} from './licenceRules';
import {
  buildAfterEffectsImportScript, buildAfterEffectsSpec,
  buildPremiereXml,
} from './timelineExport';
import {
  resolveUploadLicenceAck, uploadLicenceAckPlan,
} from './uploadLicenceAck';
import {
  auditStockLicencePicks, buildStockLicencePicks,
  sanitizeStockLicencePicks,
} from './stockLicenceRecord';

const PHONE = '9876543210';
const BAD_LABEL = `guaranteed call ${PHONE} all rights cleared`;

describe('batch62 #1 licenceRules missed restrictive prose', () => {
  test('restrictive prose beside a permissive token kills commercial + classifies restrictive', () => {
    for (const label of [
      'CC-BY, do not monetize',
      'CC-BY, monetisation prohibited',
      'CC-BY, monetization not allowed',
      'CC-BY, licence lapsed',
      'CC-BY, rights withdrawn',
      'CC-BY, rights rescinded',
      'formerly CC-BY',
      'CC-BY, print only',
      'CC-BY, festival only',
      'CC-BY, territory only',
      'CC-BY, brand use with written consent',
      'CC-BY, written consent required',
      'CC-BY, no paid promotion',
      'CC-BY, revenue use prohibited',
      'CC-BY, no merchandise',
      'CC-BY, valid until 2027',
      'CC-BY, use only until June',
      'CC-BY, not anymore',
      'CC-BY, educational use only',
      'CC-BY, personal-only',
      'CC-BY-ND 4.0',
      'CC-BY, all rights reserved',
      'CC-BY, licence expired',
    ]) {
      expect(commercialAllowedForLicence(label)).toBe(false);
      expect(licenceRestrictions(label).commercialAllowed).toBe(false);
      expect(licenceUsableForMode(label, 'agency')).toBe(false);
      expect(classifyLicenceNote(label).state).toBe('restrictive');
    }
    expect(classifyLicenceNote('I own the footage, do not monetize').state)
      .toBe('restrictive');
  });

  test('legit clean labels stay clean', () => {
    for (const label of [
      'CC-BY 4.0',
      'CC-BY-SA 4.0',
      'CC0 1.0',
      'Pixabay Content License (Free Commercial Use)',
      'Pexels License',
      'CC-BY, commercial use allowed',
      'CC-BY, monetisation allowed',
      'CC-BY, brand use allowed',
      'CC-BY, written consent recorded',
      'CC-BY, attribution required',
      'Pixabay License - no resale',
      'CC-BY, screened at a festival',
    ]) {
      expect(commercialAllowedForLicence(label)).toBe(true);
      expect(classifyLicenceNote(label).state).not.toBe('restrictive');
    }
  });
});

const timelineWith = (licence: string) => ({
  title: 'stall rent', fps: 30, width: 1080, height: 1920,
  scenes: [{
    durationSec: 3, role: 'hook', captionText: 'rent paid',
    spokenLine: 'rent paid for the stall',
    visual: {
      rung: 'stock' as const, assetId: 'a1', title: 'stall counter',
      filePath: '/tmp/stall.mp4', source: 'Pexels',
      licence, commercialAllowed: true,
    },
  }],
});

describe('batch62 #2 timelineExport licence honesty', () => {
  test('claimed commercial beside restrictive licence never survives XML or AE', () => {
    for (const licence of [
      'CC-BY-ND 4.0', 'CC-BY, no derivatives', 'all rights reserved',
      'licence expired', 'educational use only', 'personal-only',
      'CC-BY, do not monetize', 'formerly CC-BY', 'CC-BY, print only',
    ]) {
      const { xml, meta } = buildPremiereXml(timelineWith(licence));
      expect(meta.licenceLedger[0].commercialAllowed).toBe(false);
      expect(meta.licenceLedger[0].licence).toBe(licence);
      expect(xml).toContain('commercialAllowed=false');
      expect(xml).not.toContain('commercialAllowed=true');
      expect(meta.approvalRequired).toBe(true);
      expect(meta.autoPublish).toBe(false);
      const spec = buildAfterEffectsSpec(timelineWith(licence));
      expect(spec.comp.layers[0].source?.commercialAllowed).toBe(false);
      expect(spec.metadata.licenceLedger[0].commercialAllowed).toBe(false);
    }
  });

  test('clean and creator-original claims are preserved', () => {
    expect(buildPremiereXml(timelineWith('Pexels License'))
      .meta.licenceLedger[0].commercialAllowed).toBe(true);
    expect(buildPremiereXml(timelineWith('creator original'))
      .meta.licenceLedger[0].commercialAllowed).toBe(true);
  });

  test('>2000-char licence rejects as unknown, restrictive tail not truncated away', () => {
    const licence = `CC-BY ${'x '.repeat(1100)}non-commercial`;
    const { meta } = buildPremiereXml(timelineWith(licence));
    expect(meta.licenceLedger[0].licence).toBe('licence unknown');
    expect(meta.licenceLedger[0].commercialAllowed).toBe(false);
    expect(meta.inputProblems.join(' ')).toContain('rejected as licence unknown');
  });

  test('AE import script validates forged specs fail-closed', () => {
    const spec = buildAfterEffectsSpec(timelineWith('Pexels License'));
    expect(buildAfterEffectsImportScript(spec))
      .toContain('ProofCut After Effects importer');

    const wide = structuredClone(spec);
    wide.comp.width = 1e9;
    expect(() => buildAfterEffectsImportScript(wide)).toThrow(/rejected/);

    const nanFps = structuredClone(spec);
    nanFps.comp.fps = Number.NaN;
    expect(() => buildAfterEffectsImportScript(nanFps)).toThrow(/rejected/);

    const flipped = structuredClone(spec);
    flipped.comp.layers[0].source!.licence = 'CC-BY-NC 4.0';
    flipped.comp.layers[0].source!.commercialAllowed = true;
    expect(() => buildAfterEffectsImportScript(flipped)).toThrow(/rejected/);

    const gateFlip = structuredClone(spec) as never as {
      metadata: { autoPublish: boolean };
    };
    gateFlip.metadata.autoPublish = true;
    expect(() => buildAfterEffectsImportScript(gateFlip as never))
      .toThrow(/rejected/);
  });
});

describe('batch62 #4 uploadLicenceAck condition-note restriction', () => {
  test('agency prompts and blocks on CC-BY do-not-monetize', () => {
    const plan = uploadLicenceAckPlan('agency', 'CC-BY, do not monetize');
    expect(plan.classification.state).toBe('restrictive');
    expect(plan.needsAckPrompt).toBe(true);
    expect(plan.blockedUntilAck).toBe(true);
    expect(plan.warnOnly).toBe(false);
    expect(plan.gateWithoutAck.ok).toBe(false);
    expect(resolveUploadLicenceAck(plan, null).proceed).toBe(false);
    const acked = resolveUploadLicenceAck(plan, 'I accept the licence risk');
    expect(acked.proceed).toBe(true);
    expect(acked.message).toContain('not cleared');
  });

  test('personal stays warn-only, disclosed, never cleared', () => {
    const plan = uploadLicenceAckPlan('personal', 'CC-BY, do not monetize');
    expect(plan.needsAckPrompt).toBe(true);
    expect(plan.blockedUntilAck).toBe(false);
    expect(plan.warnOnly).toBe(true);
    expect(plan.disclosure).toContain('NOT cleared');
    const cancelled = resolveUploadLicenceAck(plan, null);
    expect(cancelled.proceed).toBe(true);
    expect(cancelled.attestationRecorded).toBe(false);
    expect(cancelled.message).toContain('NOT cleared');
  });

  test('clean condition note still needs no prompt', () => {
    const plan = uploadLicenceAckPlan('agency', 'CC BY 4.0');
    expect(plan.needsAckPrompt).toBe(false);
    expect(plan.blockedUntilAck).toBe(false);
  });
});

const stockScene = (over: Record<string, unknown> = {}) => ({
  sceneNumber: 1, visualSourceType: 'licensed_stock',
  fallbackRung: 'candidate', visualAssetId: 'a1', ...over,
}) as never;

describe('batch62 #6 stockLicenceRecord', () => {
  test('build/sanitize reject sensitive/guarantee/clearance labels as unknown', () => {
    const picks = buildStockLicencePicks({
      scenes: [stockScene()],
      assets: [{ id: 'a1', licence: BAD_LABEL } as never],
    });
    expect(picks[0].licence).toBe('licence unknown');
    expect(picks[0].licenceUnknown).toBe(true);
    expect(picks[0].commercialAllowed).toBe(false);
    expect(JSON.stringify(picks)).not.toContain(PHONE);

    const sanitized = sanitizeStockLicencePicks([{
      sceneNumber: 1, assetId: 'a1', licence: BAD_LABEL,
      licenceUnknown: false, commercialAllowed: true,
      rung: 'candidate', visualSourceType: 'licensed_stock',
    }]);
    expect(sanitized[0].licence).toBe('licence unknown');
    expect(sanitized[0].licenceUnknown).toBe(true);
    expect(sanitized[0].commercialAllowed).toBe(false);
    expect(JSON.stringify(sanitized)).not.toContain(PHONE);

    const audit = auditStockLicencePicks({
      scenes: [stockScene()],
      picks: [{ sceneNumber: 1, licence: BAD_LABEL } as never],
    });
    expect(audit.unknownShare).toBe(1);
    expect(audit.unknownLicenceScenes).toEqual([1]);
  });

  test('clean stock label stays verbatim and commercial', () => {
    const picks = buildStockLicencePicks({
      scenes: [stockScene()],
      assets: [{ id: 'a1', licence: 'Pexels License' } as never],
    });
    expect(picks[0].licence).toBe('Pexels License');
    expect(picks[0].licenceUnknown).toBe(false);
    expect(picks[0].commercialAllowed).toBe(true);
  });

  test('duplicate sceneNumbers do not audit unknownShare 0 on one pick', () => {
    const audit = auditStockLicencePicks({
      scenes: [stockScene(), stockScene({ visualAssetId: 'a2' })],
      picks: [{ sceneNumber: 1, licence: 'CC0' } as never],
    });
    // Batch 91 flip: the pick carries no assetId, so under
    // pick-to-scene asset binding it covers neither instance
    // (share 1, was 0.5 when sceneNumber alone bound a pick).
    expect(audit.unknownShare).toBe(1);
    expect(audit.unrecordedScenes).toEqual([1]);
    expect(audit.disclosure).toContain('duplicate needed sceneNumber');
  });

  test('dedupe keeps both distinct-asset records', () => {
    const picks = buildStockLicencePicks({
      scenes: [stockScene(), stockScene({ visualAssetId: 'a2' })],
      assets: [
        { id: 'a1', licence: 'CC0' } as never,
        { id: 'a2', licence: 'CC-BY-NC 4.0' } as never,
      ],
    });
    expect(picks.length).toBe(2);
    expect(picks.map((p) => p.assetId).sort()).toEqual(['a1', 'a2']);
    expect(picks.map((p) => p.licence).sort())
      .toEqual(['CC-BY-NC 4.0', 'CC0']);

    const sanitized = sanitizeStockLicencePicks([
      { sceneNumber: 1, assetId: 'a1', licence: 'CC0',
        rung: 'candidate', visualSourceType: 'licensed_stock' },
      { sceneNumber: 1, assetId: 'a2', licence: 'CC-BY-NC 4.0',
        rung: 'candidate', visualSourceType: 'licensed_stock' },
    ]);
    expect(sanitized.length).toBe(2);
    expect(sanitized.map((p) => p.assetId).sort()).toEqual(['a1', 'a2']);
  });
});
