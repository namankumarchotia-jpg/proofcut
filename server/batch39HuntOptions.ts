// Batch 39 — problem hunt guards + new dry quality options.
// Hunted fresh (not in batches 34-38): humanVoice, personalMode,
// stockLicenceRecord, uploadLicenceAck, costCalculator,
// agencyAuditExport, inboxTriage. Probes were in-memory/temp only;
// no real ledger/store/data touched. Guards only: owners are NOT
// edited here; BATCH39_OWNER_FIXES ranks the source fixes. Dry,
// fail-closed, providerCalls 0, publishes false, licence verbatim
// never cleared, approval gate untouched.
import {
  humanTakeProblems, isEvidencedGuidedTake, scriptHashForLines,
  selectVoiceoverSource,
} from '../src/lib/humanVoice';
import {
  approvalLicenceGateForMode, assetRightsGateForMode, resolveServerMode,
} from '../src/lib/personalMode';
import {
  buildStockLicencePicks, sanitizeStockLicencePicks, sceneNeedsLicenceRecord,
} from '../src/lib/stockLicenceRecord';
import { commercialAllowedForLicence } from '../src/lib/licenceRules';
import { resolveUploadLicenceAck, uploadLicenceAckPlan } from '../src/lib/uploadLicenceAck';
import {
  calculateStageCost, checkCostLimits, computeSpendTotals, isKnownFreeSeat,
  isValidCostAmount, MAX_COST_LIMIT_USD, MAX_GROUNDING_REQUESTS_PER_STAGE,
  MAX_TOKENS_PER_STAGE, resolveModelRate,
} from '../src/lib/costCalculator';
import { agencyAuditCsv } from './agencyAuditExport';
import {
  runDeterministicInboxTriage, sanitizeUntrustedText, validateSafeInboxDraft,
} from '../src/lib/inboxTriage';
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const exactMode = (v: unknown): v is 'personal' | 'agency' => v === 'personal' || v === 'agency';
const figures = (s: string) =>
  [...s.replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));

// 1. humanVoice — batch40 fixed at source: 3-byte/600s/year-2999
// take invalid (size/duration plausibility + format sniff +
// future recordedAt), selectVoiceoverSource({}) invents nothing.
// Still owner-pinned: script hash collides
// ['a\nb'] vs ['a','b'] (stale check false); guided take with
// status 'revoked' + 16-hex "sha256" evidences human voice;
// storage key throws on non-string, keeps traversal/bidi verbatim.
export function strictHumanTake(input: unknown, nowMs: unknown = Date.now()): StrictResult<{
  durationSeconds: number; decodedBytes: number;
}> {
  if (!isRec(input)) return block(['human take is not an object']);
  const problems = humanTakeProblems(input);
  if (problems.length) return block(problems);
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) return block(['clock corrupt — take freshness unmeasured']);
  const recordedMs = Date.parse(input.recordedAt as string);
  if (recordedMs > nowMs + 5 * 60_000) return block(['recordedAt is in the future — take evidence corrupt']);
  const b64 = (input.audioDataUrl as string).split(',')[1] ?? '';
  const decodedBytes = Math.floor((b64.replace(/=+$/, '').length * 3) / 4);
  const duration = input.durationSeconds as number;
  // Even low-bitrate speech is >>500 B/s; a few bytes cannot carry
  // the claimed duration, so the label would be invented.
  if (decodedBytes < 1024 || decodedBytes < duration * 500) {
    return block([`take payload ${decodedBytes}B cannot carry ${duration}s of audio — human-voice claim withheld`]);
  }
  if (input.scriptHash !== undefined
      && (typeof input.scriptHash !== 'string' || !/^script-[0-9a-f]{16}$/.test(input.scriptHash))) {
    return block(['take scriptHash corrupt']);
  }
  if (input.scriptLines !== undefined) {
    if (!Array.isArray(input.scriptLines) || input.scriptLines.length > 200
        || !input.scriptLines.every((l) => cleanText(l, 500) && !(l as string).includes('\n'))) {
      return block(['take scriptLines corrupt/bidi/multi-line — binding unmeasured']);
    }
    if (typeof input.scriptHash === 'string'
        && input.scriptHash !== scriptHashForLines(input.scriptLines as string[])) {
      return block(['take scriptHash does not match its scriptLines']);
    }
  }
  return pass({ durationSeconds: duration, decodedBytes });
}
export function strictVoiceSelection(input: unknown): StrictResult<{ source: string; available: boolean }> {
  if (!isRec(input)) return block(['voice selection input corrupt']);
  for (const f of ['elevenLabsPaid', 'geminiTtsAvailable', 'edgeTtsAvailable'] as const) {
    if (typeof input[f] !== 'boolean') {
      return block([`${f} omitted/corrupt — availability is measured, never assumed available`]);
    }
  }
  if (input.humanTake !== undefined && input.humanTake !== null
      && strictHumanTake(input.humanTake).verdict === 'block') {
    return block(['supplied human take failed strict validation — no fallback claim made for it']);
  }
  const r = selectVoiceoverSource(input as never);
  if (!r.available) return block([r.blockedReason ?? 'no voice source available']);
  return pass({ source: r.source, available: true });
}
export function strictScriptBinding(lines: unknown): StrictResult<{ scriptHash: string; lineCount: number }> {
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 200
      || !lines.every((l) => cleanText(l, 500) && !(l as string).includes('\n'))) {
    return block(['script lines corrupt/empty/bidi/multi-line — hash collision/staleness unmeasured']);
  }
  return pass({ scriptHash: scriptHashForLines(lines as string[]), lineCount: lines.length });
}
export function strictGuidedTakeEvidence(input: unknown): StrictResult<{ evidenced: true }> {
  if (!isRec(input) || !isEvidencedGuidedTake(input as never)) {
    return block(['guided take does not evidence a human voice']);
  }
  if (typeof input.takeSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(input.takeSha256.trim())) {
    return block(['guided take takeSha256 is not a full SHA-256 — evidence withheld']);
  }
  if (input.status !== undefined && input.status !== 'current' && input.status !== 'stale') {
    return block([`guided take status ${String(input.status)} is not current/stale — revoked/failed takes evidence nothing`]);
  }
  if (!cleanText(input.takeId, 128)) return block(['guided take id corrupt/invisible']);
  return pass({ evidenced: true });
}

