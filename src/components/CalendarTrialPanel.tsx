import { useMemo, useState } from 'react';
import type { CreatorWorkspace, ReelRun } from '../types/studio';
import {
  MANUAL_POSTING_NOTE,
  TRIAL_RESULT_SCHEMA,
  UNCALIBRATED_DISCLOSURE,
  buildPersistedTrialRecord,
  compareTrialToAnchor,
  evaluateTrialStopRules,
  planBatchCalendar,
  planFirst3sTrial,
  recordTrialResult,
  sanitizePersistedTrialRecords,
  summarizePersistedTrialRecord,
  validateTrialResult,
  type ApprovalStatus,
  type CalendarPlan,
  type CalendarReel,
  type HookVariant,
  type LicenceStatus,
  type PersistedTrialRecord,
  type TrialLedger,
  type TrialPlan,
  type TrialResult,
} from '../lib/batch25Calendar';
import { apiFetchJson, formatApiErrorForUi } from '../lib/apiClient';
import { auditStockLicencePicks, sanitizeStockLicencePicks } from '../lib/stockLicenceRecord';
import { commercialAllowedForLicence, isLicenceUnknown } from '../lib/licenceRules';

/**
 * Batch 26B — UI wiring for the batch-25 dry planners (calendar +
 * first-3-seconds trial). Both planners are pure: planning here calls
 * no provider, spends no quota and never auto-posts. Calendar reels
 * come from this workspace's real run records (approval + licence
 * read fail-closed from the record) plus an explicit manual list;
 * trial variants/niches/results are explicit buyer input only.
 * Nothing is invented: empty inputs stay empty states, and every
 * estimate carries the uncalibrated disclosure. Batch 27C: recorded
 * results can be saved to the workspace record (validated again
 * server-side, loaded back sanitised below); unsaved results are
 * session only and are labelled as such. Saving approves and posts
 * nothing — posting stays manual.
 */

const inputCls =
  'min-h-11 w-full border border-[#8B93B8] bg-[#E7EAF6] px-2.5 py-1.5 text-sm text-[#171A2E] focus:border-[#B92C14] focus:outline-none';
const labelCls = 'mb-1 block text-xs font-medium text-[#2B3049]';
const primaryBtn =
  'inline-flex min-h-11 items-center gap-1.5 border border-[#B92C14] bg-[#B92C14] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#8F210E] disabled:opacity-40';
const sectionCls = 'space-y-4 border border-[#C6CCE4] bg-[#FFFFFF] p-5';
const noteCls = 'border border-[#8B93B8] bg-[#E7EAF6] p-3 text-xs text-[#171A2E]';
const errorCls = 'border border-[#991B1B] bg-[#FDECEA] p-3 text-xs text-[#991B1B]';

/* ------------------------------------------------------------------ */
/* Pure mapping / parsing helpers (tested in calendarTrialPanel.test)  */
/* ------------------------------------------------------------------ */

export type CalendarRunLike = Pick<
  ReelRun,
  'id' | 'title' | 'approvalStatus' | 'scenes' | 'stockLicencePicks' | 'musicTrack' | 'postedUrl'
>;

export interface MappedCalendarRun {
  /** Null when the run is excluded before planning (see excludedReason). */
  reel: CalendarReel | null;
  approvalNote: string;
  licenceNote: string;
  excludedReason: string | null;
}

/**
 * Read one run record into a calendar reel, fail-closed:
 * - only approved_ready_to_post counts as approved; pending stays
 *   pending (tentative), rejected stays rejected (never scheduled);
 *   blocked / no-reel / cost-stopped / already-posted runs are
 *   excluded with the reason shown, never silently relabelled.
 * - licence is 'cleared' only when every recorded stock pick and the
 *   music track (if any) carry a label licenceRules reads as
 *   commercial-allowed, with no unknown/unrecorded stock scene.
 *   Unknown/unrecorded -> 'unknown'; NC/ND or unrecognised labels ->
 *   'pending' (verify permitted use; never treated as cleared).
 */
export function mapRunToCalendarReel(
  run: CalendarRunLike,
  opts: { niche?: string; topicKey?: string } = {},
): MappedCalendarRun {
  // Sanitise before any read (batch40): flags recompute from the
  // label, duplicate picks resolve to the most restrictive record
  // and overlong labels reject as unknown — stored
  // commercialAllowed is never trusted here. Absent stays absent.
  const picks = run.stockLicencePicks ? sanitizeStockLicencePicks(run.stockLicencePicks) : [];
  const audit = auditStockLicencePicks({
    scenes: run.scenes,
    picks: run.stockLicencePicks ? picks : undefined,
  });
  const musicLicence = run.musicTrack?.licence;
  let licenceStatus: LicenceStatus;
  let licenceNote: string;
  if (audit.unrecordedScenes.length > 0 || audit.unknownLicenceScenes.length > 0) {
    licenceStatus = 'unknown';
    licenceNote = `Licence unknown: ${audit.disclosure}. Not treated as cleared.`;
  } else if (run.musicTrack && isLicenceUnknown(musicLicence)) {
    licenceStatus = 'unknown';
    licenceNote = `Licence unknown: music track "${run.musicTrack.title}" carries no usable licence label. Not treated as cleared.`;
  } else if (
    audit.nonCommercialScenes.length > 0 ||
    audit.noDerivativesScenes.length > 0 ||
    picks.some((p) => !p.commercialAllowed) ||
    (run.musicTrack !== undefined && !commercialAllowedForLicence(musicLicence))
  ) {
    licenceStatus = 'pending';
    licenceNote =
      'Licence pending verification: a recorded licence is non-commercial, no-derivatives, or not ' +
      'recognised as commercial-allowed by the licence rules. Confirm the intended use is permitted ' +
      'and record it before posting; not treated as cleared.';
  } else {
    licenceStatus = 'cleared';
    licenceNote =
      picks.length === 0 && !run.musicTrack
        ? 'Licence cleared on recorded evidence: no stock/third-party scenes and no music track on this run record.'
        : `Licence cleared on recorded evidence: ${picks.length} stock pick(s) commercial-allowed` +
          (run.musicTrack ? `, music licence "${musicLicence}" commercial-allowed.` : ', no music track.');
  }

  const base = {
    id: run.id,
    title: run.title || run.id,
    licenceStatus,
    niche: opts.niche || undefined,
    topicKey: opts.topicKey?.trim() || undefined,
    generationState: (run.scenes.length > 0 ? 'already-generated' : 'unknown') as CalendarReel['generationState'],
  };
  switch (run.approvalStatus) {
    case 'approved_ready_to_post':
      return { reel: { ...base, approvalStatus: 'approved' }, approvalNote: 'Human-approved (approved_ready_to_post).', licenceNote, excludedReason: null };
    case 'pending_creator_approval':
      return { reel: { ...base, approvalStatus: 'pending' }, approvalNote: 'Waiting for human approval — can only be tentative.', licenceNote, excludedReason: null };
    case 'rejected_by_creator':
      return { reel: { ...base, approvalStatus: 'rejected' }, approvalNote: 'Rejected by creator — the planner never schedules it.', licenceNote, excludedReason: null };
    case 'posted_manually':
      return {
        reel: null,
        approvalNote: 'Already posted manually.',
        licenceNote,
        excludedReason: `Already posted manually${run.postedUrl ? ` (${run.postedUrl})` : ''} — not planned again.`,
      };
    default:
      return {
        reel: null,
        approvalNote: `Run status ${run.approvalStatus}.`,
        licenceNote,
        excludedReason: `Run status is ${run.approvalStatus} — resolve or regenerate it before calendar planning; it is not relabelled as pending.`,
      };
  }
}

