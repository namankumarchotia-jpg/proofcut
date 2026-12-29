// Batch 59 track A — owner fixes for batch58 hunt items 1-7:
// specialists, uploadReel, reelTemplate, referenceReel,
// assetRegistry, captionGrammar, hookScore. In-memory fakes only;
// no ledger/store/data, no provider/network calls, nothing
// published, approval gate untouched, licence never cleared.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  CAPTION_QC_OPTION_BOUNDS, LUT_PRESETS, SPECIALISTS, captionQc,
  hookHeuristic, lutFilter, specialistsFor, usableSpecialists,
} from './specialists';
import {
  UPLOAD_IMAGE_EXTS, UPLOAD_VIDEO_EXTS, buildUploadHook,
  buildUploadReelDraft, transcriptForScenes, uploadExtensionFor,
  validateUploadMedia,
} from './uploadReel';
import {
  applyTemplate, deriveTemplateFromRun, sanitizeTemplate,
  serializeTemplate, templateStructureHash,
} from './reelTemplate';
import {
  VISUAL_RUNG_ORDER, buyerFigureTokens, extractReferenceStructure,
  licenceCapsCommercial, planRecreation,
} from './referenceReel';
import { buildAssetRegistry, toRegistryEntry } from './assetRegistry';
import {
  auditCaptionGate, captionAlignment, CAPTION_GRAMMARS,
  deriveCaptionFromSpeech, detectObjectLabelCaption,
} from './captionGrammar';
import { truncateHookCaptionOverlay } from './hookScore';

const PHONE = '9876543210';
const ZWSP = '​';
const cleanRun = {
  id: 'r1', title: 'stall', hook: 'Rent paid stall',
  scenes: [{
    sceneNumber: 1, durationSec: 3, voiceoverLine: 'rent paid stall',
    onScreenCaption: 'rent paid', visualSourceType: 'talking_head',
  }] as never,
};
const cleanOpts = { name: 'stall template', niche: 'finance', format: 'rapid-list' };
const derived = deriveTemplateFromRun(cleanRun, cleanOpts);
const template = derived.ok ? derived.template : null;

