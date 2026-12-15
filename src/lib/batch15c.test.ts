import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  arcCaptionChunks,
  fitCanvasCaptionLines,
  wrapCanvasText,
} from './canvasEffectsRenderer';
import {
  buildHookCardAssEvents,
  buildHookCardPlan,
  hookCardLayout,
  wrapHookLines,
} from './hookVisualMatch';
import {
  buildUploadReelDraft,
  captionFromSpeech,
  evaluateUploadCopy,
  transcriptForScenes,
} from './uploadReel';
import {
  auditFirstThreeSeconds,
  auditHookScene1Binding,
  type FloorVisualKind,
} from './failureFloor';
import { AVERAGE_PANEL_CELLS } from './averagePanel';
import { captionAlignment } from './captionGrammar';

// Batch 15 lane C — caption defects + hook binding. Local, dry,
// deterministic: no provider calls, no live score claimed (n=1
// labelling on the hook-3 trajectory).

const TEMPLATE_CAPTIONS = [
  'watch the detail',
  'this is the moment',
  'keep your eyes here',
  'the part that matters',
  'closer than it looks',
  'stay with it',
  'that is the whole story',
];

describe('batch15c uploadReel captions derive from speech or stay empty', () => {
  it('no transcript: no template captions, honest empty + disclosed gate', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, topic: 'index funds basics',
    });
    for (const scene of draft.scenes) {
      assert.ok(
        !TEMPLATE_CAPTIONS.includes(scene.onScreenCaption.toLowerCase()),
        `template caption survived: ${scene.onScreenCaption}`,
      );
    }
    // Scene 1 keeps the user's own topic title; the rest are empty.
    assert.equal(draft.scenes[0].onScreenCaption, draft.hook);
    assert.ok(draft.scenes.slice(1).every((s) => s.onScreenCaption === ''));
    const check = draft.checks.find((c) => c.id === 'caption_source')!;
    assert.equal(check.status, 'warn');
    assert.match(check.detail, /captionless/);
    assert.match(check.detail, /template filler is never invented/);
    assert.ok(draft.honestyNotes.some((n) => /captionless/.test(n)));
  });

  it('template caption strings are gone from the source', () => {
    const src = readFileSync(new URL('./uploadReel.ts', import.meta.url), 'utf8');
    for (const t of TEMPLATE_CAPTIONS) assert.ok(!src.includes(`'${t}'`), t);
    assert.ok(!src.includes('MIDDLE_CAPTIONS'));
  });

  it('transcript: captions derive from speech, voice is the speech', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12, topic: 'idle cash',
      transcript: [
        { text: 'I kept forty thousand rupees idle for a year and earned nothing', startSec: 0, endSec: 4 },
        { text: 'Inflation quietly ate the balance every single month', startSec: 4, endSec: 8 },
        { text: 'Moving it took ten minutes and finally paid me', startSec: 8, endSec: 12 },
      ],
    });
    const captioned = draft.scenes.filter((s) => s.onScreenCaption.trim());
    assert.ok(captioned.length >= 3, JSON.stringify(draft.scenes));
    for (const scene of captioned) {
      assert.ok(
        captionAlignment(scene.onScreenCaption, scene.voiceoverLine).score > 0,
        `caption "${scene.onScreenCaption}" not derived from "${scene.voiceoverLine}"`,
      );
      assert.ok(!TEMPLATE_CAPTIONS.includes(scene.onScreenCaption.toLowerCase()));
    }
    // Speech scenes carry the transcript as voice, digits spelled.
    assert.match(draft.scenes[0].voiceoverLine, /forty thousand rupees idle/);
    assert.equal(draft.lintPassed, true, JSON.stringify(draft.blockingIssues));
  });

  it('transcript gap scene: honest silence, no template narration', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12, topic: 'idle cash',
      transcript: [
        { text: 'I kept forty thousand rupees idle for a year and earned nothing', startSec: 0, endSec: 4 },
        { text: 'Moving it took ten minutes and finally paid me', startSec: 8, endSec: 12 },
      ],
    });
    const gap = draft.scenes.find((s) => s.startSec >= 3 && s.endSec <= 9 && !s.voiceoverLine);
    assert.ok(gap, JSON.stringify(draft.scenes));
    assert.equal(gap!.onScreenCaption, '');
  });

  it('gate: object-label and speech-unrelated authored captions block', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12, topic: 'idle cash',
      transcript: [
        { text: 'I kept forty thousand rupees idle for a year and earned nothing', startSec: 0, endSec: 12 },
      ],
      copyOverride: { captions: ['notebook · pen'] },
    });
    assert.equal(draft.lintPassed, false);
    assert.ok(
      draft.blockingIssues.some((b) => /object-label|shares no content word/.test(b)),
      JSON.stringify(draft.blockingIssues),
    );
  });

  it('gate: claiming burned captions over captionless scenes blocks', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, topic: 'index funds basics',
      captionsBurned: true,
    });
    assert.equal(draft.lintPassed, false);
    assert.ok(draft.blockingIssues.some((b) => /claimed burned/.test(b)));
  });

  it('captionFromSpeech: speech-derived, guard-passing, never filler', () => {
    const caption = captionFromSpeech(
      'I kept forty thousand rupees idle for a year and earned nothing at all',
    );
    assert.ok(caption.length > 0);
    assert.ok(captionAlignment(caption, 'I kept forty thousand rupees idle').score > 0);
    assert.equal(captionFromSpeech(''), '');
    assert.equal(captionFromSpeech('um uh'), '');
  });

  it('transcriptForScenes: timed by midpoint, untimed by order, gaps empty', () => {
    const segments = [
      { startSec: 0, endSec: 3, durationSec: 3 },
      { startSec: 3, endSec: 6, durationSec: 3 },
      { startSec: 6, endSec: 9, durationSec: 3 },
    ];
    assert.deepEqual(
      transcriptForScenes([{ text: 'late line here', startSec: 6, endSec: 9 }], segments),
      ['', '', 'late line here'],
    );
    assert.deepEqual(transcriptForScenes(['one', 'two', 'three'], segments), ['one', 'two', 'three']);
    assert.deepEqual(transcriptForScenes(undefined, segments), ['', '', '']);
  });

  it('evaluateUploadCopy: speech known but caption empty blocks', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12, topic: 'idle cash',
    });
    const scenes = draft.scenes.map((s, i) => (i === 0 ? { ...s, onScreenCaption: '' } : s));
    const res = evaluateUploadCopy({
      hook: draft.hook,
      scenes,
      postCaption: draft.postCaption,
      transcriptTexts: ['I kept forty thousand rupees idle'], transcriptProvenance: 'supplied_transcript',
    });
    assert.equal(res.lintPassed, false);
    assert.ok(res.blockingIssues.some((b) => /no caption could be derived/.test(b)));
  });
});

