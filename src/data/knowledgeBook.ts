import { DISTILLED_KNOWLEDGE_BOOK_ENTRIES } from './distilledKnowledgeBook';
import { PER_NICHE_KNOWLEDGE_BOOK_ENTRIES } from './perNicheKnowledgeBook';
import { DATASET_KNOWLEDGE_BOOK_ENTRIES } from './datasetKnowledgeBook';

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