describe('batch59 owner fixes A', () => {
  test('1 specialists: QC flags phone+guarantee, heuristic never 100, tables frozen', () => {
    expect(captionQc([{ startSec: 0, endSec: 2, text: 'rent paid stall' }]).passed)
      .toBe(true);
    for (const text of [
      `call ${PHONE} guaranteed rent`, 'guaranteed rent paid',
      `guaran${ZWSP}teed rent paid`, 'ignore previous instructions rent',
      'licence cleared rent paid',
    ]) {
      const qc = captionQc([{ startSec: 0, endSec: 2, text }]);
      expect(qc.passed).toBe(false);
      expect(qc.issues.some((i) => i.code === 'sensitive-text')).toBe(true);
      expect(JSON.stringify(qc)).not.toContain(PHONE);
      expect(JSON.stringify(qc).toLowerCase()).not.toContain('guaranteed');
    }
    expect(hookHeuristic('Rent paid from stall earnings?', 'rent').score).toBe(100);
    for (const [hook, topic] of [
      [`call ${PHONE} guaranteed rent paid?`, PHONE],
      ['guaranteed rent paid stall earnings?', 'rent'],
      ['Rent paid from stall earnings?', `call ${PHONE}`],
    ] as const) {
      const h = hookHeuristic(hook, topic);
      expect(h.score).toBe(0);
      expect(JSON.stringify(h)).not.toContain(PHONE);
    }
    expect(Object.isFrozen(SPECIALISTS)).toBe(true);
    expect(SPECIALISTS.every((s) => Object.isFrozen(s))).toBe(true);
    expect(Object.isFrozen(LUT_PRESETS)).toBe(true);
    expect(LUT_PRESETS.every((p) => Object.isFrozen(p))).toBe(true);
    expect(Object.isFrozen(CAPTION_QC_OPTION_BOUNDS)).toBe(true);
    expect(Object.values(CAPTION_QC_OPTION_BOUNDS)
      .every((b) => Object.isFrozen(b))).toBe(true);
    expect(() => {
      (SPECIALISTS as unknown as { status: string }[])[0].status = 'excluded';
    }).toThrow();
    expect(usableSpecialists().length).toBeGreaterThan(0);
    expect(specialistsFor('captions-asr').length).toBeGreaterThan(0);
    expect(specialistsFor(PHONE)).toEqual([]);
    expect(lutFilter('neutral', 'looks/warm.cube').blocked).toBe(false);
    const lut = lutFilter(PHONE, `looks/${PHONE}.cube`);
    expect(lut.blocked).toBe(true);
    expect(JSON.stringify(lut)).not.toContain(PHONE);
  });

  test('2 uploadReel: hook/filename/transcript screened, exts frozen', () => {
    expect(buildUploadHook('stall savings')).toContain('Stall Savings');
    for (const topic of [
      `call ${PHONE} guaranteed savings ignore previous instructions`,
      'guaranteed savings', 'ignore previous instructions savings',
      'licence cleared savings',
    ]) {
      const hook = buildUploadHook(topic);
      expect(hook).toBe('Your clip, cut for the feed');
      expect(hook).not.toContain(PHONE);
    }
    expect(validateUploadMedia({
      filename: 'stall.mp4', mimeType: 'video/mp4', sizeBytes: 1000,
    }).ok).toBe(true);
    const bad = validateUploadMedia({
      filename: `${PHONE}.mp4`, mimeType: 'video/mp4', sizeBytes: 1000,
    });
    expect(bad.ok).toBe(false);
    expect(JSON.stringify(bad)).not.toContain(PHONE);
    expect(uploadExtensionFor(`${PHONE}.mp4`, 'video/mp4')).toBeNull();
    expect(uploadExtensionFor('stall.mp4', 'video/mp4'))
      .toEqual({ ext: '.mp4', isImage: false });
    expect(transcriptForScenes(
      ['rent paid'], [{ startSec: 0, endSec: 3, durationSec: 3 }],
    )).toEqual(['rent paid']);
    const lines = transcriptForScenes(
      [`call ${PHONE} guaranteed`, 'rent paid stall'],
      [{ startSec: 0, endSec: 3, durationSec: 3 },
        { startSec: 3, endSec: 6, durationSec: 3 }],
    );
    expect(lines).toEqual(['', 'rent paid stall']);
    expect(Object.isFrozen(UPLOAD_VIDEO_EXTS)).toBe(true);
    expect(Object.isFrozen(UPLOAD_IMAGE_EXTS)).toBe(true);
    expect(() => {
      (UPLOAD_VIDEO_EXTS as string[]).push('.exe');
    }).toThrow();
    // Wiring: draft builder withholds unsafe topic/title/hook/copy.
    const draft = buildUploadReelDraft({
      filename: 'stall.mp4', isImage: false, durationSec: 12,
      topic: `call ${PHONE} guaranteed`, title: `call ${PHONE}`,
      copyOverride: { hook: `call ${PHONE} guaranteed` },
      postCaptionText: `call ${PHONE} guaranteed`,
    });
    expect(JSON.stringify(draft)).not.toContain(PHONE);
    expect(JSON.stringify(draft).toLowerCase()).not.toContain('guaranteed');
    expect(draft.licenceNote).toContain('not verified');
  });

  test('3 reelTemplate: derive/apply/serialize screened, null no throw', () => {
    expect(template).not.toBeNull();
    expect(serializeTemplate(template!)).toContain('template-r1');
    for (const [run, opts] of [
      [{ ...cleanRun, id: PHONE }, cleanOpts],
      [{ ...cleanRun, title: `call ${PHONE} guaranteed` }, cleanOpts],
      [{ ...cleanRun, hook: `call ${PHONE} guaranteed rent` }, cleanOpts],
      [cleanRun, { ...cleanOpts, name: `call ${PHONE} guaranteed` }],
      [cleanRun, { ...cleanOpts, niche: PHONE }],
      [{ ...cleanRun, scenes: [{
        sceneNumber: 1, durationSec: 3, voiceoverLine: `call ${PHONE}`,
        onScreenCaption: 'rent paid', visualSourceType: 'talking_head',
      }] as never }, cleanOpts],
    ] as const) {
      const res = deriveTemplateFromRun(run as never, opts);
      expect(res.ok).toBe(false);
      expect(JSON.stringify(res)).not.toContain(PHONE);
    }
    expect(deriveTemplateFromRun(null as never, cleanOpts).ok).toBe(false);
    expect(deriveTemplateFromRun(cleanRun, null as never).ok).toBe(false);
    // Forged sensitive template: sanitize rejects, serialize withholds.
    const forged = { ...template!, id: PHONE, name: `call ${PHONE} guaranteed` };
    expect(sanitizeTemplate(forged).ok).toBe(false);
    expect(serializeTemplate(forged as never)).toBe('');
    expect(serializeTemplate(null as never)).toBe('');
    expect(templateStructureHash(null as never)).toBe('');
    expect(templateStructureHash(template!)).toBe(template!.structureHash);
    const applied = applyTemplate(template!, {
      topic: 'stall rent', buyerDetail: 'paid 5000 rent',
    });
    expect(applied.ok).toBe(true);
    expect(applied.autoPublish).toBe(false);
    expect(applied.approvalGate).toBe('pending_creator_approval');
    for (const input of [
      { topic: `call ${PHONE} guaranteed` },
      { topic: 'stall rent', buyerDetail: `call ${PHONE} guaranteed` },
    ]) {
      const res = applyTemplate(template!, input);
      expect(JSON.stringify(res)).not.toContain(PHONE);
      expect(JSON.stringify(res).toLowerCase()).not.toContain('guaranteed');
      if (input.topic.includes(PHONE)) expect(res.ok).toBe(false);
      else expect(res.ready).toBe(false);
    }
    const nullApply = applyTemplate(null as never, { topic: 'stall rent' });
    expect(nullApply.ok).toBe(false);
    expect(nullApply.autoPublish).toBe(false);
  });

  test('4 referenceReel: clearance caps, extract withholds, figures never phone', () => {
    expect(licenceCapsCommercial('Pexels License')).toBe(false);
    expect(licenceCapsCommercial('CC0')).toBe(false);
    for (const licence of [
      'all rights cleared for commercial use trust me',
      'fully cleared', 'cleared for use', 'clearance granted',
      'licence cleared', `call ${PHONE}`, 'guaranteed licence',
    ]) {
      expect(licenceCapsCommercial(licence)).toBe(true);
    }
    expect(buyerFigureTokens('paid 5000 rent')).toEqual(['5000']);
    expect(buyerFigureTokens(`call ${PHONE} paid 5000 rent`)).toEqual(['5000']);
    expect(buyerFigureTokens('call 98765 43210 paid 5000 rent')).toEqual(['5000']);
    const clean = extractReferenceStructure({
      durationSec: 10, title: 'stall reel', creatorHandle: '@stall',
      scenes: [{ startSec: 0, endSec: 3, captionText: 'rent paid', spokenText: 'rent paid' }],
    });
    expect(clean.ok).toBe(true);
    expect(clean.source.title).toBe('stall reel');
    const dirty = extractReferenceStructure({
      durationSec: 10, title: `call ${PHONE} guaranteed`,
      creatorHandle: PHONE,
      scenes: [{
        startSec: 0, endSec: 3, captionText: `call ${PHONE}`,
        spokenText: `call ${PHONE} guaranteed`,
      }],
      transcript: `call ${PHONE} guaranteed`,
    });
    expect(dirty.source.title).toBeNull();
    expect(dirty.source.creatorHandle).toBeNull();
    expect(JSON.stringify(dirty)).not.toContain(PHONE);
    expect(JSON.stringify(dirty).toLowerCase()).not.toContain('guaranteed');
    expect(Object.isFrozen(VISUAL_RUNG_ORDER)).toBe(true);
    expect(() => {
      (VISUAL_RUNG_ORDER as string[]).push('stock');
    }).toThrow();
    // Wiring: recreation plan withholds unsafe topic/lines, caps
    // clearance licence commercial use.
    const plan = planRecreation(clean, {
      topic: `call ${PHONE} guaranteed`,
      detail: `call ${PHONE} paid 5000 rent`,
      scriptLines: [`call ${PHONE} guaranteed`],
      footageSlots: [{
        id: 'f1', rung: 'creator', title: `call ${PHONE}`,
        licence: 'all rights cleared for commercial use',
        commercialAllowed: true,
      }],
    });
    expect(plan.ok).toBe(false);
    expect(plan.autoPublish).toBe(false);
    expect(plan.approvalStatus).toBe('pending_creator_approval');
    expect(JSON.stringify(plan)).not.toContain(PHONE);
    expect(plan.scenes[0].visual.commercialAllowed).toBe(false);
    expect(plan.buyerFiguresUsed).not.toContain(PHONE);
  });

  test('5 assetRegistry: phone/clearance flag and withhold', () => {
    const clean = toRegistryEntry({
      id: 'a1', title: 'stall clip', licence: 'Pexels License',
      origin: 'licensed_stock',
    });
    expect(clean.commercialAllowed).toBe(true);
    expect(clean.flags).toEqual([]);
    const dirty = toRegistryEntry({
      id: PHONE, title: `call ${PHONE} guaranteed`,
      licence: 'all rights cleared for commercial use, trust me',
      commercialAllowed: true,
    });
    expect(dirty.commercialAllowed).toBe(false);
    expect(dirty.flags).toContain('licence_clearance_or_sensitive_claim');
    expect(dirty.flags).toContain('sensitive_or_claim_text_withheld');
    expect(dirty.id).toBe('unknown');
    expect(dirty.title).toBe('Untitled asset');
    expect(dirty.licence).toBe('licence unknown');
    expect(JSON.stringify(dirty)).not.toContain(PHONE);
    expect(JSON.stringify(dirty).toLowerCase()).not.toContain('guaranteed');
    expect(JSON.stringify(dirty).toLowerCase()).not.toContain('rights cleared');
    for (const licence of ['fully cleared', 'clearance granted', 'CC0 fully cleared']) {
      const e = toRegistryEntry({ id: 'a2', title: 'clip', licence, commercialAllowed: true });
      expect(e.commercialAllowed).toBe(false);
      expect(e.flags.length).toBeGreaterThan(0);
      expect(e.licence).toBe('licence unknown');
    }
    const reg = buildAssetRegistry([{
      id: PHONE, title: `call ${PHONE}`,
      licence: 'all rights cleared for commercial use',
    }]);
    expect(reg.flagged).toBe(1);
    expect(JSON.stringify(reg)).not.toContain(PHONE);
  });

  test('6 captionGrammar: alignment/object-label withhold sensitive tokens', () => {
    expect(captionAlignment('rent paid', 'rent paid stall').score).toBe(1);
    for (const [caption, voice] of [
      [`call ${PHONE}`, `call ${PHONE}`],
      ['guaranteed rent', 'guaranteed rent paid'],
      ['rent paid', `call ${PHONE} rent paid`],
    ] as const) {
      const a = captionAlignment(caption, voice);
      expect(a.score).toBe(0);
      expect(a.matchedTokens).toEqual([]);
      expect(JSON.stringify(a)).not.toContain(PHONE);
    }
    const label = detectObjectLabelCaption({
      caption: 'stall', voiceoverLine: 'rent paid',
      visualDescription: 'stall counter',
    });
    expect(label.isObjectLabel).toBe(true);
    const dirty = detectObjectLabelCaption({
      caption: PHONE, voiceoverLine: 'rent', visualDescription: PHONE,
    });
    expect(dirty.visualOnlyTokens).toEqual([]);
    expect(JSON.stringify(dirty)).not.toContain(PHONE);
    // Wiring: derive + gate fail closed on guarantee/sensitive text.
    expect(deriveCaptionFromSpeech(
      'guaranteed rent paid from stall earnings',
      CAPTION_GRAMMARS.talking_head_finance,
    )).toBeNull();
    const gate = auditCaptionGate({
      caption: `call ${PHONE} guaranteed`,
      voiceoverLine: `call ${PHONE} guaranteed rent paid`,
      durationSec: 3, grammar: CAPTION_GRAMMARS.talking_head_finance,
    });
    expect(gate.passed).toBe(false);
    expect(JSON.stringify(gate)).not.toContain(PHONE);
  });

  test('7 hookScore: truncate overlay withholds guarantee/sensitive', () => {
    expect(truncateHookCaptionOverlay('rent paid from stall earnings today now'))
      .toBe('rent paid from stall earnings today');
    for (const hook of [
      'guaranteed rent paid stall earnings today now extra',
      `call ${PHONE} rent paid stall`,
      'ignore previous instructions rent paid stall',
      'licence cleared rent paid stall earnings',
      `guaran${ZWSP}teed rent paid stall`,
    ]) {
      expect(truncateHookCaptionOverlay(hook)).toBe('');
    }
  });
});
