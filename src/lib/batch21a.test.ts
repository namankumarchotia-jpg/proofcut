import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  auditRecreation,
  buyerFigureTokens,
  extractReferenceStructure,
  planRecreation,
  type ReferenceAnalysisInput,
} from './referenceReel';
import {
  buildAfterEffectsImportScript,
  buildAfterEffectsSpec,
  buildPremiereXml,
  planToTimelineInput,
  xmlEscape,
} from './timelineExport';

// Batch 21A (workstream D) — Billu mode: reference structure
// extraction, recreation planner, material-edit/originality audit,
// Premiere FCP7 XML + After Effects JSON/JSX export.
// Dry fixtures only; no network/quota. Copy structure, NEVER
// content/footage/music. Licence honesty, approval gate, n=1.

const reference: ReferenceAnalysisInput = {
  sourceUrl: 'https://www.instagram.com/reel/EXAMPLE/',
  title: 'Reference reel',
  creatorHandle: '@someone',
  durationSec: 15,
  scenes: [
    {
      startSec: 0, endSec: 3,
      captionText: 'Your savings account is quietly losing money',
      spokenText: 'your savings account is quietly losing money every single month',
      captionPosition: 'lower_third', captionSizeClass: 'large',
      captionAnimation: 'word_stagger', textZones: ['lower_center'],
      sourceAssetId: 'ref-footage-1',
    },
    {
      startSec: 3, endSec: 6,
      captionText: 'Inflation eats what interest cannot replace',
      spokenText: 'inflation eats what interest cannot replace over time',
      captionPosition: 'lower_third', captionSizeClass: 'medium',
      captionAnimation: 'pop', textZones: ['lower_center'],
      sourceAssetId: 'ref-footage-2',
    },
    {
      startSec: 6, endSec: 9,
      captionText: 'Here is the receipt from last year',
      spokenText: 'here is the receipt from last year to prove it',
      captionPosition: 'bottom', captionSizeClass: 'medium',
      captionAnimation: 'static', textZones: ['bottom_center'],
      sourceAssetId: 'ref-footage-3',
    },
    {
      startSec: 9, endSec: 12,
      captionText: 'Move the idle cash somewhere it works',
      spokenText: 'move the idle cash somewhere it actually works harder',
      captionPosition: 'lower_third', captionSizeClass: 'medium',
      captionAnimation: 'karaoke', textZones: ['lower_center'],
      sourceAssetId: 'ref-footage-4',
    },
    {
      startSec: 12, endSec: 15,
      captionText: 'Follow for the full breakdown tomorrow',
      spokenText: 'follow for the full breakdown tomorrow morning',
      captionPosition: 'center', captionSizeClass: 'large',
      captionAnimation: 'pop', textZones: ['center'],
      sourceAssetId: 'ref-footage-5',
    },
  ],
  beatMap: {
    bpm: 120,
    beatTimesSec: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15],
    confidence: 0.9,
    method: 'local_dsp',
  },
  music: { assetId: 'ref-music-1', title: 'Reference Song', licence: 'licence unknown' },
};

const buyerDetail = 'I kept 40,000 rupees in savings and earned 1,200 rupees interest';

