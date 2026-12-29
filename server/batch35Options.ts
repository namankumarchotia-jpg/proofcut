// Batch 35 child C — problem hunt + new options (local only, dry).
// Modules probed (NOT batch33 hook/originality/voice/coherence/
// sound/composition, NOT batch34 stake/clip/caption/template/
// posting/timeline/loudness, NOT siblings' seam/render/voice-gate/
// multiLlm/yt-dlp): bgmArranger, costLedger, exportManifest,
// agencyApprovalToken, creatorReviewGate, distillation (src/lib),
// eyesAndEars (src/lib). Lives in server/ because five of seven
// owners are server modules (correct import direction; a src/lib
// copy would drag node:fs/crypto into the browser bundle if wired).
// Every guard is strict + fail-closed: corrupt/unmeasured input
// blocks, nothing approves/posts/spends/publishes, judges are never
// weakened, licence text is carried verbatim — never cleared here.
// Quality options target the dry-panel drivers (v4 4.6 avg,
// originality 1.5, hook 2.3, creator material 0/8) with dry first
// pieces only; no score movement is claimed without a live panel.
import { buildBgmFilterGraph, type BgmArrangePlan, type BgmFilterGraph } from './bgmArranger';
import {
  emptyCostLedger, isCostLedger, ledgerSpend, recordCost,
  type CostLedger, type CostLedgerEntry,
} from './costLedger';
import {
  manifestGate, verifyManifestFingerprint, type ExportManifest,
} from './exportManifest';
import {
  issueApprovalToken, verifyApprovalToken, type ApprovalTokenRecord,
} from './agencyApprovalToken';
import { creatorReviewGate, type CreatorReviewVerdict } from './creatorReviewGate';
import {
  aggregateStyles, buildAggregatePromptBlock, generateKnowledgeBookEntries,
  insufficientDataReason, parseManifest, videoIdFromUrl,
  type CategoryAggregate, type DistilledKnowledgeBookEntry, type KnowledgeBaseManifest,
} from '../src/lib/distillation';
import { isLearnedEditingStyle } from '../src/lib/videoLearning';
import {
  analyzeAudioSegmentsFromPcm16, computeTraceableClipScore,
  type NonSpeechAudioAnalysis,
} from '../src/lib/eyesAndEars';
import type { RegistryEntry } from '../src/lib/assetRegistry';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> { verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null }
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> => ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> => ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/;
const RESTRICTIVE_LICENCE = /\b(unknown|unlicensed|no licen[cs]e|non[-]?commercial|\bnc\b|editorial|personal use only|no commercial|proprietary)\b/i;
const HEX64 = /^[0-9a-f]{64}$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const isIso = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(v)
  && Number.isFinite(Date.parse(v));
const normWords = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const digitsOf = (s: string) => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const graphemeLen = (s: string): number => {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(t: string): Iterable<unknown> } }).Segmenter;
  return Seg ? [...new Seg(undefined, { granularity: 'grapheme' }).segment(s)].length : [...s].length;
};

/** Ranked owner fixes owed in the probed modules themselves (batch36). */
export const BATCH35_OWNER_FIXES = [
  '1 creatorReviewGate+agencyApprovalToken: garbage expiresAt / NaN clock verify ok:true (Date.parse NaN comparisons false); stored fingerprint with omitted current fingerprint passes; missing platform defaults to upload scope and passes a youtube-only authorization; orphan record (not in ws drafts) passes; issue throws on NaN ttl and accepts empty ids / 100-year ttl; verify throws on non-string presented / null record. Fail closed on all (approval gate is the product promise).',
  '2 exportManifest: empty assets + empty qaChecks agency gate ok:true; duplicate registry ids last-wins (unknown licence laundered to CC0); identity drift checks identityHash only, so a same-hash licence swap to CC BY-NC passes; finalize accepts ../../etc/passwd + non-hash sha and gate skips file check when fileSha256 omitted; NaN loudness / pass-with-blockedReasons batch29Audit seal and pass; renderPlanFingerprint collapses NaN/Infinity/null durations to one hash; forged human voiceDisclosure passes unverified.',
  '3 distillation: same video x3 (same id, or same URL under 3 ids) reaches n=3 and mints Knowledge Book rules; source/category/model/pattern text flows unsanitised into the aggregate prompt block (newline injection); analyzedAt garbage sorts as latest; parseManifest accepts forged videoCount/models, duplicate ids and ../../ profilePaths; profileRelativePath traverses on ../ source; Hindi label slugs to the shared "video" stem (collisions overwrite); videoIdFromUrl trusts evil-youtube.com / youtu.be/../../etc.',
  '4 bgmArranger: NaN duration emits a NaN filter graph, Infinity silently clamps to 180s, garbage intro silently becomes straight, NaN/outside voice windows still report pre-ducked-envelope at effective 0.07, duckGain 5 clamps to 1 (no duck) while disclosure claims explicit, gain-envelope/click/align helpers return NaN expressions, sidechain labels are spliced unsanitised (filter-graph injection) with NaN threshold; plan carries no licence input at all.',
  '5 eyesAndEars: forged frame thumbnailScore 99 clamps to a measured 10.0 overall, Infinity bpm/timestamps and NaN loudness read as scored/observed evidence, empty PCM reports silenceRatioPct 100 as if measured, NaN sampleRate yields NaN segment times at 100% silence, hasRealEyesAndEarsEvidence trusts any caller-shaped report, observedFact text reaches the critique prompt unsanitised.',
  '6 costLedger: isCostLedger accepts negative total, NaN unknownCostEvents and Infinity/__proto__ buckets; ledgerSpend throws on missing buckets and reports today/month 99 against total 0; recordCost buckets offset timestamps by local-date slice (wrong UTC day), accepts year-2999 spend, drops the costUnknown flag on negative cost, and recording into a NaN ledger stays NaN; provenance keeps bidi controls.',
] as const;

