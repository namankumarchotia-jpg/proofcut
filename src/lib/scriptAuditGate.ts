/**
 * Script audit gate wiring (batch 23A, 14 Dec 2026).
 *
 * Batch 22D built scriptCraft (dry rubric, bounded repair, payoff
 * audit) and scriptToVideo (script-visual coherence gate) as dry
 * modules with no callers. This bridge wires them into the real
 * surfaces without duplicating their logic:
 *
 *   - generation (server/geminiPipeline): prompt blocks in the Stage 2
 *     prompt; repairScriptDry applied to the final script BEFORE
 *     sourcing/TTS/render, changes disclosed in generationRepairs;
 *     final audit on the sourced scenes persisted as
 *     ReelRun.scriptAudit and fed to deriveApprovalStatus.
 *   - approval (critiqueRules.canApproveReel + Studio/Runs UI): the
 *     gate is RECOMPUTED from the run's own scenes/hook/buyerDetail
 *     at approval time — the persisted summary is display evidence,
 *     never the authority, so editing the summary cannot unblock a
 *     reel (same recompute discipline as stockLicenceRecord flags).
 *   - modes approval queue (modesPipeline): pre-generation plans get
 *     the rubric/payoff/coherence read as warnings + summary; the
 *     hard gate still lands on the generated run.
 *
 * Gate semantics, following existing conventions:
 *   - Coherence flagged lines and payoff fail/unpaid BLOCK in agency
 *     mode (like coherenceLint L1-L6 / stance fail) and WARN in
 *     personal mode (qualityGateForMode; server decision already
 *     bypasses canApproveReel for personal except hard blocks, and
 *     this gate is deliberately NOT a hard block).
 *   - Payoff partial with warn-only issues warns in both modes
 *     (stance warn precedent). The dry rubric total never blocks:
 *     it is an uncalibrated writing read, shown to the buyer with
 *     its label, not a threshold invented here.
 *   - Absent record on a legacy run is unknown, not passed — but
 *     approval recomputes from scenes whenever scenes exist, so
 *     legacy runs are gated by the same read; only scene-less
 *     fixtures/records skip (nothing to audit).
 *
 * Honesty: rubric is labelled dry craft (not judge/panel/prediction);
 * repairs never invent figures (scriptCraft guarantee) and every
 * applied/rejected repair is disclosed; licence status is untouched
 * by this gate — visual evidence here is description/candidate-title
 * text, not a rights clearance. Auto-publish stays OFF.
 *
 * Batch 61 (batch60 hunt #1, WORST): a forged repair record is
 * never preserved verbatim (phone/guarantee detail, rounds 999
 * dropped + blocked); sensitive/guarantee/clearance/injection
 * niche/topic/hook/scene/buyer text blocks the gate and is
 * withheld/redacted in every record/verdict string (the phone
 * was echoed as niche/topic and as a promised figure); repair
 * refuses unsafe input whole instead of spelling a phone number
 * into voice/caption and echoing it in disclosures; honest-text
 * credit needs a corroborated text-card scene, not a bare tag.
 */
import {
  auditPayoffDelivery,
  repairScriptDry,
  scoreScriptDry,
  type PayoffAudit,
  type ScriptBeat,
  type ScriptBeatRole,
  type ScriptDraft,
  type ScriptDryScore,
  type ScriptRepairChange,
} from './scriptCraft';
import {
  auditScriptVisualCoherence,
  type ScriptVisualCoherence,
} from './scriptToVideo';
import { qualityGateForMode, type ProofCutMode } from './personalMode';
import { checkFigureProvenance } from './batch24cGuards';
import { hasUnsafeClaimText, redactUnsafeClaimText } from './proofCard';
import { ownerClaimLabelUnsafe } from './ownerTextFold';
import { isCorroboratedTextCardScene } from './textCardTreatment';
import {
  assessHookOriginality,
  assessMaterialFirstHook,
} from './hookOriginalityGate';
import { captionFigureMismatches, captionFigureValues } from './captionLint';
import type { ScriptStructure } from './brainRules';
import type { ReelScene } from '../types/studio';

export const SCRIPT_AUDIT_VERSION = 'script-audit-v2-2026-12-14-batch25';

/** Scene shape the bridge reads (ReelScene and plan scenes both fit). */
export interface ScriptGateScene {
  sceneNumber?: number;
  voiceoverLine: string;
  onScreenCaption: string;
  visualDescription?: string;
  durationSec?: number;
  visualIntent?: string;
  visualSourceType?: string;
  fallbackRung?: string;
  visualAssetId?: string;
  proofCard?: { sourceText?: string } | null;
  hookCard?: unknown;
  creatorPlaceholder?: unknown;
  candidateLog?: { title: string; chosen: boolean }[];
}

export interface ScriptGateInput {
  hook: string;
  scenes: readonly ScriptGateScene[];
  buyerDetail?: string | null;
  niche?: string | null;
  topic?: string | null;
  structure?: ScriptStructure;
  pointCount?: number;
}

const CTA_STRONG =
  /\b(follow for more|follow me|follow along|subscribe|hit follow)\b/i;
const CTA_SOFT =
  /\b(follow|save this|send this|share this|comment|check your|try this|start tonight|do this tonight)\b/i;

const words = (text: string): number =>
  String(text ?? '').trim().split(/\s+/).filter(Boolean).length;

