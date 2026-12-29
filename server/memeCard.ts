/**
 * Meme/reaction card lane for the rapid numbered list format
 * (12 Dec 2026). Imgflip's get_memes is keyless and returns the popular
 * template catalogue; results are cached 24h on disk (same pattern as the
 * Pixabay search cache in stockMedia.ts).
 *
 * Semantic matching (live-test fix, 12 Dec 2026): the first version
 * ranked templates by name-token overlap against each point's visual
 * query ("clock time", "cash fingers") and matched 0/7 points, because
 * scene nouns are not meme names. Matching now derives the point's
 * intent/emotion from its label + spoken line + visual query (warning,
 * dilemma, realization, waiting, money pain, clever tip, …) and selects
 * a template by what the template *means* — a deterministic curated
 * intent → template-semantics table over the known Imgflip catalogue,
 * with name-token overlap kept as a boost/tiebreak. No LLM call: the
 * provider plumbing in the pipeline is not injectable here without
 * touching pipeline-owned code, and a deterministic table is testable,
 * free and cacheable. Selections are cached in memory per point text +
 * catalogue fingerprint.
 *
 * Honest fallback: a point with no detectable intent and no name match
 * gets NO card — never a random meme. The card slot falls back to the
 * scene visual and the note says why.
 *
 * Licence honesty: meme template images are third-party material with no
 * licence grant. Every candidate is recorded licence "licence unknown",
 * commercialAllowed false, origin "third_party_reference" — never
 * presented as licensed stock. The human approval gate is the control;
 * nothing is auto-published.
 *
 * Giphy is named in status only: it needs a free API key, and when the
 * key is not set the status says so plainly instead of failing silently.
 * No Giphy search is implemented in this lane.
 *
 * Batch 37 owner fix: the catalogue is validated at ingest (https
 * Imgflip host only, plain id, finite dims, no duplicate ids, no
 * invisible name text) — javascript:/evil-host/traversal templates
 * never rank and never become candidates; negated point text no
 * longer scores the negated intent; Hindi (Devanagari) intent
 * markers score alongside the English cues.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import type { AssetProvenance, CreatorWorkspace } from '../src/types/studio';
import type { RapidListPoint } from '../src/lib/rapidListFormat';
import { downloadAndCacheStockAsset, resolveMediaPath, type StockCandidate } from './stockMedia';
import type { ProbeGateMode } from './batch31ProbeWiring';
import type { FfprobeRunner } from './ffprobeVerify';
import { MEME_CARD_CAP_MS } from './jobDeadline';
import { createSourcingBudget } from './sourcingDeadline';
import { fetchPinnedDownload } from './pinnedDownloadFetch';
import type { DnsResolver, PinnedConnector } from './dnsPin';
import { isScreenedText, safeScreenedText } from './ffmpegAnalysis';
import { isSafeLocalStagedPath } from './ffprobeVerify';

const IMGFLIP_MEMES_URL = 'https://api.imgflip.com/get_memes';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface MemeTemplate {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
}

interface MemeCacheFile {
  cachedAt: number;
  memes: MemeTemplate[];
}

/** Batch 84 owner fix (batch83 hunt #4) disclosed bounds: template
 * name screened, id never phone-shaped, URL <=512 chars with no
 * query/fragment, rank limit <=8 with copy-on-return cache
 * (sha256 key), point text <=1000 chars/field, sourcing <=24
 * points / <=64 screened notes, crop safe-local path + timeout
 * 500..30000ms + probe dims 1..10000, catalogue cache file <=2MB
 * with future clocks and success:false rejected. Licence stays
 * "licence unknown"; approval gate untouched. */
export const MEME_MAX_POINTS = 24;
export const MEME_MAX_NOTES = 64;
export const MEME_MAX_RANK_LIMIT = 8;
const pick84 = <T extends object>(params: T, keys: string[]): T | null => {
  try {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
    const out: Record<string, unknown> = {};
    for (const k of keys) out[k] = (params as Record<string, unknown>)[k];
    return out as T;
  } catch { return null; }
};
const err84 = (err: unknown): string => {
  let m = '';
  try { m = err instanceof Error ? err.message : ''; } catch { m = ''; }
  return safeScreenedText(m, 160, 'detail withheld');
};
const MEME_INVISIBLE = /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\u0000-\u001f\u007f]/;

/** One catalogue entry is usable only as a real Imgflip template:
 * plain id (never spliced traversal), clean name, https Imgflip URL,
 * finite positive dims. Anything else is dropped, never ranked. */
export function isValidMemeTemplate(raw: unknown): raw is MemeTemplate {
  const m = pick84(raw as Record<string, unknown>,
    ['id', 'name', 'url', 'width', 'height']);
  if (!m) return false;
  // Batch 84: guarantee/clearance/phone names and phone-shaped ids
  // are not templates; secret-query URLs never validate.
  if (typeof m.id !== 'string' || !/^[A-Za-z0-9-]{1,32}$/.test(m.id)
    || /^\d{10,}$/.test(m.id)) return false; // real Imgflip ids are <=9 digits
  if (typeof m.name !== 'string' || !m.name.trim() || m.name.length > 160
    || MEME_INVISIBLE.test(m.name) || isScreenedText(m.name)) return false;
  if (typeof m.url !== 'string' || m.url.length > 512
    || MEME_INVISIBLE.test(m.url) || isScreenedText(m.url)) return false;
  try {
    const u = new URL(m.url);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    if (u.search || u.hash) return false;
    if (!/(^|\.)imgflip\.com$/i.test(u.hostname)) return false;
    if (!/\.(jpe?g|png|gif|webp)$/i.test(u.pathname)) return false;
  } catch {
    return false;
  }
  const dim = (v: unknown): boolean =>
    typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 10_000;
  return dim(m.width) && dim(m.height);
}

/** Validate + dedupe a catalogue (first copy of an id wins). */
export function sanitizeMemeTemplates(raw: unknown): MemeTemplate[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MemeTemplate[] = [];
  for (const entry of raw.slice(0, 500)) {
    const snap = pick84(entry as Record<string, unknown>,
      ['id', 'name', 'url', 'width', 'height']);
    if (!snap || !isValidMemeTemplate(snap) || seen.has(snap.id)) continue;
    seen.add(snap.id);
    out.push({ id: snap.id, name: snap.name.trim(), url: snap.url, width: snap.width, height: snap.height });
  }
  return out;
}

function cacheFilePath(): string {
  return (
    process.env.PROOFCUT_MEME_CACHE_FILE ||
    path.resolve(process.cwd(), 'data', 'cache', 'imgflip_memes_cache.json')
  );
}

let memCache: MemeCacheFile | null = null;

/** Test seam: clear the in-memory caches (catalogue + selections). */
export function _resetMemeCardCacheForTests(): void {
  memCache = null;
  selectionCache.clear();
}

function readDiskCache(): MemeCacheFile | null {
  try {
    const file = cacheFilePath();
    if (fs.statSync(file).size > 2 * 1024 * 1024) return null;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as MemeCacheFile;
    if (parsed && Array.isArray(parsed.memes) && Number.isFinite(parsed.cachedAt)
      && parsed.cachedAt >= 0 && parsed.cachedAt <= Date.now() + 5 * 60_000) {
      const memes = sanitizeMemeTemplates(parsed.memes);
      if (memes.length) return { cachedAt: parsed.cachedAt, memes };
    }
  } catch {
    // missing/corrupt cache — refetch cleanly
  }
  return null;
}
const copyMemes84 = (memes: MemeTemplate[]): MemeTemplate[] =>
  memes.map((m) => ({ ...m }));

function writeDiskCache(cache: MemeCacheFile): void {
  try {
    fs.mkdirSync(path.dirname(cacheFilePath()), { recursive: true });
    fs.writeFileSync(cacheFilePath(), JSON.stringify(cache));
  } catch {
    // non-fatal cache write error
  }
}

