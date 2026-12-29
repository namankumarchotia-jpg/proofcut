/**
 * Hook/originality gate (19 Dec 2026 panel fix).
 *
 * Panel evidence: hook 3/3, originality 3/2 — "5 ways 40,000 rupees
 * trap" and "5 squat ruining gains" read as generic templates, premise
 * 0/10 scenes, text cards = slideshow. Two deterministic gates:
 *
 * 1. Stance-specific originality: a generic list/numbered-harm hook
 *    form is generic. 20 Dec 2026 panel: "5 reasons 40,000 rupees
 *    rot" and "5 ways 30 squats go wrong" survived the 19 Dec gate
 *    through its single-rescue loopholes — a buyer-traced figure, a
 *    stance word, OR a mechanism word each rescued the template on
 *    its own. Tightened: NONE of those alone rescues a numbered-list
 *    form any more. The only exception is narrow and conjunctive —
 *    BOTH, inside the hook title itself (not the spoken line):
 *    (a) a truly specific mechanism: a named process phrase/term
 *        paired with a causal verb saying what it does (a bare topic
 *        label — "inflation", "rot", "go wrong" — is not a
 *        mechanism), and
 *    (b) a buyer-traced stake: a figure beyond the list count whose
 *        value the buyer supplied AND whose unit/object word is the
 *        buyer's own (or a currency/% unit) — a coincidentally equal
 *        number, a bracket placeholder, or a figure only in the
 *        spoken line does not count.
 *    Stance words never rescue the numbered form; they still count
 *    as specificity on a non-generic hook. Nothing here invents a
 *    stance/figure/mechanism; a generic verdict is a rewrite /
 *    needs-buyer-input signal.
 * 2. Material-first hook: scene 1 (first ~2s) must use sourced
 *    material (creator / premise / stock / proof card) when the reel
 *    has any. A text-card hook while later scenes hold sourced
 *    material blocks agency approval; with no sourced material
 *    anywhere it is a disclosed fallback + warning, never silently
 *    presented as material. Licence status is untouched — material
 *    presence is not a rights clearance.
 *
 * Pure and deterministic: no I/O, no provider calls, no quota.
 * Evidence strings never echo buyer-detail text.
 */

// ---------------------------------------------------------------------------
// 1. Generic hook form vs stance-specific rescue
// ---------------------------------------------------------------------------

export type GenericHookForm = 'generic_list' | 'numbered_harm';

export interface HookOriginalityAssessment {
  /** Generic numbered form without the narrow conjunctive exception. */
  generic: boolean;
  form: GenericHookForm | null;
  /**
   * Numbered form: true only when BOTH exception halves are present
   * in the hook itself. Non-generic form: stance/mechanism/traced
   * figure detected (informational — the form alone already passes).
   */
  stanceSpecific: boolean;
  /** Exception halves that fired together (empty when not rescued). */
  rescues: string[];
  /** Specific mechanism (named process + causal verb) in the hook. */
  mechanismSpecific: boolean;
  /** Buyer-traced figure+unit/object stake in the hook itself. */
  buyerTracedStake: boolean;
  evidence: string;
  repair: string;
}

const NUMBER_WORD =
  '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const GENERIC_LIST_FORM = new RegExp(
  `^\\s*(?:top\\s+)?${NUMBER_WORD}\\s+(?:ways?|reasons?|tips?|mistakes?|things?|habits?|signs?|secrets?|steps?|rules?|hacks?|errors?|fixes|lessons?|myths?|lies|questions?|techniques?|strategies|checks?|moves?)\\b`,
  'i',
);
const NUMBERED_START = new RegExp(`^\\s*(?:top\\s+)?${NUMBER_WORD}\\b`, 'i');
const HARM_VERB =
  /\b(ruining|ruins?|killing|kills?|destroying|destroys?|wrecking|hurting|hurts?|trapping|traps?|stealing|steals?|draining|drains?|eating|eats?|shrinking|shrinks?|dying|stalling|stalls?|rotting|rots?|go(?:es|ing)? wrong|failing|fails?|backfiring|backfires?)\b/i;

