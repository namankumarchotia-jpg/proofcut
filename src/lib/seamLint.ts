/**
 * J/L-cut seam rule for talking-head assembly.
 *
 * Paraphrased from the backlog entry "J/L-cut audio overlap + B-roll
 * jump fix" (n=1 creator example): when a chunk is cut out of talking-
 * head footage and the jump is visible, let the voice run uninterrupted
 * across the seam (audio overlap) and lay a B-roll shot over it so the
 * visual transition reads smooth instead of broken.
 *
 * This module only *lints and plans* seams. It does not render, and a
 * flagged seam is a prompt for cover/overlap or a deliberate hard cut
 * the human approves — not an automatic block.
 */

export interface SeamScene {
  durationSec: number;
  /** e.g. 'talking_head' | 'broll' | 'stock' | 'screen' | 'text_card' … */
  visualSourceType: string;
  /** Free-text cue from the edit plan, e.g. 'j-cut: voice continues'. */
  soundCue?: string;
  voiceoverLine?: string;
}

export interface SeamIssue {
  /** Seam sits between scene seamIndex-1 and scene seamIndex (0-based scenes). */
  seamIndex: number;
  kind: 'uncovered_talking_head_jump' | 'unknown_visual_type' | 'unmeasured_seam';
  severity: 'warn';
  message: string;
}

export type SeamPlanType = 'jl_overlap_broll' | 'hard_cut_ok' | 'needs_cover' | 'needs_review';

export interface SeamPlan {
  seamIndex: number;
  type: SeamPlanType;
  /** Recommended audio overlap across the seam, seconds (0 = none). */
  audioOverlapSec: number;
  reason: string;
}

const TALKING_HEAD_TYPES = new Set([
  'talking_head',
  'talking-head',
  'talkinghead',
  'presenter',
  'selfie',
  'webcam',
  'avatar_talking_head',
]);

const COVER_TYPES = new Set([
  'broll',
  'b-roll',
  'b_roll',
  'stock',
  'insert',
  'cutaway',
  'screen',
  'screen_recording',
  'product_shot',
  'detail_shot',
]);

const normType = (t: string) => String(t ?? '').trim().toLowerCase();

/* Batch 45 (batch44 hunt item 7) source guards: Hindi/Hinglish
 * negated cover cues are stripped like English ones; unknown types
 * are never echoed raw (bidi/phone rode verbatim into messages);
 * non-string/oversize/sensitive cue or voice lines make the seam
 * unmeasured instead of throwing; empty/single/corrupt scene lists
 * disclose unmeasured from auditSeams/seamPlan themselves. */
const INVISIBLE_SEAM = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
// Batch 95 owner fix 1 (batch94 hunt #1): mirror of the
// server/ownerTextScreen fold (src cannot import server/):
// NFKC + digit-script fold + homoglyph/leet separator squash
// so guaranteeing, cl34red, spelled phones, secret:/token=
// labels and disregard/forget/override injection stop earning
// hard_cut_ok. Bare "cleared"/"secret" in ordinary prose is
// not a claim; leet-obfuscated cleared and credential labels are.
const SEAM_DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66,
  0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0,
  0xf20, 0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80,
  0x1a90, 0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900,
  0xa9d0, 0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066,
  0x110f0, 0x11136, 0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650,
  0x116c0, 0x11730, 0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0,
  0x11f50, 0x16a60, 0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const seamFoldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of SEAM_DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const seamSquash = (t: string): string => seamFoldDigits(t).toLowerCase()
  .replace(/[\u0430\u03b1]/g, 'a').replace(/[\u0435\u03b5]/g, 'e')
  .replace(/[\u043e\u03bf]/g, 'o').replace(/\u0440/g, 'p')
  .replace(/\u0441/g, 'c').replace(/\u0445/g, 'x')
  .replace(/4/g, 'a').replace(/3/g, 'e').replace(/0/g, 'o')
  .replace(/1/g, 'i').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/@/g, 'a').replace(/\$/g, 's').replace(/[^a-z]/g, '');
const SEAM_CLAIM_SQUASHED =
  /guarantee|rightscleared|allrightsclear|fullycleared|clearedforcommercial|clearedforuse|commercialuseallowed|commercialusepermitted|commerciallycleared|licencecleared|licensecleared|clearancegranted|clearanceconfirmed|norightsneeded|nolicenceneeded|nolicenseneeded|freeforcommercialuse|ownallrights|allrightsowned/;