const clip = (text: string, max = 300): string =>
  String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Batch 61: sensitive/guarantee/clearance/injection text screen.
 * Batch 101 (batch100 hunt #2): the proofCard screen missed
 * secret/token label+code, guaranteeing, leet clearance
 * (cl34red), disregard/forget/override injection and spelled-
 * out phone, so such niche/topic echoed verbatim into the
 * persisted record.inputs with no sensitive-specific block.
 * The owner-fold delta belts the screen; bare noun prose
 * ("secret ingredient", "cleared the desk") still passes.
 */
const unsafeText = (v: unknown): boolean =>
  typeof v === 'string' && v.length > 0
  && (hasUnsafeClaimText(v) || ownerClaimLabelUnsafe(v));

/** Read one field getter-safely; a throwing getter is corrupt. */
function readField(
  obj: unknown, key: string,
): { value: unknown; corrupt: boolean } {
  try {
    if (!obj || typeof obj !== 'object') return { value: undefined, corrupt: false };
    return { value: (obj as Record<string, unknown>)[key], corrupt: false };
  } catch {
    return { value: undefined, corrupt: true };
  }
}

const MAX_GATE_SCENES = 30;

/**
 * Batch 101: snapshot gate input/scene fields into plain data
 * before any read, so a throwing hook/scenes/scene getter
 * fails closed generic (corrupt flag) instead of throwing
 * echoing, and scene count is bounded at the snapshot (only
 * the first MAX_GATE_SCENES are ever read/audited; the true
 * count is reported for the over-bound problem).
 */
function snapshotGateInput(raw: unknown): {
  input: ScriptGateInput; corrupt: boolean; sceneCount: number;
  scenesWasArray: boolean;
} {
  let corrupt = false;
  const field = (key: string): unknown => {
    const r = readField(raw, key);
    if (r.corrupt) corrupt = true;
    return r.value;
  };
  const rawScenes = field('scenes');
  const scenesWasArray = Array.isArray(rawScenes);
  let sceneCount = 0;
  const scenes: ScriptGateScene[] = [];
  if (scenesWasArray) {
    try {
      sceneCount = (rawScenes as unknown[]).length;
    } catch {
      corrupt = true;
    }
    const scan = Math.min(sceneCount, MAX_GATE_SCENES);
    for (let i = 0; i < scan; i++) {
      let sc: unknown;
      try {
        sc = (rawScenes as unknown[])[i];
      } catch {
        corrupt = true;
        scenes.push({ voiceoverLine: '', onScreenCaption: '' });
        continue;
      }
      if (!sc || typeof sc !== 'object') {
        scenes.push(sc as ScriptGateScene);
        continue;
      }
      const sf = (key: string): unknown => {
        const r = readField(sc, key);
        if (r.corrupt) corrupt = true;
        return r.value;
      };
      const proofCardRaw = sf('proofCard');
      const proofSource = readField(proofCardRaw, 'sourceText');
      if (proofSource.corrupt) corrupt = true;
      const candidateRaw = sf('candidateLog');
      let candidateLog: ScriptGateScene['candidateLog'];
      if (Array.isArray(candidateRaw)) {
        candidateLog = [];
        let candCount = 0;
        try { candCount = candidateRaw.length; } catch { corrupt = true; }
        for (let j = 0; j < Math.min(candCount, 100); j++) {
          let c: unknown;
          try { c = candidateRaw[j]; } catch { corrupt = true; continue; }
          const title = readField(c, 'title');
          const chosen = readField(c, 'chosen');
          if (title.corrupt || chosen.corrupt) corrupt = true;
          candidateLog.push({
            title: typeof title.value === 'string' ? title.value : '',
            chosen: chosen.value === true,
          });
        }
      }
      scenes.push({
        sceneNumber: sf('sceneNumber') as number | undefined,
        voiceoverLine: sf('voiceoverLine') as string,
        onScreenCaption: sf('onScreenCaption') as string,
        visualDescription: sf('visualDescription') as string | undefined,
        durationSec: sf('durationSec') as number | undefined,
        visualIntent: sf('visualIntent') as string | undefined,
        visualSourceType: sf('visualSourceType') as string | undefined,
        fallbackRung: sf('fallbackRung') as string | undefined,
        visualAssetId: sf('visualAssetId') as string | undefined,
        proofCard: proofCardRaw && typeof proofCardRaw === 'object'
          ? { sourceText: proofSource.value as string | undefined }
          : (proofCardRaw as ScriptGateScene['proofCard']),
        hookCard: sf('hookCard') ? true : undefined,
        creatorPlaceholder: sf('creatorPlaceholder') ? true : undefined,
        candidateLog,
      });
    }
  }
  return {
    corrupt,
    sceneCount,
    scenesWasArray,
    input: {
      hook: field('hook') as string,
      scenes,
      buyerDetail: field('buyerDetail') as string | null | undefined,
      niche: field('niche') as string | null | undefined,
      topic: field('topic') as string | null | undefined,
      structure: field('structure') as ScriptStructure | undefined,
      pointCount: field('pointCount') as number | undefined,
    },
  };
}

/**
 * Deep-redact every string in a verdict/record: sensitive spans and
 * guarantee/clearance/injection phrases become markers, clean text
 * (including clean buyer figures) is byte-identical.
 */
function scrubDeep<T>(value: T): T {
  if (typeof value === 'string') {
    // Owner constants (figure-provenance disclosure, audit version)
    // are not identifiers; protect them from the digit-run screen.
    const protectedText = value
      .split('=1000000000').join('=1b')
      .split(SCRIPT_AUDIT_VERSION).join('script-audit');
    const redacted = redactUnsafeClaimText(protectedText);
    // Batch 101: span redaction cannot excise a secret/token
    // label plus its code, guaranteeing, cl34red or spelled
    // phone — if the owner-fold delta still trips after
    // redaction, withhold the whole string. Owner disclosures
    // naming "guarantee/clearance" redact to a clean read and
    // survive; screened user text never does.
    if (ownerClaimLabelUnsafe(redacted)) {
      return '(withheld — sensitive/claim text)' as T;
    }
    return redacted
      .split('=1b').join('=1000000000')
      .split('script-audit').join(SCRIPT_AUDIT_VERSION) as T;
  }
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .map(([k, v]) => [k, scrubDeep(v)]),
    ) as T;
  }
  return value;
}

type RepairRecord = NonNullable<ScriptAuditRecord['repair']>;

/**
 * Batch 61: validate a repair record before it is preserved in an
 * audit record. A forged record (rounds 999, phone/guarantee
 * detail, corrupt shapes) is dropped whole — never clamped or
 * partially laundered into the approval record. A clean generated
 * log round-trips unchanged.
 */
function sanitizeRepairRecord(raw: unknown): RepairRecord | undefined {
  // Batch 101: getter-safe — a throwing field/change getter
  // drops the record whole, never throws echoing.
  try {
    return sanitizeRepairRecordInner(raw);
  } catch {
    return undefined;
  }
}

function sanitizeRepairRecordInner(raw: unknown): RepairRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!Number.isInteger(r.roundsRun)
    || (r.roundsRun as number) < 0 || (r.roundsRun as number) > 5) {
    return undefined;
  }
  if (typeof r.rubricBefore !== 'number' || !Number.isFinite(r.rubricBefore)
    || r.rubricBefore < 0 || r.rubricBefore > 10
    || typeof r.rubricAfter !== 'number' || !Number.isFinite(r.rubricAfter)
    || r.rubricAfter < 0 || r.rubricAfter > 10) return undefined;
  if (typeof r.disclosure !== 'string' || r.disclosure.length > 600
    || unsafeText(r.disclosure)) return undefined;
  if (!Array.isArray(r.changes) || r.changes.length > 12
    || !Array.isArray(r.rejected) || r.rejected.length > 8) return undefined;
  const changes: RepairRecord['changes'] = [];
  for (const c of r.changes as unknown[]) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return undefined;
    const ch = c as Record<string, unknown>;
    if (typeof ch.kind !== 'string' || !ch.kind || ch.kind.length > 60
      || unsafeText(ch.kind)
      || !(ch.beatIndex === null
        || (Number.isInteger(ch.beatIndex)
          && (ch.beatIndex as number) >= 0 && (ch.beatIndex as number) <= 29))
      || typeof ch.before !== 'string' || ch.before.length > 300
      || unsafeText(ch.before)
      || typeof ch.after !== 'string' || ch.after.length > 300
      || unsafeText(ch.after)
      || typeof ch.reason !== 'string' || ch.reason.length > 300
      || unsafeText(ch.reason)) return undefined;
    changes.push({
      kind: ch.kind,
      beatIndex: ch.beatIndex as number | null,
      before: ch.before, after: ch.after, reason: ch.reason,
    });
  }
  const rejected: string[] = [];
  for (const s of r.rejected as unknown[]) {
    if (typeof s !== 'string' || s.length > 400 || unsafeText(s)) {
      return undefined;
    }
    rejected.push(s);
  }
  return {
    rubricBefore: clampScore(r.rubricBefore),
    rubricAfter: clampScore(r.rubricAfter),
    roundsRun: r.roundsRun as number,
    changes,
    rejected,
    disclosure: r.disclosure,
  };
}