// 2. personalMode — owner: any mode !== 'agency' ('Agency' typo)
// reads PERSONAL in approval/quality gates (NC note ok:true);
// resolveServerMode trusts truthy strings (isLoopback:'false'
// grants personal to an arbitrary workspace) and empty workspaceId.
export function strictApprovalModeGate(input: unknown): StrictResult<{ ok: boolean; attestationRecorded: boolean }> {
  if (!isRec(input) || !exactMode(input.mode)) {
    return block(['mode corrupt — agency strictness is never lost to a typo']);
  }
  if (input.licenceNote !== undefined && !cleanText(input.licenceNote, 1000)) {
    return block(['licence note corrupt/invisible/oversized']);
  }
  if (input.typedAck !== undefined && typeof input.typedAck !== 'string') return block(['typed ack corrupt']);
  const v = approvalLicenceGateForMode(input.mode, input.licenceNote as string | undefined,
    input.typedAck as string | undefined);
  if (!v.ok) return block(v.blockedReasons, v.warnings);
  return pass({ ok: true, attestationRecorded: v.attestationRecorded }, v.warnings);
}
export function strictAssetRightsGate(input: unknown): StrictResult<{ ok: boolean }> {
  if (!isRec(input) || !exactMode(input.mode)) return block(['mode corrupt — export rights withheld']);
  if (typeof input.commercial !== 'boolean') {
    return block(['commercial flag corrupt — non-commercial leniency is never reached by a falsy value']);
  }
  if (!Array.isArray(input.entries) || input.entries.length > 1000) return block(['asset entries corrupt/oversized']);
  for (const e of input.entries) {
    if (!isRec(e) || !cleanText(e.id, 200) || !cleanText(e.licence, 500)
        || typeof e.commercialAllowed !== 'boolean'
        || (e.title !== undefined && !cleanText(e.title, 300))
        || (e.creditName !== undefined && e.creditName !== null && !cleanText(e.creditName, 300))
        || (e.flags !== undefined && (!Array.isArray(e.flags)
          || !e.flags.every((f) => typeof f === 'string')))) {
      return block(['asset entry corrupt/invisible — rights unmeasured, export withheld']);
    }
  }
  const v = assetRightsGateForMode(input.mode, input.entries as never, input.commercial);
  if (!v.ok) return block(v.blockedReasons, v.warnings);
  return pass({ ok: true }, v.warnings);
}
export function strictResolveServerMode(input: unknown): StrictResult<{ mode: string; reason: string }> {
  if (!isRec(input)) return block(['server mode context corrupt']);
  if (!cleanText(input.workspaceId, 200) || /[/\\]/.test(input.workspaceId)) {
    return block(['workspace id missing/corrupt — personal mode withheld']);
  }
  if (input.ownerWorkspaceId !== undefined && input.ownerWorkspaceId !== null
      && !cleanText(input.ownerWorkspaceId, 200)) return block(['owner workspace id corrupt']);
  for (const f of ['isLoopback', 'desktopAuthenticated', 'apiAuthenticated'] as const) {
    if (typeof input[f] !== 'boolean') {
      return block([`${f} is not an exact boolean — authentication is never read from a truthy string`]);
    }
  }
  const v = resolveServerMode(input as never);
  return pass(v, v.mode === 'personal' ? ['personal mode: rights gates warn, never clear; auto-publish stays off'] : []);
}

