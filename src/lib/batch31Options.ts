// Batch 31 lane D strict guards — batch32 deduped onto source.
//
// Batch31 built these as wrappers around legacy modules whose
// defects were probed (docs/batch31-new-options.md). Batch32 fixed
// the defects AT SOURCE (agencyClients, inboxTriage,
// groundingPolicy, seamLint), so each guard here is now a thin
// verdict-shaped adapter over the fixed source function — no
// duplicated regex/validation logic to drift. The strict layer
// keeps only what is genuinely stricter than the record-level
// source: fresh-intake blocks (expired/revoked authorization cannot
// be recorded as a new permission) and block-with-reasons verdicts.
//
// Contract unchanged: corrupt / unmeasured / ambiguous input FAILS
// CLOSED. Nothing here calls a provider, posts, approves, or clears
// rights; approval and licence honesty stay with the human and the
// existing gates (personalMode licence gate: agency-block /
// personal-warn, batch32).

import {
  auditCsvFilename,
  checkAuthorization,
  decideAgencyClip,
  isRealIsoDate,
  validateAgencyClientInput,
  validateClipSegment,
} from './agencyClients';
import {
  inboxDraftBlockReasons,
  runDeterministicInboxTriage,
  sortInboxQueue,
} from './inboxTriage';
import {
  GROUNDING_RATE_LIMIT_COOLDOWN_MS,
  buildGroundingRunRecord,
  classifyGrounding429,
  decideGroundingFromProbe,
  groundingRunRecordProblems,
  sanitizeRetryAfterSec,
  type Grounding429Verdict,
  type GroundingProbeEntry,
} from './groundingPolicy';
import {
  hasNegatedSeamCue,
  isKnownVisualType,
  seamPlan,
  type SeamPlan,
  type SeamScene,
} from './seamLint';

export { isRealIsoDate };

export type StrictVerdict = 'pass' | 'warn' | 'block';

export interface StrictResult<T> {
  verdict: StrictVerdict;
  /** Why it blocked (empty unless verdict === 'block'). */
  reasons: string[];
  /** Disclosed non-blocking problems / unmeasured parts. */
  warnings: string[];
  /** Present only when the guard produced a trustworthy value. */
  value: T | null;
}

const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// ---------------------------------------------------------------------------
// Option 1 — strict agency approval / authorization / segment integrity.
// Source now fails closed on unknown status/actor/action, invalid
// clock, substring/string platforms, Feb-31 expiry, and coerced or
// NaN segment numbers; these adapters only shape the verdict.
// ---------------------------------------------------------------------------

export function strictAgencyDecision(input: {
  status: unknown; actor: unknown; action: unknown;
}): StrictResult<{ status: string }> {
  const result = decideAgencyClip(
    { status: input?.status } as never,
    input?.actor as never,
    input?.action as never,
  );
  if (!result.ok || !result.status) return block([result.error ?? 'Decision refused.']);
  return pass({ status: result.status });
}

export function strictAgencyAuthorization(
  client: unknown,
  platform: unknown,
  now: unknown,
): StrictResult<{ state: string; expiresAt: string }> {
  const result = checkAuthorization(client as never, platform as never, now as Date);
  if (!result.ok) return block([result.error ?? `Authorization state: ${result.state}.`]);
  return pass({ state: result.state, expiresAt: result.expiresAt ?? '' });
}

export function strictClipSegment(
  startSec: unknown,
  endSec: unknown,
  knownDurationSec?: unknown,
): StrictResult<{ startSec: number; endSec: number; durationSec: number }> {
  const result = validateClipSegment(
    startSec, endSec, (knownDurationSec ?? null) as number | null,
  );
  if (!result.ok || result.startSec == null || result.endSec == null || result.durationSec == null) {
    return block([result.error ?? 'Segment refused.']);
  }
  return pass(
    { startSec: result.startSec, endSec: result.endSec, durationSec: result.durationSec },
    result.warnings,
  );
}

