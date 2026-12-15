import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildTrialResultFromFields,
  mapRunToCalendarReel,
  parseCalendarInputList,
  parseTrialVariantList,
  trialRecordIdFor,
  type CalendarRunLike,
  type TrialResultFields,
} from './CalendarTrialPanel.tsx';
import {
  planBatchCalendar,
  planFirst3sTrial,
  recordTrialResult,
} from '../lib/batch25Calendar';
import type { ReelScene } from '../types/studio';
import type { StockLicencePickRecord } from '../lib/stockLicenceRecord';

/**
 * Batch 26B — calendar + first-3s trial UI wiring. Logic tests pin
 * the fail-closed run mapping and the explicit-input parsers; source
 * guards pin the honest empty states, labels and no-auto-post copy
 * (uiA11y style). Dry fixtures only; no network/quota/publish.
 */

const scene = (over: Partial<ReelScene> = {}): ReelScene =>
  ({
    sceneNumber: 1,
    durationSec: 3,
    visualSourceType: 'creator_original',
    visualDescription: 'own take',
    onScreenCaption: 'caption',
    voiceoverLine: 'line',
    soundCue: 'none',
    safeZoneNote: 'safe',
    ...over,
  }) as ReelScene;

// Batch 91: audit binds picks to the scene asset, so stock-scene
// fixtures carry visualAssetId 'asset-1' matching the pick fixture;
// unbound picks now read licence unknown (fail-closed).
const pick = (over: Partial<StockLicencePickRecord> = {}): StockLicencePickRecord => ({
  sceneNumber: 1,
  assetId: 'asset-1',
  rung: 'candidate',
  visualSourceType: 'licensed_stock',
  licence: 'CC-BY 4.0',
  licenceUnknown: false,
  commercialAllowed: true,
  nonCommercial: false,
  noDerivatives: false,
  source: 'openverse',
  creatorCredit: 'creator',
  sourcePageUrl: null,
  provenanceNote: 'recorded at pick time',
  ...over,
});

const run = (over: Partial<CalendarRunLike> = {}): CalendarRunLike => ({
  id: 'run-1',
  title: 'Savings reel',
  approvalStatus: 'approved_ready_to_post',
  scenes: [scene()],
  stockLicencePicks: [],
  musicTrack: undefined,
  postedUrl: undefined,
  ...over,
});

const planOpts = { startDateKey: '2026-12-15', timeZone: 'Asia/Kolkata' };

