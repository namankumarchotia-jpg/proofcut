import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { mergeGeneratedRun, readJsonWithBackup, writeJsonAtomic } from './store';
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
});