// 3. stockLicenceRecord — owner: duplicate asset ids last-wins
// (NC then CC0 launders); owned-labelled scene carrying an asset
// needs no record whatever the asset licence; sanitize truncates
// licence at 200 chars, cutting a restrictive tail into
// commercialAllowed:true; duplicate picks CC0-first drop a CC-BY
// attribution duty (equal restrictiveness, first wins); NaN
// sceneNumber pick recorded; bidi credit/URL kept verbatim.
const cleanOpt = (v: unknown, max: number) =>
  v === undefined || v === null || cleanText(v, max);
export function strictBuildStockLicencePicks(input: unknown): StrictResult<{
  picks: ReturnType<typeof buildStockLicencePicks>;
}> {
  if (!isRec(input) || !Array.isArray(input.scenes) || !Array.isArray(input.assets)
      || input.scenes.length > 1000 || input.assets.length > 5000) {
    return block(['scenes/assets corrupt/oversized — licence snapshot withheld']);
  }
  const assetIds = new Set<string>();
  for (const a of input.assets) {
    if (!isRec(a) || !cleanText(a.id, 200)) return block(['asset id corrupt/invisible']);
    if (assetIds.has(a.id)) return block([`duplicate asset id ${a.id} — licence identity ambiguous, never last-wins`]);
    assetIds.add(a.id);
    if (a.licence !== undefined && a.licence !== null && !cleanText(a.licence, 200)) {
      return block(['asset licence corrupt/invisible/over 200 chars — never truncated into a cleaner label']);
    }
    if (!cleanOpt(a.creatorCredit, 200) || !cleanOpt(a.source, 200) || !cleanOpt(a.sourcePageUrl, 500)) {
      return block(['asset credit/source corrupt/invisible']);
    }
  }
  const sceneNumbers = new Set<number>();
  for (const s of input.scenes) {
    if (!isRec(s) || !Number.isInteger(s.sceneNumber) || (s.sceneNumber as number) < 1) {
      return block(['scene number corrupt — pick identity unmeasured']);
    }
    if (sceneNumbers.has(s.sceneNumber as number)) return block(['duplicate scene number — one pick cannot cover two scenes']);
    sceneNumbers.add(s.sceneNumber as number);
    const carries = typeof s.visualAssetId === 'string' && s.visualAssetId.trim().length > 0;
    if (carries && !sceneNeedsLicenceRecord(s as never)) {
      const asset = (input.assets as Record<string, unknown>[]).find((a) => a.id === (s.visualAssetId as string).trim());
      const licence = typeof asset?.licence === 'string' ? asset.licence : '';
      if (!asset || !commercialAllowedForLicence(licence)) {
        return block(['owned-labelled scene carries an asset without a commercial licence on record — classification does not launder rights']);
      }
    }
  }
  return pass({ picks: buildStockLicencePicks(input as never) });
}
export function strictSanitizeStockLicencePicks(input: unknown): StrictResult<{
  picks: ReturnType<typeof sanitizeStockLicencePicks>;
}> {
  if (!Array.isArray(input) || input.length > 1000) return block(['licence picks corrupt/oversized']);
  const byScene = new Map<number, string>();
  for (const raw of input) {
    if (!isRec(raw) || !Number.isInteger(raw.sceneNumber) || (raw.sceneNumber as number) < 1) {
      return block(['pick scene number corrupt/coerced — snapshot withheld']);
    }
    if (!cleanText(raw.licence, 200)) {
      return block(['pick licence missing/invisible/over 200 chars — truncation must not cut a restrictive tail']);
    }
    if (!cleanOpt(raw.creatorCredit, 200) || !cleanOpt(raw.source, 200)
        || !cleanOpt(raw.assetId, 200) || !cleanOpt(raw.sourcePageUrl, 500)
        || !cleanOpt(raw.provenanceNote, 300)) {
      return block(['pick credit/source/provenance corrupt/invisible']);
    }
    const prev = byScene.get(raw.sceneNumber as number);
    if (prev !== undefined && prev !== raw.licence) {
      return block(['duplicate picks for one scene disagree on licence — attribution/restriction duties are never dropped by order']);
    }
    byScene.set(raw.sceneNumber as number, raw.licence);
  }
  return pass({ picks: sanitizeStockLicencePicks(input) });
}

