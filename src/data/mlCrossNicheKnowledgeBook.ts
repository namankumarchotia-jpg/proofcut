/**
 * ML cross-niche Knowledge Book entries — computed 15 Dec 2026 from
 * ~/workspace/proofcut-ml-library/niche-aggregates.json (89 Gemini-analysed
 * profiles, 30 niches: 29 niches at n=3, technology-ai-tools at n=2;
 * 61 Short, 28 long-form) and cross-checked against kb-rule-candidates.md
 * (112 candidates).
 *
 * ELIGIBILITY (src/lib/knowledgeBookAggregation.ts): a per-niche entry
 * requires n>=3 AND >=2 distinct creators. Every niche in this dataset is
 * ONE creator x3 (technology-ai-tools n=2), so NO per-niche entry is
 * eligible and none is created here; see ML_PER_NICHE_ELIGIBILITY_AUDIT.
 * The 112 kb-rule candidates are all written per-niche, so all 112 are
 * deferred as written. The only honest route used here is cross-niche:
 * a pattern recurring in profiles from >=2 distinct creators with total
 * n>=3 videos, pooled across niches. No entry claims a rule for any
 * single niche.
 *
 * Method: counts are per-video occurrence (a value counted once per
 * profile), normalised lowercase/whitespace. Exact-string matching
 * undercounts synonyms, so family groupings (e.g. structure tokens
 * containing "hook") are named as families with the exact-string count
 * alongside. Caption/hook free-text is reported only as paraphrased
 * keyword themes, never as a verbatim single string. Medians + ranges,
 * no invented metrics. Distinct creators are counted by the niche
 * creator label in niche-aggregates.json (one label per niche; the
 * technology-ai-tools label is counted once, conservatively).
 * Creator-anchored caveat on every entry: pooling one-creator niches
 * pools creator styles; creators were not sampled representatively, so
 * these are starting priors, not laws. Licence unknown for every entry.
 * The SHOT baseline is not included in any n or stat and is never used
 * commercially. Not yet wired into KNOWLEDGE_BOOK_ENTRIES — parent wires.
 */
import type { KnowledgeBookEntry } from './knowledgeBook';

export interface MlCrossNicheSource {
  videoId: string;
  url: string;
  creator: string;
  niche: string;
  format: string;
}

export interface MlCrossNicheEvidence {
  entryId: string;
  n: number;
  distinctCreators: number;
  shortForm: number;
  longForm: number;
  creators: string[];
  sources: MlCrossNicheSource[];
}

export const ML_CROSS_NICHE_CAVEAT =
  'Creator-anchored caveat: each contributing niche is one creator x3 ' +
  '(technology-ai-tools n=2), so this cross-niche count pools creator ' +
  'styles from creators who were not sampled representatively; it is a ' +
  'starting prior, not a niche law and not a rule for any single niche.';

export const ML_PER_NICHE_ELIGIBILITY_AUDIT = [
  {
    "niche": "personal-finance-investing",
    "n": 3,
    "creator": "Vivian Tu (Your Rich BFF)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "business-entrepreneurship",
    "n": 3,
    "creator": "Steven Bartlett",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "fitness-gym",
    "n": 3,
    "creator": "Chris Bumstead",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "health-wellness",
    "n": 3,
    "creator": "Andrew Huberman",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "food-quick-recipes",
    "n": 3,
    "creator": "Nick DiGiovanni",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "beauty-skincare",
    "n": 3,
    "creator": "Huda Kattan (Huda Beauty)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "fashion-styling",
    "n": 3,
    "creator": "Chiara Ferragni",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "travel-destinations",
    "n": 3,
    "creator": "Murad Osmann",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "technology-ai-tools",
    "n": 2,
    "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
    "eligibleForPerNicheEntry": false,
    "reason": "n=2 (<3) and single creator label; no per-niche entry"
  },
  {
    "niche": "real-estate",
    "n": 3,
    "creator": "Ryan Serhant",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "self-improvement-motivation",
    "n": 3,
    "creator": "Jay Shetty",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "psychology-human-behaviour",
    "n": 3,
    "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "horror-true-crime",
    "n": 3,
    "creator": "Bailey Sarian",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "comedy-sketch",
    "n": 3,
    "creator": "Khaby Lame",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "dating-relationships",
    "n": 3,
    "creator": "Matthew Hussey",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "parenting-mom-life",
    "n": 3,
    "creator": "Dr. Becky Kennedy (Good Inside)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "pets-animals",
    "n": 3,
    "creator": "Jiffpom",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "music-musicians",
    "n": 3,
    "creator": "Charlie Puth",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "sports-athletics",
    "n": 3,
    "creator": "Dude Perfect",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "gaming",
    "n": 3,
    "creator": "IShowSpeed (Darren Watkins Jr.)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "education-learning",
    "n": 3,
    "creator": "Ali Abdaal",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "history-documentary",
    "n": 3,
    "creator": "Dan Snow (History Hit)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "science-fun-facts",
    "n": 3,
    "creator": "Mark Rober",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "cars-automotive",
    "n": 3,
    "creator": "Supercar Blondie (Alex Hirschi)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "home-interior-diy",
    "n": 3,
    "creator": "Shea McGee (Studio McGee)",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "career-corporate-life",
    "n": 3,
    "creator": "Corporate Natalie",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "spirituality-faith",
    "n": 3,
    "creator": "Gaur Gopal Das",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "art-design",
    "n": 3,
    "creator": "Devon Rodriguez",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "books-reading",
    "n": 3,
    "creator": "Jack Edwards",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  },
  {
    "niche": "luxury-wealth-display",
    "n": 3,
    "creator": "Olivia Palermo",
    "eligibleForPerNicheEntry": false,
    "reason": "n=3 but one creator x3 (distinctCreators=1 <2); creator pattern, not a niche rule \u2014 no per-niche entry"
  }
] as const;

