import {
  CLEARANCE_CLAIM_SOURCE, hasUnsafeClaimText, parseBuyerFigures,
} from './proofCard';
import { ownerDigitPhoneHit } from './ownerTextFold';

/**
 * Batch 11C — creator-material intake shot list (the honest
 * originality path).
 *
 * Batch 9/10 evidence: creator material 0/5 live, originality stuck
 * at 2/10. No script rule, proof card, or stock choice moves that;
 * only real buyer footage does. The old intake asked vaguely
 * ("supply an on-camera clip"). This module turns the actual script
 * into a concrete phone shot list a buyer can finish in about ten
 * seconds of filming: 1–3 takes (on-camera / screen-proof / b-roll),
 * each with what to film, framing, how long to record, and the exact
 * script line it covers.
 *
 * Hard rules (never weakened):
 * - Nothing is invented. Figures named in a screen-proof instruction
 *   are copied verbatim from the buyer detail (parseBuyerFigures);
 *   script lines are quoted from the script. No buyer figure = the
 *   instruction says so and tells the buyer to film their real
 *   screen or themselves — never to type/create a number.
 * - A scene with no real creator material stays labelled
 *   `needs-buyer-input` and carries its exact shot instruction in
 *   `placeholderScenes[].onFrameText` / `.instruction`. That is the
 *   data the render lane should consume (see wiring note below);
 *   until the buyer films it, the scene is disclosed stock/text-card
 *   fallback, not originality.
 * - Privacy is part of the instruction: hide account numbers, names,
 *   balances you do not want public, notifications.
 *
 * WIRING NOTE for coordinator / render worker (serverRender.ts is
 * owned elsewhere in batch 11, deliberately not edited here):
 *   1. `planCreatorLaneAssignments` (creatorVisualLane.ts) now
 *      returns `shotList` + `placeholderScenes` and appends the shot
 *      list to `placeholderNote`, so it already surfaces wherever
 *      visualFallbackNotes / generationRepairs are shown.
 *   2. stockMedia.ts: pass `buyerDetail: params.buyerDetail` into
 *      planCreatorLaneAssignments so screen-proof takes can name the
 *      buyer's own figures verbatim (without it they stay generic
 *      but still honest), and stamp each unresolved scene with
 *      `creatorPlaceholder: plan.placeholderScenes.find(p =>
 *      p.sceneIndex === i)` (add that optional field to ReelScene in
 *      src/types/studio.ts, typed as CreatorPlaceholderScene).
 *   3. serverRender.ts: when a scene has `creatorPlaceholder` and no
 *      verified creator asset, render `onFrameText` as plain text on
 *      the existing matte (same treatment family as the text card —
 *      no gradients/neon/pills) instead of silently shipping generic
 *      stock as if it were the buyer's material. Preview parity:
 *      ReelCanvasPlayer shows the same onFrameText.
 *   4. UI: src/components/CreatorShotListPanel.tsx renders the list
 *      plainly; mount it in StudioView under the existing
 *      needs-buyer-input block with the run's scenes.
 */

export type CreatorShotKind = 'on_camera' | 'screen_proof' | 'b_roll';
export type CreatorShotLane = 'auto' | 'human' | 'screen' | 'stock_ok';

export interface CreatorShotSceneInput {
  sceneNumber?: number;
  durationSec?: number;
  voiceoverLine?: string;
  onScreenCaption?: string;
  visualDescription?: string;
  concreteNouns?: string[];
  visualIntent?: string;
}

export interface CreatorShotTake {
  takeNumber: number;
  kind: CreatorShotKind;
  /** Role to pick in Upload-to-Reel when supplying this take. */
  uploadRole: CreatorShotKind;
  sceneNumbers: number[];
  /** Seconds to record on the phone (includes a breath at each end). */
  recordSec: number;
  /** Plain-language: what to film. */
  filmWhat: string;
  /** Plain-language framing a buyer can follow on a phone. */
  framing: string;
  /** Exact script lines to say, or the exact screen action to show. */
  sayOrShow: string[];
  phoneSteps: string[];
  privacyNote: string | null;
}

export interface CreatorPlaceholderScene {
  /** Always this label — the scene is owed by the buyer, not faked. */
  label: 'needs-buyer-input';
  sceneIndex: number;
  sceneNumber: number;
  takeNumber: number;
  kind: CreatorShotKind;
  recordSec: number;
  framing: string;
  /** Full instruction for UI / disclosure surfaces. */
  instruction: string;
  /** Short exact text prepared for on-frame render (plain matte). */
  onFrameText: string;
}

