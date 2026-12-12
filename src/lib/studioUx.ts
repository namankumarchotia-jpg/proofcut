import type { ProviderProbeResult, ReelRun } from '../types/studio';
import { canApproveReel, MIN_PASSING_OVERALL_SCORE } from './critiqueRules';
import { planLearnedPacing } from './generationQuality';
import { sanitizedClaimedCreatorMaterialIds } from './runAssetReferences';

/**
 * Plain-language UI state for Studio / approval / providers.
 * One place decides what the creator is told, so the pacing field, the
 * learned-style picker, the generate button and the approval gate can
 * never quietly disagree with each other (or with what generation sends).
 */

// ── Effective pacing ─────────────────────────────────────────────────────────
// Generation has always preferred a picked learned style's measured shot
// length over the theme pacing, clamped to 1.5–8.5s. The pacing field used
// to keep showing the theme value, so the screen said 3.5s while 2.8s was
// about to apply. resolveEffectivePacing is now the single source both the
// field and the make-reel request read from.

export const PACING_MIN_SEC = 1.5;
export const PACING_MAX_SEC = 8.5;

export interface EffectivePacing {
  /** Seconds per scene that generation will actually use. */
  seconds: number;
  source: 'learned_style' | 'theme';
  /** Short label for next to the field, e.g. "from learned style". */
  sourceLabel: string;
  /** One plain sentence explaining what will apply and why. */
  detail: string;
  /** Theme pacing kept in reserve while a style overrides it. */
  themeSeconds: number | null;
  /** True when the style's measured pace had to be clamped to range. */
  clamped: boolean;
}

export function resolveEffectivePacing(input: {
  themePacingSec: number | null | undefined;
  learnedStyle: { sourceLabel: string; patterns: { avgShotLengthSec: number } } | null | undefined;
}): EffectivePacing {
  const themeSeconds =
    typeof input.themePacingSec === 'number' && input.themePacingSec > 0
      ? input.themePacingSec
      : null;
  const style = input.learnedStyle ?? null;
  if (style && style.patterns.avgShotLengthSec > 0) {
    const raw = style.patterns.avgShotLengthSec;
    const seconds = Math.min(PACING_MAX_SEC, Math.max(PACING_MIN_SEC, raw));
    const clamped = seconds !== raw;
    return {
      seconds,
      source: 'learned_style',
      sourceLabel: 'from learned style',
      detail:
        `Pacing that will apply: ~${seconds}s per scene, from the learned style ` +
        `"${style.sourceLabel}"${clamped ? ` (measured ~${raw}s, kept inside the ${PACING_MIN_SEC}–${PACING_MAX_SEC}s range)` : ''}.` +
        (themeSeconds !== null
          ? ` The theme pacing (${themeSeconds}s) is on hold while this style is picked — choose "No learned style" to use it again.`
          : ''),
      themeSeconds,
      clamped,
    };
  }
  const seconds = themeSeconds ?? 3.5;
  return {
    seconds,
    source: 'theme',
    sourceLabel: 'from theme',
    detail: `Pacing that will apply: ~${seconds}s per scene, from the theme. Pick a learned style below and its measured pace will take over here.`,
    themeSeconds,
    clamped: false,
  };
}

// ── Generate button ──────────────────────────────────────────────────────────

export interface GenerateButtonState {
  disabled: boolean;
  label: string;
  /** Why it is disabled, or what happens next — always shown, never silent. */
  hint: string;
}

export function generateButtonState(input: {
  generating: boolean;
  pipelineUnlocked: boolean;
  systemPaused: boolean;
  hasTopic: boolean;
  elapsedSec?: number;
}): GenerateButtonState {
  if (input.generating) {
    const elapsed =
      typeof input.elapsedSec === 'number' && input.elapsedSec > 0
        ? ` (${input.elapsedSec}s so far)`
        : '';
    return {
      disabled: true,
      label: `Making your reel…${elapsed}`,
      hint: 'ProofCut is writing, voicing and checking the reel. This can take a minute or two — keep this tab open. Nothing is posted automatically; the finished reel waits for your approval.',
    };
  }
  if (input.systemPaused) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Generation is paused. Resume the system (top bar) to make a reel.',
    };
  }
  if (!input.pipelineUnlocked) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Pick a theme above and click "Confirm Theme & Enable Pipeline" first — ProofCut has no silent default theme.',
    };
  }
  if (!input.hasTopic) {
    return {
      disabled: true,
      label: 'Make my reel draft',
      hint: 'Add a reel topic above first — the hook is written fresh for that topic.',
    };
  }
  return {
    disabled: false,
    label: 'Make my reel draft',
    hint: 'Uses the theme, pacing and style shown here. The result lands in the approval queue — auto-publish is off, so nothing posts without you.',
  };
}

