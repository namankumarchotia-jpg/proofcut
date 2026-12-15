/**
 * Golden set + critic calibration (review-fix round 1, 11 Dec 2026).
 *
 * Expands the 10 deterministic critique calibration fixtures in
 * critiqueRules.ts to 20 labelled cases: the original 10 critique-boundary
 * cases plus 10 guard cases (2 each: hook repair, caption/voice guard,
 * pacing mismatch, licence unknown, repetition). Guard cases carry the
 * real artefact each guard consumes and are evaluated through the real
 * guard code (repairHook, buildTechnicalChecks screen/voice moments,
 * assetRegistry licence flags, powerhouse assessRepetition), not through
 * a re-implementation.
 *
 * Honesty rules:
 * - These are deterministic FIXTURES standing in for the packet's golden
 *   set (10 generated drafts + 10 upload/agency drafts with human labels)
 *   until live runs exist. Fixture scores are inputs chosen around the
 *   bars; they are not measured scores for any real reel.
 * - `origin` names the golden-set slot a case stands in for, not a claim
 *   that a real draft was labelled.
 * - The agreement report is counts and an agreement percentage only.
 *   No quality score is invented, and agreement on fixtures is never
 *   presented as agreement on real outputs.
 * - A `pass` outcome means "may proceed to the human approval gate".
 *   canApproveReel remains the approval authority; this module never
 *   approves anything.
 */
import {
  CRITIQUE_CALIBRATION_FIXTURES,
  buildTechnicalChecks,
  classifyCritiqueOutcome,
  evaluateStrangerCritique,
  unavailableCritique,
  type CritiqueOutcome,
} from './critiqueRules';
import { repairHook, type HookSource } from './hookGuard';
import { toRegistryEntry } from './assetRegistry';
import {
  assessRepetition,
  conceptFingerprint,
  type CandidateShape,
  type PowerhouseHistoryEntry,
} from './powerhouse';

import { CLEARANCE_CLAIM_SOURCE } from './proofCard';
import {
  ownerClaimLabelUnsafe, ownerDigitScriptPhoneHit,
} from './ownerTextFold';

export type GoldenCategory =
  | 'critique-boundary'
  | 'hook-repair'
  | 'caption-voice-guard'
  | 'pacing-mismatch'
  | 'licence-unknown'
  | 'repetition';

export type GoldenOrigin = 'generated-draft' | 'upload-agency-draft';

export interface GoldenGuards {
  /** Provider hook + topic, run through repairHook. */
  hookRepair?: { hookIn: string; topic: string; exemplars?: string[] };
  /** On-screen caption vs spoken line, checked via technical-check moments. */
  captionVoice?: { onScreenCaption: string; voiceoverLine: string };
  /** Mirrors pacingAcceptance: average scene length vs the plan band. */
  pacing?: { avgSceneSec: number; toleranceSec: [number, number] };
  /** Asset licence string, checked via the asset registry. */
  licence?: { licence: string; commercialAllowed?: boolean };
  /** Candidate concept vs recent history, checked via assessRepetition. */
  repetition?: { candidate: CandidateShape; history: PowerhouseHistoryEntry[] };
}

export interface GoldenCase {
  id: string;
  label: string;
  category: GoldenCategory;
  origin: GoldenOrigin;
  /** Fixture input scores (hook, soundOff, voice, originality, audio, night); null = critique unavailable. */
  scores: [number, number, number, number, number, number] | null;
  guards?: GoldenGuards;
  /** The human label this case stands in for, with the reason a human would give. */
  humanLabel: CritiqueOutcome;
  humanReason: string;
}

const boundaryCases: GoldenCase[] = CRITIQUE_CALIBRATION_FIXTURES.map((f, i) => ({
  id: f.id,
  label: f.label,
  category: 'critique-boundary' as const,
  origin: i < 5 ? ('generated-draft' as const) : ('upload-agency-draft' as const),
  scores: f.scores ? ([...f.scores] as GoldenCase['scores']) : null,
  humanLabel: f.expected,
  humanReason: f.why,
}));

