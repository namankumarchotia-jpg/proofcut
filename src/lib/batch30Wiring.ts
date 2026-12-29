/**
 * Batch 30 piece B — wiring for the batch-29 strict options
 * (src/lib/batch29Options.ts) into the real paths, plus the
 * approval gate for strict night luminance and the persisted
 * ducking envelope (lib/duckingEnvelope). Pure/local, zero
 * provider calls.
 *
 * Wiring points:
 *  - Repair quota: server/geminiPipeline allocator construction
 *    (createGuardedRepairAllocator) — corrupt quota state denies
 *    the spend; the provider must not be called.
 *  - Stock semantic match: modesPipeline reference entries
 *    (guardedStockMatch) — a blocked match picks nothing and the
 *    entry carries the blocker; licence surfaced, never cleared.
 *  - Trend sound: modesPipeline reference entries when a catalogue
 *    is supplied (guardedTrendSoundMatch) — blocked recommends
 *    nothing. No production caller supplies a catalogue yet; the
 *    entry input is the wired surface, disclosed in the batch doc.
 *  - Distillation / Knowledge Book: geminiPipeline generation
 *    audit trail (distilledEvidenceDisclosure over the bundled
 *    profiles) — eligibility is n>=3 AND >=2 creators; one-creator
 *    n>=3 is a creator pattern, not a niche rule.
 *  - Night luminance: approval/display gate below (canApproveReel
 *    agency block, server decision hard block on corrupt samples,
 *    batch25Wiring approvalAuditsForRun disclosure) plus the dry
 *    panel paths (averagePanel, framePixelSampling) via
 *    guardedStrictNight.
 *  - Ducking envelope: approval/display gate below, recomputed
 *    from the persisted record (lib/duckingEnvelope).
 *
 * Guarding for either owner behaviour: a parallel batch is fixing
 * the owner modules at source (repairAllocation, stockSemanticMatch,
 * trendSoundMatch, knowledgeBookAggregation, nightLuminance). The
 * strict wrappers pre-validate, but if a fixed owner now throws on
 * corrupt input instead of returning a verdict, every guarded entry
 * point here catches and converts the throw to the same honest
 * outcome — block / deny / unmeasured, named — never a crash and
 * never a silent pass.
 *
 * Rules carried from batch29Wiring:
 *  - Corrupt/tampered data (night samples that cannot be read,
 *    duplicate stock ids, corrupt quota counters) is a HARD block —
 *    personal mode does not override it.
 *  - Quality blocks (night glare, ducking depth) block agency and
 *    warn disclosed in personal mode.
 *  - Unmeasured never passes: no night samples, no ducking
 *    envelope, stale/tampered envelope — each warns by name.
 *  - Licence status is surfaced, never cleared. Nothing publishes;
 *    every path ends at the human approval gate (auto-publish OFF).
 */
import {
  auditDistilledEvidence,
  createStrictRepairAllocator,
  strictMatchSentenceVisual,
  strictMatchTrendSound,
  strictNightLuminance,
  type DistilledEvidenceAudit,
  type StrictNightAudit,
  type StrictRepairAllocator,
  type StrictStockMatch,
  type StrictTrendSoundMatch,
} from './batch29Options';
import type { RepairAllocator } from './repairAllocation';
import type { SceneLuminanceSample } from './nightLuminance';
import { listDistilledStyles } from './distilledStyles';
import {
  auditDuckingEnvelopeForRun,
  type DuckingEnvelopeAudit,
  type DuckingEnvelopeRecord,
} from './duckingEnvelope';

export const BATCH30_WIRING_VERSION = 'batch30-wiring-2026-12-14';
export type Batch30Mode = 'personal' | 'agency';

const errText = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

/* ------------------------------------------------------------------ */
/* Guarded strict entry points (throw -> block/deny, never crash)      */
/* ------------------------------------------------------------------ */

