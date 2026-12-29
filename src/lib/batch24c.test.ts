import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  RETENTION_CALIBRATION, auditCaptionAccessibilityStrict, auditPlatformPresets,
  auditRetentionClaim, checkFigureProvenance, displayWidth, extractFigures,
  graphemeCount, parseColourLoose, wrapRetentionPrediction,
} from './batch24cGuards';
import { parseBuyerFigures } from './proofCard';
import {
  PLATFORM_PRESETS, auditCaptionAccessibility, predictRetentionCliffs,
} from './reelFinishOptions';

// Batch 24C — dry fixtures only; no network/quota/publish.

const line = (text: string, channel = 'spoken') => [{ id: 's1', text, channel }];

describe('figure provenance: false-block cases now trace', () => {
  it('₹40,000 traces as 40k, forty thousand, Rs 40000, 0.4 lakh', () => {
    for (const script of ['₹40k idle', 'forty thousand rupees idle', 'Rs 40000 idle', '₹0.4 lakh idle']) {
      const r = checkFigureProvenance({ lines: line(script), buyerDetail: 'my ₹40,000 sits idle' });
      assert.equal(r.verdict, 'pass', `${script}: ${JSON.stringify(r.traces)}`);
    }
  });
  it('1.5 lakh traces as 150000 / 1,50,000 / ₹1.5L', () => {
    for (const script of ['₹150000 saved', '₹1,50,000 saved', '₹1.5L saved']) {
      const r = checkFigureProvenance({ lines: line(script), buyerDetail: 'saved 1.5 lakh rupees' });
      assert.equal(r.verdict, 'pass', script);
    }
  });
  it('buyer spelled figure traces to digit script (parseBuyerFigures reads it, batch44A)', () => {
    assert.equal(parseBuyerFigures('forty thousand rupees idle')[0]?.value, 40000);
    const r = checkFigureProvenance({ lines: line('₹40,000 idle', 'caption'), buyerDetail: 'forty thousand rupees idle' });
    assert.equal(r.verdict, 'pass');
  });
  it('percent word/sign and counts/dates trace', () => {
    assert.equal(checkFigureProvenance({ lines: line('up 20%'), buyerDetail: 'rose 20 percent' }).verdict, 'pass');
    assert.equal(checkFigureProvenance({ lines: line('three days late'), buyerDetail: '3 days late' }).verdict, 'pass');
    assert.equal(checkFigureProvenance({ lines: line('since 2024'), buyerDetail: 'started in 2024' }).verdict, 'pass');
    assert.equal(checkFigureProvenance({ lines: line('on 12 Dec 2026'), brief: 'event 12 December 2026' }).verdict, 'pass');
  });
  it('range with shared scale traces both ends', () => {
    const r = checkFigureProvenance({ lines: line('₹40-50k range'), buyerDetail: 'between ₹40,000 and ₹50,000' });
    assert.equal(r.verdict, 'pass', JSON.stringify(r.traces));
  });
  it('declared structural count traces disclosed', () => {
    const r = checkFigureProvenance({
      lines: line('3 leaks draining you'), buyerDetail: 'rent rose',
      structural: [{ value: 3, reason: 'pointCount' }],
    });
    assert.equal(r.traces[0].status, 'structural');
    assert.equal(r.verdict, 'pass');
  });
});