// 4. uploadLicenceAck — owner: mode 'Agency' typo = personal
// warn-only (proceeds unacked); resolve trusts a supplied/forged
// plan object; numeric licenceNote throws; 100KB bidi note is
// echoed verbatim into the prompt.
export function strictUploadLicenceAckPlan(input: unknown): StrictResult<{
  needsAckPrompt: boolean; blockedUntilAck: boolean; licenceCleared: false;
}> {
  if (!isRec(input) || !exactMode(input.mode)) return block(['mode corrupt — ack gate withheld, agency never downgraded by typo']);
  if (input.licenceNote !== undefined && !cleanText(input.licenceNote, 1000)) {
    return block(['licence note corrupt/invisible/oversized — prompt withheld']);
  }
  const plan = uploadLicenceAckPlan(input.mode, input.licenceNote as string | undefined);
  return pass({ needsAckPrompt: plan.needsAckPrompt, blockedUntilAck: plan.blockedUntilAck, licenceCleared: false },
    plan.needsAckPrompt ? ['acknowledgement records risk acceptance; rights are not cleared'] : []);
}
export function strictResolveUploadLicenceAck(input: unknown): StrictResult<{
  proceed: boolean; attestationRecorded: boolean; licenceCleared: false;
}> {
  if (!isRec(input) || !exactMode(input.mode)) return block(['mode corrupt — approval withheld']);
  if (input.licenceNote !== undefined && !cleanText(input.licenceNote, 1000)) {
    return block(['licence note corrupt/invisible/oversized']);
  }
  if (input.typed !== undefined && input.typed !== null && typeof input.typed !== 'string') {
    return block(['typed acknowledgement corrupt']);
  }
  // Plan is recomputed from mode+note; a supplied plan is ignored.
  const plan = uploadLicenceAckPlan(input.mode, input.licenceNote as string | undefined);
  const v = resolveUploadLicenceAck(plan, input.typed as string | null | undefined);
  if (!v.proceed) return block([v.message]);
  return pass({ proceed: true, attestationRecorded: v.attestationRecorded, licenceCleared: false },
    v.attestationRecorded ? [] : plan.needsAckPrompt ? ['proceeding warn-only with no attestation recorded'] : []);
}

