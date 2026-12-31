import { DISTILLED_KNOWLEDGE_BOOK_ENTRIES } from './distilledKnowledgeBook';
import { PER_NICHE_KNOWLEDGE_BOOK_ENTRIES } from './perNicheKnowledgeBook';
import { DATASET_KNOWLEDGE_BOOK_ENTRIES } from './datasetKnowledgeBook';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261215 } from './techniqueKnowledgeBook20261215';
import { ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES } from './mlCrossNicheKnowledgeBook';
import { SAVED_INSTAGRAM_KNOWLEDGE_BOOK_20261215 } from './savedInstagramKnowledgeBook20261215';
import { DEFERRED_KNOWLEDGE_BOOK_20261215 } from './deferredKnowledgeBook20261215';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261216 } from './techniqueKnowledgeBook20261216';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261217 } from './techniqueKnowledgeBook20261217';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261218 } from './techniqueKnowledgeBook20261218';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261219 } from './techniqueKnowledgeBook20261219';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261220 } from './techniqueKnowledgeBook20261220';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261221 } from './techniqueKnowledgeBook20261221';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261222 } from './techniqueKnowledgeBook20261222';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261223 } from './techniqueKnowledgeBook20261223';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261224 } from './techniqueKnowledgeBook20261224';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261225 } from './techniqueKnowledgeBook20261225';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261226 } from './techniqueKnowledgeBook20261226';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261227 } from './techniqueKnowledgeBook20261227';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261228 } from './techniqueKnowledgeBook20261228';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261229 } from './techniqueKnowledgeBook20261229';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261230 } from './techniqueKnowledgeBook20261230';
import { TECHNIQUE_KNOWLEDGE_BOOK_20261231 } from './techniqueKnowledgeBook20261231';

export type KnowledgeEntryType =
  | 'editing_method'
  | 'repurposing_prompt';

export interface KnowledgeBookEntry {
  id: string;
  name: string;
  aliases?: string[];
  entryType: KnowledgeEntryType;
  category: string;
  /** Creator handle or catalog source (e.g. "@bendoescareer") */
  sourceHandle: string;
  /** Exact Instagram post/reel ID or catalog ref from @__dead_deeds__ saved posts */
  sourcePostId: string;
  /** Full source reference string shown in UI & provenance */
  sourceLabel: string;
  sourceUrl?: string;
  /** Recorded licence or "licence unknown" (never gates or blocks fetches) */
  licence: string;
  whereItComesFrom: string;
  whatItDoes: string;
  whenToUseIt: string;
  keywords: string[];
  artist?: string;
  slangTerms?: string[];
  patternRules?: string[];
  /** Visual search fallback keywords when translating a meme/method into B-roll */
  searchKeywords?: string;
}

/**
 * Documented Asset Lookup Order per type:
 * - Always prefers live keyword/tag API searches or creator originals first where available,
 *   and uses the curated Knowledge Book by exact/alias NAME as structured fallback or guidance.
 */
export const LOOKUP_ORDER: Record<
  KnowledgeEntryType,
  {
    primary: string;
    fallback: string;
    notes: string;
  }
> = {
  editing_method: {
    primary:
      '1) Knowledge Book lookupEditingMethodByName(name) for named caption motions, transitions, pacing rules, script skills & motion repos',
    fallback:
      '2) ThemePack & AutoTheme run settings defaults (e.g. 8–12s re-hook pacing rule, Studio 9:16 Karaoke Canvas)',
    notes:
      'Includes all 18 text animations, Viral Script Skill rules, and evaluated motion-design repos (librosa, Lemo Opuscar, Video ShotCraft, Blender MCP, Manim, pixelfx, React Three Rapier).',
  },
  repurposing_prompt: {
    primary:
      '1) Knowledge Book lookupRepurposingPromptByName(name) from the 6-prompt long-to-week workflow',
    fallback:
      '2) Built-in Stage 2 content engine carousel/thread/clip adaptation',
    notes:
      'Turns one long-form video into 7-slide carousel, 5-post thread, short newsletter, clip finder (3 clips), quote cards (5 lines), and hook remix (10 hooks).',
  },
};

function makeIgSavedSource(handle: string, postId: string): {
  sourceHandle: string;
  sourcePostId: string;
  sourceLabel: string;
  sourceUrl: string;
} {
  return {
    sourceHandle: handle,
    sourcePostId: postId,
    sourceLabel: `Instagram saved (@__dead_deeds__) · ${handle} · reel/post ${postId}`,
    sourceUrl: `https://www.instagram.com/reel/${postId}/`,
  };
}

const BEND_TEXT_SRC = makeIgSavedSource('@bendoescareer', 'DgoQJnxt4pA');
const DENNIS_REPURPOSE_SRC = makeIgSavedSource('@dennisthinks_', 'DgnjnnnFM1F');
const AANSH_SCRIPT_SRC = makeIgSavedSource('@aansh.ai', 'DgmvSkbk6K8');
const SANSSER_MOTION_SRC = makeIgSavedSource('@sansser.ai', 'DgkQYUjOa5e');

function buildTextAnimationEntry(
  idSuffix: string,
  name: string,
  whatItDoes: string,
  whenToUseIt: string,
  extraKeywords: string[]
): KnowledgeBookEntry {
  return {
    id: `kb-anim-${idSuffix}`,
    name,
    aliases: [name.toLowerCase(), `${name} animation`, `${name} text`],
    entryType: 'editing_method',
    category: 'Text Animation (Motion & Captions)',
    ...BEND_TEXT_SRC,
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: `${BEND_TEXT_SRC.sourceHandle} (reel ${BEND_TEXT_SRC.sourcePostId})`,
    whatItDoes,
    whenToUseIt,
    keywords: ['text animation', 'caption', 'motion', name.toLowerCase(), ...extraKeywords],
  };
}