describe('batch21a reference structure extraction', () => {
  it('extracts rhythm, caption style, hook shape, beat map, zones', () => {
    const s = extractReferenceStructure(reference);
    assert.equal(s.ok, true);
    assert.equal(s.sceneCount, 5);
    assert.equal(s.totalDurationSec, 15);
    assert.equal(s.cutRhythm.medianShotSec, 3);
    assert.equal(s.cutRhythm.hookHoldSec, 3);
    assert.equal(s.cutRhythm.cutsPerMin, 16);
    assert.equal(s.captionStyle.dominantPosition, 'lower_third');
    assert.equal(s.hookShape.pattern, 'single_hold');
    assert.equal(s.bgm.bpm, 120);
    assert.equal(s.bgm.bpmSource, 'measured');
    assert.equal(s.bgm.cutOnBeatRatio, 1);
    assert.ok(s.textZones.some((z) => z.zone === 'lower_center'));
    assert.deepEqual(s.scenes.map((x) => x.role), ['hook', 'setup', 'proof', 'payoff', 'cta']);
  });

  it('structure carries word counts, not reference words, outside auditOnly', () => {
    const s = extractReferenceStructure(reference);
    const { auditOnly, ...structureOnly } = s;
    const serialised = JSON.stringify(structureOnly);
    assert.ok(!serialised.includes('quietly losing'));
    assert.ok(!serialised.includes('ref-footage-1'));
    assert.ok(auditOnly.captionTexts.length === 5);
  });

  it('missing beat map is disclosed, cut-on-beat unmeasured (null)', () => {
    const s = extractReferenceStructure({ ...reference, beatMap: null });
    assert.ok(s.missingSignals.includes('beat_map'));
    assert.ok(s.missingSignals.includes('bpm'));
    assert.equal(s.bgm.present, false);
    assert.equal(s.bgm.cutOnBeatRatio, null);
    assert.ok(s.scenes.every((x) => x.cutOnBeat === null || x.index === 0));
    assert.match(s.bgm.note, /unmeasured/);
  });

  it('derives BPM from beats and discloses it; implausible BPM discarded', () => {
    const derived = extractReferenceStructure({
      ...reference,
      beatMap: { bpm: null, beatTimesSec: [0, 0.5, 1, 1.5, 2] },
    });
    assert.equal(derived.bgm.bpm, 120);
    assert.equal(derived.bgm.bpmSource, 'derived_from_beats');
    const bad = extractReferenceStructure({
      ...reference,
      beatMap: { bpm: 900, beatTimesSec: [] },
    });
    assert.equal(bad.bgm.bpm, null);
    assert.ok(bad.disclosures.some((d) => /Implausible BPM/.test(d)));
  });

  it('sanitises hostile input: overlaps, junk scenes, credential URLs, control chars', () => {
    const s = extractReferenceStructure({
      sourceUrl: 'https://user:pass@evil.example/reel',
      durationSec: Number.NaN,
      scenes: [
        { startSec: 0, endSec: 4, captionText: 'hello\u0000world this is fine' },
        { startSec: 3, endSec: 6, captionText: 'overlap scene here now' },
        { startSec: 'x' as unknown as number, endSec: -5 },
        null as unknown as NonNullable<ReferenceAnalysisInput['scenes']>[number],
        { durationSec: 2, captionText: 'tail scene words here' },
      ],
      beatMap: { beatTimesSec: [-1, 0, 0.01, 999, Number.NaN] },
    });
    assert.equal(s.source.sourceUrl, null);
    assert.ok(s.disclosures.some((d) => /URL dropped/.test(d)));
    assert.ok(s.disclosures.some((d) => /overlapping/.test(d)));
    assert.ok(s.disclosures.some((d) => /invalid reference scene/.test(d)));
    assert.ok(!JSON.stringify(s).includes('\u0000'));
    // No scene overlaps the next.
    for (let i = 1; i < s.scenes.length; i++) {
      assert.ok(s.scenes[i].startSec >= s.scenes[i - 1].endSec);
    }
  });

  it('empty/garbage input fails closed with missing signals', () => {
    for (const input of [null, undefined, {}, { scenes: [] }]) {
      const s = extractReferenceStructure(input as ReferenceAnalysisInput);
      assert.equal(s.ok, false);
      assert.ok(s.missingSignals.includes('scenes'));
      assert.ok(s.errors.length > 0);
    }
  });

  it('hook shapes: question, number, rapid montage', () => {
    const q = extractReferenceStructure({
      scenes: [
        { startSec: 0, endSec: 2, captionText: 'Why is rent rising again?' },
        { startSec: 2, endSec: 5, captionText: 'Here is the answer now' },
      ],
    });
    assert.equal(q.hookShape.pattern, 'question_hook');
    const n = extractReferenceStructure({
      scenes: [
        { startSec: 0, endSec: 2, captionText: '3 mistakes costing you daily' },
        { startSec: 2, endSec: 5, captionText: 'Here is the answer now' },
      ],
    });
    assert.equal(n.hookShape.pattern, 'number_hook');
    const rapid = extractReferenceStructure({
      scenes: [0, 0.8, 1.6, 2.4].map((startSec) => ({
        startSec, endSec: startSec + 0.8, captionText: 'quick cut words',
      })),
    });
    assert.equal(rapid.hookShape.pattern, 'rapid_montage');
    assert.equal(rapid.hookShape.first3SecSceneCount, 4);
  });
});

