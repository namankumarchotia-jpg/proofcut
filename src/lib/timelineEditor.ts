/**
 * Timeline editor + hook variants + critique repair + export presets (v3).
 *
 * Pure, deterministic logic only. No provider calls, no invented metrics:
 * hook variants are labelled templates built from the reel's own words,
 * critique fixes are mechanical repairs of measured/rule failures, and
 * export QA reports only fields that were actually measured (anything
 * unmeasured is reported as not_measured, never filled in).
 */
import type { ReelRun, ReelScene } from '../types/studio';
import { beatRecutFingerprint, BEAT_RECUT_WINDOW_MAX_SEC } from './beatSnappedRecut';
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

/** Editor bounds. Generation pacing is narrower (recipe 2.0–8.5s); the
 * editor allows a wider manual range but never a flash frame or a stall. */
export const MIN_SCENE_SEC = 0.8;
/** Softened v4 (restriction audit): a held shot / long explainer is a
 * creative choice, not an error. Caps remain only as runaway guards
 * far beyond any reel format; floors stay (flash frames are unreadable). */
export const MAX_SCENE_SEC = 600;
export const MAX_TOTAL_SEC = 3600;
export const MIN_CAPTION_SEC = 0.4;
export const MAX_SCENES = 1000;
/** Caption text cap: was 160 chars (silent truncation). 400 fits a
 * two-line caption with room; rendering wraps, lint still advises. */
export const MAX_CAPTION_CHARS = 2000;
/** Advisory only: scenes past this get a split suggestion in critique
 * repair. It is not a limit — keeping the long scene is the user's call. */
export const LONG_SCENE_ADVISORY_SEC = 15;

