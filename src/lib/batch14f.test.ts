import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lintAndRepairCaptions, lintCaption } from './captionLint';
import {
  buildAssSubtitleForRun,
  captionBandWindows,
  formatAssTimestamp,
  wrapCaptionLines,
} from './assBuilder';
import {
  auditCaptionGate,
  captionAlignment,
  deriveCaptionFromSpeech,
  detectObjectLabelCaption,
  selectCaptionGrammar,
} from './captionGrammar';

// Batch 14 lane F: "MAN" fragment + object-label captions ("notebook",
// "pen" on an index-fund video). Captions must derive from the spoken
// line, never from image elements.

const runWith = (scene: Record<string, unknown>) =>
  ({
    title: 'Synthetic batch14f',
    scenes: [
      {
        sceneNumber: 1,
        durationSec: 4,
        onScreenCaption: 'fees eat your returns',
        voiceoverLine: 'Management fees quietly eat your returns every single month',
        captionAnimation: 'word_stagger',
        ...scene,
      },
    ],
  }) as never;

const dialogueLines = (ass: string) =>
  ass.split('\n').filter((l) => l.startsWith('Dialogue:'));
const eventText = (line: string) => line.split('}').pop() ?? '';
const eventTimes = (line: string) => {
  const m = line.match(/^Dialogue: \d+,([\d:.]+),([\d:.]+),/);
  assert.ok(m, line);
  const toSec = (t: string) => {
    const [h, min, s] = t.split(':');
    return Number(h) * 3600 + Number(min) * 60 + Number(s);
  };
  return { start: toSec(m[1]), end: toSec(m[2]) };
};

describe('batch14f object-label captions (notebook/pen defect)', () => {
  it('caption from visual objects, absent from speech, is flagged and repaired from the spoken line', () => {
    const scene = {
      sceneNumber: 2,
      onScreenCaption: 'notebook · pen',
      voiceoverLine: 'Index funds quietly beat most savings accounts over ten years',
      visualDescription: 'a notebook and pen on a desk beside a laptop',
      concreteNouns: ['notebook', 'pen', 'desk'],
    };
    assert.equal(lintCaption(scene)?.code, 'object_label_caption');
    const r = lintAndRepairCaptions([scene]);
    assert.notEqual(r.scenes[0].onScreenCaption, 'notebook · pen');
    assert.ok(!/notebook|pen/.test(r.scenes[0].onScreenCaption));
    assert.equal(r.unresolved.length, 0);
    // Repaired caption tokens are a compression of the spoken line.
    assert.ok(captionAlignment(r.scenes[0].onScreenCaption, scene.voiceoverLine).score >= 0.6);
  });

  it('single object word caption ("MAN"-class fragment) never ships when speech has a sharp phrase', () => {
    const r = lintAndRepairCaptions([
      {
        sceneNumber: 1,
        onScreenCaption: 'MAN',
        voiceoverLine: 'Management fees quietly eat your returns every single month',
      },
    ]);
    assert.ok(r.flags.length >= 1);
    assert.notEqual(r.scenes[0].onScreenCaption, 'MAN');
    assert.ok(r.scenes[0].onScreenCaption.split(/\s+/).length >= 2);
  });

  it('detectObjectLabelCaption: visual-derived tokens block, spoken tokens do not', () => {
    const bad = detectObjectLabelCaption({
      caption: 'notebook pen',
      voiceoverLine: 'Index funds beat savings accounts',
      visualDescription: 'notebook and pen on desk',
      concreteNouns: ['notebook', 'pen'],
    });
    assert.equal(bad.isObjectLabel, true);
    const good = detectObjectLabelCaption({
      caption: 'index funds beat savings',
      voiceoverLine: 'Index funds quietly beat most savings accounts',
      visualDescription: 'notebook and pen on desk',
      concreteNouns: ['notebook', 'pen'],
    });
    assert.equal(good.isObjectLabel, false);
  });
});

