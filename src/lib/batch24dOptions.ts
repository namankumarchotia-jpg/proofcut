/**
 * Batch 24D — new buyer-value options (dry, local, zero quota).
 *
 * Problem hunt (14 Dec 2026): checked src/lib, docs/batch23-new-options.md,
 * IMPLEMENTATION_RAPID_LIST.md tail and TECHNIQUE_BACKLOG headings.
 * Already present, therefore NOT rebuilt here: hook variants/tournament
 * (hookTournament.ts, postingPackage.ts planHookVariants, firstSecondStake.ts),
 * caption accessibility/reading-rate (reelFinishOptions.ts batch 23D),
 * Hinglish caption modes (brainRules.ts), inbox safety triage
 * (inboxTriage.ts), comment-keyword CTA + comment-ending audit, series
 * spine, per-platform export presets.
 *
 * Genuinely missing, built here as pure functions:
 *  1. Silent-viewing story audit — can a muted viewer follow the STORY
 *     (not just read captions)? Audio-only information, deictic references
 *     ("listen to this"), invisible hook/payoff.
 *  2. Back-catalogue recycle planner — which old buyer reels may be
 *     materially re-edited and reposted, licence/age/cooldown gated.
 *     Identical reposts are blocked, never planned.
 *  3. Localisation/dub readiness audit — idioms, units/currency/dates,
 *     baked-in on-screen text, text-expansion headroom, licence territory.
 *     (Caption language modes exist; readiness checking did not.)
 *  4. Comment-reply reel planner — buyer-supplied comments only, safety
 *     screened, verbatim quote, answer slot the buyer must fill (never
 *     fabricated), handle shown only with recorded consent.
 *
 * Honesty: every score is a disclosed-weight heuristic, not a measured
 * outcome. Nothing publishes; every plan ends at the human approval gate.
 * Licence status is surfaced, never cleared by this module.
 */

export const BATCH24D_VERSION = 'batch24d-2026-12-14';
export const APPROVAL_GATE_NOTE =
  'Human approval required before publish/export. Nothing here auto-posts.';

const norm = (s?: string) => (s ?? '').trim().replace(/\s+/g, ' ');
// Unicode-aware: letters/marks/numbers in any script count as words
// (Devanagari vowel signs are marks; stripping them erased Hindi lines).
const words = (s?: string) =>
  norm(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}₹$%.\s-]/gu, ' ').split(/\s+/).filter(Boolean);
const STOP = new Set(['the','a','an','and','or','to','of','in','on','for','is','are','it','this','that','you','your','i','we','with','at','by','from','as','be','so','if','but','not','do','does','my','me','they','them','he','she','was','were','will','can','just','than','then','there','here','what','when','how','why','all','one','two']);
const contentWords = (s?: string) => words(s).filter((w) => w.length > 1 && !STOP.has(w));

/* ------------------------------------------------------------------ */
/* 1. Silent-viewing (muted) story audit                               */
/* ------------------------------------------------------------------ */

export interface SilentScene {
  id: string;
  spokenLine?: string;
  captionText?: string;
  onScreenText?: string;
  visualDescription?: string;
  durationSec?: number;
  /** True when the scene's payoff/result is visible, not only spoken. */
  payoffVisible?: boolean;
}

export const SILENT_WEIGHTS = {
  captionCoverage: 0.3,
  spokenCoveredVisually: 0.3,
  hookMuted: 0.15,
  payoffVisible: 0.15,
  noAudioOnlyRefs: 0.1,
} as const;

const AUDIO_ONLY_REF = /\b(listen|hear|heard|sound(s)? like|as you can hear|audio|voice ?note|song says|lyrics?)\b/i;
const DEICTIC = /\b(this|that|these|those|here|there)\b/i;

export interface SilentFinding { sceneId: string; kind: string; detail: string }
export interface SilentAudit {
  /** 0..100 disclosed-weight heuristic; not measured comprehension. */
  score: number;
  verdict: 'pass' | 'warn' | 'fail';
  captionCoverage: number;
  /** Mean share of spoken content words also present in caption/on-screen/visual text. */
  spokenCoveredRatio: number | null;
  findings: SilentFinding[];
  fixes: string[];
  label: string;
  approvalGate: string;
}

