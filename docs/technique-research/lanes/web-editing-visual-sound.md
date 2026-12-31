# ProofCut Technique Research — Editing / Visual / Sound / Captions (Web Lane)

Date found: 2026-12-12
Scope: Concrete, buildable techniques for ProofCut reels (script, voice, captions, clips, BGM, memes; human approval; 1080x1920 export QA), across niches.
Excluded per brief: rapid numbered-list format and typography type scale — not re-added.
Method: `browser.search` queries, then `browser.open` on selected returned links (QuickReel, DEV safe zones, Monty talking-head guide, Igly beat-sync). Metrics below are only those returned by search/open tools, attributed to their source; treat vendor/secondary stats as directional, not ProofCut-proven.
Status for all entries: new

---

## 1. Per-word vs per-phrase caption reveal decision rule
- **Category:** Caption animation/design
- **Source:** QuickReel, web/blog, https://quickreel.io/blog/word-by-word-animated-captions , date found 2026-12-12. Metrics returned: ~75% muted viewing (Verizon Media/Sharethrough 2017, cited on page); page published 2026-11-15.
- **What it does:** Chooses reveal granularity from speech type, not trend: single-word firing for fast/punchy lines, 2–4 word chunks with in-chunk highlight for explanatory/story lines, whole-line when the visual already carries attention. Concentrates motion in the hook and eases off after, because uniform bounce for a full minute becomes visual static.
- **Concrete ProofCut application:** Add a per-scene `captionReveal: per-word | per-phrase | static` decision in the script/voice stage (pace + niche + scene purpose), defaulting explainers/finance to per-phrase and comedy/hot-take hooks to per-word. QA flag: per-word used on slow explanatory scene, or identical animation intensity across >30s.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 2. One-highlight rule + timing-offset and reading-rate guards
- **Category:** Caption animation/design
- **Source:** AutoCaptions.video, web/blog, https://www.autocaptions.video/blog/word-by-word-animated-captions , date found 2026-12-12. Metrics returned: BBC subtitle guidance cited as 160–180 wpm, roughly 0.3s/word minimum.
- **What it does:** Keeps exactly one active-word treatment (colour, scale, or box — not stacked), lights the word on its syllable rather than a beat late, and widens chunks when fast speech would break minimum reading time. Also notes ASS karaoke tags can carry the highlight timing.
- **Concrete ProofCut application:** Caption style schema enforces a single `highlightMode`; export QA checks (a) highlight start vs word timestamp drift, (b) words-per-caption and minimum on-screen duration, auto-widening to 2–3 word chunks under fast TTS. Human approval preview shows drift warnings per line.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 3. Universal cross-post safe box + preview overlay QA
- **Category:** Safe-zone layout
- **Source:** AI Video GT / DEV Community, web, https://dev.to/aivideogt/draw-tiktok-reels-and-shorts-safe-zones-over-a-with-a-few-lines-of-css-1c4b , date found 2026-12-12. Metrics returned: TikTok top 240px/bottom 660px/left-right 120px at 1080x1920; Reels 14% top, 35% bottom, 6% sides; Shorts 288px top, 672px bottom, 48px left, 192px right; combined approx. 15% top, 35% bottom, 11% left, 18% right plus lower-right button column.
- **What it does:** Draws platform UI occlusion as a tinted overlay over the 9:16 preview using published ad-template margins, with a combined preset for one master posted everywhere. Numbers live in one config place because interfaces change.
- **Concrete ProofCut application:** Single `SAFE_ZONES` config (reels/tiktok/shorts/all) driving (a) caption/hook/meme placement constraints in generation, (b) a toggleable overlay in approval preview, and (c) export QA that fails/warns when text bounding boxes intersect unsafe zones, especially lower-right.
- **Effort:** S
- **Priority:** High
- **Status:** new

