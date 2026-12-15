/**
 * B13 live-fix batch — B13 live re-proof defects (15 Dec 2026, live 6.0 vs 6.2).
 * 1. Creator-placeholder text on text-card scenes rendered over the
 *    rapid-list labels (scene-3 frame). Placeholder scenes now
 *    sequence like proof/hook card scenes.
 * 2. Captions carrying their own list index ("3. Rent hikes...")
 *    blocked agency figure provenance as untraced figures.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAssSubtitleForRun, planRapidCardScenes } from './assBuilder';
import { RAPID_LIST_DEFAULT_CONFIG, buildRapidListRecord, rapidListLayout } from './rapidListFormat';
import { auditScriptGate } from './scriptAuditGate';

const LABELS = ['Stop wasting idle cash', 'Interest rates steal wealth',
  'Rent hikes ignore raise', 'Inflation shrinks budget', 'Follow, stop cash melt'];
const PLACEHOLDER = 'NEEDS YOUR CLIP — scene 3: screen-record your 40,000 rupees ' +
  'and two years and 1,600 rupees (about 5s, portrait). ' +
  'Line: "Rent hikes eat every yearly raise." No footage was invented for this scene.';

function rapidRun() {
  const points = LABELS.map((label, i) => ({
    index: i + 1, kind: i === 4 ? ('cta' as const) : ('point' as const),
    spokenLine: `spoken point ${i + 1} here`, label, visualQuery: `reaction ${i + 1}`,
  }));
  const record = buildRapidListRecord({
    config: { ...RAPID_LIST_DEFAULT_CONFIG, pointCount: 5 },
    titleHook: '5 reasons 40,000 rupees idle', handle: '@creator', points, cardLaneNote: 'test',
  });
  const scenes = points.map((pt, i) => ({
    sceneNumber: i + 1, durationSec: 2, onScreenCaption: pt.label,
    voiceoverLine: pt.spokenLine,
    ...(i === 2 ? {
      visualSourceType: 'text_card', fallbackRung: 'text_card',
      creatorPlaceholder: { onFrameText: PLACEHOLDER },
    } : {}),
  }));
  return { record, scenes, run: { title: 'B13', rapidList: record, scenes } as never };
}

describe('B13-live placeholder sequencing (B13 live frame defect)', () => {
  it('placeholder scene gets a sequencing plan overlapping the list', () => {
    const { record, scenes } = rapidRun();
    const plans = planRapidCardScenes({
      scenes: scenes as never[], layout: record.layout, frameW: 1080, frameH: 1920,
    });
    assert.equal(plans.length, 1);
    assert.equal(plans[0].kind, 'creator_placeholder');
    assert.equal(plans[0].sceneIndex, 2);
    assert.ok(plans[0].overlaps.length >= 1, JSON.stringify(plans[0].overlaps));
    assert.ok(plans[0].disclosures.every((d) => /sequenced/.test(d)));
  });

  it('ASS: no rapid label renders over the placeholder block in its window', () => {
    const { run, record, scenes } = rapidRun();
    const plans = planRapidCardScenes({
      scenes: scenes as never[], layout: record.layout, frameW: 1080, frameH: 1920,
    });
    const paper = plans[0].paper;
    const ass = buildAssSubtitleForRun({ run });
    // Placeholder scene window: 4s..6s (2s scenes).
    for (const line of ass.split('\n').filter((l) => l.includes(',RLLabel,'))) {
      const m = line.match(/^Dialogue: \d+,(\d+):(\d\d):(\d\d)\.(\d\d),(\d+):(\d\d):(\d\d)\.(\d\d),.*\\pos\((\d+),(\d+)\)/);
      assert.ok(m, line);
      const t = (h: string, mi: string, s: string, cs: string) =>
        Number(h) * 3600 + Number(mi) * 60 + Number(s) + Number(cs) / 100;
      const start = t(m[1], m[2], m[3], m[4]); const end = t(m[5], m[6], m[7], m[8]);
      const y = Number(m[10]);
      if (start < 6 && end > 4) {
        assert.ok(y + 40 <= paper.y || y >= paper.y + paper.h,
          `label y=${y} over placeholder ${paper.y}..${paper.y + paper.h}: ${line}`);
      }
    }
  });

  it('sensitive placeholder text gets no invented box', () => {
    const { record, scenes } = rapidRun();
    (scenes[2] as { creatorPlaceholder: { onFrameText: string } })
      .creatorPlaceholder.onFrameText = 'call 9876543210 guaranteed rights cleared';
    const plans = planRapidCardScenes({
      scenes: scenes as never[], layout: record.layout, frameW: 1080, frameH: 1920,
    });
    assert.equal(plans.length, 0);
  });
});

describe('B13-live caption list-index figure provenance (B13 live)', () => {
  const gate = (captions: string[]) => auditScriptGate({
    hook: '5 reasons 40,000 rupees idle', pointCount: 5,
    buyerDetail: 'I kept 40,000 rupees idle for two years, earned 1,600 rupees interest.',
    scenes: captions.map((onScreenCaption, i) => ({
      sceneNumber: i + 1, onScreenCaption,
      voiceoverLine: ['Stop letting forty thousand rupees rot', 'Bank interest is silent robbery',
        'Rent hikes eat yearly raise', 'Inflation shrinks purchasing power',
        'Follow stop cash melt'][i],
    })),
  } as never, 'agency');

  it('own-index captions do not block as untraced figures', () => {
    const r = gate(['Stop wasting idle cash', 'Interest rates steal wealth',
      '3. Rent hikes ignore raise', '4. Inflation shrinks budget', '5. Follow stop cash melt']);
    assert.ok(!r.record.gate.blockedReasons.some((b) => /Figure provenance/.test(b)),
      JSON.stringify(r.record.gate.blockedReasons));
  });

  it('non-index leading figure still blocks untraced', () => {
    const r = gate(['Stop wasting idle cash', 'Interest rates steal wealth',
      '9. Rent hikes ignore raise', 'Inflation shrinks budget', 'Follow stop cash melt']);
    assert.ok(r.record.gate.blockedReasons.some((b) => /Figure provenance/.test(b) && /"9"/.test(b)),
      JSON.stringify(r.record.gate.blockedReasons));
  });
});