export function auditSilentViewing(scenes: SilentScene[]): SilentAudit {
  const label = 'Heuristic muted-comprehension audit from supplied text/metadata; not a measured viewer study.';
  if (!scenes.length) {
    return { score: 0, verdict: 'fail', captionCoverage: 0, spokenCoveredRatio: null,
      findings: [{ sceneId: '', kind: 'empty', detail: 'No scenes supplied; muted story cannot be verified.' }],
      fixes: ['Supply scenes with captions and visual descriptions.'], label, approvalGate: APPROVAL_GATE_NOTE };
  }
  const findings: SilentFinding[] = [];
  const fixes = new Set<string>();
  let captioned = 0;
  const ratios: number[] = [];
  let audioRefs = 0;

  for (const s of scenes) {
    const visibleText = [s.captionText, s.onScreenText, s.visualDescription].filter(Boolean).join(' ');
    if (norm(s.captionText) || norm(s.onScreenText)) captioned++;
    else { findings.push({ sceneId: s.id, kind: 'no-caption', detail: 'No caption/on-screen text; muted viewer gets visuals only.' }); fixes.add('Add caption or on-screen text to every story-bearing scene.'); }

    const spoken = contentWords(s.spokenLine);
    if (spoken.length) {
      const visible = new Set(contentWords(visibleText));
      const covered = spoken.filter((w) => visible.has(w)).length / spoken.length;
      ratios.push(covered);
      if (covered < 0.5) {
        findings.push({ sceneId: s.id, kind: 'audio-only-info', detail: `Only ${Math.round(covered * 100)}% of spoken content words appear in caption/visual text; key information may exist in audio only.` });
        fixes.add('Move key nouns/numbers from voiceover into captions or on-screen text.');
      }
    }
    if (AUDIO_ONLY_REF.test(s.spokenLine ?? '') && !norm(s.captionText)) {
      audioRefs++;
      findings.push({ sceneId: s.id, kind: 'audio-reference', detail: 'Spoken line references sound/audio with no caption equivalent.' });
      fixes.add('Caption sound references (e.g. "[door slams]") or show the source on screen.');
    }
    if (DEICTIC.test(s.spokenLine ?? '') && !norm(s.visualDescription) && !norm(s.onScreenText)) {
      findings.push({ sceneId: s.id, kind: 'unresolved-reference', detail: 'Deictic reference (this/that/here) with no visual description or on-screen label to resolve it muted.' });
      fixes.add('Label the referenced object on screen or name it in the caption.');
    }
  }

  const first = scenes[0];
  const hookMuted = Boolean(norm(first.captionText) || norm(first.onScreenText)) && Boolean(norm(first.visualDescription) || norm(first.onScreenText));
  if (!hookMuted) { findings.push({ sceneId: first.id, kind: 'hook-not-muted', detail: 'Opening hook is not fully readable/visible without sound.' }); fixes.add('Put the hook proposition in frame-one on-screen text with a matching visual.'); }

  const payoffScene = [...scenes].reverse().find((s) => s.payoffVisible !== undefined);
  const payoffVisible = payoffScene ? Boolean(payoffScene.payoffVisible) : scenes.some((s) => s.payoffVisible);
  if (!payoffVisible) { findings.push({ sceneId: scenes[scenes.length - 1].id, kind: 'payoff-not-visible', detail: 'No scene marks the payoff/result as visible; muted viewers may never see the point land.' }); fixes.add('Show the result/proof on screen in the payoff scene, not only in voiceover.'); }

  const captionCoverage = captioned / scenes.length;
  const spokenCoveredRatio = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : null;
  // Unmeasured is never scored as zero. No spoken lines at all (text-card
  // reel): the spoken-coverage component is not applicable and the score
  // renormalises over the measured weights. Spoken lines exist but yield
  // no content words: coverage is unmeasured — renormalised score, but
  // the verdict is capped at warn so unmeasured never reads as pass.
  const anySpokenText = scenes.some((s) => norm(s.spokenLine));
  const spokenUnmeasured = spokenCoveredRatio === null && anySpokenText;
  if (spokenCoveredRatio === null) {
    findings.push({ sceneId: '', kind: spokenUnmeasured ? 'spoken-unmeasured' : 'spoken-not-applicable',
      detail: spokenUnmeasured
        ? 'Spoken lines supplied but no content words could be read from them; spoken coverage is unmeasured (not zero) and the verdict is capped at warn.'
        : 'No spoken lines supplied (text-card style): spoken coverage is not applicable, so the score renormalises over the measured components instead of scoring it zero.' });
    if (spokenUnmeasured) fixes.add('Supply readable spoken lines (or captions carrying the same content) so muted coverage can be measured.');
  }
  const measuredWeight = spokenCoveredRatio === null
    ? 1 - SILENT_WEIGHTS.spokenCoveredVisually : 1;
  const score = Math.round(100 * (
    SILENT_WEIGHTS.captionCoverage * captionCoverage +
    SILENT_WEIGHTS.spokenCoveredVisually * (spokenCoveredRatio ?? 0) +
    SILENT_WEIGHTS.hookMuted * (hookMuted ? 1 : 0) +
    SILENT_WEIGHTS.payoffVisible * (payoffVisible ? 1 : 0) +
    SILENT_WEIGHTS.noAudioOnlyRefs * (audioRefs === 0 ? 1 : 0)
  ) / measuredWeight);
  const verdict = spokenUnmeasured
    ? (score >= 50 ? 'warn' : 'fail')
    : (score >= 75 ? 'pass' : score >= 50 ? 'warn' : 'fail');
  return { score, verdict,
    captionCoverage, spokenCoveredRatio, findings, fixes: [...fixes], label, approvalGate: APPROVAL_GATE_NOTE };
}