/**
 * Fetch the Imgflip template catalogue (keyless), 24h cached.
 * Returns [] on any failure — callers disclose the empty lane honestly.
 */
export async function fetchImgflipMemes(
  /** Injectable fetch (tests). Batch 34: supplied = UNPINNED, disclosed;
   * absent = DNS-pinned transport (was plain global fetch). */
  fetchImpl?: typeof fetch,
  now: number = Date.now(),
  /** Batch 12D: overall-cap remainder; catalogue timeout is min(10s, this). */
  timeoutMs?: number,
  /** Batch 34: injectable DNS resolver / pinned connector + disclosure sink. */
  deps?: {
    pinnedResolver?: DnsResolver;
    pinnedConnector?: PinnedConnector;
    onDisclosure?: (note: string) => void;
  }
): Promise<MemeTemplate[]> {
  // Batch 84: forged clocks (2999 / epoch) never pin the cache.
  const wall = Date.now();
  const nowMs = Number.isFinite(now) && Math.abs(now - wall) <= 10 * 60_000
    ? now : wall;
  const timeout =
    typeof timeoutMs === 'number' && Number.isFinite(timeoutMs)
      ? Math.max(1, Math.min(10_000, timeoutMs))
      : 10_000;
  if (memCache && nowMs - memCache.cachedAt < CACHE_TTL_MS && nowMs >= memCache.cachedAt) {
    return copyMemes84(memCache.memes);
  }
  const disk = readDiskCache();
  if (disk && nowMs - disk.cachedAt < CACHE_TTL_MS && nowMs >= disk.cachedAt) {
    memCache = disk;
    return copyMemes84(disk.memes);
  }
  try {
    const resp = await fetchPinnedDownload(IMGFLIP_MEMES_URL, {
      label: 'Imgflip catalogue',
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      timeoutMs: timeout,
      maxBytes: 2 * 1024 * 1024,
      fetchImpl,
      pinnedResolver: deps?.pinnedResolver,
      pinnedConnector: deps?.pinnedConnector,
      onDisclosure: deps?.onDisclosure,
    });
    if (!resp.ok) return disk ? copyMemes84(disk.memes) : [];
    const data = resp.json() as {
      success?: boolean;
      data?: { memes?: Array<{ id?: string; name?: string; url?: string; width?: number; height?: number }> };
    };
    // Batch 84: success:false (or missing) is not a catalogue.
    if (!data || data.success !== true) return disk ? copyMemes84(disk.memes) : [];
    const rawMemes = Array.isArray(data.data?.memes) ? data.data.memes.slice(0, 500) : [];
    const memes = sanitizeMemeTemplates(rawMemes.map((entry) => {
      const m = pick84(entry as Record<string, unknown>,
        ['id', 'name', 'url', 'width', 'height']);
      return {
        id: m && (typeof m.id === 'string' || typeof m.id === 'number')
          ? String(m.id).slice(0, 32) : '',
        name: typeof m?.name === 'string' ? m.name.trim().slice(0, 160) : '',
        url: typeof m?.url === 'string' ? m.url.slice(0, 512) : '',
        width: Number(m?.width),
        height: Number(m?.height),
      };
    }));
    if (!memes.length) return disk ? copyMemes84(disk.memes) : [];
    memCache = { cachedAt: nowMs, memes };
    writeDiskCache(memCache);
    return copyMemes84(memes);
  } catch {
    return disk ? copyMemes84(disk.memes) : [];
  }
}

const tokens = (text: string): string[] =>
  (text || '').toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 2) ?? [];

const normalizeName = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ------------------------------------------------------------------ */
/* Semantic intent → template meaning table                            */
/* ------------------------------------------------------------------ */

export type MemeIntentId =
  | 'warning_danger'
  | 'denial_ignoring'
  | 'choice_dilemma'
  | 'rejection_preference'
  | 'realization_truth'
  | 'waiting_time'
  | 'frustration_mistake'
  | 'surprise_shock'
  | 'money_pain'
  | 'success_celebration'
  | 'failure_sadness'
  | 'comparison_versus'
  | 'blame_argument'
  | 'asking_begging'
  | 'clever_tip'
  | 'plan_escalation'
  | 'temptation_distraction'
  | 'hard_truth_opinion'
  | 'effort_struggle'
  | 'agreement_teamwork'
  | 'expectation_reality'
  | 'confusion_suspicion'
  | 'foolish_choice'
  | 'fear_anxiety'
  | 'mockery_sarcasm'
  | 'procrastination_avoidance'
  | 'repetition_again'
  | 'negotiation_deal'
  | 'upgrade_premium'
  | 'growth_progress';

interface MemeIntentDef {
  id: MemeIntentId;
  /** Cue patterns over point text; weight 2 = strong/phrase cue. */
  cues: Array<{ pattern: RegExp; weight: 1 | 2 }>;
  /** [template name substring (normalized), affinity 1–3] by meaning. */
  templates: Array<[string, 1 | 2 | 3]>;
  /** Intents whose templates may substitute when none of this intent's
   * templates are in the fetched catalogue. */
  fallbacks?: MemeIntentId[];
}

const cue = (source: string, weight: 1 | 2 = 1): { pattern: RegExp; weight: 1 | 2 } => ({
  pattern: new RegExp(source, 'i'),
  weight,
});

/**
 * Curated semantics for the well-known Imgflip templates. Affinity is
 * about what the template communicates, not its literal picture: e.g.
 * "This Is Fine" = calm denial while things burn, "Waiting Skeleton" =
 * waiting forever, "UNO Draw 25 Cards" = refusing a task at any cost.
 * Template name substrings are matched against the live catalogue, so
 * a template absent from the catalogue simply never selects.
 */
