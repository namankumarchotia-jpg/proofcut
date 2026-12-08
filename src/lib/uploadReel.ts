/**
 * Upload-to-Reel draft logic (pure, deterministic, no LLM call).
 *
 * A user uploads their own video/image; the server reframes it to 9:16
 * with the existing FFmpeg path, and this module turns that clip into a
 * reel draft: pacing-plan scene segments, a hook, on-screen captions,
 * voiceover lines, a post caption, and deterministic checks.
 *
 * Honesty rules baked in:
 *  - The uploaded media is NOT AI-analysed here. No vision model looks
 *    at it, so nothing claims the footage was "understood"; hook and
 *    captions are deterministic templates built from the user's own
 *    title/topic, and the UI labels them that way.
 *  - Scene cuts are pacing-plan segments (learned style avg shot
 *    length when one is picked, otherwise a labelled default), not
 *    detected shots in the footage.
 *  - Voiceover lines contain no digits and never copy the on-screen
 *    caption (enforced with the same caption/voice guard as generated
 *    reels); captions are never read aloud.
 *  - No music is added, so no licence is claimed for music. The media
 *    licence is recorded as user-supplied / rights not verified.
 *  - Auto-publish is always off; approval is a human decision and a
 *    lint failure blocks approval.
 */
import type {
  CaptionOption,
  UploadReelCheck,
  UploadReelScene,
  UploadReelStatus,
} from '../types/studio';
import { normalizeAndLintCaption } from './captionRules';
import {
  VISION_SKIPPED_LABEL,
  checkCaptionVoiceMismatch,
  planLearnedPacing,
  spellOutDigitsInVoiceover,
} from './generationQuality';

export const UPLOAD_REEL_MAX_BYTES = 12 * 1024 * 1024;
export const UPLOAD_REEL_MAX_DURATION_SEC = 30;
/** Default cut length when no learned style is picked. A planning
 * default, not a measured metric — labelled as such in the UI. */
export const UPLOAD_REEL_DEFAULT_PER_SCENE_SEC = 3;
export const UPLOAD_REEL_DEFAULT_TOTAL_SEC = 24;

const VIDEO_EXTS = ['.mp4', '.webm', '.mov'];
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/quicktime'];
const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'];

export interface UploadMediaValidation {
  ok: boolean;
  kind: 'video' | 'image' | null;
  errors: string[];
}

export function validateUploadMedia(input: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): UploadMediaValidation {
  const errors: string[] = [];
  const name = (input.filename || '').toLowerCase();
  const mime = (input.mimeType || '').toLowerCase();
  const isVideo = VIDEO_MIMES.includes(mime) || VIDEO_EXTS.some((e) => name.endsWith(e));
  const isImage = IMAGE_MIMES.includes(mime) || IMAGE_EXTS.some((e) => name.endsWith(e));
  if (!isVideo && !isImage) {
    errors.push(
      'Upload a video (MP4, WebM or MOV) or an image (PNG, JPG or WebP).'
    );
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    errors.push('The uploaded file is empty.');
  } else if (input.sizeBytes > UPLOAD_REEL_MAX_BYTES) {
    errors.push(
      `File is too large (${(input.sizeBytes / (1024 * 1024)).toFixed(1)} MB). Max upload is 12 MB.`
    );
  }
  return { ok: errors.length === 0, kind: isImage ? 'image' : isVideo ? 'video' : null, errors };
}