/* 1. BGM ARRANGER (sound driver): legacy NaN duration -> NaN graph,
Infinity -> silent 180s, garbage intro -> straight, corrupt voice
windows -> "pre-ducked" claim, duckGain 5 -> clamped no-duck, and
the plan has no licence input. Guard requires licence verbatim. */
export function strictBgmArrangePlan(
  input: unknown,
  licence: { licenceNote?: unknown; commercialAllowed?: unknown } = {},
): StrictResult<BgmFilterGraph> {
  if (!isRec(input)) return block(['bgm plan is not an object']);
  const reasons: string[] = []; const warnings: string[] = [];
  if (!['tonal_buildup', 'diegetic_arc', 'straight'].includes(input.intro as string)) {
    reasons.push(`intro ${String(input.intro)} is unknown — legacy silently renders straight`);
  }
  const D = input.reelDurationSec;
  if (!fin(D) || D < 3 || D > 180) reasons.push(`reelDurationSec ${String(D)} must be finite in 3..180 — legacy emits a NaN graph / clamps Infinity to 180`);
  const dur = fin(D) ? D : 0;
  for (const f of ['dropSec', 'payoffSec'] as const) {
    if (input[f] !== undefined && (!fin(input[f]) || (input[f] as number) < 0.4 || (input[f] as number) > Math.max(0.5, dur - 0.2))) {
      reasons.push(`${f} ${String(input[f])} is outside the reel — legacy clamps it silently`);
    }
  }
  if (fin(input.dropSec) && fin(input.payoffSec) && (input.payoffSec as number) < (input.dropSec as number)) {
    reasons.push('payoffSec is before dropSec — legacy envelope sorts the points and the description still claims a crescendo into the payoff');
  }
  let windows: Array<{ startSec: number; endSec: number }> = [];
  if (input.voiceWindows !== undefined) {
    if (!Array.isArray(input.voiceWindows) || input.voiceWindows.length > 40) reasons.push('voiceWindows must be an array (<=40)');
    else {
      let prevEnd = -Infinity;
      (input.voiceWindows as unknown[]).forEach((raw, i) => {
        if (!isRec(raw) || !fin(raw.startSec) || !fin(raw.endSec)
          || raw.startSec < 0 || raw.endSec <= raw.startSec || raw.endSec > dur) {
          reasons.push(`voiceWindow ${i + 1} is not a finite ordered window inside the reel — legacy still reports pre-ducked-envelope`);
          return;
        }
        if (raw.startSec < prevEnd) reasons.push(`voiceWindow ${i + 1} overlaps/out of order — duck claim would double-count`);
        prevEnd = Math.max(prevEnd, raw.endSec);
        windows.push({ startSec: raw.startSec, endSec: raw.endSec });
      });
    }
  }
  if (input.duckGain !== undefined && (!fin(input.duckGain) || input.duckGain < 0.02 || input.duckGain > 1)) {
    reasons.push(`duckGain ${String(input.duckGain)} must be in 0.02..1 — legacy clamps 5 to 1 (no duck) under an "explicit" disclosure`);
  }
  if (input.renderGain !== undefined && (!fin(input.renderGain) || input.renderGain <= 0 || input.renderGain > 1)) {
    reasons.push(`renderGain ${String(input.renderGain)} must be finite in (0,1] — legacy silently substitutes the default`);
  }
  if (input.cutTimestampsSec !== undefined) {
    if (!Array.isArray(input.cutTimestampsSec) || input.cutTimestampsSec.length > 24
      || input.cutTimestampsSec.some((t) => !fin(t) || (t as number) <= 0.05 || (t as number) >= dur - 0.05)) {
      reasons.push('cutTimestampsSec must be <=24 finite times inside the reel — legacy silently drops NaN/Infinity cuts');
    } else {
      const sorted = [...(input.cutTimestampsSec as number[])].sort((a, b) => a - b);
      if (sorted.some((t, i) => i > 0 && t - sorted[i - 1] < 0.05)) reasons.push('cut timestamps closer than 50ms — clicks would stack into one transient');
      if (input.intro !== 'diegetic_arc' && sorted.length) warnings.push('cut timestamps supplied for a non-diegetic intro — no clicks will render');
    }
  }
  if (input.beatTimestampsSec !== undefined) {
    if (!Array.isArray(input.beatTimestampsSec) || input.beatTimestampsSec.length > 1000
      || input.beatTimestampsSec.some((t) => !fin(t) || (t as number) < 0 || (t as number) > dur)) {
      reasons.push('beatTimestampsSec must be finite times inside the reel');
    } else if ((input.beatTimestampsSec as number[]).some((t, i, a) => i > 0 && t <= a[i - 1])) {
      reasons.push('beatTimestampsSec must be strictly increasing — duplicate beats fake a snap');
    }
  }
  if (input.bpm !== undefined && input.bpm !== null && (!fin(input.bpm) || input.bpm < 40 || input.bpm > 220)) {
    reasons.push(`bpm ${String(input.bpm)} is unmeasured/corrupt — legacy falls back to a guessed interval`);
  }
  if (input.shotDistance !== undefined
    && !(['close', 'medium', 'wide'].includes(input.shotDistance as string)
      || (fin(input.shotDistance) && input.shotDistance >= 0 && input.shotDistance <= 1))) {
    reasons.push(`shotDistance ${String(input.shotDistance)} is unknown — legacy click gain/lowpass go NaN`);
  }
  const note = licence.licenceNote;
  if (typeof note !== 'string' || !note.trim()) {
    reasons.push('no licenceNote supplied — the arrange plan carries no licence input, so rights are unknown and carried as such, never cleared');
  } else if (licence.commercialAllowed !== true) {
    reasons.push(`commercialAllowed is not true (licence "${note}" carried verbatim)`);
  } else if (RESTRICTIVE_LICENCE.test(note)) {
    reasons.push(`licence "${note}" is restrictive/unknown yet commercialAllowed=true — contradiction blocks; licence verbatim, never relabelled`);
  } else warnings.push(`licence carried verbatim ("${note}") — arranging does not clear rights`);
  if (reasons.length) return block(reasons, warnings);
  const graph = buildBgmFilterGraph(input as unknown as BgmArrangePlan);
  if (/NaN|Infinity/.test(graph.filterComplex) || /NaN|Infinity/.test(graph.description)
    || graph.reelDurationSec !== dur) {
    return block(['arranged graph contains corrupt values'], warnings);
  }
  if ((windows.length > 0) !== (graph.ducking === 'pre-ducked-envelope')) {
    return block(['ducking claim does not match supplied voice windows'], warnings);
  }
  if (windows.length && (graph.effectiveDuckGainUnderVoice === null
    || graph.effectiveDuckGainUnderVoice < 0.05 || graph.effectiveDuckGainUnderVoice > 0.10)) {
    return block([`effective duck gain ${graph.effectiveDuckGainUnderVoice} is outside 0.05..0.10 — voice would be buried or the bed would vanish`], warnings);
  }
  if (input.intro === 'diegetic_arc' && Array.isArray(input.cutTimestampsSec)
    && graph.clickCount !== input.cutTimestampsSec.length) {
    return block([`clickCount ${graph.clickCount} != supplied cuts ${input.cutTimestampsSec.length}`], warnings);
  }
  warnings.push('dry graph only — no ffmpeg run, no loudness measured on the arranged bed');
  return pass(graph, warnings);
}

/* 2. COST LEDGER (spend honesty): isCostLedger accepts corrupt
buckets, ledgerSpend throws / contradicts total, recordCost
mis-buckets offset timestamps and accepts year-2999 spend. */
const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
function ledgerProblems(raw: unknown, nowMs: number): string[] {
  const reasons: string[] = [];
  if (!isRec(raw)) return ['ledger is not an object'];
  if (!isCostLedger(raw)) reasons.push('ledger fails isCostLedger shape check');
  if (!fin(raw.totalUsd) || raw.totalUsd < 0) reasons.push(`totalUsd ${String(raw.totalUsd)} is not finite >= 0`);
  if (!Number.isInteger(raw.unknownCostEvents) || (raw.unknownCostEvents as number) < 0) {
    reasons.push(`unknownCostEvents ${String(raw.unknownCostEvents)} is not an integer >= 0 — legacy accepts NaN`);
  }
  let monthSum = 0;
  for (const [label, buckets, keyRe] of [['byDayUsd', raw.byDayUsd, DAY_KEY], ['byMonthUsd', raw.byMonthUsd, MONTH_KEY]] as const) {
    if (!isRec(buckets)) { reasons.push(`${label} is not an object — legacy ledgerSpend throws on missing buckets`); continue; }
    for (const [k, v] of Object.entries(buckets)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') reasons.push(`${label} carries prototype key "${k}"`);
      else if (!keyRe.test(k)) reasons.push(`${label} key "${k}" is not a calendar bucket`);
      else if (!fin(v) || v < 0) reasons.push(`${label}["${k}"] ${String(v)} is not finite >= 0 — legacy accepts Infinity buckets`);
      else if (label === 'byMonthUsd') monthSum += v;
      if (keyRe.test(k) && Date.parse(`${k.length === 7 ? `${k}-01` : k}T00:00:00Z`) > nowMs + 31 * 864e5) {
        reasons.push(`${label} bucket "${k}" is in the future — spend cannot be pre-recorded`);
      }
    }
  }
  if (fin(raw.totalUsd) && Math.abs(monthSum - raw.totalUsd) > 0.01) {
    reasons.push(`month buckets sum ${monthSum.toFixed(2)} != totalUsd ${raw.totalUsd} — legacy reports today/month spend above the lifetime total`);
  }
  if (Array.isArray(raw.recentEntries)) {
    if (raw.recentEntries.length > 200) reasons.push('recentEntries exceeds the 200-entry ring');
    raw.recentEntries.forEach((e, i) => {
      if (!isRec(e) || !isIso(e.at) || typeof e.stage !== 'string' || !fin(e.costUsd) || e.costUsd < 0
        || (e.costUnknown !== undefined && typeof e.costUnknown !== 'boolean')) {
        reasons.push(`recentEntries[${i}] is corrupt (at/stage/costUsd)`);
      } else if (Date.parse(e.at as string) > nowMs + 5 * 60_000) {
        reasons.push(`recentEntries[${i}] is timestamped in the future`);
      }
    });
  }
  return reasons;
}
export interface StrictSpend { todayUsd: number; monthUsd: number; totalUsd: number; unknownCostEvents: number; lowerBound: boolean }
export function strictLedgerSpend(
  ledger: unknown, nowIso: unknown,
  caps: { dayCapUsd?: unknown; monthCapUsd?: unknown } = {},
): StrictResult<StrictSpend> {
  if (!isIso(nowIso)) return block(['nowIso must be a valid ISO timestamp — spend window is unmeasured otherwise']);
  const nowMs = Date.parse(nowIso);
  const reasons = ledgerProblems(ledger, nowMs);
  for (const f of ['dayCapUsd', 'monthCapUsd'] as const) {
    if (caps[f] !== undefined && (!fin(caps[f]) || (caps[f] as number) <= 0)) reasons.push(`${f} must be finite > 0`);
  }
  if (reasons.length) return block(reasons);
  const spend = ledgerSpend(ledger as CostLedger, new Date(nowMs).toISOString());
  if (![spend.todayUsd, spend.monthUsd, spend.totalUsd, spend.unknownCostEvents].every(fin)) {
    return block(['ledger spend read is corrupt (NaN) — caps cannot be checked, fail closed']);
  }
  if (spend.todayUsd > spend.totalUsd + 0.01 || spend.monthUsd > spend.totalUsd + 0.01) {
    return block(['today/month spend exceeds lifetime total — ledger is internally inconsistent']);
  }
  const warnings: string[] = [];
  const lowerBound = spend.unknownCostEvents > 0;
  if (lowerBound) warnings.push(`${spend.unknownCostEvents} unknown-cost event(s): every figure is a lower bound, not exact spend`);
  if (fin(caps.dayCapUsd) && spend.todayUsd >= caps.dayCapUsd) reasons.push(`today spend $${spend.todayUsd} is at/over the $${caps.dayCapUsd} day cap`);
  if (fin(caps.monthCapUsd) && spend.monthUsd >= caps.monthCapUsd) reasons.push(`month spend $${spend.monthUsd} is at/over the $${caps.monthCapUsd} month cap`);
  if (reasons.length) return block(reasons, warnings);
  return pass({ ...spend, lowerBound }, warnings);
}
/** Validate one spend event and apply it to a CLONE (dry: caller's
 * ledger is never mutated, nothing is persisted or spent). */
