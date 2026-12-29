/**
 * Batch 33 worker B — batch32 guards fixed at source and deduped:
 * captionRules, beatSyncCut, textCardTreatment,
 * rapidStackGeometryAudit, sceneCardPreview. Evasions/corrupt input
 * fail closed at the owner module; legitimate input keeps working.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  guardCaptionRepair,
  lintCreatorCaption,
  normalizeAndLintCaption,
} from './captionRules';
import { planBeatSyncCut } from './beatSyncCut';
import {
  ffmpegColor,
  planTextCardBeats,
  relativeLuminance,
  TEXT_CARD_MAX_DURATION_SEC,
} from './textCardTreatment';
import { auditRapidStackGeometry } from './rapidStackGeometryAudit';
import { creatorPlaceholderPreviewState } from './sceneCardPreview';

const ZWJ = '\u200d';
const ZWNJ = '\u200c';

describe('batch33 captionRules evasions', () => {
  it('unicode, fullwidth and ZWJ hashtags count toward the 1-tag max', () => {
    assert.equal(lintCreatorCaption('hello there #वायरल #ट्रेंडिंग').hashtagCount, 2);
    assert.equal(lintCreatorCaption('hello there #वायरल #ट्रेंडिंग').passed, false);
    assert.equal(lintCreatorCaption('quiet night ＃one ＃two').hashtagCount, 2);
    assert.equal(lintCreatorCaption(`quiet night #${ZWJ}one #two`).hashtagCount, 2);
    assert.equal(lintCreatorCaption('quiet night #one').passed, true);
  });

  it('banned phrases do not evade via ZWJ, spacing, punctuation or letter-spacing', () => {
    for (const text of [
      `follow${ZWJ} for more please`,
      'follow  for   more please',
      'follow, for more please',
      'f o l l o w for more please',
      `un${ZWNJ}lock your mornings`,
      'game - changer energy',
      'secret   hack inside',
    ]) {
      assert.equal(lintCreatorCaption(text).passed, false, text);
    }
    // No false positive on ordinary words containing a banned stem.
    assert.equal(lintCreatorCaption('the transformer hummed all night').passed, true);
  });

  it('repair mode removes evasive banned phrases and trims unicode tags', () => {
    const opt = normalizeAndLintCaption(
      'c', 'quiet_11pm', 'L',
      `follow${ZWJ} for more, quiet nights #वायरल #ट्रेंडिंग #one`,
    );
    assert.equal(opt.lintPassed, true, opt.lintIssues.join('; '));
    assert.equal((opt.text.match(/#/g) ?? []).length, 1);
    assert.ok(!/follow/i.test(opt.text));
  });

  it('repair:false returns user copy verbatim, breaks stay visible', () => {
    const user = '  my own words\n\n\n#one #two  ';
    const opt = normalizeAndLintCaption('c', 'quiet_11pm', 'L', user, { repair: false });
    assert.equal(opt.text, user);
    assert.equal(opt.lintPassed, false);
    assert.equal(opt.repairNotes, undefined);
    const clean = normalizeAndLintCaption('c', 'quiet_11pm', 'L', 'quiet night #one', { repair: false });
    assert.equal(clean.lintPassed, true);
    assert.equal(clean.text, 'quiet night #one');
  });

  it('truncation preserves a tail disclaimer whole within 420 chars', () => {
    const long = `${'quiet line at midnight. '.repeat(30)}This is not financial advice. Do your own research.`;
    const opt = normalizeAndLintCaption('c', 'quiet_11pm', 'L', long);
    assert.ok(opt.text.length <= 420, `${opt.text.length}`);
    assert.ok(opt.text.endsWith('This is not financial advice. Do your own research.'));
    assert.ok((opt.repairNotes ?? []).some((n) => n.includes('preserving the disclaimer')));
  });

  it('a disclaimer that cannot fit blocks truncation instead of being cut', () => {
    const disclaimer = `Disclaimer: ${'not financial advice, '.repeat(25)}ever.`;
    const opt = normalizeAndLintCaption('c', 'quiet_11pm', 'L', `short body. ${disclaimer}`);
    assert.ok(opt.text.includes(disclaimer));
    assert.equal(opt.lintPassed, false); // over-long stays a visible failure
    assert.ok((opt.repairNotes ?? []).some((n) => n.includes('NOT truncated')));
  });

  it('fragment repair + fragment fallback ships nothing', () => {
    const g = guardCaptionRepair({ original: 'cash melts every', repaired: 'idle cash' });
    assert.equal(g.caption, '');
    assert.equal(g.accepted, false);
    assert.match(g.disclosure ?? '', /nothing ships/);
    const ok = guardCaptionRepair({ original: 'cash melts every month', repaired: 'idle cash' });
    assert.equal(ok.caption, 'cash melts every month');
  });
});

describe('batch33 beatSyncCut fail-closed', () => {
  const clips = [{ id: 'a', durationSec: 20 }];

  it('garbage source and bpm 1000 fail closed', () => {
    const plan = planBeatSyncCut(clips, { bpm: 1000, beatsSec: [3, 6, 9], source: 'garbage' } as never);
    assert.equal(plan.ok, false);
    assert.ok(plan.errors.some((e) => e.includes('source')));
    assert.ok(plan.errors.some((e) => e.includes('bpm')));
  });

  it('bpm outside 40-220 fails; boundary bpm plans', () => {
    for (const bpm of [0, 39, 221, 1000, NaN, Infinity]) {
      assert.equal(
        planBeatSyncCut(clips, { bpm, beatsSec: [], source: 'declared' }).ok, false, `bpm ${bpm}`,
      );
    }
    for (const bpm of [40, 120, 220]) {
      const plan = planBeatSyncCut(clips, { bpm, beatsSec: [], source: 'declared' });
      assert.equal(plan.ok, true, `bpm ${bpm}: ${plan.errors.join('; ')}`);
      assert.equal(plan.beatEvidence, 'bpm_grid_estimated');
    }
  });

  it("source 'none' with timestamps, hook>max, off-beat downbeat all fail", () => {
    assert.equal(planBeatSyncCut(clips, { bpm: null, beatsSec: [3, 6], source: 'none' }).ok, false);
    assert.equal(
      planBeatSyncCut(clips, { bpm: 120, beatsSec: [3, 6, 9], source: 'detected' },
        { hookHoldSec: 6, maxShotSec: 4 }).ok,
      false,
    );
    assert.equal(
      planBeatSyncCut(clips, { bpm: null, beatsSec: [3, 6, 9], downbeatsSec: [4], source: 'detected' }).ok,
      false,
    );
    // Legitimate shapes still plan: none+no beats, bpm grid via 'none'
    // source with no timestamps (modesPipeline construction).
    assert.equal(planBeatSyncCut(clips, { bpm: null, beatsSec: [], source: 'none' }).ok, true);
    assert.equal(planBeatSyncCut(clips, { bpm: 120, beatsSec: [], source: 'none' }).ok, true);
    assert.equal(
      planBeatSyncCut(clips, { bpm: null, beatsSec: [3, 6, 9], downbeatsSec: [3, 9], source: 'detected' }).ok,
      true,
    );
  });

  it('speed-ramp suggestions never point at shotIndex -1', () => {
    // Long second clip starts mid-shot, never starts a shot itself.
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 3 }, { id: 'b', durationSec: 20 }],
      { bpm: null, beatsSec: [], source: 'none' },
      { targetDurationSec: 12 },
    );
    assert.equal(plan.ok, true, plan.errors.join('; '));
    assert.ok(plan.speedRampSuggestions.length > 0);
    assert.ok(plan.speedRampSuggestions.every((s) => s.shotIndex >= 0 && s.shotIndex < plan.shots.length));
  });
});

describe('batch33 textCardTreatment', () => {
  it('ffmpegColor blocks filter injection, accepts #rrggbb only', () => {
    assert.equal(ffmpegColor('#C8A165'), '0xC8A165');
    for (const bad of ['#fff;drawtext=text=pwned', '#fff', 'red', '#gggggg', '', '#1234567', '0x123456']) {
      assert.throws(() => ffmpegColor(bad), /not #rrggbb/, bad);
    }
    assert.throws(() => relativeLuminance('#zzzzzz'), /not #rrggbb/);
    assert.equal(relativeLuminance('#000000'), 0);
  });

  it('beat plan is bounded: corrupt/huge durations throw, normal plans unchanged', () => {
    for (const bad of [NaN, Infinity, 0, -1, 1e9, TEXT_CARD_MAX_DURATION_SEC + 1]) {
      assert.throws(() => planTextCardBeats(bad), /planning bound/, String(bad));
    }
    assert.deepEqual(planTextCardBeats(4.31).beatTimesSec, [0, 1.437, 2.873]);
    assert.equal(planTextCardBeats(TEXT_CARD_MAX_DURATION_SEC).segmentCount, 375);
  });
});

describe('batch33 rapidStackGeometryAudit', () => {
  it('empty/corrupt input is unmeasured fail, never a measured pass', () => {
    for (const params of [
      { titleText: '', labels: [] },
      { titleText: 't', labels: [] },
      { titleText: '', labels: ['a'] },
      { titleText: 't', labels: ['  '] },
      { titleText: 't', labels: ['a'], frameW: NaN },
      { titleText: 't', labels: ['a'], frameH: -5 },
    ] as never[]) {
      const audit = auditRapidStackGeometry(params);
      assert.equal(audit.measured, false, JSON.stringify(params));
      assert.equal(audit.verdict, 'fail');
      assert.equal(audit.fits, false);
      assert.ok(audit.hardFailures.length > 0);
      assert.match(audit.disclosure, /UNMEASURED/);
    }
  });

  it('real stack still measures', () => {
    const audit = auditRapidStackGeometry({
      titleText: 'three quiet money leaks',
      labels: ['idle cash', 'rent creep', 'subscription drip'],
    });
    assert.equal(audit.measured, true);
    assert.ok(audit.titleFontPx > 0 && audit.labelFontPx > 0);
  });
});

describe('batch33 sceneCardPreview overflow', () => {
  it('overflow is blocked with measurements, not silent', () => {
    assert.throws(
      () => creatorPlaceholderPreviewState({ text: 'x'.repeat(500), width: 1080, height: 1920 }),
      /overflow/,
    );
    assert.throws(
      () => creatorPlaceholderPreviewState({ text: 'your clip here', width: 10, height: 10 }),
      /preview floor/,
    );
    assert.throws(
      () => creatorPlaceholderPreviewState({ text: '  ', width: 1080, height: 1920 }),
      /empty/,
    );
    assert.throws(
      () => creatorPlaceholderPreviewState({ text: 'your clip here', width: NaN, height: 1920 }),
      /preview floor/,
    );
  });

  it('fitting placeholder returns disclosed fit state', () => {
    const state = creatorPlaceholderPreviewState({
      text: 'NEEDS YOUR CLIP — film yourself holding the passbook (about 5s, portrait).',
      width: 1080,
      height: 1920,
    });
    assert.equal(state.fits, true);
    assert.equal(state.overflow, false);
    assert.match(state.disclosure, /fits/);
    assert.ok(state.estimatedTextWidthPx <= state.safeTextWidthPx);
    assert.ok(state.blockHeightPx <= state.zoneHeightPx);
    assert.ok(state.fontPx >= 10);
  });
});