/**
 * Repair allocator for the pipeline: strict wrapper, and if even
 * construction throws (owner-module behaviour change), a deny-all
 * allocator — no repair provider call may be granted on unknown
 * quota state. Denied = do not call the provider.
 */
export function createGuardedRepairAllocator(
  params: Parameters<typeof createStrictRepairAllocator>[0],
): StrictRepairAllocator {
  try {
    return createStrictRepairAllocator(params);
  } catch (err) {
    const reason =
      `strict repair allocator construction threw (${errText(err)}); ` +
      'allocator latched shut, reconcile quota before any repair call';
    const deny = (): { allowed: false; disclosure: string } => ({
      allowed: false,
      disclosure: `Strict repair allocation: spend denied, provider must not be called — ${reason}`,
    });
    return {
      issues: [reason],
      verdict: 'block',
      trySpend: deny,
      release: () => undefined,
      spent: () => 0,
      drainDisclosures: () => [reason],
      summary: () =>
        `Repair allocation summary: allocator blocked at construction, 0 provider call(s) granted. Strict guard: ${reason}.`,
    } satisfies StrictRepairAllocator & RepairAllocator;
  }
}

/** Stock match: blocked/throwing input picks nothing, named. */
export function guardedStockMatch(
  need: Parameters<typeof strictMatchSentenceVisual>[0],
  candidates: Parameters<typeof strictMatchSentenceVisual>[1],
  options: Parameters<typeof strictMatchSentenceVisual>[2] = {},
): StrictStockMatch {
  try {
    return strictMatchSentenceVisual(need, candidates, options);
  } catch (err) {
    return {
      verdict: 'block',
      issues: [
        `stock match threw (${errText(err)}) — corrupt candidate/need data, no pick may be approved`,
      ],
      result: null,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
}

/** Trend-sound match: blocked/throwing input recommends nothing. */
export function guardedTrendSoundMatch(
  request: Parameters<typeof strictMatchTrendSound>[0],
  catalogue: Parameters<typeof strictMatchTrendSound>[1],
  options: Parameters<typeof strictMatchTrendSound>[2] = {},
): StrictTrendSoundMatch {
  try {
    return strictMatchTrendSound(request, catalogue, options);
  } catch (err) {
    return {
      verdict: 'block',
      issues: [
        `trend-sound match threw (${errText(err)}) — corrupt catalogue/option data, nothing is recommended`,
      ],
      result: null,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
}

/** Distilled-evidence audit: a throw reads blocked, evidence empty. */
export function guardedDistilledEvidence(
  profiles: Parameters<typeof auditDistilledEvidence>[0],
): DistilledEvidenceAudit {
  try {
    return auditDistilledEvidence(profiles);
  } catch (err) {
    return {
      verdict: 'block',
      issues: [
        `distilled-evidence audit threw (${errText(err)}) — evidence unmeasured, no niche is eligible`,
      ],
      excluded: [],
      evidence: [],
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
}

/** Strict night audit: a throw reads block, no verdict quoted. */
export function guardedStrictNight(
  samples: SceneLuminanceSample[],
  expectedSceneNumbers?: number[],
): StrictNightAudit {
  try {
    return strictNightLuminance(samples, expectedSceneNumbers);
  } catch (err) {
    return {
      verdict: 'block',
      issues: [
        `night luminance audit threw (${errText(err)}) — samples corrupt, no night verdict may be quoted`,
      ],
      audit: null,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Distillation / Knowledge Book disclosure (pipeline audit trail)     */
/* ------------------------------------------------------------------ */

let bundledEvidenceCache: DistilledEvidenceAudit | null = null;

/**
 * Strict distilled-evidence read over the bundled profiles,
 * memoised (the bundled set only changes with a code deploy).
 * Eligibility for a per-niche Knowledge Book entry is n>=3 distinct
 * videos AND >=2 distinct creators; one-creator n>=3 niches are
 * named as creator patterns. Excluded corrupt/duplicate profiles
 * are counted, never silently dropped or counted.
 */
export function bundledDistilledEvidence(): DistilledEvidenceAudit {
  if (!bundledEvidenceCache) {
    bundledEvidenceCache = guardedDistilledEvidence(listDistilledStyles());
  }
  return bundledEvidenceCache;
}

export function distilledEvidenceDisclosure(
  audit: DistilledEvidenceAudit = bundledDistilledEvidence(),
): string {
  const eligible = audit.evidence.filter((e) => e.eligibleForPerNicheEntry);
  const singleCreator = audit.evidence.filter((e) => e.singleCreatorPattern);
  return (
    `Distilled-evidence integrity (batch30): verdict ${audit.verdict}; ` +
    `${audit.evidence.length} niche(s) audited, ${eligible.length} eligible for a ` +
    `per-niche Knowledge Book entry (n>=3 distinct videos AND >=2 creators` +
    `${eligible.length ? `: ${eligible.map((e) => `${e.niche} n=${e.n}/${e.distinctCreators} creators`).join(', ')}` : ''}); ` +
    `${singleCreator.length} one-creator n>=3 niche(s) read as creator patterns, ` +
    `not niche rules${singleCreator.length ? ` (${singleCreator.map((e) => e.niche).join(', ')})` : ''}; ` +
    `${audit.excluded.length} profile(s) excluded as corrupt/duplicate/conflicting` +
    `${audit.excluded.length ? ` (${audit.excluded.map((x) => x.id).join(', ')})` : ''}. ` +
    'Knowledge Book entries still require human approval; licence unknown, never cleared.'
  );
}

/* ------------------------------------------------------------------ */
/* Approval / display gate: night luminance + ducking envelope         */
/* ------------------------------------------------------------------ */

export interface Batch30RunShape {
  scenes?: readonly {
    sceneNumber?: number;
    durationSec?: number;
  }[] | null;
  /** Persisted per-scene luminance samples; absent = unmeasured. */
  nightLuminanceSamples?: readonly SceneLuminanceSample[] | null;
  duckingEnvelope?: DuckingEnvelopeRecord | null;
  licensedMusicAssetId?: string | null;
  musicTrack?: { volumeRatio?: number } | null;
  audioWavBase64?: string | null;
  audioHookEvidence?: {
    bgmStemLevelDbfs?: number | null;
    bgmGainApplied?: number | null;
    voiceLevelDbfs?: number | null;
  } | null;
}

export interface Batch30Gate {
  mode: Batch30Mode;
  /** Blocks for this mode (agency: all; personal: hard only). */
  blockedReasons: string[];
  /** Corrupt-data blocks — personal mode never overrides. */
  hardBlockedReasons: string[];
  warnings: string[];
  night: StrictNightAudit;
  ducking: DuckingEnvelopeAudit;
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

/**
 * Batch-29 night audit + persisted ducking envelope, recomputed
 * from the run record at approval/display/render. Night: corrupt
 * samples hard-block both modes; measured glare blocks agency and
 * warns personal; absent/partial samples warn unmeasured by name
 * (no run persists samples yet, so night honestly reads unmeasured
 * until a sampler writes them — never a declared pass). Ducking:
 * absent/stale/tampered envelope warns unmeasured; measured depth
 * fail blocks agency, warns personal.
 */
export function batch30GateForRun(
  run: Batch30RunShape,
  opts: { mode?: Batch30Mode } = {},
): Batch30Gate {
  const mode = opts.mode ?? 'agency';
  const hard: string[] = [];
  const agencyOnly: string[] = [];
  const warnings: string[] = [];
  const scenes = run.scenes ?? [];

  // 1. Night luminance (strict). Expected-scene completeness is
  // checked against the run's scenes when samples exist, so a
  // partial sample set cannot hide bright scenes outside it.
  const samples = run.nightLuminanceSamples ?? null;
  let night: StrictNightAudit;
  if (samples && samples.length) {
    const expected = scenes.length
      ? scenes.map((s, i) => s.sceneNumber ?? i + 1)
      : undefined;
    night = guardedStrictNight([...samples], expected);
    if (night.verdict === 'block' && night.audit === null) {
      // Corrupt/incomplete sample set: integrity failure.
      hard.push(...night.issues.map((i) => `Night luminance integrity: ${i}`));
    } else if (night.verdict === 'block') {
      // Measured glare / unmeasured scenes inside a readable set:
      // quality block, agency only.
      agencyOnly.push(
        ...night.issues.map((i) => `Night luminance: ${i}`),
        ...(night.audit?.disclosure ? [`Night luminance: ${night.audit.disclosure}`] : []),
      );
    } else if (night.verdict === 'unmeasured') {
      warnings.push(
        `Night luminance unmeasured: ${night.issues.join(' ') || 'samples do not measure the reel'} — night comfort not audited, not a pass.`,
      );
    } else if (night.verdict === 'warn') {
      warnings.push(...night.issues.map((i) => `Night luminance: ${i}`));
    }
  } else {
    night = {
      verdict: 'unmeasured',
      issues: ['no luminance samples persisted on this run record'],
      audit: null,
      approvalStatus: 'pending_creator_approval',
      autoPublish: false,
    };
    if (scenes.length) {
      warnings.push(
        'Night luminance unmeasured: no frame/card luminance samples persisted on this run — night comfort is author-declared only, not measured, not a pass.',
      );
    }
  }

  // 2. Ducking envelope (persisted, recomputed; stale/tampered =
  // unmeasured warn, measured depth fail = agency block).
  const ducking = auditDuckingEnvelopeForRun({
    scenes,
    licensedMusicAssetId: run.licensedMusicAssetId ?? null,
    musicTrack: run.musicTrack ?? null,
    audioWavBase64: run.audioWavBase64 ?? null,
    duckingEnvelope: run.duckingEnvelope ?? null,
    audioHookEvidence: run.audioHookEvidence ?? null,
  });
  agencyOnly.push(...ducking.blocks);
  warnings.push(...ducking.warns);

  const blockedReasons = mode === 'agency' ? [...hard, ...agencyOnly] : [...hard];
  const personalWarnings =
    mode === 'personal'
      ? agencyOnly.map((b) => `Personal mode warning (agency would block): ${b}`)
      : [];
  const allWarnings = [...warnings, ...personalWarnings];
  return {
    mode,
    blockedReasons,
    hardBlockedReasons: hard,
    warnings: allWarnings,
    night,
    ducking,
    disclosure:
      `Batch-30 audit gate (${mode}): night ${night.verdict}, ducking ${ducking.verdict}; ` +
      `${blockedReasons.length ? `BLOCKED — ${blockedReasons.join(' ')}` : 'no block'}` +
      `${allWarnings.length ? ` Warnings: ${allWarnings.join(' ')}` : ''} ` +
      'Human approval required, auto-publish OFF.',
    approvalRequired: true,
    autoPublish: false,
  };
}

/** Single block reason for canApproveReel (agency semantics). */
export function batch30ApprovalBlockReason(run: Batch30RunShape): string | null {
  if (!run.scenes?.length) return null;
  const gate = batch30GateForRun(run, { mode: 'agency' });
  return gate.blockedReasons.length
    ? `Batch-30 audit gate failed: ${gate.blockedReasons.join(' ')}`
    : null;
}

/** Hard-block check for the server decision (personal never overrides). */
export function batch30HardBlockReason(run: Batch30RunShape): string | null {
  if (!run.scenes?.length) return null;
  const gate = batch30GateForRun(run, { mode: 'personal' });
  return gate.hardBlockedReasons.length
    ? `Batch-30 audit hard block: ${gate.hardBlockedReasons.join(' ')}`
    : null;
}