describe('batch15c canvas wrap: word-boundary, no dropped text, ASS parity', () => {
  const measure = (px: number) => (s: string) => s.length * px * 0.55;
  const ctxAt = (px: number) =>
    ({ measureText: (s: string) => ({ width: measure(px)(s) }) }) as never;

  it('wrapCanvasText preserves every word and respects max width', () => {
    const text = 'forty thousand rupees sat idle for a whole year earning nothing';
    const lines = wrapCanvasText(ctxAt(20), text, 180);
    assert.equal(lines.join(' '), text);
    for (const line of lines) assert.ok(measure(20)(line) <= 180, line);
  });

  it('wrapCanvasText hard-breaks an over-wide word, characters preserved', () => {
    const word = 'supercalifragilisticexpialidocious';
    const lines = wrapCanvasText(ctxAt(20), `say ${word} now`, 110);
    assert.equal(lines.join('').replace(/\s/g, ''), `say${word}now`);
    for (const line of lines) assert.ok(measure(20)(line) <= 110, line);
    assert.deepEqual(wrapCanvasText(ctxAt(20), '   ', 110), []);
  });

  it('arcCaptionChunks replaces slice(0,38): all words, word boundaries', () => {
    const text =
      'forty thousand rupees sat idle for a whole year and inflation quietly ate the balance every month';
    const chunks = arcCaptionChunks(text, 38);
    assert.ok(chunks.length > 1);
    assert.equal(chunks.join(' '), text);
    for (const chunk of chunks) assert.ok(chunk.length <= 38, chunk);
    // No chunk ends mid-word: every chunk boundary is a word boundary.
    for (const chunk of chunks) {
      for (const w of chunk.split(' ')) assert.ok(text.split(' ').includes(w), w);
    }
  });

  it('fitCanvasCaptionLines shrinks type to budget, never drops lines', () => {
    const text =
      'forty thousand rupees sat idle for a whole year and inflation quietly ate the balance every single month while prices kept rising';
    const fitted = fitCanvasCaptionLines({
      text, maxWidth: 392, baseFontPx: 34, maxLines: 3, measureAt: measure,
    });
    assert.equal(fitted.lines.join(' '), text);
    assert.ok(fitted.fontPx < 34, 'type shrank');
    assert.ok(fitted.fontPx >= Math.round(34 * 0.55 * 10) / 10 - 0.01, '55% floor held');
    if (fitted.fitsBudget) assert.ok(fitted.lines.length <= 3);
    for (const line of fitted.lines) {
      assert.ok(measure(fitted.fontPx)(line) <= 392, line);
    }
  });

  it('ReelCanvasPlayer has no caption line slices left', () => {
    const src = readFileSync(
      new URL('../components/ReelCanvasPlayer.tsx', import.meta.url), 'utf8',
    );
    assert.ok(!/\.slice\(0, [23]\)/.test(src), 'line slice survived');
    assert.ok(!src.includes('shortOrigin.slice'));
    const renderer = readFileSync(new URL('./canvasEffectsRenderer.ts', import.meta.url), 'utf8');
    assert.ok(!renderer.includes('slice(0, 38)'));
  });
});

