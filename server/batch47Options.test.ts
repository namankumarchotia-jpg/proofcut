// Batch 47 — four batch47 hunt options built dry + quality-plan
// advisory wiring. Pure/dry only: no provider, network, ledger or
// filesystem writes (server.ts read is read-only assertion);
// nothing approves/posts.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import path from 'path';
import {
  BATCH47_QUALITY_SPECS,
  planBackpackZipCloseCheck,
  planMugSteamRiseCheck,
  planNotebookSpiralClose,
  planDeskLampClickGlow,
} from './batch47Options';
import {
  batch47QualityAdvisoryLines,
  planBatch47QualityForRun,
} from './batch47QualityWiring';

const STAKE = 'paid 5000 rupees rent but earned 3000 rupees from the stall';
const LAMP = {
  buyerDetail: STAKE,
  captionText: 'stall lamp, rent 5000 paid',
  onScreenCaption: 'stall lamp, rent 5000 paid',
  lampClicks: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 5, lampSource: 'creator_owned',
};
const NOTEBOOK = {
  buyerDetail: STAKE,
  captionText: 'stall notebook closing',
  payoffLine: 'stall earned 3000 rupees',
  onScreenCaption: 'stall earned 3000 rupees',
  notebookCloses: 1, handsOnlyDeclared: true, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 1, durationSec: 8, notebookSource: 'creator_owned',
};
const MUG = {
  buyerDetail: STAKE,
  captionText: 'stall mug steam rising',
  payoffLine: 'stall rent 5000 paid',
  onScreenCaption: 'stall rent 5000 paid',
  steamRises: 1, otherLabelsNonSensitiveDeclared: true,
  otherPeopleVisible: false,
  takes: 2, durationSec: 7, mugSource: 'creator_owned',
};
const BACKPACK = {
  buyerDetail: STAKE,
  captionText: 'stall backpack, rent 5000 paid',
  onScreenCaption: 'stall backpack, rent 5000 paid',
  backpackZips: 1, facesVisible: false,
  numberPlateVisible: false, addressVisible: false,
  takes: 2, durationSec: 6, backpackSource: 'creator_owned',
};
const RUN = { buyerDetail: STAKE };
const CTX = {
  lamp: LAMP, notebook: NOTEBOOK, mug: MUG, backpack: BACKPACK,
};

describe('batch47 quality specs', () => {
  test('4 specs, advisory envelope on every spec', () => {
    expect(BATCH47_QUALITY_SPECS.map((s) => s.id)).toEqual([
      'desk-lamp-click-glow', 'notebook-spiral-close',
      'mug-steam-rise-check', 'backpack-zip-close-check',
    ]);
    for (const s of BATCH47_QUALITY_SPECS) {
      expect(s.approvalGate).toBe('human_approval_required');
      expect(s.publishes).toBe(false);
      expect(s.autoPublish).toBe(false);
      expect(s.providerCalls).toBe(0);
      expect(s.approvalEffect).toBe('none_advisory_only');
      expect(s.licenceNote).toContain('never cleared');
    }
  });
});

describe('batch47 planners pass on supplied stake', () => {
  test('all four pass; steps carry stake + supplied text verbatim', () => {
    const a = planDeskLampClickGlow(LAMP);
    expect(a.verdict).toBe('pass');
    expect(a.value?.steps.join(' ')).toContain(STAKE);
    expect(a.value?.steps.join(' ')).toContain('stall lamp, rent 5000 paid');
    const b = planNotebookSpiralClose(NOTEBOOK);
    expect(b.verdict).toBe('pass');
    expect(b.value?.steps.join(' ')).toContain('stall notebook closing');
    expect(b.value?.steps.join(' ')).toContain('stall earned 3000 rupees');
    const c = planMugSteamRiseCheck(MUG);
    expect(c.verdict).toBe('pass');
    expect(c.value?.steps.join(' ')).toContain('stall mug steam rising');
    expect(c.value?.spec.liveQuotaLanes).toEqual(['stt', 'critique']);
    const d = planBackpackZipCloseCheck(BACKPACK);
    expect(d.verdict).toBe('pass');
    expect(d.value?.steps.join(' ')).toContain('stall backpack, rent 5000 paid');
  });
  test('stock source needs licence verbatim and warns, never cleared', () => {
    expect(planDeskLampClickGlow({ ...LAMP, lampSource: 'stock' }).verdict)
      .toBe('block');
    const r = planBackpackZipCloseCheck({
      ...BACKPACK, backpackSource: 'stock', licenceNote: 'CC BY as supplied',
    });
    expect(r.verdict).toBe('warn');
    expect(r.value?.licenceVerbatim).toBe('CC BY as supplied');
    expect(r.value?.steps.join(' ')).toContain('not cleared');
    const restrictive = planMugSteamRiseCheck({
      ...MUG, mugSource: 'stock',
      licenceNote: 'editorial only, no commercial use',
    });
    expect(restrictive.verdict).toBe('warn');
    expect(restrictive.warnings.join(' ')).toContain('NOT cleared');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, notebookSource: undefined }).verdict)
      .toBe('block');
  });
});

