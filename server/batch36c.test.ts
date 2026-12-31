// Batch 36 child C — owner fixes at source for bgmArranger (batch35
// item 4) and costLedger (item 6). Local only; dry, nothing spends,
// publishes or renders beyond pure filter-graph strings.
// @ts-expect-error bun:test types not in tsconfig; runtime is bun test
import { describe, expect, test } from 'bun:test';
import {
  alignToBeat, buildBgmFilterGraph, buildDuckFactorExpr,
  buildGainEnvelopeExpr, buildSidechainDuckFragment,
  clickParamsForShotDistance,
} from './bgmArranger';
import {
  emptyCostLedger, isCostLedger, ledgerSpend, recordCost,
  sanitizeProvenance, seedCostLedgerFromAudit,
} from './costLedger';

const NOW_ISO = '2026-12-14T12:00:00.000Z';
// Live recordCost rejects entries backdated >7 days (batch77), so
// fixtures that actually record spend must stay near real time;
// NOW_ISO remains only for pure-read/corrupt-ledger clocks.
const RECENT_ISO = new Date(Date.now() - 3600_000).toISOString();
const noCorrupt = (s: string) => expect(s).not.toMatch(/NaN|Infinity/);

describe('batch36c bgmArranger duration/intro', () => {
  test('NaN/Infinity/non-positive duration and garbage intro throw, no graph', () => {
    for (const reelDurationSec of [NaN, Infinity, -Infinity, 0, -5]) {
      expect(() => buildBgmFilterGraph({ intro: 'straight', reelDurationSec })).toThrow(RangeError);
    }
    expect(() => buildBgmFilterGraph({ intro: 'bogus' as never, reelDurationSec: 30 })).toThrow(TypeError);
    expect(() => buildBgmFilterGraph(null as never)).toThrow(TypeError);
  });
  test('finite out-of-range duration clamps with disclosure; legit plan unchanged', () => {
    const clamped = buildBgmFilterGraph({ intro: 'straight', reelDurationSec: 300 });
    expect(clamped.reelDurationSec).toBe(180);
    expect(clamped.description).toContain('clamped to 180s');
    const ok = buildBgmFilterGraph({ intro: 'tonal_buildup', reelDurationSec: 12, dropSec: 4 });
    expect(ok.dropSec).toBe(4);
    expect(ok.ducking).toBe('none');
    noCorrupt(ok.filterComplex);
  });
  test('corrupt drop/payoff/bpm/cuts/shotDistance never reach the graph', () => {
    const g = buildBgmFilterGraph({
      intro: 'diegetic_arc', reelDurationSec: 12,
      dropSec: NaN, payoffSec: Infinity, bpm: NaN,
      cutTimestampsSec: [2, NaN, Infinity, 4], shotDistance: 'huge' as never,
      beatTimestampsSec: [NaN, 1, 1, 2],
    });
    noCorrupt(g.filterComplex);
    noCorrupt(g.description);
    expect(g.clickCount).toBe(2);
    expect(Number.isFinite(g.dropSec)).toBe(true);
    expect(g.payoffSec).toBeGreaterThanOrEqual(g.dropSec);
  });
  test('payoff before drop is lifted and disclosed, not a false crescendo', () => {
    const g = buildBgmFilterGraph({
      intro: 'diegetic_arc', reelDurationSec: 30, dropSec: 20, payoffSec: 2,
    });
    expect(g.payoffSec).toBe(20);
    expect(g.description).toContain('lifted to the drop');
  });
});

