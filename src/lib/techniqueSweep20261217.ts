/**
 * Technique sweep 2026-12-17 integration (TECHNIQUE_BACKLOG.md,
 * 29 new entries; high-priority subset built here). Advisory
 * audits + prompt rules only: providerCalls 0, publishes false,
 * human approval gate unchanged, nothing clears a licence or
 * weakens an existing gate (meme flash capped by flash-safety).
 * Every technique is n=1 (one creator, one vendor/library
 * synthesis, one paper, or description/chapter-level YouTube);
 * thresholds are working hypotheses, not validated constants.
 * Figures only from caller/buyerDetail — never invented here.
 * Screened caller text is withheld generically, never echoed.
 */
import { techniqueTextWithheld } from './techniqueIntegration20261215';

export interface SweepIssue { code: string; severity: 'fail' | 'warn'; message: string }
const fail = (code: string, message: string): SweepIssue => ({ code, severity: 'fail', message });
const warn = (code: string, message: string): SweepIssue => ({ code, severity: 'warn', message });
export const SWEEP_20261217_EVIDENCE =
  'n=1 per technique (17 Dec 2026 sweep: Instagram tech/beauty/local-business/meme, YouTube meme/color/rhythm/title, readings); thresholds are working hypotheses, not validated constants';
export const SWEEP_20261217_ADVISORY = Object.freeze({
  advisoryOnly: true, approvalEffect: 'none', providerCalls: 0, publishes: false,
} as const);

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function snap(src: unknown, keys: readonly string[]): Record<string, unknown> | null {
  if (!isRec(src)) return null;
  const out: Record<string, unknown> = {};
  try { for (const k of keys) out[k] = src[k]; } catch { return null; }
  return out;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function cleanText(v: unknown, max: number, label: string, issues: SweepIssue[]): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max || techniqueTextWithheld(v)) {
    issues.push(fail('sweep17_text_withheld',
      `${label} withheld — sensitive/guarantee/injection or corrupt text is never echoed or used to steer; rewrite it. Human approval gate unchanged.`));
    return '';
  }
  return v;
}

// --- IG: state-dependent layering sequence tags ---
export function layeringSequenceAudit(input: {
  steps?: Array<{ name?: string; condition?: string; endState?: string }>;
  isReview?: boolean; disclosureBeforeProduct?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['steps', 'isReview', 'disclosureBeforeProduct']);
  if (!s || !Array.isArray(s.steps)) return { issues: [fail('sweep17_corrupt', 'Layering input corrupt — withheld.')] };
  let prevEnd = '';
  s.steps.forEach((step, i) => {
    if (!isRec(step)) return;
    const cond = typeof step.condition === 'string' ? step.condition.trim() : '';
    if (!cond) issues.push(warn('layering_step_no_condition',
      `Routine step ${i + 1} has no state/condition tag (on damp skin, while tacky, after 60s, seal last) — name the condition, not just the product (n=1).`));
    if (prevEnd && /dry|set|absorbed/i.test(prevEnd) && /while (still )?wet|on damp|tacky/i.test(cond)) {
      issues.push(warn('layering_condition_contradiction',
        `Step ${i + 1} condition contradicts the previous step end-state — reorder by dependency or fix the tag (n=1).`));
    }
    prevEnd = typeof step.endState === 'string' ? step.endState : '';
  });
  if (s.isReview === true && s.disclosureBeforeProduct !== true) {
    issues.push(warn('review_disclosure_late',
      'Review format: sponsorship/unsponsored disclosure must appear before the first product claim (n=1).'));
  }
  return { issues };
}

