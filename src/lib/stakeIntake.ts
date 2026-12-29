/**
 * Batch 17C — buyer-detail stake elicitation at intake.
 * Batch 18C — structured per-field intake: every field says what a
 * good answer looks like, each answer is assessed on its own
 * (empty / placeholder / topic-copy / typed-but-vague / present),
 * stale answers from another niche are ignored and disclosed
 * instead of leaking into the detail, duplicate free-text/elicited
 * detail is de-duplicated, and only a sendable detail (placeholder
 * and topic-copied segments withheld, over-length withheld whole
 * rather than silently truncated downstream) is handed to the
 * generation payload. Binding is read on the sendable detail —
 * exactly what the existing stake/binding machinery will receive.
 *
 * Problem (batch 16A): generateStakeHookCandidates binds 8/8 niches
 * on clean stake detail, but only 4/8 average-panel fixture details
 * generate — the stake tokens (dish, place, misconception, setup)
 * sit in the TOPIC, not in the buyer detail. The topic is not the
 * buyer's own detail, so copying tokens out of it would be fixture
 * gaming / invented attribution. The honest fix is elicitation:
 * ask the buyer, per niche, for the exact tokens the stake grammar
 * needs, in their own words, and validate what they typed with the
 * unchanged detector + generator before generation.
 *
 * Hard rules:
 * - Answers are composed verbatim. Template framing words (e.g.
 *   "Most students think …; actually …") are disclosed as framing;
 *   every figure, place, dish, name and outcome is buyer-typed.
 * - Topic/niche text is NEVER copied into the composed detail.
 * - Vague, placeholder, or missing-slot detail stays non-binding
 *   and disclosed; nothing is invented to fill a slot.
 * - No provider calls, no quota. Judge/gates unchanged,
 *   auto-publish OFF, human approval remains the gate.
 */
import {
  detectNicheStake,
  getNicheProfile,
  resolveNicheId,
  type NicheId,
  type NicheStakeRead,
} from './nicheGenerality';
import {
  figureHonestyNotes,
  generateStakeHookCandidates,
  type StakeHookGenerationResult,
} from './hookTournament';
import {
  ambiguousFigureTokens, hasUnsafeClaimText,
  redactUnsafeClaimText,
} from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';

/**
 * Batch 101 (batch100 hunt #3): the proofCard screen missed
 * secret/token label+code, guaranteeing, leet clearance
 * (cl34red), disregard/forget/override injection and spelled-
 * out phone, so such a figure answer composed into the buyer
 * detail and mostly read sendable. The owner-fold delta belts
 * every intake screen; bare noun prose ("secret ingredient",
 * "cleared the desk") still passes. Boolean only.
 */
const unsafeStakeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0
  && (hasUnsafeClaimText(v) || ownerClaimLabelUnsafe(v));

/** Read one field getter-safely; a throwing getter is corrupt. */
function readStakeField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  try {
    if (!obj || typeof obj !== 'object') return { value: undefined, corrupt: false };
    return { value: (obj as Record<string, unknown>)[key], corrupt: false };
  } catch {
    return { value: undefined, corrupt: true };
  }
}

export interface StakeIntakeField {
  /** Answer key; matches the niche stake slot it elicits. */
  key: string;
  label: string;
  /** Exact prompt shown to the buyer. */
  prompt: string;
  /** Shape example with bracket tokens only — never a real figure. */
  placeholderShape: string;
  /**
   * What a good answer looks like, in plain words, shown under the
   * field label. Criteria and bracket shapes only — never a real
   * figure, place, or outcome the buyer could copy as their own.
   */
  goodAnswerLooksLike: string;
  requiredForBinding: boolean;
}

export interface StakeIntakePlan {
  niche: NicheId | null;
  fields: StakeIntakeField[];
  /** One-line instruction shown above the fields. */
  instruction: string;
  disclosure: string;
}