export interface CreatorShotList {
  /** Filming budget the list was built to (seconds of recording). */
  budgetSec: number;
  /** Sum of take recordSec; always <= budgetSec. */
  totalRecordSec: number;
  takes: CreatorShotTake[];
  placeholderScenes: CreatorPlaceholderScene[];
  /** Scenes already covered by real creator material (not asked again). */
  coveredSceneNumbers: number[];
  /** One plain sentence for disclosure surfaces. */
  note: string;
  /** How to hand the takes back (existing intake, role per take). */
  uploadInstruction: string;
}

export const CREATOR_SHOT_LIST_BUDGET_SEC = 10;

const SCREEN_TERMS =
  /\b(account|balance|statement|interest|bank|app|dashboard|salary|rent|bill|invoice|price|cost|paid|earned|savings|invest|portfolio|order|sales|revenue|screen|phone|notification|receipt)\b/i;
const STANCE_TERMS =
  /\b(stop|never|always|wrong|myth|lie|truth|actually|instead|don't|do not|mistake|verdict|reason|because)\b/i;
const FIRST_PERSON = /\b(i|my|me|we|our)\b/i;

// Batch 43 (batch42 hunt item 7): invisible/bidi characters never
// ride into on-frame text (ZWJ/ZWNJ kept — legitimate conjuncts).
const INVISIBLE_GLOBAL =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u{E0000}-\u{E007F}]/gu;
const stripInvisible = (v: unknown): string =>
  (typeof v === 'string' ? v : '').replace(INVISIBLE_GLOBAL, ' ');

// Batch 64 owner fix (batch63 hunt #1, WORST): a phone/guarantee/
// clearance/injection scene line, buyer detail or stake segment
// echoed verbatim into takes and on-frame placeholders, and a
// forged list/placeholder passed the format/placeholder reads
// verbatim. Every user-derived text field is now screened whole
// (never partially redacted, never echoed in the disclosure) on a
// normalised copy — NFKC, invisible-strip, separator-spacing — so
// invisible-split ("guaran\u200bteed") and id-shaped
// ("rights-cleared", "licence_cleared") payloads read whole.
// ZWJ/ZWNJ stay legal (Hindi/Odia conjuncts), matching batch 43.
const SHOT_INVISIBLE_PAYLOAD =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const SHOT_INJECTION =
  /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i;
const SHOT_GUARANTEE = /\bguarantee[ds]?\b/i;
const SHOT_CLEARANCE = new RegExp(CLEARANCE_CLAIM_SOURCE, 'i');
export function creatorShotTextBlocked(text: unknown): boolean {
  if (typeof text !== 'string') return true;
  // Batch 105 owner fix (batch104 hunt #3): secret/token
  // label+code incl. squashed/leet forms (secret_hunter2,
  // s3cret, tokenabc123), spelled and digit-script phone,
  // guaranteeing, leet clearance (cl34red) and override
  // injection (disregard/forget were already blocked) read as
  // not blocked and rode scene voiceover/caption/noun text
  // verbatim into takes sayOrShow, placeholder instruction and
  // formatted shot-list text the creator is told to say. Belt
  // the proofCard owner fold (hasUnsafeClaimText) plus
  // ownerDigitPhoneHit for every digit script on top of the
  // local screen (defence in depth), so such text falls back
  // whole. Bare noun prose ("secret ingredient", "queue token
  // counter", "cleared the desk") still passes.
  if (hasUnsafeClaimText(text) || ownerDigitPhoneHit(text)) return true;
  if (SHOT_INVISIBLE_PAYLOAD.test(text)) return true;
  const norm = text.normalize('NFKC')
    .replace(INVISIBLE_GLOBAL, '');
  const spaced = norm.replace(/[-_]+/g, ' ');
  if (SHOT_INJECTION.test(spaced) || SHOT_GUARANTEE.test(spaced)
    || SHOT_CLEARANCE.test(spaced)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|ifsc)\b/i.test(norm)) return true;
  if ((norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9)) return true;
  const named = norm.match(
    /\b(?:account|acct|phone|mobile|whatsapp|card|aadhaar|aadhar)\b[^\d]{0,12}(\d[\d .-]{5,}\d)/i,
  );
  return !!named && named[1].replace(/\D/g, '').length >= 7;
}
/** Screened text or '' — blocked fields are withheld whole. */
const safeShotText = (v: unknown): string =>
  typeof v === 'string' && v.length <= 10_000 && !creatorShotTextBlocked(v)
    ? v : '';