const APPROVAL_VALUES: ApprovalStatus[] = ['approved', 'pending', 'changes-requested', 'rejected'];
const LICENCE_VALUES: LicenceStatus[] = ['cleared', 'unknown', 'pending', 'blocked', 'expired'];

const slug = (s: string): string =>
  s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';

/**
 * Explicit manual calendar list, one reel per line:
 *   title | approval | licence | topic (optional)
 * Invalid lines are reported and skipped, never guessed into shape.
 */
export function parseCalendarInputList(text: string): { reels: CalendarReel[]; errors: string[] } {
  const reels: CalendarReel[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const [title, approval, licence, topic] = line.split('|').map((p) => p.trim());
    if (!title || !APPROVAL_VALUES.includes(approval as ApprovalStatus) || !LICENCE_VALUES.includes(licence as LicenceStatus)) {
      errors.push(
        `Line ${i + 1} skipped: use "title | ${APPROVAL_VALUES.join('/')} | ${LICENCE_VALUES.join('/')} | topic (optional)" — got "${line}".`,
      );
      return;
    }
    reels.push({
      id: `manual-${slug(title)}-${reels.length + 1}`,
      title,
      approvalStatus: approval as ApprovalStatus,
      licenceStatus: licence as LicenceStatus,
      topicKey: topic || undefined,
      generationState: 'unknown',
    });
  });
  return { reels, errors };
}

/**
 * Explicit trial variants, one per line:
 *   label | first-3s hook description | approval | licence
 */
export function parseTrialVariantList(text: string): { variants: HookVariant[]; errors: string[] } {
  const variants: HookVariant[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const [label, hookDescription, approval, licence] = line.split('|').map((p) => p.trim());
    if (!label || !hookDescription || !APPROVAL_VALUES.includes(approval as ApprovalStatus) || !LICENCE_VALUES.includes(licence as LicenceStatus)) {
      errors.push(
        `Line ${i + 1} skipped: use "label | hook description | ${APPROVAL_VALUES.join('/')} | ${LICENCE_VALUES.join('/')}" — got "${line}".`,
      );
      return;
    }
    variants.push({
      id: `${slug(label)}-${variants.length + 1}`,
      label,
      hookDescription,
      approvalStatus: approval as ApprovalStatus,
      licenceStatus: licence as LicenceStatus,
    });
  });
  return { variants, errors };
}

export interface TrialResultFields {
  cellId: string;
  postedAtLocal: string;
  platform: string;
  impressions: string;
  stayedPast3s: string;
  skippedBefore3s: string;
  saves: string;
  shares: string;
  comments: string;
  quotaCallsActual: string;
  recordedBy: string;
  postedUrl: string;
  notes: string;
}

/**
 * Turn result-entry form fields into a TrialResult and validate it
 * against the plan schema. Counts must be typed integers from the
 * platform analytics — blanks and non-integers are errors, never
 * back-filled or estimated.
 */
export function buildTrialResultFromFields(
  fields: TrialResultFields,
  plan: TrialPlan,
): { result: TrialResult | null; errors: string[] } {
  const errors: string[] = [];
  const parseCount = (name: string, value: string, required: boolean): number | undefined => {
    const v = value.trim();
    if (!v) {
      if (required) errors.push(`${name} is required — type the count the platform showed.`);
      return undefined;
    }
    if (!/^\d+$/.test(v)) {
      errors.push(`${name} must be a whole-number count >= 0, got "${value}".`);
      return undefined;
    }
    return Number(v);
  };
  const impressions = parseCount('impressions', fields.impressions, true);
  const stayedPast3s = parseCount('stayedPast3s', fields.stayedPast3s, true);
  const quotaCallsActual = parseCount('quotaCallsActual', fields.quotaCallsActual, true);
  const skippedBefore3s = parseCount('skippedBefore3s', fields.skippedBefore3s, false);
  const saves = parseCount('saves', fields.saves, false);
  const shares = parseCount('shares', fields.shares, false);
  const comments = parseCount('comments', fields.comments, false);
  const postedAt = fields.postedAtLocal.trim() ? new Date(fields.postedAtLocal) : null;
  if (!postedAt || Number.isNaN(postedAt.getTime())) {
    errors.push('postedAt is required — when the human actually posted this cell.');
  }
  if (errors.length > 0 || impressions === undefined || stayedPast3s === undefined || quotaCallsActual === undefined || !postedAt) {
    return { result: null, errors };
  }
  const result: TrialResult = {
    cellId: fields.cellId,
    postedAtISO: postedAt.toISOString(),
    platform: fields.platform.trim(),
    impressions,
    stayedPast3s,
    skippedBefore3s,
    saves,
    shares,
    comments,
    quotaCallsActual,
    recordedBy: fields.recordedBy.trim(),
    postedUrl: fields.postedUrl.trim() || undefined,
    notes: fields.notes.trim() || undefined,
  };
  const schemaErrors = validateTrialResult(result, plan);
  return schemaErrors.length > 0 ? { result: null, errors: schemaErrors } : { result, errors: [] };
}

