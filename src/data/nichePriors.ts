/**
 * ML niche pacing priors (12 Dec 2026).
 *
 * Generated from ~/workspace/proofcut-ml-library/niche-aggregates.json
 * (Track B aggregation of Gemini-analysed reference videos). Only niches at
 * n>=3 are included — 18 of 30. Niches below n=3 contribute nothing here:
 * a prior built on one or two videos would be a guess wearing a lab coat.
 *
 * Confidence caveat that applies to every prior: n=3 from a single master
 * creator measures that creator's style, not a niche law. Medians are
 * priors for planning and sanity checks, never hard gates. Format mix
 * matters too — several niches mix Shorts with long-form videos, which
 * inflates shot-length spread (see the cuts/min ranges).
 *
 * Recurring transitions/effects are exact-string per-video counts from the
 * aggregation (normalised lowercase/whitespace). Exact-string matching
 * undercounts synonyms ("zoom punch-in" vs "zoom punch-ins" count
 * separately), so treat counts as lower bounds on recurrence, and prefer
 * entries with count>=2 when prompting.
 *
 * This module is data + pure helpers only. It is deliberately NOT wired
 * into brainRules/pipeline yet — the coordinator owns that wiring
 * (suggested points: brain prompt assembly via nichePriorPromptBlock,
 * cadence profile selection via pacingPriorForCadence, and a pacing
 * sanity audit comparing planned shot length against the prior median
 * and SHOT_GENERAL_PRIOR).
 */

export interface RecurringPatternCount {
  value: string;
  /** Videos (of n) in which this exact string appeared. */
  count: number;
}

export interface NichePrior {
  slug: string;
  niche: string;
  /** The single master creator analysed for this niche (n=3 of their videos). */
  creator: string;
  /** Analysed videos behind this prior. Always >= 3 in this table. */
  n: number;
  /** Median of per-video average shot length, seconds. */
  medianAvgShotSec: number;
  /** Median cuts per minute across the analysed videos. */
  medianCutsPerMinute: number;
  /** [min, max] cuts per minute across the analysed videos. */
  cutsPerMinuteRange: [number, number];
  pacingCounts: Record<string, number>;
  musicSyncCounts: Record<string, number>;
  recurringTransitions: RecurringPatternCount[];
  recurringEffects: RecurringPatternCount[];
  /** YouTube video IDs analysed for this prior, in aggregation order. */
  sourceVideoIds: string[];
}

/**
 * General short-form pacing prior from published aggregate statistics only:
 * Zhu, W. et al. (2023). AutoShot: A Short Video Dataset and State-of-the-Art
 * Shot Boundary Detection. CVPR Workshops 2023, pp. 2238-2247.
 * arXiv:2304.06116.
 *
 * Licence honesty: the SHOT dataset's own licence is unclear (the repo's
 * MIT licence covers code; no dataset terms were found, and the videos are
 * third-party platform content). Do NOT use SHOT data commercially — no
 * downloading, redistributing, or training on it. This constant cites only
 * aggregate statistics published in the paper, with attribution. It is a
 * general prior with no niche labels: it must never count toward any
 * niche n, never override a niche prior, and never be described as
 * training data.
 */
export const SHOT_GENERAL_PRIOR = {
  meanShotSec: 2.59,
  /** Most shots fall within ~5s (published, test set). */
  typicalShotCeilingSec: 5,
  /** Derived range; the paper's published averages do not reconcile to a point value. */
  cutsPerMinuteRange: [19, 23] as [number, number],
  source:
    'Zhu, W. et al. (2023). AutoShot: A Short Video Dataset and State-of-the-Art Shot Boundary Detection. CVPR Workshops 2023, pp. 2238-2247. arXiv:2304.06116 — published aggregate statistics only',
  licenceNote:
    'SHOT dataset licence unclear; do not use SHOT data commercially. Published aggregate stats cited with attribution only; not niche data and never counted in any niche n.',
} as const;