// ── Approval queue state ─────────────────────────────────────────────────────

export interface ApprovalState {
  state: 'blocked' | 'ready' | 'approved' | 'posted' | 'rejected' | 'no_reel' | 'waiting';
  headline: string;
  /** Concrete reasons, in plain language. Empty when ready/approved. */
  reasons: string[];
  /** What to do next, in order. */
  fixes: string[];
  canApprove: boolean;
}

type ApprovalRun = Pick<
  ReelRun,
  'decision' | 'critique' | 'approvalStatus' | 'hookScore' | 'selectedThumbnailId' | 'coherenceLint'
>;

export function describeApprovalState(run: ApprovalRun): ApprovalState {
  const gate = canApproveReel(run);
  const reasons: string[] = [];
  const fixes: string[] = [];

  if (run.approvalStatus === 'posted_manually') {
    return {
      state: 'posted',
      headline: 'Posted by you',
      reasons: [],
      fixes: ['Paste the live link below if you have not yet, so results can be tracked.'],
      canApprove: false,
    };
  }
  if (run.approvalStatus === 'approved_ready_to_post') {
    return {
      state: 'approved',
      headline: 'Approved — ready for you to post',
      reasons: [],
      fixes: [
        'Download the clip pack and post it yourself. Auto-publish is off; ProofCut never posts for you.',
      ],
      canApprove: false,
    };
  }
  if (run.approvalStatus === 'rejected_by_creator') {
    return {
      state: 'rejected',
      headline: 'Rejected by you',
      reasons: [],
      fixes: ['Generate a new reel, or rework this one from the critique notes.'],
      canApprove: false,
    };
  }
  if (run.decision === 'nothing_worth_making' || run.approvalStatus === 'passed_no_reel') {
    return {
      state: 'no_reel',
      headline: 'No reel was made on this run',
      reasons: ['The council decided nothing was worth making, so there is nothing to approve.'],
      fixes: ['Change the topic or theme and generate again.'],
      canApprove: false,
    };
  }
  if (run.approvalStatus === 'stopped_cost_limit') {
    return {
      state: 'blocked',
      headline: 'Stopped at the cost limit',
      reasons: ['This run hit its cost cap before finishing, so it cannot be approved.'],
      fixes: ['Raise the cap in Setup & Health, or generate again with a cheaper setup.'],
      canApprove: false,
    };
  }

  if (run.critique?.verdict === 'FAIL') {
    reasons.push(
      `Stranger Critique scored it ${run.critique.overallScore}/10 — below the ${MIN_PASSING_OVERALL_SCORE}/10 bar for approval.`
    );
    reasons.push(...run.critique.failedReasons);
    if (run.critique.suggestedFix?.trim()) {
      fixes.push(`Reviewer's suggested fix: ${run.critique.suggestedFix.trim()}`);
    }
    fixes.push('Use "Rework using critique feedback" to make a new version that answers these notes, or reject this run.');
  } else if (!run.critique) {
    reasons.push('The independent Stranger Critique has not finished yet.');
    fixes.push('Wait for the critique, then decide. A reel is never shown as ready before it is checked.');
  }

  if (run.coherenceLint && !run.coherenceLint.allPassed) {
    for (const f of run.coherenceLint.failedRules) {
      reasons.push(`Scene ${f.sceneNumber} coherence check: ${f.reason}`);
    }
    fixes.push('Rework the reel so each caption matches its picture and no voice line is cut mid-sentence.');
  }

  if (run.critique?.verdict === 'PASS' && (!run.coherenceLint || run.coherenceLint.allPassed)) {
    if (!run.hookScore) {
      reasons.push('The first-3-seconds hook score has not been calculated yet.');
      fixes.push('Open the hook score panel so the score is on record before approving.');
    }
    if (!run.selectedThumbnailId) {
      reasons.push('No cover/thumbnail option is picked yet.');
      fixes.push('Pick one of the three cover options on the player, then approve.');
    }
  }

  if (gate.allowed) {
    return {
      state: 'ready',
      headline: 'Ready for your decision',
      reasons: [],
      fixes: [
        'Approve to unlock the handover pack, or reject it. Auto-publish is off either way — you post it yourself.',
      ],
      canApprove: true,
    };
  }
  return {
    state: run.critique ? 'blocked' : 'waiting',
    headline:
      run.critique?.verdict === 'FAIL'
        ? 'Blocked — did not pass the quality check'
        : 'Not ready to approve yet',
    reasons: reasons.length > 0 ? reasons : [gate.reason ?? 'Approval is blocked.'],
    fixes,
    canApprove: false,
  };
}

