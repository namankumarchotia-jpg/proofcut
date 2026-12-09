import { DISTILLED_KNOWLEDGE_BOOK_ENTRIES } from './distilledKnowledgeBook';
import { PER_NICHE_KNOWLEDGE_BOOK_ENTRIES } from './perNicheKnowledgeBook';
import { DATASET_KNOWLEDGE_BOOK_ENTRIES } from './datasetKnowledgeBook';

export type KnowledgeEntryType =
  | 'meme_template'
  | 'bgm_music_sfx'
  | 'video_clip_source'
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
  bgm_music_sfx: {
    primary:
      '1) Creator-selected workspace audio track -> 2) Live Openverse Audio API search by mood/tags (searchOpenverseTracks)',
    fallback:
      '3) Knowledge Book lookupMusicOrSfxByName(name) for curated named BGM tracks & SFX -> 4) Verified local workspace audio fallback',
    notes:
      'Audio tracks record source URL and licence (or "licence unknown") without gating fetches; external saved-post tracks record provenance and reference guidance.',
  },
  video_clip_source: {
    primary:
      '1) Verified creator-uploaded footage on disk -> 2) Live Pixabay Video/Photo + Openverse Image API search by scene keywords (sourceRealVisualsForScenes)',
    fallback:
      '3) Knowledge Book lookupClipSourceByName(name) curated clip-finding sites (Yarn.co, Clipcafe, Playphrase.me, archive.org) & clipping tools (yt-dlp, AutoClip, Postiz)',
    notes:
      'Clip-finding sites find exact movie/dialogue moments as fallback or manual/downloader URL targets; Pixabay & Openverse handle automated server-side scene caching.',
  },
  meme_template: {
    primary:
      '1) Knowledge Book lookupMemeTemplateByName(name) exact/alias template & slang match',
    fallback:
      '2) Translate template searchKeywords through Pixabay/Openverse stock visual fetcher + Stage 2 Hinglish/Gen-Z dialogue writer',
    notes:
      'Meme templates are cultural formats (e.g. Gen Z Anupama x Avengers Doomsday) best looked up by name first, then paired with grounded scene visuals.',
  },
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
const MANISH_MEME_SRC = makeIgSavedSource('@manish_d3mon', 'DgmXngdP84M');
const NICK_STACK_SRC = makeIgSavedSource('@nick_saraev', 'Dgg4wPFhn8T');
const CLIP_SITES_SRC = makeIgSavedSource('@__dead_deeds__ saved', 'DfWt_wpPQzN');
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
  // 3. MEME TEMPLATES — Including @manish_d3mon (reel DgmXngdP84M)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'kb-meme-anupama-avengers',
    name: 'Gen Z Anupama x Avengers Doomsday',
    aliases: ['anupama avengers', 'aura farming meme', 'no cap bro', 'gen z anupama'],
    entryType: 'meme_template',
    category: 'Desi Pop Crossover Meme',
    ...MANISH_MEME_SRC,
    licence: 'Cultural / meme format reference (clear audio/footage attribution required per clip)',
    whereItComesFrom: `${MANISH_MEME_SRC.sourceHandle} (Instagram reel ${MANISH_MEME_SRC.sourcePostId})`,
    whatItDoes:
      'Contrasts dramatic Indian TV serial melodrama (Anupama) with blockbuster superhero stakes (Avengers Doomsday) dubbed in playful Hindi-English Gen Z slang ("aura farming", "no cap bro").',
    whenToUseIt:
      'Use when turning everyday family/adulting struggles, corporate absurdity, or late-night finance stress into absurd high-stakes comedy for Indian 18–28 audiences.',
    keywords: ['meme', 'anupama', 'avengers', 'doomsday', 'gen z', 'hinglish', 'aura farming', 'no cap bro'],
    slangTerms: ['aura farming', 'no cap bro'],
    searchKeywords: 'dramatic reaction cinema neon tension',
  },
  {
    id: 'kb-meme-yarn-dialogue-punch',
    name: 'Movie Dialogue Reaction Cut-In',
    aliases: ['dialogue punch', 'movie quote cut', 'reaction cut'],
    entryType: 'meme_template',
    category: 'Movie Clip Punchline',
    ...CLIP_SITES_SRC,
    licence: 'Source clip licence varies by title — record exact Yarn.co/Clipcafe URL (licence unknown until cleared)',
    whereItComesFrom: `Yarn.co / Clipcafe / Playphrase.me (from ${CLIP_SITES_SRC.sourceLabel})`,
    whatItDoes:
      'Cuts cleanly from a serious point into a 1.5s iconic movie line matching the exact word you just said.',
    whenToUseIt:
      'Use right after a setup sentence to inject comedic payoff or prove a relatable universal feeling fast.',
    keywords: ['meme', 'movie clip', 'reaction', 'yarn.co', 'comedy', 'cutaway'],
    searchKeywords: 'cinema actor surprised reaction close up',
  },
  {
    id: 'kb-meme-expectation-vs-reality',
    name: 'Split-Screen Reality Check',
    aliases: ['expectation vs reality', 'pov contrast'],
    entryType: 'meme_template',
    category: 'Relatable POV Meme',
    sourceHandle: 'ProofCut Curated Pattern',
    sourcePostId: 'curated-meme-split',
    sourceLabel: 'Curated Studio Meme Pattern (Proven Reel Trope)',
    licence: 'Creative format pattern (pair with stock or original clips)',
    whereItComesFrom: 'Short-form creator community POV trope',
    whatItDoes:
      'Opens on the idealized 2-second promise ("How you think savings grow") and hard-cuts immediately to the messy real screen ("Your bank balance vs inflation").',
    whenToUseIt:
      'Use for quick 12–18s relatable hooks where the contrast immediately triggers DM sends ("this is literally us").',
    keywords: ['meme', 'pov', 'reality', 'contrast', 'dm send'],
    searchKeywords: 'phone bill wallet dark desk coffee',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. BGM TRACKS, MUSIC & SFX — With exact handles, reel IDs & licences
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'kb-bgm-constitucion',
    name: 'Constitución',
    aliases: ['constitucion', 'las eras constitucion'],
    entryType: 'bgm_music_sfx',
    category: 'Saved Reel BGM Track',
    artist: 'Las eras',
    ...BEND_TEXT_SRC,
    licence: 'licence unknown — Instagram saved audio reference (verify rights before commercial export)',
    whereItComesFrom: `Instagram audio on ${BEND_TEXT_SRC.sourceHandle} (reel ${BEND_TEXT_SRC.sourcePostId}) — artist: Las eras`,
    whatItDoes:
      'Rhythmic groove bed behind rapid typography showcases that keeps visual cuts feeling structured rather than frantic.',
    whenToUseIt:
      'Use as reference mood for typography-led explainers, kinetic motion showcases, and clean rhythm edits (pair with Openverse equivalent for auto-audio export).',
    keywords: ['music', 'bgm', 'las eras', 'constitucion', 'constitución', 'typography', 'rhythm'],
  },
  {
    id: 'kb-bgm-hypnotized-instrumental',
    name: 'Hypnotized (Instrumental)',
    aliases: ['hypnotized', 'company money hypnotized'],
    entryType: 'bgm_music_sfx',
    category: 'Saved Reel BGM Track',
    artist: 'Company Money',
    ...DENNIS_REPURPOSE_SRC,
    licence: 'licence unknown — Instagram saved audio reference (verify rights before commercial export)',
    whereItComesFrom: `Instagram audio on ${DENNIS_REPURPOSE_SRC.sourceHandle} (reel ${DENNIS_REPURPOSE_SRC.sourcePostId}) — artist: Company Money`,
    whatItDoes:
      'Steady vocal-free instrumental pulse designed to sit 20–26 dB underneath creator teaching and workflow breakdowns.',
    whenToUseIt:
      'Use as reference mood for educational systems, repurposing walkthroughs, and step-by-step talking reels.',
    keywords: ['music', 'bgm', 'instrumental', 'company money', 'hypnotized', 'workflow', 'educational'],
  },
  {
    id: 'kb-bgm-freaked-out',
    name: 'FREAKED OUT',
    aliases: ['freaked out', 'fat papi freaked out', 'prodshushy'],
    entryType: 'bgm_music_sfx',
    category: 'Saved Reel BGM Track',
    artist: 'Fat Papi, prodshushy',
    ...AANSH_SCRIPT_SRC,
    licence: 'licence unknown — Instagram saved audio reference (verify rights before commercial export)',
    whereItComesFrom: `Instagram audio on ${AANSH_SCRIPT_SRC.sourceHandle} (post ${AANSH_SCRIPT_SRC.sourcePostId}) — artist: Fat Papi, prodshushy`,
    whatItComesFromCatalog: undefined,
    whatItDoes:
      'High-energy punchy beat suited for bold fast-cut storytelling and 8–12s re-hook momentum.',
    whenToUseIt:
      'Use as reference energy for viral hook breakdowns, fast tech demos, and high-retention short scripts.',
    keywords: ['music', 'bgm', 'freaked out', 'fat papi', 'prodshushy', 'viral', 'upbeat', 'phonk'],
  } as KnowledgeBookEntry,
  {
    id: 'kb-sfx-whoosh-cut',
    name: 'Soft Air Whoosh Transition SFX',
    aliases: ['whoosh sfx', 'transition whoosh'],
    entryType: 'bgm_music_sfx',
    category: 'Sound Effect (Transition SFX)',
    sourceHandle: 'Openverse Audio Public Catalog',
    sourcePostId: 'openverse-sfx-whoosh',
    sourceLabel: 'Openverse Public Audio Catalog',
    sourceUrl: 'https://openverse.org/search/audio?q=whoosh',
    licence: 'CC0 1.0 / CC-BY (check exact Openverse track page on fetch)',
    whereItComesFrom: 'Openverse Audio API public catalog',
    whatItDoes: 'Soft breathy air sweep (0.3s) bridging slide/scene changes without harsh clipping.',
    whenToUseIt: 'Use underneath "mask rise", "marker highlight", or quick B-roll scene cuts.',
    keywords: ['sfx', 'whoosh', 'transition', 'sound effect', 'cut'],
  },
  {
    id: 'kb-sfx-typewriter-clicks',
    name: 'Keyboard & Typewriter Tap SFX',
    aliases: ['typewriter sfx', 'keyboard tap'],
    entryType: 'bgm_music_sfx',
    category: 'Sound Effect (Text Motion SFX)',
    sourceHandle: 'Openverse Audio Public Catalog',
    sourcePostId: 'openverse-sfx-keyboard',
    sourceLabel: 'Openverse Public Audio Catalog',
    sourceUrl: 'https://openverse.org/search/audio?q=typewriter',
    licence: 'CC0 1.0 / CC-BY (verify Openverse track page on fetch)',
    whereItComesFrom: 'Openverse Audio API public catalog',
    whatItDoes: 'Crisp tactile key clicks layered lightly at -18 dB underneath typing captions.',
    whenToUseIt: 'Pair with the "typewriter", "scramble decode", or "split flap" caption styles.',
    keywords: ['sfx', 'typewriter', 'keyboard', 'clicks', 'typing'],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. VIDEO-CLIP SOURCES & CLIP-FINDING SITES + OPEN-SOURCE CLIPPING STACK
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'kb-site-yarn-co',
    name: 'Yarn.co',
    aliases: ['yarn', 'getyarn', 'yarn.co'],
    entryType: 'video_clip_source',
    category: 'Clip-Finding Site (Top Choice)',
    ...CLIP_SITES_SRC,
    sourceUrl: 'https://getyarn.io/',
    licence: 'Third-party film/TV dialogue clips — record exact Yarn URL (licence unknown for commercial use unless cleared)',
    whereItComesFrom: `Yarn.co (getyarn.io) · saved in ${CLIP_SITES_SRC.sourceLabel}`,
    whatItDoes:
      'Top choice for searching exact movie, TV, and music-video clips by spoken dialogue phrase within seconds.',
    whenToUseIt:
      'Use first when a script needs an exact famous movie/TV reaction clip or spoken dialogue punchline.',
    keywords: ['clip finder', 'yarn.co', 'getyarn', 'movie clips', 'dialogue', 'memes', 'top choice'],
  },
  {
    id: 'kb-site-clipcafe',
    name: 'Clipcafe',
    aliases: ['clip.cafe', 'clipcafe'],
    entryType: 'video_clip_source',
    category: 'Clip-Finding Site',
    ...CLIP_SITES_SRC,
    sourceUrl: 'https://clip.cafe/',
    licence: 'Third-party movie dialogue clips — record exact Clipcafe URL (licence unknown unless cleared)',
    whereItComesFrom: `Clipcafe (clip.cafe) · saved in ${CLIP_SITES_SRC.sourceLabel}`,
    whatItDoes:
      'Searches thousands of movie scenes by quote, actor, or mood and surfaces direct preview snippets.',
    whenToUseIt:
      'Use as second clip-finding lookup by dialogue when Yarn.co misses a film scene or cleaner framing is needed.',
    keywords: ['clip finder', 'clipcafe', 'movie clips', 'dialogue', 'reaction'],
  },
  {
    id: 'kb-site-playphrase',
    name: 'Playphrase.me',
    aliases: ['playphrase', 'playphrase.me'],
    entryType: 'video_clip_source',
    category: 'Clip-Finding Site',
    ...CLIP_SITES_SRC,
    sourceUrl: 'https://www.playphrase.me/',
    licence: 'Third-party cinema dialogue search — record exact Playphrase URL (licence unknown)',
    whereItComesFrom: `Playphrase.me · saved in ${CLIP_SITES_SRC.sourceLabel}`,
    whatItDoes:
      'Chains multiple movies back-to-back where actors say the exact phrase you typed.',
    whenToUseIt:
      'Use for rapid-fire 3-clip montage openings where 3 characters repeat the exact hook phrase.',
    keywords: ['clip finder', 'playphrase', 'montage', 'movie quotes', 'dialogue'],
  },
  {
    id: 'kb-stack-yt-dlp',
    name: 'yt-dlp',
    aliases: ['ytdlp', 'yt_dlp'],
    entryType: 'video_clip_source',
    category: 'Open-Source Clipping Stack (#1 Fetch)',
    ...NICK_STACK_SRC,
    sourceUrl: 'https://github.com/yt-dlp/yt-dlp',
    licence: 'The Unlicense (tool) — record source URL & target media licence (or "licence unknown") per file',
    whereItComesFrom: `github.com/yt-dlp/yt-dlp · ${NICK_STACK_SRC.sourceLabel}`,
    whatItDoes:
      'Pulls video, audio, and metadata from public web URLs and livestreams into local workspace storage.',
    whenToUseIt:
      'Use whenever pulling reference footage, long-form podcasts, or web clips for clipping with source URL + licence logging.',
    keywords: ['yt-dlp', 'download', 'livestream', 'youtube', 'open source', 'clipping stack'],
  },
  {
    id: 'kb-stack-autoclip',
    name: 'AutoClip',
    aliases: ['auto-clip', 'autoclip'],
    entryType: 'video_clip_source',
    category: 'Open-Source Clipping Stack (#2 Crop & Cut)',
    ...NICK_STACK_SRC,
    sourceUrl: 'https://github.com/topics/autoclip',
    licence: 'Open-source tool — desktop/Python pipeline required',
    whereItComesFrom: `@nick_saraev clipping stack (reel ${NICK_STACK_SRC.sourcePostId})`,
    whatItDoes:
      'Finds high-energy viral moments inside long videos, tracks and follows the active speaker, crops to 9:16 vertical, and burns subtitles.',
    whenToUseIt:
      'Use on desktop workstations for long talking-head podcasts/streams before importing finished 9:16 clips into ProofCut.',
    keywords: ['autoclip', 'speaker tracking', 'crop vertical', 'subtitles', 'viral moments', 'clipping stack'],
  },
  {
    id: 'kb-stack-postiz',
    name: 'Postiz',
    aliases: ['postiz app', 'postiz scheduler'],
    entryType: 'video_clip_source',
    category: 'Open-Source Clipping Stack (#3 Multi-Platform Queue)',
    ...NICK_STACK_SRC,
    sourceUrl: 'https://github.com/gitroomhq/postiz-app',
    licence: 'Apache-2.0 open-source social scheduler (external server/Docker required)',
    whereItComesFrom: `github.com/gitroomhq/postiz-app · ${NICK_STACK_SRC.sourceLabel}`,
    whatItDoes:
      'Schedules and publishes approved reels/shorts across TikTok, YouTube Shorts, and Instagram Reels from a unified dashboard.',
    whenToUseIt:
      'Optional external Stage 2 scheduler once manual handover proof passes; auto-publish stays OFF inside ProofCut preview.',
    keywords: ['postiz', 'schedule', 'tiktok', 'shorts', 'reels', 'dashboard', 'clipping stack'],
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

export function lookupMemeTemplateByName(name: string): KnowledgeBookEntry | undefined {
  return lookupKnowledgeEntryByName(name, 'meme_template');
}

export function lookupMusicOrSfxByName(name: string): KnowledgeBookEntry | undefined {
  return lookupKnowledgeEntryByName(name, 'bgm_music_sfx');
}

export function lookupClipSourceByName(name: string): KnowledgeBookEntry | undefined {
  return lookupKnowledgeEntryByName(name, 'video_clip_source');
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
  matchedMeme?: KnowledgeBookEntry;
  matchedMusic?: KnowledgeBookEntry;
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

  const matchedMeme = matchedEntries.find((e) => e.entryType === 'meme_template');
  const matchedMusic = matchedEntries.find((e) => e.entryType === 'bgm_music_sfx');
  const matchedRepurpose = matchedEntries.find((e) => e.entryType === 'repurposing_prompt');

  // Lookup recommended caption animation by name based on style/prompt
  let defaultAnimName = 'mask rise';
  if (matchedMeme) defaultAnimName = 'word stagger';
  else if (params.karaokeStyle === 'bold_pop') defaultAnimName = 'word stagger';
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

  if (matchedMeme) {
    lines.push(
      `- Meme Voice Requested: "${matchedMeme.name}" (${matchedMeme.sourceHandle}, reel ${matchedMeme.sourcePostId}) — ${matchedMeme.whatItDoes}${
        matchedMeme.slangTerms?.length ? ` Slang cues: ${matchedMeme.slangTerms.join(', ')}.` : ''
      }`
    );
  }
  if (matchedMusic) {
    lines.push(
      `- Music Reference Requested: "${matchedMusic.name}"${matchedMusic.artist ? ` by ${matchedMusic.artist}` : ''} (${matchedMusic.sourceLabel} · Licence: ${matchedMusic.licence}).`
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
    matchedMeme,
    matchedMusic,
    matchedRepurpose,
    recommendedCaptionMotion,
    recommendedPacingRule,
    promptSummary: lines.join('\n'),
  };
}