describe('figure provenance: false-pass cases now block', () => {
  it('unit swap blocks: ₹40,000 -> $40,000 / 40,000% / 3 days -> 3 weeks', () => {
    for (const [script, detail] of [
      ['$40,000 idle', '₹40,000 idle'], ['40,000% growth', '₹40,000 idle'],
      ['3 weeks late', '3 days late'], ['₹20 fee', 'rose 20 percent'],
    ] as const) {
      const r = checkFigureProvenance({ lines: line(script), buyerDetail: detail });
      assert.equal(r.verdict, 'block', script);
    }
  });
  it('invented small count / year / teen word blocks (skipped by parseBuyerFigures)', () => {
    assert.deepEqual(parseBuyerFigures('7 kids'), []); // existing gap
    assert.equal(checkFigureProvenance({ lines: line('7 kids at home'), buyerDetail: '2 kids at home' }).verdict, 'block');
    assert.equal(checkFigureProvenance({ lines: line('since 2025'), buyerDetail: 'since 2024' }).verdict, 'block');
    assert.equal(checkFigureProvenance({ lines: line('thirteen lakh gone'), buyerDetail: 'savings gone' }).verdict, 'block');
    assert.equal(checkFigureProvenance({ lines: line('double your money'), buyerDetail: 'grow your money' }).verdict, 'block');
  });
  it('spoken invented figure blocks (on-screen guard never read spoken)', () => {
    const r = checkFigureProvenance({
      lines: [{ id: 's1', text: 'I lost ninety thousand rupees', channel: 'spoken' }],
      buyerDetail: 'I lost some money',
    });
    assert.equal(r.verdict, 'block');
  });
  it('no buyer detail: every figure untraced; placeholder blocks', () => {
    assert.equal(checkFigureProvenance({ lines: line('₹40,000 idle') }).verdict, 'block');
    assert.equal(checkFigureProvenance({ lines: line('[your amount] idle'), buyerDetail: 'x' }).verdict, 'block');
  });
  it('ambiguous scale never traces at a guess', () => {
    for (const script of ['1.5L saved', '40.000 saved', '₹40,50 saved']) {
      const r = checkFigureProvenance({ lines: line(script), buyerDetail: 'saved 150000 rupees, fee 40000 rupees' });
      assert.equal(r.verdict, 'block', script);
      assert.ok(r.traces.some((t) => t.status === 'ambiguous'), script);
    }
  });
  it('unit added/dropped is weak warn, not silent pass', () => {
    const r = checkFigureProvenance({ lines: line('₹40,000 idle'), buyerDetail: '40000 sitting idle' });
    assert.equal(r.verdict, 'warn');
    assert.equal(r.traces[0].status, 'weak');
  });
  it('extractFigures reads k/L/cr/percent/fraction values', () => {
    const figs = extractFigures('40k and ₹2cr and 20% and 1/2');
    assert.deepEqual(figs.map((f) => f.value), [40000, 20000000, 20, 0.5]);
  });
});

describe('retention calibration honesty', () => {
  it('wrapper discloses weights version + n=0, hazard not probability', () => {
    const r = wrapRetentionPrediction([
      { id: 'hook', startSec: 0, endSec: 3, hasRetentionDevice: true, deliversPayoff: true },
      { id: 'setup', startSec: 3, endSec: 16, isSetupOnly: true },
    ]);
    assert.equal(r.calibration.calibrationN, 0);
    assert.match(r.calibration.weightsVersion, /cliff-weights/);
    assert.match(r.label, /NOT a probability/);
    assert.ok(r.cliffs.includes('setup'));
  });
  it('NaN/negative/overlapping beats flagged, never silently safe', () => {
    // Batch 68 flip: NaN timing reads an unmeasured cliff at the
    // owner too, never a calm empty read.
    const ownerRead = predictRetentionCliffs([{ id: 'x', startSec: NaN, endSec: NaN }]);
    assert.equal(ownerRead.cliffs.length, 1);
    assert.match(ownerRead.label, /unmeasured/);
    const r = wrapRetentionPrediction([
      { id: 'x', startSec: NaN, endSec: NaN },
      { id: 'a', startSec: 0, endSec: 10, deliversPayoff: true },
      { id: 'b', startSec: 5, endSec: 8, deliversPayoff: true },
    ]);
    assert.equal(r.invalidBeats.length, 2);
    assert.equal(r.beats.find((b) => b.beatId === 'x')?.hazardScoreNotProbability, null);
  });
  it('overclaim copy refused; honest copy allowed', () => {
    for (const bad of [
      'Measured retention shows a cliff at 8s',
      '62% of viewers will drop here',
      'Retention will be 41% with 90% confidence',
      'High confidence this beat loses people',
    ]) assert.equal(auditRetentionClaim(bad).allowed, false, bad);
    assert.equal(auditRetentionClaim('Heuristic hazard flag (uncalibrated, n=0); check real analytics after posting.').allowed, true);
    assert.equal(RETENTION_CALIBRATION.calibrationN, 0);
  });
});

