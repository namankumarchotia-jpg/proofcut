import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AUDIO_HOOK_THRESHOLDS, CHECKLIST_FRAME, FIRST_FRAME_THRESHOLDS,
  auditAudioHook, auditBatch24a, auditFirstFrame, planChecklistFrame,
} from './batch24aAudits';
import { coverSafeTextBox } from './layoutSafeZones';

// Batch 24A — dry fixtures only; no decode, network, quota or publish.

const SR = 8000;
/** 0.6s of audio: silence until onsetMs, then constant-amplitude tone. */
function toneFrom(onsetMs: number, amp = 0.5, seconds = 0.6): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  const start = Math.round((onsetMs / 1000) * SR);
  for (let i = start; i < out.length; i++) out[i] = i % 2 === 0 ? amp : -amp;
  return out;
}
const goodAudio = {
  samples: toneFrom(40), sampleRate: SR, firstWordStartSec: 0.08,
  hasBgm: true, bgmLevelDbfs: -28, voiceLevelDbfs: -14,
};

describe('audio-hook audit (first 0.5s)', () => {
  it('clean onset, early word and clear margin pass', () => {
    const a = auditAudioHook(goodAudio);
    assert.equal(a.verdict, 'pass');
    assert.equal(a.deadAirMs, 40);
    assert.equal(a.bgmMarginDb, 14);
    assert.ok((a.peakDbfs ?? 0) > AUDIO_HOOK_THRESHOLDS.onsetPeakWarnDbfs);
  });

  it('dead air over 150ms fails', () => {
    const a = auditAudioHook({ ...goodAudio, samples: toneFrom(300) });
    assert.equal(a.verdict, 'fail');
    assert.equal(a.deadAirMs, 300);
    assert.ok(a.issues.some((i) => /dead air 300ms/.test(i)));
  });

  it('silent hook window fails with no onset', () => {
    const a = auditAudioHook({ ...goodAudio, samples: toneFrom(600) });
    assert.equal(a.verdict, 'fail');
    assert.equal(a.onsetSec, null);
    assert.ok(a.issues.some((i) => /hook window is silent/.test(i)));
  });

  it('weak onset energy warns, inaudible onset fails', () => {
    // amp 0.05 = -26 dBFS peak (warn band); amp 0.01 = -40 dBFS (fail).
    assert.equal(auditAudioHook({ ...goodAudio, samples: toneFrom(40, 0.05) }).verdict, 'warn');
    assert.equal(auditAudioHook({ ...goodAudio, samples: toneFrom(40, 0.01) }).verdict, 'fail');
  });

  it('BGM masking the first word fails; thin margin warns', () => {
    const masked = auditAudioHook({ ...goodAudio, bgmLevelDbfs: -17 }); // margin 3 dB
    assert.equal(masked.verdict, 'fail');
    assert.ok(masked.issues.some((i) => /masks the first word/.test(i)));
    assert.equal(auditAudioHook({ ...goodAudio, bgmLevelDbfs: -23 }).verdict, 'warn'); // 9 dB
  });

  it('late first word fails even with immediate BGM onset', () => {
    const a = auditAudioHook({ ...goodAudio, firstWordStartSec: 0.45 });
    assert.equal(a.verdict, 'fail');
    assert.ok(a.issues.some((i) => /spoken hook lands late/.test(i)));
  });

  it('missing data is unmeasured, never a pass', () => {
    assert.equal(auditAudioHook(null).verdict, 'unmeasured');
    assert.equal(auditAudioHook({}).verdict, 'unmeasured');
    // Good samples alone: first-word + masking still unmeasured.
    const partial = auditAudioHook({ samples: toneFrom(40), sampleRate: SR });
    assert.equal(partial.verdict, 'unmeasured');
    assert.ok(partial.subchecks.some((s) => s.name === 'bgm_masking' && s.status === 'unmeasured'));
    // Samples without a sample rate cannot be timed.
    assert.equal(auditAudioHook({ samples: toneFrom(40) }).verdict, 'unmeasured');
  });

  it('onset-times-only path reads dead air but leaves energy unmeasured', () => {
    const a = auditAudioHook({
      onsetTimesSec: [0.05, 0.3], firstWordStartSec: 0.06, hasBgm: false,
    });
    assert.equal(a.deadAirMs, 50);
    assert.equal(a.verdict, 'unmeasured'); // energy unknown
    const late = auditAudioHook({
      onsetTimesSec: [0.4], firstWordStartSec: 0.41, hasBgm: false,
    });
    assert.equal(late.verdict, 'fail');
  });

  it('no-BGM declaration makes masking not applicable, allowing pass', () => {
    const a = auditAudioHook({
      samples: toneFrom(40), sampleRate: SR, firstWordStartSec: 0.08, hasBgm: false,
    });
    assert.equal(a.verdict, 'pass');
    assert.equal(a.bgmMarginDb, null);
  });

  it('short supplied audio leaves the window partly unmeasured', () => {
    const a = auditAudioHook({ ...goodAudio, samples: toneFrom(40, 0.5, 0.2) });
    assert.equal(a.coverageSec, 0.2);
    assert.equal(a.verdict, 'unmeasured');
  });
});