describe('batch14f caption-speech alignment', () => {
  it('sharp but unrelated caption is a mismatch, repaired from the spoken line', () => {
    const scene = {
      sceneNumber: 3,
      onScreenCaption: 'rent ate the raise',
      voiceoverLine: 'Index funds compound quietly over twenty years of patience',
    };
    assert.equal(lintCaption(scene)?.code, 'caption_voiceover_mismatch');
    const r = lintAndRepairCaptions([scene]);
    assert.notEqual(r.scenes[0].onScreenCaption, 'rent ate the raise');
    assert.ok(captionAlignment(r.scenes[0].onScreenCaption, scene.voiceoverLine).score > 0);
  });

  it('compression of the spoken line passes; spelled/digit numbers align', () => {
    assert.equal(
      lintCaption({
        sceneNumber: 1,
        onScreenCaption: 'fees eat your returns',
        voiceoverLine: 'Management fees quietly eat your returns every month',
      }),
      null,
    );
    const a = captionAlignment('₹4,000 gone yearly', 'You lose four thousand rupees every year');
    assert.ok(a.score >= 0.5, JSON.stringify(a));
  });

  it('mid-word truncation of a spoken word is flagged', () => {
    const flag = lintCaption({
      sceneNumber: 1,
      onScreenCaption: 'fees eat your retur',
      voiceoverLine: 'Management fees quietly eat your returns every month',
    });
    assert.equal(flag?.code, 'truncated_caption');
  });

  it('placeholder caption text is flagged, never treated as sharp', () => {
    for (const caption of ['[YOUR NUMBER] gone in a year', 'YOUR HOOK HERE', 'lorem ipsum dolor sit']) {
      assert.equal(
        lintCaption({ sceneNumber: 1, onScreenCaption: caption, voiceoverLine: 'Index funds beat savings accounts yearly' })?.code,
        'placeholder_caption',
        caption,
      );
    }
  });

  it('over-long caption that cannot fit the safe zone is flagged overflow', () => {
    const flag = lintCaption({
      sceneNumber: 1,
      onScreenCaption: 'index funds quietly beat savings accounts every single year without any effort from you at all',
      voiceoverLine: 'Index funds quietly beat savings accounts every single year',
    });
    assert.equal(flag?.code, 'caption_overflow');
  });
});

describe('batch14f caption grammar by content type', () => {
  it('automatic selection per content type', () => {
    assert.equal(selectCaptionGrammar({ niche: 'personal finance investing' }).type, 'talking_head_finance');
    assert.equal(selectCaptionGrammar({ format: 'rapid numbered list ranking' }).type, 'list_verdict');
    assert.equal(selectCaptionGrammar({ niche: 'food quick recipes', goal: 'how to cook' }).type, 'tutorial_demo');
    assert.equal(selectCaptionGrammar({ niche: 'comedy sketch' }).type, 'comedy');
    assert.equal(selectCaptionGrammar({ niche: 'travel destinations cinematic' }).type, 'travel_cinematic');
    assert.equal(selectCaptionGrammar({ niche: 'education learning science explainer' }).type, 'education');
  });

  it('every grammar sources captions from speech and bans object labels', () => {
    for (const niche of ['finance', 'comedy', 'travel', 'education', 'recipes', 'ranking list']) {
      const g = selectCaptionGrammar({ niche });
      assert.equal(g.allowObjectLabels, false, niche);
      assert.ok(g.maxCharsPerLine >= 12 && g.maxCharsPerLine <= 32, niche);
      assert.ok(g.maxLines >= 1 && g.maxLines <= 3, niche);
    }
    const travel = selectCaptionGrammar({ niche: 'travel cinematic' });
    assert.equal(travel.reveal, 'minimal');
    const finance = selectCaptionGrammar({ niche: 'finance' });
    assert.equal(finance.emphasis, 'key_figure');
    assert.ok(finance.minAlignment > travel.minAlignment);
  });

  it('deriveCaptionFromSpeech returns a subset/compression of the spoken line', () => {
    const line = 'You lose four thousand rupees every year to idle cash';
    const derived = deriveCaptionFromSpeech(line, selectCaptionGrammar({ niche: 'finance' }));
    assert.ok(derived);
    assert.equal(derived!.source, 'spoken_line');
    assert.ok(captionAlignment(derived!.caption, line).score >= 0.6, derived!.caption);
    assert.ok(!/notebook|pen|desk/.test(derived!.caption));
    // Travel/cinematic: minimal/title only — no per-scene caption derived.
    assert.equal(
      deriveCaptionFromSpeech('The valley opens up below the ridge', selectCaptionGrammar({ niche: 'travel cinematic' })),
      null,
    );
  });
});

