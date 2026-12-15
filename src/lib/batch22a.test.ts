import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addEntries,
  assessAnalysisAvailability,
  buildClipEntries,
  buildReferenceEntry,
  buildTemplateEntry,
  buildTimelineDownloads,
  chooseHookVariant,
  countModeDraftsWaiting,
  decideEntry,
  deserializeModeQueue,
  markQueued,
  parseAnalysedMetadataJson,
  parseReferenceIntake,
  parseTranscriptText,
  saveRunAsTemplate,
  serializeModeQueue,
  toGenerationRequest,
  type ModeApprovalEntry,
} from './modesPipeline';
import { TemplateLibrary, type TemplateSourceRun } from './reelTemplate';
import type { ReferenceAnalysisInput } from './referenceReel';
import type { ReelScene } from '../types/studio';
import type { VisualCandidate } from './stockSemanticMatch';

// Batch 22A — B21 modes wired into pipeline + UI + approval queue.
// Dry fixtures only: no provider calls, no quota spent, nothing
// published. Approval gate, licence honesty, honest unavailable.

const NOW = '2026-12-14T10:00:00.000Z';
const DETAIL = 'I kept 40,000 rupees in savings and earned 1,200 rupees interest';

const reference: ReferenceAnalysisInput = {
  sourceUrl: 'https://www.instagram.com/reel/EXAMPLE/',
  creatorHandle: '@someone',
  durationSec: 15,
  scenes: [
    { startSec: 0, endSec: 3, captionText: 'Your savings account is quietly losing money', spokenText: 'your savings account is quietly losing money every single month', captionPosition: 'lower_third', captionSizeClass: 'large', captionAnimation: 'word_stagger', textZones: ['lower_center'], sourceAssetId: 'ref-footage-1' },
    { startSec: 3, endSec: 6, captionText: 'Inflation eats what interest cannot replace', spokenText: 'inflation eats what interest cannot replace over time', captionPosition: 'lower_third', captionSizeClass: 'medium', captionAnimation: 'pop', textZones: ['lower_center'], sourceAssetId: 'ref-footage-2' },
    { startSec: 6, endSec: 9, captionText: 'Here is the receipt from last year', spokenText: 'here is the receipt from last year to prove it', captionPosition: 'bottom', captionSizeClass: 'medium', captionAnimation: 'static', textZones: ['bottom_center'], sourceAssetId: 'ref-footage-3' },
    { startSec: 9, endSec: 12, captionText: 'Move the idle cash somewhere it works', spokenText: 'move the idle cash somewhere it actually works harder', captionPosition: 'lower_third', captionSizeClass: 'medium', captionAnimation: 'karaoke', textZones: ['lower_center'], sourceAssetId: 'ref-footage-4' },
    { startSec: 12, endSec: 15, captionText: 'Follow for the full breakdown tomorrow', spokenText: 'follow for the full breakdown tomorrow morning', captionPosition: 'center', captionSizeClass: 'large', captionAnimation: 'pop', textZones: ['center'], sourceAssetId: 'ref-footage-5' },
  ],
  beatMap: {
    bpm: 120,
    beatTimesSec: Array.from({ length: 31 }, (_, i) => i * 0.5),
    confidence: 0.9,
    method: 'local_dsp',
  },
  music: { assetId: 'ref-music-1', title: 'Reference Song', licence: 'licence unknown' },
};

const goodIntake = () =>
  parseReferenceIntake({ url: 'https://www.instagram.com/reel/EXAMPLE/', rightsAck: true });

const buyerLines = [
  'My savings sat idle while prices climbed',
  'The bank paid me almost nothing back',
  'Here is my own statement as proof',
  'I moved the spare cash into a liquid fund',
  'Check your idle balance this week',
];

