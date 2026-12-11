/**
 * Distilled learned-style profiles — GENERATED, do not edit by hand.
 *
 * Source of truth: knowledge-base/youtube/<category>/<videoId>.profile.json
 * (62 Gemini-measured profiles, 8-9 Dec 2026: 29 of the original 30 plus
 * 33 from the additional-60 batches; Andrew Huberman's original
 * health-wellness video is still missing — timeout, HTTP 429, then
 * HTTP 503 on 8 Dec 2026 — health-wellness is n=1 from a 35s Huberman
 * short analysed 9 Dec 2026, and 27 of the additional 60 remain queued
 * for the 10-11 Dec 2026 batches). This file is a generated copy
 * under src/data/ so Vite/TypeScript can bundle the profiles without
 * importing JSON from outside src/. Regenerate it from knowledge-base/
 * whenever a profile is added; src/lib/distilledStyles.ts validates every
 * entry with isLearnedEditingStyle before exposing it to Learn from Video.
 *
 * Count reconciliation (11 Dec 2026): 62 profiles are bundled here;
 * 89 were measured locally (29 niches n=3, parenting n=2) with the
 * final video scheduled 12 Dec. Newer profiles are not in this repo
 * yet — do not claim 89 in-repo. See src/lib/reviewFixRound2.ts.
 */