describe('batch36c bgmArranger voice windows + duck disclosure', () => {
  test('corrupt/outside windows claim no pre-ducked envelope', () => {
    for (const voiceWindows of [
      [{ startSec: NaN, endSec: NaN }],
      [{ startSec: 50, endSec: 60 }],
      [{ startSec: 5, endSec: 5 }],
      [{ startSec: -10, endSec: -1 }],
    ]) {
      const g = buildBgmFilterGraph({ intro: 'straight', reelDurationSec: 30, voiceWindows });
      expect(g.ducking).toBe('none');
      expect(g.effectiveDuckGainUnderVoice).toBeNull();
      expect(g.duckEnvelopeGain).toBe(1);
      expect(g.duckingDisclosure).toContain('no usable voice windows');
      noCorrupt(g.filterComplex);
    }
  });
  test('partially outside window ducks only its in-reel part; dropped counted', () => {
    const g = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 30,
      voiceWindows: [{ startSec: -2, endSec: 5 }, { startSec: NaN, endSec: 9 }],
    });
    expect(g.ducking).toBe('pre-ducked-envelope');
    expect(g.effectiveDuckGainUnderVoice).toBe(0.07);
    expect(g.duckingDisclosure).toContain('1 corrupt/outside voice window(s) dropped');
    noCorrupt(g.filterComplex);
  });
  test('duckGain 5 clamps to 1 disclosed as no duck, not explicit honoured', () => {
    const g = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 30,
      voiceWindows: [{ startSec: 0, endSec: 10 }], duckGain: 5,
    });
    expect(g.duckEnvelopeGain).toBe(1);
    expect(g.duckingDisclosure).toContain('clamped from 5');
    expect(g.duckingDisclosure).toContain('no duck under voice');
  });
  test('in-range explicit duckGain honoured verbatim; corrupt duckGain ignored disclosed', () => {
    const explicit = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10,
      voiceWindows: [{ startSec: 1, endSec: 9 }], duckGain: 0.35, renderGain: 0.08,
    });
    expect(explicit.duckEnvelopeGain).toBe(0.35);
    expect(explicit.effectiveDuckGainUnderVoice).toBe(0.028);
    const corrupt = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10,
      voiceWindows: [{ startSec: 1, endSec: 9 }], duckGain: NaN, renderGain: 99,
    });
    expect(corrupt.duckRenderGain).toBe(1);
    expect(corrupt.duckingDisclosure).toContain('corrupt and ignored');
    noCorrupt(corrupt.filterComplex + corrupt.description);
  });
});

describe('batch36c bgmArranger helpers + sidechain injection', () => {
  test('gain envelope / duck / click / align helpers never emit NaN', () => {
    expect(buildGainEnvelopeExpr([{ t: NaN, gain: NaN }])).toBe('0');
    expect(buildGainEnvelopeExpr([])).toBe('0.8');
    noCorrupt(buildGainEnvelopeExpr([{ t: 0, gain: Infinity }, { t: Infinity, gain: 0.5 }, { t: 2, gain: 0.4 }]));
    expect(buildDuckFactorExpr([{ startSec: 1, endSec: 3 }], NaN)).toBeNull();
    expect(buildDuckFactorExpr([{ startSec: NaN, endSec: 3 }], 0.2)).toBeNull();
    expect(buildDuckFactorExpr('x' as never, 0.2)).toBeNull();
    noCorrupt(buildDuckFactorExpr([{ startSec: 1, endSec: 3 }], Infinity) ?? '');
    const click = clickParamsForShotDistance(NaN);
    expect(Number.isFinite(click.gain) && Number.isFinite(click.lowpassHz)).toBe(true);
    expect(clickParamsForShotDistance('bogus' as never)).toEqual(clickParamsForShotDistance('medium'));
    expect(alignToBeat(NaN, [0.5, 1])).toEqual({ sec: 0.4, snapped: false });
    expect(Number.isFinite(alignToBeat(2.2, [1, 1, 1], { bpm: NaN }).sec)).toBe(true);
    expect(alignToBeat(2.2, 'x' as never).sec).toBe(2.2);
  });
  test('sidechain labels are sanitised: injection/duplicate/reserved throw, NaN params default', () => {
    const ok = buildSidechainDuckFragment({ musicLabel: '[am]', voiceLabel: '[av]', outLabel: '[aducked]' });
    expect(ok).toContain('sidechaincompress=threshold=0.02:ratio=8');
    const nan = buildSidechainDuckFragment({
      musicLabel: '[am]', voiceLabel: '[av]', outLabel: '[aducked]', threshold: NaN, ratio: Infinity,
    });
    noCorrupt(nan);
    for (const bad of ['[am];movie=/etc/passwd[x]', 'am', '[a b]', '[am]\n[evil]', '']) {
      expect(() => buildSidechainDuckFragment({
        musicLabel: bad, voiceLabel: '[av]', outLabel: '[aducked]',
      })).toThrow(TypeError);
    }
    expect(() => buildSidechainDuckFragment({
      musicLabel: '[am]', voiceLabel: '[am]', outLabel: '[aducked]',
    })).toThrow(TypeError);
    expect(() => buildSidechainDuckFragment({
      musicLabel: '[scvoice]', voiceLabel: '[av]', outLabel: '[aducked]',
    })).toThrow(TypeError);
  });
});