// --- IG: hardest-case claim test casting ---
export function hardestCaseClaimAudit(input: {
  claim?: string; testCase?: string; claimShownBeforeTest?: boolean;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['claim', 'testCase', 'claimShownBeforeTest']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Claim-test input corrupt — withheld.')] };
  const claim = cleanText(s.claim, 200, 'Claim', issues).toLowerCase();
  const testCase = cleanText(s.testCase, 200, 'Test case', issues).toLowerCase();
  if (/invisible|universal|everyone|all skin|no cast|works for all/.test(claim)) {
    if (!/hardest|deepest|darkest|oiliest|driest|most sensitive|worst/.test(testCase)) {
      issues.push(fail('claim_easy_case_only',
        'Universal/invisible claim tested only on an easy case — cast the hardest case where the claim is most likely to fail and let visible evidence adjudicate (n=1).'));
    }
    if (s.claimShownBeforeTest !== true) {
      issues.push(warn('claim_not_shown_before_test',
        'Show the exact claim text on screen before the test so the result visibly proves or breaks it (n=1).'));
    }
  }
  return { issues };
}

// --- IG: listing spec consistency + completeness vs withheld-price funnel ---
export function listingSpecPlan(input: {
  goal?: string; userOverride?: string;
  voiceNumbers?: Record<string, number>; captionNumbers?: Record<string, number>;
  onScreenNumbers?: Record<string, number>;
  specStripInFirst3s?: boolean; hasReplyTemplate?: boolean;
}): { issues: SweepIssue[]; mode: 'completeness' | 'withhold_for_leads' } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['goal', 'userOverride', 'voiceNumbers', 'captionNumbers', 'onScreenNumbers', 'specStripInFirst3s', 'hasReplyTemplate']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Listing input corrupt — withheld.')], mode: 'completeness' };
  const goal = cleanText(s.goal, 200, 'Goal', issues).toLowerCase();
  const override = typeof s.userOverride === 'string' ? s.userOverride.toLowerCase() : '';
  const mode = override.includes('withhold') || /lead|dm funnel|enquir/.test(goal)
    ? 'withhold_for_leads' : 'completeness';
  const sources: Array<[string, unknown]> = [
    ['voiceover', s.voiceNumbers], ['caption', s.captionNumbers], ['on-screen', s.onScreenNumbers],
  ];
  const seen = new Map<string, Array<[string, number]>>();
  for (const [label, rec] of sources) {
    if (!isRec(rec)) continue;
    for (const [k, v] of Object.entries(rec)) {
      if (!num(v)) continue;
      const arr = seen.get(k) ?? []; arr.push([label, v]); seen.set(k, arr);
    }
  }
  for (const [k, vals] of seen) {
    const distinct = new Set(vals.map(([, v]) => v));
    if (distinct.size > 1) {
      issues.push(fail('listing_spec_mismatch',
        `Listing number "${k}" disagrees across ${vals.map(([l]) => l).join('/')} — reconcile to the creator-supplied figure before export; never invent or average (n=1).`));
    }
  }
  if (mode === 'completeness' && s.specStripInFirst3s !== true) {
    issues.push(warn('listing_no_spec_strip',
      'Completeness mode: price + locality + size strip in the first 3 seconds so the listing is screenshot-complete without the caption (n=1).'));
  }
  if (mode === 'withhold_for_leads') {
    issues.push(warn('withheld_price_trust_cost',
      'Withholding price/location is a lead funnel with an observed trust cost (repeated unanswered price questions) — chosen explicitly, completeness is the default (n=1).'));
    if (s.hasReplyTemplate !== true) {
      issues.push(fail('withheld_price_no_reply_template',
        'Withheld-price mode requires a pinned-comment/DM reply template ready before publish (n=1).'));
    }
  }
  return { issues, mode };
}

// --- IG: landmark-anchored offer stack ---
export function landmarkOfferAudit(input: {
  locationText?: string;
  offers?: Array<{ kind?: string; condition?: string }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['locationText', 'offers']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Offer-stack input corrupt — withheld.')] };
  const loc = cleanText(s.locationText, 200, 'Location', issues);
  if (loc && !/opposite|near|next to|behind|above|below|beside|landmark|hospital|school|station|mall|temple|chowk|circle/i.test(loc)) {
    issues.push(warn('location_address_only',
      'Local-business location is address-only — anchor it to the nearest landmark plus locality in the first overlay (n=1).'));
  }
  const order: Record<string, number> = { universal: 0, threshold: 1, occasion: 2 };
  let last = -1;
  if (Array.isArray(s.offers)) s.offers.forEach((offer, i) => {
    if (!isRec(offer)) return;
    if (typeof offer.condition !== 'string' || !offer.condition.trim()) {
      issues.push(warn('offer_no_condition',
        `Offer ${i + 1} has no condition on screen (threshold/occasion/expiry) — every offer carries its condition when mentioned; figures creator-supplied only (n=1).`));
    }
    const rank = order[String(offer.kind ?? '').toLowerCase()];
    if (rank !== undefined) {
      if (rank < last) issues.push(warn('offer_stack_order',
        'Offer stack out of order — sequence universal, then threshold, then occasion (n=1).'));
      last = Math.max(last, rank);
    }
  });
  return { issues };
}

// --- YT: meme insert taxonomy (flash capped by safety gate) ---
export type MemeInsertKind = 'quick_react' | 'diy_labelled' | 'flash_punctuate';
export function memeInsertPlan(input: {
  job?: string; flashPerSec?: number; licenceRecorded?: boolean;
}): { issues: SweepIssue[]; kind: MemeInsertKind } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['job', 'flashPerSec', 'licenceRecorded']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Meme-insert input corrupt — withheld.')], kind: 'quick_react' };
  const job = cleanText(s.job, 120, 'Meme job', issues).toLowerCase();
  const kind: MemeInsertKind = /label|role|relabel|scene/.test(job) ? 'diy_labelled'
    : /punctuat|flash|emphasis/.test(job) ? 'flash_punctuate' : 'quick_react';
  if (kind === 'flash_punctuate' && num(s.flashPerSec) && s.flashPerSec > 3) {
    issues.push(fail('meme_flash_over_safety_cap',
      'Flash meme exceeds the flash-safety cap (no more than 3 flashes/sec) — keep shake/blur, cap or drop the white flash; existing gate is not weakened.'));
  }
  if (s.licenceRecorded !== true) {
    issues.push(warn('meme_licence_unrecorded',
      'Meme/clip asset licence unknown and source not recorded — record source, keep human approval; matting/labelling never clears rights.'));
  }
  return { issues, kind };
}