export function strictRecordCost(
  ledger: unknown, entry: unknown, nowIso: unknown,
): StrictResult<{ ledger: CostLedger; recorded: CostLedgerEntry }> {
  if (!isIso(nowIso)) return block(['nowIso must be a valid ISO timestamp']);
  const nowMs = Date.parse(nowIso);
  const reasons = ledgerProblems(ledger, nowMs);
  if (!isRec(entry)) return block([...reasons, 'cost entry is not an object']);
  if (typeof entry.stage !== 'string' || !entry.stage.trim() || entry.stage.length > 120 || INVISIBLE.test(entry.stage)) {
    reasons.push('stage must be a non-empty string <=120 chars without invisible characters');
  }
  if (!fin(entry.costUsd) || entry.costUsd < 0 || entry.costUsd > 10_000) {
    reasons.push(`costUsd ${String(entry.costUsd)} must be finite in 0..10000 — set costUnknown explicitly instead of recording NaN/negative as $0`);
  }
  if (entry.costUnknown !== undefined && typeof entry.costUnknown !== 'boolean') reasons.push('costUnknown must be a boolean');
  if (entry.costUnknown === true && fin(entry.costUsd) && entry.costUsd > 0) {
    reasons.push('costUnknown with a positive costUsd is contradictory — pick known or unknown');
  }
  let at = new Date(nowMs).toISOString();
  if (entry.at !== undefined) {
    if (!isIso(entry.at)) reasons.push('at must be a valid ISO timestamp');
    else if (!String(entry.at).endsWith('Z')) {
      reasons.push('at must be UTC (trailing Z) — legacy slices the local date off offset timestamps and buckets spend on the wrong UTC day');
    } else if (Date.parse(entry.at) > nowMs + 5 * 60_000) reasons.push('at is in the future — spend cannot be pre-recorded (legacy accepts year 2999)');
    else at = entry.at;
  }
  for (const f of ['jobId', 'runId', 'editPlanVersion', 'recipeId', 'recipeVersion'] as const) {
    if (entry[f] !== undefined && (typeof entry[f] !== 'string' || INVISIBLE.test(entry[f] as string))) {
      reasons.push(`${f} must be a string without invisible/bidi characters — legacy provenance keeps them`);
    }
  }
  if (entry.techniqueIds !== undefined
    && (!Array.isArray(entry.techniqueIds) || entry.techniqueIds.some((t) => typeof t !== 'string' || INVISIBLE.test(t)))) {
    reasons.push('techniqueIds must be strings without invisible characters');
  }
  if (reasons.length) return block(reasons);
  const clone = structuredClone(ledger) as CostLedger;
  recordCost(clone, { ...(entry as object), at } as never);
  const recorded = clone.recentEntries[0];
  const warnings = entry.costUnknown === true
    ? ['unknown cost recorded as $0 + unknownCostEvents — spend stays a lower bound'] : [];
  return pass({ ledger: clone, recorded }, warnings);
}
export { emptyCostLedger };