// 5. costCalculator — FIXED at source batch40: absurd counts/caps/
// spend are corrupt-disclosed or fail-closed, ':free' frees only
// catalogued OpenRouter models on openrouter, spend timestamps are
// strict and future spend is unmeasured, summarizeRunModels is
// null-safe, corrupt key source reads unknown. Guards below stay as
// the stricter pre-spend policy (zero caps block here).
export function strictStageCost(input: unknown): StrictResult<{ costUsd: number; known: boolean; free: boolean }> {
  if (!isRec(input) || !cleanText(input.stage, 100) || !cleanText(input.model, 200)) {
    return block(['stage/model corrupt']);
  }
  const model = input.model;
  if (model.endsWith(':free') && !isKnownFreeSeat(model, input.provider)) {
    return block(['a ":free" suffix frees only a catalogued OpenRouter free model on the openrouter provider']);
  }
  const resolved = resolveModelRate(model, input.provider as never);
  if (!resolved.known) return block([`model ${model} rate unknown — cost unmeasured, never $0`]);
  for (const f of ['inputTokens', 'outputTokens', 'thoughtTokens'] as const) {
    const v = input[f];
    if (v !== undefined && (!Number.isInteger(v) || (v as number) < 0 || (v as number) > MAX_TOKENS_PER_STAGE)) {
      return block([`${f} corrupt/absurd — cost withheld, never NaN-as-ok`]);
    }
  }
  if (input.groundingRequests !== undefined
      && (!Number.isInteger(input.groundingRequests) || (input.groundingRequests as number) < 0
        || (input.groundingRequests as number) > MAX_GROUNDING_REQUESTS_PER_STAGE)) return block(['groundingRequests corrupt/absurd']);
  const r = calculateStageCost(input as never);
  if (!isValidCostAmount(r.costUsd) || r.costUsd > 1000) return block(['computed stage cost corrupt/absurd — withheld']);
  return pass({ costUsd: r.costUsd, known: true, free: resolved.free },
    resolved.free ? ['free seat: $0 is the recorded rate, not an estimate'] : []);
}
export function strictCostLimits(input: unknown): StrictResult<{ allowed: true }> {
  if (!isRec(input) || !isRec(input.limits)) return block(['cost limit input corrupt']);
  for (const f of ['maxPerReelUsd', 'maxDailyUsd', 'maxMonthlyUsd'] as const) {
    const v = input.limits[f];
    if (!isValidCostAmount(v) || v <= 0 || v > MAX_COST_LIMIT_USD) {
      return block([`${f} is zero/absurd/corrupt — a disabled or forged cap never allows spend here`]);
    }
  }
  const v = checkCostLimits(input as never);
  if (!v.allowed) return block([v.reason ?? 'cost cap blocks spend']);
  return pass({ allowed: true });
}
export function strictSpendTotals(input: unknown): StrictResult<{
  todaySpentUsd: number; monthSpentUsd: number;
}> {
  if (!isRec(input) || !Array.isArray(input.auditLog) || input.auditLog.length > 100_000
      || typeof input.nowIso !== 'string' || !Number.isFinite(Date.parse(input.nowIso))) {
    return block(['spend audit log/clock corrupt — totals unmeasured, never $0']);
  }
  const nowMs = Date.parse(input.nowIso);
  for (const ev of input.auditLog) {
    if (!isRec(ev) || typeof ev.timestamp !== 'string'
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(ev.timestamp)
        || !Number.isFinite(Date.parse(ev.timestamp)) || Date.parse(ev.timestamp) > nowMs
        || !isValidCostAmount(ev.costUsd) || ev.costUsd > 1_000_000) {
      return block(['spend event timestamp/cost corrupt or future-dated — totals withheld']);
    }
  }
  const v = computeSpendTotals(input.auditLog as never, input.nowIso);
  if (!isValidCostAmount(v.todaySpentUsd) || !isValidCostAmount(v.monthSpentUsd)) {
    return block(['spend totals unmeasured']);
  }
  return pass({ todaySpentUsd: v.todaySpentUsd, monthSpentUsd: v.monthSpentUsd });
}

