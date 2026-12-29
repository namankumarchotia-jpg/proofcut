/**
 * Provider reliability harness — SIMULATED, keyless (review-fix round 1).
 *
 * Runs N simulated jobs (default 50) through the REAL fallback machinery —
 * runStageWithFallbackChain (retries/backoff/circuit breaker), a fresh
 * ProviderHealthRegistry (bench/TTL behaviour) and checkCostLimits (cost
 * caps) — with simulated seats standing in for the provider chain in
 * multiLlm.ts order. No network, no API keys, no real waiting: a fake
 * clock advances by simulated latency/backoff.
 *
 * Honesty rules:
 * - Every number is SIMULATED. Seat profiles below are invented fault-
 *   injection assumptions (success rates, latencies, costs, a Gemini
 *   quota that exhausts mid-run, an unfunded paid seat returning 402),
 *   NOT measured provider behaviour. Never publish this table as live
 *   reliability; a live table requires real keys + real jobs.
 * - The chain order and model ids mirror multiLlm.ts (imported constants,
 *   so they cannot drift silently), and stage names mirror the pipeline's
 *   multi-LLM stages (Script, Critique).
 * - Deterministic for a given seed, so table changes are reviewable.
 */
import {
  CircuitBreaker,
  StageChainError,
  runStageWithFallbackChain,
  type ChainStep,
  type StageResilienceRecord,
} from '../src/lib/llmResilience';
import {
  ProviderHealthRegistry, isValidModelId, isValidProviderId,
} from './providerHealth';
import { captionHasSensitivePattern } from '../src/lib/captionRules';
import { hasUnsafeClaimText } from '../src/lib/proofCard';
import {
  CLOUDFLARE_FREE_MODEL,
  GEMINI_FALLBACK_MODEL,
  GEMINI_PRIMARY_MODEL,
  GROK_FALLBACK_MODEL,
  GROQ_FREE_MODELS,
  META_MODEL_API_MODEL,
  OPENAI_FALLBACK_MODEL,
  OPENROUTER_FREE_MODELS,
} from './multiLlm';
import {
  DEFAULT_COST_LIMITS, MAX_COST_LIMIT_USD, checkCostLimits,
} from '../src/lib/costCalculator';
import type { CostLimits } from '../src/types/studio';

export const SIMULATION_LABEL =
  'SIMULATED — keyless fault-injection run; NOT live provider reliability';

export interface SimulatedSeatProfile {
  provider: string;
  model: string;
  /** Invented assumption: probability an attempt succeeds. */
  successProb: number;
  /** Invented assumption: HTTP statuses failures draw from. */
  failureStatuses: number[];
  /** Invented assumption: simulated latency range per attempt. */
  latencyMs: [number, number];
  /** Invented assumption: simulated USD charged per successful stage. */
  simulatedCostUsd: number;
  /** Invented assumption: after this many successes the seat returns 429 (quota exhausted). */
  quotaSuccesses?: number;
}

const seat = (
  provider: string,
  model: string,
  p: Omit<SimulatedSeatProfile, 'provider' | 'model'>
): SimulatedSeatProfile => ({ provider, model, ...p });

/**
 * Simulated seats in multiLlm.ts text-chain order: Gemini Flash-Lite ->
 * Gemini primary -> free seats (Groq x2, Cloudflare, OpenRouter) -> paid
 * seats last (Meta, OpenAI, Grok). Profiles are assumptions for fault
 * injection, chosen to exercise fallback, benching and cost caps.
 */
