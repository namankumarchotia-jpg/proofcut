/**
 * Stock licence recording per pick, persisted in the run record
 * (batch 22B, 14 Dec 2026).
 *
 * Gap (batch-20 problem hunt): a ReelScene carried visualAssetId but
 * no licence snapshot, and candidateLog carried no licence either —
 * so a finished run record could not answer "what licence was this
 * scene's stock under?" without re-joining the (mutable) asset
 * registry. The dry panel therefore had to price every stock scene
 * as licence-unrecorded. Rapid-list card points already record
 * cardLicence; music already records licence; scene stock did not.
 *
 * This module builds the per-pick snapshot at generation time from
 * the exact assets the scenes bound to, for persistence on
 * ReelRun.stockLicencePicks. Honesty rules (licenceRules):
 * - licence text is copied verbatim from the asset; blank/missing
 *   asset = 'licence unknown', never upgraded, never commercial.
 * - third-party reference material (meme/YouTube/Instagram rung)
 *   is 'licence unknown' unless the asset itself carries a real
 *   licence label.
 * - commercialAllowed is derived by licenceRules from the label,
 *   not copied from a possibly-stale asset flag.
 * - old runs have no snapshot: audit reports 'unrecorded', it does
 *   not backfill from today's registry.
 * - Batch 29 source fix (batch28 defect 4): the audit recomputes
 *   every flag from the licence label (stored flags are never
 *   trusted), unknownShare is measured over needed scenes only
 *   (extra picks cannot dilute it; empty picks with needed scenes
 *   read share 1), duplicate picks resolve to the most restrictive
 *   record, sanitize drops duplicates and non-https provenance
 *   URLs (javascript: included), and sceneNeedsLicenceRecord
 *   recognises case/separator variants plus asset-carrying scenes
 *   whose source class is unrecognised.
 * - Batch 40 source fix (batch39 hunt): duplicate asset ids poison
 *   the pick to licence-unknown (a Map last-wins read let an
 *   NC-then-CC0 registry launder the scene to commercialAllowed),
 *   and a licence label over 200 chars is rejected as unknown
 *   everywhere (build/sanitize/audit) instead of being truncated
 *   at 200 chars, which could cut a restrictive tail
 *   ("...non-commercial, licence expired") off a permissive head.
 *   Duplicate-pick rank is label-authoritative: unknown, then
 *   not-commercial-allowed (expired/unrecognised/proprietary),
 *   NC, ND, resale, share-alike and attribution duties all outrank
 *   a bare CC0, whatever the stored flags claim.
 * - Batch 51 source fix (batch50 hunt 5): invisible-split/corrupt
 *   class labels fail closed into the audit (never read as owned),
 *   forged cleared/phone provenance notes are rejected, sceneNumber
 *   must be an exact integer (no true/'1' coercion), NaN scenes and
 *   phone-like asset ids are blocked without echoing the number,
 *   and build/audit tolerate null/corrupt input without throwing.
 */
import {
  LICENCE_UNKNOWN,
  commercialAllowedForLicence,
  isLicenceUnknown,
  licenceRestrictions,
} from './licenceRules';
import type { AssetProvenance, ReelScene } from '../types/studio';
import {
  ownerGuaranteeClaimHit, ownerInjectionVerbHit,
  ownerLeetClearanceHit, ownerSecretTokenLabelHit,
  ownerSpelledPhoneHit,
} from './ownerTextFold';

export interface StockLicencePickRecord {
  sceneNumber: number;
  /** Asset the scene bound to; null when the scene carries no asset id. */
  assetId: string | null;
  /** How the visual was sourced (scene fallbackRung / visualSourceType). */
  rung: string;
  visualSourceType: string;
  /** Verbatim licence label, or LICENCE_UNKNOWN. Never upgraded. */
  licence: string;
  licenceUnknown: boolean;
  commercialAllowed: boolean;
  nonCommercial: boolean;
  noDerivatives: boolean;
  source: string | null;
  creatorCredit: string | null;
  sourcePageUrl: string | null;
  /** Why this record reads the way it does (missing asset, etc.). */
  provenanceNote: string;
}

/** Normalise a source-class label: case/separator variants are one class. */
function normalizeClassLabel(value: unknown): string {
  return typeof value === 'string'
    ? value.trim().toLowerCase().replace(/[\s-]+/g, '_')
    : '';
}

/**
 * Invisible/control characters (zero-width, bidi, tag chars,
 * variation selectors, soft hyphen, interlinear annotation) can
 * split a class label so it matches neither the stock nor the
 * owned set ("licensed\u200bstock") and escapes the audit.
 */
const INVISIBLE_OR_CONTROL =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLASS_LABEL = /^[a-z0-9 _-]+$/i;
/**
 * Batch 108 owner fix (batch107 hunt #1, WORST): category reads
 * of the shared owner fold, belted onto every recorded field.
 * Secret/token labels carrying a code (squashed/leet forms such
 * as secret_hunter2, s3cret, tokenabc123, label+code with no
 * colon), disregard/forget/override injection, guaranteeing
 * inflections, leet clearance (cl34red) and spelled phones
 * reject to licence unknown / null provenance / generic note,
 * never recorded verbatim with licenceUnknown:false. Category
 * reads, not the lumped screen: a plain permissive licence
 * label ("CC-BY 4.0, commercial use allowed") and benign bare
 * secret/token noun prose ("secret ingredient", "queue token
 * counter") stay verbatim — licence is data, never cleared.
 */