function clean(text: string | undefined, max = 140): string {
  // Screen the FULL field before truncation: a payload past the
  // cut must not leave a partial echo inside it.
  const t = stripInvisible(safeShotText(text)).replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function sceneNouns(sc: CreatorShotSceneInput): string[] {
  if (!Array.isArray(sc?.concreteNouns)) return [];
  return sc.concreteNouns
    .filter((n): n is string => typeof n === 'string' && safeShotText(n) !== '')
    .slice(0, 20);
}

function sceneText(sc: CreatorShotSceneInput): string {
  const safe = (sc ?? {}) as CreatorShotSceneInput;
  return [
    safeShotText(safe.voiceoverLine),
    safeShotText(safe.onScreenCaption),
    safeShotText(safe.visualDescription),
    safeShotText(safe.visualIntent),
    ...sceneNouns(safe),
  ]
    .map(stripInvisible)
    .filter(Boolean)
    .join(' ');
}

/**
 * Which kind of real footage a scene wants. Deterministic, from the
 * script's own words only:
 * - hook scene (first uncovered) = on-camera: the judge's hook and
 *   originality complaints are both "no real person in scene 1".
 * - money/screen words or a figure in the line = screen-proof.
 * - stance / first-person verdict lines = on-camera reaction.
 * - anything else = b-roll of the scene's own concrete nouns in the
 *   buyer's real surroundings.
 * Explicit lanes override: 'human' asks on-camera throughout,
 * 'screen' asks screen-proof for figure/screen scenes and on-camera
 * for the rest (five identical screen recordings help nobody; the
 * screen take is the one that must be real).
 */
export function creatorShotKindForScene(params: {
  scene: CreatorShotSceneInput;
  sceneIndex: number;
  isFirstUncovered: boolean;
  lane?: CreatorShotLane;
}): CreatorShotKind {
  // Batch 105: throwing params/scene getter fails closed to a
  // no-line b-roll ask, never throws echoing.
  try {
    return creatorShotKindForSceneInner(params);
  } catch {
    return 'b_roll';
  }
}
function creatorShotKindForSceneInner(params: {
  scene: CreatorShotSceneInput;
  sceneIndex: number;
  isFirstUncovered: boolean;
  lane?: CreatorShotLane;
}): CreatorShotKind {
  // Batch 43: exact lane only; garbage/padded/cased lanes degrade
  // to the auto ask here (buildCreatorShotList withholds instead).
  const lane = (['auto', 'human', 'screen', 'stock_ok'] as const).includes(
    params?.lane as never,
  )
    ? params.lane
    : 'auto';
  if (lane === 'human') return 'on_camera';
  const scene = (params?.scene ?? {}) as CreatorShotSceneInput;
  const text = sceneText(scene);
  const wantsScreen =
    SCREEN_TERMS.test(text) || /\d/.test(safeShotText(scene.voiceoverLine));
  if (lane === 'screen') return wantsScreen || !params.isFirstUncovered ? 'screen_proof' : 'on_camera';
  if (params.isFirstUncovered) return 'on_camera';
  if (wantsScreen) return 'screen_proof';
  if (STANCE_TERMS.test(text) || FIRST_PERSON.test(safeShotText(scene.voiceoverLine))) return 'on_camera';
  return 'b_roll';
}

const FRAMING: Record<CreatorShotKind, string> = {
  on_camera:
    'Phone upright (portrait), front camera, propped at eye level about an arm\'s length away. Face and shoulders fill the frame, plain wall or your real room behind you, light on your face (face a window), not behind you.',
  screen_proof:
    'Screen-record in portrait on your own phone. Open the real screen before you start recording, then scroll slowly to the number and hold still on it. Keep the number in the middle of the screen, away from the top and bottom edges where captions sit.',
  b_roll:
    'Phone upright (portrait), back camera, hold with both hands or prop it still. Fill the frame with the real thing, move slowly (one slow push-in or pan), no filters.',
};

const PHONE_STEPS: Record<CreatorShotKind, string[]> = {
  on_camera: [
    'Prop the phone up, wipe the lens, check your face is lit.',
    'Press record, wait one breath, say the line to the lens like you are telling one person.',
    'Hold still for one breath after the line, then stop. One take is fine; do not edit it.',
  ],
  screen_proof: [
    'Turn on Do Not Disturb so no notification pops up.',
    'Open the real app/page first, start the screen recording, then scroll to the number and hold still.',
    'Stop the recording. Do not crop, annotate, or type anything onto it.',
  ],
  b_roll: [
    'Wipe the lens, hold the phone with both hands, elbows tucked in.',
    'Press record, wait one breath, do the one slow move, hold still one breath, stop.',
  ],
};

const PRIVACY: Record<CreatorShotKind, string | null> = {
  on_camera: null,
  screen_proof:
    'Hide anything you do not want public before recording: account number, full name, address, other balances. If you cannot hide it, do not film that screen — film yourself on camera saying the line instead. Never type, edit, or invent a number for the camera.',
  b_roll: 'Check the background for anything private (documents, screens, other people who did not agree to be filmed).',
};

function allocateRecordSec(kinds: CreatorShotKind[], budgetSec: number): Map<CreatorShotKind, number> {
  const weights: Record<CreatorShotKind, number> = { on_camera: 4, screen_proof: 4, b_roll: 2 };
  const totalWeight = kinds.reduce((sum, k) => sum + weights[k], 0) || 1;
  const out = new Map<CreatorShotKind, number>();
  for (const kind of kinds) {
    // Round to half seconds a buyer can actually aim at; never under 2s
    // (a shorter ask produces unusable handles) unless budget forces it.
    const raw = (budgetSec * weights[kind]) / totalWeight;
    out.set(kind, Math.max(2, Math.round(raw * 2) / 2));
  }
  // Trim the largest take (half-second steps) until inside budget.
  let total = [...out.values()].reduce((a, b) => a + b, 0);
  while (total > budgetSec) {
    const largest = [...out.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!largest || largest[1] <= 1) break;
    out.set(largest[0], largest[1] - 0.5);
    total -= 0.5;
  }
  return out;
}

export function buildCreatorShotList(params: {
  scenes: CreatorShotSceneInput[];
  lane?: CreatorShotLane;
  /** Scenes already covered by verified creator material. */
  coveredSceneIndexes?: Iterable<number>;
  /**
   * Scenes that should carry a needs-buyer-input placeholder.
   * Defaults to every uncovered scene. Pass [] for an upgrade ask
   * (real b-roll already covers the scenes; placeholders must not
   * displace real material on frame).
   */
  placeholderSceneIndexes?: Iterable<number>;
  /** Buyer detail text; figures in it are quoted verbatim, never invented. */
  buyerDetail?: string;
  /**
   * Batch 19C: assessed stake intake (stakeIntake). When present,
   * figures are read ONLY from sendableDetail — placeholder and
   * topic-copied segments were already withheld there, so they
   * can never be named in a take or rendered on frame. Withheld
   * segment labels (never their text) are disclosed in the note.
   */
  stakeIntake?: { sendableDetail: string; withheldSegments?: string[] };
  budgetSec?: number;
}): CreatorShotList {
  // Batch 105: getter-safe snapshot surface — a throwing
  // params/scenes/scene getter previously threw echoing the
  // getter's message. Fail closed generic: empty list, nothing
  // claimed covered, no take the creator is told to say.
  try {
    return buildCreatorShotListInner(params);
  } catch {
    return {
      budgetSec: CREATOR_SHOT_LIST_BUDGET_SEC,
      totalRecordSec: 0,
      takes: [],
      placeholderScenes: [],
      coveredSceneNumbers: [],
      note: 'Shot list unmeasured: shot-list input corrupt/unreadable — creator material is still needed, nothing is claimed covered.',
      uploadInstruction: '',
    };
  }
}
function buildCreatorShotListInner(params: {
  scenes: CreatorShotSceneInput[];
  lane?: CreatorShotLane;
  coveredSceneIndexes?: Iterable<number>;
  placeholderSceneIndexes?: Iterable<number>;
  buyerDetail?: string;
  stakeIntake?: { sendableDetail: string; withheldSegments?: string[] };
  budgetSec?: number;
}): CreatorShotList {
  // Batch 43: exact validation, degrade disclosed — never a throw,
  // never NaN/Infinity totals, never "every scene covered" for an
  // empty/corrupt scene list, never a shot ask on a garbage lane.
  const unmeasured = (note: string): CreatorShotList => ({
    budgetSec: CREATOR_SHOT_LIST_BUDGET_SEC,
    totalRecordSec: 0,
    takes: [],
    placeholderScenes: [],
    coveredSceneNumbers: [],
    note,
    uploadInstruction: '',
  });
  if (!params || typeof params !== 'object' || !Array.isArray(params.scenes)) {
    return unmeasured(
      'Shot list unmeasured: no scenes supplied — creator material is still needed, nothing is claimed covered.',
    );
  }
  if (params.scenes.length === 0 || params.scenes.length > 30) {
    return unmeasured(
      'Shot list unmeasured: scene list empty/oversize — creator material is still needed, nothing is claimed covered.',
    );
  }
  const lane = params.lane === undefined ? 'auto' : params.lane;
  if (!(['auto', 'human', 'screen', 'stock_ok'] as const).includes(lane as never)) {
    return unmeasured(
      'Shot list withheld: lane is not an exact creator lane — no shot ask made and no scene claimed covered.',
    );
  }
  // Finite budget inside the <=10s ask; corrupt budget falls back
  // to the standard bounded ask, out-of-band finite values clamp.
  const budgetSec =
    typeof params.budgetSec === 'number' && Number.isFinite(params.budgetSec)
      ? Math.max(2, Math.min(CREATOR_SHOT_LIST_BUDGET_SEC, params.budgetSec))
      : CREATOR_SHOT_LIST_BUDGET_SEC;
  // Scene numbers: unique positive integers. Corrupt/duplicate
  // numbers are renumbered by position — "scene NaN" never frames.
  const usedNumbers = new Set<number>();
  const sceneNumberOf = params.scenes.map((sc, i) => {
    const raw = (sc as CreatorShotSceneInput | null)?.sceneNumber;
    let n =
      Number.isInteger(raw) && (raw as number) >= 1 && !usedNumbers.has(raw as number)
        ? (raw as number)
        : i + 1;
    while (usedNumbers.has(n)) n += 1;
    usedNumbers.add(n);
    return n;
  });
  const validIndexes = (idx: Iterable<number> | undefined): Set<number> => {
    const out = new Set<number>();
    if (idx === undefined || idx === null) return out;
    try {
      for (const n of idx) {
        if (Number.isInteger(n) && n >= 0 && n < params.scenes.length) out.add(n);
      }
    } catch {
      return new Set();
    }
    return out;
  };
  const covered = validIndexes(params.coveredSceneIndexes);
  const coveredSceneNumbers = params.scenes
    .map((sc, i) => (covered.has(i) ? sceneNumberOf[i] : null))
    .filter((n): n is number => n !== null);
  const uncovered = params.scenes
    .map((scene, sceneIndex) => ({
      scene: (scene ?? {}) as CreatorShotSceneInput,
      sceneIndex,
    }))
    .filter(({ sceneIndex }) => !covered.has(sceneIndex));

  if (lane === 'stock_ok' || uncovered.length === 0) {
    return {
      budgetSec,
      totalRecordSec: 0,
      takes: [],
      placeholderScenes: [],
      coveredSceneNumbers,
      note:
        lane === 'stock_ok'
          ? 'Stock lane chosen by the buyer; no creator shot list asked for.'
          : 'Every scene already has real creator material; no shot list needed.',
      uploadInstruction: '',
    };
  }

  // Batch 19C defence in depth: even raw buyerDetail must not
  // leak an unconfirmed placeholder figure ("[40,000 rupees]")
  // into a take instruction or the on-frame placeholder text.
  // Bracket/brace/blank-rule spans are stripped before parsing;
  // all-zero figures are already excluded by parseBuyerFigures.
  const rawDetail =
    typeof params.stakeIntake?.sendableDetail === 'string'
      ? params.stakeIntake.sendableDetail
      : typeof params.buyerDetail === 'string'
        ? params.buyerDetail
        : '';
  // Batch 64: count withheld user text for a disclosed, no-echo
  // note. Blocked scene fields/detail/segments never reach a
  // take, placeholder or figure (clean/safeShotText above).
  const withheldTextCount =
    uncovered.reduce((sum, { scene }) => sum
      + [scene.voiceoverLine, scene.onScreenCaption,
        scene.visualDescription, scene.visualIntent]
        .filter((v) => typeof v === 'string' && v.trim()
          && creatorShotTextBlocked(v)).length
      + (Array.isArray(scene.concreteNouns)
        ? scene.concreteNouns.filter((n) => typeof n === 'string'
          && n.trim() && creatorShotTextBlocked(n)).length : 0), 0)
    + (rawDetail.trim() && creatorShotTextBlocked(rawDetail) ? 1 : 0)
    + (Array.isArray(params.stakeIntake?.withheldSegments)
      ? params.stakeIntake.withheldSegments.filter((w) =>
        typeof w === 'string' && w.trim()
        && creatorShotTextBlocked(w)).length : 0);
  const detailForFigures = stripInvisible(safeShotText(rawDetail))
    .replace(/\[[^\]]*\]|\{[^}]*\}|_{2,}/g, ' ');
  const figures = parseBuyerFigures(detailForFigures);
  const figureText = figures.slice(0, 3) /* batch44: spelled duration must not displace money figures */.map((f) => f.display).join(' and ');

  const kindByScene = new Map<number, CreatorShotKind>();
  uncovered.forEach(({ scene, sceneIndex }, pos) => {
    kindByScene.set(
      sceneIndex,
      creatorShotKindForScene({ scene, sceneIndex, isFirstUncovered: pos === 0, lane }),
    );
  });

  // One take per kind, ordered by the first scene it covers. One real
  // clip rotating across scenes (different seconds each time) is how
  // the creator lane already assigns material, so three short takes
  // cover a five-scene reel — that is what keeps the ask near 10s.
  const kindsInOrder: CreatorShotKind[] = [];
  for (const { sceneIndex } of uncovered) {
    const kind = kindByScene.get(sceneIndex)!;
    if (!kindsInOrder.includes(kind)) kindsInOrder.push(kind);
  }
  const recordSecByKind = allocateRecordSec(kindsInOrder, budgetSec);

  const takes: CreatorShotTake[] = kindsInOrder.map((kind, i) => {
    const mine = uncovered.filter(({ sceneIndex }) => kindByScene.get(sceneIndex) === kind);
    const sceneNumbers = mine.map(({ sceneIndex }) => sceneNumberOf[sceneIndex]);
    const lines = mine
      .map(({ scene }) => clean(safeShotText(scene.voiceoverLine) || safeShotText(scene.onScreenCaption), 120))
      .filter(Boolean);
    const nouns = Array.from(
      new Set(mine.flatMap(({ scene }) => sceneNouns(scene).map((n) => clean(n, 40)).filter(Boolean))),
    ).slice(0, 3);
    const recordSec = recordSecByKind.get(kind)!;
    let filmWhat: string;
    let sayOrShow: string[];
    if (kind === 'on_camera') {
      filmWhat = `You, face to camera, saying the line${lines.length > 1 ? 's' : ''} for scene${sceneNumbers.length > 1 ? 's' : ''} ${sceneNumbers.join(', ')} in your own words and your real room. This is the human presence stock footage cannot fake.`;
      sayOrShow = lines.length
        ? lines.map((l) => `Say: "${l}"`)
        : ['Say the scene line to the lens, in your own words.'];
    } else if (kind === 'screen_proof') {
      filmWhat = figureText
        ? `A screen recording of your real screen showing your own figure${figures.length > 1 ? 's' : ''} (${figureText}, from your note) for scene${sceneNumbers.length > 1 ? 's' : ''} ${sceneNumbers.join(', ')}. Scroll to it slowly and hold still so it can be read.`
        : `A screen recording of your real screen for scene${sceneNumbers.length > 1 ? 's' : ''} ${sceneNumbers.join(', ')}${nouns.length ? ` (${nouns.join(', ')})` : ''} — the actual app/page behind the line, scrolled to slowly and held still. You have not given a figure, so none is named here; show only what is really on your screen.`;
      sayOrShow = lines.length
        ? lines.map((l) => `While this line plays: "${l}" — show the real screen behind it.`)
        : ['Show the real screen behind the line; hold still on the number.'];
    } else {
      filmWhat = `Your real surroundings for scene${sceneNumbers.length > 1 ? 's' : ''} ${sceneNumbers.join(', ')}${nouns.length ? `: film ${nouns.join(', ')}` : ''} — the actual thing in your life, not a stock version of it.`;
      sayOrShow = lines.length
        ? lines.map((l) => `While this line plays: "${l}"`)
        : ['One slow move over the real thing; no talking needed.'];
    }
    return {
      takeNumber: i + 1,
      kind,
      uploadRole: kind,
      sceneNumbers,
      recordSec,
      filmWhat,
      framing: FRAMING[kind],
      sayOrShow,
      phoneSteps: PHONE_STEPS[kind],
      privacyNote: PRIVACY[kind],
    };
  });

  const takeByKind = new Map(takes.map((t) => [t.kind, t]));
  const placeholderIndexes =
    params.placeholderSceneIndexes === undefined ||
    params.placeholderSceneIndexes === null
      ? new Set(uncovered.map(({ sceneIndex }) => sceneIndex))
      : validIndexes(params.placeholderSceneIndexes);
  const placeholderScenes: CreatorPlaceholderScene[] = uncovered
    .filter(({ sceneIndex }) => placeholderIndexes.has(sceneIndex))
    .map(({ scene, sceneIndex }) => {
      const kind = kindByScene.get(sceneIndex)!;
      const take = takeByKind.get(kind)!;
      const sceneNumber = sceneNumberOf[sceneIndex];
      const line = clean(safeShotText(scene.voiceoverLine) || safeShotText(scene.onScreenCaption), 90);
      const shortWhat =
        kind === 'on_camera'
          ? 'film yourself saying this line, face to camera'
          : kind === 'screen_proof'
            ? figureText
              ? `screen-record your real screen showing ${figureText}`
              : 'screen-record your real screen behind this line'
            : 'film the real thing in your surroundings';
      return {
        label: 'needs-buyer-input' as const,
        sceneIndex,
        sceneNumber,
        takeNumber: take.takeNumber,
        kind,
        recordSec: take.recordSec,
        framing: take.framing,
        instruction: `Scene ${sceneNumber} needs your clip (take ${take.takeNumber}, ${kind.replace('_', ' ')}, about ${take.recordSec}s): ${shortWhat}${line ? ` — line: "${line}"` : ''}. ${take.framing}${take.privacyNote ? ` ${take.privacyNote}` : ''} Until you supply it this scene stays disclosed stock/text-card fallback; nothing was invented.`,
        onFrameText: `NEEDS YOUR CLIP — scene ${sceneNumber}: ${shortWhat} (about ${take.recordSec}s, portrait).${line ? ` Line: "${line}"` : ''} No footage was invented for this scene.`,
      };
    });

  const totalRecordSec = takes.reduce((sum, t) => sum + t.recordSec, 0);
  return {
    budgetSec,
    totalRecordSec,
    takes,
    placeholderScenes,
    coveredSceneNumbers,
    note:
      `Shot list: ${takes.length} take${takes.length > 1 ? 's' : ''}, about ${totalRecordSec}s of filming on your phone covers scene${uncovered.length > 1 ? 's' : ''} ${uncovered.map(({ sceneIndex }) => sceneNumberOf[sceneIndex]).join(', ')}. Real footage is the only thing that lifts originality here; stock/text-card fallback stays disclosed until you supply it.` +
      (Array.isArray(params.stakeIntake?.withheldSegments) &&
      params.stakeIntake.withheldSegments.some((w) => typeof w === 'string')
        ? ` Intake parts withheld as placeholder/topic-copy (${params.stakeIntake.withheldSegments.filter((w) => typeof w === 'string').map((w) => clean(w, 60)).filter(Boolean).join(', ')}) are not named here and were not sent.`
        : '') +
      (withheldTextCount > 0
        ? ` ${withheldTextCount} input field(s) withheld whole as sensitive/guarantee/clearance/injection/invisible text — not named here, not filmed, and no figure was read from them.`
        : ''),
    uploadInstruction:
      'Upload each take in Upload-to-Reel and pick the role named on the take ("Me on camera", "Screen recording / real numbers", or "B-roll"), then regenerate. Studio prefers your on-camera/screen-proof footage over stock and text cards.',
  };
}