describe('batch47 planners block invented/unsafe input', () => {
  test('stake is buyerDetail only; invented figures block in any script', () => {
    expect(planDeskLampClickGlow({ ...LAMP, buyerDetail: undefined, hook: STAKE }).verdict)
      .toBe('block');
    expect(planDeskLampClickGlow({
      ...LAMP, captionText: 'stall lamp 9999 paid',
      onScreenCaption: 'stall lamp 9999 paid',
    }).verdict).toBe('block');
    // Devanagari figure not in buyerDetail.
    expect(planMugSteamRiseCheck({
      ...MUG, payoffLine: 'stall rent ९९९९ paid',
      onScreenCaption: 'stall rent ९९९९ paid',
    }).verdict).toBe('block');
    // Fullwidth figure not in buyerDetail.
    expect(planBackpackZipCloseCheck({
      ...BACKPACK, captionText: 'stall backpack ９９９９ paid',
      onScreenCaption: 'stall backpack ９９９９ paid',
    }).verdict).toBe('block');
    // Spelled figure not in buyerDetail.
    expect(planNotebookSpiralClose({
      ...NOTEBOOK, payoffLine: 'stall earned five thousand rupees',
      onScreenCaption: 'stall earned five thousand rupees',
    }).verdict).toBe('block');
    // Guarantee word the stake never made.
    expect(planMugSteamRiseCheck({
      ...MUG, payoffLine: 'stall rent 5000 guaranteed',
      onScreenCaption: 'stall rent 5000 guaranteed',
    }).verdict).toBe('block');
  });
  test('verbatim, declaration, takes and sensitive gates', () => {
    expect(planDeskLampClickGlow({ ...LAMP, onScreenCaption: 'stall lamp' }).verdict).toBe('block');
    expect(planDeskLampClickGlow({ ...LAMP, lampClicks: 3 }).verdict).toBe('block');
    expect(planDeskLampClickGlow({ ...LAMP, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planDeskLampClickGlow({ ...LAMP, otherPeopleVisible: true }).verdict).toBe('block');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, facesVisible: undefined }).verdict).toBe('block');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, addressVisible: undefined }).verdict).toBe('block');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, handsOnlyDeclared: undefined }).verdict).toBe('block');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, notebookCloses: 2 }).verdict).toBe('block');
    expect(planNotebookSpiralClose({ ...NOTEBOOK, payoffLine: NOTEBOOK.captionText, onScreenCaption: NOTEBOOK.captionText }).verdict).toBe('block');
    expect(planMugSteamRiseCheck({ ...MUG, steamRises: 2 }).verdict).toBe('block');
    expect(planMugSteamRiseCheck({ ...MUG, otherLabelsNonSensitiveDeclared: undefined }).verdict).toBe('block');
    expect(planMugSteamRiseCheck({ ...MUG, otherPeopleVisible: undefined }).verdict).toBe('block');
    expect(planBackpackZipCloseCheck({ ...BACKPACK, backpackZips: 2 }).verdict).toBe('block');
    expect(planBackpackZipCloseCheck({ ...BACKPACK, numberPlateVisible: true }).verdict).toBe('block');
    expect(planBackpackZipCloseCheck({ ...BACKPACK, takes: 3 }).verdict).toBe('block');
    expect(planBackpackZipCloseCheck({ ...BACKPACK, durationSec: 11 }).verdict).toBe('block');
    // Sensitive identifier in a supplied line blocks.
    expect(planDeskLampClickGlow({
      ...LAMP, captionText: 'account number 5000 stall',
      onScreenCaption: 'account number 5000 stall',
    }).verdict).toBe('block');
    // Sensitive identifier in buyerDetail itself blocks.
    expect(planBackpackZipCloseCheck({
      ...BACKPACK, buyerDetail: 'stall backpack rent 5000 paid, otp 123456',
    }).verdict).toBe('block');
    for (const bad of [null, 42, 'junk', []]) {
      expect(planDeskLampClickGlow(bad).verdict).toBe('block');
      expect(planNotebookSpiralClose(bad).verdict).toBe('block');
      expect(planMugSteamRiseCheck(bad).verdict).toBe('block');
      expect(planBackpackZipCloseCheck(bad).verdict).toBe('block');
    }
  });
});