// --- YT: audio-meme voice-processing palette ---
export function audioMemeAudit(input: {
  processedLines?: number; runtimeSec?: number; peakDbfs?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['processedLines', 'runtimeSec', 'peakDbfs']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Audio-meme input corrupt — withheld.')] };
  if (num(s.processedLines) && num(s.runtimeSec) && s.runtimeSec > 0
    && s.processedLines > Math.max(2, s.runtimeSec / 15)) {
    issues.push(warn('audio_meme_overused',
      'Voice-processing punchline applied too often — ration to tagged punchline lines only, one preset per line (n=1).'));
  }
  if (num(s.peakDbfs) && s.peakDbfs > -1) {
    issues.push(fail('audio_meme_clipping',
      'Processed line peaks above -1 dBFS — level-check after pitch/bass/reverb processing before export (n=1).'));
  }
  return { issues };
}

// --- YT: reference-shot matching tolerance ---
export function referenceShotMatchAudit(input: {
  heroBrightness?: number; heroWhiteBalanceK?: number;
  clips?: Array<{ id?: string; brightness?: number; whiteBalanceK?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['heroBrightness', 'heroWhiteBalanceK', 'clips']);
  if (!s || !Array.isArray(s.clips)) return { issues: [fail('sweep17_corrupt', 'Shot-match input corrupt — withheld.')] };
  s.clips.forEach((clip, i) => {
    if (!isRec(clip)) return;
    if (num(s.heroBrightness) && num(clip.brightness)
      && Math.abs(clip.brightness - s.heroBrightness) > 0.15) {
      issues.push(warn('shot_brightness_mismatch',
        `Clip ${i + 1} brightness distance from hero reference beyond tolerance — correct toward the hero shot before grading (n=1 hypothesis threshold).`));
    }
    if (num(s.heroWhiteBalanceK) && num(clip.whiteBalanceK)
      && Math.abs(clip.whiteBalanceK - s.heroWhiteBalanceK) > 800) {
      issues.push(warn('shot_wb_mismatch',
        `Clip ${i + 1} white-balance distance from hero reference beyond tolerance — match scopes to the hero, do not eyeball per clip (n=1 hypothesis threshold).`));
    }
  });
  return { issues };
}

// --- YT: HDR/HLG ingest tone-map gate ---
export function hdrIngestGate(input: {
  transferFunction?: string; toneMappedBeforeGrade?: boolean;
}): { issues: SweepIssue[]; needsToneMap: boolean } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['transferFunction', 'toneMappedBeforeGrade']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'HDR input corrupt — withheld.')], needsToneMap: false };
  const tf = cleanText(s.transferFunction, 40, 'Transfer function', issues).toLowerCase();
  const needsToneMap = /hlg|hdr|pq|st2084/.test(tf);
  if (needsToneMap && s.toneMappedBeforeGrade !== true) {
    issues.push(fail('hdr_not_tone_mapped',
      'HDR/HLG upload would render blown/desaturated in SDR — tone-map on ingest before any grade/LUT (n=1).'));
  }
  return { issues, needsToneMap };
}

