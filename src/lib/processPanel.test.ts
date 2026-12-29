import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCompletedTrace,
  buildTimeline,
  formatElapsed,
  mapStageToProcessStage,
  plainProcessSummary,
  processLogLines,
  providerNarration,
  redactSecrets,
  sanitizeProcessText,
  shapeProcessEvent,
  summarizeProcess,
  type ProcessEvent,
} from './processPanel';

const ev = (partial: Partial<ProcessEvent>): ProcessEvent =>
  shapeProcessEvent(
    {
      kind: 'stage',
      stageId: 'script',
      stageLabel: '2. Orchestrator, Council & Script',
      narration: 'Writing the script.',
      ...partial,
    } as Parameters<typeof shapeProcessEvent>[0],
    { seq: 1, at: 1000, elapsedMs: 500 }
  );

describe('processPanel stage mapping (actual -> canonical, honestly)', () => {
  it('maps the real pipeline stages', () => {
    assert.equal(mapStageToProcessStage('Queued'), 'queued');
    assert.equal(mapStageToProcessStage('1. Market Radar (US Trends)'), 'hook');
    assert.equal(mapStageToProcessStage('2. Orchestrator, Council & Script'), 'script');
    assert.equal(mapStageToProcessStage('2A. Scenes & Pacing Plan'), 'scenes');
    assert.equal(mapStageToProcessStage('2B. Scene Visual Sourcing'), 'visuals');
    assert.equal(mapStageToProcessStage('3. Voice Chain'), 'captions');
    assert.equal(mapStageToProcessStage('3B. Eyes & Ears Inspection'), 'checks');
    assert.equal(mapStageToProcessStage('4. Independent Stranger Critique'), 'checks');
    assert.equal(mapStageToProcessStage('Done'), 'draft');
  });
  it('unknown stages map to null instead of being forced onto the timeline', () => {
    assert.equal(mapStageToProcessStage('Server Handler'), null);
    assert.equal(mapStageToProcessStage('Make Reel Job'), null);
  });
});

describe('processPanel redaction', () => {
  const fakes = [
    'api_key=FAKESECRETVALUE123456',
    'Authorization: Bearer FAKE.BEARER.TOKEN-1234567890',
    'key sk-FAKEFAKEFAKE1234567890 failed',
    'AIzaFAKEFAKEFAKEFAKE1234567890',
    'ghp_FAKEFAKEFAKE1234567890',
    'gsk_FAKEFAKEFAKE1234567890',
    'https://example.test/v1?key=FAKEQUERYSECRET&x=1',
    'password: hunter2fake',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart',
  ];
  it('fake secrets never survive redaction', () => {
    for (const fake of fakes) {
      const out = redactSecrets(fake);
      assert.ok(!/FAKE|hunter2fake|signaturepart/.test(out), `${fake} -> ${out}`);
      assert.ok(out.includes('[redacted]'), out);
    }
  });
  it('shaped events and log lines are sanitised', () => {
    const e = ev({ narration: 'failed with api_key=FAKESECRETVALUE123456', stageLabel: 'Script Bearer FAKE.BEARER.TOKEN-123' });
    const blob = JSON.stringify(e) + processLogLines([e]).join('\n');
    assert.ok(!blob.includes('FAKE'), blob);
  });
  it('ordinary model/stage text is untouched and length-capped', () => {
    assert.equal(sanitizeProcessText('groq/llama-3.3-70b finished'), 'groq/llama-3.3-70b finished');
    assert.ok(sanitizeProcessText('x'.repeat(500)).length <= 240);
  });
});