/** 18 niches at n>=3, generated from niche-aggregates.json (values exact). */
export const NICHE_PRIORS: NichePrior[] = [
  {
    slug: "personal-finance-investing",
    niche: "Personal Finance & Investing",
    creator: "Vivian Tu (Your Rich BFF)",
    n: 3,
    medianAvgShotSec: 3.68,
    medianCutsPerMinute: 14.8,
    cutsPerMinuteRange: [3.82, 21.6],
    pacingCounts: {"medium": 2, "slow": 1},
    musicSyncCounts: {"off-beat": 2, "on-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "zoom cut", "count": 1}],
    recurringEffects: [{"value": "branded graphic overlays", "count": 1}, {"value": "image pop-up overlay", "count": 1}, {"value": "lower third titles", "count": 1}, {"value": "on-screen text labels", "count": 1}, {"value": "relevant stock footage overlays", "count": 1}, {"value": "split screen double role clone effect", "count": 1}, {"value": "static end card graphic", "count": 1}, {"value": "zoom punch-in", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["WctCImE-5rk", "hSwS0KUmN0I", "sq5JbJNlS0M"],
  },
  {
    slug: "food-quick-recipes",
    niche: "Food & Quick Recipes",
    creator: "Nick DiGiovanni",
    n: 3,
    medianAvgShotSec: 1.2,
    medianCutsPerMinute: 50,
    cutsPerMinuteRange: [42.2, 60],
    pacingCounts: {"fast": 3},
    musicSyncCounts: {"on-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "zoom cut", "count": 1}, {"value": "zoom punch-in", "count": 1}],
    recurringEffects: [{"value": "fast-motion cutting shots", "count": 1}, {"value": "flag progress bar overlay", "count": 1}, {"value": "motion-tracked progress icons", "count": 1}, {"value": "on-screen progress bar", "count": 1}, {"value": "overlay graphics", "count": 1}, {"value": "pixelation blur for suspense", "count": 1}, {"value": "sound effect synchronization", "count": 1}, {"value": "sound effects sync", "count": 1}, {"value": "zoom punch-in", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["8nlWfe0Ja7k", "mJEv9rk5Uqw", "wfTISOEGVqQ"],
  },
  {
    slug: "beauty-skincare",
    niche: "Beauty & Skincare",
    creator: "Huda Kattan (Huda Beauty)",
    n: 3,
    medianAvgShotSec: 2.6,
    medianCutsPerMinute: 23.0,
    cutsPerMinuteRange: [14.2, 48],
    pacingCounts: {"fast": 1, "medium": 1, "slow": 1},
    musicSyncCounts: {"on-beat": 1, "off-beat": 2},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "color wipe", "count": 1}, {"value": "crossfade", "count": 1}, {"value": "zoom cut", "count": 1}],
    recurringEffects: [{"value": "zoom punch-in", "count": 2}, {"value": "extreme close-up", "count": 1}, {"value": "graphic thermometer overlay", "count": 1}, {"value": "picture-in-picture social media comments", "count": 1}, {"value": "speed ramping", "count": 1}, {"value": "split-screen before/after comparisons", "count": 1}, {"value": "studio ring lighting", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["3qyPXUFD8ew", "Ps-HlfBVfuU", "i564Y8UnSbE"],
  },
  {
    slug: "fashion-styling",
    niche: "Fashion & Styling",
    creator: "Chiara Ferragni",
    n: 3,
    medianAvgShotSec: 4.7,
    medianCutsPerMinute: 12.8,
    cutsPerMinuteRange: [3.85, 23.1],
    pacingCounts: {"slow": 1, "medium": 2},
    musicSyncCounts: {"off-beat": 1, "on-beat": 2},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "whip pan", "count": 1}, {"value": "white flash", "count": 1}],
    recurringEffects: [{"value": "zoom punch-in", "count": 2}, {"value": "bokeh", "count": 1}, {"value": "handheld camera movement", "count": 1}, {"value": "handheld pan", "count": 1}, {"value": "light leaks", "count": 1}, {"value": "shallow depth of field", "count": 1}, {"value": "slow zoom", "count": 1}],
    sourceVideoIds: ["HQUTcgbICpM", "KXbQ6CGG-hw", "jFkbmxgqvak"],
  },
  {
    slug: "travel-destinations",
    niche: "Travel & Destinations",
    creator: "Murad Osmann",
    n: 3,
    medianAvgShotSec: 1.9,
    medianCutsPerMinute: 31.5,
    cutsPerMinuteRange: [17.1, 45],
    pacingCounts: {"fast": 2, "medium": 1},
    musicSyncCounts: {"on-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "jump cut", "count": 1}, {"value": "match cut", "count": 1}],
    recurringEffects: [{"value": "slow motion", "count": 2}, {"value": "drone aerials", "count": 1}, {"value": "handheld camera movement", "count": 1}, {"value": "rhythmic repetition", "count": 1}, {"value": "speed ramping", "count": 1}, {"value": "stop-motion style montage", "count": 1}, {"value": "underwater cinematography", "count": 1}],
    sourceVideoIds: ["bUqeZPpjIb0", "lwReWlXl2Eo", "o4q_QBdUxW0"],
  },
  {
    slug: "self-improvement-motivation",
    niche: "Self-Improvement & Motivation",
    creator: "Jay Shetty",
    n: 3,
    medianAvgShotSec: 8.0,
    medianCutsPerMinute: 6.0,
    cutsPerMinuteRange: [5.2, 16.2],
    pacingCounts: {"medium": 1, "slow": 2},
    musicSyncCounts: {"off-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "zoom cut", "count": 1}, {"value": "zoom punch-in", "count": 1}, {"value": "zoom punch-out", "count": 1}],
    recurringEffects: [{"value": "color grading for warm skin tones", "count": 1}, {"value": "dynamic punch-in for emphasis", "count": 1}, {"value": "ken burns slow zoom", "count": 1}, {"value": "multi-camera switching", "count": 1}, {"value": "zoom punch-in", "count": 1}, {"value": "zoom punch-out", "count": 1}],
    sourceVideoIds: ["3CwWIiyytSQ", "Ga1sYKQ7BzA", "KOmoW4xdnbo"],
  },
  {
    slug: "comedy-sketch",
    niche: "Comedy & Sketch",
    creator: "Khaby Lame",
    n: 3,
    medianAvgShotSec: 4.5,
    medianCutsPerMinute: 11.1,
    cutsPerMinuteRange: [1.03, 13.7],
    pacingCounts: {"slow": 2, "medium": 1},
    musicSyncCounts: {"on-beat": 1, "off-beat": 2},
    recurringTransitions: [{"value": "hard cut", "count": 3}],
    recurringEffects: [{"value": "digital zoom-in", "count": 1}],
    sourceVideoIds: ["EdYITBycizU", "YQAweIj8lWs", "gl5IyDR9s5U"],
  },
  {
    slug: "dating-relationships",
    niche: "Dating & Relationships",
    creator: "Matthew Hussey",
    n: 3,
    medianAvgShotSec: 5.2,
    medianCutsPerMinute: 9.23,
    cutsPerMinuteRange: [7.06, 31],
    pacingCounts: {"slow": 2, "fast": 1},
    musicSyncCounts: {"off-beat": 2, "on-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "crossfade", "count": 1}, {"value": "zoom cut", "count": 1}],
    recurringEffects: [{"value": "2d character animation overlays", "count": 1}, {"value": "digital zoom punch-in", "count": 1}, {"value": "dynamic split-screen", "count": 1}, {"value": "screen-recorded ui simulation", "count": 1}, {"value": "split-screen layout", "count": 1}, {"value": "stock footage overlays", "count": 1}, {"value": "zoom punch-in", "count": 1}],
    sourceVideoIds: ["XuRIk-t_sLo", "_RPT8lZbRJQ", "tIw1G-C-Iww"],
  },
  {
    slug: "pets-animals",
    niche: "Pets & Animals",
    creator: "Jiffpom",
    n: 3,
    medianAvgShotSec: 7.5,
    medianCutsPerMinute: 4,
    cutsPerMinuteRange: [0, 24],
    pacingCounts: {"slow": 2, "medium": 1},
    musicSyncCounts: {"off-beat": 2, "on-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 2}],
    recurringEffects: [{"value": "zoom punch-in", "count": 1}],
    sourceVideoIds: ["VtepSb_2fCY", "XBvhlMLoFrs", "eq59IWfCCRU"],
  },
  {
    slug: "sports-athletics",
    niche: "Sports & Athletics",
    creator: "Dude Perfect",
    n: 3,
    medianAvgShotSec: 1.7,
    medianCutsPerMinute: 34,
    cutsPerMinuteRange: [0.0, 37.5],
    pacingCounts: {"fast": 2, "slow": 1},
    musicSyncCounts: {"on-beat": 2, "off-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 2}, {"value": "glitch transition", "count": 1}, {"value": "snap zoom", "count": 1}],
    recurringEffects: [{"value": "cutout player portrait overlay", "count": 1}, {"value": "digital distortion", "count": 1}, {"value": "motion blur", "count": 1}, {"value": "on-screen score counter graphics", "count": 1}, {"value": "score counter overlays", "count": 1}, {"value": "sound effect overlays", "count": 1}, {"value": "split-screen", "count": 1}, {"value": "zoom punch-in", "count": 1}],
    sourceVideoIds: ["A2FsgKoGD04", "QlWWjFoFDYs", "5q5NKRCNsb4"],
  },
  {
    slug: "gaming",
    niche: "Gaming",
    creator: "IShowSpeed (Darren Watkins Jr.)",
    n: 3,
    medianAvgShotSec: 3,
    medianCutsPerMinute: 18.2,
    cutsPerMinuteRange: [7.5, 27.2],
    pacingCounts: {"medium": 2, "slow": 1},
    musicSyncCounts: {"off-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}],
    recurringEffects: [{"value": "handheld camera shake", "count": 2}, {"value": "zoom punch-in", "count": 2}, {"value": "slow zoom", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["1wzzrOvl_Jg", "kVk_Nwca6Wk", "uz4kL66Iwa0"],
  },
  {
    slug: "education-learning",
    niche: "Education & Learning",
    creator: "Ali Abdaal",
    n: 3,
    medianAvgShotSec: 2.5,
    medianCutsPerMinute: 23.3,
    cutsPerMinuteRange: [12.8, 24],
    pacingCounts: {"medium": 2, "slow": 1},
    musicSyncCounts: {"off-beat": 2, "on-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "overlap transition", "count": 1}, {"value": "overlay", "count": 1}, {"value": "punch-in", "count": 1}, {"value": "zoom cut", "count": 1}, {"value": "zoom punch-in", "count": 1}],
    recurringEffects: [{"value": "animated diagram lines", "count": 1}, {"value": "digital ui pop-ups", "count": 1}, {"value": "dynamic text overlays", "count": 1}, {"value": "film grain on b-roll", "count": 1}, {"value": "floating app icons", "count": 1}, {"value": "green screen / transparency", "count": 1}, {"value": "hand-drawn animation", "count": 1}, {"value": "image grid overlays", "count": 1}, {"value": "ken burns on images", "count": 1}, {"value": "motion graphic book covers", "count": 1}, {"value": "paper texture background", "count": 1}, {"value": "picture-in-picture", "count": 1}, {"value": "zoom punch-in", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["76yqErAib5g", "WXnioZZVXtA", "eUYtuFidDy8"],
  },
  {
    slug: "science-fun-facts",
    niche: "Science & Fun Facts",
    creator: "Mark Rober",
    n: 3,
    medianAvgShotSec: 1.25,
    medianCutsPerMinute: 48,
    cutsPerMinuteRange: [24, 50.0],
    pacingCounts: {"fast": 2, "medium": 1},
    musicSyncCounts: {"on-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "zoom cut", "count": 2}, {"value": "fades", "count": 1}, {"value": "rewind glitch", "count": 1}, {"value": "split-screen", "count": 1}],
    recurringEffects: [{"value": "audio-synced impact graphics", "count": 1}, {"value": "color-coded frame highlights", "count": 1}, {"value": "digital overlays (x and o markers)", "count": 1}, {"value": "digital rewind effect", "count": 1}, {"value": "ken burns zoom on photos", "count": 1}, {"value": "night vision", "count": 1}, {"value": "on-screen score graphics", "count": 1}, {"value": "red circle overlays", "count": 1}, {"value": "red tracking arrow", "count": 1}, {"value": "slow motion", "count": 1}, {"value": "split-screen grid", "count": 1}, {"value": "zoom punch-in", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["AzNj9WTq_aY", "JqVtNEQJQaY", "xoxhDk-hwuo"],
  },
  {
    slug: "cars-automotive",
    niche: "Cars & Automotive",
    creator: "Supercar Blondie (Alex Hirschi)",
    n: 3,
    medianAvgShotSec: 5.9,
    medianCutsPerMinute: 10.1,
    cutsPerMinuteRange: [5.22, 13.5],
    pacingCounts: {"medium": 2, "slow": 1},
    musicSyncCounts: {"on-beat": 1, "off-beat": 2},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "digital slide", "count": 1}, {"value": "light leak", "count": 1}],
    recurringEffects: [{"value": "3d render overlays", "count": 1}, {"value": "fast-cut cinematic montages", "count": 1}, {"value": "ken burns slow zoom", "count": 1}, {"value": "mechanical motion emphasis", "count": 1}, {"value": "motion graphics callouts", "count": 1}, {"value": "picture-in-picture comparisons", "count": 1}, {"value": "zoom punch-ins", "count": 1}],
    sourceVideoIds: ["6mdwWB9shMM", "O-vccak2uzQ", "fZgEzDiR2qE"],
  },
  {
    slug: "home-interior-diy",
    niche: "Home & Interior / DIY",
    creator: "Shea McGee (Studio McGee)",
    n: 3,
    medianAvgShotSec: 1.5,
    medianCutsPerMinute: 40,
    cutsPerMinuteRange: [16.7, 56.25],
    pacingCounts: {"medium": 1, "fast": 2},
    musicSyncCounts: {"off-beat": 2, "on-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "crossfade", "count": 1}],
    recurringEffects: [{"value": "ken burns slow zoom", "count": 2}, {"value": "zoom punch-in", "count": 2}, {"value": "before and after comparisons", "count": 1}, {"value": "on-screen product graphic cards", "count": 1}, {"value": "split-screen", "count": 1}],
    sourceVideoIds: ["BT2ARyMGTPY", "QkFI-NDnRak", "vst1ykg6HYE"],
  },
  {
    slug: "career-corporate-life",
    niche: "Career & Corporate Life",
    creator: "Corporate Natalie",
    n: 3,
    medianAvgShotSec: 3.94,
    medianCutsPerMinute: 13.5,
    cutsPerMinuteRange: [11.6, 24.7],
    pacingCounts: {"medium": 2, "slow": 1},
    musicSyncCounts: {"off-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}],
    recurringEffects: [{"value": "zoom punch-in", "count": 1}],
    sourceVideoIds: ["NRI4OsU9g7s", "dUwq6TmD8LY", "vp6GQXPpQyI"],
  },
  {
    slug: "spirituality-faith",
    niche: "Spirituality & Faith",
    creator: "Gaur Gopal Das",
    n: 3,
    medianAvgShotSec: 3.2,
    medianCutsPerMinute: 18.6,
    cutsPerMinuteRange: [13.1, 27.9],
    pacingCounts: {"medium": 2, "slow": 1},
    musicSyncCounts: {"off-beat": 3},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "fade to black", "count": 1}, {"value": "split screen cut", "count": 1}],
    recurringEffects: [{"value": "zoom punch-in", "count": 3}, {"value": "animated flowchart graphic", "count": 1}, {"value": "b-roll overlays", "count": 1}, {"value": "background blur on text slides", "count": 1}, {"value": "color grading", "count": 1}, {"value": "multi-camera cuts", "count": 1}, {"value": "split screen layout", "count": 1}],
    sourceVideoIds: ["4ggy3GX9HTM", "cyaFMYWA0Qk", "clmFWDE9NUs"],
  },
  {
    slug: "luxury-wealth-display",
    niche: "Luxury & Wealth Display",
    creator: "Olivia Palermo",
    n: 3,
    medianAvgShotSec: 3.2,
    medianCutsPerMinute: 18.7,
    cutsPerMinuteRange: [14.9, 64],
    pacingCounts: {"medium": 2, "fast": 1},
    musicSyncCounts: {"off-beat": 2, "on-beat": 1},
    recurringTransitions: [{"value": "hard cut", "count": 3}, {"value": "blur pan", "count": 1}, {"value": "fade to black", "count": 1}],
    recurringEffects: [{"value": "b&w filter", "count": 1}, {"value": "black and white color grade", "count": 1}, {"value": "chapter cards", "count": 1}, {"value": "mirror effect", "count": 1}, {"value": "motion blur transition", "count": 1}, {"value": "slow motion", "count": 1}, {"value": "split screen", "count": 1}, {"value": "split-screen outro", "count": 1}, {"value": "text overlays", "count": 1}],
    sourceVideoIds: ["4dewVn5ggq0", "MrgTfzp51Sw", "WzIr8p42Wm0"],
  },
];

const STOP_WORDS = new Set([
  'and', 'the', 'for', 'with', 'your', 'you', 'how', 'what', 'why', 'tips',
  'video', 'videos', 'reel', 'reels', 'short', 'shorts', 'content', 'creator',
]);

/**
 * Extra topic words that should resolve to a niche even though they do not
 * appear in the slug/niche name. Kept small and unambiguous on purpose: a
 * wrong prior is worse than no prior.
 */
const NICHE_SYNONYMS: Record<string, string[]> = {
  'personal-finance-investing': ['finance', 'money', 'investing', 'investment', 'stocks', 'budget', 'savings', 'wealth-building'],
  'food-quick-recipes': ['food', 'recipe', 'recipes', 'cooking', 'chef', 'kitchen', 'meal'],
  'beauty-skincare': ['beauty', 'skincare', 'makeup', 'cosmetics'],
  'fashion-styling': ['fashion', 'outfit', 'style', 'clothing', 'ootd'],
  'travel-destinations': ['travel', 'trip', 'destination', 'tourism', 'vacation'],
  'self-improvement-motivation': ['motivation', 'self-improvement', 'mindset', 'habits', 'productivity'],
  'comedy-sketch': ['comedy', 'funny', 'sketch', 'humour', 'humor'],
  'dating-relationships': ['dating', 'relationship', 'relationships', 'love'],
  'pets-animals': ['pets', 'pet', 'dog', 'cat', 'animals'],
  'sports-athletics': ['sports', 'sport', 'athlete', 'athletics', 'trick-shot'],
  gaming: ['gaming', 'game', 'games', 'streamer', 'esports'],
  'education-learning': ['education', 'learning', 'study', 'teaching', 'tutorial', 'explainer'],
  'science-fun-facts': ['science', 'facts', 'experiment', 'experiments', 'physics'],
  'cars-automotive': ['cars', 'car', 'automotive', 'supercar', 'vehicle'],
  'home-interior-diy': ['home', 'interior', 'diy', 'renovation', 'decor'],
  'career-corporate-life': ['career', 'corporate', 'office', 'workplace', 'job'],
  'spirituality-faith': ['spirituality', 'faith', 'spiritual', 'meditation', 'mindfulness'],
  'luxury-wealth-display': ['luxury', 'wealth', 'rich', 'lifestyle-luxury'],
};

function tokenize(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

/**
 * Fuzzy lookup of a niche prior from a topic or niche string.
 * Matches exact slug first, then slug/niche token overlap plus a small
 * synonym table. Returns null when nothing matches confidently — callers
 * should fall back to SHOT_GENERAL_PRIOR, never to a guessed niche.
 */
export function lookupNichePrior(topicOrNiche: string): NichePrior | null {
  const raw = (topicOrNiche ?? '').trim().toLowerCase();
  if (!raw) return null;

  const exact = NICHE_PRIORS.find((p) => p.slug === raw || p.niche.toLowerCase() === raw);
  if (exact) return exact;

  const tokens = new Set(tokenize(raw));
  if (tokens.size === 0) return null;

  let best: NichePrior | null = null;
  let bestScore = 0;
  for (const prior of NICHE_PRIORS) {
    const slugTokens = new Set(prior.slug.split('-'));
    const nicheTokens = new Set(tokenize(prior.niche));
    const synonyms = new Set(NICHE_SYNONYMS[prior.slug] ?? []);
    let score = 0;
    for (const token of tokens) {
      if (slugTokens.has(token)) score += 3;
      else if (nicheTokens.has(token)) score += 2;
      else if (synonyms.has(token)) score += 2;
    }
    // Whole-phrase synonym (e.g. "self-improvement") inside the raw string.
    for (const synonym of synonyms) {
      if (synonym.includes('-') && raw.includes(synonym)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = prior;
    }
  }
  return bestScore >= 2 ? best : null;
}

/**
 * Prompt text describing a niche prior for the generation brain.
 * Always carries the honesty caveats: n, single-creator style (not niche
 * law), median as prior not gate, and the source creator's name.
 */
export function nichePriorPromptBlock(prior: NichePrior): string {
  const recurring = (items: RecurringPatternCount[]) =>
    items
      .filter((i) => i.count >= 2)
      .map((i) => `${i.value} (${i.count}/${prior.n})`)
      .join(', ');
  const transitions = recurring(prior.recurringTransitions);
  const effects = recurring(prior.recurringEffects);
  const lines = [
    `Niche pacing prior — ${prior.niche} (n=${prior.n}, source creator: ${prior.creator}).`,
    `This prior comes from n=${prior.n} analysed videos by a single creator (${prior.creator}); it describes that creator's style, not a niche law. Treat the medians as a prior to plan around, not a gate to pass or fail.`,
    `Median average shot length ~${prior.medianAvgShotSec}s; median ~${prior.medianCutsPerMinute} cuts/min (observed range ${prior.cutsPerMinuteRange[0]}–${prior.cutsPerMinuteRange[1]} cuts/min across the ${prior.n} videos, format mix included).`,
  ];
  if (transitions) lines.push(`Recurring transitions in the source videos: ${transitions}.`);
  if (effects) lines.push(`Recurring effects in the source videos: ${effects}.`);
  lines.push(
    'Deviate when the format or topic demands it, and say why; do not force this pacing onto a format it does not fit.'
  );
  return lines.join('\n');
}

export type CadenceProfileSuggestion = 'rapid' | 'explainer' | 'story' | 'cinematic';

export interface PacingPriorCadence {
  /** Suggested cadence profile id (matches brainRules CADENCE_PROFILES keys). */
  profile: CadenceProfileSuggestion;
  /** Suggested visual-change working interval, seconds. */
  minSec: number;
  maxSec: number;
  /** The prior median this suggestion was mapped from. */
  medianAvgShotSec: number;
  note: string;
}

/**
 * Maps a prior's median shot length to a suggested cadence interval,
 * aligned with the existing cadence profiles (rapid 1.2–1.6s, explainer
 * 2–3s, story 3–5s, cinematic 4–8s). Suggestion only: n=3 single-creator
 * prior, format choice still wins.
 */
export function pacingPriorForCadence(prior: NichePrior): PacingPriorCadence {
  const median = prior.medianAvgShotSec;
  const caveat = `Mapped from the ${prior.niche} prior median (${median}s, n=${prior.n}, ${prior.creator} style — a prior, not a gate).`;
  if (median <= 1.6) {
    return { profile: 'rapid', minSec: 1.2, maxSec: 1.6, medianAvgShotSec: median, note: caveat };
  }
  if (median <= 3) {
    return { profile: 'explainer', minSec: 2, maxSec: 3, medianAvgShotSec: median, note: caveat };
  }
  if (median <= 5) {
    return { profile: 'story', minSec: 3, maxSec: 5, medianAvgShotSec: median, note: caveat };
  }
  return { profile: 'cinematic', minSec: 4, maxSec: 8, medianAvgShotSec: median, note: caveat };
}
