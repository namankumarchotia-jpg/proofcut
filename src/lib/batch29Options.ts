/**
 * Batch 29 piece E — problem hunt + new options (dry, local, zero quota).
 *
 * Read first: docs/batch23..28-new-options.md (no rebuilds). Hunted
 * outside parallel-owned modules (ffmpegFilters, timelineEditor,
 * beatSyncCut, soundPlanAudit, stockLicenceRecord, audioProcessing,
 * captionGrammar, upload/store/approval wiring): repairAllocation,
 * stockSemanticMatch, trendSoundMatch, knowledgeBookAggregation,
 * nightLuminance (assetRegistry/panelFixtureSampler/layoutSafeZones
 * specced in the doc, not built).
 *
 * Probed defects (throwaway scripts, evidence in
 * docs/batch29-new-options.md):
 *  - repairAllocation: caps:{stance:NaN} + remainingInCap NaN grants
 *    stance spends forever ("slot 3/NaN", spendGeneration called 3x);
 *    Infinity cap grants; a truthy non-boolean spend `allowed:'yes'`
 *    grants; a throwing remainingInCap propagates mid-run.
 *  - stockSemanticMatch: duplicate candidate ids make the pick take
 *    title/source from the LAST duplicate while relevance/licence come
 *    from the first (pick "unrelated banana", licence "CC BY-NC",
 *    source of the other asset); cosineSimilarity([NaN],[1]) = NaN and
 *    relevance NaN (JSON null) with embeddingUsed:true; stockFloor:-1
 *    picks a zero-relevance clip; a stopword "noun" ("the") matches
 *    every candidate (vacuous every() over zero tokens) and clears
 *    the stock floor.
 *  - trendSoundMatch: trendFreshnessDays:NaN pays the +0.05 trend
 *    bonus to 2020 evidence in 2026 (age > NaN is false);
 *    fitFloor:-1 recommends a 0-fit track; a platform attestation
 *    dated 2999 is eligible in personal mode; observedAt 2026-02-31
 *    reads "evidenced" (Date.parse rolls it to March); energy:99 is
 *    silently clamped to 1; beatTimesSec [-5,10,2,2,999] and
 *    dropSec:-3 pass into the beat map untouched; maxResults NaN/-1
 *    silently empties the match list.
 *  - knowledgeBookAggregation: the same video under three URL forms
 *    (watch / watch+utm / youtu.be, mismatched profile-id suffixes)
 *    counts n=3 from ONE creator and eligibleForPerNicheEntry:true;
 *    NaN/Infinity/negative shot+cut figures still count toward n and
 *    eligibility, medians read NaN, an empty creator label is counted
 *    as a creator.
 *  - nightLuminance: a zero-duration measured scene verdicts 'pass'
 *    with brightShare null (unmeasured share, passing verdict);
 *    Infinity duration gives brightShare NaN in the disclosure;
 *    duplicate scene numbers double-count glare duration (share 1.0
 *    for one glare + one dark copy of scene 1); an invented source
 *    string ('invented') counts as measured.
 *
 * Design rule (batches 25-28): invalid/NaN/unparseable input BLOCKS
 * or reads unmeasured, never passes; nothing silently clamps,
 * truncates or substitutes. Batch 30 adopted these guards at source
 * in the owning modules (repairAllocation, stockSemanticMatch,
 * trendSoundMatch, knowledgeBookAggregation, nightLuminance, plus
 * assetRegistry/panelFixtureSampler/layoutSafeZones); these strict
 * wrappers remain the stricter audit surface (whole-input block,
 * named exclusions, completeness) delegating only on valid input.
 *
 * BUILT: 1 strict repair-quota allocator, 2 stock-match identity +
 * embedding integrity, 3 trend-sound option/evidence integrity,
 * 4 distilled-evidence integrity (canonical video identity,
 * creator-diversity eligibility), 5 strict night-luminance audit
 * with scene-completeness check.
 * Honesty: thresholds/ranges are disclosed planning defaults, not
 * measured outcomes. Licence status is surfaced, never cleared.
 * Nothing publishes/exports/renders/fetches; every output ends at
 * the human approval gate (approvalStatus/autoPublish where the
 * legacy shape carries them; block = do not approve/spend).
 * Quota: pure/local, zero provider calls; option 1 exists to stop
 * repair quota leaking on corrupt counters.
 */