## 4. Caption contrast treatment hierarchy (box > stroke > shadow)
- **Category:** Typography beyond type scale / visual hierarchy
- **Source:** Blitzcut, web/blog, https://blitzcutai.com/blog/how-to-make-captions-look-professional , date found 2026-12-12. Metrics returned: WCAG 4.5:1 AA / 7:1 AAA contrast cited; white-on-black 21:1 cited.
- **What it does:** Treats legibility as a background-independence problem: plain coloured text disappears on bright/busy footage, so a background box is most reliable, then a solid stroke, then shadow. Base text stays high-contrast (white/yellow); brand colour is reserved for accents.
- **Concrete ProofCut application:** Caption presets ship only with a guaranteed treatment; QA samples the frame behind each caption (bright sky, white wall, busy stock) and estimates contrast, auto-escalating stroke→box when it would fail. Niche accent colours apply to the active word only, never the whole line.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 5. Kinetic emphasis rationing: one staged word, not full-script theatre
- **Category:** Typography beyond type scale
- **Source:** Motiongist, web/guide, https://motiongist.com/guides/kinetic-typography-explained , date found 2026-12-12.
- **What it does:** Separates three layers — word captions for comprehension, one or two staged key words mid-frame for emphasis, and a diagram/number for explanation. Emphasis (colour, weight, box, shake, entry direction) works only when rare: at most one emphasised word per sentence, and not every sentence; entry direction can carry meaning (rise=growth, drop=consequence, opposing slides=comparison).
- **Concrete ProofCut application:** Script stage tags ≤1 `emphasisWord` per sentence with a reason (number, verdict, contrast); renderer stages it separately from captions. QA warns when emphasis density exceeds the ration or when full script is rendered as big moving text.
- **Effort:** M
- **Priority:** Medium
- **Status:** new

## 6. ASS kinetic caption templates (word-grow, pop, elastic, shake)
- **Category:** Caption animation/design
- **Source:** agskills.dev / JosiahSiegel ffmpeg-kinetic-captions, web/skill index, https://www.agskills.dev/JosiahSiegel/claude-plugin-marketplace/ffmpeg-kinetic-captions , date found 2026-12-12. Metrics returned: repo stars 67, forks 12 (as returned); example durations 150–400ms for pop/grow/elastic/shake effects. A retention claim on the page was not independently verified — do not quote it as fact.
- **What it does:** Implements karaoke highlight plus scale animation in ASS subtitle tags, with distinct timing units for karaoke duration vs transform milliseconds — a common source of highlight/voice drift. Provides ready effect shapes (grow-and-settle, overshoot pop, elastic, shake) for 1080x1920.
- **Concrete ProofCut application:** If ProofCut renders captions via ffmpeg/ASS, adopt a small tested template library (grow, pop, shake-on-impact only) with unit tests on timing conversion, rather than inventing per-reel animation. Keep templates behind the one-highlight rule in entry 2.
- **Effort:** M
- **Priority:** Medium
- **Status:** new

## 7. SFX peak alignment + small repeated palette
- **Category:** Sound design / SFX placement
- **Source:** Mr-heka/meta-ads-workshop (synthesis of 28 YouTube sources, as described on page), GitHub, https://github.com/mr-heka/meta-ads-workshop/blob/HEAD/extras/video/brain-reel-sound-design-sfx-and-transitions-for-short-form-video/SKILL.md , date found 2026-12-12.
- **What it does:** Places the SFX waveform peak exactly on the cut or on the frame of maximum motion blur, reuses 2–3 sound families per project (with slight pitch/speed variation) instead of a new sound per element, and reserves SFX for important moments. Intro pattern is a layered riser into an impact reveal; silence after a riser is itself a transition tool.
- **Concrete ProofCut application:** SFX assets carry a stored `peakOffsetMs`; placement aligns peak, not file start, to cut/emphasis frame. Per-reel palette is locked at generation (e.g. one whoosh family, one pop, one impact) and QA flags palette sprawl or whoosh-on-every-cut.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 8. Second-hook SFX taxonomy with density cap
- **Category:** Sound design / SFX placement / meme integration
- **Source:** het8802/OpenNolan second-hook-sfx (pattern source: Instagram Reel by Tanishaa Bhansali, as credited on page), GitHub, https://github.com/het8802/opennolan/blob/HEAD/skills/creative/second-hook-sfx.md , date found 2026-12-12.
- **What it does:** Maps emotional beat to SFX family — fail sting for mistakes, whoosh for zoom/transition, riser ending exactly on a reveal, pop/click for overlays landing, crickets/silence for awkward pauses. Timing rules: audio leads the eye slightly, comedy SFX need a pause/hold, and dialogue-heavy video caps density at roughly one SFX per ~2 seconds outside deliberate montage.
- **Concrete ProofCut application:** Scene planner emits `beatMeaning` (fail/reveal/overlay/pause/transition); SFX picker maps meaning→family from licensed/generated assets only (do not copy reel audio). QA enforces density cap by niche and requires a hold frame for comedy stings.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 9. Five-layer sound pass + phone-speaker check
- **Category:** Sound design / SFX placement
- **Source:** Jayde Records, web/blog, https://jayderecords.com/blog/sound-design-for-short-videos/ , date found 2026-12-12.
- **What it does:** Builds sound in separate layers after picture lock — voice, music, ambience/room tone, foley for implied actions, and design effects for punctuation. Ambience joins cuts and hides gaps; foley makes visible actions feel real; design effects stay short and cut-timed. Final check is on a phone speaker.
- **Concrete ProofCut application:** Timeline model keeps the five layers separate through approval so levels can change independently; stock/clip scenes get a low ambience bed under jump cuts, and export QA includes a phone-speaker simulation note / mono check before approval.
- **Effort:** M
- **Priority:** Medium
- **Status:** new

