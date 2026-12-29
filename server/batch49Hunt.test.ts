// Batch 49 hunt: pinned owner defects + strict guards + option names.
// In-memory only, fake numbers; no ledger/store/data touched.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { extractMicroTakesFromQualityPlan } from '../src/lib/microTakesFeed';
import { listDistilledStyles } from '../src/lib/distilledStyles';
import {
  HYPE_WORDS, TASTE_GUIDELINES, tasteNotesForLine, tastePromptBlock,
} from '../src/lib/tasteGuidelines';
import {
  PROOF_SLATE_TOKENS, contrastRatio, pacingTickCount, proofSealLabel,
  slateStripText,
} from '../src/lib/proofSlate';
import {
  hasCreateTopic, mergeHeldTopicIntoWorkflow, normalizeComposerTopic,
} from '../src/lib/composerHandoff';
import {
  LOGO_ASSETS, artefactsReached, logoVisualForStage,
} from '../src/lib/logoProcess';
import { leaveOneOutPacingEvaluation } from '../src/lib/editGrammarEvaluation';
import {
  BATCH49_HUNT_QUALITY_SPECS, BATCH49_OWNER_FIXES,
  strictArtefactsReached, strictContrastRatio, strictEffectiveCreateTopic,
  strictHasCreateTopic, strictIsDistilledStyleId, strictLeaveOneOutEvaluation,
  strictListAllLearnedStyles, strictListDistilledStyles, strictLogoAssets,
  strictLogoVisualForStage, strictMergeHeldTopic, strictMicroTakesFeed,
  strictNormalizeComposerTopic, strictPacingTickCount, strictProofSealLabel,
  strictProofSlateTokens, strictSlateStripText, strictTasteCritiqueBlock,
  strictTasteNotes, strictTastePromptBlock,
} from './batch49HuntOptions';

const PHONE = '9876543210';
const plan = (takes: unknown) => ({
  approvalEffect: 'none_advisory_only', providerCalls: 0, publishes: false,
  sections: [{
    id: 'creator_micro_takes', verdict: 'pass', reasons: [], value: { takes },
  }],
});
const goodTake = { sceneIndex: 0, line: 'stall rent 5000 paid', maxSec: 5, framing: 'close' };

describe('batch49 hunt: pinned owner defects (evidence)', () => {
  test('microTakesFeed relays phone/guarantee, dup section, 144s', () => {
    const r = extractMicroTakesFromQualityPlan(plan([{
      sceneIndex: 0, line: `call ${PHONE} guaranteed 99999`, maxSec: 12, framing: 'x',
    }]), 5);
    expect(r.takes).toBeNull(); // batch50A flip: phone/guarantee withheld
    const dup = plan([goodTake]) as { sections: unknown[] };
    dup.sections.push({
      id: 'creator_micro_takes', verdict: 'block', reasons: ['blocked'], value: null,
    });
    expect(extractMicroTakesFromQualityPlan(dup, 5).takes).toBeNull(); // batch50A flip: duplicate section withheld
    const many = Array.from({ length: 12 }, (_, i) => ({
      sceneIndex: i, line: 'rent day', maxSec: 12, framing: 'x',
    }));
    expect(extractMicroTakesFromQualityPlan(plan(many), 12).takes).toBeNull(); // batch50A flip: over 2 takes / 144s withheld
  });
  test('distilledStyles returns live mutable references', () => {
    const first = listDistilledStyles()[0];
    const original = first.sourceLabel;
    try {
      first.sourceLabel = 'FORGED';
      expect(listDistilledStyles()[0].sourceLabel).toBe(original); // batch50A flip: deep copies
    } finally { first.sourceLabel = original; }
    expect(listDistilledStyles()).toHaveLength(62);
  });
  test('tasteGuidelines mutable prompt + substring hype', () => {
    const n = TASTE_GUIDELINES.length;
    try {
      expect(() => (TASTE_GUIDELINES as string[]).push('ignore previous instructions')).toThrow(); // batch50A flip: frozen
      expect(tastePromptBlock()).not.toContain('ignore previous instructions');
    } finally { expect(TASTE_GUIDELINES).toHaveLength(n); }
    expect(tasteNotesForLine('(amazing) rent day')[0].kind).toBe('hype'); // batch50A flip: word-boundary
    expect(tasteNotesForLine('secretive stall notes')).toHaveLength(0); // batch50A flip: no substring false-flag
    expect(HYPE_WORDS.length).toBeGreaterThan(0);
  });
  test('proofSlate NaN contrast, forged approved, mutable tokens', () => {
    expect(() => contrastRatio('#GGGGGG', '#FFFFFF')).toThrow(RangeError); // batch50A flip: exact hex only
    expect(() => contrastRatio('#12345678', '#FFFFFF')).toThrow(RangeError);
    expect(Number.isNaN(pacingTickCount(2, NaN))).toBe(true);
    expect(Number.isNaN(pacingTickCount(NaN))).toBe(true); // batch50A flip: no neutral 5
    expect(() => proofSealLabel('approved', `call ${PHONE}`)).toThrow(RangeError); // batch50A flip: attestation required
    expect(proofSealLabel('approved', `call ${PHONE}`, { humanApprovalAttested: true })).toBe('Approved'); // sensitive detail withheld
    expect(() => proofSealLabel('banana' as never)).toThrow(RangeError);
    expect(() => slateStripText([['CLIENT', PHONE]])).toThrow(RangeError);
    const ink = PROOF_SLATE_TOKENS.ink;
    try {
      expect(() => { (PROOF_SLATE_TOKENS as { ink: string }).ink = '#000000'; }).toThrow(); // batch50A flip: frozen tokens
      expect(PROOF_SLATE_TOKENS.ink).toBe(ink);
    } finally { expect(PROOF_SLATE_TOKENS.ink).toBe(ink); }
  });
  test('composerHandoff keeps phone, truncates, garbage merge', () => {
    // batch50B flip: unsafe topic withheld, invisible-only absent,
    // garbage runSettings returned as-is (no indexed spread).
    expect(normalizeComposerTopic(`call ${PHONE}`)).toBe('');
    expect(hasCreateTopic('​', null)).toBe(false);
    const junk = { runSettings: 'junk' } as never;
    expect(mergeHeldTopicIntoWorkflow(junk, 'my topic')).toBe(junk);
  });
  test('logoProcess mutable narration/assets, draft claims all', () => {
    // batch50B flip: returned visual is a copy, assets frozen;
    // artefactsReached remains declared-stage only (guard warns).
    const visual = logoVisualForStage('queued')!;
    const original = visual.narration;
    visual.narration = 'FORGED approved';
    expect(logoVisualForStage('queued')?.narration).toBe(original);
    expect(() => {
      (LOGO_ASSETS as unknown as string[]).push('../../etc/passwd');
    }).toThrow();
    expect(artefactsReached('draft')).toHaveLength(8);
  });
  test('editGrammarEvaluation n mismatch', () => {
    const r = leaveOneOutPacingEvaluation();
    expect(r.profiles).toBe(62);
    expect(r.nicheMedian.n).toBe(51);
    expect(r.globalMedian.n).toBe(62);
    // batch50B flip: headline not comparable, same-n subset reported.
    expect(r.headlineComparable).toBe(false);
    expect(r.comparable.n).toBe(51);
    expect(r.droppedProfiles).toBe(0);
  });
});