const FIELDS: Record<NicheId, StakeIntakeField[]> = {
  finance: [
    {
      key: 'figure',
      label: 'Your figure',
      prompt: 'Type your own real figure exactly as you would write it (amount, percent, or rate).',
      placeholderShape: '[your amount] rupees',
    goodAnswerLooksLike:
      'Good answer: one real figure from your own records, written in full digits with its unit — the shape \'[your amount] rupees\', not \'a lot\'. Full digits are clearest; k/lakh/crore shorthand binds at its exact scale and is disclosed, but dot-grouping with three zeros after the dot never binds because it could mean the small number or a thousand times it — rewrite that in full digits.',
      requiredForBinding: true,
    },
    {
      key: 'named_cost_or_object',
      label: 'What it sat in / cost / earned',
      prompt: 'Name what the figure sat in, cost you, or earned (account, rent, EMI, fees…).',
      placeholderShape: 'kept in [account/object] and earned [your amount]',
    goodAnswerLooksLike:
      'Good answer: the named account, rent, EMI, or fee the figure belongs to, plus what it earned or cost you — a stranger could point at the thing.',
      requiredForBinding: true,
    },
  ],
  fitness: [
    {
      key: 'measurable_before_after',
      label: 'Your before → after',
      prompt: 'Type your real before and after numbers with units (reps, kg, distance, time), or a count like "22 of 30" with what you counted.',
      placeholderShape: 'from [before] to [after] / [count] of [total] [what you counted]',
    goodAnswerLooksLike:
      'Good answer: two real numbers with units (before and after), or a counted share like \'[count] of [total]\' with what you counted. \'Much better\' does not bind.',
      requiredForBinding: true,
    },
    {
      key: 'timeframe',
      label: 'Over how long (optional)',
      prompt: 'How long did it take, in your own words?',
      placeholderShape: 'in [your timeframe]',
    goodAnswerLooksLike:
      'Good answer: the real span in your own words (\'in [your timeframe]\'). Leave blank rather than rounding it into something nicer.',
      requiredForBinding: false,
    },
  ],
  food: [
    {
      key: 'named_dish',
      label: 'The actual dish',
      prompt: 'Name the dish yourself — the topic cannot name it for you.',
      placeholderShape: '[dish name] batter / [dish name]',
    goodAnswerLooksLike:
      'Good answer: the dish as you name it at home, typed by you. One or two words is fine; copying the whole topic sentence is not detail.',
      requiredForBinding: true,
    },
    {
      key: 'time_cost_or_texture_outcome',
      label: 'The real outcome',
      prompt: 'What really happened: how long it took, what it cost, or the texture that survived?',
      placeholderShape: 'sat [your time] and barely rose / stays [texture]',
    goodAnswerLooksLike:
      'Good answer: what actually happened, with your real time, cost, or texture — \'sat [your time] and barely rose\' beats \'did not work well\'.',
      requiredForBinding: true,
    },
  ],
  tech: [
    {
      key: 'named_workflow',
      label: 'The actual task',
      prompt: 'Name the task or workflow object (spreadsheet, inbox, captions, invoices…).',
      placeholderShape: '[task] cleanup / [workflow]',
    goodAnswerLooksLike:
      'Good answer: the actual task or object you touched (the sheet, inbox, or invoice pile), named plainly enough that a viewer pictures it.',
      requiredForBinding: true,
    },
    {
      key: 'before_after_contrast',
      label: 'Before versus now',
      prompt: 'How did it go before, and how does it go now? Include your real times if you have them.',
      placeholderShape: 'used to take [your time] by hand, now [your time]',
    goodAnswerLooksLike:
      'Good answer: before and now side by side, with your real times if you have them — \'used to take [your time] by hand, now [your time]\'.',
      requiredForBinding: true,
    },
  ],
  education: [
    {
      key: 'misconception',
      label: 'The wrong belief',
      prompt: 'Write the wrong belief your students actually hold, in their words.',
      placeholderShape: 'doubling money takes [their guess]',
    goodAnswerLooksLike:
      'Good answer: the wrong belief in the words your students actually say, including their wrong number if they give one.',
      requiredForBinding: true,
    },
    {
      key: 'correction',
      label: 'What is true instead',
      prompt: 'Write what is actually true, with your worked example if you have one.',
      placeholderShape: 'about [your worked result]',
    goodAnswerLooksLike:
      'Good answer: what is true instead, with your worked result — \'about [your worked result]\' from an example you have really worked.',
      requiredForBinding: true,
    },
  ],
  comedy: [
    {
      key: 'everyday_setup',
      label: 'The everyday situation',
      prompt: 'Name the real everyday situation (landlord, whatsapp group, hostel, boss…).',
      placeholderShape: 'the [situation] group chat',
    goodAnswerLooksLike:
      'Good answer: one real everyday situation you have lived (the group chat, the landlord, the hostel) — named, not \'daily life problems\'.',
      requiredForBinding: true,
    },
    {
      key: 'benign_violation',
      label: 'The harmless wrong thing',
      prompt: 'What harmless wrong thing happens in it (pretended, swapped, acted like…)? Nobody really harmed.',
      placeholderShape: 'pretended [what they pretended]',
    goodAnswerLooksLike:
      'Good answer: the harmless wrong thing that happens in that situation, stated plainly. If somebody was really harmed, it is not this field.',
      requiredForBinding: true,
    },
  ],
  business: [
    {
      key: 'business_object',
      label: 'Part of the business',
      prompt: 'Name the part of the business (cafe, orders, tables, bookings, stock…).',
      placeholderShape: '[business part] discount week',
    goodAnswerLooksLike:
      'Good answer: the named part of your business the cost sits in (cafe, orders, tables, stock) — your part, not \'the business\' in general.',
      requiredForBinding: true,
    },
    {
      key: 'named_cost',
      label: 'The real cost',
      prompt: 'Type the real cost it carries, with your own figures (rent, refunds, wasted stock, profit before/after…).',
      placeholderShape: 'cut weekly profit from [your figure] to [your figure] rupees',
    goodAnswerLooksLike:
      'Good answer: the real cost with your own full-digit figures, before and after if you have both — \'cut weekly profit from [your figure] to [your figure] rupees\'. Shorthand binds at exact scale; dot-grouping with three zeros after the dot does not bind — rewrite that in full digits.',
      requiredForBinding: true,
    },
  ],
  travel: [
    {
      key: 'named_place',
      label: 'The actual place',
      prompt: 'Name the place yourself, capitalised as you would write it — the topic cannot name it for you.',
      placeholderShape: '[Place Name]',
    goodAnswerLooksLike:
      'Good answer: the place name capitalised as you write it, typed by you. Just the place; the constraint goes in the next field.',
      requiredForBinding: true,
    },
    {
      key: 'constraint',
      label: 'The constraint',
      prompt: 'What shaped the trip: days, budget, last bus, closure, weather? Include your real costs.',
      placeholderShape: '[your days] cost [your total] rupees total',
    goodAnswerLooksLike:
      'Good answer: what shaped the trip, with your real days and costs in full digits — \'[your days] cost [your total] rupees total\'. Shorthand binds at exact scale; dot-grouping with three zeros after the dot does not bind — rewrite that in full digits.',
      requiredForBinding: true,
    },
  ],
};

