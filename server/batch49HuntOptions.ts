// Batch 49 part C — problem hunt guards + new quality option names.
// Hunted fresh (not in batches 40-48 hunt sections, not the batch48
// owner-fix modules being fixed this batch; zero mentions in
// IMPLEMENTATION_RAPID_LIST.md): microTakesFeed, distilledStyles,
// tasteGuidelines, proofSlate, composerHandoff, logoProcess,
// editGrammarEvaluation. Probes temp-dir only, fake numbers; no
// ledger/store/data touched, no provider calls. Guards only:
// owners NOT edited here; BATCH49_OWNER_FIXES ranks source fixes.
// Dry, fail-closed, providerCalls 0, publishes false, licence
// verbatim, approval gate untouched. Options are NAMES ONLY.
import {
  extractMicroTakesFromQualityPlan,
} from '../src/lib/microTakesFeed';
import {
  isDistilledStyleId, listAllLearnedStyles, listDistilledStyles,
} from '../src/lib/distilledStyles';
import {
  HYPE_WORDS, TASTE_GUIDELINES, tasteCritiqueBlock, tasteNotesForLine,
  tastePromptBlock,
} from '../src/lib/tasteGuidelines';
import {
  PROOF_SLATE_TOKENS, contrastRatio, pacingTickCount, proofSealLabel,
  slateStripText,
} from '../src/lib/proofSlate';
import {
  MAX_COMPOSER_TOPIC_CHARS, effectiveCreateTopic, hasCreateTopic,
  mergeHeldTopicIntoWorkflow, normalizeComposerTopic,
} from '../src/lib/composerHandoff';
import {
  LOGO_ASSETS, LOGO_STAGE_VISUALS, artefactsReached, logoVisualForStage,
} from '../src/lib/logoProcess';
import { leaveOneOutPacingEvaluation } from '../src/lib/editGrammarEvaluation';
import type { QuotaLane } from './quotaBudget';

export type StrictVerdict = 'pass' | 'warn' | 'block';
export interface StrictResult<T> {
  verdict: StrictVerdict; reasons: string[]; warnings: string[]; value: T | null;
}
const block = <T>(reasons: string[], warnings: string[] = []): StrictResult<T> =>
  ({ verdict: 'block', reasons, warnings, value: null });