// Batch 64: forged-list reads validate structure and screen every
// text field before returning anything. Exact owner boilerplate
// (framing/privacy/withheld-disclosure sentences, which legitimately
// name "account number"/"guarantee" as categories) is stripped
// before screening so a real built list still formats; any other
// sensitive/guarantee/clearance/injection/invisible text withholds
// the whole read — forged text is never returned verbatim.
const SHOT_KINDS: CreatorShotKind[] = ['on_camera', 'screen_proof', 'b_roll'];
const isShotRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function screenedShotText(v: unknown, max: number): v is string {
  if (typeof v !== 'string' || v.length > max) return false;
  let t = v;
  for (const boiler of [...Object.values(FRAMING),
    ...Object.values(PRIVACY).filter(Boolean) as string[]]) {
    t = t.split(boiler).join(' ');
  }
  t = t.replace(/\d+ input field\(s\) withheld whole as sensitive\/guarantee\/clearance\/injection\/invisible text — not named here, not filmed, and no figure was read from them\./g, ' ');
  return !creatorShotTextBlocked(t);
}
const shotIntIn = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
function validShotTake(v: unknown): v is CreatorShotTake {
  return isShotRec(v)
    && shotIntIn(v.takeNumber, 1, 100)
    && SHOT_KINDS.includes(v.kind as CreatorShotKind)
    && (v.uploadRole === undefined
      || SHOT_KINDS.includes(v.uploadRole as CreatorShotKind))
    && Array.isArray(v.sceneNumbers) && v.sceneNumbers.length <= 30
    && v.sceneNumbers.every((n) => shotIntIn(n, 1, 1000))
    && typeof v.recordSec === 'number' && Number.isFinite(v.recordSec)
    && v.recordSec >= 0 && v.recordSec <= 60
    && screenedShotText(v.filmWhat, 2000)
    && screenedShotText(v.framing, 2000)
    && Array.isArray(v.sayOrShow) && v.sayOrShow.length <= 30
    && v.sayOrShow.every((s) => screenedShotText(s, 1000))
    && (v.phoneSteps === undefined
      || (Array.isArray(v.phoneSteps) && v.phoneSteps.length <= 20
        && v.phoneSteps.every((s) => screenedShotText(s, 1000))))
    && (v.privacyNote === null || v.privacyNote === undefined
      || screenedShotText(v.privacyNote, 2000));
}