export const KNOWLEDGE_BOOK_ENTRIES: KnowledgeBookEntry[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. TEXT ANIMATIONS — 18 Styles from @bendoescareer (reel DgoQJnxt4pA)
  // ═══════════════════════════════════════════════════════════════════════════
  buildTextAnimationEntry(
    'split-flap',
    'split flap',
    'Characters flip mechanically through rotating letter cards before locking onto the headline word.',
    'Use on numbers, schedules, flight/countdown reveals, or late-night time stamps like "12:30 AM".',
    ['airport board', 'clock', 'flip', 'countdown']
  ),
  buildTextAnimationEntry(
    'typewriter',
    'typewriter',
    'Reveals text letter-by-letter with a subtle cursor pulse simulating real typing cadence.',
    'Use for quiet late-night confessions, coding/terminal breakdowns, or intimate journal lines.',
    ['typing', 'cursor', 'confession', 'journal']
  ),
  buildTextAnimationEntry(
    'scramble-decode',
    'scramble decode',
    'Cycles random glyphs/letters rapidly in place before resolving into clear readable words.',
    'Use on secret stats, mystery reveals, tech breakdowns, or counter-intuitive truth hooks.',
    ['cipher', 'glitch', 'matrix', 'decode']
  ),
  buildTextAnimationEntry(
    'mask-rise',
    'mask rise',
    'Lifts clean typography upward out of an invisible horizontal clip mask edge.',
    'Use for crisp editorial headlines, sleek B2B hooks, and minimalist scene lower-thirds.',
    ['slide up', 'reveal', 'editorial', 'clean']
  ),
  buildTextAnimationEntry(
    'gradient-flow',
    'gradient flow',
    'Sweeps a multi-stop colour shimmer continuously across bold display text.',
    'Use on payoff phrases, AI/future topics, or highlight words inside a calm dark frame.',
    ['shimmer', 'colour', 'accent', 'highlight']
  ),
  buildTextAnimationEntry(
    'word-stagger',
    'word stagger',
    'Pops or eases words in one beat after another synced to speech cadence.',
    'Use for spoken narration hooks so eyes lock onto each rhythmic beat without wall-of-text fatigue.',
    ['karaoke', 'rhythm', 'beats', 'spoken']
  ),
  buildTextAnimationEntry(
    'variable-weight',
    'variable weight',
    'Morphs font weight smoothly from light to black or italic on the operative stress word.',
    'Use to make one shocking word punch through a deadpan sentence without changing layout.',
    ['typography', 'weight', 'emphasis', 'contrast']
  ),
  buildTextAnimationEntry(
    'marker-highlight',
    'marker highlight',
    'Sweeps a highlighter bar behind the key claim or number as soon as the voice hits it.',
    'Use on money figures, news screenshots, receipts, and save-worthy takeaway lines.',
    ['highlighter', 'swatch', 'proof', 'receipt']
  ),
  buildTextAnimationEntry(
    'number-count-up',
    'number count-up',
    'Animates a statistic rapidly rolling up (or down) to lock on the exact shocking figure.',
    'Use whenever the hook leads with percentages, follower counts, rupee/dollar losses, or time lost.',
    ['counter', 'stats', '90%', 'metric', 'finance']
  ),
  buildTextAnimationEntry(
    'rotating-word',
    'rotating word',
    'Keeps the sentence frame fixed while cycling 3–4 contrasting nouns or verbs through one slot.',
    'Use in the first 3 seconds to compare audience archetypes ("builders", "savers", "scrollers").',
    ['slot swap', 'carousel text', 'comparison']
  ),
  buildTextAnimationEntry(
    'scroll-reveal',
    'scroll reveal',
    'Unveils stacked lines progressively upward as if scrolling through a live thread or feed.',
    'Use for multi-line stories, mini-essays, and DM/comment breakdown reels.',
    ['feed', 'stack', 'vertical scroll']
  ),
  buildTextAnimationEntry(
    'outline-to-fill',
    'outline to fill',
    'Starts headline words as hollow strokes and snaps them to solid fill on the beat drop.',
    'Use on chorus transitions, turning points, or dramatic "until this happened" scene cuts.',
    ['stroke', 'hollow', 'beat drop', 'impact']
  ),
  buildTextAnimationEntry(
    'rgb-glitch',
    'RGB glitch',
    'Briefly splits red/cyan colour channels with micro horizontal jitter frames.',
    'Use sparingly on warning twists, conspiracy/myth-bust cuts, or sudden tension shifts.',
    ['chromatic', 'distortion', 'twist', 'warning']
  ),
  buildTextAnimationEntry(
    'text-on-a-path',
    'text on a path',
    'Flows typography along a custom curve, orbit, or circular badge framing the subject.',
    'Use for playful pop edits, stamp badges, or wrapping focal objects cleanly.',
    ['curved', 'circle', 'badge', 'path']
  ),
  buildTextAnimationEntry(
    'squiggle-underline',
    'squiggle underline',
    'Draws a hand-drawn wavy underline beneath a key phrase mid-sentence.',
    'Use for friendly conversational emphasis in Hinglish or personal creator storytelling.',
    ['underline', 'hand drawn', 'emphasis', 'sketch']
  ),
  buildTextAnimationEntry(
    '3d-extrude',
    '3D extrude',
    'Tilts text with layered depth shadow and perspective pop over dark moody backgrounds.',
    'Use for bold punchy hooks and hero thumbnail cover titles that must read on small screens.',
    ['depth', 'perspective', 'cover', 'bold']
  ),
  buildTextAnimationEntry(
    'text-mask',
    'text mask',
    'Plays moving stock footage or glowing texture visible strictly inside oversized display letterforms.',
    'Use for dramatic 2-second intro title cards before cutting into voiceover scenes.',
    ['knockout', 'title card', 'clip inside text']
  ),
  buildTextAnimationEntry(
    'strike-and-replace',
    'strike and replace',
    'Crosses out a conventional myth with a slash line and replaces it immediately with the real truth.',
    'Use for contrarian myth-busting hooks ("Stop saving cash" -> "Beat inflation first").',
    ['strikethrough', 'myth bust', 'contrarian', 'correction']
  ),

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. REPURPOSING — 6-Prompt Method from @dennisthinks_ (reel DgnjnnnFM1F)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'kb-repurpose-7-slide-carousel',
    name: '7-slide carousel',
    aliases: ['carousel', '7 slide carousel', 'ig carousel'],
    entryType: 'repurposing_prompt',
    category: '6-Prompt Repurposing System',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'Editorial prompt framework (original output owned by creator)',
    whereItComesFrom: `${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId})`,
    whatItDoes:
      'Condenses one long video into 7 crisp Instagram/LinkedIn slides: hook cover, problem, 3–4 tight steps/examples, twist, and save-worthy summary slide.',
    whenToUseIt:
      'Use when Cold Skeptic or audience intent calls for a saveable carousel breakdown instead of forcing a talking reel.',
    keywords: ['repurpose', 'carousel', '7-slide', 'saves', 'long video'],
    patternRules: ['Slide 1 bold promise', '1 idea per slide', 'Slide 7 save/send takeaway'],
  },
  {
    id: 'kb-repurpose-5-post-thread',
    name: '5-post thread',
    aliases: ['thread', '5 post thread', 'x thread', 'threads'],
    entryType: 'repurposing_prompt',
    category: '6-Prompt Repurposing System',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'Editorial prompt framework',
    whereItComesFrom: `${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId})`,
    whatItDoes:
      'Breaks one core thesis into 5 tight standalone posts: hook claim, counter-intuitive evidence, tactical example, common trap, and closing punchline.',
    whenToUseIt:
      'Use after publishing a flagship reel or YouTube video to distribute its core insight across Threads / X / text captions.',
    keywords: ['repurpose', 'thread', '5-post', 'writing', 'distribution'],
  },
  {
    id: 'kb-repurpose-short-newsletter',
    name: 'short newsletter',
    aliases: ['newsletter', 'short email'],
    entryType: 'repurposing_prompt',
    category: '6-Prompt Repurposing System',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'Editorial prompt framework',
    whereItComesFrom: `${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId})`,
    whatItDoes:
      'Rewrites a long video transcript into a skimmable 250-word personal story + 1 actionable takeaway newsletter issue.',
    whenToUseIt:
      'Use for weekly subscriber recaps grounded strictly in proof and real video lessons without fluff.',
    keywords: ['repurpose', 'newsletter', 'email', 'long form'],
  },
  {
    id: 'kb-repurpose-clip-finder',
    name: 'clip finder',
    aliases: ['3 best clips', 'clip finder (3 best short clips)', 'long to short'],
    entryType: 'repurposing_prompt',
    category: '6-Prompt Repurposing System',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'Editorial prompt framework',
    whereItComesFrom: `${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId})`,
    whatItDoes:
      'Scans a long transcript to isolate the 3 self-contained 20–45s peak tension moments with clear start/end timestamps and opening hook lines.',
    whenToUseIt:
      'Use when feeding a long interview, podcast, or YouTube recording into Production Queue / Batch Jobs.',
    keywords: ['repurpose', 'clip finder', '3 clips', 'highlights', 'transcript'],
    patternRules: ['Pick 3 self-contained peaks', 'Must start with a clean question or bold claim', 'End on payoff'],
  },
  {
    id: 'kb-repurpose-quote-cards',
    name: 'quote cards',
    aliases: ['quote cards (5 screenshot-worthy lines)', '5 quote cards'],
    entryType: 'repurposing_prompt',
    category: '6-Prompt Repurposing System',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'Editorial prompt framework',
    whereItComesFrom: `${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId})`,
    whatItDoes:
      'Extracts 5 standalone single-sentence lines under 14 words designed specifically for mobile screenshots and Story reshares.',
    whenToUseIt:
      'Use on emotional, late-night reflection, or contrarian finance lines where viewers share text stills.',
    keywords: ['repurpose', 'quote', 'screenshot', 'stories', 'still post'],
  },
  {
    id: 'kb-repurpose-hook-remix',
    name: 'hook remix',
    aliases: ['hook remix (10 new hooks)', '10 new hooks', 'hook variations'],
    entryType: 'repurposing_prompt',
    category: '6-Prompt Repurposing System',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'Editorial prompt framework',
    whereItComesFrom: `${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId})`,
    whatItDoes:
      'Generates 10 distinct opening hook angles (question, mistake, stat, confession, contrarian) for the exact same proven script body.',
    whenToUseIt:
      'Use during Stranger Critique rework or when an existing topic scored well and needs fresh frame-0 openers for A/B testing.',
    keywords: ['repurpose', 'hook remix', '10 hooks', 'a/b test', 'rework'],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. VIRAL SCRIPT SKILL & PACING RULES — From @aansh.ai (post DgmvSkbk6K8)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'kb-skill-viral-script',
    name: 'Viral Script Skill',
    aliases: ['top 5-10 reels pattern', 'script skill', 'viral script extraction'],
    entryType: 'editing_method',
    category: 'Viral Script Skill & Story Structure',
    ...AANSH_SCRIPT_SRC,
    licence: 'Creator workflow pattern',
    whereItComesFrom: `${AANSH_SCRIPT_SRC.sourceHandle} (post ${AANSH_SCRIPT_SRC.sourcePostId})`,
    whatItDoes:
      'Feed your top 5–10 reels by views into an LLM to extract exact recurring patterns across hook, story arc, animation style, and pacing, saving it as a reusable script skill.',
    whenToUseIt:
      'Use whenever onboarding a workspace with winning reels or prompting Stage 2 script generation so new reels replicate proven retention DNA.',
    keywords: ['viral script', 'skill', 'top reels', 'pattern extraction', 'aansh'],
    patternRules: [
      'Name + Number hook in opening line',
      'Hook -> Stakes -> Twist -> Payoff 4-beat arc',
      'Consistent look, fonts & colours across the whole account',
      'Re-hook viewers with a fresh pattern interrupt every 8–12 seconds',
    ],
  },
  {
    id: 'kb-hook-name-number',
    name: 'Name + Number Hook',
    aliases: ['name+number hook', 'name and number hook'],
    entryType: 'editing_method',
    category: 'Hook Rule',
    ...AANSH_SCRIPT_SRC,
    licence: 'Script rule',
    whereItComesFrom: `${AANSH_SCRIPT_SRC.sourceHandle} (post ${AANSH_SCRIPT_SRC.sourcePostId})`,
    whatItDoes:
      'Anchors frame 0 with a concrete subject/actor ("90% of Indian savers", "RBI’s 6% trap") plus one hard countable number.',
    whenToUseIt:
      'Use as default opening hook pattern for finance, creator tooling, and explainer reels where vague openers cause immediate swipes.',
    keywords: ['hook', 'name+number', 'number hook', 'frame 0', 'opening'],
  },
  {
    id: 'kb-arc-hook-stakes-twist-payoff',
    name: 'Hook to Stakes to Twist to Payoff',
    aliases: ['hook -> stakes -> twist -> payoff', 'story arc', 'stakes twist payoff'],
    entryType: 'editing_method',
    category: 'Story Arc & Pacing Rule',
    ...AANSH_SCRIPT_SRC,
    licence: 'Script rule',
    whereItComesFrom: `${AANSH_SCRIPT_SRC.sourceHandle} (post ${AANSH_SCRIPT_SRC.sourcePostId})`,
    whatItDoes:
      'Structures 4 tight scenes cleanly: 1) Hook grabs curiosity, 2) Stakes explain personal cost, 3) Twist reframes the real cause, 4) Payoff delivers a save/send-worthy answer.',
    whenToUseIt:
      'Use across every 16–30s vertical reel instead of flat listicles.',
    keywords: ['story', 'arc', 'stakes', 'twist', 'payoff', 'structure'],
  },
  {
    id: 'kb-pacing-8-12s-rehook',
    name: 'New Hook Every 8–12 Seconds',
    aliases: ['a new hook every 8-12 seconds', '8-12s re-hook', 're-hook pacing'],
    entryType: 'editing_method',
    category: 'Pacing Rule',
    ...AANSH_SCRIPT_SRC,
    licence: 'Pacing rule',
    whereItComesFrom: `${AANSH_SCRIPT_SRC.sourceHandle} (post ${AANSH_SCRIPT_SRC.sourcePostId})`,
    whatItDoes:
      'Inserts a visual shot change, SFX cue, or narrative question reset every 8–12 seconds (or 3–5s per scene) so mid-video watch time never flatlines.',
    whenToUseIt:
      'Use on all explainer and story reels longer than 12 seconds.',
    keywords: ['pacing', '8-12 seconds', 'retention', 're-hook', 'pattern interrupt'],
  },
  {
    id: 'kb-style-consistent-look',
    name: 'Consistent Look, Fonts & Colours',
    aliases: ['consistent look', 'brand kit look', 'consistent fonts colours'],
    entryType: 'editing_method',
    category: 'Visual & Caption Consistency Rule',
    ...AANSH_SCRIPT_SRC,
    licence: 'Design rule',
    whereItComesFrom: `${AANSH_SCRIPT_SRC.sourceHandle} (post ${AANSH_SCRIPT_SRC.sourcePostId})`,
    whatItDoes:
      'Locks background tint, accent colour, font family, and caption style across reels so returning scrollers recognize the creator within 0.4s before hearing audio.',
    whenToUseIt:
      'Always active via ProofCut Brand Kit + explicit ThemePicker confirmation.',
    keywords: ['brand kit', 'fonts', 'colours', 'consistency', 'look'],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. MOTION-DESIGN REPOS — 7 Free GitHub Repos from @sansser.ai (DgkQYUjOa5e)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'kb-repo-librosa',
    name: 'librosa',
    aliases: ['librosa beat sync', 'beat-synced cuts'],
    entryType: 'editing_method',
    category: 'Motion & Audio DSP Repo (Beat-Synced Cuts)',
    ...SANSSER_MOTION_SRC,
    sourceUrl: 'https://github.com/librosa/librosa',
    licence: 'ISC Open-Source Python Library',
    whereItComesFrom: `github.com/librosa/librosa · ${SANSSER_MOTION_SRC.sourceLabel}`,
    whatItDoes:
      'Detects exact musical onset beats & tempo so visual transitions and caption hits snap squarely onto the beat.',
    whenToUseIt:
      'Wired as ProofCut’s beat-sync target (using built-in FFmpeg PCM onset DSP when librosa Python wheel is not installed in preview).',
    keywords: ['librosa', 'beat sync', 'bpm', 'audio', 'onset', 'cuts'],
  },
  {
    id: 'kb-repo-lemo-opuscar',
    name: 'Lemo Opuscar',
    aliases: ['lemo opuscar', '99 film styles', 'opuscar'],
    entryType: 'editing_method',
    category: 'Motion-Design GitHub Repo (Film Styles)',
    ...SANSSER_MOTION_SRC,
    licence: 'Open-source GitHub repo (Evaluated — external render package)',
    whereItComesFrom: `${SANSSER_MOTION_SRC.sourceHandle} (reel ${SANSSER_MOTION_SRC.sourcePostId})`,
    whatItDoes:
      'Ships 99 curated cinematic film colour grades, halation grain presets, and motion lens looks.',
    whenToUseIt:
      'Evaluated for desktop NLE/colour grading passes; ProofCut preview uses Brand Kit scrim & FFmpeg contrast grading as live fallback.',
    keywords: ['lemo opuscar', 'film styles', '99 film styles', 'colour grade', 'lut'],
  },
  {
    id: 'kb-repo-video-shotcraft',
    name: 'Video ShotCraft',
    aliases: ['shotcraft', 'video shotcraft'],
    entryType: 'editing_method',
    category: 'Motion-Design GitHub Repo (Gallery Graphics)',
    ...SANSSER_MOTION_SRC,
    licence: 'Open-source GitHub repo (Evaluated — external render package)',
    whereItComesFrom: `${SANSSER_MOTION_SRC.sourceHandle} (reel ${SANSSER_MOTION_SRC.sourcePostId})`,
    whatItDoes:
      'Builds animated motion-graphic scenes programmatically by referencing named templates from its component gallery.',
    whenToUseIt:
      'Use this lookup-by-name workflow inspiration in ProofCut (naming caption/motion styles cleanly) while external Video ShotCraft stays marked Not installed.',
    keywords: ['video shotcraft', 'motion graphics', 'gallery', 'templates', 'by name'],
  },
  {
    id: 'kb-repo-blender-mcp',
    name: 'Blender MCP',
    aliases: ['blender', 'blender mcp'],
    entryType: 'editing_method',
    category: 'Motion-Design GitHub Repo (3D Scenes)',
    ...SANSSER_MOTION_SRC,
    sourceUrl: 'https://github.com/ahujasid/blender-mcp',
    licence: 'Open-source MCP integration (Desktop Blender required)',
    whereItComesFrom: `github.com/ahujasid/blender-mcp · ${SANSSER_MOTION_SRC.sourceLabel}`,
    whatItDoes:
      'Connects an AI/agent directly to Blender via Model Context Protocol to build, light, and render custom 3D scenes.',
    whenToUseIt:
      'Desktop-only when creating bespoke 3D product explainers; not available inside headless preview container.',
    keywords: ['blender', '3d', 'mcp', 'scenes', 'desktop only'],
  },
  {
    id: 'kb-repo-manim',
    name: 'Manim',
    aliases: ['manim community', 'math explainer'],
    entryType: 'editing_method',
    category: 'Motion-Design GitHub Repo (Math Explainers)',
    ...SANSSER_MOTION_SRC,
    sourceUrl: 'https://github.com/ManimCommunity/manim',
    licence: 'MIT Open-Source Python Engine',
    whereItComesFrom: `github.com/ManimCommunity/manim · ${SANSSER_MOTION_SRC.sourceLabel}`,
    whatItDoes:
      'Renders crisp programmatic mathematical charts, vectors, equations, and diagram animations frame-by-frame.',
    whenToUseIt:
      'Use for finance compounding charts, inflation math explainers, and geometry visuals on local workstations with Python Manim installed.',
    keywords: ['manim', 'math', 'explainer', 'charts', 'diagram', 'python'],
  },
  {
    id: 'kb-repo-pixelfx',
    name: 'pixelfx',
    aliases: ['pixel fx', 'pixel art effects'],
    entryType: 'editing_method',
    category: 'Motion-Design GitHub Repo (Pixel Art FX)',
    ...SANSSER_MOTION_SRC,
    licence: 'Open-source GitHub repo (Evaluated — external render package)',
    whereItComesFrom: `${SANSSER_MOTION_SRC.sourceHandle} (reel ${SANSSER_MOTION_SRC.sourcePostId})`,
    whatItDoes:
      'Generates retro pixel-art shaders, dithering filters, and 8-bit frame transitions for stylized tech/gaming reels.',
    whenToUseIt:
      'Evaluated for stylized retro-tech hooks; marked honestly as Not installed / Evaluated in Setup & Health.',
    keywords: ['pixelfx', 'pixel art', 'dithering', 'retro', 'shader'],
  },
  {
    id: 'kb-repo-react-three-rapier',
    name: 'React Three Rapier',
    aliases: ['rapier', 'three rapier', 'physics'],
    entryType: 'editing_method',
    category: 'Motion-Design GitHub Repo (3D Physics)',
    ...SANSSER_MOTION_SRC,
    sourceUrl: 'https://github.com/pmndrs/react-three-rapier',
    licence: 'MIT Open-Source React/Three.js Package',
    whereItComesFrom: `github.com/pmndrs/react-three-rapier · ${SANSSER_MOTION_SRC.sourceLabel}`,
    whatItDoes:
      'Adds rigid-body 3D physics simulations — objects falling, crashing, stacking, and bouncing inside WebGL scenes.',
    whenToUseIt:
      'Evaluated for kinetic 3D browser explainers (coins crashing, blocks stacking); marked honestly as Evaluated (not installed in bundle).',
    keywords: ['react three rapier', 'physics', 'fall', 'crash', 'bounce', 'threejs', '3d'],
  },
  {
    id: 'kb-format-rapid-numbered-list',
    name: 'Rapid Numbered List',
    aliases: ['rapid numbered list', 'numbered list format', 'rapid list', 'reasons list'],
    entryType: 'editing_method',
    category: 'Reel Format (Rapid Numbered List)',
    sourceHandle: '@realahmadbranding',
    sourcePostId: 'Dg1iVCCz9rw',
    sourceLabel:
      'Single reference reel sent by the creator (@realahmadbranding, reel Dg1iVCCz9rw, analysed 12 Dec 2026) — n=1 format template, not a data-backed rule',
    sourceUrl: 'https://www.instagram.com/reel/Dg1iVCCz9rw/',
    licence: 'Technique / pattern reference (no third-party media binary); meme card images sourced per run are licence unknown',
    whereItComesFrom: '@realahmadbranding (reel Dg1iVCCz9rw), one reference reel',
    whatItDoes:
      'Numbered-promise title hook stays on screen while 5–12 short spoken points land ~1.2–1.6s apart; numbered labels accumulate down the left, a meme/reaction card swaps upper-right per point as the pattern interrupt, strongest point last, final point is the follow CTA with profile card.',
    whenToUseIt:
      'Mistakes/reasons/tips topics where each point fits one short spoken line. Pick it in Studio run settings (Rapid Numbered List) — pacing, prompt rules, layout and format lint then drive the run.',
    keywords: ['rapid list', 'numbered list', 'reasons', 'mistakes', 'fast cuts', 'meme card', 'pattern interrupt', 'follow cta'],
    patternRules: [
      'Numbered-promise hook in mistakes/reasons framing; the number matches the point count',
      'One short spoken line per point (target 3–5 words, max 7), simple words, no digits in voiceover',
      'Numbered labels accumulate on the left and stay visible; card image swaps upper-right every point',
      'Strongest point last before the CTA — never give the payoff early',
      'Advice specific to the niche, never basic/generic; borrow proven angles from other niches',
      'Final point is the follow CTA as the biggest numbered reason, with profile card; never "follow for more"',
      'Text hierarchy from one type scale (base × ratio^level), default Perfect Fourth 1.333',
    ],
    searchKeywords: 'reaction face meme expression surprise facepalm robot',
  },
  {
    id: 'kb-typography-type-scale',
    name: 'Typography Type Scale',
    aliases: ['type scale', 'typography scale', 'golden ratio type', 'font size ratio'],
    entryType: 'editing_method',
    category: 'Reel Format (Typography)',
    sourceHandle: '@aevyvideoschool',
    sourcePostId: 'DfcGlF2TXHO',
    sourceLabel:
      'Single reference reel sent by the creator (@aevyvideoschool, reel DfcGlF2TXHO, analysed 12 Dec 2026) — n=1 craft reference, not a data-backed rule',
    sourceUrl: 'https://www.instagram.com/reel/DfcGlF2TXHO/',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: '@aevyvideoschool (reel DfcGlF2TXHO), one reference reel',
    whatItDoes:
      'Derives the whole text hierarchy from one base size multiplied by a fixed ratio per level (base × ratio^level) instead of guessing each font size, creating deliberate contrast between title, heading, label and caption.',
    whenToUseIt:
      'Any layout with stacked text roles (rapid numbered list title/labels/CTA). Presets: Golden 1.618 premium/luxury, Silver 1.414 tech/UI, Perfect Fifth 1.5 bold display, Perfect Fourth 1.333 lists/posters, Major Third 1.25 calm/body, Minor Third 1.2 editorial. Suggestion only — creator overrides.',
    keywords: ['type scale', 'typography', 'golden ratio', 'font size', 'hierarchy', 'ratio'],
    patternRules: [
      'One base size, one ratio: level n size = base × ratio^n, rounded to whole px',
      'Caption role is the base and never drops below the readable floor',
      'Title overflow is flagged against the safe-zone width, never silently shrunk',
      'Standard names: 1.25 is Major Third, 1.5 is Perfect Fifth',
    ],
  },
  // ── Engine brain distillation (12 Dec 2026) ─────────────────────────────
  // Techniques from the technique-research backlog (first sweep 12 Dec 2026)
  // and three priority videos mined via Gemini video understanding, distilled
  // into generation prompt rules + audits in src/lib/brainRules.ts. These are
  // hypotheses from creator/vendor sources, mostly n=1 — never proven rules,
  // and vendor numbers are never hard-coded as facts.
  {
    id: 'kb-brain-hook-stack',
    name: 'Hook Stack (Spoken + Title + Visual)',
    aliases: ['hook stack', 'channel alignment', 'layered hook', 'first second'],
    entryType: 'editing_method',
    category: 'Engine Brain (Hook)',
    sourceHandle: '@facebookforcreators',
    sourcePostId: 'DYkCTRihgvE',
    sourceLabel:
      'Technique backlog 12 Dec 2026: hook stack + channel-alignment audit (corroborated by @ant.lon, @swati_dwivedi25, Kallaway summaries), title-as-thumbnail amplifier (@omgadrian), first-second checklist (@vyrelloo) — creator hypotheses, n=1 each',
    sourceUrl: 'https://www.instagram.com/reel/DYkCTRihgvE/',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brainRules audits',
    whatItDoes:
      'The opening works on three channels at once — spoken line, on-screen title, first visual — each adding something the others do not. The title amplifies curiosity like a thumbnail instead of repeating the caption. No greetings: result, mistake or tension in the first second, hook text on screen from frame one, motion in the first clip.',
    whenToUseIt: 'Every generation; the brain prompt requires it and auditHookStack/firstSecondChecklist verify it.',
    keywords: ['hook', 'title', 'first second', 'muted', 'thumbnail'],
    patternRules: [
      'Spoken, title and visual channels all present at frame one, none duplicating another',
      'Title adds tension/benefit; never repeats the first caption',
      'No greeting or introduction openings',
      'Stack two hook triggers (curiosity gap, pattern interrupt, self-relevance, loss aversion)',
    ],
  },
  {
    id: 'kb-brain-four-mistake-hook',
    name: 'Four-Mistake Hook Diagnostic',
    aliases: ['four mistake hook', 'hook diagnostic', 'delay confusion irrelevance disinterest'],
    entryType: 'editing_method',
    category: 'Engine Brain (Hook)',
    sourceHandle: 'Kallaway (YouTube)',
    sourcePostId: '2byPP_9F0-Q',
    sourceLabel:
      'Technique backlog 12 Dec 2026: four-mistake hook diagnostic gate (Kallaway, corroborated via BuildOS summary) — creator framework, n=1',
    sourceUrl: 'https://www.youtube.com/watch?v=2byPP_9F0-Q',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into fourMistakeHookDiagnostic',
    whatItDoes:
      'Diagnoses a weak hook by subtraction, in order: delay (payoff promised late), confusion (subject unclear), irrelevance (no audience signal), disinterest (no contrast or open question). Fix in that order; contrast is the main lever for disinterest.',
    whenToUseIt: 'Every generation; the brain prompt self-checks and the audit reports failures before approval.',
    keywords: ['hook', 'diagnostic', 'contrast', 'audience'],
    patternRules: [
      'Payoff promised in the first line, no delay words',
      'Subject clear in one read (3–16 words)',
      'Name the specific viewer situation so the right viewer self-selects',
      'Carry a contrast, number or open question',
    ],
  },
  {
    id: 'kb-brain-open-loop-architecture',
    name: 'Open-Loop Script Architecture',
    aliases: ['open loop', 'reward curiosity', 'rehook', 'micro loops'],
    entryType: 'editing_method',
    category: 'Engine Brain (Retention)',
    sourceHandle: 'Kallaway (YouTube)',
    sourcePostId: '7I50PECz7SU',
    sourceLabel:
      'Technique backlog 12 Dec 2026: open-loop and reward–curiosity architecture (Kallaway; corroborated by @puregallussocial, @shotbysammy_, playbook summaries) — prescriptive, not measured',
    sourceUrl: 'https://www.youtube.com/watch?v=7I50PECz7SU',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt + openLoopAudit',
    whatItDoes:
      'Nested curiosity loops: open a question early, partially answer it while opening the next, re-hook where attention sags. The main loop closes in the final third; no long stretch passes with no open loop. Strongest payoff saved for late.',
    whenToUseIt: 'Default script structure unless the brain picks revelation, recognition-proof or rapid list.',
    keywords: ['retention', 'open loop', 'payoff', 'rehook'],
    patternRules: [
      'Main loop closes in the final third, never front-loaded',
      'Partial answers open the next question',
      'No scene stretch over ~10s without a re-hook',
    ],
  },
  {
    id: 'kb-brain-promise-matched-cta',
    name: 'Promise-Matched CTA + Seamless Loop',
    aliases: ['promise matched cta', 'cta policy', 'seamless loop', 'loop ending'],
    entryType: 'editing_method',
    category: 'Engine Brain (CTA)',
    sourceHandle: '@devinjatho',
    sourcePostId: 'DHWKG6AxhpU',
    sourceLabel:
      'Technique backlog 12 Dec 2026: promise-matched CTA chosen at outline (Superdirector glossary) + seamless loop ending (@devinjatho, corroborated) — creator hypotheses, n=1 each',
    sourceUrl: 'https://www.instagram.com/reel/DHWKG6AxhpU/',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into promiseMatchedCta',
    whatItDoes:
      'One CTA per reel, matched to what the content promises: tutorial to save, debate to comment, series to follow-for-next-part, demo to link after value, entertainment to a seamless loop ending instead of a generic end CTA. Never stack asks.',
    whenToUseIt: 'Every generation; the brain picks the CTA from goal + niche and discloses why.',
    keywords: ['cta', 'save', 'comment', 'follow', 'loop'],
    patternRules: [
      'Exactly one CTA, chosen at outline from the promise',
      'Save prompt near the most useful frame; comment prompt inside tension',
      'Send asks name the specific recipient; follow asks name the next payoff',
      'Loop endings split one sentence across the seam',
    ],
  },
  {
    id: 'kb-brain-safe-zones',
    name: 'Universal Safe-Zone Placement',
    aliases: ['safe zones', 'safe zone placement', 'platform margins'],
    entryType: 'editing_method',
    category: 'Engine Brain (Visual)',
    sourceHandle: 'AI Video GT (DEV Community)',
    sourcePostId: 'safe-zones-css',
    sourceLabel:
      'Technique backlog 12 Dec 2026: universal safe-zone placement system (published ad-template margins; corroborated by @shannonmckinstrie) — one documented convention per platform, interfaces change',
    sourceUrl: 'https://dev.to/aivideogt/draw-tiktok-reels-and-shorts-safe-zones-over-a-with-a-few-lines-of-css-1c4b',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into SAFE_ZONES config',
    whatItDoes:
      'Platform UI occlusion (top bar, bottom caption area, right button column) defined once per platform on the 1080x1920 canvas; text boxes are checked against it so titles, labels and captions never sit under platform chrome.',
    whenToUseIt: 'Layout validation for rapid-list and any text overlay; safeZoneViolations reports intersections.',
    keywords: ['safe zone', 'layout', 'reels', 'tiktok', 'shorts'],
    patternRules: [
      'One SAFE_ZONES config drives placement checks (reels/tiktok/shorts/all)',
      'Lower-right button column is the most common collision',
      'Numbers are a convention, updated in one place when interfaces change',
    ],
  },
  {
    id: 'kb-brain-caption-guards',
    name: 'Caption Readability + Hinglish Modes',
    aliases: ['caption guards', 'reading rate', 'hinglish captions', 'caption reveal'],
    entryType: 'editing_method',
    category: 'Engine Brain (Captions)',
    sourceHandle: 'AutoCaptions.video / QuickReel',
    sourcePostId: 'caption-guards',
    sourceLabel:
      'Technique backlog 12 Dec 2026: caption highlight/timing/reading-rate guards, per-word vs per-phrase reveal rule, Hinglish/Hindi caption modes — guidance summaries, n=1 each',
    sourceUrl: 'https://www.autocaptions.video/blog/word-by-word-animated-captions',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into caption audits + caption modes',
    whatItDoes:
      'Captions respect a minimum reading time (~0.3s per word), one active-word treatment at a time, reveal granularity chosen from speech pace (per-word for fast/punchy, per-phrase for explanatory), and language modes English / Devanagari Hindi / Roman Hinglish with preview. No transliteration engine: the model writes captions in the mode and an audit verifies the script.',
    whenToUseIt: 'Every generation (readability audit); caption mode is a creator override in Studio.',
    keywords: ['captions', 'hinglish', 'hindi', 'reading rate', 'karaoke'],
    patternRules: [
      'Minimum ~0.3s on screen per caption word',
      'One emphasised idea per caption; at most one highlighted word treatment',
      'Reveal mode from pace, not trend; ease motion off after the hook',
      'Caption script mismatch is disclosed, never silently shipped',
    ],
  },
  {
    id: 'kb-brain-cadence-profiles',
    name: 'Pattern-Interrupt Cadence Profiles',
    aliases: ['cadence audit', 'pattern interrupt cadence', 'pacing profiles'],
    entryType: 'editing_method',
    category: 'Engine Brain (Retention)',
    sourceHandle: 'Libi / Nagel Labs',
    sourcePostId: 'cadence-audit',
    sourceLabel:
      'Technique backlog 12 Dec 2026: pattern-interrupt cadence audit — sources conflict on any universal interval, so cadence is audited per format profile, never as one global rule',
    sourceUrl: 'https://libi.nagellabs.com/blog/cut-every-1-4-seconds-pacing-science-folklore',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into CADENCE_PROFILES',
    whatItDoes:
      'Visual-change cadence follows format: rapid list 1.2–1.6s, explainer 2–3s, story 3–5s, cinematic 4–8s working intervals. Audits flag both too-sparse and recognisably frantic cutting; opening seconds carry the most weight.',
    whenToUseIt: 'Every generation; profile chosen by the brain from format + niche.',
    keywords: ['cadence', 'pacing', 'pattern interrupt', 'retention'],
    patternRules: [
      'Audit against the format profile, not a universal fast-cut rule',
      'Frantic editing itself triggers swipe-away in slower formats',
      'Report opening-shot length separately',
    ],
  },
  {
    id: 'kb-brain-idea-stacking',
    name: 'Idea Stacking / A+B Signature Blend',
    aliases: ['idea stacking', 'recombination', 'a plus b', 'setting swap'],
    entryType: 'editing_method',
    category: 'Engine Brain (Ideation)',
    sourceHandle: 'Nextcore (YouTube)',
    sourcePostId: 'UZ_peeloxAA',
    sourceLabel:
      'Mined 12 Dec 2026 via Gemini video understanding from Nextcore "How to generate the most Creative Ideas" (flagged by Naman via @andcutit reel DfC8uAyytMp), corroborated by Ritu Solanki core-blending formula — n=1 each, model-mediated extraction',
    sourceUrl: 'https://www.youtube.com/watch?v=UZ_peeloxAA',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Priority videos mined 12 Dec 2026, distilled into brain prompt originality rule',
    whatItDoes:
      'Originality by recombination: combine the core niche (A) with a contrasting domain, style layer or setting (B) to get a signature outcome (C) that template-copying cannot reproduce. Swapping one key variable (location, medium, framing) differentiates a standard format.',
    whenToUseIt: 'Angle generation when a topic reads generic; the brain prompt asks for one domain/setting swap that still serves the viewer.',
    keywords: ['ideation', 'originality', 'blend', 'differentiation'],
    patternRules: [
      'Combine two contrasting domain tags instead of chasing pure originality',
      'Swap one key variable of a standard format (setting, medium, framing)',
      'The combination must serve the viewer, not just be weird',
    ],
  },
  {
    id: 'kb-brain-originality-anchoring',
    name: 'Personal Anchoring + Artificial Constraints',
    aliases: ['personal memory anchoring', 'creative cocktail', 'artificial constraints', 'signature style'],
    entryType: 'editing_method',
    category: 'Engine Brain (Ideation)',
    sourceHandle: 'Under The Radar (YouTube)',
    sourcePostId: 'ttdBbHyK7yE',
    sourceLabel:
      'Mined 12 Dec 2026 via Gemini video understanding from Under The Radar "How to Create Content No One Else Can" and Ritu Solanki "Struggling With Ideas?" (flagged by Naman via @andcutit reel DfC8uAyytMp) — n=1 each, model-mediated extraction',
    sourceUrl: 'https://www.youtube.com/watch?v=ttdBbHyK7yE',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Priority videos mined 12 Dec 2026, distilled into brain prompt + style lock',
    whatItDoes:
      'Ground abstract points in a specific personal detail only the creator could supply, and lock a small set of style variables (type scale, caption mode, palette) so choices stop multiplying and a recognisable signature repeats across reels. Personal detail is never invented by the engine.',
    whenToUseIt: 'Every generation: brain prompt anchors one point in supplied creator material; style lock recorded in the brain plan.',
    keywords: ['originality', 'personal story', 'constraints', 'signature'],
    patternRules: [
      'Anchor at least one point in a concrete supplied detail; never invent memories or proof',
      'Lock palette/type/caption choices per creator to cut decision fatigue',
      'Repeat signature markers so the creator is recognisable across reels',
      'Rough end-to-end draft first, polish second (ugly-phase pipeline)',
    ],
  },
  {
    id: 'kb-brain-premise-clip-hook',
    name: 'Premise-Matched Pop-Culture Clip Hook',
    aliases: ['premise clip hook', 'pop culture hook', 'movie clip hook'],
    entryType: 'editing_method',
    category: 'Engine Brain (Hook)',
    sourceHandle: '@andcutit',
    sourcePostId: 'DfC8uAyytMp',
    sourceLabel:
      'Reference reel sent by Naman (@andcutit, reel DfC8uAyytMp, 12 Dec 2026): a recognisable movie clip tied directly to the premise opens the reel — n=1 format trick; clip media is licence unknown',
    sourceUrl: 'https://www.instagram.com/reel/DfC8uAyytMp/',
    licence: 'Technique / pattern reference; any pop-culture clip used is licence unknown, human approval is the control',
    whereItComesFrom: 'Reference reel format trick, distilled into hook family premise_clip',
    whatItDoes:
      'Open with a recognisable pop-culture clip whose scene embodies the premise (forgetting, realising, failing) so the viewer gets the concept emotionally before any explanation. The clip must match the premise, not just be famous.',
    whenToUseIt: 'Premium/entertainment topics where a premise-matched clip exists; sourced via YouTube/Instagram lanes, licence unknown, approval gated.',
    keywords: ['hook', 'movie clip', 'pop culture', 'premise'],
    patternRules: [
      'Clip scene must embody the premise, not merely be recognisable',
      'Hook text lands with the clip so muted viewers get the promise',
      'Licence unknown is recorded; human approval decides',
    ],
  },
  {
    id: 'kb-brain-recognition-proof',
    name: 'Recognition-to-Proof + Revelation',
    aliases: ['recognition to proof', 'revelation structure', 'credibility beat'],
    entryType: 'editing_method',
    category: 'Engine Brain (Storytelling)',
    sourceHandle: '@_mariyaps',
    sourcePostId: 'Dd0-6MbRd-p',
    sourceLabel:
      'Technique backlog 12 Dec 2026: Indian recognition-to-proof framework (@_mariyaps) + revelation structure (SynVoice playbook) — creator hypotheses, n=1 each',
    sourceUrl: 'https://www.instagram.com/reel/Dd0-6MbRd-p/',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain structure selection',
    whatItDoes:
      'Recognition-to-proof: relatable belief-shift, reason to stay, credibility beat from creator-supplied proof only, main value, quick non-needy close. Revelation: what viewers believe, evidence it is wrong or incomplete, the truer mechanism — only with supported claims.',
    whenToUseIt: 'Finance/health/business niches where trust gates retention; revelation for myth/truth topics.',
    keywords: ['storytelling', 'proof', 'credibility', 'revelation', 'myth'],
    patternRules: [
      'Proof beat uses only creator-supplied evidence; never invent credentials or numbers',
      'Revelation claims need a source the approval step can check',
      'Close quick and non-needy after the value lands',
    ],
  },
  // ── Engine brain distillation batch 2 (12 Dec 2026) ─────────────────────
  // Saved-reel + willrvail tutorial techniques from the technique-research
  // backlog, rewritten in product voice as engine rules. Every entry is an
  // n=1 creator source (one creator, sometimes several of their tutorials)
  // unless stated otherwise — hypotheses for selection/QA, never proven
  // rules, and creator-reported growth/view claims are never repeated as
  // facts. Deferred, deliberately not entered: automated clipping stack
  // (AGPL component, reference only), code-rendered motion graphics (L),
  // clone/world-swap/silhouette/clean-plate (segmentation-dependent),
  // SEO-keyword platform claim (unverified hypothesis), local AI studio
  // hub (unnamed tool, lead only).
  {
    id: 'kb-brain2-editing-fundamentals-stack',
    name: 'Editing Fundamentals Stack (QA Order)',
    aliases: ['fundamentals stack', 'editing fundamentals', 'qa checklist order'],
    entryType: 'editing_method',
    category: 'Engine Brain (Quality Gate)',
    sourceHandle: '@edits.by_arshad',
    sourcePostId: 'DexGAQfNdkl',
    sourceLabel:
      'Technique backlog 12 Dec 2026: editing fundamentals stack from a saved reel (@edits.by_arshad, reel DexGAQfNdkl) — n=1 creator source, curriculum opinion, not measured',
    sourceUrl: 'https://www.instagram.com/reel/DexGAQfNdkl/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One saved reel by @edits.by_arshad (n=1 creator source); ordering adopted as a QA convention, not an evidence-backed ranking',
    whatItDoes:
      'Effects sit on top of fundamentals, not instead of them. The critique pass scores a reel layer by layer in a fixed order — cuts, pacing, captions, sound, colour grade, motion graphics, story, finishing — so a flashy effect cannot mask a broken cut or unreadable caption.',
    whenToUseIt:
      'Every critique/judge pass: report each layer separately and fail the reel on the earliest broken fundamental before commenting on effects.',
    keywords: ['fundamentals', 'qa', 'critique', 'cuts', 'pacing', 'finishing'],
    patternRules: [
      'Score cuts, pacing, captions, sound, grade, motion, story and finish as separate layers',
      'A failing fundamental blocks a pass no matter how strong the effects layer is',
      'Fix order follows the stack: repair cuts/pacing before polishing grade or motion',
      'Before/after comparison at approval shows which layer changed',
    ],
  },
  {
    id: 'kb-brain2-tonal-sfx-buildup',
    name: 'Tonal SFX Build-Up (Never Cold-Start the Track)',
    aliases: ['tonal sfx build-up', 'never cold start', 'bgm intro arranger', 'song drop build'],
    entryType: 'editing_method',
    category: 'Engine Brain (Sound)',
    sourceHandle: '@multiply.sound',
    sourcePostId: 'DbDycA8BskH',
    sourceLabel:
      'Technique backlog 12 Dec 2026: tonal SFX build-up before the song drop (@multiply.sound, reel DbDycA8BskH) — n=1 creator source, craft hypothesis',
    sourceUrl: 'https://www.instagram.com/reel/DbDycA8BskH/',
    licence: 'licence unknown (technique/pattern reference only; SFX/BGM assets are sourced per run with rights recorded)',
    whereItComesFrom: 'One saved reel by @multiply.sound (n=1 creator source)',
    whatItDoes:
      'Instead of opening at full volume, the track is hinted at first: a few in-key tonal one-shots, a slowed fragment of the melody, a vocal layer, then the full song arrives as an entrance. Recognition plus delay builds anticipation under the hook instead of spending the drop at frame one.',
    whenToUseIt:
      'Hook-led formats where the BGM drop can land on the payoff beat; the sound lane arranges a short hint-build-drop intro rather than cold-starting the track.',
    keywords: ['sfx', 'bgm', 'build-up', 'drop', 'intro', 'sound design'],
    patternRules: [
      'Never cold-start BGM at full volume on hook-led formats',
      'Intro one-shots are pitched in the track key (detect key/tempo first)',
      'Hint, then build, then drop: the full track lands on a story beat, not at 0s by default',
      'Keep the build short (about 1–3s) so the hook is not starved of energy',
    ],
  },
  {
    id: 'kb-brain2-diegetic-sfx-arc',
    name: 'Diegetic SFX Story Arc',
    aliases: ['diegetic sfx', 'sfx arc', 'natural sound arc', 'texture hook crescendo'],
    entryType: 'editing_method',
    category: 'Engine Brain (Sound)',
    sourceHandle: '@willrvail',
    sourcePostId: 'DgfcTz3hejR',
    sourceLabel:
      'Technique backlog 12 Dec 2026: diegetic SFX story arc across three @willrvail tutorials (reels DgfcTz3hejR, DgF5fEzBmU0, DfSfEdIxdAw) — one creator, n=1 creator source',
    sourceUrl: 'https://www.instagram.com/reel/DgfcTz3hejR/',
    licence: 'licence unknown (technique/pattern reference only; SFX assets are sourced per run with rights recorded)',
    whereItComesFrom: 'Three tutorials by the same creator @willrvail (n=1 creator source; repeated in his own work, not corroborated across creators)',
    whatItDoes:
      'Real sounds from the scene itself — engines, gates, footsteps, fabric — are layered under the music as an arc: a texture sound hooks, small rhythmic clicks carry the beat, a slowed heavy sound gives a breather, then layers stack into a closing crescendo. Sound level and space follow how far the subject looks from camera.',
    whenToUseIt:
      'Product, travel, automotive and lifestyle reels with identifiable scene sounds; the SFX planner tags each scene with its diegetic sounds and schedules them along the arc.',
    keywords: ['diegetic', 'sfx', 'natural sound', 'crescendo', 'breather', 'sound arc'],
    patternRules: [
      'Tag each scene with its own real-world sounds before reaching for library effects',
      'Arc order: texture hook, rhythmic clicks, mid breather, closing crescendo',
      'Scale SFX level/reverb by apparent shot distance (wide shot, more distant sound)',
      'Prefer the clip\u2019s own audio kept low under BGM where usable; vary sounds across frequency layers',
    ],
  },
  {
    id: 'kb-brain2-tempo-contrast-breathers',
    name: 'Tempo Contrast: Slow-Motion Breathers',
    aliases: ['tempo contrast', 'slow motion breather', 'breather beat', 'frantic pacing'],
    entryType: 'editing_method',
    category: 'Engine Brain (Retention)',
    sourceHandle: '@willrvail',
    sourcePostId: 'DgIS6-8B3Kw',
    sourceLabel:
      'Technique backlog 12 Dec 2026: tempo-contrast breathers (@willrvail, reels DgIS6-8B3Kw and DfCmMZ7RBz4) — one creator, n=1 creator source',
    sourceUrl: 'https://www.instagram.com/reel/DgIS6-8B3Kw/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'Two tutorials by the same creator @willrvail (n=1 creator source)',
    whatItDoes:
      'Fast cutting holds attention through contrast, not constant speed: bursts of sub-second cuts alternate with a slow-motion breather shot so the viewer recovers without checking out. Uniformly frantic and uniformly slow edits both flatten.',
    whenToUseIt:
      'Effects-heavy or montage formats; the planner inserts one breather after a quick-cut burst and QA flags reels with no tempo contrast.',
    keywords: ['tempo', 'breather', 'slow motion', 'pacing contrast', 'retention'],
    patternRules: [
      'After a burst of sub-second cuts, schedule one slow-motion breather before the next burst',
      'QA flags uniformly frantic pacing the same way it flags uniformly slow pacing',
      'The breather slot can carry the title or lyric pop',
      'Breather still needs motion or a reveal — a dead frame is a swipe cue, not a rest',
    ],
  },
  {
    id: 'kb-brain2-format-remix-originality-gate',
    name: 'Format Remix + Originality Gate',
    aliases: ['format remix', 'steal and twist', 'proven format own topic', 'originality gate'],
    entryType: 'editing_method',
    category: 'Engine Brain (Format)',
    sourceHandle: '@robertmckeaveney',
    sourcePostId: 'DgOzzqyOu-H',
    sourceLabel:
      'Technique backlog 12 Dec 2026: format remix from a saved reel (@robertmckeaveney, reel DgOzzqyOu-H) — n=1 creator source; the view-count chain shown in the reel is creator-reported and unverified, so no numbers are carried into the product',
    sourceUrl: 'https://www.instagram.com/reel/DgOzzqyOu-H/',
    licence: 'licence unknown (technique/pattern reference only; another creator\u2019s footage or script is never copied)',
    whereItComesFrom: 'One saved reel by @robertmckeaveney (n=1 creator source)',
    whatItDoes:
      'A format that already works keeps its skeleton — hook type, beat order, payoff placement, CTA — while the topic, examples and wording are rebuilt for the buyer\u2019s niche. Structure is borrowed; content is not.',
    whenToUseIt:
      'When a reference reel or Knowledge Book format is supplied: extract the structure, regenerate it in the buyer\u2019s topic, then run the originality gate before approval.',
    keywords: ['format remix', 'originality', 'structure', 'twist', 'reference reel'],
    patternRules: [
      'Extract structure only: hook type, beat order, payoff, CTA — never footage, script or examples',
      'Topic and wording must diverge measurably from the reference (originality gate checks both)',
      'Swap at least one key variable (niche angle, setting or framing) so the result is recognisably the buyer\u2019s',
      'Reference provenance and licence-unknown status are recorded on the run',
    ],
  },
  {
    id: 'kb-brain2-breaking-belief-hook',
    name: 'Breaking-Belief Hook (Hypothesis, Proof Required)',
    aliases: ['breaking belief', 'belief contradiction hook', 'proof first hook'],
    entryType: 'editing_method',
    category: 'Engine Brain (Hook)',
    sourceHandle: '@thethinkschool',
    sourcePostId: 'Dd_ZVdoI-iV',
    sourceLabel:
      'Technique backlog 12 Dec 2026: breaking-belief hook from a saved podcast clip (@thethinkschool, reel Dd_ZVdoI-iV) — hypothesis only: the growth claim in the clip is creator-reported, unverified, and the method itself is not explained; only the contradict-then-show-proof kernel is kept',
    sourceUrl: 'https://www.instagram.com/reel/Dd_ZVdoI-iV/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One saved clip via @thethinkschool (n=1 creator source, hypothesis-labelled)',
    whatItDoes:
      'Open by contradicting a belief the audience already holds, then show proof immediately instead of promising it later. The contradiction earns the stop; the visible proof earns the stay.',
    whenToUseIt:
      'Only when the buyer actually has proof to show in the first seconds (a result, a demo, a before/after). Without real proof, pick a different hook family.',
    keywords: ['hook', 'belief', 'contradiction', 'proof', 'hypothesis'],
    patternRules: [
      'Hypothesis, not a proven rule: never repeat growth or view claims from the source to buyers',
      'Proof beat lands within the first seconds and uses only buyer-supplied evidence',
      'No fabricated results, screenshots or view counts — the honesty gate blocks the hook without real proof',
      'The belief contradicted must be one the target viewer plausibly holds, named specifically',
    ],
  },
  {
    id: 'kb-brain2-comment-keyword-cta',
    name: 'Comment-Keyword CTA',
    aliases: ['comment keyword', 'comment a word', 'keyword cta', 'dm asset cta'],
    entryType: 'editing_method',
    category: 'Engine Brain (CTA)',
    sourceHandle: '@willrvail',
    sourcePostId: 'DfiV0mxhffV',
    sourceLabel:
      'Technique backlog 12 Dec 2026: comment-keyword CTA across three @willrvail reels (DgxbOiSx3df, DgX01D8p5Va, DfiV0mxhffV) — one creator, n=1 creator source; comment-to-like ratios on those reels are consistent with the mechanic, not proof of lift',
    sourceUrl: 'https://www.instagram.com/reel/DfiV0mxhffV/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'Three reels by the same creator @willrvail (n=1 creator source)',
    whatItDoes:
      'The close asks viewers to comment one specific keyword to receive a named asset (link, preset, checklist) by DM. The single word keeps the action frictionless and ties the comment to a concrete payoff.',
    whenToUseIt:
      'Promise-matched CTA option when a real downloadable asset exists; the publish pack reminds the buyer to set up DM delivery themselves — ProofCut never auto-DMs.',
    keywords: ['cta', 'comment keyword', 'dm', 'lead magnet', 'asset'],
    patternRules: [
      'One short keyword tied to the promised asset, shown in the final caption and the post caption',
      'Only when a real asset exists to send; never bait a keyword with nothing behind it',
      'Buyer sets up and owns the DM automation; the publish pack says so plainly',
      'Counts as the reel\u2019s single CTA — do not stack a save/follow ask on top',
    ],
  },
  {
    id: 'kb-brain2-text-animation-selection',
    name: 'Text-Animation Catalogue Selection',
    aliases: ['text animation selection', 'caption animation choice', 'animation preset pick'],
    entryType: 'editing_method',
    category: 'Engine Brain (Captions)',
    sourceHandle: '@bendoescareer',
    sourcePostId: 'DgoQJnxt4pA',
    sourceLabel:
      'Technique backlog 12 Dec 2026: 18-effect text-animation catalogue (@bendoescareer, reel DgoQJnxt4pA) — n=1 creator source; the individual effects already live in the kb-anim-* entries, this entry is the selection rule over them',
    sourceUrl: 'https://www.instagram.com/reel/DgoQJnxt4pA/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One saved reel by @bendoescareer (n=1 creator source)',
    whatItDoes:
      'Caption and title motion is chosen from the named catalogue by job, not by novelty: decode-style motion for tech/mystery, highlight sweeps for teaching points, strike-and-replace for myth flips, count-ups for stats. One primary animation per reel keeps the look recognisable.',
    whenToUseIt:
      'Brain selection step for caption/title motion on every run; the creator can override the pick, and readability guardrails still apply.',
    keywords: ['text animation', 'caption motion', 'preset selection', 'typography'],
    patternRules: [
      'Pick by communicative job (reveal, emphasise, correct, count), not by visual novelty',
      'One primary text animation per reel; a second only for the payoff beat',
      'Animation never breaks the caption reading-rate floor or safe zones',
      'Record the chosen preset name on the run so the look repeats across the account',
    ],
  },
  {
    id: 'kb-brain2-composition-scoring',
    name: 'Composition Scoring for Clips and Crops',
    aliases: ['composition scoring', 'rule of thirds crop', 'fibonacci focal point', 'frame in frame'],
    entryType: 'editing_method',
    category: 'Engine Brain (Visual)',
    sourceHandle: '@jxframes',
    sourcePostId: 'De0isd0pD-C',
    sourceLabel:
      'Technique backlog 12 Dec 2026: composition overlays on real footage (@jxframes, reel De0isd0pD-C) — n=1 creator source demonstrating classic principles, not a measured ranking rule',
    sourceUrl: 'https://www.instagram.com/reel/De0isd0pD-C/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One saved reel by @jxframes (n=1 creator source)',
    whatItDoes:
      'Sourced clips and vertical crops are judged on where the subject sits: thirds intersections, spiral focal points, vanishing-point lines, or a frame inside the frame. Crops move toward the focal point instead of defaulting to centre.',
    whenToUseIt:
      'Clip sourcing ranking and auto-reframe decisions; frame-in-frame is a layout option for reaction and list formats.',
    keywords: ['composition', 'thirds', 'crop', 'reframe', 'focal point'],
    patternRules: [
      'Prefer clips/crops where the subject lands near a thirds or spiral focal point',
      'Auto-reframe vertical crops toward the focal point, never blind centre-crop',
      'Composition score is one ranking signal among relevance and licence, never the only one',
      'Frame-in-frame layouts keep the inner frame clear of caption safe zones',
    ],
  },
  {
    id: 'kb-brain2-complementary-colour-cast',
    name: 'Complementary-Colour Cast Correction',
    aliases: ['colour cast correction', 'white balance fix', 'complementary overlay', 'cast neutralization'],
    entryType: 'editing_method',
    category: 'Engine Brain (Visual)',
    sourceHandle: '@diana19890202',
    sourcePostId: 'De08hepxtGF',
    sourceLabel:
      'Technique backlog 12 Dec 2026: complementary-colour cast neutralization (@diana19890202, reel De08hepxtGF) — n=1 creator source, demonstrated on still photos; the deterministic colour-wheel rule transfers, strength needs per-clip judgement',
    sourceUrl: 'https://www.instagram.com/reel/De08hepxtGF/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One saved reel by @diana19890202 (n=1 creator source)',
    whatItDoes:
      'An unwanted colour cast is cancelled by pushing the opposite colour against it at low strength: blue cast toward yellow, yellow toward blue, green toward purple, purple toward green. Mixed-source clips then sit together before the grade is applied.',
    whenToUseIt:
      'Scene assembly from mixed stock/YouTube/buyer footage: measure each clip\u2019s dominant cast, correct before grading, and let the judge check cast consistency across scenes.',
    keywords: ['colour cast', 'white balance', 'grade', 'correction', 'consistency'],
    patternRules: [
      'Measure the dominant cast per clip; correct with the complementary hue at low opacity',
      'Correct casts before the creative grade, never as part of it',
      'Cap correction strength so skin tones are not pushed into the opposite cast',
      'Judge checks cast consistency across scenes, not just per-clip neutrality',
    ],
  },
  {
    id: 'kb-brain2-jl-cut-seam-rule',
    name: 'J/L-Cut Seam Rule (Audio Overlap + B-Roll Cover)',
    aliases: ['j cut', 'l cut', 'audio overlap seam', 'jump cut fix', 'b-roll cover'],
    entryType: 'editing_method',
    category: 'Engine Brain (Editing)',
    sourceHandle: '@willasvlogs',
    sourcePostId: 'DgBABKayud0',
    sourceLabel:
      'Technique backlog 12 Dec 2026: J/L-cut audio overlap plus B-roll jump fix (@willasvlogs, reel DgBABKayud0) — n=1 creator source, standard craft practice',
    sourceUrl: 'https://www.instagram.com/reel/DgBABKayud0/',
    licence: 'licence unknown (technique/pattern reference only; cover footage is sourced per run with rights recorded)',
    whereItComesFrom: 'One saved reel by @willasvlogs (n=1 creator source)',
    whatItDoes:
      'When a chunk is removed from talking-head footage, the voice runs uninterrupted across the cut while a B-roll shot covers the visual seam. The ear hears continuity, so the eye stops noticing the jump.',
    whenToUseIt:
      'Upload-to-Reel and clip assembly at every hard cut in talking-head footage; lint flags uncovered jump cuts.',
    keywords: ['j-cut', 'l-cut', 'seam', 'jump cut', 'b-roll', 'talking head'],
    patternRules: [
      'Audio leads or trails the picture cut (J/L) instead of both cutting on the same frame',
      'Cover visible talking-head seams with a relevant B-roll insert',
      'Lint flags any uncovered jump cut in assembled speech',
      'Cover shot must match what the voice is saying at that moment, not generic filler',
    ],
  },
  {
    id: 'kb-brain2-inkblot-match-cut',
    name: 'Inkblot Match Cut (Subject Locked, Background Melts)',
    aliases: ['inkblot match cut', 'luma matte transition', 'subject locked transition'],
    entryType: 'editing_method',
    category: 'Engine Brain (Editing)',
    sourceHandle: '@willrvail',
    sourcePostId: 'DfV1c8mpSUi',
    sourceLabel:
      'Technique backlog 12 Dec 2026: inkblot luma-matte match cut (@willrvail, reel DfV1c8mpSUi) — n=1 creator source recipe',
    sourceUrl: 'https://www.instagram.com/reel/DfV1c8mpSUi/',
    licence: 'licence unknown (technique/pattern reference only; scene footage is sourced per run with rights recorded)',
    whereItComesFrom: 'One tutorial reel by @willrvail (n=1 creator source)',
    whatItDoes:
      'The same object is framed identically in two settings; an inkblot wipe used as a luma matte melts the background from one scene to the next while the subject stays put, so the location changes around a locked subject.',
    whenToUseIt:
      'Before/after, desk-to-outdoors and product-in-context beats where matched framing exists or can be sourced; otherwise fall back to a whip or mask transition and say so.',
    keywords: ['match cut', 'inkblot', 'luma matte', 'transition', 'before after'],
    patternRules: [
      'Subject position and scale must match across the pair; unmatched pairs do not get this transition',
      'Inkblot matte reveals the second background while the subject layer stays locked',
      'Needs segmentation or genuinely matched framing — honest fallback to whip/mask when neither exists',
      'One inkblot match per reel is a signature; repeating it turns it into wallpaper',
    ],
  },
  {
    id: 'kb-brain2-product-hero-grammar',
    name: 'Product Hero Shot Grammar',
    aliases: ['product hero', 'hero shot sequence', 'detail reveal pop pov closer'],
    entryType: 'editing_method',
    category: 'Engine Brain (Format)',
    sourceHandle: '@willrvail',
    sourcePostId: 'Df97b3bxVUL',
    sourceLabel:
      'Technique backlog 12 Dec 2026: product hero shot grammar corroborated across four @willrvail tutorials (reels Df97b3bxVUL, Dgu2fJCR82j, DgfA5UpB0m7, Df2NAP3R7KC) — still one creator, but the sequence recurs across his breakdowns, so it is a stronger pattern than a single-reel n=1',
    sourceUrl: 'https://www.instagram.com/reel/Df97b3bxVUL/',
    licence: 'licence unknown (technique/pattern reference only; product footage is buyer-supplied or sourced per run with rights recorded)',
    whereItComesFrom: 'Corroborated across 4 tutorials by @willrvail (one creator; repeated sequence, not cross-creator evidence)',
    whatItDoes:
      'Product videos follow a shot grammar: extreme detail close-ups first, then the object reveal, a scale/flash pop entrance, a POV or handheld shot for human scale, and a final hero frame that closes. Effects punctuate the joints; the sequence carries the video.',
    whenToUseIt:
      'Product, D2C and local-business niches: the planner fills detail/reveal/pop/POV/closer slots in order and sources clips by shot scale instead of generic relevance.',
    keywords: ['product', 'hero shot', 'detail', 'reveal', 'closer', 'd2c'],
    patternRules: [
      'Fill the slots in order: detail, reveal, pop, POV/handheld, closer',
      'Source by shot scale (macro detail versus wide hero), not generic topic relevance',
      'QA flags a product reel with no detail shot or no closer frame',
      'Flash/invert/blur effects punctuate joints only — they never replace a missing slot',
    ],
  },
  {
    id: 'kb-brain2-breakdown-format',
    name: 'Breakdown Format (PiP Example + Accumulating List)',
    aliases: ['breakdown format', 'pip example', 'effects list breakdown', 'tutorial funnel'],
    entryType: 'editing_method',
    category: 'Engine Brain (Format)',
    sourceHandle: '@willrvail',
    sourcePostId: 'Df2NAP3R7KC',
    sourceLabel:
      'Technique backlog 12 Dec 2026: breakdown format across @willrvail reels Df2NAP3R7KC, DfnuZFyv6eQ and Df97b3bxVUL — one creator, n=1 creator source',
    sourceUrl: 'https://www.instagram.com/reel/Df2NAP3R7KC/',
    licence: 'licence unknown (technique/pattern reference only; the example clip\u2019s rights stay with human approval)',
    whereItComesFrom: 'Three breakdown reels by the same creator @willrvail (n=1 creator source)',
    whatItDoes:
      'A talking head watches an example clip in picture-in-picture and names each technique as it appears, while a numbered list of the named items accumulates on screen. It closes by asking viewers which item they want taught next, turning the breakdown into a request funnel.',
    whenToUseIt:
      'Coaches, educators and agencies teaching a craft: PiP example slot, accumulating list synced to narration, closing comment-request CTA that feeds the next video idea.',
    keywords: ['breakdown', 'picture in picture', 'numbered list', 'teaching', 'request cta'],
    patternRules: [
      'Example clip runs in PiP while narration names each beat as it happens',
      'Numbered list accumulates in sync with the narration and stays visible',
      'Close asks which listed item to teach next (single CTA, feeds future topics)',
      'Example-clip rights are checked at human approval; licence unknown is recorded, never assumed clear',
    ],
  },
  {
    id: 'kb-brain2-flash-cut-montage',
    name: 'Flash-Cut Montage Recipe',
    aliases: ['flash cut montage', 'multi angle montage', 'flash transition montage'],
    entryType: 'editing_method',
    category: 'Engine Brain (Editing)',
    sourceHandle: '@willrvail',
    sourcePostId: 'Df7WoiCxfQG',
    sourceLabel:
      'Technique backlog 12 Dec 2026: flash-cut montage recipe (@willrvail, reel Df7WoiCxfQG, corroborated in his other breakdowns) — one creator, n=1 creator source',
    sourceUrl: 'https://www.instagram.com/reel/Df7WoiCxfQG/',
    licence: 'licence unknown (technique/pattern reference only; montage footage is sourced per run with rights recorded)',
    whereItComesFrom: 'One tutorial by @willrvail with the same recipe visible in his other breakdowns (n=1 creator source)',
    whatItDoes:
      'The subject is shown from several angles and focal lengths plus close details, cut together fast with a brief flash at each join. One inverted black-and-white clip and one motion-blurred clip are rationed into the sequence so the texture keeps changing.',
    whenToUseIt:
      'Product, fashion, automotive and travel energy beats with varied shot scales of one subject available.',
    keywords: ['montage', 'flash cut', 'multi angle', 'detail shots', 'energy'],
    patternRules: [
      'Four to eight short clips (about 0.3–0.7s each) with 1–2 frame flash joins',
      'Exactly one inverted clip and one motion-blurred clip rationed into the sequence',
      'Clip sourcing prefers varied shot scales of the same subject over unrelated footage',
      'Flash duration/density guard in QA (restraint and photosensitivity)',
    ],
  },
  {
    id: 'kb-brain2-slow-shutter-swipe',
    name: 'Slow-Shutter Swipe Transition',
    aliases: ['slow shutter swipe', 'low shutter blur transition', 'motion blur transition'],
    entryType: 'editing_method',
    category: 'Engine Brain (Editing)',
    sourceHandle: '@willrvail',
    sourcePostId: 'DgKzXA4RiJV',
    sourceLabel:
      'Technique backlog 12 Dec 2026: slow-shutter blur transition (@willrvail, reel DgKzXA4RiJV, corroborated in his other breakdowns) — one creator, n=1 creator source',
    sourceUrl: 'https://www.instagram.com/reel/DgKzXA4RiJV/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One tutorial by @willrvail with the same transition in his other breakdowns (n=1 creator source)',
    whatItDoes:
      'A smeared, slow-shutter camera sweep turns the blur itself into the transition: a couple of abstract streaked frames join two shots, so the cut feels like one continuous swing instead of a splice.',
    whenToUseIt:
      'Travel, fashion and sport energy beats; the renderer synthesises directional/radial blur over a few frames at the cut, so no special footage is needed.',
    keywords: ['slow shutter', 'motion blur', 'swipe', 'transition', 'energy'],
    patternRules: [
      'Synthesise blur over about 3–6 frames at the joint with a slight arc pan',
      'Blur direction matches the camera motion of the incoming shot',
      'Use on energy beats only; a swipe into a calm talking shot reads as a mistake',
      'Ration per reel alongside other accent transitions so each still registers',
    ],
  },
  {
    id: 'kb-brain2-creativity-inputs-idea-graveyard',
    name: 'Creativity Inputs + Idea Graveyard',
    aliases: ['idea graveyard', 'creativity inputs', 'cross domain stealing', 'rejected hooks recycle'],
    entryType: 'editing_method',
    category: 'Engine Brain (Ideation)',
    sourceHandle: '@matebreton',
    sourcePostId: 'DgsqxtNz93c',
    sourceLabel:
      'Technique backlog 12 Dec 2026: creativity inputs system from a saved reel (@matebreton, reel DgsqxtNz93c) — n=1 creator source; the unrelated-combination element corroborates the existing idea-stacking entry',
    sourceUrl: 'https://www.instagram.com/reel/DgsqxtNz93c/',
    licence: 'licence unknown (technique/pattern reference only; no third-party media binary used)',
    whereItComesFrom: 'One saved reel by @matebreton (n=1 creator source)',
    whatItDoes:
      'Ideas are fed, not waited for: rejected hooks and angles go into an idea graveyard instead of the bin, unrelated domains and foreign formats are mined for structure, ads are studied as storytelling skeletons, and process is copied rather than product.',
    whenToUseIt:
      'Angle generation when a topic reads generic: recycle graveyard material into new combinations and borrow ad/format structures from outside the niche.',
    keywords: ['ideation', 'idea graveyard', 'cross domain', 'ad structure', 'recycle'],
    patternRules: [
      'Rejected hooks/angles are stored, then recombined with new topics instead of discarded',
      'Force one unrelated-domain input per ideation pass (format, ad structure, foreign reference)',
      'Copy process and structure, never another creator\u2019s product or wording',
      'Make before consuming: draft the angle before mining more references',
    ],
  },
  {
    id: 'kb-brain2-capture-guidance-pack',
    name: 'Capture Guidance Pack (Light, Depth, Scout, Frame Rate)',
    aliases: ['capture guidance', '45 degree key light', 'shooting checklist', 'upload guidance'],
    entryType: 'editing_method',
    category: 'Engine Brain (Capture)',
    sourceHandle: '@willrvail (YouTube)',
    sourcePostId: 'Z2UNGW_kiiQ',
    sourceLabel:
      'Technique backlog 12 Dec 2026: capture guidance pack from Will Vail tutorials (YouTube Z2UNGW_kiiQ and mVTWYIPAsd8; Instagram reel DfjIpI_u27e) — one creator, n=1 creator source; look claims are his opinion',
    sourceUrl: 'https://www.youtube.com/watch?v=Z2UNGW_kiiQ',
    licence: 'licence unknown (technique/pattern reference only; guidance text is written in product voice)',
    whereItComesFrom: 'Tutorials by one creator, Will Vail (n=1 creator source)',
    whatItDoes:
      'Buyer footage improves before any effect is applied: one key light moved off-axis and raised beats flat front light, background depth or haze separates subject from backdrop, the location is scouted before lights go up, and action beats are shot at high frame rate so slow motion stays smooth.',
    whenToUseIt:
      'Pre-capture checklist in Upload-to-Reel, with a before/after split preview; guidance only, no render cost.',
    keywords: ['capture', 'lighting', 'checklist', 'frame rate', 'upload to reel'],
    patternRules: [
      'Key light about 45 degrees to the side and above eye level, not flat on camera axis',
      'Add background depth (distance, haze, practicals) so the subject separates',
      'Scout framing before setting lights; versatile mid-zoom framing covers most shots',
      'Shoot action beats at 120fps where possible; warn that low-fps footage limits slow motion',
    ],
  },
  // Batch 3 (12 Dec 2026): sub-score attack — sound made real, voice
  // direction + recorded-take import, originality lint, hook tournament.
  {
    id: 'kb-brain3-bgm-arranger-licence-honest',
    name: 'Licence-Honest BGM + Intro Arranger (Rendered)',
    aliases: ['bgm sourcing', 'openverse audio', 'intro arranger', 'ducking envelope'],
    entryType: 'editing_method',
    category: 'Engine Brain (Sound)',
    sourceHandle: 'ProofCut batch 3 build',
    sourcePostId: 'batch3',
    sourceLabel:
      'Batch 3 implementation 12 Dec 2026: Openverse Audio sourcing + ffmpeg arranger, measured on synthetic + one live CC-BY track; technique sources n=1 (tonal build-up, diegetic arc entries above)',
    sourceUrl: 'https://api.openverse.org/v1/audio/',
    licence: 'per-track licence recorded at sourcing (CC0/CC-BY/CC-BY-SA for commercial mode; NC/ND filtered out at sourcing time)',
    whereItComesFrom: 'Batch 3 build; catalogue skews folk/acoustic, mood fit is query-level only, no BPM detection claimed',
    whatItDoes:
      'Every generated reel now sources a real licence-recorded track and renders the sound plan onto it: tonal build-up (same track lowpassed + gain-ramped, opening into full band at the drop), diegetic arc (synthesised cut clicks, breather dip, payoff crescendo), pre-ducked gain envelope under voice windows. Measured: intro ~18 dB quieter and ~56 dB darker than post-drop.',
    whenToUseIt:
      'Default on generation; Studio-chosen track wins; honest no-music note when sourcing finds nothing usable. AI music is never presented as licensed.',
    keywords: ['bgm', 'openverse', 'licence', 'arranger', 'ducking', 'drop'],
    patternRules: [
      'Filter NC/ND/unknown licences at sourcing time for commercial use, not at export',
      'Record licence, creator, source page and attribution per track',
      'Never cold-start: hint-build-drop intro on hook-led formats',
      'Duck music under voice with a deterministic envelope; loudnorm at render',
    ],
  },
  {
    id: 'kb-brain3-voice-direction-anti-monotone',
    name: 'Voice Direction + Anti-Monotone Audit',
    aliases: ['voice direction', 'tts direction', 'anti-monotone', 'emphasis markup'],
    entryType: 'editing_method',
    category: 'Engine Brain (Voice)',
    sourceHandle: 'ProofCut batch 3 build',
    sourcePostId: 'batch3',
    sourceLabel:
      'Batch 3 implementation 12 Dec 2026: deterministic direction builder + monotone audit; Gemini TTS takes one style string, no SSML — direction is style clauses + pause punctuation only',
    sourceUrl: 'https://www.instagram.com/reel/DexGAQfNdkl/',
    licence: 'licence unknown (technique/pattern reference only)',
    whereItComesFrom: 'Batch 3 build responding to voice authenticity 1/10 critique sub-score',
    whatItDoes:
      'Per-line delivery direction (role, pace, stress words, beat before payoff) is compiled into the TTS style string and pause punctuation; an anti-monotone audit scores line-length variance, punctuation variety and emphasis density so flat scripts are flagged with repair directives before synthesis.',
    whenToUseIt:
      'Every TTS generation; audit score disclosed in repairs. Bracket tags never enter spoken text.',
    keywords: ['voice', 'tts', 'direction', 'monotone', 'emphasis', 'pause'],
    patternRules: [
      'Stress at most two words per line: number, contrast, payoff first',
      'Longest pause sits before the payoff; beat after the hook',
      'No digits in spoken text; spell numbers out',
      'Flat scripts get repair directives, not louder direction',
    ],
  },
  {
    id: 'kb-brain3-recorded-take-import',
    name: 'Recorded Human Take Import (Segment Alignment)',
    aliases: ['human voice take', 'recorded take', 'voice import', 'take alignment'],
    entryType: 'editing_method',
    category: 'Engine Brain (Voice)',
    sourceHandle: 'ProofCut batch 3 build',
    sourcePostId: 'batch3',
    sourceLabel:
      'Batch 3 implementation 12 Dec 2026: silence-detect segmentation + order-preserving alignment, proofed on a real 30.5s take; segment-level only, STT lane failing so no word timing',
    sourceUrl: 'https://www.instagram.com/reel/DexGAQfNdkl/',
    licence: 'creator-owned recording only; no voice cloning',
    whereItComesFrom: 'Batch 3 build; a real human take is the strongest voice-authenticity lever available',
    whatItDoes:
      'A buyer-recorded take is trimmed, normalised, split into speech segments and aligned to scenes with per-scene drift reported; tempo correction capped, overflow disclosed as cut speech, unmatched scenes get disclosed silence — never invented speech.',
    whenToUseIt:
      'Whenever the buyer records or uploads a take; it drives the reel instead of TTS and disclosure marks voice as human.',
    keywords: ['human voice', 'recorded take', 'alignment', 'authenticity'],
    patternRules: [
      'Human take outranks every TTS lane when present',
      'Alignment by segment order + duration fit; out-of-order reads misalign and are disclosed',
      'Tempo cap x1.18 pitch-preserved; never rush past it',
      'No cloning, ever; disclosure states human voice',
    ],
  },
  {
    id: 'kb-brain3-originality-lint',
    name: 'Originality Lint (Anti-Generic Gate)',
    aliases: ['originality lint', 'anti-generic', 'stock phrases', 'specificity check'],
    entryType: 'editing_method',
    category: 'Engine Brain (Quality Gate)',
    sourceHandle: 'ProofCut batch 3 build',
    sourcePostId: 'batch3',
    sourceLabel:
      'Batch 3 implementation 12 Dec 2026: deterministic lint; generic fixture script 0.6/10, specific stance fixture 10/10; lexicon heuristics, English only',
    sourceUrl: 'https://www.instagram.com/reel/DgsqxtNz93c/',
    licence: 'licence unknown (technique/pattern reference only)',
    whereItComesFrom: 'Batch 3 build responding to originality 1/10; creativity-inputs source n=1',
    whatItDoes:
      'Scripts are scored on stock phrases, specificity anchors, stance markers and generic-claim share. Safe/generic scripts are sent back once with concrete repair directives; missing specifics become needs-buyer-input placeholders — a number is never invented to pass.',
    whenToUseIt:
      'Every generation; score + buyer-input needs disclosed in repairs and to the critique judge.',
    keywords: ['originality', 'generic', 'specificity', 'stance', 'stock phrases'],
    patternRules: [
      'Bare list numbers are not specifics; anchors need units, nouns, moments',
      'Take a stance: verdict, contrast, named actor, commitment rule',
      'Missing detail is a buyer-input placeholder, never a fabricated figure',
      'Creative cocktail: topic x unrelated mechanism, lens never evidence',
    ],
  },
  {
    id: 'kb-brain3-hook-tournament',
    name: 'Hook Tournament (First-Second Units)',
    aliases: ['hook tournament', 'hook variants', 'first second unit'],
    entryType: 'editing_method',
    category: 'Engine Brain (Hook)',
    sourceHandle: 'ProofCut batch 3 build',
    sourcePostId: 'batch3',
    sourceLabel:
      'Batch 3 implementation 12 Dec 2026: 3 provider candidates from different families scored as hook+spoken+visual units; originality weighted heaviest',
    sourceUrl: 'https://www.instagram.com/reel/DgsqxtNz93c/',
    licence: 'licence unknown (technique/pattern reference only)',
    whereItComesFrom: 'Batch 3 build responding to hook 2/10; five-channel hook audit source in backlog',
    whatItDoes:
      'Three hook candidates from different families compete as complete first-second units (on-screen text, first spoken line, first visual). Scoring blends originality, hook-stack, four-mistake diagnostic, hook score, triggers and first-second checklist; winner swaps in only through the same freshness guard, reasoning disclosed.',
    whenToUseIt:
      'Every generation; fewer than three candidates is disclosed as a default, not a pick.',
    keywords: ['hook', 'tournament', 'first second', 'variants'],
    patternRules: [
      'Judge hook text, spoken line and first visual as one unit',
      'Originality outweighs form: a well-formed generic hook must lose',
      'Winner still passes freshness/quality guard or script hook stays',
      'Losers keep why-they-lost for the buyer to inspect',
    ],
  },
  {
    id: 'kb-brain3-preset-seams-render',
    name: 'Transition Preset Seams in Render (Guarded)',
    aliases: ['inkblot seam', 'flash pop payoff', 'preset wiring'],
    entryType: 'editing_method',
    category: 'Engine Brain (Renderer)',
    sourceHandle: '@willrvail',
    sourcePostId: 'DfV1c8mpSUi',
    sourceLabel:
      'Batch 3 wiring 12 Dec 2026 of batch-2 presets (inkblot match cut @willrvail reel DfV1c8mpSUi n=1; flash pop from willrvail tutorials n=1)',
    sourceUrl: 'https://www.instagram.com/reel/DfV1c8mpSUi/',
    licence: 'licence unknown (technique/pattern reference only)',
    whereItComesFrom: 'Batch 2 preset library wired into serverRender seams in batch 3',
    whatItDoes:
      'Inkblot match cut renders at crossfade seams where both scenes share a concrete noun (matched-subject proxy) with duration equal to the padded overlap so timing stays exact; flash-pop accent lands on the payoff seam inside the flash-density guard. Slow-shutter swipe stays unwired: its blur window cannot equal the whip overlap without caption drift.',
    whenToUseIt:
      'Automatic in server render; presetsUsed reported per render; builder failure falls back to plain xfade.',
    keywords: ['inkblot', 'flash pop', 'transition', 'seam', 'payoff'],
    patternRules: [
      'Preset duration must equal padded overlap or captions drift',
      'Inkblot only on matched-subject seams; no segmentation claimed',
      'One flash accent per reel, inside photosensitivity guard',
      'Fallback is plain xfade, never a failed render',
    ],
  },
  // ── Engine brain distillation (sweep 13 Dec 2026) ───────────────────────
  // Niche/meme Instagram, education/tech/story YouTube, platform-mechanics
  // readings. Mostly n=1 creator/vendor hypotheses; secondary platform
  // summaries labelled as such, never platform fact.
  {
    id: 'kb-brain4-causality-chain',
    name: 'But/Therefore Causality Chain',
    aliases: ['but therefore', 'causality chain', 'and then'],
    entryType: 'editing_method',
    category: 'Engine Brain (Storytelling)',
    sourceHandle: 'TED / Jenny Hoyos (YouTube)',
    sourcePostId: 'ZmNpeXTj2c4',
    sourceLabel: 'Technique backlog 13 Dec 2026: but/therefore causality chain (TED talk; corroborating descriptions on tiny channels) — creator framework, n=1',
    sourceUrl: 'https://www.youtube.com/watch?v=ZmNpeXTj2c4',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into causalityChainAudit + prompt',
    whatItDoes: 'Story beats join by contradiction (but) or consequence (so/therefore), not mere sequence (and then). Sequence-dominant scripts read as event lists.',
    whenToUseIt: 'Story/explainer/revelation structures; exempt for list/ranking formats where sequence is the point.',
    keywords: ['causality', 'but therefore', 'story beats'],
    patternRules: ['Classify each beat join contrast/consequence/sequence', 'Rewrite sequence joins as obstacle or payoff', 'Problem plus plan compressed into the opening'],
  },
  {
    id: 'kb-brain4-five-line-story-core',
    name: 'Five-Line Story Core',
    aliases: ['five line story', 'story core'],
    entryType: 'editing_method',
    category: 'Engine Brain (Storytelling)',
    sourceHandle: 'Tim Runia (YouTube)',
    sourcePostId: 'NeTJRCycYXQ',
    sourceLabel: 'Technique backlog 13 Dec 2026: five-line story core — creator framework, n=1',
    sourceUrl: 'https://www.youtube.com/watch?v=NeTJRCycYXQ',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into fiveLineStoryCoreAudit + prompt',
    whatItDoes: 'Situation, desire, conflict, change, result locked before scripting; every scene serves one line.',
    whenToUseIt: 'Narrative goals before voice/render spend; one line maps to one required creator shot.',
    keywords: ['story core', 'conflict', 'change'],
    patternRules: ['Conflict and change lines are non-negotiable', 'No scene without a core line it serves'],
  },
  {
    id: 'kb-brain4-idea-legos',
    name: 'Idea Legos (Hold Winners, Remix Losers)',
    aliases: ['idea legos', 'outlier mining', 'component remix'],
    entryType: 'editing_method',
    category: 'Engine Brain (Ideation)',
    sourceHandle: 'Kallaway (YouTube)',
    sourcePostId: 'pirnGDCZD3Y',
    sourceLabel: 'Technique backlog 13 Dec 2026: idea legos + outlier mining — creator framework, n=1; tooling pitch is vendor material',
    sourceUrl: 'https://www.youtube.com/watch?v=pirnGDCZD3Y',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt',
    whatItDoes: 'An idea is recombinable slots (topic, angle, format, proof, setting, stakes); hold proven slots, mutate weak ones instead of copying whole formats.',
    whenToUseIt: 'Variant generation and originality repair.',
    keywords: ['ideation', 'slots', 'originality', 'outlier'],
    patternRules: ['Score novelty per slot, not per whole format', 'Never copy another creator footage, script or wording'],
  },
  {
    id: 'kb-brain4-skip-and-length-density',
    name: 'Sub-3s Skip Risk + Length-Normalised Density',
    aliases: ['skip prediction', 'length normalised', 'value density'],
    entryType: 'editing_method',
    category: 'Engine Brain (Retention)',
    sourceHandle: 'HandlePilot (secondary summary)',
    sourcePostId: 'instagram-algorithm',
    sourceLabel: 'Technique backlog 13 Dec 2026: reported Meta system-card behaviour via secondary summary — hypothesis, n=1, not platform fact',
    sourceUrl: 'https://handlepilot.com/blog/instagram-algorithm',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt',
    whatItDoes: 'Early skips reportedly feed a sub-3s prediction and watch time is compared within same-length reels, so padding length buys no credit.',
    whenToUseIt: 'Every draft: 2s muted legibility plus a new beat per added ~5s or trim.',
    keywords: ['skip', 'watch time', 'length', 'density'],
    patternRules: ['No logo/intro frames in the first two seconds', 'Longer cut must add beats, not padding'],
  },
  {
    id: 'kb-brain4-cover-grid-band',
    name: 'Cover Grid-Crop Safe Band',
    aliases: ['cover safe band', 'grid crop', 'reel cover'],
    entryType: 'editing_method',
    category: 'Engine Brain (Visual)',
    sourceHandle: 'ThumbnailPeak (vendor measurements)',
    sourcePostId: 'instagram-reel-cover',
    sourceLabel: 'Technique backlog 13 Dec 2026: vendor-measured grid crop, signed-out surfaces only — n=1',
    sourceUrl: 'https://thumbnailpeak.com/blog/instagram-reel-cover',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into coverGridCropViolations',
    whatItDoes: 'Profile grid crops the 1080x1920 cover to 3:4; rows 480-1640 reportedly survive. Cover title/face outside that band can be sliced off permanently.',
    whenToUseIt: 'Cover generation and approval QA; distinct from in-video safe zones.',
    keywords: ['cover', 'grid', 'crop', 'thumbnail'],
    patternRules: ['Face and 3-5 word title inside rows 480-1640', 'Keep small detail out of the exact centre'],
  },
  {
    id: 'kb-brain4-flash-safety',
    name: 'Flash Safety Ceiling (WCAG 2.3.1)',
    aliases: ['flash safety', 'three flashes', 'strobe gate'],
    entryType: 'editing_method',
    category: 'Engine Brain (Safety)',
    sourceHandle: 'W3C WAI',
    sourcePostId: 'three-flashes-or-below-threshold',
    sourceLabel: 'Technique backlog 13 Dec 2026: WCAG 2.3.1 official guidance — standard, not a creator claim',
    sourceUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold.html',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into flashSafetyAudit',
    whatItDoes: 'More than 3 opposing luminance flashes in any 1s window (including across the loop seam) fails the accessibility ceiling.',
    whenToUseIt: 'Flash cuts, inverted/glow accents, strobe joins; safety gate, override needs explicit acknowledgement.',
    keywords: ['flash', 'wcag', 'safety', 'strobe'],
    patternRules: ['Ration flash effects to at most 3 per second', 'Check the loop seam, not just the body'],
  },
  {
    id: 'kb-brain4-material-edit',
    name: 'Material-Edit Originality Test',
    aliases: ['material edit', 'originality test', 'watermark free'],
    entryType: 'editing_method',
    category: 'Engine Brain (Originality)',
    sourceHandle: 'WAE platform guide (secondary)',
    sourcePostId: 'instagram-original-content',
    sourceLabel: 'Technique backlog 13 Dec 2026: reported Instagram originality rules via secondary guide — n=1, no reach-loss number published',
    sourceUrl: 'https://waehq.com/platform-guides/instagram-original-content/',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into materialEditAudit + prompt',
    whatItDoes: 'Captions/borders/credit alone reportedly do not make a re-upload original; if removing the creator contribution leaves the clip virtually unchanged, it fails the reported test.',
    whenToUseIt: 'Any sourced-clip reel at approval; watermark-free export always; keep recommendation exports at most 3 minutes.',
    keywords: ['originality', 'watermark', 'repost', 'material edit'],
    patternRules: ['Narration/commentary, new information or restructuring required', 'Never burn in source-platform marks'],
  },
  {
    id: 'kb-brain4-subtitle-cue-grammar',
    name: 'Subtitle Cue Grammar (Line Length + Gap Rule)',
    aliases: ['subtitle gap', 'line break grammar', 'caption flicker'],
    entryType: 'editing_method',
    category: 'Engine Brain (Captions)',
    sourceHandle: 'CaptionCraft (vendor summary of BBC/Netflix/DCMP)',
    sourcePostId: 'subtitle-guidelines',
    sourceLabel: 'Technique backlog 13 Dec 2026: broadcast subtitle guides via vendor summary — n=1 secondary',
    sourceUrl: 'https://www.captioncraft.studio/guides/subtitle-guidelines',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into subtitleCueAudit',
    whatItDoes: 'Vertical lines around 25 chars, breaks at clause seams, and blank gaps under 1s read as flicker.',
    whenToUseIt: 'Phrase-caption mode; karaoke exempt from line rules, not the gap rule.',
    keywords: ['subtitles', 'captions', 'gap', 'line break'],
    patternRules: ['Never split article-noun, pronoun-verb or a name', 'Close sub-1s gaps or make them a real pause'],
  },
  {
    id: 'kb-brain4-meme-cutout-grammar',
    name: 'Meme Overlay Cutout Grammar',
    aliases: ['meme cutout', 'meme overlay', 'remove background meme'],
    entryType: 'editing_method',
    category: 'Engine Brain (Meme)',
    sourceHandle: '@lindsayyrain',
    sourcePostId: 'DcUrv6dqxJu',
    sourceLabel: 'Technique backlog 13 Dec 2026: meme overlay cutout grammar — creator reference, n=1; meme licence unknown',
    sourceUrl: 'https://www.instagram.com/reel/DcUrv6dqxJu/',
    licence: 'Technique / pattern reference (no third-party media binary); meme assets licence unknown, source recorded',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt',
    whatItDoes: 'Meme overlays as background-removed cutouts with entrance animation, reduced opacity behind the speaker, placed in caption-safe negative space.',
    whenToUseIt: 'Comedic/reaction beats only; human approval gate unchanged.',
    keywords: ['meme', 'cutout', 'overlay', 'reaction'],
    patternRules: ['Cutout, never a full-frame rectangle', 'Speaker stays dominant when meme is a background layer'],
  },
  {
    id: 'kb-brain5-shareability-stepps-trigger',
    name: 'Shareability Audit (STEPPS + Everyday Trigger)',
    aliases: ['stepps', 'shareability', 'social currency', 'trigger occasion'],
    entryType: 'editing_method',
    category: 'Engine Brain (Shareability)',
    sourceHandle: 'Latenta (Berger synthesis)',
    sourcePostId: 'sweep-20261214',
    sourceLabel: 'Technique backlog 14 Dec 2026: STEPPS + everyday-trigger audit — n=1 synthesis of Berger & Milkman (2012) etc.; practitioner checklist, not a validated causal formula',
    sourceUrl: 'https://website.latenta.com/resources/behavioural-science/applications/word-of-mouth-and-referral-why-people-share',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt + audit',
    whatItDoes: 'Outline must name an everyday trigger occasion, the social-currency line sharing gives the sharer, and a high-arousal emotion; audit warns when unplanned or low-arousal only.',
    whenToUseIt: 'Every outline; trigger auto-suggested from niche calendar. Improves odds, never promises virality.',
    keywords: ['share', 'stepps', 'trigger', 'social currency', 'arousal'],
    patternRules: ['Name the trigger occasion', 'Give the sharer a line to say', 'Activating emotion over merely pleasant'],
  },
  {
    id: 'kb-brain5-second-use-save-beats',
    name: 'Second-Use Test + SAVE/FLOW Beats',
    aliases: ['second use', 'save beat', 'screenshot still', 'board for saves'],
    entryType: 'editing_method',
    category: 'Engine Brain (Saves)',
    sourceHandle: 'ReachGrows / Scro',
    sourcePostId: 'sweep-20261214',
    sourceLabel: 'Technique backlog 14 Dec 2026: second-use test + SAVE/FLOW beats — n=1 vendor sources, hypotheses, no metrics published',
    sourceUrl: 'https://www.scro.io/posts/board-for-saves-structure-teach-reels-people-bookmark',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt + audits',
    whatItDoes: 'Utility reels declare a future use and tag 1-2 SAVE beats as screenshot stills (3-7 lines, 2.5-3.5s hold, no decorative motion or hard sell); rest flows.',
    whenToUseIt: 'Finance/fitness/food/education utility goals; renderer still + companion PNG deferred.',
    keywords: ['save', 'bookmark', 'screenshot', 'reference', 'utility'],
    patternRules: ['Design for the future self', 'Two SAVE beats maximum', 'Name the framework for later search'],
  },
  {
    id: 'kb-brain5-comedy-pack',
    name: 'Comedy Pack (Rule of Three, Benign Violation, Funny-Word-Last, Callback)',
    aliases: ['rule of three', 'benign violation', 'callback', 'punchline timing'],
    entryType: 'editing_method',
    category: 'Engine Brain (Comedy)',
    sourceHandle: 'Datafield / SwiftGrasp',
    sourcePostId: 'sweep-20261214',
    sourceLabel: 'Technique backlog 14 Dec 2026: comedy pack — n=1 practitioner sources summarising benign-violation theory',
    sourceUrl: 'https://datafield.dev/why-they-watch/part-05/chapter-25/key-takeaways.html',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt + audits',
    whatItDoes: 'Two straight items then a category break; punchlines declare violation + benign cue; funny word ends the line with silence around it; one callback plant returns transformed as the closer.',
    whenToUseIt: 'Comedy goal and comedy-adjacent niches; human approval keeps brand-safety call.',
    keywords: ['comedy', 'joke', 'punchline', 'callback', 'timing'],
    patternRules: ['Exactly three, first two straight', 'Wrong and OK in the same beat', 'Nothing after the funny word', 'One callback, last line'],
  },
  {
    id: 'kb-brain5-voice-rate-emphasis',
    name: 'Rate-by-Importance + Pop-Drop-Pause Emphasis',
    aliases: ['voice pacing', 'pop drop pause', 'emphasis beat', 'slow key line'],
    entryType: 'editing_method',
    category: 'Engine Brain (Voice)',
    sourceHandle: 'Vinh Giang / Frantically Speaking (YouTube)',
    sourcePostId: 'sweep-20261214',
    sourceLabel: 'Technique backlog 14 Dec 2026: rate-by-importance + emphasis triad — n=1, title/description level, content not watched',
    sourceUrl: 'https://www.youtube.com/watch?v=i1rmvL0GKAI',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt + audits',
    whatItDoes: 'Key lines delivered slower than connective lines; 2-3 rationed emphasis beats (stress, drop, pause) synced with caption emphasis.',
    whenToUseIt: 'Explainer/TTS/teleprompter delivery; extends anti-monotone audit.',
    keywords: ['voice', 'pace', 'emphasis', 'pause', 'delivery'],
    patternRules: ['Slow only for the key line', 'Emphasis rationed to 2-3 beats'],
  },
  {
    id: 'kb-brain5-numeric-ledger',
    name: 'Numeric Ledger (Budget Ceiling, Escalation Ladder, Ledger Card)',
    aliases: ['budget ledger', 'cost ledger', 'escalation ladder', 'ledger card'],
    entryType: 'editing_method',
    category: 'Engine Brain (Format)',
    sourceHandle: '@parthbajaj / @jessicamarchi / @akshat.lfts_',
    sourcePostId: 'sweep-20261214',
    sourceLabel: 'Technique backlog 14 Dec 2026: numeric ledger formats — n=1 creator references each',
    sourceUrl: 'https://www.instagram.com/reel/DPf35FIjefP/',
    licence: 'Technique / pattern reference (no third-party media binary)',
    whereItComesFrom: 'Technique research backlog, distilled into brain prompt + audits',
    whatItDoes: 'Ceiling stated up front, per-item cost tags, total-plus-remainder close; challenge ladders strictly increase with final value withheld; static ledger cards sum and hold to be screenshotted. Creator-supplied numbers only.',
    whenToUseIt: 'Food/budget/fitness/challenge formats with real quantities.',
    keywords: ['ledger', 'budget', 'ceiling', 'ladder', 'total'],
    patternRules: ['Arithmetic must actually sum', 'Never invent costs or values', 'Withhold the final ladder value'],
  },
  // Distilled Gemini-measured editing patterns (29 profiles, 8 Dec 2026).
  // Defined in ./distilledKnowledgeBook; spread here so every Knowledge Book
  // reader (lookup, search, resolveKnowledgeBookContextForRun, the panel)
  // sees them as part of the book ProofCut actually reads.
  ...DISTILLED_KNOWLEDGE_BOOK_ENTRIES,
  // Per-niche distilled entries for the five n=3 niches only (8 Dec 2026).
  // Each is one creator x3, labelled as a creator pattern, not a niche
  // rule; n<=2 niches (and health-wellness n=0) have no entry. Defined in
  // ./perNicheKnowledgeBook; aggregation in src/lib/knowledgeBookAggregation.
  ...PER_NICHE_KNOWLEDGE_BOOK_ENTRIES,
  // AVE + SHOT annotation-derived general editing patterns (8 Dec 2026).
  // Defined in ./datasetKnowledgeBook; movie-derived / general short-form,
  // licence unknown, never niche rules. See docs/ave-shot-knowledge.md.
  ...DATASET_KNOWLEDGE_BOOK_ENTRIES,
  // 15 Dec 2026 technique sweep integration (n=1 labelled; gates in
  // src/lib/techniqueIntegration20261215, prompt rules wired in
  // server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261215,
  // ML distillation cross-niche patterns (89 profiles, 15 Dec 2026):
  // per-niche entries ineligible (one creator x3 each, technology-ai-tools
  // n=2); only patterns across >=2 creators entered, licence unknown.
  ...ML_CROSS_NICHE_KNOWLEDGE_BOOK_ENTRIES,
  // Saved-Instagram mining 15 Dec 2026 (n=1 each, licence unknown;
  // gates in src/lib/savedInstagramIntegration20261215).
  ...SAVED_INSTAGRAM_KNOWLEDGE_BOOK_20261215,
  // Integration cycle 3 deferred techniques (n=1; gates in
  // src/lib/deferredTechniques20261215). TRIBE v2 excluded.
  ...DEFERRED_KNOWLEDGE_BOOK_20261215,
  // 16 Dec 2026 technique sweep (n=1; gates/prompt in
  // src/lib/techniqueSweep20261216, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261216,
  // 17 Dec 2026 technique sweep (n=1; gates/prompt in
  // src/lib/techniqueSweep20261217, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261217,
  // 18 Dec 2026 technique sweep (n=1; audits/prompt in
  // src/lib/techniqueSweep20261218, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261218,
  // 19 Dec 2026 technique sweep (n=1; audits/prompt in
  // src/lib/techniqueSweep20261219, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261219,
  // 20 Dec 2026 technique sweep (n=1; audits/prompt in
  // src/lib/techniqueSweep20261220, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261220,
  // 21 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261221, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261221,
  // 22 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261222, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261222,
  // 23 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261223, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261223,
  // 24 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261224, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261224,
  // 25 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261225, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261225,
  // 26 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261226, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261226,
  // 27 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261227, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261227,
  // 28 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261228, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261228,
  // 29 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261229, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261229,
  // 30 Dec 2026 technique sweep (n=1 / transfer hypothesis; audits/prompt in
  // src/lib/techniqueSweep20261230, wired in server/geminiPipeline).
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261230,
  ...TECHNIQUE_KNOWLEDGE_BOOK_20261231,
];

function normalizeMatchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Looks up an entry by NAME (exact, normalized alias, or strong substring match).
 * Optionally scoped by entryType. Returns undefined if no match found.
 */
export function lookupKnowledgeEntryByName(
  name: string,
  entryType?: KnowledgeEntryType
): KnowledgeBookEntry | undefined {
  const needle = normalizeMatchText(name);
  if (!needle) return undefined;

  const pool = entryType
    ? KNOWLEDGE_BOOK_ENTRIES.filter((e) => e.entryType === entryType)
    : KNOWLEDGE_BOOK_ENTRIES;

  // Pass 1: exact name or exact alias
  for (const entry of pool) {
    if (normalizeMatchText(entry.name) === needle) return entry;
    if (entry.aliases?.some((a) => normalizeMatchText(a) === needle)) return entry;
  }

  // Pass 2: includes substring cleanly (name contains needle or alias contains needle)
  for (const entry of pool) {
    if (normalizeMatchText(entry.name).includes(needle)) return entry;
    if (entry.aliases?.some((a) => normalizeMatchText(a).includes(needle))) return entry;
    if (needle.includes(normalizeMatchText(entry.name)) && normalizeMatchText(entry.name).length >= 4) {
      return entry;
    }
  }

  return undefined;
}

export function lookupEditingMethodByName(name: string): KnowledgeBookEntry | undefined {
  return lookupKnowledgeEntryByName(name, 'editing_method');
}