function shape(over: Partial<CandidateShape>): CandidateShape {
  return {
    niche: 'travel-destinations',
    topic: 'packing light carry-on only',
    hook: 'Stop hauling massive bags you never use',
    archetype: 'myth-bust',
    formatId: 'talking-head',
    structure: 'claim → evidence → verdict',
    pacingSecondsPerScene: 2.84,
    visualGrammar: 'split-screen claim vs reality',
    captionStyle: 'bold pop',
    musicDirection: 'dry percussive ticks',
    ...over,
  };
}

function historyEntry(candidate: CandidateShape): PowerhouseHistoryEntry {
  return { ...candidate, fingerprint: conceptFingerprint(candidate) };
}

const guardCases: GoldenCase[] = [
  {
    id: 'hook-repaired-then-passes',
    label: 'Banned-opener hook deterministically repaired, critique strong',
    category: 'hook-repair',
    origin: 'generated-draft',
    scores: [8, 8, 7.5, 7.5, 7.5, 8],
    guards: {
      hookRepair: {
        hookIn:
          'Hey guys welcome back, today we are going to talk about how to pack a carry-on bag light for a week long trip',
        topic: 'packing light',
      },
    },
    humanLabel: 'pass',
    humanReason: 'Repaired hook names the topic inside 9 words and is disclosed; critique clears every bar, so it may go to the human gate.',
  },
  {
    id: 'hook-fallback-template-check',
    label: 'Empty provider hook falls back to a labelled template hook',
    category: 'hook-repair',
    origin: 'generated-draft',
    scores: [6.8, 7.5, 7.5, 7.5, 7.5, 7.5],
    guards: { hookRepair: { hookIn: '', topic: 'index funds' } },
    humanLabel: 'check',
    humanReason: 'Template hook is not provider copy and the hook score misses the 7 bar; a human should replace or approve the wording first.',
  },
  {
    id: 'caption-voice-mismatch-check',
    label: 'Caption and voiceover talk about different things',
    category: 'caption-voice-guard',
    origin: 'upload-agency-draft',
    scores: [8, 7.5, 7.5, 7.5, 7.5, 8],
    guards: {
      captionVoice: {
        onScreenCaption: 'index funds beat savings accounts',
        voiceoverLine: 'My morning coffee routine changed everything this year.',
      },
    },
    humanLabel: 'check',
    humanReason: 'Critique scores pass, but screen text and spoken line diverge; fix the caption/voice mismatch before approval.',
  },
  {
    id: 'caption-voice-aligned-pass',
    label: 'Caption and voiceover reinforce the same point',
    category: 'caption-voice-guard',
    origin: 'upload-agency-draft',
    scores: [8, 8, 7.5, 7.5, 7.5, 8],
    guards: {
      captionVoice: {
        onScreenCaption: 'phone across the room at 12:30 am',
        voiceoverLine: 'Put the phone across the room at 12:30 am.',
      },
    },
    humanLabel: 'pass',
    humanReason: 'Screen/voice aligned and every critique bar cleared.',
  },
  {
    id: 'pacing-mismatch-check',
    label: 'Scenes average 4.9s against a 2.13–3.55s pacing band',
    category: 'pacing-mismatch',
    origin: 'generated-draft',
    scores: [8, 8, 7.5, 7.5, 7.5, 8],
    guards: { pacing: { avgSceneSec: 4.9, toleranceSec: [2.13, 3.55] } },
    humanLabel: 'check',
    humanReason: 'The pacing plan did not drive scene length; rework the cuts. canApproveReel blocks pacing FAIL outright.',
  },
  {
    id: 'pacing-mismatch-and-weak-critique-blocked',
    label: 'Pacing mismatch on top of a uniformly weak critique',
    category: 'pacing-mismatch',
    origin: 'upload-agency-draft',
    scores: [6.5, 6.5, 6, 6, 6, 6],
    guards: { pacing: { avgSceneSec: 5.6, toleranceSec: [2.13, 3.55] } },
    humanLabel: 'blocked',
    humanReason: 'Overall 6.2 is well under the release bar and pacing is off-plan; not a nudge, a rebuild.',
  },
  {
    id: 'licence-unknown-blocked',
    label: 'Strong reel built on an asset whose licence is unknown',
    category: 'licence-unknown',
    origin: 'upload-agency-draft',
    scores: [8.5, 8.5, 8, 8, 8, 8.5],
    guards: { licence: { licence: 'licence unknown' } },
    humanLabel: 'blocked',
    humanReason: 'Unknown licence is never commercial-allowed (asset registry); a passing critique cannot clear rights.',
  },
  {
    id: 'licence-known-cc0-pass',
    label: 'Strong reel on a CC0 asset',
    category: 'licence-unknown',
    origin: 'generated-draft',
    scores: [8.5, 8.5, 8, 8, 8, 8.5],
    guards: { licence: { licence: 'CC0' } },
    humanLabel: 'pass',
    humanReason: 'Licence known and commercial-allowed; critique clears every bar.',
  },
  {
    id: 'repetition-exact-duplicate-blocked',
    label: 'Exact duplicate of a recent draft',
    category: 'repetition',
    origin: 'generated-draft',
    scores: [8, 8, 7.5, 7.5, 7.5, 8],
    guards: { repetition: { candidate: shape({}), history: [historyEntry(shape({}))] } },
    humanLabel: 'blocked',
    humanReason: 'Same niche, topic, hook, archetype and structure as a recent draft; regenerate a variant before building.',
  },
  {
    id: 'repetition-similar-check',
    label: 'Near-repeat of a recent draft (similar, not exact)',
    category: 'repetition',
    origin: 'upload-agency-draft',
    scores: [8, 8, 7.5, 7.5, 7.5, 8],
    guards: {
      repetition: {
        candidate: shape({
          hook: 'Stop hauling massive bags you never need',
          formatId: 'b-roll-voiceover',
        }),
        history: [historyEntry(shape({}))],
      },
    },
    humanLabel: 'check',
    humanReason: 'Advisory similarity to a recent draft; a human decides whether it is fresh enough or picks another idea.',
  },
];

