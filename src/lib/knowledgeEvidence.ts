/**
 * Knowledge Book evidence strength (review-fix round).
 *
 * Every distilled rule ProofCut holds today rests on n<=9 measured
 * videos (per-niche entries are n=3, one creator; pooled entries top
 * out at n=9). At that sample size a rule is a starting-point
 * SUGGESTION, never a hard constraint: generation may depart from it,
 * checks must not fail a draft for departing from it, and wherever it
 * is shown it carries its n. Only n>=10 may even be considered for
 * constraint treatment — and that promotion is a product decision,
 * not something this module grants silently (`hardConstraint` stays
 * false; `constraintEligible` only says the sample could support the
 * conversation).
 */

export const SOFT_SUGGESTION_MAX_N = 9;

export interface KnowledgeEvidence {
  /** Measured videos behind the rule; null when no n is recorded. */
  n: number | null;
  strength: 'suggestion' | 'constraint-eligible' | 'unmeasured';
  /** Always false today: no rule is enforced as a hard constraint. */
  hardConstraint: false;
  constraintEligible: boolean;
  /** Short label for UI, e.g. "Suggestion · n=3 (soft, not a rule)". */
  label: string;
  /** Directive for prompts/checks consuming the rule. */
  directive: string;
}

export function classifyKnowledgeEvidence(n: number | null | undefined): KnowledgeEvidence {
  if (n == null || !Number.isFinite(n) || n <= 0) {
    return {
      n: null,
      strength: 'unmeasured',
      hardConstraint: false,
      constraintEligible: false,
      label: 'Unmeasured — no sample size recorded (soft suggestion only)',
      directive:
        'Treat as an unmeasured suggestion: it may inform a starting point but must never be enforced as a constraint or cited as measured evidence.',
    };
  }
  const count = Math.floor(n);
  if (count <= SOFT_SUGGESTION_MAX_N) {
    return {
      n: count,
      strength: 'suggestion',
      hardConstraint: false,
      constraintEligible: false,
      label: `Suggestion · n=${count} (soft, not a hard rule)`,
      directive: `Soft suggestion from n=${count} measured videos: use as a starting point, depart from it when the content calls for it, and never fail a check or block a draft for departing from it. Always cite it as n=${count}.`,
    };
  }
  return {
    n: count,
    strength: 'constraint-eligible',
    hardConstraint: false,
    constraintEligible: true,
    label: `Measured · n=${count} (still a suggestion until promoted)`,
    directive: `Measured across n=${count} videos. It remains a suggestion in ProofCut until explicitly promoted; cite it as n=${count} and do not enforce it as a hard constraint.`,
  };
}

/**
 * Sample size recorded on a Knowledge Book entry. Entries carry n in
 * the name ("… pacing (n=3, one creator)"), keywords ("n=3") and
 * provenance text; the name wins, then an exact "n=<k>" keyword, then
 * provenance. Returns null when nothing records an n — never guessed.
 */
export function parseKnowledgeSampleSize(entry: {
  name?: string;
  keywords?: string[];
  whereItComesFrom?: string;
}): number | null {
  const fromName = entry.name?.match(/\(n=(\d+)\b/);
  if (fromName) return Number(fromName[1]);
  for (const kw of entry.keywords ?? []) {
    const exact = /^n=(\d+)$/.exec(kw.trim());
    if (exact) return Number(exact[1]);
  }
  const fromProvenance = entry.whereItComesFrom?.match(/\bn=(\d+)\b/);
  return fromProvenance ? Number(fromProvenance[1]) : null;
}

export function evidenceForEntry(entry: {
  name?: string;
  keywords?: string[];
  whereItComesFrom?: string;
}): KnowledgeEvidence {
  return classifyKnowledgeEvidence(parseKnowledgeSampleSize(entry));
}
