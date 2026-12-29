import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TemplateLibrary,
  applyTemplate,
  deriveTemplateFromRun,
  deserializeTemplate,
  sanitizeTemplate,
  serializeTemplate,
  type ReelTemplate,
  type TemplateSourceRun,
} from './reelTemplate';
import { planBeatSyncCut, sanitizeBeats } from './beatSyncCut';
import { parseBuyerFigures } from './proofCard';
import type { ReelScene } from '../types/studio';

// Batch 21E — CapCut template mode + beat-synced auto-cut.
// Dry fixtures only; licence honesty, approval gate, n=1, no judge.

const DETAIL = 'savings 40,000 rupees, rent 12,000 rupees';
const [fig1, fig2] = parseBuyerFigures(DETAIL);

const scene = (over: Partial<ReelScene>): ReelScene => ({
  sceneNumber: 1, durationSec: 3, visualSourceType: 'creator_original',
  visualDescription: 'desk', onScreenCaption: 'caption here',
  voiceoverLine: 'spoken line here', soundCue: '', safeZoneNote: 'centre safe',
  ...over,
});

const run = (over: Partial<TemplateSourceRun> = {}): TemplateSourceRun => ({
  id: 'run-1',
  title: 'Savings reel',
  hook: `Your ${fig1.display} is asleep`,
  buyerDetail: DETAIL,
  karaokeStyle: 'bold_pop',
  loopStrategy: 'clean_payoff_end',
  musicTrack: { bpm: 120, beatTimestampsSec: [0.5, 1, 1.5], licence: 'Pixabay licence' },
  scenes: [
    scene({ sceneNumber: 1, durationSec: 2.5, onScreenCaption: `${fig1.display} asleep`, fallbackRung: 'creator' }),
    scene({ sceneNumber: 2, durationSec: 3, onScreenCaption: 'the receipt', fallbackRung: 'proof_card', visualSourceType: 'proof_card' }),
    scene({ sceneNumber: 3, durationSec: 3, onScreenCaption: `rent eats ${fig2.display}`, fallbackRung: 'candidate', visualSourceType: 'licensed_stock' }),
    scene({ sceneNumber: 4, durationSec: 2.5, onScreenCaption: 'move it today', fallbackRung: 'text_card', visualSourceType: 'text_card' }),
  ],
  ...over,
});

const template = (over: Partial<TemplateSourceRun> = {}): ReelTemplate => {
  const res = deriveTemplateFromRun(run(over), { name: 'Savings proof', niche: 'Finance', format: 'proof_reel' });
  assert.ok(res.ok, res.ok ? '' : res.errors.join('; '));
  return res.template;
};

const fullTexts = (t: ReelTemplate) =>
  Object.fromEntries(t.textSlots.map((s) => [s.id, 'short new line']));

describe('batch21b template derivation', () => {
  it('derives clip/text/number/BGM slots and style from a run', () => {
    const t = template();
    assert.equal(t.clipSlots.length, 4);
    assert.deepEqual(t.clipSlots.map((s) => s.role), ['hook', 'proof', 'body', 'payoff']);
    assert.equal(t.totalDurationSec, 11);
    assert.equal(t.numberSlots.length, 2);
    assert.equal(t.numberSlots[0].fieldKey, 'figure_1');
    assert.equal(t.bgmSlot.bpm, 120);
    assert.equal(t.bgmSlot.energy, 'mid');
    assert.equal(t.bgmSlot.hasBeatMap, true);
    assert.match(t.bgmSlot.licenceNote, /does not transfer/);
    assert.equal(t.style.karaokeStyle, 'bold_pop');
    assert.equal(t.niche, 'finance');
  });

  it('never stores source captions, hook, or figures', () => {
    const json = serializeTemplate(template());
    assert.ok(!json.includes(fig1.display), 'source figure leaked into template');
    assert.ok(!json.includes('is asleep'), 'source hook leaked into template');
    assert.ok(!json.includes('move it today'), 'source caption leaked into template');
  });

  it('rejects empty and absurd source runs honestly', () => {
    assert.equal(deriveTemplateFromRun(run({ scenes: [] }), { name: 'x', niche: 'n', format: 'f' }).ok, false);
    const bad = deriveTemplateFromRun(
      run({ scenes: [scene({ durationSec: 0 })] }), { name: 'x', niche: 'n', format: 'f' });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.match(bad.errors.join(' '), /duration/);
  });

  it('figure absent from scenes gets no slot, with a note', () => {
    const t = template({ buyerDetail: `${DETAIL}, bonus 9,999 rupees` });
    assert.equal(t.numberSlots.length, 2);
    assert.ok(t.honestyNotes.some((n) => n.includes('9,999')));
  });
});