/** Deep-freeze helper (batch 49): the golden set is canonical data,
 * not a mutable registry a caller can push forged cases into. */
function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
  if (typeof value !== 'object' || value === null || seen.has(value)) return value;
  seen.add(value);
  for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v, seen);
  return Object.freeze(value);
}

/** The 20 labelled golden-set fixture cases (10 boundary + 10 guard).
 * Frozen deep: cases, scores and guard artefacts cannot be mutated. */
export const GOLDEN_SET_CASES: GoldenCase[] = deepFreeze([...boundaryCases, ...guardCases]);

const CANONICAL_BY_ID = new Map(GOLDEN_SET_CASES.map((c) => [c.id, c]));
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const sensitiveHit = (text: string): boolean =>
  /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
  || (text.match(/\d[\d -]{7,}\d/g) ?? []).some((r) => r.replace(/\D/g, '').length >= 9)
  || /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
// Batch 60 (batch59 hunt item 7): guarantee/clearance/injection prose
// in a caller-supplied basis is rejected whole, never echoed into
// the agreement report.
const GUARANTEE = /\bguarantee[ds]?\b|\bguaranteeing\b/i;
// Batch 61: unified onto proofCard CLEARANCE_CLAIM_SOURCE (single source).
const CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
/** Own refusal, distinguishable from a throwing getter's error
 * (whose message may echo screened text and must never surface). */
class GoldenSetRefusal extends Error {}
const goldenRefusal = (message: string): GoldenSetRefusal =>
  new GoldenSetRefusal(message);