/**
 * Map pipeline scenes to script beats. Roles are a disclosed
 * positional heuristic (scene 1 = hook; last scene = payoff unless
 * it reads as a CTA, then the scene before it pays; a strong CTA in
 * the middle keeps its cta role so payoff audit can warn on it;
 * middle beats split situation/conflict/change by thirds). The
 * audits that gate (payoff, coherence) only depend on hook/payoff/
 * cta placement; rubric retention/causality read the lines.
 */
export function draftFromScenes(input: ScriptGateInput): {
  draft: ScriptDraft;
  honestTextBeats: number[];
  visualByBeat: Record<number, string>;
} {
  // Batch 101: snapshot getter-safely + scene-bounded; screened
  // beat text is withheld below so rubric/payoff/coherence
  // evidence can never echo it.
  input = snapshotGateInput(
    input && typeof input === 'object' ? input : {},
  ).input;
  const scenes = input.scenes
    .map((sc) => (sc && typeof sc === 'object' ? sc : { voiceoverLine: '', onScreenCaption: '' }));
  const n = scenes.length;
  // CTA detection from 2 scenes up: in a 2-scene script a CTA last line
  // is a CTA, never relabelled payoff (the gate then blocks on the
  // missing payoff beat instead of crediting the CTA as one).
  const lastIsCta =
    n >= 2 &&
    CTA_SOFT.test(
      `${typeof scenes[n - 1].voiceoverLine === 'string' ? scenes[n - 1].voiceoverLine : ''} ${typeof scenes[n - 1].onScreenCaption === 'string' ? scenes[n - 1].onScreenCaption : ''}`,
    );
  const payoffIdx = n === 0 ? -1 : lastIsCta ? n - 2 : n - 1;
  const honestTextBeats: number[] = [];
  const visualByBeat: Record<number, string> = {};

  const beats: ScriptBeat[] = scenes.map((scene, i) => {
    let role: ScriptBeatRole;
    if (i === 0) role = 'hook';
    else if (i === payoffIdx) role = 'payoff';
    else if (i === n - 1 && lastIsCta) role = 'cta';
    else if (typeof scene.voiceoverLine === 'string' && CTA_STRONG.test(scene.voiceoverLine)) role = 'cta';
    else {
      const frac = n <= 2 ? 0 : i / (n - 1);
      role = frac < 0.4 ? 'situation' : frac < 0.75 ? 'conflict' : 'change';
    }
    // Batch 61: honest-text credit needs corroboration — a bare
    // forged text_card tag alone no longer earns coverage.
    const honestText =
      isCorroboratedTextCardScene(scene) ||
      scene.fallbackRung === 'hook_card' ||
      Boolean(scene.hookCard) ||
      Boolean(scene.creatorPlaceholder);
    if (honestText) honestTextBeats.push(i);
    const chosenTitle = (Array.isArray(scene.candidateLog) ? scene.candidateLog : [])
      .find((c: { title: string; chosen: boolean }) => Boolean(c) && typeof c === 'object' && c.chosen && typeof c.title === 'string')?.title;
    visualByBeat[i] = [scene.visualDescription ?? '', chosenTitle ?? '']
      .filter((s) => typeof s === 'string' && s.length > 0 && !unsafeText(s))
      .join(' · ');
    return {
      role,
      // Batch 101: screened spoken/caption/hook text withheld
      // whole from the draft (the gate blocks on it separately).
      spokenLine: typeof scene.voiceoverLine === 'string'
        && !unsafeText(scene.voiceoverLine) ? scene.voiceoverLine : '',
      titleText: i === 0 && typeof input.hook === 'string'
        && !unsafeText(input.hook) ? input.hook : undefined,
      captionText: typeof scene.onScreenCaption === 'string'
        && !unsafeText(scene.onScreenCaption) ? scene.onScreenCaption : '',
      visualDescription: typeof scene.visualDescription === 'string'
        && !unsafeText(scene.visualDescription)
        ? scene.visualDescription : undefined,
      proofDetail: typeof scene.proofCard?.sourceText === 'string'
        && !unsafeText(scene.proofCard.sourceText)
        ? scene.proofCard.sourceText : undefined,
      durationSec:
        typeof scene.durationSec === 'number' &&
        Number.isFinite(scene.durationSec) &&
        scene.durationSec > 0
          ? scene.durationSec
          : undefined,
    };
  });

  return {
    draft: {
      // Batch 61: unsafe niche/topic/buyer detail withheld from the
      // draft so rubric evidence can never echo it.
      niche: typeof input.niche === 'string' && !unsafeText(input.niche)
        ? input.niche : null,
      topic: typeof input.topic === 'string' && !unsafeText(input.topic)
        ? input.topic : null,
      buyerDetail: typeof input.buyerDetail === 'string'
        && input.buyerDetail.trim() && !unsafeText(input.buyerDetail)
        ? input.buyerDetail : null,
      structure: input.structure,
      pointCount: input.pointCount,
      beats,
    },
    honestTextBeats,
    visualByBeat,
  };
}

// ---------------------------------------------------------------------------
// Persisted summary record
// ---------------------------------------------------------------------------

export interface ScriptAuditRecord {
  version: typeof SCRIPT_AUDIT_VERSION;
  /**
   * Rubric inputs recorded for display fidelity (niche/topic feed the
   * stake-binding read). The gate verdict never depends on them —
   * coherence/payoff recompute from scenes/hook/buyerDetail only —
   * so editing these can at most move the displayed rubric, never
   * unblock approval.
   */
  inputs: { niche: string | null; topic: string | null };
  /** Dry craft rubric — labelled, never a judge/panel score. */
  rubric: {
    total: number;
    components: Record<'hook' | 'retention' | 'payoff' | 'voice', { score: number; max: number }>;
    label: string;
  };
  payoff: {
    verdict: PayoffAudit['verdict'];
    disclosure: string;
    issues: { code: string; severity: 'fail' | 'warn'; message: string }[];
  };
  coherence: {
    passed: boolean;
    disclosure: string;
    flagged: { beatIndex: number; evidence: string }[];
    coverage: { shown: number; proved: number; honestText: number; flagged: number };
  };
  figures: {
    verdict: 'pass' | 'warn' | 'block';
    problems: string[];
    traced: number; weak: number; structural: number; untraced: number;
    disclosure: string;
  };
  /** Agency-semantics gate read at record time (approval recomputes). */
  gate: { blockedReasons: string[]; warnings: string[] };
  repair?: {
    rubricBefore: number;
    rubricAfter: number;
    roundsRun: number;
    changes: { kind: string; beatIndex: number | null; before: string; after: string; reason: string }[];
    rejected: string[];
    disclosure: string;
  };
  disclosure: string;
  approvalRequired: true;
  autoPublish: false;
}

export interface ScriptGateVerdict {
  record: ScriptAuditRecord;
  rubric: ScriptDryScore;
  payoff: PayoffAudit;
  coherence: ScriptVisualCoherence;
  figures: ReturnType<typeof checkFigureProvenance>;
  /** After mode is applied: agency blocks, personal warns. */
  blockedReasons: string[];
  warnings: string[];
  /** Agency-semantics pass (what deriveApprovalStatus consumes). */
  agencyPassed: boolean;
}

/**
 * Run rubric + payoff + coherence over a script and apply mode
 * semantics. Dry only — no provider calls.
 */
export function auditScriptGate(
  input: ScriptGateInput,
  mode: ProofCutMode = 'agency',
  repair?: ScriptAuditRecord['repair'],
): ScriptGateVerdict {
  return auditScriptGateInner(input, mode, repair, []);
}