export const ML_CROSS_NICHE_EVIDENCE: MlCrossNicheEvidence[] = [
  {
    "entryId": "kb-ml-cross-hard-cut",
    "n": 82,
    "distinctCreators": 30,
    "shortForm": 54,
    "longForm": 28,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Corporate Natalie",
      "Dan Snow (History Hit)",
      "Devon Rodriguez",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jack Edwards",
      "Jay Shetty",
      "Jiffpom",
      "Khaby Lame",
      "Mark Rober",
      "Matthew Hussey",
      "Murad Osmann",
      "Nick DiGiovanni",
      "Olivia Palermo",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "WoHzlV06q38",
        "url": "https://www.youtube.com/watch?v=WoHzlV06q38",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "WDv4AWk0J3U",
        "url": "https://www.youtube.com/watch?v=WDv4AWk0J3U",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "long-form"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "mJEv9rk5Uqw",
        "url": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "i564Y8UnSbE",
        "url": "https://www.youtube.com/watch?v=i564Y8UnSbE",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "HQUTcgbICpM",
        "url": "https://www.youtube.com/watch?v=HQUTcgbICpM",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "jFkbmxgqvak",
        "url": "https://www.youtube.com/watch?v=jFkbmxgqvak",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "bUqeZPpjIb0",
        "url": "https://www.youtube.com/watch?v=bUqeZPpjIb0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "lwReWlXl2Eo",
        "url": "https://www.youtube.com/watch?v=lwReWlXl2Eo",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "o4q_QBdUxW0",
        "url": "https://www.youtube.com/watch?v=o4q_QBdUxW0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "n8RmLhV1zIc",
        "url": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "2tuxyNrSVTw",
        "url": "https://www.youtube.com/watch?v=2tuxyNrSVTw",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "3CwWIiyytSQ",
        "url": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "KOmoW4xdnbo",
        "url": "https://www.youtube.com/watch?v=KOmoW4xdnbo",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "gjySnrspD7E",
        "url": "https://www.youtube.com/watch?v=gjySnrspD7E",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "zPjw9apu2dc",
        "url": "https://www.youtube.com/watch?v=zPjw9apu2dc",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "EdYITBycizU",
        "url": "https://www.youtube.com/watch?v=EdYITBycizU",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "YQAweIj8lWs",
        "url": "https://www.youtube.com/watch?v=YQAweIj8lWs",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "gl5IyDR9s5U",
        "url": "https://www.youtube.com/watch?v=gl5IyDR9s5U",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "XuRIk-t_sLo",
        "url": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "_RPT8lZbRJQ",
        "url": "https://www.youtube.com/watch?v=_RPT8lZbRJQ",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "67-D1uostqs",
        "url": "https://www.youtube.com/watch?v=67-D1uostqs",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "long-form"
      },
      {
        "videoId": "XBvhlMLoFrs",
        "url": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "eq59IWfCCRU",
        "url": "https://www.youtube.com/watch?v=eq59IWfCCRU",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "6gTmyhRM6k0",
        "url": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "long-form"
      },
      {
        "videoId": "jfz7yWcdVlg",
        "url": "https://www.youtube.com/watch?v=jfz7yWcdVlg",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "zPA0rG8uRNs",
        "url": "https://www.youtube.com/watch?v=zPA0rG8uRNs",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "1wzzrOvl_Jg",
        "url": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "kVk_Nwca6Wk",
        "url": "https://www.youtube.com/watch?v=kVk_Nwca6Wk",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "uz4kL66Iwa0",
        "url": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "76yqErAib5g",
        "url": "https://www.youtube.com/watch?v=76yqErAib5g",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "long-form"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "fLTWSt4-ZSQ",
        "url": "https://www.youtube.com/watch?v=fLTWSt4-ZSQ",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "QA4dz8R60Mc",
        "url": "https://www.youtube.com/watch?v=QA4dz8R60Mc",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "O-vccak2uzQ",
        "url": "https://www.youtube.com/watch?v=O-vccak2uzQ",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "fZgEzDiR2qE",
        "url": "https://www.youtube.com/watch?v=fZgEzDiR2qE",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "QkFI-NDnRak",
        "url": "https://www.youtube.com/watch?v=QkFI-NDnRak",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "NRI4OsU9g7s",
        "url": "https://www.youtube.com/watch?v=NRI4OsU9g7s",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "dUwq6TmD8LY",
        "url": "https://www.youtube.com/watch?v=dUwq6TmD8LY",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "vp6GQXPpQyI",
        "url": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "cyaFMYWA0Qk",
        "url": "https://www.youtube.com/watch?v=cyaFMYWA0Qk",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "i-ielY_9WJ0",
        "url": "https://www.youtube.com/watch?v=i-ielY_9WJ0",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "pbeaUrkWgwQ",
        "url": "https://www.youtube.com/watch?v=pbeaUrkWgwQ",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      },
      {
        "videoId": "6iHzZweZBZ8",
        "url": "https://www.youtube.com/watch?v=6iHzZweZBZ8",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "aiKt--QAjE4",
        "url": "https://www.youtube.com/watch?v=aiKt--QAjE4",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "4dewVn5ggq0",
        "url": "https://www.youtube.com/watch?v=4dewVn5ggq0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      },
      {
        "videoId": "WzIr8p42Wm0",
        "url": "https://www.youtube.com/watch?v=WzIr8p42Wm0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-zoom-cut",
    "n": 12,
    "distinctCreators": 11,
    "shortForm": 6,
    "longForm": 6,
    "creators": [
      "Ali Abdaal",
      "Bailey Sarian",
      "Dan Snow (History Hit)",
      "Huda Kattan (Huda Beauty)",
      "Jack Edwards",
      "Jay Shetty",
      "Mark Rober",
      "Matthew Hussey",
      "Nick DiGiovanni",
      "Steven Bartlett",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "i564Y8UnSbE",
        "url": "https://www.youtube.com/watch?v=i564Y8UnSbE",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-crossfade",
    "n": 6,
    "distinctCreators": 5,
    "shortForm": 0,
    "longForm": 6,
    "creators": [
      "Dan Snow (History Hit)",
      "Huda Kattan (Huda Beauty)",
      "Matthew Hussey",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)"
    ],
    "sources": [
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "fLTWSt4-ZSQ",
        "url": "https://www.youtube.com/watch?v=fLTWSt4-ZSQ",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-hook-structure",
    "n": 71,
    "distinctCreators": 28,
    "shortForm": 52,
    "longForm": 19,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Corporate Natalie",
      "Dan Snow (History Hit)",
      "Devon Rodriguez",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jack Edwards",
      "Jay Shetty",
      "Jiffpom",
      "Mark Rober",
      "Matthew Hussey",
      "Murad Osmann",
      "Nick DiGiovanni",
      "Olivia Palermo",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "WoHzlV06q38",
        "url": "https://www.youtube.com/watch?v=WoHzlV06q38",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "mJEv9rk5Uqw",
        "url": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "i564Y8UnSbE",
        "url": "https://www.youtube.com/watch?v=i564Y8UnSbE",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "HQUTcgbICpM",
        "url": "https://www.youtube.com/watch?v=HQUTcgbICpM",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "jFkbmxgqvak",
        "url": "https://www.youtube.com/watch?v=jFkbmxgqvak",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "bUqeZPpjIb0",
        "url": "https://www.youtube.com/watch?v=bUqeZPpjIb0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "o4q_QBdUxW0",
        "url": "https://www.youtube.com/watch?v=o4q_QBdUxW0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "n8RmLhV1zIc",
        "url": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "2tuxyNrSVTw",
        "url": "https://www.youtube.com/watch?v=2tuxyNrSVTw",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "3CwWIiyytSQ",
        "url": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "KOmoW4xdnbo",
        "url": "https://www.youtube.com/watch?v=KOmoW4xdnbo",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "oeH-9pSfQO0",
        "url": "https://www.youtube.com/watch?v=oeH-9pSfQO0",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "EmryjavWjJM",
        "url": "https://www.youtube.com/watch?v=EmryjavWjJM",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "XuRIk-t_sLo",
        "url": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "_RPT8lZbRJQ",
        "url": "https://www.youtube.com/watch?v=_RPT8lZbRJQ",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "67-D1uostqs",
        "url": "https://www.youtube.com/watch?v=67-D1uostqs",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "long-form"
      },
      {
        "videoId": "Uefh-U4X2X0",
        "url": "https://www.youtube.com/watch?v=Uefh-U4X2X0",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "-T2JCaHjolw",
        "url": "https://www.youtube.com/watch?v=-T2JCaHjolw",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "VtepSb_2fCY",
        "url": "https://www.youtube.com/watch?v=VtepSb_2fCY",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "XBvhlMLoFrs",
        "url": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "eq59IWfCCRU",
        "url": "https://www.youtube.com/watch?v=eq59IWfCCRU",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "6gTmyhRM6k0",
        "url": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "long-form"
      },
      {
        "videoId": "jfz7yWcdVlg",
        "url": "https://www.youtube.com/watch?v=jfz7yWcdVlg",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "zPA0rG8uRNs",
        "url": "https://www.youtube.com/watch?v=zPA0rG8uRNs",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "1wzzrOvl_Jg",
        "url": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "uz4kL66Iwa0",
        "url": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "76yqErAib5g",
        "url": "https://www.youtube.com/watch?v=76yqErAib5g",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "long-form"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "O-vccak2uzQ",
        "url": "https://www.youtube.com/watch?v=O-vccak2uzQ",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "fZgEzDiR2qE",
        "url": "https://www.youtube.com/watch?v=fZgEzDiR2qE",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "QkFI-NDnRak",
        "url": "https://www.youtube.com/watch?v=QkFI-NDnRak",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "NRI4OsU9g7s",
        "url": "https://www.youtube.com/watch?v=NRI4OsU9g7s",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "dUwq6TmD8LY",
        "url": "https://www.youtube.com/watch?v=dUwq6TmD8LY",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "vp6GQXPpQyI",
        "url": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "cyaFMYWA0Qk",
        "url": "https://www.youtube.com/watch?v=cyaFMYWA0Qk",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "i-ielY_9WJ0",
        "url": "https://www.youtube.com/watch?v=i-ielY_9WJ0",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "pbeaUrkWgwQ",
        "url": "https://www.youtube.com/watch?v=pbeaUrkWgwQ",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      },
      {
        "videoId": "6iHzZweZBZ8",
        "url": "https://www.youtube.com/watch?v=6iHzZweZBZ8",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "aiKt--QAjE4",
        "url": "https://www.youtube.com/watch?v=aiKt--QAjE4",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "4dewVn5ggq0",
        "url": "https://www.youtube.com/watch?v=4dewVn5ggq0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-closing-beat",
    "n": 39,
    "distinctCreators": 22,
    "shortForm": 14,
    "longForm": 25,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Dan Snow (History Hit)",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jack Edwards",
      "Jay Shetty",
      "Mark Rober",
      "Olivia Palermo",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "WoHzlV06q38",
        "url": "https://www.youtube.com/watch?v=WoHzlV06q38",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "WDv4AWk0J3U",
        "url": "https://www.youtube.com/watch?v=WDv4AWk0J3U",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "long-form"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "KOmoW4xdnbo",
        "url": "https://www.youtube.com/watch?v=KOmoW4xdnbo",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "gjySnrspD7E",
        "url": "https://www.youtube.com/watch?v=gjySnrspD7E",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "zPjw9apu2dc",
        "url": "https://www.youtube.com/watch?v=zPjw9apu2dc",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "67-D1uostqs",
        "url": "https://www.youtube.com/watch?v=67-D1uostqs",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "long-form"
      },
      {
        "videoId": "6gTmyhRM6k0",
        "url": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "long-form"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "uz4kL66Iwa0",
        "url": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "76yqErAib5g",
        "url": "https://www.youtube.com/watch?v=76yqErAib5g",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "long-form"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "fLTWSt4-ZSQ",
        "url": "https://www.youtube.com/watch?v=fLTWSt4-ZSQ",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "QA4dz8R60Mc",
        "url": "https://www.youtube.com/watch?v=QA4dz8R60Mc",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      },
      {
        "videoId": "6iHzZweZBZ8",
        "url": "https://www.youtube.com/watch?v=6iHzZweZBZ8",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "4dewVn5ggq0",
        "url": "https://www.youtube.com/watch?v=4dewVn5ggq0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      },
      {
        "videoId": "WzIr8p42Wm0",
        "url": "https://www.youtube.com/watch?v=WzIr8p42Wm0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-zoom-punch-in",
    "n": 40,
    "distinctCreators": 25,
    "shortForm": 24,
    "longForm": 16,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Corporate Natalie",
      "Devon Rodriguez",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jack Edwards",
      "Jay Shetty",
      "Jiffpom",
      "Mark Rober",
      "Matthew Hussey",
      "Nick DiGiovanni",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "mJEv9rk5Uqw",
        "url": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "i564Y8UnSbE",
        "url": "https://www.youtube.com/watch?v=i564Y8UnSbE",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "jFkbmxgqvak",
        "url": "https://www.youtube.com/watch?v=jFkbmxgqvak",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "gjySnrspD7E",
        "url": "https://www.youtube.com/watch?v=gjySnrspD7E",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "XuRIk-t_sLo",
        "url": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "67-D1uostqs",
        "url": "https://www.youtube.com/watch?v=67-D1uostqs",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "long-form"
      },
      {
        "videoId": "XBvhlMLoFrs",
        "url": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "1wzzrOvl_Jg",
        "url": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "kVk_Nwca6Wk",
        "url": "https://www.youtube.com/watch?v=kVk_Nwca6Wk",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "uz4kL66Iwa0",
        "url": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "QkFI-NDnRak",
        "url": "https://www.youtube.com/watch?v=QkFI-NDnRak",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vp6GQXPpQyI",
        "url": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "cyaFMYWA0Qk",
        "url": "https://www.youtube.com/watch?v=cyaFMYWA0Qk",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-slow-zoom",
    "n": 10,
    "distinctCreators": 9,
    "shortForm": 4,
    "longForm": 6,
    "creators": [
      "Chiara Ferragni",
      "Dan Snow (History Hit)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jay Shetty",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)"
    ],
    "sources": [
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "HQUTcgbICpM",
        "url": "https://www.youtube.com/watch?v=HQUTcgbICpM",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "kVk_Nwca6Wk",
        "url": "https://www.youtube.com/watch?v=kVk_Nwca6Wk",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "fZgEzDiR2qE",
        "url": "https://www.youtube.com/watch?v=fZgEzDiR2qE",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-speed-change",
    "n": 8,
    "distinctCreators": 7,
    "shortForm": 6,
    "longForm": 2,
    "creators": [
      "Chris Bumstead",
      "Devon Rodriguez",
      "Huda Kattan (Huda Beauty)",
      "Mark Rober",
      "Murad Osmann",
      "Olivia Palermo",
      "Ryan Serhant"
    ],
    "sources": [
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "lwReWlXl2Eo",
        "url": "https://www.youtube.com/watch?v=lwReWlXl2Eo",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "o4q_QBdUxW0",
        "url": "https://www.youtube.com/watch?v=o4q_QBdUxW0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "n8RmLhV1zIc",
        "url": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-pacing-bands",
    "n": 89,
    "distinctCreators": 30,
    "shortForm": 61,
    "longForm": 28,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Corporate Natalie",
      "Dan Snow (History Hit)",
      "Devon Rodriguez",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jack Edwards",
      "Jay Shetty",
      "Jiffpom",
      "Khaby Lame",
      "Mark Rober",
      "Matthew Hussey",
      "Murad Osmann",
      "Nick DiGiovanni",
      "Olivia Palermo",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "WoHzlV06q38",
        "url": "https://www.youtube.com/watch?v=WoHzlV06q38",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "0UyOAtjKXpM",
        "url": "https://www.youtube.com/watch?v=0UyOAtjKXpM",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "WDv4AWk0J3U",
        "url": "https://www.youtube.com/watch?v=WDv4AWk0J3U",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "long-form"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "mJEv9rk5Uqw",
        "url": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "i564Y8UnSbE",
        "url": "https://www.youtube.com/watch?v=i564Y8UnSbE",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "HQUTcgbICpM",
        "url": "https://www.youtube.com/watch?v=HQUTcgbICpM",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "jFkbmxgqvak",
        "url": "https://www.youtube.com/watch?v=jFkbmxgqvak",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "bUqeZPpjIb0",
        "url": "https://www.youtube.com/watch?v=bUqeZPpjIb0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "lwReWlXl2Eo",
        "url": "https://www.youtube.com/watch?v=lwReWlXl2Eo",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "o4q_QBdUxW0",
        "url": "https://www.youtube.com/watch?v=o4q_QBdUxW0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "n8RmLhV1zIc",
        "url": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "2tuxyNrSVTw",
        "url": "https://www.youtube.com/watch?v=2tuxyNrSVTw",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "3CwWIiyytSQ",
        "url": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "Ga1sYKQ7BzA",
        "url": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "long-form"
      },
      {
        "videoId": "KOmoW4xdnbo",
        "url": "https://www.youtube.com/watch?v=KOmoW4xdnbo",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "oeH-9pSfQO0",
        "url": "https://www.youtube.com/watch?v=oeH-9pSfQO0",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "EmryjavWjJM",
        "url": "https://www.youtube.com/watch?v=EmryjavWjJM",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "gjySnrspD7E",
        "url": "https://www.youtube.com/watch?v=gjySnrspD7E",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "zPjw9apu2dc",
        "url": "https://www.youtube.com/watch?v=zPjw9apu2dc",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "EdYITBycizU",
        "url": "https://www.youtube.com/watch?v=EdYITBycizU",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "YQAweIj8lWs",
        "url": "https://www.youtube.com/watch?v=YQAweIj8lWs",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "gl5IyDR9s5U",
        "url": "https://www.youtube.com/watch?v=gl5IyDR9s5U",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "XuRIk-t_sLo",
        "url": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "_RPT8lZbRJQ",
        "url": "https://www.youtube.com/watch?v=_RPT8lZbRJQ",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "67-D1uostqs",
        "url": "https://www.youtube.com/watch?v=67-D1uostqs",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "long-form"
      },
      {
        "videoId": "Uefh-U4X2X0",
        "url": "https://www.youtube.com/watch?v=Uefh-U4X2X0",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "-T2JCaHjolw",
        "url": "https://www.youtube.com/watch?v=-T2JCaHjolw",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "VtepSb_2fCY",
        "url": "https://www.youtube.com/watch?v=VtepSb_2fCY",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "XBvhlMLoFrs",
        "url": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "eq59IWfCCRU",
        "url": "https://www.youtube.com/watch?v=eq59IWfCCRU",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "6gTmyhRM6k0",
        "url": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "long-form"
      },
      {
        "videoId": "jfz7yWcdVlg",
        "url": "https://www.youtube.com/watch?v=jfz7yWcdVlg",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "zPA0rG8uRNs",
        "url": "https://www.youtube.com/watch?v=zPA0rG8uRNs",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "5q5NKRCNsb4",
        "url": "https://www.youtube.com/watch?v=5q5NKRCNsb4",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "1wzzrOvl_Jg",
        "url": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "kVk_Nwca6Wk",
        "url": "https://www.youtube.com/watch?v=kVk_Nwca6Wk",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "uz4kL66Iwa0",
        "url": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "76yqErAib5g",
        "url": "https://www.youtube.com/watch?v=76yqErAib5g",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "long-form"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "fLTWSt4-ZSQ",
        "url": "https://www.youtube.com/watch?v=fLTWSt4-ZSQ",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "QA4dz8R60Mc",
        "url": "https://www.youtube.com/watch?v=QA4dz8R60Mc",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "O-vccak2uzQ",
        "url": "https://www.youtube.com/watch?v=O-vccak2uzQ",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "fZgEzDiR2qE",
        "url": "https://www.youtube.com/watch?v=fZgEzDiR2qE",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "QkFI-NDnRak",
        "url": "https://www.youtube.com/watch?v=QkFI-NDnRak",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "NRI4OsU9g7s",
        "url": "https://www.youtube.com/watch?v=NRI4OsU9g7s",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "dUwq6TmD8LY",
        "url": "https://www.youtube.com/watch?v=dUwq6TmD8LY",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "vp6GQXPpQyI",
        "url": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "cyaFMYWA0Qk",
        "url": "https://www.youtube.com/watch?v=cyaFMYWA0Qk",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "i-ielY_9WJ0",
        "url": "https://www.youtube.com/watch?v=i-ielY_9WJ0",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "pbeaUrkWgwQ",
        "url": "https://www.youtube.com/watch?v=pbeaUrkWgwQ",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      },
      {
        "videoId": "6iHzZweZBZ8",
        "url": "https://www.youtube.com/watch?v=6iHzZweZBZ8",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "aiKt--QAjE4",
        "url": "https://www.youtube.com/watch?v=aiKt--QAjE4",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "4dewVn5ggq0",
        "url": "https://www.youtube.com/watch?v=4dewVn5ggq0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      },
      {
        "videoId": "WzIr8p42Wm0",
        "url": "https://www.youtube.com/watch?v=WzIr8p42Wm0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-on-beat-fast",
    "n": 32,
    "distinctCreators": 20,
    "shortForm": 23,
    "longForm": 9,
    "creators": [
      "Ali Abdaal",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Dan Snow (History Hit)",
      "Devon Rodriguez",
      "Dude Perfect",
      "Huda Kattan (Huda Beauty)",
      "Jiffpom",
      "Khaby Lame",
      "Mark Rober",
      "Matthew Hussey",
      "Murad Osmann",
      "Nick DiGiovanni",
      "Olivia Palermo",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "mJEv9rk5Uqw",
        "url": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "jFkbmxgqvak",
        "url": "https://www.youtube.com/watch?v=jFkbmxgqvak",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "bUqeZPpjIb0",
        "url": "https://www.youtube.com/watch?v=bUqeZPpjIb0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "lwReWlXl2Eo",
        "url": "https://www.youtube.com/watch?v=lwReWlXl2Eo",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "o4q_QBdUxW0",
        "url": "https://www.youtube.com/watch?v=o4q_QBdUxW0",
        "creator": "Murad Osmann",
        "niche": "travel-destinations",
        "format": "Short"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "n8RmLhV1zIc",
        "url": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "EdYITBycizU",
        "url": "https://www.youtube.com/watch?v=EdYITBycizU",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "XBvhlMLoFrs",
        "url": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "jfz7yWcdVlg",
        "url": "https://www.youtube.com/watch?v=jfz7yWcdVlg",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "zPA0rG8uRNs",
        "url": "https://www.youtube.com/watch?v=zPA0rG8uRNs",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "QkFI-NDnRak",
        "url": "https://www.youtube.com/watch?v=QkFI-NDnRak",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-caption-theme",
    "n": 65,
    "distinctCreators": 28,
    "shortForm": 41,
    "longForm": 24,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Corporate Natalie",
      "Dan Snow (History Hit)",
      "Devon Rodriguez",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jack Edwards",
      "Jay Shetty",
      "Khaby Lame",
      "Mark Rober",
      "Matthew Hussey",
      "Nick DiGiovanni",
      "Olivia Palermo",
      "Ryan Serhant",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "xTwXdusvyKA",
        "url": "https://www.youtube.com/watch?v=xTwXdusvyKA",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "long-form"
      },
      {
        "videoId": "WoHzlV06q38",
        "url": "https://www.youtube.com/watch?v=WoHzlV06q38",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "HQUTcgbICpM",
        "url": "https://www.youtube.com/watch?v=HQUTcgbICpM",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "jFkbmxgqvak",
        "url": "https://www.youtube.com/watch?v=jFkbmxgqvak",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "IUqWqi6kmNo",
        "url": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "long-form"
      },
      {
        "videoId": "n8RmLhV1zIc",
        "url": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "2tuxyNrSVTw",
        "url": "https://www.youtube.com/watch?v=2tuxyNrSVTw",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "3CwWIiyytSQ",
        "url": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "KOmoW4xdnbo",
        "url": "https://www.youtube.com/watch?v=KOmoW4xdnbo",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "oeH-9pSfQO0",
        "url": "https://www.youtube.com/watch?v=oeH-9pSfQO0",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "EmryjavWjJM",
        "url": "https://www.youtube.com/watch?v=EmryjavWjJM",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "gjySnrspD7E",
        "url": "https://www.youtube.com/watch?v=gjySnrspD7E",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "zPjw9apu2dc",
        "url": "https://www.youtube.com/watch?v=zPjw9apu2dc",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "gl5IyDR9s5U",
        "url": "https://www.youtube.com/watch?v=gl5IyDR9s5U",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "XuRIk-t_sLo",
        "url": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "_RPT8lZbRJQ",
        "url": "https://www.youtube.com/watch?v=_RPT8lZbRJQ",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "Uefh-U4X2X0",
        "url": "https://www.youtube.com/watch?v=Uefh-U4X2X0",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "-T2JCaHjolw",
        "url": "https://www.youtube.com/watch?v=-T2JCaHjolw",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "6gTmyhRM6k0",
        "url": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "long-form"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "5q5NKRCNsb4",
        "url": "https://www.youtube.com/watch?v=5q5NKRCNsb4",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "1wzzrOvl_Jg",
        "url": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "76yqErAib5g",
        "url": "https://www.youtube.com/watch?v=76yqErAib5g",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "long-form"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "SQcWh4xmK0k",
        "url": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "fLTWSt4-ZSQ",
        "url": "https://www.youtube.com/watch?v=fLTWSt4-ZSQ",
        "creator": "Dan Snow (History Hit)",
        "niche": "history-documentary",
        "format": "long-form"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "fZgEzDiR2qE",
        "url": "https://www.youtube.com/watch?v=fZgEzDiR2qE",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "NRI4OsU9g7s",
        "url": "https://www.youtube.com/watch?v=NRI4OsU9g7s",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "dUwq6TmD8LY",
        "url": "https://www.youtube.com/watch?v=dUwq6TmD8LY",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "vp6GQXPpQyI",
        "url": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "cyaFMYWA0Qk",
        "url": "https://www.youtube.com/watch?v=cyaFMYWA0Qk",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "i-ielY_9WJ0",
        "url": "https://www.youtube.com/watch?v=i-ielY_9WJ0",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "xtG4OKU7q-M",
        "url": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "long-form"
      },
      {
        "videoId": "6iHzZweZBZ8",
        "url": "https://www.youtube.com/watch?v=6iHzZweZBZ8",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "aiKt--QAjE4",
        "url": "https://www.youtube.com/watch?v=aiKt--QAjE4",
        "creator": "Jack Edwards",
        "niche": "books-reading",
        "format": "Short"
      },
      {
        "videoId": "4dewVn5ggq0",
        "url": "https://www.youtube.com/watch?v=4dewVn5ggq0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      },
      {
        "videoId": "WzIr8p42Wm0",
        "url": "https://www.youtube.com/watch?v=WzIr8p42Wm0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-caption-pop",
    "n": 31,
    "distinctCreators": 19,
    "shortForm": 21,
    "longForm": 10,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Chris Bumstead",
      "Corporate Natalie",
      "Devon Rodriguez",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jay Shetty",
      "Mark Rober",
      "Matthew Hussey",
      "Nick DiGiovanni",
      "Ryan Serhant",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "hSwS0KUmN0I",
        "url": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "long-form"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "BN_Jcb_zF8w",
        "url": "https://www.youtube.com/watch?v=BN_Jcb_zF8w",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "4CbQQ6dXxrA",
        "url": "https://www.youtube.com/watch?v=4CbQQ6dXxrA",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "Short"
      },
      {
        "videoId": "WoHzlV06q38",
        "url": "https://www.youtube.com/watch?v=WoHzlV06q38",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "ZXWTTacxvJc",
        "url": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "Ps-HlfBVfuU",
        "url": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "long-form"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "2tuxyNrSVTw",
        "url": "https://www.youtube.com/watch?v=2tuxyNrSVTw",
        "creator": "Ryan Serhant",
        "niche": "real-estate",
        "format": "Short"
      },
      {
        "videoId": "3CwWIiyytSQ",
        "url": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "zPjw9apu2dc",
        "url": "https://www.youtube.com/watch?v=zPjw9apu2dc",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "A2FsgKoGD04",
        "url": "https://www.youtube.com/watch?v=A2FsgKoGD04",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "long-form"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "1wzzrOvl_Jg",
        "url": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "76yqErAib5g",
        "url": "https://www.youtube.com/watch?v=76yqErAib5g",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "long-form"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "eUYtuFidDy8",
        "url": "https://www.youtube.com/watch?v=eUYtuFidDy8",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "dUwq6TmD8LY",
        "url": "https://www.youtube.com/watch?v=dUwq6TmD8LY",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "vp6GQXPpQyI",
        "url": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
        "creator": "Corporate Natalie",
        "niche": "career-corporate-life",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "JqBjDb9xd_o",
        "url": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "i-ielY_9WJ0",
        "url": "https://www.youtube.com/watch?v=i-ielY_9WJ0",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      }
    ]
  },
  {
    "entryId": "kb-ml-cross-hook-immediate-direct",
    "n": 53,
    "distinctCreators": 25,
    "shortForm": 39,
    "longForm": 14,
    "creators": [
      "Ali Abdaal",
      "Andrew Huberman",
      "Bailey Sarian",
      "Charlie Puth",
      "Chiara Ferragni",
      "Chris Bumstead",
      "Devon Rodriguez",
      "Dr. Becky Kennedy (Good Inside)",
      "Dr. Nicole LePera (The Holistic Psychologist)",
      "Dude Perfect",
      "Gaur Gopal Das",
      "Huda Kattan (Huda Beauty)",
      "IShowSpeed (Darren Watkins Jr.)",
      "Jay Shetty",
      "Jiffpom",
      "Khaby Lame",
      "Mark Rober",
      "Matthew Hussey",
      "Nick DiGiovanni",
      "Olivia Palermo",
      "Shea McGee (Studio McGee)",
      "Steven Bartlett",
      "Supercar Blondie (Alex Hirschi)",
      "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
      "Vivian Tu (Your Rich BFF)"
    ],
    "sources": [
      {
        "videoId": "WctCImE-5rk",
        "url": "https://www.youtube.com/watch?v=WctCImE-5rk",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "sq5JbJNlS0M",
        "url": "https://www.youtube.com/watch?v=sq5JbJNlS0M",
        "creator": "Vivian Tu (Your Rich BFF)",
        "niche": "personal-finance-investing",
        "format": "Short"
      },
      {
        "videoId": "yUNoJ32eLBc",
        "url": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
        "creator": "Steven Bartlett",
        "niche": "business-entrepreneurship",
        "format": "long-form"
      },
      {
        "videoId": "vB6H-xj49jE",
        "url": "https://www.youtube.com/watch?v=vB6H-xj49jE",
        "creator": "Chris Bumstead",
        "niche": "fitness-gym",
        "format": "Short"
      },
      {
        "videoId": "0UyOAtjKXpM",
        "url": "https://www.youtube.com/watch?v=0UyOAtjKXpM",
        "creator": "Andrew Huberman",
        "niche": "health-wellness",
        "format": "Short"
      },
      {
        "videoId": "8nlWfe0Ja7k",
        "url": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "mJEv9rk5Uqw",
        "url": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "wfTISOEGVqQ",
        "url": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
        "creator": "Nick DiGiovanni",
        "niche": "food-quick-recipes",
        "format": "Short"
      },
      {
        "videoId": "3qyPXUFD8ew",
        "url": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "i564Y8UnSbE",
        "url": "https://www.youtube.com/watch?v=i564Y8UnSbE",
        "creator": "Huda Kattan (Huda Beauty)",
        "niche": "beauty-skincare",
        "format": "Short"
      },
      {
        "videoId": "HQUTcgbICpM",
        "url": "https://www.youtube.com/watch?v=HQUTcgbICpM",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "Short"
      },
      {
        "videoId": "KXbQ6CGG-hw",
        "url": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
        "creator": "Chiara Ferragni",
        "niche": "fashion-styling",
        "format": "long-form"
      },
      {
        "videoId": "vBag4KrnxS0",
        "url": "https://www.youtube.com/watch?v=vBag4KrnxS0",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "v0qHM4Wr8Bo",
        "url": "https://www.youtube.com/watch?v=v0qHM4Wr8Bo",
        "creator": "Tony Chen (SetupsAI); analysed stand-in Parker Prompts",
        "niche": "technology-ai-tools",
        "format": "long-form"
      },
      {
        "videoId": "3CwWIiyytSQ",
        "url": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "KOmoW4xdnbo",
        "url": "https://www.youtube.com/watch?v=KOmoW4xdnbo",
        "creator": "Jay Shetty",
        "niche": "self-improvement-motivation",
        "format": "Short"
      },
      {
        "videoId": "kkWICmJQtbs",
        "url": "https://www.youtube.com/watch?v=kkWICmJQtbs",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "long-form"
      },
      {
        "videoId": "oeH-9pSfQO0",
        "url": "https://www.youtube.com/watch?v=oeH-9pSfQO0",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "EmryjavWjJM",
        "url": "https://www.youtube.com/watch?v=EmryjavWjJM",
        "creator": "Dr. Nicole LePera (The Holistic Psychologist)",
        "niche": "psychology-human-behaviour",
        "format": "Short"
      },
      {
        "videoId": "gjySnrspD7E",
        "url": "https://www.youtube.com/watch?v=gjySnrspD7E",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "zPjw9apu2dc",
        "url": "https://www.youtube.com/watch?v=zPjw9apu2dc",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "3yvxFFsjcYs",
        "url": "https://www.youtube.com/watch?v=3yvxFFsjcYs",
        "creator": "Bailey Sarian",
        "niche": "horror-true-crime",
        "format": "long-form"
      },
      {
        "videoId": "YQAweIj8lWs",
        "url": "https://www.youtube.com/watch?v=YQAweIj8lWs",
        "creator": "Khaby Lame",
        "niche": "comedy-sketch",
        "format": "Short"
      },
      {
        "videoId": "XuRIk-t_sLo",
        "url": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "_RPT8lZbRJQ",
        "url": "https://www.youtube.com/watch?v=_RPT8lZbRJQ",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "Short"
      },
      {
        "videoId": "tIw1G-C-Iww",
        "url": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
        "creator": "Matthew Hussey",
        "niche": "dating-relationships",
        "format": "long-form"
      },
      {
        "videoId": "Uefh-U4X2X0",
        "url": "https://www.youtube.com/watch?v=Uefh-U4X2X0",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "-T2JCaHjolw",
        "url": "https://www.youtube.com/watch?v=-T2JCaHjolw",
        "creator": "Dr. Becky Kennedy (Good Inside)",
        "niche": "parenting-mom-life",
        "format": "Short"
      },
      {
        "videoId": "VtepSb_2fCY",
        "url": "https://www.youtube.com/watch?v=VtepSb_2fCY",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "XBvhlMLoFrs",
        "url": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "eq59IWfCCRU",
        "url": "https://www.youtube.com/watch?v=eq59IWfCCRU",
        "creator": "Jiffpom",
        "niche": "pets-animals",
        "format": "Short"
      },
      {
        "videoId": "6gTmyhRM6k0",
        "url": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "long-form"
      },
      {
        "videoId": "jfz7yWcdVlg",
        "url": "https://www.youtube.com/watch?v=jfz7yWcdVlg",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "zPA0rG8uRNs",
        "url": "https://www.youtube.com/watch?v=zPA0rG8uRNs",
        "creator": "Charlie Puth",
        "niche": "music-musicians",
        "format": "Short"
      },
      {
        "videoId": "QlWWjFoFDYs",
        "url": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "5q5NKRCNsb4",
        "url": "https://www.youtube.com/watch?v=5q5NKRCNsb4",
        "creator": "Dude Perfect",
        "niche": "sports-athletics",
        "format": "Short"
      },
      {
        "videoId": "kVk_Nwca6Wk",
        "url": "https://www.youtube.com/watch?v=kVk_Nwca6Wk",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "uz4kL66Iwa0",
        "url": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
        "creator": "IShowSpeed (Darren Watkins Jr.)",
        "niche": "gaming",
        "format": "Short"
      },
      {
        "videoId": "WXnioZZVXtA",
        "url": "https://www.youtube.com/watch?v=WXnioZZVXtA",
        "creator": "Ali Abdaal",
        "niche": "education-learning",
        "format": "Short"
      },
      {
        "videoId": "AzNj9WTq_aY",
        "url": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "JqVtNEQJQaY",
        "url": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "Short"
      },
      {
        "videoId": "xoxhDk-hwuo",
        "url": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
        "creator": "Mark Rober",
        "niche": "science-fun-facts",
        "format": "long-form"
      },
      {
        "videoId": "6mdwWB9shMM",
        "url": "https://www.youtube.com/watch?v=6mdwWB9shMM",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "long-form"
      },
      {
        "videoId": "O-vccak2uzQ",
        "url": "https://www.youtube.com/watch?v=O-vccak2uzQ",
        "creator": "Supercar Blondie (Alex Hirschi)",
        "niche": "cars-automotive",
        "format": "Short"
      },
      {
        "videoId": "BT2ARyMGTPY",
        "url": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "long-form"
      },
      {
        "videoId": "QkFI-NDnRak",
        "url": "https://www.youtube.com/watch?v=QkFI-NDnRak",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "vst1ykg6HYE",
        "url": "https://www.youtube.com/watch?v=vst1ykg6HYE",
        "creator": "Shea McGee (Studio McGee)",
        "niche": "home-interior-diy",
        "format": "Short"
      },
      {
        "videoId": "4ggy3GX9HTM",
        "url": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "clmFWDE9NUs",
        "url": "https://www.youtube.com/watch?v=clmFWDE9NUs",
        "creator": "Gaur Gopal Das",
        "niche": "spirituality-faith",
        "format": "Short"
      },
      {
        "videoId": "i-ielY_9WJ0",
        "url": "https://www.youtube.com/watch?v=i-ielY_9WJ0",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "pbeaUrkWgwQ",
        "url": "https://www.youtube.com/watch?v=pbeaUrkWgwQ",
        "creator": "Devon Rodriguez",
        "niche": "art-design",
        "format": "Short"
      },
      {
        "videoId": "4dewVn5ggq0",
        "url": "https://www.youtube.com/watch?v=4dewVn5ggq0",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "long-form"
      },
      {
        "videoId": "MrgTfzp51Sw",
        "url": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
        "creator": "Olivia Palermo",
        "niche": "luxury-wealth-display",
        "format": "Short"
      }
    ]
  }
];

const EVIDENCE_BY_ID = new Map(ML_CROSS_NICHE_EVIDENCE.map((e) => [e.entryId, e]));

function sourceLabelFor(entryId: string): string {
  const e = EVIDENCE_BY_ID.get(entryId);
  if (!e) throw new Error(`missing ML cross-niche evidence for ${entryId}`);
  const sources = e.sources
    .map((s) => `${s.videoId} (${s.creator}; ${s.niche}; ${s.format}; ${s.url})`)
    .join('; ');
  return (
    `ML cross-niche distillation (niche-aggregates.json, 89 profiles: ` +
    `61 Short, 28 long-form) · n=${e.n} videos · ${e.distinctCreators} ` +
    `distinct creators · Short ${e.shortForm}, long-form ${e.longForm} · ` +
    `sources: ${sources} · licence unknown`
  );
}

type EntrySpec = Omit<
  KnowledgeBookEntry,
  'sourceHandle' | 'sourcePostId' | 'sourceLabel' | 'sourceUrl' | 'licence'
>;

function makeEntry(spec: EntrySpec): KnowledgeBookEntry {
  const e = EVIDENCE_BY_ID.get(spec.id);
  if (!e) throw new Error(`missing ML cross-niche evidence for ${spec.id}`);
  return {
    ...spec,
    sourceHandle: 'multiple creators (see sourceLabel)',
    sourcePostId: e.sources.map((s) => s.videoId).join(', '),
    sourceLabel: sourceLabelFor(spec.id),
    sourceUrl: e.sources[0]?.url,
    licence: 'licence unknown',
  };
}

export const ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES: KnowledgeBookEntry[] = [
  makeEntry({
    id: 'kb-ml-cross-hard-cut',
    name: 'ML cross-niche: Hard cut is the default transition (n=82, 30 creators)',
    aliases: ['hard cut default', 'cross-niche hard cut'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Exact-string per-video count of transitions="hard cut" across niche-aggregates.json (89 profiles). ' +
      ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Hard cut appears in 82/89 videos from 30 distinct creators: 54/61 Shorts and 28/28 long-form. ' +
      'It is the pooled default transition; fancier transitions are additions, not replacements. ' +
      'Exact-string matching undercounts synonyms, so 82 is a floor.',
    whenToUseIt:
      'Default every scene change to a hard cut and spend transition effort only where a beat needs marking; ' +
      'do not add decorative transitions to prove editing happened.',
    keywords: ['ml', 'cross-niche', 'hard cut', 'transition', 'default'],
    patternRules: [
      'Hard cut in 82/89 videos, 30 distinct creators (Short 54/61, long-form 28/28); exact-string floor',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-zoom-cut',
    name: 'ML cross-niche: Zoom cut as the secondary transition (n=12, 11 creators)',
    aliases: ['zoom cut secondary', 'cross-niche zoom cut'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Exact-string per-video count of transitions="zoom cut" across niche-aggregates.json. ' +
      ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Zoom cut is the second most common exact-string transition: 12/89 videos from 11 distinct creators, ' +
      'split evenly by format (6 Short, 6 long-form). Far behind hard cut (82/89), so it reads as an ' +
      'emphasis move, not a default. Exact-string matching undercounts zoom variants.',
    whenToUseIt:
      'Reserve zoom cuts for emphasis beats (reveal, punchline, key claim) on top of a hard-cut backbone.',
    keywords: ['ml', 'cross-niche', 'zoom cut', 'transition', 'emphasis'],
    patternRules: [
      'Zoom cut in 12/89 videos, 11 distinct creators (Short 6, long-form 6); exact-string floor',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-crossfade',
    name: 'ML cross-niche: Crossfade is long-form only in this sample (n=6, 5 creators)',
    aliases: ['crossfade long-form', 'cross-niche crossfade'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Exact-string per-video count of transitions="crossfade" across niche-aggregates.json. ' +
      ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Crossfade appears in 6/89 videos from 5 distinct creators, all 6 long-form (6/28 long-form, 0/61 Shorts). ' +
      'In this sample it is a long-form softening device, absent from Shorts. Exact-string matching ' +
      'undercounts fade synonyms, so treat the Shorts zero as "none recorded", not "never used".',
    whenToUseIt:
      'Use crossfades for long-form section changes or time passage; in short-form prefer hard/zoom cuts ' +
      'unless a deliberate soft beat is wanted.',
    keywords: ['ml', 'cross-niche', 'crossfade', 'transition', 'long-form'],
    patternRules: [
      'Crossfade in 6/89 videos, 5 distinct creators (Short 0/61, long-form 6/28); exact-string floor',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-hook-structure',
    name: 'ML cross-niche: A named hook beat opens the structure (n=71, 28 creators)',
    aliases: ['hook beat structure', 'cross-niche hook structure'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video count of structure tokens containing "hook" across niche-aggregates.json; ' +
      'exact-string structure="hook" alone is 50/89 from 28 creators. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'A hook-family structure beat (hook, hook montage, hook question, action hook, etc.) is recorded in ' +
      '71/89 videos from 28 distinct creators: 52/61 Shorts and 19/28 long-form. The exact string "hook" ' +
      'alone accounts for 50/89 (Short 34, long-form 16); the family grouping shows how much exact-string ' +
      'matching undercounts. The remaining 18 videos have no hook-labelled beat recorded, which is a ' +
      'labelling absence, not proof of a hookless opening.',
    whenToUseIt:
      'Plan an explicit opening hook beat in the structure before body beats, in both short and long form; ' +
      'audit generated scripts for a named hook beat rather than assuming one.',
    keywords: ['ml', 'cross-niche', 'hook', 'structure', 'opening'],
    patternRules: [
      'Hook-family structure beat in 71/89 videos, 28 distinct creators (Short 52/61, long-form 19/28); exact "hook" 50/89',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-closing-beat',
    name: 'ML cross-niche: Closing beat is near-universal long-form, minority Short (n=39, 22 creators)',
    aliases: ['closing beat outro cta', 'cross-niche outro'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video count of structure tokens containing outro/conclusion/cta/call to action across ' +
      'niche-aggregates.json; exact-string structure="outro" alone is 8/89 from 8 creators. ' +
      ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'A closing-family beat is recorded in 39/89 videos from 22 distinct creators, but the format split is ' +
      'the story: 25/28 long-form videos have one versus 14/61 Shorts. Shorts in this sample usually end ' +
      'without a labelled outro/CTA beat. Exact-string matching undercounts closing synonyms.',
    whenToUseIt:
      'Always plan a closing beat for long-form; for short-form, treat an outro/CTA as a deliberate choice ' +
      '(loop, payoff, or one matched ask), not a default tail.',
    keywords: ['ml', 'cross-niche', 'outro', 'cta', 'conclusion', 'structure'],
    patternRules: [
      'Closing-family beat in 39/89 videos, 22 distinct creators (Short 14/61, long-form 25/28); exact "outro" 8/89',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-zoom-punch-in',
    name: 'ML cross-niche: Zoom punch-in is the most common effect (n=40, 25 creators)',
    aliases: ['zoom punch-in effect', 'cross-niche punch-in'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video count of effects containing "zoom punch-in" (singular 31/89, plural 8/89, ' +
      'digital variant 1/89) across niche-aggregates.json. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Zoom punch-in family effects appear in 40/89 videos from 25 distinct creators (Short 24/61, ' +
      'long-form 16/28) — the most common effect family in the sample, ahead of every other exact-string ' +
      'effect. All 40 also use hard cuts. Exact-string matching undercounts punch-in synonyms.',
    whenToUseIt:
      'Use punch-ins to mark emphasis on a talking or static shot instead of cutting away; pair with the ' +
      'hard-cut backbone rather than replacing it.',
    keywords: ['ml', 'cross-niche', 'zoom punch-in', 'effect', 'emphasis'],
    patternRules: [
      'Zoom punch-in family in 40/89 videos, 25 distinct creators (Short 24/61, long-form 16/28); exact singular 31/89',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-slow-zoom',
    name: 'ML cross-niche: Slow-zoom / Ken Burns drift leans long-form (n=10, 9 creators)',
    aliases: ['ken burns slow zoom', 'cross-niche slow zoom'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video count of effects "ken burns slow zoom" (7/89, 6 creators) or "slow zoom" (3/89, ' +
      '3 creators) across niche-aggregates.json. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Slow-zoom family effects appear in 10/89 videos from 9 distinct creators (Short 4/61, long-form 6/28): ' +
      'proportionally more common in long-form, where stills and B-roll need motion. Exact-string matching ' +
      'undercounts drift/push-in synonyms.',
    whenToUseIt:
      'Add slow drift to still images and static B-roll so frames never sit frozen, especially in long-form ' +
      'or explainer stretches.',
    keywords: ['ml', 'cross-niche', 'ken burns', 'slow zoom', 'b-roll'],
    patternRules: [
      'Slow-zoom family in 10/89 videos, 9 distinct creators (Short 4/61, long-form 6/28)',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-speed-change',
    name: 'ML cross-niche: Speed-change effects, ramping Short-only here (n=8, 7 creators)',
    aliases: ['slow motion speed ramping', 'cross-niche speed change'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video count of effects "slow motion" (5/89, 4 creators) or "speed ramping" (4/89, ' +
      '4 creators, all Short) across niche-aggregates.json. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Speed-change family effects appear in 8/89 videos from 7 distinct creators (Short 6/61, long-form 2/28). ' +
      'Speed ramping specifically is recorded only in Shorts (4/61 Short, 0/28 long-form) in this sample. ' +
      'Small counts: a prior for action/demo beats, not a general rule. Exact-string matching undercounts synonyms.',
    whenToUseIt:
      'Use ramping/slow motion to stretch an action or reveal moment in short-form; do not sprinkle it over ' +
      'talking footage.',
    keywords: ['ml', 'cross-niche', 'slow motion', 'speed ramping', 'effect'],
    patternRules: [
      'Speed-change family in 8/89 videos, 7 distinct creators (Short 6/61, long-form 2/28); speed ramping 4/89, all Short',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-pacing-bands',
    name: 'ML cross-niche: Pacing bands by label and format (n=89, 30 creators)',
    aliases: ['pacing bands median shot', 'cross-niche pacing'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Median + range of avgShotLengthSec and cutsPerMinute over all 89 profiles in niche-aggregates.json, ' +
      'split by format and by Gemini pacing label. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'All 89 videos (30 creators): median 3.94s average shot (range 0.9-140s), median 13.7 cuts/min ' +
      '(range 0-64). Shorts (61): median 3.8s (0.9-140s), 14.2 cuts/min. Long-form (28): median 4.9s ' +
      '(1.6-130.7s), 12.25 cuts/min. By pacing label: fast (16 videos, 10 creators) median 1.35s shot ' +
      '(0.9-1.9s), 43.6 cuts/min (31-64); medium (34, 23 creators) median 3.225s (2.1-7.1s), 17.55 cuts/min; ' +
      'slow (39, 24 creators) median 8.0s (4.2-140s), 5.36 cuts/min. Fast is mostly Short (14/16); slow is the ' +
      'largest label in both formats (Short 26/61, long-form 13/28). Ranges are wide and outlier-driven ' +
      '(single-take videos), so medians are priors, never gates.',
    whenToUseIt:
      'Pick a pacing band by intended label first (fast ~1.35s median shot, medium ~3.2s, slow ~8s), then ' +
      'check format: do not assume short-form means fast — most Shorts here are medium or slow.',
    keywords: ['ml', 'cross-niche', 'pacing', 'avg shot', 'cuts per minute', 'median'],
    patternRules: [
      'Median avg shot: all 3.94s (n=89, 30 creators), Short 3.8s (n=61), long-form 4.9s (n=28); fast 1.35s, medium 3.225s, slow 8.0s',
      ML_CROSS_NICHE_CAVEAT,
      'Wide ranges (0.9-140s) are outlier-driven; medians are priors, not gates. Licence unknown',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-on-beat-fast',
    name: 'ML cross-niche: On-beat sync travels with fast pacing (n=32, 20 creators)',
    aliases: ['on-beat fast pacing', 'cross-niche music sync'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video musicSync and pacing labels across niche-aggregates.json; this entry\'s source set is the ' +
      'union of on-beat videos and fast-paced videos. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'On-beat music sync is recorded in 31/89 videos from 20 distinct creators (Short 22/61, long-form 9/28); ' +
      'off-beat is the majority (58/89, 27 creators). The association is with pacing: 15 of the 16 fast-paced ' +
      'videos are on-beat, while slow videos are mostly off-beat (33/39). Union source set here: n=32, ' +
      '20 creators (Short 23, long-form 9). Labels are Gemini judgements, not beat-tracked measurements.',
    whenToUseIt:
      'When cutting fast, sync cuts to the beat; when cutting medium/slow, do not force on-beat sync — ' +
      'off-beat is the pooled norm there.',
    keywords: ['ml', 'cross-niche', 'music sync', 'on-beat', 'fast pacing'],
    patternRules: [
      'On-beat in 31/89 videos, 20 distinct creators; 15/16 fast-paced videos on-beat; off-beat majority 58/89',
      ML_CROSS_NICHE_CAVEAT,
      'Music-sync labels are model judgements, not beat-tracked measurements. Licence unknown',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-caption-theme',
    name: 'ML cross-niche: Captions present in most videos, bold/white theme (n=65, 28 creators)',
    aliases: ['caption bold white theme', 'cross-niche captions'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video captionStyle presence and paraphrased keyword themes across niche-aggregates.json; ' +
      'no verbatim caption string is used as a rule. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'A non-empty caption style is recorded in 65/89 videos from 28 distinct creators (Short 41/61, ' +
      'long-form 24/28); 24/89 are caption-less as measured (Short 20, long-form 4). Among the 65 captioned ' +
      'videos, paraphrased themes: white text in 57, bold weight in 41, sans-serif in 35, centred placement ' +
      'in 29 (Short 26/41 captioned Shorts vs long-form 3/24). Free-text keyword counts undercount synonyms ' +
      'and paraphrases, so these are floors.',
    whenToUseIt:
      'Default to captions on, bold white sans-serif as the starting treatment, centred for short-form; ' +
      'caption-less is a deliberate choice, more common in Shorts here than long-form.',
    keywords: ['ml', 'cross-niche', 'captions', 'bold', 'white', 'sans-serif'],
    patternRules: [
      'Captions present 65/89, 28 distinct creators (Short 41/61, long-form 24/28); themes among captioned: white 57, bold 41, sans-serif 35, centred 29',
      ML_CROSS_NICHE_CAVEAT,
      'Caption themes are paraphrased keyword counts (floors), never a verbatim string rule. Licence unknown',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-caption-pop',
    name: 'ML cross-niche: Pop-in caption animation, word-level leans Short (n=31, 19 creators)',
    aliases: ['caption pop-in animation', 'cross-niche caption animation'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video captionAnimation keyword themes across niche-aggregates.json; exact "fade in" is 7/89 ' +
      'from 7 creators and exact "none" is 8/89 from 6 creators. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'A pop-family caption animation (pop-in variants in the free-text label) is recorded in 31/89 videos ' +
      'from 19 distinct creators (Short 21/61, long-form 10/28). Word-level caption animation is recorded ' +
      'in 16/89 from 13 creators, mostly Short (14/61 Short vs 2/28 long-form). Keyword counts over ' +
      'free text undercount paraphrases, so these are floors.',
    whenToUseIt:
      'Default caption reveal to pop-in; use word-by-word reveal mainly for short-form pace, and fade/static ' +
      'treatments for calmer long-form stretches.',
    keywords: ['ml', 'cross-niche', 'caption animation', 'pop-in', 'word-by-word'],
    patternRules: [
      'Pop-family caption animation in 31/89 videos, 19 distinct creators (Short 21/61, long-form 10/28); word-level 16/89, mostly Short',
      ML_CROSS_NICHE_CAVEAT,
      'Licence unknown; technique/pattern reference only',
    ],
  }),
  makeEntry({
    id: 'kb-ml-cross-hook-immediate-direct',
    name: 'ML cross-niche: Immediate / direct-address hook theme (n=53, 25 creators)',
    aliases: ['immediate direct hook', 'cross-niche hook style'],
    entryType: 'editing_method',
    category: 'ML Cross-Niche Patterns (Gemini-measured)',
    whereItComesFrom:
      'Per-video hookStyle paraphrased keyword themes across niche-aggregates.json; every hookStyle string ' +
      'is unique (89 distinct), so no verbatim string is used as a rule. ' + ML_CROSS_NICHE_CAVEAT,
    whatItDoes:
      'Hook descriptions carrying an immediacy theme appear in 31/89 videos from 20 distinct creators, ' +
      'heavily Short (27/61 Short vs 4/28 long-form); a direct-address theme appears in 27/89 from ' +
      '18 creators (Short 16, long-form 11). Union source set here: n=53, 25 creators (Short 39, ' +
      'long-form 14). Keyword counts over free text undercount paraphrases, so these are floors.',
    whenToUseIt:
      'Open short-form with an immediate, direct-to-viewer beat (claim, demo, or challenge in the first ' +
      'seconds) rather than a slow build; long-form can afford a slower open more often.',
    keywords: ['ml', 'cross-niche', 'hook', 'immediate', 'direct address'],
    patternRules: [
      'Immediate hook theme 31/89, 20 distinct creators (Short 27/61, long-form 4/28); direct-address theme 27/89, 18 creators; union n=53, 25 creators',
      ML_CROSS_NICHE_CAVEAT,
      'Hook themes are paraphrased keyword counts (floors), never a verbatim string rule. Licence unknown',
    ],
  }),
];