export const MEME_INTENTS: MemeIntentDef[] = [
  {
    id: 'warning_danger',
    cues: [
      cue('\\b(los\\w*|wast\\w*|destroy\\w*|kill\\w*|danger\\w*|risk\\w*|trap|threat\\w*)\\b'),
      cue('\\b(inflation|erod\\w*|shrink\\w*|eats? (your|away)|silent theft|steal\\w*)\\b', 2),
      cue('\\b(warning|beware|careful|crash\\w*|collapse\\w*|burn\\w*|fire)\\b'),
      cue('\\b(costs? you|pay the price|too late|before it)\\b', 2),
    ],
    templates: [
      ['this is fine', 3],
      ['disaster girl', 3],
      ['running away balloon', 2],
      ['panik kalm panik', 2],
      ['grim reaper knocking', 2],
      ['domino effect', 2],
      ['mother ignoring kid', 1],
    ],
    fallbacks: ['denial_ignoring', 'fear_anxiety'],
  },
  {
    id: 'denial_ignoring',
    cues: [
      cue('\\b(ignor\\w*|pretend\\w*|denial|avoid facing|look away|not my problem)\\b', 2),
      cue('\\b(comfort zone|safe|fine|okay|alright)\\b'),
      cue("\\b(don'?t care|doesn'?t matter|no big deal)\\b", 2),
    ],
    templates: [
      ['this is fine', 3],
      ['mother ignoring kid', 3],
      ['hide the pain harold', 2],
      ['marked safe from', 2],
      ['disaster girl', 2],
      ['0 days without', 1],
    ],
    fallbacks: ['warning_danger'],
  },
  {
    id: 'choice_dilemma',
    cues: [
      cue('\\b(choose|choice|decide|decision|either|option|dilemma|pick one)\\b'),
      cue('\\b(vs\\.?|versus|or should|which one|two options)\\b', 2),
      cue('\\b(torn between|can\'?t decide|hard choice)\\b', 2),
    ],
    templates: [
      ['two buttons', 3],
      ['left exit 12', 3],
      ['two paths', 3],
      ['drake hotline bling', 2],
      ['distracted boyfriend', 2],
      ['trade offer', 1],
    ],
    fallbacks: ['comparison_versus', 'rejection_preference'],
  },
  {
    id: 'rejection_preference',
    cues: [
      cue('\\b(instead|rather|prefer\\w*|skip|avoid|stop|quit|never do|don\'?t do)\\b'),
      cue('\\b(better than|worse than|upgrade|switch to|replace)\\b'),
      cue('\\b(no to|say no|reject\\w*)\\b', 2),
    ],
    templates: [
      ['drake hotline bling', 3],
      ['no yes', 3],
      ['distracted boyfriend', 2],
      ['drake blank', 2],
      ['left exit 12', 1],
    ],
    fallbacks: ['choice_dilemma', 'comparison_versus'],
  },
  {
    id: 'realization_truth',
    cues: [
      cue('\\b(realiz\\w*|realis\\w*|truth|actually|hidden|secret|reveal\\w*)\\b'),
      cue("\\b(nobody tells|no one tells|they don'?t want|behind the scenes)\\b", 2),
      cue('\\b(always has been|all along|turns out)\\b', 2),
    ],
    templates: [
      ['always has been', 3],
      ['the scroll of truth', 3],
      ["they don't know", 2],
      ['they dont know', 2],
      ['megamind peeking', 2],
      ["they're the same picture", 2],
      ['theyre the same picture', 2],
    ],
    fallbacks: ['hard_truth_opinion', 'confusion_suspicion'],
  },
  {
    id: 'waiting_time',
    cues: [
      cue('\\b(wait\\w*|slow\\w*|late|delay\\w*|forever|years|patience|patient)\\b'),
      cue('\\b(clock|time|hour\\w*|deadline|schedule|calendar|age|old)\\b'),
      cue('\\b(too slow|takes forever|still waiting|one day)\\b', 2),
    ],
    templates: [
      ['waiting skeleton', 3],
      ['sad pablo escobar', 3],
      ['squidward window', 2],
      ['sleeping shaq', 1],
    ],
    fallbacks: ['procrastination_avoidance', 'failure_sadness'],
  },
  {
    id: 'frustration_mistake',
    cues: [
      cue('\\b(mistake\\w*|wrong|error\\w*|fail\\w*|stupid|dumb|obvious|regret\\w*)\\b'),
      cue('\\b(why (do|did|does)|again and again|every time|annoying|frustrat\\w*)\\b', 2),
      cue('\\b(headache|painful|hurt\\w*)\\b'),
    ],
    templates: [
      ['woman yelling at cat', 3],
      ['facepalm', 3],
      ['batman slapping robin', 2],
      ['types of headaches', 2],
      ['mocking spongebob', 2],
      ['clown applying makeup', 1],
    ],
    fallbacks: ['foolish_choice', 'blame_argument'],
  },
  {
    id: 'surprise_shock',
    cues: [
      cue('\\b(surpris\\w*|shock\\w*|suddenly|unexpected|wow|amazing|incredible)\\b'),
      cue('\\b(no way|can\'?t believe|didn\'?t expect|plot twist)\\b', 2),
    ],
    templates: [
      ['surprised pikachu', 3],
      ['megamind peeking', 2],
      ['panik kalm panik', 2],
      ['inhaling seagull', 1],
    ],
    fallbacks: ['realization_truth', 'fear_anxiety'],
  },
  {
    id: 'money_pain',
    cues: [
      cue('\\b(money|cash|salary|income|price\\w*|expensive|cheap|budget|debt|loan|rent|bill\\w*)\\b'),
      cue('\\b(saving\\w*|savings|spend\\w*|pay\\w*|cost\\w*|afford\\w*|broke|rich|poor)\\b'),
      cue('\\b(inflation|tax\\w*|interest|bank|wallet|rupee\\w*|dollar\\w*)\\b'),
    ],
    templates: [
      ["y'all got any more of that", 3],
      ['yall got any more of that', 3],
      ['pawn stars best i can do', 3],
      ['trade offer', 2],
      ['you guys are getting paid', 2],
      ['bernie i am once again asking', 2],
      ['bernie sanders once again asking', 2],
    ],
    fallbacks: ['warning_danger', 'negotiation_deal'],
  },
  {
    id: 'success_celebration',
    cues: [
      cue('\\b(win\\w*|success\\w*|achiev\\w*|finally|profit\\w*|best|great|perfect)\\b'),
      cue('\\b(level up|made it|it works|payoff|reward\\w*)\\b', 2),
    ],
    templates: [
      ['leonardo dicaprio cheers', 3],
      ['absolute cinema', 3],
      ['epic handshake', 2],
      ['oprah you get a', 2],
      ['buff doge', 1],
    ],
    fallbacks: ['growth_progress', 'agreement_teamwork'],
  },
  {
    id: 'failure_sadness',
    cues: [
      cue('\\b(fail\\w*|empty|zero|nothing|broke|alone|lonely|sad|depress\\w*)\\b'),
      cue('\\b(no results|gave up|quit|lost everything|rock bottom)\\b', 2),
    ],
    templates: [
      ['sad pablo escobar', 3],
      ["this is where i'd put my trophy", 3],
      ['this is where id put my trophy', 3],
      ['bad luck brian', 2],
      ['hide the pain harold', 2],
      ['buff doge vs cheems', 1],
    ],
    fallbacks: ['waiting_time', 'frustration_mistake'],
  },
  {
    id: 'comparison_versus',
    cues: [
      cue('\\b(vs\\.?|versus|compared|difference|same|different|better|worse)\\b'),
      cue('\\b(then vs now|before and after|old vs new|strong vs weak)\\b', 2),
    ],
    templates: [
      ['buff doge vs cheems', 3],
      ["they're the same picture", 3],
      ['theyre the same picture', 3],
      ['drake hotline bling', 2],
      ['spiderman pointing', 2],
      ['spider man triple', 1],
      ['two paths', 1],
    ],
    fallbacks: ['choice_dilemma', 'expectation_reality'],
  },
  {
    id: 'blame_argument',
    cues: [
      cue('\\b(blame|fault|argument|fight\\w*|angry|yell\\w*|accus\\w*)\\b'),
      cue('\\b(it\'?s your fault|pointing fingers|excuse\\w*)\\b', 2),
    ],
    templates: [
      ['spiderman pointing', 3],
      ['woman yelling at cat', 3],
      ['batman slapping robin', 2],
      ['charlie conspiracy', 1],
      ['all my homies hate', 1],
    ],
    fallbacks: ['frustration_mistake', 'mockery_sarcasm'],
  },
  {
    id: 'asking_begging',
    cues: [
      cue('\\b(please|ask\\w*|need|help|support|beg\\w*|request\\w*)\\b'),
      cue('\\b(once again asking|can i have|give me|more of)\\b', 2),
    ],
    templates: [
      ['bernie i am once again asking', 3],
      ['bernie sanders once again asking', 3],
      ["y'all got any more of that", 3],
      ['yall got any more of that', 3],
      ['oprah you get a', 1],
    ],
    fallbacks: ['money_pain', 'repetition_again'],
  },
  {
    id: 'clever_tip',
    cues: [
      cue('\\b(trick|hack|tip|secret|smart|clever|simple|easy|genius)\\b'),
      cue('\\b(how to|just do|start by|first step|pro tip|life hack)\\b', 2),
      cue('\\b(think|idea|brain|learn\\w*|understand|start|begin)\\b'),
    ],
    templates: [
      ['roll safe think about it', 3],
      ['expanding brain', 3],
      ["gru's plan", 2],
      ['grus plan', 2],
      ['bell curve', 2],
      ["you know i'm something of a scientist", 1],
      ['you know im something of a scientist', 1],
    ],
    fallbacks: ['plan_escalation', 'realization_truth'],
  },
  {
    id: 'plan_escalation',
    cues: [
      cue('\\b(plan|step\\w*|strategy|system|process|routine|habit\\w*)\\b'),
      cue('\\b(step by step|then it|backfire\\w*|gone wrong|escalat\\w*)\\b', 2),
    ],
    templates: [
      ["gru's plan", 3],
      ['grus plan', 3],
      ['domino effect', 3],
      ['panik kalm panik', 2],
      ['anakin padme', 2],
    ],
    fallbacks: ['clever_tip', 'warning_danger'],
  },
  {
    id: 'temptation_distraction',
    cues: [
      cue('\\b(distract\\w*|tempt\\w*|addict\\w*|phone|scroll\\w*|social media|notification\\w*)\\b'),
      cue('\\b(can\'?t resist|shiny|new thing|chasing)\\b', 2),
    ],
    templates: [
      ['distracted boyfriend', 3],
      ['evil kermit', 3],
      ['mother ignoring kid', 2],
      ['running away balloon', 1],
    ],
    fallbacks: ['procrastination_avoidance', 'foolish_choice'],
  },
  {
    id: 'hard_truth_opinion',
    cues: [
      cue('\\b(opinion|unpopular|hard truth|admit it|accept it|reality)\\b', 2),
      cue('\\b(everyone|nobody|always|never|everybody)\\b'),
      cue('\\b(one does not simply|impossible|not that easy)\\b', 2),
    ],
    templates: [
      ['change my mind', 3],
      ['one does not simply', 3],
      ['the scroll of truth', 2],
      ['ancient aliens', 1],
    ],
    fallbacks: ['realization_truth', 'mockery_sarcasm'],
  },
  {
    id: 'effort_struggle',
    cues: [
      cue('\\b(hard|difficult|struggl\\w*|work|grind|effort|tough|heavy)\\b'),
      cue('\\b(no shortcuts|put in the work|every day|discipline|consistent\\w*)\\b', 2),
    ],
    templates: [
      ['uno draw 25 cards', 3],
      ['bike fall', 2],
      ['soldier protecting sleeping child', 2],
      ['running away balloon', 2],
      ['hide the pain harold', 1],
    ],
    fallbacks: ['procrastination_avoidance', 'failure_sadness'],
  },
  {
    id: 'agreement_teamwork',
    cues: [
      cue('\\b(team|together|agree\\w*|partner\\w*|community|both|shared)\\b'),
      cue('\\b(common ground|deal|handshake|win win)\\b', 2),
    ],
    templates: [
      ['epic handshake', 3],
      ['trade offer', 2],
      ['all my homies hate', 1],
      ['friendship ended', 1],
    ],
    fallbacks: ['negotiation_deal', 'success_celebration'],
  },
  {
    id: 'expectation_reality',
    cues: [
      cue('\\b(expect\\w*|reality|imagined|thought it|turned out|promise\\w*)\\b'),
      cue('\\b(expectation vs reality|not what|looks like|seems like)\\b', 2),
    ],
    templates: [
      ['anakin padme', 3],
      ['is this a pigeon', 3],
      ['buff doge vs cheems', 2],
      ['tuxedo winnie the pooh', 2],
    ],
    fallbacks: ['comparison_versus', 'confusion_suspicion'],
  },
  {
    id: 'confusion_suspicion',
    cues: [
      cue('\\b(confus\\w*|suspicious|weird|strange|what is|why is|misunderstand\\w*)\\b'),
      cue('\\b(not sure|maybe|perhaps|conspiracy|they say)\\b'),
    ],
    templates: [
      ['is this a pigeon', 3],
      ['futurama fry', 3],
      ['charlie conspiracy', 2],
      ['ancient aliens', 2],
      ['types of headaches', 1],
    ],
    fallbacks: ['realization_truth', 'frustration_mistake'],
  },
  {
    id: 'foolish_choice',
    cues: [
      cue('\\b(foolish|silly|ridiculous|absurd|nonsense|clown)\\b'),
      cue('\\b(rather than|instead of doing|would rather|refuse to)\\b', 2),
    ],
    templates: [
      ['clown applying makeup', 3],
      ['uno draw 25 cards', 3],
      ['bike fall', 2],
      ['left exit 12', 2],
    ],
    fallbacks: ['frustration_mistake', 'procrastination_avoidance'],
  },
  {
    id: 'fear_anxiety',
    cues: [
      cue('\\b(fear|afraid|scared|anxiety|anxious|panic|stress\\w*|worry|worried)\\b'),
      cue('\\b(coming for|knocking|deadline|pressure)\\b'),
    ],
    templates: [
      ['panik kalm panik', 3],
      ['grim reaper knocking', 3],
      ['running away balloon', 2],
      ['monkey puppet', 2],
      ['anime girl hiding from terminator', 1],
    ],
    fallbacks: ['warning_danger', 'surprise_shock'],
  },
  {
    id: 'mockery_sarcasm',
    cues: [
      cue('\\b(sarcasm|sarcastic|mock\\w*|ridicul\\w*|laugh\\w*|funny|joke)\\b'),
      cue('\\b(sure|yeah right|of course|obviously)\\b'),
      cue("\\b(none of my business|watching|drama|tea)\\b", 2),
    ],
    templates: [
      ['mocking spongebob', 3],
      ["but that's none of my business", 3],
      ['but thats none of my business', 3],
      ['laughing leo', 2],
      ['gus fring we are not the same', 1],
    ],
    fallbacks: ['blame_argument', 'hard_truth_opinion'],
  },
  {
    id: 'procrastination_avoidance',
    cues: [
      cue('\\b(procrastinat\\w*|later|tomorrow|postpone\\w*|put off|lazy|avoid\\w*)\\b'),
      cue("\\b(i'?ll do it later|not today|one more|scrolling)\\b", 2),
    ],
    templates: [
      ['uno draw 25 cards', 3],
      ['waiting skeleton', 2],
      ['squidward window', 2],
      ['mother ignoring kid', 2],
      ['monkey puppet', 1],
    ],
    fallbacks: ['waiting_time', 'temptation_distraction'],
  },
  {
    id: 'repetition_again',
    cues: [
      cue('\\b(again|repeat\\w*|every day|daily|routine|habit\\w*|once more)\\b'),
      cue('\\b(0 days|days without|streak|relapse)\\b', 2),
    ],
    templates: [
      ['bernie i am once again asking', 3],
      ['bernie sanders once again asking', 3],
      ['0 days without', 3],
      ['panik kalm panik', 1],
    ],
    fallbacks: ['asking_begging', 'waiting_time'],
  },
  {
    id: 'negotiation_deal',
    cues: [
      cue('\\b(deal|negotiat\\w*|offer|trade|bargain|discount|sell\\w*|buy\\w*)\\b'),
      cue('\\b(best i can do|take it or leave|worth it)\\b', 2),
    ],
    templates: [
      ['trade offer', 3],
      ['pawn stars best i can do', 3],
      ['epic handshake', 2],
    ],
    fallbacks: ['money_pain', 'agreement_teamwork'],
  },
  {
    id: 'upgrade_premium',
    cues: [
      cue('\\b(premium|luxury|fancy|upgrade\\w*|elite|pro version|advanced)\\b'),
      cue('\\b(next level|level up|high quality|best version)\\b', 2),
    ],
    templates: [
      ['tuxedo winnie the pooh', 3],
      ['expanding brain', 2],
      ['absolute cinema', 2],
      ['bell curve', 1],
    ],
    fallbacks: ['success_celebration', 'clever_tip'],
  },
  {
    id: 'growth_progress',
    cues: [
      cue('\\b(grow\\w*|growth|progress|improv\\w*|compound\\w*|build\\w*|rise|rising)\\b'),
      cue('\\b(long term|over time|small steps|momentum|snowball)\\b', 2),
    ],
    templates: [
      ['expanding brain', 3],
      ['buff doge', 2],
      ['running away balloon', 1],
      ['two paths', 1],
    ],
    fallbacks: ['success_celebration', 'clever_tip'],
  },
];