export const SIMULATED_SEAT_PROFILES: SimulatedSeatProfile[] = [
  seat('gemini', GEMINI_FALLBACK_MODEL, {
    successProb: 0.92, failureStatuses: [429, 503], latencyMs: [800, 2400],
    simulatedCostUsd: 0.005, quotaSuccesses: 30,
  }),
  seat('gemini', GEMINI_PRIMARY_MODEL, {
    successProb: 0.55, failureStatuses: [503, 429, 503], latencyMs: [1500, 4200],
    simulatedCostUsd: 0.01,
  }),
  seat('groq', GROQ_FREE_MODELS[0], {
    successProb: 0.7, failureStatuses: [429, 503], latencyMs: [500, 1600],
    simulatedCostUsd: 0,
  }),
  seat('groq', GROQ_FREE_MODELS[1], {
    successProb: 0.75, failureStatuses: [429], latencyMs: [400, 1200],
    simulatedCostUsd: 0,
  }),
  seat('cloudflare', CLOUDFLARE_FREE_MODEL, {
    successProb: 0.65, failureStatuses: [503, 429], latencyMs: [700, 2000],
    simulatedCostUsd: 0,
  }),
  seat('openrouter', OPENROUTER_FREE_MODELS[0], {
    successProb: 0.5, failureStatuses: [429, 503], latencyMs: [900, 3000],
    simulatedCostUsd: 0,
  }),
  // Unfunded paid seat: key valid, no balance (the 8 Dec 2026 Meta shape).
  seat('meta', META_MODEL_API_MODEL, {
    successProb: 0, failureStatuses: [402], latencyMs: [300, 700],
    simulatedCostUsd: 0.03,
  }),
  seat('openai', OPENAI_FALLBACK_MODEL, {
    successProb: 0.5, failureStatuses: [503], latencyMs: [600, 1800],
    simulatedCostUsd: 0.02,
  }),
  // Delisted-model seat: every attempt rejected (the grok-3-mini shape).
  seat('grok', GROK_FALLBACK_MODEL, {
    successProb: 0, failureStatuses: [400], latencyMs: [300, 600],
    simulatedCostUsd: 0.03,
  }),
];

/** Pipeline stages that go through the multi-LLM chain. */
export const SIMULATED_STAGES = ['Script', 'Critique'] as const;

/** Simulated pre-flight estimate per stage, checked against the caps. */
export const SIMULATED_STAGE_ESTIMATE_USD = 0.01;

export interface SeatStats {
  seat: string;
  provider: string;
  model: string;
  attempts: number;
  successes: number;
  failures: number;
  /** Stages where this seat was skipped because the health registry had it benched. */
  benchSkips: number;
  /** Successes that answered after an earlier seat failed or was benched. */
  fallbackWins: number;
  /** Simulated average attempt latency; null when never attempted. */
  avgLatencyMs: number | null;
  simulatedCostUsd: number;
}

export interface ProviderReliabilityReport {
  label: typeof SIMULATION_LABEL;
  simulated: true;
  seed: number;
  jobs: number;
  stagesPerJob: number;
  jobsOk: number;
  jobsFailed: number;
  stagesOk: number;
  stagesFailed: number;
  /** Stages answered by a fallback seat rather than the first seat. */
  fallbackStages: number;
  costCapHits: number;
  costCapBlockedBy: Record<string, number>;
  /** Stage error codes: COST_CAP_EXCEEDED or HTTP_<last status> / NO_ATTEMPT. */
  stageErrors: Record<string, number>;
  simulatedSpendUsd: number;
  seats: SeatStats[];
  assumptions: string[];
}

/** Deterministic RNG so a seed always produces the same simulated table. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface HarnessOptions {
  jobs?: number;
  seed?: number;
  costLimits?: CostLimits;
  profiles?: SimulatedSeatProfile[];
}

/**
 * Batch 81 owner fix (batch80 hunt #3): guarantee/phone seat ids
 * echoed into the report and table and then crashed the run —
 * llmResilience renames an unsafe provider/model label, so the
 * stats lookup by the raw seat id missed and threw. Jobs was
 * unbounded and fractional (2.5 reported 2.5 but ran 3), and NaN
 * seed/successProb, negative latency/cost and getter options all
 * passed or threw foreign text. Every option is now read once,
 * validated and copied before any simulated job runs; corrupt
 * input rejects whole with a screened message (the rejected value
 * is never echoed), so a seat that reaches the chain is exactly
 * the seat the stats map is keyed by. Bounds mirror the batch80
 * strict guard; cost limits keep checkCostLimits semantics
 * (explicit 0 = cap disabled, ceiling MAX_COST_LIMIT_USD).
 */