/**
 * Truly specific mechanism (20 Dec, narrow): a named process —
 * multi-word phrase or technical term — PAIRED with a causal verb
 * stating what the process does, both in the hook title and near
 * each other. A bare mechanism/topic word ("inflation"), a generic
 * harm verb ("rot", "trap", "ruining", "eats"), or a stance word is
 * not a mechanism and never rescues a numbered form on its own.
 */
const MECHANISM_PHRASE =
  /\b(compound interest|interest rate|tax bracket|capital gains(?: tax)?|expense ratio|margin call|knee (?:cave|valgus)|hip hinge|ankle mobility|progressive overload|protein synthesis|retention curve|watch time|conversion rate|real yield|purchasing power|range of motion|motor unit|index fund fee)\b/i;
const MECHANISM_TERM =
  /\b(inflation|compounding|depreciation|leverage|liquidity|valgus|thoracic|glycogen|insulin|algorithm|churn|funnel|dedupe|indexing|caching|latency|throughput|photosynthesis|evaporation|condensation|deflation|amortisation|amortization|diversification)\b/i;
const CAUSAL_VERB =
  /\b(shrinks?|erodes?|outruns?|outpaces?|compounds?|forces?|shifts?|loads?|overloads?|collapses?|caves?|tilts?|rotates?|restricts?|caps?|limits?|blocks?|raises?|lowers?|cuts?|deducts?|charges?|taxes|converts?|starves?|depletes?|accelerates?|slows?|widens?|narrows?|transfers?|competes?)\b/i;

function hasSpecificMechanism(hook: string): boolean {
  const mech = MECHANISM_PHRASE.exec(hook) ?? MECHANISM_TERM.exec(hook);
  if (!mech) return false;
  const causal = CAUSAL_VERB.exec(hook);
  if (!causal) return false;
  // The causal verb must belong to the mechanism, not float elsewhere
  // in a long title: within ~6 words either side of the mechanism.
  return Math.abs(causal.index - mech.index) <= 48;
}