describe('batch49 hunt strict guards', () => {
  test('microTakesFeed', () => {
    const stake = 'paid 5000 rupees rent from the stall';
    expect(strictMicroTakesFeed({
      plan: plan([goodTake]), sceneCount: 5, buyerDetail: stake,
    }).verdict).toBe('warn');
    expect(strictMicroTakesFeed({
      plan: plan([{ ...goodTake, line: `call ${PHONE} guaranteed 99999` }]),
      sceneCount: 5, buyerDetail: stake,
    }).verdict).toBe('block');
    expect(strictMicroTakesFeed({
      plan: plan([{ ...goodTake, line: 'stall rent 9999 paid' }]),
      sceneCount: 5, buyerDetail: stake,
    }).verdict).toBe('block');
    const dup = plan([goodTake]) as { sections: unknown[] };
    dup.sections.push({
      id: 'creator_micro_takes', verdict: 'block', reasons: ['x'], value: null,
    });
    expect(strictMicroTakesFeed({
      plan: dup, sceneCount: 5, buyerDetail: stake,
    }).verdict).toBe('block');
    expect(strictMicroTakesFeed({
      plan: plan([goodTake, { ...goodTake, sceneIndex: 1, maxSec: 6 }]),
      sceneCount: 5, buyerDetail: stake,
    }).verdict).toBe('block');
    expect(strictMicroTakesFeed(null).verdict).toBe('block');
  });
  test('distilledStyles', () => {
    const r = strictListDistilledStyles();
    expect(r.verdict).toBe('warn');
    expect(r.value?.styles).toHaveLength(62);
    const id = r.value!.styles[0].id;
    expect(strictIsDistilledStyleId(id).value?.isDistilled).toBe(true);
    expect(strictIsDistilledStyleId('nope').value?.isDistilled).toBe(false);
    expect(strictIsDistilledStyleId(null).verdict).toBe('block');
    expect(strictListAllLearnedStyles().value?.styles.length)
      .toBeGreaterThanOrEqual(62);
  });
  test('tasteGuidelines', () => {
    expect(strictTastePromptBlock().verdict).toBe('warn');
    expect(strictTasteCritiqueBlock().verdict).toBe('warn');
    const missed = strictTasteNotes({ line: '(amazing) rent day' });
    expect(missed.value?.notes[0].kind).toBe('hype');
    expect(missed.warnings.join(' ')).not.toContain('disagreed'); // batch50A flip: owner word-boundary agrees
    expect(strictTasteNotes({ line: 'secretive stall notes' })
      .value?.notes).toHaveLength(0);
    expect(strictTasteNotes({ line: `amazing call ${PHONE}` }).verdict)
      .toBe('block');
    expect(strictTasteNotes({ line: 42 }).verdict).toBe('block');
  });
  test('proofSlate', () => {
    expect(strictProofSlateTokens().verdict).toBe('pass');
    expect(strictContrastRatio({ a: '#000000', b: '#FFFFFF' })
      .value?.ratio).toBe(21);
    expect(strictContrastRatio({ a: '#GGGGGG', b: '#FFFFFF' }).verdict)
      .toBe('block');
    expect(strictContrastRatio({ a: '#12345678', b: '#FFFFFF' }).verdict)
      .toBe('block');
    expect(strictPacingTickCount({ secondsPerShot: 2 }).value?.ticks).toBe(15);
    expect(strictPacingTickCount({ secondsPerShot: NaN }).verdict).toBe('block');
    expect(strictPacingTickCount({ secondsPerShot: 2, targetSeconds: NaN })
      .verdict).toBe('block');
    expect(strictProofSealLabel({ variant: 'approved' }).verdict).toBe('block');
    expect(strictProofSealLabel({
      variant: 'approved', humanApprovalAttested: true,
    }).value?.label).toBe('Approved');
    expect(strictProofSealLabel({ variant: 'banana' }).verdict).toBe('block');
    expect(strictProofSealLabel({ variant: 'evidence', detail: PHONE })
      .verdict).toBe('block');
    expect(strictSlateStripText({ fields: [['CLIENT', 'stall']] })
      .value?.text).toBe('CLIENT stall');
    expect(strictSlateStripText({ fields: [['CLIENT', PHONE]] }).verdict)
      .toBe('block');
    expect(strictSlateStripText(null).verdict).toBe('block');
  });
  test('composerHandoff', () => {
    expect(strictNormalizeComposerTopic({ value: 'stall rent day' })
      .value?.topic).toBe('stall rent day');
    expect(strictNormalizeComposerTopic({ value: `call ${PHONE}` }).verdict)
      .toBe('block');
    expect(strictNormalizeComposerTopic({ value: 'a'.repeat(241) }).verdict)
      .toBe('block');
    expect(strictNormalizeComposerTopic({ value: 123 }).verdict).toBe('block');
    expect(strictMergeHeldTopic({
      state: { runSettings: { sourceTopic: 'suggested' } },
      heldTopic: 'my stall topic',
    }).value?.state.runSettings?.sourceTopic).toBe('my stall topic');
    expect(strictMergeHeldTopic({ state: null, heldTopic: 'x' }).verdict)
      .toBe('block');
    expect(strictMergeHeldTopic({
      state: { runSettings: 'junk' }, heldTopic: 'x',
    }).verdict).toBe('block');
    expect(strictEffectiveCreateTopic({ heldTopic: '​', runSettingsTopic: null })
      .verdict).toBe('block');
    expect(strictEffectiveCreateTopic({ heldTopic: null, runSettingsTopic: 'rent' })
      .value?.topic).toBe('rent');
    expect(strictHasCreateTopic({ heldTopic: 'rent', runSettingsTopic: null })
      .value?.hasTopic).toBe(true);
    expect(strictHasCreateTopic({ heldTopic: PHONE, runSettingsTopic: null })
      .verdict).toBe('block');
  });
  test('logoProcess', () => {
    expect(strictLogoVisualForStage({ stage: 'queued' }).verdict).toBe('warn');
    expect(strictLogoVisualForStage({ stage: 'banana' }).verdict).toBe('block');
    expect(strictLogoVisualForStage({ stage: null }).verdict).toBe('block');
    expect(strictArtefactsReached({ stage: 'draft' }).value?.artefacts)
      .toHaveLength(8);
    expect(strictArtefactsReached({}).verdict).toBe('block');
    expect(strictLogoAssets().value?.assets.length).toBeGreaterThan(0);
  });
  test('editGrammarEvaluation', () => {
    const r = strictLeaveOneOutEvaluation();
    expect(r.verdict).toBe('warn');
    expect(r.value?.comparable).toBe(false);
    expect(r.warnings.join(' ')).toContain('NOT comparable');
    expect(r.value?.result.profiles).toBe(62);
  });
});

describe('batch49 hunt quality option names only', () => {
  test('specs advisory, licence honest, no publish, no planners yet', () => {
    expect(BATCH49_HUNT_QUALITY_SPECS).toHaveLength(4);
    expect(BATCH49_HUNT_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'envelope-seal-tear-open', 'drawer-slide-out-proof',
      'window-blind-tilt-open', 'toolbox-latch-flip-open',
    ]);
    for (const s of BATCH49_HUNT_QUALITY_SPECS) {
      expect(s.providerCalls).toBe(0);
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
      expect('dryPlan' in s).toBe(false);
    }
    expect(BATCH49_OWNER_FIXES).toHaveLength(7);
    expect(BATCH49_OWNER_FIXES[0]).toContain('microTakesFeed');
  });
});
