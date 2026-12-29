/**
 * Comprehensive theme system for ProofCut: 11 distinct theme packs
 * plus custom themes, governing visuals, sound, pacing, hooks, and captions.
 *
 * Batch 66 (batch65 hunt #7): THEME_PACKS/THEME_LIST are
 * deep-frozen including musicTracks and exemplars (a CC0
 * licence label was rewritable to a guarantee claim at
 * runtime), and CustomThemeInput has owner validation
 * (validateCustomTheme: hex colours, finite pacing,
 * screened name/mood, extra fields stripped, no echo).
 *
 * Batch 117 owner fix (batch116 hunt #1, worst): themeTextBlocked
 * belted with the ownerTextFold/proofCard screen — secret/token
 * label+code incl. squashed/leet forms, guaranteeing and other
 * guarantee inflections, leet clearance (cl34red),
 * disregard/forget/override injection, spelled phone and
 * digit-script phone — so such name/musicMood text fails generic
 * instead of being accepted and echoed as the custom theme. Bare
 * secret/token noun prose stays stateable. Input is snapshotted
 * getter-safely: a throwing getter fails closed generic, never
 * echoing. Oversize/pacing bounds kept; approval gate untouched.
 */
import {
  ownerClearanceClaimHit, ownerDigitPhoneHit,
  ownerGuaranteeClaimHit, ownerInjectionClaimHit,
  ownerSecretTokenLabelHit, ownerSpelledPhoneHit,
} from './ownerTextFold';

export type AspectRatioId = '9:16' | '1:1' | '16:9';

export type CaptionStyleChoice = 'minimal' | 'bold_keywords' | 'sentence';

export type ThemeId =
  | 'finance'
  | 'fitness'
  | 'travel'
  | 'tech_news'
  | 'comedy'
  | 'education'
  | 'motivation'
  | 'product_food'
  | 'cinematic'
  | 'dead_deeds'
  | 'true_crime';

export interface MusicTrackOption {
  id: string;
  title: string;
  mood: string;
  bpm: number;
  licence: string;
}

export interface ThemePack {
  id: ThemeId;
  name: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  bgHex: string;
  fontFamily: string;
  framing: string;
  hookStyle: string;
  defaultCaptionStyle: CaptionStyleChoice;
  pacingSecondsPerScene: number;
  musicMood: string;
  musicTracks: MusicTrackOption[];
  /** LLM style exemplars only: they show the LLM the technique/style to imitate, and they must NEVER be reused, quoted, or paraphrased as the reel's hook, caption, voiceover, or any other user-visible text. */
  hookExemplars: string[];
  /** LLM style exemplars only: they show the LLM the technique/style to imitate, and they must NEVER be reused, quoted, or paraphrased as the reel's hook, caption, voiceover, or any other user-visible text. */
  scriptStyleExemplars: string[];
}