/* 3. EXPORT MANIFEST (delivery integrity + licence): empty
manifest passes agency, duplicate ids launder licence, same-hash
licence swap passes, garbage finalize seals, omitted file hash
skips the byte check, NaN loudness seals. Licence verbatim. */
export function strictExportManifestGate(
  manifest: unknown, currentEntries: unknown,
  opts: { fileSha256?: unknown; expectedPlanFingerprint?: unknown; stampedPlanFingerprint?: unknown; allowNoAssets?: boolean; allowPending?: boolean } = {},
): StrictResult<{ ok: boolean; blockedReasons: string[]; warnings: string[] }> {
  if (!isRec(manifest)) return block(['manifest is not an object']);
  const reasons: string[] = []; const warnings: string[] = [];
  if (manifest.version !== 2) reasons.push(`manifest version ${String(manifest.version)} != 2`);
  if (manifest.mode !== 'agency' && manifest.mode !== 'personal') {
    reasons.push(`mode ${String(manifest.mode)} is unknown — legacy treats anything non-agency as personal-warn`);
  }
  const agency = manifest.mode === 'agency';
  if (!isIso(manifest.createdAt)) reasons.push('createdAt is not a valid ISO timestamp');
  if (typeof manifest.fingerprint !== 'string' || !HEX64.test(manifest.fingerprint)) reasons.push('fingerprint is not a sha256 hex digest');
  if (!Array.isArray(manifest.assets)) reasons.push('assets must be an array');
  if (!Array.isArray(manifest.missingAssetIds) || manifest.missingAssetIds.some((x) => typeof x !== 'string')) {
    reasons.push('missingAssetIds must be strings');
  } else if (manifest.missingAssetIds.length) reasons.push(`missing referenced assets: ${manifest.missingAssetIds.join(', ')}`);
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  if (assets.length === 0 && opts.allowNoAssets !== true) {
    reasons.push('manifest seals zero assets — legacy agency gate passes an empty deliverable; pass allowNoAssets only for a genuinely asset-free reel');
  }
  if (assets.length === 0 && opts.allowNoAssets === true) warnings.push('asset-free manifest explicitly allowed — nothing licence-checked');
  const assetIds = new Set<string>();
  for (const raw of assets) {
    if (!isRec(raw) || typeof raw.id !== 'string' || !raw.id.trim()) { reasons.push('sealed asset without an id'); continue; }
    if (assetIds.has(raw.id)) reasons.push(`duplicate sealed asset id "${raw.id}"`);
    assetIds.add(raw.id);
    if (typeof raw.licence !== 'string' || !raw.licence.trim()) reasons.push(`asset "${raw.id}" licence is absent — unknown, never cleared`);
    else if (raw.commercialAllowed === true && RESTRICTIVE_LICENCE.test(raw.licence)) {
      reasons.push(`asset "${raw.id}" licence "${raw.licence}" is restrictive/unknown yet commercialAllowed=true — verbatim licence contradicts clearance`);
    } else warnings.push(`asset "${raw.id}" licence carried verbatim ("${raw.licence}") — manifest does not clear rights`);
    if (typeof raw.commercialAllowed !== 'boolean') reasons.push(`asset "${raw.id}" commercialAllowed must be a boolean`);
    if (typeof raw.identityHash !== 'string' || !raw.identityHash) reasons.push(`asset "${raw.id}" identityHash is empty`);
    if (typeof raw.identitySha256 !== 'string' || !HEX64.test(raw.identitySha256)) reasons.push(`asset "${raw.id}" identitySha256 is not a sha256 digest`);
    if (!Array.isArray(raw.flags) || raw.flags.some((f) => typeof f !== 'string')) reasons.push(`asset "${raw.id}" flags must be strings`);
  }
  if (!Array.isArray(manifest.qaChecks) || manifest.qaChecks.length === 0) {
    reasons.push('qaChecks is empty — legacy gate passes with no QA measured at all');
  } else {
    for (const raw of manifest.qaChecks as unknown[]) {
      if (!isRec(raw) || typeof raw.id !== 'string' || typeof raw.label !== 'string'
        || !['pass', 'warn', 'fail', 'not_measured'].includes(raw.status as string)
        || typeof raw.measuredValue !== 'string') {
        reasons.push('qaCheck is corrupt (id/label/status/measuredValue)');
      } else if (raw.status === 'fail' || raw.status === 'not_measured') {
        (agency ? reasons : warnings).push(`QA ${raw.id} is ${raw.status}: ${raw.measuredValue}`);
      } else if (raw.status === 'warn') warnings.push(`QA ${raw.id} warns: ${raw.measuredValue}`);
    }
    const ids = new Set((manifest.qaChecks as Array<Record<string, unknown>>).map((c) => c.id));
    for (const need of ['dimensions', 'size']) {
      if (!ids.has(need)) (agency ? reasons : warnings).push(`QA check "${need}" was never recorded — unmeasured is not passed`);
    }
  }
  const finalized = manifest.outputFilename !== undefined || manifest.outputSha256 !== undefined;
  if (!finalized && opts.allowPending !== true) {
    reasons.push('manifest is not finalized (no output filename/sha) — delivery of an unsealed render; pass allowPending only pre-render');
  }
  if (manifest.outputFilename !== undefined
    && (typeof manifest.outputFilename !== 'string' || !manifest.outputFilename.trim()
      || /[\\/]/.test(manifest.outputFilename) || manifest.outputFilename.includes('..'))) {
    reasons.push(`outputFilename ${String(manifest.outputFilename)} must be a bare filename — legacy seals ../../etc/passwd`);
  }
  if (manifest.outputSha256 !== undefined
    && (typeof manifest.outputSha256 !== 'string' || !HEX64.test(manifest.outputSha256))) {
    reasons.push('outputSha256 is not a sha256 hex digest — legacy seals any string');
  }
  if (typeof manifest.outputSha256 === 'string' && HEX64.test(manifest.outputSha256)) {
    if (typeof opts.fileSha256 !== 'string' || !HEX64.test(opts.fileSha256)) {
      reasons.push('fileSha256 not supplied as a sha256 digest — legacy skips the byte check when omitted');
    } else if (opts.fileSha256 !== manifest.outputSha256) reasons.push('delivered file bytes do not match the sealed sha256');
  }
  if (manifest.planFingerprint !== undefined
    && (typeof manifest.planFingerprint !== 'string' || !/^rpf-[0-9a-f]{32}$/.test(manifest.planFingerprint))) {
    reasons.push('planFingerprint is not in rpf-<32 hex> form');
  }
  if (agency && finalized && manifest.planFingerprint === undefined) {
    reasons.push('agency export carries no render-plan fingerprint — stale/swapped file is undetectable');
  }
  if (manifest.measuredLoudness !== undefined) {
    const l = manifest.measuredLoudness;
    if (!isRec(l) || !['export_measured', 'export_unmeasured'].includes(l.source as string)) {
      reasons.push('measuredLoudness is corrupt');
    } else if (l.source === 'export_measured'
      && (!fin(l.measuredLufs) || (l.measuredLufs as number) < -70 || (l.measuredLufs as number) > 0
        || !fin(l.measuredTruePeakDb) || (l.measuredTruePeakDb as number) < -70 || (l.measuredTruePeakDb as number) > 3)) {
      reasons.push('measuredLoudness claims export_measured with NaN/out-of-range values — legacy seals them');
    } else if (l.source === 'export_unmeasured') warnings.push('loudness unmeasured on the rendered file — disclosed, not passed');
  }
  if (manifest.batch29Audit !== undefined) {
    const a = manifest.batch29Audit;
    if (!isRec(a) || !['pass', 'warn', 'block'].includes(a.verdict as string)
      || !Array.isArray(a.blockedReasons) || !Array.isArray(a.warnings) || typeof a.disclosure !== 'string') {
      reasons.push('batch29Audit summary is corrupt');
    } else if (a.verdict === 'pass' && a.blockedReasons.length > 0) {
      reasons.push('batch29Audit verdict pass carries blockedReasons — contradictory seal');
    } else if (a.verdict === 'block') (agency ? reasons : warnings).push(`sealed audit blocked: ${a.blockedReasons.join(' ')}`);
  }
  if (manifest.voiceDisclosure !== undefined) {
    const v = manifest.voiceDisclosure;
    if (!isRec(v) || !['human_recorded', 'synthetic_tts', 'mixed', 'unknown', 'none'].includes(v.kind as string)
      || typeof v.disclosureText !== 'string' || !v.disclosureText.trim()) {
      reasons.push('voiceDisclosure is corrupt');
    } else {
      if (v.blocked === true) reasons.push(`voice source is blocked (${String(v.blockedReason ?? v.kind)}) — labelling does not clear it`);
      if (v.kind === 'unknown') (agency ? reasons : warnings).push('voice source unverified — never claimed human');
      if (v.kind === 'human_recorded' && v.usesAiVoice !== false) reasons.push('human_recorded disclosure with usesAiVoice != false is contradictory');
      if ((v.kind === 'synthetic_tts' || v.kind === 'mixed') && v.usesAiVoice !== true) {
        reasons.push(`${v.kind} disclosure without usesAiVoice=true would ship unlabelled AI voice`);
      }
      warnings.push('voice disclosure is a sealed caller claim — this gate does not independently verify the take');
    }
  } else if (agency) warnings.push('no voice disclosure sealed — voice source unrecorded, not verified');
  if (!Array.isArray(currentEntries)) reasons.push('currentEntries must be an array');
  const current = new Map<string, Record<string, unknown>>();
  if (Array.isArray(currentEntries)) {
    for (const raw of currentEntries as unknown[]) {
      if (!isRec(raw) || typeof raw.id !== 'string') { reasons.push('current registry entry without an id'); continue; }
      if (current.has(raw.id)) reasons.push(`duplicate current registry id "${raw.id}" — legacy last-wins launders licence/identity`);
      current.set(raw.id, raw);
    }
  }
  for (const raw of assets) {
    if (!isRec(raw) || typeof raw.id !== 'string') continue;
    const nowEntry = current.get(raw.id);
    if (!nowEntry) { reasons.push(`asset "${raw.id}" is absent from the current registry`); continue; }
    // Legacy compares identityHash only: a same-hash licence swap passes.
    if (nowEntry.licence !== raw.licence || nowEntry.commercialAllowed !== raw.commercialAllowed
      || (nowEntry.creditName ?? undefined) !== (raw.attribution ?? undefined)) {
      reasons.push(`asset "${raw.id}" licence/commercial/credit changed since sealing ("${String(raw.licence)}" -> "${String(nowEntry.licence)}") — legacy hash-only drift check misses a same-hash swap; re-export to reseal`);
    }
  }
  if (reasons.length) return block(reasons, warnings);
  if (!verifyManifestFingerprint(manifest as unknown as ExportManifest)) {
    return block(['manifest fingerprint does not verify — altered after sealing'], warnings);
  }
  const gate = manifestGate(manifest as unknown as ExportManifest, currentEntries as RegistryEntry[], {
    fileSha256: typeof opts.fileSha256 === 'string' ? opts.fileSha256 : undefined,
    expectedPlanFingerprint: typeof opts.expectedPlanFingerprint === 'string' ? opts.expectedPlanFingerprint : undefined,
    stampedPlanFingerprint: typeof opts.stampedPlanFingerprint === 'string' ? opts.stampedPlanFingerprint : undefined,
  });
  if (!gate.ok) return block(gate.blockedReasons, [...warnings, ...gate.warnings]);
  return pass(gate, [...warnings, ...gate.warnings]);
}

/* 4. AGENCY APPROVAL TOKEN: garbage expiry / NaN clock verify
ok:true, empty ids and 100-year ttl issue, non-string presented
throws. Raw token is never returned by the verify guard. */
export function strictIssueApprovalToken(input: unknown): StrictResult<{ token: string; record: ApprovalTokenRecord }> {
  if (!isRec(input)) return block(['token issue input is not an object']);
  const reasons: string[] = [];
  for (const f of ['clientId', 'clipId'] as const) {
    if (typeof input[f] !== 'string' || !(input[f] as string).trim() || (input[f] as string).length > 128
      || INVISIBLE.test(input[f] as string)) {
      reasons.push(`${f} must be a non-empty string <=128 chars — legacy issues tokens for empty ids`);
    }
  }
  const ttl = input.ttlMs === undefined ? 7 * 24 * 3600_000 : input.ttlMs;
  if (!fin(ttl) || ttl < 60_000 || ttl > 30 * 24 * 3600_000) {
    reasons.push(`ttlMs ${String(input.ttlMs)} must be finite in 1min..30days — legacy throws on NaN and accepts 100 years`);
  }
  if (input.now !== undefined && (!(input.now instanceof Date) || !Number.isFinite(input.now.getTime()))) {
    reasons.push('now must be a valid Date');
  }
  if (reasons.length) return block(reasons);
  const issued = issueApprovalToken({
    clientId: input.clientId as string, clipId: input.clipId as string,
    ttlMs: ttl as number, now: input.now as Date | undefined,
  });
  return pass(issued, ['persist only the record (hash); the raw token is shown once and never logged']);
}
export function strictVerifyApprovalToken(
  record: unknown, presented: unknown, expect: unknown, now: unknown = new Date(),
): StrictResult<{ clientId: string; clipId: string; expiresAt: string }> {
  const reasons: string[] = [];
  if (!isRec(record)) return block(['token record is not an object — legacy throws']);
  if (!isRec(expect) || typeof expect.clientId !== 'string' || typeof expect.clipId !== 'string') {
    return block(['expected clientId/clipId are required']);
  }
  if (typeof record.tokenHash !== 'string' || !HEX64.test(record.tokenHash)) reasons.push('tokenHash is not a lowercase sha256 digest');
  if (record.clientId !== expect.clientId || record.clipId !== expect.clipId) reasons.push('token record does not match this client/clip');
  if (!isIso(record.expiresAt)) reasons.push('expiresAt is not a valid ISO timestamp — legacy Date.parse NaN comparison verifies ok:true forever');
  if (record.usedAt !== undefined && !isIso(record.usedAt)) reasons.push('usedAt is present but not a valid ISO timestamp (empty string counts as unused in legacy)');
  if (typeof presented !== 'string' || presented.length < 20 || presented.length > 200 || !/^[A-Za-z0-9_-]+$/.test(presented)) {
    reasons.push('presented token is not a plausible base64url token — legacy throws on non-strings');
  }
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    reasons.push('clock reading is invalid — legacy NaN clock verifies ok:true');
  }
  if (reasons.length) return block(reasons);
  if (Date.parse(record.expiresAt as string) <= (now as Date).getTime()) return block(['approval token expired']);
  if (record.usedAt !== undefined) return block(['approval token already used (single-use)']);
  const verdict = verifyApprovalToken(record as unknown as ApprovalTokenRecord, presented as string,
    { clientId: expect.clientId as string, clipId: expect.clipId as string }, now as Date);
  if (!verdict.ok) return block([verdict.reason ?? 'approval token invalid']);
  return pass({ clientId: expect.clientId as string, clipId: expect.clipId as string, expiresAt: record.expiresAt as string });
}