describe('batch21b serialize / sanitize (corrupt template)', () => {
  it('round-trips a valid template', () => {
    const t = template();
    const back = deserializeTemplate(serializeTemplate(t));
    assert.ok(back.ok);
    if (back.ok) assert.equal(back.template.structureHash, t.structureHash);
  });

  it('rejects garbage, wrong version, and tampered structure', () => {
    assert.equal(deserializeTemplate('not json{').ok, false);
    assert.equal(sanitizeTemplate(null).ok, false);
    assert.equal(sanitizeTemplate([1, 2]).ok, false);
    const t = template();
    assert.equal(sanitizeTemplate({ ...t, schemaVersion: 99 }).ok, false);
    const tampered = JSON.parse(serializeTemplate(t));
    tampered.clipSlots[0].durationSec = 9; // structure edited, hash stale
    const res = sanitizeTemplate(tampered);
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.errors.join(' '), /structureHash mismatch/);
  });

  it('rejects duplicate slot ids, bad bpm, missing licence note', () => {
    const t = template();
    const dup = JSON.parse(serializeTemplate(t));
    dup.textSlots[0].id = dup.clipSlots[0].id;
    assert.equal(sanitizeTemplate(dup).ok, false);
    const bpm = JSON.parse(serializeTemplate(t));
    bpm.bgmSlot.bpm = 900;
    assert.equal(sanitizeTemplate(bpm).ok, false);
    const lic = JSON.parse(serializeTemplate(t));
    lic.bgmSlot.licenceNote = '';
    const res = sanitizeTemplate(lic);
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.errors.join(' '), /licence/);
  });
});

describe('batch21b template library', () => {
  it('dedupes by structure, searches, counts applies, round-trips', () => {
    const lib = new TemplateLibrary();
    const t = template();
    assert.equal(lib.add(t).added, true);
    const renamed = { ...t, id: 'other-id', name: 'Same structure, new name' };
    const dup = lib.add(renamed);
    assert.equal(dup.added, false);
    assert.equal(dup.dedupedInto, t.id);
    assert.equal(lib.size, 1);
    assert.equal(lib.search('finance').length, 1);
    assert.equal(lib.search('fitness').length, 0);
    assert.equal(lib.list({ format: 'proof_reel' }).length, 1);
    assert.equal(lib.recordApply(t.id), true);
    assert.equal(lib.get(t.id)?.applyCount, 1);
    assert.equal(lib.recordApply('nope'), false);

    const { library, report } = TemplateLibrary.fromJSON(lib.toJSON());
    assert.equal(report.loaded, 1);
    assert.equal(library.size, 1);
    const corrupt = TemplateLibrary.fromJSON('[{"junk":true}]');
    assert.equal(corrupt.report.loaded, 0);
    assert.equal(corrupt.report.rejected.length, 1);
    assert.equal(TemplateLibrary.fromJSON('nope').report.rejected.length, 1);
  });
});