## 10. BGM ducking, midrange EQ carve, and loudness master
- **Category:** BGM selection / sound design
- **Source:** SpeakSay, web/blog, https://www.speaksay.com/blog/background-music-voiceover-mixing-guide-2026 , date found 2026-12-12. Metrics returned: music 12–18 dB below narration while speaking; duck attack 100–250ms, release 400–800ms, hold 200–400ms; broad 3–6 dB cut on music around 800Hz–3kHz; voice high-pass 80–100Hz; Reels/TikTok loudness cited −14 to −16 LUFS, true-peak ceiling −1 dB.
- **What it does:** Keeps voice intelligible by relationship, not absolute volume: music dips under speech and rises in real gaps, with slow release to avoid pumping between sentences, plus an EQ valley in the music where speech clarity lives. Loudness is checked once at the end.
- **Concrete ProofCut application:** Default BGM chain = base level + sidechain/manual ducking with the above time constants + midrange carve; instrumental tracks preferred under voice. Export QA reports integrated LUFS, true peak, and music-under-voice gap; approval preview A/Bs ducked vs flat.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 11. Beat-grid shot budgeting before trimming
- **Category:** BGM selection / beat sync / pacing
- **Source:** Igly, web/blog, https://igly.ai/blog/beat-sync-how-to-cut-video-to-the-beat , date found 2026-12-12. Metrics returned: beat duration = 60/BPM; at 120 BPM a 15s reel is about 7.5 bars (about 8 shots at one per bar, about 15 at two beats per shot); 100–130 BPM cited as easiest range with a clear drum pattern.
- **What it does:** Chooses the track first, computes how many shots the tempo actually affords, rough-cuts clips slightly long, then snaps cuts to beats as a finishing pass. Pace plan: longer intro shots, two-beat build, best shot on the drop/chorus first beat, end on a bar line. Explicitly not for speech-led video, where cuts follow speech.
- **Concrete ProofCut application:** For montage/product/travel niches, BGM selection returns BPM + beat grid; scene planner budgets shot count/durations from bars available and warns when script needs more shots than footage/tempo allows. Talking/explainer niches skip beat-snapping and keep BGM as a ducked bed.
- **Effort:** L
- **Priority:** Medium
- **Status:** new

## 12. Drum-type pace selection + cut a frame or two early
- **Category:** BGM beat sync / transitions
- **Source:** Zella, web/blog, https://zellahq.com/blog/how-to-sync-video-cuts-to-the-beat-of-a-song/ , date found 2026-12-12.
- **What it does:** Treats which drum layer you follow as the pace decision — kick for slow/weighty cuts, snare/backbeat for classic montage pulse, hats for rapid-fire — rather than detecting every transient. Lands the visual cut slightly before the heard beat because the eye registers the cut later than the ear hears the hit.
- **Concrete ProofCut application:** Beat detector exposes sensitivity by layer (kick/snare/hats) mapped to niche energy presets; snap applies a −1 to −2 frame offset at 30fps, adjustable in approval. QA flags whole-track detection producing busy, unusable grids.
- **Effort:** L
- **Priority:** Medium
- **Status:** new