describe('batch21a recreation planner', () => {
  const structure = extractReferenceStructure(reference);

  it('preserves durations exactly and never emits reference content', () => {
    const plan = planRecreation(structure, {
      topic: 'my idle savings',
      detail: buyerDetail,
      scriptLines: [
        'My money sat still for a whole year',
        'The bank paid almost nothing back',
        'This statement shows exactly what happened',
        'So I moved it and tracked every rupee',
        'Save this if your cash is idle too',
      ],
      footageSlots: [
        { id: 'buyer-cam-1', rung: 'creator', title: 'Me talking', filePath: '/buyer/cam1.mp4', licence: 'creator original', commercialAllowed: true },
      ],
    });
    assert.equal(plan.ok, true);
    assert.equal(plan.totalDurationSec, 15);
    assert.deepEqual(plan.scenes.map((s) => s.durationSec), [3, 3, 3, 3, 3]);
    const serialised = JSON.stringify(plan);
    assert.ok(!serialised.includes('quietly losing'));
    assert.ok(!serialised.includes('ref-footage'));
    assert.ok(!serialised.includes('Reference Song'));
    assert.equal(plan.approvalStatus, 'pending_creator_approval');
    assert.equal(plan.autoPublish, false);
    // Creator rung wins the hook; the rest are disclosed placeholders.
    assert.equal(plan.scenes[0].visual.rung, 'creator');
    assert.ok(plan.scenes.slice(1).every((s) => s.visual.isPlaceholder));
    assert.ok(plan.placeholders.length >= 4);
  });

  it('rung ladder creator > premise > proof > stock > text, slots consumed once', () => {
    const plan = planRecreation(structure, {
      topic: 't',
      footageSlots: [
        { id: 'stock-1', rung: 'stock', licence: 'Pixabay Content License', commercialAllowed: true, filePath: '/s.mp4' },
        { id: 'proof-1', rung: 'proof', licence: 'creator original', commercialAllowed: true, filePath: '/p.mp4' },
        { id: 'premise-1', rung: 'premise', licence: 'licence unknown', commercialAllowed: true, filePath: '/y.mp4' },
        { id: 'creator-1', rung: 'creator', licence: 'creator original', commercialAllowed: true, filePath: '/c.mp4' },
      ],
    });
    assert.deepEqual(
      plan.scenes.map((s) => s.visual.rung),
      ['creator', 'premise', 'proof', 'stock', 'text'],
    );
    // Unknown licence never commercial-allowed even when claimed.
    assert.equal(plan.scenes[1].visual.commercialAllowed, false);
    assert.ok(plan.scenes[1].disclosures.some((d) => /licence unknown/.test(d)));
  });

  it('placeholders are honest: no invented claims or figures', () => {
    const plan = planRecreation(structure, { topic: 'rent', detail: buyerDetail });
    assert.ok(plan.scenes.every((s) => s.captionIsPlaceholder));
    assert.ok(plan.scenes.every((s) => s.captionText.startsWith('[')));
    // No digits anywhere in placeholder captions except verbatim buyer figures.
    for (const s of plan.scenes) {
      for (const token of buyerFigureTokens(s.captionText)) {
        assert.ok(buyerDetail.includes(token), token);
      }
    }
    assert.ok(plan.placeholders.some((p) => /caption is a placeholder/.test(p)));
    assert.ok(plan.music.isPlaceholder);
    assert.match(plan.music.note, /never reused/);
    assert.match(plan.music.note, /120 BPM/);
  });

  it('beat snap shifts cuts ≤0.15s and preserves total; no beats = disclosed no-op', () => {
    const offBeat = extractReferenceStructure({
      ...reference,
      scenes: reference.scenes!.map((s, i) => ({
        ...s,
        startSec: i * 3.1,
        endSec: i * 3.1 + 3.1,
      })),
      durationSec: 15.5,
    });
    const snapped = planRecreation(offBeat, { topic: 't', alignToBeats: true });
    assert.equal(snapped.totalDurationSec, offBeat.totalDurationSec);
    assert.ok(snapped.scenes.every((s) => Math.abs(s.beatAlignment.snappedBySec) <= 0.15));
    const noBeats = extractReferenceStructure({ ...reference, beatMap: null });
    const plan = planRecreation(noBeats, { topic: 't', alignToBeats: true });
    assert.ok(plan.disclosures.some((d) => /no beat map/.test(d)));
    assert.equal(plan.totalDurationSec, 15);
  });

  it('unusable structure / missing topic fails closed', () => {
    const bad = extractReferenceStructure({ scenes: [] });
    const plan = planRecreation(bad, { topic: '' });
    assert.equal(plan.ok, false);
    assert.ok(plan.errors.length >= 2);
  });
});