// ---------------------------------------------------------------------------
// Option 2 — strict agency client intake + audit filename hygiene.
// Source validation refuses Feb-31/expired dates, junk attestation
// or revocation timestamps, fake-host identity, and junk platforms.
// Fresh intake is stricter than record update in one way: a revoked
// authorization may round-trip through the client PUT for audit,
// but it can never be recorded as a NEW permission here.
// ---------------------------------------------------------------------------

export interface StrictAgencyClient {
  name: string;
  youtubeChannel?: string;
  instagramHandle?: string;
  campaignName: string;
  authorization: {
    authorisedBy: string;
    platforms: string[];
    expiresAt: string;
    attestedAt: string;
  } | null;
}

export function strictAgencyClientIntake(
  input: unknown,
  nowIso: unknown,
): StrictResult<StrictAgencyClient> {
  if (!isRecord(input)) return block(['Client intake is not an object.']);
  const auth = isRecord(input.authorization) ? input.authorization : null;
  if (auth && auth.revokedAt !== undefined && auth.revokedAt !== null && auth.revokedAt !== '') {
    return block([
      'This authorization is recorded as revoked — it cannot authorise new clipping. ' +
      'Record a fresh authorization from the creator instead.',
    ]);
  }
  const result = validateAgencyClientInput(input as never, nowIso as string);
  if (!result.ok || !result.client) return block(result.errors, result.warnings);
  const client = result.client;
  return pass(
    {
      name: client.name,
      youtubeChannel: client.youtubeChannel,
      instagramHandle: client.instagramHandle,
      campaignName: client.campaignName,
      // Fresh intake attests now; a supplied historical attestedAt
      // belongs to the update round-trip, not a new permission.
      authorization: client.authorization
        ? {
            authorisedBy: client.authorization.authorisedBy,
            platforms: [...client.authorization.platforms],
            expiresAt: client.authorization.expiresAt,
            attestedAt: nowIso as string,
          }
        : null,
    },
    result.warnings,
  );
}

/** Audit CSV filename with both segments sanitised (no path separators). */
export function strictAuditCsvFilename(workspaceId: unknown, dateIso: unknown): string {
  return auditCsvFilename(workspaceId as string, dateIso as string);
}

// ---------------------------------------------------------------------------
// Option 3 — strict inbox draft + triage + queue order.
// Source draft guard blocks with reasons, triage scans the full
// message (joiner/bidi variants, disclosed cap), and the queue puts
// safety first regardless of status.
// ---------------------------------------------------------------------------

export function strictInboxDraft(draft: unknown): StrictResult<{ safeDraft: string }> {
  const reasons = inboxDraftBlockReasons(draft);
  if (reasons.length) return block(reasons);
  return pass({ safeDraft: (draft as string).trim() });
}

export interface StrictTriage {
  category: string;
  safetyFlag: string;
  aiDraftBlocked: boolean;
  triageReasoning: string;
}

export function strictInboxTriage(rawText: unknown, channel: unknown): StrictResult<StrictTriage> {
  if (typeof rawText !== 'string') {
    return block(['Inbox message is not text — route to the creator, do not draft.']);
  }
  const r = runDeterministicInboxTriage(rawText, channel as never);
  const value: StrictTriage = {
    category: r.category, safetyFlag: r.safetyFlag,
    aiDraftBlocked: r.aiDraftBlocked, triageReasoning: r.triageReasoning,
  };
  const warnings = r.warnings ?? [];
  if (r.aiDraftBlocked) {
    return { verdict: 'block', reasons: [r.triageReasoning], warnings, value };
  }
  return pass(value, warnings);
}

export interface StrictInboxItem {
  category?: unknown;
  status?: unknown;
  receivedAt?: unknown;
  [k: string]: unknown;
}