/* 5. CREATOR REVIEW GATE: stored fingerprint + omitted current
fingerprint passes, missing platform defaults to upload scope,
orphan record passes. Guard binds record, client, platform, token
and fingerprint before the legacy gate runs. */
export function strictCreatorReviewGate(input: unknown): StrictResult<CreatorReviewVerdict> {
  if (!isRec(input)) return block(['review gate input is not an object']);
  const reasons: string[] = []; const warnings: string[] = [];
  const { ws, record } = input as { ws?: unknown; record?: unknown };
  if (!isRec(ws) || !isRec(record)) return block(['ws and record must be objects']);
  if (typeof record.id !== 'string' || !record.id.trim() || typeof record.clientId !== 'string' || !record.clientId.trim()) {
    reasons.push('record id/clientId are required');
  }
  if (record.status !== 'pending_client_approval') reasons.push(`clip status ${String(record.status)} is not pending_client_approval — review link is closed`);
  if (!['youtube', 'instagram', 'upload'].includes(record.platform as string)) {
    reasons.push(`platform ${String(record.platform)} must be explicit youtube/instagram/upload — legacy defaults missing platform to upload scope and passes a youtube-only authorization`);
  }
  const drafts = Array.isArray(ws.agencyClipDrafts) ? ws.agencyClipDrafts : null;
  if (!drafts) reasons.push('ws.agencyClipDrafts must be an array');
  else {
    const matches = drafts.filter((d) => isRec(d) && d.id === record.id && d.clientId === record.clientId);
    if (matches.length !== 1) reasons.push(`record appears ${matches.length} times in workspace drafts — orphan/duplicate records pass legacy`);
    else if (matches[0] !== record && JSON.stringify(matches[0]) !== JSON.stringify(record)) {
      warnings.push('record copy differs from the stored draft — gate reads the supplied copy');
    }
  }
  const clients = Array.isArray(ws.agencyClients) ? ws.agencyClients : null;
  if (!clients) reasons.push('ws.agencyClients must be an array');
  else {
    const matches = clients.filter((c) => isRec(c) && c.id === record.clientId);
    if (matches.length !== 1) reasons.push(`client "${String(record.clientId)}" appears ${matches.length} times — duplicate client records make authorization ambiguous`);
  }
  const stored = record.internalApprovedFingerprint;
  if (typeof stored !== 'string' || stored.trim().length < 8) {
    reasons.push('no internal-approved fingerprint bound — an unbound review link cannot prove the creator sees the approved content');
  }
  if (typeof input.linkedReelFingerprint !== 'string' || !(input.linkedReelFingerprint as string).trim()) {
    reasons.push('current linkedReelFingerprint not supplied — legacy passes a stored fingerprint when the caller omits the current one');
  }
  if (input.legacyLinkedReelFingerprint !== undefined
    && (typeof input.legacyLinkedReelFingerprint !== 'string' || input.legacyBindingSafe !== true)) {
    reasons.push('legacy fingerprint path requires legacyBindingSafe === true from a real safety audit');
  }
  const now = input.now === undefined ? new Date() : input.now;
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) reasons.push('clock reading is invalid');
  if (reasons.length) return block(reasons, warnings);
  const tokenCheck = strictVerifyApprovalToken(record.approvalTokenRecord, input.presentedToken,
    { clientId: record.clientId, clipId: record.id }, now);
  if (tokenCheck.verdict === 'block') return block(tokenCheck.reasons.map((r) => `token: ${r}`), warnings);
  const verdict = creatorReviewGate({
    ws, record, presentedToken: input.presentedToken as string,
    linkedReelFingerprint: input.linkedReelFingerprint as string,
    legacyLinkedReelFingerprint: input.legacyLinkedReelFingerprint as string | undefined,
    legacyBindingSafe: input.legacyBindingSafe as boolean | undefined,
    now: now as Date,
  });
  if (!verdict.ok) return block([`${verdict.code ?? 'REVIEW_CLOSED'}: ${verdict.reason ?? 'review closed'}`], warnings);
  return pass(verdict, [...warnings, 'preview only — creator decision still binds the fingerprint at approval; nothing posts from this gate']);
}

/* 6. DISTILLATION (originality evidence): same video x3 mints a
rule, prompt-block injection via labels, forged manifest counts
and traversal paths parse clean. Distinct-video evidence only. */
export interface StrictDistillation {
  aggregate: CategoryAggregate;
  entries: DistilledKnowledgeBookEntry[];
  promptBlock: string;
  distinctVideos: number;
}
export function strictDistillationAggregate(styles: unknown, opts: unknown): StrictResult<StrictDistillation> {
  if (!isRec(opts)) return block(['distillation opts must be an object']);
  const reasons: string[] = []; const warnings: string[] = [];
  for (const f of ['source', 'category'] as const) {
    if (typeof opts[f] !== 'string' || !SLUG.test(opts[f] as string)) {
      reasons.push(`${f} ${String(opts[f])} must be a lowercase slug — legacy splices it into the prompt block (newline injection) and file paths`);
    }
  }
  if (!Array.isArray(styles) || styles.length === 0 || styles.length > 500) {
    return block([...reasons, 'styles must be a non-empty array (<=500) — empty input is unmeasured, not a zero rule']);
  }
  const seenIds = new Set<string>(); const seenVideos = new Set<string>();
  styles.forEach((raw, i) => {
    if (!isLearnedEditingStyle(raw)) { reasons.push(`style ${i + 1} fails isLearnedEditingStyle — legacy silently skips it and still mints rules from the rest`); return; }
    if (seenIds.has(raw.id)) reasons.push(`duplicate style id "${raw.id}" — same video counted twice toward n`);
    seenIds.add(raw.id);
    const videoKey = (raw.sourceUrl ? videoIdFromUrl(raw.sourceUrl) : null)
      ?? (raw.sourceUrl ? raw.sourceUrl.trim().toLowerCase() : `id:${raw.id}`);
    if (seenVideos.has(videoKey)) reasons.push(`duplicate source video "${videoKey}" under another id — one video x3 reaches n=3 in legacy`);
    seenVideos.add(videoKey);
    if (!isIso(raw.analyzedAt) || Date.parse(raw.analyzedAt) > Date.now() + 864e5) {
      reasons.push(`style ${raw.id} analyzedAt ${raw.analyzedAt} is not a valid past ISO timestamp — legacy sorts garbage as latest`);
    }
    if (raw.model.length > 80 || /[\r\n]/.test(raw.model) || INVISIBLE.test(raw.model)) {
      reasons.push(`style ${raw.id} model label carries newline/invisible characters into citations`);
    }
    const p = raw.patterns;
    if (!fin(p.avgShotLengthSec) || p.avgShotLengthSec < 0.1 || p.avgShotLengthSec > 60
      || !fin(p.cutsPerMinute) || p.cutsPerMinute < 0 || p.cutsPerMinute > 300) {
      reasons.push(`style ${raw.id} pacing figures are corrupt/out of range`);
    } else if (p.cutsPerMinute > 0 && Math.abs(p.cutsPerMinute - 60 / p.avgShotLengthSec) > Math.max(10, p.cutsPerMinute)) {
      warnings.push(`style ${raw.id} cuts/min ${p.cutsPerMinute} disagrees with avg shot ${p.avgShotLengthSec}s — measured figures, kept verbatim`);
    }
    const texts = [p.captionStyle, p.captionAnimation, p.colorLook, p.hookStyle,
      ...p.transitions, ...p.effects, ...p.structure, ...p.strengths, ...p.replicate];
    if (texts.some((t) => typeof t !== 'string' || /[\r\n]/.test(t) || INVISIBLE.test(t) || t.length > 120)) {
      reasons.push(`style ${raw.id} pattern text carries newline/invisible/overlong content into the prompt block`);
    }
    if (!Array.isArray(p.structure) || p.structure.length === 0 || p.structure.length > 12) {
      reasons.push(`style ${raw.id} structure must be 1..12 beats`);
    }
  });
  if (reasons.length) return block(reasons, warnings);
  const aggregate = aggregateStyles(styles, { source: opts.source as string, category: opts.category as string });
  const insufficient = insufficientDataReason(aggregate);
  if (insufficient) return block([insufficient], warnings);
  if (aggregate.invalidSkipped > 0) return block([`${aggregate.invalidSkipped} invalid style(s) were skipped`], warnings);
  const entries = generateKnowledgeBookEntries(aggregate);
  const promptBlock = buildAggregatePromptBlock(aggregate);
  if (entries.length === 0 || !promptBlock) return block(['aggregate produced no entries/prompt block despite n>=3'], warnings);
  warnings.push(`n=${aggregate.n} distinct videos — a pattern prior, not a quality guarantee; source licence for learned styles is not cleared by aggregation`);
  return pass({ aggregate, entries, promptBlock, distinctVideos: seenVideos.size }, warnings);
}
export function strictDistillationManifest(text: unknown): StrictResult<KnowledgeBaseManifest> {
  if (typeof text !== 'string') return block(['manifest text must be a string']);
  let manifest: KnowledgeBaseManifest;
  try { manifest = parseManifest(text); } catch (e) { return block([(e as Error).message]); }
  const reasons: string[] = [];
  if (!SLUG.test(manifest.source ?? '') || !SLUG.test(manifest.category ?? '')) {
    reasons.push(`manifest source/category "${manifest.source}/${manifest.category}" are not slugs — legacy accepts ../evil`);
  }
  if (manifest.videoCount !== manifest.videos.length) {
    reasons.push(`videoCount ${manifest.videoCount} != videos.length ${manifest.videos.length} — forged count inflates n`);
  }
  const models = [...new Set(manifest.videos.map((v) => v?.model))].sort();
  if (!Array.isArray(manifest.models) || JSON.stringify([...manifest.models].sort()) !== JSON.stringify(models)) {
    reasons.push('models list does not match the videos in the manifest');
  }
  if (!isIso(manifest.updatedAt)) reasons.push('updatedAt is not a valid ISO timestamp');
  const ids = new Set<string>(); const paths = new Set<string>();
  manifest.videos.forEach((v, i) => {
    if (!isRec(v) || typeof v.id !== 'string' || !v.id.trim()
      || typeof v.profilePath !== 'string' || typeof v.model !== 'string' || !isIso(v.analyzedAt)) {
      reasons.push(`videos[${i}] is corrupt`); return;
    }
    if (ids.has(v.id)) reasons.push(`duplicate manifest video id "${v.id}"`);
    ids.add(v.id);
    if (paths.has(v.profilePath)) reasons.push(`duplicate profilePath "${v.profilePath}" — profiles overwrite each other`);
    paths.add(v.profilePath);
    if (v.profilePath.startsWith('/') || v.profilePath.split('/').includes('..')
      || !v.profilePath.startsWith(`${manifest.source}/${manifest.category}/`)
      || !v.profilePath.endsWith('.profile.json')) {
      reasons.push(`videos[${i}] profilePath "${v.profilePath}" escapes the knowledge-base folder — legacy accepts ../../etc/passwd`);
    }
  });
  manifest.failures.forEach((f, i) => {
    if (!isRec(f) || typeof f.error !== 'string' || !isIso(f.at)) reasons.push(`failures[${i}] is corrupt`);
  });
  if (reasons.length) return block(reasons);
  return pass(manifest, ['manifest shape verified only — profile contents and source rights are not verified here']);
}