export const MAX_SIMULATION_JOBS = 200;
export const MAX_SIMULATED_PROFILES = 32;
export const MAX_SIMULATED_FAILURE_STATUSES = 16;
export const MAX_SIMULATED_LATENCY_MS = 60_000;
export const MAX_SIMULATED_COST_USD = 1;
export const MAX_SIMULATION_SEED = 2 ** 31;

const SPELLED81 = /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const INVISIBLE81 = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
/** Guarantee/clearance/phone (any digit script or spelled)/secret
 * text may never ride a seat id, label or assumption line. */
const unsafeSeatText = (v: string): boolean =>
  captionHasSensitivePattern(v) || hasUnsafeClaimText(v)
  || SPELLED81.test(v) || INVISIBLE81.test(v)
  || /guarante|guar[a4]nte|clearance|rights[- ]cleared|\bbearer\b|\b(api[_-]?key|password|secret)\b/i.test(v);
/** Simulated provider ids are plain slugs (gemini, sim-a). */
const validSimProvider = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(v)
  && isValidProviderId(v) && !unsafeSeatText(v);
/** Model ids keep real shapes (openai/gpt-oss-120b,
 * @cf/openai/gpt-oss-20b, ...:free) but stay within the
 * llmResilience safe-label width so the chain never renames one. */
const validSimModel = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 100
  && isValidModelId(v) && !unsafeSeatText(v);
const numIn81 = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const intIn81 = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && numIn81(v, lo, hi);
const isRec81 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const corruptOpts = (): Error => new Error(
  'provider reliability simulation options corrupt — withheld '
  + '(simulated run not started, rejected values not echoed)',
);
/** Read one field; a throwing getter is corrupt input, never a
 * foreign error (or its embedded text) escaping the harness. */
function readOpt(obj: Record<string, unknown>, key: string): unknown {
  try {
    return obj[key];
  } catch {
    throw corruptOpts();
  }
}

function validateProfiles(raw: unknown): SimulatedSeatProfile[] {
  if (!Array.isArray(raw) || raw.length < 1
    || raw.length > MAX_SIMULATED_PROFILES) throw corruptOpts();
  const seen = new Set<string>();
  return raw.map((entry) => {
    if (!isRec81(entry)) throw corruptOpts();
    const provider = readOpt(entry, 'provider');
    const model = readOpt(entry, 'model');
    const successProb = readOpt(entry, 'successProb');
    const failureStatuses = readOpt(entry, 'failureStatuses');
    const latencyMs = readOpt(entry, 'latencyMs');
    const simulatedCostUsd = readOpt(entry, 'simulatedCostUsd');
    const quotaSuccesses = readOpt(entry, 'quotaSuccesses');
    if (!validSimProvider(provider) || !validSimModel(model)
      || !numIn81(successProb, 0, 1)
      || !Array.isArray(failureStatuses)
      || failureStatuses.length < 1
      || failureStatuses.length > MAX_SIMULATED_FAILURE_STATUSES
      || !failureStatuses.every((s) => intIn81(s, 100, 599))
      || !Array.isArray(latencyMs) || latencyMs.length !== 2
      || !numIn81(latencyMs[0], 0, MAX_SIMULATED_LATENCY_MS)
      || !numIn81(latencyMs[1], latencyMs[0], MAX_SIMULATED_LATENCY_MS)
      || !numIn81(simulatedCostUsd, 0, MAX_SIMULATED_COST_USD)
      || !(quotaSuccesses === undefined
        || intIn81(quotaSuccesses, 0, 10_000))) {
      throw corruptOpts();
    }
    const seatId = `${provider}/${model}`;
    if (seen.has(seatId)) throw corruptOpts(); // duplicate seat: stats would collapse
    seen.add(seatId);
    return {
      provider, model, successProb,
      failureStatuses: [...failureStatuses],
      latencyMs: [latencyMs[0], latencyMs[1]] as [number, number],
      simulatedCostUsd,
      ...(quotaSuccesses === undefined ? {} : { quotaSuccesses }),
    };
  });
}