function auditScriptGateInner(
  input: ScriptGateInput,
  mode: ProofCutMode,
  repair: ScriptAuditRecord['repair'] | undefined,
  preProblems: string[],
): ScriptGateVerdict {
  // Batch 44A: corrupt/empty input is unmeasured, never scored or
  // passed; garbage mode never borrows agency/personal semantics.
  // Batch 101: snapshot first — throwing getters fail closed
  // generic, and only the first 30 scenes are ever read/audited
  // (5000 scenes previously produced an unbounded verdict).
  const inputProblems: string[] = [...preProblems];
  if (!input || typeof input !== 'object') {
    inputProblems.push('Script gate input corrupt — script quality unmeasured, never a pass.');
    input = { hook: '', scenes: [] };
  }
  const snap = snapshotGateInput(input);
  input = snap.input;
  if (snap.corrupt) {
    inputProblems.push('Script gate input corrupt (throwing getter) — script quality unmeasured, never a pass; the corrupt value is withheld.');
  }
  if (mode !== 'agency' && mode !== 'personal') {
    inputProblems.push('Mode unknown — garbage modes never borrow agency/personal semantics; script quality unmeasured (rejected value withheld).');
    mode = 'agency';
  }
  if (!snap.scenesWasArray) {
    inputProblems.push('Scenes corrupt — script quality unmeasured, never a pass.');
  }
  if (snap.sceneCount === 0 && snap.scenesWasArray) {
    inputProblems.push('Empty script — rubric unmeasured (0/10 disclosed, no invented retention/voice quality); write scenes before this gate can pass.');
  }
  if (snap.sceneCount > MAX_GATE_SCENES) {
    inputProblems.push(`Scenes ${snap.sceneCount} over the 30-scene bound — script quality unmeasured beyond the bound; only the first 30 scenes were read.`);
  }
  const seenSceneNumbers = new Set<number>();
  input.scenes.forEach((sc, i) => {
    if (!sc || typeof sc !== 'object') {
      inputProblems.push(`Scene ${i + 1} corrupt — script quality unmeasured.`);
      return;
    }
    const num = (sc as ScriptGateScene).sceneNumber;
    if (num !== undefined) {
      if (!Number.isInteger(num) || num < 1) {
        inputProblems.push(`Scene ${i + 1} sceneNumber corrupt — scene identity untrusted.`);
      } else if (seenSceneNumbers.has(num)) {
        inputProblems.push(`Duplicate sceneNumber ${num} — scene identity untrusted; renumber before this gate can pass.`);
      } else seenSceneNumbers.add(num);
    }
  });
  input = {
    ...input,
    hook: typeof input.hook === 'string' ? input.hook : '',
    scenes: input.scenes.slice(0, 30).map((sc) =>
      sc && typeof sc === 'object' ? sc : { voiceoverLine: '', onScreenCaption: '' }),
    buyerDetail: typeof input.buyerDetail === 'string' ? input.buyerDetail : null,
    niche: typeof input.niche === 'string' ? input.niche : null,
    topic: typeof input.topic === 'string' ? input.topic : null,
  };
  // Batch 61: unsafe script text blocks and is withheld everywhere.
  const scriptUnsafe = unsafeText(input.hook)
    || unsafeText(input.buyerDetail) || unsafeText(input.niche)
    || unsafeText(input.topic)
    || input.scenes.some((sc) => unsafeText(sc.voiceoverLine)
      || unsafeText(sc.onScreenCaption)
      || unsafeText(sc.visualDescription)
      || unsafeText(sc.proofCard?.sourceText)
      || (Array.isArray(sc.candidateLog)
        && sc.candidateLog.some((c) => unsafeText(c?.title))));
  if (scriptUnsafe) {
    // Batch 101: sensitive-specific blocked reason (agency
    // blockedReasons / personal warnings), generic — the
    // screened text itself is withheld from record and verdict.
    // Wording avoids claim vocabulary itself so the reason
    // survives the mode gate's echo screen as a named block.
    inputProblems.push('Sensitive script text blocked: hook, niche, topic, buyer detail or a scene carries a sensitive identifier or an unsafe claim/instruction pattern — withheld from the audit record and never echoed; redact it before this gate can pass. A claim is not evidence.');
  }
  const cleanRepair = repair === undefined
    ? undefined : sanitizeRepairRecord(repair);
  if (repair !== undefined && !cleanRepair) {
    inputProblems.push('Repair record corrupt/unsafe/forged — withheld, never preserved verbatim in the approval record.');
  }
  const { draft, honestTextBeats, visualByBeat } = draftFromScenes(input);
  const scoredRubric = scoreScriptDry(draft);
  const rubric: ScriptDryScore = input.scenes.length === 0
    ? {
        ...scoredRubric, total: 0,
        components: Object.fromEntries(Object.entries(scoredRubric.components)
          .map(([k, c]) => [k, { ...c, score: 0, evidence: 'Unmeasured — empty script.' }])) as ScriptDryScore['components'],
        label: 'Unmeasured — empty script; no rubric quality is claimed.',
      }
    : scoredRubric;
  const payoff = auditPayoffDelivery(draft);
  const coherence = auditScriptVisualCoherence({
    draft,
    honestTextBeats,
    visualByBeat,
  });

  // Batch 101: screened lines contribute no figure text — a
  // figure inside secret/guaranteeing/spelled-phone text is
  // neither provenance nor echoed as a promised figure.
  const figureText = (v: unknown): string =>
    typeof v === 'string' && !unsafeText(v) ? v : '';
  const figureLines = [
    { id: 'hook', text: figureText(input.hook), channel: 'title' },
    ...input.scenes.flatMap((sc, i) => [
      { id: `scene-${i + 1}`, text: figureText(sc.voiceoverLine), channel: 'spoken' },
      // Batch 95 (B13 live): a leading list index matching the
      // scene's own position ("3. Rent hikes...") is structural
      // numbering the rapid labels already carry, not a figure
      // claim — it blocked agency as untraced. Strip only that
      // exact index; any other leading number still traces/blocks.
      { id: `scene-${i + 1}`, channel: 'caption',
        text: figureText(sc.onScreenCaption).replace(
          new RegExp(`^\\s*${i + 1}[.)]\\s+`), '') },
      ...(figureText(sc.proofCard?.sourceText) ? [{ id: `scene-${i + 1}`, text: figureText(sc.proofCard?.sourceText), channel: 'proof' }] : []),
    ]),
  ];
  const figures = checkFigureProvenance({
    lines: figureLines,
    buyerDetail: unsafeText(input.buyerDetail)
      ? null : (input.buyerDetail ?? null),
    structural: input.pointCount ? [{ value: input.pointCount, reason: `declared point count ${input.pointCount}` }] : [],
  });
  const agencyBlocks: string[] = [...inputProblems];
  if (figures.verdict === 'block') {
    for (const problem of figures.problems.slice(0, 8)) {
      agencyBlocks.push(`Figure provenance: ${problem}. Every figure must trace to the buyer detail; untraced figures never ship.`);
    }
  }
  for (const line of coherence.blocking) {
    agencyBlocks.push(`Script-visual coherence: ${line}`);
  }
  for (const issue of payoff.issues) {
    if (issue.severity === 'fail') {
      agencyBlocks.push(`Payoff delivery: ${issue.message}`);
    }
  }
  if (payoff.verdict === 'unpaid' && !payoff.issues.some((i) => i.severity === 'fail')) {
    agencyBlocks.push(`Payoff delivery: ${payoff.disclosure}`);
  }
  // Structural payoff guard: a 1-scene script has only a hook beat, and
  // a hook+CTA script has no payoff beat distinct from the hook. The
  // payoff audit's last-non-CTA fallback must never credit the hook as
  // its own payoff.
  const hasPayoffBeat = draft.beats.some(
    (beat, i) => i > 0 && (beat.role === 'payoff' || beat.role === 'proof'),
  );
  if (draft.beats.length > 0 && !hasPayoffBeat) {
    agencyBlocks.push(
      draft.beats.length < 2
        ? 'Payoff delivery: single-scene script has only a hook beat — no payoff beat exists to pay the hook promise. Add a payoff scene.'
        : 'Payoff delivery: no payoff beat distinct from the hook (final scene reads as a CTA) — a CTA is not a payoff. Add a payoff scene before the CTA.',
    );
  }
  // 19 Dec panel gates, recomputed from scenes/hook/buyerDetail at
  // approval like the rest of this gate: (1) generic list hook with
  // no stance/buyer figure/mechanism blocks agency; (2) material-
  // first hook — scene 1 text card while sourced material exists
  // later blocks agency, no material anywhere is a disclosed
  // fallback warning. Personal mode warns via qualityGateForMode.
  const genericHook = assessHookOriginality({
    hook: input.hook,
    spoken: input.scenes[0]?.voiceoverLine,
    buyerDetail: unsafeText(input.buyerDetail) ? null : input.buyerDetail,
  });
  if (genericHook.generic && !scriptUnsafe) {
    agencyBlocks.push(
      `Generic hook: ${genericHook.evidence} ${genericHook.repair}`,
    );
  }
  const materialFirst = assessMaterialFirstHook(input.scenes);
  if (materialFirst.blockAgency) {
    agencyBlocks.push(`Material-first hook: ${materialFirst.evidence}`);
  }
  // 21 Dec 2026 panel: caption figure corruption — scene 1 caption
  // "two of thirty fail" while the voice/hook said 22 of 30. Figure
  // provenance traced both numbers to the buyer detail, so nothing
  // blocked; caption-vs-voice fidelity is a separate read. Figures
  // compare by normalised value across word/digit/scale forms
  // (two=2 ≠ 22, thirty=30, 40k=forty thousand). A caption may drop
  // a spoken figure (compression) but never add or change one.
  // Agency blocks (canApproveReel recomputes this gate); personal
  // warns via qualityGateForMode, like the generic-hook block.
  if (!scriptUnsafe) {
    input.scenes.forEach((sc, i) => {
      const caption = typeof sc.onScreenCaption === 'string' ? sc.onScreenCaption : '';
      const voice = typeof sc.voiceoverLine === 'string' ? sc.voiceoverLine : '';
      if (!caption.trim() || !voice.trim()) return;
      const mismatches = captionFigureMismatches(caption, voice);
      if (mismatches.length === 0) return;
      const spoken = captionFigureValues(voice).map((f) => f.value);
      agencyBlocks.push(
        `Caption figure mismatch: scene ${i + 1} caption "${clip(caption, 120)}" carries figure(s) ${mismatches.map((f) => `${f.value}`).join(', ')} that the spoken line "${clip(voice, 120)}" does not say (spoken figures: ${spoken.length ? spoken.join(', ') : 'none'}) — caption and voice figures must agree by value in word or digit form; approval is blocked until the caption carries the spoken figure exactly or drops it.`,
      );
    });
  }
  const warnings: string[] = [
    ...(materialFirst.warning
      ? [`Material-first hook: ${materialFirst.warning}`]
      : []),
    ...(figures.verdict === 'warn' ? [`Figure provenance (warning): ${figures.traces.filter((t) => t.status === 'weak').map((t) => `"${t.figure.raw}" ${t.note}`).join('; ')}`] : []),
    ...payoff.issues
    .filter((i) => i.severity === 'warn')
    .map((i) => `Payoff delivery (warning): ${i.message}`)];
  if (payoff.verdict === 'partial' && payoff.issues.every((i) => i.severity !== 'fail')) {
    warnings.push(
      `Payoff delivery is partial, not paid: ${payoff.disclosure} Warning only — the hook promise lands thin, rewrite the final beat to pay it in full.`,
    );
  }

  // Batch 101: verdict lists bounded (scene count already is).
  if (agencyBlocks.length > 24) {
    agencyBlocks.splice(24, agencyBlocks.length - 24,
      'Further script gate blocks withheld beyond the 24-reason bound — fix the named blocks and re-audit.');
  }
  if (warnings.length > 24) warnings.splice(24);
  const verdict = qualityGateForMode(mode, agencyBlocks);
  const coverage = { shown: 0, proved: 0, honestText: 0, flagged: 0 };
  for (const line of coherence.lines) {
    if (line.coverage === 'shown') coverage.shown += 1;
    else if (line.coverage === 'proved') coverage.proved += 1;
    else if (line.coverage === 'honest_text') coverage.honestText += 1;
    else coverage.flagged += 1;
  }

  const record: ScriptAuditRecord = {
    version: SCRIPT_AUDIT_VERSION,
    inputs: {
      niche: input.niche && !unsafeText(input.niche)
        ? clip(input.niche, 120) : null,
      topic: input.topic && !unsafeText(input.topic)
        ? clip(input.topic, 300) : null,
    },
    rubric: {
      total: rubric.total,
      components: {
        hook: { score: rubric.components.hook.score, max: rubric.components.hook.max },
        retention: { score: rubric.components.retention.score, max: rubric.components.retention.max },
        payoff: { score: rubric.components.payoff.score, max: rubric.components.payoff.max },
        voice: { score: rubric.components.voice.score, max: rubric.components.voice.max },
      },
      label: rubric.label,
    },
    payoff: {
      verdict: payoff.verdict,
      disclosure: clip(payoff.disclosure, 400),
      issues: payoff.issues.slice(0, 8).map((i) => ({
        code: i.code,
        severity: i.severity,
        message: clip(i.message, 400),
      })),
    },
    coherence: {
      passed: coherence.passed,
      disclosure: clip(coherence.disclosure, 400),
      flagged: coherence.lines
        .filter((l) => l.coverage === 'flagged')
        .slice(0, 12)
        .map((l) => ({ beatIndex: l.beatIndex, evidence: clip(l.evidence, 400) })),
      coverage,
    },
    figures: {
      verdict: figures.verdict,
      problems: figures.problems.slice(0, 12).map((x) => clip(x, 400)),
      traced: figures.traces.filter((t) => t.status === 'traced').length,
      weak: figures.traces.filter((t) => t.status === 'weak').length,
      structural: figures.traces.filter((t) => t.status === 'structural').length,
      untraced: figures.traces.filter((t) => t.status === 'untraced' || t.status === 'ambiguous').length,
      disclosure: clip(figures.disclosure, 600),
    },
    gate: {
      blockedReasons: agencyBlocks.slice(0, 12).map((r) => clip(r, 500)),
      warnings: warnings.slice(0, 8).map((r) => clip(r, 500)),
    },
    ...(cleanRepair ? { repair: cleanRepair } : {}),
    disclosure:
      `Script audit (batch 23A): dry rubric ${rubric.total}/10 ` +
      `(hook ${rubric.components.hook.score}/${rubric.components.hook.max}, ` +
      `retention ${rubric.components.retention.score}/${rubric.components.retention.max}, ` +
      `payoff ${rubric.components.payoff.score}/${rubric.components.payoff.max}, ` +
      `voice ${rubric.components.voice.score}/${rubric.components.voice.max}) — ` +
      `${rubric.label} Payoff ${payoff.verdict}; coherence ` +
      `${coverage.shown + coverage.proved + coverage.honestText}/${coherence.lines.length} lines shown/proved/honest-text, ` +
      `${coverage.flagged} flagged. Agency blocks on flagged lines / payoff fail; personal warns. ` +
      `Human approval required, auto-publish OFF.`,
    approvalRequired: true,
    autoPublish: false,
  };

  // Batch 61: phone-shaped numeric figures are withheld too (the
  // phone echoed as a promised figure value, not just as text).
  const safeFigures = scriptUnsafe
    ? {
        ...figures,
        traces: figures.traces.map((tr) => ({
          ...tr,
          figure: {
            ...tr.figure,
            value: Math.abs(tr.figure.value) >= 100_000_000
              ? 0 : tr.figure.value,
          },
        })),
      }
    : figures;
  const safePayoff = scriptUnsafe
    ? {
        ...payoff,
        hookFigures: payoff.hookFigures.filter((n) => Math.abs(n) < 100_000_000),
        matchedFigures: payoff.matchedFigures
          .filter((n) => Math.abs(n) < 100_000_000),
      }
    : payoff;
  // Batch 61: no verdict/record string echoes unsafe text.
  return scrubDeep({
    record,
    rubric,
    payoff: safePayoff,
    coherence,
    figures: safeFigures,
    blockedReasons: verdict.blockedReasons,
    warnings: [...warnings, ...verdict.warnings],
    agencyPassed: agencyBlocks.length === 0,
  });
}

