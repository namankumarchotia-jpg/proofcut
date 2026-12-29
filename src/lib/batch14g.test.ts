import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { selectLatestDraft } from '../components/LatestDraftEntry.tsx';
import type { AgencyClipDraftRecord, ReelRun, UploadReelRecord } from '../types/studio';

// Batch 14 lane G — autodraft access parity: the latest draft is one tap
// from Home and Create. Pure selection tests + source wiring checks.
// No provider calls, no quota, no live run.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

function run(partial: Partial<ReelRun>): ReelRun {
  return {
    id: 'run-1',
    title: 'Topic draft',
    hook: 'Hook line',
    approvalStatus: 'pending_creator_approval',
    createdAt: '2026-12-14T06:00:00.000Z',
    ...partial,
  } as ReelRun;
}

function upload(partial: Partial<UploadReelRecord>): UploadReelRecord {
  return {
    id: 'upload-1',
    title: 'Upload draft',
    topic: 'upload topic',
    status: 'pending_approval',
    createdAt: '2026-12-14T06:00:00.000Z',
    ...partial,
  } as UploadReelRecord;
}

function agency(partial: Partial<AgencyClipDraftRecord>): AgencyClipDraftRecord {
  return {
    id: 'agency-1',
    topic: 'Client clip draft',
    sourceTitle: 'Client long video',
    status: 'pending_internal_approval',
    createdAt: '2026-12-14T06:00:00.000Z',
    ...partial,
  } as AgencyClipDraftRecord;
}

