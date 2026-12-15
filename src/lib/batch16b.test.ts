import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditStanceDensity,
  classifyStanceRejection,
  detectStanceVerdict,
  NICHE_STANCE_GRAMMAR,
  repairStanceFloor,
  salvageOverBudgetCta,
  stanceDensityPromptBlock,
  validateStanceRewrite,
  type StanceNicheId,
} from './stanceRepair';
import {
  detectVerdictLine,
  rapidListConfigWordBudget,
  rapidListVariantConfig,
  type RapidListConfig,
} from './rapidListFormat';
import {
  buildUploadReelDraft,
  captionFromSpeech,
  evaluateUploadCopy,
  recomputeUploadReelLint,
  uploadCaptionFit,
} from './uploadReel';
import { captionAlignment } from './captionGrammar';
import { checkCaptionVoiceMismatch } from './generationQuality';

// Batch 16 lane B: stance CTA inside the tight word budget, detector
// vocabulary for novel niche phrasing, upload speech captions at
// phrase length. Local, dry, deterministic — no provider calls, no
// live score claimed (n=1 labelling stands). Judge/gates never
// weakened: hedges and keyword-stuffing fail, object-label and
// no-shared-word captions block, auto-publish stays OFF.

const tightConfig: RapidListConfig = rapidListVariantConfig('verdict_5', {
  verdictBudgetMode: 'tight_words',
});
const quotaOk = () => ({ allowed: true, disclosure: 'fake quota ok' });
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe('batch16b CTA inside the tight_words budget', () => {
  it('tight budget is 5-6 words; every niche CTA shape fits it with verdict+follow', () => {
    const budget = rapidListConfigWordBudget(tightConfig);
    assert.deepEqual(
      { min: budget.minWords, max: budget.maxWords },
      { min: 5, max: 6 },
      'tight_words at 2.4s default',
    );
    for (const [niche, grammar] of Object.entries(NICHE_STANCE_GRAMMAR)) {
      const filled = grammar.ctaShape.replace('X', 'cash');
      assert.ok(
        words(filled) >= budget.minWords && words(filled) <= budget.maxWords,
        `${niche} CTA shape "${filled}" is ${words(filled)} words, outside ${budget.minWords}-${budget.maxWords}`,
      );
      assert.match(filled, /\bfollow\b/i, niche);
      assert.doesNotMatch(filled, /follow for more/i, niche);
      assert.equal(detectVerdictLine(filled).verdict, true, `${niche} CTA shape earns the gate read`);
      assert.equal(detectStanceVerdict(filled).verdict, true, niche);
    }
  });

  it('density prompt states the CTA arithmetic for every niche', () => {
    for (const niche of Object.keys(NICHE_STANCE_GRAMMAR) as StanceNicheId[]) {
      const block = stanceDensityPromptBlock({
        niche, pointCount: 5, spokenWords: { min: 5, max: 6 }, surface: 'spoken',
      });
      assert.match(block, /CTA WORD ARITHMETIC/, niche);
      assert.match(block, /"follow" spends 1, so the verdict itself gets 4–5 words/, niche);
      assert.match(block, /No hedges, no keyword piles/, niche);
      assert.ok(block.includes(NICHE_STANCE_GRAMMAR[niche].novelMarkerWords[0]), niche);
    }
  });

  it('over-budget CTA salvage: filler/article/possessive/scaffold drops, fully revalidated', () => {
    const original = { voiceoverLine: 'follow for daily money tips', onScreenCaption: 'daily money tips' };
    const cases: Array<[string, string]> = [
      ['follow or keep losing money daily now', 'follow or keep losing money daily'],
      ['follow, skip the overrated tourist trap plates', 'follow, skip overrated tourist trap plates'],
      ['follow, stop paying for vanity metrics today', 'follow, stop paying for vanity metrics'],
      ['follow me and stop wasting clicks daily', 'follow, stop wasting clicks daily'],
      ['follow, stop letting idle cash drain you', 'follow, stop letting idle cash drain'],
      ['follow, stop letting your cash drain you', 'follow, stop letting your cash drain'],
    ];
    for (const [proposed, expected] of cases) {
      const out = validateStanceRewrite({
        config: tightConfig, index: 5, kind: 'cta', original,
        proposed: { index: 5, voiceoverLine: proposed, onScreenCaption: 'follow, stop wasting' },
      });
      assert.equal(out.ok, true, `${proposed}: ${JSON.stringify(out)}`);
      if (out.ok) {
        assert.equal(out.value.voiceoverLine, expected);
        assert.ok(words(out.value.voiceoverLine) >= 5 && words(out.value.voiceoverLine) <= 6);
        assert.match(out.value.voiceoverLine, /\bfollow\b/i);
        assert.ok(out.value.notes.some((n) => /salvage: over-budget CTA/.test(n)), out.value.notes.join(';'));
      }
    }
  });

  it('salvage never invents: invented figures, follow-for-more and content-heavy CTAs still reject', () => {
    const original = { voiceoverLine: 'follow for daily money tips', onScreenCaption: 'daily money tips' };
    const invented = validateStanceRewrite({
      config: tightConfig, index: 5, kind: 'cta', original,
      proposed: { index: 5, voiceoverLine: 'follow, stop wasting nine thousand rupees daily', onScreenCaption: 'follow, stop wasting' },
    });
    assert.equal(invented.ok, false);
    if (!invented.ok) assert.ok(invented.reasons.some((r) => /invents number word "nine"/.test(r)));

    const banned = validateStanceRewrite({
      config: tightConfig, index: 5, kind: 'cta', original,
      proposed: { index: 5, voiceoverLine: 'follow for more tips and tricks daily', onScreenCaption: 'more tips daily' },
    });
    assert.equal(banned.ok, false);
    if (!banned.ok) assert.ok(banned.reasons.some((r) => /follow for more/.test(r)));

    // No droppable word: every word carries content, so no salvage.
    const heavy = validateStanceRewrite({
      config: tightConfig, index: 5, kind: 'cta', original,
      proposed: { index: 5, voiceoverLine: 'follow, stop trusting banks with idle cash', onScreenCaption: 'follow, stop trusting' },
    });
    assert.equal(heavy.ok, false);
    if (!heavy.ok) assert.ok(heavy.reasons.some((r) => /hard maximum is 6/.test(r)));

    // Buyer figure survives salvage verbatim on screen, spelled in voice.
    const anchored = validateStanceRewrite({
      config: tightConfig, index: 5, kind: 'cta',
      original: { voiceoverLine: 'follow for daily money tips', onScreenCaption: '40,000 rupees idle' },
      buyerDetail: 'I kept 40,000 rupees idle in my savings account.',
      proposed: { index: 5, voiceoverLine: 'follow, stop wasting 40,000 rupees daily', onScreenCaption: '40,000 rupees idle' },
    });
    assert.equal(anchored.ok, true, JSON.stringify(anchored));
    if (anchored.ok) assert.ok(anchored.value.onScreenCaption.includes('40,000'));
  });

  it('under-budget CTA rejects with the arithmetic; content points keep strict rejection', () => {
    const under = validateStanceRewrite({
      config: tightConfig, index: 5, kind: 'cta',
      original: { voiceoverLine: 'follow for daily money tips', onScreenCaption: 'daily money tips' },
      proposed: { index: 5, voiceoverLine: 'follow, stop training backwards', onScreenCaption: 'follow, stop training' },
    });
    assert.equal(under.ok, false);
    if (!under.ok) assert.ok(under.reasons.some((r) => /CTA arithmetic: follow spends 1 word/.test(r)));

    // CTA salvage is CTA-only: an over-budget content point with
    // droppable filler still rejects (batch-11 behaviour preserved).
    const point = validateStanceRewrite({
      config: tightConfig, index: 3, kind: 'point',
      original: { voiceoverLine: 'savings account interest rates explained', onScreenCaption: 'interest rates basics' },
      proposed: { index: 3, voiceoverLine: 'stop trusting banks with your idle cash today', onScreenCaption: 'banks profit' },
    });
    assert.equal(point.ok, false);
    if (!point.ok) assert.ok(point.reasons.some((r) => /hard maximum is 6/.test(r)));

    assert.equal(
      salvageOverBudgetCta({ spoken: 'follow, stop wasting clicks', minWords: 5, maxWords: 6 }),
      null,
      'in-budget line needs no salvage',
    );
  });
});