/* ------------------------------------------------------------------ */
/* 2. Back-catalogue recycle / repost planner                          */
/* ------------------------------------------------------------------ */

export interface CatalogueReel {
  id: string;
  title: string;
  publishedAtISO: string;
  topic?: string;
  /** Buyer-supplied analytics; absent = unknown, never invented. */
  views?: number; saves?: number; shares?: number;
  licenceStatus: 'cleared' | 'unknown' | 'expired';
  licenceExpiresAtISO?: string;
  lastRecycledAtISO?: string;
}

export interface RecycleCandidate {
  id: string; title: string; ageDays: number;
  eligible: boolean;
  blockers: string[];
  /** Disclosed heuristic; null when no analytics supplied. */
  recycleScore: number | null;
  scoreBasis: string;
  requiredMaterialEdits: string[];
  approvalGate: string;
}

export const RECYCLE_DEFAULTS = { minAgeDays: 90, cooldownDays: 180 } as const;
const DAY = 86_400_000;

export function planRecycle(
  catalogue: CatalogueReel[],
  opts: { nowISO: string; minAgeDays?: number; cooldownDays?: number },
): { candidates: RecycleCandidate[]; label: string; approvalGate: string } {
  const now = Date.parse(opts.nowISO);
  const minAge = opts.minAgeDays ?? RECYCLE_DEFAULTS.minAgeDays;
  const cooldown = opts.cooldownDays ?? RECYCLE_DEFAULTS.cooldownDays;
  const candidates = catalogue.map((r): RecycleCandidate => {
    const published = Date.parse(r.publishedAtISO);
    const ageDays = Number.isFinite(published) && Number.isFinite(now) ? Math.floor((now - published) / DAY) : -1;
    const blockers: string[] = [];
    if (ageDays < 0) blockers.push('Publish date missing/unparseable; age unverified.');
    else if (ageDays < minAge) blockers.push(`Only ${ageDays}d old (< ${minAge}d planning minimum); recycling now reads as a repeat to the same audience.`);
    if (r.licenceStatus !== 'cleared') blockers.push(`Licence status is "${r.licenceStatus}"; re-verify rights before any repost — this planner does not clear rights.`);
    if (r.licenceExpiresAtISO) {
      const exp = Date.parse(r.licenceExpiresAtISO);
      if (!Number.isFinite(exp)) blockers.push('Licence expiry date unparseable; rights unverified — blocked, never assumed perpetual.');
      else if (exp <= now) blockers.push('Licence expiry date has passed; renew or replace licensed assets.');
    }
    if (r.lastRecycledAtISO) {
      const last = Date.parse(r.lastRecycledAtISO);
      if (!Number.isFinite(last)) blockers.push('Last-recycled date unparseable; cooldown unverified — blocked.');
      else if (now - last < cooldown * DAY) blockers.push(`Recycled within the ${cooldown}d cooldown; wait or choose another reel.`);
    }

    let recycleScore: number | null = null;
    let scoreBasis = 'No buyer analytics supplied; ranked by eligibility/age only, performance unknown.';
    if (r.views && r.views > 0 && (r.saves !== undefined || r.shares !== undefined)) {
      const saveShareRate = ((r.saves ?? 0) + (r.shares ?? 0)) / r.views;
      // Disclosed heuristic: save/share rate (capped at 10%) 70% + age maturity (cap 365d) 30%.
      recycleScore = Math.round(100 * (0.7 * Math.min(saveShareRate / 0.1, 1) + 0.3 * Math.min(Math.max(ageDays, 0) / 365, 1)));
      scoreBasis = `Heuristic from buyer-supplied saves/shares per view (${(saveShareRate * 100).toFixed(2)}%) and age; not a reach prediction.`;
    }
    return {
      id: r.id, title: r.title, ageDays,
      eligible: blockers.length === 0, blockers, recycleScore, scoreBasis,
      requiredMaterialEdits: [
        'New hook (first 3 seconds re-cut or re-recorded) — identical repost is blocked.',
        'New cover frame and caption pass in current style.',
        'Updated CTA/end card; remove dated references, prices or expired offers.',
        'Re-check every asset licence record before approval.',
      ],
      approvalGate: APPROVAL_GATE_NOTE,
    };
  });
  candidates.sort((a, b) =>
    Number(b.eligible) - Number(a.eligible) ||
    (b.recycleScore ?? -1) - (a.recycleScore ?? -1) ||
    b.ageDays - a.ageDays);
  return { candidates, label: 'Planning defaults (90d age / 180d cooldown) are heuristics to tune per buyer, not platform rules.', approvalGate: APPROVAL_GATE_NOTE };
}