describe('batch14g latest-draft selection', () => {
  it('newest live draft wins across all three pipelines', () => {
    const latest = selectLatestDraft({
      reelRuns: [run({ id: 'run-old', createdAt: '2026-12-14T06:00:00.000Z' })],
      uploadReels: [upload({ id: 'upload-new', createdAt: '2026-12-14T09:00:00.000Z' })],
      agencyClipDrafts: [agency({ id: 'agency-mid', createdAt: '2026-12-14T07:30:00.000Z' })],
    });
    assert.equal(latest?.kind, 'upload');
    assert.equal(latest?.id, 'upload-new');
  });

  it('array order is not trusted — a newer draft later in the array still wins', () => {
    // e.g. an autodraft appended instead of unshifted must not be buried.
    const latest = selectLatestDraft({
      reelRuns: [
        run({ id: 'run-first-in-array', createdAt: '2026-12-13T06:00:00.000Z' }),
        run({ id: 'run-autodraft', title: 'Full Auto draft', createdAt: '2026-12-14T06:00:00.000Z' }),
      ],
    });
    assert.equal(latest?.id, 'run-autodraft');
    assert.deepEqual(latest?.target, { tab: 'studio', runId: 'run-autodraft' });
  });

  it('finished runs never surface: posted, rejected, passed, cost-stopped', () => {
    const latest = selectLatestDraft({
      reelRuns: [
        run({ id: 'run-posted', approvalStatus: 'posted_manually', createdAt: '2026-12-14T12:00:00.000Z' }),
        run({ id: 'run-rejected', approvalStatus: 'rejected_by_creator', createdAt: '2026-12-14T11:00:00.000Z' }),
        run({ id: 'run-passed', approvalStatus: 'passed_no_reel', createdAt: '2026-12-14T10:00:00.000Z' }),
        run({ id: 'run-stopped', approvalStatus: 'stopped_cost_limit', createdAt: '2026-12-14T09:00:00.000Z' }),
        run({ id: 'run-live', createdAt: '2026-12-14T08:00:00.000Z' }),
      ],
      uploadReels: [upload({ id: 'upload-rejected', status: 'rejected', createdAt: '2026-12-14T12:30:00.000Z' })],
      agencyClipDrafts: [
        agency({ id: 'agency-plan', status: 'clip_plan', createdAt: '2026-12-14T12:45:00.000Z' }),
        agency({ id: 'agency-rejected', status: 'rejected', createdAt: '2026-12-14T12:40:00.000Z' }),
      ],
    });
    assert.equal(latest?.id, 'run-live');
  });

  it('calibration fixture is excluded even when it is the newest record', () => {
    const latest = selectLatestDraft({
      reelRuns: [
        run({ id: 'run-calibration-fail', approvalStatus: 'blocked_failed_critique', createdAt: '2026-12-14T12:00:00.000Z' }),
        run({ id: 'run-real', createdAt: '2026-12-14T06:00:00.000Z' }),
      ],
    });
    assert.equal(latest?.id, 'run-real');
  });

  it('approved-but-not-posted, blocked and rework drafts still count as drafts', () => {
    const blocked = selectLatestDraft({
      reelRuns: [run({ id: 'run-blocked', approvalStatus: 'blocked_failed_lint' })],
    });
    assert.equal(blocked?.id, 'run-blocked');
    assert.match(blocked?.statusLabel ?? '', /Blocked by checks/);

    const approved = selectLatestDraft({
      reelRuns: [run({ id: 'run-approved', approvalStatus: 'approved_ready_to_post' })],
    });
    assert.match(approved?.statusLabel ?? '', /Approved/);

    const rework = selectLatestDraft({
      reelRuns: [],
      uploadReels: [upload({ id: 'upload-rework', status: 'rework_requested' })],
      agencyClipDrafts: [agency({ id: 'agency-rework', status: 'rework_requested', createdAt: '2026-12-13T06:00:00.000Z' })],
    });
    assert.equal(rework?.id, 'upload-rework');
    assert.equal(rework?.statusLabel, 'Changes requested');
  });

  it('approving an old draft does not bury a newer one (no decision-time ranking)', () => {
    const latest = selectLatestDraft({
      reelRuns: [
        run({
          id: 'run-old-approved-today',
          approvalStatus: 'approved_ready_to_post',
          createdAt: '2026-12-10T06:00:00.000Z',
          approvedAt: '2026-12-14T12:00:00.000Z',
        }),
        run({ id: 'run-new-pending', createdAt: '2026-12-14T06:00:00.000Z' }),
      ],
    });
    assert.equal(latest?.id, 'run-new-pending');
  });

  it('no live draft returns null — the honest empty state', () => {
    assert.equal(selectLatestDraft({ reelRuns: [] }), null);
    assert.equal(selectLatestDraft({ reelRuns: [], uploadReels: [], agencyClipDrafts: [] }), null);
    assert.equal(
      selectLatestDraft({ reelRuns: [run({ approvalStatus: 'posted_manually' })] }),
      null,
    );
  });

  it('missing or invalid createdAt sorts oldest, never newest', () => {
    const latest = selectLatestDraft({
      reelRuns: [
        run({ id: 'run-no-date', createdAt: '' }),
        run({ id: 'run-bad-date', createdAt: 'not-a-date' }),
        run({ id: 'run-dated', createdAt: '2026-12-01T06:00:00.000Z' }),
      ],
    });
    assert.equal(latest?.id, 'run-dated');
  });

  it('equal timestamps break ties deterministically: topic before upload before agency', () => {
    const same = '2026-12-14T06:00:00.000Z';
    const latest = selectLatestDraft({
      reelRuns: [run({ id: 'run-tie', createdAt: same })],
      uploadReels: [upload({ id: 'upload-tie', createdAt: same })],
      agencyClipDrafts: [agency({ id: 'agency-tie', createdAt: same })],
    });
    assert.equal(latest?.id, 'run-tie');
  });

  it('one-tap targets: topic opens the exact run, upload/agency open their queue', () => {
    assert.deepEqual(
      selectLatestDraft({ reelRuns: [run({ id: 'r9' })] })?.target,
      { tab: 'studio', runId: 'r9' },
    );
    assert.deepEqual(
      selectLatestDraft({ reelRuns: [], uploadReels: [upload({ id: 'u9' })] })?.target,
      { tab: 'production', subTab: 'upload' },
    );
    assert.deepEqual(
      selectLatestDraft({ reelRuns: [], agencyClipDrafts: [agency({ id: 'a9' })] })?.target,
      { tab: 'production', subTab: 'agency' },
    );
  });

  it('title falls back to hook/topic/source, never blank', () => {
    assert.equal(
      selectLatestDraft({ reelRuns: [run({ title: '  ', hook: 'Hook as title' })] })?.title,
      'Hook as title',
    );
    assert.equal(
      selectLatestDraft({ reelRuns: [], agencyClipDrafts: [agency({ topic: '', sourceTitle: 'Source title' })] })?.title,
      'Source title',
    );
  });
});

describe('batch14g Home/Create wiring', () => {
  it('Home and Create both render the shared latest-draft entry', () => {
    const home = read('src/components/OverviewView.tsx');
    const create = read('src/components/StudioView.tsx');
    assert.match(home, /<LatestDraftEntry/);
    assert.match(home, /selectLatestDraft\(workspace\)/);
    assert.match(create, /<LatestDraftEntry/);
    assert.match(create, /selectLatestDraft\(workspace\)/);
    // Create opens a topic draft in place and routes other pipelines via App.
    assert.match(create, /setSelectedRunId\(draft\.id\)/);
    assert.match(create, /onOpenLatestDraft\?\.\(draft\)/);
    assert.match(read('src/App.tsx'), /onOpenLatestDraft=/);
  });

  it('empty state is honest and the entry stays plain (no AI-template decoration)', () => {
    const entry = read('src/components/LatestDraftEntry.tsx');
    assert.match(entry, /No draft yet/);
    assert.match(entry, /one tap from here/);
    assert.match(entry, /Open latest draft:/);
    assert.doesNotMatch(entry, /gradient|rounded-full|shadow-/);
  });
});