describe('accessibility strict guard', () => {
  const good = { id: 'c1', startSec: 0, endSec: 2, text: 'Rent rose again', textHex: '#ffffff', backgroundHex: '#000000' };
  it('empty cue list and empty text fail (base audit passes both)', () => {
    // Batch 68 flip: base audit now fails empty/blank cues itself.
    assert.equal(auditCaptionAccessibility([]).verdict, 'fail');
    assert.equal(auditCaptionAccessibility([{ ...good, text: '   ' }]).verdict, 'fail');
    assert.equal(auditCaptionAccessibilityStrict([]).verdict, 'fail');
    assert.equal(auditCaptionAccessibilityStrict([{ ...good, text: '   ' }]).verdict, 'fail');
  });
  it('good cue passes; shorthand/rgb/named colours parse; alpha fails', () => {
    assert.equal(auditCaptionAccessibilityStrict([good]).verdict, 'pass');
    assert.equal(auditCaptionAccessibilityStrict([{ ...good, textHex: '#fff', backgroundHex: 'rgb(0,0,0)' }]).verdict, 'pass');
    assert.deepEqual(parseColourLoose('white'), { r: 255, g: 255, b: 255 });
    assert.equal(parseColourLoose('#ffffffcc'), null);
    assert.equal(auditCaptionAccessibilityStrict([{ ...good, textHex: '#ffffffcc' }]).verdict, 'fail');
    assert.equal(auditCaptionAccessibilityStrict([{ ...good, textHex: 'banana' }]).verdict, 'fail');
  });
  it('zero/negative/NaN durations fail with null cps, never Infinity', () => {
    for (const cue of [
      { ...good, endSec: 0 }, { ...good, startSec: 2, endSec: 1 },
      { ...good, startSec: NaN, endSec: 2 }, { ...good, startSec: -1 },
    ]) {
      const r = auditCaptionAccessibilityStrict([cue]);
      assert.equal(r.verdict, 'fail');
      assert.notEqual(r.cues[0].charsPerSec, Infinity);
    }
  });
  it('nested + unsorted overlaps flag every overlapping cue', () => {
    const cues = [
      { id: 'c', startSec: 6, endSec: 8, text: 'third', textHex: '#fff', backgroundHex: '#000' },
      { id: 'a', startSec: 0, endSec: 10, text: 'outer', textHex: '#fff', backgroundHex: '#000' },
      { id: 'b', startSec: 2, endSec: 4, text: 'inner', textHex: '#fff', backgroundHex: '#000' },
    ];
    const base = auditCaptionAccessibility(cues);
    // Batch 68 flip: base audit flags nested overlaps too.
    assert.ok(base.cues.find((c) => c.cueId === 'c')?.issues.some((i) => i.includes('overlap')));
    const r = auditCaptionAccessibilityStrict(cues);
    assert.equal(r.verdict, 'fail');
    for (const id of ['a', 'b', 'c'])
      assert.ok(r.cues.find((c) => c.cueId === id)?.issues.some((i) => i.includes('overlaps')), id);
  });
  it('unicode: graphemes/width, RTL warn, bidi control fail', () => {
    assert.equal(graphemeCount('👨‍👩‍👧'), 1);
    assert.ok(displayWidth('中文中文') === 8);
    assert.equal(displayWidth('é'), 1);
    const rtl = auditCaptionAccessibilityStrict([{ ...good, text: 'مرحبا بالعالم' }]);
    assert.equal(rtl.verdict, 'warn');
    const bidi = auditCaptionAccessibilityStrict([{ ...good, text: 'safe‮evil' }]);
    assert.equal(bidi.verdict, 'fail');
    // Emoji-heavy line: width guard fires where UTF-16 length misleads.
    const wide = auditCaptionAccessibilityStrict([{ ...good, endSec: 4, text: '中'.repeat(30) }]);
    assert.ok(wide.cues[0].issues.some((i) => i.includes('display-width')));
  });
  it('duplicate ids flagged; missing contrast still warn', () => {
    assert.equal(auditCaptionAccessibilityStrict([good, { ...good, startSec: 3, endSec: 5 }]).verdict, 'fail');
    const { textHex: _t, backgroundHex: _b, ...noColour } = good;
    assert.equal(auditCaptionAccessibilityStrict([noColour]).verdict, 'warn');
  });
});