describe('run -> calendar reel mapping (fail-closed gates)', () => {
  it('approved run with no stock/music is ready in the planner', () => {
    const { reel, licenceNote, excludedReason } = mapRunToCalendarReel(run(), { niche: 'finance' });
    assert.equal(excludedReason, null);
    assert.equal(reel?.approvalStatus, 'approved');
    assert.equal(reel?.licenceStatus, 'cleared');
    assert.match(licenceNote, /cleared on recorded evidence/);
    const plan = planBatchCalendar([reel!], planOpts);
    assert.equal(plan.entries[0].readiness, 'ready');
    assert.equal(plan.entries[0].autoPost, false);
    assert.ok(plan.entries[0].manualPostingSteps.every((s) => s.owner === 'human' && s.done === false));
  });

  it('pending approval can only be tentative, never ready', () => {
    const { reel } = mapRunToCalendarReel(run({ approvalStatus: 'pending_creator_approval' }));
    const plan = planBatchCalendar([reel!], planOpts);
    assert.equal(plan.entries[0].readiness, 'tentative-blocked');
    assert.match(plan.entries[0].blockers.join(' '), /approval-pending/);
  });

  it('stock scene without a licence snapshot is licence unknown, not cleared', () => {
    const { reel, licenceNote } = mapRunToCalendarReel(
      run({ scenes: [scene({ visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'asset-1' })], stockLicencePicks: undefined }),
    );
    assert.equal(reel?.licenceStatus, 'unknown');
    assert.match(licenceNote, /Not treated as cleared/);
    const plan = planBatchCalendar([reel!], planOpts);
    assert.equal(plan.entries[0].readiness, 'tentative-blocked');
  });

  it('unknown-licence pick and unknown music licence both fail closed', () => {
    const stock = mapRunToCalendarReel(
      run({
        scenes: [scene({ visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'asset-1' })],
        stockLicencePicks: [pick({ licence: 'licence unknown', licenceUnknown: true, commercialAllowed: false })],
      }),
    );
    assert.equal(stock.reel?.licenceStatus, 'unknown');
    const music = mapRunToCalendarReel(
      run({
        musicTrack: {
          assetId: 'm1', title: 'Track', creatorCredit: 'x', licence: 'licence unknown',
          bpm: null, beatSynced: false, beatSyncNote: '', volumeRatio: 0.5,
        },
      }),
    );
    assert.equal(music.reel?.licenceStatus, 'unknown');
  });

  it('NC/ND and unrecognised licences are pending verification, never cleared', () => {
    const nc = mapRunToCalendarReel(
      run({
        scenes: [scene({ visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'asset-1' })],
        stockLicencePicks: [pick({ licence: 'CC-BY-NC 4.0', commercialAllowed: false, nonCommercial: true })],
      }),
    );
    assert.equal(nc.reel?.licenceStatus, 'pending');
    const unrecognised = mapRunToCalendarReel(
      run({
        musicTrack: {
          assetId: 'm1', title: 'Track', creatorCredit: 'x', licence: 'some library terms',
          bpm: null, beatSynced: false, beatSyncNote: '', volumeRatio: 0.5,
        },
      }),
    );
    assert.equal(unrecognised.reel?.licenceStatus, 'pending');
    const plan = planBatchCalendar([nc.reel!], planOpts);
    assert.equal(plan.entries[0].readiness, 'tentative-blocked');
  });

  it('batch40: duplicate/overlong picks never clear on stored flags', () => {
    const stockScene = scene({ visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'asset-1' });
    // Duplicate picks: restrictive record governs, stored
    // commercialAllowed:true on the proprietary label is ignored.
    const dup = mapRunToCalendarReel(run({
      scenes: [stockScene],
      stockLicencePicks: [
        pick({ licence: 'CC0 1.0', commercialAllowed: true }),
        pick({ licence: 'some library terms', commercialAllowed: true }),
      ],
    }));
    assert.equal(dup.reel?.licenceStatus, 'pending');
    // Overlong label with a restrictive tail rejects as unknown.
    const overlong = mapRunToCalendarReel(run({
      scenes: [stockScene],
      stockLicencePicks: [pick({
        licence: `CC-BY 4.0 ${'x'.repeat(210)} non-commercial use only`,
        commercialAllowed: true,
      })],
    }));
    assert.equal(overlong.reel?.licenceStatus, 'unknown');
  });

  it('commercial-allowed stock + music records clear with the basis named', () => {
    const { reel, licenceNote } = mapRunToCalendarReel(
      run({
        scenes: [scene({ visualSourceType: 'licensed_stock', fallbackRung: 'candidate', visualAssetId: 'asset-1' })],
        stockLicencePicks: [pick()],
        musicTrack: {
          assetId: 'm1', title: 'Track', creatorCredit: 'x', licence: 'CC0 1.0',
          bpm: 120, beatSynced: true, beatSyncNote: '', volumeRatio: 0.5,
        },
      }),
    );
    assert.equal(reel?.licenceStatus, 'cleared');
    assert.match(licenceNote, /1 stock pick\(s\) commercial-allowed/);
    assert.match(licenceNote, /CC0 1\.0/);
  });

  it('rejected runs reach the planner and are refused; blocked/posted runs are excluded with reasons', () => {
    const rejected = mapRunToCalendarReel(run({ approvalStatus: 'rejected_by_creator' }));
    const plan = planBatchCalendar([rejected.reel!], planOpts);
    assert.equal(plan.entries.length, 0);
    assert.match(plan.unscheduled[0].reasons.join(' '), /approval-rejected/);

    for (const status of ['blocked_failed_critique', 'passed_no_reel', 'stopped_cost_limit'] as const) {
      const mapped = mapRunToCalendarReel(run({ approvalStatus: status }));
      assert.equal(mapped.reel, null);
      assert.match(mapped.excludedReason ?? '', new RegExp(status));
    }
    const posted = mapRunToCalendarReel(
      run({ approvalStatus: 'posted_manually', postedUrl: 'https://example.com/reel/1' }),
    );
    assert.equal(posted.reel, null);
    assert.match(posted.excludedReason ?? '', /Already posted manually/);
  });

  it('topic key passes through only when typed; blank stays missing so the planner warns', () => {
    assert.equal(mapRunToCalendarReel(run(), { topicKey: ' index-funds ' }).reel?.topicKey, 'index-funds');
    const { reel } = mapRunToCalendarReel(run(), { topicKey: '  ' });
    assert.equal(reel?.topicKey, undefined);
    const plan = planBatchCalendar([reel!], planOpts);
    assert.match(plan.entries[0].warnings.join(' '), /topic-key-missing/);
  });
});