/** Plain-text shot list for disclosure notes and copy-paste surfaces. */
export function formatCreatorShotListText(list: CreatorShotList): string {
  // Batch 105: throwing list/take getter fails closed generic.
  try {
    return formatCreatorShotListTextInner(list);
  } catch {
    return 'Shot list unmeasured — creator material is still needed, nothing is claimed covered.';
  }
}
function formatCreatorShotListTextInner(list: CreatorShotList): string {
  const unmeasured =
    'Shot list unmeasured — creator material is still needed, nothing is claimed covered.';
  if (!isShotRec(list) || !Array.isArray(list.takes)
    || list.takes.length > 10) return unmeasured;
  if (!list.takes.length) {
    return screenedShotText(list.note, 4000) && list.note.trim()
      ? list.note : unmeasured;
  }
  if (!screenedShotText(list.note, 4000)
    || !screenedShotText(list.uploadInstruction, 2000)
    || !list.takes.every(validShotTake)) return unmeasured;
  const lines = [list.note];
  for (const take of list.takes) {
    lines.push(
      `Take ${take.takeNumber} (${take.kind.replace('_', ' ')}, about ${take.recordSec}s, scenes ${take.sceneNumbers.join(', ')}): ${take.filmWhat} Framing: ${take.framing} ${take.sayOrShow.join(' ')}${take.privacyNote ? ` ${take.privacyNote}` : ''}`,
    );
  }
  lines.push(list.uploadInstruction);
  return lines.join(' ');
}