describe('batch47 quality-plan wiring (advisory, dry)', () => {
  test('full context: 4 sections pass, envelope none/0/false, 5 lines', () => {
    const plan = planBatch47QualityForRun(RUN, CTX);
    expect(plan.approvalEffect).toBe('none_advisory_only');
    expect(plan.providerCalls).toBe(0);
    expect(plan.publishes).toBe(false);
    expect(plan.sections.map((s) => s.id)).toEqual([
      'desk_lamp_click_glow', 'notebook_spiral_close',
      'mug_steam_rise_check', 'backpack_zip_close_check',
    ]);
    expect(plan.sections.map((s) => s.verdict)).toEqual(['pass', 'pass', 'pass', 'pass']);
    const lines = batch47QualityAdvisoryLines(plan);
    expect(lines).toHaveLength(5);
    expect(lines.slice(0, 4).every((l) => l.startsWith('Batch47 quality'))).toBe(true);
    expect(lines[4]).toContain('0 provider calls');
  });
  test('no buyerDetail: every section blocks, hook never substituted', () => {
    const plan = planBatch47QualityForRun({ buyerDetail: undefined }, CTX);
    expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
    expect(plan.sections[0].reasons.join(' ')).toContain('never substituted');
  });
  test('caller context cannot override the persisted stake', () => {
    const plan = planBatch47QualityForRun(RUN, {
      ...CTX,
      lamp: {
        ...LAMP, buyerDetail: 'stall lamp 9999 paid',
        captionText: 'stall lamp 9999 paid',
        onScreenCaption: 'stall lamp 9999 paid',
      },
    });
    expect(plan.sections[0].verdict).toBe('block');
    expect(plan.sections[0].reasons.join(' ')).toContain('9999');
  });
  test('absent/corrupt context blocks every section, never throws', () => {
    expect(planBatch47QualityForRun(RUN, {}).sections.every((s) => s.verdict === 'block')).toBe(true);
    for (const run of [null, 42, {}, { buyerDetail: 7 }]) {
      const plan = planBatch47QualityForRun(run,
        { lamp: 'junk', backpack: 7 } as never);
      expect(plan.sections).toHaveLength(4);
      expect(plan.sections.every((s) => s.verdict === 'block')).toBe(true);
      expect(batch47QualityAdvisoryLines(plan).length).toBeGreaterThan(0);
    }
    expect(batch47QualityAdvisoryLines(null)[0]).toContain('block');
    expect(batch47QualityAdvisoryLines(
      { approvalEffect: 'approved', publishes: true, providerCalls: 1, sections: [] })[0])
      .toContain('not passed');
  });
  test('batch47 sources stay dry/advisory, read-only check', () => {
    const opts = readFileSync(path.join(process.cwd(), 'server/batch47Options.ts'), 'utf8');
    const wiring = readFileSync(path.join(process.cwd(), 'server/batch47QualityWiring.ts'), 'utf8');
    expect(opts).toContain('providerCalls: 0');
    expect(opts).toContain('none_advisory_only');
    expect(wiring).toContain('planBatch47QualityForRun');
    expect(wiring).not.toContain('saveCreatorWorkspace');
  });
});
