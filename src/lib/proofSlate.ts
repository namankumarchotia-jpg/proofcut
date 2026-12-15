/**
 * The Proof Slate — ProofCut's v6 signature identity, invented from
 * scratch (11 Dec 2026 research, 51.5/55): a film slate re-imagined
 * as a proof sheet. Evidence-indigo slate shell, slate ink, deep coral reserved for
 * the cut / a human decision, indigo demoted to evidence only,
 * amber for hypothesis/caution, green only for a passed gate.
 * Colour is never the only carrier — every state also has a stamp
 * word. Tokens here mirror src/index.css; tests pin both.
 *
 * Batch 50A owner fix (batch49 hunt #4): tokens runtime-frozen;
 * contrastRatio accepts exact #RRGGBB only and throws RangeError on
 * garbage (never NaN, never silently computes 8-digit/padded hex);
 * pacingTickCount returns NaN for corrupt pacing/target instead of
 * inventing a neutral 5; proofSealLabel throws on unknown variants,
 * requires explicit humanApprovalAttested for 'approved', and drops
 * sensitive/newline detail instead of echoing it; slateStripText
 * validates fields and throws RangeError on corrupt/sensitive input.
 * Batch 61 (batch60 hunt #5): guarantee/clearance detail and strip
 * fields are rejected/withheld too ('Approved · guaranteed all
 * rights cleared' printed before); absurd pacing (1e-9s, 1e9s,
 * huge target) reads NaN unmeasured instead of clamping to a
 * legible tick count.
 * Batch 98 (batch97 hunt #1, worst first): seal variant is
 * own-key checked ('toString'/'constructor'/'__proto__' returned
 * the inherited Object.prototype function as the label before);
 * cleanField runs the shared owner fold (secret/token labels,
 * spelled phone, guaranteeing, leet/homoglyph clearance,
 * disregard/forget/override injection) plus control characters,
 * so an attested Approved seal / slate strip withholds that
 * detail instead of printing it verbatim; opts and strip pairs
 * are snapshotted getter-safely, throwing getters raise the
 * generic RangeError, never echoing.
 */
import { hasUnsafeClaimText } from './proofCard';
import { ownerTextFoldUnsafe } from './ownerTextFold';
// Object.freeze: `as const` is type-only; identity colours must not
// be rewritable at runtime by any importer.
export const PROOF_SLATE_TOKENS = Object.freeze({
  paper: '#E7EAF6',
  surface: '#FFFFFF',
  ink: '#171A2E',
  muted: '#454B66',
  coralDeep: '#B92C14',
  coralHover: '#8F210E',
  coralBright: '#FF5A3C',
  coralSoft: '#FDECE6',
  evidenceIndigo: '#3D2BC2',
  evidenceSoft: '#E9E6FB',
  approved: '#0E6647',
  cautionText: '#7A4D00',
  cautionFill: '#FFC24B',
  cautionSoft: '#FFF3D6',
  error: '#991B1B',
  previewInk: '#14100D',
  borderStrong: '#6E7699',
  borderHairline: '#C6CCE4',
} as const);

const HEX6 = /^#[0-9a-fA-F]{6}$/;
const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const SENSITIVE = /[\w.+-]+@[\w-]+\.[\w.]+|\d[\d -]{7,}\d|\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i;
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const cleanField = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max
  && !INVISIBLE.test(v) && !CONTROL.test(v)
  && !SENSITIVE.test(v) && !PLACEHOLDER.test(v) && !INJECTION.test(v)
  // Batch 61: guarantee/clearance claims never print on a seal/strip.
  && !hasUnsafeClaimText(v)
  // Batch 98: owner fold — secret:/token= labels, spelled phone,
  // guaranteeing, leet clearance, disregard/forget injection.
  && !ownerTextFoldUnsafe(v);
/** Batch 98: read one field getter-safely; throw -> sentinel. */
const THREW = Symbol('threw');
const safeField = (obj: unknown, key: string): unknown => {
  try {
    return obj && typeof obj === 'object'
      ? (obj as Record<string, unknown>)[key] : THREW;
  } catch {
    return THREW;
  }
};