export interface UploadSceneSegment {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface UploadScenePlan {
  perSceneSec: number;
  totalSec: number;
  sceneCount: number;
  source: 'learned_style' | 'default';
  durationMeasured: boolean;
  segments: UploadSceneSegment[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/**
 * Segments the (reframed) clip into pacing-plan scenes. Video uses its
 * measured duration (capped at the reframe's 30s); an image becomes a
 * still held for the plan's target total. Learned pacing comes from
 * planLearnedPacing so upload reels cut at the same rate the Studio
 * preview promises for that style.
 */
export function planUploadScenes(input: {
  isImage: boolean;
  durationSec?: number | null;
  avgShotLengthSec?: number | null;
}): UploadScenePlan {
  const pacing = planLearnedPacing(input.avgShotLengthSec);
  const perSceneSec = pacing?.perSceneSec ?? UPLOAD_REEL_DEFAULT_PER_SCENE_SEC;
  const measured =
    !input.isImage &&
    input.durationSec != null &&
    Number.isFinite(input.durationSec) &&
    input.durationSec > 0;
  const totalSec = round2(
    input.isImage
      ? pacing?.targetTotalSec ?? UPLOAD_REEL_DEFAULT_TOTAL_SEC
      : measured
        ? clamp(input.durationSec as number, 0.5, UPLOAD_REEL_MAX_DURATION_SEC)
        : pacing?.targetTotalSec ?? UPLOAD_REEL_DEFAULT_TOTAL_SEC
  );
  const sceneCount = clamp(Math.round(totalSec / perSceneSec), 1, 12);
  const segments: UploadSceneSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < sceneCount; i++) {
    const end = i === sceneCount - 1 ? totalSec : round2(((i + 1) * totalSec) / sceneCount);
    segments.push({
      startSec: round2(cursor),
      endSec: end,
      durationSec: round2(end - cursor),
    });
    cursor = end;
  }
  return {
    perSceneSec,
    totalSec,
    sceneCount,
    source: pacing ? 'learned_style' : 'default',
    durationMeasured: measured,
    segments,
  };
}

function cleanText(raw: string, maxLen: number): string {
  return (raw || '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function titleCaseWords(text: string): string {
  return text.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

function topicFromFilename(filename: string): string {
  const base = (filename || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
  return cleanText(base, 60);
}

/** Hook from the user's own topic/title: short, no banned openers. */
export function buildUploadHook(topic: string): string {
  const t = cleanText(topic, 60);
  if (!t) return 'Your clip, cut for the feed';
  const words = t.split(' ').slice(0, 5).join(' ');
  return `${titleCaseWords(words)}, without the noise`;
}

const MIDDLE_CAPTIONS = [
  'watch the detail',
  'this is the moment',
  'keep your eyes here',
  'the part that matters',
  'closer than it looks',
  'stay with it',
];
const MIDDLE_VOICE = [
  'Notice what changes here',
  'This is where it turns',
  'Look at the small detail',
  'It builds from here',
  'Almost there, keep watching',
  'The payoff is coming',
];

export interface UploadReelDraft {
  title: string;
  topic: string;
  hook: string;
  scenes: UploadReelScene[];
  totalDurationSec: number;
  pacingLabel: string;
  postCaption: CaptionOption;
  checks: UploadReelCheck[];
  lintPassed: boolean;
  blockingIssues: string[];
  licenceNote: string;
  musicNote: string;
  honestyNotes: string[];
}

/**
 * Builds the deterministic draft. Text comes only from the user's
 * title/topic (or filename) plus fixed templates — nothing is claimed
 * about what the footage shows.
 */
export function buildUploadReelDraft(input: {
  filename: string;
  isImage: boolean;
  durationSec?: number | null;
  title?: string;
  topic?: string;
  styleLabel?: string;
  avgShotLengthSec?: number | null;
}): UploadReelDraft {
  const topic = cleanText(input.topic || '', 80) || topicFromFilename(input.filename);
  const title = cleanText(input.title || '', 90) || titleCaseWords(topic) || 'Uploaded reel';
  const hook = buildUploadHook(topic);
  const plan = planUploadScenes(input);

  const scenes: UploadReelScene[] = plan.segments.map((seg, i) => {
    const isFirst = i === 0;
    const isLast = i === plan.segments.length - 1 && plan.segments.length > 1;
    const onScreenCaption = isFirst
      ? hook
      : isLast
        ? 'that is the whole story'
        : MIDDLE_CAPTIONS[(i - 1) % MIDDLE_CAPTIONS.length];
    const voiceRaw = isFirst
      ? `Here is ${topic ? topic.toLowerCase() : 'the clip'}`
      : isLast
        ? 'That is it, that is the clip'
        : MIDDLE_VOICE[(i - 1) % MIDDLE_VOICE.length];
    // Voiceover hard rule: no digits, ever — spell them out.
    const voiceoverLine = spellOutDigitsInVoiceover(cleanText(voiceRaw, 90)).text;
    return {
      sceneNumber: i + 1,
      startSec: seg.startSec,
      endSec: seg.endSec,
      durationSec: seg.durationSec,
      onScreenCaption,
      voiceoverLine,
      visualNote: input.isImage
        ? 'Your uploaded image, reframed to 9:16 and held for this scene.'
        : `Your uploaded footage from ${seg.startSec}s to ${seg.endSec}s, reframed to 9:16.`,
    };
  });

  const postCaption = normalizeAndLintCaption(
    'upload-reel-caption',
    'quiet_11pm',
    'Post caption',
    topic
      ? `${topic.toLowerCase()} — cut from my own footage, nothing added that was not there.`
      : 'cut from my own footage, nothing added that was not there.'
  );

  const blockingIssues: string[] = [];
  for (const scene of scenes) {
    for (const issue of checkCaptionVoiceMismatch(scene.onScreenCaption, scene.voiceoverLine)) {
      blockingIssues.push(`Scene ${scene.sceneNumber}: ${issue.reason}`);
    }
    if (!(scene.durationSec > 0)) {
      blockingIssues.push(`Scene ${scene.sceneNumber} has no duration.`);
    }
  }
  if (!postCaption.lintPassed) {
    blockingIssues.push(...postCaption.lintIssues.map((i) => `Post caption: ${i}`));
  }
  const hookWords = hook.split(/\s+/).filter(Boolean).length;
  if (hookWords > 9) blockingIssues.push(`Hook is ${hookWords} words (maximum is 9).`);

  const totalInRange = plan.totalSec >= 20 && plan.totalSec <= 30;
  const checks: UploadReelCheck[] = [
    {
      id: 'caption_voice_guard',
      label: 'Caption / voiceover guard',
      status: blockingIssues.some((b) => b.startsWith('Scene')) ? 'fail' : 'pass',
      detail:
        'On-screen text is authored short text, voiceover has no digits, captions are never read aloud.',
    },
    {
      id: 'hook_length',
      label: 'Hook length',
      status: hookWords <= 9 ? 'pass' : 'fail',
      detail: `Hook is ${hookWords} words: "${hook}".`,
    },
    {
      id: 'duration_range',
      label: 'Reel length',
      status: totalInRange ? 'pass' : 'warn',
      detail: totalInRange
        ? `${plan.totalSec}s total, inside the 20–30s target.`
        : `${plan.totalSec}s total, outside the 20–30s target — kept as uploaded, not padded or stretched.`,
    },
    {
      id: 'post_caption_lint',
      label: 'Post caption lint',
      status: postCaption.lintPassed ? 'pass' : 'fail',
      detail: postCaption.lintPassed
        ? 'Caption passes the creator caption rules.'
        : postCaption.lintIssues.join(' '),
    },
    {
      id: 'vision',
      label: 'Visual review',
      status: 'warn',
      detail: `${VISION_SKIPPED_LABEL} — no AI looked at this footage, so no visual score is claimed.`,
    },
    {
      id: 'licence',
      label: 'Media licence',
      status: 'warn',
      detail: 'User-supplied media; rights asserted by the uploader, not verified by ProofCut.',
    },
  ];

  const pacingLabel =
    plan.source === 'learned_style'
      ? `${plan.sceneCount} scenes × ~${plan.perSceneSec}s from ${input.styleLabel || 'the selected learned style'} (n=1 measured profile)`
      : `${plan.sceneCount} scenes × ~${plan.perSceneSec}s at the default cut length (no learned style picked)`;

  return {
    title,
    topic,
    hook,
    scenes,
    totalDurationSec: plan.totalSec,
    pacingLabel,
    postCaption,
    checks,
    lintPassed: blockingIssues.length === 0,
    blockingIssues,
    licenceNote:
      'User-supplied media. Rights are asserted by the uploader and were not verified by ProofCut — only post footage you own or are licensed to use.',
    musicNote:
      'No music added by ProofCut, so no music licence is claimed. Any audio already in your upload stays as-is; its licence status is unknown to ProofCut.',
    honestyNotes: [
      'Your media was reframed and segmented by pacing plan only — it was not AI-analysed, and ProofCut does not claim to know what the footage shows.',
      'Hook, captions and voiceover lines are deterministic templates from your title/topic, not AI-written copy. Edit the topic and rebuild to change them.',
      input.isImage
        ? 'A still image is held for the pacing-plan target total; scenes advance the captions over the same frame.'
        : plan.durationMeasured
          ? 'Scene cuts divide the measured clip duration evenly at the pacing rate; they are not detected shot boundaries.'
          : 'Clip duration was not measured, so scene timing uses the pacing-plan target total.',
      'Deterministic checks only — this is not an AI critique score.',
    ],
  };
}

export type UploadReelDecision = 'approve' | 'rework' | 'reject';

export interface UploadReelDecisionResult {
  ok: boolean;
  status?: UploadReelStatus;
  error?: string;
}

/**
 * Human approval gate. Approve is only possible from pending_approval
 * with lint passing; rejected is terminal; nothing here publishes —
 * approval only unlocks download/manual handover, auto-publish stays off.
 */
export function decideUploadReel(
  current: { status: UploadReelStatus; lintPassed: boolean },
  action: UploadReelDecision
): UploadReelDecisionResult {
  if (current.status === 'rejected') {
    return { ok: false, error: 'This upload reel was rejected. Build a new one to try again.' };
  }
  if (action === 'approve') {
    if (current.status !== 'pending_approval') {
      return { ok: false, error: `Cannot approve from status "${current.status}".` };
    }
    if (!current.lintPassed) {
      return {
        ok: false,
        error: 'Checks are failing, so this reel is blocked from approval. Request rework instead.',
      };
    }
    return { ok: true, status: 'approved' };
  }
  if (action === 'rework') {
    if (current.status === 'rework_requested') {
      return { ok: false, error: 'Rework was already requested for this reel.' };
    }
    return { ok: true, status: 'rework_requested' };
  }
  return { ok: true, status: 'rejected' };
}