/** Specific stance: first-person position, named enemy+motive, contrast verdict. */
const SPECIFIC_STANCE: readonly { id: string; pattern: RegExp }[] = [
  {
    id: 'first-person position',
    pattern:
      /\b(i|we)\s+(stopped|quit|kept|lost|paid|spent|wasted|moved|learned|was wrong|refuse|never|always)\b|\bmy\s+(rule|mistake|take)\b/i,
  },
  {
    id: 'named enemy with motive',
    pattern:
      /\b(banks?|landlords?|platforms?|apps?|brands?|agencies|employers?|colleges?|coaches|gurus?|insurers?|sellers?)\s+(counts? on|wants?|needs?|hopes?|profits?|earns?|charges?|takes?|keeps?|hides?|pushes|sells?)\b/i,
  },
  {
    id: 'contrast verdict',
    pattern:
      /\bnot\s+[^.,;]{2,40}[.,;]\s*(it'?s|that'?s|but)\b|\bsafe for\s+[^.,;]+,\s*not for\b|\bstop calling\b/i,
  },
  {
    id: 'verdict imperative at a named practice',
    pattern:
      /^\s*(stop|never|quit|skip|don'?t|do not)\s+\w+ing\b[^.]*\b(safe|idle|losing|wasting|paying|leaving|keeping|calling)\b/i,
  },
];

interface FigureToken {
  value: number;
  /** Scale/% unit written with the figure ('' when none). */
  unit: string;
  /** Word immediately after the figure+unit ('' when none). */
  nextWord: string;
  index: number;
}

/** Figure tokens in a text (digits, comma grouping, k/lakh/crore/% scales). */
function figureTokens(text: string): FigureToken[] {
  const tokens: FigureToken[] = [];
  // Bracket placeholders earn nothing: "[40,000]" is unfilled, not traced.
  const cleaned = text.replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ');
  const re =
    /(\d[\d,]*(?:\.\d+)?)\s*(%|percent|thousand|lakh|lakhs|lac|lacs|crore|crores|million|billion|k|cr)?\b\s*([a-z][a-z'-]*)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const base = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(base) || base === 0) continue;
    const unit = (m[2] ?? '').toLowerCase();
    const mult =
      unit === 'k' || unit === 'thousand' ? 1e3
      : unit.startsWith('lakh') || unit.startsWith('lac') ? 1e5
      : unit.startsWith('crore') || unit === 'cr' ? 1e7
      : unit === 'million' ? 1e6
      : unit === 'billion' ? 1e9
      : 1;
    tokens.push({
      value: Math.round(base * mult * 100) / 100,
      unit,
      nextWord: (m[3] ?? '').toLowerCase(),
      index: m.index,
    });
  }
  return tokens;
}

/** Currency/% unit words that make a figure a stake without detail echo. */
const STAKE_UNIT_WORDS = new Set([
  'rupee', 'rupees', 'rs', 'inr', 'dollar', 'dollars', 'usd', 'pound',
  'pounds', 'euro', 'euros', 'percent', 'kg', 'km', 'hour', 'hours',
  'day', 'days', 'month', 'months', 'year', 'years',
]);

const stem = (w: string) => w.toLowerCase().replace(/'s$/, '').replace(/s$/, '');

/**
 * Buyer-traced stake in the HOOK ITSELF (20 Dec, narrow): a figure
 * beyond the list count that the buyer supplied WITH the same
 * unit/object word attached ("40,000 rupees", "30 squats" — singular/
 * plural tolerant), or with a currency/%/measure unit in the hook.
 * A figure only in the spoken line, a bracket placeholder, or a value
 * that merely coincides with some other number in the detail ("30"
 * the buyer's age, with "squat" elsewhere in the detail, rescuing
 * "30 squats") is not a traced stake.
 */
function hasBuyerTracedStake(hook: string, detailText: string): boolean {
  if (!detailText.trim()) return false;
  const suppliedTokens = figureTokens(detailText);
  if (suppliedTokens.length === 0) return false;
  const tokens = figureTokens(hook);
  for (const [i, token] of tokens.entries()) {
    // The list count itself ("5 ways…", "top 5…") is form, not stake.
    if (i === 0 && /^\s*(?:top\s+)?\d/.test(hook)) continue;
    const supplied = suppliedTokens.filter((t) => t.value === token.value);
    if (supplied.length === 0) continue;
    if (token.unit === '%' || token.unit === 'percent') return true;
    if (token.nextWord && STAKE_UNIT_WORDS.has(token.nextWord)) return true;
    // Same unit/object attached to the figure in the buyer detail.
    if (
      token.nextWord &&
      supplied.some((t) => t.nextWord && stem(t.nextWord) === stem(token.nextWord))
    ) {
      return true;
    }
    // Scaled figure ("40k", "2 lakh") matching a supplied value is
    // still the buyer's amount, not a bare count.
    if (token.unit) return true;
  }
  return false;
}

/**
 * Assess one hook (title text + optional first spoken line) against
 * the generic-form gate. `buyerDetail`/`suppliedDetails` are read only
 * to trace figures — their text is never echoed in evidence.
 */
export function assessHookOriginality(input: {
  hook?: string | null;
  spoken?: string | null;
  buyerDetail?: string | null;
  suppliedDetails?: readonly string[] | null;
}): HookOriginalityAssessment {
  const hook = typeof input?.hook === 'string' ? input.hook.trim().slice(0, 300) : '';
  // input.spoken is accepted for call-site compatibility but, since
  // 20 Dec, deliberately never rescues the title form.

  const form: GenericHookForm | null = GENERIC_LIST_FORM.test(hook)
    ? 'generic_list'
    : NUMBERED_START.test(hook) && HARM_VERB.test(hook)
      ? 'numbered_harm'
      : null;

  const detailText = [
    typeof input?.buyerDetail === 'string' ? input.buyerDetail : '',
    ...(Array.isArray(input?.suppliedDetails)
      ? input.suppliedDetails.filter((d): d is string => typeof d === 'string')
      : []),
  ]
    .join(' ')
    .slice(0, 4000);

  // Both exception halves must live in the hook title itself — the
  // on-screen template shape is what both panels judged generic; a
  // mechanism or figure buried in the spoken line does not fix it.
  const mechanismSpecific = hasSpecificMechanism(hook);
  const buyerTracedStake = hasBuyerTracedStake(hook, detailText);
  const stance = SPECIFIC_STANCE.find((s) => s.pattern.test(hook))?.id;

  // 20 Dec tightening: stance words, a traced figure, and a mechanism
  // word are each INSUFFICIENT alone (that was the loophole both
  // 20 Dec panel hooks walked through). Only mechanism + traced
  // stake together carry a numbered form.
  const exception = mechanismSpecific && buyerTracedStake;
  const rescues = exception
    ? ['specific mechanism in hook', 'buyer-traced stake in hook']
    : [];
  const generic = form !== null && !exception;
  const stanceSpecific =
    form !== null ? exception : Boolean(stance || mechanismSpecific || buyerTracedStake);

  const presentButInsufficient = [
    stance ? `stance (${stance})` : null,
    buyerTracedStake && !mechanismSpecific
      ? 'a buyer-traced figure with no specific mechanism'
      : null,
    mechanismSpecific && !buyerTracedStake
      ? 'a specific mechanism with no buyer-traced stake'
      : null,
    !stance && !buyerTracedStake && !mechanismSpecific
      ? 'no specific mechanism and no buyer-traced stake'
      : null,
  ].filter(Boolean);

  return {
    generic,
    form,
    stanceSpecific,
    rescues,
    mechanismSpecific,
    buyerTracedStake,
    evidence: generic
      ? `Generic ${form === 'generic_list' ? 'list' : 'numbered-harm'} hook form — ${presentButInsufficient.join('; ')}. A numbered-list hook is eliminated/agency-blocked even with stance words or figures: the only exception is BOTH a specific mechanism (named process + causal verb) AND a buyer-traced stake (buyer's figure + its unit/object), both in the hook itself (20 Dec panel: "5 reasons 40,000 rupees rot" and "5 ways 30 squats go wrong" survived the single-rescue gate).`
      : form !== null
        ? 'Numbered hook form carried by both exception halves in the hook itself: specific mechanism (named process + causal verb) and buyer-traced stake (buyer figure + unit/object) — not generic.'
        : stanceSpecific
          ? `Hook is not a generic numbered form and carries ${[stance, mechanismSpecific ? 'specific mechanism' : null, buyerTracedStake ? 'buyer-traced stake' : null].filter(Boolean).join(', ')}.`
          : 'Hook is not a generic list/numbered-harm form; no stance-specific marker detected either.',
    repair:
      'Drop the numbered-list shape and rewrite around one specific thing only this buyer can say (their own figure verbatim — ask, placeholder until supplied, never invent — a named mechanism doing the damage, or a stance a viewer can disagree with). Keeping the list shape is allowed only when the hook itself carries BOTH a specific mechanism (named process + causal verb, not a topic label or harm verb like "rot"/"go wrong") AND the buyer-traced stake (their figure with its unit/object). Adding stance words, a figure, or a mechanism word alone is not a repair.',
  };
}

// ---------------------------------------------------------------------------
// 2. Material-first hook (scene 1 / first ~2s)
// ---------------------------------------------------------------------------

export interface MaterialScene {
  visualSourceType?: string;
  fallbackRung?: string;
  visualIntent?: string;
  visualAssetId?: string;
}

export type MaterialFirstStatus =
  | 'material'
  | 'text_card_despite_material'
  | 'text_card_fallback'
  | 'unmeasured'
  | 'no_scenes';

export interface MaterialFirstAssessment {
  status: MaterialFirstStatus;
  /** Scene 1 source label ('creator' | 'premise' | 'stock' | 'proof card' | 'text card' | 'unmeasured' | 'none'). */
  sceneOneSource: string;
  /** Sourced material exists in a later scene. */
  materialAvailableLater: boolean;
  /** Agency approval must block (material existed, hook wasted it). */
  blockAgency: boolean;
  /** Disclosed warning when not blocking (fallback / unmeasured). */
  warning: string | null;
  evidence: string;
}

const MATERIAL_RUNGS = new Set([
  'premise_youtube', 'youtube', 'instagram', 'creator', 'candidate',
  'requery', 'proof_card',
]);
const MATERIAL_TYPES = new Set([
  'creator_original', 'licensed_stock', 'proof_card', 'third_party_reference',
]);

function sceneMaterialKind(sc: MaterialScene): string | null {
  if (!sc || typeof sc !== 'object') return null;
  if (sc.fallbackRung === 'premise_youtube') return 'premise';
  if (sc.fallbackRung === 'creator' || sc.visualSourceType === 'creator_original') return 'creator';
  if (sc.fallbackRung === 'proof_card' || sc.visualSourceType === 'proof_card') return 'proof card';
  if (sc.fallbackRung === 'youtube' || sc.fallbackRung === 'instagram') return 'premise';
  if (sc.visualSourceType === 'licensed_stock') return 'stock';
  if (sc.fallbackRung && MATERIAL_RUNGS.has(sc.fallbackRung)) return 'stock';
  if (sc.visualSourceType && MATERIAL_TYPES.has(sc.visualSourceType)) return 'stock';
  return null;
}

function isTextCardScene(sc: MaterialScene): boolean {
  return (
    !!sc && typeof sc === 'object' &&
    (sc.visualSourceType === 'text_card' ||
      sc.fallbackRung === 'text_card' ||
      sc.fallbackRung === 'hook_card' ||
      sc.visualIntent === 'textCard')
  );
}

/**
 * Material-first read over the sourced scenes. Scene 1 is the hook
 * surface (first ~2s): sourced material there is the standard; a
 * text card there while the reel holds sourced material later is the
 * panel's slideshow defect and blocks agency. No sourced material
 * anywhere = disclosed text-card fallback + warning (the human
 * approval gate still sees it; nothing is presented as material).
 */
export function assessMaterialFirstHook(
  scenes: readonly MaterialScene[] | null | undefined,
): MaterialFirstAssessment {
  const list = Array.isArray(scenes) ? scenes.slice(0, 30) : [];
  if (list.length === 0) {
    return {
      status: 'no_scenes', sceneOneSource: 'none',
      materialAvailableLater: false, blockAgency: false,
      warning: 'Material-first hook unmeasured — no scenes to read.',
      evidence: 'No scenes supplied; scene-1 material is unmeasured, never a pass.',
    };
  }
  const first = list[0];
  const firstKind = sceneMaterialKind(first);
  const materialAvailableLater = list.slice(1).some((sc) => sceneMaterialKind(sc) !== null);
  if (firstKind) {
    const assetNote =
      typeof first.visualAssetId === 'string' && first.visualAssetId.trim()
        ? 'asset id recorded'
        : 'asset id not recorded on scene 1';
    return {
      status: 'material', sceneOneSource: firstKind,
      materialAvailableLater, blockAgency: false, warning: null,
      evidence: `Scene 1 opens on sourced ${firstKind} material (${assetNote}); licence status is recorded separately and never upgraded by this read.`,
    };
  }
  if (isTextCardScene(first)) {
    if (materialAvailableLater) {
      return {
        status: 'text_card_despite_material', sceneOneSource: 'text card',
        materialAvailableLater, blockAgency: true, warning: null,
        evidence:
          'Scene 1 is a text card while later scenes hold sourced material — the hook surface (first ~2s) must open on that material (creator/premise/stock/proof), not a text card. Text-card hooks are a disclosed fallback only when no sourced material exists (19 Dec panel: text cards read as a slideshow, hook 3/10).',
      };
    }
    return {
      status: 'text_card_fallback', sceneOneSource: 'text card',
      materialAvailableLater, blockAgency: false,
      warning:
        'Scene 1 is a text card and no sourced material exists anywhere in the reel — disclosed fallback, not material. Supply creator/premise/stock material for the hook surface to lift it; none was invented.',
      evidence:
        'Text-card hook with no sourced material in any scene — disclosed fallback only.',
    };
  }
  return {
    status: 'unmeasured', sceneOneSource: 'unmeasured',
    materialAvailableLater, blockAgency: false,
    warning:
      'Scene 1 visual source is unmeasured (no recognised material or text-card marker) — material-first hook cannot be verified, never assumed.',
    evidence: 'Scene 1 source unrecognised; material-first status unmeasured.',
  };
}
