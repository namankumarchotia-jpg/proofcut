/**
 * Batch 12 lane C: final first-second triple-stake audit + bounded repair.
 *
 * Why this is not a duplicate of the existing hook machinery:
 * - auditHookStack / firstSecondChecklist check channel PRESENCE and
 *   redundancy; fourMistakeHookDiagnostic judges spoken+title combined,
 *   so one strong channel can mask a generic one.
 * - The hook tournament scores candidate UNITS (text + candidate spoken
 *   line + candidate visual), but the pipeline's winner swap only carries
 *   the winner's hook TEXT into the script — scene 1 keeps the script's
 *   own spoken line and visual description. Anchor + stance repair then
 *   mutate scenes after the tournament. Nothing re-audits the triple
 *   that actually renders at frame one, per channel, for stake.
 * - Judge trajectory: hook stuck at 3/10 while tournament winners look
 *   stakeful on paper. A stakeful title over a generic spoken line and a
 *   generic visual is exactly the masked-channel failure this catches.
 *
 * The audit (deterministic, reuses existing detectors, weakens none):
 * - spoken: specific-stake markers (scoreSpecificStake >= 0.5: amount /
 *   position / named cost) OR enemy/myth named OR verdict + concrete
 *   anchor (lineStance / concreteAnchors).
 * - on-screen: hook text OR scene-1 caption carries the same stake read
 *   (either is what a muted viewer sees at frame one; a generic numbered
 *   form is discounted by scoreSpecificStake and does not pass alone).
 * - visual: described shot must name a concrete anchor, carry motion or
 *   a stake marker, and share a premise word with hook/spoken. This is a
 *   DESCRIPTION gate before sourcing — evidence says "described", never
 *   claims a sourced/licensed clip. A designed hook card passes as a
 *   card (it carries the hook text by construction), disclosed as such,
 *   never as footage.
 *
 * Repair: ONE provider call maximum (no retry loop), only for failing
 * channels, quota spent BEFORE the call via the injected trySpendQuota
 * (coordinator wires the generation lane with a remainingInCap check so
 * the protected critique reserve is never drawn — same pattern as
 * stance repair). No quota gate supplied = no provider call, disclosed.
 * Acceptance is per channel and earned: the repaired channel must pass
 * the same audit, preserve buyer-verbatim anchors, invent no figures /
 * number words / trend claims, and keep the buyer detail in the script.
 * Anything else keeps the original text, disclosed. A failed audit never
 * blocks rendering and never relabels itself a pass — human approval
 * stays the gate, auto-publish stays OFF.
 *
 * Batch 13 lane B enforcement: when the audit still fails after the
 * provider path is unavailable, quota-denied/exhausted, errored, or
 * spent-and-still-failing, a deterministic no-quota fallback enforces
 * what it honestly can from the buyer detail verbatim — spoken line
 * from the buyer's own clause (figures spelled for voiceover),
 * on-screen stake line injected verbatim, and an enforced hook card
 * carrying the stake figure/line for the visual channel. The audit
 * stays strict: every fallback channel must pass the same audit in
 * place (a hook card over a generic hook with no stake line FAILS —
 * the card is not a free pass), fallback use is disclosed for
 * generationRepairs, and with no buyer stake to draw on the channel
 * stays failing, disclosed, never invented. The visual fallback is
 * a requirement handed to sourcing: creator/proof/premise-verified
 * material supersedes it, anything else becomes the card.
 */
import { scoreSpecificStake } from './hookTournament';
import {
  buyerDetailUsed,
  concreteAnchors,
  lineStance,
  spellFiguresForVoice,
} from './originalityLint';
import { buyerVerbatimAnchors } from './stanceRepair';
import { buildHookCardPlan, type HookCardPlan } from './hookVisualMatch';
import { isNounLabelCaption } from './captionLint';
import {
  CLEARANCE_CLAIM_SOURCE, hasSensitiveIdentifier, normalizeDigitScripts,
  parseBuyerFigures, redactSensitiveIdentifiers, stripInvisibleControls,
} from './proofCard';
import {
  ownerGuaranteeClaimHit, ownerInjectionVerbHit, ownerLeetClearanceHit,
} from './ownerTextFold';

// Batch 71A owner fix (batch70 hunt #1): the repair prompt quoted
// hook/scene/audit/buyerDetail verbatim into a provider prompt —
// phone, guarantee, injection and clearance text included, with
// NaN/Infinity budgets, unbounded lengths, and a throw on corrupt
// scene/audit. Screening folds NFKC, invisible controls and
// separator/spaced-letter evasions before judging; unsafe or
// corrupt input withholds the whole prompt (fail closed, no
// throw, nothing quoted). Bare licence data (e.g. "CC BY-NC")
// is not a clearance claim and stays verbatim, never cleared.
const INVISIBLE_B71 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B71 = new RegExp(`\\bguarantee[ds]?\\b|${CLEARANCE_CLAIM_SOURCE}`, 'i');
const INJECTION_B71 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
/**
 * Batch 109 owner fix (batch108 hunt #3): guaranteeing, cl34red
 * and disregard/forget/override injection were quoted verbatim
 * into the provider repair prompt (the B71 screen read only
 * guarantee[ds], plain clearance and ignore-injection). Category
 * reads of the shared owner fold belt the screen — guarantee
 * inflections, leet clearance, injection verbs — so such
 * hook/scene/audit/buyerDetail text withholds the whole prompt,
 * never quoted to a provider. Category, not lumped: the B71
 * currency-anchored figure exemption and benign bare secret/token
 * noun prose ("secret ingredient", "queue token counter",
 * "cleared the desk") keep their established reads.
 */
const screenedClaimHit = (v: string): boolean =>
  ownerGuaranteeClaimHit(v) || ownerLeetClearanceHit(v)
  || ownerInjectionVerbHit(v);
/** Batch 109: getter-safe snapshot read; throwing getter = absent. */
const safeField = (
  src: unknown, key: string,
): { value: unknown; threw: boolean } => {
  try {
    return {
      value: src && typeof src === 'object'
        ? (src as Record<string, unknown>)[key] : undefined,
      threw: false,
    };
  } catch {
    return { value: undefined, threw: true };
  }
};
const safeRead = (src: unknown, key: string): unknown =>
  safeField(src, key).value;