describe('batch36c bgmArranger licence', () => {
  test('no licence: unknown, no commercial claim', () => {
    const g = buildBgmFilterGraph({ intro: 'straight', reelDurationSec: 10, commercialAllowed: true });
    expect(g.licenceNote).toBeNull();
    expect(g.commercialAllowed).toBe(false);
    expect(g.licenceDisclosure).toContain('rights unknown');
  });
  test('licence carried verbatim; restrictive blocks commercial claim', () => {
    const note = '  CC BY-NC 4.0 — see https://example.test/licence  ';
    const g = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10, licenceNote: note, commercialAllowed: true,
    });
    expect(g.licenceNote).toBe(note);
    expect(g.commercialAllowed).toBe(false);
    expect(g.licenceDisclosure).toContain('blocks any commercial claim');
    for (const restrictive of ['unknown licence', 'editorial use', 'proprietary', 'personal use only']) {
      expect(buildBgmFilterGraph({
        intro: 'straight', reelDurationSec: 10, licenceNote: restrictive, commercialAllowed: true,
      }).commercialAllowed).toBe(false);
    }
  });
  test('clean licence + asserted commercial survives as caller claim, never cleared', () => {
    const g = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10,
      licenceNote: 'Pixabay Content Licence', commercialAllowed: true,
    });
    expect(g.licenceNote).toBe('Pixabay Content Licence');
    expect(g.commercialAllowed).toBe(true);
    expect(g.description).toContain('does not clear rights');
    const unasserted = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10, licenceNote: 'CC0',
    });
    expect(unasserted.commercialAllowed).toBe(false);
    // Bidi-spoofed licence text cannot carry a commercial claim.
    const spoof = buildBgmFilterGraph({
      intro: 'straight', reelDurationSec: 10,
      licenceNote: 'CC0\u202egnp.exe', commercialAllowed: true,
    });
    expect(spoof.commercialAllowed).toBe(false);
    expect(spoof.licenceNote).toBe('CC0\u202egnp.exe');
  });
});

describe('batch36c costLedger isCostLedger', () => {
  const base = () => ({
    version: 1, totalUsd: 1, unknownCostEvents: 0,
    byDayUsd: { '2026-12-14': 1 }, byMonthUsd: { '2026-12': 1 }, recentEntries: [],
  });
  test('legit ledger passes; negative/NaN/Infinity/proto/bad buckets reject', () => {
    expect(isCostLedger(base())).toBe(true);
    expect(isCostLedger(emptyCostLedger())).toBe(true);
    expect(isCostLedger({ ...base(), totalUsd: -5 })).toBe(false);
    expect(isCostLedger({ ...base(), totalUsd: NaN })).toBe(false);
    expect(isCostLedger({ ...base(), unknownCostEvents: NaN })).toBe(false);
    expect(isCostLedger({ ...base(), unknownCostEvents: 1.5 })).toBe(false);
    expect(isCostLedger({ ...base(), byDayUsd: { '2026-12-14': Infinity } })).toBe(false);
    expect(isCostLedger({ ...base(), byDayUsd: { '2026-12-14': -1 } })).toBe(false);
    expect(isCostLedger({ ...base(), byMonthUsd: { '2026-13': 1 } })).toBe(false);
    expect(isCostLedger({ ...base(), byDayUsd: { '2026-02-30': 1 } })).toBe(false);
    const proto = JSON.parse('{"__proto__": 99, "2026-12-14": 1}');
    expect(isCostLedger({ ...base(), byDayUsd: proto })).toBe(false);
    expect(isCostLedger({ ...base(), byDayUsd: [] })).toBe(false);
    expect(isCostLedger({ ...base(), recentEntries: [{ at: 'junk', stage: 'x', costUsd: 0 }] })).toBe(false);
    expect(isCostLedger(null)).toBe(false);
  });
});