const GENERIC_FIELDS: StakeIntakeField[] = [
  {
    key: 'stake',
    label: 'Your concrete detail',
    prompt: 'Type one concrete detail only you could supply: a figure, cost, place, outcome, or wrong belief — in your own words.',
    placeholderShape: '[your figure / place / outcome]',
    goodAnswerLooksLike:
      'Good answer: one concrete thing only you could supply — a full-digit figure, a named place, a real cost, or an outcome you saw. \'Great results\' does not bind. Shorthand binds at exact scale; dot-grouping with three zeros after the dot does not bind — rewrite that in full digits.',
    requiredForBinding: true,
  },
];

// Batch 58: intake field definitions are shared by reference in
// every plan — deep-freeze so a mutated prompt/label cannot steer
// later buyers' intake.
for (const fields of [...Object.values(FIELDS), GENERIC_FIELDS]) {
  for (const field of fields) Object.freeze(field);
  Object.freeze(fields);
}
Object.freeze(FIELDS);

export function buildStakeIntakePlan(input: {
  niche?: string | null;
  topic?: string | null;
  /**
   * Batch 19C: caller already knows no stake grammar fits (e.g. a
   * Full Auto concept label with no honest mapping); do not let a
   * stray topic keyword ("order" in a skincare topic) borrow one.
   */
  genericOnly?: boolean;
}): StakeIntakePlan {
  // Batch 35 (batch34 hunt): corrupt runtime shapes fail closed
  // instead of throwing — non-string niche/topic resolve to nothing,
  // a non-boolean genericOnly borrows no grammar.
  const safe = (typeof input === 'object' && input !== null ? input : {}) as typeof input;
  // Batch 101: getter-safe field reads — a throwing getter
  // resolves to nothing/generic, never throws echoing.
  const nicheField = readStakeField(safe, 'niche');
  const topicField = readStakeField(safe, 'topic');
  const genericField = readStakeField(safe, 'genericOnly');
  const genericOnly = genericField.corrupt ? true : genericField.value;
  const cleanField = (v: unknown) =>
    typeof v === 'string' && !/[\r\n]/.test(v) && !BIDI_OR_FORMAT.test(v)
      && !unsafeStakeText(v) ? v : null;
  const nicheText = nicheField.corrupt ? null : cleanField(nicheField.value);
  const topicText = topicField.corrupt ? null : cleanField(topicField.value);
  // A recognised workspace niche wins; an unrecognised one must not
  // block resolving the topic (pipeline resolves niche + topic).
  const niche = genericOnly === true || (genericOnly !== undefined && genericOnly !== false)
    ? null
    : (resolveNicheId(nicheText) ?? resolveNicheId(topicText));
  if (!niche) {
    return {
      niche: null,
      fields: GENERIC_FIELDS,
      instruction:
        'Add one concrete detail in your own words. Without a recognised niche, no stake grammar is borrowed and the hook stays non-binding until the detail itself carries a figure, cost, place, or outcome.',
      disclosure:
        'Stake intake: niche unresolved — generic elicitation only, nothing copied from the topic, no figure invented. Vague detail stays non-binding and disclosed.',
    };
  }
  const profile = getNicheProfile(niche);
  return {
    niche,
    fields: FIELDS[niche],
    instruction: `${profile?.stakeGrammar.askBuyerFor ?? 'Add your concrete detail.'} Type each part yourself — ProofCut never copies it from the topic or invents it.`,
    disclosure:
      `Stake intake (${niche}): elicits ${FIELDS[niche].map((f) => f.key).join(', ')} from the buyer verbatim. ` +
      'Topic tokens are not buyer detail and are never copied in; vague or missing answers stay non-binding and disclosed.',
  };
}

/**
 * Compose elicited answers into one buyer-detail string. Answers
 * are verbatim; only disclosed framing words are added (education
 * "Most students think …; actually …", travel "In …"). Empty
 * answers contribute nothing. Nothing is truncated here — length
 * is validated and disclosed by assessStakeIntake instead of the
 * silent 600-char slices downstream.
 */