/**
 * WCAG 2.x relative-luminance contrast ratio for two exact #RRGGBB
 * colours. Anything else ('red', '#FFF', 8-digit, space-padded,
 * null) throws RangeError — accessibility unmeasured is never a
 * NaN that silently compares false, nor a computed guess.
 */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    if (typeof hex !== 'string' || !HEX6.test(hex)) {
      throw new RangeError('contrastRatio requires exact #RRGGBB colours');
    }
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Cut-ruler tick count for a pacing value: one tick per planned cut
 * in a 30s reel, clamped so the ruler stays legible. Corrupt pacing
 * or target returns NaN (unmeasured) — never an invented neutral 5.
 * Callers rendering ticks must handle NaN (PacingTicks does).
 */
export function pacingTickCount(secondsPerShot: number, targetSeconds = 30): number {
  // Batch 61: absurd pacing/target is unmeasured (NaN), never
  // clamped into a legible count (1e-9s read 24 ticks, 1e9s read 3).
  if (!Number.isFinite(secondsPerShot) || secondsPerShot < 0.1
    || secondsPerShot > 60
    || !Number.isFinite(targetSeconds) || targetSeconds < 1
    || targetSeconds > 600) return Number.NaN;
  return Math.min(24, Math.max(3, Math.round(targetSeconds / secondsPerShot)));
}

export type ProofSealVariant = 'decision' | 'approved' | 'blocked' | 'evidence' | 'hypothesis';

const SEAL_BASE: Record<ProofSealVariant, string> = {
  decision: 'Needs your decision',
  approved: 'Approved',
  blocked: 'Blocked',
  evidence: 'Evidence',
  hypothesis: 'Hypothesis — not measured',
};

/**
 * Stamp wording: state first, plain, never a score or a trend claim.
 * 'approved' requires opts.humanApprovalAttested === true — the
 * caller must be attesting a real human approval, so no caller can
 * forge an Approved seal by passing a variant string alone.
 * Unknown variants throw RangeError. Detail is appended only when
 * clean (<=80 chars, no sensitive/newline/invisible/placeholder/
 * injection); a corrupt detail is withheld, never echoed.
 */
export function proofSealLabel(
  variant: ProofSealVariant,
  detail?: string,
  opts?: { humanApprovalAttested?: boolean },
): string {
  // Batch 98: own-key check before lookup — a prototype key
  // ('toString', 'constructor', '__proto__') or a non-string
  // variant with a throwing toString must throw the generic
  // RangeError, never return/coerce an inherited member.
  if (typeof variant !== 'string' || !Object.hasOwn(SEAL_BASE, variant)) {
    throw new RangeError('proofSealLabel requires a known seal variant');
  }
  const base = SEAL_BASE[variant];
  if (variant === 'approved'
    && safeField(opts, 'humanApprovalAttested') !== true) {
    throw new RangeError('approved seal requires humanApprovalAttested true');
  }
  return detail !== undefined && cleanField(detail, 80)
    ? `${base} · ${detail.trim()}`
    : base;
}

/**
 * Slate-strip line: CLIENT / HOOK / TAKE / n= / STATE, mono fields.
 * Fields are validated (1-8 pairs, unique labels, clean label/value);
 * corrupt, sensitive or newline-bearing fields throw RangeError
 * instead of echoing into the strip.
 */
export function slateStripText(fields: readonly (readonly [string, string])[]): string {
  // Batch 98: snapshot pairs getter-safely first — a throwing
  // fields/pair/index getter raises the generic RangeError,
  // never the getter's own echoing error.
  let pairs: unknown[] | null = null;
  try {
    if (Array.isArray(fields) && fields.length >= 1 && fields.length <= 8) {
      pairs = [];
      for (let i = 0; i < fields.length; i += 1) {
        const pair: unknown = fields[i];
        if (!Array.isArray(pair) || pair.length !== 2) { pairs = null; break; }
        pairs.push([pair[0], pair[1]]);
      }
    }
  } catch {
    pairs = null;
  }
  if (!pairs
    || pairs.some((f) => {
      const [label, value] = f as [unknown, unknown];
      return !cleanField(label, 20) || !cleanField(value, 80);
    })
    || new Set(pairs.map((f) => (f as [string, string])[0])).size !== pairs.length) {
    throw new RangeError('slateStripText requires 1-8 clean, uniquely-labelled fields');
  }
  return (pairs as [string, string][])
    .map(([label, value]) => `${label.trim()} ${value.trim()}`).join(' / ');
}