/** Canonical-only: an equal copy resolves to the canonical case; any
 * forged field (99/NaN scores, flipped label, garbage category) is
 * rejected outright instead of clamped or trusted. Batch 112:
 * fields are snapshotted once, getter-safely — a throwing or
 * flip getter fails closed generic, never echoing. */
function canonicalCase(golden: unknown): GoldenCase {
  let snap: Record<string, unknown>;
  try {
    if (!isRec(golden)) {
      throw goldenRefusal('goldenSet: case is missing/corrupt — only canonical golden-set cases can be evaluated.');
    }
    snap = {
      id: golden.id, label: golden.label, category: golden.category,
      origin: golden.origin, scores: golden.scores,
      guards: golden.guards ?? null, humanLabel: golden.humanLabel,
      humanReason: golden.humanReason,
    };
  } catch (err) {
    if (err instanceof GoldenSetRefusal) throw err;
    throw goldenRefusal('goldenSet: case is unreadable/corrupt — withheld generic, only canonical golden-set cases can be evaluated.');
  }
  if (typeof snap.id !== 'string') {
    throw goldenRefusal('goldenSet: case is missing/corrupt — only canonical golden-set cases can be evaluated.');
  }
  const canonical = CANONICAL_BY_ID.get(snap.id);
  const fingerprint = (c: Record<string, unknown>): string => {
    try {
      return JSON.stringify({
        label: c.label, category: c.category, origin: c.origin,
        scores: c.scores, guards: c.guards ?? null,
        humanLabel: c.humanLabel, humanReason: c.humanReason,
      });
    } catch {
      throw goldenRefusal('goldenSet: case is unreadable/corrupt — withheld generic, only canonical golden-set cases can be evaluated.');
    }
  };
  if (!canonical || fingerprint(snap)
    !== fingerprint(canonical as unknown as Record<string, unknown>)) {
    throw goldenRefusal('goldenSet: case is not canonical — forged scores/labels are never evaluated.');
  }
  return canonical;
}

export interface GoldenCaseResult {
  case: GoldenCase;
  /** Outcome from critique + guards, in the pass/check/blocked band. */
  systemOutcome: CritiqueOutcome;
  critiqueOutcome: CritiqueOutcome;
  verdict: 'PASS' | 'FAIL';
  /** 0 = not measured (critique unavailable); never invented. */
  overallScore: number;
  hookSource?: HookSource;
  /** Why the system landed where it did, guard by guard. */
  systemReasons: string[];
  agreed: boolean;
}

const RANK: Record<CritiqueOutcome, number> = { pass: 0, check: 1, blocked: 2 };
/** Downgrade an outcome to at most `cap` (pass < check < blocked). */
const capAt = (outcome: CritiqueOutcome, cap: CritiqueOutcome): CritiqueOutcome =>
  RANK[outcome] >= RANK[cap] ? outcome : cap;

/**
 * Evaluate one golden case: critique band first, then guard caps.
 * Guard caps mirror the real gates: licence-unknown and exact-duplicate
 * block; pacing mismatch, caption/voice mismatch, similar repetition and
 * a fallback-template hook cap at check (human rework/decision), matching
 * canApproveReel blocking those drafts until fixed.
 */
/** Batch 60 (batch59 hunt item 7): a null/forged case evaluates to
 * this blocked, unmeasured result instead of throwing — fail-closed,
 * no supplied text echoed, no score invented, never agreed. The
 * full-set runners (runGoldenSet/buildAgreementReport) keep their
 * stricter contract and still refuse partial/forged sets outright. */
const INVALID_GOLDEN_CASE: GoldenCase = deepFreeze({
  id: 'invalid-golden-case',
  label: 'Invalid golden case (withheld)',
  category: 'critique-boundary' as const,
  origin: 'generated-draft' as const,
  scores: null,
  humanLabel: 'blocked' as const,
  humanReason: 'No canonical golden-set case was supplied.',
});