/**
 * Approval-time gate read for a run record. Recomputes from the
 * run's scenes/hook/buyerDetail — the persisted scriptAudit summary
 * is never trusted for the verdict (tamper-proof recompute, same
 * discipline as stock licence flags). Returns null when there is
 * nothing to audit (no scenes), so scene-less records/fixtures are
 * not blocked by a gate that never ran on them.
 */
export function scriptGateForRun(
  run: {
    hook?: string;
    scenes?: readonly ScriptGateScene[];
    buyerDetail?: string | null;
    rapidList?: { config?: { pointCount?: number } } | null;
    brain?: { plan?: { structure?: ScriptStructure } } | null;
    scriptAudit?: { inputs?: { niche?: string | null; topic?: string | null } } | null;
  },
  mode: ProofCutMode = 'agency',
): ScriptGateVerdict | null {
  if (!run || typeof run !== 'object') return null;
  // Batch 101: getter-safe run read — a throwing scenes/hook
  // getter is a blocked corrupt verdict, never a throw echoing
  // and never a null skip that borrows a pass.
  let corrupt = false;
  const rf = (obj: unknown, key: string): unknown => {
    const r = readField(obj, key);
    if (r.corrupt) corrupt = true;
    return r.value;
  };
  const scenes = rf(run, 'scenes');
  let sceneCount = 0;
  if (Array.isArray(scenes)) {
    try { sceneCount = scenes.length; } catch { corrupt = true; }
  }
  if (!corrupt && (!Array.isArray(scenes) || sceneCount === 0)) return null;
  const rapidList = rf(run, 'rapidList');
  const brain = rf(run, 'brain');
  const scriptAudit = rf(run, 'scriptAudit');
  const inputs = rf(scriptAudit, 'inputs');
  return auditScriptGateInner(
    {
      hook: (rf(run, 'hook') as string) ?? '',
      scenes: (Array.isArray(scenes) ? scenes : []) as ScriptGateScene[],
      buyerDetail: (rf(run, 'buyerDetail') as string | null) ?? null,
      // Rubric display inputs only; gate verdict ignores them.
      niche: (rf(inputs, 'niche') as string | null) ?? null,
      topic: (rf(inputs, 'topic') as string | null) ?? null,
      structure: rapidList
        ? 'rapid_list'
        : rf(rf(brain, 'plan'), 'structure') as ScriptStructure | undefined,
      pointCount: rf(rf(rapidList, 'config'), 'pointCount') as number | undefined,
    },
    mode,
    undefined,
    corrupt
      ? ['Script gate run record corrupt (throwing getter) — script quality unmeasured, never a pass; the corrupt value is withheld.']
      : [],
  );
}