const INTENT_BY_ID = new Map(MEME_INTENTS.map((d) => [d.id, d]));

export interface MemePointText {
  label?: string;
  spokenLine?: string;
  visualQuery?: string;
}

export interface MemeIntentScore {
  intent: MemeIntentId;
  score: number;
}

/**
 * Derive point intent/emotion scores from its text. The label (the
 * on-screen headline) weighs most, then the spoken line, then the
 * visual query — scene nouns alone ("clock time") are the weakest
 * signal, which is exactly the live-test failure this replaces.
 */
const NEGATION_BEFORE = /\b(not|never|no|n't|dont|don't|isnt|isn't|arent|aren't|wasnt|wasn't|wont|won't|cant|can't|cannot|neither|nor)\b|नहीं|मत/i;
const NEGATION_AFTER = /^\s*(not|never)\b|^\s*नहीं/i;

/** True when a cue pattern matches at least once WITHOUT negation in
 * its clause. "not better, never prefer" must not score the negated
 * intent; cues that themselves contain the negation ("not my
 * problem", "no shortcuts", "don't do") still count, because the
 * negation is inside the match, not before it. */
function cueMatchesUnnegated(text: string, pattern: RegExp): boolean {
  const global = new RegExp(pattern.source, 'gi');
  let match: RegExpExecArray | null;
  while ((match = global.exec(text)) !== null) {
    if (match[0].length === 0) { global.lastIndex++; continue; }
    const clauseStart = Math.max(
      text.lastIndexOf(',', match.index - 1),
      text.lastIndexOf('.', match.index - 1),
      text.lastIndexOf(';', match.index - 1),
      text.lastIndexOf('!', match.index - 1),
      text.lastIndexOf('?', match.index - 1),
      text.lastIndexOf('।', match.index - 1),
      text.lastIndexOf('\n', match.index - 1),
    );
    const prefixWords = text.slice(clauseStart + 1, match.index).trim().split(/\s+/).slice(-5).join(' ');
    const suffix = text.slice(match.index + match[0].length, match.index + match[0].length + 16);
    // A bare negation word that is itself the cue ("never" as an
    // absolute-statement marker) does not score when it negates the
    // following content ("never prefer this").
    const bareNegation = ['never', 'not', 'no'].includes(match[0].trim().toLowerCase());
    if (bareNegation && /^\s+[A-Za-z\u0900-\u097F]/.test(suffix)) continue;
    if (!NEGATION_BEFORE.test(prefixWords) && !NEGATION_AFTER.test(suffix)) return true;
  }
  return false;
}

/** Hindi (Devanagari) intent markers, weight 2 — Hindi point text
 * used to score [] and silently lose its card slot (batch 37). */
const HINDI_CUES: Partial<Record<MemeIntentId, string[]>> = {
  warning_danger: ['खतरा', 'सावधान', 'नुकसान', 'बर्बाद'],
  denial_ignoring: ['अनदेखा', 'परवाह नहीं'],
  choice_dilemma: ['चुनो', 'चुनाव', 'दुविधा'],
  rejection_preference: ['बेहतर है', 'तरजीह'],
  realization_truth: ['सच्चाई', 'समझ आया', 'पता चला'],
  waiting_time: ['इंतज़ार', 'इंतजार', 'रुको'],
  frustration_mistake: ['परेशान', 'गुस्सा', 'गलती'],
  surprise_shock: ['हैरान', 'झटका', 'चौंक', 'अचानक'],
  money_pain: ['पैसा', 'महंगा', 'कर्ज़', 'कर्ज', 'खर्च'],
  success_celebration: ['सफल', 'जीत', 'बधाई'],
  failure_sadness: ['असफल', 'हार गया', 'उदास'],
  comparison_versus: ['तुलना', 'बनाम'],
  blame_argument: ['दोष', 'झगड़ा', 'बहस'],
  asking_begging: ['कृपया', 'माँग'],
  clever_tip: ['तरकीब', 'चालाकी', 'सलाह'],
  plan_escalation: ['योजना'],
  temptation_distraction: ['लालच'],
  hard_truth_opinion: ['कड़वा सच'],
  effort_struggle: ['मेहनत', 'संघर्ष', 'मुश्किल'],
  agreement_teamwork: ['सहमत', 'साथ मिलकर'],
  expectation_reality: ['उम्मीद', 'हकीकत'],
  confusion_suspicion: ['उलझन', 'शक'],
  foolish_choice: ['बेवकूफ', 'मूर्ख'],
  fear_anxiety: ['डर', 'चिंता', 'घबराहट'],
  mockery_sarcasm: ['मज़ाक', 'मजाक', 'ताना'],
  procrastination_avoidance: ['टाल', 'कल करूँगा', 'कल करूंगा'],
  repetition_again: ['फिर से', 'बार बार', 'दोबारा'],
  negotiation_deal: ['सौदा', 'मोलभाव'],
  upgrade_premium: ['अपग्रेड'],
  growth_progress: ['बढ़ोतरी', 'तरक्की', 'प्रगति'],
};

export function detectMemeIntents(point: MemePointText): MemeIntentScore[] {
  const snap = pick84(point ?? {}, ['label', 'spokenLine', 'visualQuery']);
  if (!snap) return [];
  const cleanField = (v: unknown): string =>
    typeof v === 'string' ? v.slice(0, 1000).replace(MEME_INVISIBLE, ' ') : '';
  const fields: Array<[string, number]> = [
    [cleanField(snap.label), 3],
    [cleanField(snap.spokenLine), 2],
    [cleanField(snap.visualQuery), 1],
  ];
  const scores: MemeIntentScore[] = [];
  for (const def of MEME_INTENTS) {
    let score = 0;
    for (const [text, fieldWeight] of fields) {
      if (!text.trim()) continue;
      for (const c of def.cues) {
        if (cueMatchesUnnegated(text, c.pattern)) score += fieldWeight * c.weight;
      }
      for (const hindi of HINDI_CUES[def.id] ?? []) {
        if (cueMatchesUnnegated(text, new RegExp(hindi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))) {
          score += fieldWeight * 2;
        }
      }
    }
    if (score > 0) scores.push({ intent: def.id, score });
  }
  return scores.sort((a, b) => b.score - a.score);
}

export interface MemeSelection {
  template: MemeTemplate;
  /** Winning intent, or 'name_match' when only the template name matched. */
  intent: MemeIntentId | 'name_match';
  score: number;
  /** Human-readable why, for notes/disclosure. */
  reason: string;
}

/** Minimum intent evidence: one label cue, or spoken+visual agreement. */
export const MEME_INTENT_MIN_SCORE = 3;
const NAME_TOKEN_SCORE = 5;
const NAME_STOPWORDS = new Set(['the', 'for', 'your', 'you', 'with', 'from', 'that', 'this', 'are', 'was']);

const selectionCache = new Map<string, MemeSelection[]>();
const SELECTION_CACHE_MAX = 256;

function hashKey(text: string): string {
  // Batch 84: collision-safe key (32-bit djb2 collisions could
  // serve another point's selections).
  return crypto.createHash('sha256').update(text).digest('hex');
}
const copySelections84 = (sels: MemeSelection[]): MemeSelection[] =>
  sels.map((sel) => ({ ...sel, template: { ...sel.template } }));

/**
 * Rank templates for one point by meaning. Deterministic: intent score
 * × template affinity, plus name-token overlap as a boost; catalogue
 * order (popularity) breaks ties. Returns [] when the point carries no
 * detectable intent and no name match — an honest empty slot, never a
 * random meme. Results are cached per point text + catalogue.
 */
export function rankMemeTemplatesForPoint(
  memes: MemeTemplate[],
  point: MemePointText,
  limit = 5
): MemeSelection[] {
  // Batch 37: invalid/duplicate templates never rank; a corrupt
  // limit is an honest empty slot, not a silent slice of everything.
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) return [];
  const cappedLimit = Math.min(limit, MEME_MAX_RANK_LIMIT);
  const catalogue = sanitizeMemeTemplates(memes);
  const snapPoint = pick84(point ?? {}, ['label', 'spokenLine', 'visualQuery']);
  if (!catalogue.length || !snapPoint) return [];
  const field = (v: unknown): string =>
    typeof v === 'string' ? v.slice(0, 1000) : '';
  point = {
    label: field(snapPoint.label),
    spokenLine: field(snapPoint.spokenLine),
    visualQuery: field(snapPoint.visualQuery),
  };
  memes = catalogue;
  const cacheKey = hashKey(JSON.stringify([
    point.label, point.spokenLine, point.visualQuery,
    memes.map((m) => [m.id, m.name, m.url, m.width, m.height]),
  ]));
  const cached = selectionCache.get(cacheKey);
  // Batch 84: copies only — a caller mutating a selection can
  // never poison the next caller through the shared cache.
  if (cached) return copySelections84(cached).slice(0, cappedLimit);

  const intents = detectMemeIntents(point).filter((s) => s.score >= MEME_INTENT_MIN_SCORE);
  const pointTokens = new Set([
    ...tokens(point.label ?? ''),
    ...tokens(point.spokenLine ?? ''),
    ...tokens(point.visualQuery ?? ''),
  ]);

  // Affinity per template from every detected intent; fallback intents
  // contribute at half strength only when the primary intent has no
  // template present in this catalogue.
  const present = (pattern: string): boolean =>
    memes.some((m) => normalizeName(m.name).includes(normalizeName(pattern)));
  const affinity = new Map<string, { points: number; intent: MemeIntentId; intentScore: number }>();
  const addAffinity = (intent: MemeIntentId, intentScore: number, scale: number): void => {
    const def = INTENT_BY_ID.get(intent);
    if (!def) return;
    // Dedupe spelling variants ("y'all…" / "yall…") after normalization
    // so one template never collects affinity twice for one intent.
    const deduped = new Map<string, 1 | 2 | 3>();
    for (const [pattern, aff] of def.templates) {
      const key = normalizeName(pattern);
      if ((deduped.get(key) ?? 0) < aff) deduped.set(key, aff);
    }
    for (const [pattern, aff] of deduped) {
      const prev = affinity.get(pattern);
      const points = intentScore * aff * scale;
      if (!prev || points > prev.points) {
        affinity.set(pattern, { points: (prev?.points ?? 0) + points, intent, intentScore });
      } else {
        prev.points += points;
      }
    }
  };
  for (const { intent, score } of intents) {
    const def = INTENT_BY_ID.get(intent);
    addAffinity(intent, score, 1);
    const anyPresent = def?.templates.some(([pattern]) => present(pattern));
    if (!anyPresent) {
      for (const fb of def?.fallbacks ?? []) addAffinity(fb, score, 0.5);
    }
  }

  const ranked: Array<MemeSelection & { index: number }> = [];
  memes.forEach((template, index) => {
    const name = normalizeName(template.name);
    let best: { points: number; intent: MemeIntentId } | null = null;
    let semanticPoints = 0;
    for (const [pattern, entry] of affinity) {
      if (!name.includes(pattern)) continue;
      semanticPoints += entry.points;
      if (!best || entry.points > best.points) best = entry;
    }
    const pointText = [point.label ?? '', point.spokenLine ?? '', point.visualQuery ?? ''].join(' ');
    const nameScore =
      tokens(template.name).filter(
        (t) =>
          pointTokens.has(t) &&
          !NAME_STOPWORDS.has(t) &&
          cueMatchesUnnegated(pointText, new RegExp(`\\b${t}\\b`, 'i'))
      ).length * NAME_TOKEN_SCORE;
    const score = semanticPoints + nameScore;
    if (score <= 0) return;
    if (!best && nameScore < NAME_TOKEN_SCORE) return;
    ranked.push({
      template,
      intent: best ? best.intent : 'name_match',
      score,
      reason: best
        ? `intent "${best.intent}" from the point's label/spoken line`
        : 'template name matches the point text',
      index,
    });
  });
  ranked.sort((a, b) => b.score - a.score || a.index - b.index);
  const selections = ranked.map(({ index: _index, ...sel }) => sel);

  if (selectionCache.size >= SELECTION_CACHE_MAX) {
    const oldest = selectionCache.keys().next().value;
    if (oldest !== undefined) selectionCache.delete(oldest);
  }
  selectionCache.set(cacheKey, copySelections84(selections));
  return copySelections84(selections).slice(0, cappedLimit);
}