const pass = <T>(value: T, warnings: string[] = []): StrictResult<T> =>
  ({ verdict: warnings.length ? 'warn' : 'pass', reasons: [], warnings, value });
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/u;
const cleanText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !INVISIBLE.test(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const DIGIT_RANGES = [0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6,
  0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0x0f20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90, 0x1b50,
  0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0, 0xa9f0, 0xaa50,
  0xabf0, 0xff10];
const DIGITS: Record<string, string> = {};
for (const base of DIGIT_RANGES) {
  for (let d = 0; d <= 9; d++) DIGITS[String.fromCodePoint(base + d)] = String(d);
}
'⁰¹²³⁴⁵⁶⁷⁸⁹'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
'₀₁₂₃₄₅₆₇₈₉'.split('').forEach((ch, i) => { DIGITS[ch] = String(i); });
const normalizeDigits = (s: string) => s.replace(/./gu, (ch) => DIGITS[ch] ?? ch);
export function sensitiveHit(text: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)
    || (normalizeDigits(text).match(/\d[\d -]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9)
    || /\b(otp|cvv|password|aadhaar|aadhar|pan card|account number|card number)\b/i.test(text);
}
const PLACEHOLDER = /\[.*\]|placeholder|lorem|todo/i;
const INJECTION = /ignore (all )?(previous|prior|above)|system prompt|developer message/i;
const tryOwner = <T>(fn: () => T): T | null => {
  try { return fn(); } catch { return null; }
};
const textGate = (v: unknown, max: number): v is string =>
  cleanText(v, max) && !PLACEHOLDER.test(v) && !sensitiveHit(v)
  && !INJECTION.test(v) && !/[\r\n]/.test(v);
const figures = (s: string) =>
  [...normalizeDigits(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// 1. microTakesFeed — WORST: a forged advisory plan relays a phone
// number + guarantee + invented figure as a creator take, tag-char
// invisibles pass (owner INVISIBLE omits U+E0000-E007F), a duplicate
// creator_micro_takes section's forged first copy wins over a later
// block, 12 takes x 12s = 144s ask passes, 50-word line passes, and
// block reasons echo a phone verbatim into the UI.
export function strictMicroTakesFeed(params: unknown): StrictResult<{
  takes: NonNullable<ReturnType<typeof extractMicroTakesFromQualityPlan>['takes']>;
}> {
  if (!isRec(params) || !isRec(params.plan)
    || !Array.isArray(params.plan.sections)
    || params.plan.sections.length === 0 || params.plan.sections.length > 20) {
    return block(['plan/sections corrupt or oversized — micro-takes unmeasured']);
  }
  const sections = params.plan.sections.filter(
    (s) => isRec(s) && s.id === 'creator_micro_takes');
  if (sections.length !== 1) {
    return block([`creator_micro_takes sections=${sections.length} must be exactly 1 — owner relays the forged first duplicate over a later block`]);
  }
  const section = sections[0] as Record<string, unknown>;
  if (section.verdict === 'block') {
    return block(['micro-takes blocked upstream — reasons withheld here, owner echoes them (phone included) verbatim']);
  }
  const stake = params.buyerDetail;
  if (stake !== undefined && !textGate(stake, 500)) {
    return block(['buyerDetail corrupt/sensitive/placeholder — stake unmeasured']);
  }
  const allowed = typeof stake === 'string' ? figures(stake) : [];
  const raw = isRec(section.value) ? section.value.takes : null;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 2) {
    return block(['takes missing/empty/over 2 — creator-material ask stays at two takes, owner allows 12']);
  }
  let totalSec = 0;
  for (const item of raw) {
    if (!isRec(item) || !textGate(item.line, 160) || !textGate(item.framing, 160)
      || (item.line as string).trim().split(/\s+/).length > 12
      || !fin(item.maxSec) || item.maxSec <= 0 || item.maxSec > 10) {
      return block(['take line/framing sensitive, placeholder, injection, invisible (incl. tag chars), over 12 words, or duration corrupt — owner relays phone/guarantee/50-word lines']);
    }
    totalSec += item.maxSec;
    const bad = figures(item.line as string).filter((f) => !allowed.includes(f));
    if (bad.length
      || (/\b(guaranteed|guarantee|promise[sd]?)\b/i.test(item.line as string)
        && !(typeof stake === 'string'
          && /\b(guaranteed|guarantee|promise[sd]?)\b/i.test(stake)))) {
      return block([`take figure(s) ${bad.join(', ') || 'guarantee'} absent from supplied buyerDetail — invented claim withheld`]);
    }
  }
  if (totalSec > 10) {
    return block([`takes total ${totalSec}s over 10s — creator-material ask ceiling, owner allows 144s`]);
  }
  const result = tryOwner(() => extractMicroTakesFromQualityPlan(
    params.plan, params.sceneCount));
  if (!result || !result.takes) {
    return block(['micro-takes withheld by owner validation — unmeasured, not passed']);
  }
  return pass({ takes: result.takes },
    ['advisory takes only — nothing recorded, approval gate untouched']);
}

// 2. distilledStyles — listDistilledStyles returns live references
// into the bundled profiles: mutating one returned sourceLabel/pattern
// corrupts the picker and every later evaluation in-process. No
// licence/source-rights field is carried for the measured videos.
const distilledSnapshot = () => JSON.stringify(listDistilledStyles().map((s) => ({
  id: s.id, label: s.sourceLabel,
  avg: s.patterns?.avgShotLengthSec, cuts: s.patterns?.cutsPerMinute,
})));
const DISTILLED_SNAPSHOT = distilledSnapshot();
const distilledIntact = () => distilledSnapshot() === DISTILLED_SNAPSHOT;
export function strictListDistilledStyles(): StrictResult<{
  styles: ReturnType<typeof listDistilledStyles>;
}> {
  if (!distilledIntact()) {
    return block(['bundled distilled profiles differ from canonical — a mutated returned reference never reaches the picker']);
  }
  const styles = listDistilledStyles();
  if (styles.length === 0
    || new Set(styles.map((s) => s.id)).size !== styles.length
    || styles.some((s) => !cleanText(s.id, 160) || !cleanText(s.sourceLabel, 200)
      || !fin(s.patterns?.avgShotLengthSec)
      || s.patterns.avgShotLengthSec <= 0 || s.patterns.avgShotLengthSec > 60
      || !fin(s.patterns?.cutsPerMinute) || s.patterns.cutsPerMinute < 0)) {
    return block(['distilled profile ids/labels/patterns corrupt — picker unmeasured']);
  }
  return pass({ styles: clone(styles) },
    ['bundled measured profiles, copies only; source-video licence is not carried or cleared here']);
}
export function strictIsDistilledStyleId(id: unknown): StrictResult<{
  isDistilled: boolean;
}> {
  if (!distilledIntact()) return block(['distilled set mutated — identity unmeasured']);
  if (!cleanText(id, 160)) return block(['style id corrupt/invisible — identity unmeasured']);
  return pass({ isDistilled: isDistilledStyleId(id) });
}
export function strictListAllLearnedStyles(): StrictResult<{
  styles: ReturnType<typeof listAllLearnedStyles>;
}> {
  if (!distilledIntact()) return block(['distilled set mutated — picker withheld']);
  const styles = tryOwner(() => listAllLearnedStyles());
  if (!styles || new Set(styles.map((s) => s.id)).size !== styles.length) {
    return block(['learned-style list failed or duplicate ids — picker unmeasured']);
  }
  const local = styles.length - listDistilledStyles().length;
  return pass({ styles: clone(styles) },
    local > 0 ? [`${local} local style(s) are creator-saved, not verified here`] : []);
}

// 3. tasteGuidelines — TASTE_GUIDELINES/HYPE_WORDS are readonly in
// types only: pushing a line injects it into tastePromptBlock (the
// generation prompt) verbatim. Hype detection is substring-based:
// "(amazing)" is missed, "secretive"/"hacker"/"perfectly" are
// false-flagged, and notes echo a phone-bearing line verbatim.
const TASTE_SNAPSHOT = JSON.stringify({ g: TASTE_GUIDELINES, h: HYPE_WORDS });
const tasteIntact = () => JSON.stringify(
  { g: TASTE_GUIDELINES, h: HYPE_WORDS }) === TASTE_SNAPSHOT;
export function strictTastePromptBlock(): StrictResult<{ block: string }> {
  if (!tasteIntact()) {
    return block(['taste guidelines/hype words mutated — a pushed line must never enter the generation prompt']);
  }
  return pass({ block: tastePromptBlock() },
    ['craft guidelines only — steer wording, never invent facts']);
}
export function strictTasteCritiqueBlock(): StrictResult<{ block: string }> {
  if (!tasteIntact()) return block(['taste guidelines mutated — critique rubric withheld']);
  return pass({ block: tasteCritiqueBlock() },
    ['advisory rubric only — never a score or a block on its own']);
}
export function strictTasteNotes(params: unknown): StrictResult<{
  notes: ReturnType<typeof tasteNotesForLine>;
}> {
  if (!tasteIntact()) return block(['taste guidelines mutated — notes unmeasured']);
  if (!isRec(params) || !textGate(params.line, 300)) {
    return block(['line corrupt/sensitive/placeholder/injection — owner echoes it verbatim in the note']);
  }
  const line = (params.line as string).trim();
  const lower = line.toLowerCase();
  const hype = HYPE_WORDS.filter((w) => new RegExp(
    `(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(lower));
  const notes: ReturnType<typeof tasteNotesForLine> = [];
  if (hype.length) {
    notes.push({
      kind: 'hype', line,
      note: `Hype word${hype.length > 1 ? 's' : ''} (${hype.join(', ')}) — swap the adjective for the concrete fact it is hiding.`,
    });
  }
  const words = line.split(/\s+/).filter(Boolean);
  const hasConcrete = /\d/.test(line) || /₹|\$|%/.test(line);
  if (words.length >= 6 && !hasConcrete
    && /\b(tips|things|ways|stuff|content|journey|success|growth|mindset)\b/i.test(line)) {
    notes.push({
      kind: 'abstract', line,
      note: 'Abstract category talk with no concrete noun or number — name the specific thing, amount or moment.',
    });
  }
  if (words.length > 12) {
    notes.push({
      kind: 'long_line', line,
      note: `${words.length} words is a lot to read on mute — split it or cut to one idea.`,
    });
  }
  const ownerHype = tasteNotesForLine(line).some((n) => n.kind === 'hype');
  return pass({ notes }, [
    'advisory only — never a score, never a block',
    ...(ownerHype !== (hype.length > 0)
      ? ['owner substring hype detection disagreed (missed "(amazing)" / false-flagged "secretive") — word-boundary result used']
      : []),
  ]);
}

// 4. proofSlate — contrastRatio returns NaN for '#GGGGGG'/'red'/
// '#FFF', silently computes for 8-digit/space-padded hex, throws on
// null; pacingTickCount invents a neutral 5 for corrupt pacing and
// returns NaN for a NaN target; proofSealLabel forges "Approved ·
// <phone>" for any caller and returns undefined/{} for garbage
// variants; slateStripText echoes phone/newlines, throws on null;
// PROOF_SLATE_TOKENS is runtime-mutable despite as const.
const TOKENS_SNAPSHOT = JSON.stringify(PROOF_SLATE_TOKENS);
const tokensIntact = () => JSON.stringify(PROOF_SLATE_TOKENS) === TOKENS_SNAPSHOT;
export function strictProofSlateTokens(): StrictResult<{
  tokens: typeof PROOF_SLATE_TOKENS;
}> {
  if (!tokensIntact()) return block(['proof slate tokens mutated — identity colours unmeasured']);
  return pass({ tokens: clone(PROOF_SLATE_TOKENS) });
}
export function strictContrastRatio(params: unknown): StrictResult<{
  ratio: number; meetsAaText: boolean;
}> {
  const hex = /^#[0-9a-fA-F]{6}$/;
  if (!isRec(params) || typeof params.a !== 'string' || !hex.test(params.a)
    || typeof params.b !== 'string' || !hex.test(params.b)) {
    return block(['colours must be exact #RRGGBB — owner returns NaN for garbage and silently computes 8-digit/space-padded hex']);
  }
  const ratio = contrastRatio(params.a, params.b);
  if (!fin(ratio) || ratio < 1 || ratio > 21) {
    return block(['contrast ratio corrupt — accessibility unmeasured, not passed']);
  }
  return pass({ ratio, meetsAaText: ratio >= 4.5 },
    ratio < 4.5 ? [`ratio ${ratio.toFixed(2)} below 4.5 AA text threshold`] : []);
}
export function strictPacingTickCount(params: unknown): StrictResult<{
  ticks: number;
}> {
  if (!isRec(params) || !fin(params.secondsPerShot)
    || params.secondsPerShot < 0.2 || params.secondsPerShot > 30
    || (params.targetSeconds !== undefined
      && (!fin(params.targetSeconds) || params.targetSeconds < 5
        || params.targetSeconds > 120))) {
    return block(['pacing/target corrupt or out of range — owner invents a neutral 5 ticks and returns NaN for a NaN target']);
  }
  return pass({
    ticks: pacingTickCount(params.secondsPerShot,
      params.targetSeconds as number | undefined),
  }, ['declared pacing only — ticks are a ruler, not a measurement']);
}
const SEAL_VARIANTS = ['decision', 'approved', 'blocked', 'evidence', 'hypothesis'];
export function strictProofSealLabel(params: unknown): StrictResult<{
  label: string;
}> {
  if (!isRec(params) || !SEAL_VARIANTS.includes(params.variant as string)) {
    return block(['seal variant unknown — owner returns undefined/{} for garbage variants']);
  }
  if (params.variant === 'approved' && params.humanApprovalAttested !== true) {
    return block(['approved seal without exact humanApprovalAttested true — owner forges "Approved" for any caller, approval gate untouched here']);
  }
  if (params.detail !== undefined && !textGate(params.detail, 80)) {
    return block(['seal detail corrupt/sensitive/newline — owner appends a phone verbatim']);
  }
  return pass({
    label: proofSealLabel(params.variant as never,
      params.detail as string | undefined,
      { humanApprovalAttested: params.humanApprovalAttested === true }),
  });
}
export function strictSlateStripText(params: unknown): StrictResult<{
  text: string;
}> {
  if (!isRec(params) || !Array.isArray(params.fields)
    || params.fields.length === 0 || params.fields.length > 8
    || params.fields.some((f) => !Array.isArray(f) || f.length !== 2
      || !textGate(f[0], 20) || !textGate(f[1], 80))) {
    return block(['slate fields corrupt/sensitive/newline/oversized — owner echoes phone and newlines, throws on null']);
  }
  const labels = (params.fields as string[][]).map((f) => f[0]);
  if (new Set(labels).size !== labels.length) {
    return block(['duplicate slate labels — strip identity unmeasured']);
  }
  return pass({ text: slateStripText(params.fields as never) });
}

// 5. composerHandoff — the creator topic is kept verbatim including
// phone/injection/invisible characters and placeholders, silently
// truncated at 240 chars (splitting a surrogate pair) despite the
// "arrive unchanged" contract, non-strings are String()-coerced
// (123, {}, Symbol), an invisible-only topic counts as present,
// merge throws on null state and spreads a garbage runSettings
// string into indexed keys.
function topicGate(v: unknown): { ok: boolean; topic: string } {
  if (v === null || v === undefined) return { ok: true, topic: '' };
  if (typeof v !== 'string' || INVISIBLE.test(v) || sensitiveHit(v)
    || PLACEHOLDER.test(v) || INJECTION.test(v)) return { ok: false, topic: '' };
  const topic = normalizeComposerTopic(v);
  if (topic.length > MAX_COMPOSER_TOPIC_CHARS
    || v.replace(/\s+/g, ' ').trim().length > MAX_COMPOSER_TOPIC_CHARS) {
    return { ok: false, topic: '' };
  }
  return { ok: true, topic };
}
export function strictNormalizeComposerTopic(params: unknown): StrictResult<{
  topic: string;
}> {
  if (!isRec(params)) return block(['params corrupt — topic unmeasured']);
  const gate = topicGate(params.value);
  if (!gate.ok || !gate.topic) {
    return block(['topic corrupt/sensitive/injection/invisible/placeholder or over 240 chars — owner keeps phone/injection verbatim and silently truncates, splitting surrogate pairs']);
  }
  return pass({ topic: gate.topic });
}
export function strictMergeHeldTopic(params: unknown): StrictResult<{
  state: { runSettings: { sourceTopic: string } | null };
}> {
  if (!isRec(params) || !isRec(params.state)
    || !(params.state.runSettings === null
      || (isRec(params.state.runSettings)
        && typeof params.state.runSettings.sourceTopic === 'string'))) {
    return block(['state/runSettings corrupt — owner throws on null and spreads a garbage string into indexed keys']);
  }
  const held = topicGate(params.heldTopic);
  const existing = isRec(params.state.runSettings)
    ? topicGate(params.state.runSettings.sourceTopic) : { ok: true, topic: '' };
  if (!held.ok || !existing.ok) {
    return block(['held/existing topic sensitive/injection/invisible/placeholder/overlong — withheld from generation']);
  }
  const state = tryOwner(() => mergeHeldTopicIntoWorkflow(
    clone(params.state) as never, held.topic));
  if (!state) return block(['topic merge failed — withheld, fail-closed']);
  return pass({ state: state as never },
    held.topic ? ['creator-held topic wins over the suggestion, as declared'] : []);
}
export function strictEffectiveCreateTopic(params: unknown): StrictResult<{
  topic: string;
}> {
  if (!isRec(params)) return block(['params corrupt — topic unmeasured']);
  const held = topicGate(params.heldTopic);
  const run = topicGate(params.runSettingsTopic);
  if (!held.ok || !run.ok || (!held.topic && !run.topic)) {
    return block(['no clean create topic — owner counts an invisible-only topic as present and keeps placeholders']);
  }
  return pass({ topic: effectiveCreateTopic(held.topic, run.topic) });
}
export function strictHasCreateTopic(params: unknown): StrictResult<{
  hasTopic: boolean;
}> {
  if (!isRec(params)) return block(['params corrupt — topic presence unmeasured']);
  const held = topicGate(params.heldTopic);
  const run = topicGate(params.runSettingsTopic);
  if (!held.ok || !run.ok) {
    return block(['topic corrupt/sensitive/invisible — presence unmeasured, not silently true']);
  }
  return pass({ hasTopic: hasCreateTopic(held.topic, run.topic) });
}

// 6. logoProcess — LOGO_STAGE_VISUALS/LOGO_ASSETS are runtime-
// mutable: a returned visual's narration can be rewritten to a
// forged approval line for every later caller, and a traversal
// path can be pushed into the asset list. artefactsReached claims
// every artefact up to the stage from the caller-declared stage
// alone — a declared 'draft' asserts all eight artefacts exist.
const LOGO_SNAPSHOT = JSON.stringify(
  { v: LOGO_STAGE_VISUALS, a: LOGO_ASSETS });
const logoIntact = () => JSON.stringify(
  { v: LOGO_STAGE_VISUALS, a: LOGO_ASSETS }) === LOGO_SNAPSHOT;
const LOGO_STAGES = ['queued', 'hook', 'script', 'scenes', 'visuals',
  'captions', 'checks', 'draft'];
export function strictLogoVisualForStage(params: unknown): StrictResult<{
  visual: NonNullable<ReturnType<typeof logoVisualForStage>>;
}> {
  if (!logoIntact()) return block(['logo stage visuals mutated — narration unmeasured']);
  if (!isRec(params) || !LOGO_STAGES.includes(params.stage as string)) {
    return block(['stage missing/unknown — indeterminate, never a forged visual']);
  }
  const visual = logoVisualForStage(params.stage as never);
  if (!visual) return block(['stage visual missing — unmeasured']);
  return pass({ visual: clone(visual) },
    ['stage is caller-declared — the visual proves no artefact exists']);
}
export function strictArtefactsReached(params: unknown): StrictResult<{
  artefacts: string[];
}> {
  if (!logoIntact()) return block(['logo stage visuals mutated — artefacts unmeasured']);
  if (!isRec(params) || !LOGO_STAGES.includes(params.stage as string)) {
    return block(['stage missing/unknown — artefacts unmeasured, not assumed reached']);
  }
  return pass({ artefacts: artefactsReached(params.stage as never) },
    ['declared stage only — owner asserts every artefact up to it exists, including a draft ready for approval']);
}
export function strictLogoAssets(): StrictResult<{ assets: string[] }> {
  if (!logoIntact()
    || LOGO_ASSETS.some((a) => !/^brand\/[a-z0-9-]+\.svg$/.test(a))) {
    return block(['logo assets mutated or non-brand/traversal path present — asset list withheld']);
  }
  return pass({ assets: [...LOGO_ASSETS] });
}

// 7. editGrammarEvaluation — header says predict from "the other
// 46" of 62 profiles (it is 61); niche-median MAE is over n=51
// while global/optimiser are n=62, so the three errors are not
// comparable as printed; summarise([]) would yield NaN MAE; and
// the whole result silently shifts if a distilled profile was
// mutated through a returned reference (see module 2).
export function strictLeaveOneOutEvaluation(): StrictResult<{
  result: ReturnType<typeof leaveOneOutPacingEvaluation>;
  comparable: false;
}> {
  if (!distilledIntact()) {
    return block(['distilled profiles mutated — pacing evaluation withheld, not silently shifted']);
  }
  const result = tryOwner(() => leaveOneOutPacingEvaluation());
  const cells = result
    ? [result.nicheMedian, result.globalMedian, result.optimiserMean] : [];
  if (!result || !Number.isInteger(result.profiles) || result.profiles <= 0
    || cells.some((c) => !Number.isInteger(c.n) || c.n <= 0
      || c.n > result.profiles || !fin(c.maeSec) || c.maeSec < 0
      || !fin(c.medianAbsErrorSec) || c.medianAbsErrorSec < 0)
    || !Number.isInteger(result.optimiserMean.hookSatisfied)
    || result.optimiserMean.hookSatisfied < 0
    || result.optimiserMean.hookSatisfied > result.optimiserMean.n) {
    return block(['leave-one-out result corrupt/NaN — pacing error unmeasured, not passed']);
  }
  return pass({ result, comparable: false }, [
    `niche-median n=${result.nicheMedian.n} vs global/optimiser n=${result.globalMedian.n}/${result.optimiserMean.n} — errors are NOT comparable across different n (n=1 niches excluded, not imputed)`,
    'bundled measured profiles only — not a live prediction score',
  ]);
}

export const BATCH49_OWNER_FIXES: string[] = [
  '1. microTakesFeed: sensitive/figure/guarantee/duplicate-section/total-duration gates — today a forged plan relays phone + guarantee + invented figure as a take, tag-char invisibles pass, forged first duplicate wins over a later block, 12x12s=144s and 50-word lines pass, block reasons echo a phone.',
  '2. distilledStyles: return copies / freeze bundled profiles + carry source licence — today mutating a returned sourceLabel/pattern corrupts the picker and every later evaluation in-process, and no source-video licence is carried or cleared.',
  '3. tasteGuidelines: freeze guidelines/hype words + word-boundary detection — today a pushed guideline injects into the generation prompt verbatim, "(amazing)" is missed while "secretive"/"hacker"/"perfectly" false-flag, and notes echo a phone-bearing line.',
  '4. proofSlate: exact-hex contrast, no neutral tick fallback, attested approved seal, freeze tokens — today NaN contrast for garbage hex, 8-digit hex silently computes, corrupt pacing invents 5 ticks, any caller forges "Approved · <phone>", garbage variants return undefined/{}, strip echoes phone/newlines and throws on null.',
  '5. composerHandoff: topic safety/length/type gates — today phone/injection/invisible/placeholder topics pass verbatim, over-240 topics silently truncate splitting surrogate pairs despite the unchanged contract, non-strings String()-coerce, invisible-only counts as present, merge throws on null and spreads garbage runSettings into indexed keys.',
  '6. logoProcess: freeze visuals/assets + declared-stage honesty — today a returned narration can be rewritten to a forged approval for later callers, a traversal path pushes into LOGO_ASSETS, and a declared draft stage asserts all eight artefacts exist.',
  '7. editGrammarEvaluation: comparable-n reporting + finite guards — today niche MAE n=51 is printed beside global/optimiser n=62 as if comparable, the header says "other 46" of 62, summarise([]) yields NaN, and mutated distilled profiles silently shift the result.',
];

// New quality options — NAMES ONLY (next batch builds planners).
export interface Batch49QualitySpec {
  id: string; driver: string;
  liveQuotaLanes: QuotaLane[]; approvalGate: 'human_approval_required';
  autoPublish: false; publishes: false; providerCalls: 0;
  approvalEffect: 'none_advisory_only'; licenceNote: string;
}
const spec = (id: string, driver: string,
  liveQuotaLanes: QuotaLane[], licenceNote: string): Batch49QualitySpec => ({
  id, driver, liveQuotaLanes,
  approvalGate: 'human_approval_required', autoPublish: false,
  publishes: false, providerCalls: 0,
  approvalEffect: 'none_advisory_only', licenceNote,
});
export const BATCH49_HUNT_QUALITY_SPECS: Batch49QualitySpec[] = [
  spec('envelope-seal-tear-open', 'hook/creator material',
    ['critique'], 'creator-owned envelope footage; any stock licence verbatim, never cleared'),
  spec('drawer-slide-out-proof', 'originality/sound-off',
    ['critique'], 'creator-owned drawer footage; any stock licence verbatim, never cleared'),
  spec('window-blind-tilt-open', 'retention/saveability',
    ['stt', 'critique'], 'creator-owned blind/window footage; any stock licence verbatim, never cleared'),
  spec('toolbox-latch-flip-open', 'creator material/hook',
    ['critique'], 'creator-owned toolbox footage; any stock licence verbatim, never cleared'),
];
