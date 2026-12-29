import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  auditScriptGate,
  draftFromScenes,
  refreshScriptAudit,
  repairScenesScriptDry,
  sanitizeScriptAuditRecord,
  scriptGateBlockReason,
  scriptGateForRun,
  SCRIPT_AUDIT_VERSION,
  type ScriptGateScene,
} from './scriptAuditGate';
import { canApproveReel, deriveApprovalStatus } from './critiqueRules';
import {
  buildClipEntries,
  buildReferenceEntry,
  deserializeModeQueue,
  parseReferenceIntake,
  serializeModeQueue,
} from './modesPipeline';
import type { ReelScene } from '../types/studio';

// Batch 23A — scriptCraft + scriptToVideo wired into generation +
// approval. Dry fixtures only: no provider calls, no quota, nothing
// published. Agency blocks / personal warns; rubric labelled dry;
// gate recomputed from scenes, never the persisted summary.

const DETAIL =
  'I kept 40,000 rupees idle in my savings account for eight months while my rent rose.';
const HOOK = '40,000 in savings account';

function goodScenes(): ScriptGateScene[] {
  return [
    { voiceoverLine: 'Forty thousand rupees sat idle in my savings account.', onScreenCaption: '40,000 in savings account', visualDescription: 'Close-up pushes in on savings account passbook, hands holding it open, balance visible', durationSec: 2 },
    { voiceoverLine: 'I kept it there for eight months. Safe, I thought.', onScreenCaption: 'kept there eight months', visualDescription: 'Passbook on desk, hands closing it, calendar pages turning', durationSec: 2 },
    { voiceoverLine: 'But rent rose every quarter. The balance never moved.', onScreenCaption: 'rent rose, balance never moved', visualDescription: 'Rent receipt beside passbook, hands counting cash, balance dropping in frame', durationSec: 2 },
    { voiceoverLine: 'So why did safe money shrink? Prices did the cutting.', onScreenCaption: 'why did safe money shrink', visualDescription: 'Price tags rising on shelf, cash stack shrinking', durationSec: 2 },
    { voiceoverLine: 'That means idle cash had to move. I moved it where it earns.', onScreenCaption: 'idle cash had to move', visualDescription: 'Hands typing on banking app screen, cursor moving, transfer confirmed', durationSec: 2 },
    { voiceoverLine: 'Now the forty thousand works. It stopped waiting.', onScreenCaption: '40,000 works, stopped waiting', visualDescription: 'Proof card from buyer note, 40,000 figure readable, balance rising', durationSec: 2, proofCard: { sourceText: DETAIL } },
    { voiceoverLine: 'Check your idle balance tonight.', onScreenCaption: 'check your idle balance', visualDescription: 'Honest text card', durationSec: 2, visualIntent: 'textCard' },
  ];
}

function badScenes(): ScriptGateScene[] {
  return [
    { voiceoverLine: 'Hey guys, in this video we will talk about savings and money.', onScreenCaption: 'savings and money', visualDescription: 'generic office stock', durationSec: 2 },
    { voiceoverLine: 'Many people keep money in a bank account and it is important to understand inflation.', onScreenCaption: 'bank account inflation', visualDescription: 'city skyline aerial', durationSec: 3 },
    { voiceoverLine: 'And then prices go up and then your money can buy less over time.', onScreenCaption: 'prices go up', visualDescription: 'ocean waves drone shot', durationSec: 3 },
    { voiceoverLine: 'So follow for more finance tips and let us dive into the next topic.', onScreenCaption: 'follow for more', visualDescription: 'sunset mountains', durationSec: 2 },
  ];
}

const goodInput = () => ({
  hook: HOOK,
  scenes: goodScenes(),
  buyerDetail: DETAIL,
  niche: 'finance',
  topic: 'savings account',
});
const badInput = () => ({
  hook: '5 reasons your savings lose value',
  scenes: badScenes(),
  niche: 'finance',
  topic: 'savings',
});

