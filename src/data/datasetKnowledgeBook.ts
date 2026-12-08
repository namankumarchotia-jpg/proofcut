/**
 * Dataset Knowledge Book entries — AVE + SHOT annotation-derived, 8 Dec 2026.
 *
 * Computed by scripts/analyse-ave-shot.py from annotation files only
 * (no videos downloaded, no Gemini calls, no model training):
 * - AVE (Anatomy of Video Editing, ECCV 2022): official label file linked
 *   from https://github.com/dawitmureja/AVE — 5,591 movie scenes,
 *   196,176 shots. Movie-derived, NOT reels, NOT niche data.
 * - SHOT / AutoShot (CVPRW 2023): kuaishou_v2.txt annotation file —
 *   648 unique short videos after de-duplication. General short-form,
 *   NOT niche data, frames only (no fps in file, no seconds conversion).
 *
 * Licence: AVE repo has no LICENSE file and no licence grant for the
 * annotations (citation requested; movie clips explicitly not owned by
 * the authors). SHOT repo code is MIT but no dataset/video licence was
 * found. Every entry therefore records "licence unknown" and must not be
 * presented as commercially cleared; only aggregate statistics are used,
 * annotations themselves are not redistributed. Owner licence decision
 * required before these entries are sold as part of ProofCut.
 *
 * Merged into KNOWLEDGE_BOOK_ENTRIES in ./knowledgeBook; matched entries
 * flow into the Stage 2 prompt via resolveKnowledgeBookContextForRun.
 */
import type { KnowledgeBookEntry } from './knowledgeBook';

const AVE_SOURCE = {
  sourceHandle: 'AVE dataset (Anatomy of Video Editing, ECCV 2022)',
  sourcePostId: 'ave-annotations-5591-scenes',
  sourceLabel:
    'AVE annotations: 5,591 movie scenes, 196,176 shots (official label file via github.com/dawitmureja/AVE, analysed 8 Dec 2026) — movie-derived, not reels',
  sourceUrl: 'https://github.com/dawitmureja/AVE',
  licence: 'licence unknown (no licence grant in AVE repo; citation requested; aggregate stats only)',
};

const SHOT_SOURCE = {
  sourceHandle: 'SHOT / AutoShot dataset (CVPRW 2023)',
  sourcePostId: 'shot-kuaishou-v2-648-videos',
  sourceLabel:
    'SHOT annotations (kuaishou_v2.txt): 648 unique short videos after de-duplication, 7,875 boundary pairs (analysed 8 Dec 2026) — general short-form, not niche data',
  sourceUrl: 'https://github.com/wentaozhu/AutoShot',
  licence: 'licence unknown (repo code MIT; no dataset/video licence found; aggregate stats only)',
};