// --- YT: eye-trace continuity across cuts ---
export function eyeTraceAudit(input: {
  cuts?: Array<{ fromX?: number; fromY?: number; toX?: number; toY?: number }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['cuts']);
  if (!s || !Array.isArray(s.cuts)) return { issues: [fail('sweep17_corrupt', 'Eye-trace input corrupt — withheld.')] };
  s.cuts.forEach((cut, i) => {
    if (!isRec(cut) || !num(cut.fromX) || !num(cut.fromY) || !num(cut.toX) || !num(cut.toY)) return;
    const jump = Math.hypot(cut.toX - cut.fromX, cut.toY - cut.fromY);
    if (jump > 0.45) {
      issues.push(warn('eye_trace_large_jump',
        `Cut ${i + 1} focal jump is large — place the next key element near the eye landing point or prefer B-roll/crop minimising the jump (n=1 hypothesis threshold).`));
    }
  });
  return { issues };
}

// --- YT: breathe-after-peak hold ---
export function breatheAfterPeakAudit(input: {
  beats?: Array<{ kind?: string; holdSec?: number; newInfo?: boolean }>;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['beats']);
  if (!s || !Array.isArray(s.beats)) return { issues: [fail('sweep17_corrupt', 'Beat input corrupt — withheld.')] };
  const beats = s.beats as unknown[];
  beats.forEach((beat, i) => {
    if (!isRec(beat) || !/payoff|punchline|reveal|peak/.test(String(beat.kind ?? '').toLowerCase())) return;
    const next = beats[i + 1];
    const hold = num(beat.holdSec) ? beat.holdSec : 0;
    if (isRec(next) && next.newInfo === true && hold < 0.6) {
      issues.push(warn('peak_no_breathe_hold',
        'New information starts immediately after a peak with no processing hold — insert a short reaction/ambient hold first (n=1).'));
    }
  });
  return { issues };
}

// --- YT: platform title field rules + swap pack ---
export function titleFieldAudit(input: {
  title?: string; alternateTitle?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['title', 'alternateTitle']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Title input corrupt — withheld.')] };
  const title = cleanText(s.title, 200, 'Title', issues);
  if (title.length > 55) {
    issues.push(warn('title_over_char_budget',
      'Platform title over ~55 characters risks truncation (creator claim, n=1) — shorten without closing the curiosity loop.'));
  }
  if (title && !/\?|why|how|never|stop|wrong|secret|before|until|nobody|everyone/i.test(title)) {
    issues.push(warn('title_no_open_loop',
      'Platform title opens no curiosity loop — give a reason to click while keeping the promise literally payable in-reel (n=1).'));
  }
  if (!cleanText(s.alternateTitle, 200, 'Alternate title', issues)) {
    issues.push(warn('title_no_swap_alternate',
      'Export pack needs a pre-written alternate title for the 24-hour swap check; human applies any swap, nothing auto-publishes (creator claim, n=1).'));
  }
  return { issues };
}

// --- Readings: opening-ownership remix picker ---
export function remixOpeningPlan(input: {
  needsOriginalThroughout?: boolean; needsSetupOnly?: boolean;
  borrowedSec?: number; ownHookFirstFrame?: boolean;
}): { issues: SweepIssue[]; route: 'duet' | 'stitch' | 'rebuild' } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['needsOriginalThroughout', 'needsSetupOnly', 'borrowedSec', 'ownHookFirstFrame']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Remix input corrupt — withheld.')], route: 'rebuild' };
  const route = s.needsOriginalThroughout === true ? 'duet'
    : s.needsSetupOnly === true ? 'stitch' : 'rebuild';
  if (route === 'stitch') {
    if (num(s.borrowedSec) && s.borrowedSec > 2.5) {
      issues.push(warn('stitch_borrowed_too_long',
        'Stitch borrowed segment over ~2.5s inherits a cold opening — shorten toward ~2s and reclaim frame one (vendor library, n=1).'));
    }
    if (s.ownHookFirstFrame !== true) {
      issues.push(fail('stitch_no_own_hook',
        'Stitch needs own text hook from the first frame — opening ownership decides the route (vendor library, n=1).'));
    }
  }
  if (route === 'duet') {
    issues.push(warn('duet_role_split',
      'Duet: one side must clearly be spectacle, the other commentary/correction, or both faces compete (vendor library, n=1). Judge by follows/sends, not raw views.'));
  }
  return { issues, route };
}