describe('batch21b one-tap apply', () => {
  const goodFootage = [
    { id: 'a', durationSec: 3, width: 1080, height: 1920, licence: 'own footage', commercialAllowed: true },
    { id: 'b', durationSec: 3.2, width: 1080, height: 1920, licence: 'licensed stock', commercialAllowed: true },
  ];
  const goodBgm = { bpm: 118, licence: 'licensed', commercialAllowed: true };

  it('fills slots with new buyer figures verbatim and is ready', () => {
    const t = template();
    const detail = 'savings 75,500 rupees, rent 15,000 rupees';
    const [n1] = parseBuyerFigures(detail);
    const res = applyTemplate(t, {
      topic: 'emergency fund', buyerDetail: detail,
      footage: goodFootage, texts: fullTexts(t), bgm: goodBgm,
    });
    assert.equal(res.ok, true, res.errors.join('; '));
    assert.equal(res.ready, true, [...res.warnings, ...res.placeholders].join('; '));
    assert.equal(res.scenePlan[0].numberBindings[0].display, n1.display);
    assert.equal(res.scenePlan[1].fill, 'text_card');
    assert.equal(res.approvalGate, 'pending_creator_approval');
    assert.equal(res.autoPublish, false);
  });

  it('missing numbers become disclosed placeholders, never invented', () => {
    const t = template();
    const res = applyTemplate(t, {
      topic: 'emergency fund', footage: goodFootage, texts: fullTexts(t), bgm: goodBgm,
    });
    assert.equal(res.ready, false);
    assert.equal(res.scenePlan[0].numberBindings[0].display, null);
    assert.match(res.scenePlan[0].numberBindings[0].placeholder ?? '', /\[your figure/);
    assert.ok(res.placeholders.some((p) => /nothing invented/.test(p)));
    assert.ok(!JSON.stringify(res.scenePlan).includes(fig1.display), 'source figure reused');
  });

  it('missing footage issues a shot-list instruction, not fake stock', () => {
    const t = template();
    const res = applyTemplate(t, {
      topic: 'emergency fund', buyerDetail: DETAIL, texts: fullTexts(t), bgm: goodBgm,
    });
    assert.equal(res.ready, false);
    assert.equal(res.scenePlan[0].fill, 'placeholder');
    assert.match(res.scenePlan[0].instruction ?? '', /Film or supply/);
  });

  it('slot overflow text is flagged and kept whole, never truncated', () => {
    const t = template();
    const texts = fullTexts(t);
    const cap = t.textSlots.find((s) => s.kind === 'caption')!;
    texts[cap.id] = 'x'.repeat(cap.maxChars + 30);
    const res = applyTemplate(t, {
      topic: 'x', buyerDetail: DETAIL, footage: goodFootage, texts, bgm: goodBgm,
    });
    assert.equal(res.ready, false);
    assert.ok(res.warnings.some((w) => /overflows/.test(w) && /not truncated/.test(w)));
    assert.equal(res.scenePlan[0].captionText?.length, cap.maxChars + 30);
  });

  it('warns on short/wrong-aspect/unlicensed footage and BGM mismatch', () => {
    const t = template();
    const res = applyTemplate(t, {
      topic: 'x', buyerDetail: DETAIL, texts: fullTexts(t),
      footage: [
        { id: 'short', durationSec: 1, width: 1920, height: 1080 },
        { id: 'long', durationSec: 30, width: 1080, height: 1920, licence: 'own', commercialAllowed: true },
      ],
      bgm: { bpm: 80 },
    });
    assert.equal(res.ready, false);
    assert.ok(res.warnings.some((w) => /slow it to/.test(w)));
    assert.ok(res.warnings.some((w) => /not 9:16/.test(w)));
    assert.ok(res.warnings.some((w) => /trimmed/.test(w)));
    assert.ok(res.warnings.some((w) => /80 BPM vs/.test(w)));
    assert.ok(res.licenceNotes.some((n) => /not cleared/.test(n)));
  });

  it('rejects apply without a topic or with a corrupt template', () => {
    const t = template();
    assert.equal(applyTemplate(t, { topic: '  ' }).ok, false);
    const corrupt = { ...t, structureHash: 'tpl-deadbeef' };
    assert.equal(applyTemplate(corrupt, { topic: 'x' }).ok, false);
  });
});

describe('batch21b beat-synced auto-cut', () => {
  // Batch 53: beats must live inside the planned timeline;
  // out-of-timeline timestamps are rejected, not silently dropped.
  const beats120 = (totalSec: number) =>
    Array.from({ length: Math.floor(totalSec * 2) - 1 }, (_, i) => (i + 1) * 0.5);

  it('cuts on beats, holds the hook, scores the ratio honestly', () => {
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 12 }],
      { bpm: 120, beatsSec: beats120(12), downbeatsSec: [2, 4, 6, 8, 10], source: 'detected' },
    );
    assert.equal(plan.ok, true, plan.errors.join('; '));
    assert.equal(plan.beatEvidence, 'timestamps');
    assert.ok(plan.shots[0].durationSec >= 2.5, 'hook not held');
    assert.equal(plan.shots[0].isHookHold, true);
    assert.equal(plan.cutOnBeatRatio, 1);
    assert.ok(plan.shots.slice(1).every((s) => s.cutIn === 'beat' || s.cutIn === 'downbeat'));
    assert.ok(plan.shots.every((s) => s.durationSec <= 4 + 1e-6));
    assert.equal(plan.totalDurationSec, 12);
  });

  it('beatless BGM falls back to template rhythm and claims no ratio', () => {
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 11 }],
      { bpm: null, beatsSec: [], source: 'none' },
      { templateRhythmSec: [2.5, 3, 3, 2.5] },
    );
    assert.equal(plan.ok, true);
    assert.equal(plan.beatEvidence, 'none');
    assert.equal(plan.cutOnBeatRatio, null);
    assert.ok(plan.disclosures.some((d) => /NOT beat-synced/.test(d)));
    assert.ok(plan.shots.slice(1).every((s) => s.cutIn === 'fallback_rhythm'));
    assert.ok(plan.shots[0].durationSec >= 2.5);
  });

  it('BPM-only grid is labelled estimated with anchor disclosure', () => {
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 12 }],
      { bpm: 120, beatsSec: [], source: 'declared' },
    );
    assert.equal(plan.beatEvidence, 'bpm_grid_estimated');
    assert.ok(plan.disclosures.some((d) => /anchored at 0s/.test(d)));
    assert.ok(plan.shots.slice(1).every((s) => s.cutIn === 'estimated_grid'));
  });

  it('sparse beats produce disclosed off-beat cuts, ratio below 1', () => {
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 12 }],
      { bpm: null, beatsSec: [3, 11], source: 'detected' },
      { maxShotSec: 4 },
    );
    assert.equal(plan.ok, true);
    assert.ok(plan.shots.some((s) => s.cutIn === 'off_beat'));
    assert.ok(plan.cutOnBeatRatio != null && plan.cutOnBeatRatio < 1);
    assert.ok(plan.disclosures.some((d) => /off-beat/.test(d)));
  });

  it('drop span and long clip yield ramp suggestions, not silent edits', () => {
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 20 }],
      { bpm: 120, beatsSec: beats120(12), dropSec: 5.2, source: 'detected' },
      { targetDurationSec: 12 },
    );
    assert.equal(plan.totalDurationSec, 12);
    assert.ok(plan.speedRampSuggestions.some((s) => s.kind === 'speed_up_long_clip'));
    assert.ok(plan.speedRampSuggestions.every((s) => /not applied/.test(s.reason)));
    const dropPlan = planBeatSyncCut(
      [{ id: 'a', durationSec: 12 }],
      { bpm: null, beatsSec: [], dropSec: 3.1, source: 'none' },
      { templateRhythmSec: [2.5, 3, 3, 2.5] },
    );
    assert.ok(dropPlan.shots.some((s) => s.spansDrop));
    assert.ok(dropPlan.speedRampSuggestions.some((s) => s.kind === 'ramp_into_drop'));
  });

  it('multi-clip timeline maps shots to clips with source offsets', () => {
    const plan = planBeatSyncCut(
      [{ id: 'a', durationSec: 5 }, { id: 'b', durationSec: 5 }],
      { bpm: 120, beatsSec: beats120(10), source: 'detected' },
    );
    assert.ok(plan.shots.some((s) => s.clipId === 'b'));
    assert.ok(plan.shots.every((s) => s.sourceStartSec >= 0 && s.sourceStartSec < 5));
  });

  it('rejects junk input and sanitizes junk beats', () => {
    assert.equal(planBeatSyncCut([], { bpm: null, beatsSec: [], source: 'none' }).ok, false);
    assert.equal(planBeatSyncCut([{ id: 'a', durationSec: -1 }], { bpm: null, beatsSec: [], source: 'none' }).ok, false);
    assert.deepEqual(sanitizeBeats([3, 1, 1.001, -2, NaN, 99], 10), [1, 3]);
    const single = planBeatSyncCut([{ id: 'a', durationSec: 2 }], { bpm: 120, beatsSec: [0.5, 1], source: 'detected' });
    assert.equal(single.cutCount, 0);
    assert.equal(single.cutOnBeatRatio, null);
  });
});
