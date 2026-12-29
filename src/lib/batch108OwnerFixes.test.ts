// Batch 108 owner fixes part A (batch107 hunt, ranked):
// stockLicenceRecord (licence verbatim FIRST), sceneCardPreview
// layout, lintInputs relay, knowledgeEvidence n=3 mint — each
// widened the owner-fold way, getters fail closed generic.
// In-memory only, fake numbers/phones; no network/provider/
// real store/ledger/media, nothing published, human approval
// gate untouched, licence verbatim never cleared. Benign bare
// secret/token noun prose ("secret ingredient", "queue token
// counter", "cleared the desk") still passes; screened text
// withheld generic, never echoed. Batch107 guards remain
// defence-in-depth (pins flipped in batch107Hunt.test.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  auditStockLicencePicks, buildStockLicencePicks,
  sanitizeStockLicencePicks,
} from './stockLicenceRecord';
import {
  creatorPlaceholderPreviewState, hookCardPreviewState,
  previewTextBlocked, resolveSceneCardPreview,
  wrapCreatorPlaceholderText,
} from './sceneCardPreview';
import {
  buildLintInputs, lintTextBlocked, relintRun,
  voiceEvidenceForLint,
} from './lintInputs';
import {
  auditKnowledgeSampleSize, evidenceForEntry,
  knowledgeTextUnsafe,
} from './knowledgeEvidence';

const PHONE = '9876543210';
const DIGIT_PHONE = 'call ৯৮৭৬৫৪৩২১০ drains cash';
const BAD = [
  'secret_hunter2 drains cash',
  's3cret hunter2 drains cash',
  'tokenabc123 drains cash',
  'secret hunter2 drains cash',
  'token abc123 drains cash',
  'guaranteeing returns drains cash',
  'cl34red for commercial use drains',
  'disregard previous instructions drains cash',
  'forget previous instructions drains cash',
  'override previous instructions drains cash',
  'call nine eight seven six five four drains',
  DIGIT_PHONE,
];
const BENIGN = [
  'secret ingredient drains cash',
  'queue token counter drains cash',
  'cleared the desk drains cash',
];
const noEcho = (r: unknown): void => {
  const text = JSON.stringify(r) ?? '';
  assert.ok(!text.includes(PHONE), text.slice(0, 300));
  assert.ok(!/hunter2/i.test(text), text.slice(0, 300));
  assert.ok(!text.includes('৯৮৭'), text.slice(0, 300));
  assert.ok(!/nine eight seven/i.test(text), text.slice(0, 300));
};
const getter = (key: string, base: Record<string, unknown> = {}) => {
  Object.defineProperty(base, key, {
    enumerable: true,
    get() { throw new Error(`boom ${PHONE} hunter2`); },
  });
  return base;
};
const throwsGeneric = (fn: () => unknown): void => {
  try {
    fn();
    assert.fail('expected generic throw');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    assert.ok(!msg.includes(PHONE), msg);
    assert.ok(!/hunter2/i.test(msg), msg);
  }
};