// --- Readings: model-reply comment seeding ---
export function modelReplyAudit(input: {
  prompt?: string; modelReply?: string; ctaCount?: number;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['prompt', 'modelReply', 'ctaCount']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Comment input corrupt — withheld.')] };
  const prompt = cleanText(s.prompt, 300, 'Comment prompt', issues);
  if (/thoughts\?|what do you think\??$|comment below/i.test(prompt.trim())) {
    issues.push(warn('comment_prompt_open_ended',
      'Open-ended comment prompt sets no reply norm — use A/B, fill-in-blank, or rating-plus-one-change shape (n=1).'));
  }
  if (!cleanText(s.modelReply, 300, 'Model reply', issues)) {
    issues.push(warn('comment_no_model_reply',
      'Ship a pinned model reply in the exact shape wanted — commenters copy the visible pattern (n=1).'));
  }
  if (num(s.ctaCount) && s.ctaCount > 1) {
    issues.push(warn('comment_competing_ctas',
      'Multiple competing CTAs dilute the comment norm — one ask per reel (n=1).'));
  }
  return { issues };
}

// --- Readings: transportation arc, no lesson tag ---
export function transportationArcAudit(input: {
  goal?: string;
  beats?: Array<{ kind?: string; hasPerson?: boolean }>;
  endingKind?: string;
}): { issues: SweepIssue[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['goal', 'beats', 'endingKind']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Story input corrupt — withheld.')] };
  const goal = cleanText(s.goal, 200, 'Goal', issues).toLowerCase();
  const beats = Array.isArray(s.beats) ? s.beats : [];
  if (/persuad|sell|convince|belief/.test(goal) && beats.length
    && !beats.some((b) => isRec(b) && (b.hasPerson === true
      || /character|want|turn|event|scene/.test(String(b.kind ?? '').toLowerCase())))) {
    issues.push(warn('persuasion_claim_only',
      'Persuasion script is claim-only with no person/want/turn — arc absorbs, naked claim gets refereed (lab-story synthesis, n=1).'));
  }
  if (/lesson|moral|so the point|takeaway tag/i.test(String(s.endingKind ?? ''))) {
    issues.push(warn('lesson_tag_ending',
      'Ending on an explanatory lesson tag switches viewers to referee mode — end one beat after resolution, CTA separate (n=1).'));
  }
  return { issues };
}

// --- Readings: realistic-AI label eligibility gate ---
export function aiLabelGate(input: {
  assets?: Array<{ kind?: string; realistic?: boolean; aiGenerated?: boolean }>;
  platforms?: string[]; metadataPreserved?: boolean;
}): { issues: SweepIssue[]; labelRequiredFor: string[] } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['assets', 'platforms', 'metadataPreserved']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'AI-label input corrupt — withheld.')], labelRequiredFor: [] };
  const assets = Array.isArray(s.assets) ? s.assets : [];
  const realisticAi = assets.some((a) => isRec(a) && a.aiGenerated === true && a.realistic === true);
  const platforms = Array.isArray(s.platforms)
    ? s.platforms.filter((p): p is string => typeof p === 'string') : [];
  const labelRequiredFor = realisticAi ? platforms : [];
  if (realisticAi) {
    issues.push(warn('ai_label_required',
      'Realistic AI asset present — publish pack must carry the AI-label toggle instruction per platform (secondary policy summaries, n=1; verify current platform rules at publish). Never advise evading detection.'));
    if (s.metadataPreserved !== true) {
      issues.push(warn('ai_metadata_stripped',
        'Preserve C2PA/IPTC provenance metadata on export instead of stripping it (secondary summaries, n=1).'));
    }
  }
  return { issues, labelRequiredFor };
}

