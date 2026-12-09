/**
 * Editing taxonomy — evidence-based knowledge layer (9 Dec 2026).
 *
 * Covers long-form and short-form formats and the technique domains an
 * editor actually combines: cuts, transitions, pacing, framing,
 * captions/typography, motion graphics, effects/animation, colour,
 * audio/music/SFX, overlays/B-roll, safe zones, export.
 *
 * Evidence honesty rules (same as the Knowledge Book):
 * - `distilled47`: counted from the 47 Gemini-measured profiles in
 *   src/data/distilledProfiles.ts (8 Dec 2026). Sample size stated.
 * - `ave-shot`: AVE/SHOT annotation aggregates, licence unknown,
 *   movie-derived / general short-form — never niche rules.
 * - `general`: established editing practice, labelled as general
 *   knowledge. NO metric is claimed for these.
 * Licence is per-technique: a technique itself is craft knowledge; any
 * asset it needs (music, footage, fonts) carries its own licence status.
 *
 * Execution status maps to existing ProofCut infra only — `implemented`
 * means code in this repo does it today, `partial` means a constrained
 * version exists, `missing` means no execution path yet. The edit-plan
 * DSL (src/lib/editPlan.ts) compiles against this table and never
 * silently drops a `missing` technique.
 */

export type FormatFamily = 'long-form' | 'short-form';

export interface EditingFormat {
  id: string;
  name: string;
  family: FormatFamily;
  /** Typical grammar in one line; general knowledge unless noted. */
  grammar: string;
  /** Distilled-profile niche slugs that evidence this format, if any. */
  evidencedByNiches: string[];
}

export const EDITING_FORMATS: EditingFormat[] = [
  // Long-form
  { id: 'documentary', name: 'Documentary', family: 'long-form', grammar: 'Scene-led structure, observational long takes, archive/B-roll under narration, sparse music.', evidencedByNiches: ['history-documentary'] },
  { id: 'vlog', name: 'Vlog', family: 'long-form', grammar: 'Talking-head spine with jump cuts, B-roll inserts, chapter-like segments.', evidencedByNiches: ['career-corporate-life', 'parenting-mom-life'] },
  { id: 'tutorial', name: 'Tutorial / explainer', family: 'long-form', grammar: 'Step structure, screen capture or demonstration, callouts, recap.', evidencedByNiches: ['education-learning', 'technology-ai-tools', 'home-interior-diy'] },
  { id: 'podcast-interview', name: 'Podcast / interview', family: 'long-form', grammar: 'Multi-cam or split-screen conversation, reaction cutaways, minimal transitions.', evidencedByNiches: ['business-entrepreneurship', 'dating-relationships'] },
  { id: 'cinematic', name: 'Cinematic / narrative', family: 'long-form', grammar: 'Shot-scale variety, motivated camera movement, colour grade as storytelling.', evidencedByNiches: ['art-design'] },
  { id: 'sports-long', name: 'Sports (long)', family: 'long-form', grammar: 'Multi-angle replay, slow-motion analysis, score/stat overlays.', evidencedByNiches: ['sports-athletics'] },
  { id: 'music-video', name: 'Music video', family: 'long-form', grammar: 'Beat-locked cutting, performance + narrative intercut, effects on musical accents.', evidencedByNiches: ['music-musicians'] },
  { id: 'ads-long', name: 'Ads (long / brand film)', family: 'long-form', grammar: 'Hook in first seconds, product hero shots, end-card CTA, tight legal/safe-zone discipline.', evidencedByNiches: ['luxury-wealth-display', 'cars-automotive'] },
  // Short-form
  { id: 'reels-shorts', name: 'Reels / Shorts (general)', family: 'short-form', grammar: '9:16, hook first frame, captions for muted viewing, one idea per video.', evidencedByNiches: ['comedy-sketch', 'pets-animals', 'travel-destinations'] },
  { id: 'meme', name: 'Meme / reaction', family: 'short-form', grammar: 'Setup-punchline timing, static text banner, reaction long-take contrast.', evidencedByNiches: ['comedy-sketch'] },
  { id: 'captions-led', name: 'Captions-led', family: 'short-form', grammar: 'Word-by-word kinetic captions carry the message; visuals support text.', evidencedByNiches: ['personal-finance-investing', 'dating-relationships'] },
  { id: 'hook-led', name: 'Hook-led', family: 'short-form', grammar: 'Bold claim/question in first 1-2s, open loop, payoff at end.', evidencedByNiches: ['self-improvement-motivation', 'psychology-human-behaviour'] },
  { id: 'loop', name: 'Seamless loop', family: 'short-form', grammar: 'Last frame matches first; structure designed for rewatch.', evidencedByNiches: [] },
  { id: 'montage', name: 'Montage', family: 'short-form', grammar: 'Rhythmic sequence of short shots, music-synced, minimal dialogue.', evidencedByNiches: ['travel-destinations', 'fitness-gym', 'food-quick-recipes'] },
  { id: 'talking-head', name: 'Talking head', family: 'short-form', grammar: 'Direct address, punch-ins for emphasis, captions lower-third.', evidencedByNiches: ['dating-relationships', 'education-learning'] },
  { id: 'product', name: 'Product / showcase', family: 'short-form', grammar: 'Macro detail, before/after, price/feature callouts, CTA end-card.', evidencedByNiches: ['beauty-skincare', 'home-interior-diy', 'real-estate'] },
  { id: 'travel', name: 'Travel', family: 'short-form', grammar: 'POV movement, match cuts between locations, golden-hour colour.', evidencedByNiches: ['travel-destinations'] },
  { id: 'fitness', name: 'Fitness', family: 'short-form', grammar: 'Form demonstration angles, rep counters, speed-ramped sets.', evidencedByNiches: ['fitness-gym'] },
  { id: 'finance', name: 'Finance / education short', family: 'short-form', grammar: 'Number-led hook, chart/graphic overlays, caption-dense explanation.', evidencedByNiches: ['personal-finance-investing'] },
  { id: 'comedy-short', name: 'Comedy short', family: 'short-form', grammar: 'Visual juxtaposition, deadpan long take, hard cut to punchline.', evidencedByNiches: ['comedy-sketch'] },
];

