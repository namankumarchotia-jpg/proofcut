// Batch 72 part C — four batch71 hunt options built dry +
// quality-plan advisory wiring. Pure/dry only: no provider,
// network, ledger or filesystem writes; nothing approves/posts.
// server.ts carries the additive batch72 quality-plan field.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH72_QUALITY_SPECS,
  planHarbourLockGateSwingReveal,
  planPortcullisGateRiseReveal,
  planTurnstileArmRotateReveal,
  planTrapdoorPanelDropReveal,
} from './batch72Options';
import {
  batch72QualityAdvisoryLines,
  planBatch72QualityForRun,
} from './batch72QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const PORTCULLIS = {
  buyerDetail: STAKE,
  captionText: 'stall portcullis, rent 5000 paid',
  onScreenCaption: 'stall portcullis, rent 5000 paid',
  portcullisGateRises: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 5, portcullisSource: 'creator_owned',
};
const TURNSTILE = {
  buyerDetail: STAKE,
  captionText: 'stall turnstile arm rotating',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  turnstileArmRotates: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 7, turnstileSource: 'creator_owned',
};
const TRAPDOOR = {
  buyerDetail: STAKE,
  captionText: 'stall trapdoor panel dropping',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  trapdoorPanelDrops: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, trapdoorSource: 'creator_owned',
};
const HARBOURLOCK = {
  buyerDetail: STAKE,
  captionText: 'stall harbour lock gate, rent 5000 paid',
  onScreenCaption: 'stall harbour lock gate, rent 5000 paid',
  harbourLockGateSwings: 1, otherPeopleVisible: false, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, harbourLockSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  portcullis: PORTCULLIS, turnstile: TURNSTILE, trapdoor: TRAPDOOR, harbourLock: HARBOURLOCK,
};

describe('batch72 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH72_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'portcullis-gate-rise-reveal', 'turnstile-arm-rotate-reveal',
      'trapdoor-panel-drop-reveal', 'harbour-lock-gate-swing-reveal',
    ]);
    for (const s of BATCH72_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch72 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planPortcullisGateRiseReveal(PORTCULLIS);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall portcullis, rent 5000 paid');
    const b = planTurnstileArmRotateReveal(TURNSTILE);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall turnstile arm rotating');
    expect(b.value?.steps.join(' ')).toContain('stall rent 5000 paid');
    expect(b.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const c = planTrapdoorPanelDropReveal(TRAPDOOR);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall trapdoor panel dropping');
    expect(c.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const d = planHarbourLockGateSwingReveal(HARBOURLOCK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall harbour lock gate, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, portcullisSource: 'stock' }).verdict)
      .toBe('block');
    const r = planHarbourLockGateSwingReveal({
      ...HARBOURLOCK, harbourLockSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planTurnstileArmRotateReveal({
      ...TURNSTILE, turnstileSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, trapdoorSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch72 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planPortcullisGateRiseReveal({
      ...PORTCULLIS, captionText: 'stall portcullis 9999 paid',
      onScreenCaption: 'stall portcullis 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planTurnstileArmRotateReveal({
      ...TURNSTILE, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planHarbourLockGateSwingReveal({
      ...HARBOURLOCK, captionText: 'stall harbour lock gate ９９９９ paid',
      onScreenCaption: 'stall harbour lock gate ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planTrapdoorPanelDropReveal({
      ...TRAPDOOR, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planTurnstileArmRotateReveal({
      ...TURNSTILE, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, onScreenCaption: 'stall portcullis' }).verdict).toBe('block');
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, portcullisGateRises: 3 }).verdict).toBe('block');
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, addressVisible: undefined }).verdict).toBe('block');
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, facesVisible: undefined }).verdict).toBe('block');
    expect(planPortcullisGateRiseReveal({ ...PORTCULLIS, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTurnstileArmRotateReveal({ ...TURNSTILE, turnstileArmRotates: 2 }).verdict).toBe('block');
    expect(planTurnstileArmRotateReveal({ ...TURNSTILE, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTurnstileArmRotateReveal({ ...TURNSTILE, facesVisible: undefined }).verdict).toBe('block');
    expect(planTurnstileArmRotateReveal({ ...TURNSTILE, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTurnstileArmRotateReveal({ ...TURNSTILE, addressVisible: undefined }).verdict).toBe('block');
    expect(planTurnstileArmRotateReveal({ ...TURNSTILE, payoffLine: TURNSTILE.captionText, onScreenCaption: TURNSTILE.captionText }).verdict).toBe('block');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, facesVisible: undefined }).verdict).toBe('block');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, numberPlateVisible: true }).verdict).toBe('block');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, addressVisible: undefined }).verdict).toBe('block');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, trapdoorPanelDrops: 2 }).verdict).toBe('block');
    expect(planTrapdoorPanelDropReveal({ ...TRAPDOOR, payoffLine: TRAPDOOR.captionText, onScreenCaption: TRAPDOOR.captionText }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, harbourLockGateSwings: 2 }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, addressVisible: true }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, facesVisible: undefined }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, takes: 3 }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({ ...HARBOURLOCK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planPortcullisGateRiseReveal({
      ...PORTCULLIS, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planHarbourLockGateSwingReveal({
      ...HARBOURLOCK, buyerDetail: 'stall harbour lock gate rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    // Placeholder / invisible input blocks fail-closed.
    expect(planPortcullisGateRiseReveal({
      ...PORTCULLIS, captionText: '[stall portcullis]',
      onScreenCaption: '[stall portcullis]',
    }).verdict).toBe('block');
    expect(planHarbourLockGateSwingReveal({
      ...HARBOURLOCK, captionText: 'stall\u200b harbour lock gate, rent 5000 paid',
      onScreenCaption: 'stall\u200b harbour lock gate, rent 5000 paid',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planPortcullisGateRiseReveal(bad).verdict).toBe('block');
      expect(planTurnstileArmRotateReveal(bad).verdict).toBe('block');
      expect(planTrapdoorPanelDropReveal(bad).verdict).toBe('block');
      expect(planHarbourLockGateSwingReveal(bad).verdict).toBe('block');
    }
  });
});

describe('batch72 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch72QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'portcullis_gate_rise_reveal', 'turnstile_arm_rotate_reveal',
      'trapdoor_panel_drop_reveal', 'harbour_lock_gate_swing_reveal',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch72QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch72 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch72QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch72QualityForRun(RUN, {
      ...CTX,
      portcullis: {
        ...PORTCULLIS, buyerDetail: 'stall portcullis 9999 paid',
        captionText: 'stall portcullis 9999 paid',
        onScreenCaption: 'stall portcullis 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch72QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch72QualityForRun(run,
        { portcullis: 'junk', harbourLock: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch72QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch72QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch72QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch72 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch72Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch72QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch72QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
    const server = readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('planBatch72QualityForRun');
    expect(server).toContain('batch72');
  });
});