/** Best semantic card for a point, or null for an honest empty slot. */
export function selectMemeCardForPoint(
  memes: MemeTemplate[],
  point: MemePointText
): MemeSelection | null {
  return rankMemeTemplatesForPoint(memes, point, 1)[0] ?? null;
}

/**
 * Back-compat query ranking: the query is treated as the point's
 * headline text, so semantic intent applies to it too ("clock time"
 * now finds waiting templates instead of nothing). Zero-evidence
 * queries still return [] — no random meme.
 */
export function rankMemeTemplates(
  memes: MemeTemplate[],
  query: string,
  limit = 5
): MemeTemplate[] {
  return rankMemeTemplatesForPoint(
    memes, { label: typeof query === 'string' ? query.slice(0, 1000) : '' }, limit,
  ).map((s) => s.template);
}

export function memeTemplateToCandidate(meme: MemeTemplate): StockCandidate {
  // Batch 37: a corrupt template (javascript: URL, traversal id,
  // evil host) never becomes a candidate — the sourcing loop catches
  // this and leaves the honest scene-visual fallback, disclosed.
  const snap = pick84(meme ?? {}, ['id', 'name', 'url', 'width', 'height']);
  if (!snap || !isValidMemeTemplate(snap)) {
    throw new Error('meme template failed catalogue validation — card skipped, licence unknown');
  }
  meme = snap;
  return {
    id: `imgflip-${meme.id}`,
    title: meme.name.trim(),
    mediaUrl: meme.url,
    sourcePageUrl: `https://imgflip.com/memegenerator/${meme.id}`,
    creatorCredit: 'Imgflip template (original creator unknown)',
    provider: 'Imgflip Meme',
    mediaType: 'image',
    licence: 'licence unknown',
    tags: tokens(meme.name),
  };
}

