// Batch 80 hunt — fresh server trust modules not hunted in
// batches 77-79 (workspaceIdentity/opsHealth/resourceGuards/
// plainError/setupChecks/store; searchApiFetch/providerHealth/
// jobDeadline/sourcingDeadline; pinnedDownloadFetch/dnsPin/
// makeReelJobs/providerVerification — all untouched here).
// Probes in-memory / temp-dir only, fake numbers; no network,
// provider, real store or real media. Guards only: owners NOT
// edited; BATCH80_OWNER_FIXES ranks source fixes worst-first.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options NAMES ONLY.
// Probed real defects (evidence in batch80Hunt.test.ts):
// ffmpegAnalysis assertAllowedFilter checks only the name
// before '=' — 'scdet=threshold=10,movie=/etc/passwd' and a
// drawtext chain pass verbatim (filtergraph injection), its
// throw echoes a guarantee+Bengali-phone filter name,
// analysisArgs templates NaN/Infinity/string-injected options,
// parseLoudnormJson keeps NaN/Infinity in unchecked fields,
// loudnormApplyFilter templates injected measured values, and
// parsers return 20k cuts unbounded (avgShotSec Infinity).
// groundingStore's GroundingState persists guarantee/clearance/
// Bengali+spelled-phone/Bearer detail and a guarantee-phone
// keyId to disk, accepts retryNotBefore in 2999, a forged 2999
// clock stamps recordOutcome 2999 and decide() spends again,
// cached payloads echo unbounded (210k), 20k probes load, the
// topic key leaves guarantee/spelled-phone readable, and
// getter inputs throw. providerReliabilityHarness echoes
// guarantee-phone provider/model into report+table and crashes
// running such a seat (stats lookup misses), jobs is
// unbounded/fractional (2.5 reports 2.5, runs 3), NaN seed/
// successProb and negative latency/cost pass, getter throws.
// nightFrameSampler echoes guarantee-phone/Bearer exec throws,
// accepts seekSec 1e12 and measuredAt 2999 verbatim, totalCapMs
// Infinity, 2000 scenes -> 2000 samples/652k JSON, and
// fileExists/getter inputs throw instead of unmeasured.
import {
  GroundingState, buildGroundingTopicKey, createMemoryGroundingStore,
} from './groundingPolicy';
import {
  analysisArgs, assertAllowedFilter, loudnormApplyFilter,
  summarizeAnalysis,
} from '../../server/ffmpegAnalysis';
import {
  formatProviderReliabilityTable, runProviderReliabilitySimulation,
} from '../../server/providerReliabilityHarness';
import {
  extractNightFrameGrid, sampleNightLuminanceForRun,
} from '../../server/nightFrameSampler';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[]): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings: [], value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
export function sensitiveHit80(text: string): boolean {
  const folded = foldDigits(text);
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SPELLED.test(text)
    || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed/i;
const CLEARANCE = /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const textGate = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !sensitiveHit80(v)
  && !GUARANTEE.test(v) && !CLEARANCE.test(v);
const guarded = async <T>(
  fn: () => Promise<StrictResult<T>> | StrictResult<T>, why: string,
): Promise<StrictResult<T>> => {
  try { return await fn(); } catch { return block([why]); }
};
const outGate = (v: unknown, max: number): boolean => {
  let text: string | undefined;
  try { text = JSON.stringify(v); } catch { return false; }
  if (!text || text.length > max || INVISIBLE.test(text)) return false;
  const scan = foldDigits(text).replace(/:\d{7,}(?=[,}])/g, ':0')
    .replace(/\d+\.\d+\.\d+\.\d+/g, '0')
    .replace(/[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,}/gi, '0')
    .replace(/\d+\.\d+/g, '0')
    .replace(/\d{4}-\d{2}-\d{2}/g, '0')
    .replace(/[0-9a-f]{32,}/gi, '0');
  return !/[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    && !(scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    && !SPELLED.test(text) && !GUARANTEE.test(text)
    && !CLEARANCE.test(text) && !/\b(NaN|Infinity)\b/.test(text);
};
const numIn = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const slug = (v: unknown, max = 64): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= max
  && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v)
  && v.replace(/\D/g, '').length < 9;
const clockOk = (v: unknown): v is number =>
  numIn(v, Date.now() - 5 * 60_000, Date.now() + 5 * 60_000);

// 1. ffmpegAnalysis — filtergraph injection past the name
// check, throw echo, NaN options/fields, unbounded parsers.
const SAFE_FILTER = /^(scdet|silencedetect|blackdetect|loudnorm|astats)(=[A-Za-z0-9_.:=+-]+)?$/;
export async function strictFfmpegAnalysis(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params) || typeof params.filter !== 'string'
      || !SAFE_FILTER.test(params.filter)
      || !textGate(params.input, 512)
      || (params.input as string).startsWith('-')
      || /[\s;|&$`\\]/.test(params.input as string)
      || !numIn(params.sceneThreshold, 0, 100)
      || !numIn(params.silenceDb, -90, 0)
      || !numIn(params.silenceMinSec, 0, 60)
      || !numIn(params.durationSec, 0.1, 86_400)
      || typeof params.stderr !== 'string' || params.stderr.length > 200_000
      || !numIn(params.inputI, -70, 0) || !numIn(params.inputTp, -20, 0)
      || !numIn(params.inputLra, 0, 50)
      || !numIn(params.inputThresh, -70, 0)
      || !numIn(params.targetOffset, -20, 20)) {
      return block(['ffmpeg analysis corrupt/injection/echo/unbounded — owner checks only the filter name so a comma chain (movie=/etc/passwd, drawtext) passes verbatim, echoes guarantee-phone filter names in throws, templates NaN/Infinity options and measured values, and parsers return unbounded cuts']);
    }
    const summary = summarizeAnalysis(params.stderr, params.durationSec);
    if (summary.cuts.length > 5000 || summary.silence.length > 5000
      || summary.black.length > 5000) {
      return block(['ffmpeg analysis withheld — unbounded parse']);
    }
    const value = {
      filter: assertAllowedFilter(params.filter),
      args: analysisArgs(params.input, {
        sceneThreshold: params.sceneThreshold,
        silenceDb: params.silenceDb, silenceMinSec: params.silenceMinSec,
      }),
      applyFilter: loudnormApplyFilter({
        inputI: params.inputI, inputTp: params.inputTp,
        inputLra: params.inputLra, inputThresh: params.inputThresh,
        targetOffset: params.targetOffset,
      }),
      cuts: summary.cuts.length, avgShotSec: summary.avgShotSec,
      silenceSpans: summary.silence.length,
      totalSilenceSec: summary.totalSilenceSec,
      blackSpans: summary.black.length,
    };
    if (!outGate(value, 10_000)) return block(['ffmpeg analysis withheld']);
    return pass(value, ['parsers only — no ffmpeg run, no quality claim']);
  }, 'ffmpeg analysis corrupt (throwing input) — withheld');
}

// 2. groundingStore/GroundingState — credential/guarantee/phone
// persisted, 2999 retry/clock, unbounded cache/probes, getters.
export async function strictGroundingProbe(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params) || !slug(params.keyId, 64)
      || GUARANTEE.test(params.keyId as string)
      || !textGate(params.detail, 240)
      || !textGate(params.creatorId, 120)
      || !textGate(params.focus, 200)
      || !textGate(params.payloadNote, 300)
      || !clockOk(params.nowMs)
      || !numIn(params.probedAtMs,
        (params.nowMs as number) - 24 * 60 * 60_000,
        (params.nowMs as number) + 5 * 60_000)
      || !numIn(params.retryNotBeforeMs, params.nowMs as number,
        (params.nowMs as number) + 60 * 60_000)
      || !Number.isInteger(params.payloadCount)
      || !numIn(params.payloadCount, 0, 100)
      || !Number.isInteger(params.probeCount)
      || !numIn(params.probeCount, 0, 100)) {
      return block(['grounding state corrupt/echo/forged-clock/unbounded — owner persists guarantee/clearance/phone/Bearer detail and guarantee-phone key ids, accepts a 2999 retry time, a forged 2999 clock stamps and re-spends, and cached payloads/probes are unbounded']);
    }
    const nowMs = params.nowMs as number;
    const state = new GroundingState(createMemoryGroundingStore(), () => nowMs);
    state.recordProbe(params.keyId as string, {
      status: 'rate_limited_now',
      probedAt: new Date(params.probedAtMs as number).toISOString(),
      retryNotBefore: new Date(params.retryNotBeforeMs as number).toISOString(),
      detail: params.detail as string,
    });
    const day = new Date(nowMs).toISOString().slice(0, 10);
    const topicKey = buildGroundingTopicKey({
      creatorId: params.creatorId as string, day,
      focus: params.focus as string,
    });
    state.setCachedResult(topicKey, {
      note: params.payloadNote,
      items: Array.from({ length: params.payloadCount as number }, () => 1),
    });
    const decision = state.decide(params.keyId as string, { callsThisRun: 0 });
    const value = {
      useGrounding: decision.useGrounding, reason: decision.reason,
      topicKey, cached: state.getCachedResult(topicKey),
    };
    if (!outGate(value, 10_000)) return block(['grounding state withheld']);
    return pass(value, ['in-memory store only — no grounded call spent']);
  }, 'grounding state corrupt (throwing input) — withheld');
}

// 3. providerReliabilityHarness — guarantee-phone seat echo,
// unbounded/fractional jobs, NaN seed/probability, getter.
export async function strictProviderReliability(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(async () => {
    if (!isRec(params) || !slug(params.provider, 64)
      || GUARANTEE.test(params.provider as string)
      || !slug(params.model, 64)
      || GUARANTEE.test(params.model as string)
      || !Number.isInteger(params.jobs) || !numIn(params.jobs, 1, 200)
      || !Number.isInteger(params.seed) || !numIn(params.seed, 0, 2 ** 31)
      || !numIn(params.successProb, 0, 1)
      || !Number.isInteger(params.failureStatus)
      || !numIn(params.failureStatus, 100, 599)
      || !numIn(params.latencyLoMs, 0, 60_000)
      || !numIn(params.latencyHiMs, params.latencyLoMs as number, 60_000)
      || !numIn(params.simulatedCostUsd, 0, 1)
      || !Number.isInteger(params.profileCount)
      || !numIn(params.profileCount, 1, 32)
      || !numIn(params.maxPerReelUsd, 0.01, 100)
      || !numIn(params.maxDailyUsd, 0.01, 1000)
      || !numIn(params.maxMonthlyUsd, 0.01, 10_000)) {
      return block(['provider reliability corrupt/echo/unbounded — owner echoes guarantee-phone provider/model into the report and table, jobs is unbounded and fractional, NaN seed/success probability and negative latency/cost pass']);
    }
    const profiles = Array.from(
      { length: params.profileCount as number }, (_, i) => ({
        provider: params.provider as string,
        model: `${params.model as string}-${i}`,
        successProb: params.successProb as number,
        failureStatuses: [params.failureStatus as number],
        latencyMs: [params.latencyLoMs, params.latencyHiMs] as [number, number],
        simulatedCostUsd: params.simulatedCostUsd as number,
      }));
    const report = await runProviderReliabilitySimulation({
      jobs: params.jobs as number, seed: params.seed as number, profiles,
      costLimits: {
        maxPerReelUsd: params.maxPerReelUsd as number,
        maxDailyUsd: params.maxDailyUsd as number,
        maxMonthlyUsd: params.maxMonthlyUsd as number,
      } as never,
    });
    const value = {
      label: report.label, simulated: report.simulated,
      jobs: report.jobs, jobsOk: report.jobsOk, jobsFailed: report.jobsFailed,
      seats: report.seats, table: formatProviderReliabilityTable(report),
    };
    if (!outGate(value, 50_000)) return block(['provider reliability withheld']);
    return pass(value, ['simulated only — never live provider reliability']);
  }, 'provider reliability corrupt (throwing input) — withheld');
}

// 4. nightFrameSampler — exec throw echo, 1e12 seek, 2999
// measuredAt, Infinity cap, unbounded scenes, getter throws.
export async function strictNightFrameSample(params: unknown): Promise<StrictResult<Record<string, unknown>>> {
  return guarded(() => {
    if (!isRec(params) || !slug(params.assetId, 64)
      || GUARANTEE.test(params.assetId as string)
      || !textGate(params.provenanceLabel, 120)
      || !Number.isInteger(params.sceneCount)
      || !numIn(params.sceneCount, 1, 50)
      || !numIn(params.durationSec, 0.1, 600)
      || !numIn(params.seekSec, 0, 86_400)
      || !clockOk(params.measuredAtMs)
      || !numIn(params.totalCapMs, 250, 15_000)) {
      return block(['night frame sampler corrupt/echo/forged-clock/unbounded — owner echoes guarantee-phone/Bearer exec throws, accepts a 1e12 seek and 2999 measuredAt verbatim, an Infinity total cap, and unbounded scenes']);
    }
    const grid = Buffer.alloc(54 * 96 * 3, 128);
    const exec = (() => grid) as never;
    const frame = extractNightFrameGrid({
      filePath: '/tmp/batch80-frame.mp4', seekSec: params.seekSec as number,
      fileExists: () => true, exec,
      provenanceLabel: params.provenanceLabel as string,
    });
    const scenes = Array.from(
      { length: params.sceneCount as number }, (_, i) => ({
        sceneNumber: i + 1, durationSec: params.durationSec as number,
        visualAssetId: params.assetId as string,
      }));
    const run = sampleNightLuminanceForRun({
      scenes,
      assets: [{ id: params.assetId as string, mediaKind: 'video', durationSec: 600 }],
      resolveFile: () => '/tmp/batch80-frame.mp4',
      fileExists: () => true, exec,
      measuredAt: new Date(params.measuredAtMs as number).toISOString(),
      totalCapMs: params.totalCapMs as number,
    });
    const value = {
      frameError: frame.error ?? null,
      samples: run.samples, measuredAt: run.record.measuredAt,
      disclosure: run.disclosure,
    };
    if (!outGate(value, 50_000)) return block(['night frame sample withheld']);
    return pass(value, ['injected fake exec only — no ffmpeg, no real media']);
  }, 'night frame sampler corrupt (throwing input) — unmeasured');
}

export const BATCH80_OWNER_FIXES: string[] = [
  '1. ffmpegAnalysis: validate the whole filter string against a per-filter parameter allowlist (today only the name before = is checked, so scdet=...,movie=/etc/passwd and drawtext chains pass verbatim — filtergraph injection); never echo the rejected filter name; bound/finite-check analysisArgs options, every loudnorm field and loudnormApplyFilter measured values; cap parser output and reject non-finite durationSec.',
  '2. groundingStore/GroundingState: screen keyId/detail/topic segments (guarantee/clearance/phone in any script or spelled, Bearer secrets) before persisting to disk; bound retryNotBefore to a sane horizon (2999 accepted today); reject forged clocks so recordOutcome cannot stamp 2999 and decide cannot re-spend; bound cached payload size, probe/result counts and load size; fail closed on getter inputs.',
  '3. providerReliabilityHarness: slug-validate provider/model ids (guarantee-phone seats echo into report and table today and crash the run when downstream sanitisation renames the seat); bound jobs to a sane integer (unbounded and fractional today — 2.5 reports 2.5 but runs 3) and profile count; finite/range-check seed, successProb, failureStatuses, latency and cost and cost limits; fail closed on getter options.',
  '4. nightFrameSampler: redact exec error text (guarantee-phone/Bearer throws echo today); bound seekSec (1e12 accepted), totalCapMs (Infinity accepted) and scene count (2000 scenes yield 2000 samples today); reject forged measuredAt clocks (2999 stamped verbatim); fileExists/getter failures must read unmeasured, not throw.',
];

export type Batch80QuotaLane = 'critique' | 'stt';
export interface Batch80QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: Batch80QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: Batch80QuotaLane[], licenceNote: string): Batch80QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH80_HUNT_QUALITY_SPECS: Batch80QualitySpec[] = [
  spec('otter-river-slide-reveal', 'hook/sound-off',
    ['critique'], 'creator-owned otter footage; any stock licence verbatim, never cleared'),
  spec('heron-marsh-strike-reveal', 'retention/originality',
    ['stt', 'critique'], 'creator-owned heron footage; any stock licence verbatim, never cleared'),
  spec('willow-catkin-open-reveal', 'hook/saveability',
    ['critique'], 'creator-owned willow footage; any stock licence verbatim, never cleared'),
  spec('fern-frond-unfurl-reveal', 'creator material/retention',
    ['critique'], 'creator-owned fern footage; any stock licence verbatim, never cleared'),
];
