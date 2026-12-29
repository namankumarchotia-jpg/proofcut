/**
 * Batch 23D — new finish-stage options (dry, local, no quota).
 *
 * Problem hunt (14 Dec 2026): loop-back endings, series spine, universal
 * safe zones, karaoke timing, save/checklist beats and comment-keyword
 * CTAs already exist in the tree or TECHNIQUE_BACKLOG, so they are NOT
 * re-built here. The gaps below had no module:
 *   1. version compare for the approval gate (v1 vs v2 diff),
 *   2. pre-publish retention-cliff prediction from script beats
 *      (existing retention work is post-hoc graph diagnostics),
 *   3. one unified accessibility caption audit (reading speed, display
 *      time, line shape, contrast, gaps/overlaps in a single verdict),
 *   4. per-platform export presets (existing safe zone is one
 *      intersection band for all platforms; buyers still re-cut by hand),
 *   5. comment-inviting ending audit with an engagement-bait guard
 *      (existing work covers comment-keyword CTA, not ending quality).
 *
 * Honesty rules: every score is a disclosed-weight heuristic, never a
 * measured retention/accessibility result; platform insets are planning
 * defaults to verify in each app's preview, not official specs; nothing
 * here publishes — outputs feed the human approval gate.
 */
import { contrastRatio, parseHex, WCAG_AA_LARGE_OR_NON_TEXT, WCAG_AA_TEXT } from './contrast';
import { captionHasSensitivePattern, stripCaptionInvisible } from './captionRules';

// Batch 68 owner fix (batch67 hunt #5): weights/presets were
// runtime-mutable, forged/duplicate diff scenes read
// no-reapproval, caption audit emitted Infinity chars/s, and a
// phone slug landed digits in export filenames. Tables are
// deep-frozen; text is screened on an NFKC / invisible-stripped /
// separator-normalised fold and withheld with no echo; forged
// input fails closed (reapproval / cliff / fail / blocked), never
// throws. Licence labels stay verbatim data, never cleared.
const INVISIBLE_B68 = /[\u0000-\u001f\u007f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b|\bcc by (nc|nd)\b|\bnon commercial\b|\bpersonal use only\b/i;
const LICENCE_CLAIM_B68 = /\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared|licen[cs]e cleared|clearance granted|commercial use allowed)\b/i;
const INJECTION_B68 = /ignore (all )?(previous|prior|above)|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool call)\s*>/i;
const isRecB68 = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function foldedB68(v: string): string {
  const folded = stripCaptionInvisible(v.normalize('NFKC')).replace(/[-_/]+/g, ' ');
  return folded.replace(/\b(?:[a-z] )+[a-z]\b/gi, (m) => m.replace(/ /g, ''));
}
function unsafeTextB68(v: unknown, max: number, licence = false): boolean {
  if (typeof v !== 'string' || v.length > max
    || INVISIBLE_B68.test(v.replace(/[\t\n\r]/g, ''))) return true;
  const folded = foldedB68(v);
  return captionHasSensitivePattern(v)
    || (licence ? LICENCE_CLAIM_B68 : CLAIM_B68).test(folded)
    || INJECTION_B68.test(folded)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\d[\d .-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}
const cleanTextB68 = (v: unknown, max: number): string =>
  typeof v === 'string' && v.trim() && !unsafeTextB68(v, max) ? v.trim() : '';
const finiteInB68 = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const slugOkB68 = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v)
  && !unsafeTextB68(v, 80);
function deepFreezeB68<T>(v: T): T {
  if (v !== null && typeof v === 'object') {
    for (const child of Object.values(v as Record<string, unknown>)) deepFreezeB68(child);
    Object.freeze(v);
  }
  return v;
}

export const BATCH23D_VERSION = 'batch23d-2026-12-14';
export const APPROVAL_GATE_NOTE =
  'Human approval required before publish/export. Nothing here auto-posts.';

/* ------------------------------------------------------------------ */
/* 1. Version compare (approval diff)                                  */
/* ------------------------------------------------------------------ */