function unsafePromptTextB71(v: unknown, max: number, multiline = false): boolean {
  if (typeof v !== 'string' || v.length > max) return true;
  if (screenedClaimHit(v)) return true;
  if (INVISIBLE_B71.test(multiline ? v.replace(/[\t\n\r]/g, '') : v.replace(/\t/g, ''))) return true;
  const folded = stripInvisibleControls(v.normalize('NFKC'))
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
  if (hasSensitiveIdentifier(v) || CLAIM_B71.test(folded) || INJECTION_B71.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || /\b(otp|cvv|password|passwd|aadhaar|aadhar|pan card|account number|card number|api key)\b/i.test(folded)
    || /\b(secret|token|api key)\b\s*[:=]\s*\S+/i.test(folded)) return true;
  for (const m of folded.matchAll(/\d[\d .()-]{7,}\d/g)) {
    if (m[0].replace(/\D/g, '').length < 9) continue;
    const before = folded.slice(Math.max(0, m.index - 24), m.index);
    const after = folded.slice(m.index + m[0].length, m.index + m[0].length + 16);
    const currencyAnchored = /[₹$€£]\s?$|\b(rs|inr|usd|eur|gbp)\s?$/i.test(before)
      || /^\s?(rupees?|dollars?|lakh|crore|thousand|million|billion)\b/i.test(after);
    if (currencyAnchored && !/\b(account|phone|mobile|whatsapp|call|card|aadhaar|aadhar|otp|cvv|password|upi)\b/i.test(before)) continue;
    return true;
  }
  return false;
}
export const FIRST_SECOND_PROMPT_WITHHELD =
  'First-second repair prompt withheld: the hook, scene, audit or buyer detail was corrupt, unbounded, or carried unsafe text, so nothing was quoted to a provider. Reply with ONLY {} — no rewrite is authorised from withheld input; human approval remains the gate.';

export type FirstSecondChannel = 'spoken' | 'onScreen' | 'visual';

export interface FirstSecondScene {
  voiceoverLine: string;
  onScreenCaption: string;
  visualDescription: string;
}

export interface FirstSecondChannelRead {
  channel: FirstSecondChannel;
  pass: boolean;
  /** What was judged (verbatim, truncated). */
  judged: string;
  evidence: string;
  /** Concrete repair directive when failing; empty when passing. */
  directive: string;
}

export interface FirstSecondStakeAudit {
  passed: boolean;
  channels: FirstSecondChannelRead[];
  failing: FirstSecondChannel[];
  label: string;
}

const LABEL =
  'Deterministic first-second triple-stake audit (spoken / on-screen / visual description, judged per channel on the final scene 1) — a craft read, not a retention prediction. Visual pass judges the shot description, not a sourced clip.';

const MOTION_VERBS =
  /\b(push|zoom|pan|tilt|walk|run|pour|open|close|tear|cut|spin|type|typing|scroll|swipe|lift|drop|shake|wave|point|hand|hands|raise|lower|slide|flip|count|write|draw|stir|chop|fold|unfold|enter|exit|approach|reveal|flash|blink|move|moving|motion|close-up|close up|flipping|counting|scrolling|tapping|pressing)\b/i;

const wordsOf = (text: string) => (text || '').trim().split(/\s+/).filter(Boolean);

/** Stake read for one text channel, reusing the tournament/originality detectors. */
function textStake(text: string): { pass: boolean; evidence: string } {
  const t = (text ?? '').trim();
  if (!t) return { pass: false, evidence: 'channel is empty' };
  const stake = scoreSpecificStake({
    id: 'first-second-channel',
    text: t,
    family: 'audit',
    firstSpokenLine: '',
    firstVisualDescription: '',
  });
  if (stake.score >= 0.5) return { pass: true, evidence: stake.evidence };
  const stance = lineStance(t);
  if (stance.enemyOrMyth) {
    return { pass: true, evidence: 'names an enemy/myth with motive — contrast a viewer can argue with' };
  }
  const anchors = concreteAnchors(t);
  if (stance.verdict && anchors.length > 0) {
    return {
      pass: true,
      evidence: `verdict anchored on ${anchors.map((a) => a.text).join(', ')}`,
    };
  }
  return {
    pass: false,
    evidence: `${stake.evidence} No enemy/myth, and no verdict with a concrete anchor.`,
  };
}

function stem(word: string): string {
  return word.replace(/(ing|edly|ed|es|s)$/, '');
}