/** One-line block reason naming the script gate, or null when it passes. */
export function scriptGateBlockReason(
  run: Parameters<typeof scriptGateForRun>[0],
): string | null {
  const gate = scriptGateForRun(run, 'agency');
  if (!gate || gate.blockedReasons.length === 0) return null;
  return (
    `Script audit gate failed: ${gate.blockedReasons.join(' ')} ` +
    `Dry rubric ${gate.record.rubric.total}/10 (writing read, not the judge). ` +
    `Rework the script so every line is shown/proved/honest-text and the final beat pays the hook promise.`
  );
}

// ---------------------------------------------------------------------------
// Bounded repair applied to pipeline scenes (before sourcing/TTS/render)
// ---------------------------------------------------------------------------

export interface ScriptRepairApplication<T extends ScriptGateScene> {
  scenes: T[];
  hook: string;
  /** Disclosed applied changes (generationRepairs-ready). */
  disclosures: string[];
  /** Repairs the bridge refused to apply, with reasons. */
  rejected: string[];
  repair: NonNullable<ScriptAuditRecord['repair']>;
  rubricBefore: number;
  rubricAfter: number;
}

/**
 * Apply repairScriptDry to pipeline scenes with pipeline invariants
 * guarded: scene order/count never changes (cta_reorder refused),
 * hook stake binding refused when the caller already ran the hook
 * tournament/first-second stake machinery (hookLocked), spoken lines
 * never grow past the caller's word budget, captions never past the
 * caption cap, and a caller guard (e.g. rapid-list stance) can veto
 * any change. Every refusal is disclosed, never silent.
 */