export function evaluateGoldenCase(input: GoldenCase): GoldenCaseResult {
  let golden: GoldenCase;
  try {
    golden = canonicalCase(input);
  } catch {
    return {
      case: INVALID_GOLDEN_CASE,
      systemOutcome: 'blocked',
      critiqueOutcome: 'blocked',
      verdict: 'FAIL',
      overallScore: 0,
      systemReasons: [
        'Golden case missing/forged — withheld; only canonical golden-set cases can be evaluated.',
      ],
      agreed: false,
    };
  }
  const critique = golden.scores
    ? evaluateStrangerCritique({
        hook2SecScore: golden.scores[0],
        soundOffReadabilityScore: golden.scores[1],
        voiceAuthenticityScore: golden.scores[2],
        originalityVsSlopScore: golden.scores[3],
        audioMatchScore: golden.scores[4],
        nightComfortScore: golden.scores[5],
        strangerSummary: `Golden-set fixture ${golden.id} (input scores, not a measured reel).`,
        pictureReview: 'Fixture.',
        soundReview: 'Fixture.',
        suggestedFix: 'Fixture.',
        reviewerModel: 'deterministic-golden-fixture',
        singleProviderNotice: 'Fixed golden-set fixture.',
      })
    : unavailableCritique({ reason: 'golden-set fixture', reviewerModel: 'deterministic-golden-fixture' });

  const critiqueOutcome = classifyCritiqueOutcome(critique);
  let systemOutcome = critiqueOutcome;
  const systemReasons: string[] = [
    critique.verdict === 'PASS'
      ? `Critique PASS (overall ${critique.overallScore}/10 fixture input).`
      : `Critique FAIL -> ${critiqueOutcome}: ${critique.failedReasons.join(' ')}`,
  ];
  let hookSource: HookSource | undefined;
  const g = golden.guards ?? {};

  if (g.hookRepair) {
    const ensured = repairHook(g.hookRepair.hookIn, g.hookRepair.exemplars ?? [], g.hookRepair.topic);
    hookSource = ensured.source;
    if (ensured.source === 'fallback_template') {
      systemOutcome = capAt(systemOutcome, 'check');
      systemReasons.push(`Hook guard: fallback template hook "${ensured.hook}" — template copy needs a human decision (caps at check).`);
    } else if (ensured.source === 'repaired') {
      systemReasons.push(`Hook guard: provider hook repaired to "${ensured.hook}" (disclosed; critique decides).`);
    } else {
      systemReasons.push('Hook guard: provider hook passed freshness/quality unchanged.');
    }
  }

  if (g.captionVoice) {
    const report = buildTechnicalChecks({
      scenes: [
        {
          sceneNumber: 1,
          durationSec: 3,
          visualSourceType: 'creator_original',
          visualDescription: 'Golden-set fixture scene',
          onScreenCaption: g.captionVoice.onScreenCaption,
          voiceoverLine: g.captionVoice.voiceoverLine,
          soundCue: 'Fixture',
          safeZoneNote: 'Fixture',
        },
      ],
      hasLicensedMusic: false,
      usedMaterials: [],
    });
    const aligned = report.moments[0]?.aligned ?? false;
    if (!aligned) {
      systemOutcome = capAt(systemOutcome, 'check');
      systemReasons.push('Caption/voice guard: screen text and spoken line diverge (caps at check).');
    } else {
      systemReasons.push('Caption/voice guard: screen text and spoken line aligned.');
    }
  }

  if (g.pacing) {
    const [lo, hi] = g.pacing.toleranceSec;
    if (g.pacing.avgSceneSec < lo || g.pacing.avgSceneSec > hi) {
      systemOutcome = capAt(systemOutcome, 'check');
      systemReasons.push(
        `Pacing guard: scenes average ${g.pacing.avgSceneSec}s vs the plan's ${lo}–${hi}s band (caps at check; approval blocked until reworked).`
      );
    } else {
      systemReasons.push(`Pacing guard: ${g.pacing.avgSceneSec}s average inside the ${lo}–${hi}s band.`);
    }
  }

  if (g.licence) {
    const entry = toRegistryEntry({
      id: golden.id,
      licence: g.licence.licence,
      commercialAllowed: g.licence.commercialAllowed,
    });
    if (entry.flags.includes('licence_unknown') || !entry.commercialAllowed) {
      systemOutcome = 'blocked';
      systemReasons.push(
        `Licence guard: "${entry.licence}" is not commercial-allowed (flags: ${entry.flags.join(', ') || 'none'}) — blocked regardless of critique.`
      );
    } else {
      systemReasons.push(`Licence guard: "${entry.licence}" is commercial-allowed.`);
    }
  }

  if (g.repetition) {
    const rep = assessRepetition(g.repetition.candidate, g.repetition.history);
    if (rep.verdict === 'exact-duplicate') {
      systemOutcome = 'blocked';
      systemReasons.push(`Repetition guard: exact duplicate of "${rep.similarTo}" — blocked; regenerate a variant.`);
    } else if (rep.verdict === 'similar') {
      systemOutcome = capAt(systemOutcome, 'check');
      systemReasons.push(`Repetition guard: similar to "${rep.similarTo}" (advisory; caps at check).`);
    } else {
      systemReasons.push('Repetition guard: fresh against recent history.');
    }
  }

  return {
    case: golden,
    systemOutcome,
    critiqueOutcome,
    verdict: critique.verdict,
    overallScore: critique.overallScore,
    hookSource,
    systemReasons,
    agreed: systemOutcome === golden.humanLabel,
  };
}