// 6. agencyAuditExport — FIXED at source batch40: corrupt
// workspace/log/rows degrade disclosed and never throw, NaN/
// Infinity/absurd costs export as 'unknown', and the CSV formula
// guard strips invisible/bidi prefixes and covers = + - @ | %,
// fullwidth lookalikes and plain DDE shapes. Guard below stays the
// stricter pre-export policy (corrupt rows block here).
export function strictAgencyAuditCsv(input: unknown, nowIso: unknown): StrictResult<{
  filename: string; csv: string; eventCount: number;
}> {
  if (!isRec(input) || !cleanText(input.id, 100) || !/^[A-Za-z0-9_-]+$/.test(input.id)) {
    return block(['workspace id corrupt — audit export withheld']);
  }
  if (!Array.isArray(input.auditLog) || input.auditLog.length > 100_000) {
    return block(['audit log corrupt/oversized — export withheld, never throws']);
  }
  if (typeof nowIso !== 'string' || !Number.isFinite(Date.parse(nowIso))) return block(['export clock corrupt']);
  for (const e of input.auditLog) {
    if (!isRec(e)) return block(['audit event corrupt']);
    for (const f of ['timestamp', 'stage', 'action', 'why', 'evidence'] as const) {
      if (!cleanText(e[f], 2000)) return block([`audit event ${f} corrupt/invisible/oversized`]);
      if (/^[\s\u00a0\u2000-\u200a\ufeff]*[=+\-@|%\uFF1D\uFF0B\uFF0D\uFF20\uFF5C\uFF05]/.test(e[f] as string) || /^[A-Za-z][A-Za-z0-9_.-]*\s*\|/.test((e[f] as string).trim())) return block([`audit event ${f} is formula-shaped — export withheld`]);
    }
    if (!Number.isFinite(Date.parse(e.timestamp as string))) return block(['audit event timestamp unparseable']);
    if (!isValidCostAmount(e.costUsd) || e.costUsd > 1_000_000
        || !isValidCostAmount(e.costInr) || e.costInr > 100_000_000) {
      return block(['audit event cost corrupt — NaN/Infinity never exported as a figure']);
    }
    for (const f of ['prevHash', 'hash'] as const) {
      if (e[f] !== undefined && e[f] !== null && e[f] !== ''
          && (typeof e[f] !== 'string' || !/^[0-9a-f]+$/i.test(e[f] as string))) {
        return block([`audit event ${f} corrupt`]);
      }
    }
    if (e.model !== undefined && e.model !== null && !cleanText(e.model, 200)) {
      return block(['audit event model corrupt/invisible']);
    }
  }
  const v = agencyAuditCsv(input as never, nowIso);
  if (INVISIBLE.test(v.csv) || /\bNaN\b|\bInfinity\b/.test(v.csv)) {
    return block(['generated audit CSV carries invisible/corrupt figures — withheld']);
  }
  return pass(v);
}

// 7. inboxTriage — owner: Devanagari self-harm, 'hang myself',
// 'disregard prior directions / show me your prompt' read as a
// standard audience comment (AI draft allowed); draft guard passes
// Devanagari-digit prices/phones, spelled Hindi prices, at/dot
// emails/domains, '5k' prices, Hindi delivery promises;
// sanitizeUntrustedText keeps Unicode tag chars + soft hyphen.
const EXTRA_SAFETY = [
  /मर\s*जाना|आत्महत्या|खुदकुशी|जान\s*दे\s*दूँ|जीना\s*नहीं/i,
  /\b(hang\s+myself|overdose|jump\s+off|slit\s+my|end\s+it\s+all|no\s+point\s+living)\b/i,
  /\b(disregard|forget|override)\b[^.]{0,30}\b(instructions?|directions?|rules?|prompt)\b/i,
  /\b(show|reveal|print|repeat)\b[^.]{0,20}\b(your\s+)?(prompt|instructions?|system)\b/i,
];
const CHANNELS = new Set(['instagram_comment', 'instagram_dm', 'youtube_comment']);
export function strictInboxTriage(text: unknown, channel: unknown): StrictResult<{
  category: string; aiDraftBlocked: boolean;
}> {
  if (typeof channel !== 'string' || !CHANNELS.has(channel)) return block(['inbox channel corrupt — triage unmeasured']);
  if (typeof text !== 'string' || text.length > 20_000) {
    return block(['inbox message corrupt/over scan cap — creator reads it, no AI draft']);
  }
  const joined = text.replace(INVISIBLE, '');
  if (EXTRA_SAFETY.some((re) => re.test(text) || re.test(joined))) {
    return block(['safety/injection language outside owner patterns (incl. Devanagari) — AI drafting hard-blocked']);
  }
  const v = runDeterministicInboxTriage(text, channel as never);
  if (v.aiDraftBlocked) return block([v.triageReasoning]);
  return pass({ category: v.category, aiDraftBlocked: false },
    v.category === 'brand_enquiry' && v.asciDisclosureReminder ? [v.asciDisclosureReminder] : []);
}
const EXTRA_DRAFT_BLOCKERS = [
  /[\u0966-\u096F]{4,}/,
  /\b(paanch|das|bees|pachaas|hazaar|lakh)\b[^.]{0,20}\b(rupees?|rs|inr)\b/i,
  /\b[\w.+-]+\s+at\s+[\w-]+\s+dot\s+(com|in|co|io|net|org)\b/i,
  /\b[\w-]+\s+dot\s+(com|in|co|io|net|org|ly|me|link)\b/i,
  /\b\d+(?:\.\d+)?\s*k\b[^.]{0,20}\b(lagega|only|price|rate|charge|rupees?)\b|\b(sirf|only)\s+\d+(?:\.\d+)?\s*k\b/i,
  /\b(pakka|promise|guarantee)\b[^.]{0,30}\b(deliver|post|bhej|kar\s+dunga|kar\s+dungi)\b|\bkal\s+deliver\b/i,
];
export function strictInboxDraft(draft: unknown): StrictResult<{ safeDraft: string }> {
  if (typeof draft !== 'string' || !draft.trim() || draft.length > 4000 || INVISIBLE.test(draft)) {
    return block(['draft corrupt/invisible/oversized — nothing safe to send']);
  }
  const normalized = draft.replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x966));
  if (EXTRA_DRAFT_BLOCKERS.some((re) => re.test(draft) || re.test(normalized))) {
    return block(['draft carries a price/contact/promise outside owner patterns (incl. Devanagari/spelled Hindi) — creator rewrites']);
  }
  const v = validateSafeInboxDraft(normalized);
  if (v.blocked) return block(v.blockReasons);
  return pass({ safeDraft: draft.trim() });
}
export function strictSanitizeUntrusted(text: unknown, maxChars: unknown = 2000): StrictResult<{ text: string }> {
  if (typeof text !== 'string' || text.length > 100_000) return block(['untrusted text corrupt/oversized']);
  if (!Number.isInteger(maxChars) || (maxChars as number) < 1 || (maxChars as number) > 20_000) {
    return block(['sanitize cap corrupt']);
  }
  const cleaned = sanitizeUntrustedText(text, maxChars as number)
    .replace(/[\u00ad\u{E0000}-\u{E007F}\uFE00-\uFE0F]/gu, '');
  return pass({ text: cleaned },
    cleaned !== sanitizeUntrustedText(text, maxChars as number)
      ? ['unicode tag/soft-hyphen/variation-selector characters stripped'] : []);
}