const ownerFoldHit = (text: string): boolean =>
  ownerSecretTokenLabelHit(text) || ownerInjectionVerbHit(text)
  || ownerLeetClearanceHit(text) || ownerGuaranteeClaimHit(text)
  || ownerSpelledPhoneHit(text);

type ClassLabelState =
  | { kind: 'absent' }
  | { kind: 'corrupt' }
  | { kind: 'clean'; raw: string; normalized: string };

function classLabelState(value: unknown): ClassLabelState {
  if (value === undefined || value === null) return { kind: 'absent' };
  if (typeof value !== 'string') return { kind: 'corrupt' };
  const raw = value.trim();
  if (!raw) return { kind: 'absent' };
  if (raw.length > 60 || INVISIBLE_OR_CONTROL.test(raw) || !CLASS_LABEL.test(raw)
    // Batch 108: a screened class label (secret_hunter2 rung)
    // is corrupt, never carried verbatim as rung/source class.
    || ownerFoldHit(raw)) {
    return { kind: 'corrupt' };
  }
  return { kind: 'clean', raw, normalized: normalizeClassLabel(raw) };
}

const EMAIL_LIKE = /[\w.+-]+@[\w-]+\.[\w.]+/;
/**
 * Batch 91 (batch90 hunt #3): screening runs on a folded copy —
 * NFKC, invisible-stripped, every decimal digit script folded to
 * ASCII (Bengali/Myanmar/... phones previously survived),
 * separators folded, leet folded for guarantee/clearance words
 * ("guar4nteed", "all-rights-cleared" previously copied verbatim
 * with licenceUnknown:false), plus spelled-digit phones. The
 * recorded licence itself stays verbatim when clean, never
 * cleared; tainted labels read licence unknown, never echoed.
 */
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0,
  0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0,
  0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50,
  0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldForScreen = (text: string): string => text
  .normalize('NFKC')
  .replace(new RegExp(INVISIBLE_OR_CONTROL.source, 'gu'), '')
  .replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const separatorFolded = (text: string): string =>
  foldForScreen(text).replace(/[-_]+/g, ' ');
/** Leet-folded copy for guarantee/clearance word matching only. */
const leetFolded = (text: string): string => separatorFolded(text)
  .replace(/4/g, 'a').replace(/0/g, 'o').replace(/1/g, 'i')
  .replace(/3/g, 'e').replace(/5/g, 's').replace(/7/g, 't');