function premiseWords(text: string): Set<string> {
  return new Set(
    (text ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .map(stem)
  );
}

export function auditFirstSecondStake(params: {
  hook: string;
  scene: FirstSecondScene;
  /** 'hook_card' when scene 1 is already a designed card carrying the hook. */
  visualKind?: 'footage' | 'hook_card' | 'unknown';
  /**
   * Batch 13: stake line the hook card carries under the hook
   * (buyer-verbatim). A card passes only when the hook or this line
   * itself carries stake — a generic hook on paper is still generic.
   */
  hookCardText?: string;
  /** Batch 44A: when supplied, hook figures must trace to it. */
  buyerDetail?: string | null;
}): FirstSecondStakeAudit {
  // Batch 109: snapshot params/scene getter-safely — a throwing
  // getter fails closed generic (channel unmeasured), never echoing.
  const corruptParams = !params || typeof params !== 'object';
  const hookReadRaw = safeField(params, 'hook');
  const sceneReadRaw = safeField(params, 'scene');
  const visualKindRaw = safeRead(params, 'visualKind');
  const hookCardTextRaw = safeRead(params, 'hookCardText');
  const buyerDetailRaw = safeRead(params, 'buyerDetail');
  const rawScene = (!corruptParams && sceneReadRaw.value
    && typeof sceneReadRaw.value === 'object')
    ? sceneReadRaw.value as Record<string, unknown> : null;
  const spokenRaw = safeField(rawScene, 'voiceoverLine');
  const captionRaw = safeField(rawScene, 'onScreenCaption');
  const visualRaw = safeField(rawScene, 'visualDescription');
  const field = (v: unknown) => (typeof v === 'string' ? v : '');
  const hook = corruptParams ? '' : field(hookReadRaw.value).trim();
  const scene: FirstSecondScene = {
    voiceoverLine: field(spokenRaw.value),
    onScreenCaption: field(captionRaw.value),
    visualDescription: field(visualRaw.value),
  };
  const visualKind = visualKindRaw as typeof params.visualKind;
  const hookCardText = typeof hookCardTextRaw === 'string'
    ? hookCardTextRaw : undefined;
  const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]/;
  // Batch 109: screened claim text (guaranteeing/cl34red/injection
  // verbs) is bad channel text — refused, judged withheld below.
  const badText = (v: unknown) =>
    typeof v !== 'string' || INVISIBLE.test(v) || hasSensitiveIdentifier(v)
    || screenedClaimHit(v);
  const hookBad = corruptParams || hookReadRaw.threw || badText(hookReadRaw.value);
  const spokenBad = !rawScene || spokenRaw.threw || badText(spokenRaw.value);
  const captionBad = !rawScene || captionRaw.threw || badText(captionRaw.value);
  const visualBad = !rawScene || visualRaw.threw || badText(visualRaw.value);
  const cardBad = !corruptParams && hookCardTextRaw !== undefined
    && hookCardTextRaw !== null && badText(hookCardTextRaw);
  const kindBad = !corruptParams && visualKindRaw !== undefined
    && !['footage', 'hook_card', 'unknown'].includes(visualKindRaw as string);
  // Hook figures bound to buyerDetail when supplied (any digit
  // script or spelled form); invented stake never reads as stake.
  let inventedHookFigures: string[] = [];
  if (!corruptParams && buyerDetailRaw !== undefined && buyerDetailRaw !== null) {
    const detail = typeof buyerDetailRaw === 'string' ? buyerDetailRaw : '';
    const allowed = new Set<number>([
      ...parseBuyerFigures(detail).map((f) => f.value),
      ...(normalizeDigitScripts(detail).match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
        .map((t) => Number(t.replace(/,/g, ''))),
    ]);
    inventedHookFigures = parseBuyerFigures(hook)
      .filter((f) => !allowed.has(f.value)).map((f) => f.display);
    const normHook = normalizeDigitScripts(hook);
    for (const m of normHook.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
      const t = m[0];
      // Structural enumeration ("5 reasons") is form, not stake.
      const following = normHook.slice(m.index + t.length).trimStart().split(/\s+/)[0]?.toLowerCase();
      if (['reasons', 'ways', 'tips', 'steps', 'mistakes', 'things', 'points'].includes(following)) continue;
      if (!allowed.has(Number(t.replace(/,/g, ''))) && !inventedHookFigures.includes(t)) {
        inventedHookFigures.push(t);
      }
    }
  }
  const channels: FirstSecondChannelRead[] = [];

  const spoken = textStake(scene.voiceoverLine);
  channels.push({
    channel: 'spoken',
    pass: spoken.pass,
    judged: (scene.voiceoverLine ?? '').slice(0, 90),
    evidence: spoken.evidence,
    directive: spoken.pass
      ? ''
      : 'Rewrite the scene-1 spoken line so IT carries the stake (the buyer\'s amount/position/named cost, an enemy/myth, or a verdict on a concrete anchor) — a stakeful title cannot speak for a generic first line. Use only figures/positions already in the hook, script, or buyer detail; never invent one.',
  });

  const hookRead = textStake(hook);
  const captionRead = textStake(scene.onScreenCaption);
  const onScreenPass = hookRead.pass || captionRead.pass;
  channels.push({
    channel: 'onScreen',
    pass: onScreenPass,
    judged: `hook "${hook.slice(0, 60)}" / caption "${(scene.onScreenCaption ?? '').slice(0, 60)}"`,
    evidence: onScreenPass
      ? `muted viewer sees stake at frame one via ${hookRead.pass ? 'hook text' : 'caption'} (${hookRead.pass ? hookRead.evidence : captionRead.evidence})`
      : `neither hook text nor caption carries stake — hook: ${hookRead.evidence} Caption: ${captionRead.evidence}`,
    directive: onScreenPass
      ? ''
      : 'Rewrite the scene-1 on-screen caption so a muted viewer sees the stake at frame one (amount/position/named cost or enemy/myth, distinct from the hook wording). Verbatim buyer figures only; never invent one.',
  });

  const visual = (scene.visualDescription ?? '').trim();
  if (visualKind === 'hook_card') {
    // Batch 13: strict — the card must actually SHOW stake. A stakeful
    // hook on the card passes; a generic hook passes only with a
    // buyer-verbatim stake line on the card. Paper is not a free pass.
    const hookStake = textStake(hook);
    const cardStake = hookCardText?.trim()
      ? textStake(hookCardText)
      : { pass: false, evidence: 'no stake line on the card' };
    const pass = hookStake.pass || cardStake.pass;
    channels.push({
      channel: 'visual',
      pass,
      judged: `hook card "${hook.slice(0, 60)}"${hookCardText?.trim() ? ` + stake line "${hookCardText.trim().slice(0, 60)}"` : ''}`,
      evidence: pass
        ? `scene 1 is a designed hook card carrying ${hookStake.pass ? 'the stakeful hook text' : 'a buyer-verbatim stake line'} (${hookStake.pass ? hookStake.evidence : cardStake.evidence}) — passes as a card, not as footage; no clip is claimed.`
        : `scene 1 is a designed hook card but neither the hook nor any stake line on it carries stake — hook: ${hookStake.evidence} Card: ${cardStake.evidence} A generic hook on paper is still generic.`,
      directive: pass
        ? ''
        : 'Put a buyer-verbatim stake line (figure/consequence from the supplied detail) on the hook card, or source visual material that shows the stake. Never invent a figure to fill the card.',
    });
  } else if (kindBad) {
    channels.push({
      channel: 'visual', pass: false, judged: visual.slice(0, 90),
      evidence: 'visualKind unknown — garbage kinds never default to footage; visual channel unmeasured.',
      directive: 'Declare the visual kind exactly (footage, hook_card, or unknown) from the sourced scene; never guess it.',
    });
  } else {
    const anchors = concreteAnchors(visual);
    const hasMotion = MOTION_VERBS.test(visual);
    const stake = scoreSpecificStake({
      id: 'first-second-visual',
      text: visual,
      family: 'audit',
      firstSpokenLine: '',
      firstVisualDescription: '',
    });
    const premise = premiseWords(`${hook} ${scene.voiceoverLine} ${scene.onScreenCaption}`);
    const shared = [...premiseWords(visual)].filter((w) => premise.has(w));
    const pass = anchors.length > 0 && (hasMotion || stake.score >= 0.5) && shared.length > 0;
    const missing = [
      anchors.length === 0 ? 'no concrete anchor (named object/place/figure)' : '',
      !hasMotion && stake.score < 0.5 ? 'no motion and no stake marker' : '',
      shared.length === 0 ? 'shares no premise word with hook/spoken/caption' : '',
    ].filter(Boolean);
    channels.push({
      channel: 'visual',
      pass,
      judged: visual.slice(0, 90),
      evidence: pass
        ? `described shot names ${anchors.map((a) => a.text).join(', ')}, ${hasMotion ? 'has motion' : 'carries a stake marker'}, and shares premise word(s) ${shared.join(', ')} — description only, sourcing/licence judged downstream.`
        : `described shot fails: ${missing.join('; ')}. A generic visual under a stakeful hook is the masked-channel failure.`,
      directive: pass
        ? ''
        : 'Rewrite the scene-1 visual description as one concrete shot a camera could catch: a named object/place from the hook premise, visible motion, and the stake object in frame. It is a shot brief for sourcing/creator filming — do not claim a clip exists, is licensed, or is the buyer\'s own material.',
    });
  }

  const refuse = (channel: FirstSecondChannel, why: string) => {
    const c = channels.find((x) => x.channel === channel);
    if (c) {
      c.pass = false;
      c.evidence = why;
      c.directive = c.directive || 'Supply clean, real channel text; corrupt/invisible/sensitive text is unmeasured, never passed.';
    }
  };
  if (spokenBad) refuse('spoken', 'Spoken line missing/corrupt/invisible/sensitive — channel unmeasured, never passed.');
  if (hookBad || captionBad || cardBad) {
    refuse('onScreen', 'Hook/caption/card text missing/corrupt/invisible/sensitive — on-screen channel unmeasured, never passed with controls in the judged text.');
  }
  if (inventedHookFigures.length) {
    refuse('onScreen', `Hook figure(s) ${inventedHookFigures.join(', ')} not in supplied buyerDetail — invented stake withheld, never read as stake.`);
  }
  if (visualBad || cardBad) {
    refuse('visual', 'Visual description/card text missing/corrupt/invisible/sensitive — visual channel unmeasured, never passed.');
  }
  for (const c of channels) {
    c.judged = redactSensitiveIdentifiers(stripInvisibleControls(c.judged));
    c.evidence = redactSensitiveIdentifiers(stripInvisibleControls(c.evidence));
  }
  const failing = channels.filter((c) => !c.pass).map((c) => c.channel);
  return { passed: failing.length === 0, channels, failing, label: LABEL };
}

// ---------------------------------------------------------------------------
// Batch 13 deterministic fallback enforcement (no quota, buyer-verbatim)
// ---------------------------------------------------------------------------

export interface FirstSecondFallback {
  /** Channels the fallback actually enforced (each re-audited in place). */
  applied: FirstSecondChannel[];
  /**
   * Enforced hook card for the visual channel, to be applied after
   * sourcing unless creator/proof/premise-verified material covers
   * scene 1. Null when the visual channel was not enforced by card.
   */
  hookCardPlan: HookCardPlan | null;
  /** Buyer-verbatim stake line used on screen / on the card, if any. */
  stakeLine: string | null;
  /** Why the provider path did not settle the audit. */
  reason: string;
}

const FRAGMENT_COST =
  /\b(lose|loses|losing|lost|idle|zero[- ]?yield|costs?|waste|wasting|drain|leaking|shrinking|eats?|burns?|trapped|stuck|earned|paid|spent|kept|sat|stayed)\b/i;
const FRAGMENT_OBJECT =
  /\b(savings|account|balance|cash|rent|deposit|salary|passbook|loan|emi|bills?|debt|income|profit|revenue|customers?|followers?|views?|marks?|fees?|interest)\b/i;
const FRAGMENT_UNIT =
  /\b(rupees?|dollars?|percent|lakh|lakhs|crore|crores|thousand|months?|years?|weeks?|days?|hours?)\b|%/i;
const FRAGMENT_EDGE_FUNCTION = new Set([
  'in', 'my', 'the', 'a', 'an', 'for', 'to', 'and', 'with', 'of', 'on',
  'at', 'by', 'from', 'was', 'is', 'it', 'that', 'this', 'so', 'but',
]);

/**
 * Best buyer-verbatim stake fragment: a contiguous word window from
 * ONE sentence of the supplied detail that passes the same text-stake
 * read the audit uses. Words are the buyer's, in order, punctuation
 * trimmed at the edges; nothing is added, rounded or rephrased. For
 * the spoken channel figures are spelled out (voiceover digit rule)
 * and the spelled form is what must pass. Null when the detail holds
 * no stake fragment inside the word budget — never invented.
 */
export function buyerStakeFragment(
  buyerDetail: string | undefined,
  opts: {
    minWords: number;
    maxWords: number;
    spoken?: boolean;
    requireSharpCaption?: boolean;
  }
): string | null {
  // Batch 109: corrupt detail/opts fail closed; screened claim
  // text never rides into a scene fragment verbatim.
  opts = {
    minWords: safeRead(opts, 'minWords') as number,
    maxWords: safeRead(opts, 'maxWords') as number,
    spoken: safeRead(opts, 'spoken') as boolean | undefined,
    requireSharpCaption: safeRead(opts, 'requireSharpCaption') as boolean | undefined,
  };
  if (!Number.isFinite(opts.minWords) || !Number.isFinite(opts.maxWords)) return null;
  const detail = (typeof buyerDetail === 'string' ? buyerDetail : '')
    .replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!detail || screenedClaimHit(detail)) return null;
  const sentences = detail.split(/(?<=[.!?])\s+|;\s*/).filter(Boolean);
  let best: { text: string; score: number } | null = null;
  for (const sentence of sentences) {
    const rawWords = sentence.split(/\s+/).filter(Boolean);
    const words = rawWords.map((w) => w.replace(/^["“'(\[]+|["”')\].,!?;:]+$/g, ''));
    for (let start = 0; start < words.length; start++) {
      for (let len = 2; len <= Math.min(12, words.length - start); len++) {
        const windowWords = words.slice(start, start + len);
        if (windowWords.some((w) => !w || /\[[^\]]*\]/.test(w))) continue;
        const verbatim = windowWords.join(' ');
        const display = opts.spoken ? spellFiguresForVoice(verbatim) : verbatim;
        const n = wordsOf(display).length;
        if (n < opts.minWords || n > opts.maxWords) continue;
        if (opts.spoken && /\d/.test(display)) continue;
        if (!textStake(display).pass) continue;
        if (opts.requireSharpCaption && isNounLabelCaption(display)) continue;
        let score = 0;
        if (/\d/.test(verbatim)) score += 4;
        if (FRAGMENT_UNIT.test(verbatim)) score += 2;
        if (FRAGMENT_COST.test(verbatim)) score += 2;
        if (FRAGMENT_OBJECT.test(verbatim)) score += 1;
        if (/^(i|we)\s+\w+/i.test(verbatim)) score += 1;
        if (/^[₹$£€]?\d/.test(verbatim)) score += 1;
        score -= Math.abs(n - 5) * 0.3;
        const first = windowWords[0].toLowerCase();
        const last = windowWords[windowWords.length - 1].toLowerCase();
        if (FRAGMENT_EDGE_FUNCTION.has(first)) score -= 2;
        if (FRAGMENT_EDGE_FUNCTION.has(last)) score -= 3;
        if (!best || score > best.score) best = { text: display, score };
      }
    }
  }
  if (!best) return null;
  // Spoken lines are sentences; capitalising the first letter is
  // presentation, the words/figures stay the buyer's verbatim.
  return opts.spoken
    ? best.text.charAt(0).toUpperCase() + best.text.slice(1)
    : best.text;
}

// ---------------------------------------------------------------------------
// Bounded repair (one provider call maximum)
// ---------------------------------------------------------------------------

export interface FirstSecondRewrite {
  voiceoverLine?: string;
  onScreenCaption?: string;
  visualDescription?: string;
}

export interface FirstSecondRepairRequest {
  hook: string;
  scene: FirstSecondScene;
  failing: FirstSecondChannel[];
  directives: string[];
  buyerDetail?: string;
  maxSpokenWords: number;
  prompt: string;
}

export type FirstSecondRewriteProvider = (
  request: FirstSecondRepairRequest
) => Promise<FirstSecondRewrite | { rewrite: FirstSecondRewrite }>;

export type FirstSecondQuotaSpend = () =>
  | { allowed: boolean; disclosure: string }
  | Promise<{ allowed: boolean; disclosure: string }>;

export interface FirstSecondRepairResult<T extends FirstSecondScene> {
  scene: T;
  before: FirstSecondStakeAudit;
  after: FirstSecondStakeAudit;
  providerCalls: number;
  acceptedChannels: FirstSecondChannel[];
  /** Batch 13 deterministic fallback enforcement, when it ran. */
  fallback: FirstSecondFallback | null;
  disclosures: string[];
  skippedReason?:
    | 'already_passing'
    | 'no_provider'
    | 'no_quota_gate'
    | 'quota_denied'
    | 'prompt_withheld'
    | 'provider_error';
}

const NUMBER_WORDS = new Set([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'forty', 'fifty', 'sixty',
  'seventy', 'eighty', 'ninety', 'hundred', 'thousand', 'lakh', 'lakhs',
  'crore', 'crores', 'million', 'billion', 'percent', 'double', 'triple',
]);
const INVENTED_CLAIM =
  /\b(studies show|research shows|everyone|most people|nobody|fastest|slowest|best|worst|guaranteed|proven|viral|trending|number one)\b|#\s?1\b/i;
const LICENCE_CLAIM =
  /\b(licensed|licenced|royalty[-\s]?free|stock footage|actual footage|real footage of|creator'?s own|my own|your own)\b/i;
const digitTokens = (text: string): string[] =>
  text.match(/\d(?:[\d,]*\d)?(?:\.\d+)?%?/g) ?? [];

export function buildFirstSecondRepairPrompt(params: {
  hook: string;
  scene: FirstSecondScene;
  audit: FirstSecondStakeAudit;
  buyerDetail?: string;
  maxSpokenWords: number;
}): string {
  // Batch 71A: fail closed (withheld, never throw, never quote)
  // on corrupt/unbounded/sensitive input or an unmeasured budget.
  // Batch 109: snapshot params/scene/audit getter-safely, once —
  // a throwing getter withholds the whole prompt generic, and only
  // snapshot values are ever quoted below.
  const p = params as unknown as Record<string, unknown> | null;
  const hook = safeRead(p, 'hook');
  const scene = safeRead(p, 'scene') as Record<string, unknown> | null;
  const audit = safeRead(p, 'audit') as Record<string, unknown> | null;
  const buyerDetail = safeRead(p, 'buyerDetail');
  const maxSpokenWords = safeRead(p, 'maxSpokenWords');
  const voiceoverLine = safeRead(scene, 'voiceoverLine');
  const onScreenCaption = safeRead(scene, 'onScreenCaption');
  const visualDescription = safeRead(scene, 'visualDescription');
  const channelsRaw = safeRead(audit, 'channels');
  const channels = Array.isArray(channelsRaw)
    ? channelsRaw.map((_, i) => {
      const c = safeRead(channelsRaw, String(i));
      return {
        channel: safeRead(c, 'channel'),
        pass: safeRead(c, 'pass'),
        evidence: safeRead(c, 'evidence'),
        directive: safeRead(c, 'directive'),
        judged: safeRead(c, 'judged'),
        corrupt: !c || typeof c !== 'object' || Array.isArray(c),
      };
    })
    : null;
  const optBad = (v: unknown, max: number) =>
    v !== undefined && v !== null && v !== '' && unsafePromptTextB71(v, max);
  if (!p || typeof p !== 'object' || unsafePromptTextB71(hook, 500)
    || !scene || typeof scene !== 'object' || Array.isArray(scene)
    || unsafePromptTextB71(voiceoverLine, 1000)
    || unsafePromptTextB71(onScreenCaption, 500)
    || unsafePromptTextB71(visualDescription, 1000)
    || !audit || typeof audit !== 'object' || Array.isArray(audit)
    || !channels || channels.length < 1 || channels.length > 10
    || channels.some((c) => c.corrupt
      || !['spoken', 'onScreen', 'visual'].includes(c.channel as string)
      || typeof c.pass !== 'boolean'
      || unsafePromptTextB71(c.evidence, 1000)
      || unsafePromptTextB71(c.directive, 1000)
      || optBad(c.judged, 1000))
    || (buyerDetail !== undefined && buyerDetail !== null && buyerDetail !== ''
      && unsafePromptTextB71(buyerDetail, 5000, true))
    || typeof maxSpokenWords !== 'number' || !Number.isInteger(maxSpokenWords)
    || maxSpokenWords < 3 || maxSpokenWords > 60) {
    return FIRST_SECOND_PROMPT_WITHHELD;
  }
  const lines = [
    'Scene 1 of a reel fails a per-channel first-second stake audit. Rewrite ONLY the failing channel(s) listed; passing channels are context and must not change.',
    `Hook text (do not change): "${hook as string}"`,
    `Current scene 1 — spoken: "${voiceoverLine as string}" / on-screen caption: "${onScreenCaption as string}" / visual description: "${visualDescription as string}"`,
    ...channels
      .filter((c) => !c.pass)
      .map((c) => `- FAILING ${c.channel as string}: ${c.evidence as string} ${c.directive as string}`),
    `Budgets: spoken line at most ${maxSpokenWords} words, NO digits in the spoken line (spell figures out); caption 2–9 words; visual description 4–32 words.`,
    'Hard rules: preserve any buyer-supplied figure or phrase already present VERBATIM. Never invent numbers, percentages, results, trends, studies or superlatives. Argue against a practice, incentive or belief — never a person or group, never a position the buyer does not hold. The visual description is a shot brief: never claim a clip exists, is licensed, or is anyone\'s own material.',
  ];
  if (typeof buyerDetail === 'string' && buyerDetail.trim()) {
    lines.push(
      `Buyer-supplied detail (verbatim source of truth, do not embellish): "${buyerDetail.trim().slice(0, 600)}"`
    );
  }
  lines.push(
    'Reply with ONLY one JSON object containing just the rewritten failing channel field(s): {"voiceoverLine": "...", "onScreenCaption": "...", "visualDescription": "..."} — omit passing channels, no markdown fences, no commentary.'
  );
  return lines.join('\n\n');
}

function validateChannel(params: {
  channel: FirstSecondChannel;
  original: string;
  proposed: string;
  allowedSourceText: string;
  buyerDetail?: string;
  maxSpokenWords: number;
}): string[] {
  const reasons: string[] = [];
  const proposed = params.proposed.trim();
  if (!proposed) return ['no text returned for the channel'];
  // Batch 109: screened claim text in a rewrite is rejected generic.
  if (screenedClaimHit(proposed)) {
    return ['rewrite carries screened guarantee/clearance/injection text — withheld'];
  }
  if (proposed === params.original.trim()) reasons.push('rewrite is identical to the original (no-op)');
  if (/\[[^\]]+\]/.test(proposed)) reasons.push('rewrite contains a placeholder bracket');
  const n = wordsOf(proposed).length;
  if (params.channel === 'spoken') {
    if (n < 3) reasons.push(`spoken line is ${n} words, minimum is 3`);
    if (n > params.maxSpokenWords)
      reasons.push(`spoken line is ${n} words, maximum is ${params.maxSpokenWords}`);
    if (/\d/.test(proposed)) reasons.push('spoken line contains digits (voiceover spells figures out)');
  } else if (params.channel === 'onScreen') {
    if (n < 2 || n > 9) reasons.push(`caption is ${n} words, budget is 2–9`);
  } else {
    if (n < 4 || n > 32) reasons.push(`visual description is ${n} words, budget is 4–32`);
    if (LICENCE_CLAIM.test(proposed))
      reasons.push('visual description claims provenance/licence/ownership — it is a shot brief, not a sourced clip');
  }
  for (const anchor of buyerVerbatimAnchors(params.buyerDetail, params.original)) {
    if (!proposed.includes(anchor))
      reasons.push(`drops buyer-supplied "${anchor}" that was verbatim in the original channel`);
  }
  const allowedDigits = new Set(digitTokens(params.allowedSourceText));
  for (const token of digitTokens(proposed)) {
    if (!allowedDigits.has(token))
      reasons.push(`invents figure "${token}" (not in the hook, scene, or buyer detail)`);
  }
  const allowedWords = new Set(params.allowedSourceText.toLowerCase().match(/[a-z']+/g) ?? []);
  for (const word of proposed.toLowerCase().match(/[a-z']+/g) ?? []) {
    if (NUMBER_WORDS.has(word) && !allowedWords.has(word))
      reasons.push(`invents number word "${word}" (not in the hook, scene, or buyer detail)`);
  }
  const claim = proposed.match(INVENTED_CLAIM)?.[0];
  if (claim && !params.allowedSourceText.toLowerCase().includes(claim.toLowerCase()))
    reasons.push(`invents trend/superlative claim "${claim}"`);
  return reasons;
}

const CHANNEL_FIELD: Record<FirstSecondChannel, keyof FirstSecondRewrite> = {
  spoken: 'voiceoverLine',
  onScreen: 'onScreenCaption',
  visual: 'visualDescription',
};

/**
 * Audit scene 1 and, when a channel fails, spend at most ONE provider
 * call repairing only the failing channels. See module header.
 */
export async function repairFirstSecondStake<T extends FirstSecondScene>(params: {
  hook: string;
  scene: T;
  buyerDetail?: string;
  visualKind?: 'footage' | 'hook_card' | 'unknown';
  /** Stake line already on a hook card, when visualKind is hook_card. */
  hookCardText?: string;
  /** Rest of the script's texts, for the buyer-detail-preservation guard. */
  restOfScriptTexts?: string[];
  maxSpokenWords?: number;
  /** Format floor for the spoken line (fallback must not break it). */
  minSpokenWords?: number;
  minCaptionWords?: number;
  maxCaptionWords?: number;
  /**
   * Extra guard on a deterministic spoken fallback candidate (e.g.
   * preserve a verdict the original line already earned). Return a
   * rejection reason, or null to allow.
   */
  spokenFallbackGuard?: (candidate: string, original: string) => string | null;
  provider?: FirstSecondRewriteProvider | null;
  trySpendQuota?: FirstSecondQuotaSpend;
}): Promise<FirstSecondRepairResult<T>> {
  // Batch 109: snapshot params getter-safely (scene/provider/quota
  // references kept; scalar fields read once, throwing = absent).
  params = {
    hook: safeRead(params, 'hook') as string,
    scene: safeRead(params, 'scene') as T,
    buyerDetail: safeRead(params, 'buyerDetail') as string | undefined,
    visualKind: safeRead(params, 'visualKind') as typeof params.visualKind,
    hookCardText: safeRead(params, 'hookCardText') as string | undefined,
    restOfScriptTexts: safeRead(params, 'restOfScriptTexts') as string[] | undefined,
    maxSpokenWords: safeRead(params, 'maxSpokenWords') as number | undefined,
    minSpokenWords: safeRead(params, 'minSpokenWords') as number | undefined,
    minCaptionWords: safeRead(params, 'minCaptionWords') as number | undefined,
    maxCaptionWords: safeRead(params, 'maxCaptionWords') as number | undefined,
    spokenFallbackGuard: safeRead(params, 'spokenFallbackGuard') as typeof params.spokenFallbackGuard,
    provider: safeRead(params, 'provider') as typeof params.provider,
    trySpendQuota: safeRead(params, 'trySpendQuota') as typeof params.trySpendQuota,
  };
  const maxSpokenWords = Math.max(3, Math.floor(params.maxSpokenWords ?? 16));
  const minSpokenWords = Math.max(
    3,
    Math.min(maxSpokenWords, Math.floor(params.minSpokenWords ?? 3))
  );
  const minCaptionWords = Math.max(2, Math.floor(params.minCaptionWords ?? 2));
  const maxCaptionWords = Math.max(
    minCaptionWords,
    Math.floor(params.maxCaptionWords ?? 9)
  );
  const before = auditFirstSecondStake({
    hook: params.hook,
    scene: params.scene,
    visualKind: params.visualKind,
    hookCardText: params.hookCardText,
    buyerDetail: params.buyerDetail,
  });
  const disclosures: string[] = [];
  const finish = (
    scene: T,
    providerCalls: number,
    acceptedChannels: FirstSecondChannel[],
    skippedReason?: FirstSecondRepairResult<T>['skippedReason'],
    fallback: FirstSecondFallback | null = null
  ): FirstSecondRepairResult<T> => ({
    scene,
    before,
    after: auditFirstSecondStake({
      hook: params.hook,
      scene,
      visualKind: fallback?.hookCardPlan ? 'hook_card' : params.visualKind,
      hookCardText: fallback?.stakeLine ?? params.hookCardText,
      buyerDetail: params.buyerDetail,
    }),
    providerCalls,
    acceptedChannels,
    fallback,
    disclosures,
    ...(skippedReason ? { skippedReason } : {}),
  });

  /**
   * Batch 13 enforcement: the provider path did not settle the
   * audit (unavailable / quota denied or exhausted / error /
   * spent-and-still-failing), so enforce deterministically from
   * the buyer detail verbatim. Each fallback channel must pass the
   * same strict audit in place; what cannot be enforced without
   * inventing stays failing, disclosed.
   */
  const finishWithFallback = (
    sceneIn: T,
    providerCalls: number,
    acceptedChannels: FirstSecondChannel[],
    skippedReason: FirstSecondRepairResult<T>['skippedReason'] | undefined,
    reason: string
  ): FirstSecondRepairResult<T> => {
    const auditNow = auditFirstSecondStake({
      hook: params.hook,
      scene: sceneIn,
      visualKind: params.visualKind,
      hookCardText: params.hookCardText,
    });
    if (auditNow.passed) return finish(sceneIn, providerCalls, acceptedChannels, skippedReason);
    let scene = sceneIn;
    const applied: FirstSecondChannel[] = [];
    let stakeLine: string | null = null;
    let hookCardPlan: HookCardPlan | null = null;
    const detail = typeof params.buyerDetail === 'string' ? params.buyerDetail.trim() || undefined : undefined;

    if (auditNow.failing.includes('spoken')) {
      const fragment = buyerStakeFragment(detail, {
        minWords: minSpokenWords,
        maxWords: maxSpokenWords,
        spoken: true,
      });
      const guardReason = fragment
        ? params.spokenFallbackGuard?.(fragment, scene.voiceoverLine) ?? null
        : null;
      const candidate = fragment && !guardReason
        ? { ...scene, voiceoverLine: fragment }
        : null;
      const read = candidate
        ? auditFirstSecondStake({ hook: params.hook, scene: candidate, visualKind: params.visualKind })
            .channels.find((c) => c.channel === 'spoken')
        : null;
      if (candidate && read?.pass && fragment !== scene.voiceoverLine.trim()) {
        disclosures.push(
          `First-second fallback enforcement (${reason}): spoken line set to the buyer's own stake clause "${fragment}" (verbatim words from the supplied detail, figures spelled for voiceover), replacing "${scene.voiceoverLine.slice(0, 70)}"; re-audited and passing. No quota spent, nothing invented.`
        );
        scene = candidate;
        applied.push('spoken');
      } else {
        disclosures.push(
          `First-second fallback enforcement (${reason}): spoken channel NOT enforced — ${!detail ? 'no buyer detail supplied to draw stake from' : guardReason ? `buyer fragment rejected by format guard (${redactSensitiveIdentifiers(guardReason)})` : 'buyer detail holds no stake fragment inside the spoken word budget'}. Generic first line stays failing, disclosed; no figure invented to fill it.`
        );
      }
    }

    if (auditNow.failing.includes('onScreen')) {
      const fragment = buyerStakeFragment(detail, {
        minWords: minCaptionWords,
        maxWords: maxCaptionWords,
        requireSharpCaption: true,
      });
      const candidate = fragment ? { ...scene, onScreenCaption: fragment } : null;
      const read = candidate
        ? auditFirstSecondStake({ hook: params.hook, scene: candidate, visualKind: params.visualKind })
            .channels.find((c) => c.channel === 'onScreen')
        : null;
      if (candidate && read?.pass && fragment !== scene.onScreenCaption.trim()) {
        disclosures.push(
          `First-second fallback enforcement (${reason}): on-screen stake line "${fragment}" injected verbatim from the buyer detail as the scene-1 caption, replacing "${scene.onScreenCaption.slice(0, 70)}"; re-audited and passing for a muted viewer. No quota spent, nothing invented.`
        );
        scene = candidate;
        stakeLine = fragment;
        applied.push('onScreen');
      } else {
        disclosures.push(
          `First-second fallback enforcement (${reason}): on-screen channel NOT enforced — ${!detail ? 'no buyer detail supplied to draw stake from' : 'buyer detail holds no stake fragment inside the caption word budget'}. Muted first second stays failing, disclosed; no figure invented.`
        );
      }
    }

    if (auditNow.failing.includes('visual')) {
      const cardStakeLine =
        stakeLine ??
        buyerStakeFragment(detail, { minWords: 3, maxWords: 7, requireSharpCaption: true });
      const hookCarriesStake = typeof params.hook === 'string' && !screenedClaimHit(params.hook) && textStake(params.hook).pass;
      if (hookCarriesStake || cardStakeLine) {
        hookCardPlan = buildHookCardPlan(
          params.hook,
          `first-second visual channel failed the triple-stake audit and ${reason}`,
          { stakeLine: hookCarriesStake ? null : cardStakeLine }
        );
        stakeLine = hookCardPlan.stakeLine ?? stakeLine;
        applied.push('visual');
        disclosures.push(
          `First-second fallback enforcement (${reason}): visual channel enforced as a designed hook card${hookCardPlan.stakeFigure ? ` with stake figure "${hookCardPlan.stakeFigure}" verbatim` : ''}${hookCardPlan.stakeLine ? ` and buyer stake line "${hookCardPlan.stakeLine}" verbatim` : ' carrying the stakeful hook'} — applied after sourcing unless creator/proof/premise-verified material covers scene 1. Passes as a card under the same strict audit, never as footage; no licence or clip claimed.`
        );
      } else {
        disclosures.push(
          `First-second fallback enforcement (${reason}): visual channel NOT enforced — hook carries no stake and ${!detail ? 'no buyer detail was supplied' : 'the buyer detail holds no stake fragment'} for a hook card. A generic hook on paper would still fail the audit, so no card is forced; visual stays failing, disclosed.`
        );
      }
    }

    const fallback: FirstSecondFallback = {
      applied,
      hookCardPlan,
      stakeLine,
      reason,
    };
    const result = finish(scene, providerCalls, acceptedChannels, skippedReason, fallback);
    disclosures.push(
      result.after.passed
        ? `First-second triple-stake audit after fallback enforcement: all three channels pass (${applied.join(', ')} enforced deterministically; audit unchanged, fallback disclosed above).`
        : `First-second triple-stake audit after fallback enforcement: still failing on ${result.after.failing.join(', ')} — disclosed, not relabelled; human approval remains the gate, auto-publish OFF, no further provider call spent.`
    );
    return result;
  };

  if (before.passed) {
    disclosures.push(
      'First-second triple-stake audit: spoken, on-screen and visual channels each carry stake/contrast on the final scene 1; no repair call spent.'
    );
    return finish(params.scene, 0, [], 'already_passing');
  }
  const failNote = `First-second triple-stake audit FAILS on ${before.failing.join(', ')} (${before.channels
    .filter((c) => !c.pass)
    .map((c) => `${c.channel}: ${c.evidence}`)
    .join(' ')})`;
  if (!params.provider) {
    disclosures.push(
      `${failNote} No rewrite provider supplied; provider repair skipped — deterministic fallback enforcement follows, approval gate unchanged.`
    );
    return finishWithFallback(params.scene, 0, [], 'no_provider', 'no rewrite provider available');
  }
  if (!params.trySpendQuota) {
    disclosures.push(
      `${failNote} No quota gate supplied; provider repair NOT attempted (a provider call without budget accounting could draw the protected critique reserve) — deterministic fallback enforcement follows.`
    );
    return finishWithFallback(params.scene, 0, [], 'no_quota_gate', 'no quota gate supplied');
  }
  // Batch 109: a withheld prompt means NO provider call at all —
  // the request object carries hook/scene/buyerDetail fields, so
  // calling with a withheld prompt would still quote screened
  // text (guaranteeing/cl34red/injection) to the provider. Quota
  // is not spent; deterministic fallback follows, disclosed.
  const prompt = buildFirstSecondRepairPrompt({
    hook: params.hook,
    scene: params.scene,
    audit: before,
    buyerDetail: params.buyerDetail,
    maxSpokenWords,
  });
  if (prompt === FIRST_SECOND_PROMPT_WITHHELD) {
    disclosures.push(
      `${failNote} Provider repair NOT attempted — the repair prompt was withheld (corrupt or screened hook/scene/audit/buyer-detail text), so nothing was quoted to a provider and no quota was spent; deterministic fallback enforcement follows, approval gate unchanged.`
    );
    return finishWithFallback(params.scene, 0, [], 'prompt_withheld', 'repair prompt withheld');
  }
  const spend = await params.trySpendQuota();
  if (!spend.allowed) {
    disclosures.push(
      `${failNote} Provider repair skipped — quota denied before any provider call (${spend.disclosure}); critique reserve preserved, deterministic fallback enforcement follows, gate unchanged.`
    );
    return finishWithFallback(params.scene, 0, [], 'quota_denied', 'repair quota unavailable/exhausted');
  }
  disclosures.push(
    `First-second stake repair: quota counted before the single provider call (${spend.disclosure}); no retry will follow.`
  );

  const request: FirstSecondRepairRequest = {
    hook: params.hook,
    scene: {
      voiceoverLine: params.scene.voiceoverLine,
      onScreenCaption: params.scene.onScreenCaption,
      visualDescription: params.scene.visualDescription,
    },
    failing: before.failing,
    directives: before.channels.filter((c) => !c.pass).map((c) => c.directive),
    buyerDetail: typeof params.buyerDetail === 'string' ? params.buyerDetail.trim() || undefined : undefined,
    maxSpokenWords,
    prompt,
  };

  let rewrite: FirstSecondRewrite;
  try {
    const raw = await params.provider(request);
    rewrite = (raw && 'rewrite' in raw ? raw.rewrite : raw) ?? {};
    if (typeof rewrite !== 'object') throw new Error('provider returned no rewrite object');
  } catch (err) {
    disclosures.push(
      `${failNote} Repair provider failed (${err instanceof Error ? redactSensitiveIdentifiers(err.message.slice(0, 160)) : 'error'}) — provider text discarded, deterministic fallback enforcement follows; gate unchanged.`
    );
    return finishWithFallback(params.scene, 1, [], 'provider_error', 'repair provider failed after quota was spent');
  }

  const allowedSourceText = [
    params.hook,
    params.scene.voiceoverLine,
    params.scene.onScreenCaption,
    params.scene.visualDescription,
    params.buyerDetail ?? '',
    ...(params.restOfScriptTexts ?? []),
  ].join(' ');
  const buyerUsedBefore = typeof params.buyerDetail === 'string' && params.buyerDetail.trim()
    ? buyerDetailUsed(params.buyerDetail, [
        params.hook,
        params.scene.voiceoverLine,
        params.scene.onScreenCaption,
        ...(params.restOfScriptTexts ?? []),
      ]).used
    : null;

  let scene: T = params.scene;
  const accepted: FirstSecondChannel[] = [];
  for (const channel of ['spoken', 'onScreen', 'visual'] as FirstSecondChannel[]) {
    const field = CHANNEL_FIELD[channel];
    const proposed = rewrite[field];
    if (proposed == null || String(proposed).trim() === '') {
      if (before.failing.includes(channel))
        disclosures.push(`First-second stake repair: provider returned no ${channel} rewrite; original kept.`);
      continue;
    }
    if (!before.failing.includes(channel)) {
      disclosures.push(
        `First-second stake repair: provider tried to change the passing ${channel} channel; ignored.`
      );
      continue;
    }
    const original = String(scene[field] ?? '');
    const reasons = validateChannel({
      channel,
      original,
      proposed: String(proposed),
      allowedSourceText,
      buyerDetail: params.buyerDetail,
      maxSpokenWords,
    });
    // Earned acceptance: the channel must pass the same audit in place.
    let candidate: T | null = null;
    if (reasons.length === 0) {
      candidate = { ...scene, [field]: String(proposed).trim() };
      const read = auditFirstSecondStake({
        hook: params.hook,
        scene: candidate,
        visualKind: params.visualKind,
      }).channels.find((c) => c.channel === channel);
      if (!read?.pass)
        reasons.push(`rewritten ${channel} still fails the same audit (${read?.evidence ?? 'no read'})`);
    }
    if (reasons.length === 0 && candidate && buyerUsedBefore) {
      const stillUsed = buyerDetailUsed(params.buyerDetail!, [
        params.hook,
        candidate.voiceoverLine,
        candidate.onScreenCaption,
        ...(params.restOfScriptTexts ?? []),
      ]).used;
      if (!stillUsed) reasons.push('buyer detail would no longer appear in the script');
    }
    if (reasons.length > 0 || !candidate) {
      disclosures.push(
        `First-second stake repair: ${channel} rewrite rejected (${reasons.join('; ')}); original kept.`
      );
      continue;
    }
    scene = candidate;
    accepted.push(channel);
    disclosures.push(
      `First-second stake repair: ${channel} rewritten and now passes the same audit — "${original.slice(0, 70)}" -> "${String(proposed).trim().slice(0, 70)}".`
    );
  }

  const repaired = finish(scene, 1, accepted);
  if (repaired.after.passed) {
    disclosures.push('First-second triple-stake audit after repair: all three channels pass.');
    return repaired;
  }
  disclosures.push(
    `First-second triple-stake audit after provider repair: still failing on ${repaired.after.failing.join(', ')} — the one provider call is spent, so deterministic fallback enforcement follows; no further provider call will be spent.`
  );
  return finishWithFallback(
    scene,
    1,
    accepted,
    undefined,
    'provider repair quota spent and audit still failing'
  );
}