describe('batch21a material-edit / originality audit', () => {
  const structure = extractReferenceStructure(reference);
  const cleanLines = [
    'My money sat still for a whole year',
    'The bank paid almost nothing back',
    'This statement shows exactly what happened',
    'So I moved it and tracked every rupee',
    'Save this if your cash is idle too',
  ];

  it('clean recreation: high structure similarity, low content similarity', () => {
    const plan = planRecreation(structure, {
      topic: 'my idle savings',
      detail: buyerDetail,
      scriptLines: cleanLines,
      footageSlots: cleanLines.map((_, i) => ({
        id: `buyer-${i}`, rung: 'creator' as const,
        licence: 'creator original', commercialAllowed: true,
        filePath: `/buyer/${i}.mp4`,
      })),
      music: { assetId: 'buyer-music', title: 'My Licensed Track', licence: 'Licensed', commercialAllowed: true, filePath: '/m.wav' },
    });
    const audit = auditRecreation(structure, plan, buyerDetail);
    assert.ok(audit.structureSimilarity >= 0.8, String(audit.structureSimilarity));
    assert.ok(audit.contentSimilarity < 0.15, String(audit.contentSimilarity));
    assert.equal(audit.verdict, 'pass');
    assert.equal(audit.blocked, false);
    assert.equal(audit.approvalRequired, true);
    assert.ok(audit.transformationCredit.length >= 3);
  });

  it('exact caption copy is rejected', () => {
    const plan = planRecreation(structure, {
      topic: 't',
      scriptLines: ['Your savings account is quietly losing money', ...cleanLines.slice(1)],
    });
    const audit = auditRecreation(structure, plan, buyerDetail);
    assert.equal(audit.verdict, 'reject');
    assert.ok(audit.flags.some((f) => f.code === 'exact_caption_copy' && f.severity === 'reject'));
  });

  it('shared six-word run (paraphrase shell) is rejected', () => {
    const plan = planRecreation(structure, {
      topic: 't',
      scriptLines: [
        'Honestly your savings account is quietly losing money monthly',
        ...cleanLines.slice(1),
      ],
    });
    const audit = auditRecreation(structure, plan, buyerDetail);
    assert.equal(audit.verdict, 'reject');
    assert.ok(audit.flags.some((f) => f.code === 'shared_word_shingle'));
  });

  it('same footage id and same music title are rejected', () => {
    const plan = planRecreation(structure, {
      topic: 't',
      scriptLines: cleanLines,
      footageSlots: [
        { id: 'ref-footage-1', rung: 'creator', licence: 'creator original', commercialAllowed: true, filePath: '/x.mp4' },
      ],
      music: { assetId: 'other', title: 'Reference Song', licence: 'Licensed', commercialAllowed: true, filePath: '/m.wav' },
    });
    const audit = auditRecreation(structure, plan, buyerDetail);
    assert.equal(audit.verdict, 'reject');
    assert.ok(audit.flags.some((f) => f.code === 'same_footage'));
    assert.ok(audit.flags.some((f) => f.code === 'same_music'));
  });

  it('invented figure in caption is rejected; buyer-verbatim figure passes', () => {
    const invented = planRecreation(structure, {
      topic: 't',
      detail: buyerDetail,
      scriptLines: ['I earned 99,999 rupees doing nothing', ...cleanLines.slice(1)],
    });
    const auditBad = auditRecreation(structure, invented, buyerDetail);
    assert.ok(auditBad.flags.some((f) => f.code === 'invented_figure' && f.severity === 'reject'));
    const verbatim = planRecreation(structure, {
      topic: 't',
      detail: buyerDetail,
      scriptLines: ['I kept 40,000 rupees sitting idle', ...cleanLines.slice(1)],
    });
    const auditGood = auditRecreation(structure, verbatim, buyerDetail);
    assert.ok(!auditGood.flags.some((f) => f.code === 'invented_figure'));
  });

  it('placeholder plan warns, never silently passes', () => {
    const plan = planRecreation(structure, { topic: 'rent' });
    const audit = auditRecreation(structure, plan, '');
    assert.equal(audit.verdict, 'warn');
    assert.ok(audit.flags.some((f) => f.code === 'placeholder_caption'));
    assert.ok(audit.flags.some((f) => f.code === 'placeholder_visual'));
  });
});