// --- Readings: dialogue-to-bed ratio + dynamic range ---
export function dialogueBedAudit(input: {
  dialogueDb?: number; bedDb?: number; dialogueRangeDb?: number;
}): { issues: SweepIssue[]; ratioDb: number | null } {
  const issues: SweepIssue[] = [];
  const s = snap(input, ['dialogueDb', 'bedDb', 'dialogueRangeDb']);
  if (!s) return { issues: [fail('sweep17_corrupt', 'Audio input corrupt — withheld.')], ratioDb: null };
  let ratioDb: number | null = null;
  if (num(s.dialogueDb) && num(s.bedDb)) {
    ratioDb = s.dialogueDb - s.bedDb;
    if (ratioDb < 6) {
      issues.push(warn('dialogue_bed_ratio_low',
        'Dialogue sits under +6 dB over the bed — phone/noise intelligibility risk; duck or compress toward +6 to +10 dB (vendor recommendation, n=1 hypothesis).'));
    }
  }
  if (num(s.dialogueRangeDb) && s.dialogueRangeDb > 15) {
    issues.push(warn('dialogue_range_wide',
      'Dialogue dynamic range over ~15 dB — quiet lines will vanish on phones; compress range (vendor recommendation, n=1 hypothesis).'));
  }
  return { issues, ratioDb };
}

export function sweep20261217PromptBlock(input: {
  niche?: string; goal?: string; buyerDetail?: string;
  userOverrideMode?: string;
}): string {
  const issues: SweepIssue[] = [];
  const s = snap(input ?? {}, ['niche', 'goal', 'buyerDetail', 'userOverrideMode']) ?? {};
  const niche = cleanText(s.niche, 120, 'Niche', issues).toLowerCase();
  const goal = cleanText(s.goal, 300, 'Goal', issues).toLowerCase();
  const buyerDetail = cleanText(s.buyerDetail, 1200, 'Buyer detail', issues);
  const hay = `${niche} ${goal}`;
  const rules: string[] = [
    'After a payoff/punchline/reveal, insert a short reaction/ambient breathe hold before any new spoken information.',
    'Platform title (not on-screen): under ~55 characters, opens a curiosity loop the reel literally pays off; ship a pre-written alternate for a human 24-hour swap check.',
    'Comment goal: prompt in A/B, fill-blank or rating-plus-one-change shape with a pinned model reply in that exact shape; one CTA only.',
    'Persuasion: prefer character-want-turn arc over naked claim; end one beat after resolution with no explanatory lesson tag.',
    'Realistic AI person/scene/voice/music: flag AI-label toggle per platform in the publish pack and preserve provenance metadata; never evade detection.',
    'Dialogue at least +6 dB over the music/effects bed, dialogue range compressed toward 15 dB or less for phone listening (hypothesis targets).',
    'Meme inserts by job: quick react, DIY tracked role labels with dialogue stripped, or punctuation (shake/blur; flash capped at 3/sec). Voice-processing punchline on one tagged line only. Meme licence unknown, source recorded.',
    'Mixed-source clips match one hero reference shot (brightness/white balance) before grading; HDR/HLG uploads tone-map on ingest first.',
  ];
  if (/beauty|skincare|routine|hair|makeup/.test(hay)) {
    rules.push('Beauty/routine: every step carries its state condition (on damp skin, while tacky, seal last) ordered by dependency; disclosure before first product claim; universal/invisible claims tested on the hardest case with claim text shown before the test.');
  }
  if (/real estate|property|listing|cafe|restaurant|salon|gym|clinic|local|shop/.test(hay)) {
    const listing = listingSpecPlan({ goal, userOverride: typeof s.userOverrideMode === 'string' ? s.userOverrideMode : undefined, specStripInFirst3s: true, hasReplyTemplate: true });
    rules.push(listing.mode === 'withhold_for_leads'
      ? 'Listing lead mode (explicit): price/location withheld only with pinned/DM reply template ready; trust cost disclosed.'
      : 'Listing completeness: price + locality + size strip in first 3 seconds; every number identical across voice, caption and on-screen text.');
    rules.push('Local business: locate by nearest landmark plus locality; offers sequenced universal to threshold to occasion, each with its condition on screen; figures creator-supplied only.');
  }
  if (/remix|duet|stitch|trend|reference/.test(hay)) {
    rules.push('Remix route by opening ownership: original throughout = duet with spectacle/commentary split; setup only = stitch borrowed clip ~2s with own hook text frame one; otherwise rebuild the format.');
  }
  if (buyerDetail) rules.push(`Buyer-supplied detail (only figures allowed): ${buyerDetail}`);
  else rules.push('No buyer figures supplied — keep figure-free or ask; never invent amounts, prices, offers or results.');
  for (const i of issues) rules.push(i.message);
  return [
    `Technique sweep 17 Dec 2026 (${SWEEP_20261217_EVIDENCE}):`,
    ...rules.map((r) => `- ${r}`),
    '- Human approval gate unchanged; nothing auto-publishes; licence unknown stays unknown.',
  ].join('\n');
}