export const DATASET_KNOWLEDGE_BOOK_ENTRIES: KnowledgeBookEntry[] = [
  {
    id: 'kb-dataset-ave-shot-scale',
    name: 'Dataset: AVE shot-scale variety, medium anchor (movie-derived)',
    aliases: ['ave shot scale', 'shot scale variety', 'medium anchor framing'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...AVE_SOURCE,
    whereItComesFrom:
      'Computed from AVE shot-size labels on 196,176 shots in 5,591 movie scenes. Labels are multi-valued on some shots, so shares can sum above 100%.',
    whatItDoes:
      'Medium is the anchor scale: 74.71% of shots carry a medium label, close-up 14.93%, wide 12.77%, extreme-wide 1.11%, extreme-close-up 0.39% (n=196,176 shots). Scenes still vary scale: median 3 distinct shot sizes per scene, 52.69% of scenes use 3+ sizes, 70.15% contain a wide/extreme-wide and 58.09% contain a close-up/extreme-close-up (n=5,591 scenes). Adjacent shots keep the same primary size 70.12% of the time (133,479 of 190,352 adjacent pairs) — variety is paced, not changed every cut.',
    whenToUseIt:
      'Generation guidance: default scene framing to medium, plan at least one wider establishing beat and one closer emphasis beat in a multi-scene reel, and do not change scale on every cut. Movie-derived grammar; scale it to vertical reels, do not copy film pacing.',
    keywords: ['dataset', 'ave', 'movie-derived', 'shot scale', 'framing', 'medium', 'close-up', 'wide'],
    patternRules: [
      'Shot-size label shares: medium 74.71%, close-up 14.93%, wide 12.77%, extreme-wide 1.11%, extreme-close-up 0.39% (n=196,176 shots, multi-label)',
      'Median 3 distinct shot sizes per scene; 52.69% of scenes use 3+ sizes (n=5,591 scenes)',
      'Adjacent shots share the same primary size 70.12% of the time (133,479/190,352 pairs)',
      'Apply: medium as anchor, one wide + one close beat per multi-scene reel, scale changes paced not per-cut',
      'Source: AVE annotations, movie-derived not reels; licence unknown',
    ],
    searchKeywords: 'shot scale framing medium close-up wide establishing',
  },
  {
    id: 'kb-dataset-ave-opening-scale',
    name: 'Dataset: AVE opening-shot scale (movie-derived)',
    aliases: ['ave opening shot', 'establishing shot pattern', 'opening scale'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...AVE_SOURCE,
    whereItComesFrom:
      'Computed from the first labelled shot of each of 5,591 AVE movie scenes, ordered by start-time.',
    whatItDoes:
      'Scenes open medium 67.47% of the time, wide 21.70%, close-up 8.10%, extreme-wide 2.47% (n=5,591 scenes). A wide/extreme-wide opener occurs in 24.16% of scenes, and when it does, the next shot moves closer (medium/close-up/extreme-close-up) in 76.02% of those scenes. Film scenes therefore usually establish at medium-or-wider before tightening.',
    whenToUseIt:
      'Generation guidance: open on a readable medium/wide establishing frame, then tighten for the hook detail — unless the chosen learned creator style (n-labelled) says otherwise. Movie-derived; reels often invert this with a close hook, so treat as contrast, not a reel rule.',
    keywords: ['dataset', 'ave', 'movie-derived', 'establishing shot', 'opening', 'first shot'],
    patternRules: [
      'First-shot size: medium 67.47%, wide 21.70%, close-up 8.10%, extreme-wide 2.47% (n=5,591 scenes)',
      'Wide/extreme-wide opener in 24.16% of scenes; next shot moves closer in 76.02% of those',
      'Apply: establish readable, then tighten; learned reel styles override this film pattern',
      'Source: AVE annotations, movie-derived not reels; licence unknown',
    ],
    searchKeywords: 'establishing opening first shot wide medium',
  },
  {
    id: 'kb-dataset-ave-shot-duration',
    name: 'Dataset: AVE shot-duration spread (movie-derived)',
    aliases: ['ave shot duration', 'shot duration variability', 'film pacing spread'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...AVE_SOURCE,
    whereItComesFrom:
      'Computed from AVE start-time/end-time labels (seconds in the file); 195,887 shots with valid positive duration, 289 invalid-duration shots excluded.',
    whatItDoes:
      'Movie shot durations are wide-spread, not metronomic: mean 3.82s, median 2.34s, p25 1.33s, p75 4.30s, p90 7.88s (n=195,887 shots). 15.26% of shots are under 1s, 42.15% under 2s, 79.59% under 5s. Within scenes with 5+ shots, duration coefficient of variation has median 0.83 (n=5,500 scenes) — short and long shots are deliberately mixed. Scene span median is 134.38s with median 29 shots/scene, i.e. long-form film rhythm, about 15.04 cuts/minute across scene span.',
    whenToUseIt:
      'Generation guidance: vary scene lengths around the pacing-plan average instead of equal slices (mix shorter beats with one longer hold). Do NOT import the 3.82s mean or 15 cuts/minute as reel pacing — that is film-scene rhythm; reel pacing comes from the distilled creator styles.',
    keywords: ['dataset', 'ave', 'movie-derived', 'shot duration', 'pacing', 'variability'],
    patternRules: [
      'Shot duration: mean 3.82s, median 2.34s, p25 1.33s, p75 4.30s, p90 7.88s (n=195,887 shots)',
      '15.26% of shots under 1s; 42.15% under 2s; 79.59% under 5s',
      'Within-scene duration CV median 0.83 (n=5,500 scenes with 5+ shots): mix short beats with longer holds',
      'Film rhythm only (~15.04 cuts/min of scene span); never use as reel pacing target',
      'Source: AVE annotations, movie-derived not reels; licence unknown',
    ],
    searchKeywords: 'shot duration pacing variability rhythm hold',
  },
  {
    id: 'kb-dataset-ave-angle-motion',
    name: 'Dataset: AVE angle and camera-motion restraint (movie-derived)',
    aliases: ['ave camera angle', 'eye-level restraint', 'camera motion restraint'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...AVE_SOURCE,
    whereItComesFrom:
      'Computed from AVE shot-angle and shot-motion labels on 196,176 shots (multi-label shares).',
    whatItDoes:
      'Eye-level dominates: 84.17% of shots carry eye-level, low-angle 10.37%, high-angle 8.31%, overhead 0.57%, aerial 0.23% (n=196,176 shots). Motion is mostly handheld (51.77%) or locked (43.63%); pan 4.23%, zoom 3.68%, tilt 2.84%. Median 2 distinct angles per scene (n=5,591). Expressive angles/moves are accents, not the default.',
    whenToUseIt:
      'Generation guidance: keep the default camera eye-level and either locked or gently handheld; reserve low/high angle, pan or zoom for one deliberate accent beat per reel instead of constant movement. Movie-derived restraint, adapted to vertical reels.',
    keywords: ['dataset', 'ave', 'movie-derived', 'camera angle', 'eye-level', 'handheld', 'locked'],
    patternRules: [
      'Angle label shares: eye-level 84.17%, low-angle 10.37%, high-angle 8.31% (n=196,176 shots, multi-label)',
      'Motion label shares: handheld 51.77%, locked 43.63%, pan 4.23%, zoom 3.68%, tilt 2.84%',
      'Median 2 distinct angles per scene (n=5,591 scenes)',
      'Apply: eye-level locked/handheld default, one expressive angle or move as accent',
      'Source: AVE annotations, movie-derived not reels; licence unknown',
    ],
    searchKeywords: 'camera angle eye-level handheld locked pan zoom',
  },
  {
    id: 'kb-dataset-ave-coverage',
    name: 'Dataset: AVE coverage types — single, two-shot, over-shoulder (movie-derived)',
    aliases: ['ave coverage', 'dialogue coverage', 'two-shot over shoulder'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...AVE_SOURCE,
    whereItComesFrom:
      'Computed from AVE shot-type labels on 196,176 shots (multi-label shares).',
    whatItDoes:
      'Coverage is person-led: single 46.97% of shots, two-shot 19.67%, over-the-shoulder (ots) 16.10%, insert 9.42%, group-shot 8.86%, three-shot 5.08% (n=196,176 shots). Inserts — cutaway detail shots — are a regular minority beat, not decoration. Human subject label on 83.76% of shots.',
    whenToUseIt:
      'Generation guidance for two-person/agency dialogue reels: alternate single and two-shot/over-shoulder framing, and plan roughly one insert/cutaway detail beat in a multi-scene reel. Movie dialogue grammar; adapt to vertical framing.',
    keywords: ['dataset', 'ave', 'movie-derived', 'coverage', 'two-shot', 'over-the-shoulder', 'insert', 'dialogue'],
    patternRules: [
      'Shot-type label shares: single 46.97%, two-shot 19.67%, ots 16.10%, insert 9.42%, group-shot 8.86% (n=196,176 shots, multi-label)',
      'Human subject on 83.76% of shots',
      'Apply: alternate single/two-shot coverage, plan an insert cutaway beat',
      'Source: AVE annotations, movie-derived not reels; licence unknown',
    ],
    searchKeywords: 'coverage dialogue two-shot over shoulder insert cutaway',
  },
  {
    id: 'kb-dataset-shot-cut-density',
    name: 'Dataset: SHOT short-form cut density (general short-form)',
    aliases: ['shot cut density', 'short-form cut density', 'general short-form pacing'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...SHOT_SOURCE,
    whereItComesFrom:
      'Computed from SHOT kuaishou_v2.txt: 738 entries de-duplicated to 648 unique videos, 7,875 boundary pairs. No fps in the file, so frames are never converted to seconds here. Paper figures (853 videos, 39.5s avg video, 2.59s avg shot) are the authors\', cited separately.',
    whatItDoes:
      'General short-form in this sample is cut-dense: median 12 shots per video (mean 13.15, p25 8, p75 17, n=648 videos). Transition width is exactly 1 frame for 83.61% of 7,875 boundaries — mostly hard cuts — while 16.01% are wider gradual transitions. Only 0.15% of videos have zero cuts.',
    whenToUseIt:
      'Generation guidance: a 20-30s reel with roughly 8-17 shots sits inside this general short-form interquartile range, and hard cuts are the default transition. General baseline only (ads/game-heavy sample, faces obscured in source) — niche pacing still comes from distilled creator styles.',
    keywords: ['dataset', 'shot', 'autoshot', 'general short-form', 'cut density', 'hard cut'],
    patternRules: [
      'Shots per video: median 12, mean 13.15, p25 8, p75 17 (n=648 unique videos)',
      'Transition width exactly 1 frame: 83.61% of 7,875 boundaries (mostly hard cuts); 16.01% gradual',
      'Paper figures cited as theirs: 853 videos, 39.5s avg video, 2.59s avg shot — not our measurement',
      'Apply: 8-17 shots per reel is in-range generally; hard cut default',
      'Source: SHOT annotations, general short-form not niche; licence unknown',
    ],
    searchKeywords: 'short-form cut density hard cut shots per video',
  },
  {
    id: 'kb-dataset-shot-length-spread',
    name: 'Dataset: SHOT shot-length spread in frames (general short-form)',
    aliases: ['shot length spread', 'short-form shot length frames'],
    entryType: 'editing_method',
    category: 'Dataset Editing Patterns (AVE/SHOT annotations)',
    ...SHOT_SOURCE,
    whereItComesFrom:
      'Computed from the 334 SHOT videos with a total-frame count and internally consistent boundaries: 4,686 shots. Frames only — no fps in annotations, no seconds conversion invented.',
    whatItDoes:
      'Shot lengths in frames are right-skewed: median 46 frames, mean 69.88, p25 25, p75 82, p90 130, p95 189 (n=4,686 shots). 10.44% of shots are under 15 frames (flash beats) and 7.66% exceed 150 frames (long holds). Short-form rhythm mixes many short shots with occasional holds rather than uniform lengths.',
    whenToUseIt:
      'Generation guidance: mirror the spread qualitatively — mostly short scenes, a few flash beats, one longer hold — using the pacing plan\'s seconds, never converting these frame counts to seconds. General short-form baseline, not a niche rule.',
    keywords: ['dataset', 'shot', 'autoshot', 'general short-form', 'shot length', 'frames', 'spread'],
    patternRules: [
      'Shot length frames: median 46, mean 69.88, p25 25, p75 82, p90 130 (n=4,686 shots, 334 videos)',
      '10.44% of shots under 15 frames; 7.66% over 150 frames',
      'Frames only: no fps in file, never convert to seconds',
      'Apply: mostly short scenes + flash beats + one longer hold, timed by pacing plan',
      'Source: SHOT annotations, general short-form not niche; licence unknown',
    ],
    searchKeywords: 'shot length frames spread flash beat hold',
  },
];