describe('batch21a timeline export', () => {
  const structure = extractReferenceStructure(reference);
  const plan = planRecreation(structure, {
    topic: 'Savings <idle> & "quoted"',
    detail: buyerDetail,
    scriptLines: [
      'A & B <test> "quotes" \'apostrophe\'',
      'Second line here for the setup',
      'Third line shows the statement',
      'Fourth line moves the money',
      'Fifth line asks to save',
    ],
    footageSlots: [
      { id: 'buyer-1', rung: 'creator', title: 'Me & my desk <raw>', filePath: '/buyer/my clip & raw.mp4', source: 'buyer upload', licence: 'creator original', commercialAllowed: true },
      { id: 'premise-1', rung: 'premise', title: 'Premise clip', filePath: '/buyer/premise.mp4', source: 'youtube', licence: 'licence unknown', commercialAllowed: true },
    ],
    music: { assetId: 'buyer-music', title: 'Licensed Track', filePath: '/buyer/track.wav', source: 'library', licence: 'Licensed', commercialAllowed: true, bpm: 118 },
  });
  const input = planToTimelineInput(plan, {
    beatTimesSec: structure.bgm.beatTimesSec,
    referenceNote: 'Structure from a reference reel; content is the buyer\u2019s.',
  });

  it('Premiere XML: escaping correct, no raw markup leaks', () => {
    const { xml } = buildPremiereXml(input);
    assert.ok(xml.includes('A &amp; B &lt;test&gt; &quot;quotes&quot; &apos;apostrophe&apos;'));
    assert.ok(!xml.includes('<test>'));
    assert.ok(xml.includes('Savings &lt;idle&gt; &amp; &quot;quoted&quot;'));
    assert.equal(xmlEscape('<a & "b">'), '&lt;a &amp; &quot;b&quot;&gt;');
    // Balanced-ish sanity: every opened clipitem/generatoritem closes.
    assert.equal((xml.match(/<clipitem /g) ?? []).length, (xml.match(/<\/clipitem>/g) ?? []).length);
    assert.equal((xml.match(/<generatoritem /g) ?? []).length, 5);
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(xml.includes('<xmeml version="4">'));
  });

  it('Premiere XML: duration preserved in frames, tracks + markers present', () => {
    const { xml, meta } = buildPremiereXml(input);
    assert.equal(meta.totalDurationSec, 15);
    assert.equal(meta.totalFrames, 450);
    assert.ok(xml.includes('<duration>450</duration>'));
    // V1 clips partition 0..450 exactly.
    const starts = [...xml.matchAll(/<clipitem id="v1-clip-\d+">[\s\S]*?<start>(\d+)<\/start>\s*<end>(\d+)<\/end>/g)]
      .map((m) => [Number(m[1]), Number(m[2])]);
    assert.deepEqual(starts, [[0, 90], [90, 180], [180, 270], [270, 360], [360, 450]]);
    assert.ok((xml.match(/<marker>/g) ?? []).length >= 5 + 31);
    assert.ok(xml.includes('Beat 1'));
    // Editable caption text present on V2.
    assert.ok(xml.includes('<effectid>Text</effectid>'));
  });

  it('licence ledger recorded per clip; unknown forced non-commercial', () => {
    const { xml, meta } = buildPremiereXml(input);
    const premise = meta.licenceLedger.find((e) => e.assetId === 'premise-1');
    assert.ok(premise);
    assert.equal(premise.licence, 'licence unknown');
    assert.equal(premise.commercialAllowed, false);
    assert.ok(xml.includes('licence=licence unknown'));
    assert.ok(xml.includes('commercialAllowed=false'));
    assert.equal(meta.approvalRequired, true);
    assert.equal(meta.autoPublish, false);
    assert.ok(meta.placeholders.length >= 3);
    assert.ok(xml.includes('PLACEHOLDER scene 3'));
  });

  it('export is deterministic (byte-identical) and pathurl-encoded', () => {
    const a = buildPremiereXml(input);
    const b = buildPremiereXml(input);
    assert.equal(a.xml, b.xml);
    assert.ok(a.xml.includes('my%20clip%20%26%20raw.mp4'));
    const specA = buildAfterEffectsSpec(input);
    const specB = buildAfterEffectsSpec(input);
    assert.deepEqual(specA, specB);
    assert.equal(buildAfterEffectsImportScript(specA), buildAfterEffectsImportScript(specB));
  });

  it('AE spec: comp, layers, keyframes, markers, licence metadata', () => {
    const spec = buildAfterEffectsSpec(input);
    assert.equal(spec.format, 'proofcut-ae-project');
    assert.equal(spec.comp.width, 1080);
    assert.equal(spec.comp.height, 1920);
    assert.equal(spec.comp.durationSec, 15);
    const textLayers = spec.comp.layers.filter((l) => l.type === 'text');
    assert.equal(textLayers.length, 5);
    assert.ok(textLayers.every((l) => l.keyframes.length > 0));
    assert.equal(textLayers[0].text?.value, 'A & B <test> "quotes" \'apostrophe\'');
    const placeholderLayers = spec.comp.layers.filter((l) => l.type === 'placeholder_solid');
    assert.equal(placeholderLayers.length, 3);
    assert.ok(spec.comp.markers.some((m) => m.name.startsWith('Beat')));
    assert.ok(spec.metadata.licenceLedger.length >= 6);
    const jsx = buildAfterEffectsImportScript(spec);
    assert.ok(jsx.includes('addComp'));
    assert.ok(jsx.includes('addText'));
    assert.ok(jsx.includes('PLACEHOLDER'));
    // Embedded JSON round-trips through the script literal.
    const embedded = jsx.match(/var spec = (\{.*\});/)?.[1];
    assert.ok(embedded);
    assert.equal(JSON.parse(embedded).comp.name, spec.comp.name);
  });

  it('odd durations partition frames without drift; empty input rejected (batch54)', () => {
    const odd = buildPremiereXml({
      title: 'odd',
      fps: 30,
      scenes: [0.37, 1.13, 2.71, 0.99].map((durationSec) => ({
        durationSec,
        captionText: 'line',
        visual: { rung: 'text' as const, isPlaceholder: true, licence: 'text card' },
      })),
    });
    assert.equal(odd.meta.totalDurationSec, 5.2);
    assert.equal(odd.meta.totalFrames, 156);
    // Batch 54 owner fix (pinned flip): empty export is rejected,
    // not disclosed-and-shipped as a 0-duration sequence.
    assert.throws(
      () => buildPremiereXml({ title: 'empty', scenes: [] }),
      /rejected.*no usable scenes/,
    );
    const badFps = buildPremiereXml({ title: 'x', fps: 17, scenes: [{ durationSec: 1 }] });
    assert.equal(badFps.meta.fps, 30);
    assert.ok(badFps.meta.disclosures.some((d) => /Unsupported fps/.test(d)));
  });
});