/** Safety first regardless of status; corrupt timestamps sink, disclosed. */
export function strictInboxQueueOrder<T extends StrictInboxItem>(
  items: T[],
): StrictResult<T[]> {
  if (!Array.isArray(items)) return block(['Inbox queue is not a list.']);
  const warnings: string[] = [];
  for (const item of items) {
    const t = typeof item?.receivedAt === 'string' ? Date.parse(item.receivedAt) : NaN;
    if (!Number.isFinite(t)) {
      warnings.push('An inbox item has an unparseable receivedAt — sorted last in its band.');
    }
  }
  return pass(sortInboxQueue(items as never) as unknown as T[], [...new Set(warnings)]);
}

// ---------------------------------------------------------------------------
// Option 4 — strict grounding quota decision (zero-quota honesty).
// Source decideGroundingFromProbe fails closed on NaN counts/caps,
// corrupt or future-dated probes, and invalid retry times.
// ---------------------------------------------------------------------------

export interface StrictGroundingDecision {
  useGrounding: boolean;
  reason: string;
  fromCache: boolean;
  /** True whenever grounding will not run: claims stay unverified. */
  factsNotSearchVerified: boolean;
}

export function strictGroundingDecision(input: {
  callsThisRun: unknown;
  capPerRun?: unknown;
  probe?: GroundingProbeEntry | null;
  nowMs: unknown;
}): StrictResult<StrictGroundingDecision> {
  if (typeof input?.nowMs !== 'number' || !Number.isFinite(input.nowMs)) {
    return block(['Clock reading is unmeasured — grounding decision cannot be made; run ungrounded.']);
  }
  const warnings: string[] = [];
  if (typeof input.callsThisRun !== 'number' ||
      !Number.isInteger(input.callsThisRun) || input.callsThisRun < 0) {
    warnings.push('callsThisRun was not a non-negative integer.');
  }
  if (input.capPerRun !== undefined &&
      (typeof input.capPerRun !== 'number' ||
       !Number.isInteger(input.capPerRun) || input.capPerRun < 0)) {
    warnings.push('capPerRun was not a non-negative integer.');
  }
  const probe = input.probe ?? null;
  if (probe && typeof probe.probedAt === 'string' &&
      Date.parse(probe.probedAt) > input.nowMs + 5 * 60 * 1000) {
    warnings.push('Future-dated probe ignored, not treated as available.');
  }
  if (probe?.status === 'rate_limited_now' &&
      !(typeof probe.retryNotBefore === 'string' &&
        Number.isFinite(Date.parse(probe.retryNotBefore)))) {
    warnings.push('retryNotBefore missing/unparseable.');
  }
  const d = decideGroundingFromProbe({
    callsThisRun: input.callsThisRun,
    capPerRun: input.capPerRun,
    probe,
    nowMs: input.nowMs,
  });
  return pass(
    {
      useGrounding: d.useGrounding,
      reason: d.reason,
      fromCache: d.fromCache,
      factsNotSearchVerified: !d.useGrounding,
    },
    warnings,
  );
}

/** Sanitise a 429 verdict's retry delay: finite, 1s..1h, else disclosed default. */
export function strictGrounding429(input: {
  retryAfterSec?: unknown; detail: unknown;
}): StrictResult<Grounding429Verdict & { retryAfterSec?: number }> {
  if (typeof input?.detail !== 'string') {
    return block(['429 detail is not text — treated as quota, no retry.']);
  }
  const verdict = classifyGrounding429({
    detail: input.detail,
    retryAfterSec: input.retryAfterSec as number | undefined,
  });
  if (verdict.kind !== 'per_minute') return pass(verdict);
  if (sanitizeRetryAfterSec(input.retryAfterSec) !== undefined) return pass(verdict);
  return pass(
    { ...verdict, retryAfterSec: GROUNDING_RATE_LIMIT_COOLDOWN_MS / 1000 },
    [`retryAfterSec ${JSON.stringify(input.retryAfterSec)} is missing/out of range — using disclosed ${GROUNDING_RATE_LIMIT_COOLDOWN_MS / 1000}s cooldown, never an immediate retry.`],
  );
}

