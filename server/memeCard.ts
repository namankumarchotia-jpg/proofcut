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
 */
import fs from 'fs';
import path from 'path';
import type { AssetProvenance, CreatorWorkspace } from '../src/types/studio';
import type { RapidListPoint } from '../src/lib/rapidListFormat';
import { downloadAndCacheStockAsset, type StockCandidate } from './stockMedia';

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
    const parsed = JSON.parse(fs.readFileSync(cacheFilePath(), 'utf8')) as MemeCacheFile;
    if (parsed && Array.isArray(parsed.memes) && typeof parsed.cachedAt === 'number') {
      return parsed;
    }
  } catch {
    // missing/corrupt cache — refetch cleanly
  }
  return null;
}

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
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now()
): Promise<MemeTemplate[]> {
  if (memCache && now - memCache.cachedAt < CACHE_TTL_MS) return memCache.memes;
  const disk = readDiskCache();
  if (disk && now - disk.cachedAt < CACHE_TTL_MS) {
    memCache = disk;
    return disk.memes;
  }
  try {
    const resp = await fetchImpl(IMGFLIP_MEMES_URL, {
      headers: { 'User-Agent': 'creator-studio-local/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) return disk?.memes ?? [];
    const data = (await resp.json()) as {
      success?: boolean;
      data?: { memes?: Array<{ id?: string; name?: string; url?: string; width?: number; height?: number }> };
    };
    const memes: MemeTemplate[] = (data.data?.memes ?? [])
      .filter((m) => m.id && m.name && m.url)
      .map((m) => ({
        id: String(m.id),
        name: String(m.name).trim(),
        url: String(m.url),
        width: Number(m.width) || 0,
        height: Number(m.height) || 0,
      }));
    if (!memes.length) return disk?.memes ?? [];
    memCache = { cachedAt: now, memes };
    writeDiskCache(memCache);
    return memes;
  } catch {
    return disk?.memes ?? [];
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
export function detectMemeIntents(point: MemePointText): MemeIntentScore[] {
  const fields: Array<[string, number]> = [
    [point.label ?? '', 3],
    [point.spokenLine ?? '', 2],
    [point.visualQuery ?? '', 1],
  ];
  const scores: MemeIntentScore[] = [];
  for (const def of MEME_INTENTS) {
    let score = 0;
    for (const [text, fieldWeight] of fields) {
      if (!text.trim()) continue;
      for (const c of def.cues) {
        if (c.pattern.test(text)) score += fieldWeight * c.weight;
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
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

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
  const cacheKey = hashKey(
    `${point.label ?? ''}\n${point.spokenLine ?? ''}\n${point.visualQuery ?? ''}\n${memes.map((m) => m.id).join(',')}`
  );
  const cached = selectionCache.get(cacheKey);
  if (cached) return cached.slice(0, limit);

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
    const nameScore =
      tokens(template.name).filter((t) => pointTokens.has(t) && !NAME_STOPWORDS.has(t)).length *
      NAME_TOKEN_SCORE;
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
  selectionCache.set(cacheKey, selections);
  return selections.slice(0, limit);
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
  return rankMemeTemplatesForPoint(memes, { label: query }, limit).map((s) => s.template);
}

export function memeTemplateToCandidate(meme: MemeTemplate): StockCandidate {
  return {
    id: `imgflip-${meme.id}`,
    title: meme.name,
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
}): Promise<{ notes: string[]; sourcedCount: number }> {
  const { workspace, points } = params;
  const notes: string[] = [];
  const memes = await fetchImgflipMemes(params.fetchImpl);
  if (!memes.length) {
    notes.push(
      'Meme card lane: Imgflip template catalogue unavailable (keyless fetch failed and no cache) — card slots fall back to scene visuals.'
    );
    return { notes, sourcedCount: 0 };
  }

  const usedUrls = new Set<string>();
  let sourcedCount = 0;
  for (const point of points) {
    if (point.kind === 'cta') continue;
    // Meaning first: label + spoken line carry the intent; the visual
    // query (scene nouns) is only the weakest signal.
    const ranked = rankMemeTemplatesForPoint(memes, point, 8).filter(
      (s) => !usedUrls.has(s.template.url)
    );
    if (!ranked.length) {
      point.cardNote = `No Imgflip template matches the point's intent ("${point.label || point.visualQuery}") — card slot left to the scene visual.`;
      notes.push(`Point ${point.index}: ${point.cardNote}`);
      continue;
    }
    let lastError = '';
    for (const selection of ranked.slice(0, 3)) {
      const meme = selection.template;
      try {
        const asset: AssetProvenance = await downloadAndCacheStockAsset({
          creatorId: workspace.id,
          candidate: memeTemplateToCandidate(meme),
          sceneNumber: point.index,
          origin: 'third_party_reference',
        });
        workspace.materials.unshift(asset);
        usedUrls.add(meme.url);
        point.cardAssetId = asset.id;
        point.cardSource = `Imgflip Meme (${meme.name})`;
        point.cardLicence = 'licence unknown';
        point.cardNote = `Meme card "${meme.name}" matched by ${selection.reason}; licence unknown.`;
        notes.push(`Point ${point.index}: ${point.cardNote}`);
        sourcedCount += 1;
        lastError = '';
        break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'download failed';
      }
    }
    if (lastError) {
      point.cardNote = `Meme card download failed (${lastError}) — card slot left to the scene visual.`;
      notes.push(`Point ${point.index}: ${point.cardNote}`);
    }
  }
  return { notes, sourcedCount };
}