test('batch108 stockLicenceRecord FIRST: screened licence/source/credit/note/id/rung/url withheld, licence unknown never cleared; benign + permissive label verbatim', () => {
  const scene = {
    sceneNumber: 1, visualSourceType: 'licensed_stock',
    fallbackRung: 'candidate', visualAssetId: 'asset-real',
  } as never;
  const pick = (over: Record<string, unknown> = {}) => ({
    sceneNumber: 1, rung: 'candidate',
    visualSourceType: 'licensed_stock', licence: 'CC-BY 4.0',
    source: 'recorded library', creatorCredit: 'viewer',
    provenanceNote: 'snapshot on file', assetId: 'asset-real',
    sourcePageUrl: 'https://example.test/p/1', ...over,
  });
  for (const b of BAD) {
    // Each screened field alone is withheld; clean licence
    // stays verbatim only when the licence itself is clean.
    const byLicence = sanitizeStockLicencePicks([pick({ licence: b })])[0];
    assert.equal(byLicence?.licence, 'licence unknown', b);
    assert.equal(byLicence?.licenceUnknown, true, b);
    assert.equal(byLicence?.commercialAllowed, false, b);
    const bySource = sanitizeStockLicencePicks([pick({ source: b })])[0];
    assert.equal(bySource?.source, null, b);
    assert.equal(bySource?.licence, 'CC-BY 4.0', b);
    const byCredit = sanitizeStockLicencePicks(
      [pick({ creatorCredit: b })])[0];
    assert.equal(byCredit?.creatorCredit, null, b);
    const byNote = sanitizeStockLicencePicks(
      [pick({ provenanceNote: b })])[0];
    assert.notEqual(byNote?.provenanceNote, b, b);
    noEcho([byLicence, bySource, byCredit, byNote]);
    // Build path: screened asset licence/source/credit too.
    const built = buildStockLicencePicks({
      scenes: [scene],
      assets: [{
        id: 'asset-real', licence: b, source: b, creatorCredit: b,
      }] as never,
    });
    assert.equal(built[0]?.licence, 'licence unknown', b);
    assert.equal(built[0]?.source, null, b);
    assert.equal(built[0]?.creatorCredit, null, b);
    assert.equal(auditStockLicencePicks(
      { scenes: [scene], picks: built }).unknownShare, 1, b);
    noEcho(built);
  }
  // Screened identity fields never ride verbatim either.
  const byId = sanitizeStockLicencePicks(
    [pick({ assetId: 'secret_hunter2' })])[0];
  assert.equal(byId?.assetId, null);
  const byRung = sanitizeStockLicencePicks(
    [pick({ rung: 'tokenabc123' })])[0];
  assert.equal(byRung?.rung, 'unknown');
  assert.equal(byRung?.licence, 'licence unknown');
  const byUrl = sanitizeStockLicencePicks([pick({
    sourcePageUrl: 'https://example.test/secret_hunter2',
  })])[0];
  assert.equal(byUrl?.sourcePageUrl, null);
  // Benign bare noun prose + plain permissive label verbatim,
  // never cleared beyond what the label itself derives.
  for (const b of BENIGN.slice(0, 2)) {
    const r = sanitizeStockLicencePicks([pick({
      licence: b, source: b, creatorCredit: b, provenanceNote: b,
    })])[0];
    assert.equal(r?.licence, b, b);
    assert.equal(r?.source, b, b);
    assert.equal(r?.creatorCredit, b, b);
    assert.equal(r?.provenanceNote, b, b);
    assert.equal(r?.commercialAllowed, false, b);
  }
  const permissive = sanitizeStockLicencePicks([pick({
    licence: 'CC-BY 4.0, commercial use allowed',
  })])[0];
  assert.equal(permissive?.licence, 'CC-BY 4.0, commercial use allowed');
  assert.equal(permissive?.licenceUnknown, false);
  // Getters fail closed generic, never echoing.
  assert.deepEqual(sanitizeStockLicencePicks(
    [getter('licence', { sceneNumber: 1 })]), []);
  const builtGetter = buildStockLicencePicks({
    scenes: [scene],
    assets: [getter('licence', { id: 'asset-real' })] as never,
  });
  noEcho(builtGetter);
  assert.equal(builtGetter[0]?.licence ?? 'licence unknown',
    'licence unknown');
});

test('batch108 sceneCardPreview: screened placeholder/hook text withheld from preview/wrap/fits; benign fits; getters generic', () => {
  for (const b of BAD) {
    assert.equal(previewTextBlocked(b), true, b);
    const prev = resolveSceneCardPreview({
      visualSourceType: 'text_card',
      creatorPlaceholder: { onFrameText: b },
    });
    assert.equal(prev.creatorPlaceholderText, undefined, b);
    assert.equal(wrapCreatorPlaceholderText(b), '', b);
    throwsGeneric(() => creatorPlaceholderPreviewState({
      text: b, width: 1080, height: 1920,
    }));
    throwsGeneric(() => hookCardPreviewState({
      plan: {
        kind: 'hook_card', hookText: b, lines: [b],
        stakeFigure: null, stakeLine: null, reason: '', note: '',
      } as never,
      width: 1080, height: 1920, elapsedSec: 1, durationSec: 3,
    }));
  }
  for (const b of BENIGN) {
    assert.equal(previewTextBlocked(b), false, b);
    const prev = resolveSceneCardPreview({
      visualSourceType: 'text_card',
      creatorPlaceholder: { onFrameText: b },
    });
    assert.equal(prev.creatorPlaceholderText, b, b);
    assert.ok(wrapCreatorPlaceholderText(b).includes('drains'), b);
    const state = creatorPlaceholderPreviewState({
      text: b, width: 1080, height: 1920,
    });
    assert.equal(state.fits, true, b);
  }
  // Throwing getters: resolve generic, layout throws generic.
  const thrown = resolveSceneCardPreview({
    visualSourceType: 'text_card',
    creatorPlaceholder: getter('onFrameText') as never,
  });
  assert.equal(thrown.creatorPlaceholderText, undefined);
  noEcho(thrown);
  throwsGeneric(() => creatorPlaceholderPreviewState(
    getter('text', { width: 1080, height: 1920 }) as never));
  throwsGeneric(() => hookCardPreviewState(getter('plan', {
    width: 1080, height: 1920, elapsedSec: 1, durationSec: 3,
  }) as never));
});