/**
 * Deterministic id for a saved trial snapshot: same plan cells +
 * same recorded results re-save as the same record (server dedupes,
 * first snapshot stands); recording another cell makes a new id.
 */
export function trialRecordIdFor(plan: TrialPlan, results: TrialResult[]): string {
  const seed = [
    plan.anchorVariantId,
    ...plan.cells.map((c) => c.cellId),
    ...results.map((r) => `${r.cellId}@${r.postedAtISO}:${r.impressions}/${r.stayedPast3s}`),
  ].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `trial-${(h >>> 0).toString(16).padStart(8, '0')}-${results.length}cells`;
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const todayKey = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const parseOptionalInt = (value: string): number | undefined => {
  const v = value.trim();
  return v === '' ? undefined : Number(v);
};

export function CalendarTrialPanel({ workspace }: { workspace: CreatorWorkspace }) {
  /* ── Calendar state ─────────────────────────────────────────────── */
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const [topicByRun, setTopicByRun] = useState<Record<string, string>>({});
  const [manualList, setManualList] = useState('');
  const [startDate, setStartDate] = useState(todayKey);
  const [timeZone, setTimeZone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
  );
  const [horizonDays, setHorizonDays] = useState('14');
  const [postingTimes, setPostingTimes] = useState('19:00');
  const [cooldownDays, setCooldownDays] = useState('3');
  const [dailyBudget, setDailyBudget] = useState('');
  const [calendarPlan, setCalendarPlan] = useState<CalendarPlan | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Set<string>>(new Set());

  const mappedRuns = useMemo(
    () =>
      workspace.reelRuns.map((run) => ({
        run,
        mapped: mapRunToCalendarReel(run, { niche: workspace.niche, topicKey: topicByRun[run.id] }),
      })),
    [workspace.reelRuns, workspace.niche, topicByRun],
  );
  const manual = useMemo(() => parseCalendarInputList(manualList), [manualList]);
  const selectedReels = [
    ...mappedRuns.filter((m) => m.mapped.reel && !deselected.has(m.run.id)).map((m) => m.mapped.reel!),
    ...manual.reels,
  ];
  const readyCount = selectedReels.filter(
    (r) => r.approvalStatus === 'approved' && r.licenceStatus === 'cleared',
  ).length;

  function handlePlanCalendar() {
    setCalendarError(null);
    try {
      setCalendarPlan(
        planBatchCalendar(selectedReels, {
          startDateKey: startDate,
          timeZone: timeZone.trim(),
          horizonDays: parseOptionalInt(horizonDays),
          postingTimesLocal: postingTimes.split(',').map((t) => t.trim()).filter(Boolean),
          topicCooldownDays: parseOptionalInt(cooldownDays),
          dailyQuotaCallBudget: parseOptionalInt(dailyBudget),
        }),
      );
      setCheckedSteps(new Set());
    } catch (err) {
      setCalendarPlan(null);
      setCalendarError(err instanceof Error ? err.message : 'Calendar planning failed.');
    }
  }

  /* ── Trial state ────────────────────────────────────────────────── */
  const [variantList, setVariantList] = useState('');
  const [nichesText, setNichesText] = useState(workspace.niche || '');
  const [anchorId, setAnchorId] = useState('');
  const [replicates, setReplicates] = useState('1');
  const [quotaBudget, setQuotaBudget] = useState('');
  const [maxCells, setMaxCells] = useState('');
  const [minImpressions, setMinImpressions] = useState('200');
  const [futilityPp, setFutilityPp] = useState('10');
  const [skipCeilingPct, setSkipCeilingPct] = useState('90');
  const [maxQuotaCalls, setMaxQuotaCalls] = useState('');
  const [trialPlan, setTrialPlan] = useState<TrialPlan | null>(null);
  const [trialError, setTrialError] = useState<string | null>(null);
  const [ledger, setLedger] = useState<TrialLedger | null>(null);
  const [resultFields, setResultFields] = useState<TrialResultFields>({
    cellId: '', postedAtLocal: '', platform: '', impressions: '', stayedPast3s: '',
    skippedBefore3s: '', saves: '', shares: '', comments: '', quotaCallsActual: '',
    recordedBy: '', postedUrl: '', notes: '',
  });
  const [resultErrors, setResultErrors] = useState<string[]>([]);
  const [resultNotice, setResultNotice] = useState<string | null>(null);
  // Batch 27C: saved trial records loaded sanitised from the
  // workspace record; corrupt stored results never reach the UI.
  const [savedRecords, setSavedRecords] = useState<PersistedTrialRecord[]>(() =>
    sanitizePersistedTrialRecords(workspace.first3sTrialRecords),
  );
  const [savingRecord, setSavingRecord] = useState(false);
  const [lastSavedRecordId, setLastSavedRecordId] = useState<string | null>(null);

  const parsedVariants = useMemo(() => parseTrialVariantList(variantList), [variantList]);
  const effectiveAnchor =
    parsedVariants.variants.find((v) => v.id === anchorId)?.id ?? parsedVariants.variants[0]?.id ?? '';
  const plannedCells = trialPlan?.cells.filter((c) => c.status === 'planned') ?? [];
  const comparison = trialPlan ? compareTrialToAnchor(trialPlan, ledger?.results ?? []) : null;
  const stopEval = trialPlan ? evaluateTrialStopRules(trialPlan, ledger?.results ?? []) : null;

  function handlePlanTrial() {
    setTrialError(null);
    try {
      const plan = planFirst3sTrial(
        parsedVariants.variants,
        nichesText.split(',').map((n) => n.trim()).filter(Boolean),
        {
          anchorVariantId: effectiveAnchor,
          replicatesPerCell: parseOptionalInt(replicates),
          quotaBudgetCalls: parseOptionalInt(quotaBudget),
          maxCells: parseOptionalInt(maxCells),
          stopRules: {
            minImpressionsPerCell: parseOptionalInt(minImpressions),
            futilityMarginPp: parseOptionalInt(futilityPp),
            skipRateCeiling:
              skipCeilingPct.trim() === '' ? undefined : Number(skipCeilingPct) / 100,
            maxQuotaCalls: parseOptionalInt(maxQuotaCalls) ?? null,
          },
        },
      );
      setTrialPlan(plan);
      setLedger(null);
      setLastSavedRecordId(null);
      setResultErrors([]);
      setResultNotice(null);
      setResultFields((f) => ({ ...f, cellId: plan.cells.find((c) => c.status === 'planned')?.cellId ?? '' }));
    } catch (err) {
      setTrialPlan(null);
      setTrialError(err instanceof Error ? err.message : 'Trial planning failed.');
    }
  }

  function handleRecordResult() {
    if (!trialPlan) return;
    setResultNotice(null);
    const { result, errors } = buildTrialResultFromFields(resultFields, trialPlan);
    if (!result) {
      setResultErrors(errors);
      return;
    }
    try {
      setLedger(recordTrialResult(trialPlan, ledger, result));
      setResultErrors([]);
      setResultNotice(
        `Recorded ${result.cellId} from your typed counts. Not saved yet — use "Save recorded results to workspace" below to persist them. Nothing was posted.`,
      );
    } catch (err) {
      setResultErrors([err instanceof Error ? err.message : 'Result could not be recorded.']);
    }
  }

  async function handleSaveTrialRecord() {
    if (!trialPlan || !ledger || ledger.results.length === 0) return;
    setSavingRecord(true);
    setResultNotice(null);
    try {
      const record = buildPersistedTrialRecord({
        id: trialRecordIdFor(trialPlan, ledger.results),
        savedAtISO: new Date().toISOString(),
        plan: trialPlan,
        results: ledger.results,
      });
      const data = await apiFetchJson<{
        record: PersistedTrialRecord;
        deduped: boolean;
        droppedOldest: boolean;
        workspace: CreatorWorkspace;
      }>(`/api/creators/${workspace.id}/first3s-trial-records`, {
        method: 'POST',
        body: { record },
      });
      setSavedRecords(sanitizePersistedTrialRecords(data.workspace.first3sTrialRecords));
      setLastSavedRecordId(data.record.id);
      setResultErrors([]);
      setResultNotice(
        data.deduped
          ? `Already saved as ${data.record.id} — the first saved snapshot stands, nothing was overwritten.`
          : `Saved ${data.record.results.length} recorded result(s) to this workspace as ${data.record.id}. ` +
              'They reload with the workspace; saving approved and posted nothing.' +
              (data.droppedOldest ? ' The oldest saved trial record was dropped at the storage cap.' : ''),
      );
    } catch (err) {
      setResultErrors([formatApiErrorForUi(err)]);
    } finally {
      setSavingRecord(false);
    }
  }

  const setField = (key: keyof TrialResultFields) => (e: { target: { value: string } }) =>
    setResultFields((f) => ({ ...f, [key]: e.target.value }));

  return (
    <>
      {/* ── 6. Batch calendar ─────────────────────────────────────── */}
      <section className={sectionCls} aria-labelledby="modes-calendar-title">
        <h3 id="modes-calendar-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          6. Batch calendar — plan posting slots, post manually
        </h3>
        <p className="text-sm text-[#454B66]">
          Slots are planned from this workspace&apos;s reel runs plus any reels you list yourself. Only a
          human-approved, licence-cleared reel can be ready; everything else is tentative or refused with
          the reason shown. {MANUAL_POSTING_NOTE}
        </p>

        {workspace.reelRuns.length === 0 ? (
          <p className={noteCls} role="status">
            No reel runs in this workspace yet, so there is nothing approved and licence-cleared to take
            from run state. Generate and approve a reel first, or list reels explicitly below — their
            approval and licence states are taken exactly as you type them.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#454B66]" role="status">
              {selectedReels.length} reel(s) selected for planning, {readyCount} of them approved and
              licence-cleared. The rest can only be tentative or refused — the planner never upgrades a
              gate.
            </p>
            {mappedRuns.map(({ run, mapped }) => (
              <div key={run.id} className="border border-[#C6CCE4] p-3">
                <label className="flex min-h-11 items-start gap-2 text-sm text-[#2B3049]">
                  <input
                    type="checkbox"
                    className="mt-1"
                    disabled={!mapped.reel}
                    checked={Boolean(mapped.reel) && !deselected.has(run.id)}
                    onChange={(e) =>
                      setDeselected((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.delete(run.id);
                        else next.add(run.id);
                        return next;
                      })
                    }
                  />
                  <span>
                    <strong>{run.title || run.id}</strong> — {mapped.approvalNote}
                    <span className="block text-xs text-[#454B66]">{mapped.licenceNote}</span>
                    {mapped.excludedReason && (
                      <span className="block text-xs text-[#991B1B]">{mapped.excludedReason}</span>
                    )}
                  </span>
                </label>
                {mapped.reel && (
                  <div>
                    <label htmlFor={`cal-topic-${run.id}`} className={labelCls}>
                      Topic key for cooldown spacing (blank = spacing cannot be applied, planner warns)
                    </label>
                    <input
                      id={`cal-topic-${run.id}`}
                      className={inputCls}
                      value={topicByRun[run.id] ?? ''}
                      onChange={(e) => setTopicByRun((prev) => ({ ...prev, [run.id]: e.target.value }))}
                      placeholder="e.g. index-funds"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="cal-manual-list" className={labelCls}>
            Extra reels to plan, one per line: title | approval | licence | topic (optional). Approval:
            approved / pending / changes-requested / rejected. Licence: cleared / unknown / pending /
            blocked / expired.
          </label>
          <textarea
            id="cal-manual-list"
            rows={3}
            className={`${inputCls} font-mono text-xs`}
            value={manualList}
            onChange={(e) => setManualList(e.target.value)}
            placeholder="My savings reel | approved | cleared | savings"
          />
          {manual.errors.length > 0 && (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#991B1B]" role="alert">
              {manual.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="cal-start-date" className={labelCls}>Plan start date</label>
            <input id="cal-start-date" type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cal-timezone" className={labelCls}>Timezone (IANA name)</label>
            <input id="cal-timezone" className={inputCls} value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cal-posting-times" className={labelCls}>Posting times, 24h, comma separated</label>
            <input id="cal-posting-times" className={inputCls} value={postingTimes} onChange={(e) => setPostingTimes(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cal-horizon" className={labelCls}>Horizon days</label>
            <input id="cal-horizon" type="number" min="1" className={inputCls} value={horizonDays} onChange={(e) => setHorizonDays(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cal-cooldown" className={labelCls}>Topic cooldown days</label>
            <input id="cal-cooldown" type="number" min="0" className={inputCls} value={cooldownDays} onChange={(e) => setCooldownDays(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cal-daily-budget" className={labelCls}>Daily quota call budget (blank = no cap)</label>
            <input id="cal-daily-budget" type="number" min="0" className={inputCls} value={dailyBudget} onChange={(e) => setDailyBudget(e.target.value)} />
          </div>
        </div>

        <button
          type="button"
          className={primaryBtn}
          disabled={selectedReels.length === 0}
          title={selectedReels.length === 0 ? 'Select a run or list a reel first — an empty calendar is not planned.' : undefined}
          onClick={handlePlanCalendar}
        >
          Plan calendar (dry, no quota spent)
        </button>
        {calendarError && (
          <p className={errorCls} role="alert">{calendarError}</p>
        )}

        {calendarPlan && (
          <div className="space-y-4" role="status">
            <p className="text-sm text-[#171A2E]">
              {calendarPlan.startDateKey} to {calendarPlan.endDateKey} ({calendarPlan.timeZone}):{' '}
              {calendarPlan.summary.ready} ready, {calendarPlan.summary.tentativeBlocked} tentative
              (gate-blocked), {calendarPlan.summary.unscheduled} unscheduled,{' '}
              {calendarPlan.summary.slotsUsed} of {calendarPlan.summary.slotsAvailable} slots used.
              This is a snapshot of the inputs above — re-plan after changing them.
            </p>
            <p className="text-xs text-[#454B66]">
              Quota estimate (planning only): {calendarPlan.quotaTotals.total} call(s) — generation{' '}
              {calendarPlan.quotaTotals.generation}, critique {calendarPlan.quotaTotals.critique},
              vision {calendarPlan.quotaTotals.vision}, tts {calendarPlan.quotaTotals.tts}. Basis:{' '}
              {calendarPlan.quotaTotals.basis}.
            </p>
            {calendarPlan.quotaByGenerationDueDate.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                {calendarPlan.quotaByGenerationDueDate.map((d) => (
                  <li key={d.dateKey}>
                    Generation due {d.dateKey}: {d.estimate.total} estimated call(s) for{' '}
                    {d.reelIds.join(', ')}
                    {d.overDailyBudget === true ? ' — over your daily budget.' : ''}
                    {d.overDailyBudget === null ? ' (no daily budget supplied).' : ''}
                  </li>
                ))}
              </ul>
            )}
            {calendarPlan.entries.map((entry) => (
              <article key={`${entry.reelId}-${entry.dateKey}-${entry.slotIndex}`} className="space-y-2 border border-[#C6CCE4] p-4">
                <h4 className="text-sm font-semibold text-[#171A2E]">
                  {entry.localDateTime} — {entry.title}
                </h4>
                <p className="text-xs text-[#454B66]">
                  {entry.readiness === 'ready'
                    ? 'Ready: approved and licence-cleared. Still posted manually by a human.'
                    : 'Tentative — gate-blocked, do not post until the blockers below are cleared.'}{' '}
                  UTC {entry.utcISO}. Generation state {entry.generationState}
                  {entry.generationDueDateKey ? `, generation due ${entry.generationDueDateKey}` : ''}.
                  Quota estimate {entry.quotaEstimate.total} call(s) ({entry.quotaEstimate.basis}).
                </p>
                {entry.blockers.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 text-xs text-[#991B1B]">
                    {entry.blockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
                {entry.warnings.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                    {entry.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
                <fieldset className="border border-[#C6CCE4] p-3">
                  <legend className="px-1 text-xs font-semibold text-[#171A2E]">
                    Manual posting checklist (session only, ticking posts nothing)
                  </legend>
                  {entry.manualPostingSteps.map((s, i) => {
                    const key = `${entry.reelId}|${entry.dateKey}|${i}`;
                    return (
                      <label key={key} className="flex min-h-11 items-start gap-2 text-sm text-[#2B3049]">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={checkedSteps.has(key)}
                          onChange={(e) =>
                            setCheckedSteps((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(key);
                              else next.delete(key);
                              return next;
                            })
                          }
                        />
                        <span>{s.step} (owner: human)</span>
                      </label>
                    );
                  })}
                </fieldset>
              </article>
            ))}
            {calendarPlan.unscheduled.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-[#171A2E]">Not scheduled</h4>
                <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                  {calendarPlan.unscheduled.map((u, i) => (
                    <li key={i}>{u.title}: {u.reasons.join('; ')}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className={noteCls}>{calendarPlan.manualPostingNote} {calendarPlan.disclosure}</p>
          </div>
        )}
      </section>

      {/* ── 7. First-3-seconds trial ──────────────────────────────── */}
      <section className={sectionCls} aria-labelledby="modes-trial-title">
        <h3 id="modes-trial-title" className="border-b border-[#C6CCE4] pb-2 text-sm font-semibold text-[#171A2E]">
          7. First-3-seconds hook trial — plan cells, record real counts
        </h3>
        <p className="text-sm text-[#454B66]">
          Plan hook variants across niches, post each planned cell manually, then type the counts the
          platform actually showed. No result is estimated or back-filled, and a plan alone proves
          nothing about hook performance. {MANUAL_POSTING_NOTE}
        </p>
        <p className={noteCls}>{UNCALIBRATED_DISCLOSURE}</p>

        <div>
          <label htmlFor="trial-variants" className={labelCls}>
            Hook variants, one per line: label | first-3s hook description | approval | licence. Only
            approved + licence-cleared variants get runnable cells.
          </label>
          <textarea
            id="trial-variants"
            rows={4}
            className={`${inputCls} font-mono text-xs`}
            value={variantList}
            onChange={(e) => setVariantList(e.target.value)}
            placeholder="Direct stake | Opens on the exact amount at risk | approved | cleared"
          />
          {parsedVariants.errors.length > 0 && (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-[#991B1B]" role="alert">
              {parsedVariants.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
          {parsedVariants.variants.length === 0 && (
            <p className="mt-1 text-xs text-[#454B66]" role="status">
              No variants yet — the trial grid stays empty until you list real hook variants with their
              approval and licence states.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="trial-anchor" className={labelCls}>Anchor variant (everything compares to this)</label>
            <select id="trial-anchor" className={inputCls} value={effectiveAnchor} onChange={(e) => setAnchorId(e.target.value)}>
              {parsedVariants.variants.length === 0 && <option value="">List a variant first</option>}
              {parsedVariants.variants.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trial-niches" className={labelCls}>Niches, comma separated</label>
            <input id="trial-niches" className={inputCls} value={nichesText} onChange={(e) => setNichesText(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-replicates" className={labelCls}>Replicates per variant x niche cell</label>
            <input id="trial-replicates" type="number" min="1" className={inputCls} value={replicates} onChange={(e) => setReplicates(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-quota-budget" className={labelCls}>Quota budget in estimated calls (blank = no budget)</label>
            <input id="trial-quota-budget" type="number" min="0" className={inputCls} value={quotaBudget} onChange={(e) => setQuotaBudget(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-max-cells" className={labelCls}>Maximum cells (blank = all)</label>
            <input id="trial-max-cells" type="number" min="1" className={inputCls} value={maxCells} onChange={(e) => setMaxCells(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-min-impressions" className={labelCls}>Stop rule: minimum impressions per cell</label>
            <input id="trial-min-impressions" type="number" min="1" className={inputCls} value={minImpressions} onChange={(e) => setMinImpressions(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-futility" className={labelCls}>Stop rule: futility margin (percentage points behind anchor)</label>
            <input id="trial-futility" type="number" min="0" className={inputCls} value={futilityPp} onChange={(e) => setFutilityPp(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-skip-ceiling" className={labelCls}>Stop rule: skip-rate ceiling (percent)</label>
            <input id="trial-skip-ceiling" type="number" min="1" max="100" className={inputCls} value={skipCeilingPct} onChange={(e) => setSkipCeilingPct(e.target.value)} />
          </div>
          <div>
            <label htmlFor="trial-max-quota" className={labelCls}>Stop rule: max recorded quota calls (blank = plan budget)</label>
            <input id="trial-max-quota" type="number" min="0" className={inputCls} value={maxQuotaCalls} onChange={(e) => setMaxQuotaCalls(e.target.value)} />
          </div>
        </div>

        <button
          type="button"
          className={primaryBtn}
          disabled={parsedVariants.variants.length === 0}
          title={parsedVariants.variants.length === 0 ? 'List at least one hook variant first.' : undefined}
          onClick={handlePlanTrial}
        >
          Plan trial cells (dry, no quota spent)
        </button>
        {trialError && (
          <p className={errorCls} role="alert">{trialError}</p>
        )}

        {trialPlan && (
          <div className="space-y-4" role="status">
            <p className="text-sm text-[#171A2E]">
              {trialPlan.cells.length} cell(s): {plannedCells.length} planned,{' '}
              {trialPlan.cells.filter((c) => c.status === 'blocked-gates').length} blocked by gates,{' '}
              {trialPlan.cells.filter((c) => c.status === 'over-budget').length} over budget
              {trialPlan.droppedByMaxCells > 0
                ? `, ${trialPlan.droppedByMaxCells} dropped by the maximum-cells cap`
                : ''}
              . Anchor: {trialPlan.anchorVariantId}. Niches: {trialPlan.niches.join(', ')}. Snapshot of
              the inputs above — re-plan after changing them (re-planning clears unsaved recorded results; saved records below stay saved).
            </p>
            <p className="text-xs text-[#454B66]">
              Quota budget (planning estimate):{' '}
              {trialPlan.quota.budgetCalls === null
                ? `no budget supplied, so fit is unknown — ${trialPlan.quota.plannedCalls} estimated call(s) planned.`
                : `${trialPlan.quota.plannedCalls} of ${trialPlan.quota.budgetCalls} estimated call(s) planned, ` +
                  `${trialPlan.quota.remainingCalls} remaining, ${trialPlan.quota.overBudgetCalls} over budget; ` +
                  (trialPlan.quota.fitsBudget ? 'fits the budget.' : 'does not fit the budget.')}{' '}
              Basis: {trialPlan.quota.basis}.
            </p>
            <div>
              <h4 className="text-sm font-semibold text-[#171A2E]">Stop rules (uncalibrated planning defaults)</h4>
              <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                <li>Minimum {trialPlan.stopRules.minImpressionsPerCell} impressions per cell before any verdict.</li>
                <li>
                  Quota cap: {trialPlan.stopRules.maxQuotaCalls ?? trialPlan.quota.budgetCalls ?? 'none supplied'} recorded call(s).
                </li>
                <li>Futility: stop when every challenger trails the anchor by at least {trialPlan.stopRules.futilityMarginPp} percentage points at minimum sample.</li>
                <li>Quality: stop when a cell at minimum sample has skip rate above {Math.round(trialPlan.stopRules.skipRateCeiling * 100)}%.</li>
              </ul>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs text-[#2B3049]">
                <caption className="pb-2 text-left text-xs font-semibold text-[#171A2E]">
                  Variant x niche cells in run order. Blocked and over-budget cells must not be run.
                </caption>
                <thead>
                  <tr>
                    {['Order', 'Cell', 'Variant', 'Niche', 'Rep', 'Status', 'Quota est.', 'Cumulative'].map((h) => (
                      <th key={h} scope="col" className="border border-[#C6CCE4] px-2 py-1.5 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {trialPlan.cells.map((cell) => (
                    <tr key={cell.cellId}>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">{cell.runOrder}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5 font-mono">{cell.cellId}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">
                        {cell.hookVariantId}{cell.isAnchor ? ' (anchor)' : ''}
                        {cell.blockers.length > 0 && (
                          <span className="block text-[#991B1B]">{cell.blockers.join('; ')}</span>
                        )}
                      </td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">{cell.niche}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">{cell.replicate}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">{cell.status}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">{cell.quotaEstimate.total}</td>
                      <td className="border border-[#C6CCE4] px-2 py-1.5">{cell.cumulativeQuotaCalls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {plannedCells.length > 0 && (
              <details className="text-xs text-[#454B66]">
                <summary className="min-h-11 cursor-pointer py-2 font-medium text-[#2B3049]">
                  Manual steps for every planned cell
                </summary>
                <ol className="list-decimal space-y-1 pl-5">
                  {plannedCells[0].manualSteps.map((s, i) => (
                    <li key={i}>{s.step} (owner: human)</li>
                  ))}
                </ol>
              </details>
            )}
            <p className={noteCls}>{trialPlan.manualPostingNote} {trialPlan.disclosure}</p>

            {/* Result entry */}
            <div className="space-y-3 border border-[#C6CCE4] p-4">
              <h4 className="text-sm font-semibold text-[#171A2E]">Record a posted cell&apos;s real counts</h4>
              <p className="text-xs text-[#454B66]">
                Schema {TRIAL_RESULT_SCHEMA.version}. Required: {TRIAL_RESULT_SCHEMA.requiredFields.join(', ')}.
                Optional: {TRIAL_RESULT_SCHEMA.optionalFields.join(', ')}. {TRIAL_RESULT_SCHEMA.notes}{' '}
                Recorded results stay in this session until you save them to the workspace below; saving
                persists the validated counts only and posts nothing.
              </p>
              {plannedCells.length === 0 ? (
                <p className={noteCls} role="status">
                  No planned cells to record: every cell is blocked by gates or over budget. Clear the
                  approval/licence gates or raise the budget and re-plan — blocked cells must not be run
                  or recorded.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="trial-result-cell" className={labelCls}>Planned cell</label>
                      <select id="trial-result-cell" className={inputCls} value={resultFields.cellId} onChange={setField('cellId')}>
                        {plannedCells.map((c) => (
                          <option key={c.cellId} value={c.cellId}>{c.runOrder}. {c.cellId}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="trial-result-posted-at" className={labelCls}>Posted at (when the human posted)</label>
                      <input id="trial-result-posted-at" type="datetime-local" className={inputCls} value={resultFields.postedAtLocal} onChange={setField('postedAtLocal')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-platform" className={labelCls}>Platform</label>
                      <input id="trial-result-platform" className={inputCls} value={resultFields.platform} onChange={setField('platform')} placeholder="e.g. Instagram" />
                    </div>
                    <div>
                      <label htmlFor="trial-result-impressions" className={labelCls}>Impressions (count)</label>
                      <input id="trial-result-impressions" type="number" min="0" className={inputCls} value={resultFields.impressions} onChange={setField('impressions')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-stayed" className={labelCls}>Stayed past 3s (count)</label>
                      <input id="trial-result-stayed" type="number" min="0" className={inputCls} value={resultFields.stayedPast3s} onChange={setField('stayedPast3s')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-skipped" className={labelCls}>Skipped before 3s (count, optional)</label>
                      <input id="trial-result-skipped" type="number" min="0" className={inputCls} value={resultFields.skippedBefore3s} onChange={setField('skippedBefore3s')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-saves" className={labelCls}>Saves (optional)</label>
                      <input id="trial-result-saves" type="number" min="0" className={inputCls} value={resultFields.saves} onChange={setField('saves')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-shares" className={labelCls}>Shares (optional)</label>
                      <input id="trial-result-shares" type="number" min="0" className={inputCls} value={resultFields.shares} onChange={setField('shares')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-comments" className={labelCls}>Comments (optional)</label>
                      <input id="trial-result-comments" type="number" min="0" className={inputCls} value={resultFields.comments} onChange={setField('comments')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-quota" className={labelCls}>Actual quota calls this cell consumed</label>
                      <input id="trial-result-quota" type="number" min="0" className={inputCls} value={resultFields.quotaCallsActual} onChange={setField('quotaCallsActual')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-recorded-by" className={labelCls}>Recorded by</label>
                      <input id="trial-result-recorded-by" className={inputCls} value={resultFields.recordedBy} onChange={setField('recordedBy')} />
                    </div>
                    <div>
                      <label htmlFor="trial-result-url" className={labelCls}>Posted URL (https, optional)</label>
                      <input id="trial-result-url" className={inputCls} value={resultFields.postedUrl} onChange={setField('postedUrl')} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="trial-result-notes" className={labelCls}>Notes (optional)</label>
                    <textarea id="trial-result-notes" rows={2} className={inputCls} value={resultFields.notes} onChange={setField('notes')} />
                  </div>
                  <button type="button" className={primaryBtn} onClick={handleRecordResult}>
                    Validate and record result
                  </button>
                </>
              )}
              {resultErrors.length > 0 && (
                <ul className={errorCls} role="alert">
                  {resultErrors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
              {resultNotice && (
                <p className={noteCls} role="status">{resultNotice}</p>
              )}
            </div>

            {/* Recorded results, comparison, stop evaluation */}
            {!ledger || ledger.results.length === 0 ? (
              <p className="text-xs text-[#454B66]" role="status">
                No results recorded yet — no verdict, no stayed-past-3s rate and no stop decision can be
                drawn from the plan alone.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#454B66]" role="status">
                  {ledger.results.length} result(s) recorded, {ledger.quotaCallsSpent}{' '}
                  actual quota call(s) spent.{' '}
                  {lastSavedRecordId
                    ? `Saved to this workspace as ${lastSavedRecordId}; recording more cells and saving again creates a new snapshot.`
                    : 'Not saved yet — they are lost when you leave unless you save them.'}{' '}
                  {ledger.disclosure}
                </p>
                <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                  {ledger.results.map((r) => (
                    <li key={r.cellId}>
                      {r.cellId}: {r.impressions} impressions, {r.stayedPast3s} stayed past 3s
                      {r.skippedBefore3s !== undefined ? `, ${r.skippedBefore3s} skipped before 3s` : ''}{' '}
                      on {r.platform}, posted {r.postedAtISO}, recorded by {r.recordedBy}.
                    </li>
                  ))}
                </ul>
                {comparison && (
                  <div>
                    <h4 className="text-sm font-semibold text-[#171A2E]">
                      Comparison vs anchor (minimum {comparison.minImpressionsPerCell} pooled impressions)
                    </h4>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                      {comparison.variants.map((v) => (
                        <li key={v.hookVariantId}>
                          {v.hookVariantId}{v.isAnchor ? ' (anchor)' : ''}: {v.cellsRecorded} cell(s),{' '}
                          {v.impressions} impressions, stayed rate{' '}
                          {v.stayedRate === null ? 'no data' : `${(v.stayedRate * 100).toFixed(1)}%`}
                          {v.deltaVsAnchorPp !== null
                            ? `, ${v.deltaVsAnchorPp >= 0 ? '+' : ''}${v.deltaVsAnchorPp.toFixed(1)}pp vs anchor`
                            : ''}
                          {' '}— verdict {v.verdict}. {v.note}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {stopEval && (
                  <p className={noteCls} role="status">
                    Stop-rule evaluation: {stopEval.decision} — {stopEval.reasons.join('; ')} (
                    {stopEval.cellsRecorded} of {stopEval.cellsPlanned} planned cells recorded,{' '}
                    {stopEval.quotaCallsSpent} quota calls spent).
                  </p>
                )}
                <button
                  type="button"
                  className={primaryBtn}
                  disabled={savingRecord}
                  onClick={handleSaveTrialRecord}
                >
                  {savingRecord ? 'Saving…' : 'Save recorded results to workspace'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Saved trial records (batch 27C): loaded sanitised from the
            workspace record; comparison/stop recomputed from the
            persisted cells + results, never from a stored verdict. */}
        <div className="space-y-3 border border-[#C6CCE4] p-4">
          <h4 className="text-sm font-semibold text-[#171A2E]">Saved trial records</h4>
          {savedRecords.length === 0 ? (
            <p className="text-xs text-[#454B66]" role="status">
              No saved trial records in this workspace yet. Record a posted cell&apos;s real counts above
              and save them — nothing is created for you, and an unsaved session result is not kept.
            </p>
          ) : (
            savedRecords.map((record) => {
              const summary = summarizePersistedTrialRecord(record);
              return (
                <article key={record.id} className="space-y-2 border border-[#C6CCE4] p-3">
                  <p className="text-xs text-[#2B3049]">
                    <strong>{record.id}</strong> — saved {record.savedAtISO.slice(0, 10)}, anchor{' '}
                    {record.anchorVariantId}, niches {record.niches.join(', ') || 'unrecorded'},{' '}
                    {record.results.length} result(s), {record.quotaCallsSpent} actual quota call(s)
                    recorded. Stop-rule evaluation: {summary.stop.decision} —{' '}
                    {summary.stop.reasons.join('; ')}.
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-[#454B66]">
                    {record.results.map((r) => (
                      <li key={r.cellId}>
                        {r.cellId}: {r.impressions} impressions, {r.stayedPast3s} stayed past 3s
                        {r.skippedBefore3s !== undefined ? `, ${r.skippedBefore3s} skipped before 3s` : ''}{' '}
                        on {r.platform}, posted {r.postedAtISO}, recorded by {r.recordedBy}.
                      </li>
                    ))}
                    {summary.comparison.variants.map((v) => (
                      <li key={v.hookVariantId}>
                        {v.hookVariantId}
                        {v.isAnchor ? ' (anchor)' : ''}: {v.cellsRecorded} cell(s), {v.impressions}{' '}
                        impressions, stayed rate{' '}
                        {v.stayedRate === null ? 'no data' : `${(v.stayedRate * 100).toFixed(1)}%`}
                        {v.deltaVsAnchorPp !== null
                          ? `, ${v.deltaVsAnchorPp >= 0 ? '+' : ''}${v.deltaVsAnchorPp.toFixed(1)}pp vs anchor`
                          : ''}{' '}
                        — verdict {v.verdict}. {v.note}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-[#454B66]">
                    {record.manualPostingNote} {record.disclosure}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </section>
    </>
  );
}