describe('batch23a script audit gate (bridge)', () => {
  it('maps scenes to beats: hook first, payoff before CTA, honest text declared', () => {
    const { draft, honestTextBeats } = draftFromScenes(goodInput());
    assert.equal(draft.beats[0].role, 'hook');
    assert.equal(draft.beats[0].titleText, HOOK);
    assert.equal(draft.beats[5].role, 'payoff');
    assert.equal(draft.beats[6].role, 'cta');
    assert.deepEqual(honestTextBeats, [6]);
    assert.equal(draft.buyerDetail, DETAIL);
  });

  it('good script passes agency gate with labelled dry rubric', () => {
    const gate = auditScriptGate(goodInput(), 'agency');
    assert.equal(gate.agencyPassed, true);
    assert.deepEqual(gate.blockedReasons, []);
    assert.equal(gate.record.payoff.verdict, 'paid');
    assert.equal(gate.record.coherence.passed, true);
    assert.match(gate.record.rubric.label, /not the judge/);
    assert.equal(gate.record.version, SCRIPT_AUDIT_VERSION);
    assert.equal(gate.record.approvalRequired, true);
    assert.equal(gate.record.autoPublish, false);
    assert.ok(gate.record.rubric.total > 0 && gate.record.rubric.total <= 9);
  });

  it('flagged lines block agency and warn in personal', () => {
    const agency = auditScriptGate(badInput(), 'agency');
    assert.equal(agency.agencyPassed, false);
    assert.ok(agency.blockedReasons.length >= 4);
    // 19 Dec gate: the generic list hook also blocks agency by name.
    assert.ok(agency.blockedReasons.every((r) => /Script-visual coherence|Figure provenance|Generic hook/.test(r)));
    assert.ok(agency.blockedReasons.some((r) => /Generic hook/.test(r)));
    const personal = auditScriptGate(badInput(), 'personal');
    assert.deepEqual(personal.blockedReasons, []);
    assert.ok(personal.warnings.length >= agency.blockedReasons.length);
    // Agency read is preserved on the record either way.
    assert.ok(personal.record.gate.blockedReasons.length >= 4);
    assert.equal(personal.agencyPassed, false);
  });

  it('unpaid payoff (figure promised, none paid, no anchor) blocks agency', () => {
    const scenes = goodScenes().slice(0, 5);
    scenes.push({
      voiceoverLine: 'The weather stayed calm all weekend long.',
      onScreenCaption: 'calm weekend weather',
      visualDescription: 'calm lake under weekend sky, clouds drifting',
      durationSec: 2,
    });
    const gate = auditScriptGate({ ...goodInput(), scenes }, 'agency');
    assert.equal(gate.record.payoff.verdict, 'unpaid');
    assert.ok(gate.blockedReasons.some((r) => /Payoff delivery/.test(r)));
    assert.equal(gate.agencyPassed, false);
  });

  it('warn-only partial payoff warns in both modes, never blocks', () => {
    // Figure-free hook paid by a single anchor: thin (warn), not failed.
    const scenes: ScriptGateScene[] = [
      { voiceoverLine: 'Idle savings shrink while prices climb.', onScreenCaption: 'idle savings shrink', visualDescription: 'savings passbook on desk, price tags climbing shelf', durationSec: 2 },
      { voiceoverLine: 'But rent rose and the balance never moved.', onScreenCaption: 'rent rose, balance still', visualDescription: 'rent receipt rising beside passbook, hands counting cash', durationSec: 2 },
      { voiceoverLine: 'Now the savings finally works instead of waiting.', onScreenCaption: 'savings finally works', visualDescription: 'savings passbook beside rising balance, hands holding it', durationSec: 2 },
    ];
    const agency = auditScriptGate(
      { hook: 'Idle savings shrink', scenes, niche: 'finance', topic: 'savings' },
      'agency',
    );
    assert.equal(agency.record.payoff.verdict, 'partial');
    assert.ok(agency.warnings.some((w) => /Payoff delivery/.test(w)));
    assert.ok(!agency.blockedReasons.some((r) => /Payoff delivery/.test(r)));
  });

  it('invented on-screen figure without buyer detail blocks (figure honesty)', () => {
    const gate = auditScriptGate(
      { hook: HOOK, scenes: goodScenes(), niche: 'finance', topic: 'savings' },
      'agency',
    );
    assert.ok(gate.blockedReasons.some((r) => /invented figures block/.test(r)));
    assert.equal(gate.agencyPassed, false);
  });

  it('rubric total alone never blocks: low rubric, clean gate still passes', () => {
    // No buyer detail caps the hook rubric, but lines are shown and
    // the (figure-free) hook promise is paid — gate passes.
    const scenes: ScriptGateScene[] = [
      { voiceoverLine: 'Idle savings shrink while prices climb.', onScreenCaption: 'idle savings shrink', visualDescription: 'savings passbook on desk, price tags climbing shelf', durationSec: 2 },
      { voiceoverLine: 'But rent rose and the balance never moved.', onScreenCaption: 'rent rose, balance still', visualDescription: 'rent receipt rising beside passbook, hands counting cash', durationSec: 2 },
      { voiceoverLine: 'So idle savings moved where they earn. Prices no longer cut them.', onScreenCaption: 'idle savings earn now', visualDescription: 'hands typing banking app, savings balance rising, price tags behind', durationSec: 3 },
    ];
    const gate = auditScriptGate(
      { hook: 'Idle savings shrink', scenes, niche: 'finance', topic: 'savings' },
      'agency',
    );
    assert.equal(gate.agencyPassed, true, gate.blockedReasons.join(' | '));
    assert.ok(gate.record.rubric.components.hook.score <= 1.2);
  });
});