// ── Provider health ──────────────────────────────────────────────────────────

export type ProviderCost = 'free' | 'paid' | 'not_stated';
export type ProviderGroupId = 'working' | 'needs_attention' | 'needs_key' | 'optional';

export interface ProviderSummary {
  total: number;
  working: number;
  workingFree: number;
  workingPaid: number;
  needsKey: number;
  needsAttention: number;
  optional: number;
  /** Working text-model seats — what generation actually depends on. */
  workingTextModels: number;
  headline: string;
  detail: string;
}

/**
 * Cost is read only from what the provider row itself says (name/note).
 * If the row does not say free or paid, we say so instead of guessing.
 */
export function providerCost(p: Pick<ProviderProbeResult, 'name' | 'commercialNote'>): ProviderCost {
  const text = `${p.name} ${p.commercialNote}`.toLowerCase();
  if (/paid provider|paid commercial|paid opt-in|\(paid|paid model|bills to your/.test(text)) {
    return 'paid';
  }
  if (/\bfree\b|zero-cost|public api|open-source/.test(text)) return 'free';
  return 'not_stated';
}

export function providerCostLabel(cost: ProviderCost): string {
  return cost === 'free' ? 'Free' : cost === 'paid' ? 'Paid' : 'Cost not stated here';
}

/** Plain-language status. "Not connected yet" hid two different things:
 *  no key at all, vs a key that simply has not been live-tested yet. */
export function providerPlainStatus(p: ProviderProbeResult): string {
  if (p.lastVerifiedAt && p.verificationStale) {
    return `Last verified ${p.lastVerifiedAt.slice(0, 10)} — stale, retest`;
  }
  if (p.status === 'Working' && p.lastVerifiedAt) {
    return `Working — last verified ${p.lastVerifiedAt.slice(0, 10)}`;
  }
  switch (p.status) {
    case 'Working':
      return 'Working';
    case 'Needs key':
      return 'Needs a key';
    case 'Not connected yet':
      return p.configured ? 'Key set — not tested yet' : 'Not connected (optional)';
    case 'Failed':
      return 'Test failed';
    case 'Unavailable':
      return 'Not available in this environment';
    case 'Fallback':
      return 'Manual fallback';
    case 'File import only':
      return 'File import only';
    case 'Not set — intentionally skipped':
      return 'Skipped on purpose';
    default:
      return p.status;
  }
}

export function providerGroup(p: ProviderProbeResult): ProviderGroupId {
  if (p.status === 'Working') return 'working';
  if (p.status === 'Failed' || (p.status === 'Unavailable' && p.configured)) {
    return 'needs_attention';
  }
  if (p.status === 'Needs key' || (p.status === 'Not connected yet' && p.configured)) {
    return 'needs_key';
  }
  return 'optional';
}

export const PROVIDER_GROUP_LABELS: Record<ProviderGroupId, string> = {
  working: 'Working now',
  needs_attention: 'Needs attention',
  needs_key: 'Needs a key or a test',
  optional: 'Optional — not needed to generate',
};

export function groupProviders(providers: ProviderProbeResult[]): Record<ProviderGroupId, ProviderProbeResult[]> {
  const groups: Record<ProviderGroupId, ProviderProbeResult[]> = {
    working: [],
    needs_attention: [],
    needs_key: [],
    optional: [],
  };
  for (const p of providers) groups[providerGroup(p)].push(p);
  return groups;
}

export function summarizeProviders(providers: ProviderProbeResult[]): ProviderSummary {
  const groups = groupProviders(providers);
  const working = groups.working;
  const workingTextModels = working.filter((p) => p.category === 'llm').length;
  const summary: ProviderSummary = {
    total: providers.length,
    working: working.length,
    workingFree: working.filter((p) => providerCost(p) === 'free').length,
    workingPaid: working.filter((p) => providerCost(p) === 'paid').length,
    needsKey: groups.needs_key.length,
    needsAttention: groups.needs_attention.length,
    optional: groups.optional.length,
    workingTextModels,
    headline: '',
    detail: '',
  };
  if (providers.length === 0) {
    summary.headline = 'Provider status has not loaded yet.';
    summary.detail = 'If this stays empty, check that the ProofCut server is running, then reload.';
    return summary;
  }
  summary.headline =
    working.length > 0
      ? `${working.length} of ${providers.length} providers working (${summary.workingFree} free, ${summary.workingPaid} paid).`
      : `None of the ${providers.length} providers is confirmed working yet.`;
  summary.detail =
    workingTextModels > 0
      ? `Generation has ${workingTextModels} working text model${workingTextModels === 1 ? '' : 's'} to use. Everything under "Optional" is a fallback or extra — a long not-connected list does not block making reels.`
      : 'No text model is confirmed working yet, so generation may fail. Add or test a free text-model key first (Groq, Cloudflare or OpenRouter), then re-check here.';
  return summary;
}

// ── Pacing preview (#1) ──────────────────────────────────────────────────────

export interface PacingPreview {
  sceneCount: number;
  pacingSec: number;
  totalSec: number;
  label: string;
}

/** Parse a target-length label ("15–30s", "<15s", "1–3 min") to seconds. */
export function parseTargetLengthSec(label: string | null | undefined): number | null {
  if (!label) return null;
  const text = label.toLowerCase().replace(/,/g, '');
  const range = text.match(/(\d+(?:\.\d+)?)\s*[–—-]\s*(\d+(?:\.\d+)?)\s*(min|s|sec)/);
  if (range) {
    const mult = range[3] === 'min' ? 60 : 1;
    return ((Number(range[1]) + Number(range[2])) / 2) * mult;
  }
  const single = text.match(/(\d+(?:\.\d+)?)\s*(min|s|sec)/);
  if (single) return Number(single[1]) * (single[2] === 'min' ? 60 : 1);
  return null;
}

export function pacingPreview(
  pacingSec: number,
  targetLengthLabel: string | null | undefined
): PacingPreview | null {
  // ONE plan function: the preview must show the generation plan
  // (planLearnedPacing, PR-A), not a second estimate from the target-length
  // label. Label midpoint gave 8 × 2.8s ≈ 22.4s while generation planned
  // 9 × 2.8s = 25.2s — the screen must not promise a different reel.
  const plan = planLearnedPacing(pacingSec);
  if (!plan) return null;
  return {
    sceneCount: plan.targetSceneCount,
    pacingSec: plan.perSceneSec,
    totalSec: plan.targetTotalSec,
    label: `~${plan.targetSceneCount} scenes × ${plan.perSceneSec}s ≈ ${plan.targetTotalSec}s${targetLengthLabel ? ` (target ${targetLengthLabel})` : ''} — the generation pacing plan; repairs may adjust individual scenes.`,
  };
}

// ── Generation stages (#5) ───────────────────────────────────────────────────

export const GENERATION_STAGES = [
  { id: 'signals', label: 'Signals & trends' },
  { id: 'script', label: 'Script & scenes' },
  { id: 'voice', label: 'Voice' },
  { id: 'checks', label: 'Picture & sound check' },
  { id: 'critique', label: 'Stranger Critique' },
] as const;

/** Map a server stage label to a GENERATION_STAGES index (-1 = unknown). */
export function generationStageIndex(serverStage: string | null | undefined): number {
  if (!serverStage) return -1;
  const s = serverStage.toLowerCase();
  if (s.includes('critique') || s.includes('coherence') || s.includes('technical')) return 4;
  if (s.includes('eyes') || s.includes('inspection')) return 3;
  if (s.includes('voice') || s.includes('tts') || s.includes('re-time')) return 2;
  if (
    s.includes('orchestrator') || s.includes('script') || s.includes('council') ||
    s.includes('scene') || s.includes('recipe') || s.includes('music')
  ) return 1;
  if (s.includes('market') || s.includes('signal') || s.includes('trend') || s.includes('pipeline')) return 0;
  return -1;
}

// ── Style library cards (#9) ─────────────────────────────────────────────────

export interface StyleCard {
  id: string;
  creator: string;
  niche: string | null;
  pacingSec: number;
  cutsPerMinute: number;
  pacingLabel: string;
  captionStyle: string;
  /** Every bundled/learned style is measured from one reference video. */
  sampleLabel: string;
  sourceUrl: string | null;
  isDistilled: boolean;
}

export function styleCard(
  style: {
    id: string;
    sourceLabel: string;
    sourceUrl?: string;
    patterns: { avgShotLengthSec: number; cutsPerMinute: number; pacing: string; captionStyle: string };
  },
  isDistilled: boolean
): StyleCard {
  const [creator, ...rest] = style.sourceLabel.split(/\s+[—–-]\s+/);
  return {
    id: style.id,
    creator: creator.trim(),
    niche: rest.length > 0 ? rest.join(' — ').trim() : null,
    pacingSec: style.patterns.avgShotLengthSec,
    cutsPerMinute: style.patterns.cutsPerMinute,
    pacingLabel: style.patterns.pacing,
    captionStyle: style.patterns.captionStyle,
    sampleLabel: 'n=1 — one reference video',
    sourceUrl: style.sourceUrl ?? null,
    isDistilled,
  };
}

export function filterStyleCards(
  cards: StyleCard[],
  query: string,
  pacingBand: 'all' | 'fast' | 'medium' | 'slow'
): StyleCard[] {
  const q = query.trim().toLowerCase();
  return cards.filter((c) => {
    if (pacingBand !== 'all' && c.pacingLabel.toLowerCase() !== pacingBand) return false;
    if (!q) return true;
    return `${c.creator} ${c.niche ?? ''} ${c.captionStyle}`.toLowerCase().includes(q);
  });
}

// ── Approval centre assets / licence sheet (#3, #10) ─────────────────────────

export interface ApprovalAsset {
  title: string;
  role: string;
  licence: string;
  credit: string | null;
  sourceUrl: string | null;
  /** True when licence is unknown/missing — flag before commercial use. */
  licenceUnknown: boolean;
}

export function buildApprovalAssets(
  run: Pick<
    ReelRun,
    'scenes' | 'usedCreatorMaterialIds' | 'musicTrack' | 'audioTrackNote' | 'rapidList' | 'licensedMusicAssetId'
  >,
  materials: Array<{
    id: string; title: string; licence: string; creatorCredit: string;
    sourcePageUrl?: string; mediaUrl?: string; origin: string;
  }>
): ApprovalAsset[] {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const assets: ApprovalAsset[] = [];
  const push = (a: ApprovalAsset, key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    assets.push(a);
  };
  for (const scene of run.scenes) {
    const mat = scene.visualAssetId ? byId.get(scene.visualAssetId) : undefined;
    if (mat) {
      push(
        {
          title: mat.title,
          role: `Scene ${scene.sceneNumber} visual`,
          licence: mat.licence || 'licence unknown',
          credit: mat.creatorCredit || null,
          sourceUrl: mat.sourcePageUrl ?? mat.mediaUrl ?? null,
          licenceUnknown: !mat.licence || /unknown/i.test(mat.licence),
        },
        mat.id
      );
    } else if (scene.fallbackRung === 'text_card' || scene.visualIntent === 'textCard') {
      push(
        {
          title: `Scene ${scene.sceneNumber} text card (no footage)`,
          role: `Scene ${scene.sceneNumber} visual`,
          licence: 'No third-party footage',
          credit: null,
          sourceUrl: null,
          licenceUnknown: false,
        },
        `text-card-${scene.sceneNumber}`
      );
    }
  }
  for (const point of run.rapidList?.points ?? []) {
    const mat = point.cardAssetId ? byId.get(point.cardAssetId) : undefined;
    if (mat) {
      push(
        {
          title: mat.title,
          role: `Rapid-list point ${point.index} card`,
          licence: mat.licence || 'licence unknown',
          credit: mat.creatorCredit || null,
          sourceUrl: mat.sourcePageUrl ?? mat.mediaUrl ?? null,
          licenceUnknown: !mat.licence || /unknown/i.test(mat.licence),
        },
        mat.id
      );
    }
  }
  for (const id of sanitizedClaimedCreatorMaterialIds(run.usedCreatorMaterialIds, materials as never)) {
    const mat = byId.get(id);
    if (mat) {
      push(
        {
          title: mat.title,
          role: 'Creator material',
          licence: mat.licence || 'licence unknown',
          credit: mat.creatorCredit || null,
          sourceUrl: mat.sourcePageUrl ?? mat.mediaUrl ?? null,
          licenceUnknown: !mat.licence || /unknown/i.test(mat.licence),
        },
        mat.id
      );
    }
  }
  if (!run.musicTrack && run.licensedMusicAssetId) {
    const mat = byId.get(run.licensedMusicAssetId);
    if (mat) {
      push(
        {
          title: mat.title,
          role: 'Music',
          licence: mat.licence || 'licence unknown',
          credit: mat.creatorCredit || null,
          sourceUrl: mat.sourcePageUrl ?? mat.mediaUrl ?? null,
          licenceUnknown: !mat.licence || /unknown/i.test(mat.licence),
        },
        mat.id
      );
    }
  }
  if (run.musicTrack) {
    push(
      {
        title: run.musicTrack.title,
        role: 'Music',
        licence: run.musicTrack.licence || 'licence unknown',
        credit: run.musicTrack.creatorCredit || null,
        sourceUrl: null,
        licenceUnknown: !run.musicTrack.licence || /unknown/i.test(run.musicTrack.licence),
      },
      'music-track'
    );
  }
  return assets;
}

// ── Free provider setup (#4) ─────────────────────────────────────────────────
// Signup links + secret names from FREE_PROVIDERS.md research (8 Dec 2026).
// Only seats with a verified free route get a setup hint; paid seats don't.

export interface ProviderSetupHint {
  signupUrl: string;
  signupLabel: string;
  secretNames: string[];
  note: string;
}

const FREE_SETUP: Record<string, ProviderSetupHint> = {
  groq: {
    signupUrl: 'https://console.groq.com',
    signupLabel: 'Create a free Groq key',
    secretNames: ['GROQ_API_KEY'],
    note: 'Free tier. Add the secret in AI Studio Secrets (or server .env), then Test.',
  },
  cloudflare: {
    signupUrl: 'https://dash.cloudflare.com',
    signupLabel: 'Open Cloudflare (Workers AI)',
    secretNames: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
    note: 'Free tier. Needs BOTH secrets — token and account id — then Test.',
  },
  openrouter: {
    signupUrl: 'https://openrouter.ai',
    signupLabel: 'Create an OpenRouter key',
    secretNames: ['OPENROUTER_API_KEY'],
    note: 'Free-model router seat. Add the secret, then Test.',
  },
  'gemini-tts': {
    signupUrl: 'https://aistudio.google.com',
    signupLabel: 'Get a Gemini key in AI Studio',
    secretNames: ['GEMINI_API_KEY'],
    note: 'Free tier has daily quotas; Flash-Lite seats stretch it further.',
  },
};

export function providerSetupHint(p: Pick<ProviderProbeResult, 'id' | 'status'>): ProviderSetupHint | null {
  if (p.status === 'Working') return null;
  return FREE_SETUP[p.id] ?? null;
}