export interface VersionScene {
  id: string;
  spokenLine?: string;
  captionText?: string;
  visualDescription?: string;
  durationSec?: number;
  /** Licence/source label as recorded for the scene asset, if any. */
  licenceLabel?: string;
  /** Buyer-supplied stake/detail text bound to this scene, if any. */
  stakeText?: string;
}

export type SceneChangeKind =
  | 'added' | 'removed' | 'spoken' | 'caption' | 'visual'
  | 'duration' | 'licence' | 'stake' | 'corrupt';

export interface SceneChange {
  sceneId: string;
  kinds: SceneChangeKind[];
  /** Licence or stake edits always force a fresh human approval. */
  material: boolean;
  detail: string;
}

export interface VersionDiff {
  changes: SceneChange[];
  unchangedSceneIds: string[];
  totalDurationDeltaSec: number;
  /** True when any material change, add/remove, or spoken edit exists. */
  requiresReapproval: boolean;
  summary: string;
  approvalGate: string;
}

const norm = (s?: string) => (s ?? '').trim().replace(/\s+/g, ' ');

function versionSceneOkB68(s: unknown): s is VersionScene {
  if (!isRecB68(s) || !slugOkB68(s.id)) return false;
  const textFields: Array<[unknown, boolean]> = [
    [s.spokenLine, false], [s.captionText, false],
    [s.visualDescription, false], [s.licenceLabel, true], [s.stakeText, false],
  ];
  if (textFields.some(([v, licence]) => v !== undefined
    && (typeof v !== 'string' || unsafeTextB68(v, 2000, licence)))) return false;
  return s.durationSec === undefined || finiteInB68(s.durationSec, 0.1, 600);
}