// Adversarial fixtures per niche: novel-but-real verdict phrasing must
// pass the extended detector (and mostly miss the gate detector —
// that gap is the defect), hedged/vague/stuffed must fail.
const NOVEL_FIXTURES: Record<StanceNicheId, { novel: string[]; hedged: string; vague: string; stuffed: string }> = {
  finance: {
    novel: ['idle cash quietly shrinks every year', 'your savings are melting in silence', 'banks love your forgotten balance'],
    hedged: 'maybe this account is a trap',
    vague: 'interest rates and bank accounts',
    stuffed: 'savings trap wrong costly waste drain',
  },
  fitness: {
    novel: ['ego lifting is wrecking your joints', 'your warmup is theatre not training', 'that stretch routine does nothing useful'],
    hedged: 'maybe cardio could help some people',
    vague: 'gym workouts and protein basics',
    stuffed: 'squat form wrong lazy pointless waste',
  },
  food: {
    novel: ['that famous biryani is bland theatre', 'queueing there is paying for hype', 'this thali is nostalgia not flavour'],
    hedged: 'maybe the dish is somewhat overhyped',
    vague: 'street food places and famous dishes',
    stuffed: 'biryani trap overrated waste pointless',
  },
  tech: {
    novel: ['that app is a subscription to clutter', 'manual copying is self inflicted busywork', 'notifications are stealing your deep work'],
    hedged: 'maybe automating could save some time',
    vague: 'productivity apps and workflow tools',
    stuffed: 'apps waste pointless broken lazy drain',
  },
  education: {
    novel: ['highlighting notes is fake studying', 'cramming tonight guarantees forgetting tomorrow', 'copying notes teaches your hand nothing'],
    hedged: 'maybe revision might help a bit',
    vague: 'exam topics and revision notes',
    stuffed: 'study trap wrong pointless backwards waste',
  },
  comedy: {
    novel: ['group chat silence is a power move', 'pretending to be busy is unpaid acting', 'replying later is not mysterious behaviour'],
    hedged: 'maybe group chats are a bit much',
    vague: 'funny things people do daily',
    stuffed: 'funny lazy broken pointless waste wrong',
  },
  business: {
    novel: ['your logo refresh fixes no churn', 'meetings are where decisions go to hide', 'free trials attract tourists not customers'],
    hedged: 'maybe pricing could be reviewed sometime',
    vague: 'marketing strategies for growth plans',
    stuffed: 'marketing trap costly waste overrated drain',
  },
  travel: {
    novel: ['that viewpoint is a queue with scenery', 'your itinerary is a checklist not travel', 'paying for that tour buys waiting'],
    hedged: 'maybe the place is slightly overhyped',
    vague: 'top places to visit guide',
    stuffed: 'travel trap overrated waste pointless wrong',
  },
};