const goodFrame = {
  hookText: 'Your rent just jumped',
  textRect: { x: 120, y: 480, w: 700, h: 120 },
  textHex: '#ffffff', backgroundHex: '#000000',
  facePresent: true, actionPresent: false,
  flagsSource: 'buyer_supplied' as const,
};

describe('first-frame / hook-frame audit (dry metadata)', () => {
  it('concise hook inside safe band with contrast and face passes', () => {
    const f = auditFirstFrame(goodFrame);
    assert.equal(f.verdict, 'pass');
    assert.equal(f.hookWordCount, 4);
    assert.ok((f.contrastRatio ?? 0) >= 4.5);
    assert.match(f.visionNote, /quota/);
    assert.match(f.disclosure, /no vision quota was spent/);
  });

  it('wordy hook fails, empty hook fails, missing hook unmeasured', () => {
    const wordy = auditFirstFrame({
      ...goodFrame,
      hookText: 'one two three four five six seven eight nine ten eleven',
    });
    assert.equal(wordy.verdict, 'fail');
    assert.ok(wordy.hookWordCount === FIRST_FRAME_THRESHOLDS.hookWordsFail + 1);
    assert.equal(auditFirstFrame({ ...goodFrame, hookText: '  ' }).verdict, 'fail');
    assert.equal(auditFirstFrame({ ...goodFrame, hookText: null }).verdict, 'unmeasured');
  });

  it('text outside the cover∩safe band fails via layoutSafeZones', () => {
    const f = auditFirstFrame({ ...goodFrame, textRect: { x: 120, y: 100, w: 700, h: 120 } });
    assert.equal(f.verdict, 'fail');
    assert.ok(f.issues.some((i) => /cover-band top/.test(i)));
    assert.equal(auditFirstFrame({ ...goodFrame, textRect: null }).verdict, 'unmeasured');
  });

  it('low contrast fails; missing/unparseable colours unmeasured', () => {
    const low = auditFirstFrame({ ...goodFrame, textHex: '#777777', backgroundHex: '#888888' });
    assert.equal(low.verdict, 'fail');
    assert.equal(
      auditFirstFrame({ ...goodFrame, textHex: null, backgroundHex: null }).verdict,
      'unmeasured',
    );
    assert.equal(auditFirstFrame({ ...goodFrame, textHex: 'white' }).verdict, 'unmeasured');
  });

  it('face/action: both absent warns, unknown or unprovenanced unmeasured', () => {
    assert.equal(
      auditFirstFrame({ ...goodFrame, facePresent: false, actionPresent: false }).verdict,
      'warn',
    );
    assert.equal(
      auditFirstFrame({ ...goodFrame, facePresent: null, actionPresent: null }).verdict,
      'unmeasured',
    );
    const noProvenance = auditFirstFrame({ ...goodFrame, flagsSource: null });
    assert.equal(noProvenance.verdict, 'unmeasured');
    assert.ok(noProvenance.issues.some((i) => /without provenance/.test(i)));
  });
});