describe('explicit input parsers (never guess a line into shape)', () => {
  it('parses manual calendar lines and reports invalid ones', () => {
    const { reels, errors } = parseCalendarInputList(
      [
        'Savings reel | approved | cleared | savings',
        'Draft reel | pending | unknown',
        'Broken | maybe | cleared',
        'Also broken | approved',
        '',
      ].join('\n'),
    );
    assert.equal(reels.length, 2);
    assert.equal(reels[0].topicKey, 'savings');
    assert.equal(reels[0].generationState, 'unknown');
    assert.equal(errors.length, 2);
    assert.match(errors[0], /Line 3 skipped/);
    const plan = planBatchCalendar(reels, planOpts);
    assert.equal(plan.summary.ready, 1);
    assert.equal(plan.summary.tentativeBlocked, 1);
  });

  it('empty manual list is an honest empty state, not invented reels', () => {
    assert.deepEqual(parseCalendarInputList('  \n'), { reels: [], errors: [] });
    assert.deepEqual(parseTrialVariantList(''), { variants: [], errors: [] });
  });

  it('parses trial variants; unapproved variant cells come out blocked-gates', () => {
    const { variants, errors } = parseTrialVariantList(
      [
        'Direct stake | Opens on the amount at risk | approved | cleared',
        'Vague tease | Opens on a question | pending | cleared',
        'No hook |  | approved | cleared',
      ].join('\n'),
    );
    assert.equal(variants.length, 2);
    assert.equal(errors.length, 1);
    const plan = planFirst3sTrial(variants, ['finance', 'fitness'], {
      anchorVariantId: variants[0].id,
      quotaBudgetCalls: 10,
    });
    assert.equal(plan.cells.length, 4);
    assert.equal(plan.cells.filter((c) => c.status === 'planned').length, 2);
    assert.equal(plan.cells.filter((c) => c.status === 'blocked-gates').length, 2);
    assert.ok(plan.cells.every((c) => c.autoPost === false));
    assert.match(plan.disclosure, /Uncalibrated/);
  });
});

describe('trial result entry (schema validation, no invented counts)', () => {
  const { variants } = parseTrialVariantList(
    'Direct stake | Opens on the amount | approved | cleared\nSoft open | Opens on a scene | approved | cleared',
  );
  const plan = planFirst3sTrial(variants, ['finance'], { anchorVariantId: variants[0].id });
  const plannedCell = plan.cells.find((c) => c.status === 'planned')!;
  const fields = (over: Partial<TrialResultFields> = {}): TrialResultFields => ({
    cellId: plannedCell.cellId,
    postedAtLocal: '2026-12-15T19:30',
    platform: 'Instagram',
    impressions: '1000',
    stayedPast3s: '620',
    skippedBefore3s: '300',
    saves: '',
    shares: '',
    comments: '',
    quotaCallsActual: '2',
    recordedBy: 'buyer',
    postedUrl: '',
    notes: '',
    ...over,
  });

  it('valid typed counts build a result that records into the ledger', () => {
    const { result, errors } = buildTrialResultFromFields(fields(), plan);
    assert.deepEqual(errors, []);
    assert.equal(result?.impressions, 1000);
    assert.equal(result?.saves, undefined);
    const ledger = recordTrialResult(plan, null, result!);
    assert.equal(ledger.quotaCallsSpent, 2);
    assert.throws(() => recordTrialResult(plan, ledger, result!), /duplicate result/);
  });

  it('blank, fractional and negative counts are errors, never back-filled', () => {
    assert.match(buildTrialResultFromFields(fields({ impressions: '' }), plan).errors.join(' '), /impressions is required/);
    assert.match(buildTrialResultFromFields(fields({ stayedPast3s: '62.5' }), plan).errors.join(' '), /whole-number/);
    assert.match(buildTrialResultFromFields(fields({ quotaCallsActual: '-1' }), plan).errors.join(' '), /whole-number/);
    assert.equal(buildTrialResultFromFields(fields({ impressions: '' }), plan).result, null);
  });

  it('schema rules still bite: stayed > impressions, missing poster/time, bad URL', () => {
    assert.match(
      buildTrialResultFromFields(fields({ stayedPast3s: '1001', skippedBefore3s: '' }), plan).errors.join(' '),
      /stayedPast3s cannot exceed impressions/,
    );
    assert.match(buildTrialResultFromFields(fields({ platform: ' ' }), plan).errors.join(' '), /platform is required/);
    assert.match(buildTrialResultFromFields(fields({ postedAtLocal: '' }), plan).errors.join(' '), /postedAt is required/);
    assert.match(
      buildTrialResultFromFields(fields({ postedUrl: 'http://example.com/x' }), plan).errors.join(' '),
      /https URL/,
    );
  });
});