describe('batch16b detector vocabulary: novel passes, hedged/vague/stuffed fail (8 niches)', () => {
  it('adversarial fixtures across all 8 niches', () => {
    let novelPass = 0;
    let novelOnly = 0;
    for (const [niche, fx] of Object.entries(NOVEL_FIXTURES)) {
      for (const line of fx.novel) {
        const read = detectStanceVerdict(line);
        assert.equal(read.verdict, true, `${niche} novel verdict must pass: "${line}" ${JSON.stringify(read)}`);
        novelPass += 1;
        if (read.novelOnly) novelOnly += 1;
      }
      const hedged = detectStanceVerdict(fx.hedged);
      assert.equal(hedged.verdict, false, `${niche} hedged must fail: "${fx.hedged}"`);
      assert.equal(hedged.hedged, true, niche);
      const vague = detectStanceVerdict(fx.vague);
      assert.equal(vague.verdict, false, `${niche} vague/label must fail: "${fx.vague}"`);
      const stuffed = detectStanceVerdict(fx.stuffed);
      assert.equal(stuffed.verdict, false, `${niche} keyword-stuffing must fail: "${fx.stuffed}"`);
      assert.equal(stuffed.keywordStuffed, true, niche);
      // The gate detector passes the stuffed line today — the veto is
      // a tightening, and the divergence is disclosed, not hidden.
      assert.equal(stuffed.gateVerdict, true, `${niche} stuffed line passes the old gate (known gap)`);
    }
    assert.equal(novelPass, 24);
    assert.ok(novelOnly >= 20, `most novel fixtures miss the gate detector (got ${novelOnly}/24 novel-only)`);
  });

  it('every novel marker word earns the extended read inside a claim', () => {
    for (const [niche, grammar] of Object.entries(NICHE_STANCE_GRAMMAR)) {
      for (const marker of grammar.novelMarkerWords) {
        const templates = [
          `your habit is ${marker} daily`,
          `this habit keeps ${marker} you`,
          `cramming guarantees ${marker} tomorrow`,
          `that routine does ${marker} useful`,
          `banks love your ${marker} balance`,
        ];
        assert.ok(
          templates.some((t) => detectStanceVerdict(t).verdict),
          `${niche} novel marker "${marker}" must register in a claim`,
        );
        // Bare marker alone is not a stance.
        assert.equal(detectStanceVerdict(marker).verdict, false, `${niche} bare "${marker}"`);
      }
    }
  });

  it('validate: novel rewrite accepted disclosed; hedged/stuffed rewrites reject even when gate passes', () => {
    const original = { voiceoverLine: 'savings account interest rates explained', onScreenCaption: 'interest rates basics' };
    const novel = validateStanceRewrite({
      config: tightConfig, index: 3, kind: 'point', original,
      proposed: { index: 3, voiceoverLine: 'idle cash quietly shrinks every year', onScreenCaption: 'idle cash shrinks' },
    });
    assert.equal(novel.ok, true, JSON.stringify(novel));
    if (novel.ok) assert.ok(novel.value.notes.some((n) => /extended stance vocabulary only/.test(n)));

    const hedged = validateStanceRewrite({
      config: tightConfig, index: 3, kind: 'point', original,
      proposed: { index: 3, voiceoverLine: 'maybe this account is a trap', onScreenCaption: 'account trap' },
    });
    assert.equal(hedged.ok, false);
    if (!hedged.ok) assert.ok(hedged.reasons.some((r) => /hedged/.test(r)));

    const stuffed = validateStanceRewrite({
      config: tightConfig, index: 5, kind: 'cta',
      original: { voiceoverLine: 'follow for daily money tips', onScreenCaption: 'daily money tips' },
      proposed: { index: 5, voiceoverLine: 'follow trap wrong costly waste drain', onScreenCaption: 'follow trap' },
    });
    assert.equal(stuffed.ok, false);
    if (!stuffed.ok) assert.ok(stuffed.reasons.some((r) => /keyword-stuffed/.test(r)));

    assert.deepEqual(
      classifyStanceRejection(['line is hedged (maybe/might/could/somewhat)', 'line is keyword-stuffed']),
      ['detector_miss'],
    );
  });

  it('repair loop: novel verdicts are not rewritten; gate adopted extended read (batch 17), base divergence disclosed', async () => {
    const scenes = [
      { voiceoverLine: 'stop calling idle cash safe', onScreenCaption: 'idle cash is not safe' },
      { voiceoverLine: 'idle cash quietly shrinks every year', onScreenCaption: 'idle cash shrinks' },
      { voiceoverLine: 'your savings are melting in silence', onScreenCaption: 'savings melting' },
      { voiceoverLine: 'banks love your forgotten balance', onScreenCaption: 'banks love it' },
      { voiceoverLine: 'follow or keep losing money', onScreenCaption: 'follow, stop losing' },
    ];
    let calls = 0;
    const out = await repairStanceFloor({
      config: tightConfig, scenes, niche: 'finance', trySpendQuota: quotaOk,
      provider: async () => { calls += 1; return []; },
    });
    assert.equal(calls, 0, 'extended floor already met, no provider call spent');
    assert.equal(out.floorMet, true);
    assert.equal(out.after.verdictPoints, 5);
    // Batch 17: approval gate adopted the extended detector, so the
    // gate read equals the extended read; the BASE detector still
    // lags and that divergence is disclosed, not hidden.
    assert.equal(out.gateVerdictPointsAfter, 5, 'gate adopted extended detector');
    assert.ok(out.baseVerdictPointsAfter < 5, `base lags: ${out.baseVerdictPointsAfter}`);
    assert.ok(out.disclosures.some((d) => /Stance detector/.test(d) && /base detector reads/.test(d)));
    const audit = auditStanceDensity({ config: tightConfig, scenes, niche: 'finance' });
    assert.equal(audit.verdictPoints, 5);
    assert.ok(audit.novelVerdictPoints >= 2);
    assert.ok(audit.diagnosis.some((d) => /extended stance vocabulary/.test(d)));
  });

  it('repair loop: hedged/stuffed points the gate passes still get repaired', async () => {
    const scenes = [
      { voiceoverLine: 'stop calling idle cash safe', onScreenCaption: 'idle cash is not safe' },
      { voiceoverLine: 'inflation eats your savings daily', onScreenCaption: 'inflation eats savings' },
      { voiceoverLine: 'maybe this account is a trap', onScreenCaption: 'account trap' },
      { voiceoverLine: 'savings trap wrong costly waste drain', onScreenCaption: 'savings trap' },
      { voiceoverLine: 'follow or keep losing money', onScreenCaption: 'follow, stop losing' },
    ];
    const out = await repairStanceFloor({
      config: tightConfig, scenes, niche: 'finance', trySpendQuota: quotaOk, maxAttempts: 1,
      provider: async (req) => {
        assert.deepEqual(req.pointsToRewrite.map((p) => p.index).sort(), [3, 4]);
        return [
          { index: 3, voiceoverLine: 'stop trusting banks with idle cash', onScreenCaption: 'banks profit, you wait' },
          { index: 4, voiceoverLine: 'you lose buying power every month', onScreenCaption: 'buying power shrinking' },
        ];
      },
    });
    assert.equal(out.floorMet, true, out.disclosures.join('\n'));
    assert.equal(out.after.verdictPoints, 5);
  });
});

