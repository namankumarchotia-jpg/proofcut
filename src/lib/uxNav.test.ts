import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AGENCY_STEPS,
  HOME_ACTIONS,
  NAV_TABS,
  PRODUCTION_SUBTABS,
  UPLOAD_STEPS,
  agencyStep,
  countDraftsWaiting,
  plainError,
  plainSetupSummary,
  productionSubTab,
  uploadStep,
} from './uxNav';
import type { SetupServiceCheck } from '../types/studio';

describe('plain-language navigation', () => {
  it('keeps every internal tab id, with a plain label and subtitle', () => {
    assert.deepEqual(
      NAV_TABS.map((t) => t.id),
      ['overview', 'studio', 'production', 'voice', 'runs', 'setup', 'brief']
    );
    for (const tab of NAV_TABS) {
      assert.ok(tab.label.length > 0 && !tab.label.includes('& Handover'));
      assert.ok(tab.subtitle.length > 10, `${tab.id} needs a what-this-does line`);
    }
    assert.equal(NAV_TABS[0].label, 'Home');
  });

  it('home actions deep-link to the four core jobs in one click', () => {
    assert.equal(HOME_ACTIONS.length, 4);
    const byId = Object.fromEntries(HOME_ACTIONS.map((a) => [a.id, a]));
    assert.deepEqual([byId.topic.tab, byId.topic.subTab], ['studio', undefined]);
    assert.deepEqual([byId.upload.tab, byId.upload.subTab], ['production', 'upload']);
    assert.deepEqual([byId.agency.tab, byId.agency.subTab], ['production', 'agency']);
    assert.deepEqual([byId.media.tab, byId.media.subTab], ['production', 'sources']);
    for (const action of HOME_ACTIONS) {
      assert.ok(action.example.startsWith('Example:'), action.id);
      if (action.subTab) assert.ok(productionSubTab(action.subTab).label.length > 0);
    }
  });

  it('production sub-tabs lead with the jobs, not the batch queue', () => {
    assert.deepEqual(
      PRODUCTION_SUBTABS.map((t) => t.id),
      ['upload', 'agency', 'sources', 'batch', 'reframe', 'brand', 'schedule']
    );
    assert.match(productionSubTab('upload').label, /Turn my video/);
    assert.match(productionSubTab('agency').label, /client/);
  });
});

describe('drafts waiting for approval', () => {
  const ws = (over: Record<string, unknown>) =>
    ({ reelRuns: [], uploadReels: [], agencyClipDrafts: [], ...over }) as never;

  it('counts pending drafts across topic, upload and agency pipelines', () => {
    const waiting = countDraftsWaiting(
      ws({
        reelRuns: [
          { approvalStatus: 'pending_creator_approval' },
          { approvalStatus: 'approved_ready_to_post' },
          { approvalStatus: 'blocked_failed_critique' },
        ],
        uploadReels: [{ status: 'pending_approval' }, { status: 'approved' }],
        agencyClipDrafts: [
          { status: 'pending_internal_approval' },
          { status: 'pending_client_approval' },
          { status: 'clip_plan' },
        ],
      })
    );
    assert.deepEqual(
      [waiting.topicReels, waiting.uploads, waiting.agencyClips, waiting.total],
      [1, 1, 2, 4]
    );
    assert.deepEqual(waiting.target, { tab: 'production', subTab: 'upload' });
  });

  it('is zero and points at Create when nothing waits', () => {
    const waiting = countDraftsWaiting(ws({}));
    assert.equal(waiting.total, 0);
    assert.deepEqual(waiting.target, { tab: 'studio' });
  });
});

describe('guided steps', () => {
  it('upload steps advance add -> style -> approve', () => {
    assert.equal(uploadStep({ hasFile: false, hasDraft: false }), 1);
    assert.equal(uploadStep({ hasFile: true, hasDraft: false }), 2);
    assert.equal(uploadStep({ hasFile: true, hasDraft: true }), 3);
    assert.equal(UPLOAD_STEPS.length, 3);
  });

  it('agency steps advance client -> moment -> approve', () => {
    assert.equal(agencyStep({ clientCount: 0, libraryCount: 0, clipCount: 0 }), 1);
    assert.equal(agencyStep({ clientCount: 1, libraryCount: 0, clipCount: 0 }), 2);
    assert.equal(agencyStep({ clientCount: 1, libraryCount: 2, clipCount: 0 }), 3);
    assert.equal(agencyStep({ clientCount: 1, libraryCount: 2, clipCount: 1 }), 3);
    assert.equal(AGENCY_STEPS.length, 3);
  });
});

describe('plain setup summary', () => {
  const check = (over: Partial<SetupServiceCheck>): SetupServiceCheck =>
    ({
      id: 'x',
      name: 'X',
      category: 'model',
      status: 'Working',
      checkedAt: '2026-12-08',
      detail: '',
      ...over,
    }) as SetupServiceCheck;

  it('says Ready when AI writing works, naming what works', () => {
    const groups = plainSetupSummary([check({ id: 'groq', name: 'Groq' })]);
    const ai = groups.find((g) => g.id === 'ai')!;
    assert.equal(ai.summary, 'Ready');
    assert.match(ai.detail, /Groq/);
  });

  it('names the exact secret to add, never a value', () => {
    const groups = plainSetupSummary([
      check({ status: 'Needs key', name: 'Cloudflare', missingRequirement: 'CLOUDFLARE_API_TOKEN' }),
    ]);
    const ai = groups.find((g) => g.id === 'ai')!;
    assert.equal(ai.summary, 'Needs a free key');
    assert.match(ai.detail, /CLOUDFLARE_API_TOKEN/);
    assert.match(ai.detail, /AI Studio Secrets/);
  });

  it('empty checks are honest, not Ready', () => {
    for (const group of plainSetupSummary([])) assert.equal(group.summary, 'Not checked yet');
  });
});

describe('plain errors', () => {
  it('quota, key and network errors say what to do next', () => {
    assert.match(plainError('HTTP 429 quota exceeded'), /free AI limit/);
    assert.match(plainError('401 invalid api key'), /Settings & connections/);
    assert.match(plainError('Failed to fetch'), /connection dropped/);
    assert.match(plainError(''), /Try again/);
  });

  it('unknown errors pass through unchanged', () => {
    assert.equal(plainError('Segment end must be after start.'), 'Segment end must be after start.');
  });
});
