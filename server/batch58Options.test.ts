// Batch 58 track B — four batch57 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch58 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH58_QUALITY_SPECS,
  planMailboxFlagFlipUpReveal,
  planFridgeDoorSealPeelReveal,
  planShowerCurtainRingSlideReveal,
  planRecordSleeveSlideOutReveal,
} from './batch58Options';
import {
  batch58QualityAdvisoryLines,
  planBatch58QualityForRun,
} from './batch58QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const FRIDGE = {
  buyerDetail: STAKE,
  captionText: 'stall fridge, rent 5000 paid',
  onScreenCaption: 'stall fridge, rent 5000 paid',
  fridgeDoorSealPeels: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, fridgeSource: 'creator_owned',
};
const SHOWER = {
  buyerDetail: STAKE,
  captionText: 'stall shower ring sliding',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  showerCurtainRingSlides: 1, bodyVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, showerSource: 'creator_owned',
};
const RECORD = {
  buyerDetail: STAKE,
  captionText: 'stall record sleeve sliding',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  recordSleeveSlideOuts: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, recordSource: 'creator_owned',
};
const MAILBOX = {
  buyerDetail: STAKE,
  captionText: 'stall mailbox, rent 5000 paid',
  onScreenCaption: 'stall mailbox, rent 5000 paid',
  mailboxFlagFlipUps: 1, mailVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, mailboxSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  fridge: FRIDGE, shower: SHOWER, recordSleeve: RECORD, mailbox: MAILBOX,
};

describe('batch58 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH58_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'fridge-door-seal-peel-reveal', 'shower-curtain-ring-slide-reveal',
      'record-sleeve-slide-out-reveal', 'mailbox-flag-flip-up-reveal',
    ]);
    for (const s of BATCH58_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch58 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planFridgeDoorSealPeelReveal(FRIDGE);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall fridge, rent 5000 paid');
    const b = planShowerCurtainRingSlideReveal(SHOWER);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall shower ring sliding');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planRecordSleeveSlideOutReveal(RECORD);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall record sleeve sliding');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planMailboxFlagFlipUpReveal(MAILBOX);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall mailbox, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, fridgeSource: 'stock' }).verdict)
      .toBe('block');
    const r = planMailboxFlagFlipUpReveal({
      ...MAILBOX, mailboxSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planShowerCurtainRingSlideReveal({
      ...SHOWER, showerSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planRecordSleeveSlideOutReveal({ ...RECORD, recordSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch58 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planFridgeDoorSealPeelReveal({
      ...FRIDGE, captionText: 'stall fridge 9999 paid',
      onScreenCaption: 'stall fridge 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planShowerCurtainRingSlideReveal({
      ...SHOWER, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planMailboxFlagFlipUpReveal({
      ...MAILBOX, captionText: 'stall mailbox ９９９９ paid',
      onScreenCaption: 'stall mailbox ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planRecordSleeveSlideOutReveal({
      ...RECORD, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planShowerCurtainRingSlideReveal({
      ...SHOWER, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, onScreenCaption: 'stall fridge' }).verdict).toBe('block');
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, fridgeDoorSealPeels: 3 }).verdict).toBe('block');
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planFridgeDoorSealPeelReveal({ ...FRIDGE, addressVisible: undefined }).verdict).toBe('block');
    expect(planShowerCurtainRingSlideReveal({ ...SHOWER, showerCurtainRingSlides: 2 }).verdict).toBe('block');
    expect(planShowerCurtainRingSlideReveal({ ...SHOWER, bodyVisible: undefined }).verdict).toBe('block');
    expect(planShowerCurtainRingSlideReveal({ ...SHOWER, facesVisible: undefined }).verdict).toBe('block');
    expect(planShowerCurtainRingSlideReveal({ ...SHOWER, numberPlateVisible: true }).verdict).toBe('block');
    expect(planShowerCurtainRingSlideReveal({ ...SHOWER, addressVisible: undefined }).verdict).toBe('block');
    expect(planShowerCurtainRingSlideReveal({ ...SHOWER, payoffLine: SHOWER.captionText, onScreenCaption: SHOWER.captionText }).verdict).toBe('block');
    expect(planRecordSleeveSlideOutReveal({ ...RECORD, facesVisible: undefined }).verdict).toBe('block');
    expect(planRecordSleeveSlideOutReveal({ ...RECORD, numberPlateVisible: true }).verdict).toBe('block');
    expect(planRecordSleeveSlideOutReveal({ ...RECORD, addressVisible: undefined }).verdict).toBe('block');
    expect(planRecordSleeveSlideOutReveal({ ...RECORD, recordSleeveSlideOuts: 2 }).verdict).toBe('block');
    expect(planRecordSleeveSlideOutReveal({ ...RECORD, payoffLine: RECORD.captionText, onScreenCaption: RECORD.captionText }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({ ...MAILBOX, mailboxFlagFlipUps: 2 }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({ ...MAILBOX, mailVisible: undefined }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({ ...MAILBOX, addressVisible: true }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({ ...MAILBOX, numberPlateVisible: true }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({ ...MAILBOX, takes: 3 }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({ ...MAILBOX, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planFridgeDoorSealPeelReveal({
      ...FRIDGE, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planMailboxFlagFlipUpReveal({
      ...MAILBOX, buyerDetail: 'stall mailbox rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planFridgeDoorSealPeelReveal({
      ...FRIDGE, captionText: '[stall fridge]',
      onScreenCaption: '[stall fridge]',
    }).verdict).toBe('block');
    expect(planMailboxFlagFlipUpReveal({
      ...MAILBOX, captionText: 'stall\u200b mailbox, rent 5000 paid',
      onScreenCaption: 'stall\u200b mailbox, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planFridgeDoorSealPeelReveal(bad).verdict).toBe('block');
      expect(planShowerCurtainRingSlideReveal(bad).verdict).toBe('block');
      expect(planRecordSleeveSlideOutReveal(bad).verdict).toBe('block');
      expect(planMailboxFlagFlipUpReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch58 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch58QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'fridge_door_seal_peel_reveal', 'shower_curtain_ring_slide_reveal',
      'record_sleeve_slide_out_reveal', 'mailbox_flag_flip_up_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch58QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch58 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch58QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch58QualityForRun(RUN, {
      ...CTX,
      fridge: {
        ...FRIDGE, buyerDetail: 'stall fridge 9999 paid',
        captionText: 'stall fridge 9999 paid',
        onScreenCaption: 'stall fridge 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch58QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch58QualityForRun(run,
        { fridge: 'junk', mailbox: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch58QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch58QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch58QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch58 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch58Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch58QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch58QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch58QualityForRun');
    expect(server).toContain('batch58');
  });
});