/* 7. EYES & EARS (evidence honesty): forged 99 clamps to measured
10, Infinity/NaN evidence reads available, empty PCM reports 100%
silence. Evidence is caller-attested; scores stay the model's own. */
export function strictPcmAnalysis(samples: unknown, sampleRate: unknown): StrictResult<NonSpeechAudioAnalysis> {
  if (!(samples instanceof Int16Array)) return block(['samples must be an Int16Array of PCM16']);
  if (!Number.isInteger(sampleRate) || (sampleRate as number) < 8000 || (sampleRate as number) > 48000) {
    return block([`sampleRate ${String(sampleRate)} must be an integer in 8000..48000 — legacy NaN rate yields NaN segment times at 100% silence`]);
  }
  const seconds = samples.length / (sampleRate as number);
  if (seconds < 1) return block([`only ${seconds.toFixed(2)}s of PCM — legacy reports empty/short audio as 100% silence; ratios are unmeasured`]);
  if (seconds > 600) return block([`${seconds.toFixed(0)}s of PCM exceeds the 600s analysis bound`]);
  const analysis = analyzeAudioSegmentsFromPcm16(samples, sampleRate as number);
  const sum = analysis.silenceRatioPct + analysis.speechRatioPct + analysis.musicOrTonalRatioPct;
  if (analysis.segments.length === 0 || Math.abs(sum - 100) > 2
    || analysis.segments.some((s) => !fin(s.startSec) || !fin(s.endSec) || s.endSec <= s.startSec || s.endSec > seconds + 0.01)) {
    return block(['PCM analysis returned corrupt segments/ratios']);
  }
  const warnings = ['window classifier is a deterministic proxy (RMS/ZCR/crest), not speech recognition'];
  if (analysis.silenceRatioPct >= 99) warnings.push('track is effectively silent — no voice/music evidence to score');
  return pass(analysis, warnings);
}
export interface StrictEyesEars {
  overallScore: number; scoredDimensionCount: number;
  analysisStatus: string; citations: unknown[];
}
export function strictEyesAndEarsEvidence(params: unknown): StrictResult<StrictEyesEars> {
  if (!isRec(params)) return block(['eyes/ears params must be an object']);
  const reasons: string[] = []; const warnings: string[] = [];
  const frames = params.frames; const lines = params.transcriptLines;
  if (!Array.isArray(frames) || frames.length > 32) reasons.push('frames must be an array (<=32)');
  if (!Array.isArray(lines) || lines.length > 500) reasons.push('transcriptLines must be an array (<=500)');
  let prevT = -Infinity;
  if (Array.isArray(frames)) frames.forEach((raw, i) => {
    if (!isRec(raw)) { reasons.push(`frame ${i + 1} is not an object`); return; }
    if (!fin(raw.timestampSec) || raw.timestampSec < 0 || raw.timestampSec > 600) {
      reasons.push(`frame ${i + 1} timestampSec ${String(raw.timestampSec)} is corrupt — legacy cites "Frame @ Infinitys"`);
    } else {
      if (raw.timestampSec < prevT) reasons.push(`frame ${i + 1} is out of time order`);
      prevT = Math.max(prevT, raw.timestampSec);
    }
    if (typeof raw.visionModel !== 'string' || !raw.visionModel.trim()) reasons.push(`frame ${i + 1} visionModel is absent`);
    if (raw.visionModel !== 'unavailable'
      && (!fin(raw.thumbnailScore) || raw.thumbnailScore < 0 || raw.thumbnailScore > 10)) {
      reasons.push(`frame ${i + 1} thumbnailScore ${String(raw.thumbnailScore)} is outside 0..10 — legacy clamps a forged 99 to a measured 10.0`);
    }
    for (const f of ['action', 'facesAndEmotion', 'onScreenText'] as const) {
      if (typeof raw[f] !== 'string' || (raw[f] as string).length > 500
        || /[\r\n]/.test(raw[f] as string) || INVISIBLE.test(raw[f] as string)) {
        reasons.push(`frame ${i + 1} ${f} must be a single-line string <=500 chars — it reaches the critique prompt verbatim`);
      }
    }
  });
  let prevEnd = -Infinity;
  if (Array.isArray(lines)) lines.forEach((raw, i) => {
    if (!isRec(raw) || !fin(raw.startSec) || !fin(raw.endSec)
      || raw.startSec < 0 || raw.endSec <= raw.startSec || raw.endSec > 600) {
      reasons.push(`transcript line ${i + 1} window is corrupt — legacy cites NaNs–Infinitys`); return;
    }
    if (raw.startSec < prevEnd - 0.01) reasons.push(`transcript line ${i + 1} overlaps the previous line`);
    prevEnd = Math.max(prevEnd, raw.endSec);
    if (typeof raw.text !== 'string' || !raw.text.trim() || /[\r\n]/.test(raw.text) || INVISIBLE.test(raw.text)) {
      reasons.push(`transcript line ${i + 1} text must be non-empty single-line without invisible characters`);
    }
    if (typeof raw.sttEngine !== 'string' || !raw.sttEngine.trim()) reasons.push(`transcript line ${i + 1} sttEngine is absent`);
  });
  if (params.bpm !== null && params.bpm !== undefined
    && (!fin(params.bpm) || params.bpm < 40 || params.bpm > 220)) {
    reasons.push(`bpm ${String(params.bpm)} is unmeasured/corrupt — legacy Infinity bpm reads as beat evidence`);
  }
  if (typeof params.beatSynced !== 'boolean') reasons.push('beatSynced must be a boolean');
  if (params.loudness !== null && params.loudness !== undefined) {
    const l = params.loudness;
    if (!isRec(l) || !fin(l.rmsDb) || l.rmsDb < -70 || l.rmsDb > 0
      || !fin(l.peakDb) || l.peakDb < -70 || l.peakDb > 3
      || !Number.isInteger(l.clippedSamples) || (l.clippedSamples as number) < 0
      || !fin(l.durationSec) || l.durationSec <= 0 || !fin(l.estimatedLufs)) {
      reasons.push('loudness report is corrupt (NaN/Infinity/negative clips) — legacy reads it as available evidence');
    }
  }
  if (params.nonSpeech !== null && params.nonSpeech !== undefined) {
    const n = params.nonSpeech;
    if (!isRec(n) || !Array.isArray(n.segments)
      || ![n.silenceRatioPct, n.speechRatioPct, n.musicOrTonalRatioPct].every((v) => fin(v) && v >= 0 && v <= 100)) {
      reasons.push('nonSpeech analysis is corrupt');
    }
  }
  const hasSignal = (Array.isArray(frames) && frames.some((f) => isRec(f) && f.visionModel !== 'unavailable'))
    || (Array.isArray(lines) && lines.length > 0)
    || params.loudness != null || (fin(params.bpm) && params.bpm > 0);
  if (!hasSignal) reasons.push('no real signal (frames/transcript/loudness/bpm all absent) — unavailable, never an empty pass');
  if (reasons.length) return block(reasons, warnings);
  const scored = computeTraceableClipScore(params as never);
  if (!fin(scored.overallScore) || scored.overallScore < 0 || scored.overallScore > 10
    || scored.analysisStatus === 'unavailable') {
    return block([`evidence read is ${scored.analysisStatus} — no score invented`], warnings);
  }
  if (scored.scoredDimensionCount === 0) {
    warnings.push('evidence observed but no dimension carries a real score — overall 0 means unscored, not bad');
  }
  warnings.push('frame/transcript evidence is caller-attested; this guard checks shape, not that a vision/STT model actually ran');
  return pass({
    overallScore: scored.overallScore, scoredDimensionCount: scored.scoredDimensionCount,
    analysisStatus: scored.analysisStatus, citations: scored.citations,
  }, warnings);
}

