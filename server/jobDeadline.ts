/**
 * Batch 12D — whole-job deadline budgeting.
 *
 * Live defect (14 Dec 2026, batch 11 live re-proof attempt 2): even
 * after batch 12A capped scene sourcing (premise <=90s, all sourcing
 * <=240s), the run STILL died at JOB_TIMEOUT (600s watchdog) in a
 * stale "2A" stage with critique/STT spend 0. Timeline from files:
 * job start 01:20:24 UTC, BGM file 01:22:51 — BGM sourcing BEFORE
 * scene sourcing took ~2 minutes despite per-call timeouts (queries
 * x candidates x downloads x 60s-capped ffmpeg analysis stack with
 * no overall cap), the premise yt-dlp download hung on googlevideo
 * egress approval and was budget-killed, sourcing's 240s then ran to
 * ~01:27, leaving <3 minutes for voice / eyes / meme / critique —
 * which also stack per-call timeouts (voice chain ~98s worst case,
 * eyes vision 52s + STT 45+2+30s, meme points x 3 downloads, BGM
 * arrange 120+60s) against hung hosts. Per-stage budgets that do
 * not sum inside the watchdog are not budgets.
 *
 * Fix: the pipeline knows the job deadline (makeReelJobs watchdog,
 * passed through server.ts; direct/batch-queue callers get the same
 * 600s from pipeline start). Every post-script stage gets
 *   budget = min(stage cap, remaining job time - reserve for the
 *            stages after it)
 * with a sane floor for stages that must still attempt something.
 * Reserves are the caps of the later stages, so the caps sum
 * inside the watchdog by construction:
 *
 *   BGM sourcing        <= 45s   (before scene sourcing)
 *   scene sourcing      <= 240s  (batch 12A; premise child <=90s)
 *   voice chain total   <= 60s   (all attempts combined)
 *   BGM arrangement     <= 20s   (beat analysis + ffmpeg render)
 *   eyes + ears total   <= 90s   (frames 10 + vision 30 + STT 45
 *                                 primary window + PCM 5 combined)
 *   meme card sourcing  <= 45s   (catalogue + all point downloads)
 *   critique            <= 44s   (two 22s attempt windows, reserved
 *                                 upstream — never invented past the
 *                                 watchdog, batch 37)
 *   lint/finalize/save  ~= 21s   (deterministic audits + workspace
 *                                 save after the pipeline returns)
 *   reserve after sourcing = 60+20+90+45+44+21 = 280s
 *
 * So at sourcing start with R seconds of job time left, sourcing
 * gets min(240, R-280) floored at 60s: the attempt-2 timeline
 * (sourcing starting ~150s in, R=450s) now gives sourcing 170s
 * instead of 240s, and voice/eyes/meme/critique keep their full
 * reserves. When earlier stages overrun, later optional stages
 * (BGM, meme) shrink to zero and are skipped disclosed, sourcing
 * keeps its 60s floor, and the critique reserve stays reachable
 * because every stage before it is capped against the same
 * deadline. (Batch 37: no critique floor is invented when the
 * remaining time is actually gone — that is a disclosed skip.)
 *
 * Disclosure: every shrink/skip/exhaustion is recorded by the
 * caller in generationRepairs. No gate is weakened: a capped stage
 * yields its existing honest fallback (no music / hook or text
 * card / text-led voice / eyes unavailable / scene visual card /
 * blocked draft), never an invented asset or score.
 */

/** Job watchdog (makeReelJobs.DEFAULT_MAX_JOB_MS re-exports this). */
export const JOB_WATCHDOG_MS = 10 * 60_000;

export const BGM_SOURCING_CAP_MS = 45_000;
export const VOICE_CHAIN_CAP_MS = 60_000;
export const BGM_ARRANGE_CAP_MS = 20_000;
export const EYES_EARS_CAP_MS = 90_000;
export const MEME_CARD_CAP_MS = 45_000;
/** Critique attempt window (stage4Critique); reserve sizing unit, not an invented floor. */
export const CRITIQUE_FLOOR_MS = 22_000;
/** Critique chain budget cap: two attempt windows (multiLlm design). */
export const CRITIQUE_CAP_MS = 44_000;
/** Deterministic lint/brain audits + run assembly + workspace save. */
export const FINALIZE_RESERVE_MS = 21_000;