describe('batch23a bounded repair application', () => {
  const repairScenes = (): ScriptGateScene[] => [
    { voiceoverLine: 'Hey guys. Forty thousand rupees sat idle in my savings account for 8 months.', onScreenCaption: '40,000 in savings account', visualDescription: 'savings account passbook hands holding balance', durationSec: 3 },
    { voiceoverLine: 'But rent rose every quarter and the balance never moved at all.', onScreenCaption: 'rent rose, balance never moved', visualDescription: 'rent receipt passbook hands counting cash', durationSec: 3 },
    { voiceoverLine: 'So I moved the idle cash where it earns. Now the forty thousand works.', onScreenCaption: 'idle cash moved', visualDescription: 'hands typing banking app transfer confirmed balance rising', durationSec: 3 },
  ];

  it('applies disclosed repairs and re-scores the applied script', () => {
    const result = repairScenesScriptDry(
      { hook: HOOK, scenes: repairScenes(), buyerDetail: DETAIL, niche: 'finance', topic: 'savings account' },
      { hookLocked: true, maxSpokenWords: 16, maxCaptionWords: 11 },
    );
    assert.ok(result.repair.changes.length >= 1);
    assert.match(result.scenes[0].voiceoverLine, /^Forty thousand/);
    assert.match(result.scenes[0].voiceoverLine, /eight months/);
    assert.ok(result.disclosures.some((d) => /Script repair \(greeting_strip/.test(d)));
    assert.ok(result.disclosures.some((d) => /not a judge or panel movement claim/.test(d)));
    assert.equal(result.hook, HOOK);
  });

  it('word-budget guard refuses repairs and discloses the refusal', () => {
    const result = repairScenesScriptDry(
      { hook: HOOK, scenes: repairScenes(), buyerDetail: DETAIL, niche: 'finance', topic: 'savings account' },
      { hookLocked: true, maxSpokenWords: 5, maxCaptionWords: 11 },
    );
    assert.ok(result.rejected.length >= 1);
    assert.ok(result.rejected.every((r) => /refused/.test(r)));
    assert.match(result.scenes[0].voiceoverLine, /^Hey guys/);
  });

  it('caller guard veto is honoured and disclosed', () => {
    const result = repairScenesScriptDry(
      { hook: HOOK, scenes: repairScenes(), buyerDetail: DETAIL, niche: 'finance', topic: 'savings account' },
      { hookLocked: true, guard: () => 'test veto: stance surface locked' },
    );
    assert.ok(result.rejected.some((r) => /test veto/.test(r)));
    assert.match(result.scenes[0].voiceoverLine, /^Hey guys/);
  });

  it('scene count and order never change', () => {
    const scenes = badScenes();
    const result = repairScenesScriptDry(badInput(), { hookLocked: true });
    assert.equal(result.scenes.length, scenes.length);
    assert.deepEqual(
      result.scenes.map((s) => s.onScreenCaption),
      scenes.map((s) => s.onScreenCaption),
    );
  });
});

describe('batch23a approval gate (canApproveReel + deriveApprovalStatus)', () => {
  const passingRun = (scenes?: ScriptGateScene[]) => ({
    decision: 'made' as const,
    approvalStatus: 'pending_creator_approval' as const,
    critique: {
      verdict: 'PASS' as const, overallScore: 8, hook2SecScore: 8,
      soundOffReadabilityScore: 8, voiceAuthenticityScore: 7,
      originalityVsSlopScore: 7, audioMatchScore: 8, nightComfortScore: 8,
      strangerSummary: 'Strong', pictureReview: 'Strong', soundReview: 'Strong',
      failedReasons: [], suggestedFix: 'None.', reviewerModel: 'test', singleProviderNotice: 'test',
    },
    coherenceLint: { allPassed: true, failedRules: [], checkedAt: new Date().toISOString(), scenes: [{ sceneNumber: 1, passed: true, results: (['L1','L2','L3','L4','L5','L6','T1','C1'] as const).map((rule) => ({ rule, passed: true, status: 'pass' as const, reason: 'checked' })) }] } as never,
    hookScore: { score: 8, hookAppearsInFirst3Sec: true } as never,
    selectedThumbnailId: 'first_frame' as never,
    hook: HOOK,
    audioVoicePath: 'text_led' as const, // batch123 known voice source
    buyerDetail: DETAIL,
    scenes: scenes as ReelScene[] | undefined,
  });

  it('good script approves; flagged script blocks with script reason named', () => {
    assert.equal(canApproveReel(passingRun(goodScenes())).allowed, true);
    const blocked = canApproveReel({ ...passingRun(badScenes()), hook: '5 reasons your savings lose value', buyerDetail: undefined });
    assert.equal(blocked.allowed, false);
    assert.match(blocked.reason ?? '', /Script audit gate failed/);
  });

  it('tampered scriptAudit summary cannot unblock approval (recompute)', () => {
    const good = auditScriptGate(goodInput(), 'agency').record;
    const run = {
      ...passingRun(badScenes()),
      hook: '5 reasons your savings lose value',
      buyerDetail: undefined,
      scriptAudit: good, // claims passed/paid — scenes say otherwise
    };
    const verdict = canApproveReel(run);
    assert.equal(verdict.allowed, false);
    assert.match(verdict.reason ?? '', /Script audit gate failed/);
  });

  it('script block is named even under an earlier critique block', () => {
    const run = passingRun(badScenes());
    run.critique = { ...run.critique, verdict: 'FAIL' as never };
    const verdict = canApproveReel({ ...run, hook: '5 reasons your savings lose value', buyerDetail: undefined });
    assert.equal(verdict.allowed, false);
    assert.match(verdict.reason ?? '', /Failed Stranger Critique/);
    assert.match(verdict.reason ?? '', /Also: Script audit gate failed/);
  });

  it('scene-less legacy fixture skips the script gate (nothing to audit)', () => {
    assert.equal(scriptGateForRun({ hook: HOOK, scenes: [] }), null);
    assert.equal(scriptGateBlockReason({ hook: HOOK }), null);
    assert.equal(canApproveReel(passingRun(undefined)).allowed, true);
  });

  it('deriveApprovalStatus: script gate failure blocks as failed lint, critique first', () => {
    const base = { critiqueVerdict: 'PASS' as const, coherencePassed: true, pacingPassed: true, rapidLintPassed: null };
    assert.equal(deriveApprovalStatus({ ...base, scriptGatePassed: false }), 'blocked_failed_lint');
    assert.equal(deriveApprovalStatus({ ...base, scriptGatePassed: true }), 'pending_creator_approval');
    assert.equal(deriveApprovalStatus(base), 'pending_creator_approval');
    assert.equal(
      deriveApprovalStatus({ ...base, critiqueVerdict: 'FAIL', scriptGatePassed: false }),
      'blocked_failed_critique',
    );
  });
});

describe('batch23a persisted record sanitise (tamper-proof recompute)', () => {
  it('recomputes gate fields from scenes; tampered pass does not survive', () => {
    const tampered = auditScriptGate(goodInput(), 'agency').record;
    const sanitized = sanitizeScriptAuditRecord(tampered, {
      hook: '5 reasons your savings lose value',
      scenes: badScenes(),
    });
    assert.ok(sanitized);
    assert.equal(sanitized.coherence.passed, false);
    assert.ok(sanitized.gate.blockedReasons.length >= 4);
  });

  it('unverifiable or wrong-version records drop (absence, never passed)', () => {
    const record = auditScriptGate(goodInput(), 'agency').record;
    assert.equal(sanitizeScriptAuditRecord(record, { hook: HOOK, scenes: [] }), undefined);
    assert.equal(sanitizeScriptAuditRecord({ ...record, version: 'bogus' }, { hook: HOOK, scenes: goodScenes() }), undefined);
    assert.equal(sanitizeScriptAuditRecord(null, { hook: HOOK, scenes: goodScenes() }), undefined);
  });

  it('refresh after edit follows the edited script, keeps repair log', () => {
    const record = auditScriptGate(goodInput(), 'agency', {
      rubricBefore: 8, rubricAfter: 9, roundsRun: 1, changes: [], rejected: [], disclosure: 'log',
    }).record;
    const refreshed = refreshScriptAudit({
      hook: '5 reasons your savings lose value',
      scenes: badScenes(),
      scriptAudit: record,
    });
    assert.ok(refreshed);
    assert.equal(refreshed.coherence.passed, false);
    assert.equal(refreshed.repair?.disclosure, 'log');
  });
});

describe('batch23a modes approval queue wiring', () => {
  const NOW = '2026-12-14T10:00:00.000Z';
  const buyerLines = [
    'My savings sat idle while prices climbed',
    'The bank paid me almost nothing back',
    'Here is my own statement as proof',
    'I moved the spare cash into a liquid fund',
    'Check your idle balance this week',
  ];

  function referenceEntry() {
    return buildReferenceEntry({
      intake: parseReferenceIntake({ url: 'https://www.instagram.com/reel/EXAMPLE/', rightsAck: true }),
      analysis: {
        sourceUrl: 'https://www.instagram.com/reel/EXAMPLE/',
        creatorHandle: '@someone',
        durationSec: 15,
        scenes: buyerLines.map((line, i) => ({
          startSec: i * 3, endSec: i * 3 + 3, captionText: line, spokenText: line.toLowerCase(),
          captionPosition: 'lower_third' as const, captionSizeClass: 'large' as const,
          captionAnimation: 'word_stagger' as const, textZones: ['lower_center' as const],
          sourceAssetId: `ref-${i + 1}`,
        })),
        music: { assetId: 'ref-music-1', title: 'Reference Song', licence: 'licence unknown' },
      },
      buyer: {
        topic: 'idle savings vs inflation',
        detail: DETAIL,
        scriptLines: buyerLines,
        captionLines: buyerLines,
        footageSlots: buyerLines.map((_, i) => ({
          id: `mine-${i + 1}`, rung: 'creator' as const, title: `my take ${i + 1}`,
          licence: 'own footage', commercialAllowed: true, durationSec: 3,
        })),
        music: { assetId: 'my-track', title: 'My Licensed Track', licence: 'licensed library', commercialAllowed: true, bpm: 120 },
      },
      now: NOW,
    });
  }

  it('reference entry carries script audit summary + warnings, still approvable for generation', () => {
    const entry = referenceEntry();
    assert.ok(entry.scriptAudit, 'scriptAudit attached');
    assert.equal(entry.scriptAudit.version, SCRIPT_AUDIT_VERSION);
    assert.ok(entry.summary.some((s) => /Script audit: dry rubric/.test(s)));
    assert.ok(entry.disclosures.some((d) => /re-audited on its final scenes/.test(d)));
    // Pre-generation read never adds blockers of its own.
    assert.ok(!entry.blockers.some((b) => /Script audit/.test(b)));
  });

  it('clip entries carry script audit with honest-text disclosure', () => {
    const result = buildClipEntries({
      segments: [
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
      ].map((text, i) => ({ startSec: i * 6, endSec: i * 6 + 6, text })),
      sourceLabel: 'my long video',
      rightsAck: true,
      niche: 'finance',
      nicheHashtags: ['saving'],
      now: NOW,
    });
    assert.ok(result.entries.length >= 1, result.errors.join('; '));
    const entry = result.entries[0];
    assert.ok(entry.scriptAudit);
    assert.ok(entry.disclosures.some((d) => /not visual proof/.test(d)));
  });

  it('tampered entry scriptAudit is recomputed on load', () => {
    const entry = referenceEntry();
    const json = serializeModeQueue([entry]);
    const raw = JSON.parse(json);
    raw.entries[0].scriptAudit.coherence.passed = true;
    raw.entries[0].scriptAudit.coherence.flagged = [];
    raw.entries[0].scriptAudit.gate.blockedReasons = [];
    raw.entries[0].scriptAudit.rubric.total = 10;
    const { queue } = deserializeModeQueue(JSON.stringify(raw));
    assert.equal(queue.length, 1);
    assert.ok(queue[0].scriptAudit);
    assert.notEqual(queue[0].scriptAudit.rubric.total, 10);
    assert.deepEqual(
      queue[0].scriptAudit.gate.blockedReasons,
      entry.scriptAudit?.gate.blockedReasons,
    );
  });
});

describe('batch23a generation pipeline wiring (source pins)', () => {
  const pipeline = readFileSync(
    join(process.cwd(), 'server/geminiPipeline.ts'),
    'utf8',
  );

  it('prompt blocks are in the Stage 2 prompt assembly', () => {
    assert.match(pipeline, /scriptWritingPromptBlock\(\)/);
    assert.match(pipeline, /scriptToVideoPromptBlock\(\)/);
  });

  it('dry repair runs before BGM sourcing, final audit feeds status + record', () => {
    const repairAt = pipeline.indexOf('repairScenesScriptDry(');
    const bgmAt = pipeline.indexOf('Batch 3 BGM sourcing');
    assert.ok(repairAt > 0 && bgmAt > repairAt, 'repair before BGM/sourcing');
    assert.match(pipeline, /scriptGatePassed: scriptGate\.agencyPassed/);
    assert.match(pipeline, /scriptAudit: scriptGate\.record/);
    assert.match(pipeline, /hookLocked: true/);
  });

  it('no provider call is added by the script wiring', () => {
    const repairBlock = pipeline.slice(
      pipeline.indexOf('Batch 23A: bounded dry script repair'),
      pipeline.indexOf('Batch 3 BGM sourcing'),
    );
    assert.ok(!/callMultiLlmChain|generateContent/.test(repairBlock));
  });
});
