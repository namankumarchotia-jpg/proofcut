import type { CaptionAnimationStyleId, KaraokeCaptionStyleId } from '../types/studio';
import { getDefaultCaptionAnimationForTheme } from './editingEffects';
import { buildTopicPromptSection } from './hookGuard';
import {
  THEME_PACKS,
  type CaptionStyleChoice,
  type CustomThemeInput,
  type ThemeId,
  type ThemePack,
} from './themeSystem';

export type DecisionRuleNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export interface DecisionRuleDefinition {
  ruleNumber: DecisionRuleNumber;
  shortName: string;
  condition: string;
  action: string;
  rationale: string;
}

/**
 * Exact 15 decision-usable rules distilled from report_0a923f2c.md.
 */
export const AUTO_THEME_DECISION_RULES: ReadonlyArray<DecisionRuleDefinition> = [
  {
    ruleNumber: 1,
    shortName: '1-Second Mute-Legible Hook',
    condition: 'When the seed audience is strangers (always, on Shorts/Reels/TikTok)',
    action: 'Open with a visual shock + a legible question + a promised payoff in 1 s, on mute',
    rationale: 'Swipe decision takes 0.3–3 s (13 ms visual recognition); frame 0, not the title, does the work.',
  },
  {
    ruleNumber: 2,
    shortName: 'Design for DM Sends',
    condition: 'When the goal is non-follower reach',
    action: 'Design for a DM send ("send this to the friend who…", relatable pain, useful checklist)',
    rationale: 'Sends per reach is Instagram/Reels’ top non-follower expansion signal.',
  },
  {
    ruleNumber: 3,
    shortName: 'Reference Asset for Saves',
    condition: 'When the goal is saves',
    action: 'Make a dense, reference-worthy asset in <30 s (Reels) / <15 s (TikTok)',
    rationale: 'Saves signal repeat utility and Reels weights saves above likes.',
  },
  {
    ruleNumber: 4,
    shortName: 'Short-Hit Niches (<15 s)',
    condition: 'When the niche is finance/business/beauty/sports/health',
    action: 'Default <15 s, one sharp idea, Hormozi-density captions',
    rationale: 'Virlo benchmark (70,787 videos): <15 s yields 1.56–1.86× performance in these niches.',
  },
  {
    ruleNumber: 5,
    shortName: 'Deep Niches (1–3 min + Micro-Payoffs)',
    condition: 'When the niche is education/real estate/pets/home-garden',
    action: 'Default 1–3 min with a micro-payoff every 10–15 s',
    rationale: 'These are the niches where 1–3 min outperforms on TikTok when retention stays punctuated.',
  },
  {
    ruleNumber: 6,
    shortName: 'Avoid 30–60 s Dead Zone on TikTok',
    condition: 'When the video is 30–60 s on TikTok',
    action: 'Either cut to <30 s or expand to a full 1–3 min story',
    rationale: '30–60 s is the worst-performing TikTok band (0.82×): too long for a quick hit, too short for a story.',
  },
  {
    ruleNumber: 7,
    shortName: 'High-Arousal Emotion Reframe',
    condition: 'When the emotion is sadness/contentment (low-arousal)',
    action: 'Reframe to awe, amusement, anger, anxiety, or add high practical value',
    rationale: 'Berger & Milkman: low-arousal emotions suppress sharing even when viewers like the video.',
  },
  {
    ruleNumber: 8,
    shortName: 'Trend Velocity Gate (0/24/72 h)',
    condition: 'When using a trending sound',
    action: 'Check velocity at 0/24/72 h; use only if posts AND views/post rise and <500k videos without big brands',
    rationale: 'Audio trends peak in 5–14 days and micro-trends die in ~48 h.',
  },
  {
    ruleNumber: 9,
    shortName: 'Seasonality 4–6 Week Lead',
    condition: 'When a seasonal moment is 4–6 weeks away (vs <1 week unshot)',
    action: 'At 4–6 weeks out, blend 70/30 evergreen + seasonal; if <1 week and unshot, skip',
    rationale: 'Seasonal search/feed demand ramps ahead of the date (Sep–Dec carries 55% of seasonal spikes).',
  },
  {
    ruleNumber: 10,
    shortName: 'Retention Drop Diagnosis',
    condition: 'When 3-s hold <60% or middle retention slopes down',
    action: 'Rewrite only the opening on <3-s drops; add pattern interrupts / micro-payoffs at steady drop seconds',
    rationale: 'An early cliff is a hook failure while a steady slope is a mid-video pacing failure.',
  },
  {
    ruleNumber: 11,
    shortName: 'Format-Dependent Pacing & Captions',
    condition: 'When format is talking-head vs storytime/transformation/ASMR',
    action: 'Talking-head: Hormozi captions (3 words, 0.8–1 s, weight-only) + cut on idea boundaries + ~4 s visual change; storytime/transformation/ASMR: hold 4–6 s+ shots without cutting the payoff',
    rationale: 'Pacing only helps when matched to format; frantic 1.4 s cuts hurt sensory payoff moments.',
  },
  {
    ruleNumber: 12,
    shortName: 'Seamless Loop vs Clean Payoff Ending',
    condition: 'When video is ≤15 s single-idea vs story/tutorial',
    action: '≤15 s single-idea: seamless loop (end = start, split sentence, bar-line music); story/tutorial: end cleanly at payoff',
    rationale: 'Earned loops lift AVD >100%, whereas forcing a loop onto a story feels like a cheap trick.',
  },
  {
    ruleNumber: 13,
    shortName: 'Trial Reels / Single-Variable Testing',
    condition: 'When testing a new theme or hook',
    action: 'Use Instagram Trial Reels or a small seed post, change one variable, compare against trials',
    rationale: 'Isolates non-follower seed response without disturbing follower graph expectations.',
  },
  {
    ruleNumber: 14,
    shortName: 'Clean Native Cross-Posting',
    condition: 'When distributing across platforms',
    action: 'Re-export clean (no watermark, ≥1080×1920) and re-cut first frame + caption per platform',
    rationale: 'Watermarks and identical byte-for-byte reposts receive colder starts.',
  },
  {
    ruleNumber: 15,
    shortName: 'Music Congruence First (Voice 100% / Music 5–10%)',
    condition: 'When choosing background music',
    action: 'Congruence first, trend second; keep voice at 100% and music at 5–10% (20–26 dB under voice); cut transitions on the beat',
    rationale: 'Systematic review (2026): music lifts shares via arousal + congruence; clashing trending audio breaks fluency.',
  },
];

