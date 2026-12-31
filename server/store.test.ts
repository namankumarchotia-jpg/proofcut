import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { appendTrialRecordToWorkspace, mergeGeneratedRun, normalizeWorkspace, readJsonWithBackup, writeJsonAtomic } from './store';
import { buildPersistedTrialRecord, planFirst3sTrial } from '../src/lib/batch25Calendar';
import { scriptHashForLines } from '../src/lib/humanVoice';
import { checkApiRequest } from './apiGuard';
import type { CreatorWorkspace, ReelRun } from '../src/types/studio';

function tmpFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proofcut-store-'));
  return path.join(dir, 'workspace.json');
}

describe('atomic workspace persistence', () => {
  it('writes, keeps previous good copy as .bak, leaves no temp files', () => {
    const file = tmpFile();
    writeJsonAtomic(file, { v: 1 });
    writeJsonAtomic(file, { v: 2 });
    assert.deepEqual(readJsonWithBackup(file), { v: 2 });
    assert.deepEqual(JSON.parse(fs.readFileSync(`${file}.bak`, 'utf-8')), { v: 1 });
    assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), ['workspace.json', 'workspace.json.bak']);
  });

  it('corrupt main file recovers from backup instead of bricking the workspace', () => {
    const file = tmpFile();
    writeJsonAtomic(file, { v: 1 });
    writeJsonAtomic(file, { v: 2 });
    fs.writeFileSync(file, '{"v":2, truncat', 'utf-8'); // crash mid-write shape
    assert.deepEqual(readJsonWithBackup(file), { v: 1 });
  });

  it('a corrupt main file never overwrites the good backup on next save', () => {
    const file = tmpFile();
    writeJsonAtomic(file, { v: 1 });
    writeJsonAtomic(file, { v: 2 });
    fs.writeFileSync(file, 'not json', 'utf-8');
    writeJsonAtomic(file, { v: 3 });
    assert.deepEqual(JSON.parse(fs.readFileSync(`${file}.bak`, 'utf-8')), { v: 1 });
    assert.deepEqual(readJsonWithBackup(file), { v: 3 });
  });

  it('missing file is null; corrupt with no backup throws (never fakes data)', () => {
    const file = tmpFile();
    assert.equal(readJsonWithBackup(file), null);
    fs.writeFileSync(file, 'nope', 'utf-8');
    assert.throws(() => readJsonWithBackup(file));
  });
});

describe('mergeGeneratedRun (make-reel lost-update fix)', () => {
  const ws = (over: Partial<CreatorWorkspace>): CreatorWorkspace =>
    ({ materials: [], reelRuns: [], ...over }) as CreatorWorkspace;
  const run = { id: 'run-new' } as ReelRun;

  it('keeps interim approvals/edits from fresh, adds run + pipeline materials', () => {
    const fresh = ws({
      handle: '@edited-meanwhile',
      materials: [{ id: 'mat-user' }] as CreatorWorkspace['materials'],
      reelRuns: [{ id: 'run-approved-meanwhile' }] as ReelRun[],
    });
    const stale = ws({
      handle: '@old',
      materials: [{ id: 'mat-music-imported' }, { id: 'mat-user' }] as CreatorWorkspace['materials'],
      reelRuns: [{ id: 'run-old' }] as ReelRun[],
    });
    const merged = mergeGeneratedRun(fresh, stale, run);
    assert.equal(merged.handle, '@edited-meanwhile');
    assert.deepEqual(merged.reelRuns.map((r) => r.id), ['run-new', 'run-approved-meanwhile']);
    assert.deepEqual(merged.materials.map((m) => m.id), ['mat-music-imported', 'mat-user']);
  });
});