describe('batch16b upload speech captions at phrase length', () => {
  const speechCases: Array<[string, number]> = [
    ['I kept forty thousand rupees idle for a year and earned nothing at all', 3],
    ['Inflation quietly ate the balance every single month while prices kept rising', 3],
    ['Moving it took ten minutes and finally paid me every month', 3],
    ['We drove through the mountains at sunrise and the road was completely empty', 3],
    ['First fold the dough gently then let it rest for an hour', 3],
    ['The committee reviewed the quarterly report and discussed the budget for next year', 4],
  ];

  it('phrase captions (5-7 words), grammar fit, speech-derived', () => {
    for (const [speech, durationSec] of speechCases) {
      const caption = captionFromSpeech(speech, { durationSec });
      assert.ok(words(caption) >= 5, `"${caption}" from "${speech}" is still a fragment`);
      assert.ok(words(caption) <= 7, `"${caption}" over phrase budget`);
      assert.equal(uploadCaptionFit(caption, durationSec).fits, true, caption);
      assert.ok(captionAlignment(caption, speech).score >= 0.6, caption);
    }
    assert.equal(captionFromSpeech(''), '');
    assert.equal(captionFromSpeech('um uh'), '');
    assert.equal(captionFromSpeech('Stop wasting money', { durationSec: 3 }), 'Stop wasting money');
  });

  it('reading speed bounds length: short scenes get shorter phrases', () => {
    const speech = 'I kept forty thousand rupees idle for a year and earned nothing at all';
    const short = captionFromSpeech(speech, { durationSec: 1.5 });
    assert.ok(words(short) <= 3, `1.5s scene caption "${short}"`);
    assert.equal(uploadCaptionFit(short, 1.5).fits, true);
    const twoSec = captionFromSpeech(speech, { durationSec: 2 });
    assert.ok(words(twoSec) <= 5, `2s scene caption "${twoSec}"`);
    // Fit gate reads: over-long, over-wide and too-fast all block.
    assert.equal(uploadCaptionFit('one two three four five six seven eight', 3).fits, false);
    assert.equal(uploadCaptionFit('kept forty thousand rupees idle for a year and earned nothing', 3).fits, false);
    assert.equal(uploadCaptionFit('forty thousand rupees idle today', 0.5).fits, false);
  });

  it('transcript draft: phrase subtitles pass lint; raw guard distinction is explicit', () => {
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
      assert.ok(words(scene.onScreenCaption) >= 5, `caption "${scene.onScreenCaption}" still capped`);
      assert.ok(captionAlignment(scene.onScreenCaption, scene.voiceoverLine).score > 0);
    }
    assert.equal(draft.lintPassed, true, JSON.stringify(draft.blockingIssues));
    // The authored-caption guard, read raw, still flags the subtitle
    // as a copy — evaluateUploadCopy applies the subtitle distinction
    // only because the voice is the transcript speech. Guard itself
    // (generationQuality) is untouched.
    const raw = checkCaptionVoiceMismatch(captioned[0].onScreenCaption, captioned[0].voiceoverLine);
    assert.ok(raw.some((i) => i.kind === 'caption_copies_voiceover'));
  });

  it('guard stays: authored copy, object labels, no-shared-word and long subtitles block', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12, topic: 'idle cash',
      transcript: [{ text: 'I kept forty thousand rupees idle for a year', startSec: 0, endSec: 12 }],
    });
    const scene = draft.scenes.find((s) => s.voiceoverLine.includes('forty')) ?? draft.scenes[0];
    const speech = 'I kept forty thousand rupees idle for a year';

    // Authored voice copying its caption: no transcript provenance.
    const authored = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption,
      scenes: [{ ...scene, onScreenCaption: 'kept forty thousand rupees idle', voiceoverLine: 'kept forty thousand rupees idle for a year' }],
    });
    assert.equal(authored.lintPassed, false);
    assert.ok(authored.blockingIssues.some((b) => /copies the voiceover/.test(b)));

    // Provider-style authored voice over a transcript: guard in full.
    const providerVoice = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption, transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
      scenes: [{ ...scene, onScreenCaption: 'kept forty thousand rupees idle', voiceoverLine: 'kept forty thousand rupees idle for a year and earned nothing' }],
    });
    // Voice here IS the speech, so this is a subtitle; change the
    // voice to authored copy and the same caption blocks.
    assert.equal(providerVoice.lintPassed, true, JSON.stringify(providerVoice.blockingIssues));
    const authoredVoice = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption, transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
      scenes: [{ ...scene, onScreenCaption: 'watch the money sitting there', voiceoverLine: 'watch the money sitting there doing nothing' }],
    });
    assert.equal(authoredVoice.lintPassed, false);
    assert.ok(authoredVoice.blockingIssues.some((b) => /copies the voiceover|shares no content word/.test(b)));

    const objectLabel = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption, transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
      scenes: [{ ...scene, onScreenCaption: 'notebook · pen' }],
    });
    assert.equal(objectLabel.lintPassed, false);
    assert.ok(objectLabel.blockingIssues.some((b) => /object-label/.test(b)));

    const noShared = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption, transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
      scenes: [{ ...scene, onScreenCaption: 'mountain sunrise road trip' }],
    });
    assert.equal(noShared.lintPassed, false);
    assert.ok(noShared.blockingIssues.some((b) => /shares no content word/.test(b)));

    const longSubtitle = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption, transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
      scenes: [{ ...scene, onScreenCaption: 'kept forty thousand rupees idle for a year and earned nothing at all' }],
    });
    assert.equal(longSubtitle.lintPassed, false);
    assert.ok(longSubtitle.blockingIssues.some((b) => /phrase budget|safe-zone/.test(b)));

    const digits = evaluateUploadCopy({
      hook: draft.hook, postCaption: draft.postCaption, transcriptTexts: [speech], transcriptProvenance: 'supplied_transcript',
      scenes: [{ ...scene, voiceoverLine: 'I kept 40000 rupees idle' }],
    });
    assert.equal(digits.lintPassed, false);
    assert.ok(digits.blockingIssues.some((b) => /digits/.test(b)));
  });

  it('no transcript: honestly captionless, no filler; relint needs transcript provenance', () => {
    const draft = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 24, topic: 'index funds basics',
    });
    assert.ok(draft.scenes.slice(1).every((s) => s.onScreenCaption === ''));

    const withSpeech = buildUploadReelDraft({
      filename: 'clip.mp4', isImage: false, durationSec: 12, topic: 'idle cash',
      transcript: [
        { text: 'I kept forty thousand rupees idle for a year and earned nothing', startSec: 0, endSec: 4 },
        { text: 'Inflation quietly ate the balance every single month', startSec: 4, endSec: 8 },
        { text: 'Moving it took ten minutes and finally paid me', startSec: 8, endSec: 12 },
      ],
    });
    const transcriptTexts = withSpeech.scenes.map((s) => s.voiceoverLine);
    const relint = recomputeUploadReelLint({
      hook: withSpeech.hook, scenes: withSpeech.scenes,
      postCaption: withSpeech.postCaption, checks: withSpeech.checks, transcriptTexts, transcriptProvenance: withSpeech.transcriptProvenance,
    });
    assert.equal(relint.lintPassed, true, JSON.stringify(relint.blockingIssues));
    // Without provenance the same scenes read as authored copy and
    // block — callers must pass transcriptTexts for subtitle scenes.
    const noProvenance = recomputeUploadReelLint({
      hook: withSpeech.hook, scenes: withSpeech.scenes,
      postCaption: withSpeech.postCaption, checks: withSpeech.checks,
    });
    assert.equal(noProvenance.lintPassed, false);
  });
});