export type AutoThemeGoal = 'reach_shares' | 'saves' | 'followers' | 'balanced';
export type AutoThemePlatform = 'multi' | 'instagram_reels' | 'tiktok' | 'youtube_shorts';
export type AutoThemeFormat =
  | 'auto'
  | 'talking_head'
  | 'storytime'
  | 'tutorial'
  | 'visual_process'
  | 'transformation';
export type AutoThemeEmotion = 'auto' | 'high_arousal' | 'low_arousal';
export type AutoThemeTrendStatus = 'none' | 'rising_early' | 'saturated_over_500k';
export type AutoThemeSeasonalTiming = 'none' | '4_to_6_weeks' | 'under_1_week_unshot';

export interface AutoThemeInput {
  topicOrNiche: string;
  goal?: AutoThemeGoal;
  platform?: AutoThemePlatform;
  format?: AutoThemeFormat;
  emotion?: AutoThemeEmotion;
  trendStatus?: AutoThemeTrendStatus;
  seasonalTiming?: AutoThemeSeasonalTiming;
}

export interface AutoThemeRuleCitation {
  ruleNumber: DecisionRuleNumber;
  ruleName: string;
  reason: string;
}

export interface AutoThemeHookSuggestion {
  archetype: string;
  firstFrameDirective: string;
  suggestedHookLine: string; // Now holds a hook-angle brief (direction for the LLM), NOT a finished hook line.
  muteLegibilityRule: string;
  ctaDirective: string;
  emotionFramingNote: string;
  reasons: AutoThemeRuleCitation[];
}

export interface AutoThemePacingSuggestion {
  pacingSecondsPerScene: number;
  targetLengthLabel: string;
  targetSecondsRange: string;
  patternInterruptEverySec: number | null;
  microPayoffIntervalSec: number | null;
  loopStrategy: 'seamless_loop' | 'clean_payoff_end';
  pacingDirective: string;
  reasons: AutoThemeRuleCitation[];
}

export interface AutoThemeCaptionSuggestion {
  karaokeStyle: KaraokeCaptionStyleId;
  themeCaptionChoice: CaptionStyleChoice;
  wordsPerScreen: string;
  swapCadenceSec: string;
  emphasisRule: string;
  safeZoneAndMuteRule: string;
  seoKeywordRule: string;
  reasons: AutoThemeRuleCitation[];
}

export interface AutoThemeMusicSuggestion {
  mood: string;
  strategyLabel: string;
  voiceMixPct: number;
  musicMixRangePct: string;
  duckingDb: string;
  beatSyncRule: string;
  trendGateNote: string;
  reasons: AutoThemeRuleCitation[];
}

export interface AutoThemeSuggestion {
  input: Required<AutoThemeInput>;
  themeId: ThemeId;
  themePack: ThemePack;
  themeReasons: AutoThemeRuleCitation[];
  hookStyle: AutoThemeHookSuggestion;
  pacing: AutoThemePacingSuggestion;
  captionRules: AutoThemeCaptionSuggestion;
  musicRules: AutoThemeMusicSuggestion;
  appliedRules: AutoThemeRuleCitation[];
  testingAndCrossPostNotes: AutoThemeRuleCitation[];
}

export interface AutoThemeRunSettings {
  themeId: ThemeId | 'custom' | null;
  hookStyle: string;
  hookStyleExemplars: string[];
  hookAngle: string;
  pacingSecondsPerScene: number;
  targetLengthLabel: string;
  loopStrategy: 'seamless_loop' | 'clean_payoff_end';
  karaokeStyle: KaraokeCaptionStyleId;
  captionAnimationDefault?: CaptionAnimationStyleId;
  captionRulesSummary: string;
  musicMood: string;
  musicMixNote: string;
  voiceMixPct: number;
  acceptedFromAutoTheme: boolean;
  sourceTopic: string;
  appliedRuleNumbers: DecisionRuleNumber[];
}

export interface StudioThemeWorkflowState {
  selectedThemeId: ThemeId | 'custom' | null;
  themeConfirmed: boolean;
  autoThemeAccepted: boolean;
  runSettings: AutoThemeRunSettings | null;
}

const RULE_MAP: Record<DecisionRuleNumber, DecisionRuleDefinition> = Object.fromEntries(
  AUTO_THEME_DECISION_RULES.map((r) => [r.ruleNumber, r])
) as Record<DecisionRuleNumber, DecisionRuleDefinition>;

function cite(ruleNumber: DecisionRuleNumber, reason: string): AutoThemeRuleCitation {
  return {
    ruleNumber,
    ruleName: RULE_MAP[ruleNumber].shortName,
    reason,
  };
}

interface ThemeMatchRule {
  themeId: ThemeId;
  strongKeywords: string[];
  mediumKeywords: string[];
  nicheCategory: 'short_hit_4' | 'deep_5' | 'mid_15_30' | 'sensory_visual';
}