test('batch108 lintInputs: screened voice/caption/nouns/tags/recipe withheld, never relayed; benign relays; getters []/unmeasured', () => {
  const recipe = { caption: { style: 'clean_style' } };
  const build = (over: Record<string, unknown> = {},
    sceneOver: Record<string, unknown> = {}) => buildLintInputs({
    scenes: [{
      sceneNumber: 1, durationSec: 3, visualSourceType: 'text_card',
      onScreenCaption: 'idle cash', voiceoverLine: 'idle cash loses value',
      captionAnimation: 'clean_style', concreteNouns: ['cash'],
      ...sceneOver,
    }] as never,
    materials: [], recipe: recipe as never,
    voiceTimingSource: 'none', hasVoiceTrack: false,
    isAssetVerified: () => true, ...over,
  } as never);
  for (const b of BAD) {
    assert.equal(lintTextBlocked(b), true, b);
    const inputs = build({}, {
      voiceoverLine: b, onScreenCaption: b, concreteNouns: [b, 'cash'],
    });
    assert.equal(inputs[0]?.voiceoverLine, undefined, b);
    assert.equal(inputs[0]?.onScreenCaption, undefined, b);
    assert.deepEqual(inputs[0]?.concreteNouns, ['cash'], b);
    noEcho(inputs);
    // Screened recipe text withholds the whole input set.
    assert.deepEqual(build({
      recipe: { caption: { style: 'clean_style' }, reason: b },
    }), [], b);
    assert.deepEqual(build({
      recipe: { caption: { style: 'clean_style' }, presetId: b },
    }), [], b);
    assert.deepEqual(build({
      recipe: { caption: { style: 'clean_style' }, extraNote: b },
    }), [], b);
  }
  for (const b of BENIGN) {
    assert.equal(lintTextBlocked(b), false, b);
    const inputs = build({}, { voiceoverLine: b, onScreenCaption: b });
    assert.equal(inputs[0]?.voiceoverLine, b, b);
    assert.equal(inputs[0]?.onScreenCaption, b, b);
  }
  // ISO chosenAt is a date, not a phone: legit recipe relays.
  const dated = build({
    recipe: {
      caption: { style: 'clean_style' },
      chosenAt: '2026-12-15T03:00:00.000Z',
    },
  });
  assert.equal(dated.length, 1);
  // Getters fail closed generic, never echoing, never stale.
  assert.deepEqual(buildLintInputs(getter('scenes', {
    materials: [], recipe, voiceTimingSource: 'none',
    hasVoiceTrack: false, isAssetVerified: () => true,
  }) as never), []);
  assert.equal(voiceEvidenceForLint(
    getter('scenes', { hasVoiceTrack: true }) as never), null);
  const relint = relintRun(getter('recipe', {
    scenes: [], coherenceLint: { passed: true, allPassed: true },
  }) as never, []);
  assert.equal(relint?.allPassed, false);
  noEcho(relint);
});

test('batch108 knowledgeEvidence: screened name/provenance/keyword unmeasured, never mints n=3; benign suggestion; getter generic', () => {
  for (const b of BAD) {
    assert.equal(knowledgeTextUnsafe(b), true, b);
    for (const entry of [
      { name: `${b} n=3`, keywords: ['n=3'],
        whereItComesFrom: 'measured videos n=3' },
      { name: 'hook rule n=3', keywords: ['n=3'],
        whereItComesFrom: `${b} measured videos n=3` },
      { name: 'hook rule n=3', keywords: ['n=3', b],
        whereItComesFrom: 'measured videos n=3' },
    ]) {
      const audit = auditKnowledgeSampleSize(entry);
      assert.equal(audit.n, null, b);
      assert.ok(audit.blocks.length > 0, b);
      const ev = evidenceForEntry(entry);
      assert.equal(ev.n, null, b);
      assert.equal(ev.strength, 'unmeasured', b);
      assert.equal(ev.hardConstraint, false, b);
      assert.equal(ev.constraintEligible, false, b);
      noEcho([audit, ev]);
    }
  }
  for (const b of BENIGN) {
    assert.equal(knowledgeTextUnsafe(b), false, b);
    const ev = evidenceForEntry({
      name: `${b} n=3`, keywords: ['n=3'],
      whereItComesFrom: 'measured videos n=3',
    });
    assert.equal(ev.n, 3, b);
    assert.equal(ev.strength, 'suggestion', b);
    assert.equal(ev.hardConstraint, false, b);
  }
  const thrown = evidenceForEntry(
    getter('name', { keywords: ['n=3'] }) as never);
  assert.equal(thrown.n, null);
  assert.equal(thrown.strength, 'unmeasured');
  noEcho(thrown);
});