export type TechniqueDomain =
  | 'cuts' | 'transitions' | 'pacing' | 'framing' | 'captions-typography'
  | 'motion-graphics' | 'effects-animation' | 'colour' | 'audio-music-sfx'
  | 'overlays-broll' | 'safe-zones' | 'export';

export type EvidenceKind = 'distilled47' | 'ave-shot' | 'general';
export type ExecutionStatus = 'implemented' | 'partial' | 'missing';

export interface TechniqueParam {
  name: string;
  type: 'number' | 'enum' | 'boolean';
  unit?: string;
  min?: number;
  max?: number;
  options?: string[];
  default: number | string | boolean;
  /** Manual-control widget this maps to (manual<->code parity). */
  control: 'slider' | 'select' | 'toggle';
}

export interface EditingTechnique {
  id: string;
  name: string;
  domain: TechniqueDomain;
  formatIds: string[];
  what: string;
  whenProsUseIt: string;
  evidence: { kind: EvidenceKind; detail: string; sampleSize?: number };
  licence: string;
  execution: { status: ExecutionStatus; via: string };
  params: TechniqueParam[];
}

const D47 = (detail: string, sampleSize = 47) =>
  ({ kind: 'distilled47' as const, detail, sampleSize });
const AVE = (detail: string, sampleSize: number) =>
  ({ kind: 'ave-shot' as const, detail, sampleSize });
const GEN = (detail: string) => ({ kind: 'general' as const, detail });
const CRAFT = 'Craft technique; no asset licence needed';
const ALL_SHORT = ['reels-shorts', 'meme', 'captions-led', 'hook-led', 'loop', 'montage', 'talking-head', 'product', 'travel', 'fitness', 'finance', 'comedy-short'];
const ALL_LONG = ['documentary', 'vlog', 'tutorial', 'podcast-interview', 'cinematic', 'sports-long', 'music-video', 'ads-long'];