/** Floors: a stage still attempts this much even when reserves squeeze. */
export const SOURCING_FLOOR_MS = 60_000;
export const VOICE_FLOOR_MS = 20_000;
export const EYES_EARS_FLOOR_MS = 20_000;
/** Below this an optional stage (BGM/meme) is skipped, not attempted. */
export const OPTIONAL_STAGE_MIN_MS = 5_000;

/** Reserve for everything after scene sourcing (see header sum). */
export const RESERVE_AFTER_SOURCING_MS =
  VOICE_CHAIN_CAP_MS +
  BGM_ARRANGE_CAP_MS +
  EYES_EARS_CAP_MS +
  MEME_CARD_CAP_MS +
  CRITIQUE_CAP_MS +
  FINALIZE_RESERVE_MS; // 280_000

/** Reserve after BGM sourcing: sourcing floor + everything after it. */
export const RESERVE_AFTER_BGM_MS = SOURCING_FLOOR_MS + RESERVE_AFTER_SOURCING_MS;

export const RESERVE_AFTER_VOICE_MS =
  BGM_ARRANGE_CAP_MS + EYES_EARS_CAP_MS + MEME_CARD_CAP_MS + CRITIQUE_CAP_MS + FINALIZE_RESERVE_MS;

export const RESERVE_AFTER_ARRANGE_MS =
  EYES_EARS_CAP_MS + MEME_CARD_CAP_MS + CRITIQUE_CAP_MS + FINALIZE_RESERVE_MS;

export const RESERVE_AFTER_EYES_MS = MEME_CARD_CAP_MS + CRITIQUE_CAP_MS + FINALIZE_RESERVE_MS;

export const RESERVE_AFTER_MEME_MS = CRITIQUE_CAP_MS + FINALIZE_RESERVE_MS;

/**
 * Stage budget against the whole-job deadline:
 *   min(cap, remaining - reserveAfter), floored at floorMs
 * (the floor itself never exceeds the cap or the time remaining).
 * Optional stages pass floorMs 0 and skip when the result is below
 * OPTIONAL_STAGE_MIN_MS.
 */
export function stageBudgetMs(params: {
  capMs: number;
  remainingMs: number;
  reserveAfterMs: number;
  floorMs?: number;
}): number {
  // Batch 37 owner fix: corrupt budgets (NaN/Infinity/negative cap,
  // remaining or reserve) are 0 — a disclosed skip — never NaN
  // propagated into timeouts or an invented window. A corrupt floor
  // is ignored (0), and a real floor never exceeds cap or remaining.
  const { capMs, remainingMs, reserveAfterMs, floorMs } = params ?? ({} as never);
  const sane = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (!sane(capMs) || capMs <= 0 || !sane(remainingMs) || remainingMs <= 0 || !sane(reserveAfterMs)) {
    return 0;
  }
  const raw = remainingMs - reserveAfterMs;
  const floor = Math.min(sane(floorMs) ? floorMs : 0, capMs, remainingMs);
  return Math.max(0, Math.min(capMs, Math.max(raw, floor)));
}

/**
 * Critique chain budget: capped at two attempt windows and bounded
 * by remaining job time minus the finalize reserve. Reserves
 * upstream make remaining >= CRITIQUE_CAP + FINALIZE the normal
 * case, so the full two windows are actually reachable.
 *
 * Batch 37 owner fix: the old max(CRITIQUE_FLOOR_MS, ...) invented a
 * 22s window even at 0/negative remaining — past the watchdog — and
 * returned NaN for a corrupt clock. Corrupt/exhausted remaining is
 * now 0 (disclosed skip, draft blocked unmeasured, never shipped as
 * critiqued); a short-but-real remainder gets only what is actually
 * left after finalize, never an invented floor.
 */
export function critiqueBudgetMs(remainingMs: number): number {
  if (typeof remainingMs !== 'number' || !Number.isFinite(remainingMs) || remainingMs <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(CRITIQUE_CAP_MS, remainingMs - FINALIZE_RESERVE_MS));
}

/**
 * Finer progress stage labels (batch 12D). Before this, BGM sourcing,
 * scene sourcing and meme sourcing reported no stage at all, so a
 * JOB_TIMEOUT named whatever stale label preceded them ("2A" in the
 * 14 Dec live run). Every long stage now reports its own label
 * before it starts, so the watchdog error names the real stage.
 * Labels keep the existing numbering and contain the keywords
 * processPanel.mapStageToProcessStage keys on (music/visual/voice/
 * eyes/critique), so the process timeline mapping is unchanged.
 */