function referenceEntry(over: Partial<Parameters<typeof buildReferenceEntry>[0]> = {}): ModeApprovalEntry {
  return buildReferenceEntry({
    intake: goodIntake(),
    analysis: reference,
    buyer: {
      topic: 'idle savings vs inflation',
      detail: DETAIL,
      scriptLines: buyerLines,
      captionLines: buyerLines,
      footageSlots: buyerLines.map((_, i) => ({
        id: `mine-${i + 1}`,
        rung: 'creator' as const,
        title: `my take ${i + 1}`,
        licence: 'own footage',
        commercialAllowed: true,
        durationSec: 3,
      })),
      music: { assetId: 'my-track', title: 'My Licensed Track', licence: 'licensed library', commercialAllowed: true, bpm: 120 },
      alignToBeats: true,
    },
    now: NOW,
    ...over,
  });
}

const scene = (over: Partial<ReelScene>): ReelScene => ({
  sceneNumber: 1, durationSec: 3, visualSourceType: 'creator_original',
  visualDescription: 'desk', onScreenCaption: 'caption here',
  voiceoverLine: 'spoken line here', soundCue: '', safeZoneNote: 'centre safe',
  ...over,
});

const sourceRun = (): TemplateSourceRun => ({
  id: 'run-1',
  title: 'Savings reel',
  hook: 'Your 40,000 rupees is asleep',
  buyerDetail: 'savings 40,000 rupees, rent 12,000 rupees',
  karaokeStyle: 'bold_pop',
  musicTrack: { bpm: 120, beatTimestampsSec: [0.5, 1, 1.5], licence: 'Pixabay licence' },
  scenes: [
    scene({ sceneNumber: 1, durationSec: 2.5, onScreenCaption: '40,000 rupees asleep', fallbackRung: 'creator' }),
    scene({ sceneNumber: 2, durationSec: 3, onScreenCaption: 'the receipt', fallbackRung: 'proof_card', visualSourceType: 'proof_card' }),
    scene({ sceneNumber: 3, durationSec: 3, onScreenCaption: 'rent eats 12,000 rupees', fallbackRung: 'candidate', visualSourceType: 'licensed_stock' }),
    scene({ sceneNumber: 4, durationSec: 2.5, onScreenCaption: 'move it today', fallbackRung: 'text_card', visualSourceType: 'text_card' }),
  ],
});

function savedTemplate() {
  const library = new TemplateLibrary();
  const res = saveRunAsTemplate(library, sourceRun(), {
    name: 'Savings proof', niche: 'finance', format: 'proof_reel', now: NOW,
  });
  assert.ok(res.ok, res.errors.join('; '));
  return { library, template: res.template! };
}

const TRANSCRIPT = [
  'We talked about the general background of the topic for a while.',
  'There are many ordinary details that people usually mention here.',
  'I lost 50000 rupees in 30 days because I trusted the wrong client.',
  'The first week felt fine and nothing looked obviously broken at all.',
  'Then the payments stopped and the messages went completely silent.',
  'That is why I now take half the money before starting any work.',
  'Most people skip this step because it feels awkward to ask.',
  'But the awkward conversation is cheaper than chasing invoices later.',
  'So the rule is simple and it has worked every single time since.',
  'We also discussed some unrelated scheduling details after that point.',
].map((text, i) => ({ startSec: i * 6, endSec: i * 6 + 6, text, speaker: 'host' }));

describe('batch22a reference intake', () => {
  it('accepts platform URLs and file metadata, with a cache key', () => {
    const url = goodIntake();
    assert.equal(url.ok, true);
    assert.equal(url.platform, 'instagram');
    assert.ok(url.cacheKey?.startsWith('ref-'));
    const file = parseReferenceIntake({
      file: { name: 'ref.mp4', sizeBytes: 12_000_000, mimeType: 'video/mp4', durationSec: 15 },
      rightsAck: true,
    });
    assert.equal(file.ok, true);
    assert.equal(file.platform, 'file');
    assert.notEqual(file.cacheKey, url.cacheKey);
  });

  it('refuses credential URLs, non-http links, junk files and missing rights ack', () => {
    assert.equal(parseReferenceIntake({ url: 'https://user:pass@instagram.com/reel/x', rightsAck: true }).ok, false);
    assert.equal(parseReferenceIntake({ url: 'ftp://example.com/x.mp4', rightsAck: true }).ok, false);
    assert.equal(parseReferenceIntake({ url: 'not a url', rightsAck: true }).ok, false);
    assert.equal(parseReferenceIntake({ file: { name: 'notes.txt', sizeBytes: 10, mimeType: 'text/plain' }, rightsAck: true }).ok, false);
    assert.equal(parseReferenceIntake({ file: { name: 'big.mp4', sizeBytes: 900 * 1024 * 1024, mimeType: 'video/mp4' }, rightsAck: true }).ok, false);
    const noAck = parseReferenceIntake({ url: 'https://www.youtube.com/shorts/abc', rightsAck: false });
    assert.equal(noAck.ok, false);
    assert.match(noAck.errors.join(' '), /structure-only acknowledgement/);
    assert.equal(parseReferenceIntake({ rightsAck: true }).ok, false);
  });
});