const round2 = (n: number) => Math.round(n * 100) / 100;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Batch 68 owner fix (batch67 hunt #1, worst): a phone/guarantee hook
// was templated verbatim into variants, EXPORT_PRESETS was mutable,
// unknown presets silently defaulted, and totals/split/caption
// windows threw on NaN/Infinity. Text is screened on an NFKC /
// invisible-stripped / separator-normalised fold (sensitive,
// guarantee/clearance/non-commercial, injection) and withheld with
// no echo; corrupt numbers fail closed unmeasured, never throw.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
const INJECTION_B68 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  return captionHasSensitivePattern(v) || CLAIM_B68.test(folded)
    || INJECTION_B68.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const optUnsafeB68 = (v: unknown, max: number): boolean =>
  v !== undefined && v !== null && v !== '' && unsafeTextB68(v, max);

/**
 * Corrupt scene durations fail closed unmeasured (batch 29; batch 68
 * no-throw): totals read NaN, starts read [], caption windows read
 * 0s, and timeline ops return ok:false — never an Infinity/negative
 * timeline that renders or approves as if measured, and the corrupt
 * value itself is never echoed.
 */
function corruptDurationIndex(scenes: readonly Pick<ReelScene, 'durationSec'>[]): number {
  if (!Array.isArray(scenes) || scenes.length > MAX_SCENES) return 0;
  return scenes.findIndex(
    (s) => !isRec(s) || !finite(s.durationSec) || s.durationSec <= 0
      || s.durationSec > MAX_TOTAL_SEC,
  );
}
const durationsMeasurable = (
  scenes: unknown,
): scenes is Pick<ReelScene, 'durationSec'>[] =>
  Array.isArray(scenes) && scenes.length <= MAX_SCENES
  && corruptDurationIndex(scenes as never) < 0;

export type TimelineOp =
  | { type: 'trim'; sceneIndex: number; durationSec: number }
  | { type: 'split'; sceneIndex: number; atSec: number }
  | { type: 'move'; sceneIndex: number; toIndex: number }
  | { type: 'caption_timing'; sceneIndex: number; offsetSec: number; durationSec: number }
  | { type: 'caption_text'; sceneIndex: number; text: string }
  /**
   * Batch 34: beat-snapped re-cut apply (planBeatSnappedRecut ->
   * applyBeatSnappedRecut in the UI). Server re-validates approval,
   * fingerprint, total preservation and the snap-window bound —
   * the client plan is never trusted as-is.
   */
  | {
      type: 'beat_recut';
      durationsSec: number[];
      inputFingerprint: string;
      approved: boolean;
    };

export interface TimelineResult {
  ok: boolean;
  scenes: ReelScene[];
  error?: string;
  /** Plain-language description of what changed, for audit/UI. */
  summary?: string;
}

export function totalDurationSec(scenes: Pick<ReelScene, 'durationSec'>[]): number {
  // Batch 124: throwing scene getters read NaN (unmeasured).
  try { return totalDurationSecInner(scenes); } catch { return NaN; }
}
function totalDurationSecInner(scenes: Pick<ReelScene, 'durationSec'>[]): number {
  if (!durationsMeasurable(scenes)) return NaN;
  const total = round2(scenes.reduce((a, s) => a + s.durationSec, 0));
  return Number.isFinite(total) && total <= MAX_TOTAL_SEC ? total : NaN;
}

/** Start time of each scene on the timeline, in order. [] = unmeasured. */
export function sceneStartsSec(scenes: Pick<ReelScene, 'durationSec'>[]): number[] {
  try { return sceneStartsSecInner(scenes); } catch { return []; }
}
function sceneStartsSecInner(scenes: Pick<ReelScene, 'durationSec'>[]): number[] {
  if (!durationsMeasurable(scenes) || !Number.isFinite(totalDurationSec(scenes))) return [];
  const starts: number[] = [];
  let cursor = 0;
  for (const s of scenes) {
    starts.push(round2(cursor));
    cursor += s.durationSec;
  }
  return starts;
}

function renumber(scenes: ReelScene[]): ReelScene[] {
  return scenes.map((s, i) => ({ ...s, sceneNumber: i + 1 }));
}

function fail(scenes: ReelScene[], error: string): TimelineResult {
  return { ok: false, scenes, error };
}

function validIndex(scenes: ReelScene[], i: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < scenes.length;
}

/** Split text at the word boundary nearest the given fraction. */
export function splitTextAtFraction(text: string, fraction: number): [string, string] {
  // Corrupt fraction or sensitive/claim text: both halves withheld
  // (['', '']) — never a silently emptied half, never an echo.
  if (unsafeTextB68(text, 20_000)
    || !finite(fraction) || fraction <= 0 || fraction >= 1) return ['', ''];
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [text.trim(), ''];
  const cut = Math.min(words.length - 1, Math.max(1, Math.round(words.length * fraction)));
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
}

export function applyTimelineOp(scenesIn: ReelScene[], op: TimelineOp): TimelineResult {
  // Batch 124: throwing scene/op getters read ok:false with a
  // generic error; readable scenes are returned unchanged, an
  // unreadable scene list reads [] — never throw echoing.
  try { return applyTimelineOpInner(scenesIn, op); } catch {
    let scenes: ReelScene[] = [];
    try {
      if (Array.isArray(scenesIn) && scenesIn.length <= MAX_SCENES) {
        scenes = scenesIn.map((sc) => ({ ...sc }));
      }
    } catch { scenes = []; }
    return fail(scenes, 'That timeline edit is corrupt (unreadable field); nothing was changed.');
  }
}
function applyTimelineOpInner(scenesIn: ReelScene[], op: TimelineOp): TimelineResult {
  if (!Array.isArray(scenesIn) || scenesIn.length > MAX_SCENES
    || scenesIn.some((s) => !isRec(s))) {
    return fail([], 'This draft has no measurable scene list to edit.');
  }
  if (!isRec(op) || typeof op.type !== 'string') {
    return fail(scenesIn, 'That timeline edit is corrupt; nothing was changed.');
  }
  const scenes = scenesIn.map((s) => ({ ...s }));
  if (op.type === 'beat_recut') {
    const corruptAt = corruptDurationIndex(scenes);
    if (corruptAt >= 0) {
      return fail(scenesIn, `Scene ${corruptAt + 1} has a corrupt duration; fix that scene before a beat re-cut.`);
    }
    if (op.approved !== true) {
      return fail(scenesIn, 'Beat-snapped re-cut not approved — boundaries unchanged (approval gate).');
    }
    const currentFingerprint = beatRecutFingerprint(
      scenes.map((sc, i) => ({ id: `scene-${i + 1}`, durationSec: sc.durationSec })),
    );
    if (op.inputFingerprint !== currentFingerprint) {
      return fail(
        scenesIn,
        'Scenes do not match the re-cut plan fingerprint (durations changed since planning) — re-plan instead of applying a stale re-cut.',
      );
    }
    if (!Array.isArray(op.durationsSec) || op.durationsSec.length !== scenes.length) {
      return fail(scenesIn, 'Beat re-cut must supply exactly one duration per scene — no scene added or dropped.');
    }
    const msOf = (sec: number) => Math.round(sec * 1000);
    let origBoundaryMs = 0;
    let newBoundaryMs = 0;
    for (let i = 0; i < scenes.length; i++) {
      const d = op.durationsSec[i];
      if (!Number.isFinite(d) || d < MIN_SCENE_SEC || d > MAX_SCENE_SEC) {
        return fail(scenesIn, `Beat re-cut scene ${i + 1} duration is outside ${MIN_SCENE_SEC}–${MAX_SCENE_SEC}s (value withheld).`);
      }
      origBoundaryMs += msOf(scenes[i].durationSec);
      newBoundaryMs += msOf(d);
      if (i < scenes.length - 1
        && Math.abs(newBoundaryMs - origBoundaryMs) > BEAT_RECUT_WINDOW_MAX_SEC * 1000) {
        return fail(
          scenesIn,
          `Beat re-cut boundary ${i + 1} moves more than the ${BEAT_RECUT_WINDOW_MAX_SEC}s snap window — that is a re-edit, not a snap.`,
        );
      }
    }
    if (newBoundaryMs !== origBoundaryMs) {
      return fail(scenesIn, 'Beat re-cut must preserve the total duration exactly.');
    }
    const moved = op.durationsSec.filter((d, i) => msOf(d) !== msOf(scenes[i].durationSec)).length;
    const next = scenes.map((sc, i) => ({ ...sc, durationSec: Math.round(op.durationsSec[i] * 1000) / 1000 }));
    return {
      ok: true,
      scenes: renumber(next),
      summary: `Beat-snapped re-cut applied on approval (${moved} scene duration(s) changed, total preserved)`,
    };
  }
  if (!validIndex(scenes, op.sceneIndex)) {
    return fail(scenesIn, 'That scene does not exist on this draft.');
  }
  // Any corrupt duration on the timeline blocks every op: totals,
  // starts and caption windows computed from it would be invented.
  const corrupt = corruptDurationIndex(scenes);
  if (corrupt >= 0) {
    return fail(
      scenesIn,
      `Scene ${corrupt + 1} has a corrupt duration (value withheld); ` +
        'fix that scene before editing the timeline.'
    );
  }
  const scene = scenes[op.sceneIndex];

  switch (op.type) {
    case 'trim': {
      const d = round2(Number(op.durationSec));
      if (!Number.isFinite(d) || d < MIN_SCENE_SEC || d > MAX_SCENE_SEC) {
        return fail(scenesIn, `Scene length must be between ${MIN_SCENE_SEC}s and ${MAX_SCENE_SEC}s.`);
      }
      const next = scenes.map((s, i) => (i === op.sceneIndex ? { ...s, durationSec: d } : s));
      if (totalDurationSec(next) > MAX_TOTAL_SEC) {
        return fail(scenesIn, `That would make the reel longer than ${MAX_TOTAL_SEC}s.`);
      }
      // Keep caption timing inside the new scene length. Corrupt
      // stored timing fails the trim instead of being rewritten as
      // NaN timing with ok:true.
      const s = next[op.sceneIndex];
      if (s.captionOffsetSec !== undefined || s.captionDurationSec !== undefined) {
        if (s.captionOffsetSec !== undefined && (!finite(s.captionOffsetSec) || s.captionOffsetSec < 0)) {
          return fail(scenesIn, `Scene ${op.sceneIndex + 1} caption start is corrupt (value withheld); fix caption timing before trimming.`);
        }
        if (s.captionDurationSec !== undefined && (!finite(s.captionDurationSec) || s.captionDurationSec <= 0)) {
          return fail(scenesIn, `Scene ${op.sceneIndex + 1} caption duration is corrupt (value withheld); fix caption timing before trimming.`);
        }
        const offset = Math.min(s.captionOffsetSec ?? 0, Math.max(0, d - MIN_CAPTION_SEC));
        const dur = Math.min(s.captionDurationSec ?? d - offset, d - offset);
        next[op.sceneIndex] = { ...s, captionOffsetSec: round2(offset), captionDurationSec: round2(dur) };
      }
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} trimmed to ${d}s` };
    }
    case 'split': {
      if (scenes.length >= MAX_SCENES) return fail(scenesIn, `A draft can have at most ${MAX_SCENES} scenes.`);
      const at = round2(Number(op.atSec));
      const total = scene.durationSec; // finite positive: checked above
      if (!Number.isFinite(at) || at < MIN_SCENE_SEC || total - at < MIN_SCENE_SEC) {
        return fail(scenesIn, `Split point must leave at least ${MIN_SCENE_SEC}s on each side (scene is ${total}s).`);
      }
      if (optUnsafeB68(scene.onScreenCaption, 20_000)
        || optUnsafeB68(scene.voiceoverLine, 20_000)) {
        return fail(scenesIn, `Scene ${op.sceneIndex + 1} caption/voice text is corrupt or withheld; fix it before splitting.`);
      }
      const fraction = at / total;
      const [capA, capB] = splitTextAtFraction(scene.onScreenCaption ?? '', fraction);
      const [voiceA, voiceB] = splitTextAtFraction(scene.voiceoverLine ?? '', fraction);
      const first: ReelScene = {
        ...scene, durationSec: at, onScreenCaption: capA, voiceoverLine: voiceA,
        // Caption timing described the unsplit scene; keeping the old
        // offset could leave it past the first half's end.
        captionOffsetSec: undefined, captionDurationSec: undefined,
        voiceLineStartSec: undefined, voiceLineEndSec: undefined,
      };
      const second: ReelScene = {
        ...scene, durationSec: round2(total - at), onScreenCaption: capB, voiceoverLine: voiceB,
        transitionIn: undefined, captionOffsetSec: undefined, captionDurationSec: undefined,
        voiceLineStartSec: undefined, voiceLineEndSec: undefined,
        // Voice audio was generated for the unsplit line.
        voiceStale: scene.voiceoverLine ? true : scene.voiceStale,
      };
      const next = [...scenes.slice(0, op.sceneIndex), first, second, ...scenes.slice(op.sceneIndex + 1)];
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} split at ${at}s into two scenes` };
    }
    case 'move': {
      if (!validIndex(scenes, op.toIndex)) return fail(scenesIn, 'That destination scene does not exist.');
      if (op.toIndex === op.sceneIndex) return fail(scenesIn, 'The scene is already there.');
      const next = [...scenes];
      const [moved] = next.splice(op.sceneIndex, 1);
      next.splice(op.toIndex, 0, moved);
      // First scene never carries a transition-in.
      const cleaned = next.map((s, i) => (i === 0 ? { ...s, transitionIn: undefined } : s));
      return { ok: true, scenes: renumber(cleaned), summary: `Scene ${op.sceneIndex + 1} moved to position ${op.toIndex + 1}` };
    }
    case 'caption_timing': {
      const offset = round2(Number(op.offsetSec));
      const dur = round2(Number(op.durationSec));
      const sceneDur = scene.durationSec; // finite positive: checked above
      if (!Number.isFinite(offset) || offset < 0) return fail(scenesIn, 'Caption start cannot be before the scene starts.');
      if (!Number.isFinite(dur) || dur < MIN_CAPTION_SEC) return fail(scenesIn, `Caption must show for at least ${MIN_CAPTION_SEC}s.`);
      if (offset + dur > sceneDur + 0.001) {
        return fail(scenesIn, `Caption would run past the scene end (${sceneDur}s). Shorten it or trim the scene longer first.`);
      }
      const next = scenes.map((s, i) =>
        i === op.sceneIndex ? { ...s, captionOffsetSec: offset, captionDurationSec: dur } : s);
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} caption shows ${offset}s–${round2(offset + dur)}s` };
    }
    case 'caption_text': {
      if (typeof op.text !== 'string') {
        return fail(scenesIn, 'Caption text must be text.');
      }
      const text = op.text.trim();
      if (unsafeTextB68(text, MAX_CAPTION_CHARS) && text.length <= MAX_CAPTION_CHARS) {
        return fail(scenesIn, 'Caption text is withheld (sensitive, claim or injection text); nothing was changed.');
      }
      if (text.length > MAX_CAPTION_CHARS) {
        // Never silently truncate the creator's words at the cap.
        return fail(
          scenesIn,
          `Caption is ${text.length} chars, over the ${MAX_CAPTION_CHARS}-char cap; shorten it deliberately instead of truncating it.`
        );
      }
      const next = scenes.map((s, i) => (i === op.sceneIndex ? { ...s, onScreenCaption: text } : s));
      return { ok: true, scenes: renumber(next), summary: `Scene ${op.sceneIndex + 1} caption text updated` };
    }
  }
}

/**
 * Caption window actually used at render: explicit timing, else whole
 * scene. Corrupt scene/caption timing reads a 0s unmeasured window
 * (batch 68 no-throw) instead of a NaN or silently clamped window
 * that renders at the wrong time; corrupt values are never echoed.
 */
export function captionWindowSec(scene: ReelScene): { offsetSec: number; durationSec: number; explicit: boolean } {
  try { return captionWindowSecInner(scene); } catch {
    return { offsetSec: 0, durationSec: 0, explicit: false };
  }
}
function captionWindowSecInner(scene: ReelScene): { offsetSec: number; durationSec: number; explicit: boolean } {
  const unmeasured = { offsetSec: 0, durationSec: 0, explicit: false };
  if (!isRec(scene) || !finite(scene.durationSec) || scene.durationSec <= 0
    || scene.durationSec > MAX_TOTAL_SEC) return unmeasured;
  const sceneDur = scene.durationSec;
  if (scene.captionOffsetSec === undefined && scene.captionDurationSec === undefined) {
    return { offsetSec: 0, durationSec: sceneDur, explicit: false };
  }
  const offset = scene.captionOffsetSec ?? 0;
  if (!finite(offset) || offset < 0 || offset >= sceneDur) return unmeasured;
  const dur = scene.captionDurationSec ?? sceneDur - offset;
  if (!finite(dur) || dur <= 0 || offset + dur > sceneDur + 0.001) return unmeasured;
  return { offsetSec: round2(offset), durationSec: round2(Math.min(dur, sceneDur - offset)), explicit: true };
}

// ── Hook variants (deterministic templates, labelled as templates) ──

export interface HookVariant {
  id: string;
  text: string;
  /** Always 'template' here — no provider is called. UI must label it. */
  source: 'template';
  templateName: string;
}

const cleanHook = (t: string) => t.replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');

/**
 * Template hook variants built only from the reel's own hook/topic words.
 * No new claims, numbers or promises are introduced; the creator picks
 * one (or none) and approval resets like any other content edit.
 */
export function hookVariants(input: { hook: string; title?: string; topic?: string }): HookVariant[] {
  try { return hookVariantsInner(input); } catch { return []; }
}
function hookVariantsInner(input: { hook: string; title?: string; topic?: string }): HookVariant[] {
  // Sensitive/guarantee/injection hook, title or topic: no variants
  // at all — the text is withheld, never templated or echoed.
  if (!isRec(input) || optUnsafeB68(input.hook, 500)
    || optUnsafeB68(input.title, 500) || optUnsafeB68(input.topic, 500)
    || (input.hook !== undefined && typeof input.hook !== 'string')) return [];
  const hook = cleanHook(typeof input.hook === 'string' ? input.hook : '');
  const topic = cleanHook(
    typeof input.topic === 'string' ? input.topic
      : typeof input.title === 'string' ? input.title : '',
  );
  const out: HookVariant[] = [];
  const seen = new Set<string>([hook.toLowerCase()]);
  const add = (templateName: string, text: string) => {
    const t = cleanHook(text);
    if (!t || t.split(/\s+/).length > 12 || seen.has(t.toLowerCase())) return;
    seen.add(t.toLowerCase());
    out.push({ id: `tpl-${out.length + 1}`, text: t, source: 'template', templateName });
  };
  if (hook) {
    const firstClause = cleanHook(hook.split(/[,;:—-]/)[0]);
    add('Shorter cut of your hook', firstClause);
    if (!hook.endsWith('?')) add('Question form', `${hook}?`);
    add('Direct address', `Watch this: ${hook.charAt(0).toLowerCase()}${hook.slice(1)}`);
  }
  if (topic) {
    add('Topic first', `${topic} — the part nobody shows you`);
    add('Before-you-start', `Before you start ${topic.charAt(0).toLowerCase()}${topic.slice(1)}, watch this`);
    add('Plain promise', `What actually happens with ${topic.charAt(0).toLowerCase()}${topic.slice(1)}`);
  }
  return out.slice(0, 5);
}

// ── Critique repair loop (deterministic fixes, no scores) ───────────

export interface CritiqueIssue {
  id: string;
  label: string;
  detail: string;
  /** Present only when a mechanical fix exists. */
  fix?: { label: string; op?: TimelineOp; hookText?: string };
}

/**
 * Issues derived from checks that already ran (coherence lint failures,
 * caption/voice mismatch data on the run) plus plain structural rules.
 * A fix is offered only where the repair is mechanical and safe; the
 * rest say what a human/provider rework must do. No score is computed.
 */
export function critiqueIssues(run: Pick<ReelRun, 'hook' | 'scenes' | 'coherenceLint' | 'critique'>): CritiqueIssue[] {
  // Batch 124: throwing run/scene/lint getters read one withheld
  // issue (no fix, no echo), never throw and never read clean.
  try { return critiqueIssuesInner(run); } catch {
    return [{
      id: 'corrupt-run-withheld',
      label: 'Draft checks are corrupt (details withheld)',
      detail: 'A draft field could not be read; re-run the checks on this draft.',
    }];
  }
}
function critiqueIssuesInner(run: Pick<ReelRun, 'hook' | 'scenes' | 'coherenceLint' | 'critique'>): CritiqueIssue[] {
  const issues: CritiqueIssue[] = [];
  if (!isRec(run)) return issues;
  const scenes = Array.isArray(run.scenes) ? run.scenes.slice(0, MAX_SCENES) : [];
  const failedRules = Array.isArray(run.coherenceLint?.failedRules)
    ? run.coherenceLint.failedRules.slice(0, 50) : [];
  for (const f of failedRules) {
    const sceneOk = isRec(f) && Number.isInteger(f.sceneNumber)
      && (f.sceneNumber as number) >= 1 && (f.sceneNumber as number) <= MAX_SCENES;
    const ruleOk = isRec(f) && typeof f.rule === 'string'
      && /^[A-Za-z0-9_-]{1,40}$/.test(f.rule);
    issues.push({
      id: sceneOk && ruleOk ? `lint-${f.sceneNumber}-${f.rule}` : `lint-withheld-${issues.length}`,
      label: sceneOk && ruleOk
        ? `Scene ${f.sceneNumber} failed check ${f.rule}`
        : 'A scene failed a check (details withheld)',
      detail: isRec(f) && !unsafeTextB68(f.reason, 1000) && typeof f.reason === 'string' && f.reason.trim()
        ? f.reason : 'Check detail withheld — re-run the checks on this draft.',
    });
  }
  scenes.forEach((s, i) => {
    if (!isRec(s) || !finite(s.durationSec) || s.durationSec <= 0
      || s.durationSec > MAX_TOTAL_SEC) {
      // Surface corruption as an issue with no mechanical fix instead
      // of computing pacing/caption checks from a NaN/negative length.
      issues.push({
        id: `corrupt-duration-${i}`,
        label: `Scene ${i + 1} duration is corrupt (value withheld)`,
        detail: 'The timeline cannot be timed or rendered from this scene; regenerate or repair the draft data.',
      });
      return;
    }
    const d = s.durationSec;
    if (d > LONG_SCENE_ADVISORY_SEC) {
      issues.push({
        id: `long-scene-${i}`, label: `Scene ${i + 1} is ${d}s — a long hold (advisory, not a limit)`,
        detail: 'Long scenes can stall pacing; split it, or keep it if the hold is the point.',
        fix: { label: `Split scene ${i + 1} in half`, op: { type: 'split', sceneIndex: i, atSec: round2(d / 2) } },
      });
    } else if (d < MIN_SCENE_SEC) {
      issues.push({
        id: `short-scene-${i}`, label: `Scene ${i + 1} is ${d}s — under the ${MIN_SCENE_SEC}s minimum`,
        detail: 'Too short to read; lengthen it.',
        fix: { label: `Lengthen scene ${i + 1} to ${MIN_SCENE_SEC}s`, op: { type: 'trim', sceneIndex: i, durationSec: MIN_SCENE_SEC } },
      });
    }
    const capWords = (typeof s.onScreenCaption === 'string' ? s.onScreenCaption : '')
      .trim().split(/\s+/).filter(Boolean).length;
    const window = captionWindowSec(s as ReelScene);
    if (window.durationSec <= 0) {
      issues.push({
        id: `corrupt-caption-timing-${i}`,
        label: `Scene ${i + 1} caption timing is corrupt`,
        detail: `Caption timing (values withheld) does not fit the ${d}s scene; ` +
          'reset caption timing in the timeline editor.',
      });
      return;
    }
    // ~3 words/sec is a conservative reading pace for on-screen text.
    if (capWords > 0 && window.durationSec > 0 && capWords / window.durationSec > 3.5 && d >= MIN_CAPTION_SEC) {
      const needed = Math.min(d, round2(capWords / 3));
      issues.push({
        id: `caption-fast-${i}`,
        label: `Scene ${i + 1} caption is ${capWords} words in ${window.durationSec}s — hard to read`,
        detail: needed > window.durationSec + 0.05
          ? 'Give the caption more of the scene, or shorten the words.'
          : 'The caption already fills the scene — shorten the words or lengthen the scene in the timeline editor.',
        fix: needed > window.durationSec + 0.05
          ? { label: `Show caption for ${needed}s`, op: { type: 'caption_timing', sceneIndex: i, offsetSec: 0, durationSec: needed } }
          : undefined,
      });
    }
    if (!(typeof s.onScreenCaption === 'string' && s.onScreenCaption.trim()) && s.visualSourceType === 'text_card') {
      issues.push({
        id: `empty-textcard-${i}`, label: `Scene ${i + 1} is a text card with no text`,
        detail: 'Add caption text in the timeline editor — a blank card reads as a mistake.',
      });
    }
  });
  const hookText = typeof run.hook === 'string' && !unsafeTextB68(run.hook, 500)
    ? run.hook : '';
  const hookWords = hookText.trim().split(/\s+/).filter(Boolean).length;
  if (hookWords > 12) {
    const shorter = hookVariants({ hook: hookText })[0];
    issues.push({
      id: 'hook-long', label: `Hook is ${hookWords} words — long for the first seconds`,
      detail: 'Shorter hooks land faster. Template options are in Hook variants below.',
      fix: shorter ? { label: `Use template: “${shorter.text}”`, hookText: shorter.text } : undefined,
    });
  }
  const failedReasons = Array.isArray(run.critique?.failedReasons)
    ? run.critique.failedReasons.slice(0, 50) : [];
  for (const reason of failedReasons) {
    issues.push({
      id: `critique-${issues.length}`, label: 'Reviewer flagged this draft',
      detail: typeof reason === 'string' && reason.trim() && !unsafeTextB68(reason, 1000)
        ? reason : 'Reviewer detail withheld — re-run the review on this draft.',
    });
  }
  return issues;
}

// ── Export presets + measured QA ────────────────────────────────────

export type ExportPresetId = 'vertical_9_16' | 'square_1_1' | 'landscape_16_9';
export interface ExportPreset {
  id: ExportPresetId;
  label: string;
  width: number;
  height: number;
  note: string;
}
export const EXPORT_PRESETS: readonly ExportPreset[] = Object.freeze(([
  { id: 'vertical_9_16', label: 'Vertical 9:16 — Reels / Shorts / TikTok', width: 1080, height: 1920, note: 'Default. Captions are authored for this frame.' },
  { id: 'square_1_1', label: 'Square 1:1 — feed post', width: 1080, height: 1080, note: 'Centre-crops the picture; captions reflow (smaller type, wrapped, lower-middle safe zone).' },
  { id: 'landscape_16_9', label: 'Landscape 16:9 — YouTube / desktop', width: 1920, height: 1080, note: 'Centre-crops the picture; captions reflow (height-sized type, wide wrap, lower-third safe zone).' },
] as ExportPreset[]).map((preset) => Object.freeze(preset)));
/** Unknown/missing id refuses (null) — never a silent default preset
 *  presented as the requested frame. Callers must handle null. */
export function exportPreset(id: string | undefined | null): ExportPreset | null {
  if (typeof id !== 'string') return null;
  return EXPORT_PRESETS.find((p) => p.id === id) ?? null;
}

export interface ExportQaCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'not_measured';
  measuredValue: string;
}

/**
 * Planning default, disclosed: rendered true peak must stay at/below
 * this ceiling (platform transcode headroom). Above it the loudness
 * check fails regardless of LUFS — a +5 dBTP render used to pass.
 */
export const TRUE_PEAK_CEILING_DBTP = -1.0;

/**
 * QA from measured fields only; missing measurements stay
 * not_measured, but corrupt measurements (NaN/Infinity/negative size,
 * 0-byte file, true peak above the ceiling) FAIL — never pass.
 */
export function exportQa(input: {
  preset: ExportPreset | null;
  measuredWidth?: number | null;
  measuredHeight?: number | null;
  measuredDurationSec?: number | null;
  sceneTotalSec: number;
  sceneCount: number;
  measuredLufs?: number | null;
  measuredTruePeakDb?: number | null;
  hasAudio?: boolean | null;
  sizeBytes?: number | null;
}): ExportQaCheck[] {
  // Batch 124 (batch123 hunt #2): forged measurements passed
  // every check (29999s/2999 scenes, a supplied 2999x2999
  // preset, 0.5-byte size, -2999 dBTP) and throwing getters
  // threw echoing. Snapshot fields getter-safely (unreadable =
  // corrupt, values withheld), require a known preset (id and
  // exact dims), and bound every measurement fail-closed:
  // durations within the 3600s timeline cap, sceneCount within
  // MAX_SCENES, sizeBytes a positive integer, LUFS -70..0,
  // true peak -60..+10 dBTP. Out-of-range reads fail, never pass.
  const UNREADABLE = Symbol('unreadable');
  const read = (rec: unknown, key: string): unknown => {
    if (!isRec(rec)) return UNREADABLE;
    try { return rec[key]; } catch { return UNREADABLE; }
  };
  const rawPreset = read(input, 'preset');
  const presetId = read(rawPreset, 'id');
  const canonical = typeof presetId === 'string'
    ? EXPORT_PRESETS.find((pr) => pr.id === presetId) ?? null : null;
  const presetDimsOk = canonical !== null
    && read(rawPreset, 'width') === canonical.width
    && read(rawPreset, 'height') === canonical.height;
  const preset = presetDimsOk ? canonical : null;
  const measuredWidth = read(input, 'measuredWidth');
  const measuredHeight = read(input, 'measuredHeight');
  const measuredDurationSec = read(input, 'measuredDurationSec');
  const sceneTotalSec = read(input, 'sceneTotalSec');
  const sceneCount = read(input, 'sceneCount');
  const measuredLufs = read(input, 'measuredLufs');
  const measuredTruePeakDb = read(input, 'measuredTruePeakDb');
  const hasAudio = read(input, 'hasAudio');
  const sizeBytes = read(input, 'sizeBytes');
  const present = (v: unknown): v is number =>
    v !== undefined && v !== null;
  const corruptDim = (v: unknown) =>
    present(v) && (!finite(v) || v <= 0 || !Number.isInteger(v));
  const checks: ExportQaCheck[] = [];

  if (!preset || corruptDim(measuredWidth) || corruptDim(measuredHeight)) {
    checks.push({
      id: 'dimensions', label: 'Frame size', status: 'fail',
      measuredValue: 'Corrupt or unknown frame-size measurement (values withheld).',
    });
  } else if (present(measuredWidth) && present(measuredHeight)) {
    const ok = measuredWidth === preset.width && measuredHeight === preset.height;
    checks.push({
      id: 'dimensions', label: 'Frame size', status: ok ? 'pass' : 'fail',
      measuredValue: `${measuredWidth}×${measuredHeight} (preset ${preset.width}×${preset.height})`,
    });
  } else {
    checks.push({ id: 'dimensions', label: 'Frame size', status: 'not_measured', measuredValue: 'Not rendered yet — render to measure.' });
  }

  if (!finite(sceneTotalSec) || sceneTotalSec <= 0 || sceneTotalSec > MAX_TOTAL_SEC
    || !Number.isInteger(sceneCount) || (sceneCount as number) < 1
    || (sceneCount as number) > MAX_SCENES
    || (present(measuredDurationSec)
      && (!finite(measuredDurationSec) || measuredDurationSec < 0
        || measuredDurationSec > MAX_TOTAL_SEC))) {
    checks.push({
      id: 'duration', label: 'Duration', status: 'fail',
      measuredValue: 'Corrupt duration inputs (values withheld).',
    });
  } else if (present(measuredDurationSec)) {
    const drift = Math.abs(measuredDurationSec - sceneTotalSec);
    checks.push({
      id: 'duration', label: 'Duration', status: drift <= 0.75 ? 'pass' : 'warn',
      measuredValue: `${measuredDurationSec}s rendered vs ${sceneTotalSec}s of scenes (${sceneCount} scenes)`,
    });
  } else {
    checks.push({
      id: 'duration', label: 'Duration', status: 'not_measured',
      measuredValue: `${sceneTotalSec}s of scenes (${sceneCount} scenes); rendered duration not measured yet.`,
    });
  }

  if ((present(measuredLufs)
      && (!finite(measuredLufs) || measuredLufs < -70 || measuredLufs > 0))
    || (present(measuredTruePeakDb)
      && (!finite(measuredTruePeakDb) || measuredTruePeakDb < -60
        || measuredTruePeakDb > 10))) {
    checks.push({
      id: 'loudness', label: 'Loudness', status: 'fail',
      measuredValue: 'Corrupt loudness measurement (values withheld).',
    });
  } else if (present(measuredTruePeakDb) && measuredTruePeakDb > TRUE_PEAK_CEILING_DBTP) {
    checks.push({
      id: 'loudness', label: 'Loudness', status: 'fail',
      measuredValue: `True peak ${measuredTruePeakDb} dBTP is above the ${TRUE_PEAK_CEILING_DBTP} dBTP ceiling — ` +
        'clipping/distortion risk on platform transcode, regardless of LUFS' +
        `${present(measuredLufs) ? ` (${measuredLufs} LUFS measured)` : ''}.`,
    });
  } else if (present(measuredLufs)) {
    const ok = Math.abs(measuredLufs - -14) <= 2.5;
    checks.push({
      id: 'loudness', label: 'Loudness', status: ok ? 'pass' : 'warn',
      measuredValue: `${measuredLufs} LUFS measured (target −14 ±2.5)` +
        `${present(measuredTruePeakDb) ? ` · true peak ${measuredTruePeakDb} dBTP` : ' · true peak not measured'}`,
    });
  } else {
    checks.push({
      id: 'loudness', label: 'Loudness', status: 'not_measured',
      measuredValue: hasAudio === false
        ? 'No audio track — no loudness claimed.'
        : present(measuredTruePeakDb)
          ? `True peak ${measuredTruePeakDb} dBTP measured (within the ${TRUE_PEAK_CEILING_DBTP} dBTP ceiling); LUFS not measured yet.`
          : 'Not measured yet — render to measure.',
    });
  }

  if (present(sizeBytes)
    && (!finite(sizeBytes) || !Number.isInteger(sizeBytes) || sizeBytes < 0)) {
    checks.push({
      id: 'size', label: 'File size', status: 'fail',
      measuredValue: 'Corrupt file size (value withheld).',
    });
  } else if (sizeBytes === 0) {
    checks.push({ id: 'size', label: 'File size', status: 'fail', measuredValue: '0-byte render — nothing was written.' });
  } else if (present(sizeBytes)) {
    checks.push({
      id: 'size', label: 'File size', status: 'pass',
      measuredValue: `${Math.round(sizeBytes / 1024)} KB`,
    });
  } else {
    checks.push({ id: 'size', label: 'File size', status: 'not_measured', measuredValue: 'Not rendered yet.' });
  }
  return checks;
}

// ── Create wizard recipe rail ───────────────────────────────────────

export interface RailRow { label: string; value: string; ok: boolean }
/** Sticky recipe rail rows from real current settings; unknowns say so. */
export function recipeRail(input: Parameters<typeof recipeRailInner>[0]): RailRow[] {
  // Batch 124: throwing input getters read the unknown rows.
  try { return recipeRailInner(input); } catch {
    return recipeRailInner({ themeConfirmed: false, systemPaused: undefined as never });
  }
}
function recipeRailInner(input: {
  topic?: string;
  styleLabel?: string;
  pacingSecPerScene?: number | null;
  pacingEvidence?: string;
  costLabel?: string;
  providerLabel?: string;
  themeConfirmed: boolean;
  systemPaused: boolean;
}): RailRow[] {
  const rec = (isRec(input) ? input : {}) as typeof input;
  const cleanField = (v: unknown, max = 300): string =>
    typeof v === 'string' && v.trim() && !unsafeTextB68(v, max) ? v.trim() : '';
  const topic = cleanField(rec.topic);
  const topicWithheld = typeof rec.topic === 'string' && rec.topic.trim().length > 0 && !topic;
  const style = cleanField(rec.styleLabel);
  const pacing = finite(rec.pacingSecPerScene)
    && rec.pacingSecPerScene > 0 && rec.pacingSecPerScene <= 60
    ? rec.pacingSecPerScene : null;
  const evidence = cleanField(rec.pacingEvidence);
  const themeConfirmed = rec.themeConfirmed === true;
  const systemPaused = rec.systemPaused === true;
  const systemKnown = typeof rec.systemPaused === 'boolean';
  return [
    {
      label: 'Topic',
      value: topic || (topicWithheld
        ? 'Topic withheld — remove sensitive or claim text first'
        : 'Not set yet'),
      ok: Boolean(topic),
    },
    { label: 'Style / theme', value: style || (themeConfirmed ? 'Confirmed' : 'Not confirmed yet'), ok: themeConfirmed },
    {
      label: 'Pacing',
      value: pacing
        ? `${pacing}s per scene${evidence ? ` · ${evidence}` : ''}`
        : 'Set by the recipe at generate time',
      ok: true,
    },
    { label: 'Cost', value: cleanField(rec.costLabel) || 'Free providers first; exact cost shown after the run, capped by your limits', ok: true },
    { label: 'Provider', value: cleanField(rec.providerLabel) || 'First available free provider; named in the draft after the run', ok: true },
    {
      label: 'System',
      value: !systemKnown ? 'System state unknown — check before generating'
        : systemPaused ? 'Paused — resume to generate' : 'Ready',
      ok: systemKnown && !systemPaused,
    },
    { label: 'Approval', value: 'Draft waits for your approval; auto-publish is off', ok: true },
  ];
}