describe('checklist frame plan', () => {
  const items = ['Check the licence', 'Duck BGM under voice', 'Hook in first frame', 'Approve before post'];

  it('hold comes from disclosed chars/sec formula; layout screenshot-safe', () => {
    const p = planChecklistFrame({ title: 'Save this', items });
    assert.equal(p.verdict, 'pass');
    const expected = Math.round(
      (CHECKLIST_FRAME.baseHoldSec + p.totalChars / CHECKLIST_FRAME.charsPerSec) * 100,
    ) / 100;
    assert.equal(p.computedHoldSec, expected);
    assert.equal(p.holdDurationSec, expected);
    assert.deepEqual(p.layout.violations, []);
    const box = coverSafeTextBox(1080, 1920)!;
    for (const r of [p.layout.titleRect, ...p.layout.itemRects]) {
      assert.ok(r.x >= box.x && r.x + r.w <= box.right);
      assert.ok(r.y >= box.y && r.y + r.h <= box.bottom);
    }
    assert.match(p.disclosure, /15 chars\/sec/);
  });

  it('short checklist clamps to the minimum hold', () => {
    const p = planChecklistFrame({ items: ['One'] });
    assert.equal(p.holdDurationSec, CHECKLIST_FRAME.minHoldSec);
    assert.equal(p.holdCapped, false);
  });

  it('item cap overflow is disclosed and split, never dropped', () => {
    const nine = Array.from({ length: 9 }, (_, i) => `Item ${i + 1}`);
    const p = planChecklistFrame({ title: 'Checklist', items: nine });
    assert.equal(p.displayedItems.length, CHECKLIST_FRAME.itemCap);
    assert.deepEqual(p.overflowItems, ['Item 8', 'Item 9']);
    assert.equal(p.framesNeeded, 2);
    assert.equal(p.verdict, 'warn');
    assert.ok(p.issues.some((i) => /never silently dropped/.test(i)));
    assert.deepEqual(p.layout.violations, []); // 7 rows still fit the box
  });

  it('over-long reading hold caps at max and warns to split/shorten', () => {
    const p = planChecklistFrame({
      title: 'Save this checklist',
      items: Array.from({ length: 7 }, () => 'A fairly long checklist item to read'),
    });
    assert.ok(p.computedHoldSec > CHECKLIST_FRAME.maxHoldSec);
    assert.equal(p.holdDurationSec, CHECKLIST_FRAME.maxHoldSec);
    assert.equal(p.holdCapped, true);
    assert.equal(p.verdict, 'warn');
  });

  it('empty checklist fails; missing checklist unmeasured', () => {
    assert.equal(planChecklistFrame({ items: [] }).verdict, 'fail');
    assert.equal(planChecklistFrame({ items: ['  '] }).verdict, 'fail');
    assert.equal(planChecklistFrame(null).verdict, 'unmeasured');
    assert.equal(planChecklistFrame({}).holdDurationSec, 0);
  });

  it('blank, duplicate and over-long items warn', () => {
    const p = planChecklistFrame({
      items: ['Same', 'Same', '', 'x'.repeat(CHECKLIST_FRAME.itemCharsWarn + 1)],
    });
    assert.equal(p.verdict, 'warn');
    assert.ok(p.issues.some((i) => /blank/.test(i)));
    assert.ok(p.issues.some((i) => /duplicate/.test(i)));
    assert.ok(p.issues.some((i) => /over 48 chars/.test(i)));
  });
});

describe('combined batch24a summary', () => {
  it('all three passing sections combine to pass with approval gate', () => {
    const s = auditBatch24a({
      audio: goodAudio,
      firstFrame: goodFrame,
      checklist: { title: 'Save this', items: ['Check licence', 'Approve first'] },
    });
    assert.equal(s.verdict, 'pass');
    assert.deepEqual(s.counts, { pass: 3, warn: 0, fail: 0, unmeasured: 0 });
    assert.match(s.approvalGate, /Human approval required/);
    assert.match(s.disclosure, /No vision call/);
  });

  it('a missing section is unmeasured, not skipped into a pass', () => {
    const s = auditBatch24a({ audio: goodAudio, firstFrame: goodFrame });
    assert.equal(s.checklist.verdict, 'unmeasured');
    assert.equal(s.verdict, 'unmeasured');
    assert.equal(auditBatch24a(null).verdict, 'unmeasured');
  });

  it('fail outranks unmeasured in the combined verdict', () => {
    const s = auditBatch24a({
      audio: { ...goodAudio, samples: toneFrom(300) },
      firstFrame: goodFrame,
      // checklist missing -> unmeasured, but audio fail dominates
    });
    assert.equal(s.verdict, 'fail');
    assert.equal(s.counts.fail, 1);
    assert.equal(s.counts.unmeasured, 1);
  });
});

describe('batch26 defect regressions (24A)', () => {
  it('#9 punctuation-only hook is zero words and fails', () => {
    const r = auditFirstFrame({
      hookText: '!!!',
      textRect: { x: 200, y: 600, w: 600, h: 100 },
      textHex: '#ffffff', backgroundHex: '#000000',
      facePresent: true, flagsSource: 'manual_review',
    });
    assert.equal(r.hookWordCount, 0);
    assert.equal(r.verdict, 'fail');
    assert.equal(r.subchecks.find((s) => s.name === 'hook_text')?.status, 'fail');
  });
  it('#9 title-less checklist never passes', () => {
    const r = planChecklistFrame({ items: ['One item', 'Two item'] });
    assert.notEqual(r.verdict, 'pass');
    assert.equal(r.subchecks.find((s) => s.name === 'title')?.status, 'warn');
    const titled = planChecklistFrame({ title: 'Save this', items: ['One item'] });
    assert.equal(titled.subchecks.find((s) => s.name === 'title')?.status, 'pass');
  });
  it('#9 negative onset fails its subcheck, never clamps to 0ms pass', () => {
    const r = auditAudioHook({ onsetTimesSec: [-5] });
    const dead = r.subchecks.find((s) => s.name === 'dead_air');
    assert.equal(dead?.status, 'fail');
    assert.match(dead?.detail ?? '', /negative/);
    assert.equal(r.deadAirMs, null);
  });
});
