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
import { ProviderHealthRegistry } from './providerHealth';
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
import { DEFAULT_COST_LIMITS, checkCostLimits } from '../src/lib/costCalculator';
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
 * Run the simulated harness. Keyless by construction: seats are local
 * functions; nothing reads env keys or touches the network.
 */
export async function runProviderReliabilitySimulation(
  opts: HarnessOptions = {}
): Promise<ProviderReliabilityReport> {
  const jobs = opts.jobs ?? 50;
  const seed = opts.seed ?? 20261211;
  const limits = opts.costLimits ?? DEFAULT_COST_LIMITS;
  const profiles = opts.profiles ?? SIMULATED_SEAT_PROFILES;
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
        bump(costCapBlockedBy, cap.blockedBy ?? 'unknown');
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
          stats.get(id)!.benchSkips += 1;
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
        const winner = stats.get(`${record.providerUsed}/${record.modelUsed}`)!;
        const profile = profiles.find((p) => `${p.provider}/${p.model}` === winner.seat)!;
        winner.simulatedCostUsd += profile.simulatedCostUsd;
        jobSpentUsd += profile.simulatedCostUsd;
        simulatedSpendUsd += profile.simulatedCostUsd;
        if (fellBack) winner.fallbackWins += 1;
      } catch (err) {
        if (!(err instanceof StageChainError)) throw err;
        record = err.record;
        stagesFailed += 1;
        jobOk = false;
        const last = record.attempts[record.attempts.length - 1];
        bump(stageErrors, last ? `HTTP_${last.status}` : 'NO_ATTEMPT');
      }

      for (const a of record.attempts) {
        const s = stats.get(`${a.provider}/${a.model}`)!;
        s.attempts += 1;
        s.latencyTotalMs += a.ms;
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

/** Markdown table, labelled SIMULATED in the title, header and footer. */
export function formatProviderReliabilityTable(r: ProviderReliabilityReport): string {
  const lines: string[] = [];
  lines.push(`# Provider reliability — ${r.label}`);
  lines.push('');
  lines.push(
    `Simulated jobs: ${r.jobs} (${r.stagesPerJob} stages each, seed ${r.seed}) · ` +
      `jobs ok ${r.jobsOk}/${r.jobs} · stages ok ${r.stagesOk}, failed ${r.stagesFailed} · ` +
      `fallback stages ${r.fallbackStages} · cost-cap hits ${r.costCapHits} · ` +
      `simulated spend $${r.simulatedSpendUsd.toFixed(2)}`
  );
  lines.push('');
  lines.push('| Seat (simulated) | Attempts | Success | Fail | Bench skips | Fallback wins | Avg latency (sim) | Sim cost |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const s of r.seats) {
    lines.push(
      `| ${s.seat} | ${s.attempts} | ${s.successes} | ${s.failures} | ${s.benchSkips} | ${s.fallbackWins} | ` +
        `${s.avgLatencyMs === null ? 'not attempted' : `${s.avgLatencyMs}ms`} | $${s.simulatedCostUsd.toFixed(2)} |`
    );
  }
  lines.push('');
  const errors = Object.entries(r.stageErrors)
    .map(([k, v]) => `${k} x${v}`)
    .join(', ');
  lines.push(`Stage errors (simulated): ${errors || 'none'}`);
  if (r.costCapHits > 0) {
    lines.push(
      `Cost-cap hits by cap (simulated): ${Object.entries(r.costCapBlockedBy)
        .map(([k, v]) => `${k} x${v}`)
        .join(', ')}`
    );
  }
  lines.push('');
  lines.push('Assumptions (all simulated):');
  for (const a of r.assumptions) lines.push(`- ${a}`);
  lines.push('');
  lines.push(`_${r.label}. A live table requires real keys and real jobs._`);
  return lines.join('\n');
}