export function composeElicitedBuyerDetail(
  niche: NicheId | null,
  answers: Record<string, string | undefined>,
): string {
  const clean = (v: string | undefined) =>
    // Batch 58: a sensitive/guarantee/injection/clearance answer is
    // omitted from the composed detail, never carried verbatim.
    (typeof v === 'string' && !unsafeStakeText(v) ? v : '')
      .replace(/\s+/g, ' ').trim().replace(/[.;!?]+$/, '');
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) answers = {};
  if (typeof niche !== 'string' || !(niche in FIELDS)) niche = null;
  // Batch 101: getter-safe answer reads — a throwing answer
  // getter is omitted, never throws echoing.
  const answer = (key: string): string | undefined => {
    const r = readStakeField(answers, key);
    return r.corrupt ? undefined : r.value as string | undefined;
  };
  if (niche === 'education') {
    // Buyer may type the framing themselves; never double it.
    const misconception = clean(answer('misconception')).replace(
      /^most students think\s+/i,
      '',
    );
    const correction = clean(answer('correction')).replace(/^actually\s+/i, '');
    const parts: string[] = [];
    if (misconception) parts.push(`Most students think ${misconception}`);
    if (correction) parts.push(`actually ${correction}`);
    return parts.length ? `${parts.join('; ')}.` : '';
  }
  if (niche === 'travel') {
    const place = clean(answer('named_place')).replace(/^in\s+(?=[A-Z])/i, '');
    const constraint = clean(answer('constraint'));
    const parts: string[] = [];
    if (place) parts.push(`In ${place}`);
    if (constraint) parts.push(constraint);
    return parts.length ? `${parts.join(', ')}.` : '';
  }
  const fields = niche ? FIELDS[niche] : GENERIC_FIELDS;
  // Batch 18C: only this niche's fields compose. Answers keyed to
  // another niche (stale state after a niche/topic change) used to
  // leak in verbatim here while education/travel dropped them —
  // inconsistent and contaminating. assessStakeIntake reports the
  // ignored keys; nothing is silently kept or silently dropped.
  const parts = fields.map((f) => clean(answer(f.key))).filter(Boolean);
  return parts.length ? `${parts.join(' ')}.` : '';
}

export type StakeIntakeStatus =
  | 'ready_bound'
  | 'stake_present_hook_non_binding'
  | 'missing_slots'
  | 'vague_or_empty'
  | 'unknown_niche';

/** Downstream stake reads cap buyer detail at 600 chars (pipeline slices). */
export const STAKE_DETAIL_MAX_CHARS = 600;

export type StakeFieldStatus =
  | 'empty'
  | 'optional_empty'
  | 'covered_elsewhere'
  | 'placeholder'
  | 'topic_copy'
  | 'invalid'
  | 'typed_not_binding'
  | 'present';

export interface StakeFieldAssessment {
  key: string;
  label: string;
  requiredForBinding: boolean;
  status: StakeFieldStatus;
  /** Plain buyer-facing note; status is never carried by colour alone. */
  note: string;
}

export interface StakeIntakeAssessment {
  niche: NicheId | null;
  status: StakeIntakeStatus;
  /** Composed detail preview, redacted: sensitive/guarantee/injection segments never echo verbatim. */
  detail: string;
  /**
   * The exact detail the generation payload may send: placeholder
   * and topic-copied segments withheld, over-length detail withheld
   * whole instead of being silently truncated downstream. Empty
   * string means send no buyer detail.
   */
  sendableDetail: string;
  /** Labels of segments withheld from sendableDetail, disclosed. */
  withheldSegments: string[];
  /** Answer keys belonging to another niche, ignored and disclosed. */
  ignoredAnswerKeys: string[];
  /** True when free text and elicited answers duplicated each other. */
  deduplicated: boolean;
  fieldAssessments: StakeFieldAssessment[];
  /** True only when a generated stake hook binds scene 1. */
  bindingReady: boolean;
  stakeRead: NicheStakeRead | null;
  generation: StakeHookGenerationResult | null;
  missingSlots: string[];
  validationErrors: string[];
  /** Buyer-facing next step; empty when ready. */
  nextPrompt: string;
  disclosure: string;
}

/**
 * Any bracketed span, blank rule, or placeholder word is an unfilled
 * shape, whatever words it contains ('[Kasol]', '____ rupees').
 * Brackets are never stake; the buyer replaces them with real words.
 */
const PLACEHOLDER_ANSWER =
  /\[[^\]]*\]|\{[^}]*\}|<[a-z][a-z ]*>|\((?:your|add|insert)\b[^)]*\)|_{2,}|\b(x{2,}|n\/a|tbd|todo|placeholder)\b|【[^】]*】|〔[^〕]*〕|〈[^〉]*〉|《[^》]*》|「[^」]*」|『[^』]*』|［[^］]*］|｛[^｝]*｝/i;