export const EDITING_TECHNIQUES: EditingTechnique[] = [
  // ── Cuts ──────────────────────────────────────────────────────────────
  { id: 'hard-cut', name: 'Hard cut', domain: 'cuts', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Instant shot change, no transition frames.', whenProsUseIt: 'Default cut everywhere; energy comes from timing, not the transition.', evidence: D47('Measured in 46/47 distilled profiles; SHOT boundaries are 1-frame in 83.61% of 7,875 pairs (general short-form, licence unknown).'), licence: CRAFT, execution: { status: 'implemented', via: 'FFmpeg concat/xfade-free join in serverRender; shot detection in videoReframe' }, params: [] },
  { id: 'jump-cut', name: 'Jump cut', domain: 'cuts', formatIds: ['vlog', 'talking-head', 'tutorial', 'reels-shorts'], what: 'Cut within same setup removing dead time; subject appears to jump.', whenProsUseIt: 'Talking-head/vlog pacing; removing pauses without B-roll.', evidence: GEN('Established vlog/talking-head practice; not separately counted in the 47 profiles.'), licence: CRAFT, execution: { status: 'partial', via: 'Silence detection exists (videoReframe); automatic jump-cut assembly not wired' }, params: [{ name: 'minSilenceSec', type: 'number', unit: 's', min: 0.1, max: 2, default: 0.4, control: 'slider' }] },
  { id: 'match-cut', name: 'Match cut', domain: 'cuts', formatIds: ['cinematic', 'travel', 'montage', 'music-video', 'ads-long'], what: 'Cut between shots matched on shape, motion or composition.', whenProsUseIt: 'Location/time transitions that feel continuous (travel follow-me sequences).', evidence: D47('Measured in travel profile lwReWlXl2Eo (n=1 of 47); general craft otherwise.'), licence: CRAFT, execution: { status: 'missing', via: 'Needs shot-similarity analysis; no vision matching in repo' }, params: [] },
  { id: 'j-l-cut', name: 'J-cut / L-cut', domain: 'cuts', formatIds: [...ALL_LONG, 'talking-head', 'documentary'], what: 'Audio leads (J) or trails (L) the picture cut.', whenProsUseIt: 'Dialogue scenes, documentary narration over B-roll, smoothing transitions.', evidence: GEN('Standard dialogue-editing practice; audio offset not measured in profiles.'), licence: CRAFT, execution: { status: 'missing', via: 'FFmpeg adelay/atrim could do it; not exposed in render pipeline' }, params: [{ name: 'audioOffsetSec', type: 'number', unit: 's', min: -2, max: 2, default: 0.3, control: 'slider' }] },
  { id: 'cutaway-reaction', name: 'Cutaway / reaction cut', domain: 'cuts', formatIds: ['podcast-interview', 'comedy-short', 'meme', 'documentary'], what: 'Cut to listener/reaction or detail while audio continues.', whenProsUseIt: 'Podcast emphasis, comedy punchline timing, hiding edits.', evidence: D47('Reaction structure measured in comedy profiles (n=3, one creator); split-screen in 4/47 profiles.'), licence: CRAFT, execution: { status: 'partial', via: 'Scene assembly exists; reaction selection is manual/provider-driven' }, params: [] },
  // ── Transitions ───────────────────────────────────────────────────────
  { id: 'crossfade', name: 'Crossfade / dissolve', domain: 'transitions', formatIds: [...ALL_LONG, 'travel', 'product'], what: 'Shots blend over a short duration.', whenProsUseIt: 'Time passage, soft mood shifts, before/after reveals.', evidence: D47('Measured in 5/47 profiles.'), licence: CRAFT, execution: { status: 'implemented', via: 'FFmpeg xfade=fade in serverRender (SceneTransitionType crossfade)' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 0.1, max: 1.5, default: 0.4, control: 'slider' }] },
  { id: 'whip-pan', name: 'Whip pan', domain: 'transitions', formatIds: ['travel', 'montage', 'music-video', 'reels-shorts'], what: 'Fast pan blur bridges two shots.', whenProsUseIt: 'High-energy location changes, montage rhythm.', evidence: D47('Measured in 2/47 profiles.'), licence: CRAFT, execution: { status: 'partial', via: 'xfade slideleft/smoothleft approximation (whip_pan); no true motion blur' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 0.1, max: 0.8, default: 0.3, control: 'slider' }] },
  { id: 'zoom-transition', name: 'Zoom cut / punch transition', domain: 'transitions', formatIds: [...ALL_SHORT, 'music-video'], what: 'Scale punch bridges shots or emphasises a beat.', whenProsUseIt: 'Beat accents, talking-head emphasis, hook energy.', evidence: D47('Zoom cut in 6/47 profiles; zoom punch-in effect in 25/47 (20 + 5 plural-labelled).'), licence: CRAFT, execution: { status: 'implemented', via: 'zoompan/crop expressions in serverRender; zoom_cut transition type' }, params: [{ name: 'scaleTo', type: 'number', unit: 'x', min: 1, max: 2, default: 1.25, control: 'slider' }, { name: 'durationSec', type: 'number', unit: 's', min: 0.1, max: 1, default: 0.3, control: 'slider' }] },
  { id: 'fade-to-black', name: 'Fade to/from black', domain: 'transitions', formatIds: [...ALL_LONG, 'cinematic'], what: 'Picture fades through black.', whenProsUseIt: 'Chapter breaks, endings, dramatic pauses.', evidence: D47('Measured in 2/47 profiles.'), licence: CRAFT, execution: { status: 'partial', via: 'xfade=fadeblack available in FFmpeg; not in SceneTransitionType yet' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 0.2, max: 2, default: 0.6, control: 'slider' }] },
  // ── Pacing ────────────────────────────────────────────────────────────
  { id: 'pacing-band', name: 'Pacing band (shot-length target)', domain: 'pacing', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Target median shot length + range for a format/niche, scenes allocated to fit.', whenProsUseIt: 'Planning scene count/durations before generation; checking a cut against a learned style.', evidence: D47('Cross-niche bands from 29 profiles (fast n=4 median 1.45s; medium n=9 median 2.6s; slow-medium n=9 median 4.7s; slow-sparse n=5 median 8.1s); per-niche n=3 entries for 5 niches, one creator each. Long-form sources labelled in Knowledge Book.'), licence: 'Licence unknown (measured patterns)', execution: { status: 'implemented', via: 'Knowledge Book entries + pacing plan in generation; optimiser prototype in editGrammarOptimiser' }, params: [{ name: 'targetShotSec', type: 'number', unit: 's', min: 0.5, max: 15, default: 2.6, control: 'slider' }] },
  { id: 'beat-snapped-cuts', name: 'Beat-snapped cuts', domain: 'pacing', formatIds: ['montage', 'music-video', 'travel', 'fitness', 'reels-shorts'], what: 'Cut points aligned to musical beats.', whenProsUseIt: 'Montage/music-led edits where rhythm is the hook.', evidence: D47('musicSync on-beat in 21/47 profiles, off-beat 26/47 — common but not universal.'), licence: 'Music asset needs its own licence', execution: { status: 'partial', via: 'Beat tolerance constant in reelRecipe (0.15s); no audio beat detection yet' }, params: [{ name: 'toleranceSec', type: 'number', unit: 's', min: 0, max: 0.5, default: 0.15, control: 'slider' }] },
  { id: 'hook-first-frame', name: 'Hook in first frame / 2 seconds', domain: 'pacing', formatIds: ALL_SHORT, what: 'Bold claim, visual spectacle or question immediately; no intro build-up.', whenProsUseIt: 'Short-form retention; ads where skip is one tap away.', evidence: D47('Hook styles measured per profile (47); no retention outcome data — structure only, not proven effect.'), licence: CRAFT, execution: { status: 'implemented', via: 'hookGuard/hookScore lint in generation pipeline' }, params: [{ name: 'hookMaxSec', type: 'number', unit: 's', min: 0.5, max: 5, default: 2, control: 'slider' }] },
  { id: 'long-take-punchline', name: 'Long-take contrast / punchline hold', domain: 'pacing', formatIds: ['comedy-short', 'meme', 'cinematic', 'documentary'], what: 'Deliberately long static shot after fast setup; timing is the joke/drama.', whenProsUseIt: 'Comedy reaction, deadpan, emotional payoff.', evidence: D47('Comedy n=3 (one creator): shots 3.5s/4.5s/29.0s; pets single-take 15s at 0 cuts/min.'), licence: CRAFT, execution: { status: 'implemented', via: 'Scene duration control in recipe/render' }, params: [{ name: 'holdSec', type: 'number', unit: 's', min: 1, max: 30, default: 4, control: 'slider' }] },
  // ── Framing ───────────────────────────────────────────────────────────
  { id: 'shot-scale-variety', name: 'Shot-scale variety', domain: 'framing', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Mix wide/medium/close-up across a scene instead of one scale.', whenProsUseIt: 'Establish then tighten; avoid visual monotony.', evidence: AVE('AVE: medium 74.71% of shots (n=196,176, multi-label); scenes median 3 distinct sizes (n=5,591). Movie-derived, licence unknown.', 196176), licence: 'Licence unknown (dataset)', execution: { status: 'partial', via: 'Crop/scale reframing exists; scale planning is prompt-level only' }, params: [] },
  { id: 'subject-centre-reframe', name: 'Subject-centre reframe (9:16)', domain: 'framing', formatIds: ALL_SHORT, what: 'Crop landscape/long footage to vertical keeping subject centred.', whenProsUseIt: 'Repurposing long-form/podcast into reels.', evidence: GEN('Standard repurposing practice; ProofCut heuristic measured on synthetic clips (PR #14), not face tracking.'), licence: CRAFT, execution: { status: 'implemented', via: 'videoReframe focal heuristic + manual override; 1080x1920 export' }, params: [{ name: 'focalX', type: 'number', unit: '0-1', min: 0, max: 1, default: 0.5, control: 'slider' }, { name: 'focalY', type: 'number', unit: '0-1', min: 0, max: 1, default: 0.5, control: 'slider' }] },
  { id: 'split-screen', name: 'Split-screen', domain: 'framing', formatIds: ['podcast-interview', 'talking-head', 'product', 'fitness'], what: 'Two+ panels shown simultaneously (speaker/listener, before/after).', whenProsUseIt: 'Conversation clips, comparisons, reaction formats.', evidence: D47('Split-screen effects in 4/47 profiles (incl. grid-labelled).'), licence: CRAFT, execution: { status: 'missing', via: 'FFmpeg hstack/vstack possible; not in render pipeline' }, params: [{ name: 'layout', type: 'enum', options: ['vertical-2', 'horizontal-2', 'grid-4'], default: 'vertical-2', control: 'select' }] },
  { id: 'picture-in-picture', name: 'Picture-in-picture', domain: 'framing', formatIds: ['tutorial', 'talking-head', 'finance', 'product'], what: 'Presenter inset over screen capture/B-roll.', whenProsUseIt: 'Tutorials and explainers keeping a human connection.', evidence: D47('Measured in education profile (n=1 of 47); general tutorial practice.'), licence: CRAFT, execution: { status: 'partial', via: 'buildKeyframedOverlay in ffmpegFilters (safe-zone clamped); compiler emits it, render wiring pending' }, params: [{ name: 'corner', type: 'enum', options: ['bottom-right', 'bottom-left', 'top-right', 'top-left'], default: 'bottom-right', control: 'select' }, { name: 'sizePct', type: 'number', unit: '%', min: 10, max: 50, default: 28, control: 'slider' }] },
  // ── Captions / typography ─────────────────────────────────────────────
  { id: 'kinetic-captions', name: 'Kinetic word-by-word captions', domain: 'captions-typography', formatIds: ['captions-led', 'talking-head', 'finance', 'hook-led', 'reels-shorts'], what: 'Words appear/pop in sync with speech, emphasised keywords.', whenProsUseIt: 'Muted viewing, retention, finance/education density.', evidence: D47('Caption styles measured in 33/47 profiles (14 caption-less); animations vary per creator.'), licence: 'Font licence must be checked per font', execution: { status: 'implemented', via: 'assBuilder ASS subtitles + canvas caption renderer; 18 caption animation styles' }, params: [{ name: 'style', type: 'enum', options: ['word_stagger', 'typewriter', 'mask_rise', 'marker_highlight', 'split_flap', 'karaoke_word', 'line_by_line', 'static'], default: 'word_stagger', control: 'select' }, { name: 'wordsPerLine', type: 'number', unit: 'words', min: 1, max: 12, default: 4, control: 'slider' }, { name: 'position', type: 'enum', options: ['bottom_safe', 'centre'], default: 'bottom_safe', control: 'select' }, { name: 'highlightColour', type: 'enum', options: ['indigo', 'white'], default: 'indigo', control: 'select' }] },
  { id: 'static-banner-text', name: 'Static banner / title card text', domain: 'captions-typography', formatIds: ['meme', 'comedy-short', 'ads-long', 'product'], what: 'Fixed headline banner, often first frame, no animation.', whenProsUseIt: 'Meme setup, product name/price, chapter titles.', evidence: D47('Comedy original profile: bold banner, animation none (n=1); caption animation empty in 14/47.'), licence: 'Font licence must be checked per font', execution: { status: 'implemented', via: 'ASS/canvas text rendering; credit line burn-in' }, params: [{ name: 'position', type: 'enum', options: ['top', 'centre', 'bottom'], default: 'top', control: 'select' }] },
  { id: 'caption-safe-placement', name: 'Caption placement vs platform UI', domain: 'captions-typography', formatIds: ALL_SHORT, what: 'Captions kept clear of platform buttons/description zones.', whenProsUseIt: 'Every short-form export; avoids unreadable text.', evidence: GEN('Platform UI layout practice; no measured outcome data.'), licence: CRAFT, execution: { status: 'partial', via: 'Safe-zone constants in studioUx; not enforced as export lint everywhere' }, params: [] },
  // ── Motion graphics ───────────────────────────────────────────────────
  { id: 'lower-third', name: 'Lower-third name/title', domain: 'motion-graphics', formatIds: ['podcast-interview', 'documentary', 'tutorial', 'ads-long'], what: 'Animated name/role strap in lower third.', whenProsUseIt: 'Introducing speakers, locations, products.', evidence: GEN('Broadcast/YouTube standard practice.'), licence: 'Font/template licence per asset', execution: { status: 'partial', via: 'Canvas text animation exists; no dedicated lower-third component' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 1, max: 8, default: 3.5, control: 'slider' }] },
  { id: 'callout-labels', name: 'Callout labels / leader lines', domain: 'motion-graphics', formatIds: ['product', 'tutorial', 'finance', 'fitness'], what: 'Labels pointing at features, prices, form cues.', whenProsUseIt: 'Product/training detail without voiceover clutter.', evidence: D47('Callout-style caption/overlay text measured in cars profile (n=1 of 47).'), licence: CRAFT, execution: { status: 'missing', via: 'Canvas could draw; no tracked-anchor callouts' }, params: [] },
  { id: 'animated-chart', name: 'Animated chart / number count-up', domain: 'motion-graphics', formatIds: ['finance', 'tutorial', 'ads-long'], what: 'Numbers/bars animate to a value as narration lands it.', whenProsUseIt: 'Finance stats, results, comparisons.', evidence: GEN('Explainer practice; number_count_up caption style exists in app.'), licence: CRAFT, execution: { status: 'partial', via: 'number_count_up text animation; no chart renderer' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 0.5, max: 5, default: 1.5, control: 'slider' }] },
  { id: 'progress-bar', name: 'Progress bar / chapter markers', domain: 'motion-graphics', formatIds: ['tutorial', 'reels-shorts', 'finance'], what: 'Thin bar showing progress or list position.', whenProsUseIt: 'Listicles, tutorials, retention signalling.', evidence: D47('Progress-bar icons in food profile caption style (n=1 of 47).'), licence: CRAFT, execution: { status: 'missing', via: 'Canvas/ASS could render; not implemented' }, params: [] },
  // ── Effects / animation ───────────────────────────────────────────────
  { id: 'ken-burns', name: 'Ken Burns pan/zoom on stills', domain: 'effects-animation', formatIds: [...ALL_LONG, 'product', 'travel', 'documentary'], what: 'Slow scale/position keyframe move over a still image.', whenProsUseIt: 'Photos, screenshots, product stills needing life.', evidence: D47('Ken Burns effects in 7/47 profiles (6 + 1 image-labelled).'), licence: CRAFT, execution: { status: 'implemented', via: 'zoompan in serverRender; 6 KenBurnsPreset values; canvas transform' }, params: [{ name: 'preset', type: 'enum', options: ['zoom_in_center', 'zoom_out_center', 'pan_left_to_right', 'pan_right_to_left', 'zoom_in_top', 'zoom_in_bottom'], default: 'zoom_in_center', control: 'select' }, { name: 'scaleFrom', type: 'number', unit: 'x', min: 1, max: 2, default: 1, control: 'slider' }, { name: 'scaleTo', type: 'number', unit: 'x', min: 1, max: 2, default: 1.15, control: 'slider' }, { name: 'easing', type: 'enum', options: ['linear', 'ease-in-out', 'ease-out'], default: 'ease-in-out', control: 'select' }] },
  { id: 'keyframed-transform', name: 'Keyframed transform (scale/position/opacity)', domain: 'effects-animation', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Arbitrary keyframes with easing on scale, position, rotation, opacity.', whenProsUseIt: 'Any deliberate motion: push-ins, slides, fades, emphasis.', evidence: GEN('Core NLE/animation primitive; profiles measure outcomes (zoom/slide), not keyframes.'), licence: CRAFT, execution: { status: 'partial', via: 'buildKeyframedZoom/buildKeyframedOverlay/buildOpacityFilter in ffmpegFilters; whole-frame keyframes, no subject tracking' }, params: [{ name: 'scaleFrom', type: 'number', unit: 'x', min: 0.2, max: 3, default: 1, control: 'slider' }, { name: 'scaleTo', type: 'number', unit: 'x', min: 0.2, max: 3, default: 1.1, control: 'slider' }, { name: 'opacityFrom', type: 'number', unit: '0-1', min: 0, max: 1, default: 1, control: 'slider' }, { name: 'opacityTo', type: 'number', unit: '0-1', min: 0, max: 1, default: 1, control: 'slider' }, { name: 'easing', type: 'enum', options: ['linear', 'ease-in', 'ease-out', 'ease-in-out'], default: 'ease-in-out', control: 'select' }, { name: 'anchor', type: 'enum', options: ['centre', 'subject'], default: 'centre', control: 'select' }] },
  { id: 'speed-ramp', name: 'Speed ramp', domain: 'effects-animation', formatIds: ['fitness', 'sports-long', 'travel', 'music-video', 'product'], what: 'Clip speed eases between fast and slow within a shot.', whenProsUseIt: 'Action emphasis, transitions, reveal moments.', evidence: D47('Speed ramping in 3/47 profiles; slow motion in 5/47.'), licence: CRAFT, execution: { status: 'partial', via: 'buildSpeedRamp in ffmpegFilters (setpts + atempo chain); compiler emits it, render wiring pending' }, params: [{ name: 'speedFrom', type: 'number', unit: 'x', min: 0.1, max: 4, default: 1, control: 'slider' }, { name: 'speedTo', type: 'number', unit: 'x', min: 0.1, max: 4, default: 0.5, control: 'slider' }, { name: 'rampAt', type: 'enum', options: ['start', 'middle', 'end'], default: 'middle', control: 'select' }] },
  { id: 'mask-reveal', name: 'Mask reveal / wipe', domain: 'effects-animation', formatIds: ['cinematic', 'ads-long', 'product', 'travel'], what: 'Mask shape/edge reveals next shot or graphic.', whenProsUseIt: 'Premium transitions, before/after, logo reveals.', evidence: GEN('Motion-design practice; graphic wipe measured once in 47 profiles.'), licence: CRAFT, execution: { status: 'partial', via: 'buildLumaKeyMask in ffmpegFilters (brightness key only, not rotoscoping/ML matting); no mask track' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 0.2, max: 2, default: 0.6, control: 'slider' }] },
  { id: 'glitch-rgb', name: 'Glitch / RGB split accent', domain: 'effects-animation', formatIds: ['music-video', 'reels-shorts', 'ads-long'], what: 'Brief channel-split/glitch on accents or transitions.', whenProsUseIt: 'Energy accents; overuse cheapens quickly.', evidence: D47('Glitch transitions/effects in a small minority of 47 profiles; rgb_glitch caption style exists in app.'), licence: CRAFT, execution: { status: 'partial', via: 'Caption-level RGB glitch only; no video glitch filter' }, params: [{ name: 'intensity', type: 'number', unit: '0-1', min: 0, max: 1, default: 0.4, control: 'slider' }] },
  // ── Colour ────────────────────────────────────────────────────────────
  { id: 'colour-grade-look', name: 'Colour grade / look', domain: 'colour', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Consistent contrast/saturation/temperature treatment.', whenProsUseIt: 'Brand identity, mood, matching mixed sources.', evidence: D47('Colour look described in all 47 profiles (warm/high-contrast most common wording); no numeric grade measured.'), licence: 'LUT licence per asset if used', execution: { status: 'partial', via: 'Theme system + canvas grade; no LUT/FFmpeg eq-curve pipeline' }, params: [{ name: 'contrast', type: 'number', unit: 'x', min: 0.5, max: 1.5, default: 1.05, control: 'slider' }, { name: 'saturation', type: 'number', unit: 'x', min: 0, max: 2, default: 1.1, control: 'slider' }, { name: 'temperature', type: 'number', unit: '-1..1', min: -1, max: 1, default: 0.1, control: 'slider' }] },
  { id: 'before-after-grade', name: 'Before/after reveal grade', domain: 'colour', formatIds: ['product', 'fitness'], what: 'Flat/dull before vs vivid after, often split or wipe.', whenProsUseIt: 'Transformation proof: interiors, fitness, beauty.', evidence: D47('Before/after structure measured in home-interior profile (n=1 of 47, n=3 niche).'), licence: CRAFT, execution: { status: 'missing', via: 'Needs split/wipe + dual grade; neither wired' }, params: [] },
  // ── Audio / music / SFX ───────────────────────────────────────────────
  { id: 'loudness-normalise', name: 'Loudness normalisation', domain: 'audio-music-sfx', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Integrated loudness to platform target, true-peak ceiling.', whenProsUseIt: 'Every export; consistent playback level.', evidence: GEN('Platform delivery practice; ProofCut measured -13.95 LUFS on synthetic export (PR #14).'), licence: CRAFT, execution: { status: 'implemented', via: 'FFmpeg loudnorm two-pass in videoReframe (-14 LUFS / TP -1)' }, params: [{ name: 'targetLufs', type: 'number', unit: 'LUFS', min: -24, max: -9, default: -14, control: 'slider' }] },
  { id: 'music-ducking', name: 'Music bed + voice ducking', domain: 'audio-music-sfx', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Music under voice, level drops while speaking.', whenProsUseIt: 'Any voice-led edit with music.', evidence: D47('Music sync measured (21/47 on-beat); ducking itself not measured.'), licence: 'Music track licence required; never synthetic loops passed as music', execution: { status: 'partial', via: 'Music gain in serverRender; no sidechain ducking' }, params: [{ name: 'musicGainDb', type: 'number', unit: 'dB', min: -40, max: 0, default: -18, control: 'slider' }, { name: 'duckDb', type: 'number', unit: 'dB', min: 0, max: 24, default: 8, control: 'slider' }] },
  { id: 'sfx-accents', name: 'SFX accents (whoosh/pop/riser)', domain: 'audio-music-sfx', formatIds: [...ALL_SHORT, 'music-video', 'ads-long'], what: 'Short sound effects on transitions/emphasis.', whenProsUseIt: 'Punch-ins, reveals, list items landing.', evidence: GEN('Short-form practice; SFX not counted in profiles.'), licence: 'SFX library licence per asset', execution: { status: 'missing', via: 'No SFX library or placement in pipeline' }, params: [{ name: 'gainDb', type: 'number', unit: 'dB', min: -30, max: 0, default: -12, control: 'slider' }] },
  { id: 'silence-trim', name: 'Silence/dead-air trim', domain: 'audio-music-sfx', formatIds: ['podcast-interview', 'talking-head', 'vlog', 'tutorial'], what: 'Remove or tighten pauses automatically.', whenProsUseIt: 'Conversation density, tutorial pace.', evidence: GEN('Podcast/talking-head practice.'), licence: CRAFT, execution: { status: 'partial', via: 'FFmpeg silence detection in videoReframe; trim assembly manual' }, params: [{ name: 'thresholdDb', type: 'number', unit: 'dB', min: -60, max: -20, default: -40, control: 'slider' }] },
  // ── Overlays / B-roll ─────────────────────────────────────────────────
  { id: 'broll-cover', name: 'B-roll cover over narration', domain: 'overlays-broll', formatIds: ['documentary', 'tutorial', 'vlog', 'finance', 'travel'], what: 'Illustrative footage over voice, cutting away from speaker.', whenProsUseIt: 'Showing not telling; hiding edits; visual variety.', evidence: D47('B-roll/overlay effects in several of 47 profiles (stock overlays 2/47); footage must be own/licensed/attested.'), licence: 'Footage licence/authorization required — credit is attribution, not permission', execution: { status: 'partial', via: 'Media sourcing lanes exist (own/CC/licensed/attested); auto B-roll matching is prompt-level' }, params: [] },
  { id: 'overlay-graphic-card', name: 'Overlay graphic card', domain: 'overlays-broll', formatIds: ['product', 'finance', 'tutorial', 'ads-long'], what: 'Product/info card composited over footage.', whenProsUseIt: 'Prices, specs, steps, proof points.', evidence: D47('Product info cards measured in home-interior profile (n=1 of 47).'), licence: 'Asset/font licence per card', execution: { status: 'partial', via: 'Canvas overlay rendering; no card template system' }, params: [] },
  { id: 'credit-line', name: 'Creator credit line + description credit', domain: 'overlays-broll', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Small-font in-video credit plus description source link.', whenProsUseIt: 'Any third-party/authorized footage; agency client work.', evidence: GEN('ProofCut policy feature (PR #13/#14); attribution, not permission.'), licence: 'Attribution only — does not grant rights', execution: { status: 'implemented', via: 'Burned-in credit + clean master; description credit at approval' }, params: [{ name: 'enabled', type: 'boolean', default: true, control: 'toggle' }] },
  // ── Safe zones ────────────────────────────────────────────────────────
  { id: 'platform-safe-zones', name: 'Platform safe zones (9:16)', domain: 'safe-zones', formatIds: ALL_SHORT, what: 'Keep text/faces clear of top/bottom/right platform UI areas.', whenProsUseIt: 'Every reel/short export check.', evidence: GEN('Platform layout practice; constants in studioUx.'), licence: CRAFT, execution: { status: 'partial', via: 'Safe-zone guidance in studioUx; export lint coverage incomplete' }, params: [{ name: 'bottomKeepOutPct', type: 'number', unit: '%', min: 0, max: 40, default: 20, control: 'slider' }] },
  // ── Export ────────────────────────────────────────────────────────────
  { id: 'export-vertical-master', name: 'Vertical master export 1080x1920', domain: 'export', formatIds: ALL_SHORT, what: 'Full-res 9:16 master, captions burned or clean + sidecar.', whenProsUseIt: 'Final delivery for Reels/Shorts/TikTok.', evidence: GEN('Platform spec practice; ProofCut exports 1080x1920 (PR #14).'), licence: CRAFT, execution: { status: 'implemented', via: 'FFmpeg render, GPU encode detection on desktop (NVENC/QSV/VideoToolbox/CPU)' }, params: [{ name: 'width', type: 'number', unit: 'px', min: 540, max: 2160, default: 1080, control: 'slider' }, { name: 'height', type: 'number', unit: 'px', min: 960, max: 3840, default: 1920, control: 'slider' }] },
  { id: 'export-approval-gate', name: 'Human approval gate before publish', domain: 'export', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Nothing publishes without human approval of the exact hash-bound artefact; auto-publish off.', whenProsUseIt: 'Always — ProofCut hard rule, incl. agency internal-then-client.', evidence: GEN('Product policy, hash-binding implemented in approvalIntegrity.'), licence: CRAFT, execution: { status: 'implemented', via: 'approvalIntegrity fingerprint + approval centre; edit-plan canonical form feeds same fingerprint' }, params: [] },
  { id: 'blur-fill-reframe', name: 'Blurred-background fill reframe', domain: 'framing', formatIds: ALL_SHORT, what: 'Sharp foreground fitted in 9:16 over a blurred, darkened full-frame background instead of cropping.', whenProsUseIt: 'Landscape sources where cropping would cut the subject; podcast clips.', evidence: GEN('Standard vertical-reframe practice; not counted in the 47 profiles.'), licence: CRAFT, execution: { status: 'implemented', via: 'buildBlurFillReframe in ffmpegFilters (gblur + overlay)' }, params: [{ name: 'blurSigma', type: 'number', unit: 'sigma', min: 1, max: 100, default: 40, control: 'slider' }] },
  { id: 'seamless-loop', name: 'Seamless loop construction', domain: 'pacing', formatIds: ['loop', 'reels-shorts', 'montage'], what: 'Last frames match first frames so playback loops invisibly.', whenProsUseIt: 'Ambient/montage shorts designed for rewatch.', evidence: GEN('Short-form format practice; loop format has no distilled niche evidence yet (evidencedByNiches empty).'), licence: CRAFT, execution: { status: 'partial', via: 'Server render blends final frames back to opening frame (xfade, same total duration); first/last frame matching analysis and audio/caption loop not yet' }, params: [{ name: 'blendSec', type: 'number', unit: 's', min: 0, max: 1, default: 0.2, control: 'slider' }] },
  { id: 'audio-crossfade', name: 'Audio crossfade between scenes', domain: 'audio-music-sfx', formatIds: [...ALL_LONG, ...ALL_SHORT], what: 'Music/ambience blends across a picture cut instead of hard audio switch.', whenProsUseIt: 'Music-led edits, documentary scene changes, podcast segments.', evidence: GEN('Standard audio-editing practice; not measured in profiles.'), licence: 'Music asset licence as applicable', execution: { status: 'partial', via: 'FFmpeg acrossfade/afade available; compiler emits fragment, render wiring pending' }, params: [{ name: 'durationSec', type: 'number', unit: 's', min: 0.1, max: 3, default: 0.5, control: 'slider' }] },
];

export const TECHNIQUE_BY_ID = new Map(EDITING_TECHNIQUES.map((t) => [t.id, t]));
export const FORMAT_BY_ID = new Map(EDITING_FORMATS.map((f) => [f.id, f]));

export function techniquesForFormat(formatId: string): EditingTechnique[] {
  return EDITING_TECHNIQUES.filter((t) => t.formatIds.includes(formatId));
}

export function taxonomyCoverage(): {
  formats: number; longForm: number; shortForm: number; techniques: number;
  byDomain: Record<string, number>; byExecution: Record<ExecutionStatus, number>;
  byEvidence: Record<EvidenceKind, number>;
} {
  const byDomain: Record<string, number> = {};
  const byExecution: Record<ExecutionStatus, number> = { implemented: 0, partial: 0, missing: 0 };
  const byEvidence: Record<EvidenceKind, number> = { distilled47: 0, 'ave-shot': 0, general: 0 };
  for (const t of EDITING_TECHNIQUES) {
    byDomain[t.domain] = (byDomain[t.domain] ?? 0) + 1;
    byExecution[t.execution.status] += 1;
    byEvidence[t.evidence.kind] += 1;
  }
  return {
    formats: EDITING_FORMATS.length,
    longForm: EDITING_FORMATS.filter((f) => f.family === 'long-form').length,
    shortForm: EDITING_FORMATS.filter((f) => f.family === 'short-form').length,
    techniques: EDITING_TECHNIQUES.length,
    byDomain, byExecution, byEvidence,
  };
}