function validateCostLimits(raw: unknown): CostLimits {
  if (raw === undefined) return { ...DEFAULT_COST_LIMITS };
  if (!isRec81(raw)) throw corruptOpts();
  const maxPerReelUsd = readOpt(raw, 'maxPerReelUsd');
  const maxDailyUsd = readOpt(raw, 'maxDailyUsd');
  const maxMonthlyUsd = readOpt(raw, 'maxMonthlyUsd');
  if (!numIn81(maxPerReelUsd, 0, MAX_COST_LIMIT_USD)
    || !numIn81(maxDailyUsd, 0, MAX_COST_LIMIT_USD)
    || !numIn81(maxMonthlyUsd, 0, MAX_COST_LIMIT_USD)) {
    throw corruptOpts();
  }
  return { maxPerReelUsd, maxDailyUsd, maxMonthlyUsd };
}

/**
 * Run the simulated harness. Keyless by construction: seats are local
 * functions; nothing reads env keys or touches the network.
 */
export async function runProviderReliabilitySimulation(
  opts: HarnessOptions = {}
): Promise<ProviderReliabilityReport> {
  // Batch 81: read/validate/copy every option up front. Any
  // corrupt value or throwing getter (options, profile, nested
  // array) rejects screened before a single simulated job runs.
  let jobs: number;
  let seed: number;
  let limits: CostLimits;
  let profiles: SimulatedSeatProfile[];
  try {
    if (!isRec81(opts)) throw corruptOpts();
    const rawJobs = readOpt(opts, 'jobs');
    const rawSeed = readOpt(opts, 'seed');
    jobs = rawJobs === undefined ? 50 : rawJobs as number;
    seed = rawSeed === undefined ? 20261211 : rawSeed as number;
    if (!intIn81(jobs, 1, MAX_SIMULATION_JOBS)
      || !intIn81(seed, 0, MAX_SIMULATION_SEED)) throw corruptOpts();
    limits = validateCostLimits(readOpt(opts, 'costLimits'));
    const rawProfiles = readOpt(opts, 'profiles');
    profiles = validateProfiles(
      rawProfiles === undefined ? SIMULATED_SEAT_PROFILES : rawProfiles,
    );
  } catch (err) {
    if (err instanceof Error
      && err.message.startsWith('provider reliability simulation options corrupt')) {
      throw err;
    }
    throw corruptOpts();
  }
  const rng = mulberry32(seed);

  // Fake clock: starts at a fixed epoch, advances by simulated latency,
  // backoff, and 60s between jobs (so 60s 429 benches expire between
  // jobs while 30min 402 benches persist, as in the real registry TTLs).
  let clock = 1_700_000_000_000;
  const now = () => clock;
  const health = new ProviderHealthRegistry(now);
  const breaker = new CircuitBreaker({ now });

  const stats = new Map<string, SeatStats & { latencyTotalMs: number }>();
  for (const p of profiles) {
    stats.set(`${p.provider}/${p.model}`, {
      seat: `${p.provider}/${p.model}`,
      provider: p.provider,
      model: p.model,
      attempts: 0,
      successes: 0,
      failures: 0,
      benchSkips: 0,
      fallbackWins: 0,
      avgLatencyMs: null,
      simulatedCostUsd: 0,
      latencyTotalMs: 0,
    });
  }
  const quotaUsed = new Map<string, number>();

  let jobsOk = 0;
  let stagesOk = 0;
  let stagesFailed = 0;
  let fallbackStages = 0;
  let costCapHits = 0;
  let simulatedSpendUsd = 0;
  const costCapBlockedBy: Record<string, number> = {};
  const stageErrors: Record<string, number> = {};
  const bump = (m: Record<string, number>, k: string) => {
    m[k] = (m[k] ?? 0) + 1;
  };

  for (let job = 0; job < jobs; job++) {
    let jobOk = true;
    let jobSpentUsd = 0;
    for (const stage of SIMULATED_STAGES) {
      // Real cost-cap pre-flight, simulated estimate/spend.
      const cap = checkCostLimits({
        spentTodayUsd: simulatedSpendUsd,
        spentThisMonthUsd: simulatedSpendUsd,
        currentRunSpentUsd: jobSpentUsd,
        estimatedNextStepUsd: SIMULATED_STAGE_ESTIMATE_USD,
        limits,
      });
      if (!cap.allowed) {
        costCapHits += 1;
        bump(costCapBlockedBy,
          typeof cap.blockedBy === 'string'
            && /^[a-z][a-z0-9_]{0,63}$/.test(cap.blockedBy)
            ? cap.blockedBy : 'unknown');
        bump(stageErrors, 'COST_CAP_EXCEEDED');
        stagesFailed += 1;
        jobOk = false;
        break; // a cost-stopped job does not run later stages
      }

      // Build the chain, skipping benched seats exactly as multiLlm does.
      const steps: ChainStep<{ seat: string }>[] = [];
      const benchedSeatIds: string[] = [];
      for (const p of profiles) {
        const id = `${p.provider}/${p.model}`;
        const dead = health.deadEntry(p.provider) ?? health.deadEntry(id);
        if (dead) {
          const benched = stats.get(id);
          if (benched) benched.benchSkips += 1;
          benchedSeatIds.push(id);
          continue;
        }
        steps.push({
          id,
          provider: p.provider,
          model: p.model,
          // Per-model groups for multi-model free seats, as in multiLlm.
          keyGroup:
            p.provider === 'groq' || p.provider === 'openrouter' || p.provider === 'gemini'
              ? id
              : p.provider,
          invoke: async () => {
            const [lo, hi] = p.latencyMs;
            clock += Math.round(lo + rng() * (hi - lo));
            const used = quotaUsed.get(id) ?? 0;
            if (p.quotaSuccesses !== undefined && used >= p.quotaSuccesses) {
              throw new Error(`HTTP 429 simulated quota exhausted for ${id}`);
            }
            if (rng() < p.successProb) {
              quotaUsed.set(id, used + 1);
              return { seat: id };
            }
            const status = p.failureStatuses[Math.floor(rng() * p.failureStatuses.length)];
            throw new Error(`HTTP ${status} simulated failure for ${id}`);
          },
        });
      }

      let record: StageResilienceRecord | null = null;
      try {
        const out = await runStageWithFallbackChain({
          stage,
          steps,
          deadlineMs: 48_000,
          attemptTimeoutMs: 24_000,
          maxRetries: 1,
          stopGroupOn429: true,
          breaker,
          now,
          sleep: async (ms) => {
            clock += ms;
          },
          rng,
          onAttempt: (a) => {
            if (a.status === 'ok') health.recordSuccess(a.provider, a.ms, a.model);
            else health.remember(a.provider, a.status, a.model);
          },
        });
        record = out.record;
        stagesOk += 1;
        // A bench skip only forces a fallback when the benched seat sits
        // ahead of the winner in chain order.
        const winnerIdx = profiles.findIndex(
          (p) => `${p.provider}/${p.model}` === `${record!.providerUsed}/${record!.modelUsed}`
        );
        const benchedBeforeWinner = benchedSeatIds.some(
          (id) => profiles.findIndex((p) => `${p.provider}/${p.model}` === id) < winnerIdx
        );
        const fellBack = record.fellBack || benchedBeforeWinner;
        if (fellBack) fallbackStages += 1;
        // Batch 81: validated seats cannot be renamed downstream,
        // but a stats miss must still never crash the run.
        const winner = stats.get(`${record.providerUsed}/${record.modelUsed}`);
        const profile = winnerIdx >= 0 ? profiles[winnerIdx] : undefined;
        if (winner && profile) {
          winner.simulatedCostUsd += profile.simulatedCostUsd;
          jobSpentUsd += profile.simulatedCostUsd;
          simulatedSpendUsd += profile.simulatedCostUsd;
          if (fellBack) winner.fallbackWins += 1;
        }
      } catch (err) {
        if (!(err instanceof StageChainError)) throw err;
        record = err.record;
        stagesFailed += 1;
        jobOk = false;
        const last = record.attempts[record.attempts.length - 1];
        bump(stageErrors, !last ? 'NO_ATTEMPT'
          : intIn81(last.status, 100, 599) ? `HTTP_${last.status}` : 'HTTP_UNKNOWN');
      }

      for (const a of record.attempts) {
        const s = stats.get(`${a.provider}/${a.model}`);
        if (!s) continue; // renamed/unknown seat: counted nowhere, never a crash
        s.attempts += 1;
        s.latencyTotalMs += Number.isFinite(a.ms) && a.ms > 0 ? a.ms : 0;
        if (a.status === 'ok') s.successes += 1;
        else s.failures += 1;
      }
      if (!jobOk) break;
    }
    if (jobOk) jobsOk += 1;
    clock += 60_000; // simulated minute between jobs
  }

  const seats: SeatStats[] = [...stats.values()].map(({ latencyTotalMs, ...s }) => ({
    ...s,
    avgLatencyMs: s.attempts === 0 ? null : Math.round(latencyTotalMs / s.attempts),
    simulatedCostUsd: Math.round(s.simulatedCostUsd * 1e6) / 1e6,
  }));

  return {
    label: SIMULATION_LABEL,
    simulated: true,
    seed,
    jobs,
    stagesPerJob: SIMULATED_STAGES.length,
    jobsOk,
    jobsFailed: jobs - jobsOk,
    stagesOk,
    stagesFailed,
    fallbackStages,
    costCapHits,
    costCapBlockedBy,
    stageErrors,
    simulatedSpendUsd: Math.round(simulatedSpendUsd * 1e6) / 1e6,
    seats,
    assumptions: [
      'Seat success rates, failure statuses, latencies and costs are invented fault-injection assumptions, not measured provider behaviour.',
      'Gemini Flash-Lite simulated quota exhausts after 30 successes; Meta seat simulated unfunded (HTTP 402); Grok seat simulated delisted model (HTTP 400).',
      `Cost caps are the real checkCostLimits with limits $${limits.maxPerReelUsd}/reel, $${limits.maxDailyUsd}/day, $${limits.maxMonthlyUsd}/month and a simulated $${SIMULATED_STAGE_ESTIMATE_USD} stage estimate.`,
      'Fallback chain, retries, circuit breaker and bench TTLs are the real llmResilience/providerHealth code on a fake clock.',
    ],
  };
}