import {
  createRepairAllocator,
  REPAIR_CAPS,
  REPAIR_PRIORITY,
  type RepairAllocator,
  type RepairKind,
  type RepairSpendResult,
} from './repairAllocation';
import {
  matchSentenceVisual,
  type SentenceNeed,
  type StockMatchResult,
  type VisualCandidate,
} from './stockSemanticMatch';
import {
  matchTrendSound,
  type CatalogueTrackInput,
  type SoundMatchRequest,
  type SoundMatchOptions,
  type TrendSoundMatchResult,
} from './trendSoundMatch';
import {
  aggregateDistilledProfiles,
  canonicalVideoIdentity,
  nicheFromProfileId,
  type NicheEvidence,
} from './knowledgeBookAggregation';

export { canonicalVideoIdentity };
import type { LearnedEditingStyle } from './videoLearning';
import {
  auditNightLuminance,
  type NightLuminanceAudit,
  type SceneLuminanceSample,
} from './nightLuminance';

export type Batch29Verdict = 'pass' | 'warn' | 'block' | 'unmeasured';

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

/** Strict YYYY-MM-DD calendar date (2026-02-31 is invalid, not March). */
export function strictIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
    ? value.trim()
    : null;
}

/* ------------------------------------------------------------------ */
/* 1. Strict repair-quota allocator                                    */
/* ------------------------------------------------------------------ */

/** Disclosed planning bound: no repair kind may hold more slots. */
export const MAX_REPAIR_CAP_PER_KIND = 10;

export interface StrictRepairAllocator extends RepairAllocator {
  /** Construction/config issues; non-empty block = every spend denied. */
  issues: string[];
  verdict: 'pass' | 'block';
}

/**
 * Wrap createRepairAllocator so corrupt quota state can never grant
 * a provider call: caps must be integers 0..MAX_REPAIR_CAP_PER_KIND,
 * remainingInCap must return a finite integer >= 0 at spend time,
 * spendGeneration must return allowed===true (strict boolean) with a
 * string disclosure, and any throw/malformed result latches the
 * allocator shut (the spend may already have counted — reconcile,
 * do not retry blind). Unknown repair kinds are denied, never
 * counted. Denied = do not call the provider; approval gate and
 * critique reserve semantics stay with the legacy allocator.
 */
