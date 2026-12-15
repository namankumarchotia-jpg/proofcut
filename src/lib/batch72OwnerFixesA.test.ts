// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, it } from 'bun:test';
import {
  runDeterministicInboxTriage, sortInboxQueue, validateSafeInboxDraft,
} from './inboxTriage';
import {
  creatorOwnedMaterials, referencedAssetIdsForRun,
  sanitizedClaimedCreatorMaterialIds, selectUsedMaterialsForRun,
} from './runAssetReferences';
import {
  JUDGE_UNKNOWN_LABEL, describeJudgeChange, normalizeJudgeIdentity,
} from './judgeRecord';
import {
  VISUAL_EVIDENCE_VERSION, auditVisualEvidence, measureVisualEvidence,
  sanitizeVisualEvidence, scenesFingerprint,
} from './visualEvidence';

// Batch 72 Track A: batch71 hunt owner fixes 1-4 at source.
// Fake numbers only; no provider/network/ledger/data writes.
// Approval gate and licence honesty untouched: nothing here
// publishes, auto-approves, or clears a licence — direct asset
// references still surface every twin to the rights gate.
const PHONE = '9876543210';
const noEcho = (v: unknown) => {
  const json = (JSON.stringify(v) ?? '').toLowerCase();
  expect(json).not.toContain(PHONE);
  expect(json).not.toContain('guaranteed');
  expect(json).not.toContain('rights cleared');
  expect(json).not.toContain('nan');
  expect(json).not.toContain('infinity');
};
const throwing = (key: string) => {
  const obj: Record<string, unknown> = {};
  Object.defineProperty(obj, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE}`); },
  });
  return obj;
};

describe('batch72A owner fix 1: inboxTriage leet/spaced self-harm', () => {
  it('leet/spaced self-harm routes to sensitive handling, drafting blocked', () => {
    for (const t of [
      'k1ll myself', 'k i l l myself', 'suic1de tonight',
      'su1c1dal thoughts', 'k-i-l-l myself', 's u i c i d e',
      'h@ng myself', 'sl1t my wrist', 'please k1ll me',
    ]) {
      const r = runDeterministicInboxTriage(t, 'instagram_dm');
      expect(r.category).toBe('safety_flag');
      expect(r.safetyFlag).toBe('self_harm');
      expect(r.aiDraftBlocked).toBe(true);
    }
  });
  it('scoped leet and ordinary messages stay standard/brand', () => {
    for (const t of [
      'this beat k1lls it, great reel', 'skill myself in editing, tips?',
      'nice reel bhai, bahut badhiya', 'one two three, testing the mic',
    ]) {
      const r = runDeterministicInboxTriage(t, 'instagram_dm');
      expect(r.category).toBe('audience_comment');
      expect(r.aiDraftBlocked).toBe(false);
    }
    expect(runDeterministicInboxTriage(
      'collab? share your rate card', 'instagram_dm').category)
      .toBe('brand_enquiry');
  });
  it('spelled-out phone/price drafts block with empty safeDraft', () => {
    for (const d of [
      'call me at nine eight seven six five, price five thousand only',
      'nine eight seven six five four three two one zero',
      'five thousand only for this reel',
      'rate is five thousand, let me know',
      'charge ten thousand please',
    ]) {
      const r = validateSafeInboxDraft(d);
      expect(r.blocked).toBe(true);
      expect(r.safeDraft).toBe('');
      expect(r.warnings.length).toBeGreaterThan(0);
    }
    for (const d of [
      'thanks so much for watching, glad it helped!',
      'five thousand people watched, thank you!',
      'one two three, testing — thanks for watching',
    ]) {
      expect(validateSafeInboxDraft(d).blocked).toBe(false);
    }
  });
  it('sortInboxQueue fails closed on throwing getters/corrupt, no throw', () => {
    const base = {
      creatorId: 'x', channel: 'instagram_dm', senderHandle: '@x',
      rawText: 'hi', priorityRank: 3, safetyFlag: 'none',
      aiDraftBlocked: false, triageReasoning: 't', costUsd: 0,
    };
    const corrupt = throwing('category');
    corrupt.id = 'corrupt';
    corrupt.status = 'pending_approval';
    corrupt.receivedAt = '2026-01-01';
    let sorted: unknown[] = [];
    expect(() => {
      sorted = sortInboxQueue([
        { ...base, id: 'brand', category: 'brand_enquiry', status: 'pending_approval', receivedAt: '2026-01-02' },
        corrupt,
        null, 'junk',
        { ...base, id: 'comment', category: 'audience_comment', status: 'pending_approval', receivedAt: '2026-01-03' },
      ] as never);
    }).not.toThrow();
    // Unreadable item surfaces first for the creator; brand next.
    expect((sorted[0] as { id: string }).id).toBe('corrupt');
    expect((sorted[1] as { id: string }).id).toBe('brand');
    expect(sortInboxQueue(null as never)).toEqual([]);
    expect(sortInboxQueue('junk' as never)).toEqual([]);
  });
});

describe('batch72A owner fix 2: runAssetReferences twins/phone/bounds', () => {
  const twin = [
    { id: 'A1', origin: 'creator_original' },
    { id: 'a1', origin: 'licensed_stock' },
  ] as const;
  it('case/padding twins are ambiguous: creator claim not trusted', () => {
    expect(creatorOwnedMaterials(twin)).toEqual([]);
    expect(sanitizedClaimedCreatorMaterialIds(['A1'], twin)).toEqual([]);
    expect(sanitizedClaimedCreatorMaterialIds(['a1'], twin)).toEqual([]);
    const padded = [
      { id: ' A1 ', origin: 'creator_original' },
      { id: 'a1', origin: 'licensed_stock' },
    ] as const;
    expect(creatorOwnedMaterials(padded)).toEqual([]);
    expect(sanitizedClaimedCreatorMaterialIds(['A1'], padded)).toEqual([]);
    // Single creator row still trusted; case-variant claim is not.
    const single = [{ id: 'A1', origin: 'creator_original' }] as const;
    expect(sanitizedClaimedCreatorMaterialIds(['A1'], single)).toEqual(['A1']);
    expect(sanitizedClaimedCreatorMaterialIds(['a1'], single)).toEqual([]);
  });
  it('direct reference selects every twin for the rights gate', () => {
    const used = selectUsedMaterialsForRun(
      { scenes: [{ visualAssetId: 'A1' }] } as never, twin);
    expect(used.map((m) => m.origin).sort())
      .toEqual(['creator_original', 'licensed_stock']);
    // Claim-only run selects nothing (claim untrusted).
    expect(selectUsedMaterialsForRun(
      { usedCreatorMaterialIds: ['A1'] } as never, twin)).toEqual([]);
  });
  it('phone-like asset ids refused everywhere, real ids kept', () => {
    const run = {
      scenes: [{ visualAssetId: PHONE }, { visualAssetId: '98765-43210' },
        { visualAssetId: `${PHONE}a` }, { visualAssetId: 'mat-1735689600000' }],
      licensedMusicAssetId: PHONE,
      usedCreatorMaterialIds: [PHONE],
    } as never;
    const ids = referencedAssetIdsForRun(run, [
      { id: PHONE, origin: 'creator_original' },
    ] as const);
    expect(ids).toEqual(['mat-1735689600000']);
    noEcho(ids);
    expect(creatorOwnedMaterials([
      { id: PHONE, origin: 'creator_original' },
    ] as const)).toEqual([]);
  });
  it('bounds and throwing getters degrade, never throw', () => {
    const manyScenes = {
      scenes: Array.from({ length: 101 }, (_, i) => ({ visualAssetId: `s${i}` })),
      usedCreatorMaterialIds: ['m1'],
    } as never;
    const mats = [{ id: 'm1', origin: 'creator_original' }] as const;
    let ids: string[] = [];
    expect(() => { ids = referencedAssetIdsForRun(manyScenes, mats); })
      .not.toThrow();
    expect(ids.length).toBe(100); // direct refs capped, claim untrusted
    expect(ids).not.toContain('m1');
    expect(sanitizedClaimedCreatorMaterialIds(
      Array.from({ length: 501 }, () => 'm1'), mats)).toEqual([]);
    expect(creatorOwnedMaterials(
      Array.from({ length: 5001 }, () => (
        { id: 'm1', origin: 'creator_original' as const })))).toEqual([]);
    const getterRun = {
      scenes: [throwing('visualAssetId'), { visualAssetId: 'ok-1' }],
      usedCreatorMaterialIds: ['m1'],
    } as never;
    expect(() => referencedAssetIdsForRun(getterRun, mats)).not.toThrow();
    expect(referencedAssetIdsForRun(getterRun, mats)).toEqual(['ok-1', 'm1']);
    expect(referencedAssetIdsForRun(throwing('scenes') as never, mats))
      .toEqual([]);
    expect(selectUsedMaterialsForRun(getterRun, [
      throwing('id') as never, ...mats,
    ] as never).map((m: { id: string }) => m.id)).toEqual(['m1']);
  });
});

describe('batch72A owner fix 3: judgeRecord 9+ digit model ids', () => {
  const hash = 'a1b2c3d4e5f6';
  it('phone dressed as model is not recorded/comparable', () => {
    for (const reviewerModel of [
      `${PHONE}a`, '98765/43210', PHONE, 'model-987654321',
      'gemini-98765-43210', 'x987654321y',
    ]) {
      const bad = { reviewerModel, judgePromptHash: hash };
      expect(normalizeJudgeIdentity(bad).recorded).toBe(false);
      expect(normalizeJudgeIdentity(bad).reviewerModel).toBe('');
      expect(describeJudgeChange(bad, bad)).toBe(JUDGE_UNKNOWN_LABEL);
      noEcho(normalizeJudgeIdentity(bad));
    }
  });
  it('clean model ids still comparable', () => {
    const judge = { reviewerModel: 'gemini-2.5-flash', judgePromptHash: hash };
    expect(normalizeJudgeIdentity(judge).recorded).toBe(true);
    expect(describeJudgeChange(judge, { ...judge })).toBeNull();
    expect(normalizeJudgeIdentity({
      reviewerModel: 'provider/model-1.2:free', judgePromptHash: hash,
    }).recorded).toBe(true);
  });
});

describe('batch72A owner fix 4: visualEvidence future/aspect/rects/fingerprint', () => {
  const clean = {
    source: 'caller_measured' as const,
    method: 'pixels measured on export frame',
    subjectBox: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 },
    canvasAspect: 0.5625,
    meanColour: { r: 10, g: 20, b: 30, scale: '0-255' as const },
    typeBasePx: 40,
    layoutRects: [{ label: 'caption', x: 0, y: 0, w: 100, h: 40 }],
    captionBand: { alpha: 0.6 },
    measuredAt: '2026-01-01T00:00:00.000Z',
    scenes: [{ sceneNumber: 1, durationSec: 3, onScreenCaption: 'ledger basics' }],
  };
  it('clean evidence still measures and passes audit', () => {
    const ev = measureVisualEvidence(clean);
    expect(ev.unmeasured).toEqual([]);
    expect(ev.canvasAspect).toBe(0.5625);
    expect(auditVisualEvidence(ev, clean.scenes).verdict).toBe('pass');
    expect(sanitizeVisualEvidence(ev)?.measuredAt).toBe(clean.measuredAt);
  });
  it('future measuredAt rejected; implausible aspect unmeasured', () => {
    const future = measureVisualEvidence({
      ...clean, measuredAt: '9999-01-01T00:00:00.000Z',
    });
    expect(future.measuredAt).not.toContain('9999');
    expect(Date.parse(future.measuredAt)).toBeLessThanOrEqual(Date.now());
    expect(sanitizeVisualEvidence({
      ...measureVisualEvidence(clean),
      measuredAt: '9999-01-01T00:00:00.000Z',
    })).toBeUndefined();
    for (const canvasAspect of [1e9, 0.01, 11, NaN, Infinity]) {
      expect(measureVisualEvidence({ ...clean, canvasAspect }).canvasAspect)
        .toBeNull();
      expect(sanitizeVisualEvidence({
        ...measureVisualEvidence(clean), canvasAspect,
      })?.canvasAspect).toBeNull();
    }
    expect(measureVisualEvidence({ ...clean, canvasAspect: 10 }).canvasAspect)
      .toBe(10);
  });
  it('layout-rect over-cap refuses whole, disclosed in count', () => {
    const rects = Array.from({ length: 100 }, (_, i) => (
      { label: `r${i}`, x: 0, y: 0, w: 10, h: 10 }));
    const ev = measureVisualEvidence({ ...clean, layoutRects: rects });
    expect(ev.layoutRects).toBeNull();
    expect(ev.unmeasured).toContain('layoutRects');
    expect(ev.disclosure).toContain('4/5');
    expect(ev.disclosure).not.toContain('5/5');
    const atCap = measureVisualEvidence({
      ...clean, layoutRects: rects.slice(0, 40),
    });
    expect(atCap.layoutRects?.length).toBe(40);
    expect(sanitizeVisualEvidence({
      ...measureVisualEvidence(clean), layoutRects: rects,
    })?.layoutRects).toBeNull();
  });
  it('scenesFingerprint bounded; un-fingerprintable scenes read stale', () => {
    expect(scenesFingerprint(clean.scenes)).toContain('scenes-1-');
    expect(scenesFingerprint(Array.from({ length: 101 }, () => (
      { sceneNumber: 1, durationSec: 3, onScreenCaption: 'x' })))).toBeNull();
    expect(scenesFingerprint([{
      sceneNumber: 1, durationSec: 3, onScreenCaption: 'x'.repeat(100000),
    }])).toBeNull();
    expect(scenesFingerprint([throwing('onScreenCaption') as never])).toBeNull();
    expect(scenesFingerprint(null)).toBeNull();
    const ev = measureVisualEvidence(clean);
    const audit = auditVisualEvidence(ev, [{
      sceneNumber: 1, durationSec: 3, onScreenCaption: 'x'.repeat(100000),
    }]);
    expect(audit.verdict).toBe('unmeasured');
    expect(audit.warns.join(' ')).toContain('stale');
    expect(auditVisualEvidence(ev, []).verdict).toBe('unmeasured');
  });
  it('throwing getters degrade, never throw; version pinned', () => {
    expect(VISUAL_EVIDENCE_VERSION).toContain('visual-evidence-v1');
    let ev: ReturnType<typeof measureVisualEvidence> | null = null;
    expect(() => {
      ev = measureVisualEvidence(throwing('layoutRects') as never);
    }).not.toThrow();
    expect(ev!.unmeasured.length).toBe(5);
    expect(ev!.source).toBe('none');
    expect(sanitizeVisualEvidence(throwing('version'))).toBeUndefined();
    let audit: ReturnType<typeof auditVisualEvidence> | null = null;
    expect(() => {
      audit = auditVisualEvidence(
        throwing('version') as never, clean.scenes);
    }).not.toThrow();
    expect(audit!.verdict).toBe('block');
    noEcho(ev);
  });
});