/**
 * Markdown table, labelled SIMULATED in the title, header and
 * footer. Batch 81: a forged/corrupt report cannot echo a
 * guarantee/phone seat or assumption, crash on NaN/Infinity
 * money, or throw through a getter — fields are read once,
 * screened and bounded, and a corrupt report withholds whole.
 * The label is always SIMULATION_LABEL, never the report's own.
 */
export function formatProviderReliabilityTable(r: ProviderReliabilityReport): string {
  const withheld = `# Provider reliability — ${SIMULATION_LABEL}\n\n`
    + 'Report corrupt — table withheld (simulated run not evidenced).\n\n'
    + `_${SIMULATION_LABEL}. A live table requires real keys and real jobs._`;
  try {
    if (!isRec81(r)) return withheld;
    const count = (v: unknown): number =>
      intIn81(v, 0, 1_000_000) ? v : 0;
    const money = (v: unknown): number =>
      numIn81(v, 0, 1_000_000) ? v : 0;
    const jobs = count(readOpt(r, 'jobs'));
    const stagesPerJob = count(readOpt(r, 'stagesPerJob'));
    const seedRaw = readOpt(r, 'seed');
    const seed = intIn81(seedRaw, 0, MAX_SIMULATION_SEED) ? seedRaw : 0;
    const jobsOk = count(readOpt(r, 'jobsOk'));
    const stagesOk = count(readOpt(r, 'stagesOk'));
    const stagesFailed = count(readOpt(r, 'stagesFailed'));
    const fallbackStages = count(readOpt(r, 'fallbackStages'));
    const costCapHits = count(readOpt(r, 'costCapHits'));
    const spend = money(readOpt(r, 'simulatedSpendUsd'));
    const rawSeats = readOpt(r, 'seats');
    const rawErrors = readOpt(r, 'stageErrors');
    const rawBlocked = readOpt(r, 'costCapBlockedBy');
    const rawAssumptions = readOpt(r, 'assumptions');
    const lines: string[] = [];
    lines.push(`# Provider reliability — ${SIMULATION_LABEL}`);
    lines.push('');
    lines.push(
      `Simulated jobs: ${jobs} (${stagesPerJob} stages each, seed ${seed}) · ` +
        `jobs ok ${jobsOk}/${jobs} · stages ok ${stagesOk}, failed ${stagesFailed} · ` +
        `fallback stages ${fallbackStages} · cost-cap hits ${costCapHits} · ` +
        `simulated spend $${spend.toFixed(2)}`
    );
    lines.push('');
    lines.push('| Seat (simulated) | Attempts | Success | Fail | Bench skips | Fallback wins | Avg latency (sim) | Sim cost |');
    lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');
    const seats = Array.isArray(rawSeats)
      ? rawSeats.slice(0, MAX_SIMULATED_PROFILES) : [];
    for (const entry of seats) {
      if (!isRec81(entry)) continue;
      const seatRaw = readOpt(entry, 'seat');
      const seat = typeof seatRaw === 'string' && seatRaw.length <= 197
        && /^@?[A-Za-z0-9][A-Za-z0-9._:/@-]*$/.test(seatRaw)
        && !seatRaw.includes('//') && !seatRaw.includes('..')
        && !unsafeSeatText(seatRaw) ? seatRaw : 'seat withheld';
      const avgRaw = readOpt(entry, 'avgLatencyMs');
      const avg = avgRaw === null ? null
        : numIn81(avgRaw, 0, MAX_SIMULATED_LATENCY_MS * 10)
          ? Math.round(avgRaw) : null;
      lines.push(
        `| ${seat} | ${count(readOpt(entry, 'attempts'))} | ${count(readOpt(entry, 'successes'))} | ${count(readOpt(entry, 'failures'))} | ${count(readOpt(entry, 'benchSkips'))} | ${count(readOpt(entry, 'fallbackWins'))} | ` +
          `${avg === null ? 'not attempted' : `${avg}ms`} | $${money(readOpt(entry, 'simulatedCostUsd')).toFixed(2)} |`
      );
    }
    lines.push('');
    const tally = (raw: unknown): string => {
      if (!isRec81(raw)) return '';
      return Object.entries(raw).slice(0, 32)
        .filter(([k]) => /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(k)
          && !unsafeSeatText(k))
        .map(([k, v]) => `${k} x${count(v)}`)
        .join(', ');
    };
    lines.push(`Stage errors (simulated): ${tally(rawErrors) || 'none'}`);
    if (costCapHits > 0) {
      lines.push(
        `Cost-cap hits by cap (simulated): ${tally(rawBlocked) || 'unknown'}`
      );
    }
    lines.push('');
    lines.push('Assumptions (all simulated):');
    const assumptions = Array.isArray(rawAssumptions)
      ? rawAssumptions.slice(0, 16) : [];
    for (const a of assumptions) {
      lines.push(typeof a === 'string' && a.length <= 500
        && !unsafeSeatText(a)
        ? `- ${a.replace(/\s+/g, ' ')}` : '- assumption withheld');
    }
    lines.push('');
    lines.push(`_${SIMULATION_LABEL}. A live table requires real keys and real jobs._`);
    return lines.join('\n');
  } catch {
    return withheld;
  }
}