describe('batch22a analysis availability (quota honesty)', () => {
  const base = {
    intakeOk: true,
    hasAnalysedMetadata: false,
    cacheHit: false,
    analysisLaneConnected: true,
    providerConfigured: true as boolean | null,
    quota: { visionRemaining: 2, sttRemaining: 2, filesApiRemaining: 30 },
  };

  it('metadata supplied or cache hit plans dry at 0 quota', () => {
    const meta = assessAnalysisAvailability({ ...base, hasAnalysedMetadata: true, analysisLaneConnected: false, providerConfigured: null, quota: null });
    assert.equal(meta.state, 'metadata_supplied');
    assert.equal(meta.canPlanNow, true);
    assert.equal(meta.quotaPlan.visionCalls, 0);
    const cache = assessAnalysisAvailability({ ...base, cacheHit: true });
    assert.equal(cache.state, 'cache_hit');
    assert.equal(cache.quotaPlan.filesApiOps, 0);
  });

  it('unknown provider / unknown quota / disconnected lane is unavailable, never assumed', () => {
    for (const over of [
      { analysisLaneConnected: false },
      { providerConfigured: false },
      { providerConfigured: null },
      { quota: null },
    ]) {
      const a = assessAnalysisAvailability({ ...base, ...over });
      assert.equal(a.state, 'unavailable', JSON.stringify(over));
      assert.equal(a.canPlanNow, false);
      assert.ok(a.reasons.length > 0);
    }
  });

  it('spent vision or Files quota blocks; spent STT only degrades with disclosure', () => {
    const vision = assessAnalysisAvailability({ ...base, quota: { visionRemaining: 0, sttRemaining: 2, filesApiRemaining: 30 } });
    assert.equal(vision.state, 'unavailable');
    assert.match(vision.reasons.join(' '), /Vision-lane quota is spent/);
    const files = assessAnalysisAvailability({ ...base, quota: { visionRemaining: 2, sttRemaining: 2, filesApiRemaining: 2 } });
    assert.equal(files.state, 'unavailable');
    const stt = assessAnalysisAvailability({ ...base, quota: { visionRemaining: 2, sttRemaining: 0, filesApiRemaining: 30 } });
    assert.equal(stt.state, 'ready_to_analyse');
    assert.match(stt.reasons.join(' '), /copy detection would be weaker/);
    assert.equal(stt.quotaPlan.visionCalls, 1);
    assert.match(stt.quotaPlan.note, /reserve/i);
  });

  it('parses pasted metadata JSON with plain errors', () => {
    assert.equal(parseAnalysedMetadataJson('{nope').ok, false);
    assert.equal(parseAnalysedMetadataJson('{"scenes":[]}').ok, false);
    assert.equal(parseAnalysedMetadataJson(JSON.stringify(reference)).ok, true);
  });
});