describe('apiGuard cross-site mutation block', () => {
  const base = { method: 'POST', path: '/api/creators/x/pause', host: 'localhost:3000' };
  it('blocks cross-origin and cross-site mutations', () => {
    assert.equal(checkApiRequest({ ...base, origin: 'https://evil.example' }).allowed, false);
    assert.equal(checkApiRequest({ ...base, secFetchSite: 'cross-site' }).allowed, false);
    assert.equal(checkApiRequest({ ...base, origin: 'not a url' }).allowed, false);
  });
  it('allows same-origin, no-origin (desktop/curl), and reads', () => {
    assert.equal(checkApiRequest({ ...base, origin: 'http://localhost:3000' }).allowed, true);
    assert.equal(checkApiRequest({ ...base }).allowed, true);
    assert.equal(
      checkApiRequest({ method: 'GET', path: '/api/creators', origin: 'https://evil.example', host: 'localhost:3000' }).allowed,
      true
    );
    assert.equal(checkApiRequest({ ...base, method: 'DELETE', origin: 'https://evil.example' }).allowed, false);
  });
  it('allows same-origin mutations behind a trusted proxy X-Forwarded-Host', () => {
    assert.equal(
      checkApiRequest({
        ...base,
        origin: 'https://ais-dev-demo.asia-northeast1.run.app',
        forwardedHost: 'ais-dev-demo.asia-northeast1.run.app',
        trustForwardedHost: true,
        secFetchSite: 'same-origin',
      }).allowed,
      true
    );
    assert.equal(
      checkApiRequest({
        ...base,
        origin: 'https://evil.example',
        forwardedHost: 'ais-dev-demo.asia-northeast1.run.app',
        trustForwardedHost: true,
        secFetchSite: 'cross-site',
      }).allowed,
      false
    );
    assert.equal(
      checkApiRequest({
        ...base,
        origin: 'https://ais-dev-demo.asia-northeast1.run.app',
        forwardedHost: 'ais-dev-demo.asia-northeast1.run.app',
        trustForwardedHost: false,
      }).allowed,
      false
    );
  });
});

// ── Batch 8: disclosure repair + guided-take staleness on load ──────
describe('normalizeWorkspace disclosure repair (batch 8)', () => {
  function wsWithRun(runOver: Record<string, unknown>): CreatorWorkspace {
    return {
      id: 'creator_workspace',
      materials: [],
      voiceProfile: {},
      reelRuns: [
        {
          id: 'run-1',
          createdAt: '2026-12-12T00:00:00.000Z',
          scenes: [
            { sceneNumber: 1, durationSec: 3, voiceoverLine: 'Line one.', onScreenCaption: 'one' },
            { sceneNumber: 2, durationSec: 3, voiceoverLine: 'Line two.', onScreenCaption: 'two' },
          ],
          captionOptions: [],
          versions: [],
          ...runOver,
        },
      ],
      outcomes: [],
      auditLog: [],
    } as unknown as CreatorWorkspace;
  }

  it('repairs a human take stored as synthetic voice', () => {
    const ws = normalizeWorkspace(
      wsWithRun({
        audioVoicePath: 'human_take',
        audioWavBase64: 'AAAA',
        audioVoiceName: 'Human recorded take',
        aiDisclosure: {
          usesAiVisuals: false,
          usesAiVoice: true,
          voiceCloned: false,
          disclosureText:
            'AI Disclosure: Uses prebuilt synthetic voice (Human recorded take, never cloned). Keep platform AI disclosure enabled when uploading.',
          platformFlags: ['Instagram: Enable "AI Info" label'],
        },
      })
    );
    const run = ws.reelRuns[0];
    assert.equal(run.aiDisclosure.usesAiVoice, false);
    assert.match(run.aiDisclosure.disclosureText, /human-recorded voice/);
  });

  it('legacy correctly disclosed TTS run gains the disclosed-TTS ceiling label once (21 Dec)', () => {
    const text =
      'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned). Keep platform AI disclosure enabled when uploading.';
    const ws = normalizeWorkspace(
      wsWithRun({
        audioVoicePath: 'gemini_tts',
        audioWavBase64: 'AAAA',
        audioVoiceName: 'Charon',
        aiDisclosure: {
          usesAiVisuals: false,
          usesAiVoice: true,
          voiceCloned: false,
          disclosureText: text,
          platformFlags: ['Instagram: Enable "AI Info" label'],
        },
      })
    );
    // 21 Dec: stored text never labelled the disclosed-TTS ceiling,
    // so repair appends it (synthetic, never human; creator 0/2).
    const repaired = ws.reelRuns[0].aiDisclosure.disclosureText;
    assert.ok(repaired.startsWith(text));
    assert.match(repaired, /Disclosed-TTS ceiling: this voice is synthetic TTS, never a human take/);
    assert.match(repaired, /Creator material covers 0\/2 scene\(s\)/);
    assert.equal(ws.reelRuns[0].aiDisclosure.usesAiVoice, true);
    // Idempotent: ceiling present => second normalize leaves it alone.
    const ws2 = normalizeWorkspace(ws);
    assert.equal(ws2.reelRuns[0].aiDisclosure.disclosureText, repaired);
  });

  it('marks guided take stale when the script no longer matches its hash', () => {
    const ws = normalizeWorkspace(
      wsWithRun({
        guidedTake: { takeId: 'take-1', scriptHash: scriptHashForLines(['Old line.', 'Line two.']), status: 'current' },
      })
    );
    assert.equal((ws.reelRuns[0] as { guidedTake?: { status?: string } }).guidedTake?.status, 'stale');
    const ws2 = normalizeWorkspace(
      wsWithRun({
        guidedTake: { takeId: 'take-1', scriptHash: scriptHashForLines(['Line one.', 'Line two.']), status: 'stale' },
      })
    );
    assert.equal((ws2.reelRuns[0] as { guidedTake?: { status?: string } }).guidedTake?.status, 'current');
  });
});