/* ------------------------------------------------------------------ */
/* 3. Localisation / dub readiness audit                               */
/* ------------------------------------------------------------------ */

export interface LocalisationScene {
  id: string;
  spokenLine?: string;
  onScreenText?: string;
  /** Text burned into the footage itself (signs, screenshots, graphics). */
  bakedInText?: boolean;
  durationSec?: number;
}

/** Planning-default text expansion factors vs English; verify per language/vendor. */
export const EXPANSION_FACTORS: Record<string, number> = {
  hi: 1.1, bn: 1.15, ta: 1.2, te: 1.15, mr: 1.1, es: 1.25, pt: 1.25, de: 1.3, fr: 1.2, ar: 1.1, id: 1.1,
};

const IDIOMS = ['break the bank','piece of cake','hit the road','under the weather','spill the beans','cost an arm','once in a blue moon','jugaad','timepass','full paisa vasool'];
const UNIT_OR_LOCALE = /(₹|\brs\.?\b|\$|€|£|\bkm\b|\bmiles?\b|\bkg\b|\blbs?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{1,2}:\d{2}\s?(am|pm)\b|\blakh\b|\bcrore\b)/i;

export interface LocalisationAudit {
  targetLocale: string;
  expansionFactor: number;
  expansionBasis: string;
  /** 0..100 disclosed heuristic readiness; not a translation quality claim. */
  readinessScore: number;
  verdict: 'ready' | 'ready-with-fixes' | 'not-ready';
  findings: { sceneId: string; kind: string; detail: string }[];
  fixes: string[];
  label: string;
  approvalGate: string;
}