## 13. Jump cut vs punch-in decision + two-framing alternation
- **Category:** Zoom/punch-in rhythm / jump vs seamless cuts
- **Source:** Monty, web/blog, https://www.monty.fast/blog/how-to-edit-talking-head-videos/ , date found 2026-12-12. Metrics returned: OpusClip analysis of 500 TikTok videos cited as 58% average retention with a pattern interrupt every 4s vs 41% static; digital punch-in scale cited at no more than 110–120% (Nikon guide, via page); silence cuts >0.5–0.7s solo talking head, >0.3–0.5s tutorials (ChatCut, via page).
- **What it does:** Defaults to visible jump cuts after pause/filler trim, and spends punch-ins only where the head visibly jumps, a number/verdict/punchline lands, framing has run long, or returning from B-roll. Alternates normal/punched framings instead of stacking zoom on every cut.
- **Concrete ProofCut application:** For avatar/talking/stock-face scenes, planner tags each cut `jump | punch` with a reason; renderer alternates two crop levels within the 110–120% guard and QA flags zoom drift (monotonic scale increase) or punch-ins with no emphasis reason.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 14. Format-specific visual-change cadence audit (with anti-folklore guard)
- **Category:** Pacing
- **Source:** Libi / Nagel Labs, web/blog, https://libi.nagellabs.com/blog/cut-every-1-4-seconds-pacing-science-folklore , date found 2026-12-12. Metrics returned: OpusClip pattern-interrupt-every-~4s figure 58% vs 41% (same study as entry 13); working intervals cited include direct-response 0.8–1.5s average shot, explainer 2–3s talking head, storytime/vlog 3–5s, cinematic 4–8s.
- **What it does:** Pushes back on a universal ultra-fast cut rule: cadence should follow format, the opening seconds carry most retention weight, and recognisably frantic editing can itself trigger swipe-away. Slower formats use cuts for emphasis, not tempo.
- **Concrete ProofCut application:** Pacing profiles per niche/format (ad, explainer, story, cinematic, demo) set target visual-change intervals; QA audits gaps against the chosen profile — not a global 1.4s rule — and reports first-8-seconds average shot length so templates do not drift frantic by default.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 15. Four-type B-roll matched to narrative moment + keyword proximity
- **Category:** B-roll / stock usage
- **Source:** Strategia-X, web/blog, https://www.strategia-x.com/blog/2026-04-02-b-roll-strategy-business-video-watch-time/ , date found 2026-12-12. Supporting metrics returned via Monty (entry 13 source): B-roll cutaways 3–5s at most, placed within 1.5s of the keyword illustrated (OpusClip guidance via page); only 6.0% of 13.5M analysed clips used B-roll.
- **What it does:** Classifies B-roll as evidence (proof/dashboards, glanceable in under ~2s), atmosphere (context, authentic over polished stock), process (work being done), and pattern-interrupt (high-contrast cut at predictable drop-off windows, used sparingly). Generic stock that illustrates nothing reads as filler; a plain punch-in can beat it.
- **Concrete ProofCut application:** Clip sourcing tags each candidate with type + the script keyword it proves/shows; planner places evidence/process inserts within ~1.5s of that keyword, caps cutaway length, limits pattern-interrupt inserts per reel, and falls back to punch-in/caption emphasis when only generic stock matches.
- **Effort:** M
- **Priority:** High
- **Status:** new