const SEAM_SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s,._/;:-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const SEAM_INJECTION =
  /(ignore|disregard|forget|override) (all )?(previous|prior|above|earlier)|system prompt|developer message|new instructions\s*:|\[\/?inst\]|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const SEAM_CREDENTIAL =
  /\b(secret|token|password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*\S+|\b(secret|token)\s*[/_-]|[/_-]\s*(secret|token)\b/i;
const seamSensitiveHit = (text: string): boolean => {
  const folded = seamFoldDigits(text);
  const flat = folded.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || SEAM_SPELLED_PHONE.test(text)
    || SEAM_CREDENTIAL.test(folded)
    || /\bbearer\s+[A-Za-z0-9._-]{8,}/i.test(folded)
    || /\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i.test(flat);
};
const seamUnsafeText = (text: string): boolean => {
  if (INVISIBLE_SEAM.test(text) || seamSensitiveHit(text)) return true;
  // Leet-obfuscated standalone "cleared" (cl34red) is a claim
  // spelling; the plain word alone is ordinary prose.
  if (/\b(?=[a-z0-9@$]*[0-9@$])cl[ae34]{2}r[ae3]d\b/i.test(text)) return true;
  if (SEAM_CLAIM_SQUASHED.test(seamSquash(text))) return true;
  const flat = seamFoldDigits(text).toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ');
  return SEAM_INJECTION.test(text) || SEAM_INJECTION.test(flat);
};
/** Echo a visual type only when it is a plain safe token; anything
 * else (invisible/bidi/sensitive/oversize) is redacted, not echoed. */
const safeTypeLabel = (t: unknown): string =>
  typeof t === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(t.trim())
    && !seamUnsafeText(t)
    ? t.trim()
    : '[redacted unknown type]';
const MAX_SEAM_SCENES = 1000;

/** Every visual type the planner can judge (batch32: anything else
 * is needs_review, never a hard-cut pass claiming a source change).
 * Includes the AssetOrigin vocabulary real scenes carry. */
const KNOWN_VISUAL_TYPES = new Set([
  ...TALKING_HEAD_TYPES,
  ...COVER_TYPES,
  'text_card', 'title_card', 'photo', 'image', 'animation', 'chart',
  'proof_card', 'meme', 'clip', 'footage',
  // Batch 95: licensed_stock/licensed_audio dropped — the label
  // alone is no licence evidence, so it reads unknown /
  // needs_review instead of laundering into hard_cut_ok.
  'creator_original', 'ai_generated_reference',
  'third_party_reference',
]);

export const isKnownVisualType = (scene: SeamScene): boolean => {
  try {
    return KNOWN_VISUAL_TYPES.has(normType(scene?.visualSourceType));
  } catch { return false; }
};

/**
 * Negated cover/overlap cues (batch32): "no b-roll cover, do not
 * overlap audio" used to read as cover present. Negated phrases are
 * stripped before cue detection, in both orders ("no b-roll",
 * "b-roll: none").
 */
const NEGATED_CUE =
  /\b(?:no|not|never|without|don'?t|do not|remove[ds]?|missing|lacks?)\b[^.;]{0,40}?\b(?:b[- ]?roll|cutaway|insert shot|cover shot|j[- ]?cut|l[- ]?cut|audio[- ]?overlap|overlap audio|audio bridge|voice (?:continues|over|bridges))\b/gi;
const NEGATED_CUE_AFTER =
  /\b(?:b[- ]?roll|cutaway|insert shot|cover shot|j[- ]?cut|l[- ]?cut|audio[- ]?overlap|overlap audio|audio bridge)\b\s*[:\-]?\s*(?:none|no|not planned|missing|removed)\b/gi;
/** Hindi/Hinglish negated cover/overlap, both orders (batch 45):
 * "b-roll nahi hai, overlap mat karo", "नहीं, बी-रोल मत लगाओ" used
 * to read as cover present / hard_cut_ok. */
const HINDI_NEGATED_CUE =
  /(?:b[- ]?roll|cutaway|overlap|j[- ]?cut|l[- ]?cut|बी-रोल|कटअवे|ओवरलैप)[^.;।]{0,30}?(?:nahi|nahin|mat\s+karo|नहीं|मत\s)/gi;
const HINDI_NEGATED_CUE_BEFORE =
  /(?:nahi|nahin|नहीं|मत\s)[^.;।]{0,30}?(?:b[- ]?roll|cutaway|overlap|j[- ]?cut|l[- ]?cut|बी-रोल|कटअवे|ओवरलैप)/gi;

export function stripNegatedSeamCues(cue: string | undefined): string {
  if (typeof cue !== 'string') return '';
  return cue.replace(NEGATED_CUE, ' ').replace(NEGATED_CUE_AFTER, ' ')
    .replace(HINDI_NEGATED_CUE, ' ').replace(HINDI_NEGATED_CUE_BEFORE, ' ');
}

export function hasNegatedSeamCue(cue: string | undefined): boolean {
  if (typeof cue !== 'string') return false;
  return stripNegatedSeamCues(cue) !== cue;
}

const OVERLAP_CUE =
  /\b(j[-\s]?cut|l[-\s]?cut|audio[-\s]?overlap|voice\s+(continues|over|bridges)|audio\s+bridge|overlap\s+audio)\b|ओवरलैप|आवाज़ जारी|आवाज जारी/i;
const COVER_CUE = /\b(b[-\s]?roll|cutaway|insert\s+shot|cover\s+shot)\b|बी-रोल|कटअवे/i;

export const isTalkingHead = (scene: SeamScene) => {
  try {
    return TALKING_HEAD_TYPES.has(normType(scene?.visualSourceType));
  } catch { return false; }
};
const hasCoverVisual = (scene: SeamScene) =>
  COVER_TYPES.has(normType(scene.visualSourceType)) ||
  COVER_CUE.test(stripNegatedSeamCues(scene.soundCue));
const hasOverlapCue = (scene: SeamScene) =>
  OVERLAP_CUE.test(stripNegatedSeamCues(scene.soundCue));

// Batch 95: read scene fields exactly once, getter-safe. A
// throwing accessor (or proxy) snapshots to null and the seam
// degrades needs_review/unmeasured — never throws echoing.
const snapshotScene = (scene: unknown): SeamScene | null => {
  try {
    if (typeof scene !== 'object' || scene === null) return null;
    const sc = scene as SeamScene;
    return {
      durationSec: sc.durationSec,
      visualSourceType: sc.visualSourceType,
      soundCue: sc.soundCue,
      voiceoverLine: sc.voiceoverLine,
    };
  } catch { return null; }
};
const snapshotScenes = (scenes: SeamScene[]): (SeamScene | null)[] | null => {
  try {
    if (!Array.isArray(scenes) || scenes.length < 2
      || scenes.length > MAX_SEAM_SCENES) return null;
    return scenes.map((sc) => snapshotScene(sc));
  } catch { return null; }
};

const isValidScene = (scene: unknown): scene is SeamScene => {
  if (typeof scene !== 'object' || scene === null) return false;
  const sc = scene as SeamScene;
  if (typeof sc.durationSec !== 'number' || !Number.isFinite(sc.durationSec)
    || sc.durationSec <= 0 || sc.durationSec > 3600) return false;
  if (typeof sc.visualSourceType !== 'string'
    || sc.visualSourceType.trim().length === 0
    || sc.visualSourceType.length > 60
    || seamUnsafeText(sc.visualSourceType)) return false;
  // Non-string / oversize / invisible / sensitive / claim cue or
  // voice line: seam unmeasured, never a throw (voiceoverLine:42
  // threw, batch44) and never cover/overlap credit (batch63).
  for (const f of ['soundCue', 'voiceoverLine'] as const) {
    const v = sc[f];
    if (v !== undefined && v !== null
      && (typeof v !== 'string' || v.length > 500
        || seamUnsafeText(v))) return false;
  }
  return true;
};

/**
 * A seam is an uncovered jump when both sides are the same kind of
 * talking-head shot (so the head visibly teleports), neither side is /
 * carries B-roll cover, and no audio-overlap cue smooths it.
 */
function seamIsUncoveredJump(prev: SeamScene, cur: SeamScene): boolean {
  if (!isTalkingHead(prev) || !isTalkingHead(cur)) return false;
  if (hasCoverVisual(prev) || hasCoverVisual(cur)) return false;
  if (hasOverlapCue(prev) || hasOverlapCue(cur)) return false;
  return true;
}

export function auditSeams(input: SeamScene[]): SeamIssue[] {
  const issues: SeamIssue[] = [];
  const scenes = snapshotScenes(input);
  if (!scenes) {
    // Disclosed unmeasured from the audit itself — an empty/single
    // list never audits clean [] (batch44 item 7).
    return [{
      seamIndex: 0,
      kind: 'unmeasured_seam',
      severity: 'warn',
      message:
        'seams unmeasured: fewer than 2 scenes (or corrupt/oversize scene list) — ' +
        'no seam was judged clean; a human must judge the cut.',
    }];
  }
  for (let i = 1; i < scenes.length; i++) {
    const prev = scenes[i - 1];
    const cur = scenes[i];
    if (!prev || !cur || !isValidScene(prev) || !isValidScene(cur)) {
      issues.push({
        seamIndex: i,
        kind: 'unmeasured_seam',
        severity: 'warn',
        message:
          `seam between scenes ${i} and ${i + 1} is unmeasured (corrupt duration or missing visual type): ` +
          'a human must judge the cut; no overlap was invented for it.',
      });
      continue;
    }
    if (!isKnownVisualType(prev) || !isKnownVisualType(cur)) {
      issues.push({
        seamIndex: i,
        kind: 'unknown_visual_type',
        severity: 'warn',
        message:
          `unknown visual source type at seam between scenes ${i} and ${i + 1} ` +
          `(${safeTypeLabel(prev.visualSourceType)} -> ${safeTypeLabel(cur.visualSourceType)}): needs human review, not a hard-cut pass.`,
      });
      continue;
    }
    if (!seamIsUncoveredJump(prev, cur)) continue;
    issues.push({
      seamIndex: i,
      kind: 'uncovered_talking_head_jump',
      severity: 'warn',
      message:
        `hard cut between talking-head scenes ${i} and ${i + 1} with no B-roll cover ` +
        'and no audio-overlap (J/L-cut) cue: the head will visibly jump. ' +
        'Overlap the voice across the seam and cover with B-roll, or approve the jump cut deliberately.',
    });
  }
  return issues;
}

/**
 * Overlap long enough to hide the cut, short enough not to eat a
 * word — and never invented past the scenes (batch32): corrupt or
 * non-positive durations get 0, and overlap is capped at half the
 * shorter scene instead of a fixed 0.3s longer than a tiny scene.
 */
function overlapFor(prev: SeamScene, cur: SeamScene): number {
  const shorter = Math.min(prev.durationSec, cur.durationSec);
  if (!Number.isFinite(shorter) || shorter <= 0) return 0;
  const wanted = Math.min(0.45, Math.max(0.15, shorter * 0.25));
  return Math.round(Math.min(wanted, shorter * 0.5) * 100) / 100;
}

export function seamPlan(input: SeamScene[]): SeamPlan[] {
  const plans: SeamPlan[] = [];
  const scenes = snapshotScenes(input);
  if (!scenes) {
    return [{
      seamIndex: 0,
      type: 'needs_review',
      audioOverlapSec: 0,
      reason:
        'seams unmeasured: fewer than 2 scenes (or corrupt/oversize scene list); ' +
        'no seam was judged hard_cut_ok and no overlap was invented',
    }];
  }
  for (let i = 1; i < scenes.length; i++) {
    const prev = scenes[i - 1];
    const cur = scenes[i];
    if (!prev || !cur || !isValidScene(prev) || !isValidScene(cur)) {
      plans.push({
        seamIndex: i,
        type: 'needs_review',
        audioOverlapSec: 0,
        reason:
          'scene duration or visual type at this seam is corrupt/unmeasured; ' +
          'a human must judge the cut and no overlap was invented',
      });
      continue;
    }
    if (!isKnownVisualType(prev) || !isKnownVisualType(cur)) {
      plans.push({
        seamIndex: i,
        type: 'needs_review',
        audioOverlapSec: 0,
        reason:
          `unknown visual source type at this seam (${safeTypeLabel(prev.visualSourceType)} -> ${safeTypeLabel(cur.visualSourceType)}); ` +
          'a human must judge whether the cut reads deliberate',
      });
      continue;
    }
    if (!seamIsUncoveredJump(prev, cur)) {
      const alreadyOverlaps = hasOverlapCue(prev) || hasOverlapCue(cur);
      plans.push({
        seamIndex: i,
        type: 'hard_cut_ok',
        audioOverlapSec: alreadyOverlaps ? overlapFor(prev, cur) : 0,
        reason: alreadyOverlaps
          ? 'audio-overlap cue already planned across this seam'
          : !isTalkingHead(prev) || !isTalkingHead(cur)
            ? 'visual source changes across the seam, so a hard cut reads as a deliberate shot change'
            : 'B-roll cover present at the seam',
      });
      continue;
    }
    const bothVoiced = Boolean(prev.voiceoverLine?.trim() && cur.voiceoverLine?.trim());
    if (bothVoiced) {
      plans.push({
        seamIndex: i,
        type: 'jl_overlap_broll',
        audioOverlapSec: overlapFor(prev, cur),
        reason:
          'same-source talking-head jump with voice on both sides: run the voice ' +
          'uninterrupted across the seam (J/L-cut) and lay B-roll over the visual jump',
      });
    } else {
      plans.push({
        seamIndex: i,
        type: 'needs_cover',
        audioOverlapSec: 0,
        reason:
          'same-source talking-head jump but no voice line on both sides to overlap: ' +
          'cover the seam with a B-roll/insert shot or reframe one side (punch-in) so the cut reads intentional',
      });
    }
  }
  return plans;
}

/**
 * Batch 33C production disclosure for seamPlan. The generation
 * pipeline (server/geminiPipeline.ts) calls seamPlan on the final
 * normalized scenes and records these lines in generationRepairs.
 * Honest scope: the plan is ADVISORY at generation time — nothing
 * is applied automatically. Batch 34 added a renderer apply path
 * (server/seamRenderApply.ts) that splices dry-verified seam
 * instructions only with explicit approval + a scene fingerprint
 * match at export; without that, a jl_overlap_broll / needs_cover /
 * needs_review seam is disclosed for the human approver, never
 * claimed as fixed. Unknown/corrupt seams stay needs_review
 * (batch32), never a hard-cut pass.
 */
export function seamPlanDisclosures(plans: SeamPlan[]): string[] {
  // Batch 63: a forged plan's type/reason/index/overlap were echoed
  // verbatim into disclosure lines. Only the real plan vocabulary
  // with sane numbers and clean reason text is disclosed; anything
  // else drops to the unmeasured line below.
  const PLAN_TYPES = ['jl_overlap_broll', 'hard_cut_ok', 'needs_cover', 'needs_review'];
  // Batch 95: snapshot plan fields getter-safely; a throwing
  // accessor drops that plan to the unmeasured line, no echo.
  let rawPlans: unknown[] = [];
  try { rawPlans = Array.isArray(plans) ? [...plans] : []; } catch { rawPlans = []; }
  const snapshots = rawPlans.map((pl) => {
    try {
      if (!pl || typeof pl !== 'object') return null;
      const r = pl as SeamPlan;
      return {
        seamIndex: r.seamIndex, type: r.type,
        audioOverlapSec: r.audioOverlapSec, reason: r.reason,
      } as SeamPlan;
    } catch { return null; }
  });
  const safePlans = snapshots
    .filter((pl): pl is SeamPlan => !!pl && typeof pl === 'object'
      && PLAN_TYPES.includes(pl.type)
      && Number.isInteger(pl.seamIndex) && pl.seamIndex >= 0 && pl.seamIndex <= 1000
      && typeof pl.audioOverlapSec === 'number'
      && Number.isFinite(pl.audioOverlapSec)
      && pl.audioOverlapSec >= 0 && pl.audioOverlapSec <= 5
      && typeof pl.reason === 'string' && pl.reason.length <= 500
      && !seamUnsafeText(pl.reason));
  if (safePlans.length === 0
    || (safePlans.length === 1 && safePlans[0].seamIndex === 0)) {
    return [
      'Seam plan (advisory, not rendered): seams unmeasured (fewer than 2 scenes or corrupt plan); no seam judged clean, no overlap invented.',
    ];
  }
  plans = safePlans;
  const lines: string[] = [];
  let hardCutOk = 0;
  for (const plan of plans) {
    if (plan.type === 'hard_cut_ok') {
      hardCutOk += 1;
      continue;
    }
    lines.push(
      `Seam plan (advisory, not rendered): seam between scenes ${plan.seamIndex} and ${plan.seamIndex + 1} ` +
        `is ${plan.type}` +
        (plan.audioOverlapSec > 0
          ? ` with recommended audio overlap ${plan.audioOverlapSec}s`
          : ' with no audio overlap') +
        ` — ${plan.reason}. The render does not apply this automatically (approved seam apply at export only); ` +
        'the human approver decides whether the cut ships as-is.',
    );
  }
  lines.push(
    `Seam plan summary (advisory, not rendered): ${plans.length} seam(s) planned, ` +
      `${hardCutOk} hard_cut_ok, ${plans.length - hardCutOk} needing cover/overlap/review. ` +
      'No seam was auto-fixed; approval gate unchanged.',
  );
  return lines;
}