describe('UI wiring source guards (uiA11y style)', () => {
  const root = join(import.meta.dirname, '..', '..');
  const panel = readFileSync(join(root, 'src/components/CalendarTrialPanel.tsx'), 'utf8');
  const modes = readFileSync(join(root, 'src/components/ModesPanel.tsx'), 'utf8');

  it('ModesPanel mounts the calendar + trial panel with the workspace', () => {
    assert.match(modes, /import \{ CalendarTrialPanel \} from '\.\/CalendarTrialPanel'/);
    assert.match(modes, /<CalendarTrialPanel key=\{workspace\.id\} workspace=\{workspace\} \/>/);
  });

  it('sections are labelled and every key field has a real label', () => {
    assert.match(panel, /aria-labelledby="modes-calendar-title"/);
    assert.match(panel, /aria-labelledby="modes-trial-title"/);
    for (const id of [
      'cal-manual-list', 'cal-start-date', 'cal-timezone', 'cal-posting-times',
      'cal-horizon', 'cal-cooldown', 'cal-daily-budget',
      'trial-variants', 'trial-anchor', 'trial-niches', 'trial-replicates',
      'trial-quota-budget', 'trial-max-cells', 'trial-min-impressions',
      'trial-futility', 'trial-skip-ceiling', 'trial-max-quota',
      'trial-result-cell', 'trial-result-posted-at', 'trial-result-platform',
      'trial-result-impressions', 'trial-result-stayed', 'trial-result-quota',
      'trial-result-recorded-by',
    ]) {
      assert.match(panel, new RegExp(`htmlFor="${id}"`), `label for ${id}`);
      assert.match(panel, new RegExp(`id="${id}"`), `field ${id}`);
    }
    assert.match(panel, /<th key=\{h\} scope="col"/);
  });

  it('honest empty/insufficient states and disclosures are in the copy', () => {
    assert.match(panel, /No reel runs in this workspace yet/);
    assert.match(panel, /No variants yet/);
    assert.match(panel, /No results recorded yet/);
    assert.match(panel, /No planned cells to record/);
    assert.match(panel, /UNCALIBRATED_DISCLOSURE/);
    assert.match(panel, /MANUAL_POSTING_NOTE/);
    assert.match(panel, /session only/i);
    assert.match(panel, /Save recorded results to workspace/);
    assert.match(panel, /Saved trial records/);
    assert.match(panel, /No saved trial records in this workspace yet/);
    assert.match(panel, /sanitizePersistedTrialRecords\(workspace\.first3sTrialRecords\)/);
    assert.match(panel, /saving approved and posted nothing/);
    assert.match(panel, /role="alert"/);
    assert.match(panel, /role="status"/);
  });

  it('never auto-posts, never claims metrics, plain design only', () => {
    assert.doesNotMatch(panel, /auto-?post(s|ing)? (is )?(on|enabled)/i);
    // Batch 27C: the only network call is saving validated trial
    // results to the workspace record — planners stay dry/local.
    assert.doesNotMatch(panel, /[^a-zA-Z]fetch\(/);
    assert.match(panel, /apiFetchJson</);
    assert.match(panel, /first3s-trial-records/);
    assert.equal((panel.match(/apiFetchJson</g) ?? []).length, 1);
    assert.doesNotMatch(panel, /gradient|rounded-full|shadow-/i);
    assert.doesNotMatch(panel, /\[ERROR\]|goldBtn/);
    assert.match(panel, /dry, no quota spent/);
  });
});

describe('batch27c saved trial record id (dedupe snapshot)', () => {
  it('same plan + results give the same id; another result gives a new id', () => {
    const variants = parseTrialVariantList(
      'Anchor hook | Opens on the stake | approved | cleared\nStake hook | Opens on the amount | approved | cleared',
    ).variants;
    const plan = planFirst3sTrial(variants, ['finance'], { anchorVariantId: variants[0].id });
    const fields = (cellId: string): TrialResultFields => ({
      cellId, postedAtLocal: '2026-12-16T19:00', platform: 'Instagram',
      impressions: '1000', stayedPast3s: '500', skippedBefore3s: '450',
      saves: '', shares: '', comments: '', quotaCallsActual: '2',
      recordedBy: 'operator', postedUrl: '', notes: '',
    });
    const r1 = buildTrialResultFromFields(fields(plan.cells[0].cellId), plan).result!;
    const r2 = buildTrialResultFromFields(fields(plan.cells[1].cellId), plan).result!;
    assert.equal(trialRecordIdFor(plan, [r1]), trialRecordIdFor(plan, [{ ...r1 }]));
    assert.notEqual(trialRecordIdFor(plan, [r1]), trialRecordIdFor(plan, [r1, r2]));
    assert.match(trialRecordIdFor(plan, [r1]), /^trial-[0-9a-f]{8}-1cells$/);
  });
});