describe('batch14f caption audit gate', () => {
  it('object label blocks; aligned sharp caption passes', () => {
    const grammar = selectCaptionGrammar({ niche: 'finance' });
    const bad = auditCaptionGate({
      caption: 'notebook · pen',
      voiceoverLine: 'Index funds beat savings accounts over ten years',
      visualDescription: 'notebook and pen on a desk',
      concreteNouns: ['notebook', 'pen'],
      durationSec: 3,
      grammar,
    });
    assert.equal(bad.passed, false);
    assert.ok(bad.blocking.some((b) => /object/i.test(b)), JSON.stringify(bad));
    const good = auditCaptionGate({
      caption: 'index funds beat savings',
      voiceoverLine: 'Index funds quietly beat most savings accounts',
      durationSec: 3,
      grammar,
    });
    assert.equal(good.passed, true, JSON.stringify(good));
    assert.ok(good.alignmentScore >= 0.6);
  });

  it('reading speed, truncation and placeholder fail honestly', () => {
    const grammar = selectCaptionGrammar({ niche: 'finance' });
    const fast = auditCaptionGate({
      caption: 'index funds beat savings accounts yearly',
      voiceoverLine: 'Index funds beat savings accounts yearly',
      durationSec: 0.8,
      grammar,
    });
    assert.ok((fast.charsPerSec ?? 0) > 20);
    assert.ok([...fast.blocking, ...fast.warnings].some((b) => /reading|chars/i.test(b)));
    const trunc = auditCaptionGate({
      caption: 'fees eat your retur',
      voiceoverLine: 'Management fees eat your returns monthly',
      durationSec: 3,
      grammar,
    });
    assert.equal(trunc.passed, false);
    assert.ok(trunc.blocking.some((b) => /truncat/i.test(b)));
  });
});