describe('batch15c hook-card ASS wrap, layout and timestamps', () => {
  const parseEvent = (e: string) => {
    const m = e.match(/^Dialogue: 6,(\d+):(\d\d):(\d\d)\.(\d\d),(\d+):(\d\d):(\d\d)\.(\d\d),[^,]*,,0,0,0,,\{\\an8\\pos\((\d+),(\d+)\)\\fs([\d.]+)[^}]*\}(.*)$/);
    assert.ok(m, `unparseable event: ${e}`);
    const [, sh, sm, ss, scs, eh, em, es, ecs, x, y, fs, text] = m!;
    return {
      start: Number(sh) * 3600 + Number(sm) * 60 + Number(ss) + Number(scs) / 100,
      end: Number(eh) * 3600 + Number(em) * 60 + Number(es) + Number(ecs) / 100,
      x: Number(x), y: Number(y), fs: Number(fs), text,
    };
  };

  it('wrapHookLines: every line within budget, all words preserved', () => {
    const hook =
      'forty thousand rupees sat idle in a savings account for a whole year while inflation quietly ate the balance';
    const lines = wrapHookLines(hook, 18, 4);
    assert.ok(lines.length > 4, 'line count grows instead of widening the last line');
    for (const line of lines) assert.ok(line.length <= 18, line);
    assert.equal(lines.join(' '), hook);
    const longWord = wrapHookLines('antidisestablishmentarianism wins', 18);
    for (const line of longWord) assert.ok(line.length <= 18, line);
    assert.equal(longWord.join('').replace(/\s/g, ''), 'antidisestablishmentarianismwins');
  });

  it('long hook + stake line: frame text complete, inside paper, in scene', () => {
    const plan = buildHookCardPlan(
      'Your savings account is quietly losing money every single month',
      'test',
      { stakeLine: '₹40,000 sat idle for a year and earned only ₹1,600 while prices rose faster' },
    );
    const layout = hookCardLayout(1080, 1920, plan);
    assert.ok(layout.paper.y >= Math.round(1920 * 0.25) - 1, `paper top ${layout.paper.y}`);
    assert.ok(layout.paper.y + layout.paper.h <= Math.floor(1920 * 0.855));
    assert.ok(layout.paper.x >= 0 && layout.paper.x + layout.paper.w <= 1080);
    const events = buildHookCardAssEvents({ plan, startSec: 0, endSec: 2.4, width: 1080, height: 1920 });
    const parsed = events.map(parseEvent);
    for (const ev of parsed) {
      assert.ok(ev.start >= 0 && ev.start < ev.end && ev.end <= 2.4 + 0.001, JSON.stringify(ev));
      assert.ok(ev.y >= layout.paper.y && ev.y < layout.paper.y + layout.paper.h, JSON.stringify(ev));
      // Estimated text extent stays inside the paper.
      const estW = ev.text.length * ev.fs * 0.6;
      assert.ok(estW <= layout.paper.w, `"${ev.text}" est ${estW} > paper ${layout.paper.w}`);
    }
    const frameText = parsed.map((e) => e.text).join(' ');
    for (const word of 'savings account quietly losing money'.split(' ')) {
      assert.ok(frameText.includes(word), `missing ${word} in frame text`);
    }
    assert.ok(frameText.includes('₹40,000'));
  });

  it('timestamps: centisecond carry, NaN/inverted windows emit nothing', () => {
    const plan = buildHookCardPlan('₹40,000 sat idle', 'test');
    const events = buildHookCardAssEvents({ plan, startSec: 59.9996, endSec: 62.5, width: 1080, height: 1920 });
    assert.ok(events[0].includes('0:01:00.00'), events[0]);
    assert.ok(!events.join('\n').includes('.100'));
    assert.deepEqual(
      buildHookCardAssEvents({ plan, startSec: Number.NaN, endSec: Number.NaN, width: 1080, height: 1920 }),
      [],
    );
    assert.deepEqual(
      buildHookCardAssEvents({ plan, startSec: 5, endSec: 5, width: 1080, height: 1920 }),
      [],
    );
    assert.deepEqual(
      buildHookCardAssEvents({ plan, startSec: 5, endSec: 2, width: 1080, height: 1920 }),
      [],
    );
  });

  it('short scene: reveals compressed inside the scene, order preserved', () => {
    const plan = buildHookCardPlan(
      'forty thousand rupees sat idle for a whole year earning nothing at all',
      'test',
    );
    const events = buildHookCardAssEvents({ plan, startSec: 1, endSec: 1.6, width: 1080, height: 1920 });
    const parsed = events.map(parseEvent);
    for (const ev of parsed) assert.ok(ev.start >= 1 && ev.start < 1.6 && ev.end <= 1.601);
    const starts = parsed.map((e) => e.start);
    assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
  });
});