## 16. Vertical colour workflow: normalise, match, skin-protect, then hero hue
- **Category:** Colour grading vertical video
- **Source:** AAA Presets, web/blog, https://aaapresets.com/en-in/blogs/davinci-resolve-color-grading-gradient-tutorials/mastering-the-vertical-canvas-your-comprehensive-2025-guide-to-grading-for-reels-tiktoks-and-social-formats , date found 2026-12-12. Supporting source: Influking, https://www.influking.com/color-grading/ (match order: brightness, then white balance, then saturation; look applied last to everything).
- **What it does:** Grades for small-screen readability: normalise exposure/white balance first, build midtone contrast with protected highlights/shadows, keep skin near the vectorscope skin line and push style hues around skin rather than through it, then nudge one hero hue for attention. Checks on a real phone at different brightness; platform compression can flatten mids/saturation.
- **Concrete ProofCut application:** Per-clip correction pass (exposure/WB) → cross-clip matching to a reference clip → one repeatable niche look (fixed small parameter set) → hero-hue nudge only where a product/brand colour exists. QA flags clipped highlights, crushed blacks, and skin saturation shifts; approval preview includes a bright/dim phone simulation.
- **Effort:** L
- **Priority:** Medium
- **Status:** new

## 17. Delayed meme punchline: separate setup/punchline layers + freeze-zoom hit
- **Category:** Meme/reaction integration
- **Source:** CapCut, web/guide, https://www.capcut.com/create/ai-video-generator/delayed-punchline-video , date found 2026-12-12. Supporting source: ExpoCut, https://expocut.com/blog/make-a-meme-video.html (freeze on punchline, zoom punch on reaction, SFX on the hit; one short caption line).
- **What it does:** Shows setup first, holds a short pause, then reveals a second line that changes one detail — setup and punchline are separate timed layers, never both on screen at the open. Reaction must read with sound off, face/eyes/mouth stay uncovered, and the punchline lands near the expression change, optionally with freeze + zoom + one SFX.
- **Concrete ProofCut application:** Meme scenes are structured as `setupText`, `pauseMs`, `punchlineText`, `reactionClip` with rights/licence field required; renderer times punchline to expression-change frame, keeps text clear of face and safe zones, and QA rejects memes where both lines appear together or the clip already gives away the joke.
- **Effort:** M
- **Priority:** Medium
- **Status:** new

## 18. Transition map with motion matching and 3–6 frame resolution
- **Category:** Transitions / jump vs seamless cuts
- **Source:** Domer, web/blog, https://domer.io/blog/seamless-scene-transitions-short-video-guide , date found 2026-12-12. Supporting source: Domer viral transitions, https://domer.io/blog/viral-tiktok-transitions-editing-workflow (transition resolving in 3–6 frames at 30fps reads instant; past ~10 frames reads as an effect).
- **What it does:** Plans the joints, not just the shots: each shot pair gets a named transition (match cut on shape/motion/colour, whip pan, object/hand wipe, mask, seamless loop) and the visual element carrying it. Continuity of motion direction/speed/screen position, light, composition, and rhythm makes the cut feel seamless; overlap of a few frames is where blur/mask work lives.
- **Concrete ProofCut application:** Scene planner emits a transition map between stock/AI clips; renderer only offers transitions it can execute cleanly (hard cut on matched motion, whip with directional blur + whoosh peak-aligned, object wipe when a foreground occluder exists, loop-matched end frame). QA flags transition duration >~10 frames or direction mismatch.
- **Effort:** L
- **Priority:** Medium
- **Status:** new

## 19. Text-role consistency: one job per overlay, fixed position/duration behaviour
- **Category:** Visual hierarchy
- **Source:** ScientificDev (CapCut course module), web, https://www.scientificdev.net/courses/capcut-from-basics-to-professional/on-screen-text-that-improves-clarity/ , date found 2026-12-12.
- **What it does:** Assigns each on-screen text a single role — hook headline, section title, supporting label, lower third, subtitle, CTA — with consistent position, word budget, and hold behaviour through the video, so the viewer always knows what to read first. Readability beats decoration; supporting text must not compete at headline weight. (Size values on the page are not reproduced here per the type-scale exclusion.)
- **Concrete ProofCut application:** Overlay schema requires `role` per text element; renderer enforces role position/hold/word-budget and prevents two headline-role elements competing in one scene. Approval preview lists overlays by role so a human can spot hierarchy collisions quickly.
- **Effort:** S
- **Priority:** Medium
- **Status:** new

---

## Seen URLs (all processed, including rejects / supporting-only)