export const PIPELINE_STAGE_LABELS = {
  scriptRepairs: '2A. Script Repairs (stance & first-second)',
  bgmSourcing: '2A. BGM Music Sourcing',
  sceneSourcing: '2B. Scene Visual Sourcing',
  voiceHumanTake: '3. Voice Chain (human take import)',
  voiceTtsChain: '3. Voice Chain (TTS chain)',
  bgmArrange: '3A. BGM Music Arrangement',
  eyesEars: '3B. Eyes & Ears Inspection',
  coherenceLint: '3C. Coherence Lint & Repairs',
  memeSourcing: '3C. Meme Card Visual Sourcing',
  formatAudits: '3C. Format & Brain Audits',
  critique: '4. Independent Stranger Critique',
} as const;

/**
 * Batch 79 owner fix (batch78 hunt #3): stage/fallback text was
 * echoed into generationRepairs after only invisible-strip, so a
 * guarantee + Bengali-phone stage name shipped verbatim, a getter
 * stage threw, and huge numbers printed unbounded seconds.
 * Sensitive stage/fallback text (guarantee/clearance/phone in any
 * digit script or spelled out, email) now falls back to the
 * generic label, numbers beyond the job watchdog read
 * 'unmeasured', and unreadable params fail closed with a generic
 * note instead of throwing.
 */
const DIGIT_BASES79 = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const sensitiveText79 = (t: string): boolean => {
  const folded = t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES79) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
  // Valid IPv4 dotted-quads in transport detail are not phones.
  const scan = folded.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
    (m) => m.split('.').every((o) => Number(o) <= 255) ? '0' : m);
  return /\bguarante\w*|guar[a4]nte\w*/i.test(t)
    || /\bclearance\b|\b(all rights cleared|rights[-\s]cleared|rights-clear|cleared for (?:commercial|use)|fully cleared|licen[cs]e cleared)\b/i.test(t)
    || /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b(\s+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i.test(t)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(scan)
    || (scan.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
};

/** One-line disclosure of a stage budget decision for generationRepairs. */
export function stageBudgetNote(params: {
  stage: string;
  budgetMs: number;
  capMs: number;
  remainingMs: number;
  reserveAfterMs: number;
  fallback: string;
}): string {
  const generic =
    'Job-deadline budget: stage budget unmeasured (parameters unreadable); ' +
    'on exhaustion it falls through to the honest fallback, disclosed. ' +
    'Critique reserve held upstream; no budget is invented past the watchdog.';
  try {
    if (!params || typeof params !== 'object') return generic;
    // Read each field once: a throwing getter fails closed below.
    const { stage, budgetMs, capMs, remainingMs, reserveAfterMs, fallback } = params;
    // Batch 37: corrupt numbers read 'unmeasured' (never NaN/Infinity
    // seconds); batch 79 also bounds them at the job watchdog.
    const saneMs = (ms: unknown): ms is number =>
      typeof ms === 'number' && Number.isFinite(ms) && ms >= 0
      && ms <= JOB_WATCHDOG_MS;
    const secs = (ms: unknown): string =>
      saneMs(ms) ? `${Math.round(ms / 1000)}s` : 'unmeasured';
    const clean = (v: unknown, fallbackText: string): string => {
      const t =
        typeof v === 'string'
          ? v
              .replace(/[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/g, '')
              .trim()
              .slice(0, 160)
          : '';
      return t && !sensitiveText79(t) ? t : fallbackText;
    };
    const shrunk = saneMs(budgetMs) && saneMs(capMs) && budgetMs < capMs;
    return (
      `Job-deadline budget: ${clean(stage, 'stage')} <=${secs(budgetMs)}` +
      (shrunk
        ? ` (cap ${secs(capMs)} shrunk against ${secs(remainingMs)} of job time left, ` +
          `reserving ${secs(reserveAfterMs)} for later stages incl. critique)`
        : ` (cap ${secs(capMs)}, ${secs(remainingMs)} of job time left)`) +
      `; on exhaustion it falls through to ${clean(fallback, 'the honest fallback')}, disclosed. ` +
      'Critique reserve held upstream; no budget is invented past the watchdog.'
    );
  } catch {
    return generic;
  }
}