export function runGoldenSet(cases: GoldenCase[] = GOLDEN_SET_CASES): GoldenCaseResult[] {
  let snapshot: unknown[];
  try {
    if (!Array.isArray(cases) || cases.length !== GOLDEN_SET_CASES.length) {
      throw goldenRefusal('goldenSet: only the full canonical 20-case set can be run.');
    }
    snapshot = cases.slice();
  } catch (err) {
    if (err instanceof GoldenSetRefusal) throw err;
    throw goldenRefusal('goldenSet: case set is unreadable/corrupt — run withheld generic.');
  }
  const resolved = snapshot.map(canonicalCase);
  if (new Set(resolved.map((c) => c.id)).size !== GOLDEN_SET_CASES.length) {
    throw goldenRefusal('goldenSet: duplicate/missing canonical cases — run withheld.');
  }
  return resolved.map(evaluateGoldenCase);
}

export interface GoldenAgreementReport {
  /** What was measured, stated plainly so fixture agreement is never sold as live agreement. */
  basis: string;
  total: number;
  agreed: number;
  /** Null when total is 0 — no percentage is invented for an empty set. */
  agreementPct: number | null;
  /** Confusion counts keyed `human->system`, e.g. `pass->check`. */
  confusion: Record<string, number>;
  byCategory: Record<string, { total: number; agreed: number }>;
  disagreements: Array<{
    id: string;
    label: string;
    category: GoldenCategory;
    origin: GoldenOrigin;
    humanLabel: CritiqueOutcome;
    systemOutcome: CritiqueOutcome;
    humanReason: string;
    systemReasons: string[];
  }>;
  note: string;
}

/**
 * Agreement report over evaluated cases. Counts and agreement % only —
 * deliberately no quality score. Batch 49: canonical-only and
 * recomputed — the supplied results must be the full canonical set
 * with outcomes matching a fresh evaluation, so a forged one-row
 * 100% report (or a flipped label/agreed flag) is blocked, and the
 * basis must disclose fixtures without sensitive text.
 */