export function repairScenesScriptDry<T extends ScriptGateScene>(
  input: Omit<ScriptGateInput, 'scenes'> & { scenes: readonly T[] },
  opts: {
    maxRounds?: number;
    /** Spoken word ceiling per scene (rapid budget / pacing plan). */
    maxSpokenWords?: number;
    maxCaptionWords?: number;
    /** Tournament/first-second already owns the hook; refuse re-binding. */
    hookLocked?: boolean;
    guard?: (change: ScriptRepairChange, scene: T) => string | null;
  } = {},
): ScriptRepairApplication<T> {
  // Batch 101: getter-safe snapshot for screening; original
  // scenes are copied getter-safely (extra pipeline fields
  // preserved, a throwing getter scene becomes an empty
  // placeholder and refuses repair whole below).
  const snap = snapshotGateInput(
    input && typeof input === 'object' ? input : {},
  );
  if (!input || typeof input !== 'object' || !snap.scenesWasArray) {
    const disclosure = 'Script repair unmeasured — corrupt input, no repair invented or applied. Human approval required, auto-publish OFF.';
    return {
      scenes: [], hook: '', disclosures: [disclosure], rejected: [disclosure],
      repair: { rubricBefore: 0, rubricAfter: 0, roundsRun: 0, changes: [], rejected: [disclosure], disclosure },
      rubricBefore: 0, rubricAfter: 0,
    };
  }
  const rawScenes = readField(input, 'scenes').value as readonly T[];
  let copyCorrupt = snap.corrupt;
  const safeSceneCopies = (): T[] => {
    const out: T[] = [];
    const scan = Math.min(snap.sceneCount, MAX_GATE_SCENES);
    for (let i = 0; i < scan; i++) {
      try {
        const s = rawScenes[i];
        out.push(s && typeof s === 'object' ? { ...s } : s);
      } catch {
        copyCorrupt = true;
        out.push({ voiceoverLine: '', onScreenCaption: '' } as T);
      }
    }
    return out;
  };
  const sceneCopies = safeSceneCopies();
  const optsSnap = {
    maxRounds: readField(opts, 'maxRounds'),
    maxSpokenWords: readField(opts, 'maxSpokenWords'),
    maxCaptionWords: readField(opts, 'maxCaptionWords'),
    hookLocked: readField(opts, 'hookLocked'),
    guard: readField(opts, 'guard'),
  };
  const optsGetterCorrupt = Object.values(optsSnap).some((r) => r.corrupt);
  opts = {
    maxRounds: optsSnap.maxRounds.value as number | undefined,
    maxSpokenWords: optsSnap.maxSpokenWords.value as number | undefined,
    maxCaptionWords: optsSnap.maxCaptionWords.value as number | undefined,
    hookLocked: optsSnap.hookLocked.value as boolean | undefined,
    guard: optsSnap.guard.value as typeof opts.guard,
  };
  const screened = snap.input;
  // Batch 61: unsafe input or corrupt options refuse repair whole.
  // Repairing would spell a phone number into voice/caption and
  // echo it in disclosures; scenes/hook return unchanged (caller
  // text), no change is applied, and the refusal is generic.
  const optsCorrupt = optsGetterCorrupt || copyCorrupt
    || (opts.maxRounds !== undefined
      && (!Number.isInteger(opts.maxRounds)
        || opts.maxRounds < 0 || opts.maxRounds > 3))
    || (opts.maxSpokenWords !== undefined
      && (!Number.isInteger(opts.maxSpokenWords)
        || opts.maxSpokenWords < 1 || opts.maxSpokenWords > 200))
    || (opts.maxCaptionWords !== undefined
      && (!Number.isInteger(opts.maxCaptionWords)
        || opts.maxCaptionWords < 1 || opts.maxCaptionWords > 100))
    || (opts.hookLocked !== undefined
      && typeof opts.hookLocked !== 'boolean')
    || (opts.guard !== undefined && typeof opts.guard !== 'function');
  const repairUnsafe = unsafeText(screened.hook)
    || unsafeText(screened.buyerDetail) || unsafeText(screened.niche)
    || unsafeText(screened.topic)
    || snap.sceneCount > MAX_GATE_SCENES
    || screened.scenes.some((sc) => !sc || typeof sc !== 'object'
      || unsafeText(sc.voiceoverLine) || unsafeText(sc.onScreenCaption)
      || unsafeText(sc.visualDescription)
      || unsafeText(sc.proofCard?.sourceText));
  if (optsCorrupt || repairUnsafe) {
    const disclosure = optsCorrupt
      ? 'Script repair refused — repair options corrupt/unbounded, no repair applied. Human approval required, auto-publish OFF.'
      : 'Script repair refused — script text carries a sensitive identifier or an unsafe claim/instruction pattern, withheld and never spelled into voice/caption or echoed. Redact it first. Human approval required, auto-publish OFF.';
    const gate = auditScriptGate(screened);
    return {
      scenes: sceneCopies,
      hook: typeof screened.hook === 'string' ? screened.hook : '',
      disclosures: [disclosure],
      rejected: [disclosure],
      repair: {
        rubricBefore: gate.record.rubric.total,
        rubricAfter: gate.record.rubric.total,
        roundsRun: 0, changes: [], rejected: [disclosure], disclosure,
      },
      rubricBefore: gate.record.rubric.total,
      rubricAfter: gate.record.rubric.total,
    };
  }
  const { draft } = draftFromScenes(screened);
  const result = repairScriptDry(draft, { maxRounds: opts.maxRounds });
  const scenes = sceneCopies;
  let hook = screened.hook;
  const disclosures: string[] = [];
  const rejected: string[] = [];
  const applied: NonNullable<ScriptAuditRecord['repair']>['changes'] = [];

  // Apply beat-by-beat from the repaired draft, but only where the
  // change log says a repair touched that beat and guards pass —
  // untouched beats keep their exact pipeline text.
  const touched = new Map<number, ScriptRepairChange[]>();
  for (const change of result.changes) {
    if (change.beatIndex === null) {
      rejected.push(
        `Script repair ${change.kind} not applied: it would reorder scenes after pacing/sourcing plans were set (${change.before} -> ${change.after}). Disclosed for human rework.`,
      );
      continue;
    }
    const list = touched.get(change.beatIndex) ?? [];
    list.push(change);
    touched.set(change.beatIndex, list);
  }

  for (const [beatIndex, changes] of [...touched.entries()].sort((a, b) => a[0] - b[0])) {
    const scene = scenes[beatIndex];
    const beat = result.draft.beats[beatIndex];
    if (!scene || !beat) continue;
    for (const change of changes) {
      if (unsafeText(change.before) || unsafeText(change.after)
        || unsafeText(change.reason) || unsafeText(beat.spokenLine)
        || unsafeText(beat.captionText) || unsafeText(beat.titleText)) {
        rejected.push(
          `Script repair ${change.kind} on scene ${beatIndex + 1} refused: repaired text carries sensitive/guarantee/clearance content — withheld, original kept.`,
        );
        continue;
      }
      const veto = opts.guard?.(change, scene) ?? null;
      if (veto) {
        rejected.push(
          `Script repair ${change.kind} on scene ${beatIndex + 1} refused: ${veto} Original kept: "${clip(change.before, 160)}".`,
        );
        continue;
      }
      if (change.kind === 'hook_stake_binding' && opts.hookLocked) {
        rejected.push(
          `Script repair hook stake binding on scene 1 refused: hook tournament / first-second stake repair already owns the hook this run; candidate "${clip(change.after, 160)}" disclosed, not applied.`,
        );
        continue;
      }
      // Spoken-line changes.
      if (
        (change.kind === 'spoken_line' ||
          change.kind === 'greeting_strip' ||
          change.kind === 'join_connector' ||
          change.kind === 'hook_stake_binding') &&
        beat.spokenLine !== scene.voiceoverLine
      ) {
        if (!beat.spokenLine.trim()) {
          rejected.push(
            `Script repair ${change.kind} on scene ${beatIndex + 1} refused: repaired line is empty. Original kept.`,
          );
          continue;
        }
        if (opts.maxSpokenWords && words(beat.spokenLine) > opts.maxSpokenWords) {
          rejected.push(
            `Script repair ${change.kind} on scene ${beatIndex + 1} refused: repaired line is ${words(beat.spokenLine)} words, over the ${opts.maxSpokenWords}-word spoken budget. Original kept: "${clip(scene.voiceoverLine, 160)}".`,
          );
          continue;
        }
        disclosures.push(
          `Script repair (${change.kind}, round ${change.round}) scene ${beatIndex + 1} spoken: "${clip(scene.voiceoverLine, 160)}" -> "${clip(beat.spokenLine, 160)}" — ${change.reason}`,
        );
        scene.voiceoverLine = beat.spokenLine;
        applied.push({
          kind: change.kind,
          beatIndex,
          before: clip(change.before, 300),
          after: clip(change.after, 300),
          reason: clip(change.reason, 300),
        });
      }
      // Caption changes (payoff proof caption / hook binding caption).
      if (
        (change.kind === 'payoff_proof_caption' ||
          change.kind === 'hook_stake_binding') &&
        beat.captionText &&
        beat.captionText !== scene.onScreenCaption
      ) {
        if (opts.maxCaptionWords && words(beat.captionText) > opts.maxCaptionWords) {
          rejected.push(
            `Script repair ${change.kind} caption on scene ${beatIndex + 1} refused: repaired caption is ${words(beat.captionText)} words, over the ${opts.maxCaptionWords}-word caption cap. Original kept.`,
          );
        } else {
          disclosures.push(
            `Script repair (${change.kind}, round ${change.round}) scene ${beatIndex + 1} caption: "${clip(scene.onScreenCaption, 160)}" -> "${clip(beat.captionText, 160)}" — ${change.reason}`,
          );
          scene.onScreenCaption = beat.captionText;
          if (change.kind === 'payoff_proof_caption') {
            applied.push({
              kind: change.kind,
              beatIndex,
              before: clip(change.before, 300),
              after: clip(change.after, 300),
              reason: clip(change.reason, 300),
            });
          }
        }
      }
      if (change.kind === 'hook_stake_binding' && beat.titleText && beat.titleText !== hook) {
        disclosures.push(
          `Script repair (hook_stake_binding, round ${change.round}) hook: "${clip(hook, 160)}" -> "${clip(beat.titleText, 160)}" — ${change.reason}`,
        );
        hook = beat.titleText;
      }
    }
  }

  // Rubric after = re-score of what was actually applied, never the
  // repair loop's internal score when guards refused part of it.
  const afterGate = auditScriptGate({ ...screened, hook, scenes });
  const repair: NonNullable<ScriptAuditRecord['repair']> = {
    rubricBefore: result.before.total,
    rubricAfter: afterGate.record.rubric.total,
    roundsRun: result.roundsRun,
    changes: applied.slice(0, 12),
    rejected: rejected.slice(0, 8).map((r) => clip(r, 400)),
    disclosure:
      `Dry script repair before sourcing/voice/render: ${applied.length} change(s) applied, ` +
      `${rejected.length} refused by pipeline guards (disclosed), rubric ${result.before.total} -> ` +
      `${afterGate.record.rubric.total} on the applied script (dry craft rubric only — not a judge or panel movement claim). ` +
      `${result.remainingIssues.length} issue(s) remained after the bounded loop for buyer input or human/provider rewrite. ` +
      `Human approval required, auto-publish OFF.`,
  };
  disclosures.push(repair.disclosure);
  disclosures.push(...rejected);

  // Batch 61: disclosures/rejected/repair strings are scrubbed so a
  // guard veto or change reason can never echo unsafe text.
  return {
    scenes,
    hook,
    disclosures: scrubDeep(disclosures),
    rejected: scrubDeep(rejected),
    repair: scrubDeep(repair),
    rubricBefore: result.before.total,
    rubricAfter: afterGate.record.rubric.total,
  };
}