const THEME_MATCH_RULES: ThemeMatchRule[] = [
  {
    themeId: 'dead_deeds',
    strongKeywords: [
      'dead deeds',
      'founder voice',
      'founder diary',
      '11pm',
      '11 pm',
      '12:30',
      'build in public',
      'building in public',
      'late night journal',
      'quiet honesty',
      'hostel silence',
    ],
    mediumKeywords: ['midnight', 'solo founder', 'late night', 'indie hacker', 'journal', 'honest diary'],
    nicheCategory: 'mid_15_30',
  },
  {
    themeId: 'true_crime',
    strongKeywords: [
      'true crime',
      'cold case',
      'unsolved mystery',
      'murder case',
      'disappearance',
      'forensic',
      'interrogation',
      'crime documentary',
    ],
    mediumKeywords: ['crime', 'unsolved', 'mystery', 'detective', 'investigation', 'documentary', 'missing', 'heist'],
    nicheCategory: 'deep_5',
  },
  {
    themeId: 'finance',
    strongKeywords: [
      'personal finance',
      'index fund',
      'investing',
      'stock market',
      'compound interest',
      'emergency fund',
      'tax saving',
      'side hustle',
      'wealth building',
      'financial literacy',
      'business model',
    ],
    mediumKeywords: [
      'finance',
      'money',
      'invest',
      'stock',
      'stocks',
      'etf',
      'inflation',
      'tax',
      'taxes',
      'budget',
      'salary',
      'credit',
      'debt',
      'business',
      'pricing',
      'roi',
      'crypto',
      'startup revenue',
    ],
    nicheCategory: 'short_hit_4',
  },
  {
    themeId: 'fitness',
    strongKeywords: [
      'strength training',
      'muscle hypertrophy',
      'fat loss',
      'gym workout',
      'home workout',
      'calisthenics',
      'marathon prep',
      'sports performance',
    ],
    mediumKeywords: [
      'fitness',
      'workout',
      'gym',
      'muscle',
      'cardio',
      'running',
      'protein',
      'squat',
      'deadlift',
      'mobility',
      'training',
      'sports',
      'health',
      'athlete',
    ],
    nicheCategory: 'mid_15_30',
  },
  {
    themeId: 'product_food',
    strongKeywords: [
      'street food',
      'taste test',
      'coffee recipe',
      'sourdough',
      'product review',
      'unboxing',
      'skincare routine',
      'beauty tutorial',
      'makeup routine',
      'asmr cooking',
    ],
    mediumKeywords: [
      'food',
      'recipe',
      'cooking',
      'bake',
      'baking',
      'coffee',
      'espresso',
      'kitchen',
      'restaurant',
      'product',
      'review',
      'skincare',
      'beauty',
      'serum',
      'makeup',
      'asmr',
      'gadget',
    ],
    nicheCategory: 'short_hit_4',
  },
  {
    themeId: 'tech_news',
    strongKeywords: [
      'ai news',
      'tech news',
      'software engineering',
      'ai workflow',
      'coding tutorial',
      'robotics',
      'artificial intelligence',
      'developer tools',
    ],
    mediumKeywords: [
      'tech',
      'ai',
      'llm',
      'coding',
      'software',
      'developer',
      'programming',
      'chip',
      'gpu',
      'saas',
      'startup',
      'news',
      'app',
      'cybersecurity',
      'automation',
    ],
    nicheCategory: 'mid_15_30',
  },
  {
    themeId: 'travel',
    strongKeywords: [
      'hidden gem',
      'solo travel',
      'budget travel',
      'city guide',
      'road trip',
      'travel itinerary',
      'backpacking',
    ],
    mediumKeywords: [
      'travel',
      'trip',
      'flight',
      'hotel',
      'village',
      'mountains',
      'train',
      'vacation',
      'europe',
      'japan',
      'destination',
      'airport',
    ],
    nicheCategory: 'short_hit_4',
  },
  {
    themeId: 'comedy',
    strongKeywords: [
      'office humor',
      'relatable skit',
      'comedy sketch',
      'dating comedy',
      'parody skit',
      'satire',
    ],
    mediumKeywords: ['comedy', 'funny', 'skit', 'meme', 'parody', 'awkward', 'relatable', 'joke', 'roast', 'sarcasm'],
    nicheCategory: 'mid_15_30',
  },
  {
    themeId: 'education',
    strongKeywords: [
      'real estate',
      'home garden',
      'home-garden',
      'pet training',
      'dog training',
      'history deep dive',
      'mental model',
      'study method',
      'science explainer',
      'psychology fact',
    ],
    mediumKeywords: [
      'education',
      'learn',
      'study',
      'history',
      'science',
      'psychology',
      'philosophy',
      'math',
      'tutorial',
      'explainer',
      'how to',
      'pet',
      'pets',
      'dog',
      'cat',
      'garden',
      'gardening',
      'diy',
      'mortgage',
      'property',
      'memory',
    ],
    nicheCategory: 'deep_5',
  },
  {
    themeId: 'motivation',
    strongKeywords: [
      'morning routine',
      'self discipline',
      'anti procrastination',
      'mindset shift',
      'habit building',
    ],
    mediumKeywords: [
      'motivation',
      'discipline',
      'habit',
      'habits',
      'focus',
      'mindset',
      'routine',
      'procrastination',
      'consistency',
      'grit',
      'productivity',
    ],
    nicheCategory: 'mid_15_30',
  },
  {
    themeId: 'cinematic',
    strongKeywords: [
      'visual storytelling',
      'short film',
      'night photography',
      'cinematic mood',
      '4 am city',
      'poetic essay',
    ],
    mediumKeywords: ['cinematic', 'aesthetic', 'film', 'poetry', 'poetic', 'dusk', 'dawn', 'anamorphic', 'visual story', 'moody'],
    nicheCategory: 'sensory_visual',
  },
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(text: string, term: string): boolean {
  if (term.includes(' ') || term.includes(':') || term.includes('-')) {
    return text.includes(term);
  }
  const re = new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
  return re.test(text);
}

function classifyTheme(topicLower: string, format: AutoThemeFormat): {
  rule: ThemeMatchRule;
  matchedTerms: string[];
} {
  let bestRule: ThemeMatchRule | null = null;
  let bestScore = 0;
  let bestTerms: string[] = [];

  for (const rule of THEME_MATCH_RULES) {
    let score = 0;
    const matched: string[] = [];
    for (const kw of rule.strongKeywords) {
      if (containsTerm(topicLower, kw)) {
        score += 4;
        matched.push(kw);
      }
    }
    for (const kw of rule.mediumKeywords) {
      if (containsTerm(topicLower, kw)) {
        score += 2;
        matched.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
      bestTerms = matched;
    }
  }

  if (bestRule) {
    return { rule: bestRule, matchedTerms: bestTerms };
  }

  // Deterministic fallback when the topic contains novel words
  if (format === 'visual_process' || format === 'transformation') {
    const fallback = THEME_MATCH_RULES.find((r) => r.themeId === 'cinematic')!;
    return { rule: fallback, matchedTerms: [] };
  }
  const fallback = THEME_MATCH_RULES.find((r) => r.themeId === 'education')!;
  return { rule: fallback, matchedTerms: [] };
}

function resolveEffectiveFormat(topicLower: string, explicitFormat: AutoThemeFormat, themeId: ThemeId): Exclude<AutoThemeFormat, 'auto'> {
  if (explicitFormat !== 'auto') return explicitFormat;

  if (containsTerm(topicLower, 'asmr') || containsTerm(topicLower, 'transformation') || containsTerm(topicLower, 'before and after') || containsTerm(topicLower, 'before/after')) {
    return 'transformation';
  }
  if (containsTerm(topicLower, 'storytime') || containsTerm(topicLower, 'story') || themeId === 'true_crime' || themeId === 'dead_deeds') {
    return 'storytime';
  }
  if (containsTerm(topicLower, 'tutorial') || containsTerm(topicLower, 'how to') || containsTerm(topicLower, 'step by step') || containsTerm(topicLower, 'guide') || containsTerm(topicLower, 'recipe') || themeId === 'education') {
    return 'tutorial';
  }
  if (themeId === 'travel' || themeId === 'cinematic' || containsTerm(topicLower, 'b-roll') || containsTerm(topicLower, 'unboxing')) {
    return 'visual_process';
  }
  return 'talking_head';
}

function hasLowArousalCues(topicLower: string, explicitEmotion: AutoThemeEmotion): boolean {
  if (explicitEmotion === 'low_arousal') return true;
  if (explicitEmotion === 'high_arousal') return false;
  const lowArousalWords = ['sad', 'sadness', 'grief', 'lonely', 'contentment', 'peaceful', 'calm', 'burnt out', 'melancholy', 'nostalgia'];
  return lowArousalWords.some((w) => containsTerm(topicLower, w));
}

function cleanTopicLabel(rawTopic: string): string {
  const trimmed = rawTopic.trim();
  return trimmed.length > 0 ? trimmed : 'your niche topic';
}

function buildHookAngleBrief(topic: string, pack: ThemePack, goal: AutoThemeGoal, lowArousal: boolean): string {
  const label = lowArousal
    ? 'heavy-feeling reframe to momentum'
    : goal === 'saves'
    ? 'save-worthy checklist'
    : goal === 'reach_shares'
    ? 'send-to-a-friend truth'
    : 'bold hook in pack style';
  return topic.trim() ? `angle: ${label} · topic: ${topic.trim()}` : `angle: ${label}`;
}

/**
 * Pure deterministic Auto Theme planner grounded in the 15 Decision Rules of report_0a923f2c.md.
 * Always selects exclusively from the 11 existing THEME_PACKS.
 */
export function suggestAutoTheme(rawInput: AutoThemeInput): AutoThemeSuggestion {
  const normalizedInput: Required<AutoThemeInput> = {
    topicOrNiche: cleanTopicLabel(rawInput.topicOrNiche),
    goal: rawInput.goal ?? 'balanced',
    platform: rawInput.platform ?? 'multi',
    format: rawInput.format ?? 'auto',
    emotion: rawInput.emotion ?? 'auto',
    trendStatus: rawInput.trendStatus ?? 'none',
    seasonalTiming: rawInput.seasonalTiming ?? 'none',
  };

  const topicLower = normalizedInput.topicOrNiche.toLowerCase();
  const { rule: matchedRule, matchedTerms } = classifyTheme(topicLower, normalizedInput.format);
  const themePack = THEME_PACKS[matchedRule.themeId];
  const effectiveFormat = resolveEffectiveFormat(topicLower, normalizedInput.format, matchedRule.themeId);
  const lowArousalDetected = hasLowArousalCues(topicLower, normalizedInput.emotion);

  // Classify Rule 4 vs Rule 5 niche triggers explicitly from topic OR pack category
  const isRule4Niche =
    matchedRule.nicheCategory === 'short_hit_4' ||
    ['finance', 'business', 'beauty', 'sports', 'health', 'food', 'travel'].some((k) => containsTerm(topicLower, k));
  const isRule5Niche =
    !isRule4Niche &&
    (matchedRule.nicheCategory === 'deep_5' ||
      ['education', 'real estate', 'pets', 'pet', 'home', 'garden', 'tutorial', 'history', 'science'].some((k) =>
        containsTerm(topicLower, k)
      ));

  const isAsmrOrBeautyHold =
    effectiveFormat === 'transformation' ||
    effectiveFormat === 'storytime' ||
    containsTerm(topicLower, 'asmr') ||
    containsTerm(topicLower, 'beauty') ||
    containsTerm(topicLower, 'skincare') ||
    containsTerm(topicLower, 'makeup');

  // ── 1. Theme Pack Reasons ──────────────────────────────────────────────────
  const themeReasons: AutoThemeRuleCitation[] = [];
  if (matchedTerms.length > 0) {
    themeReasons.push(
      cite(
        1,
        `Matched "${normalizedInput.topicOrNiche}" (${matchedTerms.slice(0, 3).join(', ')}) to "${themePack.name}" so frame-0 visual framing ("${themePack.framing}") communicates the premise in 13 ms–1 s on mute.`
      )
    );
  } else {
    themeReasons.push(
      cite(
        1,
        `Mapped "${normalizedInput.topicOrNiche}" to "${themePack.name}" as the cleanest structural fit for immediate mute-legible framing ("${themePack.framing}").`
      )
    );
  }

  if (normalizedInput.seasonalTiming === '4_to_6_weeks') {
    themeReasons.push(
      cite(
        9,
        `Seasonal moment is 4–6 weeks out: keep "${themePack.name}" at 70% evergreen structure and layer a 30% seasonal angle.`
      )
    );
  } else if (normalizedInput.seasonalTiming === 'under_1_week_unshot') {
    themeReasons.push(
      cite(
        9,
        'Seasonal moment is <1 week away and unshot: skip chasing the seasonal spike and anchor purely on evergreen niche framing.'
      )
    );
  }

  // ── 2. Hook Style ──────────────────────────────────────────────────────────
  const hookReasons: AutoThemeRuleCitation[] = [
    cite(
      1,
      'Stranger seed audience swipes in 0.3–3 s; frame 0 must pair a visual pattern shock + legible question + clear promised payoff understandable with sound off.'
    ),
  ];

  let ctaDirective = 'End with a direct DM-share trigger ("Send this to the friend who needs this") to capture non-follower expansion.';
  if (normalizedInput.goal === 'saves') {
    ctaDirective = 'Promise a compact reference payoff ("Save this checklist before your next attempt") inside the first 1 s and deliver in-frame.';
    hookReasons.push(
      cite(3, 'Goal is saves: position the hook as a dense, reusable reference asset (<30 s Reels / <15 s TikTok).')
    );
  } else {
    hookReasons.push(
      cite(
        2,
        normalizedInput.goal === 'reach_shares'
          ? 'Goal is non-follower reach: Mosseri ranks sends/reach highest, so frame the opening around a specific friend or relatable pain.'
          : 'Non-follower seed expansion depends on sends per reach; bake a specific DM-send angle into the hook.'
      )
    );
  }

  let emotionFramingNote = 'Keep tension high-arousal (curiosity gap, awe, amusement, or practical stakes) — avoid flat calm summaries.';
  if (lowArousalDetected) {
    emotionFramingNote =
      'Low-arousal sadness/contentment detected: reframe toward awe, amusement, justified frustration, or actionable practical utility before shooting.';
    hookReasons.push(
      cite(
        7,
        'Berger & Milkman: low-arousal emotions suppress sharing even when liked; reframing to high-arousal emotion or practical utility restores shares.'
      )
    );
  } else {
    hookReasons.push(
      cite(7, 'Lean into high-arousal emotions (curiosity, awe, amusement, or practical urgency) to fuel non-follower shares.')
    );
  }

  const hookStyle: AutoThemeHookSuggestion = {
    archetype: themePack.hookStyle,
    firstFrameDirective: `Frame 0 (0.0–1.0 s): Mid-action visual contrast (${themePack.framing}) + 4–6 word on-screen tension question.`,
    suggestedHookLine: buildHookAngleBrief(normalizedInput.topicOrNiche, themePack, normalizedInput.goal, lowArousalDetected),
    muteLegibilityRule: 'Must be 100% understandable on mute: burn the opening premise into frame 0 inside safe zones.',
    ctaDirective,
    emotionFramingNote,
    reasons: hookReasons,
  };

  // ── 3. Pacing & Length ─────────────────────────────────────────────────────
  const pacingReasons: AutoThemeRuleCitation[] = [];
  let pacingSecondsPerScene = themePack.pacingSecondsPerScene;
  let targetLengthLabel = '15–30s tight hit';
  let targetSecondsRange = '15–28s';
  let patternInterruptEverySec: number | null = 4;
  let microPayoffIntervalSec: number | null = null;
  let loopStrategy: 'seamless_loop' | 'clean_payoff_end' = 'clean_payoff_end';
  let pacingDirective = '';

  if (normalizedInput.goal === 'saves' && normalizedInput.platform === 'tiktok') {
    pacingSecondsPerScene = Math.min(2.5, themePack.pacingSecondsPerScene);
    targetLengthLabel = '<15s dense reference';
    targetSecondsRange = '10–14s';
    loopStrategy = effectiveFormat === 'tutorial' ? 'clean_payoff_end' : 'seamless_loop';
    pacingReasons.push(
      cite(3, 'Goal is saves on TikTok: pack maximum reference density under 15 s for completion + save rate.')
    );
  } else if (isRule4Niche && effectiveFormat !== 'storytime') {
    pacingSecondsPerScene = isAsmrOrBeautyHold ? 4.2 : Math.min(2.8, themePack.pacingSecondsPerScene);
    targetLengthLabel = '<15s single-idea hit';
    targetSecondsRange = '10–14s';
    loopStrategy = effectiveFormat === 'tutorial' ? 'clean_payoff_end' : 'seamless_loop';
    pacingReasons.push(
      cite(
        4,
        `"${themePack.name}" / "${normalizedInput.topicOrNiche}" falls in short-hit niches (finance/business/beauty/sports/health/food/travel): <15 s single-idea wins 1.56–1.86×.`
      )
    );
  } else if (isRule5Niche) {
    pacingSecondsPerScene = Math.max(3.5, themePack.pacingSecondsPerScene);
    if (normalizedInput.platform === 'youtube_shorts') {
      targetLengthLabel = '35–60s structured explainer';
      targetSecondsRange = '35–58s';
    } else if (normalizedInput.goal === 'saves' && normalizedInput.platform === 'instagram_reels') {
      targetLengthLabel = '<30s dense Reels reference';
      targetSecondsRange = '20–29s';
    } else {
      targetLengthLabel = '1–3 min deep-dive';
      targetSecondsRange = '65–150s';
    }
    microPayoffIntervalSec = 12;
    loopStrategy = 'clean_payoff_end';
    pacingReasons.push(
      cite(
        5,
        `"${themePack.name}" / "${normalizedInput.topicOrNiche}" fits deep niches (education/real estate/pets/home-garden/investigative): target ${targetLengthLabel} with a micro-payoff every 10–15 s.`
      )
    );
  } else {
    pacingSecondsPerScene = themePack.pacingSecondsPerScene;
    targetLengthLabel = normalizedInput.platform === 'youtube_shorts' ? '15–35s viral hit' : '15–28s focused cut';
    targetSecondsRange = normalizedInput.platform === 'youtube_shorts' ? '15–34s' : '15–28s';
    loopStrategy = effectiveFormat === 'tutorial' || effectiveFormat === 'storytime' ? 'clean_payoff_end' : 'seamless_loop';
  }

  // Rule 6: Explicitly protect against the 30-60s TikTok dead zone
  if (normalizedInput.platform === 'tiktok' || normalizedInput.platform === 'multi') {
    pacingReasons.push(
      cite(
        6,
        'Avoid the 30–60 s TikTok dead zone (0.82× benchmark): keep tight cuts strictly <30 s or expand full story/deep-dives to 1–3 min.'
      )
    );
  }

  // Rule 11: Format-dependent cut rhythm
  if (isAsmrOrBeautyHold) {
    pacingSecondsPerScene = Math.max(4.0, pacingSecondsPerScene);
    patternInterruptEverySec = null;
    pacingDirective =
      'Storytime / transformation / sensory format: hold 4–6 s+ shots and never cut away mid-payoff; let the visual reveal land before transitioning.';
    pacingReasons.push(
      cite(
        11,
        'Transformation/storytime/ASMR/beauty requires holding 4–6 s+ shots so viewers feel the payoff — rapid 1.4 s cuts break comprehension.'
      )
    );
  } else {
    patternInterruptEverySec = 4;
    pacingDirective = `Talking-head / explainer cadence: start speech at 0.0 s, cut cleanly on idea boundaries (~${pacingSecondsPerScene}s/scene), and change a visual/framing element every ~4 s.`;
    pacingReasons.push(
      cite(
        11,
        'Talking-head/structured cadence: cut on idea boundaries and introduce a visual state change every ~4 s to prevent mid-video drift.'
      )
    );
  }

  // Rule 12: Seamless loop vs clean payoff end
  if (loopStrategy === 'seamless_loop') {
    pacingReasons.push(
      cite(
        12,
        'Video is ≤15 s (or single tight loopable idea): build a seamless loop where the last line feeds directly back into frame 0 to lift AVD >100%.'
      )
    );
  } else {
    pacingReasons.push(
      cite(
        12,
        'Story/tutorial structure: end cleanly right at the payoff instead of forcing a loop trick that feels artificial.'
      )
    );
  }

  const pacing: AutoThemePacingSuggestion = {
    pacingSecondsPerScene: Number(pacingSecondsPerScene.toFixed(1)),
    targetLengthLabel,
    targetSecondsRange,
    patternInterruptEverySec,
    microPayoffIntervalSec,
    loopStrategy,
    pacingDirective,
    reasons: pacingReasons,
  };

  // ── 4. Caption Rules ───────────────────────────────────────────────────────
  const captionReasons: AutoThemeRuleCitation[] = [];
  let karaokeStyle: KaraokeCaptionStyleId = 'bold_pop';
  let themeCaptionChoice: CaptionStyleChoice = themePack.defaultCaptionStyle;
  let wordsPerScreen = '3 words/screen';
  let swapCadenceSec = '0.8–1.0 s';
  let emphasisRule = 'Weight-only emphasis (Bold/SemiBold contrast for keywords; no distracting rainbow jitter).';

  if (matchedRule.themeId === 'dead_deeds' || matchedRule.themeId === 'cinematic') {
    karaokeStyle = 'quiet_11pm';
    themeCaptionChoice = 'minimal';
    wordsPerScreen = '3–5 words/screen (calm pacing)';
    swapCadenceSec = '1.0–1.4 s';
    emphasisRule = 'Subtle weight contrast matching late-night quiet voice; preserve letterboxed breathing room.';
  } else if (isAsmrOrBeautyHold) {
    karaokeStyle = 'minimal';
    themeCaptionChoice = 'minimal';
    wordsPerScreen = '≤5 payoff-label words';
    swapCadenceSec = 'On payoff beats only';
    emphasisRule = 'Minimal crisp labels so sensory visuals / transformations stay unobstructed.';
    captionReasons.push(
      cite(11, 'Sensory/transformation/ASMR format: limit overlays to ≤5 payoff-label words so the visual stays hero.')
    );
  } else if (isRule4Niche || effectiveFormat === 'talking_head') {
    karaokeStyle = 'bold_pop';
    themeCaptionChoice = 'bold_keywords';
    wordsPerScreen = '3 words/screen (Hormozi spec)';
    swapCadenceSec = '0.8–1.0 s';
    emphasisRule = 'Bold weight emphasis on impact numbers/verbs, single crisp high-contrast anchor line.';
    if (isRule4Niche) {
      captionReasons.push(
        cite(4, 'Short-hit niches pair <15 s pacing with Hormozi-density captions for rapid comprehension.')
      );
    }
    captionReasons.push(
      cite(11, 'Talking-head format calls for Hormozi-spec 3-word chunks swapping every 0.8–1.0 s with weight-only emphasis.')
    );
  } else {
    karaokeStyle = themePack.defaultCaptionStyle === 'bold_keywords' ? 'bold_pop' : 'quiet_11pm';
    themeCaptionChoice = themePack.defaultCaptionStyle;
    wordsPerScreen = '3–4 words/screen';
    swapCadenceSec = '0.9–1.2 s';
  }

  captionReasons.push(
    cite(1, 'Burn legible captions in frame 0 inside safe zones so muted scrollers grasp the payoff within 1 second.')
  );
  captionReasons.push(
    cite(
      14,
      'Re-cut frame-0 caption hook and write 3–5 niche-specific SEO keywords per platform (never generic #FYP) when cross-posting.'
    )
  );

  const captionRules: AutoThemeCaptionSuggestion = {
    karaokeStyle,
    themeCaptionChoice,
    wordsPerScreen,
    swapCadenceSec,
    emphasisRule,
    safeZoneAndMuteRule: 'Keep captions inside center/lower-safe zone (clear bottom 20% UI bar & top 15% HUD); 100% readable muted.',
    seoKeywordRule: `Include 3–5 niche keywords tied to "${normalizedInput.topicOrNiche}" in spoken script, on-screen text, and post caption.`,
    reasons: captionReasons,
  };

  // ── 5. Music Rules ─────────────────────────────────────────────────────────
  const musicReasons: AutoThemeRuleCitation[] = [
    cite(
      15,
      `Select congruent "${themePack.musicMood}" first; mix voice at 100% and music at 5–10% (20–26 dB under voice) with cuts landing on the beat.`
    ),
  ];

  let strategyLabel = 'Congruence-first original/CC0 bed';
  let trendGateNote = 'No unvetted trending sound forced; prioritize tone congruence over chasing random viral audio.';

  if (normalizedInput.trendStatus === 'saturated_over_500k') {
    strategyLabel = 'Skip saturated sound → Original/CC0 congruent bed';
    trendGateNote = 'Trend >500k videos or big brands already onboard: skip to avoid stale-sound drag and preserve audio fluency.';
    musicReasons.push(
      cite(8, 'Sound already >500k videos / late stage (past 5–14 d peak window): rule says skip trending audio and stay congruent.')
    );
  } else if (normalizedInput.trendStatus === 'rising_early') {
    strategyLabel = 'Early rising trend (0/24/72 h vetted) + congruent mix';
    trendGateNote = 'Rising at 24/72 h under 500k videos: viable only if mood matches topic without drowning voice.';
    musicReasons.push(
      cite(8, 'Rising posts and views/post across 0/24/72 h under 500k videos clears the early-trend velocity check.')
    );
  }

  if (loopStrategy === 'seamless_loop') {
    musicReasons.push(
      cite(12, 'Trim music bed cleanly on bar lines so the ≤15 s seamless audio loop has zero jarring click or restart.')
    );
  }

  const musicRules: AutoThemeMusicSuggestion = {
    mood: themePack.musicMood,
    strategyLabel,
    voiceMixPct: 100,
    musicMixRangePct: '5–10%',
    duckingDb: '20–26 dB under voice',
    beatSyncRule:
      loopStrategy === 'seamless_loop'
        ? 'Snap major scene cuts to beat markers and end the track on a clean musical bar line.'
        : 'Snap key visual reveals to beat accents while fading cleanly at the payoff ending.',
    trendGateNote,
    reasons: musicReasons,
  };

  // ── 6. Testing & Cross-post Notes (Rules 10, 13, 14) ───────────────────────
  const testingAndCrossPostNotes: AutoThemeRuleCitation[] = [
    cite(13, 'Test this new theme/hook using Instagram Trial Reels or a small seed post, changing 1 variable at a time.'),
    cite(14, 'When cross-posting to Shorts/TikTok/Reels, export clean ≥1080×1920 with zero watermark and re-cut frame 0 + caption per platform.'),
    cite(10, 'After 48 h insights arrive: if 3-s hold <60%, rewrite only the opening hook; if retention slopes steadily down, insert a micro-payoff at the drop second.'),
  ];

  // Consolidate unique applied rules across all dimensions
  const seen = new Set<DecisionRuleNumber>();
  const appliedRules: AutoThemeRuleCitation[] = [];
  for (const r of [
    ...themeReasons,
    ...hookReasons,
    ...pacingReasons,
    ...captionReasons,
    ...musicReasons,
    ...testingAndCrossPostNotes,
  ]) {
    if (!seen.has(r.ruleNumber)) {
      seen.add(r.ruleNumber);
      appliedRules.push(r);
    }
  }
  appliedRules.sort((a, b) => a.ruleNumber - b.ruleNumber);

  return {
    input: normalizedInput,
    themeId: themePack.id,
    themePack,
    themeReasons,
    hookStyle,
    pacing,
    captionRules,
    musicRules,
    appliedRules,
    testingAndCrossPostNotes,
  };
}

// ── Accept / Change / Confirmation Workflow Helpers ──────────────────────────

export function createInitialThemeWorkflowState(): StudioThemeWorkflowState {
  return {
    selectedThemeId: null,
    themeConfirmed: false,
    autoThemeAccepted: false,
    runSettings: null,
  };
}

export function buildRunSettingsFromSuggestion(suggestion: AutoThemeSuggestion): AutoThemeRunSettings {
  return {
    themeId: suggestion.themeId,
    hookStyle: suggestion.hookStyle.archetype,
    hookAngle: suggestion.hookStyle.suggestedHookLine,
    hookStyleExemplars: [...suggestion.themePack.hookExemplars],
    pacingSecondsPerScene: suggestion.pacing.pacingSecondsPerScene,
    targetLengthLabel: suggestion.pacing.targetLengthLabel,
    loopStrategy: suggestion.pacing.loopStrategy,
    karaokeStyle: suggestion.captionRules.karaokeStyle,
    captionAnimationDefault: getDefaultCaptionAnimationForTheme({
      karaokeStyle: suggestion.captionRules.karaokeStyle,
      themeId: suggestion.themeId,
      sceneCaption: undefined,
    }),
    captionRulesSummary: `${suggestion.captionRules.wordsPerScreen} · swap ${suggestion.captionRules.swapCadenceSec}`,
    musicMood: suggestion.musicRules.mood,
    musicMixNote: `Voice ${suggestion.musicRules.voiceMixPct}% / Music ${suggestion.musicRules.musicMixRangePct} (${suggestion.musicRules.duckingDb})`,
    voiceMixPct: suggestion.musicRules.voiceMixPct,
    acceptedFromAutoTheme: true,
    sourceTopic: suggestion.input.topicOrNiche,
    appliedRuleNumbers: suggestion.appliedRules.map((r) => r.ruleNumber),
  };
}

export function mapCaptionChoiceToKaraokeStyle(choice: CaptionStyleChoice, themeId?: ThemeId): KaraokeCaptionStyleId {
  if (themeId === 'dead_deeds' || themeId === 'cinematic') return 'quiet_11pm';
  if (choice === 'bold_keywords') return 'bold_pop';
  if (choice === 'sentence') return 'quiet_11pm';
  return 'minimal';
}

export function applyAutoThemeAcceptance(
  _prev: StudioThemeWorkflowState,
  suggestion: AutoThemeSuggestion
): StudioThemeWorkflowState {
  return {
    selectedThemeId: suggestion.themeId,
    // Keep confirmation explicit so the user can change theme pack or rules manually before confirming.
    themeConfirmed: false,
    autoThemeAccepted: true,
    runSettings: buildRunSettingsFromSuggestion(suggestion),
  };
}

export function applyManualThemeSelection(
  prev: StudioThemeWorkflowState,
  themeId: ThemeId | 'custom',
  custom?: CustomThemeInput,
  topic?: string
): StudioThemeWorkflowState {
  if (themeId === 'custom') {
    const nextRunSettings: AutoThemeRunSettings = prev.runSettings
      ? {
          ...prev.runSettings,
          themeId: 'custom',
          hookAngle: 'Custom creator hook direction',
          hookStyleExemplars: [],
          sourceTopic: (topic ?? prev.runSettings.sourceTopic ?? '').trim(),
          pacingSecondsPerScene: custom?.pacingSecondsPerScene ?? prev.runSettings.pacingSecondsPerScene,
          musicMood: custom?.musicMood ?? prev.runSettings.musicMood,
        }
      : {
          themeId: 'custom',
          hookStyle: 'Custom creator hook',
          hookAngle: 'Custom creator hook direction',
          hookStyleExemplars: [],
          sourceTopic: (topic ?? '').trim(),
          pacingSecondsPerScene: custom?.pacingSecondsPerScene ?? 3.5,
          targetLengthLabel: '15–30s focused cut',
          loopStrategy: 'clean_payoff_end',
          karaokeStyle: 'bold_pop',
          captionAnimationDefault: getDefaultCaptionAnimationForTheme({ karaokeStyle: 'bold_pop' }),
          captionRulesSummary: '3 words/screen · swap 0.8–1.0 s',
          musicMood: custom?.musicMood ?? 'Custom ambient groove',
          musicMixNote: 'Voice 100% / Music 5–10% (20–26 dB under voice)',
          voiceMixPct: 100,
          acceptedFromAutoTheme: false,
          appliedRuleNumbers: [],
        };
    return {
      selectedThemeId: 'custom',
      themeConfirmed: false,
      autoThemeAccepted: prev.autoThemeAccepted,
      runSettings: nextRunSettings,
    };
  }

  const pack = THEME_PACKS[themeId];
  const nextKaraoke = mapCaptionChoiceToKaraokeStyle(pack.defaultCaptionStyle, pack.id);
  const sourceTopic = (topic ?? prev.runSettings?.sourceTopic ?? '').trim();
  const nextRunSettings: AutoThemeRunSettings = prev.runSettings
    ? {
        ...prev.runSettings,
        themeId: pack.id,
        hookStyle: pack.hookStyle,
        hookAngle: buildHookAngleBrief(sourceTopic, pack, 'balanced', false),
        hookStyleExemplars: [...pack.hookExemplars],
        sourceTopic,
        pacingSecondsPerScene: pack.pacingSecondsPerScene,
        musicMood: pack.musicMood,
        karaokeStyle: nextKaraoke,
        captionAnimationDefault: getDefaultCaptionAnimationForTheme({
          karaokeStyle: nextKaraoke,
          themeId: pack.id,
          sceneCaption: undefined,
        }),
      }
    : {
        themeId: pack.id,
        hookStyle: pack.hookStyle,
        hookAngle: buildHookAngleBrief(sourceTopic, pack, 'balanced', false),
        hookStyleExemplars: [...pack.hookExemplars],
        sourceTopic,
        pacingSecondsPerScene: pack.pacingSecondsPerScene,
        targetLengthLabel: pack.pacingSecondsPerScene <= 3.0 ? '<15s tight cut' : '15–30s focused cut',
        loopStrategy: pack.pacingSecondsPerScene <= 3.0 ? 'seamless_loop' : 'clean_payoff_end',
        karaokeStyle: nextKaraoke,
        captionAnimationDefault: getDefaultCaptionAnimationForTheme({
          karaokeStyle: nextKaraoke,
          themeId: pack.id,
          sceneCaption: undefined,
        }),
        captionRulesSummary: `Pack default (${pack.defaultCaptionStyle}) · legible on mute`,
        musicMood: pack.musicMood,
        musicMixNote: 'Voice 100% / Music 5–10% (20–26 dB under voice)',
        voiceMixPct: 100,
        acceptedFromAutoTheme: false,
        appliedRuleNumbers: [],
      };

  return {
    selectedThemeId: pack.id,
    themeConfirmed: false,
    autoThemeAccepted: prev.autoThemeAccepted,
    runSettings: nextRunSettings,
  };
}

export function updateRunSettingsManually(
  prev: StudioThemeWorkflowState,
  patch: Partial<AutoThemeRunSettings>
): StudioThemeWorkflowState {
  if (!prev.runSettings) return prev;
  return {
    ...prev,
    runSettings: {
      ...prev.runSettings,
      ...patch,
    },
  };
}

export function confirmThemeWorkflowState(prev: StudioThemeWorkflowState): StudioThemeWorkflowState {
  if (!prev.selectedThemeId) {
    return { ...prev, themeConfirmed: false };
  }
  return {
    ...prev,
    themeConfirmed: true,
  };
}

export function canStartGeneration(state: StudioThemeWorkflowState): boolean {
  return Boolean(state.selectedThemeId && state.themeConfirmed && hasReelTopic(state));
}

export class TopicRequiredError extends Error {
  constructor(message = 'A reel topic is required before generating. Set a topic first.') {
    super(message);
    this.name = 'TopicRequiredError';
  }
}

export function hasReelTopic(state: StudioThemeWorkflowState): boolean {
  return Boolean(state.runSettings?.sourceTopic?.trim());
}

export function formatAutoThemeDirectiveForPrompt(
  runSettings: AutoThemeRunSettings | null,
  themeName: string
): string {
  if (!runSettings || !runSettings.sourceTopic?.trim()) {
    throw new TopicRequiredError();
  }
  const parts = [
    buildTopicPromptSection(runSettings.sourceTopic, runSettings.hookStyleExemplars),
    `HOOK STYLE: ${runSettings.hookStyle}`,
    `HOOK ANGLE: ${runSettings.hookAngle}`,
    `Theme Pack: ${themeName}`,
    `Pacing: ${runSettings.pacingSecondsPerScene}s/scene, target length ${runSettings.targetLengthLabel}, ending: ${runSettings.loopStrategy === 'seamless_loop' ? 'seamless loop (end = start)' : 'clean payoff ending'}`,
    `Captions: ${runSettings.karaokeStyle} (${runSettings.captionRulesSummary})`,
    `Music: ${runSettings.musicMood} (${runSettings.musicMixNote})`,
  ];
  return parts.join('\n');
}