describe('export preset occlusion audit', () => {
  it('presets aligned to in-tree safe zones (batch 24 fix), planning-labelled', () => {
    const r = auditPlatformPresets();
    assert.notEqual(r.verdict, 'warn');
    for (const p of r.platforms) {
      assert.equal(PLATFORM_PRESETS[p.platform].width, 1080);
      assert.equal(PLATFORM_PRESETS[p.platform].height, 1920);
      assert.equal(p.planningLabelOk, true);
      assert.equal(p.occlusionRisks.length, 0, p.platform);
    }
    assert.match(r.label, /planning defaults/i);
  });
});

describe('batch26 defect regressions (24C)', () => {
  it('#2 NaN/negative caption half-height warns with reason, never passes', () => {
    for (const v of [Number.NaN, -1000, 0, Infinity]) {
      const r = auditPlatformPresets({ captionBlockHalfHeightPx: v });
      assert.equal(r.verdict, 'warn');
      assert.ok(r.platforms.every((p) => p.occlusionRisks.some((x) => /invalid\/unmeasured/.test(x))));
    }
  });
  it('#5 ranges share unit: 40-50%, 3-5 days, 40 to 50 percent, spelled range', () => {
    const pct = extractFigures('save 40-50% today');
    assert.deepEqual(pct.map((f) => [f.value, f.unitKey]), [[40, 'percent'], [50, 'percent']]);
    const days = extractFigures('wait 3-5 days');
    assert.deepEqual(days.map((f) => [f.value, f.unitKey]), [[3, 'plain:days'], [5, 'plain:days']]);
    const to = extractFigures('40 to 50 percent');
    assert.deepEqual(to.map((f) => [f.value, f.unitKey]), [[40, 'percent'], [50, 'percent']]);
    const spelled = extractFigures('forty to fifty percent');
    assert.deepEqual(spelled.map((f) => [f.value, f.unitKey]), [[40, 'percent'], [50, 'percent']]);
    // Traced source in the other range form no longer false-blocks.
    assert.equal(checkFigureProvenance({ lines: line('save 40-50%'), buyerDetail: 'save 40% to 50%' }).verdict, 'pass');
    assert.equal(checkFigureProvenance({ lines: line('wait 3-5 days'), buyerDetail: 'wait 3 days to 5 days' }).verdict, 'pass');
  });
  it('#5 impossible dates are ambiguous, leap day in leap year is fine', () => {
    for (const t of ['31 February 2026', '29 February 2025', '31/02/2026', '31 April 2026']) {
      const figs = extractFigures(`on ${t}`);
      assert.equal(figs.length, 1, t);
      assert.match(figs[0].ambiguous ?? '', /impossible calendar date/, t);
    }
    const leap = extractFigures('on 29 February 2024');
    assert.equal(leap[0].ambiguous, undefined);
    assert.equal(checkFigureProvenance({ lines: line('on 31 February 2026'), buyerDetail: 'on 31 February 2026' }).verdict, 'block');
  });
  it('#5 US-order date flags ambiguous instead of fraction + year', () => {
    const figs = extractFigures('on 12/13/2026');
    assert.equal(figs.length, 1);
    assert.equal(figs[0].unitKey, 'date');
    assert.match(figs[0].ambiguous ?? '', /US month\/day\/year/);
    const dmy = extractFigures('on 13/12/2026');
    assert.equal(dmy[0].ambiguous, undefined);
    assert.equal(dmy[0].value, 20261213);
  });
  it('#6 sound-effect bracket caption does not block; placeholder does', () => {
    assert.equal(checkFigureProvenance({ lines: line('[door slams] then silence'), buyerDetail: 'x' }).verdict, 'pass');
    assert.equal(checkFigureProvenance({ lines: line('[your amount] idle'), buyerDetail: 'x' }).verdict, 'block');
  });
});