export function lookupRepurposingPromptByName(name: string): KnowledgeBookEntry | undefined {
  return lookupKnowledgeEntryByName(name, 'repurposing_prompt');
}

/**
 * Full-text search across the Knowledge Book by name, category, type, handle, reel ID, and keywords.
 */
export function searchKnowledgeBook(
  query: string,
  entryTypeFilter: KnowledgeEntryType | 'all' = 'all'
): KnowledgeBookEntry[] {
  const pool =
    entryTypeFilter === 'all'
      ? KNOWLEDGE_BOOK_ENTRIES
      : KNOWLEDGE_BOOK_ENTRIES.filter((e) => e.entryType === entryTypeFilter);

  const q = normalizeMatchText(query);
  if (!q) return pool;

  const terms = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ entry: KnowledgeBookEntry; score: number }> = [];

  for (const entry of pool) {
    const nameNorm = normalizeMatchText(entry.name);
    const aliasesNorm = (entry.aliases ?? []).map(normalizeMatchText).join(' ');
    const haystack = normalizeMatchText(
      [
        entry.name,
        ...(entry.aliases ?? []),
        entry.entryType,
        entry.category,
        entry.sourceHandle,
        entry.sourcePostId,
        entry.whereItComesFrom,
        entry.whatItDoes,
        entry.whenToUseIt,
        entry.artist ?? '',
        ...(entry.slangTerms ?? []),
        ...(entry.patternRules ?? []),
        ...entry.keywords,
      ].join(' ')
    );

    const matchesAll = terms.every((t) => haystack.includes(t));
    if (!matchesAll) continue;

    let score = 1;
    if (nameNorm === q) score += 100;
    else if (nameNorm.includes(q)) score += 40;
    if (aliasesNorm.includes(q)) score += 30;
    if (entry.sourcePostId.toLowerCase() === q || entry.sourceHandle.toLowerCase().includes(q)) score += 25;

    scored.push({ entry, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.entry);
}

/**
 * Deterministic pipeline helper: resolves any named entries from a creator prompt/settings
 * plus recommended Knowledge Book defaults for caption animation & viral script pacing.
 */
export function resolveKnowledgeBookContextForRun(params: {
  focusPrompt?: string;
  karaokeStyle?: string;
  musicMood?: string;
}): {
  matchedEntries: KnowledgeBookEntry[];
  matchedRepurpose?: KnowledgeBookEntry;
  recommendedCaptionMotion: KnowledgeBookEntry;
  recommendedPacingRule: KnowledgeBookEntry;
  promptSummary: string;
} {
  const promptNorm = normalizeMatchText(params.focusPrompt ?? '');
  const matchedEntries: KnowledgeBookEntry[] = [];

  // Look up explicitly named entries inside the prompt by name/alias
  for (const entry of KNOWLEDGE_BOOK_ENTRIES) {
    const candidates = [entry.name, ...(entry.aliases ?? [])]
      .map(normalizeMatchText)
      .filter((c) => c.length >= 4);
    if (candidates.some((c) => promptNorm.includes(c))) {
      matchedEntries.push(entry);
    }
  }

  const matchedRepurpose = matchedEntries.find((e) => e.entryType === 'repurposing_prompt');

  // Lookup recommended caption animation by name based on style/prompt
  let defaultAnimName = 'mask rise';
  if (params.karaokeStyle === 'bold_pop') defaultAnimName = 'word stagger';
  else if (params.karaokeStyle === 'quiet_11pm') defaultAnimName = 'typewriter';
  else if (/\b(\d+%|stats|money|inflation|number|crore|lakh)\b/i.test(promptNorm)) {
    defaultAnimName = 'number count-up';
  }

  const recommendedCaptionMotion =
    matchedEntries.find((e) => e.category.startsWith('Text Animation')) ??
    lookupEditingMethodByName(defaultAnimName) ??
    KNOWLEDGE_BOOK_ENTRIES[0];

  const recommendedPacingRule =
    lookupEditingMethodByName('New Hook Every 8–12 Seconds') ?? KNOWLEDGE_BOOK_ENTRIES[0];

  const lines: string[] = [
    `KNOWLEDGE BOOK RULES ACTIVE (Lookup-by-Name):`,
    `- Script Pattern: Name+Number Hook -> Hook to Stakes to Twist to Payoff -> ${recommendedPacingRule.name} (${AANSH_SCRIPT_SRC.sourceHandle}, post ${AANSH_SCRIPT_SRC.sourcePostId}).`,
    `- Caption Motion Style: "${recommendedCaptionMotion.name}" (${recommendedCaptionMotion.sourceHandle}, reel ${recommendedCaptionMotion.sourcePostId}) — ${recommendedCaptionMotion.whatItDoes}`,
  ];

  for (const entry of matchedEntries.filter((e) =>
    e.category.startsWith('Reel Format')
  )) {
    lines.push(
      `- Reel Format Requested: "${entry.name}" — ${(entry.patternRules ?? []).slice(0, 4).join('; ')} (${entry.sourceLabel}; licence: ${entry.licence}).`
    );
  }
  for (const entry of matchedEntries.filter((e) =>
    e.category.startsWith('Distilled Editing Patterns')
  )) {
    lines.push(
      `- Distilled Editing Pattern Requested: "${entry.name}" — ${(entry.patternRules ?? []).slice(0, 2).join('; ')} (${entry.sourceLabel.split(' — ')[0]}; licence: ${entry.licence}).`
    );
  }
  for (const entry of matchedEntries.filter((e) =>
    e.category.startsWith('Dataset Editing Patterns')
  )) {
    lines.push(
      `- Dataset Editing Pattern Requested: "${entry.name}" — ${(entry.patternRules ?? []).slice(0, 3).join('; ')} (${entry.sourceLabel}; licence: ${entry.licence}). General grammar only: learned creator style pacing overrides film/general baselines.`
    );
  }
  if (matchedRepurpose) {
    lines.push(
      `- Repurposing Goal: "${matchedRepurpose.name}" (${matchedRepurpose.sourceHandle}, reel ${matchedRepurpose.sourcePostId}) — ${matchedRepurpose.whatItDoes}`
    );
  }

  return {
    matchedEntries,
    matchedRepurpose,
    recommendedCaptionMotion,
    recommendedPacingRule,
    promptSummary: lines.join('\n'),
  };
}