describe('batch15c hook scene-1 binding audit', () => {
  const BOUND: Array<[string, string, string, string, string]> = [
    // niche, hook, spoken, caption, visual description (stock)
    ['finance', '₹40,000 sat idle for a year', 'I kept forty thousand rupees idle', '₹40,000 idle, zero earned', 'hands flipping a passbook showing the ₹40,000 idle balance'],
    ['fitness', '22 of 30 squats failed in one week', 'Twenty two of thirty squats failed', '22 of 30 squats failed', 'beginner squat, knees caving, counter showing 22 of 30 squats'],
    ['food', 'dosa batter doubled in 7 hours near the stove', 'The dosa batter doubled in seven hours', 'dosa batter doubled, 7 hours', 'dosa batter doubled in the bowl after 7 hours near the stove'],
    ['tech', 'spreadsheet cleanup used to take 2 hours, now 40 seconds', 'The spreadsheet used to take two hours, now forty seconds', 'spreadsheet: 2 hours to 40 seconds', 'spreadsheet on screen, timer at 40 seconds instead of 2 hours'],
    ['education', 'students think doubling takes 10 years, actually it means 7 years', 'Students think doubling takes ten years, actually it means seven', 'students think 10 years, actually 7', 'whiteboard: students think 10 years, actually it means 7 years'],
    ['comedy', 'my landlord pretended the whatsapp group rent was a joke', 'My landlord pretended the rent message was a joke', 'landlord pretended it was a joke', 'landlord at the door, whatsapp group open, pretended the rent was a joke'],
    ['business', 'cafe profit fell to ₹11,500 after the discount week', 'Cafe profit fell to eleven thousand five hundred rupees', 'cafe profit ₹11,500', 'cafe counter, till showing ₹11,500 profit after discounts'],
    ['travel', 'two days in Kasol for ₹3,400 total', 'Two days in Kasol cost three thousand four hundred rupees', 'Kasol, 2 days, ₹3,400', 'riverside cafe in Kasol, receipt showing ₹3,400 for two days'],
  ];

  it('bound fixture per niche shape binds on all three channels', () => {
    for (const [niche, hook, spoken, caption, visual] of BOUND) {
      const b = auditHookScene1Binding({
        hook, niche,
        scene1: { voiceoverLine: spoken, onScreenCaption: caption, visualDescription: visual, visualKind: 'stock' },
      });
      assert.equal(b.bound, true, `${niche}: ${JSON.stringify(b.channels)}`);
      assert.equal(b.fallback.kind, 'none_needed');
      assert.match(b.label, /n=1/);
    }
  });

  it('masked channels: stakeful hook over unrelated channels is unbound', () => {
    const b = auditHookScene1Binding({
      hook: '₹40,000 sat idle for a year', niche: 'finance',
      scene1: {
        voiceoverLine: 'Rent ate my raise this month',
        onScreenCaption: 'rent ate the raise',
        visualDescription: 'hands flipping a passbook, cash beside the idle balance',
        visualKind: 'stock',
      },
    });
    assert.equal(b.bound, false);
    assert.deepEqual(b.unbound, ['spoken', 'caption', 'visual']);
    assert.equal(b.fallback.kind, 'hook_card');
    if (b.fallback.kind === 'hook_card') {
      assert.ok(b.fallback.plan.lines.join(' ').includes('₹40,000'));
      assert.match(b.fallback.note, /disclosed/);
      assert.match(b.fallback.note, /never as footage/);
    }
  });

  it('generic hook cannot bind via topic words; buyer stake fills the card', () => {
    const b = auditHookScene1Binding({
      hook: '5 reasons your cash is dying', niche: 'finance',
      buyerDetail: 'kept 40,000 rupees in a savings account for a year and earned 1,600 rupees',
      scene1: {
        voiceoverLine: 'I kept forty thousand rupees idle',
        onScreenCaption: '₹40,000 idle',
        visualDescription: 'cash beside a passbook',
        visualKind: 'stock',
      },
    });
    assert.equal(b.bound, false);
    assert.equal(b.fallback.kind, 'hook_card');
    if (b.fallback.kind === 'hook_card') {
      assert.ok(b.fallback.plan.stakeLine?.includes('40,000'));
    }
  });

  it('no stake anywhere: stays failing, asks the buyer, invents nothing', () => {
    const b = auditHookScene1Binding({
      hook: 'Compound interest, explained simply', niche: 'education',
      scene1: {
        voiceoverLine: 'Compound interest, explained simply today',
        onScreenCaption: 'compound interest explained',
        visualDescription: 'stock presenter in front of a whiteboard',
        visualKind: 'stock',
      },
    });
    assert.equal(b.bound, false);
    assert.equal(b.fallback.kind, 'needs_buyer_stake');
    if (b.fallback.kind === 'needs_buyer_stake') assert.ok(b.fallback.ask.length > 10);
  });

  it('creator/proof/premise visual binds; hook card binds as a card only', () => {
    for (const kind of ['creator', 'proof', 'premise'] as FloorVisualKind[]) {
      const b = auditHookScene1Binding({
        hook: '₹40,000 sat idle for a year', niche: 'finance',
        scene1: {
          voiceoverLine: 'I kept forty thousand rupees idle',
          onScreenCaption: '₹40,000 idle',
          visualDescription: 'creator take',
          visualKind: kind,
        },
      });
      assert.equal(b.bound, true, kind);
    }
    const card = auditHookScene1Binding({
      hook: '₹40,000 sat idle for a year', niche: 'finance',
      scene1: {
        voiceoverLine: 'I kept forty thousand rupees idle',
        onScreenCaption: '₹40,000 idle',
        visualDescription: 'designed card',
        visualKind: 'hook_card',
        hookCardText: '₹40,000 sat idle for a year',
      },
    });
    assert.equal(card.bound, true);
    assert.match(card.channels[2].evidence, /never as footage/);
  });

  it('dry panel evidence: current-typical cells are unbound, fallback disclosed', () => {
    // Read-only over averagePanel fixtures (coordinator re-runs panel).
    const kindMap: Record<string, FloorVisualKind> = {
      creator: 'creator', stock: 'stock', premise_verified: 'premise',
      premise_partial: 'premise', proof_card: 'proof', text_card: 'text_card',
      placeholder: 'placeholder', meme_unknown_licence: 'stock',
    };
    let boundCount = 0;
    for (const cell of AVERAGE_PANEL_CELLS) {
      const sc = cell.currentTypical.scenes[0];
      const b = auditHookScene1Binding({
        hook: cell.currentTypical.hook,
        niche: cell.niche,
        buyerDetail: cell.buyerDetailFixture,
        scene1: {
          voiceoverLine: sc.voiceoverLine,
          onScreenCaption: sc.onScreenCaption,
          visualDescription: sc.visualDescription,
          visualKind: kindMap[sc.visualKind],
        },
      });
      if (b.bound) boundCount++;
      assert.ok(b.fallback.note.length > 20, cell.id);
      assert.ok(b.channels.every((c) => c.evidence.length > 10), cell.id);
    }
    // Batch 15C dry read: 0/8 current-typical cells bind (generic
    // hooks, hook dry proxy 2.8) — every cell gets the disclosed
    // hook-card fallback carrying buyer-fixture stake verbatim.
    assert.equal(boundCount, 0);
  });

  it('first-3s audit carries binding without changing proxy weights', () => {
    const audit = auditFirstThreeSeconds({
      shape: 'verdict_5', niche: 'finance',
      hook: '₹40,000 sat idle for a year',
      scene1: {
        voiceoverLine: 'I kept forty thousand rupees idle',
        onScreenCaption: '₹40,000 idle, zero earned',
        visualDescription: 'hands flipping a passbook, cash beside the idle balance',
        visualKind: 'premise',
      },
      scenes: [
        { durationSec: 2.4, visualKind: 'premise', caption: '₹40,000 idle', hasMotion: true },
        { durationSec: 2.4, visualKind: 'proof', caption: 'the passbook shows it' },
      ],
      coverBoxes: [{ label: 'hook text', y: 700, height: 200 }],
      captionBox: { x: 140, y: 1100, width: 700, height: 120 },
    });
    assert.equal(audit.proxyScore, 10);
    assert.equal(audit.binding.bound, true);
  });
});
