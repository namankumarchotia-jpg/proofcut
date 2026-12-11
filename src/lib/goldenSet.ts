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
  scores: f.scores,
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

/** The 20 labelled golden-set fixture cases (10 boundary + 10 guard). */
export const GOLDEN_SET_CASES: GoldenCase[] = [...boundaryCases, ...guardCases];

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
export function evaluateGoldenCase(golden: GoldenCase): GoldenCaseResult {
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
  return cases.map(evaluateGoldenCase);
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
 * deliberately no quality score. Feed it real labelled drafts (once live
 * runs exist) by evaluating them into GoldenCaseResult shape; until then
 * the basis line says fixtures.
 */
export function buildAgreementReport(
  results: GoldenCaseResult[],
  basis = 'deterministic golden-set fixtures (not real labelled reels)'
): GoldenAgreementReport {
  const confusion: Record<string, number> = {};
  const byCategory: Record<string, { total: number; agreed: number }> = {};
  const disagreements: GoldenAgreementReport['disagreements'] = [];
  let agreed = 0;
  for (const r of results) {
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
    total: results.length,
    agreed,
    agreementPct: results.length === 0 ? null : Math.round((agreed / results.length) * 1000) / 10,
    confusion,
    byCategory,
    disagreements,
    note: 'Agreement counts only; no quality score is derived. Fixture agreement proves calibration boundaries, not live critic accuracy.',
  };
}