export function strictGroundingRunRecord(input: {
  status: unknown; reason: unknown; callsMade: unknown; callsCap?: unknown;
  cachedResult?: unknown;
}): StrictResult<{ status: string; callsMade: number; callsCap: number; factsNotSearchVerified: boolean }> {
  const problems = groundingRunRecordProblems(input ?? ({} as never));
  if (problems.length) return block(problems);
  const record = buildGroundingRunRecord({
    status: input.status as never,
    reason: input.reason as string,
    callsMade: input.callsMade as number,
    callsCap: input.callsCap as number | undefined,
    cachedResult: input.cachedResult === true,
  });
  return pass({
    status: record.status,
    callsMade: record.callsMade,
    callsCap: record.callsCap,
    factsNotSearchVerified: record.factsNotSearchVerified,
  });
}

// ---------------------------------------------------------------------------
// Option 5 — strict seam plan (talking-head J/L-cut honesty).
// Source seamPlan honours negated cues, marks unknown/corrupt seams
// needs_review, and caps overlap below the shorter scene; this
// adapter adds the disclosed warnings and blocks a non-list input.
// ---------------------------------------------------------------------------

export interface StrictSeamPlanEntry extends Omit<SeamPlan, 'type'> {
  type: SeamPlan['type'];
}

export function strictSeamPlan(scenes: unknown): StrictResult<StrictSeamPlanEntry[]> {
  if (!Array.isArray(scenes)) return block(['Scene list is not a list — seams unmeasured.']);
  const reasons: string[] = [];
  const warnings: string[] = [];
  scenes.forEach((raw, i) => {
    if (!isRecord(raw)) { reasons.push(`Scene ${i + 1} is corrupt (not an object).`); return; }
    if (typeof raw.durationSec !== 'number' || !Number.isFinite(raw.durationSec) ||
        raw.durationSec <= 0) {
      reasons.push(`Scene ${i + 1} duration is unmeasured/corrupt (${JSON.stringify(raw.durationSec)}) — overlap cannot be planned.`);
    }
    if (typeof raw.visualSourceType !== 'string' || !raw.visualSourceType.trim()) {
      reasons.push(`Scene ${i + 1} visual source type is missing — seam cannot be judged.`);
    }
    if (raw.soundCue !== undefined && typeof raw.soundCue !== 'string') {
      reasons.push(`Scene ${i + 1} sound cue is not text.`);
    }
    if (raw.voiceoverLine !== undefined && typeof raw.voiceoverLine !== 'string') {
      reasons.push(`Scene ${i + 1} voiceover line is not text.`);
    }
    if (typeof raw.soundCue === 'string' && hasNegatedSeamCue(raw.soundCue)) {
      warnings.push(`Scene ${i + 1} cue negates cover/overlap ("${raw.soundCue}") — treated as no cover planned.`);
    }
  });
  if (reasons.length) return block(reasons, warnings);

  const entries = seamPlan(scenes as SeamScene[]);
  entries.forEach((plan) => {
    const prev = scenes[plan.seamIndex - 1] as SeamScene;
    const cur = scenes[plan.seamIndex] as SeamScene;
    if (!isKnownVisualType(prev) || !isKnownVisualType(cur)) {
      warnings.push(
        `Seam ${plan.seamIndex}: unknown visual type (${prev.visualSourceType} -> ${cur.visualSourceType}) — needs human review, not a hard-cut pass.`,
      );
    }
    const shorter = Math.min(prev.durationSec, cur.durationSec);
    if (plan.audioOverlapSec > 0 && plan.audioOverlapSec >= shorter * 0.5) {
      warnings.push(
        `Seam ${plan.seamIndex}: overlap capped at ${plan.audioOverlapSec}s (half the shorter ${shorter}s scene) instead of an invented longer overlap.`,
      );
    }
  });
  return pass(entries, [...new Set(warnings)]);
}