// ---------------------------------------------------------------------------
// Sanitise a persisted record (tamper-proof recompute on load)
// ---------------------------------------------------------------------------

/**
 * Sanitise a scriptAudit record read back from storage. When the
 * run's scenes are supplied, every gate/rubric/payoff/coherence
 * field is recomputed from them (a tampered "passed" cannot survive
 * reload — same discipline as sanitizeStockLicencePicks recomputing
 * flags from the licence label); only the historical repair log is
 * shape-sanitised and carried. Without scenes the record cannot be
 * verified and is dropped (absence = unrecorded, never passed).
 */
export function sanitizeScriptAuditRecord(
  input: unknown,
  recomputeFrom?: Parameters<typeof scriptGateForRun>[0] | null,
): ScriptAuditRecord | undefined {
  if (!input || typeof input !== 'object') return undefined;
  // Batch 101: getter-safe record read.
  const version = readField(input, 'version');
  if (version.corrupt) return undefined;
  if (version.value !== SCRIPT_AUDIT_VERSION && version.value !== 'script-audit-v1-2026-12-14-batch23a') return undefined;
  const gate = recomputeFrom ? scriptGateForRun(recomputeFrom, 'agency') : null;
  if (!gate) return undefined;

  // Batch 61: forged repair log dropped + blocked, never preserved.
  const rawRepairField = readField(input, 'repair');
  const rawRepair = rawRepairField.corrupt ? '(corrupt)' : rawRepairField.value;
  const repair = rawRepair === undefined
    ? undefined : sanitizeRepairRecord(rawRepair);
  const record = { ...gate.record, ...(repair ? { repair } : {}) };
  if (rawRepair !== undefined && !repair) {
    record.gate = {
      ...record.gate,
      blockedReasons: [
        ...record.gate.blockedReasons,
        'Repair record corrupt/unsafe/forged — withheld, never preserved verbatim in the approval record.',
      ].slice(0, 12),
    };
  }
  return scrubDeep(record);
}

function clampScore(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(10, Math.round(n * 100) / 100));
}

/**
 * Recompute a run's scriptAudit record after a content edit
 * (targeted edit / deterministic edit / timeline edit), preserving
 * the historical repair log. Returns undefined when there is
 * nothing to audit. Approval recomputes regardless — this keeps
 * the displayed summary honest after edits.
 */
export function refreshScriptAudit(
  run: Parameters<typeof scriptGateForRun>[0] & {
    scriptAudit?: ScriptAuditRecord;
  },
): ScriptAuditRecord | undefined {
  const gate = scriptGateForRun(run, 'agency');
  if (!gate) return undefined;
  // Batch 61: forged repair log dropped + blocked on refresh too.
  // Batch 101: getter-safe.
  const auditField = readField(run, 'scriptAudit');
  const repairField = readField(auditField.value, 'repair');
  const rawRepair = auditField.corrupt || repairField.corrupt
    ? '(corrupt)' : repairField.value;
  const repair = rawRepair === undefined
    ? undefined : sanitizeRepairRecord(rawRepair);
  const record = { ...gate.record, ...(repair ? { repair } : {}) };
  if (rawRepair !== undefined && !repair) {
    record.gate = {
      ...record.gate,
      blockedReasons: [
        ...record.gate.blockedReasons,
        'Repair record corrupt/unsafe/forged — withheld, never preserved verbatim in the approval record.',
      ].slice(0, 12),
    };
  }
  return scrubDeep(record);
}

/** ReelScene-typed convenience for pipeline call sites. */
export function auditRunScenes(input: {
  hook: string;
  scenes: readonly ReelScene[];
  buyerDetail?: string | null;
  niche?: string | null;
  topic?: string | null;
  structure?: ScriptStructure;
  pointCount?: number;
  repair?: ScriptAuditRecord['repair'];
}): ScriptGateVerdict {
  const repairField = readField(input, 'repair');
  return auditScriptGate(
    input, 'agency',
    (repairField.corrupt ? '(corrupt)' : repairField.value) as
      ScriptAuditRecord['repair'],
  );
}