/** Honest lane status; no key values, ever. */
export function memeCardStatus(): {
  imgflip: 'keyless';
  giphy: 'configured' | 'needs_key';
  note: string;
} {
  const giphyKey = process.env.GIPHY_API_KEY?.trim();
  const giphy = giphyKey && !/^MY_[A-Z0-9_]+$/.test(giphyKey) ? 'configured' : 'needs_key';
  return {
    imgflip: 'keyless',
    giphy,
    note:
      giphy === 'needs_key'
        ? 'Imgflip meme templates work without a key. Giphy needs a free GIPHY_API_KEY (not set), so Giphy search is unavailable — cards come from Imgflip only, licence unknown.'
        : 'Imgflip meme templates work without a key. A GIPHY_API_KEY is set, but Giphy search is not wired in this lane yet — cards come from Imgflip only, licence unknown.',
  };
}

/**
 * Source one card image per content point (CTA point gets the profile
 * card instead). Mutates points with cardAssetId/cardSource/cardLicence
 * and unshifts downloaded assets into workspace.materials (same pattern
 * as stockMedia). Failures are per-point notes, never silent, never
 * terminal: the scene visual remains as the fallback picture.
 */
export async function sourceMemeCardsForPoints(params: {
  workspace: CreatorWorkspace;
  points: RapidListPoint[];
  fetchImpl?: typeof fetch;
  /** Injectable card-download fetch (tests); absent = batch31 DNS-pinned transport, disclosed. */
  downloadFetchImpl?: typeof fetch;
  /**
   * Batch 12D overall cap (catalogue + every point download, one
   * clock). Default MEME_CARD_CAP_MS (45s); the pipeline shrinks it
   * against the job deadline. Before this, points x 3 candidate
   * downloads x 18s stacked unbounded after eyes/ears and could
   * starve the critique. On exhaustion remaining points keep the
   * scene visual, disclosed per point — never a random meme.
   */
  budgetMs?: number;
  /** Injectable clock (tests). */
  now?: () => number;
  /**
   * Batch 33C: run mode for the stockMedia download/probe gate.
   * Agency (default): unmeasured ffprobe blocks the card download.
   * Personal: unmeasured warns disclosed and the card is kept.
   * Blocked/corrupt probe refuses in both modes. Mode never clears
   * the meme licence (still "licence unknown", approval gate rules).
   */
  mode?: ProbeGateMode;
  /** Injectable ffprobe runner (tests, zero quota). */
  probeRunner?: FfprobeRunner;
  /** Batch 34: injectable DNS resolver / pinned connector for the catalogue fetch (tests). */
  pinnedResolver?: DnsResolver;
  pinnedConnector?: PinnedConnector;
}): Promise<{ notes: string[]; sourcedCount: number }> {
  const snap = pick84(params ?? {}, ['workspace', 'points', 'fetchImpl',
    'downloadFetchImpl', 'budgetMs', 'now', 'mode', 'probeRunner',
    'pinnedResolver', 'pinnedConnector']);
  if (!snap) return { notes: ['Meme card lane: params corrupt — card slots fall back to scene visuals.'], sourcedCount: 0 };
  params = snap;
  const { workspace } = params;
  const points = Array.isArray(params.points) ? params.points : [];
  const notes: string[] = [];
  // Batch 84: notes are capped + screened (200 points previously
  // produced 401 notes / 443k chars echoing guarantee-phone text).
  const pushNote = (note: unknown): void => {
    if (notes.length >= MEME_MAX_NOTES) return;
    const clean = safeScreenedText(note, 300, '');
    if (clean) notes.push(clean);
  };
  const wsSnap = pick84(workspace ?? {}, ['id', 'materials']);
  if (!wsSnap || typeof wsSnap.id !== 'string' || !Array.isArray(wsSnap.materials)) {
    pushNote('Meme card lane: workspace corrupt — card slots fall back to scene visuals.');
    return { notes, sourcedCount: 0 };
  }
  const budgetMs =
    typeof params.budgetMs === 'number' && Number.isFinite(params.budgetMs)
      ? Math.max(0, Math.min(params.budgetMs, 10 * 60_000))
      : MEME_CARD_CAP_MS;
  const wallStart = Date.now();
  let injectedStart: number | null = null;
  try {
    const t = typeof params.now === 'function' ? params.now() : NaN;
    if (Number.isFinite(t) && Math.abs(t - wallStart) <= 10 * 60_000) injectedStart = t;
  } catch { injectedStart = null; }
  const nowFn = (): number => {
    if (injectedStart === null) return Date.now();
    try {
      const t = (params.now as () => number)();
      return Number.isFinite(t)
        ? Math.min(Math.max(t, injectedStart), injectedStart + budgetMs + 60_000)
        : Date.now();
    } catch { return Date.now(); }
  };
  const deadlineAtMs = nowFn() + budgetMs;
  const remainingMs = () => Math.max(0, deadlineAtMs - nowFn());
  // Shared sourcing budget: per-download timeout min(18s, remaining)
  // plus the batch-12A host-class circuit breaker on download hangs.
  const downloadBudget = createSourcingBudget({
    budgetMs,
    label: 'meme card sourcing',
    now: nowFn,
    minAttemptMs: Math.max(1, Math.min(1_000, budgetMs / 10)),
  });
  const memes = await fetchImgflipMemes(params.fetchImpl, nowFn(), remainingMs(), {
    pinnedResolver: params.pinnedResolver,
    pinnedConnector: params.pinnedConnector,
    onDisclosure: (note) => pushNote(note),
  });
  if (!memes.length) {
    pushNote('Meme card lane: Imgflip template catalogue unavailable (keyless fetch failed and no cache) — card slots fall back to scene visuals.');
    return { notes, sourcedCount: 0 };
  }

  const usedUrls = new Set<string>();
  let sourcedCount = 0;
  if (points.length > MEME_MAX_POINTS) {
    pushNote(`Meme card lane: ${points.length - MEME_MAX_POINTS} point(s) beyond the ${MEME_MAX_POINTS}-point bound left to scene visuals, disclosed.`);
  }
  for (const point of points.slice(0, MEME_MAX_POINTS)) {
    const pSnap = pick84(point ?? {}, ['kind', 'index', 'label', 'spokenLine', 'visualQuery']);
    if (!pSnap) { pushNote('Meme card lane: corrupt point skipped — scene visual stands.'); continue; }
    if (pSnap.kind === 'cta') continue;
    const pointIndex = Number.isInteger(pSnap.index)
      && (pSnap.index as number) >= 0 && (pSnap.index as number) <= 999
      ? pSnap.index as number : 0;
    const pointText = {
      label: typeof pSnap.label === 'string' ? pSnap.label.slice(0, 1000) : '',
      spokenLine: typeof pSnap.spokenLine === 'string' ? pSnap.spokenLine.slice(0, 1000) : '',
      visualQuery: typeof pSnap.visualQuery === 'string' ? pSnap.visualQuery.slice(0, 1000) : '',
    };
    if (remainingMs() < Math.max(1, Math.min(1_000, budgetMs / 10))) {
      point.cardNote =
        `Meme card sourcing overall cap ${Math.round(budgetMs / 1000)}s exhausted before this point ` +
        '(catalogue/downloads share one clock) — card slot left to the scene visual, disclosed.';
      pushNote(`Point ${pointIndex}: ${point.cardNote}`);
      continue;
    }
    // Meaning first: label + spoken line carry the intent; the visual
    // query (scene nouns) is only the weakest signal.
    const ranked = rankMemeTemplatesForPoint(memes, pointText, 8).filter(
      (s) => !usedUrls.has(s.template.url)
    );
    if (!ranked.length) {
      point.cardNote = `No Imgflip template matches the point's intent ("${safeScreenedText(pointText.label || pointText.visualQuery, 80, 'label withheld')}") — card slot left to the scene visual.`;
      pushNote(`Point ${pointIndex}: ${point.cardNote}`);
      continue;
    }
    let lastError = '';
    for (const selection of ranked.slice(0, 3)) {
      const meme = selection.template;
      try {
        const asset: AssetProvenance = await downloadAndCacheStockAsset({
          creatorId: workspace.id,
          candidate: memeTemplateToCandidate(meme),
          sceneNumber: pointIndex,
          origin: 'third_party_reference',
          sourcingBudget: downloadBudget,
          fetchImpl: params.downloadFetchImpl,
          // Batch 33C: mode reaches the download/probe gate instead
          // of silently defaulting to agency inside stockMedia.
          mode: params.mode ?? 'agency',
          probeRunner: params.probeRunner,
          onDisclosure: (note) => pushNote(note),
        });
        // Batch 13C: crop a blank template text panel (Drake class)
        // so the card never renders half-white over the scene.
        // Best-effort within the remaining meme budget; failure
        // leaves the original file and no note claim.
        let cropNote: string | null = null;
        const cardPath = resolveMediaPath(workspace.id, asset.mediaUrl);
        if (cardPath && fs.existsSync(cardPath)) {
          cropNote = await cropMemeCardBlankPanel(
            cardPath,
            Math.max(1, Math.min(10_000, remainingMs()))
          );
          if (cropNote) {
            try { asset.verifiedBytes = fs.statSync(cardPath).size; } catch { /* keep prior */ }
          }
        }
        workspace.materials.unshift(asset);
        usedUrls.add(meme.url);
        point.cardAssetId = asset.id;
        point.cardSource = `Imgflip Meme (${meme.name})`;
        point.cardLicence = 'licence unknown';
        point.cardNote = safeScreenedText(`Meme card "${meme.name}" matched by ${selection.reason}; licence unknown.${cropNote ? ` ${cropNote}.` : ''}`, 300, 'Meme card matched; licence unknown.');
        pushNote(`Point ${pointIndex}: ${point.cardNote}`);
        sourcedCount += 1;
        lastError = '';
        break;
      } catch (err) {
        lastError = err84(err);
      }
    }
    if (lastError) {
      point.cardNote = `Meme card download failed (${lastError}) — card slot left to the scene visual.`;
      pushNote(`Point ${pointIndex}: ${point.cardNote}`);
    }
  }
  for (const note of downloadBudget.consumeNotes().slice(0, 16)) pushNote(note);
  return { notes, sourcedCount };
}