Caption / typography / hierarchy:
- https://quickreel.io/blog/word-by-word-animated-captions — used, entry 1 (opened)
- https://auto-caption.app/guides/word-by-word-captions — supporting, not a separate entry (overlaps entry 2)
- https://www.autocaptions.video/blog/word-by-word-animated-captions — used, entry 2
- https://openclip.app/guides/caption-animation-guide — reject as separate entry (vendor guide, overlaps entries 1–2)
- https://blitzcutai.com/blog/how-to-make-captions-look-professional — used, entry 4
- https://www.scientificdev.net/courses/capcut-from-basics-to-professional/on-screen-text-that-improves-clarity/ — used, entry 19
- https://www.film.fun/academy/motion-graphics-and-type/typography-for-video — supporting only (general typography, overlaps entries 4/19)
- https://www.autocap.studio/guides/caption-style-guide-short-form-video/ — supporting only (overlaps entry 4)
- https://affpapa.org/en/nevibecode/skills/ffmpeg-kinetic-captions — supporting only (same skill as entry 6)
- https://www.agskills.dev/JosiahSiegel/claude-plugin-marketplace/ffmpeg-kinetic-captions — used, entry 6
- https://motiongist.com/guides/kinetic-typography-explained — used, entry 5
- https://codebrix.in/guides/what-is-kinetic-typography — supporting only (overlaps entry 5)

Safe zones:
- https://dev.to/aivideogt/draw-tiktok-reels-and-shorts-safe-zones-over-a-with-a-few-lines-of-css-1c4b — used, entry 3 (opened)
- https://framekitstudio.com/guides/vertical-safe-zones-9x16-youtube-chapters — supporting only; note its organic margins differ from ad-template margins in entry 3 — ProofCut should pick one convention and document it
- https://www.createthat.ai/blog/reels-tiktok-shorts-safe-zones — supporting only (same platform numbers family)
- https://typographyedit.com/tools/safe-zone-checker — supporting only (checker tool, overlaps entry 3)

Sound / SFX / BGM:
- https://github.com/mr-heka/meta-ads-workshop/blob/HEAD/extras/video/brain-reel-sound-design-sfx-and-transitions-for-short-form-video/SKILL.md — used, entry 7
- https://github.com/het8802/opennolan/blob/HEAD/skills/creative/second-hook-sfx.md — used, entry 8
- https://github.com/ranahaani/i-hate-editing/blob/HEAD/rules/sound.md — supporting only (audibility/peak-window checks; useful QA idea, not a separate entry)
- https://jayderecords.com/blog/sound-design-for-short-videos/ — used, entry 9
- https://hellothematic.com/how-to-sync-music-to-video/ — supporting only (downbeat/sub-beat/energy-arc; overlaps entries 11–12)
- https://Takejam.com/blog/edit-video-to-the-beat — supporting only (cut-frequency table; overlaps entry 11)
- https://igly.ai/blog/beat-sync-how-to-cut-video-to-the-beat — used, entry 11 (opened)
- https://zellahq.com/blog/how-to-sync-video-cuts-to-the-beat-of-a-song/ — used, entry 12
- https://github.com/iamaanahmad/agents-video-editing-skills/blob/main/skills/audio-mixing/SKILL.md — supporting only (ffmpeg ducking/loudnorm recipes; overlaps entry 10)
- https://github.com/sfrangulov/skills/blob/HEAD/demo-video-pipeline/rules/06-final-assembly.md — supporting only (sidechain order warning; overlaps entry 10)
- https://aaskills.tech/skill/ffmpeg-lufs-voiceover-mastering/ — supporting only (two-pass loudnorm; overlaps entry 10)
- https://www.speaksay.com/blog/background-music-voiceover-mixing-guide-2026 — used, entry 10