describe('batch22a reference entry -> approval queue', () => {
  it('builds a pending entry: structure summary, audit, beat-sync, hook A/B, no reference content', () => {
    const entry = referenceEntry();
    assert.equal(entry.status, 'pending_creator_approval');
    assert.equal(entry.autoPublish, false);
    assert.deepEqual(entry.blockers, []);
    assert.equal(entry.reference!.structure.sceneCount, 5);
    assert.equal(entry.reference!.audit.blocked, false);
    assert.ok(entry.reference!.beatSync.shots.length > 0);
    assert.equal(entry.hookVariants.length, 3);
    assert.ok(entry.chosenHookId);
    const serialised = JSON.stringify(entry);
    assert.ok(!serialised.includes('quietly losing'), 'reference caption leaked onto entry');
    assert.ok(!serialised.includes('ref-footage-1'), 'reference footage id leaked');
    assert.ok(!serialised.includes('Reference Song'), 'reference music leaked');
    assert.ok(!serialised.includes('auditOnly'));
  });

  it('copying the reference captions blocks the entry and locks approval + export', () => {
    const copied = reference.scenes!.map((s) => s.captionText!);
    const entry = referenceEntry({
      buyer: { topic: 'idle savings', detail: DETAIL, scriptLines: copied, captionLines: copied },
    });
    assert.equal(entry.status, 'blocked');
    assert.ok(entry.blockers.some((b) => /Copy audit rejected/.test(b)));
    const decided = decideEntry([entry], entry.id, 'approve');
    assert.equal(decided.ok, false);
    assert.equal(buildTimelineDownloads(entry).ok, false);
  });

  it('missing buyer material stays placeholder warnings, not invented fill', () => {
    const entry = referenceEntry({ buyer: { topic: 'idle savings' } });
    assert.ok(entry.warnings.some((w) => /Placeholder owed/.test(w)));
    assert.ok(entry.warnings.some((w) => /No buyer detail/.test(w)));
  });

  it('stock match runs only where a visual is owed and never dresses below-floor stock', () => {
    const beach: VisualCandidate = {
      id: 'beach-1', title: 'beach sunset waves', rung: 'stock',
      tags: ['beach', 'sunset', 'waves'], licence: 'Pixabay licence', source: 'pixabay',
    };
    const entry = referenceEntry({
      buyer: { topic: 'idle savings', detail: DETAIL, scriptLines: buyerLines, captionLines: buyerLines },
      stockCandidatesPerScene: buyerLines.map(() => [beach]),
    });
    assert.ok(entry.reference!.stockMatches.length > 0);
    for (const m of entry.reference!.stockMatches) {
      assert.equal(m.result.pick, null, 'below-floor beach stock must not be picked');
      assert.equal(m.result.rung, 'text');
    }
    assert.ok(entry.warnings.some((w) => /no supplied visual cleared/.test(w)));
  });

  it('timeline downloads carry editable captions + licence ledger for a clean entry', () => {
    const downloads = buildTimelineDownloads(referenceEntry());
    assert.equal(downloads.ok, true);
    assert.match(downloads.premiereXml!, /xmeml/);
    assert.ok(downloads.premiereXml!.includes('My savings sat idle'));
    assert.match(downloads.afterEffectsJson!, /proofcut-ae-project/);
    assert.ok(downloads.afterEffectsJsx!.length > 100);
    assert.ok(downloads.disclosures.some((d) => /Not yet verified/.test(d)));
  });
});

describe('batch22a template library apply flow', () => {
  it('saves structure-only, dedupes by structure hash', () => {
    const { library, template } = savedTemplate();
    assert.ok(!JSON.stringify(template).includes('40,000 rupees asleep'));
    const again = saveRunAsTemplate(library, sourceRun(), {
      name: 'Copy', niche: 'finance', format: 'proof_reel', now: NOW,
    });
    assert.equal(again.ok, false);
    assert.equal(again.dedupedInto, template.id);
  });

  it('a fully filled apply is approvable; unfilled slots block approval', () => {
    const { template } = savedTemplate();
    const texts = Object.fromEntries(template.textSlots.map((s) => [s.id, 'short new line']));
    const footage = [
      { id: 'a', durationSec: 3, width: 1080, height: 1920, licence: 'own footage', commercialAllowed: true },
      { id: 'b', durationSec: 3, width: 1080, height: 1920, licence: 'own footage', commercialAllowed: true },
    ];
    const ready = buildTemplateEntry({
      template,
      apply: {
        topic: 'rent vs savings',
        buyerDetail: 'savings 55,000 rupees, rent 15,000 rupees',
        texts,
        footage,
        bgm: { bpm: 118, licence: 'licensed library', commercialAllowed: true },
      },
      now: NOW,
    });
    assert.equal(ready.template!.apply.ready, true, ready.blockers.join('; '));
    assert.equal(ready.status, 'pending_creator_approval');
    assert.equal(ready.hookVariants.length, 3);

    const unfilled = buildTemplateEntry({
      template,
      apply: { topic: 'rent vs savings' },
      now: NOW,
    });
    assert.equal(unfilled.status, 'blocked');
    assert.ok(unfilled.blockers.some((b) => /not ready/.test(b)));
    assert.equal(decideEntry([unfilled], unfilled.id, 'approve').ok, false);
    // Beatless apply discloses NOT beat-synced via null ratio.
    assert.equal(unfilled.template!.beatSync.cutOnBeatRatio, null);
  });
});