export const DISTILLED_PROFILE_DATA: unknown[] = [
  {
    "id": "learned-education-learning-76yqErAib5g",
    "sourceLabel": "Ali Abdaal — Education & Learning",
    "sourceUrl": "https://www.youtube.com/watch?v=76yqErAib5g",
    "analyzedAt": "2026-12-08T05:04:39.426077Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.5,
      "cutsPerMinute": 24,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "zoom punch-in",
        "overlap transition",
        "overlay"
      ],
      "captionStyle": "bold white sans-serif, variable position, often accompanied by emojis",
      "captionAnimation": "static pops with scale-up entrance",
      "effects": [
        "hand-drawn animation",
        "paper texture background",
        "picture-in-picture",
        "green screen / transparency",
        "ken burns on images",
        "film grain on b-roll"
      ],
      "musicSync": "off-beat",
      "colorLook": "bright, warm, high saturation, professional studio lighting with bokeh",
      "hookStyle": "fast-paced montage of hand-drawn tips and personal b-roll with talking head summary",
      "structure": [
        "hook",
        "intro",
        "5-part numbered list",
        "sponsored segment",
        "outro / call to action"
      ],
      "strengths": [
        "excellent use of hand-drawn visual metaphors",
        "seamless integration of picture-in-picture talking head",
        "consistent color grading across multiple lighting setups"
      ],
      "replicate": [
        "use a sketchbook overlay for teaching segments",
        "punch in on talking head for emphasis every 10-15 seconds",
        "use stickers and emojis as visual bullet points",
        "keep the speaker's face visible in the corner during b-roll to maintain connection"
      ]
    }
  },
  {
    "id": "learned-education-learning-WXnioZZVXtA",
    "sourceLabel": "Ali Abdaal — Education & Learning",
    "sourceUrl": "https://www.youtube.com/watch?v=WXnioZZVXtA",
    "analyzedAt": "2026-12-08T08:30:36.453612Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.7,
      "cutsPerMinute": 12.8,
      "pacing": "slow",
      "transitions": [
        "hard cut",
        "punch-in"
      ],
      "captionStyle": "lowercase sans-serif text on a rounded white pill background",
      "captionAnimation": "words pop in sync with speech",
      "effects": [
        "floating app icons",
        "dynamic text overlays",
        "zoom punch-ins",
        "digital UI pop-ups"
      ],
      "musicSync": "on-beat",
      "colorLook": "clean, bright, natural office lighting with high clarity",
      "hookStyle": "direct camera address with floating icons and a bold category title immediately visible",
      "structure": [
        "hook",
        "app 1 showcase",
        "app 2 showcase",
        "app 3 showcase",
        "app 4 showcase",
        "app 5 showcase"
      ],
      "strengths": [
        "excellent visual hierarchy using the top of the frame for icons and bottom for captions",
        "seamless integration of UI graphics with live-action footage"
      ],
      "replicate": [
        "keep a static title at the top for video context",
        "use floating icons that animate in as mentioned",
        "use zoom punch-ins to emphasize transitions between list items"
      ]
    }
  },
  {
    "id": "learned-education-learning-eUYtuFidDy8",
    "sourceLabel": "Ali Abdaal — Education & Learning",
    "sourceUrl": "https://www.youtube.com/watch?v=eUYtuFidDy8",
    "analyzedAt": "2026-12-09T08:25:20.220362Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.4,
      "cutsPerMinute": 23.3,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "white sans-serif lowercase for dialogue, bold multicolored all-caps for hook text",
      "captionAnimation": "phrases pop in synchronized with speech",
      "effects": [
        "zoom punch-in",
        "motion graphic book covers",
        "animated diagram lines",
        "image grid overlays"
      ],
      "musicSync": "off-beat",
      "colorLook": "natural, warm skin tones, bright and professional",
      "hookStyle": "large bold text overlay at 0.0s with high-energy statement",
      "structure": [
        "hook",
        "product introduction",
        "feature highlight",
        "social proof",
        "status update",
        "closing recommendation"
      ],
      "strengths": [
        "excellent use of visual aids to illustrate abstract concepts like plot",
        "clean and seamless jump cuts that maintain focus"
      ],
      "replicate": [
        "cut on average every 2.4 seconds using punch-in zooms",
        "overlay relevant book covers or product shots as they are mentioned",
        "use animated dots and lines to visualize mental maps"
      ]
    }
  },
  {
    "id": "learned-health-wellness-ZXWTTacxvJc",
    "sourceLabel": "Andrew Huberman — Health & Wellness",
    "sourceUrl": "https://www.youtube.com/watch?v=ZXWTTacxvJc",
    "analyzedAt": "2026-12-09T08:16:18.790658Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.8,
      "cutsPerMinute": 14.1,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white sans-serif, lowercase, centered, initial hook in blue-bordered box",
      "captionAnimation": "words pop in one at a time",
      "effects": [
        "zoom punch-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "natural, high contrast studio lighting",
      "hookStyle": "bold headline in a blue-accented box at 0:00",
      "structure": [
        "hook",
        "historical context",
        "scientific findings",
        "conclusion"
      ],
      "strengths": [
        "alternating camera angles maintains visual interest",
        "high-contrast captions are very readable"
      ],
      "replicate": [
        "use a colored-border hook box for the first second",
        "cut between speakers to create a conversational flow",
        "center-aligned word-by-word captions"
      ]
    }
  },
  {
    "id": "learned-horror-true-crime-gjySnrspD7E",
    "sourceLabel": "Bailey Sarian — Horror & True Crime",
    "sourceUrl": "https://www.youtube.com/watch?v=gjySnrspD7E",
    "analyzedAt": "2026-12-08T05:27:15.092075Z",
    "model": "gemini-3.1-flash-lite",
    "patterns": {
      "avgShotLengthSec": 45.45,
      "cutsPerMinute": 1.32,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold black and white, sans serif font, lower left corner, fixed position",
      "captionAnimation": "none",
      "effects": [
        "zoom punch-in",
        "static image overlay"
      ],
      "musicSync": "off-beat",
      "colorLook": "high contrast, saturated",
      "hookStyle": "host directly speaking to camera in a friendly, conversational manner",
      "structure": [
        "host introduction",
        "sponsorship segment",
        "true crime story details",
        "outro"
      ],
      "strengths": [
        "consistent branding with visual placement",
        "effective use of static images for visual context"
      ],
      "replicate": [
        "use consistent lower-third text placement for sponsors",
        "maintain a single camera angle for the majority of the video for intimacy"
      ]
    }
  },
  {
    "id": "learned-music-musicians-6gTmyhRM6k0",
    "sourceLabel": "Charlie Puth — Music & Musicians",
    "sourceUrl": "https://www.youtube.com/watch?v=6gTmyhRM6k0",
    "analyzedAt": "2026-12-08T04:51:28.264386Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 5.6,
      "cutsPerMinute": 10.4,
      "pacing": "slow",
      "transitions": [
        "hard cut",
        "graphic wipe"
      ],
      "captionStyle": "bold white all-caps sans-serif lower thirds",
      "captionAnimation": "fade-in",
      "effects": [
        "multi-cam switching",
        "graphic overlays"
      ],
      "musicSync": "off-beat",
      "colorLook": "vibrant studio lighting, high contrast, saturated colors",
      "hookStyle": "direct verbal statement of premise",
      "structure": [
        "hook",
        "challenge setup",
        "equipment retrieval",
        "live sampling",
        "layering sounds",
        "final track reveal",
        "outro"
      ],
      "strengths": [
        "comprehensive multi-cam coverage of a technical performance",
        "clear visual focus on sound-making objects"
      ],
      "replicate": [
        "use extreme close-ups for detail shots",
        "state the core premise immediately at the start"
      ]
    }
  },
  {
    "id": "learned-fashion-styling-HQUTcgbICpM",
    "sourceLabel": "Chiara Ferragni — Fashion & Styling",
    "sourceUrl": "https://www.youtube.com/watch?v=HQUTcgbICpM",
    "analyzedAt": "2026-12-08T08:11:45.334894Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 7.8,
      "cutsPerMinute": 3.85,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "white sans-serif, bottom-centered, lowercase with sparkle emoji",
      "captionAnimation": "none",
      "effects": [
        "handheld pan",
        "slow zoom"
      ],
      "musicSync": "off-beat",
      "colorLook": "dreamy pink and gold tones, warm temperature, high brightness",
      "hookStyle": "immediate text overlay stating the aspirational topic",
      "structure": [
        "mirror selfie hook",
        "wide room reveal",
        "detail-focused room pan"
      ],
      "strengths": [
        "atmospheric lighting creates mood",
        "simple and clear hook text"
      ],
      "replicate": [
        "keep caption on screen for the full duration",
        "use a 1-second mirror intro before the main content",
        "maintain a slow steady pan to show a large area"
      ]
    }
  },
  {
    "id": "learned-fashion-styling-KXbQ6CGG-hw",
    "sourceLabel": "Chiara Ferragni — Fashion & Styling",
    "sourceUrl": "https://www.youtube.com/watch?v=KXbQ6CGG-hw",
    "analyzedAt": "2026-12-08T04:45:19.883765Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.7,
      "cutsPerMinute": 12.8,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "white flash"
      ],
      "captionStyle": "white sans-serif subtitles on a semi-transparent gray rounded box",
      "captionAnimation": "static",
      "effects": [
        "light leaks",
        "shallow depth of field",
        "bokeh",
        "zoom punch-in"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, high saturation, warm skin tones, clean fashion aesthetic",
      "hookStyle": "minimalist title cards followed by a direct-to-camera greeting",
      "structure": [
        "intro",
        "closet tour",
        "commute interview",
        "fashion show coverage",
        "fan engagement",
        "backstory",
        "second show coverage",
        "outro",
        "next episode teaser"
      ],
      "strengths": [
        "seamless blending of interview and observational footage",
        "elegant typography consistent with brand identity",
        "effective use of b-roll to illustrate narrative points"
      ],
      "replicate": [
        "use high-contrast serif fonts for titles",
        "incorporate behind-the-scenes car interviews",
        "use white flash transitions for outfit changes",
        "apply a bright high-key color grade"
      ]
    }
  },
  {
    "id": "learned-fashion-styling-jFkbmxgqvak",
    "sourceLabel": "Chiara Ferragni — Fashion & Styling",
    "sourceUrl": "https://www.youtube.com/watch?v=jFkbmxgqvak",
    "analyzedAt": "2026-12-09T08:27:34.136064Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.6,
      "cutsPerMinute": 23.1,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "whip pan"
      ],
      "captionStyle": "white sans-serif, centered bottom, static",
      "captionAnimation": "none",
      "effects": [
        "handheld camera movement",
        "zoom punch-in"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, clean, bright",
      "hookStyle": "close-up shot of cookies baking in the oven",
      "structure": [
        "hook",
        "reaction",
        "preparation",
        "assembly",
        "final presentation"
      ],
      "strengths": [
        "consistent caption presence provides context throughout",
        "rhythmic cuts align with the musical beat"
      ],
      "replicate": [
        "keep a fixed caption at the bottom of the screen for the entire duration",
        "use a mix of medium and close-up shots for food prep"
      ]
    }
  },
  {
    "id": "learned-fitness-gym-xTwXdusvyKA",
    "sourceLabel": "Chris Bumstead — Fitness & Gym",
    "sourceUrl": "https://www.youtube.com/watch?v=xTwXdusvyKA",
    "analyzedAt": "2026-12-08T04:55:54.119844Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 5.4,
      "cutsPerMinute": 11.1,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "Clean white sans-serif, centered for dates, small bottom-right labels for exercise data",
      "captionAnimation": "Fade in",
      "effects": [
        "slow motion",
        "zoom punch-in"
      ],
      "musicSync": "on-beat",
      "colorLook": "Natural, cinematic, high contrast, balanced warm and cool tones",
      "hookStyle": "Black screen with date text followed by a wide-angle gym view",
      "structure": [
        "hook",
        "contextual dialogue",
        "warm-up montage",
        "intensity peak",
        "recap dialogue"
      ],
      "strengths": [
        "High-quality audio recording",
        "Clear data visualization via captions",
        "Logical progression from warm-up to top set"
      ],
      "replicate": [
        "Use a minimalist title card to establish timeline",
        "Keep full lift sets intact to show effort",
        "Sync rhythmic exercise movements with background music beats"
      ]
    }
  },
  {
    "id": "learned-career-corporate-life-NRI4OsU9g7s",
    "sourceLabel": "Corporate Natalie — Career & Corporate Life",
    "sourceUrl": "https://www.youtube.com/watch?v=NRI4OsU9g7s",
    "analyzedAt": "2026-12-08T08:25:22.859334Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.1,
      "cutsPerMinute": 24.7,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "white sans-serif text centered at the top",
      "captionAnimation": "static",
      "effects": [],
      "musicSync": "off-beat",
      "colorLook": "natural indoor lighting with warm tones",
      "hookStyle": "relatable premise text overlay from the first second",
      "structure": [
        "hook",
        "dialogue sequence"
      ],
      "strengths": [
        "tight dialogue pacing",
        "clear character distinction through rapid switching"
      ],
      "replicate": [
        "cut every 2 seconds on average",
        "use a static hook text at the top of the frame",
        "match cuts precisely to speech pauses and reaction beats"
      ]
    }
  },
  {
    "id": "learned-career-corporate-life-vp6GQXPpQyI",
    "sourceLabel": "Corporate Natalie — Career & Corporate Life",
    "sourceUrl": "https://www.youtube.com/watch?v=vp6GQXPpQyI",
    "analyzedAt": "2026-12-08T04:39:28.536445Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 5.1,
      "cutsPerMinute": 11.6,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "white sans-serif with thin black shadow, lowercase, bottom-centered; hook text in white rectangle with black text at top",
      "captionAnimation": "pop-in words synced to speech",
      "effects": [
        "zoom punch-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "clean, bright office lighting, high saturation",
      "hookStyle": "static text box at top of screen describing the character archetype",
      "structure": [
        "hook",
        "comedic sketch montage",
        "punchline payoff"
      ],
      "strengths": [
        "consistent text placement keeps eyes focused",
        "jump cuts are used effectively to skip dead air between jokes"
      ],
      "replicate": [
        "maintain the hook text at the top for the entire duration",
        "use a zoom-in on the face for the final punchline at 0:28",
        "center captions in the lower third for readability"
      ]
    }
  },
  {
    "id": "learned-career-corporate-life-dUwq6TmD8LY",
    "sourceLabel": "Corporate Natalie — Career & Corporate Life",
    "sourceUrl": "https://www.youtube.com/watch?v=dUwq6TmD8LY",
    "analyzedAt": "2026-12-09T08:22:47.902311Z",
    "model": "gemini-3.8-flash",
    "patterns": {
      "avgShotLengthSec": 3.94,
      "cutsPerMinute": 13.5,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "top contextual header in white with dark outline, bottom dialogue subtitles in clean white sans-serif with black shadow",
      "captionAnimation": "sentence-by-sentence pop",
      "effects": [],
      "musicSync": "off-beat",
      "colorLook": "natural indoor airplane cabin lighting, neutral contrast",
      "hookStyle": "relatable POV premise text anchored on top with in media res dialogue",
      "structure": [
        "premise setup hook",
        "escalating passenger interactions",
        "exaggerated role adoption",
        "awkward confrontation payoff"
      ],
      "strengths": [
        "variety of seat angles keeps a single location visually dynamic",
        "comedic timing preserved through concise cuts between dialogue beats",
        "persistent relatable header anchors context throughout the sketch"
      ],
      "replicate": [
        "place a persistent context hook at top center for the entire duration",
        "change camera position every 2 to 4 seconds to vary comedic delivery",
        "use hard cuts timed precisely to punchlines and reaction shots"
      ]
    }
  },
  {
    "id": "learned-history-documentary-SQcWh4xmK0k",
    "sourceLabel": "Dan Snow — History & Documentary",
    "sourceUrl": "https://www.youtube.com/watch?v=SQcWh4xmK0k",
    "analyzedAt": "2026-12-08T05:20:49.783057Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.5,
      "cutsPerMinute": 13,
      "pacing": "slow",
      "transitions": [
        "hard cut",
        "crossfade",
        "whip pan",
        "zoom cut"
      ],
      "captionStyle": "bold white all-caps, 3 words per screen, bottom-third",
      "captionAnimation": "none",
      "effects": [
        "ken burns slow zoom",
        "pan and scan",
        "map animation overlays",
        "slow-motion"
      ],
      "musicSync": "on-beat",
      "colorLook": "natural, balanced saturation, documentary style",
      "hookStyle": "fast zoom-in on presenter with dramatic opening statement",
      "structure": [
        "hook",
        "historical context map",
        "episodic storytelling",
        "location site visits",
        "concluding resolution",
        "call to action"
      ],
      "strengths": [
        "effective use of a large touchscreen for interactive storytelling",
        "smooth integration of archival sketches and live footage",
        "clear geographical progression through animated overlays"
      ],
      "replicate": [
        "use slow ken burns pan on static historical images",
        "align chapter title cards with music transitions",
        "replicate the hand-drawn map animation to show travel"
      ]
    }
  },
  {
    "id": "learned-art-design-JqBjDb9xd_o",
    "sourceLabel": "Devon Rodriguez — Art & Design",
    "sourceUrl": "https://www.youtube.com/watch?v=JqBjDb9xd_o",
    "analyzedAt": "2026-12-08T04:42:01.291511Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.5,
      "cutsPerMinute": 13,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white all-caps sans-serif, centered bottom-third",
      "captionAnimation": "words pop in one at a time",
      "effects": [
        "macro close-ups",
        "zoom punch-ins",
        "speed ramping"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, high contrast, cinematic color grade with deep blacks",
      "hookStyle": "fast-paced montage alternating between the artist and his subject",
      "structure": [
        "process montage",
        "interaction and reveal",
        "process montage",
        "interaction and reveal",
        "process montage",
        "interaction and reveal"
      ],
      "strengths": [
        "high-quality macro videography of the art process",
        "seamless transitions between music and diegetic subway sounds",
        "engaging emotional payoff through long-take reactions"
      ],
      "replicate": [
        "sync montage cuts exactly to the musical beat",
        "use extreme macro shots for textural art details",
        "maintain a raw handheld feel for the interaction segments to ground the piece"
      ]
    }
  },
  {
    "id": "learned-parenting-mom-life-67-D1uostqs",
    "sourceLabel": "Dr. Becky Kennedy — Parenting & Mom Life",
    "sourceUrl": "https://www.youtube.com/watch?v=67-D1uostqs",
    "analyzedAt": "2026-12-08T05:02:57.538270Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 11.2,
      "cutsPerMinute": 5.36,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm, high contrast professional studio lighting with vibrant green background",
      "hookStyle": "anecdotal story about a clinical observation to illustrate a concept",
      "structure": [
        "anecdotal hook",
        "the problem defined",
        "brand partnership intro",
        "redefining the core concept",
        "actionable common parenting mistakes",
        "summary and perspective shift",
        "outro and call to action"
      ],
      "strengths": [
        "clean multicam switching between three angles to maintain interest",
        "professional audio quality consistent with podcast standards",
        "seamless integration of brand partnership into educational content"
      ],
      "replicate": [
        "use alternating wide and close-up angles every 10-15 seconds",
        "utilize high-quality depth of field with a consistent warm color grade",
        "place the subject in a comfortable armchair for a conversational aesthetic"
      ]
    }
  },
  {
    "id": "learned-psychology-human-behaviour-kkWICmJQtbs",
    "sourceLabel": "Dr. Nicole LePera — Psychology & Human Behaviour",
    "sourceUrl": "https://www.youtube.com/watch?v=kkWICmJQtbs",
    "analyzedAt": "2026-12-08T04:54:57.180400Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.4,
      "cutsPerMinute": 17.6,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "film burn",
        "light leak"
      ],
      "captionStyle": "bold white sans-serif on solid purple or orange background cards",
      "captionAnimation": "fade in",
      "effects": [
        "zoom punch-in",
        "ken burns slow zoom",
        "stock footage overlays",
        "graphic title cards"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm studio lighting with clean, natural skin tones",
      "hookStyle": "direct address to camera with immediate visual storytelling via b-roll",
      "structure": [
        "hook",
        "scientific case studies",
        "conceptual breakdown",
        "thematic synthesis",
        "actionable steps",
        "cta"
      ],
      "strengths": [
        "highly effective use of b-roll to maintain visual interest during long scientific explanations",
        "clear organizational structure using numbered graphics"
      ],
      "replicate": [
        "use punch-in shots for speaker emphasis every 15-20 seconds",
        "alternate between studio footage and illustrative stock footage every 3.5 seconds",
        "display key quotes on full-screen colored title cards to aid retention"
      ]
    }
  },
  {
    "id": "learned-sports-athletics-A2FsgKoGD04",
    "sourceLabel": "Dude Perfect — Sports & Athletics",
    "sourceUrl": "https://www.youtube.com/watch?v=A2FsgKoGD04",
    "analyzedAt": "2026-12-08T04:52:17.093821Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.6,
      "cutsPerMinute": 37.5,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "glitch transition",
        "snap zoom"
      ],
      "captionStyle": "bold sans-serif white with red accents, lower-third banners, clean subtitles",
      "captionAnimation": "pop-in, slide-in from side",
      "effects": [
        "zoom punch-in",
        "split-screen",
        "motion blur",
        "digital distortion"
      ],
      "musicSync": "on-beat",
      "colorLook": "vibrant, high-contrast, sunny and warm",
      "hookStyle": "action-oriented cold open followed by high-energy title card",
      "structure": [
        "action hook",
        "dynamic intro",
        "themed trick shot montage",
        "outro and call to action"
      ],
      "strengths": [
        "perfect synchronization of trick shot payoff with music beats",
        "variety in camera angles keeps repetitive tasks interesting"
      ],
      "replicate": [
        "cut to a close-up exactly when an object makes impact",
        "use a high-energy music track with a clear snare to guide the edit rhythm"
      ]
    }
  },
  {
    "id": "learned-sports-athletics-QlWWjFoFDYs",
    "sourceLabel": "Dude Perfect — Sports & Athletics",
    "sourceUrl": "https://www.youtube.com/watch?v=QlWWjFoFDYs",
    "analyzedAt": "2026-12-09T08:24:51.865155Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.7,
      "cutsPerMinute": 34,
      "pacing": "fast",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "white sans-serif font, main hook centered at the top, score counters and names appear in the lower center",
      "captionAnimation": "static pop-in",
      "effects": [
        "score counter overlays"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, high saturation, clean gym lighting with teal accents",
      "hookStyle": "immediate visual hook with the rule 'Most Makes Wins' centered at the top",
      "structure": [
        "hook",
        "player 1 sequence",
        "player 2 sequence",
        "player 3 sequence",
        "player 4 sequence",
        "final player payoff",
        "conclusion"
      ],
      "strengths": [
        "rapid sequence editing maintains high engagement",
        "clear on-screen tracking of the game state",
        "cuts land perfectly with the rhythmic sound of the basketball"
      ],
      "replicate": [
        "cut to the next player immediately after a miss",
        "maintain the header caption throughout the entire duration",
        "use a fast-paced shot-per-second ratio for competition videos"
      ]
    }
  },
  {
    "id": "learned-spirituality-faith-cyaFMYWA0Qk",
    "sourceLabel": "Gaur Gopal Das — Spirituality & Faith",
    "sourceUrl": "https://www.youtube.com/watch?v=cyaFMYWA0Qk",
    "analyzedAt": "2026-12-08T04:41:11.760970Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.4,
      "cutsPerMinute": 13.1,
      "pacing": "slow",
      "transitions": [
        "hard cut",
        "fade to black"
      ],
      "captionStyle": "bold yellow and white text on a dark translucent lower-third banner",
      "captionAnimation": "static",
      "effects": [
        "animated flowchart graphic",
        "zoom punch-in",
        "b-roll overlays"
      ],
      "musicSync": "off-beat",
      "colorLook": "natural with warm tones in main footage, varied grades in b-roll",
      "hookStyle": "bold claim text overlay in the first second",
      "structure": [
        "hook question",
        "humorous audience interaction",
        "thematic b-roll montage",
        "philosophical pivot",
        "animated flowchart logic",
        "emotional contrast",
        "final payoff call-to-action"
      ],
      "strengths": [
        "effective use of relatable stock footage to punctuate speaker's points",
        "clean transition from live talk to graphical illustration"
      ],
      "replicate": [
        "use a semi-transparent banner for the hook text",
        "animate a simple flowchart step-by-step to explain a logical point",
        "mix live speech with rapid b-roll montages to keep visual interest"
      ]
    }
  },
  {
    "id": "learned-spirituality-faith-4ggy3GX9HTM",
    "sourceLabel": "Gaur Gopal Das — Spirituality & Faith",
    "sourceUrl": "https://www.youtube.com/watch?v=4ggy3GX9HTM",
    "analyzedAt": "2026-12-09T08:30:11.949906Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.15,
      "cutsPerMinute": 27.9,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "Elegant serif font, centered bottom, yellow and white colors, small word count per screen",
      "captionAnimation": "Fade in",
      "effects": [
        "zoom punch-in",
        "background blur on text slides",
        "color grading"
      ],
      "musicSync": "off-beat",
      "colorLook": "Warm, vibrant, high saturation with golden tones",
      "hookStyle": "Direct address with a punchy three-word conceptual list",
      "structure": [
        "hook",
        "detailed elaboration",
        "textual summary slide",
        "branding and social handles",
        "product showcase",
        "subscribe call to action",
        "app download CTA"
      ],
      "strengths": [
        "dynamic camera angle switches prevent visual fatigue",
        "clear and aesthetically pleasing text design"
      ],
      "replicate": [
        "alternate between medium and tight shots every 2-3 seconds",
        "use audience reaction shots to emphasize the impact of the speech",
        "include a text-only summary slide before the final call to action"
      ]
    }
  },
  {
    "id": "learned-beauty-skincare-3qyPXUFD8ew",
    "sourceLabel": "Huda Kattan — Beauty & Skincare",
    "sourceUrl": "https://www.youtube.com/watch?v=3qyPXUFD8ew",
    "analyzedAt": "2026-12-08T06:38:22.311329Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.15,
      "cutsPerMinute": 48,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "color wipe"
      ],
      "captionStyle": "white sans-serif, centered top for hook, bottom left for products",
      "captionAnimation": "fade in",
      "effects": [
        "zoom punch-in",
        "speed ramping"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, high saturation, soft lighting",
      "hookStyle": "bold text claim over direct eye contact",
      "structure": [
        "hook",
        "application steps",
        "smudge test",
        "final reveal"
      ],
      "strengths": [
        "fast rhythmic pacing",
        "clear visual instructions",
        "dynamic framing changes"
      ],
      "replicate": [
        "cut on every beat",
        "change camera distance every 1.5 seconds",
        "use high-contrast product labels"
      ]
    }
  },
  {
    "id": "learned-beauty-skincare-Ps-HlfBVfuU",
    "sourceLabel": "Huda Kattan — Beauty & Skincare",
    "sourceUrl": "https://www.youtube.com/watch?v=Ps-HlfBVfuU",
    "analyzedAt": "2026-12-08T04:59:05.617497Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.6,
      "cutsPerMinute": 23.0,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "crossfade"
      ],
      "captionStyle": "Bold white sans-serif all-caps for headers; product names in small white text within rounded grey boxes; italicized subtext",
      "captionAnimation": "headers pop into frame; product boxes slide up from the bottom; text elements appear with a quick scale-up animation",
      "effects": [
        "zoom punch-ins",
        "graphic thermometer overlay",
        "picture-in-picture social media comments",
        "split-screen before/after comparisons"
      ],
      "musicSync": "off-beat",
      "colorLook": "Clean, bright, high-key studio lighting with warm skin tones and high saturation",
      "hookStyle": "Bold claim accompanied by a centered text overlay 'NO FILTERS BABY' in the first 2 seconds",
      "structure": [
        "hook",
        "personal history and narrative",
        "skincare preparation",
        "makeup primer and foundation",
        "concealer and color correction",
        "contouring and face sculpting",
        "liquid blush application",
        "setting and baking process",
        "powder blush and final touches",
        "result comparison",
        "vlog wear-test",
        "outro"
      ],
      "strengths": [
        "Uses punch-ins effectively to maintain engagement during long talking segments",
        "Product overlays provide clear visual information without interrupting the flow",
        "Social proof is visually integrated through comment overlays"
      ],
      "replicate": [
        "Use punch-ins every 5-10 seconds to emphasize points",
        "Place the main hook text overlay at the 0:02 mark",
        "Include a 'wear test' segment at the end to prove product efficacy",
        "Use rounded-rect grey boxes for clean product identification"
      ]
    }
  },
  {
    "id": "learned-beauty-skincare-i564Y8UnSbE",
    "sourceLabel": "Huda Kattan — Beauty & Skincare",
    "sourceUrl": "https://www.youtube.com/watch?v=i564Y8UnSbE",
    "analyzedAt": "2026-12-09T08:26:35.350544Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.2,
      "cutsPerMinute": 14.2,
      "pacing": "slow",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in",
        "extreme close-up",
        "studio ring lighting"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm, high-saturation, vibrant, studio-glam",
      "hookStyle": "immediate product reveal with high-energy verbal announcement",
      "structure": [
        "product hook",
        "application tutorial",
        "results demonstration",
        "before and after comparison",
        "final product benefits",
        "high-energy reaction"
      ],
      "strengths": [
        "extreme close-ups prove product efficacy clearly",
        "high-energy delivery keeps engagement",
        "consistent lighting supports the no-filter claim"
      ],
      "replicate": [
        "use hard cuts to jump between medium and extreme close-up shots",
        "show the product label clearly in the first 2 seconds",
        "film in 4K with studio lighting to highlight skin texture"
      ]
    }
  },
  {
    "id": "learned-gaming-uz4kL66Iwa0",
    "sourceLabel": "IShowSpeed — Gaming",
    "sourceUrl": "https://www.youtube.com/watch?v=uz4kL66Iwa0",
    "analyzedAt": "2026-12-08T04:39:58.899020Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 6.4,
      "cutsPerMinute": 7.5,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "handheld camera shake",
        "zoom punch-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "vibrant, natural lighting, high contrast",
      "hookStyle": "immediate high-energy shouting and running towards subjects",
      "structure": [
        "hook (chaotic encounter)",
        "high-energy interaction",
        "physical stunt (backflip)",
        "group photo moment",
        "outro reaction"
      ],
      "strengths": [
        "maintains raw high energy throughout",
        "immersive handheld filming style",
        "effective timing of cuts between action beats"
      ],
      "replicate": [
        "use an average shot length of 6-7 seconds for raw vlog feel",
        "employ zoom punch-ins on facial reactions",
        "start with high-volume audio and movement to hook viewers"
      ]
    }
  },
  {
    "id": "learned-gaming-1wzzrOvl_Jg",
    "sourceLabel": "IShowSpeed — Gaming",
    "sourceUrl": "https://www.youtube.com/watch?v=1wzzrOvl_Jg",
    "analyzedAt": "2026-12-09T08:13:11.256595Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.1,
      "cutsPerMinute": 27.2,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "large graphic logo overlay at start",
      "captionAnimation": "static pop-in",
      "effects": [
        "zoom punch-ins",
        "handheld camera shake"
      ],
      "musicSync": "off-beat",
      "colorLook": "vibrant, high contrast, purple and blue neon lighting",
      "hookStyle": "high energy entrance with a large graphic overlay",
      "structure": [
        "hook",
        "anticipation building",
        "climax",
        "reaction sequence"
      ],
      "strengths": [
        "maintains high energy throughout",
        "clear visual distinction between speaker and content"
      ],
      "replicate": [
        "cut between speaker and screen every 2 seconds",
        "use high-energy movement in the first second",
        "use vibrant background lighting"
      ]
    }
  },
  {
    "id": "learned-gaming-kVk_Nwca6Wk",
    "sourceLabel": "IShowSpeed — Gaming",
    "sourceUrl": "https://www.youtube.com/watch?v=kVk_Nwca6Wk",
    "analyzedAt": "2026-12-09T08:15:49.649340Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3,
      "cutsPerMinute": 18.2,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in",
        "slow zoom"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm interior with high-contrast neon accents",
      "hookStyle": "high-energy verbal commentary immediately on start",
      "structure": [
        "reaction setup",
        "climax of visual event",
        "emotional reaction",
        "physical outburst"
      ],
      "strengths": [
        "alternating camera angles maintain visual variety",
        "pacing speeds up slightly during the climax of the reaction"
      ],
      "replicate": [
        "use hard cuts between over-the-shoulder and front-facing shots",
        "slowly zoom in on face during intense emotional dialogue",
        "average 3 seconds per shot to keep a medium pace"
      ]
    }
  },
  {
    "id": "learned-books-reading-xtG4OKU7q-M",
    "sourceLabel": "Jack Edwards — Books & Reading",
    "sourceUrl": "https://www.youtube.com/watch?v=xtG4OKU7q-M",
    "analyzedAt": "2026-12-08T05:13:42.832486Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.5,
      "cutsPerMinute": 24,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "zoom cut",
        "flicker transition",
        "digital glitch"
      ],
      "captionStyle": "italic white sans-serif, lowercase, centered bottom",
      "captionAnimation": "fade-in, dynamic text sizing based on importance",
      "effects": [
        "zoom punch-in",
        "ken burns image pans",
        "static overlay",
        "chromatic aberration glitch",
        "distorted face filter",
        "animated website scrolling"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm, interior bookshelf lighting, slightly saturated reds",
      "hookStyle": "humorous punchline with visual insert",
      "structure": [
        "hook",
        "intro",
        "thesis",
        "criticism address",
        "historical context",
        "explanation of platform",
        "counter-argument rebuttal",
        "sponsored segment",
        "nuanced critique",
        "conclusion",
        "call to action"
      ],
      "strengths": [
        "Seamless integration of B-roll and screen captures",
        "Dynamic use of punch-ins to maintain engagement",
        "High-quality audio sync with visual inserts"
      ],
      "replicate": [
        "Use distinct glitch transitions for chapter headers",
        "Keep camera framing consistent while using zoom punch-ins for emphasis",
        "Match B-roll movement speed to the pace of the narration"
      ]
    }
  },
  {
    "id": "learned-self-improvement-motivation-3CwWIiyytSQ",
    "sourceLabel": "Jay Shetty — Self-Improvement & Motivation",
    "sourceUrl": "https://www.youtube.com/watch?v=3CwWIiyytSQ",
    "analyzedAt": "2026-12-08T08:27:44.955630Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.25,
      "cutsPerMinute": 16.2,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "zoom punch-in",
        "zoom punch-out"
      ],
      "captionStyle": "bold white and yellow all-caps, bottom-center placement",
      "captionAnimation": "word-by-word highlighting with a subtle pop effect",
      "effects": [
        "dynamic punch-in for emphasis",
        "color grading for warm skin tones"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm, high-clarity studio aesthetic with soft bokeh",
      "hookStyle": "immediate counter-intuitive statement delivered with direct eye contact",
      "structure": [
        "hook",
        "repetitive proof points",
        "conceptual bridge",
        "final wisdom payoff"
      ],
      "strengths": [
        "rhythmic punch-ins that mirror the speaker's vocal emphasis",
        "high legibility of captions against the background"
      ],
      "replicate": [
        "punch-in the frame every 3-4 seconds to maintain engagement",
        "use a contrasting color like yellow to highlight the spoken word in captions",
        "center the subject and mic for a professional podcast look"
      ]
    }
  },
  {
    "id": "learned-self-improvement-motivation-Ga1sYKQ7BzA",
    "sourceLabel": "Jay Shetty — Self-Improvement & Motivation",
    "sourceUrl": "https://www.youtube.com/watch?v=Ga1sYKQ7BzA",
    "analyzedAt": "2026-12-08T05:01:40.179342Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 11.3,
      "cutsPerMinute": 5.2,
      "pacing": "slow",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in",
        "zoom punch-out",
        "ken burns slow zoom"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm, high contrast, professional studio grade",
      "hookStyle": "vocal delivery of a bold claim with a digital zoom",
      "structure": [
        "hook",
        "myth-busting sequence",
        "actionable advice",
        "personal anecdote",
        "philosophical summary",
        "cta"
      ],
      "strengths": [
        "uses framing changes to punctuate the end of sentences",
        "maintains clean visual consistency across a long monologue"
      ],
      "replicate": [
        "alternating between medium and close shots approximately every 11 seconds",
        "apply subtle digital zooms to create forward motion during monologues"
      ]
    }
  },
  {
    "id": "learned-pets-animals-VtepSb_2fCY",
    "sourceLabel": "Jiffpom — Pets & Animals",
    "sourceUrl": "https://www.youtube.com/watch?v=VtepSb_2fCY",
    "analyzedAt": "2026-12-08T06:37:02.718745Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 15,
      "cutsPerMinute": 0,
      "pacing": "slow",
      "transitions": [],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [],
      "musicSync": "off-beat",
      "colorLook": "natural indoor lighting, neutral and realistic",
      "hookStyle": "immediate visual spectacle with no text",
      "structure": [
        "hook",
        "continuous action",
        "payoff"
      ],
      "strengths": [
        "uninterrupted long take",
        "focus on the subject's unique skill"
      ],
      "replicate": [
        "use a single continuous shot for physical stunts",
        "match music mood to the playful action"
      ]
    }
  },
  {
    "id": "learned-pets-animals-XBvhlMLoFrs",
    "sourceLabel": "Jiffpom — Pets & Animals",
    "sourceUrl": "https://www.youtube.com/watch?v=XBvhlMLoFrs",
    "analyzedAt": "2026-12-08T04:38:33.169140Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.5,
      "cutsPerMinute": 24,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, vibrant, natural daylight",
      "hookStyle": "tight close-up of subject performing the main action immediately",
      "structure": [
        "hook",
        "prolonged action sequence",
        "multi-angle showcase",
        "payoff close-up"
      ],
      "strengths": [
        "maintains subject centering across all shots",
        "clear visual variety of a single action",
        "pacing mirrors the steady movement of the subject"
      ],
      "replicate": [
        "cut every 2 to 3 seconds",
        "show the same action from at least three different camera angles",
        "end the sequence with an extreme close-up of the subject"
      ]
    }
  },
  {
    "id": "learned-pets-animals-eq59IWfCCRU",
    "sourceLabel": "Jiffpom — Pets & Animals",
    "sourceUrl": "https://www.youtube.com/watch?v=eq59IWfCCRU",
    "analyzedAt": "2026-12-08T06:37:28.283319Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 7.5,
      "cutsPerMinute": 4,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [],
      "musicSync": "off-beat",
      "colorLook": "natural daylight, high clarity, standard contrast",
      "hookStyle": "immediate visual of the dog performing a unique trick",
      "structure": [
        "hook",
        "extended performance"
      ],
      "strengths": [
        "allows the viewer to see the full movement without interruption",
        "smooth tracking of the moving subject"
      ],
      "replicate": [
        "use long takes for physical stunts",
        "center framing of the subject",
        "natural lighting"
      ]
    }
  },
  {
    "id": "learned-comedy-sketch-EdYITBycizU",
    "sourceLabel": "Khaby Lame — Comedy & Sketch",
    "sourceUrl": "https://www.youtube.com/watch?v=EdYITBycizU",
    "analyzedAt": "2026-12-08T08:28:41.060489Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.5,
      "cutsPerMinute": 11.1,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [],
      "musicSync": "on-beat",
      "colorLook": "natural, high-key lighting in the second half",
      "hookStyle": "fast-paced rhythmic sequence",
      "structure": [
        "gym montage setup",
        "rhythmic action sequence",
        "extended reaction punchline"
      ],
      "strengths": [
        "excellent rhythmic timing",
        "clear visual storytelling without text or dialogue",
        "effective contrast in shot duration for comedic effect"
      ],
      "replicate": [
        "sequential comparison of high-intensity vs low-intensity actions",
        "match the rhythm of the source footage in the reaction clip",
        "use a long-take for the punchline to contrast with faster setup cuts"
      ]
    }
  },
  {
    "id": "learned-comedy-sketch-YQAweIj8lWs",
    "sourceLabel": "Khaby Lame — Comedy & Sketch",
    "sourceUrl": "https://www.youtube.com/watch?v=YQAweIj8lWs",
    "analyzedAt": "2026-12-08T08:13:16.909400Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.5,
      "cutsPerMinute": 13.7,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "digital zoom-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "natural cool tones, high contrast",
      "hookStyle": "immediate visual of a ridiculous head-mounted gadget",
      "structure": [
        "setup",
        "reaction",
        "logic reveal",
        "shrug payoff"
      ],
      "strengths": [
        "clear visual juxtaposition between segments",
        "transition from music to ambient rain sound emphasizes the reality check",
        "comedic timing on the final shrug"
      ],
      "replicate": [
        "use a hard cut between contrasting scenarios",
        "end with a slow digital zoom on the reaction",
        "eliminate background music during the reaction phase to shift tone"
      ]
    }
  },
  {
    "id": "learned-khaby-gl5IyDR9s5U",
    "sourceLabel": "Khaby Lame — Comedy & Sketch",
    "sourceUrl": "https://www.youtube.com/watch?v=gl5IyDR9s5U",
    "analyzedAt": "2026-12-08T04:29:57.017730Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 29.0,
      "cutsPerMinute": 1.03,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white all-caps on red background banner",
      "captionAnimation": "none",
      "effects": [],
      "musicSync": "off-beat",
      "colorLook": "natural, clean indoor lighting",
      "hookStyle": "static text banner at top center in the first frame",
      "structure": [
        "demonstration of over-complicated hack",
        "reaction to the hack",
        "manual step-by-step replication",
        "silent comedic punchline"
      ],
      "strengths": [
        "minimalist editing allows the performance and comedic timing to drive the video",
        "clear visual contrast between the two segments"
      ],
      "replicate": [
        "use a single hard cut to transition between scenes",
        "apply a static bold text banner for the hook",
        "utilize long takes for physical comedy segments"
      ]
    }
  },
  {
    "id": "learned-science-fun-facts-xoxhDk-hwuo",
    "sourceLabel": "Mark Rober — Science & Fun Facts",
    "sourceUrl": "https://www.youtube.com/watch?v=xoxhDk-hwuo",
    "analyzedAt": "2026-12-08T04:53:59.546707Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.5,
      "cutsPerMinute": 24,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "rewind glitch",
        "split-screen",
        "fades"
      ],
      "captionStyle": "white sans-serif dialogue captions, small white labels for technical components",
      "captionAnimation": "static pop-in",
      "effects": [
        "split-screen grid",
        "slow motion",
        "digital rewind effect",
        "red circle overlays",
        "ken burns zoom on photos",
        "night vision"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, natural, high-saturation workshop footage juxtaposed with raw security and phone camera footage",
      "hookStyle": "immediate high-stakes action followed by a 4-camera split-screen payoff and a literal rewind to the beginning",
      "structure": [
        "hook",
        "backstory",
        "prototyping/design",
        "engineering deep dive",
        "setup",
        "payoff montage",
        "lesson/conclusion"
      ],
      "strengths": [
        "uses multi-angle split screens to show different perspectives of a single moment",
        "effective use of visual aids like red circles to draw attention in wide security shots",
        "seamless transition from backstory into technical build"
      ],
      "replicate": [
        "use a 'rewind' transition to bridge a hook with the chronological beginning",
        "employ a 4-way split screen for multi-camera synchronized action",
        "label internal components with floating text to explain engineering details without stopping the flow"
      ]
    }
  },
  {
    "id": "learned-science-fun-facts-JqVtNEQJQaY",
    "sourceLabel": "Mark Rober — Science & Fun Facts",
    "sourceUrl": "https://www.youtube.com/watch?v=JqVtNEQJQaY",
    "analyzedAt": "2026-12-09T08:13:42.024514Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.25,
      "cutsPerMinute": 48,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "Emoji scoreboard with large bold numbers in red/blue boxes",
      "captionAnimation": "static overlay with pop-in effect",
      "effects": [
        "red tracking arrow",
        "on-screen score graphics",
        "zoom punch-in"
      ],
      "musicSync": "on-beat",
      "colorLook": "vibrant, high contrast, saturated blues and yellows",
      "hookStyle": "Immediate action shot of a great white shark biting a yellow dry bag",
      "structure": [
        "action hook",
        "verbal setup",
        "initial loss/score update",
        "high-intensity battle montage",
        "payoff and final score"
      ],
      "strengths": [
        "dynamic perspective switching between handheld and drone",
        "rapid editing maintains high energy",
        "clear gamification through scoreboard overlays"
      ],
      "replicate": [
        "start with an extreme close-up of the main action",
        "maintain an average shot length of under 1.5 seconds",
        "use drone overheads to provide spatial context during action"
      ]
    }
  },
  {
    "id": "learned-science-fun-facts-AzNj9WTq_aY",
    "sourceLabel": "Mark Rober — Science & Fun Facts",
    "sourceUrl": "https://www.youtube.com/watch?v=AzNj9WTq_aY",
    "analyzedAt": "2026-12-09T08:28:43.248245Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.2,
      "cutsPerMinute": 50.0,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "digital overlays (X and O markers)",
        "color-coded frame highlights",
        "zoom punch-ins",
        "audio-synced impact graphics"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, studio-lit, high vibrance",
      "hookStyle": "immediate verbal setup of rules and stakes within 3 seconds",
      "structure": [
        "hook and rules",
        "alternating gameplay shots",
        "high-tension climax",
        "winning payoff",
        "punishment payoff"
      ],
      "strengths": [
        "extremely tight editing during the game montage",
        "clear visual feedback for game progress using graphics",
        "excellent use of reaction shots to heighten competition"
      ],
      "replicate": [
        "use 1-second cut rhythms during competitive sequences",
        "sync impact sound effects to digital visual markers",
        "film close-ups of the goal and wide shots of players for variety",
        "keep the hook under 4 seconds"
      ]
    }
  },
  {
    "id": "learned-dating-relationships-XuRIk-t_sLo",
    "sourceLabel": "Matthew Hussey — Dating & Relationships",
    "sourceUrl": "https://www.youtube.com/watch?v=XuRIk-t_sLo",
    "analyzedAt": "2026-12-08T08:25:53.080199Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 5.2,
      "cutsPerMinute": 9.23,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white sans-serif font, sentence case, centered at bottom",
      "captionAnimation": "text appears phrase by phrase without animation",
      "effects": [
        "zoom punch-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "warm, natural studio lighting with soft shadows",
      "hookStyle": "direct address bold claim",
      "structure": [
        "hook",
        "defining characteristics",
        "counter-point comparison",
        "concluding insight"
      ],
      "strengths": [
        "subtle zoom-ins maintain focus on key emotional shifts",
        "clean and distraction-free background",
        "highly legible captions"
      ],
      "replicate": [
        "use zoom punch-ins at 0:04 and 0:17 to emphasize key definitions",
        "place captions in the bottom third of the frame",
        "maintain a consistent 5-second average shot length for a conversational feel"
      ]
    }
  },
  {
    "id": "learned-dating-relationships-_RPT8lZbRJQ",
    "sourceLabel": "Matthew Hussey — Dating & Relationships",
    "sourceUrl": "https://www.youtube.com/watch?v=_RPT8lZbRJQ",
    "analyzedAt": "2026-12-08T08:22:25.416078Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 5.67,
      "cutsPerMinute": 7.06,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white sans-serif, sentence case, centered in the lower third",
      "captionAnimation": "phrases appear instantly in sync with speech",
      "effects": [
        "split-screen layout"
      ],
      "musicSync": "off-beat",
      "colorLook": "clean, professional podcast grade, natural skin tones, bright neutral lighting",
      "hookStyle": "immediate request for repetition highlights importance of the upcoming message",
      "structure": [
        "reaction hook",
        "core advice",
        "value proposition"
      ],
      "strengths": [
        "split-screen maintains connection between speaker and listener",
        "minimalist edit focuses on message content"
      ],
      "replicate": [
        "use split-screen for conversational podcast clips",
        "keep cuts infrequent for serious or reflective advice",
        "place captions in the lower third"
      ]
    }
  },
  {
    "id": "learned-dating-relationships-tIw1G-C-Iww",
    "sourceLabel": "Matthew Hussey — Dating & Relationships",
    "sourceUrl": "https://www.youtube.com/watch?v=tIw1G-C-Iww",
    "analyzedAt": "2026-12-08T05:00:27.052634Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.9,
      "cutsPerMinute": 31,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "zoom cut",
        "crossfade"
      ],
      "captionStyle": "serif font for title cards, bold serif for floating text, speech bubbles",
      "captionAnimation": "fade in, slide in, scale pop",
      "effects": [
        "digital zoom punch-in",
        "stock footage overlays",
        "2D character animation overlays",
        "screen-recorded UI simulation",
        "dynamic split-screen"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm studio tones, bright and clear, high contrast",
      "hookStyle": "bold direct statement to camera",
      "structure": [
        "hook",
        "thematic introduction",
        "step-by-step educational points"
      ],
      "strengths": [
        "seamless blending of live action and stock footage",
        "rhythmic pace matches speech",
        "high-quality motion graphics"
      ],
      "replicate": [
        "cut every 2 seconds",
        "use digital zoom to punctuate key words",
        "use visual metaphors (graphics/B-roll) for abstract concepts"
      ]
    }
  },
  {
    "id": "learned-travel-destinations-bUqeZPpjIb0",
    "sourceLabel": "Murad Osmann — Travel & Destinations",
    "sourceUrl": "https://www.youtube.com/watch?v=bUqeZPpjIb0",
    "analyzedAt": "2026-12-08T08:12:48.534607Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.9,
      "cutsPerMinute": 31.5,
      "pacing": "fast",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "stop-motion style montage",
        "rhythmic repetition"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, high contrast, bright natural sunlight",
      "hookStyle": "POV hand-grab 'follow me' perspective walking into a scenic vista",
      "structure": [
        "hook",
        "rhythmic movement montage",
        "rhythmic pose buildup"
      ],
      "strengths": [
        "cuts are perfectly timed to the vocal chant",
        "maintains consistent framing of the subject despite changing backgrounds"
      ],
      "replicate": [
        "cut every 1.4 to 2.8 seconds in sync with audio",
        "use a POV hand-grab to establish the hook",
        "cycle through similar poses in different locations to create a stop-motion effect"
      ]
    }
  },
  {
    "id": "learned-travel-destinations-lwReWlXl2Eo",
    "sourceLabel": "Murad Osmann — Travel & Destinations",
    "sourceUrl": "https://www.youtube.com/watch?v=lwReWlXl2Eo",
    "analyzedAt": "2026-12-08T04:40:40.521751Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.3,
      "cutsPerMinute": 45,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "match cut",
        "jump cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "drone aerials",
        "slow motion",
        "speed ramping",
        "underwater cinematography"
      ],
      "musicSync": "on-beat",
      "colorLook": "vibrant, high saturation, warm golden hour tones",
      "hookStyle": "atmospheric wide aerial through clouds",
      "structure": [
        "atmospheric intro",
        "cultural immersion",
        "leisure and lifestyle",
        "ocean adventures",
        "signature follow-me-to sequence",
        "grand landscape finale"
      ],
      "strengths": [
        "exceptional synchronization with the percussion",
        "dynamic range of camera angles from extreme wide to close-up",
        "fluid movement between shots using match-cutting"
      ],
      "replicate": [
        "maintain average shot lengths under 1.5 seconds for high energy",
        "sync every visual transition to musical snare or bass hits",
        "incorporate POV leading shots to create a sense of being part of the journey"
      ]
    }
  },
  {
    "id": "learned-travel-destinations-o4q_QBdUxW0",
    "sourceLabel": "Murad Osmann — Travel & Destinations",
    "sourceUrl": "https://www.youtube.com/watch?v=o4q_QBdUxW0",
    "analyzedAt": "2026-12-08T06:36:38.475489Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.8,
      "cutsPerMinute": 17.1,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "slow motion",
        "handheld camera movement"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, high contrast, saturated oranges and blues",
      "hookStyle": "iconic POV hand-holding 'follow me' shot",
      "structure": [
        "hook",
        "environment exploration",
        "dynamic posing",
        "resolution"
      ],
      "strengths": [
        "iconic and consistent perspective",
        "vibrant color grading",
        "smooth slow-motion movement"
      ],
      "replicate": [
        "use the 'follow me' hand-hold perspective",
        "cut consistently every 2 seconds",
        "utilize high-contrast warm and cool color separation"
      ]
    }
  },
  {
    "id": "learned-food-quick-recipes-8nlWfe0Ja7k",
    "sourceLabel": "Nick DiGiovanni — Food & Quick Recipes",
    "sourceUrl": "https://www.youtube.com/watch?v=8nlWfe0Ja7k",
    "analyzedAt": "2026-12-08T08:26:53.226465Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.0,
      "cutsPerMinute": 60,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "bold colored numbers for statistics, emoji-style icons for progress tracking at top",
      "captionAnimation": "numbers pop in centered",
      "effects": [
        "pixelation blur for suspense",
        "on-screen progress bar",
        "fast-motion cutting shots"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, warm, high saturation, professional studio lighting",
      "hookStyle": "immediate visual challenge with a direct question",
      "structure": [
        "hook",
        "progressive trials with increasing difficulty",
        "climax with suspense blur",
        "payoff"
      ],
      "strengths": [
        "high-speed narrative keeps viewer engaged",
        "perfect synchronization between sound effects and cuts",
        "visual tracking of progress provides clear structure"
      ],
      "replicate": [
        "use a top-of-screen icon row to track segment progress",
        "cut exactly on every major action sound effect",
        "pixelate the final result for one second to build tension"
      ]
    }
  },
  {
    "id": "learned-food-quick-recipes-wfTISOEGVqQ",
    "sourceLabel": "Nick DiGiovanni — Food & Quick Recipes",
    "sourceUrl": "https://www.youtube.com/watch?v=wfTISOEGVqQ",
    "analyzedAt": "2026-12-08T04:39:01.449073Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.2,
      "cutsPerMinute": 50,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "zoom punch-in"
      ],
      "captionStyle": "bold white text with black outline, progress-bar icons at the top",
      "captionAnimation": "words pop in with sound effects",
      "effects": [
        "zoom punch-ins",
        "overlay graphics",
        "motion-tracked progress icons",
        "sound effects sync"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, warm, high saturation, clean studio lighting",
      "hookStyle": "direct address to camera with an immediate challenge visual",
      "structure": [
        "1-second test",
        "1-minute test",
        "10-minute test with sauce promotion",
        "1-hour test payoff"
      ],
      "strengths": [
        "hyper-fast pacing keeps attention high",
        "audio-visual synergy with crunch sounds and cuts",
        "clear visual goal tracking via progress icons"
      ],
      "replicate": [
        "keep shot length under 1.5 seconds",
        "use a top-of-screen progress bar or icons",
        "punch-in for reactions or detail shots",
        "match heavy sound effects to every action"
      ]
    }
  },
  {
    "id": "learned-food-quick-recipes-mJEv9rk5Uqw",
    "sourceLabel": "Nick DiGiovanni — Food & Quick Recipes",
    "sourceUrl": "https://www.youtube.com/watch?v=mJEv9rk5Uqw",
    "analyzedAt": "2026-12-09T08:25:58.615738Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.4,
      "cutsPerMinute": 42.2,
      "pacing": "fast",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in",
        "flag progress bar overlay",
        "sound effect synchronization"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, vibrant, and high contrast",
      "hookStyle": "Novelty food visual combined with immediate consumption",
      "structure": [
        "hook",
        "vietnamese street food",
        "japanese street food",
        "italian street food",
        "turkish street food",
        "indian street food"
      ],
      "strengths": [
        "highly dynamic pacing",
        "seamless transitions between varied global locations",
        "strong audio-visual cohesion"
      ],
      "replicate": [
        "maintain average shot length under 1.5 seconds",
        "use flag overlays to track video progress",
        "cut on-beat to an upbeat background track"
      ]
    }
  },
  {
    "id": "learned-luxury-wealth-display-4dewVn5ggq0",
    "sourceLabel": "Olivia Palermo — Luxury & Wealth Display",
    "sourceUrl": "https://www.youtube.com/watch?v=4dewVn5ggq0",
    "analyzedAt": "2026-12-08T04:42:34.871361Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.2,
      "cutsPerMinute": 18.7,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "blur pan",
        "fade to black"
      ],
      "captionStyle": "white sans-serif subtitles at the bottom; static white sans-serif title text at the top",
      "captionAnimation": "none",
      "effects": [
        "B&W filter",
        "mirror effect",
        "split screen",
        "motion blur transition"
      ],
      "musicSync": "off-beat",
      "colorLook": "polished, high-contrast, natural and vibrant skin tones",
      "hookStyle": "direct address to camera combined with a central text overlay",
      "structure": [
        "hook",
        "biography",
        "career breakthrough",
        "fashion style analysis",
        "entrepreneurship",
        "personal life",
        "legacy",
        "outro"
      ],
      "strengths": [
        "excellent use of varied archival B-roll",
        "logical narrative progression",
        "consistent branding with top-screen text"
      ],
      "replicate": [
        "use hard cuts every 3 seconds for a medium pace",
        "maintain a static branding title at the top throughout",
        "incorporate B&W filters for specific aesthetic shifts",
        "use split screens during the call to action"
      ]
    }
  },
  {
    "id": "learned-luxury-wealth-display-MrgTfzp51Sw",
    "sourceLabel": "Olivia Palermo — Luxury & Wealth Display",
    "sourceUrl": "https://www.youtube.com/watch?v=MrgTfzp51Sw",
    "analyzedAt": "2026-12-08T06:37:55.177672Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 0.9,
      "cutsPerMinute": 64,
      "pacing": "fast",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "Bold sans-serif paired with elegant serif font, high-contrast black and white, centered",
      "captionAnimation": "none",
      "effects": [
        "black and white color grade",
        "slow motion"
      ],
      "musicSync": "on-beat",
      "colorLook": "High-contrast black and white with clean whites and deep blacks",
      "hookStyle": "Immediate subject reveal with large centered text overlay",
      "structure": [
        "branding hook",
        "fashion montage",
        "logo outro"
      ],
      "strengths": [
        "impeccable timing of cuts to the rhythmic drum track",
        "consistent minimalist aesthetic through monochrome grading"
      ],
      "replicate": [
        "Maintain an average shot duration of 0.9 seconds",
        "Sync every visual cut to the audio beat",
        "Use high-contrast black and white filters for luxury branding"
      ]
    }
  },
  {
    "id": "learned-technology-ai-tools-vBag4KrnxS0",
    "sourceLabel": "Parker Prompts — Technology & AI Tools",
    "sourceUrl": "https://www.youtube.com/watch?v=vBag4KrnxS0",
    "analyzedAt": "2026-12-08T04:53:14.260404Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 4.5,
      "cutsPerMinute": 13.3,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "digital slide",
        "smooth zoom"
      ],
      "captionStyle": "Bold white sans-serif with yellow highlights for keywords and purple backgrounds",
      "captionAnimation": "pop-in, subtle floating movement, and word-by-word highlighting",
      "effects": [
        "circular host face-cam overlay",
        "zoom punch-in",
        "UI spotlight highlights",
        "motion graphics comparison charts"
      ],
      "musicSync": "off-beat",
      "colorLook": "Warm studio lighting, high contrast, vibrant saturated colors",
      "hookStyle": "Direct question addressing a specific pain point followed by social proof",
      "structure": [
        "hook",
        "social proof",
        "tool demo 1",
        "tool demo 2",
        "tool demo 3",
        "tool demo 4",
        "tool demo 5",
        "conclusion and CTA"
      ],
      "strengths": [
        "highly legible text overlays for technical terms",
        "effective use of screen real estate using host bubble over UI",
        "logical flow from problem identification to solution demonstration"
      ],
      "replicate": [
        "place the host in a circular bubble at the corner of screen recordings",
        "highlight specific lines of code or text visually while narrating them",
        "use a 'social proof' segment immediately following the hook to build authority"
      ]
    }
  },
  {
    "id": "learned-real-estate-IUqWqi6kmNo",
    "sourceLabel": "Ryan Serhant — Real Estate",
    "sourceUrl": "https://www.youtube.com/watch?v=IUqWqi6kmNo",
    "analyzedAt": "2026-12-08T05:11:26.525013Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 7.1,
      "cutsPerMinute": 8.4,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "crossfade",
        "whip pan",
        "sliding panel"
      ],
      "captionStyle": "clean white sans-serif, uppercase titles, side-aligned informational blocks",
      "captionAnimation": "fade in",
      "effects": [
        "slow zoom",
        "zoom punch-in",
        "split-screen grid",
        "before-after overlays",
        "drone aerials"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, high-end commercial, warm wood tones, natural light",
      "hookStyle": "teasing a unique home feature followed by a cinematic drone title sequence",
      "structure": [
        "feature tease",
        "drone title sequence",
        "exterior entry",
        "main floor tour",
        "construction history beats",
        "upper floor tours",
        "rooftop finale",
        "credits"
      ],
      "strengths": [
        "highly dynamic use of b-roll",
        "compelling side-by-side construction comparisons",
        "smooth transitions between professional and vlog-style cameras"
      ],
      "replicate": [
        "use top-down shots for room transitions",
        "integrate construction progress clips with current tour",
        "employ a grid-style montage for summary segments"
      ]
    }
  },
  {
    "id": "learned-real-estate-n8RmLhV1zIc",
    "sourceLabel": "Ryan Serhant — Real Estate",
    "sourceUrl": "https://www.youtube.com/watch?v=n8RmLhV1zIc",
    "analyzedAt": "2026-12-09T08:27:04.792619Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.85,
      "cutsPerMinute": 32,
      "pacing": "fast",
      "transitions": [
        "hard cut",
        "hand over lens",
        "whip pan"
      ],
      "captionStyle": "bold white all-caps stacked top-centered",
      "captionAnimation": "none",
      "effects": [
        "speed ramping",
        "smooth tracking shots",
        "camera following subject"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, airy, high-end luxury, clean whites",
      "hookStyle": "scenic rooftop view with large static text overlay",
      "structure": [
        "exterior rooftop hook",
        "descending entry",
        "living space montage",
        "kitchen sequence",
        "bedroom reveal",
        "closing hero shot"
      ],
      "strengths": [
        "seamless transitions between rooms",
        "energetic camera work matching subject pace",
        "consistent branding through static header"
      ],
      "replicate": [
        "average shot length under 2 seconds",
        "use a hand-cover-lens transition to change locations",
        "keep property specs visible at the top of the frame for the entire duration"
      ]
    }
  },
  {
    "id": "learned-home-interior-diy-BT2ARyMGTPY",
    "sourceLabel": "Shea McGee — Home & Interior / DIY",
    "sourceUrl": "https://www.youtube.com/watch?v=BT2ARyMGTPY",
    "analyzedAt": "2026-12-08T05:06:42.253791Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.6,
      "cutsPerMinute": 16.7,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "crossfade"
      ],
      "captionStyle": "Elegant serif text for tips, small numbering 'No. 01' above, white minimalist product info cards with item illustrations",
      "captionAnimation": "gentle fade in",
      "effects": [
        "ken burns slow zoom",
        "split-screen",
        "before and after comparisons",
        "on-screen product graphic cards"
      ],
      "musicSync": "off-beat",
      "colorLook": "bright, airy, high-key, warm neutral palette, polished interior aesthetic",
      "hookStyle": "direct address to camera with host introducing the home makeover project followed by a fast-paced B-roll montage",
      "structure": [
        "hook",
        "backstory",
        "before and after reveal",
        "entryway walkthrough with tips",
        "living room walkthrough with tips",
        "outro"
      ],
      "strengths": [
        "seamless integration of archived construction footage",
        "high-quality B-roll usage to illustrate specific design points",
        "educational tip overlays provide value to the viewer"
      ],
      "replicate": [
        "use elegant serif typography for educational tip overlays",
        "utilize slow pans and zooms on static images to maintain visual energy",
        "crossfade between 'before' photos and 'after' footage to highlight changes",
        "insert clean product information cards when specific furniture is mentioned"
      ]
    }
  },
  {
    "id": "learned-home-interior-diy-QkFI-NDnRak",
    "sourceLabel": "Shea McGee — Home & Interior / DIY",
    "sourceUrl": "https://www.youtube.com/watch?v=QkFI-NDnRak",
    "analyzedAt": "2026-12-08T08:21:21.440194Z",
    "model": "gemini-3.1-flash-lite",
    "patterns": {
      "avgShotLengthSec": 1.5,
      "cutsPerMinute": 40,
      "pacing": "fast",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "zoom punch-in"
      ],
      "musicSync": "off-beat",
      "colorLook": "bright, natural, high exposure",
      "hookStyle": "talking head with immediate context",
      "structure": [
        "hook",
        "bts montage",
        "project update",
        "closing"
      ],
      "strengths": [
        "dynamic pacing",
        "varied shot framing",
        "clear storytelling"
      ],
      "replicate": [
        "1.5s avg shot length",
        "use zoom punch-in to emphasize speaker",
        "intercut talking head with b-roll"
      ]
    }
  },
  {
    "id": "learned-home-interior-diy-vst1ykg6HYE",
    "sourceLabel": "Shea McGee — Home & Interior / DIY",
    "sourceUrl": "https://www.youtube.com/watch?v=vst1ykg6HYE",
    "analyzedAt": "2026-12-08T08:21:54.417251Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 1.07,
      "cutsPerMinute": 56.25,
      "pacing": "fast",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [
        "ken burns slow zoom",
        "zoom punch-in"
      ],
      "musicSync": "on-beat",
      "colorLook": "warm, bright, high-end interior lighting",
      "hookStyle": "direct address followed by rapid-fire B-roll montage",
      "structure": [
        "introduction hook",
        "behind-the-scenes preparation",
        "final reveal montage"
      ],
      "strengths": [
        "dynamic pacing keeps the viewer engaged",
        "seamless integration of talking head and B-roll",
        "cuts land perfectly on musical shifts"
      ],
      "replicate": [
        "cut every 1.1 seconds for high-energy montages",
        "use zoom punch-ins on the subject to emphasize key phrases",
        "apply a slow Ken Burns zoom to static interior shots to maintain visual momentum"
      ]
    }
  },
  {
    "id": "learned-business-entrepreneurship-yUNoJ32eLBc",
    "sourceLabel": "Steven Bartlett — Business & Entrepreneurship",
    "sourceUrl": "https://www.youtube.com/watch?v=yUNoJ32eLBc",
    "analyzedAt": "2026-12-08T05:31:35.384601Z",
    "model": "gemini-3.1-flash-lite",
    "patterns": {
      "avgShotLengthSec": 8.1,
      "cutsPerMinute": 7.4,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white and red all-caps, mid-screen text, varied words per screen",
      "captionAnimation": "static display with occasional zoom effect",
      "effects": [
        "zoom punch-in",
        "ken burns slow zoom"
      ],
      "musicSync": "off-beat",
      "colorLook": "high contrast, cold studio lighting",
      "hookStyle": "bold on-screen text with the guest speaking immediately",
      "structure": [
        "hook",
        "interview questions",
        "storytelling",
        "product promotion",
        "outro"
      ],
      "strengths": [
        "clear audio and focus on subject matter",
        "well-paced long-form interview",
        "contextual on-screen graphics to support the narrative"
      ],
      "replicate": [
        "use on-screen captions to emphasize key points in the guest's speech",
        "use subtle zoom punch-ins to break up long static shots"
      ]
    }
  },
  {
    "id": "learned-cars-automotive-6mdwWB9shMM",
    "sourceLabel": "Supercar Blondie — Cars & Automotive",
    "sourceUrl": "https://www.youtube.com/watch?v=6mdwWB9shMM",
    "analyzedAt": "2026-12-08T04:57:18.598715Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 5.9,
      "cutsPerMinute": 10.1,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "light leak",
        "digital slide"
      ],
      "captionStyle": "white sans-serif callouts with geometric lines for technical specs, minimalist Instagram tags in bottom right",
      "captionAnimation": "social tags pop in, technical callouts use line drawing and fade-in animations",
      "effects": [
        "picture-in-picture comparisons",
        "3D render overlays",
        "zoom punch-ins",
        "fast-cut cinematic montages",
        "motion graphics callouts"
      ],
      "musicSync": "on-beat",
      "colorLook": "bright, vibrant natural lighting with high clarity and warm saturation",
      "hookStyle": "direct address to camera with high-energy verbal announcement and a physical reveal of the car",
      "structure": [
        "hook",
        "the big reveal",
        "personal history and storytelling",
        "technical feature walkaround",
        "brand and engine specs",
        "price reveal",
        "outro and call to action"
      ],
      "strengths": [
        "seamless transitions between live vlog and 3D animations",
        "excellent use of historical b-roll to build emotional connection",
        "rhythmic editing in cinematic breaks maintains viewer energy"
      ],
      "replicate": [
        "use geometric line callouts for technical specifications as seen at 3:18",
        "break up long dialogue sections with 10-second high-energy montages",
        "incorporate archival photos and footage for narrative depth"
      ]
    }
  },
  {
    "id": "learned-cars-automotive-O-vccak2uzQ",
    "sourceLabel": "Supercar Blondie — Cars & Automotive",
    "sourceUrl": "https://www.youtube.com/watch?v=O-vccak2uzQ",
    "analyzedAt": "2026-12-08T08:26:19.850605Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 7.67,
      "cutsPerMinute": 5.22,
      "pacing": "slow",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "",
      "captionAnimation": "",
      "effects": [],
      "musicSync": "off-beat",
      "colorLook": "Natural, cool, overcast winter tones",
      "hookStyle": "Loud engine roar and immediate snow-throwing action",
      "structure": [
        "Hook: Close-up snow revving",
        "Transition: Driving through snowy terrain",
        "Payoff: Final engine revving and snow spray"
      ],
      "strengths": [
        "Immersive natural sound design from engine",
        "Continuous shots allow the action to feel authentic"
      ],
      "replicate": [
        "Prioritize high-quality ambient engine sound",
        "Use long takes for high-impact physical actions",
        "Keep editing simple with hard cuts between distinct locations"
      ]
    }
  },
  {
    "id": "learned-cars-automotive-fZgEzDiR2qE",
    "sourceLabel": "Supercar Blondie — Cars & Automotive",
    "sourceUrl": "https://www.youtube.com/watch?v=fZgEzDiR2qE",
    "analyzedAt": "2026-12-09T08:14:06.655960Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.8,
      "cutsPerMinute": 13.5,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold white sans-serif with a black drop shadow, bottom-centered",
      "captionAnimation": "words appear in phrases synced with voiceover",
      "effects": [
        "ken burns slow zoom",
        "mechanical motion emphasis"
      ],
      "musicSync": "off-beat",
      "colorLook": "natural and vibrant with high contrast, emphasizes the blue of the car",
      "hookStyle": "visual curiosity of a large trunk opening paired with a historical claim",
      "structure": [
        "hook",
        "model identification",
        "mechanical demonstration",
        "historical context",
        "rarity and current valuation"
      ],
      "strengths": [
        "smooth visual flow matching the mechanical roof movement",
        "clear and concise historical facts",
        "uncluttered frame focus"
      ],
      "replicate": [
        "use an average shot length of 3.8 seconds",
        "center captions at the bottom of the screen",
        "showcase a unique mechanical feature from multiple angles during the explanation"
      ]
    }
  },
  {
    "id": "learned-personal-finance-investing-hSwS0KUmN0I",
    "sourceLabel": "Vivian Tu — Personal Finance & Investing",
    "sourceUrl": "https://www.youtube.com/watch?v=hSwS0KUmN0I",
    "analyzedAt": "2026-12-08T05:08:21.863268Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 2.8,
      "cutsPerMinute": 21.6,
      "pacing": "medium",
      "transitions": [
        "hard cut",
        "zoom cut"
      ],
      "captionStyle": "bold sans-serif lesson numbers, branded lower thirds, yellow and blue ad text",
      "captionAnimation": "pop-in",
      "effects": [
        "zoom punch-in",
        "lower third titles",
        "branded graphic overlays"
      ],
      "musicSync": "on-beat",
      "colorLook": "vibrant and warm with studio lighting and high saturation",
      "hookStyle": "rapid-fire montage of key quotes and takeaways",
      "structure": [
        "hook montage",
        "brand intro",
        "mid-roll advertisement",
        "vox media transition",
        "host introduction",
        "32-point listicle",
        "outro/cta"
      ],
      "strengths": [
        "energetic intro keeps retention high",
        "clear numbered signposting for a long list",
        "punch-ins effectively emphasize verbal points"
      ],
      "replicate": [
        "use zoom punch-ins for verbal emphasis every 5-10 seconds",
        "create a high-intensity quote montage as the hook",
        "apply consistent numbered overlays for list-based content"
      ]
    }
  },
  {
    "id": "learned-personal-finance-investing-WctCImE-5rk",
    "sourceLabel": "Vivian Tu — Personal Finance & Investing",
    "sourceUrl": "https://www.youtube.com/watch?v=WctCImE-5rk",
    "analyzedAt": "2026-12-09T08:28:03.120085Z",
    "model": "gemini-3-flash-preview",
    "patterns": {
      "avgShotLengthSec": 3.68,
      "cutsPerMinute": 14.8,
      "pacing": "medium",
      "transitions": [
        "hard cut"
      ],
      "captionStyle": "bold yellow serif font with black drop shadow, centered bottom-third",
      "captionAnimation": "phrases pop in and out synchronized with dialogue",
      "effects": [
        "zoom punch-ins",
        "relevant stock footage overlays",
        "static end card graphic"
      ],
      "musicSync": "off-beat",
      "colorLook": "vibrant studio lighting with high contrast and saturated greens",
      "hookStyle": "immediate verbal delivery of a numbered tip with a persistent title caption",
      "structure": [
        "hook",
        "instructional context",
        "b-roll demonstration",
        "psychological reasoning",
        "outro/cta"
      ],
      "strengths": [
        "efficient use of short b-roll to maintain visual interest",
        "clear and distinct font choice for readability"
      ],
      "replicate": [
        "use yellow serif font for high-contrast captions",
        "insert b-roll for approximately 1 second every 6-8 seconds",
        "use zoom punch-ins to emphasize key phrases"
      ]
    }
  }
];