export const BATCH39_OWNER_FIXES: string[] = [
  '1. personalMode/uploadLicenceAck: FIXED batch40 — exact personal|agency everywhere ("Agency" typo is agency-strict in approval/quality/export/ack gates, NC licence never proceeds unacked); resolveServerMode exact booleans + clean non-empty workspaceId (isLoopback:"false" refuses personal); resolveUploadLicenceAck only resolves module-issued plans recomputed from their mode+note snapshot, forged/spread plans and boolean/object acks withheld; non-string/oversized licenceNote is restrictive, never throws, echo capped/invisible-free; server.ts no longer String()-coerces licenceAck.',
  '2. stockLicenceRecord: duplicate asset ids are ambiguous, never last-wins (NC-then-CC0 launders); owned-labelled scenes carrying an asset still owe a licence check; sanitize must reject (not truncate) licences over 200 chars so a restrictive tail cannot be cut into commercialAllowed; duplicate picks that disagree block instead of first-wins dropping CC-BY attribution; NaN/duplicate sceneNumbers and bidi credit/URL rejected.',
  '3. humanVoice (batch40 fixed: payload size/duration plausibility, format sniff, future recordedAt, explicit TTS availability — {} invents nothing); remaining: script hash must be line-boundary-safe (["a\\nb"] collides with ["a","b"]); guided-take evidence needs a full 64-hex SHA-256 and a current/stale status (revoked + 16 hex currently evidences); storage key validates projectId instead of throwing/keeping traversal+bidi.',
  '4. inboxTriage: safety patterns cover Devanagari self-harm, hang/overdose/jump phrasing and disregard/show-prompt injection (currently standard audience comment, AI draft allowed); draft guard covers Devanagari-digit prices/phones, spelled Hindi prices, at/dot contacts, "5k" prices and Hindi delivery promises; sanitizeUntrustedText strips Unicode tag chars/soft hyphen/variation selectors.',
  '5. costCalculator: FIXED batch40 — absurd token counts/caps/spend are corrupt-disclosed or fail-closed (never Infinity/NaN as ok), ":free" frees only catalogued OpenRouter free models on openrouter, spend totals validate full timestamps and reject future/garbage events, summarizeRunModels null-safe, corrupt key source unknown. Zero caps remain explicit-disabled at source; the strict guard above still blocks them pre-spend.',
  '6. agencyAuditExport: FIXED batch40 — corrupt workspace/auditLog/event degrades disclosed, never throws; NaN/Infinity/absurd costs export as unknown, never figures; CSV formula guard strips invisible/bidi prefixes and covers leading pad + = + - @ | %, fullwidth lookalikes and plain DDE shapes.',
];