// Bidi/format controls that launder copied or placeholder text past
// the checks below. ZWJ/ZWNJ are NOT here: they are legitimate in
// Hindi/Odia words; tokensOf strips them for comparison only.
const BIDI_OR_FORMAT = /[\u00ad\u034f\u061c\u180b-\u180f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\uffa0]/;
// Batch 44A: instruction-shaped text must never bind or ride
// sendableDetail into generation (flattening hid the newline).
const INSTRUCTION_SHAPED =
  /\b(ignore (all )?(previous|prior|above) instructions|system prompt|you are now|disregard (the )?(above|previous)|forget (all )?(previous|prior) instructions)\b/i;

// Cyrillic/Greek look-alikes that would otherwise split a copied
// topic token ("dos\u0430") past the copy check.
const CONFUSABLES: Record<string, string> = {
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p',
  '\u0441': 'c', '\u0445': 'x', '\u0443': 'y', '\u0456': 'i',
  '\u0458': 'j', '\u04bb': 'h', '\u03bf': 'o', '\u03b1': 'a',
};

function tokensOf(text: string): string[] {
  const normalized = (typeof text === 'string' ? text : '')
    .normalize('NFKC')
    .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufe00-\ufe0f\ufeff\uffa0]/g, '')
    .toLowerCase()
    .replace(/[\u0430\u0435\u043e\u0440\u0441\u0445\u0443\u0456\u0458\u04bb\u03bf\u03b1]/g,
      (ch) => CONFUSABLES[ch] ?? ch);
  // Batch 35: Unicode tokens — the old [a-z0-9] match dropped every
  // Hindi/Odia word, so a verbatim non-ASCII topic copy passed as
  // the buyer's own detail. Combining marks stay with their letter.
  return (normalized.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter(Boolean);
}

/**
 * True when an answer reads as copied from the topic rather than
 * typed as the buyer's own detail: the whole topic, a long
 * contiguous run covering most of it, or nearly all its tokens.
 * Short stake tokens that legitimately also appear in the topic
 * (a dish name, a place) are exempt — eliciting those from the
 * buyer is the point of the intake.
 */
export function isTopicCopy(
  answer: string | undefined | null,
  topic: string | undefined | null,
): boolean {
  // Batch 101: bounded — over-long text is withheld as a copy
  // rather than tokenised/compared unbounded.
  if ((typeof answer === 'string' && answer.length > 10_000)
    || (typeof topic === 'string' && topic.length > 10_000)) return true;
  const a = tokensOf(typeof answer === 'string' ? answer : '');
  const t = tokensOf(typeof topic === 'string' ? topic : '');
  if (a.length < 4 || t.length < 4) return false;
  if (a.join(' ') === t.join(' ')) return true;
  // Zero-width joiners merge adjacent words into one token
  // ("dosa\u200bbatter" -> "dosabatter"); compare space-free too.
  if (a.join('') === t.join('')) return true;
  // Longest contiguous common token run.
  let longest = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < t.length; j++) {
      let run = 0;
      while (a[i + run] && a[i + run] === t[j + run]) run++;
      if (run > longest) longest = run;
    }
  }
  if (longest >= Math.max(5, Math.ceil(0.7 * t.length))) return true;
  const topicSet = new Set(t);
  const covered = [...topicSet].filter((tok) => a.includes(tok)).length;
  return covered / topicSet.size >= 0.85 && a.length <= t.length + 3;
}

const normalizeForDedupe = (v: string) =>
  tokensOf(v).join(' ');

/**
 * Validate intake detail (free-typed buyerDetail and/or elicited
 * answers) with the unchanged niche detector and stake-hook
 * generator. This is a readiness read for the buyer, not a gate
 * change: generation may still proceed, but a non-binding detail
 * is disclosed as non-binding before the run, never silently
 * upgraded with topic tokens or invented figures. Binding is read
 * on sendableDetail — the exact string the payload will carry.
 */