describe('batch22a clip finder candidates', () => {
  it('requires rights ack; candidates carry posting package + hook A/B', () => {
    const refused = buildClipEntries({
      segments: TRANSCRIPT, sourceLabel: 'podcast', rightsAck: false,
      niche: 'finance', nicheHashtags: ['saving'], now: NOW,
    });
    assert.equal(refused.ok, false);
    assert.equal(refused.entries.length, 0);

    const result = buildClipEntries({
      segments: TRANSCRIPT, sourceLabel: 'podcast ep 1', rightsAck: true,
      niche: 'finance', nicheHashtags: ['saving', 'viral'], now: NOW,
    });
    assert.equal(result.ok, true);
    assert.ok(result.entries.length > 0);
    for (const entry of result.entries) {
      assert.equal(entry.status, 'pending_creator_approval');
      assert.equal(entry.autoPublish, false);
      assert.equal(entry.hookVariants.length, 3);
      assert.ok(entry.clip!.postingPackage.hashtags.every((h) => !h.includes('viral')));
      assert.ok(entry.warnings.some((w) => /licence unknown/.test(w)));
    }
  });

  it('parses timestamped and plain transcripts honestly', () => {
    const ranged = parseTranscriptText('0:00-0:06 First line here.\n0:06-0:12 Second line follows.');
    assert.equal(ranged.ok, true);
    assert.equal(ranged.segments[1].startSec, 6);
    const starts = parseTranscriptText('[0s] First line here.\n[6s] Second line follows.', { totalDurationSec: 12 });
    assert.equal(starts.ok, true);
    assert.equal(starts.segments[0].endSec, 6);
    const plainNoDuration = parseTranscriptText('First line here. Second line follows.');
    assert.equal(plainNoDuration.ok, false);
    const plain = parseTranscriptText('First line here. Second line follows.', { totalDurationSec: 60 });
    assert.equal(plain.ok, true);
    assert.match(plain.notes.join(' '), /estimated/);
    assert.equal(parseTranscriptText('[0s] Timed line.\nPlain line.').ok, false);
  });
});