describe('batch36c costLedger ledgerSpend', () => {
  test('missing buckets / corrupt ledger never throw, read NaN', () => {
    expect(() => ledgerSpend({ version: 1, totalUsd: 0, unknownCostEvents: 0 } as never, NOW_ISO)).not.toThrow();
    expect(Number.isNaN(ledgerSpend({ version: 1, totalUsd: 0, unknownCostEvents: 0 } as never, NOW_ISO).todayUsd)).toBe(true);
    expect(Number.isNaN(ledgerSpend(null as never, NOW_ISO).totalUsd)).toBe(true);
    expect(Number.isNaN(ledgerSpend(emptyCostLedger(), 'not-a-date').todayUsd)).toBe(true);
  });
  test('inconsistent totals read NaN, never today/month above lifetime', () => {
    const l = {
      version: 1, totalUsd: 0, unknownCostEvents: 0,
      byDayUsd: { '2026-12-14': 99 }, byMonthUsd: { '2026-12': 99 }, recentEntries: [],
    };
    const spend = ledgerSpend(l as never, NOW_ISO);
    expect(Number.isNaN(spend.todayUsd)).toBe(true);
    expect(Number.isNaN(spend.monthUsd)).toBe(true);
    expect(Number.isNaN(spend.totalUsd)).toBe(true);
  });
  test('legit spend exact; offset clock reads UTC window', () => {
    const l = emptyCostLedger();
    const isoDay = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    recordCost(l, { at: `${isoDay}T23:30:00-05:00`, stage: 'x', costUsd: 2 }); // UTC next day 04:30
    const utcDay = new Date(`${isoDay}T23:30:00-05:00`).toISOString().slice(0, 10);
    expect(ledgerSpend(l, `${utcDay}T12:00:00.000Z`).todayUsd).toBe(2);
    expect(ledgerSpend(l, `${isoDay}T20:00:00-05:00`).todayUsd).toBe(2); // UTC utcDay 01:00
    expect(ledgerSpend(l, `${isoDay}T12:00:00.000Z`).todayUsd).toBe(0);
    expect(ledgerSpend(l, `${utcDay}T12:00:00.000Z`).totalUsd).toBe(2);
  });
});