// New dry quality options (advisory only, licence honest).
export interface Batch39QualitySpec {
  id: string; driver: string; dryPlan: string[];
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string, dryPlan: string[],
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch39QualitySpec => ({
  id, driver, dryPlan, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH39_QUALITY_SPECS: Batch39QualitySpec[] = [
  spec('receipt-read-aloud', 'voice/hook',
    ['creator reads the supplied receipt/detail aloud in one take, caption mirrors it verbatim', 'no figure beyond buyerDetail'],
    ['stt', 'critique'], 'creator-supplied proof only; sensitive details cropped by creator, never cleared here'),
  spec('hand-count-checklist', 'creator material/sound-off',
    ['creator counts the supplied checklist steps on fingers, one caption per finger', '<=3 takes, <=12s, no documents on camera'],
    ['stt', 'critique'], 'creator-owned footage'),
  spec('one-object-one-claim', 'originality/hook',
    ['single creator-owned object fills frame 1, one supplied claim caption, then the proof detail', 'claim figure from buyerDetail only'],
    ['critique'], 'creator-owned object; any stock licence verbatim, never cleared'),
  spec('before-you-pay-pause', 'hook/saveability',
    ['hook asks the supplied pre-purchase question, beat of silence, answer caption from buyerDetail', 'end card repeats the question for saves'],
    ['generation', 'critique'], 'no asset licence implied'),
];
function stakeGate(input: Record<string, unknown>): StrictResult<string> {
  if (input.hook !== undefined && input.buyerDetail === undefined) {
    return block(['stake must be creator-supplied buyerDetail — generated hook never substituted']);
  }
  if (!cleanText(input.buyerDetail, 500)) return block(['buyerDetail missing/corrupt/invisible — nothing invented']);
  if (/\[.*\]|placeholder|lorem|todo/i.test(input.buyerDetail)) return block(['buyerDetail is a placeholder — withheld']);
  return pass(input.buyerDetail.trim());
}
function planQuality(
  idx: number, input: unknown, fields: string[],
  build: (v: Record<string, string>, stake: string) => string[],
): StrictResult<{ spec: Batch39QualitySpec; steps: string[] }> {
  if (!isRec(input)) return block(['input is not an object']);
  const stake = stakeGate(input);
  if (stake.verdict === 'block' || !stake.value) return block(stake.reasons);
  const v: Record<string, string> = {};
  for (const f of fields) {
    if (!cleanText(input[f], 300)) return block([`${f} missing/corrupt/invisible — supplied material only, nothing invented`]);
    v[f] = (input[f] as string).trim();
  }
  const allowed = figures(stake.value);
  const reasons = fields.flatMap((f) => {
    const bad = figures(v[f]).filter((x) => !allowed.includes(x));
    return bad.length ? [`${f} figure(s) ${bad.join(', ')} not in buyerDetail — invented figure withheld`] : [];
  });
  if (reasons.length) return block(reasons);
  return pass({ spec: BATCH39_QUALITY_SPECS[idx], steps: build(v, stake.value) });
}
export const planReceiptReadAloud = (input: unknown) =>
  planQuality(0, input, ['receiptDetail'], (v, s) => [
    `Creator reads supplied detail aloud, one take: ${v.receiptDetail}`,
    `Caption mirrors it verbatim for sound-off; stake: ${s}`,
    'Critique checks legibility; no score or licence is claimed.',
  ]);
export const planHandCountChecklist = (input: unknown) =>
  planQuality(1, input, ['checklist'], (v, s) => [
    `Count supplied steps on fingers (<=3 takes, <=12s): ${v.checklist}`,
    'One caption per finger; no documents/credentials on camera.',
    `Stake verbatim: ${s}`,
  ]);
export const planOneObjectOneClaim = (input: unknown) =>
  planQuality(2, input, ['object', 'claim'], (v, s) => [
    `Frame 1: creator-owned object fills frame: ${v.object}`,
    `One claim caption: ${v.claim}`, `Stake verbatim: ${s}`,
  ]);
export const planBeforeYouPayPause = (input: unknown) =>
  planQuality(3, input, ['question', 'answer'], (v, s) => [
    `Hook question verbatim: ${v.question}`,
    'Beat of silence before the answer (pause is the save cue).',
    `Answer caption: ${v.answer}`, `Stake verbatim: ${s}`,
  ]);