describe('batch22a approval queue operations', () => {
  it('add dedupes; hook choice locks after approval; approve -> queue -> generation text', () => {
    const entry = referenceEntry();
    const added = addEntries([], [entry]);
    assert.equal(added.ok, true);
    assert.equal(addEntries(added.queue, [entry]).ok, false);
    assert.equal(countModeDraftsWaiting(added.queue), 1);

    const other = entry.hookVariants.find((v) => v.id !== entry.chosenHookId)!;
    const chosen = chooseHookVariant(added.queue, entry.id, other.id);
    assert.equal(chosen.ok, true);
    assert.equal(chosen.queue[0].chosenHookId, other.id);
    assert.equal(chooseHookVariant(added.queue, entry.id, 'nope').ok, false);

    // Generation is refused before approval.
    assert.equal(toGenerationRequest(chosen.queue[0]).ok, false);

    const approved = decideEntry(chosen.queue, entry.id, 'approve');
    assert.equal(approved.ok, true);
    assert.equal(approved.queue[0].status, 'approved_for_generation');
    assert.equal(chooseHookVariant(approved.queue, entry.id, entry.chosenHookId!).ok, false);
    assert.equal(decideEntry(approved.queue, entry.id, 'approve').ok, false);

    const request = toGenerationRequest(approved.queue[0]);
    assert.equal(request.ok, true);
    assert.ok(request.sourceText!.includes(other.text), 'chosen hook must travel to generation');
    assert.ok(request.sourceText!.includes('40,000 rupees'), 'buyer figure verbatim');
    assert.ok(request.sourceText!.length <= 1200);
    assert.match(request.disclosures.join(' '), /batch queue/);

    const queued = markQueued(approved.queue, entry.id, 'bjob-1');
    assert.equal(queued.ok, true);
    assert.equal(queued.queue[0].status, 'queued_for_generation');
    assert.equal(markQueued(queued.queue, entry.id, 'bjob-2').ok, false);
  });

  it('reject and request-changes transitions; decided entries cannot flip', () => {
    const entry = referenceEntry();
    const changes = decideEntry([entry], entry.id, 'request_changes', 'tighter hook');
    assert.equal(changes.queue[0].status, 'changes_requested');
    const approved = decideEntry(changes.queue, entry.id, 'approve');
    assert.equal(approved.ok, true);
    assert.equal(decideEntry(approved.queue, entry.id, 'reject').ok, false);
    const rejected = decideEntry([referenceEntry()], entry.id, 'reject');
    assert.equal(rejected.queue[0].status, 'rejected_by_creator');
    assert.equal(decideEntry(rejected.queue, entry.id, 'approve').ok, false);
  });

  it('persistence round-trips; tampered approval with blockers is demoted', () => {
    const entry = referenceEntry();
    const { queue, report } = deserializeModeQueue(serializeModeQueue([entry]));
    assert.equal(queue.length, 1);
    assert.deepEqual(report, []);
    assert.equal(queue[0].autoPublish, false);

    const tampered = JSON.parse(serializeModeQueue([entry]));
    tampered.entries[0].status = 'approved_for_generation';
    tampered.entries[0].blockers = ['Copy audit rejected: exact caption copy'];
    tampered.entries[0].autoPublish = true;
    tampered.entries[0].chosenHookId = 'hook-variant-nope';
    const loaded = deserializeModeQueue(JSON.stringify(tampered));
    assert.equal(loaded.queue[0].status, 'blocked');
    assert.equal(loaded.queue[0].autoPublish, false);
    assert.ok(loaded.queue[0].hookVariants.some((v) => v.id === loaded.queue[0].chosenHookId));
    assert.ok(loaded.report.length >= 2);

    assert.equal(deserializeModeQueue('{broken').queue.length, 0);
    assert.equal(deserializeModeQueue(null).queue.length, 0);
    assert.equal(deserializeModeQueue('{"entries":[{"id":1}]}').queue.length, 0);
  });
});

describe('batch22a UI wiring (source-level)', () => {
  const root = join(import.meta.dirname, '..', '..');
  const panel = readFileSync(join(root, 'src/components/ModesPanel.tsx'), 'utf8');
  const queueView = readFileSync(join(root, 'src/components/ProductionQueueView.tsx'), 'utf8');
  const nav = readFileSync(join(root, 'src/lib/uxNav.ts'), 'utf8');

  it('panel is mounted as a production sub-tab', () => {
    assert.match(nav, /'modes'/);
    assert.match(nav, /Reference, templates & clips/);
    assert.match(queueView, /ModesPanel/);
    assert.match(queueView, /subTab === 'modes'/);
  });

  it('panel surfaces intake, template apply, clip finder and hook A/B approval', () => {
    for (const label of [
      'Recreate a reference reel',
      'Analysed metadata JSON',
      'Save as template',
      'Apply template for approval',
      'Find clip candidates for approval',
      'Approval queue',
      'Hook A/B',
      'Approve for generation',
      'Queue for generation',
      'Premiere XML',
    ]) {
      assert.ok(panel.includes(label), `missing surface: ${label}`);
    }
    // Generation goes through the existing quota-counted batch queue.
    assert.match(panel, /batch-queue/);
    // Honest unavailable: analysis lane not connected in this build.
    assert.match(panel, /analysisLaneConnected: false/);
  });

  it('plain design system: no gradients, neon or pill badges in the new panel', () => {
    assert.doesNotMatch(panel, /bg-gradient|linear-gradient|radial-gradient/i);
    assert.doesNotMatch(panel, /rounded-full/);
    assert.doesNotMatch(panel, /shadow-(lg|xl|2xl)/);
  });
});