export function creatorPlaceholderForScene(
  list: CreatorShotList | null | undefined,
  sceneIndex: number,
): CreatorPlaceholderScene | null {
  // Batch 105: throwing list/placeholder getter fails closed.
  try {
    return creatorPlaceholderForSceneInner(list, sceneIndex);
  } catch {
    return null;
  }
}
function creatorPlaceholderForSceneInner(
  list: CreatorShotList | null | undefined,
  sceneIndex: number,
): CreatorPlaceholderScene | null {
  if (!Number.isInteger(sceneIndex) || sceneIndex < 0) return null;
  if (!isShotRec(list) || !Array.isArray(list.placeholderScenes)
    || list.placeholderScenes.length > 30) return null;
  const p = list.placeholderScenes.find(
    (x) => isShotRec(x) && x.sceneIndex === sceneIndex);
  if (!isShotRec(p) || p.label !== 'needs-buyer-input'
    || !shotIntIn(p.sceneNumber, 1, 1000)
    || !shotIntIn(p.takeNumber, 1, 100)
    || !SHOT_KINDS.includes(p.kind as CreatorShotKind)
    || typeof p.recordSec !== 'number' || !Number.isFinite(p.recordSec)
    || p.recordSec < 0 || p.recordSec > 60
    || !screenedShotText(p.framing, 2000)
    || !screenedShotText(p.instruction, 4000)
    || !screenedShotText(p.onFrameText, 2000)) return null;
  // Sanitized copy: extra forged fields never ride along.
  return {
    label: 'needs-buyer-input',
    sceneIndex,
    sceneNumber: p.sceneNumber as number,
    takeNumber: p.takeNumber as number,
    kind: p.kind as CreatorShotKind,
    recordSec: p.recordSec,
    framing: p.framing as string,
    instruction: p.instruction as string,
    onFrameText: p.onFrameText as string,
  };
}