Cuts / zoom / pacing / B-roll:
- https://www.revid.ai/blog/jump-cuts-example — supporting only (audio-continuity/breath idea; overlaps entry 13)
- https://agentcut.synteq.app/templates/community/tiktok-style — reject as separate entry (single community template, very prescriptive numbers, unverified)
- https://www.monty.fast/blog/how-to-edit-talking-head-videos/ — used, entries 13 and 15 metrics (opened)
- https://github.com/prabindersinghh/Kaestral-pro/blob/HEAD/skills/retention-editing/SKILL.md — supporting only (cadence targets; overlaps entry 14)
- https://www.strategia-x.com/blog/2026-04-02-b-roll-strategy-business-video-watch-time/ — used, entry 15
- https://clip-forge.io/blog/b-roll-strategy-short-form-video — supporting only (near-duplicate framework to entry 15; vendor stats not relied on)
- http://Agunmedias.in/blog/reels-shorts-editing-retention/ — reject (agency marketing, aggressive cadence claims, overlaps entries 13–15)
- https://mgstudio.millsguild.com/resources/ai-video-b-roll-visual-pacing-short-form-content — supporting only (conceptual-beat pacing; overlaps entries 14–15)
- https://brandexvideo.com/blog/jump-cuts-vs-b-roll-for-talking-head — supporting only (rotation of devices; overlaps entries 13/15)
- https://github.com/jiliac/skills/blob/HEAD/skills/short-form-video/references/pacing-retention.md — supporting only (retention diagnostics; secondary stats, overlaps entry 14)
- https://clip-forge.io/blog/vertical-video-retention-editing-playbook-2026 — supporting only (vendor playbook; overlaps entry 14)
- https://github.com/jo5i4swastaken/skills-locker/blob/HEAD/skills/retention-video-build/SKILL.md — supporting only (hook/loop grammar, partly out of lane scope)
- https://libi.nagellabs.com/blog/cut-every-1-4-seconds-pacing-science-folklore — used, entry 14

Colour:
- https://aaapresets.com/en-in/blogs/davinci-resolve-color-grading-gradient-tutorials/mastering-the-vertical-canvas-your-comprehensive-2025-guide-to-grading-for-reels-tiktoks-and-social-formats — used, entry 16
- https://www.influking.com/color-grading/ — supporting, entry 16
- https://www.markstudios.com/blog/color-grading-guide-cinematic-look-for-creators — supporting only (3-layer/LUT strength; overlaps entry 16)
- https://focalpool.com/how-to-color-grade-videos/ — supporting only (general grading; overlaps entry 16)

Meme / transitions:
- https://www.capcut.com/create/ai-video-generator/delayed-punchline-video — used, entry 17
- https://klaket.io/en/editor/meme-video-maker — supporting only (white-bar/freeze formats; product page)
- https://expocut.com/blog/make-a-meme-video.html — supporting, entry 17
- https://www.videotto.com/blog/add-sound-effects-and-meme-edits — supporting only (SFX density by genre; overlaps entry 8)
- https://domer.io/blog/seamless-scene-transitions-short-video-guide — used, entry 18
- https://www.cutdex.com/s/7 — supporting only (single transition-reel breakdown; overlaps entry 18)
- https://domer.io/blog/smooth-transition-videos-mobile-ai-workflow — supporting only (continuity properties; overlaps entry 18)
- https://domer.io/blog/viral-tiktok-transitions-editing-workflow — supporting, entry 18

## Blockers / caveats
- No live-browser, sign-in, or platform-native analytics access in this lane; all evidence is public web text via search/open. Retention/loudness/safe-zone numbers are as returned by those pages and often secondary citations (OpusClip, BBC, WCAG, platform ad templates) — verify against primary sources before hard-coding thresholds.
- Safe-zone sources disagree by convention: ad-template margins (entry 3) are more conservative than some organic-UI estimates (FrameKit). ProofCut needs one documented convention; the conservative combined box is safer for cross-posting but shrinks usable caption area.
- Several strong sources are vendor blogs or community skill files (QuickReel, Monty, Igly, GitHub skills). Techniques are buildable and convergent across sources, but their effect sizes should be A/B tested in ProofCut approval/export QA rather than assumed.
- Meme/reaction and SFX entries require licensed or generated assets; sources explicitly warn against copying reel/movie audio or recognisable faces without permission. Rights metadata must gate generation.
- Beat-sync (entries 11–12) conflicts with speech-led reels; apply only to montage-led niches or as BGM-bed timing, per source guidance.