describe('batch36c costLedger recordCost', () => {
  test('offset timestamps bucket by UTC day/month and store UTC instant', () => {
    // Batch77: live entries backdate at most 7 days, so the offset
    // fixtures are relative to now (same UTC-bucket logic).
    const d1 = new Date(Date.now() - 2 * 86400_000);
    const iso1 = d1.toISOString().slice(0, 10);
    const l = emptyCostLedger();
    recordCost(l, { at: `${iso1}T23:30:00-05:00`, stage: 'x', costUsd: 2 });
    const utc1 = new Date(`${iso1}T23:30:00-05:00`).toISOString();
    expect(Object.keys(l.byDayUsd)).toEqual([utc1.slice(0, 10)]);
    expect(Object.keys(l.byMonthUsd)).toEqual([utc1.slice(0, 7)]);
    expect(l.recentEntries[0].at).toBe(utc1);
    const d2 = new Date(Date.now() - 3 * 86400_000);
    const iso2 = d2.toISOString().slice(0, 10);
    const l2 = emptyCostLedger();
    recordCost(l2, { at: `${iso2}T01:00:00+05:30`, stage: 'x', costUsd: 1 });
    const utc2 = new Date(`${iso2}T01:00:00+05:30`).toISOString();
    expect(Object.keys(l2.byDayUsd)).toEqual([utc2.slice(0, 10)]);
    expect(Object.keys(l2.byMonthUsd)).toEqual([utc2.slice(0, 7)]);
  });
  test('future spend rejected, ledger untouched', () => {
    const l = emptyCostLedger();
    expect(() => recordCost(l, { at: '2999-01-01T00:00:00Z', stage: 'x', costUsd: 1 })).toThrow(RangeError);
    expect(l.totalUsd).toBe(0);
    expect(l.recentEntries.length).toBe(0);
  });
  test('corrupt/NaN/inconsistent ledger rejected', () => {
    const nan = emptyCostLedger(); nan.totalUsd = NaN;
    expect(() => recordCost(nan, { stage: 'x', costUsd: 1 })).toThrow(TypeError);
    const inconsistent = {
      version: 1, totalUsd: 0, unknownCostEvents: 0,
      byDayUsd: {}, byMonthUsd: { '2026-12': 99 }, recentEntries: [],
    };
    expect(() => recordCost(inconsistent as never, { stage: 'x', costUsd: 1 })).toThrow(TypeError);
  });
  test('costUnknown preserved for negative/NaN/absurd cost; totals stay lower bound', () => {
    for (const costUsd of [-3, NaN, Infinity, 1e9]) {
      const l = emptyCostLedger();
      recordCost(l, { at: RECENT_ISO, stage: 'x', costUsd });
      expect(l.totalUsd).toBe(0);
      expect(l.unknownCostEvents).toBe(1);
      expect(l.recentEntries[0].costUnknown).toBe(true);
      expect(l.recentEntries[0].costUsd).toBe(0);
    }
    const l = emptyCostLedger();
    recordCost(l, { at: RECENT_ISO, stage: 'x', costUsd: 0, costUnknown: true });
    expect(l.recentEntries[0].costUnknown).toBe(true);
    recordCost(l, { at: RECENT_ISO, stage: 'y', costUsd: 0.5 });
    expect(l.recentEntries[0].costUnknown).toBeUndefined();
    expect(l.totalUsd).toBe(0.5);
  });
  test('bidi/invisible/control stripped from stage, ids and provenance', () => {
    const l = emptyCostLedger();
    recordCost(l, {
      at: RECENT_ISO, stage: 'gen\u202eerate\nnow', costUsd: 0.1,
      jobId: 'job\u200b-1', runId: 'run\ufeff-2',
      recipeId: 'fast\u2066cut', techniqueIds: ['beat\u202acut', 'beatcut'],
    });
    const e = l.recentEntries[0];
    expect(e.stage).toBe('generatenow');
    expect(e.jobId).toBe('job-1');
    expect(e.runId).toBe('run-2');
    expect(e.recipeId).toBe('fastcut');
    expect(e.techniqueIds).toEqual(['beatcut']);
    expect(sanitizeProvenance({ recipeId: '\u202e\u200b' })).toBeUndefined();
  });
  test('seeding: future/garbage audit events count unknown, not re-dated', () => {
    const l = seedCostLedgerFromAudit([
      { timestamp: '2026-12-09T09:00:00.000Z', stage: 'Gen', costUsd: 0.05 },
      { timestamp: '2999-01-01T00:00:00Z', stage: 'Gen', costUsd: 9 },
      { timestamp: 'junk', stage: 'Gen', costUsd: 9 },
    ], NOW_ISO);
    expect(l.totalUsd).toBe(0.05);
    expect(l.unknownCostEvents).toBe(2);
    expect(l.seededFromAuditEvents).toBe(3);
    expect(isCostLedger(l)).toBe(true);
  });
});