/* ── NEW quality options (dry first pieces) ─────────────────────
Drivers: hook 2.3, originality 1.5, creator material 0/8,
sound-off legibility. Each planner uses ONLY supplied words/
figures, returns repair directives instead of invented copy, and
never emits a judge score. Live specs + quota honesty below. */

export interface SceneLine { startSec: number; endSec: number; caption: string; spoken?: string; role?: string }
function sceneProblems(scenes: unknown, label: string): { scenes: SceneLine[]; reasons: string[] } {
  const reasons: string[] = [];
  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > 30) {
    return { scenes: [], reasons: [`${label} must be a non-empty array (<=30)`] };
  }
  let prevEnd = -Infinity;
  scenes.forEach((raw, i) => {
    if (!isRec(raw) || !fin(raw.startSec) || !fin(raw.endSec)
      || raw.startSec < 0 || raw.endSec <= raw.startSec || raw.endSec > 600) {
      reasons.push(`scene ${i + 1} window is corrupt`); return;
    }
    if (raw.startSec < prevEnd - 0.01) reasons.push(`scene ${i + 1} overlaps the previous scene`);
    prevEnd = Math.max(prevEnd, raw.endSec);
    if (typeof raw.caption !== 'string' || INVISIBLE.test(raw.caption)) reasons.push(`scene ${i + 1} caption must be a string without invisible characters`);
    if (raw.spoken !== undefined && (typeof raw.spoken !== 'string' || INVISIBLE.test(raw.spoken))) reasons.push(`scene ${i + 1} spoken must be a string`);
  });
  return { scenes: scenes as SceneLine[], reasons };
}

/** Q1 HOOK: first-3-seconds stake echo audit. The binding stake
 * figure/object must be readable (caption) AND spoken inside 3s,
 * in the creator's own words (Unicode/Hindi aware). */
export interface FirstThreeSeconds {
  stakeFigureEchoedInCaption: boolean; stakeFigureEchoedInSpeech: boolean;
  stakeWordsInCaption: string[]; captionGraphemesPerSec: number;
  directives: string[];
}
export function planFirstThreeSeconds(input: unknown): StrictResult<FirstThreeSeconds> {
  if (!isRec(input)) return block(['hook audit input is not an object']);
  const reasons: string[] = [];
  if (typeof input.stakeText !== 'string' || normWords(input.stakeText).length < 3) {
    reasons.push('stakeText must be the creator-supplied stake (>=3 words) — no hook is audited against an invented stake');
  }
  const { scenes, reasons: sr } = sceneProblems(input.scenes, 'scenes');
  reasons.push(...sr);
  if (reasons.length) return block(reasons);
  const stake = input.stakeText as string;
  const stakeDigits = digitsOf(stake);
  const stakeWords = [...new Set(normWords(stake).filter((w) => w.length >= 3))];
  const early = scenes.filter((s) => s.startSec < 3);
  if (early.length === 0) return block(['no scene starts inside the first 3 seconds — hook window is empty']);
  const earlyCaption = early.map((s) => s.caption).join(' ');
  const earlySpoken = early.map((s) => s.spoken ?? '').join(' ');
  const capDigits = new Set(digitsOf(earlyCaption));
  const spokenDigits = new Set(digitsOf(earlySpoken));
  const invented = [...capDigits, ...spokenDigits].filter((d) => !stakeDigits.includes(d));
  if (invented.length) {
    return block([`first-3s figure(s) ${invented.join(', ')} are not in the supplied stake — invented hook numbers block`]);
  }
  const capWords = new Set(normWords(earlyCaption));
  const echoed = stakeWords.filter((w) => capWords.has(w));
  const first = early[0];
  const gps = graphemeLen(first.caption.trim()) / Math.max(0.1, Math.min(3, first.endSec) - first.startSec);
  const directives: string[] = [];
  const figCap = stakeDigits.length === 0 || stakeDigits.some((d) => capDigits.has(d));
  const figSpeech = stakeDigits.length === 0 || stakeDigits.some((d) => spokenDigits.has(d));
  if (!figCap) directives.push(`put the stake figure (${stakeDigits.join('/')}) in the first caption — sound-off viewers never hear it`);
  if (!figSpeech && earlySpoken.trim()) directives.push(`say the stake figure (${stakeDigits.join('/')}) inside 3s — caption-only stakes read as clickbait when unmuted`);
  if (!earlySpoken.trim()) directives.push('no spoken line inside 3s — text-led hook; creator take or disclosed TTS needed for the voice driver');
  if (echoed.length < Math.min(2, stakeWords.length)) {
    directives.push(`first caption echoes ${echoed.length} stake word(s); reuse the creator's own stake words (${stakeWords.slice(0, 6).join(', ')}) instead of generic hook copy`);
  }
  if (gps > 17) directives.push(`first caption runs ${gps.toFixed(1)} graphemes/sec (>17) — trim to the stake words only or hold the scene longer`);
  const warnings = ['dry audit of supplied copy only — not a retention prediction, no judge score'];
  const value: FirstThreeSeconds = {
    stakeFigureEchoedInCaption: figCap, stakeFigureEchoedInSpeech: figSpeech,
    stakeWordsInCaption: echoed, captionGraphemesPerSec: Math.round(gps * 10) / 10, directives,
  };
  return directives.length ? pass(value, [...warnings, ...directives]) : pass(value, warnings);
}

/** Q2 ORIGINALITY: near-duplicate hook detection vs the creator's
 * own prior hooks + a second-use beat built only from supplied
 * material. Blocks when the angle is a re-skin with no new use. */
export interface OriginalitySecondUse {
  maxPriorSimilarity: number; nearestPriorHook: string | null;
  secondUseOptions: string[]; directives: string[];
}
export function planOriginalitySecondUse(input: unknown): StrictResult<OriginalitySecondUse> {
  if (!isRec(input)) return block(['originality input is not an object']);
  const reasons: string[] = [];
  if (typeof input.hookText !== 'string' || normWords(input.hookText).length < 3) reasons.push('hookText must be >=3 words');
  if (typeof input.stakeText !== 'string' || normWords(input.stakeText).length < 3) reasons.push('stakeText (creator-supplied) is required');
  if (!Array.isArray(input.priorHooks) || input.priorHooks.some((h) => typeof h !== 'string')) {
    reasons.push('priorHooks must be an array of the creator\'s own previous hook strings (empty array = first reel, disclosed)');
  }
  if (input.secondUseText !== undefined && typeof input.secondUseText !== 'string') reasons.push('secondUseText must be a string');
  if (reasons.length) return block(reasons);
  const hookWords = new Set(normWords(input.hookText as string));
  let maxSim = 0; let nearest: string | null = null;
  for (const prior of input.priorHooks as string[]) {
    const pw = new Set(normWords(prior));
    if (!pw.size) continue;
    const inter = [...hookWords].filter((w) => pw.has(w)).length;
    const sim = inter / new Set([...hookWords, ...pw]).size;
    if (sim > maxSim) { maxSim = sim; nearest = prior; }
  }
  const stakeDigits = digitsOf(input.stakeText as string);
  const secondUse = typeof input.secondUseText === 'string' ? input.secondUseText.trim() : '';
  if (secondUse) {
    const invented = digitsOf(secondUse).filter((d) => !stakeDigits.includes(d));
    if (invented.length) return block([`second-use beat carries unsupplied figure(s) ${invented.join(', ')} — reuse the stake figure, do not invent a new claim`]);
  }
  const directives: string[] = [];
  if (maxSim >= 0.6) directives.push(`hook is ${Math.round(maxSim * 100)}% word-identical to a prior hook ("${nearest}") — change the angle, not just the figure`);
  if (!secondUse) {
    directives.push('no second-use beat supplied: add one save-worthy reuse of the stake (checklist, before/after, cost-of-inaction) in the creator\'s words');
  }
  const options = [
    `contrast: stake figure (${stakeDigits[0] ?? 'supplied figure'}) vs the creator's current state, both from supplied text`,
    'checklist: 3 supplied steps the viewer can save and reuse',
    'cost-of-inaction: what staying put costs, using only the stake figure',
  ];
  const warnings = ['similarity is word-overlap vs supplied priors only — not a platform originality verdict'];
  if ((input.priorHooks as string[]).length === 0) warnings.push('no prior hooks supplied — duplicate check is unmeasured, not passed');
  const value: OriginalitySecondUse = {
    maxPriorSimilarity: Math.round(maxSim * 100) / 100, nearestPriorHook: nearest,
    secondUseOptions: options, directives,
  };
  return pass(value, [...warnings, ...directives]);
}