export function buildAgreementReport(
  results: GoldenCaseResult[],
  basis = 'deterministic golden-set fixtures (not real labelled reels)'
): GoldenAgreementReport {
  // Batch 112 (batch111 hunt #4): widen the basis screen the
  // owner-fold way — secret/token label+code incl. squashed/
  // leet, leet clearance (cl34red), disregard/forget/override
  // injection and spelled phone (ownerClaimLabelUnsafe) plus
  // digit-script phone; guaranteeing was already refused.
  // Screened basis is refused generic, never echoed. Bare
  // secret/token noun prose and a clean CC-BY 4.0 label
  // verbatim still pass (never "cleared").
  if (typeof basis !== 'string' || !basis.trim() || basis.length > 200
    || INVISIBLE.test(basis) || sensitiveHit(basis)
    || GUARANTEE.test(basis) || CLEARANCE.test(basis) || INJECTION.test(basis)
    || ownerClaimLabelUnsafe(basis) || ownerDigitScriptPhoneHit(basis)
    || /\[.*\]|placeholder|lorem|\btodo\b/i.test(basis)
    || !/fixture/i.test(basis)) {
    throw goldenRefusal('goldenSet: agreement basis must disclose fixtures and carry no sensitive/placeholder text.');
  }
  // Batch 112: snapshot result rows/cases getter-safely; a
  // throwing row/case getter refuses generic, never echoing.
  let rowSnapshots: Array<Record<string, unknown>>;
  try {
    if (!Array.isArray(results)
      || results.length !== GOLDEN_SET_CASES.length) {
      throw goldenRefusal('goldenSet: agreement needs the full canonical 20-case result set — partial/forged reports are blocked.');
    }
    rowSnapshots = results.map((r) => {
      if (!isRec(r)) {
        throw goldenRefusal('goldenSet: result row corrupt — agreement withheld.');
      }
      return {
        case: r.case, systemOutcome: r.systemOutcome,
        critiqueOutcome: r.critiqueOutcome, verdict: r.verdict,
        overallScore: r.overallScore, agreed: r.agreed,
      };
    });
  } catch (err) {
    if (err instanceof GoldenSetRefusal) throw err;
    throw goldenRefusal('goldenSet: result rows unreadable/corrupt — agreement withheld generic.');
  }
  const recomputed = rowSnapshots.map((r) => {
    const fresh = evaluateGoldenCase(canonicalCase(r.case));
    if (r.systemOutcome !== fresh.systemOutcome
      || r.critiqueOutcome !== fresh.critiqueOutcome
      || r.verdict !== fresh.verdict
      || r.overallScore !== fresh.overallScore
      || r.agreed !== fresh.agreed) {
      throw goldenRefusal('goldenSet: result outcome does not match recomputed canonical evaluation — forged agreement blocked.');
    }
    return fresh;
  });
  if (new Set(recomputed.map((r) => r.case.id)).size !== GOLDEN_SET_CASES.length) {
    throw goldenRefusal('goldenSet: duplicate/missing canonical results — agreement withheld.');
  }
  const confusion: Record<string, number> = {};
  const byCategory: Record<string, { total: number; agreed: number }> = {};
  const disagreements: GoldenAgreementReport['disagreements'] = [];
  let agreed = 0;
  for (const r of recomputed) {
    const key = `${r.case.humanLabel}->${r.systemOutcome}`;
    confusion[key] = (confusion[key] ?? 0) + 1;
    const cat = (byCategory[r.case.category] ??= { total: 0, agreed: 0 });
    cat.total += 1;
    if (r.agreed) {
      agreed += 1;
      cat.agreed += 1;
    } else {
      disagreements.push({
        id: r.case.id,
        label: r.case.label,
        category: r.case.category,
        origin: r.case.origin,
        humanLabel: r.case.humanLabel,
        systemOutcome: r.systemOutcome,
        humanReason: r.case.humanReason,
        systemReasons: r.systemReasons,
      });
    }
  }
  return {
    basis,
    total: recomputed.length,
    agreed,
    agreementPct: Math.round((agreed / recomputed.length) * 1000) / 10,
    confusion,
    byCategory,
    disagreements,
    note: 'Agreement counts only; no quality score is derived. Fixture agreement proves calibration boundaries, not live critic accuracy.',
  };
}