/* ------------------------------------------------------------------ */
/* Blank-panel crop (batch 13C)                                        */
/* ------------------------------------------------------------------ */

/**
 * B11-live defect: the Drake Hotline Bling card rendered half-white
 * over the premise scene. The template is square — Drake panels on
 * the left half, blank white text area on the right — and the card
 * slot centre-crops to 4:3, keeping most of the white panel. Several
 * Imgflip templates share this shape (image + blank caption panel).
 *
 * Fix at sourcing time so server render AND Studio preview (same
 * asset file) both show the picture, not the blank panel: detect a
 * near-white blank run of columns/rows at an edge of a downscaled
 * grayscale read and crop it off the downloaded file. Pure region
 * detection is separated from the ffmpeg wiring for tests. Only an
 * edge panel >=20% of the dimension is cropped, and only when at
 * least 30% of the picture remains — a mostly-white image is left
 * alone rather than cropped to a sliver. Licence status unchanged
 * (still licence unknown); cropping is presentation, not provenance.
 */
export interface BlankPanelCrop {
  /** Fractions of width/height to keep. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Which edge panels were removed, for disclosure. */
  removed: string[];
}

export function blankPanelCropRegion(
  gray: Uint8Array,
  width: number,
  height: number
): BlankPanelCrop | null {
  if (!Number.isInteger(width) || !Number.isInteger(height)
    || width < 8 || height < 8 || width > 4096 || height > 4096
    || !(gray instanceof Uint8Array) || gray.length < width * height) return null;
  const BLANK_PIXEL = 248;
  const BLANK_SHARE = 0.98;
  const colBlank = (x: number): boolean => {
    let blank = 0;
    for (let y = 0; y < height; y++) if (gray[y * width + x] >= BLANK_PIXEL) blank++;
    return blank / height >= BLANK_SHARE;
  };
  const rowBlank = (y: number): boolean => {
    let blank = 0;
    for (let x = 0; x < width; x++) if (gray[y * width + x] >= BLANK_PIXEL) blank++;
    return blank / width >= BLANK_SHARE;
  };
  let left = 0;
  while (left < width && colBlank(left)) left++;
  let right = 0;
  while (right < width - left && colBlank(width - 1 - right)) right++;
  let top = 0;
  while (top < height && rowBlank(top)) top++;
  let bottom = 0;
  while (bottom < height - top && rowBlank(height - 1 - bottom)) bottom++;

  const removed: string[] = [];
  let x0 = 0;
  let x1 = width;
  let y0 = 0;
  let y1 = height;
  const MIN_PANEL = 0.2;
  const MIN_REMAIN = 0.3;
  if (left / width >= MIN_PANEL && (width - left) / width >= MIN_REMAIN) {
    x0 = left;
    removed.push(`left blank panel ${Math.round((left / width) * 100)}%`);
  }
  if (right / width >= MIN_PANEL && (x1 - x0 - right) / width >= MIN_REMAIN) {
    x1 -= right;
    removed.push(`right blank panel ${Math.round((right / width) * 100)}%`);
  }
  if (top / height >= MIN_PANEL && (height - top) / height >= MIN_REMAIN) {
    y0 = top;
    removed.push(`top blank panel ${Math.round((top / height) * 100)}%`);
  }
  if (bottom / height >= MIN_PANEL && (y1 - y0 - bottom) / height >= MIN_REMAIN) {
    y1 -= bottom;
    removed.push(`bottom blank panel ${Math.round((bottom / height) * 100)}%`);
  }
  if (!removed.length) return null;
  return {
    x: x0 / width,
    y: y0 / height,
    w: (x1 - x0) / width,
    h: (y1 - y0) / height,
    removed,
  };
}

