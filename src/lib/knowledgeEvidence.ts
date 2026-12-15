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
 *
 * n integrity (batch 31, defect 2): n must be a positive integer
 * within a disclosed plausibility bound — 0.5 no longer floors to a
 * "Suggestion · n=0" and 1e9 is not constraint-eligible. Sample sizes
 * recorded in name/keywords/provenance must AGREE; a conflict is a
 * corrupt record and reads unmeasured (never name-wins, never the
 * largest). Provenance "n=" counts only with measurement context —
 * "formula where n=42 is the scene count" is not 42 measured videos.
 *
 * Batch 55 (batch54 hunt #7): agreeing text fields are not verified
 * provenance. n>9 is constraint-eligible ONLY when the caller
 * attests provenance was verified outside the entry text
 * (`provenanceVerified: true`) AND, for entries, a clean provenance
 * field with measurement context agrees with n. A forged entry whose
 * name/keyword/provenance all say n=99999 reads unmeasured, and
 * sensitive provenance text blocks outright. `hardConstraint` stays
 * false in every branch — eligibility is a conversation, not a rule.
 */

import { ownerClaimLabelUnsafe, ownerDigitPhoneHit } from './ownerTextFold';

export const SOFT_SUGGESTION_MAX_N = 9;
/** Disclosed planning bound: no Knowledge Book rule rests on more
 * measured videos than this; above it the count is corrupt. */
export const KNOWLEDGE_N_PLAUSIBLE_MAX = 100_000;

export function isPlausibleKnowledgeN(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n <= KNOWLEDGE_N_PLAUSIBLE_MAX;
}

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


// Sensitive/invisible/guarantee/clearance screening for entry text.
// Messages never echo the offending text; licence is never cleared.
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
// Batch 72 (batch71 hunt #6): fold EVERY decimal digit script
// (Devanagari, Bengali, Tamil, Thai, Myanmar, Khmer, astral
// scripts, mathematical digits via NFKC, ...) before any n=
// audit, so a provenance conflict cannot hide in another script.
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
    const cp = ch.codePointAt(0) ?? 48;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
export const KNOWLEDGE_MAX_NAME_CHARS = 500;
export const KNOWLEDGE_MAX_PROVENANCE_CHARS = 2000;
export const KNOWLEDGE_MAX_KEYWORDS = 100;
export const KNOWLEDGE_MAX_KEYWORD_CHARS = 120;
export function knowledgeTextUnsafe(text: unknown, max = 2000): boolean {
  if (typeof text !== 'string') return true;
  if (text.length > max || INVISIBLE_RE.test(text)) return true;
  // Batch 108 owner fix (batch107 hunt #4): belt the shared
  // owner fold — secret/token labels incl. squashed/leet forms
  // (secret_hunter2, s3cret, tokenabc123, label+code with no
  // colon), guaranteeing inflections, leet clearance (cl34red),
  // disregard/forget/override injection, spelled phone — plus
  // digit-script phone. Such name/keyword/provenance text
  // blocks the audit and reads unmeasured, never minting an
  // agreed suggestion n from a screened entry. Benign bare
  // secret/token noun prose ("secret ingredient", "queue
  // token counter", "cleared the desk") still passes.
  if (ownerClaimLabelUnsafe(text) || ownerDigitPhoneHit(text)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return true;
  // Digit runs are screened after removing the recorded "n=<k>" token
  // itself, so a large claimed sample is judged by the provenance
  // gate below, not mistaken for a phone number.
  const stripped = foldDigits(text).replace(/\bn=\d+\b/g, 'n=');
  if ((stripped.match(/\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  return /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text)
    || /\bguarantee[ds]?\b/i.test(text)
    || /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(text)
    || /\b(licence cleared|license cleared|commercial use allowed|own all rights|all rights owned|rights cleared|cleared for commercial)\b/i.test(text);
}
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export interface KnowledgeProvenanceOptions {
  /** Caller attestation that provenance was verified OUTSIDE the
   * entry text (dataset/ledger check). Agreeing name/keyword/
   * provenance fields alone never set this. */
  provenanceVerified?: boolean;
}
const provenanceVerified = (opts?: KnowledgeProvenanceOptions): boolean => {
  try { return isRec(opts) && opts.provenanceVerified === true; }
  catch { return false; }
};

export function classifyKnowledgeEvidence(
  n: number | null | undefined,
  opts?: KnowledgeProvenanceOptions,
): KnowledgeEvidence {
  if (!isPlausibleKnowledgeN(n)) {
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
  const count = n;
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
  if (!provenanceVerified(opts)) {
    return {
      n: count,
      strength: 'suggestion',
      hardConstraint: false,
      constraintEligible: false,
      label: `Suggestion · n=${count} recorded, provenance unverified (not constraint-eligible)`,
      directive: `A sample of n=${count} is recorded but its provenance is unverified: treat it as a soft suggestion only, never constraint-eligible and never a hard constraint, until provenance is verified outside the entry text. Cite it as recorded n=${count}, unverified.`,
    };
  }
  return {
    n: count,
    strength: 'constraint-eligible',
    hardConstraint: false,
    constraintEligible: true,
    label: `Measured · n=${count} (provenance verified; still a suggestion until promoted)`,
    directive: `Measured across n=${count} videos with verified provenance. It remains a suggestion in ProofCut until explicitly promoted; cite it as n=${count} and do not enforce it as a hard constraint.`,
  };
}

export interface KnowledgeEntryLike {
  name?: string;
  keywords?: string[];
  whereItComesFrom?: string;
}

export interface KnowledgeSampleSizeAudit {
  /** Agreed, plausible n; null when unrecorded, conflicting or implausible. */
  n: number | null;
  sources: { name: number | null; keyword: number | null; provenance: number | null };
  blocks: string[];
  warnings: string[];
}

const MEASUREMENT_CONTEXT = /\b(video|videos|reel|reels|clip|clips|measured|sample|creator|creators)\b/i;

/**
 * Audit every sample size recorded on an entry. Name, exact "n=<k>"
 * keywords and provenance (measurement context required) must agree;
 * any conflict or implausible count blocks and reads unmeasured.
 */
export function auditKnowledgeSampleSize(
  entry: KnowledgeEntryLike,
  opts?: KnowledgeProvenanceOptions,
): KnowledgeSampleSizeAudit {
  try {
    return auditKnowledgeSampleSizeInner(entry, opts);
  } catch {
    return {
      n: null,
      sources: { name: null, keyword: null, provenance: null },
      blocks: ['knowledge entry corrupt (throwing getter/proxy) — evidence unmeasured'],
      warnings: [],
    };
  }
}

function auditKnowledgeSampleSizeInner(
  entry: KnowledgeEntryLike,
  opts?: KnowledgeProvenanceOptions,
): KnowledgeSampleSizeAudit {
  const blocks: string[] = [];
  const warnings: string[] = [];
  if (!isRec(entry)) {
    return {
      n: null,
      sources: { name: null, keyword: null, provenance: null },
      blocks: ['knowledge entry missing or not an object — evidence unmeasured'],
      warnings,
    };
  }
  // Batch 72: bound BEFORE scanning — an over-bound entry blocks
  // without iterating 200k keywords or matchAll-ing oversized
  // text. Lengths are checked before any per-element work.
  if ((entry.name !== undefined
      && (typeof entry.name !== 'string' || entry.name.length > KNOWLEDGE_MAX_NAME_CHARS))
    || (entry.whereItComesFrom !== undefined
      && (typeof entry.whereItComesFrom !== 'string'
        || entry.whereItComesFrom.length > KNOWLEDGE_MAX_PROVENANCE_CHARS))
    || (entry.keywords !== undefined
      && (!Array.isArray(entry.keywords)
        || entry.keywords.length > KNOWLEDGE_MAX_KEYWORDS))) {
    return {
      n: null,
      sources: { name: null, keyword: null, provenance: null },
      blocks: ['knowledge entry exceeds bounded name/provenance/keyword limits — evidence unmeasured, entry not scanned'],
      warnings,
    };
  }
  if ((entry.name !== undefined && knowledgeTextUnsafe(entry.name, KNOWLEDGE_MAX_NAME_CHARS))
    || (entry.whereItComesFrom !== undefined
      && knowledgeTextUnsafe(entry.whereItComesFrom, KNOWLEDGE_MAX_PROVENANCE_CHARS))
    || (entry.keywords !== undefined
      && entry.keywords.some((k) => typeof k !== 'string'
        || k.length > KNOWLEDGE_MAX_KEYWORD_CHARS
        || knowledgeTextUnsafe(k, KNOWLEDGE_MAX_KEYWORD_CHARS)))) {
    blocks.push('knowledge entry text is corrupt or carries sensitive/guarantee text — evidence unmeasured, text not echoed');
  }
  const collect = (values: number[], where: string): number | null => {
    const distinct = [...new Set(values)];
    if (distinct.length > 1) blocks.push(`conflicting ${where} sample sizes ${distinct.join(' vs ')}`);
    return distinct[0] ?? null;
  };
  const name = collect(
    [...(typeof entry?.name === 'string'
      ? foldDigits(entry.name).matchAll(/\bn\s*=\s*(\d+)\b/g) : [])]
      .map((m) => Number(m[1])),
    'name',
  );
  let keyword: number | null = null;
  const keywordValues: number[] = [];
  for (const kw of Array.isArray(entry?.keywords) ? entry.keywords : []) {
    const m = typeof kw === 'string'
      ? /^n\s*=\s*(\d+)$/.exec(foldDigits(kw).trim()) : null;
    if (m) keywordValues.push(Number(m[1]));
  }
  keyword = collect(keywordValues, 'keyword');
  let provenance: number | null = null;
  const prov = typeof entry?.whereItComesFrom === 'string' ? entry.whereItComesFrom : '';
  const provValues = [...foldDigits(prov).matchAll(/\bn\s*=\s*(\d+)\b/g)]
    .map((m) => Number(m[1]));
  if (provValues.length) {
    if (MEASUREMENT_CONTEXT.test(prov)) provenance = collect(provValues, 'provenance');
    else warnings.push(`provenance "n=${provValues[0]}" has no measurement context (videos/measured/sample) — not counted as sample size`);
  }
  const present = [name, keyword, provenance].filter((v): v is number => v !== null);
  if (new Set(present).size > 1) {
    blocks.push(`conflicting sample sizes across name/keyword/provenance: ${present.join(' vs ')} — evidence unmeasured until reconciled`);
  }
  const n = present[0] ?? null;
  if (n !== null && !isPlausibleKnowledgeN(n)) {
    blocks.push(`sample size n=${n} implausible (bound 1..${KNOWLEDGE_N_PLAUSIBLE_MAX}) — not constraint-eligible on a corrupt count`);
  }
  if (n !== null && isPlausibleKnowledgeN(n) && n > SOFT_SUGGESTION_MAX_N) {
    if (!provenanceVerified(opts)) {
      blocks.push(
        `sample size n=${n} exceeds ${SOFT_SUGGESTION_MAX_N} with unverified provenance — agreeing name/keyword/provenance text is not verification; evidence unmeasured until provenance is verified outside the entry`,
      );
    } else if (provenance !== n) {
      blocks.push(
        `sample size n=${n} has no agreeing provenance field with measurement context — not constraint-eligible on name/keyword alone`,
      );
    }
  }
  return { n: blocks.length ? null : n, sources: { name, keyword, provenance }, blocks, warnings };
}

/**
 * Sample size recorded on a Knowledge Book entry, or null when
 * nothing records an agreed, plausible n — never guessed, never
 * promoted past a conflict.
 */
export function parseKnowledgeSampleSize(
  entry: KnowledgeEntryLike,
  opts?: KnowledgeProvenanceOptions,
): number | null {
  return auditKnowledgeSampleSize(entry, opts).n;
}

export function evidenceForEntry(
  entry: KnowledgeEntryLike,
  opts?: KnowledgeProvenanceOptions,
): KnowledgeEvidence {
  return classifyKnowledgeEvidence(parseKnowledgeSampleSize(entry, opts), opts);
}