describe('batch27c trial slice (store persistence)', () => {
  const trialRecord = () => {
    const plan = planFirst3sTrial(
      [
        { id: 'anchor', label: 'Anchor', hookDescription: 'hook a', approvalStatus: 'approved', licenceStatus: 'cleared' },
        { id: 'stake', label: 'Stake', hookDescription: 'hook b', approvalStatus: 'approved', licenceStatus: 'cleared' },
      ],
      ['finance'],
      { anchorVariantId: 'anchor' },
    );
    return buildPersistedTrialRecord({
      id: 'trial-store-1',
      savedAtISO: '2026-12-16T14:00:00.000Z',
      plan,
      results: [{
        cellId: plan.cells[0].cellId,
        postedAtISO: '2026-12-16T13:30:00.000Z',
        platform: 'instagram-trial',
        impressions: 1000,
        stayedPast3s: 500,
        quotaCallsActual: 2,
        recordedBy: 'operator',
      }],
    });
  };
  const bareWs = (over: Record<string, unknown> = {}): CreatorWorkspace =>
    ({
      id: 'creator_workspace',
      materials: [],
      voiceProfile: {},
      reelRuns: [],
      outcomes: [],
      auditLog: [],
      ...over,
    }) as unknown as CreatorWorkspace;

  it('append validates, dedupes by id, and leaves approval/posting untouched', () => {
    const ws = bareWs();
    const first = appendTrialRecordToWorkspace(ws, JSON.parse(JSON.stringify(trialRecord())));
    assert.equal(first.deduped, false);
    assert.equal(ws.first3sTrialRecords?.length, 1);
    assert.equal(ws.first3sTrialRecords?.[0].results[0].impressions, 1000);
    const again = appendTrialRecordToWorkspace(ws, JSON.parse(JSON.stringify(trialRecord())));
    assert.equal(again.deduped, true);
    assert.equal(ws.first3sTrialRecords?.length, 1);
    assert.equal(ws.autoPublishEnabled, undefined, 'trial save does not touch publishing state');
  });

  it('unvalidated payloads are refused and nothing is appended', () => {
    const ws = bareWs();
    assert.throws(() => appendTrialRecordToWorkspace(ws, { junk: true }), /could not be validated/);
    const tampered = JSON.parse(JSON.stringify(trialRecord()));
    tampered.results[0].stayedPast3s = 5000; // exceeds impressions
    assert.throws(() => appendTrialRecordToWorkspace(ws, tampered), /could not be validated/);
    assert.equal(ws.first3sTrialRecords, undefined);
  });

  it('normalizeWorkspace sanitises stored records; absent field stays absent', () => {
    const record = trialRecord();
    const stored = JSON.parse(JSON.stringify(record));
    stored.quotaCallsSpent = 999;
    stored.results.push({ ...stored.results[0], cellId: 'ghost__finance__r1' });
    const ws = normalizeWorkspace(bareWs({ first3sTrialRecords: [stored, { junk: true }] }));
    assert.equal(ws.first3sTrialRecords?.length, 1);
    assert.equal(ws.first3sTrialRecords?.[0].results.length, 1);
    assert.equal(ws.first3sTrialRecords?.[0].quotaCallsSpent, 2, 'quota recomputed, tamper dropped');
    const bare = normalizeWorkspace(bareWs());
    assert.equal(bare.first3sTrialRecords, undefined, 'no invented trial records on old workspaces');
    const corruptOnly = normalizeWorkspace(bareWs({ first3sTrialRecords: [{ junk: true }] }));
    assert.equal(corruptOnly.first3sTrialRecords, undefined);
  });
});