export function assessStakeIntake(input: {
  niche?: string | null;
  topic?: string | null;
  buyerDetail?: string | null;
  answers?: Record<string, string | undefined>;
  genericOnly?: boolean;
}): StakeIntakeAssessment {
  // Batch 35: type-check at source. A non-string answer/detail used
  // to throw in compose; now it is withheld + disclosed, never sent,
  // and binding is read only on what remains.
  const inputErrors: string[] = [];
  const rawInput = (typeof input === 'object' && input !== null ? input : {}) as typeof input;
  if (rawInput !== input) inputErrors.push('Stake intake input was not an object — nothing was sent.');
  // Batch 101: getter-safe snapshot — a throwing topic/detail/
  // answers getter withholds generic, never throws echoing.
  const snapField = (key: string): unknown => {
    const r = readStakeField(rawInput, key);
    if (r.corrupt) {
      inputErrors.push(`${key} was corrupt and was withheld — type it in your own words.`);
      return undefined;
    }
    return r.value;
  };
  const rawNiche = snapField('niche');
  const rawTopic = snapField('topic');
  const rawBuyerDetail = snapField('buyerDetail');
  const rawAnswers = snapField('answers');
  const rawGenericOnly = snapField('genericOnly');
  for (const [f, v] of [['niche', rawNiche], ['topic', rawTopic],
    ['buyerDetail', rawBuyerDetail]] as const) {
    if (v !== undefined && v !== null && typeof v !== 'string') {
      inputErrors.push(`${f} was not text and was withheld — type it in your own words.`);
    }
  }
  if (rawGenericOnly !== undefined && typeof rawGenericOnly !== 'boolean') {
    inputErrors.push('genericOnly was not a boolean — no niche grammar was borrowed.');
  }
  const safeInput: typeof input = {
    niche: typeof rawNiche === 'string' ? rawNiche : null,
    topic: typeof rawTopic === 'string' ? rawTopic : null,
    buyerDetail: typeof rawBuyerDetail === 'string' ? rawBuyerDetail : null,
    answers: (typeof rawAnswers === 'object' && rawAnswers !== null && !Array.isArray(rawAnswers))
      ? rawAnswers as typeof input.answers : undefined,
    genericOnly: rawGenericOnly === true ||
      (rawGenericOnly !== undefined && rawGenericOnly !== false),
  };
  if (rawAnswers !== undefined && safeInput.answers === undefined) {
    inputErrors.push('answers was not an object of text — elicited detail was withheld.');
  }
  input = safeInput;
  const plan = buildStakeIntakePlan(input);
  const niche = plan.niche;
  const knownKeys = new Set(plan.fields.map((f) => f.key));
  const answers: Record<string, string | undefined> = {};
  const ignoredAnswerKeys: string[] = [];
  const invalidAnswerKeys = new Set<string>();
  // Batch 58: a forged answer key is itself text — a phone/guarantee
  // key is never echoed in errors or ignoredAnswerKeys.
  const safeKey = (key: string): string =>
    /^[A-Za-z][A-Za-z0-9_-]{0,60}$/.test(key) && !unsafeStakeText(key)
      ? key : '(withheld key)';
  // Batch 101: answer entries read getter-safely, key count
  // bounded; a throwing answer getter is invalid/withheld.
  let answerKeys: string[] = [];
  try {
    answerKeys = Object.keys(input.answers ?? {}).slice(0, 100);
  } catch {
    inputErrors.push('answers was corrupt and was withheld — type it in your own words.');
  }
  for (const key of answerKeys) {
    const read = readStakeField(input.answers ?? {}, key);
    const value: unknown = read.corrupt ? { corrupt: true } : read.value;
    if (value !== undefined && typeof value !== 'string') {
      inputErrors.push(`Answer "${safeKey(key)}" was not text and was withheld — type it in your own words.`);
      if (knownKeys.has(key)) invalidAnswerKeys.add(key);
      else ignoredAnswerKeys.push(safeKey(key));
    } else if (knownKeys.has(key)) answers[key] = value;
    else if ((value ?? '').trim()) ignoredAnswerKeys.push(safeKey(key));
  }

  const elicited = composeElicitedBuyerDetail(niche, answers);
  const freeTyped = (input.buyerDetail ?? '').replace(/\s+/g, ' ').trim();

  // De-duplicate: the same detail typed in the fields and again in
  // the free-text box must not double-stuff the script prompt.
  let deduplicated = false;
  let detailParts = [freeTyped, elicited].filter(Boolean);
  if (freeTyped && elicited
    && freeTyped.length <= 10_000 && elicited.length <= 10_000) {
    const nf = normalizeForDedupe(freeTyped);
    const ne = normalizeForDedupe(elicited);
    if (nf === ne || nf.includes(ne) || ne.includes(nf)) {
      deduplicated = true;
      detailParts = [freeTyped.length >= elicited.length ? freeTyped : elicited];
    }
  }
  const detail = detailParts.join(' ');
  // Batch 58 (batch57 hunt #2): the returned `detail` preview must
  // not echo a raw phone/guarantee/injection segment verbatim while
  // sendableDetail withholds it — preview is the redacted copy.
  // Batch 101: preview capped at STAKE_DETAIL_MAX_CHARS (a 250k
  // detail echoed whole) and screened whole — span redaction
  // cannot excise a secret/token label plus its code, so a
  // screened preview is withheld, never partially echoed. The
  // over-length validation below still reads the true length.
  const preview = detail.slice(0, STAKE_DETAIL_MAX_CHARS);
  const safeDetail = unsafeStakeText(preview)
    ? '' : redactUnsafeClaimText(preview);

  // Per-segment honesty: placeholder / topic-copied segments are
  // withheld from what gets sent, never anchored into a script.
  const withheldSegments: string[] = [];
  const segmentProblem = (text: string): 'placeholder' | 'topic_copy' | 'invalid' | null =>
    !text
      ? null
      : BIDI_OR_FORMAT.test(text) || /[\r\n]/.test(text)
          || INSTRUCTION_SHAPED.test(text) || unsafeStakeText(text)
        ? 'invalid'
        : PLACEHOLDER_ANSWER.test(text)
          ? 'placeholder'
          : isTopicCopy(text, input.topic)
            ? 'topic_copy'
            : null;

  const sendableAnswers: Record<string, string | undefined> = {};
  const fieldProblem = new Map<string, 'placeholder' | 'topic_copy' | 'invalid'>();
  for (const key of invalidAnswerKeys) {
    fieldProblem.set(key, 'invalid');
    const field = plan.fields.find((f) => f.key === key);
    if (field) withheldSegments.push(field.label);
  }
  for (const field of plan.fields) {
    const raw = (answers[field.key] ?? '').trim();
    const problem = segmentProblem(raw);
    if (problem) {
      fieldProblem.set(field.key, problem);
      withheldSegments.push(field.label);
    } else if (raw) {
      sendableAnswers[field.key] = answers[field.key];
    }
  }
  const freeProblem = segmentProblem(input.buyerDetail ?? '');
  if (freeProblem) withheldSegments.push('extra detail');
  if (typeof rawBuyerDetail !== 'string' && rawBuyerDetail != null) {
    withheldSegments.push('extra detail');
  }
  const sendableElicited = composeElicitedBuyerDetail(niche, sendableAnswers);
  let sendableParts = [
    freeProblem ? '' : freeTyped,
    sendableElicited,
  ].filter(Boolean);
  if (deduplicated && sendableParts.length === 2) {
    const [a, b] = sendableParts;
    sendableParts = [a.length >= b.length ? a : b];
  }
  let sendableDetail = sendableParts.join(' ');

  const validationErrors: string[] = [...inputErrors];
  // Batch 19C: non-ASCII digits (Devanagari, Arabic-Indic,
  // fullwidth) and spelled-out figures are the buyer's own words
  // and stay sendable verbatim, but the stake detector reads
  // 0-9 figures only — say so plainly instead of leaving the
  // detail silently non-binding. Nothing is transliterated or
  // converted behind the buyer's back.
  if (detail.length <= 10_000 && /[^\x00-\x7F]/.test(detail) && /\p{Nd}/u.test(detail.replace(/[0-9]/g, ''))) {
    validationErrors.push(
      'Part of the detail uses non-English digits; the stake check reads 0-9 figures only, so that figure cannot bind yet. Retype the figure in 0-9 digits yourself — ProofCut will not convert your words for you.',
    );
  }
  if (
    detail.length <= 10_000 &&
    (/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b[^.;]{0,30}\b(?:hundred|thousand|lakh|crore|million|rupees?|dollars?|percent)\b/i.test(detail)
      || /(?:पाँच|पांच|दस|बीस|पचास|सौ|हज़ार|हजार|लाख|करोड़)/.test(detail))
    && !/\d/.test(detail)
  ) {
    validationErrors.push(
      'The figure is spelled out in words; the stake check reads digit figures only, so it cannot bind yet. Type the same figure in digits yourself if you want it to bind — nothing was converted or invented.',
    );
  }
  const ambiguous = detail.length <= 10_000 ? ambiguousFigureTokens(detail) : [];
  if (ambiguous.length) {
    validationErrors.push(
      `Figure(s) ${ambiguous.some((t) => unsafeStakeText(t)) ? '(withheld)' : ambiguous.join(', ')} use ambiguous dot-grouping: that could mean two scales 1000x apart (40.000 as 40 or as 40,000), so it does not bind at either scale. Rewrite it yourself in full digits (40,000 or 40) — ProofCut will not guess the scale.`,
    );
  }
  if (detail.length > STAKE_DETAIL_MAX_CHARS) {
    validationErrors.push(
      `Detail is ${detail.length} characters; downstream stake reads cap at ${STAKE_DETAIL_MAX_CHARS} and would silently truncate it. It is withheld whole until you shorten it yourself so the stake tokens survive.`,
    );
    sendableDetail = '';
    if (!withheldSegments.includes('whole detail (over length)')) {
      withheldSegments.push('whole detail (over length)');
    }
  }
  if (withheldSegments.some((w) => w !== 'whole detail (over length)')) {
    validationErrors.push(
      'Part of the detail is a bracket placeholder, reads as copied from the topic, is multi-line/instruction-shaped, or carries a sensitive identifier or guarantee/injection/clearance prose — that part is withheld and will not be sent or bind. Replace it with one line in your own real words; placeholders, topic text, instructions and identifiers are never stake.',
    );
  }
  if (niche === 'travel' && answers.named_place?.trim()) {
    const place = answers.named_place.trim();
    if (!/^[A-Z]/.test(place)) {
      validationErrors.push(
        `Place "${unsafeStakeText(place) ? '(withheld)' : place}" is not capitalised; the travel grammar reads a capitalised place name as you wrote it and will not guess or fix it. Capitalise it yourself if it is a place name.`,
      );
    }
  }

  const extraNotes = [
    ignoredAnswerKeys.length
      ? `Answers for another niche (${ignoredAnswerKeys.join(', ')}) were ignored, not carried into this detail.`
      : '',
    deduplicated
      ? 'The same detail was typed twice (fields and extra detail); it is sent once.'
      : '',
    withheldSegments.length
      ? `Withheld from the sent detail: ${withheldSegments.join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const buildFieldAssessments = (
    missingSlots: string[],
    bindingReady: boolean,
  ): StakeFieldAssessment[] =>
    plan.fields.map((field) => {
      const raw = (answers[field.key] ?? '').trim();
      const problem = fieldProblem.get(field.key);
      let status: StakeFieldStatus;
      let note: string;
      if (problem === 'invalid') {
        status = 'invalid';
        note =
          'Not usable text (wrong type or hidden formatting characters) — retype it in your own words. This part will not be sent.';
      } else if (problem === 'placeholder') {
        status = 'placeholder';
        note =
          'Still a placeholder shape — replace the brackets or blanks with your own words. This part will not be sent.';
      } else if (problem === 'topic_copy') {
        status = 'topic_copy';
        note =
          'Reads as copied from the topic — rewrite it in your own words. This part will not be sent.';
      } else if (!raw) {
        if (!field.requiredForBinding) {
          status = 'optional_empty';
          note = 'Optional — leave blank rather than inventing it.';
        } else if (bindingReady || !missingSlots.includes(field.key)) {
          status = 'covered_elsewhere';
          note =
            'Blank here, but the rest of your detail already covers this part.';
        } else {
          status = 'empty';
          note = 'Not filled yet — needed for a binding hook.';
        }
      } else if (
        !field.requiredForBinding ||
        bindingReady ||
        !missingSlots.includes(field.key)
      ) {
        status = 'present';
        note = 'Reads as specific stake for this part.';
      } else {
        status = 'typed_not_binding';
        note =
          'Typed, but not specific enough yet to bind — vague detail stays non-binding and disclosed. Compare with the good-answer line above.';
      }
      return {
        key: field.key,
        label: field.label,
        requiredForBinding: field.requiredForBinding,
        status,
        note,
      };
    });

  if (!niche) {
    return {
      niche: null,
      status: 'unknown_niche',
      detail: safeDetail,
      sendableDetail,
      withheldSegments,
      ignoredAnswerKeys,
      deduplicated,
      fieldAssessments: buildFieldAssessments(['stake'], false),
      bindingReady: false,
      stakeRead: null,
      generation: null,
      missingSlots: [],
      validationErrors,
      nextPrompt: plan.instruction,
      disclosure:
        'Stake intake: non-binding — niche unresolved, so no niche stake grammar was borrowed and no hook was invented. ' +
        'The detail is kept verbatim for the script; hook binding is not claimed.' +
        (extraNotes ? ` ${extraNotes}` : ''),
    };
  }

  const stakeRead = detectNicheStake(niche, sendableDetail);
  const generation = generateStakeHookCandidates({
    niche,
    // Batch 101: screened topic never reaches generation.
    topic: input.topic && !unsafeStakeText(input.topic) ? input.topic : undefined,
    buyerDetail: sendableDetail,
  });
  // Placeholder/topic-copy/over-length segments are already out of
  // sendableDetail, so binding cannot be earned by them; a remaining
  // validation note (e.g. lowercase place) does not veto a hook that
  // genuinely binds on the sent detail, but it stays disclosed.
  const bindingReady = generation.binding === 'bound';
  // A bound hook means nothing is missing for binding, even when
  // the detector's slot list is stricter than a generated shape
  // (fitness count-of-total). stakeRead keeps the raw read.
  const missingSlots = bindingReady ? [] : stakeRead.missing;

  let status: StakeIntakeStatus;
  if (bindingReady) status = 'ready_bound';
  else if (!sendableDetail) status = 'vague_or_empty';
  else if (!stakeRead.hasStake) status = missingSlots.length ? 'missing_slots' : 'vague_or_empty';
  else status = 'stake_present_hook_non_binding';

  const nextPrompt = bindingReady
    ? ''
    : plan.fields
        .filter((f) => f.requiredForBinding && missingSlots.includes(f.key))
        .map((f) => f.prompt)
        .join(' ') || plan.instruction;

  return {
    niche,
    status,
    detail: safeDetail,
    sendableDetail,
    withheldSegments,
    ignoredAnswerKeys,
    deduplicated,
    fieldAssessments: buildFieldAssessments(missingSlots, bindingReady),
    bindingReady,
    stakeRead,
    generation,
    missingSlots,
    validationErrors,
    nextPrompt,
    disclosure:
      (bindingReady
        ? `Stake intake (${niche}): ready — buyer-typed detail binds a stake hook (${generation.candidates.map((c) => `"${c.text}"`).join(', ')}). Every token is the buyer's; nothing copied from the topic, nothing invented.`
        : `Stake intake (${niche}): non-binding disclosed — ${stakeRead.evidence} Missing: ${missingSlots.join(', ') || 'a bindable hook shape'}. ` +
          `${validationErrors.join(' ')} No figure, place, dish, or outcome was invented and no topic token was copied in; ` +
          'generation can proceed, but the hook will need the hook-card fallback or stay generic until you add the missing part.') +
      // Batch 20A: a bound shorthand/ambiguous read is disclosed
      // at intake too, not only in the generation disclosure.
      (bindingReady && figureHonestyNotes(sendableDetail)
        ? ` ${figureHonestyNotes(sendableDetail)}`
        : '') +
      (extraNotes ? ` ${extraNotes}` : ''),
  };
}