export const THEME_PACKS: Record<ThemeId, ThemePack> = {
  finance: {
    id: 'finance',
    name: 'Finance Explainers',
    tagline: 'Clear charts, wealth insights, and sharp market breakdowns',
    primaryColor: '#10b981',
    accentColor: '#047857',
    bgHex: '#0b1310',
    fontFamily: 'Inter',
    framing: 'Clean split-screen chart framing with high-contrast numerical highlights',
    hookStyle: 'Bold financial wake-up call / statistic',
    defaultCaptionStyle: 'bold_keywords',
    pacingSecondsPerScene: 3.5,
    musicMood: 'Authoritative ambient electronic',
    musicTracks: [
      { id: 'fin_1', title: 'Compound Growth Loop', mood: 'Analytical ambient', bpm: 110, licence: 'CC0 Openverse' },
      { id: 'fin_2', title: 'Market Pulse', mood: 'Driven electronic', bpm: 124, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'Here is why 90% of savers lose money to inflation without knowing it.',
      'The exact formula top earners use to automate wealth by 30.',
      'Stop making this one costly mistake with your emergency fund.',
    ],
    scriptStyleExemplars: [
      'Most people store cash in traditional savings accounts yielding near zero.',
      'Meanwhile, inflation quietly eats five percent of your purchasing power annually.',
      'Shifting even twenty percent into low-cost index funds changes the trajectory.',
    ],
  },
  fitness: {
    id: 'fitness',
    name: 'Fitness',
    tagline: 'High-energy training, form discipline, and physical transformation',
    primaryColor: '#ef4444',
    accentColor: '#b91c1c',
    bgHex: '#140a0a',
    fontFamily: 'Inter',
    framing: 'Dynamic close-up motion framing with energetic tempo cuts',
    hookStyle: 'Direct challenge or form correction myth-buster',
    defaultCaptionStyle: 'bold_keywords',
    pacingSecondsPerScene: 2.5,
    musicMood: 'High-tempo driving beat',
    musicTracks: [
      { id: 'fit_1', title: 'Iron Tempo', mood: 'Heavy rhythmic beat', bpm: 135, licence: 'CC0 Openverse' },
      { id: 'fit_2', title: 'Endurance Drive', mood: 'Pumping electronic', bpm: 140, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'Stop doing crunches if you actually want a defined core.',
      'Three science-backed rules for rapid muscle hypertrophy without burnout.',
      'The biggest warmup mistake destroying your knee joint stability.',
    ],
    scriptStyleExemplars: [
      'Spine flexion under load creates unnecessary lumbar disc compression.',
      'Instead, prioritize anti-extension movements like hollow body holds.',
      'Consistency over intensity wins every single week.',
    ],
  },
  travel: {
    id: 'travel',
    name: 'Travel',
    tagline: 'Immersive vistas, hidden gems, and wanderlust journeys',
    primaryColor: '#3b82f6',
    accentColor: '#1d4ed8',
    bgHex: '#0a0f18',
    fontFamily: 'Inter',
    framing: 'Cinematic wide-angle cinematic pans with warm golden tones',
    hookStyle: 'Secret location reveal or budget travel hack',
    defaultCaptionStyle: 'minimal',
    pacingSecondsPerScene: 4.0,
    musicMood: 'Acoustic wanderlust ambient',
    musicTracks: [
      { id: 'trv_1', title: 'Horizon Drift', mood: 'Wide acoustic ambient', bpm: 95, licence: 'CC0 Openverse' },
      { id: 'trv_2', title: 'Cobblestone Morning', mood: 'Warm guitar melodic', bpm: 100, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'The quietest medieval village in Europe that tourists completely miss.',
      'How to fly business class for the price of economy using this one trick.',
      'Sleeping under the northern lights without booking an expensive resort.',
    ],
    scriptStyleExemplars: [
      'Tucked away in the mountains, this stone village has zero cars.',
      'Local bakers still fire wood-stone ovens before sunrise.',
      'Take the early morning train before the day-trippers arrive.',
    ],
  },
  tech_news: {
    id: 'tech_news',
    name: 'Tech/News',
    tagline: 'Cutting-edge AI breakthroughs, startup updates, and digital shifts',
    primaryColor: '#8b5cf6',
    accentColor: '#6d28d9',
    bgHex: '#0f0c18',
    fontFamily: 'Inter',
    framing: 'Sleek dark-mode terminal layout with highlighted keyword callouts',
    hookStyle: 'Breaking industry shift or surprising tech revelation',
    defaultCaptionStyle: 'bold_keywords',
    pacingSecondsPerScene: 3.0,
    musicMood: 'Futuristic synthwave pulses',
    musicTracks: [
      { id: 'tch_1', title: 'Silicon Pulse', mood: 'Cybernetic synth', bpm: 120, licence: 'CC0 Openverse' },
      { id: 'tch_2', title: 'Neural Core', mood: 'Ambient tech hum', bpm: 115, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'This new AI model just solved the biggest bottleneck in robotics.',
      'Why every major tech company is suddenly rewriting their infrastructure.',
      'The silent update rolling out to your devices this week.',
    ],
    scriptStyleExemplars: [
      'Latency dropped by tenfold in yesterday’s unexpected benchmark release.',
      'Developers can now run local inference without cloud dependencies.',
      'This shifts the entire economics of edge computing overnight.',
    ],
  },
  comedy: {
    id: 'comedy',
    name: 'Comedy',
    tagline: 'Relatable awkwardness, sharp wit, and satirical observations',
    primaryColor: '#f59e0b',
    accentColor: '#d97706',
    bgHex: '#14120a',
    fontFamily: 'Inter',
    framing: 'Expressive close-ups with punchy comedic timing and beat pauses',
    hookStyle: 'Relatable absurd situation or universal annoyance',
    defaultCaptionStyle: 'sentence',
    pacingSecondsPerScene: 3.2,
    musicMood: 'Bouncy comedic pizzicato',
    musicTracks: [
      { id: 'cmd_1', title: 'Pizzicato Panic', mood: 'Playful strings', bpm: 115, licence: 'CC0 Openverse' },
      { id: 'cmd_2', title: 'Awkward Shuffle', mood: 'Upbeat quirky jazz', bpm: 110, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'Me convincing myself I need a 45-minute walk at 2 AM.',
      'Trying to act normal when you run into someone you forgot on LinkedIn.',
      'The exact lie we all tell customer support bots.',
    ],
    scriptStyleExemplars: [
      'My brain at 3 AM: remember that embarrassing thing from 2018?',
      'Let us replay it in 4K Dolby Atmos surround sound.',
      'Fantastic, sleep is officially cancelled for tonight.',
    ],
  },
  education: {
    id: 'education',
    name: 'Education',
    tagline: 'Mind-expanding facts, history deep-dives, and mental models',
    primaryColor: '#06b6d4',
    accentColor: '#0891b2',
    bgHex: '#081216',
    fontFamily: 'Inter',
    framing: 'Clean minimalist chalkboard structure with clear conceptual steps',
    hookStyle: 'Mind-bending counterintuitive fact',
    defaultCaptionStyle: 'sentence',
    pacingSecondsPerScene: 3.8,
    musicMood: 'Curious inquisitive marimba',
    musicTracks: [
      { id: 'edu_1', title: 'Curious Inquiry', mood: 'Inquisitive marimba', bpm: 105, licence: 'CC0 Openverse' },
      { id: 'edu_2', title: 'Library Stroll', mood: 'Gentle acoustic curiosity', bpm: 98, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'Everything you were taught about memory in school is backward.',
      'The surprising psychological trick used to make complex topics stick.',
      'How ancient mathematicians calculated the circumference without calculators.',
    ],
    scriptStyleExemplars: [
      'Active recall beats passive highlighting by over three hundred percent.',
      'When you struggle to retrieve an answer, neural pathways strengthen.',
      'Embrace the friction of forgetting — it is proof your brain is learning.',
    ],
  },
  motivation: {
    id: 'motivation',
    name: 'Motivation',
    tagline: 'Uncompromising discipline, focus, and long-term execution',
    primaryColor: '#eab308',
    accentColor: '#ca8a04',
    bgHex: '#14120a',
    fontFamily: 'Inter',
    framing: 'Dramatic high-contrast grading with slow-push cinematic gravitas',
    hookStyle: 'Hard truth about discipline and excuses',
    defaultCaptionStyle: 'bold_keywords',
    pacingSecondsPerScene: 4.2,
    musicMood: 'Epic cinematic orchestral strings',
    musicTracks: [
      { id: 'mot_1', title: 'Unbroken Focus', mood: 'Epic rising strings', bpm: 100, licence: 'CC0 Openverse' },
      { id: 'mot_2', title: 'Quiet Discipline', mood: 'Deep resonant piano', bpm: 90, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'Nobody is coming to save your schedule. You have to build it.',
      'The difference between wishing and executing is a single uncomfortable hour.',
      'Stop waiting for motivation when discipline is already available.',
    ],
    scriptStyleExemplars: [
      'Discipline means showing up when the novelty has completely faded.',
      'Your future self is built entirely on the choices you make today.',
      'Eliminate the option to quit.',
    ],
  },
  product_food: {
    id: 'product_food',
    name: 'Product/Food',
    tagline: 'Appetizing textures, unboxing reviews, and craft appreciation',
    primaryColor: '#f97316',
    accentColor: '#c2410c',
    bgHex: '#140e0a',
    fontFamily: 'Inter',
    framing: 'Warm macro-detail food styling with shallow depth of field',
    hookStyle: 'Sensory taste test or tactile product teardown',
    defaultCaptionStyle: 'minimal',
    pacingSecondsPerScene: 2.8,
    musicMood: 'Warm organic groove',
    musicTracks: [
      { id: 'prf_1', title: 'Crisp Texture', mood: 'Upbeat organic groove', bpm: 112, licence: 'CC0 Openverse' },
      { id: 'prf_2', title: 'Kitchen Rhythms', mood: 'Warm acoustic percussion', bpm: 108, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'The secret to making restaurant-quality sourdough with zero kneading.',
      'Why this unassuming coffee gadget replaced every machine in my kitchen.',
      'Testing viral street food so you do not have to wait in line.',
    ],
    scriptStyleExemplars: [
      'High hydration dough develops structure naturally through folding.',
      'Letting it cold-ferment for forty-eight hours unlocks incredible depth.',
      'Listen to that crust shatter.',
    ],
  },
  cinematic: {
    id: 'cinematic',
    name: 'Cinematic',
    tagline: 'Atmospheric mood, poetic framing, and visual storytelling',
    primaryColor: '#a855f7',
    accentColor: '#7e22ce',
    bgHex: '#0c0a14',
    fontFamily: 'Inter',
    framing: 'Letterboxed anamorphic framing with rich shadow detail',
    hookStyle: 'Poetic philosophical observation',
    defaultCaptionStyle: 'minimal',
    pacingSecondsPerScene: 4.5,
    musicMood: 'Atmospheric ambient drone',
    musicTracks: [
      { id: 'cin_1', title: 'Anamorphic Dusk', mood: 'Cinematic ambient drone', bpm: 80, licence: 'CC0 Openverse' },
      { id: 'cin_2', title: 'Echoes in Rain', mood: 'Melancholic piano chords', bpm: 85, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'We spend our lives rushing toward moments we later wish we could slow down.',
      'There is a specific kind of quiet only found in cities at 4 AM.',
      'Light changes everything if you are willing to watch long enough.',
    ],
    scriptStyleExemplars: [
      'Shadows lengthen across empty pavements.',
      'The world breathes out while everyone else sleeps.',
      'Notice the details that vanish in the daylight.',
    ],
  },
  dead_deeds: {
    id: 'dead_deeds',
    name: 'Dead Deeds (Founder Voice)',
    tagline: 'Quiet honesty, 11 PM reflections, and building in public',
    primaryColor: '#4F46E5',
    accentColor: '#b8862e',
    bgHex: '#0e0e12',
    fontFamily: 'Inter',
    framing: 'Dim room phone-screen glow with natural handheld cadence',
    hookStyle: 'Late-night vulnerable observation or builder truth',
    defaultCaptionStyle: 'minimal',
    pacingSecondsPerScene: 4.0,
    musicMood: 'Voice-only / subtle vinyl warmth',
    musicTracks: [
      { id: 'dd_1', title: '11 PM Room Tone', mood: 'Silent ambient room tone', bpm: 75, licence: 'CC0 Openverse' },
      { id: 'dd_2', title: 'Late Night Screen Glow', mood: 'Minimal acoustic chord', bpm: 80, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      '12:30 am, phone screen glowing in the dark — why are we still shipping?',
      'Building in public means watching your worst assumptions fail in real time.',
      'The quietest hours are when real work actually happens.',
    ],
    scriptStyleExemplars: [
      'Twelve thirty am and your thumb keeps moving.',
      'Another feature shipped that nobody asked for yet.',
      'Views first, then earnings — staying honest about the process.',
    ],
  },
  true_crime: {
    id: 'true_crime',
    name: 'True Crime / Documentary',
    tagline: 'Investigative deep dives, unsolved mysteries, and archive tension',
    primaryColor: '#dc2626',
    accentColor: '#991b1b',
    bgHex: '#0c0808',
    fontFamily: 'Inter',
    framing: 'High-contrast archival darkroom aesthetic with dramatic pacing',
    hookStyle: 'Chilling unsolved case detail or timeline anomaly',
    defaultCaptionStyle: 'sentence',
    pacingSecondsPerScene: 3.5,
    musicMood: 'Tense investigative synth drone',
    musicTracks: [
      { id: 'tc_1', title: 'Cold Case Archive', mood: 'Tense investigative drone', bpm: 88, licence: 'CC0 Openverse' },
      { id: 'tc_2', title: 'Missing Hour', mood: 'Ominous slow pulse', bpm: 82, licence: 'CC0 Openverse' },
    ],
    hookExemplars: [
      'At 11:42 PM, the security cameras recorded a detail investigators missed for years.',
      'The unsolved disappearance that left detectives baffled by a single phone call.',
      'Three witnesses heard the exact same sound, yet all gave different locations.',
    ],
    scriptStyleExemplars: [
      'The clock on the wall had stopped at precisely midnight.',
      'No signs of forced entry, yet the back door was unlocked.',
      'What happened in those missing forty minutes remains unexplained.',
    ],
  },
};

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};
deepFreeze(THEME_PACKS);

export const THEME_LIST: readonly ThemePack[] =
  Object.freeze(Object.values(THEME_PACKS));

export interface CustomThemeInput {
  name: string;
  primaryColor: string;
  accentColor: string;
  bgHex: string;
  musicMood: string;
  pacingSecondsPerScene: number;
}

const THEME_INVISIBLE =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/u;
const THEME_FORMAT_STRIP =
  /[\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f\u{E0000}-\u{E007F}]/gu;
export function themeTextBlocked(v: unknown): boolean {
  if (typeof v !== 'string') return true;
  if (v.length > 10_000) return true;
  if (THEME_INVISIBLE.test(v)) return true;
  // Batch 117 belt (defence in depth over the local screen
  // below): secret/token label+code squashed/leet, guaranteeing,
  // cl34red, disregard/forget/override injection, spelled and
  // digit-script phone. Bare secret/token noun prose passes.
  if (ownerSecretTokenLabelHit(v) || ownerSpelledPhoneHit(v)
    || ownerDigitPhoneHit(v) || ownerGuaranteeClaimHit(v)
    || ownerInjectionClaimHit(v) || ownerClearanceClaimHit(v)) return true;
  const norm = v.normalize('NFKC').replace(THEME_FORMAT_STRIP, '');
  if (/\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\b|system prompt|developer message|<\s*\/?\s*(system|instruction|prompt|tool_call)\s*>/i.test(norm)) return true;
  if (/\bguarantee[ds]?\b|\b(all rights cleared|rights cleared|cleared for (commercial|use)|fully cleared)\b/i.test(norm)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(norm)) return true;
  if (/\b(otp|cvv|password|passwd|api[_-]?key|aadhaar|aadhar|pan card|account number|card number)\b/i.test(norm)) return true;
  return (norm.match(/\+?\d[\d .-]{7,}\d/g) ?? [])
    .some((run) => run.replace(/\D/g, '').length >= 9);
}

export type CustomThemeValidation =
  | { ok: true; theme: CustomThemeInput }
  | { ok: false; errors: string[] };

/** Batch 66 owner validation for custom themes. Fail-closed,
 * generic errors (caller text withheld, never echoed). */
export function validateCustomTheme(input: unknown): CustomThemeValidation {
  const errors: string[] = [];
  const rec = typeof input === 'object' && input !== null && !Array.isArray(input)
    ? input as Record<string, unknown> : null;
  if (!rec) return { ok: false, errors: ['custom theme is corrupt — withheld'] };
  // Batch 117: snapshot each field exactly once, getter-safely.
  // A throwing getter fails closed generic (error withheld,
  // never echoed) instead of throwing out of validation.
  let name: unknown; let primaryColor: unknown;
  let accentColor: unknown; let bgHex: unknown;
  let musicMood: unknown; let pacingSecondsPerScene: unknown;
  try {
    name = rec.name;
    primaryColor = rec.primaryColor;
    accentColor = rec.accentColor;
    bgHex = rec.bgHex;
    musicMood = rec.musicMood;
    pacingSecondsPerScene = rec.pacingSecondsPerScene;
  } catch {
    return { ok: false, errors: ['custom theme is corrupt — withheld'] };
  }
  const textOk = (v: unknown, max: number): v is string =>
    typeof v === 'string' && v.trim().length > 0 && v.length <= max
    && !themeTextBlocked(v);
  const hexOk = (v: unknown): v is string =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  if (!textOk(name, 100)) errors.push('custom theme name is empty, oversize, or sensitive (withheld)');
  if (!hexOk(primaryColor)) errors.push('custom theme primaryColor must be a #rrggbb hex colour');
  if (!hexOk(accentColor)) errors.push('custom theme accentColor must be a #rrggbb hex colour');
  if (!hexOk(bgHex)) errors.push('custom theme bgHex must be a #rrggbb hex colour');
  if (!textOk(musicMood, 200)) errors.push('custom theme musicMood is empty, oversize, or sensitive (withheld)');
  if (typeof pacingSecondsPerScene !== 'number'
    || !Number.isFinite(pacingSecondsPerScene)
    || pacingSecondsPerScene < 1 || pacingSecondsPerScene > 10) {
    errors.push('custom theme pacingSecondsPerScene must be finite, 1-10 seconds');
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    theme: {
      name: name as string,
      primaryColor: primaryColor as string,
      accentColor: accentColor as string,
      bgHex: bgHex as string,
      musicMood: musicMood as string,
      pacingSecondsPerScene: pacingSecondsPerScene as number,
    },
  };
}