// ── Batch 8: disclosure repair + guided-take staleness on load ──────
describe('normalizeWorkspace disclosure repair (batch 8)', () => {
  function wsWithRun(runOver: Record<string, unknown>): CreatorWorkspace {
    return {
      id: 'creator_workspace',
      materials: [],
      voiceProfile: {},
      reelRuns: [
        {
          id: 'run-1',
          createdAt: '2026-12-12T00:00:00.000Z',
          scenes: [
            { sceneNumber: 1, durationSec: 3, voiceoverLine: 'Line one.', onScreenCaption: 'one' },
            { sceneNumber: 2, durationSec: 3, voiceoverLine: 'Line two.', onScreenCaption: 'two' },
          ],
          captionOptions: [],
          versions: [],
          ...runOver,
        },
      ],
      outcomes: [],
      auditLog: [],
    } as unknown as CreatorWorkspace;
  }

  it('repairs a human take stored as synthetic voice', () => {
    const ws = normalizeWorkspace(
      wsWithRun({
        audioVoicePath: 'human_take',
        audioWavBase64: 'AAAA',
        audioVoiceName: 'Human recorded take',
        aiDisclosure: {
          usesAiVisuals: false,
          usesAiVoice: true,
          voiceCloned: false,
          disclosureText:
            'AI Disclosure: Uses prebuilt synthetic voice (Human recorded take, never cloned). Keep platform AI disclosure enabled when uploading.',
          platformFlags: ['Instagram: Enable "AI Info" label'],
        },
      })
    );
    const run = ws.reelRuns[0];
    assert.equal(run.aiDisclosure.usesAiVoice, false);
    assert.match(run.aiDisclosure.disclosureText, /human-recorded voice/);
  });

  it('legacy correctly disclosed TTS run gains the disclosed-TTS ceiling label once (21 Dec)', () => {
    const text =
      'AI Disclosure: Uses prebuilt synthetic voice (Charon, never cloned). Keep platform AI disclosure enabled when uploading.';
    const ws = normalizeWorkspace(
      wsWithRun({
        audioVoicePath: 'gemini_tts',
        audioWavBase64: 'AAAA',
        audioVoiceName: 'Charon',
        aiDisclosure: {
          usesAiVisuals: false,
          usesAiVoice: true,
          voiceCloned: false,
          disclosureText: text,
          platformFlags: ['Instagram: Enable "AI Info" label'],
        },
      })
    );
    // 21 Dec: stored text never labelled the disclosed-TTS ceiling,
    // so repair appends it (synthetic, never human; creator 0/2).
    const repaired = ws.reelRuns[0].aiDisclosure.disclosureText;
    assert.ok(repaired.startsWith(text));
    assert.match(repaired, /Disclosed-TTS ceiling: this voice is synthetic TTS, never a human take/);
    assert.match(repaired, /Creator material covers 0\/2 scene\(s\)/);
    assert.equal(ws.reelRuns[0].aiDisclosure.usesAiVoice, true);
    // Idempotent: ceiling present => second normalize leaves it alone.
    const ws2 = normalizeWorkspace(ws);
    assert.equal(ws2.reelRuns[0].aiDisclosure.disclosureText, repaired);
  });

  it('marks guided take stale when the script no longer matches its hash', () => {
    const ws = normalizeWorkspace(
      wsWithRun({
        guidedTake: { takeId: 'take-1', scriptHash: scriptHashForLines(['Old line.', 'Line two.']), status: 'current' },
      })
    );
    assert.equal((ws.reelRuns[0] as { guidedTake?: { status?: string } }).guidedTake?.status, 'stale');
    const ws2 = normalizeWorkspace(
      wsWithRun({
        guidedTake: { takeId: 'take-1', scriptHash: scriptHashForLines(['Line one.', 'Line two.']), status: 'stale' },
      })
    );
    assert.equal((ws2.reelRuns[0] as { guidedTake?: { status?: string } }).guidedTake?.status, 'current');
  });
});