describe('batch14f ASS builder defects', () => {
  it('wrapCaptionLines hard-breaks an over-long word instead of overflowing the safe zone', () => {
    const word = 'MANAGEMENTFEESQUIETLYEATYOURRETURNS';
    const wrapped = wrapCaptionLines(word, 20);
    for (const line of wrapped.split('\n')) assert.ok(line.length <= 20, line);
    assert.equal(wrapped.replace(/\n/g, ''), word, 'no characters lost');
    const mixed = wrapCaptionLines(`fees ${word} monthly`, 20);
    for (const line of mixed.split('\n')) assert.ok(line.length <= 20, line);
  });

  it('typewriter reveal completes inside a short caption window (no stuck "MAN")', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith({
        durationSec: 6,
        // Short window that still obeys the 20 CPS render ceiling.
        captionDurationSec: 0.9,
        captionAnimation: 'typewriter',
        onScreenCaption: 'FEES EAT RETURNS',
        voiceoverLine: 'Fees eat returns.',
      }),
      karaokeStyle: 'bold_pop',
    });
    const events = dialogueLines(ass).filter((l) => l.includes(',MainCap,'));
    assert.ok(events.length >= 2);
    for (const e of events) {
      const { start, end } = eventTimes(e);
      assert.ok(end > start && end <= 0.91, e);
    }
    assert.equal(eventText(events[events.length - 1]).replace(/\\N/g, ' '), 'FEES EAT RETURNS');
  });

  it('karaoke word timings fit the caption window, not the whole scene', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith({ durationSec: 6, captionOffsetSec: 4, captionDurationSec: 1, onScreenCaption: 'fees eat returns', voiceoverLine: 'Fees eat returns.' }),
      karaokeStyle: 'bold_pop',
    });
    const main = dialogueLines(ass).find((l) => l.includes(',MainCap,'));
    assert.ok(main);
    const { start, end } = eventTimes(main!);
    assert.equal(start, 4);
    assert.equal(end, 5);
    const kSum = [...main!.matchAll(/\\kf(\d+)/g)].reduce((a, m) => a + Number(m[1]), 0);
    assert.ok(kSum <= 105, `karaoke ${kSum}cs exceeds 1s caption window`);
  });

  it('negative/NaN caption timing emits no inverted or NaN events; band windows agree', () => {
    for (const scene of [
      { captionDurationSec: -2 },
      { captionDurationSec: 0 },
      { captionOffsetSec: Number.NaN, captionDurationSec: Number.NaN },
      { durationSec: Number.NaN },
    ]) {
      const ass = buildAssSubtitleForRun({ run: runWith(scene), karaokeStyle: 'bold_pop' });
      assert.ok(!/NaN|Infinity/.test(ass), JSON.stringify(scene));
      for (const e of dialogueLines(ass)) {
        const { start, end } = eventTimes(e);
        assert.ok(end > start, e);
      }
      const windows = captionBandWindows({ run: runWith(scene) as never });
      for (const w of windows) assert.ok(w.endSec > w.startSec && Number.isFinite(w.endSec));
    }
    // Batch 27: corrupt timing throws at the primitive; internal
    // builders above still emit no NaN/inverted events (saneDuration).
    assert.throws(() => formatAssTimestamp(Number.NaN), /seconds/);
    assert.equal(formatAssTimestamp(59.9996), '0:01:00.00');
  });

  it('empty caption emits no empty MainCap dialogue', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith({ onScreenCaption: '   ' }),
      karaokeStyle: 'bold_pop',
    });
    for (const e of dialogueLines(ass)) assert.ok(eventText(e).trim().length > 0, e);
  });

  it('long caption shrinks type so wrapped lines fit the safe zone', () => {
    const ass = buildAssSubtitleForRun({
      run: runWith({
        onScreenCaption: 'index funds quietly beat savings accounts every single year',
        captionAnimation: 'word_stagger',
      }),
      karaokeStyle: 'bold_pop',
    });
    const style = ass.split('\n').find((l) => l.startsWith('Style: MainCap')) ?? '';
    const fontSize = Number(style.split(',')[2]);
    assert.ok(fontSize < 72, `font ${fontSize} not shrunk for long caption`);
    const main = dialogueLines(ass).find((l) => l.includes(',MainCap,')) ?? '';
    const plain = eventText(main).replace(/\{[^}]*\}/g, '');
    assert.ok(plain.split('\\N').length <= 3, plain);
  });

  it('strike_and_replace and text_on_a_path stay inside the safe width', () => {
    const strike = buildAssSubtitleForRun({
      run: runWith({
        onScreenCaption: 'savings index funds beat accounts yearly',
        captionAnimation: 'strike_and_replace',
      }),
      karaokeStyle: 'bold_pop',
    });
    const strikeEvent = dialogueLines(strike).find((l) => l.includes(',MainCap,')) ?? '';
    const strikePlain = eventText(strikeEvent).replace(/\{[^}]*\}/g, '');
    for (const line of strikePlain.split('\\N')) assert.ok(line.length <= 22, line);

    const path = buildAssSubtitleForRun({
      run: runWith({
        onScreenCaption: 'management fees quietly eat returns',
        captionAnimation: 'text_on_a_path',
      }),
      karaokeStyle: 'bold_pop',
    });
    for (const e of dialogueLines(path).filter((l) => l.includes(',MainCap,'))) {
      const x = Number(e.match(/\\pos\((\d+),/)?.[1] ?? 0);
      const word = eventText(e);
      // 72px uppercase bold ~43px/char; right safe edge = 1080-128.
      assert.ok(x + word.length * 43 <= 1080 - 128 + 43, `${word} at x=${x} overflows`);
    }
  });
});