function execFileAsync(
  file: string,
  args: string[],
  timeoutMs: number
): Promise<{ stdout: Buffer }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, encoding: 'buffer' },
      (err, stdout) => (err ? reject(err) : resolve({ stdout: stdout as Buffer }))
    );
  });
}

/**
 * Best-effort blank-panel crop of a downloaded card file in place.
 * Returns a disclosure note when a panel was cropped, null when the
 * image has no blank edge panel or ffmpeg is unavailable (the card
 * then renders as before — never a failed sourcing).
 */
export async function cropMemeCardBlankPanel(
  filePath: string,
  timeoutMs = 10_000
): Promise<string | null> {
  // Batch 84: dash/URL paths never reach ffprobe/ffmpeg; timeout
  // and probe dims are bounded before any subprocess runs.
  if (!isSafeLocalStagedPath(filePath)) return null;
  const timeout = typeof timeoutMs === 'number' && Number.isFinite(timeoutMs)
    ? Math.min(30_000, Math.max(500, timeoutMs)) : 10_000;
  const SAMPLE_W = 64;
  try {
    const probe = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', filePath],
      timeout
    );
    const [srcW, srcH] = probe.stdout.toString('utf8').trim().slice(0, 64)
      .split(',').map(Number);
    if (!Number.isInteger(srcW) || !Number.isInteger(srcH)
      || srcW < 8 || srcH < 8 || srcW > 10_000 || srcH > 10_000) return null;
    const sampleH = Math.min(512, Math.max(8, Math.round((SAMPLE_W * srcH) / srcW)));
    const raw = await execFileAsync(
      'ffmpeg',
      ['-v', 'error', '-i', filePath, '-vf', `scale=${SAMPLE_W}:${sampleH},format=gray`, '-f', 'rawvideo', '-'],
      timeout
    );
    const region = blankPanelCropRegion(
      new Uint8Array(raw.stdout),
      SAMPLE_W,
      sampleH
    );
    if (!region) return null;
    const cropW = Math.max(2, Math.floor(srcW * region.w));
    const cropH = Math.max(2, Math.floor(srcH * region.h));
    const cropX = Math.floor(srcW * region.x);
    const cropY = Math.floor(srcH * region.y);
    if (cropX + cropW > srcW || cropY + cropH > srcH) return null;
    const tmpPath = `${filePath}.crop${path.extname(filePath) || '.jpg'}`;
    if (!isSafeLocalStagedPath(tmpPath)) return null;
    await execFileAsync(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', filePath, '-vf', `crop=${cropW}:${cropH}:${cropX}:${cropY}`, tmpPath],
      timeout
    );
    if (!fs.existsSync(tmpPath) || fs.statSync(tmpPath).size === 0) {
      try { fs.rmSync(tmpPath, { force: true }); } catch { /* best effort */ }
      return null;
    }
    fs.renameSync(tmpPath, filePath);
    return `blank template panel cropped (${region.removed.join(', ')}) so the card shows the picture, not white space`;
  } catch {
    return null;
  }
}