export function createStrictRepairAllocator(params: {
  remainingInCap: () => number;
  spendGeneration: () => RepairSpendResult;
  stanceGate: boolean;
  caps?: Partial<Record<RepairKind, number>>;
}): StrictRepairAllocator {
  const issues: string[] = [];
  if (typeof params?.remainingInCap !== 'function') issues.push('remainingInCap is not a function');
  if (typeof params?.spendGeneration !== 'function') issues.push('spendGeneration is not a function');
  if (typeof params?.stanceGate !== 'boolean') issues.push('stanceGate is not a boolean');
  const caps: Partial<Record<RepairKind, number>> = {};
  for (const kind of REPAIR_PRIORITY) {
    const cap = params?.caps?.[kind];
    if (cap === undefined) continue;
    if (!Number.isInteger(cap) || cap < 0 || cap > MAX_REPAIR_CAP_PER_KIND) {
      issues.push(
        `cap for ${kind} is ${String(cap)} — must be an integer 0..${MAX_REPAIR_CAP_PER_KIND} (disclosed planning bound); allocator blocked, no repair quota may be spent`,
      );
    } else {
      caps[kind] = cap;
    }
  }
  for (const key of Object.keys(params?.caps ?? {})) {
    if (!(REPAIR_PRIORITY as readonly string[]).includes(key)) {
      issues.push(`unknown repair kind "${key}" in caps — allocator blocked`);
    }
  }

  let latched: string | null = issues.length ? issues.join('; ') : null;
  let validatedRemaining = 0;

  const inner: RepairAllocator | null = latched
    ? null
    : createRepairAllocator({
        remainingInCap: () => validatedRemaining,
        spendGeneration: () => {
          let spend: RepairSpendResult;
          try {
            spend = params.spendGeneration();
          } catch (err) {
            latched = `spendGeneration threw (${err instanceof Error ? err.message : String(err)}); the spend may already have counted — allocator latched shut, reconcile quota before any further repair call`;
            return { allowed: false, disclosure: latched };
          }
          if (!spend || (spend.allowed !== true && spend.allowed !== false) || typeof spend.disclosure !== 'string') {
            latched = `spendGeneration returned a malformed result (allowed=${String(spend?.allowed)}); only strict boolean true grants — allocator latched shut, reconcile quota`;
            return { allowed: false, disclosure: latched };
          }
          return spend;
        },
        stanceGate: params.stanceGate,
        caps: { ...REPAIR_CAPS, ...caps },
      });

  const deny = (reason: string): RepairSpendResult => ({
    allowed: false,
    disclosure: `Strict repair allocation: spend denied, provider must not be called — ${reason}`,
  });

  return {
    issues,
    verdict: latched ? 'block' : 'pass',
    trySpend(kind) {
      if (!(REPAIR_PRIORITY as readonly string[]).includes(kind)) {
        return deny(`unknown repair kind "${String(kind)}"`);
      }
      if (latched || !inner) return deny(latched ?? 'allocator blocked at construction');
      let remaining: number;
      try {
        remaining = params.remainingInCap();
      } catch (err) {
        latched = `remainingInCap threw (${err instanceof Error ? err.message : String(err)}); allocator latched shut, no quota spent on unknown state`;
        return deny(latched);
      }
      if (!Number.isInteger(remaining) || remaining < 0) {
        latched = `remainingInCap returned ${String(remaining)} — quota state is corrupt/unmeasured, not a slot count; allocator latched shut`;
        return deny(latched);
      }
      validatedRemaining = remaining;
      const result = inner.trySpend(kind);
      return latched && result.allowed ? deny(latched) : result;
    },
    release(kind, reason) {
      if ((REPAIR_PRIORITY as readonly string[]).includes(kind)) inner?.release(kind, reason);
    },
    spent(kind) {
      return (REPAIR_PRIORITY as readonly string[]).includes(kind) && inner ? inner.spent(kind) : 0;
    },
    drainDisclosures() {
      return inner ? inner.drainDisclosures() : [...issues];
    },
    summary() {
      const base = inner
        ? inner.summary()
        : 'Repair allocation summary: allocator blocked at construction, 0 provider call(s) granted.';
      return latched ? `${base} Strict guard: ${latched}.` : base;
    },
  };
}

/* ------------------------------------------------------------------ */
/* 2. Stock-match identity + embedding integrity                       */
/* ------------------------------------------------------------------ */

const STOCK_STOPWORDS = new Set(
  'the a an and or but if then so to of in on at for with is are was were be been it its this that these those'.split(' '),
);
const STOCK_RUNGS = ['creator', 'premise', 'proof', 'stock'];

function embeddingIssue(label: string, v: unknown): string | null {
  if (v === undefined) return null;
  if (!Array.isArray(v) || v.length === 0) return `${label} embedding is empty/not an array`;
  if (!v.every(isFiniteNumber)) return `${label} embedding contains non-finite values — cosine would read NaN, not relevance`;
  if (v.every((x) => x === 0)) return `${label} embedding is all zeros — cosine is undefined`;
  return null;
}