describe('batch27c trial slice (store persistence)', () => {
  const trialRecord = () => {
    const plan = planFirst3sTrial(
      [
        { id: 'anchor', label: 'Anchor', hookDescription: 'hook a', approvalStatus: 'approved', licenceStatus: 'cleared' },
        { id: 'stake', label: 'Stake', hookDescription: 'hook b', approvalStatus: 'approved', licenceStatus: 'cleared' },
      ],
      ['finance'],
      { anchorVariantId: 'anchor' },
    );
    return buildPersistedTrialRecord({
      id: 'trial-store-1',
      savedAtISO: '2026-12-16T14:00:00.000Z',
      plan,
      results: [{
        cellId: plan.cells[0].cellId,
        postedAtISO: '2026-12-16T13:30:00.000Z',
        platform: 'instagram-trial',
        impressions: 1000,
        stayedPast3s: 500,
        quotaCallsActual: 2,
        recordedBy: 'operator',
      }],
    });
  };
  const bareWs = (over: Record<string, unknown> = {}): CreatorWorkspace =>
    ({
      id: 'creator_workspace',
      materials: [],
      voiceProfile: {},
      reelRuns: [],
      outcomes: [],
      auditLog: [],
      ...over,
    }) as unknown as CreatorWorkspace;

  it('append validates, dedupes by id, and leaves approval/posting untouched', () => {
    const ws = bareWs();
    const first = appendTrialRecordToWorkspace(ws, JSON.parse(JSON.stringify(trialRecord())));
    assert.equal(first.deduped, false);
    assert.equal(ws.first3sTrialRecords?.length, 1);
    assert.equal(ws.first3sTrialRecords?.[0].results[0].impressions, 1000);
    const again = appendTrialRecordToWorkspace(ws, JSON.parse(JSON.stringify(trialRecord())));
    assert.equal(again.deduped, true);
    assert.equal(ws.first3sTrialRecords?.length, 1);
    assert.equal(ws.autoPublishEnabled, undefined, 'trial save does not touch publishing state');
  });

  it('unvalidated payloads are refused and nothing is appended', () => {
    const ws = bareWs();
    assert.throws(() => appendTrialRecordToWorkspace(ws, { junk: true }), /could not be validated/);
    const tampered = JSON.parse(JSON.stringify(trialRecord()));
    tampered.results[0].stayedPast3s = 5000; // exceeds impressions
    assert.throws(() => appendTrialRecordToWorkspace(ws, tampered), /could not be validated/);
    assert.equal(ws.first3sTrialRecords, undefined);
  });

  it('normalizeWorkspace sanitises stored records; absent field stays absent', () => {
    const record = trialRecord();
    const stored = JSON.parse(JSON.stringify(record));
    stored.quotaCallsSpent = 999;
    stored.results.push({ ...stored.results[0], cellId: 'ghost__finance__r1' });
    const ws = normalizeWorkspace(bareWs({ first3sTrialRecords: [stored, { junk: true }] }));
    assert.equal(ws.first3sTrialRecords?.length, 1);
    assert.equal(ws.first3sTrialRecords?.[0].results.length, 1);
    assert.equal(ws.first3sTrialRecords?.[0].quotaCallsSpent, 2, 'quota recomputed, tamper dropped');
    const bare = normalizeWorkspace(bareWs());
    assert.equal(bare.first3sTrialRecords, undefined, 'no invented trial records on old workspaces');
    const corruptOnly = normalizeWorkspace(bareWs({ first3sTrialRecords: [{ junk: true }] }));
    assert.equal(corruptOnly.first3sTrialRecords, undefined);
  });
});
