import { ownerClaimLabelUnsafe } from './ownerTextFold';

/** Scores are only comparable when the same judge model and prompt produced them. */
export interface JudgeIdentity {
  reviewerModel?: string;
  judgePromptHash?: string;
}

export const JUDGE_CHANGED_LABEL = 'judge changed — not comparable';
export const JUDGE_UNKNOWN_LABEL = 'judge not recorded — not comparable';

/** Cap on a recorded model id; real provider/model ids are far shorter. */
export const JUDGE_MODEL_MAX_CHARS = 120;

/**
 * Batch 53 source fix (batch52 hunt item 7): a judge identity is
 * recorded only when the model is a sane model id and the prompt
 * hash is a real prompt hash. The pipeline writes
 * sha256(...).digest('hex').slice(0, 12), so the hash is 12 hex
 * chars (a full 64-hex sha256 is also accepted). Before this, a
 * phone number as reviewerModel with hash "x", invisible-char and
 * megabyte models all read recorded and comparable, and a throwing
 * getter crashed normalization.
 *
 * Sane model id: provider/model shape — alphanumerics plus
 * `. _ : / -`, no whitespace/invisible/control chars, capped, and
 * never a bare digit run (a phone number is not a model). Case
 * stays sensitive: "Gemini" and "gemini" are different judges.
 * Whitespace padding is normalised (" gemini " === "gemini").
 */
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/;
const PROMPT_HASH = /^([0-9a-f]{12}|[0-9a-f]{64})$/;
// Batch 95 owner fix 3 (batch94 hunt #3): claim / credential /
// spelled-phone shapes are not model ids, however id-shaped.
// Separator squash + leet fold (mirror of server/ownerTextScreen;
// src cannot import server/) so guaranteed/rights-cleared,
// nine-eight-seven-six-five, secret/token and cl34red/model
// refuse instead of minting comparability from forged strings.
const CLAIM_SQUASHED_B95 =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commerciallycleared|licencecleared|licensecleared|clearancegranted|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse/;
const SPELLED_PHONE_B95 =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const squashModelB95 = (t: string): string => t.normalize('NFKC')
  .toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/@/g, 'a').replace(/\$/g, 's').replace(/[^a-z]/g, '');
function claimShapedModel(model: string): boolean {
  // Batch 121 (batch120 hunt #1): belt the shared owner fold —
  // secret/token label+code incl. squashed/leet forms (s3cret-,
  // tokenabc123-) and disregard/forget/override injection in
  // separator spellings are not model ids either; exact-segment
  // refusal alone recorded them verbatim and comparable. Bare
  // secret/token segments below still refuse; clean ids and
  // CC-BY-shaped text are untouched by this belt.
  if (ownerClaimLabelUnsafe(model)) return true;
  if (CLAIM_SQUASHED_B95.test(squashModelB95(model))) return true;
  if (/\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i.test(model)) return true;
  if (SPELLED_PHONE_B95.test(model)) return true;
  // Credential labels as id segments (secret/token, api-key/x).
  const segments = model.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (segments.some((seg) => ['secret', 'token', 'password',
    'passwd', 'bearer', 'otp', 'cvv'].includes(seg))) return true;
  if (/\b(api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\b/i
    .test(model)) return true;
  return false;
}

function saneModelId(value: unknown): string {
  if (typeof value !== 'string') return '';
  const model = value.trim();
  if (!model || model.length > JUDGE_MODEL_MAX_CHARS) return '';
  if (!MODEL_ID.test(model)) return '';
  // Batch 72 owner fix 3 (batch71 hunt #3): a phone/account
  // number dressed as a model id is not a judge, however dressed
  // — '9876543210a' and '98765/43210' previously recorded as
  // comparable. Any id carrying 9+ digits is refused outright;
  // dated snapshot ids (…-20241022) therefore read unrecorded /
  // not comparable, which fails closed and honest rather than
  // echoing a possible phone number as a judge identity.
  if (model.replace(/\D/g, '').length >= 9) return '';
  // Batch 95: a plausible id is beyond a single letter (real
  // short ids like o1 still pass; 'a' / 'aa' never record),
  // and claim/credential/spelled-phone shapes refuse outright.
  if (model.length < 2 || !/[A-Za-z]/.test(model)
    || /^(.)\1+$/.test(model)) return '';
  if (claimShapedModel(model)) return '';
  return model;
}

function sanePromptHash(value: unknown): string {
  if (typeof value !== 'string') return '';
  const hash = value.trim();
  if (!PROMPT_HASH.test(hash)) return '';
  // Batch 95: degenerate hashes (all-zero, repeated char, or
  // fewer than 3 distinct hex chars, e.g. abababababab) are
  // forged placeholders, not prompt evidence — refuse them so
  // comparability cannot be minted from strings alone. A real
  // sha256 slice has >=3 distinct chars with near certainty.
  if (new Set(hash).size < 3) return '';
  return hash;
}

/** Read an own data property; accessors/inherited values are unrecorded. */
function ownDataValue(obj: object, key: string): unknown {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  if (!desc || !('value' in desc)) return undefined;
  return desc.value;
}

export function normalizeJudgeIdentity(identity: JudgeIdentity | null | undefined): {
  reviewerModel: string; judgePromptHash: string; recorded: boolean;
} {
  let reviewerModel = '';
  let judgePromptHash = '';
  try {
    if (identity && typeof identity === 'object' && !Array.isArray(identity)) {
      reviewerModel = saneModelId(ownDataValue(identity, 'reviewerModel'));
      judgePromptHash = sanePromptHash(ownDataValue(identity, 'judgePromptHash'));
    }
  } catch {
    // A hostile identity object (throwing proxy/descriptor) is
    // unrecorded, never a crash and never comparable.
    return { reviewerModel: '', judgePromptHash: '', recorded: false };
  }
  return {
    reviewerModel,
    judgePromptHash,
    recorded: reviewerModel.length > 0 && judgePromptHash.length > 0,
  };
}

/** Returns null when the two scores can be compared. */
export function describeJudgeChange(
  current: JudgeIdentity | null | undefined,
  previous: JudgeIdentity | null | undefined,
): string | null {
  const a = normalizeJudgeIdentity(current);
  const b = normalizeJudgeIdentity(previous);
  if (!a.recorded || !b.recorded) return JUDGE_UNKNOWN_LABEL;
  return a.reviewerModel === b.reviewerModel && a.judgePromptHash === b.judgePromptHash
    ? null
    : JUDGE_CHANGED_LABEL;
}