export function compareVersions(before: VersionScene[], after: VersionScene[]): VersionDiff {
  const corruptDiff = (): VersionDiff => ({
    changes: [{
      sceneId: 'withheld-scene', kinds: ['corrupt'], material: true,
      detail: 'Version scenes are corrupt, duplicated or withheld — diff unmeasured; fresh human approval required.',
    }],
    unchangedSceneIds: [],
    totalDurationDeltaSec: NaN,
    requiresReapproval: true,
    summary: 'Version diff unmeasured (corrupt or withheld scenes); fresh human approval required.',
    approvalGate: APPROVAL_GATE_NOTE,
  });
  if (!Array.isArray(before) || !Array.isArray(after)
    || before.length > 200 || after.length > 200
    || before.some((s) => !versionSceneOkB68(s))
    || after.some((s) => !versionSceneOkB68(s))
    || new Set(before.map((s) => s.id)).size !== before.length
    || new Set(after.map((s) => s.id)).size !== after.length) {
    return corruptDiff();
  }
  const beforeById = new Map(before.map((s) => [s.id, s]));
  const afterById = new Map(after.map((s) => [s.id, s]));
  const changes: SceneChange[] = [];
  const unchanged: string[] = [];

  for (const a of after) {
    const b = beforeById.get(a.id);
    if (!b) {
      changes.push({ sceneId: a.id, kinds: ['added'], material: true, detail: 'Scene added.' });
      continue;
    }
    const kinds: SceneChangeKind[] = [];
    if (norm(b.spokenLine) !== norm(a.spokenLine)) kinds.push('spoken');
    if (norm(b.captionText) !== norm(a.captionText)) kinds.push('caption');
    if (norm(b.visualDescription) !== norm(a.visualDescription)) kinds.push('visual');
    if (Math.abs((b.durationSec ?? 0) - (a.durationSec ?? 0)) > 0.05) kinds.push('duration');
    if (norm(b.licenceLabel) !== norm(a.licenceLabel)) kinds.push('licence');
    if (norm(b.stakeText) !== norm(a.stakeText)) kinds.push('stake');
    if (kinds.length === 0) { unchanged.push(a.id); continue; }
    const material = kinds.includes('licence') || kinds.includes('stake') || kinds.includes('spoken');
    changes.push({
      sceneId: a.id, kinds, material,
      detail: `Changed: ${kinds.join(', ')}.${kinds.includes('licence') ? ' Licence/source record changed — re-verify rights before approval.' : ''}${kinds.includes('stake') ? ' Buyer stake text changed — confirm it is still buyer-supplied, never invented.' : ''}`,
    });
  }
  for (const b of before) {
    if (!afterById.has(b.id)) {
      changes.push({ sceneId: b.id, kinds: ['removed'], material: true, detail: 'Scene removed.' });
    }
  }
  const dur = (xs: VersionScene[]) => xs.reduce((t, s) => t + (s.durationSec ?? 0), 0);
  const delta = Math.round((dur(after) - dur(before)) * 100) / 100;
  const requiresReapproval = changes.some((c) => c.material);
  return {
    changes, unchangedSceneIds: unchanged, totalDurationDeltaSec: delta,
    requiresReapproval,
    summary: changes.length === 0
      ? 'No scene changes detected; previous approval still describes this version.'
      : `${changes.length} scene(s) changed, ${unchanged.length} unchanged, duration ${delta >= 0 ? '+' : ''}${delta}s.${requiresReapproval ? ' Material change present — fresh human approval required.' : ' Cosmetic-only changes; approver may confirm quickly, gate still applies.'}`,
    approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 2. Retention-cliff predictor (pre-publish, heuristic)               */
/* ------------------------------------------------------------------ */

export interface ScriptBeat {
  id: string;
  startSec: number;
  endSec: number;
  /** A re-hook / pattern interrupt / open loop lands in this beat. */
  hasRetentionDevice?: boolean;
  /** New information or payoff delivered in this beat. */
  deliversPayoff?: boolean;
  /** Beat is mostly setup/context with no payoff. */
  isSetupOnly?: boolean;
  spokenWords?: number;
}

/** Disclosed hazard weights (sum of maxima > 1; score clamped 0..1). */
export const CLIFF_WEIGHTS = Object.freeze({
  secondsSinceDevice: 0.35, // scaled: 0 at <=4s, full at >=12s
  longBeat: 0.2,            // beat longer than 8s with no device
  setupOnly: 0.2,
  noPayoff: 0.15,
  denseSpeech: 0.1,         // >3.2 words/sec sustained
} as const);
export const CLIFF_THRESHOLD = 0.55;

export interface BeatHazard {
  beatId: string;
  atSec: number;
  hazard: number;
  isCliff: boolean;
  reasons: string[];
  fix: string;
}

export function predictRetentionCliffs(beats: ScriptBeat[]): {
  beats: BeatHazard[]; cliffs: BeatHazard[]; label: string;
} {
  const beatOk = (b: unknown): b is ScriptBeat => isRecB68(b) && slugOkB68(b.id)
    && finiteInB68(b.startSec, 0, 3600) && finiteInB68(b.endSec, 0, 3600)
    && (b.endSec as number) > (b.startSec as number)
    && (b.spokenWords === undefined
      || (Number.isInteger(b.spokenWords) && (b.spokenWords as number) >= 0
        && (b.spokenWords as number) <= 10000))
    && ['hasRetentionDevice', 'deliversPayoff', 'isSetupOnly']
      .every((k) => b[k] === undefined || typeof b[k] === 'boolean');
  if (!Array.isArray(beats) || beats.length > 200
    || beats.some((b) => !beatOk(b))
    || new Set(beats.map((b) => b.id)).size !== beats.length) {
    const withheld: BeatHazard = {
      beatId: 'withheld', atSec: 0, hazard: 1, isCliff: true,
      reasons: ['corrupt or withheld beat input — retention unmeasured, never read as calm'],
      fix: 'Fix the beat timing/flags, then re-run the heuristic.',
    };
    return {
      beats: [withheld], cliffs: [withheld],
      label: 'Heuristic unmeasured: corrupt beat input withheld — not measured retention and not a calm read.',
    };
  }
  const sorted = [...beats].sort((a, b) => a.startSec - b.startSec);
  let lastDeviceEnd = 0; // hook at t=0 counts as the opening device
  const out: BeatHazard[] = sorted.map((beat) => {
    const dur = Math.max(0, beat.endSec - beat.startSec);
    const sinceDevice = Math.max(0, beat.startSec - lastDeviceEnd);
    const reasons: string[] = [];
    let hazard = 0;
    const deviceScale = Math.min(1, Math.max(0, (sinceDevice - 4) / 8));
    if (deviceScale > 0) { hazard += CLIFF_WEIGHTS.secondsSinceDevice * deviceScale; reasons.push(`${sinceDevice.toFixed(1)}s since last retention device`); }
    if (dur > 8 && !beat.hasRetentionDevice) { hazard += CLIFF_WEIGHTS.longBeat; reasons.push(`long beat (${dur.toFixed(1)}s) with no device`); }
    if (beat.isSetupOnly) { hazard += CLIFF_WEIGHTS.setupOnly; reasons.push('setup-only beat'); }
    if (!beat.deliversPayoff && !beat.hasRetentionDevice) { hazard += CLIFF_WEIGHTS.noPayoff; reasons.push('no payoff or device'); }
    const wps = dur > 0 && beat.spokenWords ? beat.spokenWords / dur : 0;
    if (wps > 3.2) { hazard += CLIFF_WEIGHTS.denseSpeech; reasons.push(`dense speech (${wps.toFixed(1)} words/s)`); }
    if (beat.hasRetentionDevice) lastDeviceEnd = beat.endSec;
    hazard = Math.round(Math.min(1, hazard) * 1000) / 1000;
    const isCliff = hazard >= CLIFF_THRESHOLD;
    return {
      beatId: beat.id, atSec: beat.startSec, hazard, isCliff, reasons,
      fix: isCliff
        ? 'Insert a re-hook/open loop or move a payoff into this beat, or cut it shorter.'
        : 'No cliff predicted at disclosed weights.',
    };
  });
  return {
    beats: out, cliffs: out.filter((b) => b.isCliff),
    label: 'Heuristic prediction from script structure only — not measured retention. Validate against real analytics after posting.',
  };
}

/* ------------------------------------------------------------------ */
/* 3. Accessibility caption audit                                      */
/* ------------------------------------------------------------------ */

export interface CaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  /** #rrggbb caption text and effective background (after any backing). */
  textHex?: string;
  backgroundHex?: string;
  largeText?: boolean;
}

/** Chosen thresholds, disclosed: 17 cps warn / 20 cps fail. */
export const CAPTION_A11Y = Object.freeze({
  warnCps: 17, failCps: 20, minDisplaySec: 0.8, maxCharsPerLine: 42, maxLines: 2,
} as const);

export interface CueAudit {
  cueId: string;
  charsPerSec: number;
  issues: string[];
  severity: 'pass' | 'warn' | 'fail';
}

export function auditCaptionAccessibility(cues: CaptionCue[]): {
  cues: CueAudit[]; verdict: 'pass' | 'warn' | 'fail'; label: string;
} {
  const label = 'Dry audit against disclosed thresholds; contrast uses supplied colours only. Not a WCAG conformance claim.';
  if (!Array.isArray(cues) || cues.length < 1 || cues.length > 500) {
    return {
      cues: [{
        cueId: 'withheld', charsPerSec: NaN,
        issues: ['caption cue list empty, oversize or corrupt — audit unmeasured, never a pass'],
        severity: 'fail',
      }],
      verdict: 'fail', label,
    };
  }
  // Colour strings are bounded/screened here; unparseable colours
  // read contrast-unverified (warn) below, never a corrupt cue —
  // loose colour grammars belong to the strict guard layer.
  const hexOk = (v: unknown): boolean => v === undefined
    || (typeof v === 'string' && v.length <= 40 && !INVISIBLE_B68.test(v)
      && !unsafeTextB68(v, 40));
  const cueOk = (c: unknown): c is CaptionCue => isRecB68(c) && slugOkB68(c.id)
    && finiteInB68(c.startSec, 0, 3600) && finiteInB68(c.endSec, 0, 3600)
    && (c.endSec as number) > (c.startSec as number)
    && typeof c.text === 'string' && c.text.trim().length > 0
    && !unsafeTextB68(c.text, 500)
    && hexOk(c.textHex) && hexOk(c.backgroundHex)
    && (c.largeText === undefined || typeof c.largeText === 'boolean');
  const valid = cues.filter((c) => cueOk(c));
  const sorted = [...valid].sort((a, b) => a.startSec - b.startSec);
  const idCounts = new Map<string, number>();
  for (const c of valid) idCounts.set(c.id, (idCounts.get(c.id) ?? 0) + 1);
  const audits: CueAudit[] = sorted.map((cue) => {
    const issues: string[] = [];
    let severity: CueAudit['severity'] = 'pass';
    const dur = cue.endSec - cue.startSec;
    const chars = cue.text.replace(/\s+/g, ' ').trim().length;
    // Finite by construction: corrupt durations never reach here,
    // so chars/s can no longer read Infinity.
    const cps = Math.round((chars / dur) * 10) / 10;
    if ((idCounts.get(cue.id) ?? 0) > 1) {
      issues.push('duplicate cue id — identity ambiguous'); severity = 'fail';
    }
    if (cps > CAPTION_A11Y.failCps) { issues.push(`reading speed ${cps} chars/s exceeds ${CAPTION_A11Y.failCps}`); severity = 'fail'; }
    else if (cps > CAPTION_A11Y.warnCps) { issues.push(`reading speed ${cps} chars/s above ${CAPTION_A11Y.warnCps}`); if (severity === 'pass') severity = 'warn'; }
    if (dur < CAPTION_A11Y.minDisplaySec) { issues.push(`display ${dur.toFixed(2)}s below ${CAPTION_A11Y.minDisplaySec}s minimum`); severity = 'fail'; }
    const lines = cue.text.split('\n');
    if (lines.length > CAPTION_A11Y.maxLines) { issues.push(`${lines.length} lines exceeds ${CAPTION_A11Y.maxLines}`); if (severity === 'pass') severity = 'warn'; }
    if (lines.some((l) => l.length > CAPTION_A11Y.maxCharsPerLine)) { issues.push(`line over ${CAPTION_A11Y.maxCharsPerLine} chars`); if (severity === 'pass') severity = 'warn'; }
    if (cue.textHex && cue.backgroundHex) {
      const fg = parseHex(cue.textHex); const bg = parseHex(cue.backgroundHex);
      const ratio = fg && bg ? contrastRatio(fg, bg) : null;
      if (ratio === null) {
        issues.push('unparseable caption colours — contrast unverified');
        if (severity === 'pass') severity = 'warn';
      } else {
        const need = cue.largeText ? WCAG_AA_LARGE_OR_NON_TEXT : WCAG_AA_TEXT;
        if (ratio < need) { issues.push(`contrast ${ratio.toFixed(2)}:1 below WCAG AA ${need}:1`); severity = 'fail'; }
      }
    } else {
      issues.push('contrast not supplied — unverified, not assumed passing');
      if (severity === 'pass') severity = 'warn';
    }
    // Any overlap, including nested cues the old next-only check missed.
    if (sorted.some((other) => other !== cue
      && cue.startSec < other.endSec && other.startSec < cue.endSec)) {
      issues.push('overlaps another cue'); severity = 'fail';
    }
    return { cueId: cue.id, charsPerSec: cps, issues, severity };
  });
  for (const cue of cues) {
    if (cueOk(cue)) continue;
    audits.push({
      cueId: isRecB68(cue) && slugOkB68((cue as Record<string, unknown>).id)
        ? ((cue as Record<string, unknown>).id as string) : 'withheld',
      charsPerSec: NaN,
      issues: ['corrupt or withheld cue (timing, text or colours) — chars/s unmeasured, never Infinity'],
      severity: 'fail',
    });
  }
  const verdict = audits.some((a) => a.severity === 'fail') ? 'fail'
    : audits.some((a) => a.severity === 'warn') ? 'warn' : 'pass';
  return { cues: audits, verdict, label };
}

/* ------------------------------------------------------------------ */
/* 4. Per-platform export presets                                      */
/* ------------------------------------------------------------------ */

export type ExportPlatform = 'instagram_reels' | 'tiktok' | 'youtube_shorts';

export interface PlatformPreset {
  platform: ExportPlatform;
  width: number; height: number;
  /** Planning-default UI insets (px at 1080x1920); verify in app preview. */
  insets: { top: number; bottom: number; left: number; right: number };
  captionCenterYFrac: number;
  recutChecklist: string[];
  verifyNote: string;
}

export const PLATFORM_PRESETS: Readonly<Record<ExportPlatform, PlatformPreset>> = deepFreezeB68({
  instagram_reels: {
    platform: 'instagram_reels', width: 1080, height: 1920,
    insets: { top: 269, bottom: 672, left: 65, right: 140 },
    captionCenterYFrac: 0.6,
    recutChecklist: ['Keep cover text inside grid-crop band', 'Caption above bottom caption/CTA stack', 'Watermark-free master, no source-platform marks'],
    verifyNote: 'Planning defaults only — confirm against the in-app preview before posting; platform UI changes without notice.',
  },
  tiktok: {
    platform: 'tiktok', width: 1080, height: 1920,
    insets: { top: 240, bottom: 660, left: 120, right: 180 },
    captionCenterYFrac: 0.58,
    recutChecklist: ['Keep text clear of right action rail', 'Caption above description/music stack', 'Re-cut first frame; do not repost identical file'],
    verifyNote: 'Planning defaults only — confirm against the in-app preview before posting; platform UI changes without notice.',
  },
  youtube_shorts: {
    platform: 'youtube_shorts', width: 1080, height: 1920,
    insets: { top: 288, bottom: 672, left: 60, right: 192 },
    captionCenterYFrac: 0.6,
    recutChecklist: ['Keep text clear of right action rail and bottom title', 'Title carries searchable keywords, not only hashtags', 'Watermark-free master'],
    verifyNote: 'Planning defaults only — confirm against the in-app preview before posting; platform UI changes without notice.',
  },
});

export function planPlatformExports(input: {
  slug: string;
  platforms: ExportPlatform[];
  /** Every asset licence recorded? Export is gated on this. */
  licenceLedgerComplete: boolean;
  approved: boolean;
}): { exports: { platform: ExportPlatform; filename: string; preset: PlatformPreset }[]; blocked: string[]; approvalGate: string } {
  const rec = (isRecB68(input) ? input : {}) as typeof input;
  const blocked: string[] = [];
  if (rec.approved !== true) blocked.push('Not human-approved: export plan only, do not render for publish.');
  if (rec.licenceLedgerComplete !== true) blocked.push('Licence ledger incomplete: record source/licence for every clip, image and track before export.');
  const platformsOk = Array.isArray(rec.platforms)
    && rec.platforms.length >= 1 && rec.platforms.length <= 3
    && rec.platforms.every((p) => p === 'instagram_reels' || p === 'tiktok' || p === 'youtube_shorts')
    && new Set(rec.platforms).size === rec.platforms.length;
  if (!platformsOk) {
    blocked.push('Export platforms corrupt, duplicated or unknown (values withheld) — no export plan minted.');
    return { exports: [], blocked, approvalGate: APPROVAL_GATE_NOTE };
  }
  const rawSlug = typeof rec.slug === 'string' ? rec.slug.trim() : '';
  const slugWithheld = !rawSlug || rawSlug.length > 80 || unsafeTextB68(rawSlug, 80);
  if (slugWithheld) {
    blocked.push('Export slug withheld (sensitive, claim or corrupt text) — generic filename used, rename before export.');
  }
  const slug = slugWithheld ? 'reel'
    : rawSlug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'reel';
  return {
    exports: rec.platforms.map((p) => ({
      platform: p, filename: `${slug}-${p.replace(/_/g, '-')}-1080x1920.mp4`, preset: PLATFORM_PRESETS[p],
    })),
    blocked, approvalGate: APPROVAL_GATE_NOTE,
  };
}

/* ------------------------------------------------------------------ */
/* 5. Comment-inviting ending audit                                    */
/* ------------------------------------------------------------------ */

const ENGAGEMENT_BAIT = [
  /comment\s+(yes|no|below|now)/i, /like\s+if\s+you/i, /tag\s+(a\s+friend|someone)/i,
  /share\s+(this\s+)?or\s+else/i, /follow\s+for\s+more/i,
];
const BINARY_CHOICE = /\b(or|vs\.?|versus)\b/i;

export interface EndingAudit {
  score: number; // 0..1 disclosed-weight heuristic
  signals: string[];
  problems: string[];
  suggestion: string;
  label: string;
}

export const ENDING_WEIGHTS = Object.freeze({ question: 0.3, binaryChoice: 0.25, personalStake: 0.25, specific: 0.2 } as const);

export function auditCommentEnding(input: {
  endingLine: string;
  /** Buyer/topic-specific noun the ending should reference, if known. */
  topicNoun?: string;
}): EndingAudit {
  const rec = (isRecB68(input) ? input : {}) as typeof input;
  const topicNoun = rec.topicNoun === undefined ? undefined : cleanTextB68(rec.topicNoun, 120);
  if (!cleanTextB68(rec.endingLine, 500)
    || (rec.topicNoun !== undefined && !topicNoun)) {
    return {
      score: 0, signals: [],
      problems: ['ending line or topic withheld (sensitive, claim or corrupt text) — audit unmeasured, never echoed'],
      suggestion: 'Rewrite as one short binary question naming the topic and the viewer\u2019s own situation; no like/tag/follow bait.',
      label: 'Heuristic ending audit only — not a comment-rate prediction. Human approves final line.',
    };
  }
  const line = norm(rec.endingLine);
  const signals: string[] = []; const problems: string[] = [];
  let score = 0;
  if (line.includes('?')) { score += ENDING_WEIGHTS.question; signals.push('asks a real question'); }
  else problems.push('no question — nothing to answer');
  if (BINARY_CHOICE.test(line)) { score += ENDING_WEIGHTS.binaryChoice; signals.push('binary choice lowers reply friction'); }
  if (/\b(you|your|yours)\b/i.test(line)) { score += ENDING_WEIGHTS.personalStake; signals.push('addresses viewer directly'); }
  else problems.push('no direct address to viewer');
  if (topicNoun && line.toLowerCase().includes(topicNoun.toLowerCase())) {
    score += ENDING_WEIGHTS.specific; signals.push('references the specific topic');
  } else if (topicNoun) problems.push('generic ending — does not reference the topic');
  const foldedLine = foldedB68(line);
  for (const re of ENGAGEMENT_BAIT) {
    if (re.test(line) || re.test(foldedLine)) { problems.push('engagement-bait phrasing detected — rewrite as a genuine question'); score = Math.max(0, score - 0.3); break; }
  }
  if (line.split(' ').length > 22) problems.push('ending over 22 words — trim for loop/reply speed');
  score = Math.round(Math.min(1, score) * 100) / 100;
  return {
    score, signals, problems,
    suggestion: problems.length === 0
      ? 'Keep: specific binary question, no bait phrasing.'
      : 'Rewrite as one short binary question naming the topic and the viewer\u2019s own situation; no like/tag/follow bait.',
    label: 'Heuristic ending audit only — not a comment-rate prediction. Human approves final line.',
  };
}