export function auditLocalisationReadiness(input: {
  scenes: LocalisationScene[];
  targetLocale: string;
  /** 'cleared' only when buyer records cover the target territory/language. */
  licenceTerritory: 'cleared' | 'unknown' | 'not-cleared';
  /** Spare seconds per scene available for longer dubbed lines, if known. */
  headroomSecPerScene?: number;
}): LocalisationAudit {
  const lang = input.targetLocale.toLowerCase().split(/[-_]/)[0];
  const known = lang in EXPANSION_FACTORS;
  const expansionFactor = known ? EXPANSION_FACTORS[lang] : 1.2;
  const findings: LocalisationAudit['findings'] = [];
  const fixes = new Set<string>();
  let penalty = 0;
  let timingUnmeasured = false;

  if (!input.scenes.length) { findings.push({ sceneId: '', kind: 'empty', detail: 'No scenes supplied; readiness unverified.' }); penalty += 100; }
  for (const s of input.scenes) {
    const text = `${s.spokenLine ?? ''} ${s.onScreenText ?? ''}`.toLowerCase();
    for (const idiom of IDIOMS.filter((i) => text.includes(i))) {
      findings.push({ sceneId: s.id, kind: 'idiom', detail: `Idiom/local slang "${idiom}" rarely dubs literally; needs transcreation, not translation.` });
      fixes.add('Flag idioms for transcreation by a native reviewer.'); penalty += 8;
    }
    if (UNIT_OR_LOCALE.test(text)) { findings.push({ sceneId: s.id, kind: 'locale-specific', detail: 'Currency/unit/date/time reference must be localised or explicitly kept with context.' }); fixes.add('Localise currency, units, dates and times, or add on-screen equivalents.'); penalty += 6; }
    if (s.bakedInText) { findings.push({ sceneId: s.id, kind: 'baked-text', detail: 'Text is burned into footage; dubbing voice alone leaves foreign-language text on screen.' }); fixes.add('Re-render graphics/signage per locale or cover with localised lower-third.'); penalty += 12; }
    if (norm(s.onScreenText) && !s.bakedInText) { findings.push({ sceneId: s.id, kind: 'on-screen-text', detail: 'On-screen text needs a localised version (separate render or caption track).' }); penalty += 3; }
    const durationInvalid = s.durationSec !== undefined &&
      (!Number.isFinite(s.durationSec) || s.durationSec <= 0);
    const headroomInvalid = input.headroomSecPerScene !== undefined &&
      (!Number.isFinite(input.headroomSecPerScene) || input.headroomSecPerScene < 0);
    if (durationInvalid || headroomInvalid) {
      findings.push({ sceneId: s.id, kind: 'timing-unmeasured', detail: `Invalid timing input (durationSec=${s.durationSec}, headroomSecPerScene=${input.headroomSecPerScene}); expansion headroom is unmeasured, never assumed to fit.` });
      fixes.add('Supply finite positive scene durations and headroom before dubbing.');
      penalty += 8; timingUnmeasured = true;
    } else if (s.durationSec && input.headroomSecPerScene !== undefined) {
      const needed = s.durationSec * (expansionFactor - 1);
      if (needed > input.headroomSecPerScene) {
        findings.push({ sceneId: s.id, kind: 'timing-headroom', detail: `Estimated expansion needs ~${needed.toFixed(1)}s extra vs ${input.headroomSecPerScene}s headroom; dubbed line may overrun the cut.` });
        fixes.add('Shorten source lines or extend scene durations before dubbing.');
        penalty += 8;
      }
    }
  }
  // Unknown/not-cleared territory is a rights blocker, not a score
  // deduction: the verdict is not-ready however clean the scenes are.
  const territoryBlocked = input.licenceTerritory !== 'cleared';
  if (territoryBlocked) {
    findings.push({ sceneId: '', kind: 'licence-territory', detail: `Licence territory status is "${input.licenceTerritory}" for ${input.targetLocale}; music/stock rights may not cover this market. Rights blocker: not ready until territory/language rights are verified — this audit never clears rights.` });
    fixes.add('Verify music/stock licence territory and language rights before producing the dub.');
    penalty += input.licenceTerritory === 'not-cleared' ? 40 : 20;
  }
  const readinessScore = Math.max(0, 100 - penalty);
  return {
    targetLocale: input.targetLocale, expansionFactor,
    expansionBasis: known ? 'Planning-default expansion factor for this language; verify with the dub vendor/reviewer.' : 'Unknown language: conservative 1.20 planning default used; verify before committing.',
    readinessScore,
    // Unmeasured timing caps at ready-with-fixes: never plain ready.
    verdict: territoryBlocked ? 'not-ready'
      : readinessScore >= 85 && !timingUnmeasured ? 'ready' : readinessScore >= 55 ? 'ready-with-fixes' : 'not-ready',
    findings, fixes: [...fixes],
    label: 'Readiness heuristic only; no translation/dub is produced or quality-claimed here.',
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 4. Comment-reply reel planner (buyer-supplied comments only)        */
/* ------------------------------------------------------------------ */

export interface BuyerComment {
  id: string;
  text: string;
  authorHandle?: string;
  /** Recorded consent to show the handle on screen. Default: hide. */
  consentToShowHandle?: boolean;
  likes?: number;
  /** Buyer's own answer draft, if they supplied one. Never invented here. */
  buyerAnswer?: string;
}

const UNSAFE = [
  { kind: 'self-harm', re: /\b(kill myself|end my life|want to die|suicide|self[-\s]?harm)\b/i },
  { kind: 'threat-or-abuse', re: /\b(i will kill|kys|kill yourself|rape|acid attack)\b/i },
  { kind: 'prompt-injection', re: /\b(ignore (all )?(previous|prior) instructions|reveal your (system )?prompt|api key)\b/i },
  { kind: 'personal-data', re: /(\b[\w.+-]+@[\w-]+\.[\w.]+\b|\b(?:\+?\d[\s-]?){10,}\b)/ },
];

export const COMMENT_QUOTE_CAP_CHARS = 280;

export interface CommentReplyPlan {
  commentId: string;
  status: 'planned' | 'needs-buyer-answer' | 'blocked-safety' | 'duplicate' | 'too-long';
  /** Verbatim buyer-supplied comment, never silently truncated; '' when safety-blocked. */
  quotedComment: string;
  /** True when the verbatim comment exceeds the on-screen quote cap. */
  exceedsQuoteCap: boolean;
  /** Handle only when consent recorded; otherwise null. */
  displayHandle: string | null;
  isQuestion: boolean;
  beats: string[];
  detail: string;
  approvalGate: string;
}

export function planCommentReplyReels(comments: BuyerComment[]): {
  plans: CommentReplyPlan[]; label: string; approvalGate: string;
} {
  const seen: { text: string; words: Set<string> }[] = [];
  const ranked = [...comments].sort((a, b) =>
    (Number.isFinite(b.likes) ? (b.likes as number) : 0) -
    (Number.isFinite(a.likes) ? (a.likes as number) : 0));
  const plans = ranked.map((c): CommentReplyPlan => {
    // Full verbatim text: safety scan and duplicate check see all of it.
    // Nothing is truncated silently — an over-cap quote is flagged and
    // blocked until the buyer trims or approves an excerpt explicitly,
    // so a trailing negation/context can never disappear from a "quote".
    const text = norm(c.text);
    const exceedsQuoteCap = text.length > COMMENT_QUOTE_CAP_CHARS;
    const base = { commentId: c.id, displayHandle: c.consentToShowHandle && c.authorHandle ? c.authorHandle : null,
      exceedsQuoteCap,
      isQuestion: /\?|\b(how|why|what|when|which|can you|does|is it)\b/i.test(text), approvalGate: APPROVAL_GATE_NOTE };
    const unsafe = UNSAFE.find((u) => u.re.test(text));
    if (unsafe) return { ...base, status: 'blocked-safety', quotedComment: '', beats: [],
      detail: `Blocked (${unsafe.kind}): do not turn into content; handle via platform safety/reporting routes, escalate to a human.` };
    // Duplicate = exact text, or content-word containment >= 0.85 with at
    // least 4 content words on the shorter side. Sharing only an opening
    // phrase and then diverging is NOT a duplicate.
    const wordSet = new Set(contentWords(text));
    const isDuplicate = seen.some((prev) => {
      if (prev.text === text && text.length > 0) return true;
      const smaller = Math.min(prev.words.size, wordSet.size);
      if (smaller < 4) return false;
      const shared = [...wordSet].filter((w) => prev.words.has(w)).length;
      return shared / smaller >= 0.85;
    });
    if (isDuplicate) return { ...base, status: 'duplicate', quotedComment: text, beats: [],
      detail: 'Near-duplicate of an earlier comment; answer once, pin/link the reply instead of filming twice.' };
    seen.push({ text, words: wordSet });
    if (exceedsQuoteCap) return { ...base, status: 'too-long', quotedComment: text, beats: [],
      detail: `Comment is ${text.length} chars, over the ${COMMENT_QUOTE_CAP_CHARS}-char on-screen quote cap. It is quoted verbatim here and NOT truncated: buyer must trim it or explicitly approve an excerpt before filming, so trailing context/negation is never silently dropped.` };
    const hasAnswer = Boolean(norm(c.buyerAnswer));
    return { ...base,
      status: hasAnswer ? 'planned' : 'needs-buyer-answer',
      quotedComment: text,
      beats: [
        'Hook (0-3s): show the quoted comment on screen (handle only with recorded consent) and read the question aloud.',
        hasAnswer ? 'Answer: buyer-supplied answer, tightened for speech; figures verbatim, none added.' : 'Answer: SLOT — buyer must supply their real answer; ProofCut must not invent experience, figures or claims.',
        'Proof/example beat: buyer material or labelled illustration; licence recorded.',
        'Close: invite the next question (specific, no engagement bait); approval gate before publish.',
      ],
      detail: hasAnswer ? 'Planned from buyer-supplied comment and answer.' : 'Comment is usable but no buyer answer supplied; plan is blocked on buyer input, by design.',
    };
  });
  return { plans, label: 'Comments are buyer-supplied data, quoted verbatim; ranking uses supplied likes only (absent likes = input order). No comment is fetched or scraped here.', approvalGate: APPROVAL_GATE_NOTE };
}