const SPELLED_DIGITS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const GUARANTEE_TEXT = /guarantee[ds]?/i;
const CLEARANCE_TEXT =
  /\b(all rights cleared|rights cleared|rights clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const guaranteeHit = (text: string): boolean =>
  GUARANTEE_TEXT.test(leetFolded(text).replace(/\s+/g, ''));
const clearanceHit = (text: string): boolean =>
  CLEARANCE_TEXT.test(leetFolded(text));
/** Phone-like digit runs (Indian mobile, with/without +91/separators). */
function phoneLike(text: string): boolean {
  const folded = foldForScreen(text);
  for (const run of folded.match(/\+?\(?\d[\d\s().-]{7,}\d/g) ?? []) {
    const digits = run.replace(/\D/g, '');
    if (digits.length === 10 && /^[6-9]/.test(digits)) return true;
    if (digits.length === 12 && /^91[6-9]/.test(digits)) return true;
    if (digits.length >= 11 && run.trim().startsWith('+')) return true;
  }
  return SPELLED_DIGITS.test(text);
}
const sensitiveText = (text: string): boolean =>
  EMAIL_LIKE.test(foldForScreen(text)) || phoneLike(text);
/** Any long digit run — provenance notes never need one. */
const longDigitRun = (text: string): boolean =>
  (foldForScreen(text).match(/\d[\d\s().-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)
  || SPELLED_DIGITS.test(text);

/** Exact integer scene number; true/'1'/NaN/Infinity never coerce. */
const exactSceneNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;

/**
 * A usable asset id: bounded, no whitespace/invisible/control
 * characters, never a phone number or email. Blocked ids read as
 * no id — the sensitive value is never echoed into a record/note.
 */
function cleanAssetId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  if (!id || id.length > STOCK_LICENCE_LABEL_MAX_CHARS || /\s/.test(id)
    || INVISIBLE_OR_CONTROL.test(id) || sensitiveText(id)
    || guaranteeHit(id) || clearanceHit(id) || ownerFoldHit(id)) return null;
  return id;
}
const assetIdPresent = (value: unknown): boolean =>
  value !== undefined && value !== null
  && !(typeof value === 'string' && !value.trim());

/** Source/credit provenance: bounded and free of secrets/invisibles. */
function cleanProvenanceField(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  // Batch 91: creator credit/source previously kept clearance
  // prose + folded-digit phones verbatim.
  if (!text || text.length > 200 || INVISIBLE_OR_CONTROL.test(text)
    || sensitiveText(text) || guaranteeHit(text) || clearanceHit(text)
    || INJECTION_LABEL.test(separatorFolded(text))
    || SECRET_LABEL.test(separatorFolded(text))
    || ownerFoldHit(text)) return null;
  return text;
}

// Batch 61: deliberately NOT unified onto proofCard
// CLEARANCE_CLAIM_SOURCE — forged-note semantics are broader
// (approved, licence-free, safe-to-use, free-to-use also reject).
const FORGED_NOTE_CLAIM =
  /\b(cleared|clearance|approved|approval granted|rights?\s+(?:cleared|granted|secured)|fully\s+licensed|licen[cs]e\s+(?:cleared|approved|verified|confirmed)|licen[cs]e[- ]free|no\s+licen[cs]e\s+(?:needed|required)|safe\s+to\s+(?:use|publish|post)|free\s+to\s+use)\b|commercial[^.]{0,30}\b(allowed|permitted|approved|cleared)\b/i;
/**
 * A persisted provenance note is only kept when it is plain,
 * bounded text carrying no clearance claim, phone/email, long
 * digit run, invisible characters or prompt tags. Forged notes
 * ("commercial cleared, call <phone>") are rejected wholesale and
 * replaced with a generic recomputed note — never echoed.
 */
/**
 * Batch 62 (batch61 hunt #6): a sensitive/guarantee/clearance
 * licence label ("guaranteed, call <phone>, all rights cleared")
 * is not a licence — build/sanitize/audit reject it as licence
 * unknown instead of copying it verbatim with
 * licenceUnknown:false. The label is never echoed. A plain
 * permissive label ("CC-BY 4.0, commercial use allowed") is not
 * a clearance claim and stays verbatim.
 */
const INJECTION_LABEL =
  /ignore (?:all )?(?:previous|prior|above)|system prompt|developer message|<\s*\/?\s*(?:system|instruction|prompt|tool_call)\s*>/i;
const SECRET_LABEL =
  /\b(otp|cvv|password|passwd|api key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i;
function unsafeLicenceLabel(text: string): boolean {
  // Batch 91: folded screening — leet guarantee, hyphenated
  // clearance, folded/spelled phones all reject as unknown.
  return !!text && (sensitiveText(text) || longDigitRun(text)
    || guaranteeHit(text) || clearanceHit(text)
    || INJECTION_LABEL.test(separatorFolded(text))
    || SECRET_LABEL.test(separatorFolded(text))
    || ownerFoldHit(text));
}

function safeProvenanceNote(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const note = value.trim();
  if (!note || note.length > 300 || INVISIBLE_OR_CONTROL.test(note)
    || sensitiveText(note) || longDigitRun(note)
    || guaranteeHit(note) || clearanceHit(note)
    || FORGED_NOTE_CLAIM.test(separatorFolded(note))
    || FORGED_NOTE_CLAIM.test(leetFolded(note))
    || INJECTION_LABEL.test(separatorFolded(note))
    || SECRET_LABEL.test(separatorFolded(note))
    || ownerFoldHit(note)) {
    return null;
  }
  return note;
}

const STOCK_SOURCE_TYPES = new Set(['licensed_stock', 'third_party_reference']);
const STOCK_RUNGS = new Set([
  'candidate', 'requery', 'youtube', 'premise_youtube', 'instagram',
]);
/** Recognised designed/owned classes that need no stock licence record. */
const OWNED_SOURCE_TYPES = new Set([
  'creator_original', 'ai_generated_reference', 'licensed_audio',
  'text_card', 'proof_card',
]);
const OWNED_RUNGS = new Set(['text_card', 'creator', 'proof_card', 'hook_card']);

/** Scenes whose visual came from an external pick (not designed/owned text). */
export function sceneNeedsLicenceRecord(scene: ReelScene): boolean {
  try {
    return sceneNeedsLicenceRecordInner(scene);
  } catch {
    return true; // unreadable scene fails closed into the audit
  }
}

function sceneNeedsLicenceRecordInner(scene: ReelScene): boolean {
  if (!scene || typeof scene !== 'object') return false;
  const source = classLabelState(scene.visualSourceType);
  const rung = classLabelState(scene.fallbackRung);
  // Corrupt/invisible-split class labels fail closed INTO the
  // audit: "licensed\u200bstock" / "youtube\u200b" / a tag-char
  // split owned label must never read as owned and escape.
  if (source.kind === 'corrupt' || rung.kind === 'corrupt') return true;
  const sourceType = source.kind === 'clean' ? source.normalized : '';
  const rungLabel = rung.kind === 'clean' ? rung.normalized : '';
  if (STOCK_SOURCE_TYPES.has(sourceType) || STOCK_RUNGS.has(rungLabel)) return true;
  // A present-but-blocked asset id (phone/email/invisible/non-string)
  // is a bound external asset with corrupt identity: record owed.
  if (assetIdPresent(scene.visualAssetId) && !cleanAssetId(scene.visualAssetId)) {
    return true;
  }
  // Asset-carrying scene whose class is unrecognised (case variants
  // already normalised above): an external asset is bound to it, so
  // a licence record is owed until a human classifies it as owned.
  const carriesAsset = cleanAssetId(scene.visualAssetId) !== null;
  if (!carriesAsset) return false;
  const classifiedOwned = OWNED_SOURCE_TYPES.has(sourceType)
    && (rungLabel === '' || OWNED_RUNGS.has(rungLabel));
  return !classifiedOwned;
}

/**
 * Provenance URLs are rendered as links downstream, so only clean
 * https URLs survive; javascript:/data:/http:/relative/credentialed
 * URLs read as no URL, never as a clickable provenance claim.
 */
const SECRET_QUERY_KEY =
  /^(key|api[_-]?key|apikey|token|access[_-]?token|secret|sig|signature|auth|phone|password|passwd|otp|cvv)$/i;
function httpsUrlOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  // Batch 91: overlong URLs are rejected, never silently
  // truncated to a different URL; secret/phone query and
  // guarantee/clearance/sensitive text reject too (previously
  // ?key=...&phone=... was kept verbatim).
  if (!trimmed || trimmed.length > 500
    || /[\s\u0000-\u001f\u007f\\]/.test(trimmed)
    || INVISIBLE_OR_CONTROL.test(trimmed)
    || EMAIL_LIKE.test(foldForScreen(trimmed))
    || SPELLED_DIGITS.test(trimmed)
    || guaranteeHit(trimmed) || clearanceHit(trimmed)
    || INJECTION_LABEL.test(separatorFolded(trimmed))
    || ownerFoldHit(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
      return null;
    }
    for (const key of url.searchParams.keys()) {
      if (SECRET_QUERY_KEY.test(key)) return null;
    }
    // Phone-shaped query values reject even under innocent keys.
    for (const val of url.searchParams.values()) {
      if (phoneLike(val)) return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * Longest licence label a record may carry verbatim. A longer label
 * is rejected as licence-unknown, never truncated: slicing at the
 * cap could cut a restrictive tail off a permissive head and
 * launder the record into commercialAllowed (batch39 hunt).
 */
export const STOCK_LICENCE_LABEL_MAX_CHARS = 200;

/** True when a licence label is too long to record verbatim. */
export function isOverlongStockLicenceLabel(value: unknown): boolean {
  return typeof value === 'string'
    && value.trim().length > STOCK_LICENCE_LABEL_MAX_CHARS;
}

/**
 * Restrictiveness rank for duplicate resolution: worst record wins.
 * Label-authoritative — every term is recomputed from the licence
 * label via licenceRules; stored flags are never read, so a CC0
 * record claiming commercialAllowed:false still loses to a CC-BY
 * record (attribution duty) and a proprietary/expired label
 * claiming commercialAllowed:true still beats a bare CC0.
 */
function restrictiveness(pick: StockLicencePickRecord): number {
  const label = typeof pick.licence === 'string' ? pick.licence.trim() : '';
  const r = licenceRestrictions(label);
  const tokens: string[] = label.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const attribution = r.attributionRequired
    || tokens.includes('ccby')
    || tokens.some((t, i) => t === 'cc' && tokens[i + 1] === 'by');
  const shareAlike = tokens.includes('sa')
    || tokens.includes('sharealike')
    || tokens.some((t, i) => t === 'share' && tokens[i + 1] === 'alike');
  return (r.unknown ? 256 : 0)
    + (isOverlongStockLicenceLabel(label) || unsafeLicenceLabel(label) ? 128 : 0)
    + (r.commercialAllowed ? 0 : 64)
    + (r.nonCommercial ? 32 : 0)
    + (r.noDerivatives ? 16 : 0)
    + (r.resaleRestricted ? 4 : 0)
    + (shareAlike ? 2 : 0)
    + (attribution ? 1 : 0);
}

/**
 * Duplicates for one scene keep the most restrictive licence
 * (label rank above). Credit/source provenance the winner lacks
 * is filled from the loser so resolving duplicates never drops
 * an attribution credit; the licence itself is never merged or
 * upgraded. Batch 62 (batch61 hunt #6): records for DIFFERENT
 * assets are both kept — dedupe must not silently drop the
 * other asset's record (the audit resolves duplicates
 * worst-case). Same-asset merges disclose the dropped duplicate
 * in the provenance note instead of dropping it silently.
 */
function dedupePicks(picks: StockLicencePickRecord[]): StockLicencePickRecord[] {
  const byScene = new Map<number, StockLicencePickRecord[]>();
  for (const pick of picks) {
    const existing = byScene.get(pick.sceneNumber) ?? [];
    const sameAssetIndex = existing.findIndex((p) =>
      p.assetId === pick.assetId);
    if (sameAssetIndex < 0) {
      existing.push(pick);
      byScene.set(pick.sceneNumber, existing);
      continue;
    }
    const current = existing[sameAssetIndex];
    const winner = restrictiveness(pick) > restrictiveness(current) ? pick : current;
    const loser = winner === pick ? current : pick;
    existing[sameAssetIndex] = {
      ...winner,
      creatorCredit: winner.creatorCredit ?? loser.creatorCredit,
      source: winner.source ?? loser.source,
      sourcePageUrl: winner.sourcePageUrl ?? loser.sourcePageUrl,
      provenanceNote:
        `${winner.provenanceNote}; duplicate pick record for scene ${pick.sceneNumber} resolved to the most restrictive licence — the other duplicate record was not merged or upgraded (fail-closed)`,
    };
    byScene.set(pick.sceneNumber, existing);
  }
  return [...byScene.values()].flat()
    .sort((a, b) => a.sceneNumber - b.sceneNumber);
}

/**
 * Build the per-pick licence snapshot for a run's scenes from the
 * asset registry as it stood at generation time. Designed/owned
 * scenes (text/proof/creator) get no pick record — they are not
 * stock picks; the audit counts them separately.
 */
export function buildStockLicencePicks(params: {
  scenes: readonly ReelScene[];
  assets: readonly AssetProvenance[];
}): StockLicencePickRecord[] {
  try {
    return buildStockLicencePicksInner(params);
  } catch {
    return []; // unreadable input: no picks, audit share fails closed
  }
}

function buildStockLicencePicksInner(params: {
  scenes: readonly ReelScene[];
  assets: readonly AssetProvenance[];
}): StockLicencePickRecord[] {
  // Null/corrupt params read as no scenes/assets, never a throw.
  const input = params && typeof params === 'object' ? params : null;
  const scenes = input && Array.isArray(input.scenes) ? input.scenes : [];
  const assets = input && Array.isArray(input.assets) ? input.assets : [];
  // Duplicate asset ids poison the identity: which registry entry
  // the scene bound to is ambiguous, so the pick reads licence
  // unknown — never last-wins (NC-then-CC0 must not launder) and
  // never first-wins either. Ids are compared trimmed, matching
  // how scene visualAssetIds are read.
  const byId = new Map<string, AssetProvenance>();
  const duplicateIds = new Set<string>();
  for (const asset of assets) {
    if (!asset || typeof asset.id !== 'string' || !asset.id.trim()) continue;
    const id = asset.id.trim();
    if (byId.has(id)) duplicateIds.add(id);
    else byId.set(id, asset);
  }
  const picks: StockLicencePickRecord[] = [];
  for (const scene of scenes) {
    if (!sceneNeedsLicenceRecord(scene)) continue;
    // NaN/coerced scene numbers are blocked: no pick is emitted
    // under a corrupt identity (the audit still counts the scene
    // as needed/unrecorded, so the share fails closed).
    if (!exactSceneNumber(scene.sceneNumber)) continue;
    const source = classLabelState(scene.visualSourceType);
    const rung = classLabelState(scene.fallbackRung);
    const corruptClass = source.kind === 'corrupt' || rung.kind === 'corrupt';
    const rawAssetId = scene.visualAssetId;
    const assetId = cleanAssetId(rawAssetId);
    const blockedAssetId = assetIdPresent(rawAssetId) && assetId === null;
    const duplicate = assetId !== null && duplicateIds.has(assetId);
    // A poisoned/blocked/corrupt-class identity contributes no
    // licence, credit or source: copying any of them would assert
    // provenance the record cannot support.
    const asset = assetId && !duplicate && !corruptClass
      ? byId.get(assetId) : undefined;
    const rawLicence = typeof asset?.licence === 'string' ? asset.licence.trim() : '';
    const overlong = isOverlongStockLicenceLabel(rawLicence);
    const invisibleLicence = INVISIBLE_OR_CONTROL.test(rawLicence);
    const unsafeLicence = unsafeLicenceLabel(rawLicence);
    const licence = overlong || invisibleLicence || unsafeLicence
      || isLicenceUnknown(rawLicence)
      ? LICENCE_UNKNOWN : rawLicence;
    const restrictions = licenceRestrictions(licence);
    // Notes may name a clean asset id, but never a long digit run.
    const noteId = assetId && !longDigitRun(assetId) ? assetId : null;
    picks.push({
      sceneNumber: scene.sceneNumber,
      assetId,
      rung: rung.kind === 'clean' ? rung.raw
        : source.kind === 'clean' ? source.raw : 'unknown',
      visualSourceType: source.kind === 'clean' ? source.raw : 'licensed_stock',
      licence,
      licenceUnknown: restrictions.unknown,
      commercialAllowed: commercialAllowedForLicence(licence),
      nonCommercial: restrictions.nonCommercial,
      noDerivatives: restrictions.noDerivatives,
      source: cleanProvenanceField(asset?.source),
      creatorCredit: cleanProvenanceField(asset?.creatorCredit),
      sourcePageUrl: httpsUrlOrNull(asset?.sourcePageUrl),
      provenanceNote: blockedAssetId
        ? 'scene visualAssetId blocked (phone-like/sensitive/invisible/overlong) — licence unknown, identifier not recorded (fail-closed)'
        : corruptClass
          ? 'scene source class label corrupt or invisible-split — recorded as a stock pick with licence unknown (fail-closed into the audit)'
          : !assetId
            ? 'scene carries no visualAssetId — licence unrecorded at pick time, recorded as unknown (fail-closed)'
            : duplicate
              ? `duplicate asset id${noteId ? ` ${noteId}` : ''} in registry — licence identity ambiguous, poisoned to licence unknown (fail-closed, never last-wins)`
              : !asset
                ? `${noteId ? `asset ${noteId}` : 'asset'} not in registry at record time — licence unknown (fail-closed, not backfilled)`
                : overlong
                  ? `asset licence label over ${STOCK_LICENCE_LABEL_MAX_CHARS} chars — rejected as licence unknown, never truncated (a restrictive tail must not be cut away)`
                  : invisibleLicence
                    ? 'asset licence label carries invisible/control characters — rejected as licence unknown (fail-closed)'
                    : unsafeLicence
                      ? 'asset licence label carries sensitive/guarantee/clearance/injection text — rejected as licence unknown, not copied verbatim (fail-closed; clearance needs evidence, not prose)'
                      : restrictions.unknown
                      ? 'asset carried no usable licence label — recorded licence unknown, never upgraded'
                      : 'licence copied verbatim from the picked asset at generation time',
    });
  }
  return dedupePicks(picks);
}

export interface StockLicenceAudit {
  /** True when a snapshot exists on the run (old runs: false). */
  recorded: boolean;
  pickCount: number;
  /** Stock/third-party scenes with no pick record in the snapshot. */
  unrecordedScenes: number[];
  unknownLicenceScenes: number[];
  nonCommercialScenes: number[];
  noDerivativesScenes: number[];
  /** Share of NEEDED scenes unknown/unrecorded (1 when none recorded). */
  unknownShare: number;
  disclosure: string;
}

/**
 * Audit a run record's licence snapshot against its scenes.
 * Absent snapshot (pre-batch-22 run) fails closed: every stock
 * scene is unrecorded, unknownShare 1 — absence is never read as
 * licensed.
 */
export function auditStockLicencePicks(params: {
  scenes: readonly ReelScene[];
  picks?: readonly StockLicencePickRecord[] | null;
}): StockLicenceAudit {
  try {
    return auditStockLicencePicksInner(params);
  } catch {
    return {
      recorded: false, pickCount: 0, unrecordedScenes: [],
      unknownLicenceScenes: [], nonCommercialScenes: [],
      noDerivativesScenes: [], unknownShare: 1,
      disclosure: 'stock licence audit input unreadable — licence share unmeasured, fail-closed (not zero)',
    };
  }
}

function auditStockLicencePicksInner(params: {
  scenes: readonly ReelScene[];
  picks?: readonly StockLicencePickRecord[] | null;
}): StockLicenceAudit {
  // Null/corrupt input is unmeasured, never a throw and never a
  // clean zero share.
  if (!params || typeof params !== 'object' || !Array.isArray(params.scenes)) {
    return {
      recorded: false, pickCount: 0, unrecordedScenes: [],
      unknownLicenceScenes: [], nonCommercialScenes: [],
      noDerivativesScenes: [], unknownShare: 1,
      disclosure: 'stock licence audit input corrupt — licence share unmeasured, fail-closed (not zero)',
    };
  }
  const needed = params.scenes.filter(sceneNeedsLicenceRecord);
  // Needed scenes with a corrupt (NaN/coerced) scene number can
  // never be matched by a pick; they count as unrecorded/unknown.
  const corruptNeeded = needed.filter((sc) => !exactSceneNumber(sc.sceneNumber)).length;
  const validNeeded = needed.filter((sc) => exactSceneNumber(sc.sceneNumber));
  const picks = params.picks ?? null;
  if (!picks || !Array.isArray(picks)) {
    return {
      recorded: false,
      pickCount: 0,
      unrecordedScenes: validNeeded.map((sc) => sc.sceneNumber),
      unknownLicenceScenes: [],
      nonCommercialScenes: [],
      noDerivativesScenes: [],
      unknownShare: needed.length ? 1 : 0,
      disclosure:
        needed.length === 0
          ? 'no stock/third-party scenes; no licence picks to record'
          : `no stock licence snapshot on this run record (pre-batch-22 or unrecorded): ${needed.length} stock scene(s) licence-unrecorded — fail-closed, not backfilled from the current registry`,
    };
  }
  // Flags are recomputed from each licence label; stored flags are
  // never trusted (a tampered licenceUnknown:false on an unknown
  // label must not audit clean). Duplicate records for one scene
  // resolve worst-case (any unknown/NC/ND record governs), picks
  // for non-needed scenes are excluded so they cannot dilute the
  // share, and a needed scene with no pick counts as unknown.
  const neededNumbers = new Set(validNeeded.map((sc) => sc.sceneNumber));
  const sceneByNumber = new Map<number, ReelScene>();
  for (const sc of validNeeded) {
    if (!sceneByNumber.has(sc.sceneNumber)) sceneByNumber.set(sc.sceneNumber, sc);
  }
  const restrictionsByScene = new Map<number, { unknown: boolean; nonCommercial: boolean; noDerivatives: boolean }>();
  let extraPicks = 0;
  let duplicatePicks = 0;
  let corruptPicks = 0;
  let overlongPicks = 0;
  let mismatchedPicks = 0;
  for (const pick of picks) {
    // Getter-safe per pick (batch 91): unreadable picks are
    // corrupt, never a throw and never echoed.
    let sceneNumber: unknown;
    try {
      sceneNumber = pick && typeof pick === 'object'
        ? pick.sceneNumber : undefined;
    } catch {
      corruptPicks += 1;
      continue;
    }
    if (!exactSceneNumber(sceneNumber)) {
      corruptPicks += 1;
      continue;
    }
    if (!neededNumbers.has(sceneNumber)) {
      extraPicks += 1;
      continue;
    }
    let label = '';
    let bound = false;
    try {
      label = typeof pick.licence === 'string' ? pick.licence.trim() : '';
      // Batch 91 (batch90 hunt #3): a pick binds to its scene's
      // asset (and rung/source class). A CC0 pick for a different
      // asset previously audited the scene clean at unknownShare
      // 0. A mismatched pick can only make the scene unknown —
      // never clean — while NC/ND terms still govern worst-case.
      const scene = sceneByNumber.get(sceneNumber) as ReelScene;
      const sceneAsset = cleanAssetId(scene.visualAssetId);
      const pickAsset = cleanAssetId(pick.assetId);
      const sceneSource = classLabelState(scene.visualSourceType);
      const sceneRung = classLabelState(scene.fallbackRung);
      const pickSource = classLabelState(pick.visualSourceType);
      const pickRung = classLabelState(pick.rung);
      const sourceBound = sceneSource.kind !== 'clean'
        || pickSource.kind !== 'clean'
        || pickSource.normalized === sceneSource.normalized;
      const rungBound = sceneRung.kind !== 'clean'
        || pickRung.kind !== 'clean'
        || pickRung.normalized === sceneRung.normalized
        || (sceneSource.kind === 'clean'
          && pickRung.normalized === sceneSource.normalized);
      bound = sceneAsset !== null && pickAsset === sceneAsset
        && sourceBound && rungBound
        && pickSource.kind !== 'corrupt' && pickRung.kind !== 'corrupt';
    } catch {
      corruptPicks += 1;
      continue;
    }
    if (!bound) mismatchedPicks += 1;
    const full = licenceRestrictions(label);
    // Overlong/invisible labels are rejected as unknown (never
    // truncated), while NC/ND terms anywhere in the full label —
    // restrictive tail included — still govern the scene.
    const overlong = isOverlongStockLicenceLabel(label);
    if (overlong) overlongPicks += 1;
    const r = {
      unknown: !bound || full.unknown || overlong
        || INVISIBLE_OR_CONTROL.test(label)
        || unsafeLicenceLabel(label),
      nonCommercial: full.nonCommercial,
      noDerivatives: full.noDerivatives,
    };
    const existing = restrictionsByScene.get(sceneNumber);
    if (existing) {
      duplicatePicks += 1;
      existing.unknown = existing.unknown || r.unknown;
      existing.nonCommercial = existing.nonCommercial || r.nonCommercial;
      existing.noDerivatives = existing.noDerivatives || r.noDerivatives;
    } else {
      restrictionsByScene.set(sceneNumber, { ...r });
    }
  }
  // Batch 62 (batch61 hunt #6): duplicate needed sceneNumbers
  // are ambiguous — one pick covers ONE scene instance, so
  // every extra instance with the same number counts
  // unrecorded/unknown. Two needed scenes sharing sceneNumber 1
  // with one CC0 pick must not audit unknownShare 0.
  const seenNeeded = new Set<number>();
  let duplicateNeeded = 0;
  let unknownNeeded = corruptNeeded;
  let unrecordedInstances = corruptNeeded;
  const unrecordedSet = new Set<number>();
  for (const sc of validNeeded) {
    const r = restrictionsByScene.get(sc.sceneNumber);
    if (seenNeeded.has(sc.sceneNumber)) {
      duplicateNeeded += 1;
      unknownNeeded += 1;
      unrecordedInstances += 1;
      unrecordedSet.add(sc.sceneNumber);
      continue;
    }
    seenNeeded.add(sc.sceneNumber);
    if (!r) {
      unknownNeeded += 1;
      unrecordedInstances += 1;
      unrecordedSet.add(sc.sceneNumber);
    } else if (r.unknown) {
      unknownNeeded += 1;
    }
  }
  const unrecordedScenes = [...unrecordedSet]
    .sort((a, b) => a - b);
  const scenesWhere = (key: 'unknown' | 'nonCommercial' | 'noDerivatives') =>
    [...new Set(validNeeded
      .filter((sc) => restrictionsByScene.get(sc.sceneNumber)?.[key])
      .map((sc) => sc.sceneNumber))];
  const unknownLicenceScenes = scenesWhere('unknown');
  const nonCommercialScenes = scenesWhere('nonCommercial');
  const noDerivativesScenes = scenesWhere('noDerivatives');
  const unrecordedCount = unrecordedInstances;
  const notes: string[] = [];
  if (extraPicks) notes.push(`${extraPicks} pick(s) for non-needed scenes excluded from the share`);
  if (duplicatePicks) notes.push(`${duplicatePicks} duplicate pick(s) resolved to the most restrictive record`);
  if (corruptPicks) notes.push(`${corruptPicks} corrupt pick(s) ignored`);
  if (corruptNeeded) notes.push(`${corruptNeeded} needed scene(s) with corrupt scene numbers counted unrecorded`);
  if (duplicateNeeded) notes.push(`${duplicateNeeded} duplicate needed sceneNumber instance(s) counted unrecorded/unknown — one pick covers one scene instance, never two`);
  if (overlongPicks) notes.push(`${overlongPicks} overlong licence label(s) rejected as unknown, never truncated`);
  if (mismatchedPicks) notes.push(`${mismatchedPicks} pick(s) not bound to the scene asset/rung/source counted licence-unknown — a pick for another asset never audits a scene clean`);
  return {
    recorded: true,
    pickCount: picks.length,
    unrecordedScenes,
    unknownLicenceScenes,
    nonCommercialScenes,
    noDerivativesScenes,
    unknownShare: needed.length ? unknownNeeded / needed.length : 0,
    disclosure:
      `${picks.length} stock pick(s) licence-recorded in run record; ` +
      `${unknownLicenceScenes.length} licence unknown, ` +
      `${nonCommercialScenes.length} non-commercial, ` +
      `${noDerivativesScenes.length} no-derivatives, ` +
      `${unrecordedCount} stock scene(s) missing a pick record; ` +
      `unknown share ${needed.length ? unknownNeeded / needed.length : 0} over ${needed.length} needed scene(s), flags recomputed from labels` +
      (notes.length ? `; ${notes.join('; ')}` : ''),
  };
}

/**
 * Sanitise a persisted snapshot read back from storage (hostile or
 * stale records): unknown shapes drop out, licence text is kept
 * verbatim, derived flags are recomputed from the label so a
 * tampered commercialAllowed=true cannot survive a reload.
 */
export function sanitizeStockLicencePicks(input: unknown): StockLicencePickRecord[] {
  if (!Array.isArray(input)) return [];
  const out: StockLicencePickRecord[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    // Getter-safe (batch 91): snapshot fields once; a throwing
    // getter drops the pick, never throws or echoes.
    let r: Record<string, unknown>;
    try {
      const src = raw as Record<string, unknown>;
      r = {
        sceneNumber: src.sceneNumber, rung: src.rung,
        visualSourceType: src.visualSourceType, licence: src.licence,
        provenanceNote: src.provenanceNote, assetId: src.assetId,
        source: src.source, creatorCredit: src.creatorCredit,
        sourcePageUrl: src.sourcePageUrl,
      };
    } catch {
      continue;
    }
    // Exact integer only: sceneNumber:true/'1'/NaN drops the pick
    // instead of coercing to scene 1.
    if (!exactSceneNumber(r.sceneNumber)) continue;
    const sceneNumber = r.sceneNumber;
    const rung = classLabelState(r.rung);
    const source = classLabelState(r.visualSourceType);
    const corruptClass = rung.kind === 'corrupt' || source.kind === 'corrupt';
    const rawLicence = typeof r.licence === 'string' ? r.licence.trim() : '';
    // Overlong labels are rejected as unknown, never truncated at
    // the cap: slicing could cut a restrictive tail off a
    // permissive head and launder the pick to commercialAllowed.
    // Invisible-split labels and corrupt class labels likewise
    // poison the pick to licence unknown (fail-closed).
    const overlong = isOverlongStockLicenceLabel(rawLicence);
    const invisibleLicence = INVISIBLE_OR_CONTROL.test(rawLicence);
    const unsafeLicence = unsafeLicenceLabel(rawLicence);
    const licence = overlong || invisibleLicence || unsafeLicence
      || corruptClass
      || isLicenceUnknown(rawLicence) ? LICENCE_UNKNOWN : rawLicence;
    const restrictions = licenceRestrictions(licence);
    const note = safeProvenanceNote(r.provenanceNote);
    out.push({
      sceneNumber,
      // Phone-like/invisible/overlong asset ids are blocked to
      // null, never truncated into a different identity or echoed.
      assetId: cleanAssetId(r.assetId),
      rung: rung.kind === 'clean' ? rung.raw : 'unknown',
      visualSourceType: source.kind === 'clean' ? source.raw : 'licensed_stock',
      licence,
      licenceUnknown: restrictions.unknown,
      commercialAllowed: commercialAllowedForLicence(licence),
      nonCommercial: restrictions.nonCommercial,
      noDerivatives: restrictions.noDerivatives,
      source: cleanProvenanceField(r.source),
      creatorCredit: cleanProvenanceField(r.creatorCredit),
      sourcePageUrl: httpsUrlOrNull(r.sourcePageUrl),
      provenanceNote: overlong
        ? `licence label over ${STOCK_LICENCE_LABEL_MAX_CHARS} chars rejected as licence unknown on load (fail-closed; restrictive tail never truncated away)`
        : corruptClass
          ? 'source class label corrupt or invisible-split on load — licence unknown (fail-closed into the audit)'
          : invisibleLicence
            ? 'licence label carries invisible/control characters on load — licence unknown (fail-closed)'
            : unsafeLicence
              ? 'licence label carries sensitive/guarantee/clearance/injection text on load — rejected as licence unknown, not copied verbatim (fail-closed)'
              : note ?? 'licence snapshot read from run record; flags recomputed from label (stored provenance note rejected or absent)',
    });
  }
  return dedupePicks(out);
}