describe('processPanel narration + timeline logic', () => {
  it('provider fallback is narrated as fallback only after a failure', () => {
    const fail = { stage: 'Script', provider: 'meta', model: 'm1', status: 402, ms: 100 };
    const ok = { stage: 'Script', provider: 'groq', model: 'm2', status: 'ok' as const, ms: 2000 };
    assert.equal(providerNarration(ok, []).fallback, false);
    const fb = providerNarration(ok, [fail]);
    assert.equal(fb.fallback, true);
    assert.match(fb.narration, /fallback worked/);
    assert.match(providerNarration(fail, []).narration, /trying the next provider/);
  });
  it('timeline: done/current/todo from real events; error marks the furthest stage', () => {
    const events = [
      ev({ stageId: 'queued', stageLabel: 'Queued' }),
      ev({ stageId: 'hook', stageLabel: '1. Market Radar (US Trends)' }),
      ev({ stageId: 'script' }),
    ];
    const running = buildTimeline(events, 'running');
    assert.deepEqual(running.map((s) => s.state), ['done', 'done', 'current', 'todo', 'todo', 'todo', 'todo', 'todo']);
    assert.equal(running[1].actualLabel, '1. Market Radar (US Trends)');
    assert.equal(buildTimeline(events, 'error')[2].state, 'error');
    const done = buildTimeline([...events, ev({ kind: 'done', stageId: 'draft', stageLabel: 'Done' })], 'done');
    assert.equal(done[7].state, 'done');
    assert.equal(done[3].state, 'done'); // passed through to reach draft
  });
  it('summary counts attempts/fallbacks/repairs; elapsed formats', () => {
    const events = [
      ev({ kind: 'provider', attemptStatus: 402 }),
      ev({ kind: 'provider', attemptStatus: 'ok', fallback: true }),
      ev({ kind: 'repair', narration: 'Hook repaired: trimmed to 8 words.' }),
    ];
    assert.deepEqual(summarizeProcess(events), {
      attempts: 2, fallbacks: 1, repairs: 1, lastNarration: 'Hook repaired: trimmed to 8 words.',
    });
    assert.equal(formatElapsed(45_000), '45s');
    assert.equal(formatElapsed(125_000), '2m 05s');
  });
  it('completed trace (upload/render) shapes labelled steps at 100%', () => {
    const trace = buildCompletedTrace(
      [
        { stageLabel: 'Server FFmpeg Render', narration: 'Encoded.' },
        { stageLabel: 'Draft ready', narration: 'Ready.' },
      ],
      1000, 3000
    );
    assert.equal(trace.length, 2);
    assert.equal(trace[1].kind, 'done');
    assert.equal(trace[1].progress, 100);
    assert.equal(trace[1].elapsedMs, 2000);
  });
});

describe('plain summary layer above technical detail', () => {
  it('running: plain stage + progress + approval gate, one short paragraph', () => {
    const out = plainProcessSummary([ev({ stageId: 'script' })], 'running', 42);
    assert.match(out, /Writing the hook/);
    assert.match(out, /42% through/);
    assert.match(out, /wait for your approval/);
    assert.ok(!/Orchestrator|Council/.test(out), 'no technical labels in the plain layer');
  });
  it('done/error/cancelled state the gate and the saved/not-saved truth', () => {
    // Batch66 flip: 'done' with zero events is not draft evidence —
    // the summary now reads unmeasured instead of claiming ready.
    assert.match(plainProcessSummary([], 'done'), /no draft-ready step was recorded — draft state is unmeasured/);
    assert.match(
      plainProcessSummary([ev({ kind: 'done', stageId: 'draft', stageLabel: 'Done' })], 'done'),
      /ready and waiting for your approval — nothing has been posted/);
    const err = plainProcessSummary(
      [ev({ kind: 'error', stageLabel: 'Visuals', narration: 'boom' })], 'error');
    assert.match(err, /stopped at the Visuals step and no draft was saved/);
    assert.match(plainProcessSummary([], 'cancelled'), /cancelled and no draft was saved/);
  });
  it('fallback and repairs are mentioned only when events record them', () => {
    const withFallback = plainProcessSummary(
      [ev({ kind: 'provider', fallback: true }), ev({ kind: 'repair', narration: 'Hook trimmed.' }),
        ev({ kind: 'done', stageId: 'draft', stageLabel: 'Done' })],
      'done');
    assert.match(withFallback, /backup provider finished one step/);
    assert.match(withFallback, /One fix was applied/);
    const plain = plainProcessSummary(
      [ev({ kind: 'done', stageId: 'draft', stageLabel: 'Done' })], 'done');
    assert.ok(!/backup provider|fix was/.test(plain));
  });
});