export interface StrictStockMatch {
  verdict: 'pass' | 'warn' | 'block';
  issues: string[];
  /** Null when blocked: no pick may be approved from corrupt input. */
  result: StockMatchResult | null;
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

/**
 * matchSentenceVisual behind identity/embedding guards: duplicate
 * candidate ids block (the legacy pick mixes title/source/licence
 * across duplicates), non-finite/zero/mismatched embeddings block,
 * stockFloor must be 0..1, stopword-only "nouns" block (they match
 * everything vacuously), empty id/title/source block. Licence is
 * surfaced verbatim by the legacy matcher, never cleared here.
 */
export function strictMatchSentenceVisual(
  need: SentenceNeed,
  candidates: VisualCandidate[],
  options: { mode?: 'personal' | 'agency'; stockFloor?: number } = {},
): StrictStockMatch {
  const issues: string[] = [];
  let blocked = false;
  const block = (msg: string) => { blocked = true; issues.push(msg); };

  if (!isNonEmptyString(need?.sentence)) block('sentence is empty — nothing to match a visual against');
  const seenNouns = new Set<string>();
  for (const noun of need?.concreteNouns ?? []) {
    if (!isNonEmptyString(noun)) { block('a concrete noun is empty/not a string'); continue; }
    const tokens = noun.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    if (!tokens.some((t) => t.length > 2 && !STOCK_STOPWORDS.has(t))) {
      block(`concrete noun "${noun}" has no content token (stopword/short only) — it would match every candidate vacuously; name the object the visual must show`);
    }
    const key = noun.trim().toLowerCase();
    if (seenNouns.has(key)) issues.push(`duplicate concrete noun "${noun}" — counted twice by the legacy coverage score; dedupe before approving`);
    seenNouns.add(key);
  }
  const needEmb = embeddingIssue('sentence', need?.embedding);
  if (needEmb) block(needEmb);

  if (options.mode !== undefined && options.mode !== 'personal' && options.mode !== 'agency') {
    block(`mode "${String(options.mode)}" is not personal/agency — licence eligibility cannot be decided`);
  }
  if (options.stockFloor !== undefined &&
      (!isFiniteNumber(options.stockFloor) || options.stockFloor < 0 || options.stockFloor > 1)) {
    block(`stockFloor ${String(options.stockFloor)} is outside 0..1 — a negative floor picks irrelevant footage, NaN picks nothing silently`);
  }
  if (!Array.isArray(candidates)) block('candidates is not an array');

  const seenIds = new Set<string>();
  for (const c of Array.isArray(candidates) ? candidates : []) {
    const label = isNonEmptyString(c?.id) ? `"${c.id}"` : '(no id)';
    if (!isNonEmptyString(c?.id)) block('a candidate has no usable id — its licence record cannot be traced');
    else if (seenIds.has(c.id)) {
      block(`duplicate candidate id ${label} — the legacy pick would mix title/source from one asset with relevance/licence from another; ids must be unique before any pick is approved`);
    } else seenIds.add(c.id);
    if (!isNonEmptyString(c?.title)) block(`candidate ${label} has no title`);
    if (!isNonEmptyString(c?.source)) block(`candidate ${label} has no source — provenance unrecorded`);
    if (!STOCK_RUNGS.includes(c?.rung)) block(`candidate ${label} rung "${String(c?.rung)}" is not creator/premise/proof/stock — ladder position undecidable`);
    if (!Array.isArray(c?.tags) || !c.tags.every((t) => typeof t === 'string')) {
      block(`candidate ${label} tags are not a string array`);
    }
    const emb = embeddingIssue(`candidate ${label}`, c?.embedding);
    if (emb) block(emb);
    if (Array.isArray(need?.embedding) && Array.isArray(c?.embedding) &&
        need.embedding.length !== c.embedding.length) {
      block(`candidate ${label} embedding dimension ${c.embedding.length} != sentence dimension ${need.embedding.length} — cosine would silently drop to keyword scoring`);
    }
  }

  if (blocked) {
    return { verdict: 'block', issues, result: null, approvalStatus: 'pending_creator_approval', autoPublish: false };
  }
  const result = matchSentenceVisual(need, candidates, options);
  if (result.pick) {
    const winner = candidates.find((c) => c.id === result.pick!.candidateId);
    const scored = result.ranked.find((r) => r.candidateId === result.pick!.candidateId);
    if (!winner || winner.title !== result.pick.title || winner.source !== result.pick.source ||
        !scored || scored.licence !== result.pick.licence) {
      return {
        verdict: 'block',
        issues: [...issues, 'pick identity does not match the scored candidate (title/source/licence mismatch) — do not approve this pick'],
        result: null, approvalStatus: 'pending_creator_approval', autoPublish: false,
      };
    }
  }
  return {
    verdict: issues.length ? 'warn' : 'pass', issues, result,
    approvalStatus: 'pending_creator_approval', autoPublish: false,
  };
}

/* ------------------------------------------------------------------ */
/* 3. Trend-sound option / evidence integrity                          */
/* ------------------------------------------------------------------ */

export interface StrictTrendSoundMatch {
  verdict: 'pass' | 'warn' | 'block';
  issues: string[];
  result: TrendSoundMatchResult | null;
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

/**
 * matchTrendSound behind option/evidence guards: fitFloor 0..1,
 * trendFreshnessDays an integer 0..365 (disclosed bound; NaN paid a
 * trend bonus to years-old evidence), maxResults an integer 1..50,
 * asOf/observedAt/attestedAt strict calendar dates, attestation not
 * future-dated against asOf, energy 0..1 unclamped, beat/downbeat
 * times finite, >=0, strictly increasing and inside the track
 * duration when known, drop inside the track, duplicate track ids
 * block. Trend/licence honesty stays with the legacy matcher; a
 * blocked audit recommends nothing.
 */
export function strictMatchTrendSound(
  request: SoundMatchRequest,
  catalogue: CatalogueTrackInput[],
  options: SoundMatchOptions = {},
): StrictTrendSoundMatch {
  const issues: string[] = [];
  let blocked = false;
  const block = (msg: string) => { blocked = true; issues.push(msg); };

  if (!isNonEmptyString(request?.niche)) block('niche is empty — nothing to match sound against');
  for (const [label, v] of [
    ['targetBpm', request?.targetBpm], ['cutsPerMin', request?.cutsPerMin],
    ['medianShotSec', request?.medianShotSec], ['durationSec', request?.durationSec],
  ] as const) {
    if (v != null && (!isFiniteNumber(v) || v <= 0)) {
      block(`request ${label} is ${String(v)} — pacing/duration signals must be finite and positive, not silently dropped`);
    }
  }
  if (options.fitFloor !== undefined &&
      (!isFiniteNumber(options.fitFloor) || options.fitFloor < 0 || options.fitFloor > 1)) {
    block(`fitFloor ${String(options.fitFloor)} is outside 0..1 — a negative floor recommends a zero-fit track`);
  }
  if (options.trendFreshnessDays !== undefined &&
      (!Number.isInteger(options.trendFreshnessDays) || options.trendFreshnessDays < 0 || options.trendFreshnessDays > 365)) {
    block(`trendFreshnessDays ${String(options.trendFreshnessDays)} must be an integer 0..365 (disclosed bound) — NaN/Infinity pays the trend bonus to stale evidence`);
  }
  if (options.maxResults !== undefined &&
      (!Number.isInteger(options.maxResults) || options.maxResults < 1 || options.maxResults > 50)) {
    block(`maxResults ${String(options.maxResults)} must be an integer 1..50 — NaN/negative silently empties the match list`);
  }
  const asOf = options.asOfDate === undefined ? null : strictIsoDate(options.asOfDate);
  if (options.asOfDate !== undefined && !asOf) {
    block(`asOfDate "${String(options.asOfDate)}" is not a strict YYYY-MM-DD calendar date — trend freshness is unmeasured, not assumed`);
  }

  const seenIds = new Set<string>();
  for (const t of Array.isArray(catalogue) ? catalogue : []) {
    const label = isNonEmptyString(t?.id) ? `"${t.id}"` : '(no id)';
    if (!isNonEmptyString(t?.id)) block('a catalogue track has no usable id');
    else if (seenIds.has(t.id)) block(`duplicate catalogue track id ${label} — identity/licence record ambiguous`);
    else seenIds.add(t.id);
    if (!isNonEmptyString(t?.title)) block(`track ${label} has no title`);
    if (t?.energy != null && (!isFiniteNumber(t.energy) || t.energy < 0 || t.energy > 1)) {
      block(`track ${label} energy ${String(t.energy)} is outside 0..1 — the legacy matcher silently clamps it; supply the measured value or none`);
    }
    if (t?.durationSec != null && (!isFiniteNumber(t.durationSec) || t.durationSec <= 0)) {
      block(`track ${label} durationSec ${String(t.durationSec)} is not finite/positive`);
    }
    for (const [field, times] of [['beatTimesSec', t?.beatTimesSec], ['downbeatsSec', t?.downbeatsSec]] as const) {
      if (times === undefined) continue;
      if (!Array.isArray(times) || !times.every((x) => isFiniteNumber(x) && x >= 0)) {
        block(`track ${label} ${field} contains negative/non-finite times — they would enter the beat map untouched`);
        continue;
      }
      if (times.some((x, i) => i > 0 && x <= times[i - 1])) {
        block(`track ${label} ${field} is not strictly increasing (duplicates/out-of-order beats)`);
      }
      if (isFiniteNumber(t?.durationSec) && times.some((x) => x > (t.durationSec as number))) {
        block(`track ${label} ${field} extends past its ${t.durationSec}s duration`);
      }
    }
    if (t?.dropSec != null &&
        (!isFiniteNumber(t.dropSec) || t.dropSec < 0 ||
         (isFiniteNumber(t?.durationSec) && t.dropSec > (t.durationSec as number)))) {
      block(`track ${label} dropSec ${String(t.dropSec)} is negative/non-finite or past the track duration`);
    }
    const observedAt = t?.trendClaim?.observedAt;
    if (observedAt !== undefined && observedAt !== null && observedAt !== '' && !strictIsoDate(observedAt)) {
      block(`track ${label} trend observedAt "${String(observedAt)}" is not a strict calendar date — impossible dates must not read as evidenced trend`);
    }
    const attestedAt = t?.attestation?.attestedAt;
    if (attestedAt !== undefined && attestedAt !== null && attestedAt !== '') {
      const attested = strictIsoDate(attestedAt);
      if (!attested) {
        block(`track ${label} attestation date "${String(attestedAt)}" is not a strict calendar date`);
      } else if (asOf && attested > asOf) {
        block(`track ${label} attestation is future-dated (${attested} after asOf ${asOf}) — a buyer cannot attest to finding a sound in-app tomorrow`);
      } else if (!asOf && t?.lane === 'platform_audio_library') {
        issues.push(`track ${label} platform attestation date ${attested} cannot be checked for future-dating without an asOfDate — supply one before approving`);
      }
    }
  }
  if (!Array.isArray(catalogue)) block('catalogue is not an array');

  if (blocked) {
    return { verdict: 'block', issues, result: null, approvalStatus: 'pending_creator_approval', autoPublish: false };
  }
  const result = matchTrendSound(request, catalogue, options);
  return {
    verdict: issues.length ? 'warn' : 'pass', issues, result,
    approvalStatus: 'pending_creator_approval', autoPublish: false,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Distilled-evidence integrity                                     */
/* ------------------------------------------------------------------ */

export interface StrictNicheEvidence extends NicheEvidence {
  distinctCreators: number;
  /** n>=3 from one creator is a creator pattern, not a niche rule. */
  singleCreatorPattern: boolean;
}

export interface DistilledEvidenceAudit {
  verdict: 'pass' | 'warn' | 'block';
  issues: string[];
  /** Profiles excluded as corrupt/duplicate/conflicting, with reasons. */
  excluded: Array<{ id: string; reason: string }>;
  evidence: StrictNicheEvidence[];
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

/**
 * aggregateDistilledProfiles over only valid, distinct videos:
 * canonical-identity dedupe across URL forms and niches, profile-id
 * suffix must agree with a YouTube URL id, shot/cut figures finite
 * in disclosed ranges (avgShot 0< x <=600s, cuts 0..600/min),
 * creator label non-empty. Eligibility tightens honestly:
 * n>=3 AND >=2 distinct creators — one creator x3 stays labelled a
 * creator pattern and is not eligible for a per-niche entry.
 * Excluded profiles are named, never silently counted or dropped.
 */
export function auditDistilledEvidence(
  profiles: LearnedEditingStyle[],
): DistilledEvidenceAudit {
  const issues: string[] = [];
  const excluded: DistilledEvidenceAudit['excluded'] = [];
  const valid: LearnedEditingStyle[] = [];
  const seenIdentity = new Map<string, string>();

  for (const p of Array.isArray(profiles) ? profiles : []) {
    const id = typeof p?.id === 'string' ? p.id : '(no id)';
    const exclude = (reason: string) => excluded.push({ id, reason });
    if (!isNonEmptyString(p?.id) || !nicheFromProfileId(p.id)) {
      exclude('profile id does not parse as learned-<niche>-<11-char video id> — niche undecidable');
      continue;
    }
    const creator = typeof p.sourceLabel === 'string' ? p.sourceLabel.split(' — ')[0].trim() : '';
    if (!creator) { exclude('creator label empty — distinct-creator count would be invented'); continue; }
    const shot = p.patterns?.avgShotLengthSec;
    const cuts = p.patterns?.cutsPerMinute;
    if (!isFiniteNumber(shot) || shot <= 0 || shot > 600) {
      exclude(`avgShotLengthSec ${String(shot)} is not finite in (0,600] — corrupt measurement must not count toward n`);
      continue;
    }
    if (!isFiniteNumber(cuts) || cuts < 0 || cuts > 600) {
      exclude(`cutsPerMinute ${String(cuts)} is not finite in [0,600]`);
      continue;
    }
    if (typeof p.patterns?.captionStyle !== 'string') {
      exclude('captionStyle is not a string — profile record corrupt');
      continue;
    }
    const identity = canonicalVideoIdentity(p);
    if (identity.startsWith('yt:') && identity.slice(3) !== p.id.slice(-11)) {
      exclude(`sourceUrl video ${identity.slice(3)} disagrees with profile-id video ${p.id.slice(-11)} — identity conflict, counted for neither`);
      continue;
    }
    const prior = seenIdentity.get(identity);
    if (prior) {
      exclude(`same video as ${prior} under a different URL form/id (${identity}) — counted once, re-aggregation must not inflate n`);
      continue;
    }
    seenIdentity.set(identity, id);
    valid.push(p);
  }
  if (!Array.isArray(profiles)) issues.push('profiles is not an array — evidence unmeasured');
  if (excluded.length) {
    issues.push(`${excluded.length} profile(s) excluded from evidence (named in excluded[]); n and eligibility are computed over ${valid.length} valid distinct video(s) only`);
  }

  const evidence = aggregateDistilledProfiles(valid).map((e) => {
    const distinctCreators = e.creators.filter((c) => c.trim()).length;
    const singleCreatorPattern = e.n >= 3 && distinctCreators < 2;
    return {
      ...e,
      distinctCreators,
      singleCreatorPattern,
      eligibleForPerNicheEntry: e.n >= 3 && distinctCreators >= 2,
    };
  });
  for (const e of evidence) {
    if (e.singleCreatorPattern) {
      issues.push(`niche "${e.niche}" n=${e.n} from ${e.distinctCreators} creator(s) — a creator pattern, not a niche-wide rule; not eligible for a per-niche Knowledge Book entry until a second creator is measured`);
    }
  }
  return {
    verdict: !Array.isArray(profiles) ? 'block' : issues.length ? 'warn' : 'pass',
    issues, excluded, evidence,
    approvalStatus: 'pending_creator_approval', autoPublish: false,
  };
}

/* ------------------------------------------------------------------ */
/* 5. Strict night-luminance audit                                     */
/* ------------------------------------------------------------------ */

export interface StrictNightAudit {
  verdict: Batch29Verdict;
  issues: string[];
  /** Null when blocked: no night verdict may be quoted. */
  audit: NightLuminanceAudit | null;
  approvalStatus: 'pending_creator_approval';
  autoPublish: false;
}

const NIGHT_SOURCES = ['frame_sample', 'card_colour', 'declared_only'];

/**
 * auditNightLuminance behind sample-integrity guards: scene numbers
 * positive integers and unique, durations finite and >0 (zero reads
 * 'pass' with an unmeasured share in the legacy audit; Infinity
 * reads NaN), source one of the three known kinds (an invented
 * string counted as measured), luminance values 0..1, and — when the
 * caller supplies the expected scene list — completeness is checked
 * so missing scenes cannot hide outside the sample set. Partial or
 * declared-only measurement never verdicts pass.
 */
export function strictNightLuminance(
  samples: SceneLuminanceSample[],
  expectedSceneNumbers?: number[],
): StrictNightAudit {
  const issues: string[] = [];
  let blocked = false;
  const block = (msg: string) => { blocked = true; issues.push(msg); };

  if (!Array.isArray(samples) || samples.length === 0) {
    return {
      verdict: 'unmeasured',
      issues: ['no luminance samples supplied — night is unmeasured, not passed'],
      audit: null, approvalStatus: 'pending_creator_approval', autoPublish: false,
    };
  }
  const seen = new Set<number>();
  for (const s of samples) {
    const label = `scene ${String(s?.sceneNumber)}`;
    if (!Number.isInteger(s?.sceneNumber) || s.sceneNumber <= 0) {
      block(`${label}: scene number is not a positive integer`);
    } else if (seen.has(s.sceneNumber)) {
      block(`${label}: duplicate sample — glare duration would double-count this scene`);
    } else seen.add(s.sceneNumber);
    if (!isFiniteNumber(s?.durationSec) || s.durationSec <= 0) {
      block(`${label}: durationSec ${String(s?.durationSec)} is not finite/positive — duration-weighted glare share would read null/NaN behind a passing verdict`);
    }
    if (!NIGHT_SOURCES.includes(s?.source)) {
      block(`${label}: source "${String(s?.source)}" is not frame_sample/card_colour/declared_only — unknown provenance must not count as measured`);
    }
    for (const [field, v] of [
      ['meanLuminance', s?.meanLuminance], ['p95Luminance', s?.p95Luminance],
      ['cardSurfaceLuminance', s?.cardSurfaceLuminance],
    ] as const) {
      if (v != null && (!isFiniteNumber(v) || v < 0 || v > 1)) {
        block(`${label}: ${field} ${String(v)} is outside 0..1`);
      }
    }
    if (s?.source !== 'declared_only' && s?.meanLuminance == null && s?.cardSurfaceLuminance == null) {
      issues.push(`${label}: ${String(s?.source)} sample carries no mean/card luminance${s?.p95Luminance != null ? ' (p95 alone does not measure the scene)' : ''} — scene is unmeasured`);
    }
  }
  if (expectedSceneNumbers !== undefined) {
    if (!Array.isArray(expectedSceneNumbers) ||
        !expectedSceneNumbers.every((n) => Number.isInteger(n) && n > 0) ||
        new Set(expectedSceneNumbers).size !== expectedSceneNumbers.length) {
      block('expectedSceneNumbers is not a list of unique positive integers — completeness unmeasured');
    } else {
      const missing = expectedSceneNumbers.filter((n) => !seen.has(n));
      const extra = [...seen].filter((n) => !expectedSceneNumbers.includes(n));
      if (missing.length) block(`scene(s) ${missing.join(', ')} have no luminance sample — night read is incomplete, missing scenes are not assumed dark`);
      if (extra.length) block(`sample(s) for unexpected scene(s) ${extra.join(', ')} — sample set does not match the reel`);
    }
  }

  if (blocked) {
    return { verdict: 'block', issues, audit: null, approvalStatus: 'pending_creator_approval', autoPublish: false };
  }
  const audit = auditNightLuminance(samples);
  const allIssues = [...issues, ...audit.issues];
  const verdict: Batch29Verdict =
    audit.verdict === 'unmeasured' || audit.brightShare === null
      ? 'unmeasured'
      : audit.verdict === 'fail' || audit.unmeasuredScenes.length > 0
        ? 'block'
        : issues.length ? 'warn' : 'pass';
  return {
    verdict, issues: allIssues, audit,
    approvalStatus: 'pending_creator_approval', autoPublish: false,
  };
}