/** Q3 CREATOR MATERIAL (0/8): micro-take planner — at most 3 takes,
 * <=12s total, lines verbatim from the supplied script, plus a
 * recorded-take acceptance check (metadata only, no quality claim). */
export interface MicroTake { sceneIndex: number; line: string; maxSec: number; framing: string }
export function planCreatorMicroTakes(input: unknown): StrictResult<{ takes: MicroTake[]; totalMaxSec: number }> {
  if (!isRec(input)) return block(['micro-take input is not an object']);
  const { scenes, reasons } = sceneProblems(input.scenes, 'scenes');
  if (reasons.length) return block(reasons);
  const spoken = scenes.map((s, i) => ({ s, i })).filter(({ s }) => (s.spoken ?? '').trim());
  if (spoken.length === 0) {
    return block(['no spoken lines supplied — a shot list cannot invent the creator\'s words; supply the script first']);
  }
  const picks = [spoken[0], spoken[Math.floor(spoken.length / 2)], spoken[spoken.length - 1]]
    .filter((p, i, a) => a.findIndex((q) => q.i === p.i) === i).slice(0, 3);
  const takes: MicroTake[] = picks.map(({ s, i }) => ({
    sceneIndex: i,
    line: (s.spoken as string).trim(),
    maxSec: Math.min(4, Math.max(1, Math.round((s.endSec - s.startSec) * 10) / 10)),
    framing: i === spoken[0].i ? 'face to camera, stake figure on screen' : 'face or hands/screen, caption carries the figure',
  }));
  const totalMaxSec = Math.round(takes.reduce((a, t) => a + t.maxSec, 0) * 10) / 10;
  return pass({ takes, totalMaxSec }, [
    `${takes.length} take(s), <=${totalMaxSec}s total — smallest creator ask that moves material off 0/8`,
    'lines are verbatim from the supplied script; unrecorded takes stay disclosed text-card/TTS, never labelled human',
  ]);
}
export function strictRecordedTake(take: unknown, planned: unknown): StrictResult<{ sceneIndex: number; durationSec: number }> {
  if (!isRec(take) || !isRec(planned)) return block(['take and planned take must be objects']);
  const reasons: string[] = [];
  if (!Number.isInteger(take.sceneIndex) || take.sceneIndex !== planned.sceneIndex) reasons.push('take sceneIndex does not match the planned take');
  if (!fin(take.durationSec) || take.durationSec < 0.5 || take.durationSec > 30) reasons.push(`durationSec ${String(take.durationSec)} must be finite in 0.5..30`);
  if (typeof take.sha256 !== 'string' || !HEX64.test(take.sha256)) reasons.push('take sha256 is not a sha256 digest — unbound audio cannot be claimed as the recorded take');
  if (typeof take.scriptHash !== 'string' || !HEX64.test(take.scriptHash)) reasons.push('scriptHash is not a sha256 digest — take is not bound to the planned line');
  if (take.licenceNote !== undefined && typeof take.licenceNote !== 'string') reasons.push('licenceNote must be a string');
  if (reasons.length) return block(reasons);
  return pass(
    { sceneIndex: take.sceneIndex as number, durationSec: take.durationSec as number },
    ['metadata acceptance only — audibility/quality still need ears evidence + human approval; licence carried verbatim, never cleared'],
  );
}

/** Q4 SOUND-OFF LADDER: captions alone must tell stake -> proof ->
 * payoff, each readable inside its scene (grapheme rate, Hindi-safe). */
export interface SoundOffLadder { readableScenes: number; totalScenes: number; directives: string[] }
export function planSoundOffLadder(input: unknown): StrictResult<SoundOffLadder> {
  if (!isRec(input)) return block(['sound-off input is not an object']);
  const { scenes, reasons } = sceneProblems(input.scenes, 'scenes');
  if (reasons.length) return block(reasons);
  const directives: string[] = []; let readable = 0;
  scenes.forEach((s, i) => {
    const cap = s.caption.trim();
    if (!cap) { directives.push(`scene ${i + 1} has no caption — sound-off story breaks here`); return; }
    const words = normWords(cap).length;
    const rate = graphemeLen(cap) / Math.max(0.1, s.endSec - s.startSec);
    if (words > 9) directives.push(`scene ${i + 1} caption is ${words} words (>9) — trim to supplied stake/proof words`);
    else if (rate > 17) directives.push(`scene ${i + 1} caption runs ${rate.toFixed(1)} graphemes/sec (>17) — hold longer or trim`);
    else readable++;
  });
  const roles = new Set(scenes.map((s) => s.role).filter(Boolean));
  for (const need of ['stake', 'proof', 'payoff']) {
    if (!roles.has(need)) directives.push(`no scene carries the "${need}" role — caption ladder cannot tell the story muted`);
  }
  const warnings = ['dry legibility audit only — no muted-viewer test has run'];
  return pass({ readableScenes: readable, totalScenes: scenes.length, directives },
    [...warnings, ...directives]);
}

/** Q5 VOICE-FIRST DUCK REHEARSAL: drop must not land on the first
 * spoken word, duck must stay in the intelligible band, voice
 * coverage disclosed. Reuses the strict BGM guard (dry graph). */
export interface VoiceDuckRehearsal {
  voiceCoveragePct: number; dropSec: number; firstSpokenSec: number | null;
  effectiveDuckGainUnderVoice: number | null; directives: string[];
}
export function planVoiceDuckRehearsal(
  bgmPlan: unknown, licence: { licenceNote?: unknown; commercialAllowed?: unknown } = {},
): StrictResult<VoiceDuckRehearsal> {
  const strict = strictBgmArrangePlan(bgmPlan, licence);
  if (strict.verdict === 'block' || !strict.value) return block(strict.reasons, strict.warnings);
  const plan = bgmPlan as BgmArrangePlan;
  const windows = plan.voiceWindows ?? [];
  const directives: string[] = [];
  const voiceSec = windows.reduce((a, w) => a + (w.endSec - w.startSec), 0);
  const coverage = Math.round((voiceSec / plan.reelDurationSec) * 100);
  const firstSpoken = windows.length ? windows[0].startSec : null;
  if (firstSpoken !== null && Math.abs(strict.value.dropSec - firstSpoken) < 0.25) {
    directives.push(`BGM drop at ${strict.value.dropSec}s lands on the first spoken word (${firstSpoken}s) — move the drop >=0.25s away so the stake line is intelligible`);
  }
  if (windows.length === 0) directives.push('no voice windows — bed plays unducked; voice driver stays unmeasured until a take/TTS timing exists');
  if (coverage > 85) directives.push(`voice covers ${coverage}% of the reel — no breather for the bed; consider a payoff gap`);
  return pass({
    voiceCoveragePct: coverage, dropSec: strict.value.dropSec, firstSpokenSec: firstSpoken,
    effectiveDuckGainUnderVoice: strict.value.effectiveDuckGainUnderVoice, directives,
  }, [...strict.warnings, ...directives]);
}

/** Live follow-ups, spec-only with quota/cost honesty. No price is
 * invented: provider rate cards must be checked before any spend,
 * and every live step stays behind the human approval gate. */
export const BATCH35_QUALITY_SPECS = [
  'Q1-live first-3s trial: render hook variants from Q1 directives for the 8 panel cells, judge blind. Quota: ~8 renders (local ffmpeg, $0 API) + 8 judge calls; judge $/call unverified — check the provider rate card before spending, do not estimate from memory.',
  'Q2-live originality panel: score Q2 second-use variants vs current hooks on the same cells. Quota: 8 judge calls, same rate-card caveat; dry similarity is not a substitute.',
  'Q3-live creator takes: creator records the <=3 micro-takes (<=12s), strictRecordedTake binds metadata, then ears evidence + approval gate. Quota: 0 API calls for recording; optional STT verification 3 short clips, price unverified.',
  'Q4-live muted read: 3 human muted reads of the caption ladder (no API quota) before any sound-off claim; dry grapheme rate is a proxy only.',
  'Q5-live duck proof: one ffmpeg arrange + loudness measure per cell (local compute, $0 API) to verify effective duck gain on rendered audio, not just the graph.',
] as const;
