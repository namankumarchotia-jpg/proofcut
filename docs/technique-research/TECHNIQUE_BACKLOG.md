# ProofCut Technique Backlog
First sweep: 2026-12-12. Research only; no ProofCut code was built in this sweep.
## How to read this backlog
- Entries are deduplicated across Instagram, YouTube and web lanes; corroborating sources are listed under the merged technique.
- Metrics are included only where a tool returned them. Vendor, creator-library and secondary-summary figures remain attributed in the source text and are hypotheses to test, not ProofCut-proven effects.
- Single-source entries are n=1 leads. “Building” entries are the two reference techniques already in progress.
- Future sweeps should check `seen.md` first, append genuinely new techniques here, and update status rather than duplicating entries.
## Sweep summary
- Total entries: 54 (52 new after deduplication, 2 building)
- Lane candidates before deduplication: Instagram 24, YouTube 24, web retention/story 18, web editing/visual/sound 19 (85 total)
- Entries by category: CTA 2, captions 8, editing 5, format 7, hook 11, retention 4, sound 4, storytelling 5, typography 4, visual 4

## Already building
### Rapid numbered-list format
- Category: format
- Source: @realahmadbranding, Instagram, https://www.instagram.com/reel/Dg1iVCCz9rw/, found 2026-12-12; tool-returned metrics: 2 likes, 0 comments, 2,078 followers, 18.273s duration
- What it does: A numbered-promise hook leads into rapid points, each with a short spoken line, accumulating numbered text on the left and a meme/reaction card in the upper right. The final point becomes a follow CTA with a profile card. Its accompanying rules stress non-boring hooks, human delivery, pattern interrupts, simple words, proven formats, cross-niche inspiration and saving the payoff for late.
- ProofCut application: Build the rapid-list template, pacing/layout rules, per-point visual slot, follow-CTA ending and associated script-quality checks. Already in progress; do not duplicate.
- Effort: M · Priority: high · Status: built (12 Dec 2026, rapid-list-format tree, local only — not pushed)

### Typography type scale
- Category: typography
- Source: @aevyvideoschool, Instagram, https://www.instagram.com/reel/DfcGlF2TXHO/, found 2026-12-12; tool-returned metrics: 43,495 likes, 82 comments, 732,576 followers, 44s duration
- What it does: Text hierarchy is derived from one base size multiplied by a fixed ratio per level instead of guessing each size. Presets include Golden Ratio 1.618, Silver Ratio 1.414, Perfect Fourth 1.333, Major Third 1.25 and Minor Third 1.2, each with a different visual character and use case.
- ProofCut application: Build a type-scale module and presets for hook title, labels, captions and CTA, wired into layouts and selectable by style/niche. Already in progress; do not duplicate.
- Effort: M · Priority: high · Status: built (12 Dec 2026, rapid-list-format tree, local only — not pushed)

## New techniques
### First-second checklist
- Category: hook
- Source: @vyrelloo, Instagram, https://www.instagram.com/reel/DfPvEDjheCM/, found 2026-12-12; 3,261 likes, 1 comment (instagram-cli)
- What it does: Animated explainer argues the scroll decision happens in about the first second, so greetings waste it. Fix is threefold: show the result before explaining, put the hook text on screen from frame one for muted viewing, and start with movement rather than a still frame.
- ProofCut application: Add a first-second lint/gate in generation: script must open on payoff/result, renderer places hook title at t=0, and first scene clip must contain motion (or apply a push-in). Flag/rewrite openings that start with greeting/intro.
- Effort: M · Priority: high · Status: built (brainRules firstSecondChecklist + prompt, 12 Dec 2026)

### Hook stack and channel-alignment audit
- Category: hook
- Source: @facebookforcreators, Instagram, https://www.instagram.com/reel/DYkCTRihgvE/, found 2026-12-12; 4,665 likes, 146 comments. Corroborating: @ant.lon, https://www.instagram.com/reel/DcMFlfTs7uV/, 1,341 likes, 1,230 comments
  - Corroborating/merged source (Aligned layered frame-1 hook (visual + text + spoken)): Kane Kallaway framework as summarised in arielshad/claude-plugins (GitHub) and GatoaoCubo/cexai-starter playbook; web/GitHub; https://github.com/arielshad/claude-plugins/blob/HEAD/plugins/powertools/skills/shortform-content/SKILL.md and https://github.com/gatoaocubo/cexai-starter/blob/HEAD/N02_marketing/P01_knowledge/p01_kc_storytelling_hooks_shorts_2026.md ; date found 2026-12-12. Metrics returned: cexai summary claims layered frame-1 hooks lift 3-second holds by 3x and targets >70% 3s hold + >70% completion — secondary synthesis, unverified.
  - Corroborating/merged source (Four-channel hook alignment (spoken + visual + text + audio)): Kallaway, YouTube, https://www.youtube.com/watch?v=LmXpbP7dD48 (same video as entry 1, distinct technique; corroborated via browser.search summary) — found 2026-12-12 — metrics as entry 1
  - Corroborating/merged source (Five-Channel Hook Audit (verbal / visual / written / sound / loop)): @swati_dwivedi25 (Delhi-based strategist), Instagram, https://www.instagram.com/reel/DSm5t0jj6Dx/, found 2026-12-12; 4,460 likes, 88 comments
- What it does: Instead of one hook, layer channels: spoken line, on-screen text and a visual action at once; a variant sequences a pattern interrupt, then the viewer's pain/mistake, then the promised outcome before delivering value.
- ProofCut application: Generate hook as a structured triple (voice line, title text, opening clip/action) and score all three present and non-redundant; offer the interrupt→pain→outcome sequence as a script template. Score spoken, text, visual, sound and loop channels; suggest the missing channel instead of only rewriting copy.
- Effort: M · Priority: high · Status: built (brainRules auditHookStack + prompt; sound/loop channels deferred)

### Abrupt-motion visual hook library
- Category: visual
- Source: Alex Price-Hunt, YouTube, https://www.youtube.com/watch?v=m8J7t1JXCLA — found 2026-12-12 — metrics: 1,752,605 views, 36,339 likes, 502 comments, 16s
  - Corroborating/merged source (Abrupt-Motion Visual Pattern Interrupt): @em0n33y, Instagram, https://www.instagram.com/reel/DVXVPnJAowi/, found 2026-12-12; 182,597 likes, 1,295 comments
- What it does: Short-form demonstration of several visual hook patterns — opening on motion, an unusual object/framing, or mid-action — designed to stop the scroll before any words land.
- ProofCut application: Tag scene-clip library with "hook-capable" attributes (motion in first 0.5s, close-up, unusual framing) and require the first clip of every reel to meet one; if stock search returns only static clips, apply a punch-in zoom so frame 1 still moves. Tag clips for motion onset, object reveal, close-up and camera approach; synthesize a pop/push-in when stock is static.
- Effort: M · Priority: high · Status: new

### Hook-family picker and variant generator
- Category: hook
- Source: NSB Pictures (Indian creator), YouTube, https://www.youtube.com/watch?v=_1FOJwqpZk8 — found 2026-12-12 — metrics: 412,588 views, 14,148 likes, 366 comments, 11m31s
  - Corroborating/merged source (Hook-Type Generator: mistake / number / paradox / enemy / call-out, test top two): @soravjain, Instagram, https://www.instagram.com/reel/DbyUfVQpG8U/, found 2026-12-12; 111 likes, 131 comments (n=1, low reach — lead only)
- What it does: Walks through distinct hook families for reels/shorts — visual-first, unbelievable-claim, pain-point, curiosity, relatable, and before/after transformation — then covers what must follow the hook to hold retention and why the ending matters. Chapter structure confirmed via browser.search.
- ProofCut application: Offer hook-family as a first-class choice per niche (e.g. transformation for fitness/beauty, pain-point for finance/coaching, relatable for comedy), with family-specific script templates and first-clip requirements. This is a menu buyers understand, unlike free-text prompting. Generate mistake, number, paradox, enemy, call-out, pain-point, curiosity, relatable and transformation variants from grounded buyer facts.
- Effort: M · Priority: high · Status: built as brain selection (hookFamily by niche, not a menu; variant generator deferred)

### Title as thumbnail amplifier
- Category: typography
- Source: @omgadrian, Instagram, https://www.instagram.com/reel/DV6M-9upG2-/, found 2026-12-12; 13,783 likes, 312 comments
- What it does: Opening combines relatability plus tension, an on-screen title that amplifies curiosity like a thumbnail instead of repeating the spoken line, and captions as a second rhythmic hook for sound-off viewers.
- ProofCut application: Separate title generation from caption generation with a redundancy check (title must add tension/benefit, not duplicate first caption words); preview title+captions together at phone size.
- Effort: S · Priority: high · Status: built (title/caption redundancy audit in auditHookStack)

### S-tier ranking format
- Category: format
- Source: @kallawaymarketing, Instagram, https://www.instagram.com/reel/DX9O0QXuhwU/, found 2026-12-12; 4,366 likes, 2,016 comments
  - Corroborating/merged source (Tier-list ranking format): Lace, YouTube, https://www.youtube.com/watch?v=KRPbW_5zqbw — found 2026-12-12 — metrics: 2,758 views, 39 likes, 1 comment, 5m21s (low traction; format itself is established, source n=1)
- What it does: Rank items S-to-F in any niche, withhold the top tier until late, deliberately place one well-known item surprisingly low to spark debate, and keep commentary opinionated. Distinct from the excluded rapid numbered-list seed.
- ProofCut application: Ranking template: tier board renderer, reveal order scheduler (best last), comment-bait placement prompt with a taste/accuracy guardrail, per-item clip + verdict caption. Works for food, software, fitness, real estate, beauty.
- Effort: M · Priority: high · Status: new

### Open-loop and reward–curiosity script architecture
- Category: retention
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=7I50PECz7SU — found 2026-12-12 — metrics: 734,886 views, 28,026 likes, 849 comments, 19m59s
  - Corroborating/merged source (Reward–Curiosity Cycles: Hook → Lead → Reveal → Open Loop → Value → Loop → Payoff → CTA): @puregallussocial, Instagram, https://www.instagram.com/reel/DbA4Yy_ocRW/, found 2026-12-12; 135 likes, 8 comments (n=1). Corroborating open-loop framing: @shotbysammy_, https://www.instagram.com/reel/DU5_W1EDApb/, 5,764 likes, 8,260 comments
  - Corroborating/merged source (Macro open loop + micro-loops / re-hooks every 5–8 seconds): SynVoice Shorts playbook and cexai-starter playbook; web/GitHub; https://synvoice.io/blog/youtube-shorts-scripts and https://github.com/gatoaocubo/cexai-starter/blob/HEAD/N02_marketing/P01_knowledge/p01_kc_storytelling_hooks_shorts_2026.md ; date found 2026-12-12. Metrics returned: SynVoice frames escalation beats every 5–8s and 80–160 words for 30–60s at ~160 wpm; cexai suggests micro-loops around 15s and 30s in a 60s short — prescriptive, not measured in tool output.
- What it does: Structures the full script as nested curiosity loops: open a question early, partially answer it while opening the next, and re-hook at points where attention typically sags, rather than front-loading all value or saving everything for the end.
- ProofCut application: Script schema with explicit loop objects (opened at t, closed at t, rehook line) that the generator must fill; validator rejects scripts that close the main loop before the final third or have a >10s stretch with no open loop. Use macro-loop plus micro-loops/re-hooks; validate loop open/close timing and partial-reveal rewards.
- Effort: M · Priority: high · Status: built (brain prompt structure + openLoopAudit)

### Story loop: stakes, question, twist, rehook
- Category: storytelling
- Source: @danishmoosaa, Instagram, https://www.instagram.com/reel/DfK4mPfNNPC/, found 2026-12-12; 2,980 likes, 1,321 comments
- What it does: Animated framework: establish someone to root for and something at risk, pose a big question, deliver an unexpected twist instead of the expected path, then answer while opening a new question.
- ProofCut application: Story-mode script template with stakes/question/twist/rehook fields; scene clips matched to twist beat; series mode can carry the rehook into the next episode.
- Effort: M · Priority: medium · Status: new

### Indian recognition-to-proof script framework
- Category: storytelling
- Source: @_mariyaps, Instagram, https://www.instagram.com/reel/Dd0-6MbRd-p/, found 2026-12-12; 1,618 likes, 30 comments
- What it does: Scriptwriter for large Indian creators structures the first lines as a relatable belief-shift, a reason to stay, a credibility/proof beat, the main value, and a quick non-needy close; the reel itself follows the structure.
- ProofCut application: Add credibility ("safety") slot to templates — proof, experience or source shown on screen — especially for finance/health/business niches where trust gates retention; keep proof buyer-supplied, never invented.
- Effort: S · Priority: high · Status: built (brain structure recognition_proof, proof buyer-supplied only)

### Series architecture and numbered spine
- Category: format
- Source: ScriptStorm series-planning guide and PostPreview serialized-content guide; web blogs; https://scriptstorm.ai/blog/video-series-planning-how-to-keep-viewers-hooked and https://postpreview.github.io/serialized-content-2026 ; date found 2026-12-12. Metrics returned: PostPreview claims series accounts see higher follow rate per view (no dataset returned); ScriptStorm suggests 3–7 parts for short-form series and 2–3s recap beat.
  - Corroborating/merged source (Numbered Series Spine: Hook → Story (Big Idea) → CTA, Day X/N): @salemkinging, Instagram, https://www.instagram.com/reel/Dc-uUB6snWQ/, found 2026-12-12; 9,764 likes, 241 comments
  - Corroborating/merged source (Daily Reel-Review Series with CTA Audit): @brock11johnson, Instagram, https://www.instagram.com/reel/DW92M6PD-OY/, found 2026-12-12; 502 likes, 211 comments (n=1)
- What it does: Each episode pays off something real while opening the next question; ending on pure "part 2 soon" without payoff breeds resentment. New viewers landing mid-series need a brief visual recap/progress counter and consistent packaging (series name, part number, framing) to orient in seconds. Specific trackable prize/stakes beat vague journey framing.
- ProofCut application: Series mode: `series {premise, prize, part_n_of_m, loop_closed_this_episode, loop_opened_for_next, recap_line}`; consistent cover/text framing and progress indicator; episode hook does dual job (new + returning viewer). Gate: episode with no closed loop cannot ship as series part; follow CTA must name next payoff. Add Day X/N numbering, recurring visual anchor, cold-start recap, close-one/open-one loop and next-episode tease.
- Effort: L · Priority: medium · Status: new

### Seamless loop ending and CTA policy
- Category: CTA
- Source: @devinjatho, Instagram, https://www.instagram.com/reel/DHWKG6AxhpU/, found 2026-12-12; 24,723 likes, 918 comments
  - Corroborating/merged source (Looping CTA instead of follow-begging CTA): Devin Jatho, YouTube, https://www.youtube.com/watch?v=8i3WzfJgih0 — found 2026-12-12 — metrics: 53,762 views, 1,911 likes, 16 comments, 1m32s. Supporting: KoroniED, https://www.youtube.com/watch?v=ctQoBXJv_1w — 44 views, 1 like, 0 comments, 9m54s (very low traction; treat as weak n=1)
  - Corroborating/merged source (Seamless loop ending instead of end CTA (rewatch engineering)): Devin Jatho (@devinjatho) Instagram reel summary returned by search, plus MANDEN loop-ending section; Instagram + web; https://www.instagram.com/reel/DODyZadjRNi/ and https://manden.pages.dev/blog/instagram-reels-retention ; date found 2026-12-12. Metrics returned: search summary reports creator illustrating retention falling to ~70% and views dropping when end CTA phrases appear, author 530K followers, post 160 likes / 5 comments (as returned; illustrative, not controlled data). MANDEN: a rewatch doubles watch time for that viewer.
  - Corroborating/merged source (Seamless-loop construction (sentence + frame match)): TubeBuddy, YouTube, https://www.youtube.com/watch?v=BLKhZBNCnYc — found 2026-12-12 — metrics not fetched for this ID. Supporting search hits: SpactYT https://www.youtube.com/watch?v=8Mt_oCssUwA, Explaining YT https://www.youtube.com/watch?v=UgietmMXLlI (metrics not fetched)
  - Corroborating/merged source (Seamless Visual Loop via Split Clip + Picture-in-Picture Slide): @sayanipaul._._ (Kolkata), Instagram, https://www.instagram.com/reel/DKe2wbTTJlM/, found 2026-12-12; 4,992 likes, 43 comments
- What it does: Argues generic end CTAs trigger swipe-away; instead write one sentence split across end and beginning so the reel replays seamlessly, reserving explicit CTAs only when they serve a business purpose.
- ProofCut application: Loop-ending script mode: generate split-sentence open/close, trim pause at join, preview loop twice; CTA policy setting (none / soft / business) per buyer. Support split-sentence audio loop, frame-matched visual loop and split-clip/PiP slide variant; QA the seam before approval.
- Effort: M · Priority: high · Status: built (promiseMatchedCta loop type + prompt; render seam QA deferred)

### Universal safe-zone placement system
- Category: visual
- Source: AI Video GT / DEV Community, web, https://dev.to/aivideogt/draw-tiktok-reels-and-shorts-safe-zones-over-a-with-a-few-lines-of-css-1c4b , date found 2026-12-12. Metrics returned: TikTok top 240px/bottom 660px/left-right 120px at 1080x1920; Reels 14% top, 35% bottom, 6% sides; Shorts 288px top, 672px bottom, 48px left, 192px right; combined approx. 15% top, 35% bottom, 11% left, 18% right plus lower-right button column.
  - Corroborating/merged source (Safe-Zone Text Placement by Format (talking head vs B-roll)): @shannonmckinstrie, Instagram, https://www.instagram.com/reel/DcJ4MMluQOI/, found 2026-12-12; 3,122 likes, 99 comments
- What it does: Draws platform UI occlusion as a tinted overlay over the 9:16 preview using published ad-template margins, with a combined preset for one master posted everywhere. Numbers live in one config place because interfaces change.
- ProofCut application: Single `SAFE_ZONES` config (reels/tiktok/shorts/all) driving (a) caption/hook/meme placement constraints in generation, (b) a toggleable overlay in approval preview, and (c) export QA that fails/warns when text bounding boxes intersect unsafe zones, especially lower-right. Use format-specific placement for talking head vs B-roll and platform overlays in preview/export QA.
- Effort: S · Priority: high · Status: built (SAFE_ZONES config + safeZoneViolations; preview overlay deferred)

### Caption negative-space planning
- Category: captions
- Source: @valerie_syrota, Instagram, https://www.instagram.com/reel/DXfvssmyBhw/, found 2026-12-12; 1,932 likes, 379 comments; and https://www.instagram.com/reel/DYBDcHKvsSG/, 22,035 likes, 4,069 comments
- What it does: Plan shots with empty space reserved for captions (sky, wall, angled placement) instead of pasting text over busy frames; tall condensed type fits the vertical frame and looks more dynamic than wide basic fonts.
- ProofCut application: Scene-clip scoring for caption space (low-detail region detection), caption placement into that region, and a condensed-vertical caption preset distinct from the excluded type-scale seed.
- Effort: M · Priority: medium · Status: new

### Caption pop with matched text SFX
- Category: captions
- Source: @johnbucog, Instagram, https://www.instagram.com/reel/DELsB0tStDu/, found 2026-12-12; 48,315 likes, 456 comments
- What it does: Bold clean font, deliberate placement (including 3D-space movement), colour/opacity polish, and subtle swoosh/pop sounds synced to text animation so captions feel tactile.
- ProofCut application: Caption animation presets with per-word/keyword SFX at low gain, keyword colour emphasis, and a restraint setting so every word does not pop.
- Effort: M · Priority: medium · Status: new

### SFX placement engine: peak alignment, taxonomy and palette
- Category: sound
- Source: Mr-heka/meta-ads-workshop (synthesis of 28 YouTube sources, as described on page), GitHub, https://github.com/mr-heka/meta-ads-workshop/blob/HEAD/extras/video/brain-reel-sound-design-sfx-and-transitions-for-short-form-video/SKILL.md , date found 2026-12-12.
  - Corroborating/merged source (Tactile Layered SFX: whoosh / riser / hit stacked frame-by-frame): @creators, Instagram, https://www.instagram.com/reel/Dbqc5QTRjlA/, found 2026-12-12; 25,610 likes, 2,036 comments. Corroborating: @gakuyen, https://www.instagram.com/reel/DbK4apBzb9j/, 4,540 likes, 296 comments
  - Corroborating/merged source (Sound-design secrets: risers, whooshes, hits placed on cuts): Herman Huang, YouTube, https://www.youtube.com/watch?v=tzfzkTAQsnE — found 2026-12-12 — metrics: 1,132,692 views, 76,298 likes, 1,984 comments, 7m22s
  - Corroborating/merged source (Second-hook SFX taxonomy with density cap): het8802/OpenNolan second-hook-sfx (pattern source: Instagram Reel by Tanishaa Bhansali, as credited on page), GitHub, https://github.com/het8802/opennolan/blob/HEAD/skills/creative/second-hook-sfx.md , date found 2026-12-12.
  - Corroborating/merged source (Three-SFX storytelling palette): Tim Runia, YouTube, https://www.youtube.com/watch?v=JOm_EqBoW0M — found 2026-12-12 — metrics: 353,140 views, 16,247 likes, 566 comments, 10m47s
- What it does: Places the SFX waveform peak exactly on the cut or on the frame of maximum motion blur, reuses 2–3 sound families per project (with slight pitch/speed variation) instead of a new sound per element, and reserves SFX for important moments. Intro pattern is a layered riser into an impact reveal; silence after a riser is itself a transition tool.
- ProofCut application: SFX assets carry a stored `peakOffsetMs`; placement aligns peak, not file start, to cut/emphasis frame. Per-reel palette is locked at generation (e.g. one whoosh family, one pop, one impact) and QA flags palette sprawl or whoosh-on-every-cut. Key layered whoosh/riser/hit presets to edit events, cap density, use a small repeated palette and align SFX peaks to visual beats.
- Effort: M · Priority: high · Status: new

### Beat-sync drop and beat-grid budgeting
- Category: sound
- Source: Igly, web/blog, https://igly.ai/blog/beat-sync-how-to-cut-video-to-the-beat , date found 2026-12-12. Metrics returned: beat duration = 60/BPM; at 120 BPM a 15s reel is about 7.5 bars (about 8 shots at one per bar, about 15 at two beats per shot); 100–130 BPM cited as easiest range with a clear drum pattern.
  - Corroborating/merged source (Beat-Sync Drop Hook): @peter.visuals, Instagram, https://www.instagram.com/reel/DFTUw-9TBCa/, found 2026-12-12; 5,022 likes, 851 comments
  - Corroborating/merged source (Drum-type pace selection + cut a frame or two early): Zella, web/blog, https://zellahq.com/blog/how-to-sync-video-cuts-to-the-beat-of-a-song/ , date found 2026-12-12.
- What it does: Chooses the track first, computes how many shots the tempo actually affords, rough-cuts clips slightly long, then snaps cuts to beats as a finishing pass. Pace plan: longer intro shots, two-beat build, best shot on the drop/chorus first beat, end on a bar line. Explicitly not for speech-led video, where cuts follow speech.
- ProofCut application: For montage/product/travel niches, BGM selection returns BPM + beat grid; scene planner budgets shot count/durations from bars available and warns when script needs more shots than footage/tempo allows. Talking/explainer niches skip beat-snapping and keep BGM as a ducked bed. Detect beats/drops, snap opening reveal and selected cuts, choose drum-type pace and allow cuts a frame or two early.
- Effort: L · Priority: high · Status: new

### Four-type B-roll insertion over continuous voice
- Category: editing
- Source: Strategia-X, web/blog, https://www.strategia-x.com/blog/2026-04-02-b-roll-strategy-business-video-watch-time/ , date found 2026-12-12. Supporting metrics returned via Monty (entry 13 source): B-roll cutaways 3–5s at most, placed within 1.5s of the keyword illustrated (OpusClip guidance via page); only 6.0% of 13.5M analysed clips used B-roll.
  - Corroborating/merged source (B-Roll Over Extracted Voice (voice continues, picture changes)): @katiesteckly, Instagram, https://www.instagram.com/reel/Db5iUYeN-rv/, found 2026-12-12; 2,512 likes, 439 comments
- What it does: Classifies B-roll as evidence (proof/dashboards, glanceable in under ~2s), atmosphere (context, authentic over polished stock), process (work being done), and pattern-interrupt (high-contrast cut at predictable drop-off windows, used sparingly). Generic stock that illustrates nothing reads as filler; a plain punch-in can beat it.
- ProofCut application: Clip sourcing tags each candidate with type + the script keyword it proves/shows; planner places evidence/process inserts within ~1.5s of that keyword, caps cutaway length, limits pattern-interrupt inserts per reel, and falls back to punch-in/caption emphasis when only generic stock matches. Classify B-roll as evidence, atmosphere, process or pattern interrupt; insert near spoken keywords while voice continues.
- Effort: M · Priority: high · Status: new

### Floating-head reaction / picture-in-picture layout
- Category: format
- Source: @lostandfound_marin, Instagram, https://www.instagram.com/reel/DgcX6TQIVUS/, found 2026-12-12; 1,782 likes, 65 comments
  - Corroborating/merged source (Talking-head overlay / picture-in-picture reaction layout): Teddy Tutorials, YouTube, https://www.youtube.com/watch?v=7St6gx_fV6o — found 2026-12-12 — metrics: 9,409 views, 134 likes, 8 comments, 1m52s
- What it does: Speaker shrinks to a corner over another video/photo background to react or review without a physical green screen, leaving most of the frame to the subject.
- ProofCut application: Reaction template: background clip/screenshot full-frame, buyer avatar/talking clip as movable corner overlay, captions in safe zone, pause/zoom on background at comment beats. Rights check on background media stays with human approval.
- Effort: M · Priority: medium · Status: new

### Silence-cut talking head with overlay support
- Category: editing
- Source: @byaakriti, Instagram, https://www.instagram.com/reel/DfWUQ5XJeH3/, found 2026-12-12; 7,473 likes, 66 comments
- What it does: Seven-step workflow: trim 7–8 minutes to 60–80 seconds by cutting pauses/mistakes/repeats, add hook/key-point text and auto-captions, support points with photo/video/screenshot/sticker/meme overlays, keep BGM low under voice, and place SFX slightly before the visual for smoother transitions.
- ProofCut application: Upload-to-reel pipeline rules: silence/filler removal with pacing check, overlay suggestion per claim, meme insert only where format calls for it, SFX pre-roll offset (e.g. a few frames) as a render parameter.
- Effort: M · Priority: high · Status: new

### BTS-versus-final split-screen payoff
- Category: format
- Source: @ajay_4u_official, Instagram, https://www.instagram.com/reel/DUx4cRWjA1t/, found 2026-12-12; 24,437 likes, 44 comments
- What it does: Synchronised split panels show raw behind-the-scenes action beside the polished edit; a meme creature appears at the splash moment over a heavy beat, making the edit itself the payoff.
- ProofCut application: Before/after split template for editors, fitness form, home/food transformations: synced panels, labels, meme/reveal timed to action peak. Also a strong ProofCut demo format.
- Effort: M · Priority: medium · Status: new

### Vertical colour workflow with skin-tone protection
- Category: visual
- Source: AAA Presets, web/blog, https://aaapresets.com/en-in/blogs/davinci-resolve-color-grading-gradient-tutorials/mastering-the-vertical-canvas-your-comprehensive-2025-guide-to-grading-for-reels-tiktoks-and-social-formats , date found 2026-12-12. Supporting source: Influking, https://www.influking.com/color-grading/ (match order: brightness, then white balance, then saturation; look applied last to everything).
  - Corroborating/merged source (Skin-Tone-First Colour Grade): @gakuyen, Instagram, https://www.instagram.com/reel/DECkIP9pfeM/, found 2026-12-12; 24,864 likes, 120 comments
  - Corroborating/merged source (Cinematic colour grade presets for reels): Joris Hermans, YouTube, https://www.youtube.com/watch?v=TMnBLZy3WFg — found 2026-12-12 — metrics: 1,369,070 views, 31,422 likes, 327 comments, 10m00s
- What it does: Grades for small-screen readability: normalise exposure/white balance first, build midtone contrast with protected highlights/shadows, keep skin near the vectorscope skin line and push style hues around skin rather than through it, then nudge one hero hue for attention. Checks on a real phone at different brightness; platform compression can flatten mids/saturation.
- ProofCut application: Per-clip correction pass (exposure/WB) → cross-clip matching to a reference clip → one repeatable niche look (fixed small parameter set) → hero-hue nudge only where a product/brand colour exists. QA flags clipped highlights, crushed blacks, and skin saturation shifts; approval preview includes a bright/dim phone simulation. Normalise/match sources, protect skin tones, then apply niche grade presets rather than one global LUT.
- Effort: L · Priority: medium · Status: new

### Context Lean → Interjection → Contrarian Snapback
- Category: hook
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=LmXpbP7dD48 — found 2026-12-12 — metrics (connector): 921,372 views, 34,566 likes, 874 comments, duration 16m35s
  - Corroborating/merged source (Context Lean → Interjection → Contrarian Snapback): Kane Kallaway videos analysed by BuildOS; web (YouTube creator breakdown); https://build-os.com/blogs/source-analyses/kallaway-irresistible-hooks ; date found 2026-12-12. Metrics returned: worked examples cited at 8M views (Sphere) and ~15M views (floor plans, in related tactic) — as reported by BuildOS.
- What it does: Builds a hook in three beats: first establish clear topic/context so the right viewer self-selects, then insert a contrasting connector, then redirect against the initial expectation while staying on topic. The aim is a curiosity loop where each line makes the next line feel necessary. Corroborated by browser.search summaries of this and the companion video (entry 2).
- ProofCut application: Add a hook-generation mode that forces this 3-beat structure in the script prompt, then scores the draft for topic clarity in line 1 and contrast in lines 2–3 before voiceover is generated. Show the three beats labelled in the approval UI so the buyer can edit one beat without regenerating all.
- Effort: S · Priority: high · Status: built (hook family in brain plan vocabulary + prompt; labelled-beat UI deferred)

### Four-mistake hook diagnostic gate
- Category: hook
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=2byPP_9F0-Q — found 2026-12-12 — metrics: 1,268,011 views, 53,282 likes, 1,434 comments, 15m49s
  - Corroborating/merged source (Four-mistake hook diagnostic gate (Delay / Confusion / Irrelevance / Disinterest)): Kane Kallaway via BuildOS; web; https://build-os.com/blogs/source-analyses/kallaway-irresistible-hooks ; date found 2026-12-12. Metrics: none returned for the diagnostic itself.
- What it does: Diagnoses weak hooks by subtraction: check whether the payoff is delayed, the topic is confusing, the line is irrelevant to the target viewer, or simply not curiosity-provoking, and fix in that order. Contrast (A-vs-B) is presented as the main lever for the last failure.
- ProofCut application: Pre-render "hook lint" pass: LLM + rules check first 3 seconds of script/captions for delay words, unclear subject, missing audience signal, and absence of contrast; return one-tap rewrites per failed check. Cheap, runs before expensive voice/clip generation.
- Effort: M · Priority: high · Status: built (fourMistakeHookDiagnostic + prompt self-check)

### Stack two hook triggers
- Category: hook
- Source: BioGPT hook-formulas article (creator A/B account); web blog; https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ ; date found 2026-12-12. Metrics returned: author reports same clip varying only opening line ranged ~4k to ~90k views in their tests; article cites 4–7x more TikTok impressions above 65% at 3s per creator-account analysis, and Meta-internal figures that ~65% who pass 3s reach 10s and ~45% reach 30s — secondary, treat cautiously.
- What it does: Effective hooks usually pull curiosity gap, pattern interrupt, self-relevance, or loss aversion; stacking two in one sentence (e.g. an unseen costly mistake) outperforms a flat benefit claim in the author's tests. The payoff must actually be delivered or trust erodes.
- ProofCut application: Hook generator constraint: tag each variant with 1–2 triggers; require at least one stacked variant in the set presented for approval. Knowledge Book entry mapping trigger pairs to niches (loss+curiosity for finance/settings, self-relevance+curiosity for tutorials, interrupt+vulnerability for story). Gate against manufactured warnings/urgency without evidence in script.
- Effort: S · Priority: high · Status: built (hookTriggers pair in brain plan + prompt)

### Specific “if you” self-relevance qualifier
- Category: hook
- Source: BioGPT; web blog; https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ ; date found 2026-12-12. Metrics: none specific returned.
- What it does: Naming a precise viewer situation makes matched viewers feel recognised and stay, while unmatched viewers self-select out — which is desirable for watch-time quality. Broad targeting dilutes the effect.
- ProofCut application: Template slot `audience_situation` (observable state, not demographic label) required for tutorial/business/health-adjacent reels; generator must produce one narrow-qualifier variant. Approval UI shows who the hook is *not* for, to catch wrong-audience bait.
- Effort: S · Priority: medium · Status: built (folded into four-mistake irrelevance check + prompt)

### Result-first / proof-in-frame opening
- Category: hook
- Source: MANDEN Reels retention guide (10 Nov 2026) and Blossom before/after analysis; web blogs; https://manden.pages.dev/blog/instagram-reels-retention and https://blossai.com/blog/before-and-after-videos ; date found 2026-12-12. Metrics returned: Blossom library (pulled 2026-11-14) — transformation hooks planting promise early: median 2.80x account-usual views (206 videos) and tease variant 2.70x (963), vs plain-before opening 0.87x (86); correlational, vendor library.
- What it does: Show a glimpse of the finished result, a split/blurred contrast, or name the size of the gap in frame one, then cut back to the start. Viewer knows the destination and stays for the route; full reveal is saved for the end so the glimpse is a promise, not the payoff spent early.
- ProofCut application: Scene template `payoff_flash (0.3–0.8s) → start state → process → full reveal`, with clip-selection rule preferring the clearest result clip for frame 1. Gate: sound-off 1.5–2s test — can a stranger tell something is about to change? Applies to cleaning/DIY/beauty/fitness/restoration and, by analogy, messy→clean dashboard/desktop for invisible niches.
- Effort: M · Priority: high · Status: built (brain prompt first-second/result-first rule; payoff-flash scene template deferred)

### Revelation structure
- Category: storytelling
- Source: SynVoice Shorts playbook; web blog; https://synvoice.io/blog/youtube-shorts-scripts ; date found 2026-12-12. Metrics returned: described as highest-performing structure across niches in that guide — no underlying dataset returned.
- What it does: State what viewers believe/do, show it is wrong or incomplete, then explain the truer mechanism briefly. The instant knowledge gap carries retention, provided the claim is true and delivered fully rather than teased.
- ProofCut application: Template for facts/science/finance/how-to: `belief → contradiction evidence (clip/stat/demo) → mechanism → implication`. Gate: source/evidence field required for the demolition claim; human approval checks factual support before voice generation. Knowledge Book entry with "when not to use" (weak evidence, manufactured controversy).
- Effort: S · Priority: high · Status: built (brain structure revelation + evidence rule)

### Story-twist compression
- Category: storytelling
- Source: SynVoice Shorts playbook; web blog; https://synvoice.io/blog/youtube-shorts-scripts ; date found 2026-12-12. Metrics returned: suggested split ~15s setup / 15s escalation / 10s twist in a ~40s short.
- What it does: A mini-narrative where escalation raises stakes or narrows options, and the ending recontextualises the setup. Predictable twists earn no shares; the twist must be genuinely surprising yet retrospectively fair.
- ProofCut application: Template with `setup_fact`, `escalation_turn`, `twist_recontextualisation`; clip/BGM/meme cues mapped to escalation and twist beats. Gate: twist must reference an earlier planted detail (callback field) so it does not feel random; approval prompt asks "could viewer guess this by halfway?"
- Effort: M · Priority: medium · Status: new

### Before/after with checkpoints and proof conditions
- Category: format
- Source: Blossom before/after analysis; web blog; https://blossai.com/blog/before-and-after-videos ; date found 2026-12-12. Metrics returned: plain before/after structure median 1.39x account-usual views (4,404 videos) vs typical video 2.25x (51,473) in last-180-days slice — i.e. structure alone underperforms; opening promise is the separator (entry 6). Suggested lengths: simple change 15–30s, complex toward 60s.
- What it does: Middle cuts must each look visibly different (progress, not effort), staged checkpoints make the wait feel finite, and matching angle/light/distance plus a continuous "seam" shot make the after believable. One retained flaw can read as real.
- ProofCut application: Template + clip gate: every middle scene tagged with visible state change; duplicate-looking consecutive clips flagged as filler; stage counter overlay option ("stage 2 of 4" style, wording generated per niche); proof checklist (matched conditions, seam shot, honest time marker) in approval UI. Strong for cleaning, DIY, restoration, beauty, fitness-with-proof; require visual proxy for invisible outcomes.
- Effort: M · Priority: medium · Status: new

### Pattern-interrupt cadence audit
- Category: retention
- Source: Libi / Nagel Labs, web/blog, https://libi.nagellabs.com/blog/cut-every-1-4-seconds-pacing-science-folklore , date found 2026-12-12. Metrics returned: OpusClip pattern-interrupt-every-~4s figure 58% vs 41% (same study as entry 13); working intervals cited include direct-response 0.8–1.5s average shot, explainer 2–3s talking head, storytime/vlog 3–5s, cinematic 4–8s.
  - Corroborating/merged source (Pattern-interrupt cadence placed before predicted dips, alternating type): QuickReel pattern-interrupt timing guide (published 2026-11-11); web blog; https://quickreel.io/blog/pattern-interrupts-short-video ; date found 2026-12-12. Metrics returned: recommends one interrupt every 5–7s (~4 in 30s at ~3/9/16/23s; 8–9 in 60s), placed 1–2s before dips. Note conflict: other returned sources suggest visual change every ~2–4s or 3–5s (Skills-Locker, Komet) — cadence is niche/pace dependent and should be A/B tested, not hard-coded as truth.
  - Corroborating/merged source (Pattern interrupts on a cadence): Abdullah Abbasi, YouTube, https://www.youtube.com/watch?v=rCyc1pF6hvo — found 2026-12-12 — metrics: 4,732 views, 167 likes, 11 comments, 34s. Supporting: Motion Array Tutorials, https://www.youtube.com/watch?v=6uadZRRVBkk — 9,475 views, 293 likes, 17 comments, 9m01s
- What it does: Pushes back on a universal ultra-fast cut rule: cadence should follow format, the opening seconds carry most retention weight, and recognisably frantic editing can itself trigger swipe-away. Slower formats use cuts for emphasis, not tempo.
- ProofCut application: Pacing profiles per niche/format (ad, explainer, story, cinematic, demo) set target visual-change intervals; QA audits gaps against the chosen profile — not a global 1.4s rule — and reports first-8-seconds average shot length so templates do not drift frantic by default. Place varied interrupts before predicted attention dips; use format-specific cadence rather than a universal interval.
- Effort: M · Priority: high · Status: built (CADENCE_PROFILES per format + audit)

### Cut-on-information, jump/punch-in choice and restraint
- Category: editing
- Source: Monty, web/blog, https://www.monty.fast/blog/how-to-edit-talking-head-videos/ , date found 2026-12-12. Metrics returned: OpusClip analysis of 500 TikTok videos cited as 58% average retention with a pattern interrupt every 4s vs 41% static; digital punch-in scale cited at no more than 110–120% (Nikon guide, via page); silence cuts >0.5–0.7s solo talking head, >0.3–0.5s tutorials (ChatCut, via page).
  - Corroborating/merged source (Cut on information, not on a fixed beat (comprehension cadence)): MANDEN Reels retention guide; web blog; https://manden.pages.dev/blog/instagram-reels-retention ; date found 2026-12-12. Metrics returned: working benchmark average watch time >50% of length strong for short reels, >35% healthy for 30–60s (author benchmark, judge vs own last ten).
  - Corroborating/merged source (Retention-editing restraint (don't over-cut)): Cutting Concepts, YouTube, https://www.youtube.com/watch?v=nlWcTZwKsas — found 2026-12-12 — metrics: 106,655 views, 6,552 likes, 484 comments, 5m22s. Counterpoint: LOGAN SMITH, https://www.youtube.com/watch?v=IPW-MF8Kp0I — 392,525 views, 17,037 likes, 1,190 comments, 11m16s
- What it does: Defaults to visible jump cuts after pause/filler trim, and spends punch-ins only where the head visibly jumps, a number/verdict/punchline lands, framing has run long, or returning from B-roll. Alternates normal/punched framings instead of stacking zoom on every cut.
- ProofCut application: For avatar/talking/stock-face scenes, planner tags each cut `jump | punch` with a reason; renderer alternates two crop levels within the 110–120% guard and QA flags zoom drift (monotonic scale increase) or punch-ins with no emphasis reason. Choose jump cut vs punch-in by information change, alternate two framings, and guard against over-cutting.
- Effort: M · Priority: high · Status: new

### Promise-matched CTA chosen at outline
- Category: CTA
- Source: Superdirector CTA glossary (citing Mosseri Jan 2025 signals and HubSpot CTA study); web; https://superdirector.app/glossary/cta ; date found 2026-12-12. Metrics returned: Mosseri named watch time, likes, sends per reach as top Reels signals (sends weighted more for unconnected reach); HubSpot personalised CTAs +202% vs basic across >330,000 placements (2018, web CTA context — transfer to reels is an analogy). Also: if only ~35% reach final 2s, end-only CTA addresses only that slice (illustrative).
- What it does: One CTA per video, matched to what the content promises: tutorial→save, debate→comment, series→follow for next part, demo→link only after questions answered. Sends work hardest when the recipient is named ("send this to the [specific person] who…"). Placement follows value: save prompt near most useful frame/final seconds, comment prompt earlier inside tension; weak/generic CTA can underperform none.
- ProofCut application: Outline field `primary_cta {type, placement_beat, named_recipient_or_reason}` required before scripting; generator banned from stacking like/comment/share/follow. Templates per niche/goal; approval check "has content earned this ask by this beat?" Caption CTA mirrors in-video ask. Knowledge Book entry: CTA-by-promise matrix.
- Effort: S · Priority: high · Status: built (promiseMatchedCta + prompt, one CTA rule)

### Retention-graph shape diagnostics
- Category: retention
- Source: SynVoice Shorts playbook; BioGPT hook article; MANDEN; web blogs; https://synvoice.io/blog/youtube-shorts-scripts , https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ , https://manden.pages.dev/blog/instagram-reels-retention ; date found 2026-12-12. Metrics returned: BioGPT benchmarks table (e.g. TikTok healthy 70–80% at 3s, viral 85%+; Reels 60%+ 3s hold; Shorts 65%+ through intro) — compiled secondary benchmarks, verify per account.
- What it does: Graph shape localises the fault: bleed before 3s = hook; hold to 3s then shelf at ~10s = handoff; steady decline = flat beats; cliff at 5–8s = slow post-hook setup; U-shape = best material buried; accelerating late decline = overlong; sharp single-timestamp drop = confusion at that beat. Fix that timestamp/beat, not the whole video.
- ProofCut application: Post-publish feedback loop (manual import/screenshot values initially): user enters 3s hold, average watch %, completion, drop timestamps; ProofCut maps shape→rewrite action for next variant (new hook vs move beat earlier vs cut weakest beat vs clarify line) and stores per-style learning in Knowledge Book. No auto-repost; human approves re-cut.
- Effort: L · Priority: medium · Status: new

### Hook variant testing discipline
- Category: hook
- Source: BioGPT (five opening lines, same clip) and SynVoice (3 variants per Short); web blogs; https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ and https://synvoice.io/blog/youtube-shorts-scripts ; date found 2026-12-12. Metrics returned: BioGPT author test range ~4k–90k views from opening line alone (own accounts); SynVoice claims first-vs-third hook draft often separates ~40% vs ~70% retention (unreferenced in returned text).
- What it does: Hooks are treated as testable structures, not inspiration: generate several formula-diverse variants, keep payoff/edit constant where possible, judge on 3-second retention. A hook bank tagged by structure and performance compounds over time; retire tired patterns.
- ProofCut application: Generation always returns 3–5 hook variants spanning different formulas/triggers (not paraphrases), with predicted trigger tags; approval UI picks one and optionally exports alternate-opening cuts. Hook bank table: niche, formula, text, 3s hold, completion, date — feeds future ranking. Gate: variants must differ in mechanism, checked by tag diversity.
- Effort: M · Priority: high · Status: new

### Proposition by second 3, hook through second 6
- Category: hook
- Source: TikTok Ads Help Center, creative best practices (updated 2025-06-14 as returned); official platform guidance (ads context); https://ads.tiktok.com/resources/help/article/creative-best-practices ; date found 2026-12-12. Metrics returned: hook prioritised in first 6s; proposition introduced in first 3s; captions/text overlays 5–10 words per second. Related TikTok Creative Codes summary returned "90% of ad recall impact within first six seconds" and CTA-card recall/likeability lifts — older ad research (2020–2022 sources per Terrads summary), direction only.
- What it does: Two opening jobs with different deadlines: viewer knows what is offered/about by ~3s, and suspense/surprise/emotion carries through ~6s. Structure is hook → selling points/body → clear CTA, with transitions/graphics to retain, native vertical sound-on presentation for ads.
- ProofCut application: Timing gate in script spec: `proposition_deadline=3s`, `hook_payoff_or_escalation_by=6s`; caption chunking check against readable words-per-second for overlay text (separate from caption styling). For organic reels treat as a clarity deadline, not an ad template; do not force product/CTA structure onto entertainment/story formats.
- Effort: S · Priority: medium · Status: built (folded into first-second + four-mistake delay checks)

### Hook–stakes–payoff 60-second story
- Category: storytelling
- Source: Danial Roshanfekr • AI, YouTube, https://www.youtube.com/watch?v=9MApbshyE8Q — found 2026-12-12 — metrics: 168 views, 5 likes, 1 comment, 15m04s (low traction; n=1 lead, technique itself is a standard ad structure)
- What it does: Compresses a selling story into hook, raised stakes (what is lost if nothing changes), and payoff, timed for a one-minute vertical ad/reel.
- ProofCut application: A named "60s story that sells" format for business buyers (local shops, coaches, D2C): three labelled beats with word budgets per beat, stakes line required before product mention. Distinct from generic educational scripts ProofCut already generates.
- Effort: S · Priority: medium · Status: new

### Animated caption style presets
- Category: captions
- Source: Matt Loui, YouTube, https://www.youtube.com/watch?v=YddyvmAFxnY — found 2026-12-12 — metrics: 779,967 views, 20,207 likes, 396 comments, 5m55s
  - Corroborating/merged source (Word-by-word caption highlighting synced to voice): Julian Hönger, YouTube, https://www.youtube.com/watch?v=IHas-PkvyQg — found 2026-12-12 — metrics: 118,300 views, likes not returned, 75 comments, 47s
  - Corroborating/merged source (ASS kinetic caption templates (word-grow, pop, elastic, shake)): agskills.dev / JosiahSiegel ffmpeg-kinetic-captions, web/skill index, https://www.agskills.dev/JosiahSiegel/claude-plugin-marketplace/ffmpeg-kinetic-captions , date found 2026-12-12. Metrics returned: repo stars 67, forks 12 (as returned); example durations 150–400ms for pop/grow/elastic/shake effects. A retention claim on the page was not independently verified — do not quote it as fact.
- What it does: Builds captions with eased, sliding/scaling word entrances rather than hard pops, giving a polished "smooth" look popular in talking-head and educational reels.
- ProofCut application: Add caption animation presets (smooth slide, scale-pop, karaoke highlight) as buyer-selectable styles with safe-zone-aware positioning; default new niches to smooth instead of static burned-in text. Offer smooth slide/scale, word-by-word highlight and ASS kinetic templates with readability guards.
- Effort: M · Priority: high · Status: new

### Hinglish / Hindi caption modes
- Category: captions
- Source: Akash Kahar, YouTube, https://www.youtube.com/watch?v=RONTKMZhXzA — found 2026-12-12 — metrics not fetched. Supporting: The Hat Tech, https://www.youtube.com/watch?v=0yzyPPlSFKU (Hindi caption tutorial, metrics not fetched)
- What it does: Workflows for automatic Hinglish (Roman-script Hindi mixed with English) captions, which is how a large share of Indian reel audiences actually read on-screen text.
- ProofCut application: Caption language modes: English, Hindi (Devanagari), Hinglish (Roman). Transliteration pass on the script before caption rendering, with buyer preview. This is a differentiator for Indian SMB/creator buyers that global tools handle poorly.
- Effort: M · Priority: high · Status: built as mode plumbing (prompt + script audit + Studio select/preview; no transliteration engine)

### Text-behind-subject masking
- Category: visual
- Source: Ben Kaluza, YouTube, https://www.youtube.com/watch?v=bw8uFqkm3vY — found 2026-12-12 — metrics: 3,996,031 views, 136,234 likes, 823 comments, 34s
- What it does: Places large title text behind the person in frame using subject cutout/masking, creating depth and a strong first-frame poster look.
- ProofCut application: For talking-head/uploaded footage, auto-segment subject, render hook title behind them for the first 1–2 seconds, then transition to normal captions. Needs a segmentation model; gate behind a quality check so bad masks fall back to plain overlay.
- Effort: L · Priority: medium · Status: new

### Progress bar / countdown overlay
- Category: retention
- Source: Teddy Tutorials, YouTube, https://www.youtube.com/watch?v=OV69a9XVHe4 — found 2026-12-12 — metrics: 118 views, 6 likes, 0 comments, 2m19s (low traction; technique widely used, source is n=1)
- What it does: Adds a thin progress/countdown bar so viewers can see the end approaching, reducing mid-video abandonment on longer reels.
- ProofCut application: Optional progress bar rendered in safe zone, segmented by beat (hook/body/payoff) rather than plain linear, so it also signals structure. A/B-able per buyer; default off for sub-20s reels.
- Effort: S · Priority: low · Status: new

### Kinetic typography scenes
- Category: typography
- Source: Matt Loui, YouTube, https://www.youtube.com/watch?v=Shgr6TkJTDI — found 2026-12-12 — metrics: 1,039,369 views, 31,768 likes, 314 comments, 12m47s
- What it does: Animates words themselves — scaling, tracking, compounding motion — so typography carries a scene when no good footage exists. Note: this is motion typography, distinct from the excluded typography type-scale work.
- ProofCut application: Fallback scene type: when clip sourcing fails or rights are unclear for a beat, render a kinetic-type scene from the script line instead of a weak stock clip. Also useful for quote/stat beats.
- Effort: M · Priority: medium · Status: new

### Layered reel render stack
- Category: editing
- Source: NSB Pictures (Indian creator), YouTube, https://www.youtube.com/watch?v=LTXpNz_ymrs — found 2026-12-12 — metrics: 3,555,995 views, 108,249 likes, 1,735 comments, 45m11s
- What it does: Full live reel edit in a fixed layer order: trim, add B-roll, background removal/green-screen, backgrounds and overlays, custom transitions, motion/keyframing, picture-in-picture, text/graphics, sound design, then BGM and export settings. Chapter order confirmed via browser.search.
- ProofCut application: Adopt this as ProofCut's canonical render pipeline order and QA checklist (each layer independently toggleable in approval), so generated reels match how Indian editors actually build them; missing-layer warnings (e.g. no SFX pass) before export.
- Effort: M · Priority: high · Status: new

### Studied-hooks corpus
- Category: hook
- Source: heyDominik, YouTube, https://www.youtube.com/watch?v=Xqy9L-88wcw — found 2026-12-12 — metrics: 899,249 views, 25,044 likes, 748 comments, 20m07s
- What it does: Derives hook patterns from studying a large corpus of hooks rather than anecdotes, then turns the recurring structures into reusable templates.
- ProofCut application: Build ProofCut's own hook template library tagged by niche/family with performance feedback from buyers' posted reels (human-approved posting, results imported later), so templates improve from real outcomes instead of static prompts.
- Effort: L · Priority: medium · Status: new

### Per-word vs per-phrase caption reveal rule
- Category: captions
- Source: QuickReel, web/blog, https://quickreel.io/blog/word-by-word-animated-captions , date found 2026-12-12. Metrics returned: ~75% muted viewing (Verizon Media/Sharethrough 2017, cited on page); page published 2026-11-15.
- What it does: Chooses reveal granularity from speech type, not trend: single-word firing for fast/punchy lines, 2–4 word chunks with in-chunk highlight for explanatory/story lines, whole-line when the visual already carries attention. Concentrates motion in the hook and eases off after, because uniform bounce for a full minute becomes visual static.
- ProofCut application: Add a per-scene `captionReveal: per-word | per-phrase | static` decision in the script/voice stage (pace + niche + scene purpose), defaulting explainers/finance to per-phrase and comedy/hot-take hooks to per-word. QA flag: per-word used on slow explanatory scene, or identical animation intensity across >30s.
- Effort: M · Priority: high · Status: built (captionRevealMode decision function; render wiring deferred)

### Caption highlight, timing-drift and reading-rate guards
- Category: captions
- Source: AutoCaptions.video, web/blog, https://www.autocaptions.video/blog/word-by-word-animated-captions , date found 2026-12-12. Metrics returned: BBC subtitle guidance cited as 160–180 wpm, roughly 0.3s/word minimum.
- What it does: Keeps exactly one active-word treatment (colour, scale, or box — not stacked), lights the word on its syllable rather than a beat late, and widens chunks when fast speech would break minimum reading time. Also notes ASS karaoke tags can carry the highlight timing.
- ProofCut application: Caption style schema enforces a single `highlightMode`; export QA checks (a) highlight start vs word timestamp drift, (b) words-per-caption and minimum on-screen duration, auto-widening to 2–3 word chunks under fast TTS. Human approval preview shows drift warnings per line.
- Effort: M · Priority: high · Status: built (captionReadabilityAudit reading-rate guard; drift check deferred)

### Caption contrast treatment hierarchy
- Category: captions
- Source: Blitzcut, web/blog, https://blitzcutai.com/blog/how-to-make-captions-look-professional , date found 2026-12-12. Metrics returned: WCAG 4.5:1 AA / 7:1 AAA contrast cited; white-on-black 21:1 cited.
- What it does: Treats legibility as a background-independence problem: plain coloured text disappears on bright/busy footage, so a background box is most reliable, then a solid stroke, then shadow. Base text stays high-contrast (white/yellow); brand colour is reserved for accents.
- ProofCut application: Caption presets ship only with a guaranteed treatment; QA samples the frame behind each caption (bright sky, white wall, busy stock) and estimates contrast, auto-escalating stroke→box when it would fail. Niche accent colours apply to the active word only, never the whole line.
- Effort: M · Priority: high · Status: new

### Kinetic emphasis rationing
- Category: captions
- Source: Motiongist, web/guide, https://motiongist.com/guides/kinetic-typography-explained , date found 2026-12-12.
- What it does: Separates three layers — word captions for comprehension, one or two staged key words mid-frame for emphasis, and a diagram/number for explanation. Emphasis (colour, weight, box, shake, entry direction) works only when rare: at most one emphasised word per sentence, and not every sentence; entry direction can carry meaning (rise=growth, drop=consequence, opposing slides=comparison).
- ProofCut application: Script stage tags ≤1 `emphasisWord` per sentence with a reason (number, verdict, contrast); renderer stages it separately from captions. QA warns when emphasis density exceeds the ration or when full script is rendered as big moving text.
- Effort: M · Priority: medium · Status: built (folded into caption guards: one emphasised idea per caption)

### Five-layer sound pass and phone-speaker check
- Category: sound
- Source: Jayde Records, web/blog, https://jayderecords.com/blog/sound-design-for-short-videos/ , date found 2026-12-12.
- What it does: Builds sound in separate layers after picture lock — voice, music, ambience/room tone, foley for implied actions, and design effects for punctuation. Ambience joins cuts and hides gaps; foley makes visible actions feel real; design effects stay short and cut-timed. Final check is on a phone speaker.
- ProofCut application: Timeline model keeps the five layers separate through approval so levels can change independently; stock/clip scenes get a low ambience bed under jump cuts, and export QA includes a phone-speaker simulation note / mono check before approval.
- Effort: M · Priority: medium · Status: new

### BGM ducking, EQ carve and loudness master
- Category: sound
- Source: SpeakSay, web/blog, https://www.speaksay.com/blog/background-music-voiceover-mixing-guide-2026 , date found 2026-12-12. Metrics returned: music 12–18 dB below narration while speaking; duck attack 100–250ms, release 400–800ms, hold 200–400ms; broad 3–6 dB cut on music around 800Hz–3kHz; voice high-pass 80–100Hz; Reels/TikTok loudness cited −14 to −16 LUFS, true-peak ceiling −1 dB.
- What it does: Keeps voice intelligible by relationship, not absolute volume: music dips under speech and rises in real gaps, with slow release to avoid pumping between sentences, plus an EQ valley in the music where speech clarity lives. Loudness is checked once at the end.
- ProofCut application: Default BGM chain = base level + sidechain/manual ducking with the above time constants + midrange carve; instrumental tracks preferred under voice. Export QA reports integrated LUFS, true peak, and music-under-voice gap; approval preview A/Bs ducked vs flat.
- Effort: M · Priority: high · Status: new

### Delayed meme punchline
- Category: format
- Source: CapCut, web/guide, https://www.capcut.com/create/ai-video-generator/delayed-punchline-video , date found 2026-12-12. Supporting source: ExpoCut, https://expocut.com/blog/make-a-meme-video.html (freeze on punchline, zoom punch on reaction, SFX on the hit; one short caption line).
- What it does: Shows setup first, holds a short pause, then reveals a second line that changes one detail — setup and punchline are separate timed layers, never both on screen at the open. Reaction must read with sound off, face/eyes/mouth stay uncovered, and the punchline lands near the expression change, optionally with freeze + zoom + one SFX.
- ProofCut application: Meme scenes are structured as `setupText`, `pauseMs`, `punchlineText`, `reactionClip` with rights/licence field required; renderer times punchline to expression-change frame, keeps text clear of face and safe zones, and QA rejects memes where both lines appear together or the clip already gives away the joke.
- Effort: M · Priority: medium · Status: new

### Transition map with motion matching
- Category: editing
- Source: Domer, web/blog, https://domer.io/blog/seamless-scene-transitions-short-video-guide , date found 2026-12-12. Supporting source: Domer viral transitions, https://domer.io/blog/viral-tiktok-transitions-editing-workflow (transition resolving in 3–6 frames at 30fps reads instant; past ~10 frames reads as an effect).
- What it does: Plans the joints, not just the shots: each shot pair gets a named transition (match cut on shape/motion/colour, whip pan, object/hand wipe, mask, seamless loop) and the visual element carrying it. Continuity of motion direction/speed/screen position, light, composition, and rhythm makes the cut feel seamless; overlap of a few frames is where blur/mask work lives.
- ProofCut application: Scene planner emits a transition map between stock/AI clips; renderer only offers transitions it can execute cleanly (hard cut on matched motion, whip with directional blur + whoosh peak-aligned, object wipe when a foreground occluder exists, loop-matched end frame). QA flags transition duration >~10 frames or direction mismatch.
- Effort: L · Priority: medium · Status: new

### Text-role consistency system
- Category: typography
- Source: ScientificDev (CapCut course module), web, https://www.scientificdev.net/courses/capcut-from-basics-to-professional/on-screen-text-that-improves-clarity/ , date found 2026-12-12.
- What it does: Assigns each on-screen text a single role — hook headline, section title, supporting label, lower third, subtitle, CTA — with consistent position, word budget, and hold behaviour through the video, so the viewer always knows what to read first. Readability beats decoration; supporting text must not compete at headline weight. (Size values on the page are not reproduced here per the type-scale exclusion.)
- ProofCut application: Overlay schema requires `role` per text element; renderer enforces role position/hold/word-budget and prevents two headline-role elements competing in one scene. Approval preview lists overlays by role so a human can spot hierarchy collisions quickly.
- Effort: S · Priority: medium · Status: built (folded into type-scale roles + rapid-list layout)

## Cross-cutting cautions
- Do not turn creator/vendor benchmarks into product claims without ProofCut first-party tests; retention diagnostics and hook-variant testing are included to replace secondary benchmarks with buyer data.
- Meme, reaction, SFX and BGM assets need rights/licence handling and human approval; licence-unknown assets must be labelled as such.
- Cadence advice conflicts across sources; implement format/niche-specific audits and restraint guards rather than universal ultra-fast cutting.
- Safe-zone numbers differ between ad-template and organic guidance; choose one documented convention per platform and expose it in preview QA.

### Priority sources to mine (flagged by Naman, 12 Dec 2026)
- Category: storytelling / editing / ideation
- Source: Instagram reel https://www.instagram.com/reel/DfC8uAyytMp/ by @andcutit (Harshvardhan Sharma, video editor; 30,445 likes when checked 2026-12-12) — "if I forgot everything about video editing, I would re-learn from these three videos". Format note from the reel itself: a pop-culture movie clip (MJ forgetting Peter) as the hook, tied directly to the premise — premise-matched clip hook worth distilling.
- Videos to mine for techniques, in his order:
  1. Under The Radar — "How to Create Content No One Else Can" — https://www.youtube.com/watch?v=ttdBbHyK7yE (creator was Iman Gadzhi's lead editor, per the reel)
  2. Ritu Solanki — "Struggling With Ideas? Watch This Before You Start Editing in 2026" — https://www.youtube.com/watch?v=T6VLsGIYqeQ
  3. Nextcore — "How to generate the most Creative Ideas (even if you are not creative)" — https://www.youtube.com/watch?v=UZ_peeloxAA (called "an absolute gold mine" in the reel)
- ProofCut application: mine each video for concrete techniques (ideation systems, originality/differentiation, creative process), add them as individual backlog entries with this provenance, and distill the brain-relevant ones into Knowledge Book / prompt rules / gates.
- Effort: M · Priority: high · Status: built (all three videos mined 12 Dec 2026 via Gemini video understanding, gemini-3.5-flash fileData; entries below; premise-clip hook distilled)

## Mined priority sources (12 Dec 2026)
Route that worked: Gemini video understanding with the YouTube URL as fileData (custom.gemini connector credential, model gemini-3.5-flash; gemini-2.5-flash is retired for this key). Extractions are model-mediated paraphrases, n=1 per video, not human-verified transcripts. Flagged by Naman via Instagram reel DfC8uAyytMp (@andcutit).

### Premise-matched pop-culture clip hook
- Category: hook
- Source: @andcutit, Instagram, https://www.instagram.com/reel/DfC8uAyytMp/, sent by Naman 2026-12-12 (the reel's own format trick); corroborating: Nextcore pop-culture visual reinforcement (below)
- What it does: Opens with a recognisable movie clip whose scene embodies the premise (forgetting everything, then re-learning), so the concept lands emotionally before explanation.
- ProofCut application: Hook family `premise_clip` in the brain plan; clip sourced via YouTube/Instagram lanes, licence unknown, human approval is the control. KB entry kb-brain-premise-clip-hook.
- Effort: S · Priority: high · Status: built + live-sourced batch 7 (scene 1 YouTube premise clip, licence unknown; title-term match only — frames were felt squirrel/hills animation, judge called it mismatched, originality stayed 2; vision frame verification BUILT batch 9, unit-proven; not live-proven — premise sourcing found no title-matched candidate in either B9 run, originality stayed 2)

### Creative cocktail + personal memory anchoring
- Category: ideation / storytelling
- Source: Under The Radar, "How to Create Content No One Else Can", https://www.youtube.com/watch?v=ttdBbHyK7yE — mined 2026-12-12 via Gemini video understanding (n=1, model-mediated)
- What it does: Originality as a mix of personal history, flow state and curated external influence instead of copying templates; abstract points grounded in a specific personal memory; ideation (non-linear metaphors) separated from execution (precise tool work); quality-filtered inputs.
- ProofCut application: Brain prompt originality rule — anchor one point in creator-supplied detail, never invent memories/proof. KB entry kb-brain-originality-anchoring. First-principles motion building deferred (render primitives, L).
- Effort: M · Priority: high · Status: built (prompt + KB, 12 Dec 2026)

### Artificial constraints + A+B=C signature blend + ugly phase
- Category: ideation / format / editing
- Source: Ritu Solanki, "Struggling With Ideas? Watch This Before You Start Editing in 2026", https://www.youtube.com/watch?v=T6VLsGIYqeQ — mined 2026-12-12 via Gemini video understanding (n=1, model-mediated)
- What it does: Lock style variables (palette, type, sound) to cut decision fatigue; combine core niche A with a secondary layer B for a signature C; complete a rough end-to-end draft before polishing; repeat signature markers for recognisability; presentation/layout makes standard assets feel fresh.
- ProofCut application: Style lock recorded in brain plan; A+B blend in brain prompt/KB kb-brain-idea-stacking; ugly-phase already matches draft-then-polish pipeline. Presentation-first layout containers deferred.
- Effort: M · Priority: high · Status: built (style lock + prompt + KB, 12 Dec 2026)

### Idea stacking (recombination) + setting swap
- Category: ideation / format
- Source: Nextcore, "How to generate the most Creative Ideas (even if you are not creative)", https://www.youtube.com/watch?v=UZ_peeloxAA — mined 2026-12-12 via Gemini video understanding (n=1, model-mediated)
- What it does: Creative ideas come from recombining existing concepts across unrelated domains, fed by a cross-domain idea log; swapping one key variable of a standard format (setting, medium) differentiates it; abstract claims reinforced with recognisable pop-culture cuts; selective keyword highlighting in text.
- ProofCut application: Brain prompt domain/setting-swap rule; KB kb-brain-idea-stacking. Cross-domain idea logging deferred (needs a capture surface); kinetic keyword highlighting partially covered by caption guards.
- Effort: M · Priority: high · Status: built (prompt + KB, 12 Dec 2026)

## From Naman's saved reels (checked 2026-12-12)
### Text-animation catalogue (18 named effects)
- Category: captions / typography
- Source: @bendoescareer, Instagram, https://www.instagram.com/reel/DgoQJnxt4pA/, found 2026-12-12 (from Naman's saved reels); 1,727 likes (saved-posts listing)
- What it does: Rapid-fire demo of 18 named text-animation effects in under 18 seconds — split-flap, typewriter, scramble-decode, mask rise, gradient flow, word stagger, variable weight, marker highlight, number count-up, rotating word, scroll reveal, outline-to-fill, RGB glitch, text on a path, squiggle underline, 3D extrude, text mask, strike-and-replace — each shown live while an accumulating numbered list builds on the left.
- ProofCut application: A named caption/title animation preset library the brain can pick per niche/mood (e.g. scramble-decode for tech, marker highlight for education, strike-and-replace for myth-busting price/claim flips, number count-up for finance stats). Implement as ASS/ffmpeg-renderable presets with readability guardrails; brain selects, user can override.
- Effort: M · Priority: high · Status: built (batch 2, 12 Dec 2026: TEXT_ANIMATION_PRESETS + selectTextAnimation in brainRules; 13/18 ASS-feasible, 5 deferred; KB kb-brain2-text-animation-selection)

### J/L-cut audio overlap + B-roll jump fix
- Category: editing
- Source: @willasvlogs, Instagram, https://www.instagram.com/reel/DgBABKayud0/, found 2026-12-12 (from Naman's saved reels); 131,221 likes (saved-posts listing)
- What it does: When a chunk is cut out and the jump is visible, overlap the audio across the cut (voice continues uninterrupted) and lay a B-roll shot over the seam so the visual transition reads smooth instead of broken.
- ProofCut application: Seam-smoothing rule in the renderer for Upload-to-Reel and clip assembly: at every hard cut in talking-head footage, extend audio across the seam and cover with a relevant B-roll/stock insert; lint flags uncovered jump cuts.
- Effort: M · Priority: high · Status: built (batch 2: seamLint auditSeams/seamPlan wired into pipeline advisory; audio-overlap render change deferred; KB kb-brain2-jl-cut-seam-rule)

### Composition overlays (Fibonacci, vanishing point, thirds, frame-in-frame)
- Category: visual
- Source: @jxframes (Josh Choi), Instagram, https://www.instagram.com/reel/De0isd0pD-C/, found 2026-12-12 (from Naman's saved reels); 210,125 likes (saved-posts listing)
- What it does: Four classic composition principles demonstrated on real footage with graphic overlays — Fibonacci/golden spiral, vanishing point, rule of thirds, frame-in-frame — showing where the subject sits in each.
- ProofCut application: Composition scoring for sourced/stock clips and crop decisions: prefer clips/crops where subject lands on thirds/spiral focal points; frame-in-frame as a layout option for reaction/list formats; auto-reframe vertical crops toward composition focal points instead of centre-crop.
- Effort: M · Priority: high · Status: built (batch 2: compositionScore scoring + verticalCropWindow + frame-in-frame geometry; renderer crop wiring deferred; KB kb-brain2-composition-scoring)

### Automated clipping stack (yt-dlp + AutoClip + Postiz)
- Category: format / editing (tooling)
- Source: @nick_saraev, Instagram, https://www.instagram.com/reel/Dgg4wPFhn8T/, found 2026-12-12 (from Naman's saved reels); 3,627 likes (saved-posts listing)
- What it does: Three free open-source repos wired into an autonomous clipping channel: yt-dlp pulls long video/livestreams, AutoClip finds viral moments, cuts them, speaker-tracks, crops vertical and adds subtitles, Postiz schedules to TikTok/Shorts/Reels. Note ProofCut hard rules: Postiz is AGPL (do not embed); auto-posting conflicts with human-approval rule.
- ProofCut application: Study AutoClip's viral-moment detection + speaker-tracking vertical crop as reference for ProofCut's own long-to-short lane (Upload to Reel / clip-finding); do not embed Postiz (AGPL) and keep human approval before any posting. Licence-check AutoClip before any code reuse.
- Effort: L · Priority: medium · Status: deferred (reference only: Postiz AGPL do-not-embed, auto-posting conflicts with human approval; AutoClip licence check pending)

### Code-rendered motion graphics from a prompt (storyboard-first)
- Category: visual / editing (tooling)
- Source: @mr.pynk, Instagram, https://www.instagram.com/reel/Df2q9FtuPc1/, found 2026-12-12 (from Naman's saved reels); 8,864 likes (saved-posts listing)
- What it does: A Claude skill turns one sentence + brand assets into a motion-design brief, then a numbered storyboard for approval, then renders the full animation as code to 4K video — no image/video generation models, no per-credit cost. Examples: album-art animation, fitness 3D objects, logo light-trail intro.
- ProofCut application: Storyboard-approval step + code-rendered (Remotion/ffmpeg-style) motion-graphic scenes as a scene type: logo stings, stat animations, product highlights generated deterministically instead of AI video. Fits human-approval gate naturally (approve storyboard, then render).
- Effort: L · Priority: medium · Status: deferred (L: storyboard-approval scene type; not in batch 2)

### Editing fundamentals stack (cuts → pacing → captions → sound → grade → motion → story → finish)
- Category: editing
- Source: @edits.by_arshad, Instagram, https://www.instagram.com/reel/DexGAQfNdkl/, found 2026-12-12 (from Naman's saved reels); 8,340 likes (saved-posts listing)
- What it does: Hindi announcement of a 30-day rebuild-from-zero challenge arguing effects alone don't hold viewers; curriculum order: cuts, pacing, captions, sound design, cinematic colour grading, motion graphics, storytelling, professional finishing — each followed by a real project, day-30 before/after comparison.
- ProofCut application: Use as a QA checklist ordering for the critique/judge: score cuts/pacing/captions/sound/grade/motion/story/finish separately so a reel can't pass on effects while fundamentals fail; before/after comparison view in approval UI.
- Effort: S · Priority: medium · Status: built (batch 2: fundamentalsJudge 8-dimension scores + gate capping + Stage-4 judge prompt; KB kb-brain2-editing-fundamentals-stack)

### Creativity inputs system (idea graveyard, cross-domain stealing)
- Category: storytelling / ideation
- Source: @matebreton, Instagram, https://www.instagram.com/reel/DgsqxtNz93c/, found 2026-12-12 (from Naman's saved reels); likes not returned in listing
- What it does: Ten ways to become more creative, delivered as a rapid list with corner images: keep an idea graveyard, learn something unrelated, watch foreign films, study ads (better storytelling than many movies), ridiculous creative challenges, combine two unrelated things, make before consuming, collect conversations, spend time with different thinkers, copy process not product.
- ProofCut application: Ideation rules in the brain: idea-graveyard (recycle rejected hooks/angles into new combinations), forced unrelated-combination prompts (A+B=C already distilled from Ritu Solanki — corroborates), ad-structure templates as script skeletons, cross-niche/cross-country reference mining in sweeps.
- Effort: S · Priority: medium · Status: built (batch 2: brain prompt idea-graveyard/process-not-product line; KB kb-brain2-creativity-inputs-idea-graveyard)

### Instagram SEO keywords over hashtags (platform claim — verify)
- Category: CTA / platform mechanics
- Source: @techworldmatrix, Instagram, https://www.instagram.com/reel/Df9QsuthtEA/, found 2026-12-12 (from Naman's saved reels); likes not returned in listing. On-screen claim: hashtags 3,069 views vs keywords 7.9M — creator-reported, unverified, and the demonstrated setting (Content preferences → Specific words and phrases) actually hides suggested posts, so the mechanism as shown is dubious.
- What it does: Hindi tutorial claiming keyword-based captions/settings beat hashtags for reaching non-followers.
- ProofCut application: Caption/keyword generation for posts (searchable keywords in caption + on-screen text) is a legitimate platform-SEO practice to add to the publish pack; the specific settings trick should NOT be recommended to buyers without verification. Flagged as hypothesis.
- Effort: S · Priority: low · Status: deferred (hypothesis: mechanism dubious/unverified; keyword caption practice noted, not recommended to buyers)

### Open-source local AI studio hub (generation tooling lead)
- Category: visual / sound (tooling)
- Source: @alok.ai_, Instagram, https://www.instagram.com/reel/DfWuPg8p5Ho/, found 2026-12-12 (from Naman's saved reels); 41,223 likes (saved-posts listing); on-screen claim: 32.2k GitHub stars, MIT, 600+ models — creator-reported, tool not named in the reel.
- What it does: Animated promo for a free open-source local studio aggregating image, video, lip-sync and music generation models, positioned against a $49/month subscription tool; runs locally, no API credits.
- ProofCut application: Lead only — identify the actual repo, verify licence/models/hardware needs before considering as a free-tier generation backend option. "Uncensored/no filters" framing is a brand-safety flag for a sellable product; do not adopt on that basis.
- Effort: M · Priority: low · Status: deferred (lead only: tool unnamed, licence/hardware unverified, brand-safety flag)

### Tonal SFX build-up before the song drop
- Category: sound
- Source: @multiply.sound (Instagram), https://www.instagram.com/reel/DbDycA8BskH/, found 2026-12-12, 39,084 likes / 267 comments when checked; provenance: from Naman's saved reels
- What it does: Instead of starting a reel with the full song at full volume, hint at it first with tonal sound effects pitched in the track's key (boom, cello, piano pluck), tease the melody slowed down, layer vocals, then let the full song hit so it feels like an entrance. The recognition-plus-delay creates anticipation and hooks the viewer before the drop.
- ProofCut application: BGM intro arranger in the sound lane — detect BGM key/tempo, generate or select in-key tonal SFX one-shots, build a 1–3s hint→build→drop intro synced to the hook/payoff structure instead of cold-starting the track; brain prompt rule: never cold-start BGM at full volume on hook-led formats. Licence: SFX/BGM rights handling + human approval as usual.
- Effort: M · Priority: high · Status: built (batch 2: BrainPlan.soundPlan tonal_buildup + never-cold-start prompt rules; BGM intro arranger render deferred; KB kb-brain2-tonal-sfx-buildup)

### Match cut via inkblot luma-matte transition (willrvail recipe)
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfV1c8mpSUi/, found 2026-12-12, 69,598 likes / 142 comments when checked; provenance: from Naman's saved reels (also willrvail tutorial lane)
- What it does: Film the same object in two locations with matched framing; transition with an inkblot wipe used as a luma matte so the background appears to melt/fade from one scene to the next while the subject stays put. Concrete recipe expanding the existing transition-planning entry (match cut on shape/motion/colour).
- ProofCut application: renderer transition preset "inkblot match cut" — subject-locked scene pairs (same product/object, different background clips), luma-matte inkblot wipe between them; brain selects it for before/after, desk-to-outdoors, product-in-context beats. Needs subject segmentation or matched stock framing; honest fallback to whip/mask transition.
- Effort: M · Priority: high · Status: built (batch 2: transitionPresets inkblot_match_cut, synthetic proof passed; serverRender seam wiring deferred; KB kb-brain2-inkblot-match-cut)

### Complementary-colour cast neutralization
- Category: visual
- Source: @diana19890202 (Instagram), https://www.instagram.com/reel/De08hepxtGF/, found 2026-12-12, 21,421 likes / 23 comments when checked; provenance: from Naman's saved reels
- What it does: Neutralize an unwanted colour cast by overlaying the complementary colour in a soft-light blend (too blue → yellow, too yellow → blue, heavy green → purple, too purple → green); a black overlay variant brightens. Demonstrated on concert photos in a mobile editor.
- ProofCut application: auto colour-cast correction for scene clips — measure dominant cast per clip, apply complementary overlay/white-balance shift at low opacity before grade, so mixed-source stock/YouTube clips sit together; judge check for cast consistency across scenes. Simple deterministic rule, no model needed.
- Effort: S · Priority: medium · Status: built (batch 2: colourCast estimate/correction/consistency audit; mean-colour probe + render wiring deferred; KB kb-brain2-complementary-colour-cast)

### Format remix: proven format + own topic (steal-and-twist evidence chain)
- Category: format
- Source: @robertmckeaveney (Instagram), https://www.instagram.com/reel/DgOzzqyOu-H/, found 2026-12-12, 756,390 likes / 3,149 comments when checked; provenance: from Naman's saved reels
- What it does: Take a format that already went viral, keep its structure, swap in your own topic/twist. Reel shows a creator-reported chain of copies each outperforming the previous (10.8M → 27.2M → 4.2M → 14M views, creator-reported, unverified). Corroborates the rapid-list lesson "steal proven ideas" and the creativity-inputs entry.
- ProofCut application: format-remix mode in the brain — given a reference reel/format from the Knowledge Book or a pasted link, extract structure (hook type, beat order, payoff, CTA) and regenerate it in the buyer's niche/topic rather than copying content; originality gate checks topic/wording divergence. Never copy another creator's footage or script.
- Effort: M · Priority: medium · Status: built (batch 2: format_remix structure + formatRemixGate originality check + prompt; KB kb-brain2-format-remix-originality-gate)

### Breaking-belief hook with undeniable proof (hypothesis)
- Category: hook
- Source: @thethinkschool (Instagram), https://www.instagram.com/reel/Dd_ZVdoI-iV/, found 2026-12-12, 36,174 likes / 87 comments when checked; provenance: from Naman's saved reels
- What it does: Podcast clip claiming accounts blow up within ~6 videos using a "breaking belief statement" backed by shown proof (pages with few posts and multi-million views, creator-reported, unverified; the actual method is not explained in the clip). Usable kernel: open by contradicting a belief the audience holds, then immediately show proof rather than promising it later.
- ProofCut application: hook-family variant in the brain — belief-contradiction opener + proof beat within the first seconds, only when the buyer actually has proof to show (results, demo, before/after); honesty gate: no fabricated proof or view claims. Treat growth claims as hypothesis, never repeat to buyers.
- Effort: S · Priority: low · Status: built (batch 2: breaking_belief hook family + breakingBeliefGate honesty gate, hypothesis-labelled; KB kb-brain2-breaking-belief-hook)

## Will Vail tutorial mining (2026-12-12)
# Will Vail (@willrvail) technique lane — 2026-12-12

Research only; no ProofCut code edited. Provenance for every entry: "willrvail tutorial".
Coverage: Instagram — 30 most recent reels listed (267,025 followers returned by instagram-cli), 28 analysed via media-understanding, 2 skipped (chair promo, rodeo personal). @willrvail_ugc returned 0 reels. YouTube — 14 videos mined via Gemini video understanding (YouTube URL as fileData; gemini-3.5-flash worked for the first, then returned HTTP 503 overloaded, so the rest used gemini-3.5-flash-lite; extractions are model-mediated paraphrases, n=1 per video unless corroboration is noted). Metrics are only those tools returned. Entries are deduplicated against TECHNIQUE_BACKLOG.md; corroborations of existing entries are noted inline and in the closing section instead of duplicated.

### Product hero shot grammar (detail → reveal → pop → POV → closer)
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df97b3bxVUL/ (44,127 likes, 967 comments), https://www.instagram.com/reel/Dgu2fJCR82j/ (2,322 likes), https://www.instagram.com/reel/DgfA5UpB0m7/ (8,622 likes), https://www.instagram.com/reel/Df2NAP3R7KC/ (91,995 likes, 1,642 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Across four separate breakdowns the same shot sequence recurs for product/object videos: extreme detail close-ups, an object reveal, an object "pop" (scale/flash entrance), a POV or handheld shot for human scale, and a final "closer" hero frame. Effects (flash, invert, blur) punctuate the joints rather than carrying the video.
- ProofCut application: A `product_hero` scene grammar for product/D2C/local-business niches: planner must fill detail/reveal/pop/POV/closer slots in order, sourcing clips by shot scale (macro detail vs wide hero) instead of generic relevance; QA flags a product reel with no detail shot or no closer. Corroborated across 4 of his tutorials, so treat as a strong pattern, not n=1.
- Effort: M · Priority: high · Status: built (batch 2: product_hero structure auto-selection + PRODUCT_HERO_SLOTS audit; KB kb-brain2-product-hero-grammar; corroborated 4 tutorials, one creator)

### Flash-cut montage recipe (multi-angle + detail + effect mix)
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df7WoiCxfQG/ (9,553 likes, 66 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborated in breakdowns Df2NAP3R7KC, Df97b3bxVUL, Dgu2fJCR82j, DgIS6-8B3Kw
- What it does: Film the subject from several angles and focal lengths plus close detail shots, then cut them together fast with a flash transition between clips, mixing in one black-and-white inverted/distorted clip and one slow-shutter clip so the montage keeps changing texture.
- ProofCut application: Renderer preset `flash_cut_montage`: 4–8 short clips (0.3–0.7s), 1–2 frame white-flash joins, exactly one inverted and one motion-blurred clip rationed into the sequence; clip sourcing prefers varied shot scales of the same subject. Flash duration guard (photosensitivity/restraint) in QA.
- Effort: M · Priority: high · Status: built (batch 2: transitionPresets flash_cut_montage + flash-density guard, synthetic proof passed; KB kb-brain2-flash-cut-montage)

### Clone / multiplicity composite (locked camera + rotoscope)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=DR1ObC-yEfk (1,117 views, 20 likes, 37s) and https://www.youtube.com/watch?v=DOTV4axehIk (976 views, 16 likes, 2m02s); @willrvail (Instagram) https://www.instagram.com/reel/DflnW0KO9qL/ (3,483 likes) and https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes, 209 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Film the same person in different positions with a locked-off camera (slider allowed if motion repeats), rotoscope each take, layer them so several copies share one frame; a flash/pop on each clone's entrance sells the arrival. He stresses not touching the camera or exposure between takes.
- ProofCut application: Upload-to-Reel `clone` scene type: guided capture checklist (tripod, locked exposure, non-overlapping positions), subject segmentation per take, composite with optional entrance flash; also a stock/avatar variant (same avatar at 3 positions/poses for "me vs me" debate formats). Segmentation quality gate with fallback to split-screen.
- Effort: L · Priority: high · Status: deferred (L: segmentation-dependent; guided-capture clone scene not in batch 2)

### AI match-cut world swap (reference subject, changing environments)
- Category: visual
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgxbOiSx3df/ (405 likes, 80 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborates existing backlog entry "Match cut via inkblot luma-matte transition (willrvail recipe)" and YouTube https://www.youtube.com/watch?v=DP6RTFVOHUA (1,460 views) / https://www.youtube.com/watch?v=dBSdMCiLJhU (1,537 views)
- What it does: Instead of scouting locations, film a still reference of the subject, then generate many wildly different environments around the unchanged subject and cut between them on the matched pose; the classic version matches framing/motion across two real locations and cuts on the shared gesture.
- ProofCut application: `world_swap` hook scene: one buyer subject/product photo or clip, AI-generated or stock backgrounds swapped every 0.5–1s with subject locked in frame; motion-match rule (same pose/screen position, headroom left for re-crop alignment) as a planner constraint. Distinct from the inkblot-matte transition already in the backlog — this is the generation-side version.
- Effort: M · Priority: high · Status: deferred (generation-side world swap; inkblot transition built instead)

### Low-shutter (slow-shutter) blur transition
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgKzXA4RiJV/ (1,576 likes, 16 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborated in breakdowns Dgu2fJCR82j, DgfA5UpB0m7, Df97b3bxVUL, DgIS6-8B3Kw
- What it does: Shoot with a slow shutter (ND filter outdoors) while moving the camera in a semi-circular sweep, producing smeared abstract frames; join two such clips so the blur itself becomes the transition, needing only a couple of blurred frames at the joint.
- ProofCut application: Renderer transition `slow_shutter_swipe`: synthesize directional/radial motion blur over 3–6 frames at a cut with a slight arc pan, no special footage needed; brain selects it for travel/fashion/sport energy beats. Extends the existing "Transition map with motion matching" entry with a concrete executable preset.
- Effort: S · Priority: high · Status: built (batch 2: transitionPresets slow_shutter_swipe, synthetic proof passed; KB kb-brain2-slow-shutter-swipe)

### Silhouette double-exposure (subject filled with footage)
- Category: visual
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df01D8ztg_P/ (8,731 likes, 43 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborated in DflnW0KO9qL, DfnuZFyv6eQ, DfCmMZ7RBz4
- What it does: Duplicate a centred moving-subject clip, rotoscope the subject on the top layer, blow the bottom layer to near-white, make the subject black, nest, set blend to Screen, and place landscape clips underneath — the moving silhouette becomes a window filled with other footage.
- ProofCut application: `silhouette_window` scene type: segment subject, use as alpha window over B-roll montage (travel, city, product world) for hooks/closers; needs centred subject with clear outline, QA checks mask edge quality and falls back to text-behind-subject (existing backlog entry) when segmentation is weak.
- Effort: L · Priority: medium · Status: deferred (L: segmentation-dependent)

### Glass / displacement text over footage
- Category: typography
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfYJ3-0xT2Y/ (6,226 likes, 26 comments) and https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Title text rendered as transparent glass: text matte displaced by the footage beneath, blurred, bevelled, so the background bends through the letters. Used for place/brand words over scenic shots.
- ProofCut application: Title preset `glass_text` (displacement + blur + bevel in the renderer) for travel/place/brand hook titles over high-detail footage; readability guard (minimum stroke/contrast, short word count) since glass text fails on busy frames. Complements the text-animation catalogue already in the backlog.
- Effort: M · Priority: medium · Status: deferred (glass_text preset; readability guard design pending)

### Pop-in collage and object pop-in zoom
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfiV0mxhffV/ (7,490 likes, 1,154 comments); Will Vail (YouTube), https://www.youtube.com/watch?v=sf3Txu-gLOc (1,214 views, 10 likes, 59s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Two variants: (a) vlog collage — duplicate the clip into four cropped panels that pop into frame from left/right in sequence with a flash on the first frame; (b) object pop-in — clean background plate, object appears, mask it with heavy feather and keyframe scale 0→100 so the camera zooms into the object (e.g. into a phone screen) as a transition.
- ProofCut application: Layout preset `pop_in_collage` (2–4 panels, staggered entrances, flash join) for vlog/travel/recap beats, and transition preset `object_zoom_through` (masked object scale-up into next scene) for phone/app/product demos. Both are deterministic renderer work.
- Effort: M · Priority: high · Status: built (batch 2: transitionPresets pop_in_collage + object_zoom_through, smoke-rendered; serverRender wiring deferred)

### Clean-plate impossible-action hook
- Category: hook
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfaKFkJB3eD/ (91,389 likes, 166 comments — his most-liked tutorial in this set), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Perform an action against something that is not really there: film the jump/action, export a frame, use AI to remove the subject and create a clean background plate, rotoscope the action over that plate and time the composite so the landing reads as impossible.
- ProofCut application: Hook family `impossible_action` for Upload-to-Reel: guided capture (one action take), AI clean-plate generation, subject segmentation, timed composite; brain suggests it when the buyer's niche has a physical gag (fitness, home, product). Honesty note in UI: effect is a composite, not a claim.
- Effort: L · Priority: medium · Status: deferred (L: segmentation + clean-plate generation; impossible_action hook family vocabulary added batch 2)

### Diegetic SFX story arc (texture hook → beat clicks → breather → crescendo)
- Category: sound
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgfcTz3hejR/ (2,120 likes, 19 comments), https://www.instagram.com/reel/DgF5fEzBmU0/ (1,347 likes, 23 comments), https://www.instagram.com/reel/DfSfEdIxdAw/ (529 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Sound is built as an arc from scene-specific real sounds (engine, gate, leather, stomps) layered under music: whoosh/texture to hook, clicks and breathers creating rhythm on the beat, sounds matched to apparent distance, a slow-motion thud as a breather, then layering into a final crescendo. His do/don't list adds: vary sounds, record natural sounds instead of relying on libraries, layer across frequencies.
- ProofCut application: Extends existing "SFX placement engine" and "Five-layer sound pass" entries with an arc template: SFX planner tags each scene's diegetic sounds, schedules hook texture → rhythmic clicks → mid breather → crescendo, and scales SFX level/reverb by shot distance (wide = distant). Natural-sound preference becomes a sourcing rule (clip's own audio kept low under BGM where usable).
- Effort: M · Priority: high · Status: built (batch 2: soundPlan diegetic_arc + prompt arc rules; SFX planner render deferred; KB kb-brain2-diegetic-sfx-arc)

### Tempo contrast: slow-motion breathers between quick-cut bursts
- Category: retention
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgIS6-8B3Kw/ (4,383 likes, 21 comments) and https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Deliberately alternate very fast cuts with slow-motion "breather" shots (wide slow-mo, skyline pause) so viewers recover without disengaging; the contrast, not constant speed, holds attention through an effects-heavy edit.
- ProofCut application: Pacing profile rule complementing "Pattern-interrupt cadence audit": after a burst of sub-second cuts, planner inserts one slow-mo/breather beat before the next burst; QA flags reels that are uniformly frantic or uniformly slow. Breather slot doubles as the place for a lyric/title pop.
- Effort: S · Priority: high · Status: built (batch 2: tempoContrastAudit breather/anti-frantic/anti-flat wired into auditBrain; KB kb-brain2-tempo-contrast-breathers)

### Speed-ramp quality rules (high fps + optical flow)
- Category: editing
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=FAcGcezymJ8 (532 views, 42 likes, 12m01s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Smooth slow motion needs footage shot at 120/240fps with shutter at least double the frame rate, time-remapping for the ramp, optical-flow interpolation instead of frame sampling, and a render pass to judge it. His red-flag reel adds that shooting only 60fps limits slow-mo options.
- ProofCut application: Renderer slow-mo gate: check source fps before offering speed ramps (warn below 60fps, prefer optical-flow interpolation, cap slowdown factor by fps); capture guidance for Upload-to-Reel (shoot 120fps for action beats). Prevents stuttery slow-mo shipping unnoticed.
- Effort: M · Priority: medium · Status: built (batch 2: transitionPresets speed_ramp_gate fps gate + optical-flow advice)

### Breakdown format: PiP example + accumulating numbered effect list + request CTA
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df2NAP3R7KC/ (91,995 likes), https://www.instagram.com/reel/DfnuZFyv6eQ/ (41,558 likes, 825 comments), https://www.instagram.com/reel/Df97b3bxVUL/ (44,127 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: His signature format: talking head watches an example clip in picture-in-picture, names each technique as it appears while a numbered "effects" list accumulates on screen, then ends by asking viewers to comment which effect they want taught next — turning the breakdown into a tutorial-request funnel.
- ProofCut application: `breakdown` template for coaches/educators/agencies: PiP example slot, accumulating numbered list synced to narration beats (reuses rapid-list layout machinery), closing comment-request CTA that feeds the buyer's next-video ideas. Rights check on the example clip stays with human approval.
- Effort: M · Priority: high · Status: built (batch 2: breakdown structure auto-selection + BREAKDOWN_BEATS audit; KB kb-brain2-breakdown-format)

### Comment-keyword CTA (comment a word, get the link/preset)
- Category: CTA
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgxbOiSx3df/ (405 likes, 80 comments), https://www.instagram.com/reel/DgX01D8p5Va/ (629 likes), https://www.instagram.com/reel/DfiV0mxhffV/ (7,490 likes, 1,154 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: End (and caption) asks viewers to comment one specific keyword to receive the link/presets by DM. Comment counts on these reels are disproportionately high relative to likes, consistent with the mechanic working as intended.
- ProofCut application: CTA type `comment_keyword` in the promise-matched CTA system: generator picks a short keyword tied to the promised asset, places it in final caption + post caption, and the publish pack reminds the buyer to set up the DM automation themselves (ProofCut does not auto-DM). Guard: only when a real asset exists to send.
- Effort: S · Priority: high · Status: built (batch 2: comment_keyword CTA type + commentKeywordGate + prompt; KB kb-brain2-comment-keyword-cta)

### Infinite zoom (Droste) through nested frames
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=_HG8IWAevI8 (635 views, 3 likes, 58s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Same scene photographed at several focal lengths from one locked position; layers stacked largest-at-bottom, each masked around its inner picture with feathered corners, zoom keyframed so the camera falls endlessly into the frame.
- ProofCut application: `infinite_zoom` scene/transition from a single image: generate nested scaled copies with feathered masks and eased zoom — works from one product/place photo when no video exists. Loop-friendly ending pairs with the seamless-loop entry.
- Effort: M · Priority: medium · Status: deferred (M: nested-frame scene; not in batch 2)

### Falling effect (duplicated subject in 3D depth + radial blur)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=vtsyPki1ZU4 (537 views, 9 likes, 30s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Rotoscoped subject duplicated into several 3D layers at different depths with increasing blur, virtual camera keyframed through them, radial blur added for speed — the subject appears to fall through copies of themselves.
- ProofCut application: Effect preset `fall_through` for hooks/transitions: segmented subject or product duplicated with scale/blur falloff and a push-in; whoosh SFX synced to camera move. Niche fit: fashion, fitness, music, product drops.
- Effort: M · Priority: low · Status: deferred (M: segmentation-dependent)

### Void effect (3D-tracked room surfaces as mattes)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=D7-Ng2roC08 (69 views, 4 likes, 1m09s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: 3D camera tracking maps wall/floor/door planes; solids aligned to those planes become track mattes that cut voids/portals into the room, with floating tracked text/objects inside the space.
- ProofCut application: Advanced scene type `tracked_portal` (doorway/window becomes a window into another clip) — high effort, needs planar tracking; log as a differentiator candidate for real-estate/interior niches rather than core. Low source traction (69 views), n=1.
- Effort: L · Priority: low · Status: deferred (L: planar tracking; low source traction n=1)

### Phone-inception / screen-dissolve loop
- Category: format
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=jXfxXsJ6Zs8 (1,222 views, 23 likes, 41s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Film the subject acting trapped inside a phone screen, then film them holding a phone playing that clip; composite with lens distortion and camera move so the video contains itself in a loop.
- ProofCut application: `screen_inception` template for app/SaaS/creator niches: buyer's reel plays inside a phone mockup held in-scene, zoom-through (see pop-in zoom) closes the loop. Pairs with seamless-loop ending rules already in the backlog.
- Effort: M · Priority: medium · Status: deferred (M: screen_inception template; not in batch 2)

### Masking hook and wipe-the-frame transition
- Category: hook
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DflnW0KO9qL/ (3,483 likes) and https://www.instagram.com/reel/Df8zcwpPvta/ (151 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Open on a masked subject with red/white flash accents, then a foreground element wipes the frame to reveal a wide hero shot; layered copies of the subject build depth before the clone/flash beats.
- ProofCut application: Opening-scene preset `mask_reveal_hook`: segmented subject on flash background → foreground wipe → wide establishing clip. Corroborates "Transition map with motion matching" (object wipe) and "Text-behind-subject masking" with a concrete hook sequence.
- Effort: M · Priority: medium · Status: deferred (M: segmentation-dependent mask_reveal_hook)

### Inverted / glow / distortion accent frames
- Category: visual
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgfA5UpB0m7/ (8,622 likes), https://www.instagram.com/reel/DgIS6-8B3Kw/ (4,383 likes), https://www.instagram.com/reel/DfnuZFyv6eQ/ (41,558 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Single frames or short beats flipped to inverted black-and-white, given a glow/bloom, lens distortion, x-ray or exclusion-blend treatment as punctuation inside an otherwise normal-colour edit; repetition is rationed so each accent still registers.
- ProofCut application: Accent-frame pack in the renderer (`invert_flash`, `glow_pulse`, `lens_distort`, `xray`) applied to 2–6 frames on beat hits, with a density cap per reel. Cheap deterministic filters; brain selects by niche energy.
- Effort: S · Priority: medium · Status: built (batch 2: transitionPresets accent_frames with density caps, smoke-rendered)

### Subject flash-exposure pop (masked exposure crank)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=OiRSkdUPQsU (1,330 views, 61 likes, 43s) and https://www.youtube.com/watch?v=FAcGcezymJ8 (532 views), found 2026-12-12, provenance "willrvail tutorial"
- What it does: With a clean background plate underneath, mask the subject, cut the top layer a few frames in, and crank exposure on the subject only so they flash bright as they pop in; a plain 1–2 frame white solid does the simpler version between cuts.
- ProofCut application: Entrance preset `flash_pop` for subject/product arrivals: segmentation + exposure spike decaying over ~4 frames, synced to an SFX hit. Restraint/flashing guard in QA.
- Effort: M · Priority: medium · Status: built (batch 2: transitionPresets flash_pop whole-frame; subject-masked version needs segmentation)

### Rhythmic hit markers (pop-ins aligned to audio hits)
- Category: sound
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=wasmZ0cO08M (4,786 views, 171 likes, 1m34s — his most-viewed tutorial in this set), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Place timeline markers on every audio hit first, then align each pop-in/masked cut to a marker; he presents hit-alignment as the line between mediocre and strong edits (creator opinion).
- ProofCut application: Corroborates and operationalises "Beat-sync drop and beat-grid budgeting": beat/hit detection emits markers, scene planner snaps entrances (pop, flash, clone arrival) to nearest hit within a tolerance, QA reports off-hit entrances.
- Effort: M · Priority: medium · Status: partial (batch 2: beat-sync corroborated; hit-marker snapping in planner deferred)

### Lyric pop and exclusion-blend text
- Category: typography
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DflnW0KO9qL/ (3,483 likes), https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes), https://www.instagram.com/reel/DfnuZFyv6eQ/ (41,558 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Single lyric/keyword words pop on the beat in large type, sometimes in exclusion blend mode so the text inverts whatever is behind it and stays readable over changing footage.
- ProofCut application: Keyword-pop caption mode complementing per-word/per-phrase rules: one staged word per beat for music-led reels, exclusion/difference blend as a contrast treatment option in the caption hierarchy (existing entry) with a readability check.
- Effort: S · Priority: medium · Status: partial (batch 2: keyword-pop covered by text-animation selection for title/keyword role; exclusion-blend caption mode deferred)

### Capture guidance pack (45° key light, atmosphere depth, scouting)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=Z2UNGW_kiiQ (1,008 views, 35 likes, 39s) and https://www.youtube.com/watch?v=mVTWYIPAsd8 (327 views, 7 likes, 31s); @willrvail (Instagram) https://www.instagram.com/reel/DfjIpI_u27e/ (748 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: One light moved 45° to the side and raised above eye level beats flat front light; haze/atmosphere creates depth (his "A24 look" claim, opinion); scout the location before setting up lights; a versatile 24–70mm-equivalent framing covers most shots.
- ProofCut application: Pre-capture checklist in Upload-to-Reel (light angle/height, background depth/haze, scout framing, shoot action at high fps) with before/after split preview — improves buyer footage before any effect is applied. Guidance only, no render cost.
- Effort: S · Priority: medium · Status: built (batch 2: KB kb-brain2-capture-guidance-pack; Upload-to-Reel checklist UI deferred)

### Blind ranking format (slots fill, no reordering)
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DexYyJts2S-/ (429 likes) and https://www.instagram.com/reel/DfqCwFYvuZO/ (1,323 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Items are revealed one at a time and must be placed into numbered slots (or tiers) immediately, without knowing what comes next; the tension is whether the top slot was wasted early. He uses it for process/skills rankings and invites viewers to post their own list.
- ProofCut application: Variant of the existing "S-tier ranking format": `blind_ranking` template with reveal order, slot-fill animation, and a comment-your-list CTA. Works for tools, foods, places, skills in any niche.
- Effort: M · Priority: medium · Status: built (batch 2: blind_ranking structure vocabulary + comment CTA selection; slot-fill render deferred)

### Red flag / green flag verdict format
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfjIpI_u27e/ (748 likes, 30 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Rapid binary verdicts on behaviours in a niche (hiring a cinematographer), each labelled red or green flag with a one-line justification; disagreement drives comments.
- ProofCut application: `red_green_flag` script template: alternating verdict beats with colour-coded labels, at least one surprising green flag for debate; guardrail against defaming named people/businesses. Fits hiring, dating, business, fitness niches.
- Effort: S · Priority: low · Status: built (batch 2: red_green_flag structure vocabulary; render template deferred)

### Fashion fit-reveal grammar (pop-in → glitch beat → hyperlapse → reveal)
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfP5pelxuP_/ (3,970 likes, 32 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Outfit video built from a pop-in entrance, a glitch timed to the beat, a sound-led kick transition, hyperlapse movement keeping the frame alive, a flash pause, then the full fit reveal; continuous camera motion is the engagement engine.
- ProofCut application: `fit_reveal` scene grammar for fashion/beauty/local-clothing buyers: entrance, beat glitch, movement beat, flash pause, full reveal; clip sourcing prefers moving-camera shots. Sibling of the product hero grammar above.
- Effort: M · Priority: medium · Status: deferred (M: fit_reveal grammar; product hero built first)

## Duplicates / corroborations vs existing backlog (not re-entered)
- Inkblot luma-matte match cut: already in backlog as "Match cut via inkblot luma-matte transition (willrvail recipe)" from DfV1c8mpSUi (69,598 likes); this lane corroborates it via DfW61h_h91b (10,908 likes, near-duplicate reel) and YouTube DP6RTFVOHUA, and adds the AI world-swap and motion-match variants above.
- S-tier ranking: corroborated by DfqCwFYvuZO and DgaOwXtxOas (film tier list, 146 likes); blind-ranking variant entered separately.
- Beat-sync / SFX placement / five-layer sound: corroborated by wasmZ0cO08M, DgfcTz3hejR, DgF5fEzBmU0, DfSfEdIxdAw; arc and hit-marker mechanics entered as extensions.
- Transition map / text-behind-subject: corroborated by low-shutter, masking-hook and silhouette entries above.
- First-second / result-first hook: nearly every tutorial opens on the finished effect before teaching it (DR1ObC-yEfk, vtsyPki1ZU4, sf3Txu-gLOc, _HG8IWAevI8) — strong corroboration, no new entry.
- Floating-head PiP: his breakdown format is a live example; entered as the fuller breakdown template.
- Editing fundamentals / storyboard-first: DexYyJts2S- ranks storyboard #1, shotlist #2; DfqCwFYvuZO ranks storytelling S-tier, sound/colour A-tier — corroborates existing fundamentals-stack and storyboard entries.
- Promo/personal skipped: Dgc08axxrgc (chair promo), De-TY15BSq7 (rodeo), DgX01D8p5Va and Dfz94Lyh98B analysed but promo-led (AI racing ad / music visual) — techniques already covered by world-swap and accent entries.

## Batch 3 status update (12 Dec 2026, local only — not pushed)
- Tonal SFX build-up / never-cold-start: BUILT + RENDERED (Openverse Audio licence-honest sourcing, arranger intro measured ~18dB quieter/darker, ducked envelope).
- Diegetic SFX arc: PARTIAL — synthesised cut clicks + breather/crescendo envelope rendered; true scene-sound extraction still deferred (no scene audio).
- Inkblot match cut: WIRED into serverRender seams (matched-noun crossfades only, exact timing geometry).
- Flash pop: WIRED at payoff seam (one per reel, flash-density guard).
- Slow-shutter swipe: still deferred — blur window cannot equal whip overlap without caption drift.
- Hook stack / five-channel audit: EXTENDED — hook tournament over 3 provider candidates judged as first-second units.
- Creativity inputs / format remix: EXTENDED — originality lint gate + creative cocktail + personal anchoring + twist requirement in generation prompt.
- Voice: NEW — TTS direction + anti-monotone audit; recorded human take import with segment alignment (no cloning, no word timing — STT failing).
- End-card overlap defect: FIXED (reserved zones, 72-layout geometry matrix, frame proof).

## Batch 4 status update (12 Dec 2026, local build, PR #65 unchanged)
- Hook tournament + originality loop: built earlier, now live-proven
  (3–4 candidates scored/run, before->after lint, placeholders owed).
- Buyer-detail loop: built (Studio prompt + headless buyerDetail +
  usage-check repair retry); live finding — model ignores prompt-only
  anchoring, retry not yet live-proven to fire.
- Caption authoring under originality pressure: built (captionLint +
  sharpest-phrase repair at the nounCaption source).
- BGM mood/BPM ranking: built (metadata mood fit primary, licence
  filter unchanged); audio BPM detection still deferred.
- Slow-shutter swipe seam: built/wired (blur decoupled from padded
  overlap, exact-duration proof). Composition crop: deferred (needs
  vision focal point at sourcing; plan in IMPLEMENTATION_RAPID_LIST.md).
- Recorded human take: live-proven end to end; judge cannot hear it
  (STT ears failing) — voice scoring on audio still deferred.
- Batch 5 (12 Dec): composition crop BUILT (vision focal point at
  sourcing + focal-biased crop; vision cap 10/day, cache 7d). STT ears
  FIXED (Gemini audio understanding; voice judged on heard evidence;
  human-take voice sub-score 6 live). Buyer-detail anchoring built
  (detail landed live via model; fallback fixture-proven). BGM BPM/
  beat analysis built (synthetic proof; live track had no tempo).
  True-peak defect fixed (-1.48 dBTP live render).

## Batch 6 status update (12 Dec 2026, local only — not pushed)
- Verdict-line format variants built + live A/B: stance 3/5 verdict run
  vs 0/7 classic; sound-off 8 all runs; best overall 5.7 (verdict +
  human take). See IMPLEMENTATION_RAPID_LIST.md batch 6.
- Caption fragment guard + band contrast built, proof frames inspected.
- TTS direction variants + honest lane guidance built; TTS ceiling 2
  confirmed live, human take 5.
- Concrete-scene + early enemy/myth originality requirement built.
- BGM tempo-detectable sourcing built, 94 BPM track live; quota budget
  module built + wired (vision/STT caps hit live, disclosed).
- Hook tournament reweighted (first-second/visual-match); premise-clip
  hook still not live-proven.

## Batch 7 status update (12 Dec 2026, local only — not pushed)
- Human-presence visual lane BUILT: Upload-to-Reel registers creator_original material with declared role (on-camera/screen-proof/b-roll/still); deterministic assignment before stock; stock capped at half the scenes when creator/premise exists. Not live-proven with real creator footage (none supplied); live run had creator 0/5.
- Premise-clip hook LIVE-SOURCED (YouTube, licence unknown, agency-blocked) but relevance NOT proven: title terms matched, frames mismatched. Vision verification of premise frames owed.
- Hook freshness by construction BUILT + live (2 candidates disqualified pre-ranking); keyword rule also killed fresher hooks — stemming/synonyms owed.
- Noun labels ELIMINATED (lint fail in all rapid variants; frames clean live; sound-off held 8).
- Guided recording flow BUILT (teleprompter + drift assessment); overflow now extends slots instead of cutting speech — live pacing regressed with the old non-script take (17.37s, pacing FAIL). Re-record to script owed by buyer.
- Caption band timing FIXED + synthetic frame proof; live frames band only with text.
- Quiet-take LUFS: two-pass premix loudnorm; live -16.2 LUFS / -2.4 dBTP (was -16.7), inside tightened tolerance, still below nominal -16.
- Mid-point interrupts BUILT (verdict midpoint zoom punch 5/5 live, longest visual gap 2.16s); no SFX hit yet.
- Live critique REGRESSED 5.7 -> 5.0 (voice 5->3 with STT ears timed out/quota-capped; originality flat 2). See IMPLEMENTATION_RAPID_LIST.md batch 7.

## Batch 8 status update (12 Dec 2026, local only — not pushed)
- Disclosure bug FIXED: human take never labelled synthetic (canonical resolveVoiceDisclosure, repair-on-load, agency+personal manifests sealed, pipeline derivation fixed).
- Guided recording COMPLETE flow BUILT + proven end to end with real take: upload, script-hash binding (stale refused 409), persisted alignment, approval reset, re-render -15.0 LUFS.
- Unified punch filter BUILT: video/text-card/image scenes punch at exact midpoint, frame-proof pixel-checked; whole-frame crop ~4.5%/edge for 0.36s disclosed.
- Studio preview parity BUILT: rapid-list layers (title, labels, meme card, end card, caption-band timing) in ReelCanvasPlayer, headless screenshot proof.
- LUFS centring FIXED: final-mix corrective passes; fixtures -15.0/-15.0/-14.8 LUFS, TP <= -1.9; guided proof render -15.0/-2.8.
- Verdict budget RESOLVED as brain-selected modes: tight_words 5-6w/2.4s vs long_scenes 7-8w/3.0s, disclosed, stance+pacing pass both; live A/B configs ready, not run (quota).
- B7 dip diagnosed from run records: voice -2 mostly measurement (STT deaf both runs), night comfort -2 real (black text cards), B6 5.7 was scored partially vision-blind. No live run batch 8: critique/vision/STT quota exhausted 12 Dec UTC; live verdict_5 human-take retest DONE batch 9 (13 Dec): tight_words 5.8 (ears working, voice 6, night 9, sound 7, hook 3, originality 2), long_scenes 5.0 (eyes+ears). Text-card treatment + creator lane + premise vision gate built; originality ceiling 2 and hook 3 are binding; guided re-record and real creator material owed.

## Batch 10 status note (13 Dec 2026)
- Specific-stake hook field + deterministic injection: built, live winner, judge hook still 3 (visual mismatch).
- Premise expanded queries: built, title-match found live, vision 429 — live verification still owed.
- Proof-card designed receipt from buyer figures: built + live scene, originality still 2.
- Guided teleprompter re-record: built, awaiting Naman recording to script.
- Text-card night treatment: live scene 5, night 9.

## Batch 11 status note (13 Dec 2026, local only — not pushed)
- Premise vision quota-first ordering + provider-429 one-retry discipline: built, unit-proven; live proof still owed (quota 18/20, no live run).
- Hook visual match gate + designed hook card for unscored/mismatched scene 1: built, synthetic frame proof; preview parity BUILT batch 12 (14 Dec 2026, sceneCardPreview + ReelCanvasPlayer, batch12b 14 tests); premise vision live-proven 14 Dec (relevance 0.6, hook still 3).
- Stance verdict floor repair loop (targeted rewrite, earned acceptance): built + wired, reserve-preserving.
- Stock unverified-relevance floor + vision quota-leak fix: built; generic stock no longer ships unseen.
- Creator 10s shot list + needs-buyer-input placeholder instruction on frame + Studio panel: built; originality 2 until real material supplied.
- Live retest harness ready (proofcut-batch11-harness, dry-run verified); run fresh UTC day before sweep/ML.

## Sweep 2026-12-13 (Instagram niche/meme, YouTube education/tech/story, readings platform mechanics)
- @willrvail watchlist checked: newest reel 2026-12-10 already seen; nothing new.
- 22 new entries below (backlog total 122). Integrated same day into rapid-list-format tree (local only, not pushed): causality-chain audit, five-line story core gate, cover grid-crop band lint, flash-safety audit, material-edit originality audit, subtitle gap/line audit, plus Knowledge Book + prompt rules for sub-3s skip/length density, idea legos and meme cutout grammar.

### But/Therefore causality chain (kill "and then" beats)
- Category: storytelling
- Source: TED (Jenny Hoyos talk), YouTube, https://www.youtube.com/watch?v=ZmNpeXTj2c4, found 2026-12-13; 1,222,347 views, 26,475 likes, 497 comments, 4m00s. Corroborating descriptions naming the formula: https://www.youtube.com/watch?v=2Rcspfht8dI (57 views) and https://www.youtube.com/watch?v=jx3YYDyA_R8 (71 views) — tiny channels, claims unverified, n=1 framework
- What it does: Adjacent beats joined by contradiction ("but") or consequence ("so/therefore"), not mere sequence ("and then"); problem-plus-plan compressed into the opening seconds.
- ProofCut application: causalityChainAudit classifies beat joins contrast/consequence/sequence for story/explainer structures (skipped for list/ranking where sequence is the point); prompt rule requires but/therefore joins. Audits causal glue, distinct from open-loop curiosity gaps.
- Effort: S · Priority: high · Status: built (13 Dec 2026 sweep, brainRules + prompt + KB, local only)

### Five-line story core before scripting
- Category: storytelling
- Source: Tim Runia, YouTube, https://www.youtube.com/watch?v=NeTJRCycYXQ, found 2026-12-13; 1,434,156 views, 70,612 likes, 1,652 comments, 9m32s, n=1
- What it does: Reduce a story to five lines — situation, desire, conflict, change, result — and lock that core before writing/shooting/editing instead of discovering it in the timeline.
- ProofCut application: fiveLineStoryCoreAudit gate (conflict/change lines must be non-empty) before voice/render spend; prompt asks narrative structures to plan the five lines first; one line ≈ one required creator shot.
- Effort: S · Priority: high · Status: built (13 Dec 2026 sweep, brainRules + prompt + KB, local only)

### Idea Legos + outlier mining (hold winners, remix losers)
- Category: ideation
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=pirnGDCZD3Y, found 2026-12-13; 106,818 views, 3,768 likes, 351 comments, 25m19s, n=1 (his tooling pitch is vendor material; component model is the takeaway)
- What it does: An idea is recombinable components, not a monolith; research statistical outliers near the niche, keep winning components, remix losing ones.
- ProofCut application: Prompt/KB rule — variant generation holds proven slots (topic/angle/format/proof/setting/stakes) and mutates weak ones, finer-grained than whole-format remix. Per-slot novelty scoring vs buyer history deferred.
- Effort: M · Priority: high · Status: built (13 Dec 2026 sweep, prompt + KB; slot scoring deferred)

### Demo style decision: rebuilt UI graphics vs raw screen recording
- Category: format
- Source: Motion Swell, YouTube, https://www.youtube.com/watch?v=eh5_2K1-baE, found 2026-12-13; 120,957 views, 2,298 likes, 69 comments, 2m39s, n=1
- What it does: SaaS-demo choice between scalable rebuilt interface graphics (crisp at any crop, on-brand) and pixel screen recordings (authentic, soft when zoomed, hard to restyle).
- ProofCut application: Brain demo-mode decision for tech/SaaS buyers; never upscale-crop a low-res recording past a sharpness threshold silently — surface in QA like licence honesty; rebuilt UI cards for key steps, real recording as proof insert.
- Effort: M · Priority: medium · Status: new

### Screen-demo focus stack (zoom / magnify / dim / highlight)
- Category: editing
- Source: Javier Mercedes, YouTube, https://www.youtube.com/watch?v=Q3pernpHIuI, found 2026-12-13; 206,765 views, 7,844 likes, 215 comments, 8m39s, n=1
- What it does: Graded attention toolkit inside a screen recording: instant punch-in, keyframed zoom, isolated magnified region over dimmed/blurred backdrop with shadow, shape highlight on the exact UI element.
- ProofCut application: Renderer presets demo_punch_in / demo_magnify / demo_highlight auto-selected by target size in frame, synced to spoken step; unlocks tech/demo buyers. Sustained attention guidance, distinct from object-zoom transitions.
- Effort: M · Priority: high · Status: new

### Storytelling Matrix: structure × tactic picker
- Category: storytelling
- Source: Creator Talk, YouTube, https://www.youtube.com/watch?v=zSVYfQsHUxU, found 2026-12-13; 8,772 views, 508 likes, 71 comments, 15m56s, n=1 (weakest evidence of the lane)
- What it does: Separates narrative structure (chronological, point-by-point, problem-solving) from engagement tactics (humour, suspense, relatable examples) and picks the pairing deliberately with a selection checklist.
- ProofCut application: Education/explainer brain selection: structure by content type, exactly one tactic matched to niche tone, QA verifies the structure's beats; gives education buyers a non-list default.
- Effort: S · Priority: medium · Status: new

### Sub-3-second skip prediction + length-normalised watch comparison
- Category: retention
- Source: HandlePilot (secondary summary, claims checked against Instagram's own pages 2 Dec 2026 as reported), https://handlepilot.com/blog/instagram-algorithm, found 2026-12-13. Reported: Meta Reels system card (updated 11 Nov 2025 as reported) predicts watching under 3s partly from skips within 2s, and compares watch time against same-length reels. No effect sizes returned; n=1 secondary
- What it does: Early-skip behaviour is a reported explicit prediction target, and watch time is judged relative to same-length peers, so padding length buys no credit.
- ProofCut application: Prompt/KB rule — 2-second skip-risk legibility (muted, no logo/intro frames) plus length-relative value density: a longer cut must add a beat per added ~5s or trim. Analytics, if added, buckets watch time by duration band.
- Effort: S · Priority: high · Status: built (13 Dec 2026 sweep, prompt + KB, labelled secondary-source hypothesis)

### YouTube Shorts "stayed to watch" vs engaged views (loops excluded)
- Category: retention
- Source: YouTube Help (official), https://support.google.com/youtube/answer/12220281?hl=en-gb, found 2026-12-13; definitions only, n=1 official
- What it does: Separates swipe-away %, stayed-past-opening (engaged views, loops excluded), and average % viewed among stayers only.
- ProofCut application: Per-platform publish/analytics guidance: stayed-to-watch = hook metric, average % viewed (stayers) = body metric; seamless-loop endings won't show in engaged views, so never recommend loops as a swipe-away fix.
- Effort: S · Priority: medium · Status: new

### Reel cover-frame grid-crop safe band (rows 480–1640)
- Category: visual
- Source: ThumbnailPeak (vendor measurements, 5 Nov 2026, signed-out instagram.com as reported), https://thumbnailpeak.com/blog/instagram-reel-cover, found 2026-12-13; grid tiles 3:4 crop 240px top/bottom of 1080×1920, rows 480–1640 never cut in their measurements except centre play button on phone web; covers reportedly uneditable after upload. n=1 vendor-measured
- What it does: The cover is a separate design surface from in-video safe zones; title/face placed for full-screen can be sliced off in the profile grid permanently.
- ProofCut application: coverGridCropViolations lint (text/face boxes vs rows 480–1640) + KB/prompt rule; 3:4 grid-crop preview in approval gate deferred. Distinct from universal in-video safe zones.
- Effort: M · Priority: high · Status: built (13 Dec 2026 sweep, brainRules lint + tests + KB; preview deferred)

### Flash-safety gate: no more than 3 flashes per second (WCAG 2.3.1)
- Category: visual
- Source: W3C WAI (official standard guidance), https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold.html, found 2026-12-13; >3 general/red flashes in any 1s fails unless below thresholds; analyse looped clips while looping
- What it does: Concrete testable ceiling for strobe/flash-cut/inverted-frame effects, replacing vague flash-duration guards.
- ProofCut application: flashSafetyAudit counts opposing luminance transitions (≥0.10) in any rolling 1s window incl. loop seam option; auto-ration flash joins/inverted accents to ≤3/s; safety gate, override needs explicit acknowledgement. Renderer luminance sampling wiring deferred.
- Effort: M · Priority: high · Status: built (13 Dec 2026 sweep, brainRules audit + tests + KB; render sampling deferred)

### Originality / material-edit test + watermark-free export
- Category: format
- Source: WAE platform guide (secondary, based on Instagram/Meta public pages read Oct–Dec 2026 as reported), https://waehq.com/platform-guides/instagram-original-content/, found 2026-12-13; no reach-loss number given by Instagram per page; n=1 secondary
- What it does: Reposts, noticeable third-party watermarks and aggregator accounts reportedly less likely recommended; border/watermark/subtitles/credit/speed-change alone don't make a re-upload original; test is whether removing your contribution leaves content virtually the same; >3min reportedly not recommended to non-followers.
- ProofCut application: materialEditAudit (narration/commentary, new information, restructuring, watermark-free, ≤3min) + prompt rule; recommendation-eligibility honesty alongside licence honesty.
- Effort: S · Priority: high · Status: built (13 Dec 2026 sweep, brainRules audit + prompt + KB)

### Subtitle line-break grammar, vertical line length, and gap rule
- Category: captions
- Source: CaptionCraft (vendor summary of Netflix/BBC/DCMP guides as reported), https://www.captioncraft.studio/guides/subtitle-guidelines, found 2026-12-13; BBC vertical ≈25 chars/line, gap ≥1s if left (preferably 1.5s), Netflix 42 chars/line; n=1 secondary
- What it does: Break at punctuation/clause seams, never split article–noun/pronoun–verb/name/verb parts, bottom-heavy two lines, one sentence per cue, short blank gaps read as flicker.
- ProofCut application: subtitleCueAudit — vertical line-length warning and sub-1s gap flag (extend cue to meet next); phrase-aware breaking in chunker deferred. Karaoke mode exempt from line rules, not gap rule.
- Effort: M · Priority: medium · Status: built (13 Dec 2026 sweep, brainRules audit + tests; chunker upgrade deferred)

### Speaker identification + non-speech sound captions
- Category: captions
- Source: UCOP captioning best practices (university guidance summarising BBC/DCMP/WCAG, updated 23 May 2025 as reported), https://www.ucop.edu/electronic-accessibility/standards-and-best-practices/ecourse-accessibility-checklist/captioning-best-practices.html, found 2026-12-13, n=1
- What it does: Speaker label at each change (not repeated during continuous speech); information-carrying non-speech audio in lowercase brackets; music mood described when mood is the point.
- ProofCut application: With ≥2 speakers/off-screen voice, auto-insert compact speaker label at changes (suppressed when speaker clearly on-screen); story-carrying SFX emits bracketed sound caption in caption track/SRT, kept out of karaoke stream; per-export toggle.
- Effort: M · Priority: medium · Status: new

### Trial Reels protocol: test different ideas on non-followers, never the same file
- Category: CTA
- Source: GrowUp (vendor guide citing Meta Newsroom 10 Dec 2024, Instagram Help, Mosseri Oct 2026 AMAs as reported), https://growup.app/blog/instagram-trial-reels, found 2026-12-13; eligibility thresholds conflict across sources — unverified, n=1 secondary
- What it does: Trial reels go to non-followers first, stay off grid until shared; repeatedly trialling the identical file is reportedly the pattern Instagram cracks down on, while many different-idea variants are fine; compare trials vs trials, sends weighted.
- ProofCut application: Variant output as trial pack — 3 genuinely different variants, one variable changed, re-edited not re-uploaded, labelled variable + 24h read-back sheet; brain never emits identical-file retries.
- Effort: S · Priority: medium · Status: new

### Photo-sequence ingredient build with draw-on labels
- Category: format
- Source: @alena.feda, Instagram, https://www.instagram.com/reel/DblDCc5h4tV/, found 2026-12-13; ~2K likes, 23 comments (social.search rounded; cli post load failed), n=1
- What it does: One still per ingredient added, sequenced so the dish assembles, per-ingredient label, hand-drawn colour-matched stroke animating over the dish, finished outline traced, synced to audio.
- ProofCut application: Food/recipe from step stills: auto assembly sequence, labels from ingredient list, draw-on stroke in dish-sampled colour at step boundaries; gate label not occluding the new ingredient.
- Effort: M · Priority: medium · Status: new

### Split-build: frozen final product vs live assembly
- Category: format
- Source: @thepostprotocol, Instagram, https://www.instagram.com/reel/DY88YwiIraK/, found 2026-12-13; ~2K likes, 340 comments (social.search rounded; cli post load failed), n=1; in-video view claims unverified, not used
- What it does: Split screen, one half frozen on the assembled item, other half building it ingredient by ingredient; payoff is both halves converging on the identical final state.
- ProofCut application: Food/product assembly: duplicate clip, freeze final frame on one half, play build on other, auto-align scale/position, final beat merges to full-frame hero; user override preserved.
- Effort: M · Priority: high · Status: new

### Frequency ladder: everyday / once-a-week / once-a-month spatial slots
- Category: format
- Source: @life.with.iris.king (breakdown of @kael.viren format), Instagram, https://www.instagram.com/reel/DXcHZgZjVaG/, found 2026-12-13; 22 likes, 4 comments (instagram-cli); original view claims unverified, n=1
- What it does: Presenter points left/middle/right to three fixed frequency categories while item images appear in each slot; same three-slot structure repeats across episodes with new items.
- ProofCut application: Health/food/finance-habit generator assigns items to three frequency slots, fixed image slots synced to voice beats, reusable series layout; gate balanced items, no empty slot, persistent category labels.
- Effort: S · Priority: high · Status: new

### Deadpan authority-address mismatch (finance/comedy)
- Category: format
- Source: @thepostprotocol, Instagram, https://www.instagram.com/reel/DZtv3zlo3AE/, found 2026-12-13; ~690 likes, 340 comments (social.search rounded; cli post load failed), n=1; view claims unverified
- What it does: Ordinary presenter delivers a solemn cinematic "message to [group]" address; humour from mismatch between grave delivery/grade and unassuming speaker; brand recreation shows structure transplants.
- ProofCut application: Prompt/format rule for comedy/finance-commentary only: formal address script, deadpan voice direction, cinematic grade, minimal cuts, mismatch flagged intentional in approval; never for straight educational finance.
- Effort: S · Priority: medium · Status: new

### Noun-anchored literal object graphics for finance talking head
- Category: visual
- Source: @cc.video.edit, Instagram, https://www.instagram.com/reel/DPKDaXEgUeT/, found 2026-12-13; 0 likes, 0 comments (instagram-cli — weak engagement evidence, mechanics only), n=1
- What it does: Each spoken finance concept spawns a literal on-screen object at the named moment (labelled folder, timeline graph, sell button) punctuated with click/ding/pop.
- ProofCut application: Detect concrete nouns/entities in finance script, spawn matching literal UI object at word timestamp with matched UI sound; max one per beat, label matches spoken term exactly, no invented figures, clear before caption collision.
- Effort: M · Priority: medium · Status: new

### Meme overlay cutout grammar (remove-BG, entrance, opacity)
- Category: editing
- Source: @lindsayyrain, Instagram, https://www.instagram.com/reel/DcUrv6dqxJu/, found 2026-12-13; 165 likes, 15 comments (instagram-cli), n=1
- What it does: Meme/B-roll overlays as background-removed cutouts, resized/cropped, entrance animation, ~80% opacity when layered behind the speaker so the speaker stays dominant.
- ProofCut application: Prompt/KB rule — meme inserts are cutouts in caption-safe negative space with short entrance, reduced opacity behind speaker, never full-frame rectangles; licence unknown, source recorded, approval gate unchanged. Render wiring deferred.
- Effort: M · Priority: high · Status: built (13 Dec 2026 sweep, prompt + KB; render deferred)

### Food-head thought mask (head region filled with rotating food images)
- Category: editing
- Source: @nomnom.con (Delhi NCR), Instagram, https://www.instagram.com/reel/DRgiElkgW6f/, found 2026-12-13; 2,280 likes, 22 comments (instagram-cli), n=1
- What it does: Head masked as canvas, layered food images cycle inside the silhouette with keyframed motion, flash transition on background — visual "what's on your mind" gag.
- ProofCut application: Food/comedy: segment head region, fill with rotating niche images keyframed to beat; mask-stability gate with thought-bubble fallback; image licences recorded.
- Effort: L · Priority: medium · Status: new

### Hand-anchor X-marker match cut (bed → gym before/after)
- Category: editing
- Source: @stevenwommack, Instagram, https://www.instagram.com/reel/DTD-QZMDG1_/, found 2026-12-13; 686,397 likes, 817 comments (instagram-cli), n=1
- What it does: Same outfit, falling onto bed then gym push-ups, joined by marking hand position with an X, aligning clip 2 so the hand lands on the same point, cutting at contact, removing marker.
- ProofCut application: Fitness transformation capture guidance (matching outfit/pose) + hand-anchor detection, auto scale/translate clip 2 to register anchor, cut on contact; registration-error gate. Pose registration, distinct from inkblot matte match cut.
- Effort: M · Priority: high · Status: new

## Duplicates / corroborations vs existing backlog (13 Dec 2026, not re-entered)
- TikTok search relevance (caption + on-screen text + hashtags, say-it/show-it/write-it, anti-keyword-stuffing, attributed to TikTok Creator Academy via Captson https://captson.com/guides/tiktok-seo, vendor summary) — cross-platform extension of the existing Instagram SEO keywords entry; one searched phrase in first spoken line, opening on-screen text/cover and caption opening, no hidden keyword blocks. n=1 secondary.
- Instagram finance timing formula (DUupnLqEwxu), delayed-reveal curiosity (Dan52WXtS9Q), hand-gesture food reveal (DZVgnoNxZv-), meme montage sync (DGqDK4qyTKQ) — overlap hook/open-loop/masking/beat-sync entries, rejected.

## Batch 13 status note (14 Dec 2026)
- Built locally (not pushed): placeholder backslash fix, hook
  shorten-with-stake under 28-char cap, first-second triple-stake
  deterministic fallback, stance>first-second>originality repair
  allocation, BGM deadline-share + licensed-track reuse + sound-plan
  audit floor, premise partial floor 0.65 + presenter/disclaimer
  query exclusions and title penalties, meme blank-panel crop,
  proof+premise originality-lint credit. Suite 1632/0. No live score
  (quota 17/20); best remains 6.2. Detail: IMPLEMENTATION_RAPID_LIST.md
  batch 13.

## Sweep 2026-12-14 (Instagram comedy/meme + fitness/food, YouTube voice/save-share/comment, readings shareability/comedy/platform)

### Freeze-frame narrator cold-open (meta-trope label)
- Category: comedy
- Source: @theo_shakes, Instagram, https://www.instagram.com/reel/DOGrL0nDPyA/, found 2026-12-14; 219,036 likes, 651 comments (instagram-cli), n=1
- What it does: Deadpan backstory voiceover over escalating chaos, on-screen text naming the movie trope being parodied, freeze mid-pose on a sting at the chaos peak rather than the start.
- ProofCut application: Comedy shape in prompt: 3-beat backstory (who / what is wrong / open loop), freeze+sting auto-placed on highest-motion frame in final third, meta-label naming the parodied format; gate checks freeze position and label presence.
- Effort: M · Priority: high · Status: new

### Invariant-delivery repetition (same line, jumping labels)
- Category: comedy
- Source: @smiley__candy___, Instagram, https://www.instagram.com/reel/DcoKfR9OyLa/, found 2026-12-14; 53,820 likes, 166 comments, n=1
- What it does: Identical line delivered unchanged while on-screen year labels jump across decades; only the label changes, ending in a break/reaction payoff.
- ProofCut application: Repetition-gag prompt rule: lock line+delivery, vary exactly one contextual label per cut (year/attempt/day/price); gate flags beats that also change wording; mandated break beat at end.
- Effort: S · Priority: medium · Status: new

### Unseen-caller escalation (one set, off-screen voice)
- Category: comedy
- Source: @liam_riley69, Instagram, https://www.instagram.com/reel/DbIgheXxin6/, found 2026-12-14; 110,073 likes, 711 comments, n=1
- What it does: One locked-off character on the phone, other party voice-only; each reply overshoots the last in absurdity while the caller declines; escalation ladder plus reaction pauses, no set changes.
- ProofCut application: Knowledge Book shape for one-performer creators: prompt builds a >=4-rung overshoot ladder with pause beats, one take + second voice track; safety gate: fictional stakes only, never real personal data as a joke.
- Effort: S · Priority: high · Status: new

### Lo-fi substitution parody (mouth SFX, hand-drawn graphic)
- Category: meme
- Source: @taeyoungong, Instagram, https://www.instagram.com/reel/DbvMDTrzWBK/, found 2026-12-14; 607,281 likes, 3,317 comments, n=1
- What it does: Parodies precision timing videos: serious countdown, then polished sound/graphic replaced by mouth-made noises and a hand-drawn symbol, played deadpan.
- ProofCut application: Anti-polish mode for comedy/meme goals: substitute exactly one over-produced element with a visibly handmade equivalent, keep the rest straight, name the mocked format in first 2s; gate: more than one substitution reads as low quality.
- Effort: M · Priority: high · Status: new

### Wrong/right form diptych with breath-phase captions
- Category: format (fitness)
- Source: @shuru_100, Instagram, https://www.instagram.com/reel/DZgCt99TcN5/, found 2026-12-14; 1,404 likes, 7 comments, n=1
- What it does: Parallel split panels, faulty vs correct dumbbell row, red/green checks, differing body segment highlighted, breath cues phase-locked to pull/lowering.
- ProofCut application: Fitness auto-layout for form corrections: synchronised tempo-matched diptych, one highlighted differing segment, breath text locked to movement phase; gate: only one variable may differ. Distinct from before/after transformation.
- Effort: M · Priority: high · Status: new

### Mental-cue ladder (one metaphor per segment)
- Category: format (fitness/skill)
- Source: @aybl, Instagram, https://www.instagram.com/reel/DXwU4yrI4Te/, found 2026-12-14; ~1.9K likes (social.search rounded), 12 comments, n=1
- What it does: No spoken instruction; short mental cues demonstrated one per segment in dependency order (grip metaphor, trajectory markers, pressure, position), closing proof rep.
- ProofCut application: Prompt rule: technique content becomes <=5 imagable mental cues, one per segment with visual marker, closing proof; gate: no segment carries two cues, no anatomy jargon as cue text.
- Effort: S · Priority: medium · Status: new

### Budget-ceiling recipe with cost ledger and change
- Category: format (food)
- Source: @parthbajaj, Instagram, https://www.instagram.com/reel/DPf35FIjefP/, found 2026-12-14; 25,572 likes, 58 comments, n=1
- What it does: Hard Rs100 ceiling shown up front, each ingredient tagged with its cost as it enters, closes on itemised total plus leftover; the ledger is the retention device.
- ProofCut application: Capped-resource auto-format (money/calories/minutes/count): ceiling in first 2s, per-item cost tags, closing total-plus-remainder card; numeric ledger gate verifies the arithmetic sums and stays under ceiling.
- Effort: M · Priority: high · Status: built (brainRules numericLedgerAudit + prompt, 14 Dec 2026; render card deferred)

### Static macro ledger card (screenshot-friendly day plan)
- Category: format (save design)
- Source: @akshat.lfts_, Instagram, https://www.instagram.com/reel/DRbUhPeEjV5/, found 2026-12-14; 135,436 likes, 337 comments, n=1
- What it does: One static full-frame layout held ~6s: daily target, itemised meals with subtotals summing past target, constraint noted; designed to pause/screenshot.
- ProofCut application: Ledger-card shape for plans with quantities: target -> subtotals -> total on one clean frame, hold scaled to row count; gate: subtotals sum to total, reading-rate hold check. Save intent over watch time.
- Effort: S · Priority: medium · Status: built (brainRules ledgerCardAudit, 14 Dec 2026; render deferred)

### Quantified escalation ladder with unknown final level
- Category: format (challenge)
- Source: @jessicamarchi, Instagram, https://www.instagram.com/reel/Dblrpw0IpO-/, found 2026-12-14; 14,834 likes, 224 comments, n=1
- What it does: Numbered spice levels each labelled with a climbing Scoville value, final level value withheld; reaction after each rung, joke time-jump cards between.
- ProofCut application: Challenge rule beyond food (weights/prices/distances): consistent unit, strictly increasing numbers, final value withheld as open loop, reaction beat per rung; numeric ledger gate checks monotonicity + unknown finale.
- Effort: S · Priority: medium · Status: built (brainRules numericLedgerAudit + prompt, 14 Dec 2026)

### Rate-by-importance voice pacing (slow only for the key line)
- Category: voice
- Source: Vinh Giang, YouTube, https://www.youtube.com/watch?v=i1rmvL0GKAI, found 2026-12-14; 16,805,836 views, 1,087,967 likes, 1,978 comments, 1m, n=1 (title/description level; content not watched)
- What it does: One default speech rate reads monotonous; deliberate variation with the specific rule that important material slows down and connective material speeds up.
- ProofCut application: Script lines tagged key/connective; teleprompter/TTS direction slows key lines; post-voice audit compares per-line WPM and flags key lines not slower than connective, or near-zero WPM variance. Extends existing anti-monotone audit with the rate rule.
- Effort: M · Priority: high · Status: built (brainRules rateByImportanceAudit + prompt, 14 Dec 2026)

### Pop-drop-pause emphasis triad
- Category: voice
- Source: Frantically Speaking, YouTube, https://www.youtube.com/watch?v=3dK1Pg-NeYw, found 2026-12-14; 315,540 views, 7,739 likes, 27 comments, 26s, n=1 (description level)
- What it does: Named three-move modulation: stress a chosen word, drop pitch/energy after it, then pause.
- ProofCut application: Prompt/teleprompter markup: at most 2-3 pop-word + pause beats on verdict/number/punchline, caption emphasis synced to same beat; gate flags zero emphasis beats or emphasis on every line.
- Effort: S · Priority: high · Status: built (brainRules emphasisBeatAudit + prompt, 14 Dec 2026)

### TTS pause-and-emotion markup as separate script layer
- Category: voice
- Source: Greg Preece, YouTube, https://www.youtube.com/watch?v=LUmjBtINiYs, found 2026-12-14; 126,785 views, 2,603 likes, 115 comments, 3m17s, n=1 (chapters: pauses, emotions, dubbing)
- What it does: Synthetic-voice quality comes from explicitly directing pauses and emotional colour rather than feeding flat text.
- ProofCut application: Two-layer voice script (spoken text + direction tags per line from scene purpose) rendered to provider syntax with plain fallback; approval shows tags; gate rejects tags contradicting scene purpose. Partially covered by batch-3 voice direction; provider-syntax rendering is the gap.
- Effort: M · Priority: high · Status: new

### Save/share intent split at outline (utility-save vs identity-share)
- Category: retention (save/share)
- Source: Zoe Cairns, YouTube, https://www.youtube.com/watch?v=fyQqwwhK2Xw, found 2026-12-14; 358 views, 6 likes, 0 comments, 5s, n=1 (weakest evidence; signal-weight claim unverified hypothesis)
- What it does: Separates triggers: step-by-step how-to gets saved for revisiting, relatable identity content gets shared; explicit save-for-later cue plus curiosity drives saves.
- ProofCut application: Outline intent save|share|neither chooses content shape (distinct from promise-matched CTA choosing the ask): save needs a revisit artifact, share needs an identity beat naming who it is for; gate flags save/share CTA with no matching artifact/beat; intent recorded for post-performance comparison.
- Effort: S · Priority: medium · Status: built (brainRules secondUseAudit/shareabilityAudit cover the gate, 14 Dec 2026; intent manifest deferred)

### Companion carousel/checklist export from reel script
- Category: format (save design)
- Source: Enrico Incarnati, YouTube, https://www.youtube.com/watch?v=bobDUSOgbu8, found 2026-12-14; 266,773 views, 8,924 likes, 34 comments, 1m5s, n=1
- What it does: Multi-slide carousel guides/checklists positioned as the save-and-swipe companion to short video.
- ProofCut application: When intent=save and script has >=3 discrete steps, auto-draft companion carousel (one step per slide, final full checklist) from approved lines only, brand kit applied, human approval alongside reel.
- Effort: M · Priority: medium · Status: new

### Binary poll as low-friction comment substitute (Shorts)
- Category: CTA (comment design)
- Source: vidIQ, YouTube, https://www.youtube.com/watch?v=jRv68zADDYA, found 2026-12-14; 300,219 views, 6,682 likes, 443 comments, 37s, n=1
- What it does: Shorts polls give a one-tap opinion action instead of a typed comment.
- ProofCut application: Export pack: genuine two-sided verdicts (A vs B, red/green, ranking dispute) generate a binary poll from the script's own contrast for the Shorts checklist; gate: options must map to positions argued, no manufactured debate.
- Effort: S · Priority: medium · Status: new

### Pinned comment as second authored hook
- Category: CTA (comment design)
- Source: Skool Monetization Lab, YouTube, https://www.youtube.com/watch?v=EWRgqWO73Hw, found 2026-12-14; 4,811 views, 9 likes, 3 comments, 22s, n=1 (platform mechanics only)
- What it does: The pinned slot is prime creator-controlled comment real estate, not an afterthought.
- ProofCut application: Deliverable includes a drafted pinned comment: one specific either/or question tied to the verdict, answerable in under ~5 words, plus optional context line; checklist reminds buyer to pin immediately after publishing.
- Effort: S · Priority: medium · Status: new

### STEPPS + everyday-trigger shareability audit
- Category: storytelling (shareability)
- Source: Latenta synthesising Berger & Milkman (2012), Berger (2013), Goel et al. (2016), https://website.latenta.com/resources/behavioural-science/applications/word-of-mouth-and-referral-why-people-share, found 2026-12-14, n=1 synthesis; attributed claims: high-arousal emotions travelled more than low-arousal in NYT most-emailed study; STEPPS is a practitioner checklist, not a validated causal formula; most popular content spreads by broadcast, not deep cascades (Goel et al. as reported)
- What it does: Scores an idea pre-production on social currency for the sharer, a frequent everyday trigger occasion, and activating (not merely pleasant) emotion.
- ProofCut application: Outline audit: script names everyday trigger occasion, social-currency line, arousal emotion; warn when all blank or emotion is only nice/relatable; auto-suggest trigger from niche calendar (salary day, Monday gym, evening hunger). Honest copy: improves odds, never promises virality.
- Effort: S · Priority: high · Status: built (brainRules shareabilityAudit + prompt + KB, 14 Dec 2026)

### Second-use test (design for the viewer's future self)
- Category: retention (saves)
- Source: ReachGrows, https://reachgrows.com/blog/what-are-instagram-saves, found 2026-12-14, n=1 vendor blog, hypothesis: saves cluster on reference values, long lists, try-later, date-tied, dense re-reads; ranking-weight claims are author inference
- What it does: Asks what the viewer will do with the reel on a future day; if complete on first viewing, nothing to bookmark.
- ProofCut application: Utility niches declare second_use (reference/try-later/date-tied/re-read) with concrete future moment; gate flags utility reels with none; goal=saves prefers list/reference shapes over pure story.
- Effort: S · Priority: high · Status: built (brainRules secondUseAudit + prompt, 14 Dec 2026)

### SAVE/FLOW beat tagging with screenshot still
- Category: editing (save design)
- Source: Scro, https://www.scro.io/posts/board-for-saves-structure-teach-reels-people-bookmark, found 2026-12-14, n=1 vendor, hypothesis: SAVE beats still, larger type, 3-7 lines, 2.5-3.5s hold, no decorative motion or hard sell on the still, two SAVE beats enough, name the framework for later search, export matching static image; no metrics published
- What it does: One or two frames act as a portable reference card while the rest keeps flowing; utility density only where it earns a bookmark.
- ProofCut application: Storyboard save_beat flag; renderer locks still, line cap, hold window, safe-zone/contrast check, companion PNG export; gate: utility reels need >=1 SAVE beat, >2 warns slideshow risk.
- Effort: M · Priority: high · Status: built (brainRules saveBeatAudit + prompt, 14 Dec 2026; renderer still/PNG deferred)

### Identity-disclosure prompt (share as self-expression)
- Category: storytelling (shareability)
- Source: Tamir & Mitchell (2012), PNAS, https://pmc.ncbi.nlm.nih.gov/articles/PMC3361411/, found 2026-12-14, n=1 paper; attributed: five studies, self-disclosure activated mesolimbic reward regions, participants forwent on average 17% of potential earnings to answer about themselves (study 2, n=37)
- What it does: Viewers share content that lets them say something about themselves; a ready-made identity statement gives that disclosure for free.
- ProofCut application: Prompt pattern: one identity_line (type label/confession/stance) at payoff for comedy/lifestyle/finance-personality; gate: line is about the viewer not creator, low-risk to disclose (no shame/health/finance-distress labels).
- Effort: S · Priority: medium · Status: new

### Rule of three (straight, straight, twist)
- Category: comedy
- Source: Datafield Why They Watch ch.25, https://datafield.dev/why-they-watch/part-05/chapter-25/key-takeaways.html, corroborated SwiftGrasp https://www.swiftgrasp.com/humor/, found 2026-12-14, n=1 practitioner rules
- What it does: Item 1 establishes category, item 2 confirms played completely straight, item 3 breaks it on the same rhythm; a fourth item leaks the surprise.
- ProofCut application: Comedy/list template slots straight_1/straight_2/twist_3; gate: exactly 3, first two non-jokey, twist changes category not just intensity, equal beat lengths.
- Effort: S · Priority: high · Status: built (brainRules ruleOfThreeAudit + prompt, 14 Dec 2026)

### Benign-violation gate (wrong + OK simultaneously)
- Category: comedy
- Source: Datafield ch.25 summarising McGraw benign-violation theory; primary McGraw & Warren (2010) located http://leeds-faculty.colorado.edu/mcgrawp/pdf/mcgraw.warren.2014.pdf (search snippet, not opened), found 2026-12-14, n=1
- What it does: Humour needs a norm violation appraised as benign in the same beat; violation-only reads offensive, benign-only reads boring.
- ProofCut application: Each punchline declares violation + benign_cue (playful framing/distance/alternative norm/self-target); gate flags either missing; human approval final, never auto-soften silently. Brand-safety for buyers.
- Effort: S · Priority: high · Status: built (brainRules benignViolationGate + prompt, 14 Dec 2026)

### Funny-word-last + pause/silence edit timing
- Category: comedy (editing rhythm)
- Source: SwiftGrasp https://www.swiftgrasp.com/humor/ and Datafield ch.25 timings, found 2026-12-14, n=1 practitioner rules: pause 0.5-1s before punchline, deadpan hold 2-3s
- What it does: Surprising word ends the line, nothing after it; silence before lets audience build the wrong picture, hold after lets laugh land.
- ProofCut application: Lint flags trailing qualifiers/explanations after punch word; timeline auto-inserts pre-punchline pause and post hold, caption reveals punch word last, BGM/SFX ducked through silence.
- Effort: S · Priority: medium · Status: built (brainRules punchlineEndingAudit + prompt, 14 Dec 2026; timeline insertion deferred)

### Callback closer (plant early, return sideways once)
- Category: comedy (retention)
- Source: SwiftGrasp + Datafield ch.25 (above), found 2026-12-14, n=1
- What it does: Early detail returns transformed as final beat; rewards attention, encourages rewatch; calling back a flat beat amplifies silence; more than one callback reads as rerun.
- ProofCut application: Schema callback_plant (<=5s, concrete) + callback_payoff (last line, new context); gate: exactly one, plant specific, payoff recontextualises; auto-select comedy/story >=20s, skip pure utility.
- Effort: S · Priority: medium · Status: built (brainRules callbackAudit + prompt, 14 Dec 2026)

### Remixable-by-design + co-author distribution pack
- Category: format (platform mechanics)
- Source: YouTube Help https://support.google.com/youtube/answer/10623810?nohelpkit=1&hl=en&co=GENIE.Platform%3DAndroid&oco=0#zippy=%2Chow-do-i-restrict-the-use-of-my-content-in-others-shorts and Instagram Help https://help.instagram.com/iphone-app/5861247717337470, format inventory Mellow Hub https://www.mellow.world/hub/answers/youtube-shorts-ideas, found 2026-12-14, n=1 per platform, official help: remixes attributed with link back, opt-in by default, template recreates length/clips/text/music framework, deleted original deletes/mutes remixes; Collabs co-author with up to 5, shows on their profile and shared to their followers, not on Stories
- What it does: Two ignored distribution surfaces: making the buyer's reel easy to remix/template (attribution discovery) and co-authoring so one reel lands on multiple profiles.
- ProofCut application: Export checklist by goal: template-friendly structure + leave sampling on + clean-master warning when remixing others; collab pack (invite before publish, shared caption/cover approval) and reply-with-Short/related-video follow-up. No auto-posting; remix attribution is not an off-platform licence.
- Effort: M · Priority: medium · Status: new

## Batch 14 status update (14 Dec 2026, local only — not pushed)
- Average target 8-9/10: panel harness average-panel-v1 (dry proxy
  5.0, worst quartile 4.6), niche generality (8 profiles, prompt-wired),
  failure floors + first-3s proxy (pipeline-wired), caption grammar by
  content type + gate (object-label root cause killed), sourcing rung
  disclosure + Instagram lane assignment, autodraft one-tap entry.
- Backlog techniques applied: subtitle grammar, split-build, screen-demo
  focus stack, hand-anchor, storytelling matrix (all n=1 labelled in
  niche prompt rules). Deferred: live panel (2 quota days), merge/capture
  (Naman approval), creator material intake proof.

## Batch 15 status note (14 Dec 2026, local only)
Integrated: scene-1 generic YT vision scoring, premise default-on
stance shapes, comedy/food/travel premise synonyms, stance density
5/5 writing target + niche grammar + two-candidate repair, TTS beat
direction + authenticity proxy, uploadReel speech captions, canvas
wrap/fit parity, hook-card ASS fixes, hook scene-1 binding audit
(dry 0/8 bound). Suite 1833/0. Dry panel 5.0 unchanged (proxy
blindness ranked for batch 16). No live score; B13 re-proof cron
15 Dec 06:30 IST stands.

## Batch 16 status note (14 Dec 2026)
Panel proxy v2 calibrated (dry 4.9, recalibration down, finance 5.4
<= live 6.2); stake-hook generation binds 8/8 niches on clean detail;
stance detector novel-vocabulary + hedge/stuffing vetoes; tight CTA
arithmetic + salvage; upload phrase captions; TTS ears harness dry.
Remaining ranked: pipeline wiring (ears harness, gate detector
adoption, relint provenance), caption timing drift, ears quota,
failure-floor execution, creator material, live panel/quota, merge.

Batch 17 status note (14 Dec 2026): pipeline wiring done (ears
harness zero-quota, gate detector in approval, relint provenance),
ears quota enforced (denial honoured, 429 no key-2 retry, cap
counted), TTS diffed vs script + measured_stt alignment-earned,
L1 fail-closed unverified, pause/pace caption timing + aligned
karaoke, failure floor enforced, voice dilution + eyes&ears
constants + silent TTS fallbacks fixed, stake intake elicitation
(4/8 unelicited pinned, 8/8 elicited bind). Suite 1941/0, panel
dry 4.9 unchanged. Remaining: creator material, geometry/LUFS
measurement, vision/generation quota denials, fingerprint stamp,
word marks, live panel, merge/capture, ML 68/90.

Batch 18 status note (14 Dec 2026): geometry measured from ASS
layout (rapid title/subtitle honestly fail safe zones — redesign
open), export LUFS/TP into failure floor, render fingerprint
stamp verified in MP4, word-mark persistence + canvas karaoke
parity, L1-unverified plain copy; vision/generation/critique
quota denials honoured per attempt (429 no key-2 bypass, repairs
cap-only, ledger cross-process reload); structured per-field
intake UI (sendableDetail, 8/8 elicited bind); live-panel
runbook 2 cells/day x 4 days ~7-8 calls/cell, spec revised.
Suite 1996/0, panel dry 4.9 unchanged. Remaining: creator
material, safe-zone redesign, TTS quota lane, STT word
timestamps, live panel, merge/capture, ML 68/90.

Batch 19 status (14 Dec 2026, local only): layout safe-zone
redesign built (all text x120..888 y480..1248, measured pass,
preview parity); TTS/setup/videoLearning quota lanes + ledger
lock built; STT word timestamps produced (mocked); FullAuto/
shot-list intake wiring + all-zero detector + keyword gaps
built. Suite 2049/0, dry panel 4.9 unchanged. Remaining:
creator material, live panel (quota days), proofCard parser
minus/brackets, merge/capture, ML 68/90.

Batch 20 status (14 Dec 2026, local only): parser minus/
placeholder/scale/grouping discipline built (40k exact +
disclosed, 40.000 never binds, fitness loose-pair
corroboration); run-record buyerDetail + shot-list leak fix;
proof/hook overlap sequencing + transient caption clip;
Files-API quota sub-ledger; dry panel proxy v3 reads
B14-B19 machinery, honest avg 4.9 -> 4.8. Suite 2107/0.
Remaining: creator material, live panel, fixture sampling,
grammar mis-selection, merge/capture, ML 68/90.

Batch 21 status (14 Dec 2026, local only): competitor modes
first pieces built dry — Billu reference reverse-engineer +
Premiere XML/AE JSON export + content-copy audit; CapCut
templates + beat-sync planner; Descript clip finder +
semantic stock floor/ladder + hook A/B/cover/posting package.
Suite 2167/0, panel 4.8 unchanged. Remaining: wiring into
generation/UI, human Premiere/AE import check, URL intake,
creator material, live panel, merge/capture, ML 68/90.

## Batch 13 live re-proof status note (15 Dec 2026)
- Live 6.0 vs 6.2 (hook 3, voice 6, originality 3, sound 7,
  sound-off 8, night 9; n=1, test detail). Sound fix proven
  (licensed BGM reuse), stance allocation proven (5/5 extended),
  stake hook eligible + triple-stake pass; hook/originality
  ceiling = creator/premise material (premise search failed,
  stock 0/5, text cards 4/5). Live-fix batch: placeholder-over-
  labels sequencing + caption list-index provenance. Detail:
  IMPLEMENTATION_RAPID_LIST.md "Batch 13 live re-proof".

## Sweep 2026-12-15 (Instagram finance/education, YouTube sound/rhythm/B-roll, readings typography/caption science/ideation)
Integration deferred at sweep time (tree mid-build); integrated later 15 Dec 2026 in the approved integration cycle — high-priority entries marked built below, remainder status new. n=1 unless noted. YouTube entries are title/description/chapter level (Gemini helper has no video fileData flag), content not watched.

### Milestone-interval timeline with inflation-adjusted twin number
- Category: finance
- Source: @kirtanshahcfp, Instagram, https://www.instagram.com/reel/DMXdUMhNx5U/, found 2026-12-15; 1,182 likes, 61 comments (instagram-cli), n=1
- What it does: Equal money milestones take progressively less time, then headline corpus is undercut by inflation-adjusted value and behavioural failure conditions.
- ProofCut application: milestoneTimeline scene for compounding claims; gate requires return/inflation assumptions, real-terms twin, failure beat — no naked corpus claims.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Budget-tier allocation ledger card
- Category: finance
- Source: @eduhometax, Instagram, https://www.instagram.com/reel/DHIWcobT-1D/, found 2026-12-15; 1,273 likes, 28 comments, n=1
- What it does: One sheet holds category/risk hierarchy plus allocation rows for seven monthly budget levels, disclaimer printed on sheet.
- ProofCut application: tierLedger card, viewer finds their row (save trigger); arithmetic gate rows sum to tier; disclaimer footer in template.
- Effort: S · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Viewer-comment bubble age-segment cold open
- Category: finance
- Source: @_soniashenoy, Instagram, https://www.instagram.com/reel/DKb8dJAsxAR/, found 2026-12-15; 7,731 likes, 183 comments, n=1
- What it does: Opens on viewer-comment bubble voicing late-starter anxiety, reassures segment, supports with flow data and inflation figure, starter action.
- ProofCut application: commentPersonaOpen shape; synthetic question labelled, never fabricated attribution; segment in first 3s, data beat, one action.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Same-input two-calculator comparison
- Category: finance
- Source: @pushkarrajthakur, Instagram, https://www.instagram.com/reel/DT0OIVeAZ-Y/, found 2026-12-15; 11,018 likes, 991 comments, n=1
- What it does: Identical monthly input/horizon run through both calculators; compares maturity, guarantee, lock-in, tax, risk; conditional verdict.
- ProofCut application: sameInputCompare scene pair, locked input banner, gate identical inputs + both rates shown + conditional verdict; rendered panels not screenshots.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Balance-scale threshold tipping
- Category: finance
- Source: @voxdotcom, Instagram, https://www.instagram.com/reel/DHJaugzthVC/, found 2026-12-15; 1,147 likes, 7 comments, n=1
- What it does: Two-pan scale tips as compared percentages cross a threshold; source inserts justify threshold.
- ProofCut application: thresholdScale animation (below/at/above), tipping number held; gate cited source + caveat beat.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Five-doors persona cascade for macro policy
- Category: storytelling
- Source: @finance_90seconds, Instagram, https://www.instagram.com/reel/DepeXLvggV5/, found 2026-12-15; 1,663 likes, 8 comments, n=1
- What it does: Abstract policy number traced through five everyday personas each with concrete delta, then intent, lag, trade-off.
- ProofCut application: personaCascade template 4-5 beats, gate each persona has quantified delta; close intent+lag+trade-off.
- Effort: S · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Sorted animated bar reveal with benchmark highlight
- Category: visual
- Source: @eu_eurostat, Instagram, https://www.instagram.com/reel/DOL4VfoDr64/, found 2026-12-15; 4,007 likes, 152 comments, n=1
- What it does: Empty labelled chart fills bar-by-bar ascending, benchmark bars highlighted, ranking read visually without narration.
- ProofCut application: sortedBarReveal renderer from buyer data table, benchmark highlight, legibility gate, source+date burned in.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Identical-input twins spend-vs-save divergence
- Category: finance
- Source: @zackdfilms, Instagram, https://www.instagram.com/reel/DZTB4MNjSkS/, found 2026-12-15; 817,954 likes, 3,488 comments, n=1
- What it does: Two characters get identical monthly amounts; saver balance earns visible per-period interest before long-horizon contrast.
- ProofCut application: twinDivergence format, identical-input lock on screen, interest-on-balance micro-beat, arithmetic reconciliation gate, no moralising.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Shrinking-ruler scale ladder
- Category: education
- Source: @zackdfilms, Instagram, https://www.instagram.com/reel/DN8sBD_gesM/, found 2026-12-15; 305,672 likes, 1,136 comments, n=1
- What it does: Same object re-measured with progressively smaller units, total grows each pass, proving measurement depends on resolution.
- ProofCut application: scaleLadder sequence 3-4 unit sizes, running total, monotonic-totals + unit-label gate; for resolution/sampling/fee-drag topics.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Analogue-first cutaway then real mechanism
- Category: education
- Source: @zackdfilms, Instagram, https://www.instagram.com/reel/DcHDs1ulluA/, found 2026-12-15; 742,723 likes, 1,183 comments, n=1
- What it does: Simplified physical analogue first, then real invisible mechanism mapped onto it, ending on practical consequence.
- ProofCut application: analogueThenReal two-act template; gate explicit mapping beat so metaphor does not stand alone.
- Effort: S · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Ring-out music ending (spliced final chord, not fade)
- Category: sound
- Source: Team 2 Films, YouTube, https://www.youtube.com/watch?v=6OQHNez-dIg, found 2026-12-15; 85,284 views, 3,489 likes, 11m29s, n=1, description/chapter level
- What it does: Shortened track finished by grafting its own final hit + reverb decay at a rhythmic boundary instead of fading mid-phrase.
- ProofCut application: BGM arranger ending ring_out|fade; detect final transient+tail, splice at last bar line; QA flags plain fade on non-loop formats.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### BGM selection scorecard (BPM, density, vocal)
- Category: sound
- Source: Abhay PS Rajawat, YouTube, https://www.youtube.com/watch?v=4fgJDNb2XdQ, found 2026-12-15; 237,177 views, 12,097 likes, 8m9s, n=1
- What it does: Music choice scored on tempo, instrumentation density, feel, vocal vs instrumental before mixing.
- ProofCut application: Reject vocal tracks under VO, density matched to script density, BPM band by format energy; scorecard shown in approval.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Deliberate music stop + muffled POV transition
- Category: sound
- Source: Abhay PS Rajawat, YouTube, https://www.youtube.com/watch?v=4fgJDNb2XdQ, found 2026-12-15; metrics as above, n=1
- What it does: Full music stop so a line lands bare; low-pass muffle as scene/POV state-shift device.
- ProofCut application: Rationed music_stop (max 1/reel, verdict line) and muffled_transition (flashback/phone/dream/state change); gate counts + state tag.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Voice cleanup chain + music submix cohesion
- Category: sound
- Source: Gavin Herman, YouTube, https://www.youtube.com/watch?v=9jBic4IDfxA, found 2026-12-15; 137,233 views, 6,038 likes, 14m58s, n=1
- What it does: Clean voice first (denoise, corrective/shaping EQ, compression, de-ess, limiter), then SFX, then music via shared submix for cohesion.
- ProofCut application: Fixed voice-chain preset before ducking; single music submix bus so spliced BGM keeps character; QA voice-chain/sibilance/peak flags.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Pacing rollercoaster tempo curve
- Category: editing
- Source: Inside The Edit, YouTube, https://www.youtube.com/watch?v=CdyTIng0M8Q, found 2026-12-15; 77,005 views, 3,051 likes, 13m5s, n=1
- What it does: Pace designed as whole-piece curve from emotional destination per section, not uniform cut rate.
- ProofCut application: Per-section pace map (hook tight, explain medium, payoff held); audit flags flat pacing even if average cadence passes.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### B-roll grid sequential vs illustrative, peak reservation
- Category: editing
- Source: Inside The Edit, YouTube, https://www.youtube.com/watch?v=jN3TIBIQlac, found 2026-12-15; 55,880 views, 2,479 likes, 11m15s, n=1
- What it does: Sequential B-roll progresses as micro-story; illustrative matches emotional meaning; strongest imagery reserved for peaks.
- ProofCut application: Tag sequential|illustrative, ordered process chains, best clip reserved for payoff line; gate generic stock on payoff.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Tell-then-show + primary/secondary connection, wallpaper ration
- Category: editing
- Source: Inside The Edit, YouTube, https://www.youtube.com/watch?v=9jRZIqPQHm8, found 2026-12-15; 46,997 views, 1,865 likes, 9m52s, n=1
- What it does: Claim first then visual proof; shots scored primary (direct) vs secondary (metaphor); wallpaper filler weakest, atmosphere only.
- ProofCut application: Connection scoring, claim-to-proof ordering (A/B vs within-1.5s keyword rule), wallpaper cap + justification tag.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### A-roll lock first, action in/out, slow-mo coverage stretch
- Category: editing
- Source: Katie Steckly, YouTube, https://www.youtube.com/watch?v=pW4WBaIGqqg, found 2026-12-15; 45,031 views, 2,061 likes, 21m19s, n=1
- What it does: Lock voice track first, trim B-roll to it on action points; slow motion stretches thin coverage instead of repeating clips.
- ProofCut application: VO timing locked before clip durations computed; action-boundary trims; fallback slow-mo, punch-in, caption emphasis before repeat; gate repeated clip IDs.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Nine-shot coverage diversity gate for sourced B-roll
- Category: editing
- Source: Jeven Dovey, YouTube, https://www.youtube.com/watch?v=2N4hEbcX2N8, found 2026-12-15; 493,279 views, 22,065 likes, 5m2s, n=1
- What it does: Fixed coverage formula across shot scales/angles so edit has wide, medium, close options.
- ProofCut application: Repeated subject (3+ scenes) sourcing must return scale-diverse set; planner sequences scale changes; QA same-scale sequences.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### CPS inverted-U familiarity-adjusted subtitle speed band
- Category: captions
- Source: Szarkowska & Gerber-Morón 2018 PLoS ONE https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0199331 and AUSIT/Macquarie summary https://ausit.org/blog/fast-subtitles-cause-superficial-reading-evidence-from-eye-movements/ , found 2026-12-15; eye-tracking n=74 and n=31, film/doc context
- What it does: Too-fast subtitles leave words unread; too-slow triggers re-reading/frustration; familiar soundtrack language raises tolerance, unknown language needs slower edited text (figures as reported by sources, hypotheses for reels).
- ProofCut application: CPS band gate both ends, ceiling lowered for education/finance/Hinglish, cps shown in approval preview.
- Effort: S · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### X-height-normalised sizing + critical-print-size floor
- Category: typography
- Source: Sawanya Design synthesis, https://www.sawanyadesign.com/read/what-reading-research-says-about-type , found 2026-12-15, n=1 synthesis of named reviews
- What it does: Legibility tracks x-height, open apertures, distinct glyphs (I/l/1), not nominal point size; speed falls sharply below critical print size.
- ProofCut application: Normalise fonts by rendered x-height px on 1080x1920, minimum floor (bump/shorten, never shrink below), font-admission check per preset.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Case-by-length rule caps labels, mixed-case captions
- Category: typography
- Source: Arditi & Cho 2007 Vision Research via PMC https://pmc.ncbi.nlm.nih.gov/articles/PMC2016788/ , found 2026-12-15; small-n lab study
- What it does: Continuous all-caps read slower/dispreferred, but caps more legible near acuity limits at small sizes; advantage vanishes larger.
- ProofCut application: Caps for 1-3 word labels/punch words, mixed case caption lines; QA flag caption line over 4 words all-caps; niche override.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### APCA polarity/weight-aware contrast second-opinion gate
- Category: visual
- Source: accessibility.build, https://accessibility.build/guides/apca-vs-wcag-contrast , found 2026-12-15, n=1; APCA not in W3C standard per guide
- What it does: WCAG ratio is polarity-blind, weight-blind; APCA signed Lc targets vary by size/weight and disagrees on dark/saturated pairs.
- ProofCut application: WCAG pass/fail floor plus APCA warning-only check vs sampled frame at actual weight/size; auto-fix lightness not hue; never claim conformance.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

### Colour-vision simulation + never-colour-alone rule
- Category: visual
- Source: Toolsana simulator (Vienot/Brettel/Mollon models), https://toolsana.com/tools/color-blindness-simulator/ , found 2026-12-15, n=1
- What it does: Pairs passing luminance can collapse for red-green deficient viewers; fix via lightness separation and shape/label pairing.
- ProofCut application: Simulate protan/deutan on palettes, highlight colour, ranking colours at preset/export QA; add non-colour differentiator; finance red/green priority.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Ambient-flare sunlight stress preview
- Category: visual
- Source: The Off-Key Bard, https://theoffkeybard.com/bards-desk/technology/why-are-some-phone-screens-easy-to-see-in-sunlight-while-others-become-mirrors , found 2026-12-15, n=1 illustrative arithmetic
- What it does: Reflected ambient light adds luminance floor, dark areas lift most, effective contrast collapses outdoors.
- ProofCut application: Sunlight preview toggle in approval (flare layer), re-run caption contrast under flare, escalate stroke/box if illegible.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### SCAMPER seven-lens transform of proven seed
- Category: ideation
- Source: Thinking Framework Skills, https://thinking-framework-skills.productonpurpose.com/frameworks/think-scamper/ , found 2026-12-15, n=1 practitioner-tier per source
- What it does: Substitute/Combine/Adapt/Modify/Put-to-other-use/Eliminate/Reverse applied to existing seed, 1-3 variants per lens, mandatory shortlist.
- ProofCut application: Variant sheet from winning reel components instead of near-clones, per-lens provenance, shortlist to human approval.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Morphological box with cross-consistency pruning
- Category: ideation
- Source: Creativity Drills, https://creativitydrills.com/blog/morphological-analysis , found 2026-12-15, n=1
- What it does: Format decomposed into dimensions/values, incompatible pairs pruned, unexplored combinations visible on grid.
- ProofCut application: Per-niche box (hook x proof x setting x narrator x payoff x caption), track used cells, generate from unexplored consistent cells.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Nominal/brainwriting generation for multi-LLM council
- Category: ideation
- Source: Mahmud Hasan summary, https://dev.to/mahmudhasan/how-to-run-a-brainstorming-session-that-actually-works-4o14 , found 2026-12-15, n=1 secondary summary of named literature
- What it does: Independent generation pooled afterwards beats interacting brainstorming (production blocking/anchoring); hybrid write-first then build performs better (magnitudes second-hand).
- ProofCut application: Council models generate hooks/angles independently blind, then brainwriting build round, then scoring; prevents first-model anchoring.
- Effort: M · Priority: high · Status: built (integration cycle 15 Dec 2026, techniqueIntegration20261215 + KB entries, n=1)

## Saved-Instagram mining 2026-12-15 (@__dead_deeds__ saved, 422 returned of 472 claimed)

### Desire hook: outcome + relatable character + timeframe, not info tease
- Category: hooks
- Source: @kallawaymarketing, Instagram, https://www.instagram.com/reel/Dfc59rPsETD/, found 2026-12-15; 15,639 likes, 6,372 comments, n=1
- What it does: Leads with the viewer's desired end state tied to a named relatable character and a timeframe, instead of teasing secret information; creator claims it attracts buyers over freebie-seekers (hypothesis).
- ProofCut application: Hook-family variant for business/coach niches; generator must fill outcome+character+timeframe from buyerDetail only, invented figures block; A/B vs info hook in panel.
- Effort: S · Priority: high · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Authority ladder in line two: demonstrated > owned > borrowed
- Category: script
- Source: @kallawaymarketing, Instagram, https://www.instagram.com/reel/DgQ64ofO--7/, found 2026-12-15; 816 likes, 261 comments, n=1
- What it does: Second line proves the hook with results for others, else own results, else cited third party; borrowed-only reads derivative.
- ProofCut application: Script audit tags proof type per reel; prompt prefers buyer-supplied demonstrated/owned proof, flags borrowed-only, never invents results.
- Effort: S · Priority: high · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Application content: demonstrate expertise inside a scenario
- Category: formats
- Source: @kallawaymarketing, Instagram, https://www.instagram.com/reel/DgFh7ies87v/, found 2026-12-15; 2,920 likes,  n=1
- What it does: Beyond entertainment/education/storytelling, the creator applies their method live to a concrete case so competence is shown, not claimed.
- ProofCut application: Format option for coach/consultant buyers: scenario setup, live application beats, result; auto-select when buyerDetail contains a client case.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Story Diamond four-transfer audit (value/emotion/curiosity/proof)
- Category: script
- Source: @kallawaymarketing, Instagram, https://www.instagram.com/reel/DgXd06jMSO0/, found 2026-12-15; 1,676 likes, n=1
- What it does: Conversion stories activate all four transfers; entertainment-only stories typically carry two (creator claim, hypothesis).
- ProofCut application: Script lint scores presence of each transfer with beat citations; missing proof/curiosity flagged before render for sales-goal reels.
- Effort: S · Priority: medium · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Three-move attention arc: start high, spike, stack
- Category: script
- Source: @nicscaleai, Instagram, https://www.instagram.com/reel/Dg6YaKoQf1p/, found 2026-12-15; 19 likes, n=1
- What it does: Rejects five-act build for short-form; opens near peak attention, spikes higher, then stacks smaller payoffs instead of one mid climax.
- ProofCut application: Pacing-curve preset alternative to rollercoaster; planner front-loads strongest beat, forbids slow ramp openings for sub-30s reels.
- Effort: S · Priority: medium · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Emotion-first shot selection: hold the feeling, natural sound over BGM
- Category: editing
- Source: @edits.by_arshad, Instagram, https://www.instagram.com/reel/Dg8OFQ4Cz11/, found 2026-12-15; 48 likes, n=1
- What it does: Ask scene emotion, character feeling, audience feeling before choosing wide vs close-up; hold emotional moments seconds longer, sometimes drop BGM for natural sound; same footage re-cut proves impact change.
- ProofCut application: Scene planner tags target emotion per beat; emotional beats get minimum hold + optional BGM duck-to-silence; same-input compare uses emotion variant.
- Effort: M · Priority: high · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### EDL-first batch editing: decisions as JSON/XML outside the NLE
- Category: workflow
- Source: @video_editing_coach, Instagram, https://www.instagram.com/reel/DeKK17BEZtb/, found 2026-12-15; 9,183 likes, 357 comments, n=1
- What it does: Editing reframed as a decision list generated from transcript+AI, written directly as timeline file, many videos processed in parallel, NLE opened only for final review.
- ProofCut application: Batch mode: generate N edit plans headless, queue renders, single review wall; export EDL/XML per reel for Premiere/AE handoff.
- Effort: L · Priority: high · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Own-winners pattern skill: distill top reels by views, not feelings
- Category: ideation
- Source: @aansh.ai, Instagram, https://www.instagram.com/p/DgmvSkbk6K8/, found 2026-12-15; 277 likes, 393 comments, n=1
- What it does: Sort own reels by views, feed top set to a model to extract hook/story/animation/pacing pattern, save as reusable skill applied to new topics with scored hooks and timed script.
- ProofCut application: Buyer profile learning: ingest buyer's top reels (their material, licence theirs), extract pattern card, bias generation; n labelled, no copying others.
- Effort: M · Priority: high · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Outlier-ratio mining: views vs account median, not raw views
- Category: ideation
- Source: @buildwithai.club, Instagram, https://www.instagram.com/reel/DfFMDYdqipD/, found 2026-12-15; 1,233 likes, 2,304 comments, n=1
- What it does: A modest-view reel can be a bigger outlier than a million-view one when compared to the account median; breakdown focuses hook/format/visual structure of ratio winners.
- ProofCut application: Trend/reference ranking by outlier ratio with median baseline disclosed; small-account winners surface for format remix.
- Effort: M · Priority: medium · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Word-trigger effect mapping: circle the trigger word, one word one effect
- Category: editing
- Source: @aansh.ai, Instagram, https://www.instagram.com/p/DgP0JTdE3KX/, found 2026-12-15; 103 likes, 92 comments, n=1
- What it does: Raw phone take, pauses cut, 2-3 word captions, hook in first 3s, and a visual effect/card fired on specific spoken trigger words.
- ProofCut application: Transcript word timestamps drive effect/card placement; buyer can mark trigger words in script; ration effects per reel.
- Effort: M · Priority: medium · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### PiP zoom photo-sequence recipe (0.1s trims, duplicate zoom-out, sharpen overlay)
- Category: formats
- Source: @celfstudies, Instagram, https://www.instagram.com/p/Dgupqf1kz4J/, found 2026-12-15; 49,041 likes, 307 comments, n=1
- What it does: Photo overlays nested picture-in-picture, each trimmed to a flash, duplicated into a zoom-out reveal, original sharp photo re-overlaid to fix blur.
- ProofCut application: Photo-mode template for travel/product buyers from their own photos; auto sharpen-overlay pass; flash-safety gate applies.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Diegetic wall-projection text (leave negative space at capture)
- Category: visual
- Source: @deyfilmit, Instagram, https://www.instagram.com/reel/DewnDxboesp/, found 2026-12-15; 18,712 likes, 76 comments, n=1
- What it does: Shoot leaving empty wall space, then align text to the surface with perspective/texture sliders so type looks projected in-scene.
- ProofCut application: Capture guidance + perspective-mapped title preset when frame has flat surface; fallback to safe-zone title.
- Effort: M · Priority: low · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Depth-map displacement transition
- Category: editing
- Source: @editbymmh, Instagram, https://www.instagram.com/reel/Dgz5-tyBbLy/, found 2026-12-15; 11,527 likes, 1,258 comments, n=1
- What it does: Depth estimation drives distortion/gradient wipe between shots so the cut travels through scene depth, finished with blur+scale polish.
- ProofCut application: Transition preset for cinematic niches using depth estimate; duration/strength bounded, flash-safe.
- Effort: L · Priority: low · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Manga-panel composite edit (beat-synced panels, stroke cutouts, radial blur)
- Category: formats
- Source: @vextutos, Instagram, https://www.instagram.com/reel/De9rQeqt-R9/, found 2026-12-15; 258,320 likes, 1,203 comments, n=1
- What it does: Live clips mixed with comic panels, background-removed characters with stroke outlines, glow/radial blur, flash-duration clips cut to beats.
- ProofCut application: Anime/comic niche template from buyer-owned art only; licence-unknown assets blocked in agency mode.
- Effort: L · Priority: low · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Tonal pads/drones in key: emotional foundation under licensed song
- Category: sound
- Source: @multiply.sound, Instagram, https://www.instagram.com/reel/DgsLr5Eo71L/, found 2026-12-15; 4,605 likes, 974 comments, n=1
- What it does: Sustained pads/drones matched to song key set emotion before the track enters; all SFX kept in key so layers blend; decisions emotional, not theory-first.
- ProofCut application: BGM scorecard adds key detection; pad/riser SFX selected in-key; intro pad under hook then song entry on beat.
- Effort: M · Priority: high · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Quote-search clip sourcing (dialogue text to exact scene)
- Category: sourcing
- Source: @rishabh.bangwal, Instagram, https://www.instagram.com/reel/DfWt_wpPQzN/, found 2026-12-15; 10,249 likes, n=1
- What it does: Search a remembered dialogue line to find the exact movie scene clip instead of scrubbing films; three quote/scene search sites demonstrated.
- ProofCut application: Premise-clip sourcing rung: script line to quote search, vision-verify match; licence unknown, human approval, agency restrictions unchanged.
- Effort: M · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Humanizer pass: flag AI-stock phrases before publish
- Category: script
- Source: @buildwithai.club, Instagram, https://www.instagram.com/reel/DfFMDYdqipD/, found 2026-12-15; 1,233 likes, n=1
- What it does: Dedicated pass flags generic AI phrasing in script/caption so output reads human before posting.
- ProofCut application: Lint list of stock phrases in voiceover/caption/posting package; rewrite suggestion, never auto-replace buyer words silently.
- Effort: S · Priority: medium · Status: built (integration cycle 2, 15 Dec 2026, savedInstagramIntegration20261215 + KB n=1, advisory)

### Phone cinematic capture preset (24fps, 180 shutter, locked WB/ISO)
- Category: capture
- Source: @jesserydr, Instagram, https://www.instagram.com/reel/DdiKs-QuVbs/, found 2026-12-15; 158,424 likes, n=1
- What it does: Manual camera app settings for filmic phone footage: 24fps, 180-degree shutter, auto WB then lock, low ISO.
- ProofCut application: Creator shot-list capture card with exact settings per phone; ingest check warns on variable fps/auto-exposure pumping.
- Effort: S · Priority: medium · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

### Frame-by-frame retention prediction lead (TRIBE v2 claim — verify)
- Category: research
- Source: @arashdeepgill.ig, Instagram, https://www.instagram.com/reel/DgFxBgPSniv/, found 2026-12-15; 2,181 likes, 4,535 comments, n=1
- What it does: Creator claims a Meta model trained on human neural data predicts attention/retention per frame from text+audio before publishing (unverified claim).
- ProofCut application: Research lead only: verify model availability/licence; if real, pre-publish retention curve vs judge; never present as fact.
- Effort: M · Priority: medium · Status: new (unverified lead only — deliberately not built cycle 3)

### Relight pass: named lighting styles on talking-head clip
- Category: visual
- Source: @corbinsylk, Instagram, https://www.instagram.com/reel/DfsfkA6Tzmy/, found 2026-12-15; 2,271 likes, 3,716 comments, n=1
- What it does: AI relighting applies golden-hour/Rembrandt/venetian-blind looks to an existing talking-head clip without reshoot.
- ProofCut application: Optional grade preset for creator material with disclosure; compare vs plain grade, human approval, no identity alteration.
- Effort: L · Priority: low · Status: built (integration cycle 3, 15 Dec 2026, deferredTechniques20261215 + KB n=1, advisory)

## Sweep 2026-12-16 (IG food/fitness/travel, YouTube retention, readings platform/psychology)

### Benefit-named taboo series + hands-and-pans personality gate
- Category: formats/series
- Source: @instagramforbusiness / @justaddhotsauce, Instagram, https://www.instagram.com/reel/DZftVtnFNZi/ , found 2026-12-16; 765,524 plays, 4,808 likes, 1,353 comments, n=1; follower-gain claim unverified
- What it does: Series named by a bodily benefit viewers hesitate to search, not dish type; anonymous hands-over-pans cooking no longer carries retention, face/personality must appear.
- ProofCut application: Benefit-named series generation for food/health; gate flags food scripts with no face/personality beat in first third.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Viral-claim test with silent taste verdict as payoff
- Category: formats
- Source: @dobrovolskyi_hchef, Instagram, https://www.instagram.com/reel/DZpkqWjMGpJ/ , found 2026-12-16; 994,116 plays, 14,332 likes, 81 comments, n=1
- What it does: Finished item labelled a viral-recipe test, near-textless steps, no speech; payoff is an exaggerated silent first-taste reaction; comments share variations.
- ProofCut application: Hack-test skeleton claim card to steps to verdict held 1.5s+; gate rejects ending on dish without verdict; end asks viewer variation.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Silent quantified step labels with sub-recipe checkpoints
- Category: captions
- Source: @sheetalkitchen, Instagram, https://www.instagram.com/reel/DNxSvvcVGq7/ , found 2026-12-16; 82,203 plays, 1,474 likes, 2 comments, n=1
- What it does: No speech; every action labelled amount+ingredient/heat/verb; named sub-recipes closed by ready checkpoints; bilingual title at assembly; dish shown first then rebuilt.
- ProofCut application: Silent recipe label schema quantity+unit+action gate, sub-recipe chapters with checkpoint cards, regional-language title alongside English.
- Effort: M · Priority: medium · Status: new

### Animated promise strip over live workout (claim-honesty gate)
- Category: formats
- Source: @nagendar_flipper, Instagram, https://www.instagram.com/reel/DOdINx6Eaud/ , found 2026-12-16; 2,234,233 plays, 35,168 likes, 139 comments, n=1
- What it does: Animated body morphing across day milestones above real movements, no narration; comments ask reps/frequency the reel leaves unanswered.
- ProofCut application: Two-layer day-count template; strip shows only documented milestones or labelled illustrative, never as real result; answer reps/frequency.
- Effort: M · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Fraction progress stamp + ritual opening + completion stamp
- Category: series
- Source: @indrajeetsinghofficialpage, Instagram, https://www.instagram.com/reel/DYACgLRxfVZ/ , found 2026-12-16; 104,572 plays, 2,039 likes, 203 comments, n=1
- What it does: Transformation diary opens with same ritual, fraction stamp (week 2/20) makes remaining journey visible, calm contrast segment, explicit completion stamp.
- ProofCut application: Series spine renders fraction not bare number; ritual opening + completion stamp required; fraction consistency gate across batch.
- Effort: S · Priority: medium · Status: new

### Route-ledger itinerary: origin to destination, per-leg costs, next-leg open loop
- Category: formats
- Source: @drtraveller_, Instagram, https://www.instagram.com/reel/DXZMO7bklZD/ , found 2026-12-16; 404,249 plays, 14,804 likes, 70 comments, n=1
- What it does: Origin, destination, total budget in frame 1; day chapters each stop with real cost and price variants; ends departing next leg; comments ask missing food costs.
- ProofCut application: Travel schema origin/destination/total first frame, ledger row per stop, food/stay categories required, close on next leg.
- Effort: M · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Day-allocation montage: place + days only, detail in caption
- Category: formats
- Source: @beautifuldestinations, Instagram, https://www.instagram.com/reel/DXCEnV_R-Qm/ , found 2026-12-16; 848,038 plays, 10,286 likes, 133 comments, n=1
- What it does: Short montage, on-screen only place+days, save CTA; practical detail and per-clip creator credits live in caption.
- ProofCut application: Two-layer output for 3+ stops; on-screen text capped at place+duration; caption carries detail + per-clip credits, licence recorded.
- Effort: M · Priority: medium · Status: new

### Budget-headline credibility gate (negative example)
- Category: gates
- Source: @wanderfullyflying, Instagram, https://www.instagram.com/reel/DPiedAGkjFp/ , found 2026-12-16; 1,439,572 plays, 36,124 likes, 2,110 comments, n=1
- What it does: Headline trip total never reconciled on screen; comments dispute it itemising real costs, engagement becomes credibility fight.
- ProofCut application: Money headline must equal sum of itemised legs with scope on screen; mismatch blocks with discrepancy shown.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Deferred-label trail: question hook, one-by-one reveals, ground-truth shot rule
- Category: hooks/sourcing
- Source: @thrillophilia, Instagram, https://www.instagram.com/reel/DKHc5CYhHVs/ , found 2026-12-16; 1,078,969 plays, 39,656 likes, 108 comments, n=1
- What it does: Question plus wait-for-locations promise, labelled stops along a trail to a landmark; criticism that drone-only footage romanticises vs ground reality.
- ProofCut application: Place-list hook pattern; sourcing gate pairs every aerial stop with a ground-level shot; caption access/cost notes or flagged unknown.
- Effort: M · Priority: medium · Status: new

### Supporting hook + pre-payoff rehook slot
- Category: retention
- Source: Learn Content By TrackMedia (Daniel Bitton clip), YouTube, https://www.youtube.com/watch?v=U_vzZ5lVODY , found 2026-12-16; 60 views, 1 like, n=1, description-level
- What it does: Four slots hook, supporting hook, context, rehook immediately before payoff at the I-basically-get-it exit point.
- ProofCut application: Required script fields; supporting hook adds proof/stakes not paraphrase; gate warns no rehook within ~3s of payoff.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Chapter-boundary rehook (section change = exit point)
- Category: retention
- Source: Asendify, YouTube, https://www.youtube.com/watch?v=PbL_bpR2e0w , found 2026-12-16; 19 views, 1 like, 1 comment, n=1, description-level
- What it does: Every section transition is a continue-or-leave decision; rehook at boundaries rather than only on a time cadence.
- ProofCut application: Boundary audit beside cadence audit; transitions tagged rehook or seamless; flag 2+ consecutive bare transitions.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Pre-final-point CTA insertion
- Category: CTA
- Source: Cruz Creative, YouTube, https://www.youtube.com/watch?v=2WpMXbG-gkU , found 2026-12-16; 217 views, 2 likes, n=1, description-level
- What it does: CTA placed immediately before the final point while the last promised item is still open, riding the loop instead of the swipe-away moment.
- ProofCut application: Default placement for list/ranking; final point still delivered after ask; A/B vs end-CTA noted in publish pack.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Hook-Ask-Value front-loaded CTA (conversion variant)
- Category: CTA
- Source: Mariah Walton, YouTube, https://www.youtube.com/watch?v=ujGAaSFY-TM , found 2026-12-16; 101 views, 3 likes, n=1, description-level; scroll-away figure unverified hypothesis
- What it does: For lead content, ask right after hook while attention highest, then value as justification.
- ProofCut application: Auto-select only for lead/booking/DM goals; one short line naming viewer gain; ask+setup under ~20% runtime; strategy logged.
- Effort: S · Priority: medium · Status: built (16 Dec 2026, techniqueSweep20261216 CTA plan + KB n=1, advisory)

### Guess-before-reveal commitment pause
- Category: retention
- Source: Asendify, YouTube, https://www.youtube.com/watch?v=NS6Co3cuegE , found 2026-12-16; 123 views, 1 like, 1 comment, n=1, description-level
- What it does: Ask viewers to predict the winner, hold ~2s, then reveal; own guess creates personal stake.
- ProofCut application: Prediction-pause beat for comparison/ranking/quiz; two contestable options, 1.5-2.5s hold, cap ~2 per 30s, reveal answers exact guess.
- Effort: M · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Absolute-claim pick-a-side comment structure (truth gate)
- Category: comments
- Source: The Clipping Playbook, YouTube, https://www.youtube.com/watch?v=TRdonDu6kT4 , found 2026-12-16; 7 views, n=1, description-level, result claims unverified
- What it does: Concrete absolute instead of hedged statement prompts agree/disagree side-picking; specificity makes it arguable.
- ProofCut application: Optional transform only from buyer-supplied fact; hard gate on invented absolutes/rage-bait; approval flags confirm-true.
- Effort: S · Priority: medium · Status: new (truth gate required before prompt work)

### Abrupt mid-action replay cut (anti-seamless loop)
- Category: loops
- Source: TurboRank, YouTube, https://www.youtube.com/watch?v=t3WFEDCaexQ , found 2026-12-16; 161 views, 1 comment, n=1, description-level
- What it does: Ends mid-action with no outro; replay triggered by incompleteness rather than seamless sentence loop.
- ProofCut application: Abrupt-replay loop style for demo/trick/transformation; cut on motion, strip outro, payoff still lands before cut.
- Effort: M · Priority: medium · Status: new

### Show-programming model picker (daytime/prime-time/late-night/variety)
- Category: series
- Source: Daryn Strauss, YouTube, https://www.youtube.com/watch?v=jCmfm1XQgCc , found 2026-12-16; 9,046 views, 406 likes, 86 comments, n=1, description/chapter-level; platform feature claim unverified
- What it does: Series framed as a TV programme with a chosen model, recurring room/ritual and episode feel designed before episodes.
- ProofCut application: Show-model field setting length, ritual, host balance, part-2 tease style; season grid; never claim platform Shows support unverified.
- Effort: L · Priority: medium · Status: new

### Tension interrupt (stakes-raising, not visual-change)
- Category: pattern interrupts
- Source: Owen Video, YouTube, https://www.youtube.com/watch?v=pSHzpvWx__E , found 2026-12-16; 5,682 views, 158 likes, 11 comments, n=1, chapter-level only
- What it does: Interrupt that raises tension/stakes distinguished from visual change; beat after must pay or redirect the tension.
- ProofCut application: Interrupt typing visual/tension/question/proof; middle-third tension interrupt for story/explainer; resolution within ~10s.
- Effort: M · Priority: medium · Status: new (low-confidence source, audit vocabulary first)

### Connected vs unconnected dual-rate objective
- Category: platform
- Source: More.You synthesising reported Mosseri statements, https://more.you/blog/instagram-ranking-signals/ , found 2026-12-16, n=1 secondary synthesis, weights unpublished
- What it does: Watch time, likes, sends reported top signals; likes-per-reach slightly more for follower reach, sends-per-reach slightly more for non-follower reach.
- ProofCut application: Goal field grow-nonfollowers vs serve-followers re-weights gate; growth requires named forward-to recipient; import rates not raw totals.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Shorts three-stage gate: chose-to-view, stayed, satisfied
- Category: platform
- Source: GoViralDev synthesising YouTube statements, https://goviraldev.com/blog/youtube-shorts-recommendations-official , found 2026-12-16, n=1 secondary synthesis
- What it does: Staged ranking reading: choose vs swipe, average percentage viewed, enjoyment/satisfaction; over-promising wins stage one, loses satisfaction.
- ProofCut application: Three-stage audit promise clarity, percentage-viewed risk, promise-payoff honesty; opening promise literally paid off.
- Effort: M · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Peak-end remembering-clock audit
- Category: script psychology
- Source: Van Pelt Studio citing Kahneman et al. peak-end work, https://vanpelt.studio/storytelling-skill/ , found 2026-12-16, n=1 synthesis
- What it does: Retrospective judgement dominated by most intense and final moments, duration contributes little; steady reel with no peak and CTA tail is forgotten.
- ProofCut application: Tag one late peak beat and emotional final beat; flag flat beat sheets and CTA-boilerplate endings.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Information-gap calibration: give frame, withhold resolution
- Category: hooks psychology
- Source: Van Pelt Studio citing Loewenstein 1994, https://vanpelt.studio/storytelling-skill/ , found 2026-12-16, n=1 synthesis
- What it does: Curiosity inverted-U in prior knowledge; needs frame to perceive what is missing, collapses cryptic or spoiled.
- ProofCut application: Hook lint frame plus exactly one withheld resolution; flag pure tease and stated outcomes.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Vestibular motion budget: remove/replace/keep
- Category: accessibility
- Source: Lucky Graphics guide, https://lucky.graphics/learn/prefers-reduced-motion-remove-replace-keep-guide-2026/ , found 2026-12-16, n=1 synthesis; professional practice not conformance claim
- What it does: Large-area parallax/zoom/pan can trigger vestibular symptoms; remove decorative large motion, replace travel with fades, keep small informational motion.
- ProofCut application: Motion lint by area share and travel; substitute fade-at-final-position, override preserved; optional reduced-motion export.
- Effort: M · Priority: medium · Status: new

### Trending-audio fit-and-window gate
- Category: audio/platform
- Source: Aubrium https://aubrium.com/blog/trending-audio-myth and SlidyCreator https://slidycreator.com/blog/trending-audio-reels-reach/ , found 2026-12-16, n=1 each, effect size unpublished, practitioner claims hypotheses
- What it does: Trend popularity reportedly considered for new audiences; reuse/sound-on behaviour predicted; benefit hypothesised early and format-fitting, negative late.
- ProofCut application: Suggest trending sound only on format fit, early user-confirmed window, real sound-on value; else original audio; licence/muting risk flagged.
- Effort: S · Priority: high · Status: built (16 Dec 2026, techniqueSweep20261216 + KB n=1, advisory)

### Cover gaze-job split + shrink-legibility test
- Category: cover
- Source: Thumblore synthesis, https://www.thumblore.com/blogs/youtube-thumbnail-facial-expressions , found 2026-12-16, n=1 synthesis, observational associations not causal
- What it does: Direct gaze holds attention, averted gaze redirects to object, one frame cannot do both; coarse-shape expressions survive shrinking.
- ProofCut application: Pick gaze job first, coarse expressions only, shrink preview at tile width, flag face+text+object competing.
- Effort: M · Priority: medium · Status: new

### Von Restorff single-isolate rule for list/ranking reels
- Category: formats psychology
- Source: Psychology.com citing von Restorff/Hunt/Vitali, https://psychology.com/biases/von-restorff-effect , found 2026-12-16, n=1 synthesis
- What it does: Item differing from similar neighbours recalled better; highlighting many destroys the contrast advantage.
- ProofCut application: Exactly one isolate item (the one to remember), rest uniform; lint flags 2+ isolates or isolate on throwaway.
- Effort: S · Priority: medium · Status: new

### First-sound job map with muted equivalent
- Category: sound
- Source: Kabo guide, https://kabo.sh/guides/how-to-use-sound-as-a-video-hook , found 2026-12-16, n=1 editorial synthesis
- What it does: First audible event does one named job signal/proof/tension/rhythm, music chosen last; each opening beat mapped picture/sound/job/muted equivalent.
- ProofCut application: First-3s declares one sound job plus muted equivalent; flag impact+whoosh+music+voice pile-up, suggest subtraction.
- Effort: S · Priority: medium · Status: new

## Sweep 2026-12-17 (IG tech/beauty/local-business/meme, YouTube meme/color/rhythm/title, readings comment/remix/attention)

### Cursor-telemetry auto-zoom and scene splitting
- Category: tech demo
- Source: @ui.aida, Instagram, https://www.instagram.com/reel/DJtq523tHdM/ , found 2026-12-17; 201,185 plays, 4,684 likes, 82 comments, n=1
- What it does: Screen recording becomes a demo by treating cursor dwell/clicks as the edit decision list; zooms, cuts and transitions generate from interaction events, creator only nudges.
- ProofCut application: Derive zoom targets/cut points from cursor telemetry or click/keystroke detection; gate: every auto-zoom lands on an interaction event, never idle drift. Distinct from manual screen-demo focus stack.
- Effort: L · Priority: high · Status: new (large build, deferred)

### UI-card 3D popout extraction
- Category: tech demo
- Source: @techinsixty, Instagram, https://www.instagram.com/reel/DSP76IhEkby/ , found 2026-12-17; 31,099 plays, 845 likes, 1,127 comments, n=1
- What it does: One UI panel is lifted out as a floating 3D-tilted element over the darkened recording instead of zooming the whole screen.
- ProofCut application: Auto-select single feature card per scene, mask-lift with tilt/shadow over dimmed UI; gate one lifted card per scene, text legible at final size.
- Effort: M · Priority: medium-high · Status: new

### Mirrored day/night dual-variant split
- Category: beauty formats
- Source: @barrefaeli, Instagram, https://www.instagram.com/reel/DZ5fTv1ICRq/ , found 2026-12-17; 207,529 plays, 1,165 likes, 43 comments, n=1
- What it does: Same creator/room/motions in stacked night vs day panels; only products differ, comparison reads from swaps against identical movement.
- ProofCut application: Two-variant routines auto-select mirrored split; motion-alignment gate: paired actions start within a few frames.
- Effort: M · Priority: medium · Status: new

### State-dependent layering sequence tags
- Category: routines/tutorials
- Source: @knot_me_pretty, Instagram, https://www.instagram.com/reel/DSfDovDEVqq/ , found 2026-12-17; 224,630 plays, 1,078 likes, 82 comments, n=1
- What it does: Each routine step carries its application condition (on damp skin, while previous layer wet, seal last), not just its name; unsponsored disclosure before any product.
- ProofCut application: Every step carries a state/condition tag, ordered by dependency; flag condition contradicting previous end-state; disclosure before first product claim in review formats. Generalises to cooking/fitness.
- Effort: S · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Named repeat-application test protocol grid
- Category: product test
- Source: @lotus_herbals, Instagram, https://www.instagram.com/reel/DH2wGlzyP1q/ , found 2026-12-17; 3,244,174 plays, 104 likes, 10 comments (plays/likes anomalous, reach unverified/possibly promoted), n=1
- What it does: Named acronym test with fixed protocol (twice daily, two days), each day/application grid cell stamped on screen, same three criteria checked per cell before verdict.
- ProofCut application: Named protocol + visible stamp grid + fixed criteria per cell; gate: no verdict until every cell shown.
- Effort: S · Priority: medium-high · Status: new

### Hardest-case claim test casting
- Category: claim honesty
- Source: @monica.raviii, Instagram, https://www.instagram.com/reel/DXw68SKgswu/ , found 2026-12-17; 390,278 plays, 12,321 likes, 269 comments, n=1
- What it does: Invisibility-claim sunscreens tested on medium-dark skin, the case most likely to fail, prices shown; verdict follows visible evidence.
- ProofCut application: Universal/invisible claims must cast the hardest test case and show claim text before the test; flag easy-case-only scripts.
- Effort: S · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Listing spec-consistency + first-3-seconds completeness gate
- Category: local business/real estate
- Source: @kota.propertygyan, Instagram, https://www.instagram.com/reel/DNh0pNMP3tk/ , found 2026-12-17; 639,658 plays, 11,010 likes, 0 comments, n=1; spoken vs caption price disagree (tool-returned), no specs on screen
- What it does: Negative example: tour specs only in caption, numbers inconsistent across voice/caption, nothing screenshot-complete in frame.
- ProofCut application: Cross-check every number across voiceover/caption/on-screen; mismatch blocks; spec strip (price+locality+size) in first 3s.
- Effort: M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Withheld-price DM funnel (paired decision vs completeness)
- Category: local business/lead gen
- Source: @mh.34_property.deals, Instagram, https://www.instagram.com/reel/DXRkSIaiHJE/ , found 2026-12-17; 139,811 plays, 1,806 likes, 231 comments, n=1
- What it does: Music-only tour, city named, price/location withheld; comments dominated by price requests answered DM-for-details; omission is the lead mechanism.
- ProofCut application: Explicit goal choice completeness (default) vs withhold-for-leads; withholding requires pinned/DM reply template and trust-cost warning.
- Effort: S · Priority: medium · Status: built (17 Dec 2026, techniqueSweep20261217 listing plan + KB n=1, advisory)

### Landmark-anchored offer stack
- Category: local business
- Source: @ashruff.04, Instagram, https://www.instagram.com/reel/DWK1hDaS4lz/ , found 2026-12-17; 44,711 plays, 1,562 likes, 11 comments, n=1
- What it does: Café located by nearest landmark not street address; conditional offers stacked as overlays (universal discount, free item over bill threshold, birthday/pre-booking), each tied to condition and opening window.
- ProofCut application: Location as landmark+locality in first overlay; every offer carries condition on screen when mentioned; sequence universal to threshold to occasion.
- Effort: S · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Diegetic action-triggered text launch
- Category: meme grammar
- Source: @brock11johnson, Instagram, https://www.instagram.com/reel/DPgwfMtjji1/ , found 2026-12-17; 130,423 plays, 2,861 likes, 163 comments, n=1; trend-spread claim unverified
- What it does: Subject kicks at ground on beat drop; tiny text by feet scales to full size in ~2 frames as if launched by the kick; payload interchangeable.
- ProofCut application: Pair bodily action with text originating at action point, scaling on action frame beat-aligned; gate origin at action position, scale-up within ~3 frames.
- Effort: M · Priority: medium-high · Status: new

### Meme insert taxonomy: quick / DIY-labelled / flash
- Category: meme integration
- Source: finzar, YouTube, https://www.youtube.com/watch?v=Ormb3Z0QJVs , found 2026-12-17; 764,538 views, 37,716 likes, 825 comments, 11m28s, n=1, full (Gemini)
- What it does: Three insert types: brief reactive clip level-checked at a punchy moment; DIY meme with tracked role labels on a borrowed scene, dialogue stripped, scene SFX kept; flash meme (reaction + shake + white-flash matte, blurred background audio). Flash element conflicts with flash-safety gate.
- ProofCut application: Planner picks insert type by job (react/relabel/punctuate); DIY = tracked labels + dialogue-stripped audio spec; flash capped by existing safety gate, licence unknown recorded.
- Effort: M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory; flash rate capped)

### Audio-meme voice-processing palette
- Category: meme/sound
- Source: Jiggy, YouTube, https://www.youtube.com/watch?v=dCHo3eGw5DM , found 2026-12-17; 45,836 views, 2,341 likes, 71 comments, 2m19s, n=1, chapter-level
- What it does: Joke carried by processing existing voice (telephone EQ, echo, bass boost, reverb, pitch shift) on a single word/line as punchline marker.
- ProofCut application: One processing preset on tagged punchline line only, rationed; loudness/clipping gate after. Transforms A-roll, distinct from added SFX.
- Effort: S-M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Green-screen-any-clip meme asset factory
- Category: meme integration
- Source: Learn How To Edit Stuff, YouTube, https://www.youtube.com/watch?v=5AylJMUVeEs , found 2026-12-17; 345,153 views, 11,183 likes, 433 comments, 3m11s, n=1, description-level
- What it does: Arbitrary clip converted to chroma/matted asset so reaction subject composites over any background later.
- ProofCut application: Matte sourced reaction once, store reusable cutout with source/licence fields; matting never clears rights.
- Effort: M · Priority: medium · Status: new

### Reference-shot matching with scope tolerance
- Category: color
- Source: Waqas Qazi, YouTube, https://www.youtube.com/watch?v=fP2kn95pjQI , found 2026-12-17; 22,587 views, 707 likes, 25 comments, 17m14s, n=1, description-level; speed claim hypothesis
- What it does: Match every shot to one hero reference via scopes so exposure/colour converge measurably across mismatched sources.
- ProofCut application: Hero clip chosen, per-clip correction toward it, QA flags brightness/WB distance beyond tolerance; targets mixed stock/creator/YouTube sourcing.
- Effort: M-L · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 distance audit + KB n=1, advisory)

### HDR/HLG ingest tone-map gate
- Category: color/ingest
- Source: Editors Keys, YouTube, https://www.youtube.com/watch?v=6D4_meCMS1Q , found 2026-12-17; 234,587 views, 5,587 likes, 712 comments, 2m46s, n=1, chapter-level
- What it does: Phone HDR/HLG in SDR timeline renders blown/desaturated; fix is tone mapping on ingest, not grading over broken conversion.
- ProofCut application: Detect HDR/HLG uploads, tone-map before grade/LUT, luminance before/after check; capture guidance note.
- Effort: S-M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### 60-30-10 palette budget audit
- Category: color
- Source: CinemaHow, YouTube, https://www.youtube.com/watch?v=MNZ8KpZNZwE , found 2026-12-17; 7,959 views, 260 likes, 11 comments, 4m45s, n=1, description-level
- What it does: Balanced frames ~60% dominant, 30% secondary, 10% accent; small accent is where eye lands.
- ProofCut application: Cluster scene/cover colours; flag no dominant or accent far above ~10% competing with captions; reserve accent for subject/keyword.
- Effort: M · Priority: medium · Status: new

### Eye-trace continuity across cuts
- Category: editing rhythm
- Source: StudioBinder, YouTube, https://www.youtube.com/watch?v=xUK64UkTmW0 , found 2026-12-17; 129,253 views, 5,456 likes, 77 comments, 6m12s, n=1, description-level
- What it does: Murch eye-trace: motion/position/colour set where eye sits at cut; next shot places key element near that landing point so eye need not hunt.
- ProofCut application: Estimate focal point end of A / start of B, flag large jumps, prefer B-roll/crop minimising jump; caption placement avoids landing spot.
- Effort: M-L · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 focal-jump audit + KB n=1, advisory)

### Breathe-after-peak processing hold
- Category: editing rhythm
- Source: Film Editing Pro, YouTube, https://www.youtube.com/watch?v=4Y9gIc3DnA8 , found 2026-12-17; 58,846 views, 1,961 likes, 63 comments, 10m43s, n=1, full (Gemini)
- What it does: After dramatic/comedic/frenetic peak, insert reaction/ambient hold to process before new information; straight-to-dialogue makes audience miss it.
- ProofCut application: After tagged payoff/punchline/reveal, short hold with no new spoken info; gate flags payoff-to-new-info with no hold.
- Effort: S-M · Priority: medium-high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Platform title rules + 24-hour swap protocol
- Category: Shorts title
- Source: Aprilynne Alter, YouTube, https://www.youtube.com/watch?v=cF0wTWOQE1s , found 2026-12-17; 450,633 views, 20,068 likes, 1,188 comments, 7m45s, n=1, full (Gemini); numbers creator claims
- What it does: Title opens curiosity loop, models proven formats, stronger wording same meaning, under ~55 chars to avoid truncation (claim), swap after 24h if CTR/impressions below channel average (claim).
- ProofCut application: Platform title field (not on-screen): char budget + open-loop check + proven-format templates; export pack pre-written alternate + 24h swap reminder, human applies.
- Effort: S · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Three-variant title/thumbnail test pack (watch-time caveat)
- Category: Shorts title/cover
- Source: YouTube Creators, https://www.youtube.com/watch?v=jKRiib3Xzoo , found 2026-12-17; 213,762 views, 6,766 likes, 1,256 comments, 4m14s, n=1, chapter-level; caveat Kevin Chee https://www.youtube.com/watch?v=-NVy6AjhfoA , 6,738 views, description-level, creator claim
- What it does: Test & Compare up to 3 titles/thumbnails with real viewers; caveat claim it optimises watch duration not CTR, small channels read cautiously.
- ProofCut application: Export 3-variant pack differing in one variable (gaze/accent/curiosity) for Test & Compare; winner recorded as weak evidence.
- Effort: M · Priority: high · Status: new (export-pack build deferred; title audit built)

### Opening-ownership remix picker: duet / stitch / rebuild
- Category: remix/distribution
- Source: Blossom vendor library, https://blossai.com/blog/duet-stitch-or-inspiration , found 2026-12-17; attributed medians duets 4.20x account-usual (719 videos) vs stitch 2.42x (291), pulled 2026-11-13, correlational, n=1 source
- What it does: Routes differ in whose opening plays; stitch inherits claim cold, shorten borrowed clip ~2s with own text hook frame one; duet needs spectacle vs commentary split; rebuild keeps opening/pacing/category.
- ProofCut application: Auto-classify needs-original-throughout to duet, setup-only to stitch <=2s + own hook gate, else rebuild; judge remixes by follows/sends not raw views.
- Effort: M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Model-reply comment seeding
- Category: comment psychology
- Source: InfluencerDB https://influencerdb.net/social-media-marketing/social-media-engagement-psychology/ and Emerald abstract https://www.emerald.com/ajim/article-abstract/78/6/1779/1275502/Commenting-on-recommended-short-videos-the?redirectedFrom=fulltext , found 2026-12-17, n=1 each; +20% figure is a test target not a result
- What it does: Commenters copy visible pattern of earlier comments (herd/norm learning); pinned starter should model exact reply shape (A/B, fill-blank, rating+one change), not open question.
- ProofCut application: Export pack generated model_reply matched to on-screen prompt; gate flags open-ended/multiple competing CTAs.
- Effort: S · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Parasocial self-disclosure beat
- Category: parasocial
- Source: ScienceDirect abstract https://www.sciencedirect.com/science/article/abs/pii/S0747563222001522 , found 2026-12-17; two randomised experiments n=415/n=520, unfamiliar performer, prosocial message, lab video; transfer hypothesis
- What it does: Direct gaze/second-person plus intimate disclosure raised authenticity, liking, message acceptance (serial mediation, attributed).
- ProofCut application: One early true topic-relevant disclosure to lens before claim/CTA in talking-head; disclosure only from buyer facts, never generated biography; skip faceless/list.
- Effort: S · Priority: medium-high · Status: new (prompt rule deferred with capture guidance)

### Perceived eye-contact offset below lens
- Category: gaze/capture
- Source: Gao et al. Journal of Vision 2025, https://pmc.ncbi.nlm.nih.gov/articles/PMC12439499/ , found 2026-12-17; 17 raters, stills, desktop distance, peak ~1.76-2 degrees below lens; phone untested, n=1
- What it does: Looking exactly into lens reads slightly over viewer; fixation just below maximises perceived eye contact.
- ProofCut application: Teleprompter/fixation dot offset below front camera in capture guidance; label phone hypothesis, A/B it.
- Effort: S · Priority: medium · Status: new

### Transportation arc selection: end before lesson tag
- Category: storytelling
- Source: OwlClip synthesis of Green & Brock 2000, https://owlclip.app/blog/stories-beat-arguments-narrative-transportation , found 2026-12-17; four lab experiments written stories n=97-274, not 40s video, n=1 synthesis
- What it does: Absorption quiets counter-arguing; claim inside character-want-turn arc is witnessed, naked claim refereed; closing lesson line switches viewer back to referee.
- ProofCut application: Prefer arc over quotable claim for persuasion; open inside event, protect turn, end one beat after resolution, no lesson tag; warn claim-only persuasion scripts.
- Effort: M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### Realistic-AI label eligibility gate
- Category: platform compliance
- Source: Terrads summary of Meta pages https://terrads.com/blog/instagram-ai-label-recommendations (2 Dec 2026 change, secondary) and YouTube contrast https://whatblag.com/guides/youtube-ai-disclosure/ , found 2026-12-17, n=1 policy change, secondary summaries — verify vs Meta Transparency Center before relying
- What it does: Attributed: realistic AI image/video/audio unlabelled can lose recommendation eligibility on IG/FB, repeat misses affect profile, stylised/minor edits exempt, C2PA/IPTC read; YouTube disclosure for realistic AI per summary.
- ProofCut application: Provenance-driven ai_label_required per platform in publish pack with toggle instruction; preserve C2PA/IPTC on export; never advise evading detection.
- Effort: M · Priority: high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory; verify policy at publish)

### Dialogue-to-bed ratio and dynamic-range phone gate
- Category: audio intelligibility
- Source: Sukudo Studios https://www.sukudostudios.com/blog/micro-drama-sound-design-mixing-mastering , found 2026-12-17; vendor recommendations, no measurements, n=1: dialogue +6 to +10 dB over bed mobile, range ~12-15 dB
- What it does: Integrated loudness does not fix masking; phone/noise speech must sit measurably above bed, quiet lines not far below loud.
- ProofCut application: Compute dialogue-to-bed ratio + dialogue range; auto-duck/compress toward +6 dB min, <=15 dB range talking formats; numbers starting hypotheses.
- Effort: M · Priority: medium-high · Status: built (17 Dec 2026, techniqueSweep20261217 + KB n=1, advisory)

### First-150ms saliency budget per cut
- Category: visual attention
- Source: vGaze https://arxiv.org/pdf/2209.15196 , found 2026-12-17; gaze-calibration paper not editing outcomes, n=1, transfer hypothesis
- What it does: Attention bottom-up ~first 150ms after new frame, then semantic; competing salient regions split first fixation.
- ProofCut application: Per-cut saliency lint flagging 2+ competing regions in first ~5 frames; dim non-anchor or delay caption pop.
- Effort: L · Priority: medium · Status: new

### Positive-payoff under-explanation
- Category: uncertainty
- Source: Wilson et al. 2005 abstract https://www.researchgate.net/publication/8098585_The_Pleasures_of_Uncertainty_Prolonging_Positive_Moods_in_Ways_People_Do_Not_Anticipate , found 2026-12-17; lab mood study not video, n=1
- What it does: Positive mood lasted longer under uncertainty; fully explaining good outcome lets mind file it away.
- ProofCut application: Feel-good endings leave one benign detail open as comment/loop prompt while promised payoff still delivered.
- Effort: S · Priority: low-medium · Status: new

## Sweep 2026-12-18 (IG real-estate/music/language/sports, YouTube storytelling/ideation/ranking/niche, readings sound/meme/originality/AI-disclosure)
34 new entries (IG 12, YouTube 11, readings 11); backlog total 285. All n=1 unless noted; vendor/creator numbers are hypotheses. High-priority subset built advisory in techniqueSweep20261218 (local only, not pushed).

### Animated blueprint floorplan synced to room on screen
- Category: real-estate format
- Source: @malloystudio, Instagram, https://www.instagram.com/reel/Dcl0QSjpChm/ , found 2026-12-18; 830 plays, 5 likes, 0 comments, n=1 (low reach, technique value only)
- What it does: Blueprint-style floorplan graphic (unit label, area, bed/bath, level) animates as hero visual so spatial layout reads in seconds, which a walkthrough cannot show.
- ProofCut application: Listing niches auto-insert generated floorplan-style spec card timed to room narrated; specs from user/listing data only, never invented.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Identity-delay listing open
- Category: real-estate hook
- Source: @ericrainey_, Instagram, https://www.instagram.com/reel/DEnSaEBRv2q/ , found 2026-12-18; 67,192 plays, 2,056 likes, 171 comments, n=1
- What it does: Meme/feature open in front of house, then interior tour; self-introduction first wastes the scroll decision, property/value first, identity later.
- ProofCut application: Lint flagging first-line self-intro/business name for listing/local goals; auto-reorder feature/price/location first, identity to end card.
- Effort: S · Priority: medium · Status: new

### Three-panel stack result/technique/context
- Category: tutorial layout
- Source: @instagramforbusiness, Instagram, https://www.instagram.com/reel/Da5TWVNvi_s/ , found 2026-12-18; 1,459,402 plays, 8,865 likes, 971 comments, n=1
- What it does: Vertical triptych: finished footage, phone move/technique, context simultaneously instead of sequentially.
- ProofCut application: How-to auto-layout stacking result + action + label strip in one scene; distinct from single-inset PiP.
- Effort: M · Priority: medium · Status: new

### Audience-choice risk hook + visible layer build
- Category: music performance
- Source: @danielseavey, Instagram, https://www.instagram.com/reel/DYID9U8x-zz/ , found 2026-12-18; 5,274,892 plays, 430,775 likes, 2,474 comments, n=1
- What it does: Crowd requests via phones, performer covers unknown song by ear on looper, builds instrument by instrument; hook is genuine risk plus accumulating layers.
- ProofCut application: Audience-picks-input cold open, constraint/risk in line one, on-screen label chip per added layer (muted-readable), comment-sourcing loop for next episode.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Tool-in-frame proof shot, layers enter one at a time
- Category: music performance
- Source: @olifirpo, Instagram, https://www.instagram.com/reel/DW2cu9-DPZL/ , found 2026-12-18; 9,278,761 plays, 880,199 likes, 2,645 comments, n=1
- What it does: Loop station held toward camera while harmonies stack live; device in frame proves real-time, each entry a mini-payoff.
- ProofCut application: Prefer/keep tool-in-frame proof shot for performance/skill; flag invisible-process performance as looks-faked; caption chips per layer.
- Effort: S · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Identical-costume one-man-band grid
- Category: music layout
- Source: @damienrobitaille, Instagram, https://www.instagram.com/reel/DXw7hetSi6v/ , found 2026-12-18; 94,230 plays, 2,219 likes, 65 comments, n=1
- What it does: Four-panel grid, same performer identical costume, different instrument per quadrant; sameness makes multiplicity readable.
- ProofCut application: 2x2/3x2 grid renderer with sounding-panel highlight; capture checklist identical outfit/background across takes.
- Effort: M · Priority: medium · Status: new

### Handwritten sign hook prop, stranger reaction payoff
- Category: street performance
- Source: @laerzmusic, Instagram, https://www.instagram.com/reel/DTI_zrQEvft/ , found 2026-12-18; 228,645 plays, 8,118 likes, 113 comments, n=1
- What it does: Sidewalk sign invites passers-by to sit for headphone experience; payoff is strangers' reaction faces, not performance.
- ProofCut application: Prop-sign cold open readable muted in 1s, reaction held as payoff; consent/release check for identifiable strangers before approval.
- Effort: M · Priority: medium · Status: new

### Shadowing drill repeat gap
- Category: language learning
- Source: @englishwithlucy, Instagram, https://www.instagram.com/reel/DRCUDlhjeUL/ , found 2026-12-18; 76,140 plays, 2,451 likes, 890 comments, n=1
- What it does: Teacher models phrase, deliberate silent gap for viewer to repeat aloud, next chunk; reel is a performed drill.
- ProofCut application: Auto-insert repeat gaps sized to phrase, phrase held on screen with progress cue, chunk cap; no gap flagged passive.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### One word many variants relay + vote
- Category: language comparison
- Source: @chiaraking, Instagram, https://www.instagram.com/reel/DZhoSJ1IpvJ/ , found 2026-12-18; 4,266,308 plays, 89,521 likes, 778 comments, n=1
- What it does: Same word pronounced by rapid succession, each identified only by flag label; short total, implicit best-vote ending.
- ProofCut application: One fixed prompt, N variants each <=2s, single label chip, vote CTA from variant set; generalises to prices/regional variants.
- Effort: S · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Withheld-identity native-speech guess
- Category: language interview
- Source: @lingualizer, Instagram, https://www.instagram.com/reel/DFVxcNMiT1m/ , found 2026-12-18; 2,157,072 plays, 153,753 likes, 161 comments, n=1
- What it does: Passer-by speaks native language, origin withheld, viewer guesses, late reveal; identity metadata is the withheld payload.
- ProofCut application: Strip name/origin captions till final beat, plant 2-3 guessable clues, reveal + comment prompt at end.
- Effort: S · Priority: medium · Status: new

### Sports text-reversal to hero shot to identity-tag CTA
- Category: sports fan edit
- Source: @surojit2_2, Instagram, https://www.instagram.com/reel/DU7Ry31gXpG/ , found 2026-12-18; 358,992 plays, 25,607 likes, 65 comments, 468 followers at read, n=1
- What it does: Black ember text sets up then mocks opponent strength, team walk-away hero shot, mention-your-team caption; no match footage needed.
- ProofCut application: Text-card reversal cold open, single hero group shot, identity-tag CTA auto-generated; licence-safe by construction.
- Effort: S · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Fan-face split with live match-equation overlay
- Category: sports fan edit
- Source: @spsatyamsingh7090, Instagram, https://www.instagram.com/reel/DXgAbQ6kQco/ , found 2026-12-18; 181,200 plays, 25,288 likes, 51 comments, n=1
- What it does: Fan reaction over match with on-screen live equation (balls left, runs needed), highlight becomes tension countdown.
- ProofCut application: Persistent score-state tension strip updated per clip; reaction PiP larger since face carries emotion.
- Effort: M · Priority: medium · Status: new

### Dopamine Ladder six-level script audit
- Category: storytelling retention
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=jtmstMt4WLc , found 2026-12-18; 701,308 views, 31,218 likes, 696 comments, 22:26, n=1
- What it does: Visual stimulation, captivation, anticipation with deliberate misdirection head-fakes, validation, affection, revelation across videos.
- ProofCut application: Lint scoring each level, prompt rule one head-fake corrected at payoff; levels 5-6 feed series identity selection.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### LIFE wheel + Safe Real Raw 3 Whys
- Category: ideation storytelling
- Source: Jun Yuh, YouTube, https://www.youtube.com/watch?v=HCf4axAnyp4 , found 2026-12-18; 14,729 views, 708 likes, 28 comments, 1:46, n=1
- What it does: Topics in Love/Identity/Fitness/Earnings quadrants; depth Safe to Real to Raw via asking why it matters three times.
- ProofCut application: Ideation module generating quadrant variants + 3-Whys chain, Raw line as hook candidate for personal-brand niche.
- Effort: S · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Tension-ladder conflict stacking + muted anchor test
- Category: storytelling
- Source: Hritik Chawla, YouTube, https://www.youtube.com/watch?v=J1SdL0lUUgM , found 2026-12-18; 233 views, 16 likes, 7:58, chapters only, n=1 weak metrics
- What it does: Stack escalating conflicts, emotional anchor over logic, muted check that visual anchors carry meaning.
- ProofCut application: Gate counting distinct escalations, flag single flat tension; muted-anchor lint.
- Effort: S · Priority: medium · Status: new

### Visual-translator metaphor-first ideation
- Category: ideation editing
- Source: RikoV, YouTube, https://www.youtube.com/watch?v=BYOMJLah1H0 , found 2026-12-18; 15,574 views, 768 likes, 49 comments, 6:28, n=1
- What it does: Distill line to core message, express via non-obvious visual metaphor instead of literal illustration, feasibility-checked.
- ProofCut application: For abstract lines generate metaphor candidates ranked non-obvious vs literal; auto-select metaphor shot.
- Effort: M · Priority: medium-high · Status: new

### Ranking inauthentic-content differentiation checklist
- Category: ranking compliance
- Source: Renzel, YouTube, https://www.youtube.com/watch?v=34LYe3-gedM , found 2026-12-18; 246,737 views, 5,516 likes, 297 comments, 2:58, n=1
- What it does: Faceless ranking surviving repetitive flags: strongest clip first, per-clip VO/title/SFX/transitions, freeze pauses so VO clear.
- ProofCut application: Every ranked clip >=2 authored layers or flag inauthentic-risk; best-first vs countdown; clip licence recorded, unknown flagged.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Real-estate tour capture grammar
- Category: real-estate niche
- Source: Realtor Content Academy, YouTube, https://www.youtube.com/watch?v=r4EMPUguQWk , found 2026-12-18; 73,865 views, 2,940 likes, 100 comments, 16:28, n=1
- What it does: Feature/price hook, no intro, ultrawide, one continuous take per floor, highlights only, slow walk pauses, question outro.
- ProofCut application: Capture-guidance pack + edit template hook slot, continuous-flow detection, highlight trimming, question CTA.
- Effort: M · Priority: medium-high · Status: new

### Moving clean-plate teleport vanish
- Category: transition recipe
- Source: Bobby Coronado, YouTube, https://www.youtube.com/watch?v=xeIeLk-TFaM , found 2026-12-18; 267,538 views, 4,053 likes, 60 comments, 0:29, n=1
- What it does: Identical gimbal move with and without subject, empty plate masks subject out, seam hidden by glitch transition.
- ProofCut application: Guided two-take capture with ghost overlay path match for presenter/listing niches; distinct from static clean-plate.
- Effort: M · Priority: medium · Status: new

### Song-section variant testing + batch world-building
- Category: music ideation
- Source: One More Time ft Patrick Stafford, YouTube, https://www.youtube.com/watch?v=icV9rEWhEhY , found 2026-12-18; 77,130 views, 3,752 likes, 277 comments, chapters mined, n=1
- What it does: Build content world around song theme, batch shoot one setup, test every song section as separate clips, touch-count fatigue.
- ProofCut application: Auto-slice track into section variant renders with per-section tracking; theme brief as prompt context; fatigue warning.
- Effort: L · Priority: medium-high · Status: new (large build, deferred)

### Lyric timing lands before sung word
- Category: music editing
- Source: ORIGINS Artist Development, YouTube, https://www.youtube.com/watch?v=jUuRXc42O_M , found 2026-12-18; 54,462 views, 1,112 likes, 39 comments, 10:05, n=1
- What it does: Two-angle beat cuts, auto-lyrics simplest template, lyric onset nudged before vocal for read-sing along, effect minimalism.
- ProofCut application: Lyric lead-in offset hypothesis ~100-200ms A/B, beat-point angle switching, effect-rationing gate.
- Effort: S · Priority: medium · Status: new

### Vocabulary quiz card format
- Category: language niche
- Source: Reavron, YouTube, https://www.youtube.com/watch?v=nx835k8Xj5s , found 2026-12-18; 898 views, 30 likes, 2:08, n=1 weak metrics
- What it does: Fixed 10s card picture, what-is-this prompt, word + pronunciation + definition; batch non-overlapping word sets.
- ProofCut application: Quiz card renderer with guess pause, category word-bank dedup across episodes, pronunciation caption line.
- Effort: M · Priority: medium · Status: new

### Freeze-frame rotoscope frozen-in-time + grow
- Category: visual effect
- Source: Gaku Lange, YouTube, https://www.youtube.com/watch?v=SmsNAtaLR9I , found 2026-12-18; 523,544 views, 23,669 likes, 67 comments, 0:43, n=1
- What it does: Subject cut from frozen frame over identical-angle moving clip; grow variant scales object over clean plate.
- ProofCut application: Effect recipe KB with locked-angle/clean-plate capture guidance; auto-suggest when background motion strong.
- Effort: M · Priority: medium · Status: new

### Trending-audio lifecycle window + attach-in-app
- Category: sound trending
- Source: Henify vendor guide, https://henify.com/blog/trending-audio-short-videos , published 2026-12-13, found 2026-12-18; vendor hypotheses n=1: window ~7-14 days, saturated ~day 20, sweet spot 2,000-20,000 uses high saves-per-use, bed 15-30% under VO claimed to register
- What it does: Score sound by age/growth/saves-per-use; original VO plus low trending bed; skip sounds whose top posts are old.
- ProofCut application: Freshness gate warn >14d block-suggest >20d unless evergreen; trending bed as in-app attach instruction never baked into master.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Commercial-use audio rights gate
- Category: sound rights
- Source: MidGrow Studio https://www.midgrow.studio/blog/reel-production-at-scale-systems corroborated Mathrubhumi Bombay HC report https://english.mathrubhumi.com/amp/news/india/bombay-high-court-instagram-reels-music-copyright-ruling-2026-m3eiphi8 , found 2026-12-18; secondary + news, verify order before legal claims, n=1
- What it does: Clearance by promotional purpose not account type or picker availability; library does not entitle business use; licensed reels unboostable; libraries do not travel across platforms.
- ProofCut application: rights_scope + boostable tagging; commercial goal rejects personal/unknown tracks, warns unboostable/non-portable, per-surface audio variants.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### India ASCI three-bucket AI-ad gate
- Category: AI disclosure India
- Source: vexo.club https://vexo.club/blog/ai-generated-content-labelling-rules-india-brands quoting ASCI 29 Sep 2026 + IT Rules Feb 2026, found 2026-12-18; secondary n=1, effective date ambiguous 17 vs 29 Dec
- What it does: Prohibited-even-labelled (fabricated testimonial, unconsented likeness), label-required (virtual influencer, consented clone, unbuilt render), no-label (routine edit, captions); AI label beside paid label.
- ProofCut application: Per-asset bucket classifier, prohibited blocks fake testimonial/result prompts, publish pack separate AI + paid fields + declaration answer.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Provenance-survival watermark assumption
- Category: AI provenance
- Source: AILabelFix https://ailabelfix.com/tiktok-invisible-watermark-explained/ published 2026-12-10, found 2026-12-18; secondary n=1
- What it does: Invisible watermark + C2PA survive stripping/re-encode; public checker; checker negative does not prove human-made.
- ProofCut application: Never advise metadata stripping; provenance record per export; approval shows expected label per platform.
- Effort: S · Priority: medium-high · Status: new

### Never-empty disclosure field + Shorts overlay reserve
- Category: AI disclosure publish
- Source: Paper Eagle AI https://papereagleai.com/news/youtube-automatic-ai-labels-disclosure.html checked 2026-12-02, found 2026-12-18; secondary n=1
- What it does: Blank disclosure delegates to detector auto-label overlay on Shorts; containsSyntheticMedia API field exists.
- ProofCut application: Always explicit yes/no from human answer never empty; safe-zone reserves overlay area when label expected; post-publish audit checklist.
- Effort: S-M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Content Protection enrolment + transcript-match risk
- Category: originality defence
- Source: Mubert https://mubert.com/blog/instagram-content-protection-reposts-ai-copies Nov 2026 citing IG 17 Nov 2026, found 2026-12-18; secondary n=1
- What it does: Visual-match alerts with track/hide/credit/release, allow-list, transcript matching for AI copies in testing.
- ProofCut application: Enrolment/back-catalogue checklist; script-similarity check across catalogue/templates forcing storyline delta; keep raw evidence.
- Effort: M · Priority: medium-high · Status: new

### Account 30-day originality budget + variant delta
- Category: originality rules
- Source: Primores https://primores.org/wiki/marketing/platform-originality-and-multi-account-rules/ rechecked 2026-12-10, found 2026-12-18; secondary n=1, no published threshold
- What it does: Originality judged per account rolling 30 days; reused-without-new ineligible; subtitles/credit/border do not count, new VO/hook/scenes do.
- ProofCut application: Rolling account ledger warn on batch share; variant requires >=1 substantive delta recorded; threshold shown unknown.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Meme freshness + variation-distance gate
- Category: meme culture
- Source: theytookourjob https://theytookourjob.com/blog/why-memes-die-life-cycle/ published 2026-11-13 citing older studies, found 2026-12-18; synthesis n=1, transfer hypothesis
- What it does: Value decays with saturation/sameness; dying signals brand use, explainers, ironic-only, low variation.
- ProofCut application: Meme record first_seen/saturation/register; down-rank saturated for sincere brand use, require variation delta, expiry review. Licence unknown unchanged.
- Effort: M · Priority: medium-high · Status: new

### Narration-density cut rate + zero-black/no-silence QA
- Category: editing rhythm measured
- Source: ViewMade https://viewmade.com/blog/shorts-cut-rhythm-measured published 2026-08-10, found 2026-12-18; vendor n=10 documentaries
- What it does: Cut rate follows narration density not metronome; zero black frames, zero true silence in sample; pipeline failures are seam black dips/dead gaps.
- ProofCut application: QA lint black frames at seams, true-silence gaps fill room tone, cut-density vs narration mismatch; format-scoped bands.
- Effort: M · Priority: high · Status: built (18 Dec 2026, techniqueSweep20261218 + KB n=1, advisory)

### Loudness directionality quiet stays quiet
- Category: sound loudness
- Source: Valmera https://valmera.io/tools/audio-loudness-targets rechecked 2026-10-06, found 2026-12-18; vendor synthesis n=1
- What it does: No official TikTok/IG/YT loudness figure, ~-14 LUFS convention; loud turned down, quiet stays quiet; linear gain before limiter.
- ProofCut application: Below-target hard flag, above dynamics warning; linear-gain-first mastering; label -14 convention not spec.
- Effort: S-M · Priority: medium-high · Status: new

### Gap-type pause classifier
- Category: editing silence
- Source: Asendify https://www.asendify.co/blog/how-does-silence-removal-affect-viewer-retention/ published 2026-11-23, found 2026-12-18; vendor n=1 citing Guo 2014, Liu 2022 transfer hypothesis
- What it does: Trim by gap type: dead air/false starts out, breaths short, pre-punchline pauses kept/lengthened, room tone matched, padding prevents clipping.
- ProofCut application: Classify gaps dead_air/false_start/breath/emphasis/visual_carry, protect emphasis, flag breathless cuts.
- Effort: M · Priority: medium · Status: new

## Sweep 2026-12-19 (27 new; backlog 285 -> 312)
Rotation: comedy/sketch, finance on-screen visuals, tech/app demo (Instagram + YouTube); share/send psychology, localisation/dubbing, comment-to-content, comedy timing (readings). All n=1 unless noted; YouTube evidence title/description/chapters only, content not watched.

### First-appearance character ID card + costume-silhouette registry
- Category: comedy multi-character
- Source: @shaygabaud, Instagram, https://www.instagram.com/reel/Denj8ENxQhp/ , found 2026-12-19; 83,193 likes, 350 comments, 482,769 plays, 87.0s, n=1
- What it does: One actor plays several named archetypes; each introduced once with name+archetype label and unmistakable costume, then silhouette alone carries identity through fast cuts; running gag escalates.
- ProofCut application: Character registry name+archetype+signature silhouette/prop, ID card first appearance only then suppressed; muted test characters distinguishable by silhouette, flag shared palette/prop. Auto-select >=3 characters one actor/avatar.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Foreground-straight / background-disaster depth gag
- Category: comedy POV vignettes
- Source: @ailaughatmyownjokes, Instagram, https://www.instagram.com/reel/DMnmz4dMh8p/ , found 2026-12-19; 85,027 likes, 213 comments, 968,940 plays, 80.3s, n=1
- What it does: Genre vignettes play straight foreground while same performer as background extra suffers escalating disaster same frame; leads oblivious, each disaster bigger.
- ProofCut application: depthGag grammar foreground-straight + background-disaster per vignette, intensity strictly increasing, >=3 vignettes, muted-readable, two-layer composite.
- Effort: L · Priority: medium · Status: new

### Same-face-every-job recognition triplet
- Category: comedy callback-by-recognition
- Source: @kosmos_nz, Instagram, https://www.instagram.com/reel/DZ9b1t2xule/ , found 2026-12-19; 4,111 likes, 17 comments, 334,177 plays, 21.0s, n=1
- What it does: Identical Q-A-reveal x3, different specialist named, reveal always same man/outfit, only location/prop/sign changes, names pun on job.
- ProofCut application: sameFaceTriplet template fixed framing, one recurring face, prop+location+pun label change, exactly 3 rounds, third reveal shortest.
- Effort: S · Priority: medium · Status: new

### Inverted-condition contrast halves + implied offscreen threat
- Category: comedy structure
- Source: @iabhishekrawat, Instagram, https://www.instagram.com/reel/DXmHNxggbZm/ , found 2026-12-19; 756,182 likes, 1,376 comments, 12,637,375 plays, n=1
- What it does: Two labelled halves invert expected condition: mistake rewarded, no mistake terrified; second half faster/visual, threat implied never shown.
- ProofCut application: invertedContrast two condition labels, outcomes opposite severity, half B <=60% half A, climax implied offscreen; labels muted-readable, real inversion gate.
- Effort: S · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Soft-flex dialogue + silent reactor punchline meter
- Category: comedy Indian family sketch
- Source: @hindustani_chhoraaa, Instagram, https://www.instagram.com/reel/DfAULswtNNR/ , found 2026-12-19; 83,707 likes, 113 comments, 2,209,106 plays, 51.4s, n=1
- What it does: Parents modest-brag downplay-then-upgrade with comparison child; son same actor mostly silent embarrassed reactions are laugh beats, fixed positions per role.
- ProofCut application: softFlex brag syntax downplay->upgrade, named comparison, silent reactor reaction after every brag, reactor <=1 line; also testimonial/social-proof scripts.
- Effort: S · Priority: medium · Status: new

### Printed-table highlighter pointer synced to narration rows
- Category: finance explainer visuals
- Source: @sivamarella_, Instagram, https://www.instagram.com/reel/DFm7OcUSWFN/ , found 2026-12-19; 86,892 likes, 1,049 comments, 4,959,625 plays, 67.1s, n=1 (comments caught rows summing 105% — arithmetic gate would block; pointer mechanic is new)
- What it does: Top-down printed allocation table, hand highlighter marks each row as narration reaches it, checkmark on priority row.
- ProofCut application: pointerTable animated highlighter sweep locked to narration timestamps, priority-row checkmark; pointer row == spoken row gate, table passes sum arithmetic gate first.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Paired per-100 in/out normalisation
- Category: finance data visual
- Source: @5paisa, Instagram, https://www.instagram.com/reel/DUPnU9gjvoX/ , found 2026-12-19; 39 likes, 0 comments, 251,501 plays, 13.9s, n=1
- What it does: Two pies identical unit where every 100 comes from / goes, slices labelled in currency, shared denominator makes sides comparable without percentages.
- ProofCut application: pairedHundred scene two-sided flows normalised per-100, currency labels, both sum 100, source+date on screen; pair with narration/pointer not silent format.
- Effort: S · Priority: medium · Status: new

### Face-screen-face sandwich + self stress-test proof
- Category: tech/app demo
- Source: @authenticallycaitlin, Instagram, https://www.instagram.com/reel/DZ5TSFxABe5/ , found 2026-12-19; 163,409 likes, 404 comments, 2,263,182 plays, 61.0s, n=1
- What it does: Face intro question+stakes, full-screen app steps, face outro verdict; demos feature on own moving face proving under motion, shows export/upsell honestly.
- ProofCut application: Demo rule face intro <=15% -> screen steps -> face outro; stress/proof moment required not happy path only; paywall steps shown not hidden.
- Effort: S · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Cause-effect same-frame split + settings breadcrumb chain
- Category: tech/app demo
- Source: @romina, Instagram, https://www.instagram.com/reel/DNBOY_KsrH9/ , found 2026-12-19; 1,268 likes, 14 comments, 65,833 plays, 36.5s, n=1
- What it does: Exact menu breadcrumb chain each node shown; split frame input movement one half, screen reaction other half simultaneous; mappings stated before demo.
- ProofCut application: Breadcrumb chain exact menu names shown, input->output same-frame synchronised split proof, mappings listed first; flag cutaway between action and result.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Hidden-setting demo scope gate (device/OS honesty)
- Category: tech demo claim gate
- Source: @tacnicalgayanyadav, Instagram, https://www.instagram.com/reel/DNE13yUv8Z0/ , found 2026-12-19; 11,969 likes, 131 comments, 1,611,602 plays, n=1 (negative example: comments report toggle absent on their devices, capability disputed)
- What it does: Hindi settings tutorial never states device/OS scope; headline toggle missing for many viewers.
- ProofCut application: settingScopeAudit every settings claim carries device/OS/version scope, capability limited to actual toggle, OEM-dependent disclaimer; verify from buyer screen recording before scripting.
- Effort: S · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Game-of-the-scene unusual-variable heightening
- Category: comedy sketch writing
- Source: Comedy Data Science, YouTube, https://www.youtube.com/watch?v=IBkwdqFI6FM , found 2026-12-19; 54 views, 1 like, 0 comments, 0:40, n=1 low metrics, description-level
- What it does: One unusual element in normal scene explored systematically to logical extreme instead of adding premises; callbacks tie to it.
- ProofCut application: Comedy schema baseReality/unusualVariable/heightenBeats[3] raising cost/status/callback; gate rejects second unrelated premise, jokes must attach to variable.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Stay-ahead-of-audience + payoff positioning
- Category: comedy editing retention
- Source: Screenwriting Success, YouTube, https://www.youtube.com/watch?v=PDgHKzQ-xKg , found 2026-12-19; 38,095 views, 1,403 likes, 68 comments, 6:29, n=1 chapter-level
- What it does: Punchline lands just before audience completes prediction; strongest payoff at end of beat, no explanation after it.
- ProofCut application: Lint strongest payoff >=80% duration, flag explanatory line after final punchline, trim telegraphing setup; comedy + list/ranking.
- Effort: S · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Specificity gate for joke beats
- Category: comedy writing
- Source: Screenwriting Success, YouTube, https://www.youtube.com/watch?v=PDgHKzQ-xKg , found 2026-12-19; metrics as above, n=1 chapter-level
- What it does: Concrete named places/objects/numbers/habits replace generic setups; specificity makes absurdity readable.
- ProofCut application: Each comedy/talking beat >=1 concrete noun/number/proper detail; flag generic adjective-only lines; user override preserved.
- Effort: S · Priority: medium · Status: new

### Expectations-vs-actual gap chart
- Category: finance explainer visuals
- Source: tars AGENCY, YouTube, https://www.youtube.com/watch?v=YEAOv7KjUTo , found 2026-12-19; 358 views, 2 likes, 0 comments, 0:28, n=1 description-level
- What it does: Two animated series, gap between expected and actual is visual story not either line alone.
- ProofCut application: Finance chart expected line, hold, actual diverges, shade/annotate gap synced to spoken number; source/date/unit on screen, never invented series.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### On-screen research trail (evidence-in-frame)
- Category: finance documentary visuals
- Source: Matt Loui, YouTube, https://www.youtube.com/watch?v=fUkGGnsuDPQ , found 2026-12-19; 265,109 views, 8,520 likes, 196 comments, 26:09, n=1 chapter-level
- What it does: Actual source document/headline/data on screen, focus/highlight moves to exact narrated line; proof visible not asserted over B-roll.
- ProofCut application: Evidence shot per key claim highlight synced to figure, source+licence recorded; flag numeric claims no evidence/citation card.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Regulated-finance anchor + motion-graphics grammar
- Category: finance explainer Indian
- Source: Santanu Productions, YouTube, https://www.youtube.com/watch?v=XVz3EUvs9To , found 2026-12-19; 60 views, 1 like, 0 comments, 2:59, n=1 vendor description
- What it does: Anchor green-screen + brand motion graphics makes asset-allocation digestible, brand/regulatory consistency.
- ProofCut application: Anchor offset, animated allocation in reserved space, fixed disclaimer slot captions cannot cover; no return-promise language gate.
- Effort: M · Priority: medium · Status: new

### 3D-tilt hero open then flatten for instruction
- Category: tech tutorial retention
- Source: FocuSee, YouTube, https://www.youtube.com/watch?v=4hbwuha_xIE , found 2026-12-19; 598 views, 7 likes, 5 comments, 1:56, n=1 vendor, retention claim hypothesis
- What it does: Flat screen recording opens dimensional tilt hook, callouts/spotlights, auto-zoom follows clicks.
- ProofCut application: Tilt only first ~2s hero then flatten readable UI; no perspective during steps, spotlight on narrated metric. Distinct from cursor-telemetry zoom.
- Effort: M · Priority: medium · Status: new

### Repeated-question frequency mining to one reply video
- Category: comment-reply format
- Source: Mike Yanda, YouTube, https://www.youtube.com/watch?v=luTfTROc0oY , found 2026-12-19; 5,815 views, 254 likes, 167 comments, 24:38, n=1 description-level (source cites one question 46x/week — creator claim)
- What it does: Same questions recur in comments, one video answers clustered questions for everyone.
- ProofCut application: Comment clustering by intent+frequency, threshold auto-drafts reply script opening comment card, credit commenter, human approval. Integrated with comment-mining taxonomy audit.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 commentMiningAudit + KB n=1, advisory)

### Self + social relevance dual-frame share audit
- Category: share/send psychology
- Source: Cosme et al., J Exp Psychol Gen Jan 2023, https://pubmed.ncbi.nlm.nih.gov/35951378/ , found 2026-12-19; reported 6 US studies N=3,727, 362 messages; peer-reviewed, not short-form-specific, transfer n=1 hypothesis
- What it does: Sharing intention rises when message relevant both to sender and people they know; framing experiment causal, pathway differs broadcast vs narrowcast.
- ProofCut application: Share scripts fill why-this-is-me + who-specifically/why-them slots; DM goal weight social leg, repost weight self leg; lint one-leg scripts.
- Effort: S · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Named-recipient + accompanying-message test, sends-per-reach
- Category: DM-share triggers
- Source: Viral Patterns, https://viralpatterns.co/blog/design-for-the-send-shareable-content-formats , published 2026-10-27, found 2026-12-19; n=1 synthesis, Mosseri attribution unverified ranking weight
- What it does: Design backwards from one friend + message sender would type; hook names person type, payoff in-video not caption, context-free, sound-off text; measure sends/reach.
- ProofCut application: recipient_archetype + accompanying_message required pre-script; gate generic share CTA + caption-dependent payoff goal=send; shares normalised by reach vs own median.
- Effort: S · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Localisation router: burned-text density decides dub vs separate version
- Category: localisation dubbing
- Source: Aitvar, https://aitvar.app/guides/multilingual-shorts , Nov 2026 version, found 2026-12-19; n=1 guide, platform figure self-selected not forecast
- What it does: Dub track changes audio only, burned captions/labels stay source language contradicting dub; text-heavy needs separate version, low-text one upload multi-audio consolidates engagement.
- ProofCut application: Export router burned-text coverage threshold -> dub+translated pack same upload vs per-language re-laid render; block dub+burned source captions.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Meta AI Reel-translation eligibility preflight
- Category: localisation platform mechanics
- Source: SpreadKit, https://spreadkit.app/guides/translate-instagram-reel , Instagram Help read 2026-12-17 per guide, found 2026-12-19; n=1 secondary, verify Meta Help before claims
- What it does: Voice translation toggle before sharing, own single voice no music/other voices, face-forward clear speech uncovered mouth, up to 24h, wording uneditable, deleted translation cannot re-add (per guide).
- ProofCut application: Translation-eligible variant single voice stem music removed, face-forward, no mouth overlays + publish checklist toggle/preview, warn delete irreversibility. Indian-language buyers.
- Effort: M · Priority: high · Status: new (verify platform docs first)

### Per-language caption expansion + dub-duration fit gate
- Category: translated captions QA
- Source: Smartcat, https://help.smartcat.com/video-translation-and-multilingual-ai-dubbing/ , updated 2026-12-17, found 2026-12-19; n=1 vendor, expansion % hypothesis per pair
- What it does: Languages expand/contract vs English, source CPS does not transfer, cues split/merge, dub length differs cue; time-stretch bounded 0.7-1.2x vendor, block over-CPS resolve shortening text.
- ProofCut application: Re-segment per language, recalibrate CPS, predict dub duration/cue, speed fit conservative 0.85-1.15x default, gate overlap/over-CPS shorten-line fix; master text editable never burned.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Comment-mining taxonomy repetition threshold Q/OBJ/P2/STEAL
- Category: comment-to-content ideation
- Source: CaptionGrab, https://captiongrab.com/guides/tiktok-content-ideas-from-comments/ , updated 2026-09-15, found 2026-12-19; n=1 guide thresholds heuristics
- What it does: Sort by likes, classify repeated question/objection/part2/clarification/edge/correction/story/gear/beginner/comparison; tag >=3 different people jumps queue; mine competitors gaps.
- ProofCut application: Comment classifier tagged briefs like-weight+repetition, >=3/high-like auto-promote next batch pre-mapped format; competitor mode gap-finding answer own way not copying.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

### Reply-video anatomy headline answer by second 3
- Category: comment-to-content format
- Source: Henify, https://henify.com/blog/tiktok-replies-on-video , published 2026-12-19 per metadata, found 2026-12-19; n=1 vendor
- What it does: Comment bubble built-in hook; 0-1s point/start, 1-3s headline answer, 3-20s proof, last 3-5s twist/question; never read comment verbatim; only when ~20 others would nod; pin reply.
- ProofCut application: Comment-reply template bubble-safe layout, forbid verbatim read, headline <=3s + proof + loop CTA, pin text pack. Distinct model-reply seeding.
- Effort: S-M · Priority: medium-high · Status: new

### Pre-punchline pause production-perception mismatch counter-gate
- Category: comedy timing
- Source: Zhong & Wu, Speech Prosody 2026, https://www.isca-archive.org/speechprosody_2026/zhong26_speechprosody.pdf , found 2026-12-19; Mandarin stand-up ~80min 8 comedians 64 jokes, perception 50 listeners; transfer n=1
- What it does: Performers pause ~157ms longer pre-punchline vs baseline, but manipulated pause 200-1800ms no significant funniness difference content preserved.
- ProofCut application: Comedy mode must not auto-lengthen pre-punchline silence as fix; audit incongruity/setup first, cap added pause, A/B variants. Complements gap-type classifier.
- Effort: S · Priority: medium · Status: new

### Translation fact-sheet lock + manual-publish auto-dub gate
- Category: localisation QA trust
- Source: Aitvar, https://aitvar.app/guides/multilingual-shorts , found 2026-12-19; n=1 guide
- What it does: Lock numbers/names/units fact sheet pre-script, plain source, fluent check; auto-dub manual-publish preview transcripts publish passing only; caution verb flips instruction finance/medical/legal.
- ProofCut application: Fact-sheet emitted script stage, translation QA diff blocks mismatch, high-risk niches human fluent check flag; auto-publish OFF.
- Effort: M · Priority: high · Status: built (19 Dec 2026, techniqueSweep20261219 + KB n=1, advisory)

## Sweep 2026-12-20 (30 new; backlog 312 -> 342)
Rotation: fitness/food/education (Instagram + YouTube); cover-first-frame, series/cliffhanger, caption accessibility, colour/skin-tone (readings). All n=1 unless noted (cliffhanger and caption-accessibility readings are peer-reviewed via secondary summaries; transfer to short-form is a hypothesis). Metrics tool-returned only; vendor/creator numbers are hypotheses, never facts.

### Shape-name body geometry + contact-point dot map
- Category: fitness form-check visual cueing
- Source: @megsquats, Instagram, https://www.instagram.com/reel/DgqJy_XhiV7/ , found 2026-12-20; 5,394 likes, 72 comments, 519,677 plays, 74s, n=1
- What it does: Correct body shape gets a name (arrow vs T); overhead view makes the shape visible, coloured palm dots mark pressure points, narrow-to-wide progression.
- ProofCut application: Form correction carries shape/letter name + contact-point cue; gate flags verbal-only form script; auto-prefer overhead clip when cue is a shape.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Prior-poll inset verdict reel (vote first, adjudicate next)
- Category: fitness series/comment
- Source: @jenthompson132, Instagram, https://www.instagram.com/reel/DZPpgEWRNGp/ , found 2026-12-20; 1,483 likes, 44 comments, 39,443 plays, 66s, n=1
- What it does: Prior post showed 4 bench variants and viewers voted; this reel replays a numbered inset, reports the near-tie, critiques each, names a winner. The audience vote is the open loop.
- ProofCut application: Two-reel template: A variants+vote, B inset replay+vote result+per-variant verdict+winner; gate B cannot render before vote/labels supplied.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### 3D avatar form demonstration
- Category: fitness synthetic demo
- Source: @skeletmotion, Instagram, https://www.instagram.com/reel/DfsWBx_vnQA/ , found 2026-12-20; ~26,000 likes, 54 comments (search-returned; post lookup provider_error, no plays), n=1
- What it does: A 3D avatar performs the exercise, wrong vs correct on a synthetic body with controllable angle and muscle visibility.
- ProofCut application: Fallback lane when no usable form footage, honesty label synthetic, licence/provenance required.
- Effort: L · Priority: medium · Status: new

### Wrong-pattern naming hook + ordered setup checklist, single take
- Category: fitness coaching script
- Source: @thescottishstrengthcoach, Instagram, https://www.instagram.com/reel/DVMGQwliC9q/ , found 2026-12-20; 20,441 likes, 1,722 comments, 1,019,394 plays, n=1
- What it does: Hook names the error as a different exercise, shows faulty posture and its cost, then an ordered setup sequence in one take, each cue on-screen as performed.
- ProofCut application: form_fix template: name wrong pattern > show > cost > numbered performable steps each with on-screen cue > full correct rep; gate sequence integrity.
- Effort: S · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Diegetic ASMR sound as narration, finished-rewind-finished
- Category: food sound
- Source: @brothersasmrworld, Instagram, https://www.instagram.com/reel/DYW51Ayt5pd/ , found 2026-12-20; 10,500 likes, 6 comments, 379,362 plays, 13s, n=1
- What it does: No speech or music; amplified cutting/mixing/sizzling carries it; finished dish, rewind to raw, rebuild, plated result loops.
- ProofCut application: diegetic_only auto-mode for food: mute BGM/voice, foreground process sounds, cut on sound events; gate >=3 distinct process sounds + finished frame both ends.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Full bilingual recipe in caption, silent visual
- Category: food localisation
- Source: @losdenam, Instagram, https://www.instagram.com/reel/DMk8xDfopLx/ , found 2026-12-20; 63,758 likes, 274 comments, 1,820,585 plays, 31s, n=1
- What it does: Wordless reverse build; complete recipe quantities + numbered method twice in caption, Spanish then English.
- ProofCut application: Silent recipe emits complete structured caption in two audience languages; gate caption contains every quantity, teaser caption flagged unsaveable.
- Effort: S · Priority: medium · Status: new

### Quadrant fill: one base, four fillings, one fold
- Category: food format
- Source: @therutujaskitchen, Instagram, https://www.instagram.com/reel/DLhdV2Byj1T/ , found 2026-12-20; 1,057 likes, 22 comments, 91,377 plays, ~26s, n=1
- What it does: Dough disc in 4 sections with different fillings, folded/cooked as one item; 4-in-1 hook, each quadrant a mini-reveal.
- ProofCut application: n_in_one template: labelled zones, variant per zone, assembly payoff; gate zone labels as filled + final cross-section hero.
- Effort: M · Priority: medium · Status: new

### Missing-equipment constraint hook, single time stamp
- Category: food hook/honesty
- Source: @akash_cookiess, Instagram, https://www.instagram.com/reel/DUpTbJRjEoT/ , found 2026-12-20; 79,657 likes, 37 comments, 1,936,729 plays, 28s, n=1
- What it does: Cake without an oven, steamed in a covered pot; hands-only ASMR, one time stamp, spoon-cut reveal.
- ProofCut application: without_X hooks only when method genuinely removes it; require visible substitute + time/temp stamp; gate claim without substitute fails.
- Effort: S · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Parallel A/B physical demo, then board derivation
- Category: education explainer
- Source: @rhettallain, Instagram, https://www.instagram.com/reel/DfkEZfGAw6q/ , found 2026-12-20; 5,445 likes, 84 comments, 130,220 plays, 107s, n=1
- What it does: Which-is-bigger question, both conditions side-by-side on air tracks, answer seen, then chalkboard derivation with the same variables.
- ProofCut application: ab_demo_then_derive: question > simultaneous A/B > verdict > derivation reusing demo labels/values; gate new numbers in derivation flagged.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Tabletop analogue model, explanation in caption
- Category: education visual metaphor
- Source: @eto_frz, Instagram, https://www.instagram.com/reel/DNz-OLw0I0D/ , found 2026-12-20; ~82,000 likes, 42 comments (search-returned), 48s, plays unavailable, n=1
- What it does: Weight dents stretched fabric and balls curve around it modelling orbits; no speech, explanation in caption.
- ProofCut application: Abstract concept prefers hands-only physical analogue, precise claim in caption/end card; gate where-analogy-breaks line required.
- Effort: M · Priority: medium · Status: new

### Animated list with concrete interval numbers
- Category: education list
- Source: @zoltium, Instagram, https://www.instagram.com/reel/DTr-O1AEmQ9/ , found 2026-12-20; 44,039 likes, 241 comments, 719,204 plays, 54s, n=1
- What it does: Five memory techniques; memorable beats are specific numbers (revise at 1/3/7 days, explain to a 5-year-old), animated.
- ProofCut application: Every list item one concrete number/interval/named test executable today; pure-advice items rewritten/dropped; numeral visual paired.
- Effort: S · Priority: medium · Status: new

### Reel as trailer, caption as product
- Category: education save mechanics
- Source: @darkstudy28, Instagram, https://www.instagram.com/reel/DRzMS0ak8x9/ , found 2026-12-20; ~4,300 likes, 94 comments (search-returned), plays unavailable, n=1
- What it does: Mood trailer of jar/desk B-roll, audience qualifier, read-caption instruction; full hour-by-hour routine in caption.
- ProofCut application: caption_product: short reel + complete structured caption time blocks; gate self-contained caption, audience+contents stated early.
- Effort: S · Priority: medium · Status: new

### Anatomical tension-shift overlay
- Category: fitness form
- Source: Andrew Kwong (DeltaBolic), YouTube, https://www.youtube.com/watch?v=dybxZJaWxCY , found 2026-12-20; 7,207,894 views, 207,299 likes, 438 comments, 0:21, watched via Gemini, n=1
- What it does: Sequential mistake > fix; semi-transparent muscle overlay + posture guide lines show where tension moves, corrected target lit.
- ProofCut application: tensionFrom/tensionTo fields, overlay+guide auto-select; gate overlay muscle = named target, guide angle differs wrong/right.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Silent setup-phase micro-pairs
- Category: fitness format
- Source: Andrew Kwong, YouTube, https://www.youtube.com/watch?v=ToXQ2D3Ptq4 , found 2026-12-20; 7,758,031 views, 97,945 likes, 405 comments, 0:10, watched via Gemini, n=1
- What it does: Two wrong > right setup pairs in 10s pre-lift, no narration, red/green markers, glow on corrected contact point, static side camera.
- ProofCut application: Setup auto-format: pair clips <=5s/pair, glow contact point, text-only; gate voiceover-dependent setup + camera change between pair flagged.
- Effort: S-M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Joint-angle annotation grammar
- Category: fitness visuals
- Source: ArielYu_Fit, YouTube, https://www.youtube.com/watch?v=_i6qpcI1Nw4 , found 2026-12-20; 5,380,257 views, 94,909 likes, 192 comments, 0:20, watched via Gemini, n=1
- What it does: Dashed angle lines + numeric joint angle, muscle shading; side view for spine, top-down for foot width/knee tracking — angle assigned per variable.
- ProofCut application: Variable > required camera angle KB; gate numeric angle claim requires annotation line visual proof.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Follow-along interval engine: up-next PiP + countdown + beep
- Category: fitness utility
- Source: mobility by julia reppel, YouTube, https://www.youtube.com/watch?v=aRVFt79LqCM , found 2026-12-20; 2,369,560 views, 40,161 likes, 807 comments, 10:56, watched via Gemini, n=1
- What it does: Rest window PiP previews next movement, circular countdown, name label, boundary beep, no-repeat.
- ProofCut application: Interval renderer: up-next PiP from next clip, countdown ring, beep track; gate preview=next not current, beep every boundary, duplicate flagged if no-repeats claimed.
- Effort: M · Priority: medium-high · Status: new

### Tracked muscle-glow mask
- Category: fitness effect
- Source: Clue Mind, YouTube, https://www.youtube.com/watch?v=2F94IyyQWdA , found 2026-12-20; 66,360 views, 1,154 likes, 17 comments, 0:37, watched via Gemini, n=1
- What it does: Colour layer circle mask, overlay blend, keyframed following the muscle; opens on the finished effect.
- ProofCut application: Render recipe mask/blend/feather/pose tracking; gate glow stays on named muscle, fallback label-only on drift.
- Effort: M · Priority: medium · Status: new

### Recipe compression decision: quick-cut vs speed-up per step
- Category: food editing
- Source: Philip Lemoine, YouTube, https://www.youtube.com/watch?v=9L7gMpWvIEk , found 2026-12-20; 131,971 views, 4,585 likes, 167 comments, 9:55, watched + chapters, n=1
- What it does: Jump cuts skip dead prep, speed-up only where transformation is the point, one clip per narration sentence, mid re-engagement, payoff at end.
- ProofCut application: Step classifier skip/speedup/real-time; gate sped-up dead prep + real-time waiting flagged; mid re-engagement slot >30s.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### ASMR cooking sound gate: mic proximity
- Category: food sound
- Source: Philip Lemoine, YouTube, https://www.youtube.com/watch?v=BZNAFZcMErM , found 2026-12-20; 1,512,269 views, 25,514 likes, 427 comments, 10:06, description/chapters only, n=1
- What it does: Mic positioning is a named step, test audio before cooking, auto levels pump/flatten sizzle, closer shots let action sounds dominate.
- ProofCut application: Capture guidance + QA: close-shot coverage, flag auto-level pumping + music masking; ASMR is a capture property.
- Effort: S-M · Priority: medium · Status: new

### Self-dialogue Q&A to saveable mnemonic end-chart
- Category: education Indian exam
- Source: Ekku ka UPSC, YouTube, https://www.youtube.com/watch?v=BgSnmEEI7OM , found 2026-12-20; 3,405,662 views, 102,118 likes, 543 comments, 1:25, watched via Gemini, n=1
- What it does: Creator plays student+teacher in alternating cuts distinguished by costume colour, rapid Q&A, ends on a full-screen mnemonic chart held saveable with explained voiceover.
- ProofCut application: Role-tagged dialogue, mandatory end-chart from taught list with hold scaled by rows, save prompt; gate chart exactly matches taught items/order.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Measured-variable weigh-in before myth demo + music-cut reveal
- Category: education science
- Source: Physics Unlocked by Sanjana, YouTube, https://www.youtube.com/watch?v=XRuGkUznZ5I , found 2026-12-20; 484 views, 30 likes, 6 comments, 1:28, watched via Gemini, weak metrics format only, n=1
- What it does: Both objects weighed split-screen before the experiment, top-down demo, close payoff, explanation last, music drops at reveal.
- ProofCut application: claim > measured setup > demo > reveal music cut > explanation; gate asserted-not-measured + explanation-before-demo flagged.
- Effort: S · Priority: medium · Status: new

### Cover-first-frame promise pair + CTR x intro-retention diagnostic
- Category: cover/first frame
- Source: Asendify (Manthan Bhendkar), published 26 Nov 2026, updated 3 Dec 2026, vendor synthesising YouTube Help, https://www.asendify.co/blog/how-do-i-design-a-thumbnail-and-first-frame-pair-so-click-and-retention-match/ , found 2026-12-20; n=1
- What it does: Cover + opening are one promise: same subject/state/claim/emotion/palette, cover words spoken/shown immediately; CTR x early-retention 2x2 diagnosis; change one half per test.
- ProofCut application: promise_line at script stage derives cover+first scene; gate cover subject/claim tokens in first scene visual+text; analytics 2x2 KB hypothesis, never auto-rewrite.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Competitor-grid insertion test + surface-weight cover routing
- Category: cover surface
- Source: Versely Studio, 2026-08-09, vendor, CTR anecdote unverified, https://www.versely.studio/blog/brand-video-thumbnails-and-covers , found 2026-12-20; n=1
- What it does: Browse/search covers earn clicks, feed autoplay first frame does the job; drop cover into competitor grid, change colour/composition if it blends; cover text complements title, not duplicates.
- ProofCut application: Route by goal/platform: search-led cover vs feed-led first-frame; gate title-cover token overlap; grid mock distinctiveness score.
- Effort: M · Priority: medium · Status: new

### Cliffhanger desire != enjoyment + false-cliffhanger payoff audit
- Category: series retention
- Source: TayfReel summarising Schibler & Green, Media Psychology 2023 (N=202,273 text) + Wirz et al 2022 (N=133 lab), https://blog.tayfreel.com/en/why-short-drama-cliffhangers-work , found 2026-12-20; peer-reviewed via secondary summary, transfer to short-form is a hypothesis
- What it does: Cliffhangers raised desire/arousal, not enjoyment/intention; false cliffhanger dissolved in next part's opening; same-device fatigue.
- ProofCut application: Separate next_part_pull vs this_part_payoff scores, no ship on pull alone; cross-episode open question advanced not reset; ending-device repetition flagged. Transfer hypothesis.
- Effort: S · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Shorts related-video retro-link chain + playlist-order irreversibility
- Category: series platform
- Source: FacelessVideoCreator, updated 1 Dec 2026, summarising YouTube Help read Oct 2026 — re-verify platform docs before relying, https://facelessvideocreator.ai/learn/how-to-make-a-youtube-shorts-series , found 2026-12-20; n=1 secondary
- What it does: Related-video link Part1 > Part2 needs advanced access + an existing target, so links are added backwards; Shorts-only playlists cannot reorder, add in watch order; part number at end of title signals more exists.
- ProofCut application: Series export publish checklist dependency order: post N+1 > retro-link N > playlist sequence; preflight access, warn fallback playlist+pinned; title part number after hook. Checklist only, no auto-post.
- Effort: S · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Speaker-ID method switches by speaker count
- Category: caption accessibility
- Source: Al Amin et al, W4A'23, peer-reviewed, 17 Deaf/HoH participants, via a11ybob summary, https://a11ybob.com/writing/reviews/69b0902ed94767e5c42533bc , found 2026-12-20; peer-reviewed via secondary summary, transfer hypothesis
- What it does: 2 speakers: narration labels best; colour viable to ~4 with CVD concerns; chevron+name rises to 6; emoji poor, misread as emotion.
- ProofCut application: Auto-select ID by diarised count: 2 label / 3-4 name with colour redundant only / 5+ chevron+name; emoji banned gate.
- Effort: M · Priority: medium-high · Status: new

### Temporal caption-occlusion priority: faces always, static text early
- Category: caption placement
- Source: Al Amin et al, W4A'23, eye-tracking, 19 DHH participants, 28 news clips, via a11ybob summary, https://a11ybob.com/writing/reviews/69b08c64debc2c69dba908d0 , found 2026-12-20; peer-reviewed via secondary summary, transfer hypothesis
- What it does: Face holds highest sustained gaze; static headline gaze peaks at segment start then decays; logos low. Never occlude faces, avoid headline in first seconds.
- ProofCut application: Placement solver time-weighted penalties: face/mouth hard-excluded always, title/hook hard first ~3s soft after, logo cheapest; QA occlusion seconds by region.
- Effort: M · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Accessible sidecar caption track: verbatim, grammar-aware breaks
- Category: caption accessibility
- Source: University of Utah GLOSS institutional guide, undated, https://gloss.utah.edu/training/video-accessibility , found 2026-12-20; n=1
- What it does: Closed captions verbatim, synced, speaker IDs, non-speech cues; breaks at grammar points, no split names/titles or modifier-noun; no naming before introduction.
- ProofCut application: Auto-emit SRT/WebVTT verbatim sidecar separate from burned track; line-break lint max 2 lines; gate missing sidecar when accessibility pack on.
- Effort: M · Priority: medium-high · Status: new

### Darkest-face shadow check + per-face range grading, hue before saturation
- Category: colour skin-tone
- Source: Infinite Creation, updated 2026-10-06, guide + synthetic FFmpeg test 2026-09-28, https://infinitecreation.io/tutorial-color-skin-tones , found 2026-12-20; n=1, synthetic figures illustrative
- What it does: White balance before skin; hue rotation not desaturation; grade the range of faces — lightest-optimised leaves darker skin muddy, curves crush darker shadow first.
- ProofCut application: Sample every face: per-face hue deviation range not mean; shadow-crush check on darkest face; order WB > hue > saturation; flag, never silently lighten/darken skin.
- Effort: M-L · Priority: high · Status: built (20 Dec 2026, techniqueSweep20261220 + KB n=1, advisory)

### Phone AWB/AE drift: group by lighting setup, match hero, then shared look
- Category: colour phone
- Source: yieveberlins, 4 Apr 2025, vendor, https://www.yieveberlins.com/blogs/fixing-color-phone-footage-ai/ , found 2026-12-20; n=1
- What it does: Phone AE/AWB/local tone per shot gives different white points in the same room; bin by lighting setup, match hero clip, local mixed-light fix, then shared look; lock AE/AF/WB, neutral reference capture.
- ProofCut application: Ingest bin illuminant/exposure clusters, flag adjacent-cut drift; per-bin correction before look gate; capture checklist.
- Effort: L/S · Priority: medium-high · Status: new

## Sweep 2026-12-21 (37 new; backlog 342 -> 379; IG hooks/sound/CTA/comedy/tech, YouTube sound/finance/tech, readings psychology/sound)

### Labelled hook-demo catalogue: perform the hook while naming it
- Category: hooks
- Source: @ritika.santani, Instagram, https://www.instagram.com/reel/DHdmC-sy4uv/ , found 2026-12-21; 77,621 plays, 1,255 likes, 60 comments, n=1
- What it does: Five visual-hook types each demonstrated in a short clip carrying an identical label announcing it is a visual hook; caption mirrors the same list/order, turning tutorial into saveable catalogue.
- ProofCut application: Education/UGC show-then-name scene pairs, caption mirrors on-screen order; gate label matches technique actually shown.
- Effort: S · Priority: medium · Status: new

### SFX breakdown as stacked timeline tracks
- Category: sound design
- Source: @alvinjjuan, Instagram, https://www.instagram.com/reel/DexogMttXIu/ , found 2026-12-21; 87,402 plays, 2,636 likes, 1,496 comments, n=1
- What it does: Edit replayed with sound layers as stacked tracks on a grid beside clips, showing when each layer enters relative to cuts; drives comment-keyword CTA.
- ProofCut application: Approval QA per-scene track strip (ambience/foley/hits/music); gate scene >2s with no sound layer flagged; optional breakdown export.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Incentive-named CTA + automated comment-reply loop
- Category: CTA
- Source: @itsmodernmillie, Instagram, https://www.instagram.com/reel/DRKZnH_EbPY/ , found 2026-12-21; 67,830 plays, 2,006 likes, 573 comments; creator performance claim unverified/sponsored, n=1
- What it does: Keyword tied to a named concrete freebie, automation DMs asset and auto-replies to the comment, keeping thread visibly active; specificity is the mechanism.
- ProofCut application: CTA lint rejects vague CTAs for lead/comment goals; prompt names exact asset; export pack pairs comment-reply + DM text.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Self-hosted keyword-DM funnel with tracked link
- Category: CTA tooling
- Source: @heystevetan, Instagram, https://www.instagram.com/reel/DbVq4mwz38L/ , found 2026-12-21; 507,952 plays, 15,522 likes, 13,310 comments; tool claims unverified, n=1
- What it does: Open-source self-hosted comment-to-DM automation, keyword fires DM with tracked link, no per-contact caps; reel uses the funnel it describes.
- ProofCut application: Publish checklist completeness: keyword, tracked link, DM copy, automation route + ToS caution; flag keyword collisions across batch.
- Effort: S · Priority: medium · Status: new

### BGM intent-by-format router
- Category: sound BGM
- Source: @kienobifilms, Instagram, https://www.instagram.com/reel/DdWpOmvhQp2/ , found 2026-12-21; 12,902,099 plays, 179,585 likes, 456 comments, n=1
- What it does: Routes background audio by narrative intent + duration first: story slow piano, funny quirky woodwinds, ~6s text reels fast beats; mood set before words read.
- ProofCut application: Planner tags intent+duration, picker filters instrumentation family before BPM; gate intent/instrumentation mismatch.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Motivated-sound-per-cut lint
- Category: sound gate
- Source: @mikerusselll, Instagram, https://www.instagram.com/reel/DT0gwmHAKm3/ , found 2026-12-21; 26,788 plays, 1,235 likes, 548 comments, n=1
- What it does: Ambience bed first, then a sound per clip, each motivated by something visible; movement gets weight, nothing random.
- ProofCut application: Every SFX carries motivated_by tag referencing on-screen action; untagged/generic whoosh on static scene fails QA; ambience placed first.
- Effort: S · Priority: medium · Status: new

### Gossip-relay analogy stacking
- Category: comedy structure
- Source: @aiyyoshraddha, Instagram, https://www.instagram.com/reel/DZ4_lY5BjIU/ , found 2026-12-21; 2,597,776 plays, 65,654 likes, 662 comments, n=1
- What it does: One actor narrator+parents retells workplace dilemma at home; each character adds a homely analogy reframing it; cynical verdict + direct audience question.
- ProofCut application: Comedy template incident > retelling > analogy per character > verdict > audience question; analogies from domestic world, escalate, final question one-comment answerable.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Archetype x genre-edition mashup + tag-a-friend CTA
- Category: comedy meme
- Source: @dannyypandit, Instagram, https://www.instagram.com/reel/DgO7elqN8Nt/ , found 2026-12-21; 10,712,262 plays, 692,598 likes, 30,808 comments, n=1
- What it does: Familiar archetype set remixed through genre lens, rapid costume swaps, caption CTA tags friends matching each archetype; low-budget look is the aesthetic.
- ProofCut application: Ideation recombination archetype set x edition, character registry reused; archetype reels default tag-who CTA; gate archetypes distinguishable muted.
- Effort: M · Priority: medium · Status: new

### Outsider-in-local-workplace episodic two-hander
- Category: comedy structure
- Source: @danishsait, Instagram, https://www.instagram.com/reel/De_ctDmz4XA/ , found 2026-12-21; 137 comments, ~10,000 likes per search, plays not returned, n=1
- What it does: Foreign manager visits Indian tech office ep.1; naive questions force insider to explain unspoken norms aloud — exposition as punchline; costume swap separates roles.
- ProofCut application: Outsider asks > insider explains norm > outsider misapplies; one norm per episode; also finance/policy explainers.
- Effort: M · Priority: medium · Status: new

### Calendar-enumeration meme audio as escalation scaffold
- Category: meme
- Source: @m9teen, Instagram, https://www.instagram.com/reel/DKE_c8VJcV9/ , found 2026-12-21; 538,494 plays, 2,208 likes, 6 comments; meme audio licence unknown, n=1
- What it does: Trending audio enumerates weekdays with reaction beats; one cut per day, intensity rising to Friday; audio supplies structure/timing.
- ProofCut application: Enumeration-audio registry with slot count/beat timestamps/escalation; gate script items = audio slots or reject template.
- Effort: M · Priority: medium · Status: new

### Incumbent-tool replacement split-screen
- Category: tech demo
- Source: @realmeindia, Instagram, https://www.instagram.com/reel/DJ1VsWoNGaC/ , found 2026-12-21; 17,449,721 plays (brand ad, likely paid-inflated), 1,296 likes, n=1 format only
- What it does: Same subject split-screen bulky incumbent vs phone, arguing replacement by side-by-side outcome not spec list.
- ProofCut application: Incumbent vs challenger same subject/framing template; claim-honesty gate comparable scene/light, staged differences flagged.
- Effort: M · Priority: medium · Status: new

### Teardown/stress-prod durability hook
- Category: tech demo
- Source: @indian__tech__2.0, Instagram, https://www.instagram.com/reel/DVP3uquDp9j/ , found 2026-12-21; ~35,000 likes, 67 comments per search, plays not returned, n=1
- What it does: Opens extreme close-up of internal camera module prodded with tool, localising durability-test grammar; destructive/internal shot is frame 1, specs never lead.
- ProofCut application: Tech hook frame1 = most extreme physical-evidence clip; destructive tests need approval flag; claims match what shown.
- Effort: S · Priority: medium · Status: new

### Pre-event chaos checklist, sponsor as destination payoff
- Category: comedy brand
- Source: @rjkarishma, Instagram, https://www.instagram.com/reel/DL1ojFgTmUP/ , found 2026-12-21; 9,017,941 plays, 404,111 likes, 1,184 comments, marked ad, n=1
- What it does: Pre-flight packing chaos checklist escalates; sponsor integrated as reason/destination, ad payoff is story endpoint not interruption.
- ProofCut application: Sponsored structure chaos checklist > brand destination reveal final third; disclosure gate; brand mention before final third fails.
- Effort: M · Priority: low · Status: new

### Before-SFX > timeline > after-SFX replay sandwich
- Category: sound proof format
- Source: Gaku Lange, YouTube, https://www.youtube.com/watch?v=xbsiTQdep1g , found 2026-12-21; 146,392 views, 2,993 likes, 16 comments, 0:21, watched via Gemini, n=1
- What it does: Same shots three times: raw audio labelled, timeline showing layers, identical footage with layered SFX; A/B is content, no voiceover.
- ProofCut application: sfx_ab_sandwich template raw > timeline insert > enhanced, identical clip IDs/order gate; buyer QA preview of SFX engine.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Audio demo as chapter cut-trigger
- Category: sound pacing
- Source: Gaku Lange, YouTube, https://www.youtube.com/watch?v=wx2WmfRNEe4 , found 2026-12-21; 1,773,000 views, 50,131 likes, 175 comments, 0:21, watched via Gemini, n=1
- What it does: Five named SFX in ~2s chapters; each sound fires on hard cut to its waveform, demonstration is the pattern interrupt; split-waveform comparison ends.
- ProofCut application: List reels about sound: chapter boundary = audible demo, cut synced to transient; gate no chapter describes a sound never heard.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Application <-> timeline-proof alternation
- Category: tutorial retention
- Source: Gaku Lange, YouTube, https://www.youtube.com/watch?v=U7f6Ntoo27s , found 2026-12-21; 344,995 views, 11,249 likes, 51 comments, 0:28, watched via Gemini, n=1
- What it does: Each effect in real footage then timeline waveform proving placement, context flips every 2-3s, closing stacked with try-it CTA.
- ProofCut application: proof_cutaway beat alternating result and generated EDL/waveform graphic for how-to reels.
- Effort: M · Priority: medium · Status: new

### Multi-exemplar taxonomy montage in PiP
- Category: hooks format
- Source: the Creator Lane, YouTube, https://www.youtube.com/watch?v=IEgh29Sn-aA , found 2026-12-21; 55,950 views, 1,143 likes, 122 comments, 0:25, watched via Gemini, n=1
- What it does: Seven hook archetypes each 2-3s exemplar in top PiP with colour-coded banner, narrator below, subscribe CTA near end.
- ProofCut application: taxonomy_montage 5-7 labelled variants fixed PiP+banner <=3s each; gate every variant real exemplar not text card.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Dynamic elimination list with animated strikethrough
- Category: finance list
- Source: Finance With Sharan, YouTube, https://www.youtube.com/watch?v=u-CMWCkCtws , found 2026-12-21; 2,991,486 views, 108,109 likes, 250 comments, 0:57, watched via Gemini, figures creator claims, opening film clip licence unknown, n=1
- What it does: Overwhelm number then filtering visualised; list failures crossed out one by one red strikethrough + scratch SFX, repeated second sector, drives to long video.
- ProofCut application: elimination_list renderer, reason tag per strike, survivors highlight; gate criterion per elimination, no invented tickers/numbers.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Progressive milestone table build
- Category: finance comparison
- Source: warikoo, YouTube, https://www.youtube.com/watch?v=RPyjLNIolRU , found 2026-12-21; 3,662,948 views, 139,316 likes, 605 comments, 0:37, watched via Gemini, figures creator claims, n=1
- What it does: Talking head top, two-option table bottom; rows populate only as narration reaches milestones with pop SFX; abrupt end on final row is comment prompt.
- ProofCut application: progressive_table synced to narration; gate full table never before last row spoken, assumptions pinned on screen.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Bold claim > circled proof within 5s > summary grid + tag CTA
- Category: CTA credibility
- Source: Steve | Call to Leap, YouTube, https://www.youtube.com/watch?v=uME3j-dATGA , found 2026-12-21; 2,796,935 views, 69,579 likes, 2,392 comments, 0:58, watched via Gemini, claim creator's, n=1
- What it does: Superlative claim followed ~5s by balance screenshot figure red-circled, category beats, spreadsheet summary overlay, cheat-sheet for tagging friend.
- ProofCut application: Superlative claim needs proof beat <=5s (buyer-supplied, circled) or soften; summary_grid end card + tag_for_asset CTA; never fabricate proof, redact IDs.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Price-anchor juxtaposition + limitation beat before verdict
- Category: tech demo
- Source: TechBar, YouTube, https://www.youtube.com/watch?v=pccIe9LgEZc , found 2026-12-21; 1,086,997 views, 38,259 likes, 190 comments, 0:57, watched via Gemini, prices creator claims, n=1
- What it does: Opens benchmark vs alternative price pair side-by-side, use-case montage, explicit limitation beat with tick/cross, measured test before endorsement.
- ProofCut application: Frame1 price pair, mandatory limitation_beat before verdict, compatibility card; gate prices dated/sourced.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Dual-context proving: field first, studio second
- Category: tech credibility
- Source: Unbox Therapy, YouTube, https://www.youtube.com/watch?v=hZ1kBycXnCs , found 2026-12-21; 1,054,607 views, 10,417 likes, 104 comments, 1:00, watched via Gemini, n=1
- What it does: Translator earbuds demoed noisy convention floor, cut studio/app explanation, back to floor final test.
- ProofCut application: field_proof > studio_explain > field_proof sandwich; gate claim demos include one uncontrolled-environment take.
- Effort: S · Priority: medium · Status: new

### Value-vs-flaw pivot with ground-truth cross-check
- Category: tech retention
- Source: WyattTech, YouTube, https://www.youtube.com/watch?v=BQwvl7LG-Nw , found 2026-12-21; 121,747 views, 1,119 likes, 36 comments, 0:56, watched via Gemini, figures creator claims, n=1
- What it does: Cheap HUD night test cross-checked against car speedometer in-frame, daylight shots prove washout, verdict after flaw shown.
- ProofCut application: ground_truth_check readout+reference same/adjacent frame; flaw_demo required before verdict.
- Effort: S · Priority: medium · Status: new

### Reversed-expectation victim swap
- Category: comedy structure
- Source: vibe_with_sajju, YouTube, https://www.youtube.com/watch?v=2eEjcU-UeO0 , found 2026-12-21; 17,330 views, 916 likes, 28 comments, 0:56, watched via Gemini, n=1
- What it does: Family fears lottery winner collapses, guru brought to break news gently; winner proposes split to guru and he collapses; meme reaction after punchline.
- ProofCut application: victim_swap twist threat on A lands on protector B, setup/payoff audit; meme insert <=1s after punchline, licence unknown recorded.
- Effort: S · Priority: medium · Status: new

### Output-montage-first tutorial + white-border caption zone
- Category: meme hook
- Source: Arup Tech Tube, YouTube, https://www.youtube.com/watch?v=umyaUP3qqqE , found 2026-12-21; 36,234 views, 614 likes, 25 comments, 2:27, watched via Gemini, n=1
- What it does: Opening rapid montage of finished meme videos before any step taught; captions parked in white border never covering meme.
- ProofCut application: output_first_hook 3-5 finished exemplars first 3s; white_border_meme preset caption zone in border; sourced memes licence unknown.
- Effort: S · Priority: medium · Status: new

### Frequency-band SFX layering + pack coherence
- Category: sound engine
- Source: Herman Huang, YouTube, https://www.youtube.com/watch?v=tzfzkTAQsnE , found 2026-12-21; 1,145,551 views, 76,487 likes, 1,985 comments, 7:22, watched via Gemini, n=1
- What it does: Layer high+mid+low versions of whoosh/impact same timestamp so not thin; one coherent pack style per video; music transitions from reversed risers.
- ProofCut application: Transition SFX 3-band stack per-band gain; pack_coherence gate one family per reel; reverse-riser preset; spectral test per band.
- Effort: M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB n=1, advisory)

### Hook replay stripped of voiceover as loop closer
- Category: retention loop
- Source: Tim Runia, YouTube, https://www.youtube.com/watch?v=JOm_EqBoW0M , found 2026-12-21; 362,894 views, 16,416 likes, 569 comments, 10:47, watched via Gemini, n=1
- What it does: Opening sequence replays at end voiceover removed, colour-coded SFX layers on timeline overlay, proving system and rolling into frame one.
- ProofCut application: stripped_replay_closer hook visuals narration muted + layer stack; gate replay <=15% runtime, SFX-dense hooks only.
- Effort: M · Priority: medium · Status: new

### Meme-audio extraction, waveform-aligned laugh layer
- Category: meme sound
- Source: Editboy Jitendrapal, YouTube, https://www.youtube.com/watch?v=N_k9n_7tpFY , found 2026-12-21; 147,936 views, 1,180 likes, 61 comments, 5:57, watched via Gemini, n=1
- What it does: Extract audio from meme/reaction videos, align laugh waveforms to dialogue beats, original audio lower beneath, mono comedy pass.
- ProofCut application: Reaction audio separate stem, peak alignment to punchline, dialogue ducked; source/licence-unknown recorded, human approval.
- Effort: M · Priority: medium · Status: new

### Peak-surprise + pause-length coupling
- Category: comedy timing
- Source: Ma et al, Topics in Cognitive Science, 17 Dec 2026, https://onlinelibrary.wiley.com/doi/10.1111/tops.70100 , found 2026-12-21; peer-reviewed, 828 Chinese stand-up sets, transfer hypothesis
- What it does: Timing predicted appreciation more than average incongruity; biggest surprise beat mattered most, pre-punchline pauses lengthened with surprise, coupling steeper in successful sets.
- ProofCut application: Comedy designate one peak beat, longest pause there scaled to surprise; gate flat pauses / no clear peak (peak-mean ratio).
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB, transfer hypothesis, advisory)

### Knowability hook: seed 2-3 plausible candidate answers
- Category: hooks curiosity
- Source: Recht & Yeung, Cognition 275:106626, Oct 2026, https://pubmed.ncbi.nlm.nih.gov/42365778/ , found 2026-12-21; peer-reviewed trivia experiments, transfer hypothesis
- What it does: Curiosity and 5-day retention predicted by how many candidate answers people felt they could generate; more candidates, higher curiosity/recall.
- ProofCut application: Hook shows options/contenders/brackets so viewer can name 2-3 answers before withholding which; gate 0-1 candidates flagged.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB, transfer hypothesis, advisory)

### Meme template selection by early-adoption velocity
- Category: meme
- Source: Valensise et al, Scientific Reports 11:20022, 2021, https://pmc.ncbi.nlm.nih.gov/articles/PMC8501102/ , found 2026-12-21; peer-reviewed 2M Reddit memes 2011-2020, transfer hypothesis
- What it does: Long-lasting templates marked by strong early adoption burst, not age alone; newer memes trend more visually complex.
- ProofCut application: Score template by early instances/day slope not recency; remake adds one complexity layer; licence unknown recorded.
- Effort: M · Priority: medium · Status: new

### BGM mood-congruence for joint encoding
- Category: sound BGM psychology
- Source: Boltz, Memory & Cognition 32(7), 2004, https://pubmed.ncbi.nlm.nih.gov/15813500/ , found 2026-12-21; peer-reviewed film clips, transfer hypothesis
- What it does: Congruent film+music encoded as one memory; incongruent stored independently, each remembered only if separately attended.
- ProofCut application: Tag scene+BGM emotion; default congruence for recall/share goals; incongruence only explicit ironic beat with warning.
- Effort: S · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB, transfer hypothesis, advisory)

### Tempo x valence matrix for educational recall
- Category: sound education
- Source: Psychological Research, Springer, 2024, https://link.springer.com/article/10.1007/s41809-024-00144-8 , found 2026-12-21; peer-reviewed n=40 lab, hypothesis
- What it does: Fast tempo and positive valence each improved recall/fluency; music helps unless material highly complex; instrumental beats lyrical.
- ProofCut application: Explainer default fast positive instrumental; high complexity drop density/tempo under hardest beat; gate slow-negative / lyrical under dense narration.
- Effort: S · Priority: medium · Status: new

### Orienting habituation: rotate interrupt type
- Category: pattern interrupts
- Source: Journal of Neuroscience 24(23), 2004, https://pmc.ncbi.nlm.nih.gov:443/articles/PMC6729309/ , found 2026-12-21; peer-reviewed n=10 lab, dosing hypothesis
- What it does: Novel stimuli capture attention but response habituates rapidly within first few events as they become familiar; novelty not mere change drives it.
- ProofCut application: Classify interrupt type, flag same type 3+ times; planner rotates modalities, reserves most novel for mid-reel sag; batch-level rotation too.
- Effort: S-M · Priority: high · Status: built (21 Dec 2026, techniqueSweep20261221 + KB, transfer hypothesis, advisory)

### If-then implementation-intention CTA
- Category: CTA
- Source: Sheeran et al, European Review of Social Psychology 36(1), 2025 meta-analysis 642 tests, https://kops.uni-konstanz.de/server/api/core/bitstreams/d703c468-46e9-47fc-8900-d32d7d19c8d9/content , found 2026-12-21; peer-reviewed, modest after bias correction
- What it does: Cue-bound if-then plans beat goal intentions; larger with contingent format, motivation, rehearsal.
- ProofCut application: CTA binds action to concrete future cue + show cue moment once; gate bare imperatives with no cue.
- Effort: S · Priority: medium-high · Status: new

### System-paced segmenting at conceptual breaks
- Category: retention education
- Source: Learning Design Alliance synthesis of Mayer/Rey meta-analysis (56 investigations), https://wiki.learningdesignalliance.org/principles/segmenting/ , found 2026-12-21; secondary synthesis, transfer hypothesis
- What it does: Segments ending at conceptual breaks with designed pause improved retention/transfer, mainly complex interacting-step material; simple material floor effects.
- ProofCut application: One interacting step per segment, break only at step boundary with micro-break card; skip for simple lists; >3 steps force segments/series.
- Effort: S · Priority: medium · Status: new

### Dynamic-pitch prosody strength gate for voiceover
- Category: sound voice
- Source: JASA Express Letters 1(11), 2021, https://pubs.aip.org/asa/jel/article/1/11/115202/218742 , found 2026-12-21; peer-reviewed small n, H-L ad finding secondary, hypothesis
- What it does: Flattened pitch hurt intelligibility in noise; arousal rose with contour strength; cited radio work favoured wider range high-then-low arc.
- ProofCut application: F0 range per segment gate flat takes; rank TTS takes by prosody within intelligibility, prefer H-L arc.
- Effort: M · Priority: medium · Status: new

## Sweep 2026-12-22 (33 new: 12 Instagram, 12 YouTube, 9 readings; backlog 379 -> 412)

### Live top-to-bottom correction on a moving subject
- Category: fitness coaching format
- Source: @runna, Instagram, https://www.instagram.com/reel/DHte9_ONN7l/ , found 2026-12-22; 2,833,067 plays, 32,088 likes, 238 comments, n=1
- What it does: Runner keeps moving while coach audits head-to-toe, one cue applied and visibly fixed per segment without stopping; closes proving form holds at higher speed; staged faults disclosed.
- ProofCut application: continuous_audit template, cues ordered head-to-toe max 4, final intensity-proof segment; gate staged-error disclosure required.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Condition-named dose card
- Category: fitness rehab format
- Source: @exercise_holic_0713, Instagram, https://www.instagram.com/reel/DNsn2iJXlZ6/ , found 2026-12-22; 2,504,641 plays, 69,896 likes, 68 comments, n=1
- What it does: Title is viewer's condition, exactly three movements each with persistent sets x reps dose overlay, no talking.
- ProofCut application: Condition-led briefs auto-select title=condition, max 3 movements, dose overlay from structured data; gate health scope/limits line baked in.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Partner counted-rep circuit + caption as weekly programme
- Category: fitness format
- Source: @fitvivekm, Instagram, https://www.instagram.com/reel/DSv2vqVk5aR/ , found 2026-12-22; 114,087 plays, 1,909 likes, 33 comments, n=1
- What it does: Two demonstrators, coach counts reps aloud as pacing/synchrony proof; caption carries full week programme around the one shown day.
- ProofCut application: Counted-rep audio track, caption generator emits rest/repeat/diet conditions; gate outcome claims paired with conditions.
- Effort: M · Priority: medium · Status: new

### Strata build-and-scrape reveal
- Category: food process format
- Source: @foodie_incarnate, Instagram, https://www.instagram.com/reel/DOz5s5wEku9/ , found 2026-12-22; 6,992,284 plays, 127,934 likes, 167 comments, n=1
- What it does: Coloured layers poured onto rotating frozen drum, each freezing as stripe; scrape reveals all strata at once; setup shown first.
- ProofCut application: layer_accumulation template setup > layer 1..n > cross-section reveal; gate each layer shot shows state change or cut.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Single-ingredient pipeline state chain
- Category: food production format
- Source: @kamalesh_sarkar98, Instagram, https://www.instagram.com/reel/DZC_adqA8Zf/ , found 2026-12-22; 537,432 plays, 3,368 likes, 22 comments, n=1
- What it does: One ingredient followed station to station raw to finished, no presenter/labels; material continuity carries story.
- ProofCut application: Sequence vendor/factory clips by material state not angle, no unrelated B-roll between stations; gate same-state consecutive shots merge/drop.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Mistaken-rule diagnosis
- Category: education storytelling
- Source: @cuemath, Instagram, https://www.instagram.com/reel/DdwESZQAXPl/ , found 2026-12-22; 6,492 plays, 27 likes, 1 comment, n=1, structure is asset not reach
- What it does: Teacher reconstructs learner's consistently wrong internal rule, shows it producing wrong answer, gives sample-collection diagnostic.
- ProofCut application: Education prompt wrong answer > inferred rule > rule applied > collect 5-10 samples diagnostic; gate rule must generate shown wrong answer.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Area-model invariant colour grammar
- Category: education visual
- Source: @smartmaths.corner, Instagram, https://www.instagram.com/reel/DZU8S_To8a8/ , found 2026-12-22; 799 plays, 19 likes, 3 comments, n=1
- What it does: Wrong answer crossed first, bar partitioned and colour-coded per addend, invariant named as reason wrong answer fails.
- ProofCut application: Abstract-concept grammar wrong-first > partition > colour operands > invariant line > boxed answer; gate colour-operand 1:1 consistent.
- Effort: M · Priority: medium · Status: new

### Dense five-pair save sheet
- Category: education save format
- Source: @smart_maths_classes, Instagram, https://www.instagram.com/reel/DZAqGHHT-OR/ , found 2026-12-22; 571,390 plays, 6,331 likes, 6 comments, n=1
- What it does: Static sheet, five wrong/right pairs with margin notes, held too briefly to read, forcing pause/save; banner names exam-revision use.
- ProofCut application: Save-card generator 4-6 contrast pairs, short hold, save-for-X banner; gate legibility floor at phone width caps pair count.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Peer-attempt relay with teacher validation
- Category: education classroom format
- Source: @raviraj.master, Instagram, https://www.instagram.com/reel/DTWsg3bj09n/ , found 2026-12-22; 5,582,968 plays, 120,093 likes, 604 comments, n=1
- What it does: Board puzzle, children attempt in turns, correct solver celebrated, group pose; attempts are content not explanation.
- ProofCut application: Coaching template problem > 2-3 learner attempts > validation > group payoff; gate narration never reveals answer before final attempt.
- Effort: M · Priority: medium · Status: new

### Owner day-ledger with proof inserts and wayfinding close
- Category: local business format
- Source: @beauty_and_blake_dehradun, Instagram, https://www.instagram.com/reel/DaYBftqJlOE/ , found 2026-12-22; 2,755 plays, 55 likes, 1 comment, n=1
- What it does: Owner premise selfie, storefront, day's real clients in order, client proof gesture, night exterior, landmark directions + price positioning close.
- ProofCut application: Owner-service template owner > storefront > real jobs > client proof > landmark directions; gate unscripted client proof + local landmark required.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Milestone consultation dialogue
- Category: local business storytelling
- Source: @hairsaintsalons, Instagram, https://www.instagram.com/reel/DNA31dITmnk/ , found 2026-12-22; 12,194 plays, 108 likes, 15 comments, n=1
- What it does: Last haircut before moving abroad; consultation conversation demonstrates expertise, transformation withheld, trust is product.
- ProofCut application: milestone_consult template life-change stakes > diagnostic questions > anticipation CTA; gate 2+ provider questions on camera.
- Effort: S · Priority: medium · Status: new

### Rumour-denial status reel with neighbourhood routing
- Category: local business ops format
- Source: @himani_singh_salon, Instagram, https://www.instagram.com/reel/DQWhJc7Ccoy/ , found 2026-12-22; 6,414 plays, 65 likes, 1 comment, n=1
- What it does: Owner names circulating false belief, denies plainly, routes by neighbourhood to correct branch; caption repeats status + contact.
- ProofCut application: Trust/ops template rumour > one-line status > area routing > contact; gate spoken and caption status must match.
- Effort: S · Priority: medium · Status: new

### Two-font caption hierarchy + blur-transition master movements
- Category: caption typography
- Source: Patrik Key, YouTube, https://www.youtube.com/watch?v=hjNH5JUVgEw , found 2026-12-22; 95,055 views, 1,796 likes, 6:22, watched via Gemini, growth claim undemonstrated, n=1
- What it does: Plain sans carries line, contrasting display font reserved for emphasis words, tight tracking, soft shadow, blur in/out, reusable slide master movements offset to speech.
- ProofCut application: Dual-font premium preset; gate max 1 emphasis word per chunk, never whole line in display font.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Caption chunk spec 20 chars / 1.2s floor / zero gap + scale-pop
- Category: caption typography
- Source: Adobe Video (Film Riot), YouTube, https://www.youtube.com/watch?v=ZCP2W_NTpLE , found 2026-12-22; 852,496 views, 797 likes, 3:02, watched via Gemini, n=1
- What it does: Max 20 characters, min 1.2s duration, zero gap, single line, reusable track style, chunk scale-pops with eased overshoot, karaoke by word-boundary cuts.
- ProofCut application: Caption lint exact chunk/duration/gap/line numbers layered on reading-rate guards; scale-pop default entrance.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Split foreground/background caption tracks, typewriter at 80%
- Category: caption animation
- Source: Phantom Editor, YouTube, https://www.youtube.com/watch?v=WaW9TJSEr_8 , found 2026-12-22; 6,866 views, 78 likes, 2:22, watched via Gemini, plugin free claim contradicted by trial, n=1
- What it does: Text track and background-box track styled separately, clips staggered, typewriter reveal duration 80% of clip so final word dwells.
- ProofCut application: Renderer decouples box from glyphs; typewriter auto-selected for list/countdown; gate reveal completes by 80%.
- Effort: M · Priority: medium · Status: new

### Kinetic-type compound clip + freeze-frame collision tilt
- Category: typography motion
- Source: Lazy Editor, YouTube, https://www.youtube.com/watch?v=ymhPnULOTSg , found 2026-12-22; 10,572 views, 192 likes, 8:44, watched via Gemini, n=1
- What it does: Text layers collapsed to compound clip, freeze frame becomes rigid element, animated dot collides and block tilts, auto-curve smoothing.
- ProofCut application: Type-block collision pattern; prompt treats multi-word title as one rigid body for physics moves, comedy/meme auto-selection.
- Effort: M · Priority: medium · Status: new

### Luminance-mix-0 cast neutralisation
- Category: colour grading
- Source: Joris Hermans, YouTube, https://www.youtube.com/watch?v=2wGqu_fOF_c , found 2026-12-22; 134,938 views, 4,404 likes, 4:33, watched via Gemini, n=1
- What it does: Correction node linear gamma luminance-mix 0 so gain changes colour not brightness; vectorscope neutral centre pulled to centre before creative grade.
- ProofCut application: Auto-grade stage 1 chroma-only cast correction from near-grey pixels; gate neutral offset below threshold before look.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Five-node correction stack with 8-bit over-correction guard
- Category: colour grading
- Source: Kyle Munoz, YouTube, https://www.youtube.com/watch?v=Of4_uEr7A4E , found 2026-12-22; 87,632 views, 3,634 likes, 8:33, watched via Gemini, numbers Sony-8-bit-specific, n=1
- What it does: Serial order conversion LUT, white balance, saturation, exposure, skin check; WB strength capped on 8-bit, skin aligned to vectorscope skin line, saved as preset.
- ProofCut application: Named correction-stack template per lighting group; gate 8-bit phone footage caps WB correction strength.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Scope-guided grade order S-curve, filter, HSL/RGB last
- Category: colour grading phone footage
- Source: Joris Hermans, YouTube, https://www.youtube.com/watch?v=TMnBLZy3WFg , found 2026-12-22; 1,384,974 views, 31,560 likes, 10:00, watched via Gemini, n=1
- What it does: Normalise flat footage with S-curve under scopes, then look filter, re-trim basics, HSL, RGB curves with range anchors.
- ProofCut application: Pipeline order normalise > look > re-trim > selective, never filter-first on flat footage; clipping gate after stages.
- Effort: S · Priority: medium · Status: new

### Jump-cut masking ladder
- Category: editing rhythm
- Source: Premiere Gal, YouTube, https://www.youtube.com/watch?v=wVmi89tBORc , found 2026-12-22; 182,085 views, 6,951 likes, 12:14, watched via Gemini, n=1
- What it does: Escalating masks: 125% punch-in fake angle, B-roll before cut, graphic plus keyframed blur, 360-degree shutter motion blur, 2-frame audio fade default.
- ProofCut application: Silence-removal jump cuts auto-select punch-in if resolution headroom else B-roll else graphic-blur; gate 2-frame audio fade always.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Dual-narrative density + But/So + pacing shape
- Category: storytelling pacing
- Source: vidIQ (Jenny Hoyos process), YouTube, https://www.youtube.com/watch?v=5Dy1UDCvmkw , found 2026-12-22; 405,676 views, 14,387 likes, 13:51, watched via Gemini, earnings claims excluded, n=1
- What it does: Voiceover story plus visual-only second story raises density; beats connect but/so; hook foreshadows ending; quick-medium-peak-medium-quick shape.
- ProofCut application: Dual-track beat sheet VO + visual beat per segment; gate and-then chains flagged, transitions labelled but/so.
- Effort: M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Context/conflict dance + sentence-length jaggedness, end-first
- Category: storytelling structure
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=t5Z-Q1bg1tU , found 2026-12-22; 3,224,183 views, 175,452 likes, 11:14, watched via Gemini, multiplier claim hypothesis only, n=1
- What it does: Alternate context/conflict beats, deliberately varied sentence lengths look jagged, ending defined first built backwards, differentiating lens, plot-indicative first line.
- ProofCut application: Script lint sentence-length variance + but/therefore ratio; prompt generates payoff first then beats backwards.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB n=1, advisory)

### Solo B-roll seven-shot menu
- Category: B-roll selection
- Source: Katie Steckly, YouTube, https://www.youtube.com/watch?v=5fKZn5b_xCI , found 2026-12-22; 326,083 views, 9,110 likes, 12:18, watched via Gemini, sponsored gear claims excluded, n=1
- What it does: Seven named solo shots top-down, foreground-blur, gimbal tracking, motion timelapse, inside-object POV, 4K pull-back, detail triad.
- ProofCut application: B-roll taxonomy auto-selects shot type by job and generates stock queries plus creator capture checklist.
- Effort: S · Priority: medium · Status: new

### Tiny-movie three acts in 30 seconds
- Category: storytelling structure
- Source: Dinoctor, YouTube, https://www.youtube.com/watch?v=JtC6t5fZdeQ , found 2026-12-22; 1,285 views, 29 likes, 0:18, watched via Gemini, universality claim undemonstrated, n=1
- What it does: Setup states who and want, obstacle, definitive payoff/twist; never mid-action without context or conflict-free process.
- ProofCut application: Story reels gate explicit want/obstacle/payoff slots; story niche only, not lists/tutorials.
- Effort: S · Priority: medium · Status: new

### Cue-end wrap-up protection
- Category: caption reading speed
- Source: Szarkowska et al 2024, Journal of Audiovisual Translation 7(1) replication, https://wrap.warwick.ac.uk/id/eprint/188188/1/Szarkowska_final+locked.pdf , found 2026-12-22; n=51 + n=42, 12/20/28 cps eye-tracking, transfer hypothesis
- What it does: Fast subtitles read superficially; clause-final words lose normal integration processing and get skipped, comprehension falls.
- ProofCut application: cueEndRisk lint fast cue with number/name/negation/payoff in final tokens flagged; move key token earlier, split, or extend.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB, transfer hypothesis, advisory)

### Caption-onset / cut collision gate
- Category: caption placement rhythm
- Source: Joy & Padakannaya 2023, https://pmc.ncbi.nlm.nih.gov/articles/PMC10723748/ , found 2026-12-22; n=25 L2 viewers film clips, transfer hypothesis
- What it does: Subtitle starting before vs after a shot change alters gaze; viewers prioritise reading over orienting to new image.
- ProofCut application: Flag caption cue starting within tunable window of hard cut; snap to cut or delay past establishment, karaoke highlights exempt.
- Effort: S · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB, transfer hypothesis, advisory)

### Speaker-proximate caption distance budget
- Category: caption placement attention
- Source: Kurzhals et al CHI 2017, https://herohuyongtao.github.io/research/publications/eye-tracking-evaluation/paper.pdf , found 2026-12-22; n=40 lab no audio, transfer hypothesis
- What it does: Subtitles near speaker gave more relevant-region fixations and shorter saccades than fixed bottom-centre.
- ProofCut application: Single-speaker caption-to-face distance budget, raised anchor in empty space near speaker, no mouth/eye cover, stable position; fixed-bottom override.
- Effort: M · Priority: medium-high · Status: new

### Face-vs-text first-frame competition
- Category: visual salience first frame
- Source: Cerf, Frady & Koch 2009, Journal of Vision, https://pubmed.ncbi.nlm.nih.gov:443/20053101/ , found 2026-12-22; still photos lab, fixation not retention, transfer hypothesis
- What it does: Faces and text attract gaze far beyond matched controls and are looked at even when hurting search task.
- ProofCut application: First-frame semantic-magnet audit face plus multiple text blocks / text on face / background signage flagged; choose one intended first fixation.
- Effort: S-M · Priority: high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB, transfer hypothesis, advisory)

### Chosen-similarity casting occupation/place + first person
- Category: narrative identification
- Source: Chen et al 2024 meta-analysis 19 articles 123 effects, https://www.researchgate.net/publication/374756721_A_Meta-Analysis_Examining_the_Role_of_Character-Recipient_Similarity_in_Narrative_Persuasion and Ooms et al 2019 PLoS ONE N=582, https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0215359&q , found 2026-12-22; small effects, transfer hypothesis
- What it does: Chosen situational similarity occupation/place strongest for identification; first-person intensifies; age/gender matching unreliable.
- ProofCut application: Story/testimonial first 3s situational cue job/city/constraint + first person; metadata protagonist/viewer situation match; never fabricate testimonial identity.
- Effort: S · Priority: medium-high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB, transfer hypothesis, advisory)

### Sequential-judgement last-position hero-last ordering
- Category: list serial position
- Source: Bruine de Bruin 2005 Acta Psychologica, http://www.procrastin.fr/blog/images/publi/bruine%20de%20bruin%20(2005)%20acta%20psychol.pdf and Li & Epley 2009, https://psycnet.apa.org/record/2009-17190-002 , found 2026-12-22; contests/choice tasks, transfer hypothesis
- What it does: Sequential judgement favours later desirable options, distinct from free-recall primacy/recency; memory decay proposed.
- ProofCut application: Ranking reels hero-tease first, strongest desirable last, weakest middle; ordering lint hero in middle third; honest ranks never mislabelled.
- Effort: S · Priority: medium-high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB, transfer hypothesis, advisory)

### Conditional choice overload categorise not cut
- Category: list choice CTA
- Source: Iyengar & Lepper / Scheibehenne 2010 / Chernev 2015 synthesis, https://isoglu.com/insights/journal/choice-overload-depends-on-more-than-the-number-of-options/ , found 2026-12-22; secondary synthesis, transfer hypothesis
- What it does: More options alone does not reliably reduce choosing; overload needs hard comparison, difficult decision, uncertain preferences, or best-pick pressure.
- ProofCut application: Replace max-items rule: 6+ options flagged only without common metric/categories or with immediate-pick CTA; add metric, categories, or default recommendation.
- Effort: S · Priority: medium · Status: new

### Colour-emotion chroma + lightness first
- Category: colour grading emotion
- Source: Gao et al 2007, https://psycnet.apa.org/record/2007-08076-002 and Jonauskaite et al 2019, https://pmc.ncbi.nlm.nih.gov/articles/PMC6774957/ , found 2026-12-22; patches/terms no Indian sample, transfer hypothesis
- What it does: Emotion mainly tracks chroma and lightness, hue/culture limited; colour-emotion partly universal partly country-specific, one colour many associations.
- ProofCut application: Grade presets specify lightness/chroma direction before hue; lint fixed hue-equals-emotion claims without values/context.
- Effort: S · Priority: medium · Status: new

### Motion-onset fragility new-object and high load
- Category: pattern interrupts motion
- Source: Smith & Abrams 2018, http://abrams.wustl.edu/files/SmithAbrams2018.pdf and Cosman & Vecera 2010, http://www.psy.vanderbilt.edu/postdocs/cosman/Cosman_Vecera_2010_AP&P_Motion%20Onset-Load.pdf , found 2026-12-22; lab search tasks, transfer hypothesis
- What it does: Animated motion onset captures attention unless paired with new object appearance; capture fails under high perceptual load.
- ProofCut application: Interrupt = existing element starts moving, stagger motion from new-element pop-in; flag interrupts during dense caption/chart/B-roll load.
- Effort: M · Priority: medium-high · Status: built (22 Dec 2026, techniqueSweep20261222 + KB, transfer hypothesis, advisory)

## Sweep 2026-12-23 (33 new: 12 Instagram wedding/auto/interiors/pets, 12 YouTube sound/podcast/green-screen/meme, 9 readings music/humour/curiosity/platform; backlog 412 -> 445)

### Floating-ring portal transition (throw, slow, chroma ring, circular mask)
- Category: wedding transition / object portal
- Source: @kevinwinnik, Instagram, https://www.instagram.com/reel/DS5SORwgUe_/ , found 2026-12-23; 1,491,335 plays, 64,995 likes, 106 comments, n=1
- What it does: Ring throw/catch shots split at throw, speed drops pre-release, blur added, chroma-keyed ring overlay resized at both ends, circular-masked clip behind ring so couple appears inside it; result at end, save CTA.
- ProofCut application: Wedding-transition recipe checkable steps (pre-throw slowdown, blur on throw only, overlay scale matched to hands, mask behind object); auto-select object-portal when ring/prop close-up exists; gate portal without matched start/end scale. Overlay licence recorded, not assumed free.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Mood-shift breathing room hidden under voiceover
- Category: wedding teaser pacing / audio bridge
- Source: @roosefilmco, Instagram, https://www.instagram.com/reel/Dg2vWvrRu-2/ , found 2026-12-23; 1,447 plays, 31 likes, 0 comments, n=1
- What it does: Upbeat to slow cinematic shift gets a short low-energy gap with spoken vow/speech line over the seam so tempo change is not felt as a cut.
- ProofCut application: Multi-mood prompt rule never butt-join high-BPM and slow sections; breathing beat + diegetic speech bridge; lint adjacent scenes large tempo/energy delta with no bridge.
- Effort: S · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Three-bucket teaser assembly: establishing / emotional / easy
- Category: event highlight shot selection
- Source: @hellodijon, Instagram, https://www.instagram.com/reel/DcOfWzOoiMM/ , found 2026-12-23; 18,536 plays, 626 likes, 10 comments, n=1
- What it does: 12-hour wedding condensed to 60s rotating establishing (venue/place), emotional (wordless reactions), easy (cinematic detail); no class dominates.
- ProofCut application: Event selection taxonomy classify clips into three buckets, rotate sequence, gate zero establishing or all-detail teaser; generalises long-event-to-teaser.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Time-boxed transformation promise with a named recipient
- Category: automotive transformation hook
- Source: @christinaroki, Instagram, https://www.instagram.com/reel/DPcda9qEdVX/ , found 2026-12-23; 1,342,254 plays, 157,793 likes, 179 comments, n=1
- What it does: Opening text promises full car transformation in 30 seconds as gift for family member; compressed proof, full build pushed to long-form.
- ProofCut application: Makeover hook [transformation]+[time-box]+[named beneficiary]; payoff inside promised window, long-form pointer; gate time-box claims edit does not honour.
- Effort: S · Priority: medium · Status: new

### Cover-cloth reveal as chapter change
- Category: automotive reveal / unveiling
- Source: @error._44, Instagram, https://www.instagram.com/reel/DeeUUK1SsYC/ , found 2026-12-23; 945,310 plays, 56,071 likes, 218 comments, n=1
- What it does: Car fully covered by bright cloth in courtyard; owner pulls cover as reveal, framed as new chapter not spec list; unveiling is the hook.
- ProofCut application: Reveal grammar occluded hero first, single unveil synced to beat drop, identity over specs; auto-select covered-object footage; never show finished car before pull.
- Effort: S · Priority: medium · Status: new

### Upgrade-ranking comment prompt on a transformation reel
- Category: automotive CTA / comment elicitation
- Source: @bigboytoyz_india, Instagram, https://www.instagram.com/reel/DGft42zi14O/ , found 2026-12-23; 1,003,452 plays, 69,346 likes, 61 comments, n=1
- What it does: SUV transformation ends asking viewers to name single most impressive upgrade, shop service as conversion line; question forces re-scanning upgrades.
- ProofCut application: Multi-change makeover CTA rank/pick one change, each change labelled on screen so nameable; gate unlabelled changes making prompt unanswerable.
- Effort: S · Priority: medium · Status: new

### Bought-day vs now: same rooms, dated anchor
- Category: interiors before/after structure
- Source: @alfiyakarimkhan_, Instagram, https://www.instagram.com/reel/DdbUKBdsoxb/ , found 2026-12-23; 2,601,455 plays, 114,423 likes, 934 comments, n=1
- What it does: Creator in empty unfurnished flat as bought, text dates that moment, cut to finished small Mumbai home; teaser for full long-form tour.
- ProofCut application: Before/after anchor before-state to dated life moment, owner present both states for scale/continuity, auto-pair same-room viewpoints, full-tour pointer.
- Effort: S · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Rented-empty vs made-home first-person journey
- Category: interiors narrative / POV tour
- Source: @ashu_x3, Instagram, https://www.instagram.com/reel/DeeX9qosHIm/ , found 2026-12-23; 7,623,772 plays, 585,370 likes, 4,636 comments, n=1
- What it does: First-person walkthrough empty rented flat vs lived-in result as journey not spec; product sourcing in comments, reel stays emotional.
- ProofCut application: Interiors POV continuous movement, empty-to-lived-in per space, commerce to caption/comments; gate product-price overlays interrupting journey cut.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Potential-spotting reframe for old/rental stock
- Category: interiors hook / reframing
- Source: @homebynidhi, Instagram, https://www.instagram.com/reel/DY2LXQYhOqf/ , found 2026-12-23; 134,828 plays, 1,780 likes, 24 comments, n=1
- What it does: POV hook seeing potential in decades-old Delhi DDA rental; budget reversible renter-friendly decor, home reframed neglected not ugly.
- ProofCut application: Constraint hook [age/condition]+[potential]+[rental/budget constraint]; one reversible-change proof per room; constraint is relatability driver, n=1.
- Effort: S · Priority: medium · Status: new

### Microphone-to-pet interview beat
- Category: pet format / prop comedy
- Source: @hudsonshowcockerspaniel, Instagram, https://www.instagram.com/reel/DRrJjnWCNRe/ , found 2026-12-23; 933,487 plays, 23,291 likes, 167 comments, n=1
- What it does: 8s handheld mic held to spaniel with toy, pet as interviewee; prop alone creates joke and loopable single beat.
- ProofCut application: Pet single-prop interview, one beat sub-10s loop, human question caption/VO + natural reaction; gate multi-beat where one reaction carries hook.
- Effort: S · Priority: medium · Status: new

### Pet grievance monologue voiceover
- Category: pet voiceover / character writing
- Source: @therxckstxr, Instagram, https://www.instagram.com/reel/DO3hWo0Eaif/ , found 2026-12-23; 780,175 plays, 58,077 likes, 550 comments, n=1
- What it does: Dog facing camera given human complaint VO (grievance about being underfed), text mirrors voice; submit-your-pet funnel supplies series.
- ProofCut application: Pet as aggrieved narrator, specific petty complaint from visible behaviour, captions locked to VO; UGC funnel note, consent/licence recorded.
- Effort: M · Priority: medium · Status: new

### Named-pet recurring grooming transformation series
- Category: pet grooming / series identity
- Source: @pawperfecta, Instagram, https://www.instagram.com/reel/DS5TOQHkdlg/ , found 2026-12-23; 1,135,320 plays, 65,462 likes, 369 comments, n=1
- What it does: Step-by-step grooming of same named small dog across posts; recurring named subject is series identity.
- ProofCut application: Service series name/re-feature subject, consistent step order, before state first frame; gate transformation with no identifiable before.
- Effort: S · Priority: medium · Status: new

### Pitch-match SFX to BGM key by semitone shift
- Category: sound design SFX/music integration
- Source: Herman Huang, YouTube, https://www.youtube.com/watch?v=bxAdCSL-n5E , found 2026-12-23; 257,589 views, 15,728 likes, 7:03, watched via Gemini, n=1
- What it does: Pitch-shift SFX in semitones/cents until it sits in music key so hits/whooshes blend harmonically.
- ProofCut application: SFX planner stores BGM key, auto semitone offset to nearest in-key pitch capped ±3; gate SFX with no key metadata. Extends tonal-pads-in-key to all SFX.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Pre-drop silence + filter sweep tension build
- Category: sound design BGM arrangement
- Source: Herman Huang, YouTube, https://www.youtube.com/watch?v=bxAdCSL-n5E , found 2026-12-23; 257,589 views, 15,728 likes, 7:03, watched via Gemini, n=1
- What it does: Cut music to silence before drop/reveal and/or sweep filter into drop for breath-holding squeeze before release.
- ProofCut application: Reveal/payoff beats auto pre-beat mute or filter sweep timed to payoff frame; gate payoff with flat unbroken BGM; override preserved.
- Effort: S · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Stem-mute instead of ducking when BGM clashes with voice
- Category: sound design BGM/voice mix
- Source: Herman Huang, YouTube, https://www.youtube.com/watch?v=bxAdCSL-n5E , found 2026-12-23; 257,589 views, 15,728 likes, 7:03, watched via Gemini, n=1
- What it does: Split song into stems, mute/fade only clashing stem under dialogue instead of lowering whole track.
- ProofCut application: Vocal BGM under VO auto-separate, mute vocal stem during speech keep drums/bass; fallback ducking; BGM licence recorded.
- Effort: L · Priority: medium · Status: new

### Motivational podcast-clip monochrome grade preset
- Category: podcast clip visual style
- Source: Joe Sbiti, YouTube, https://www.youtube.com/watch?v=uTNnpkpYr0A , found 2026-12-23; 374,167 views, 11,135 likes, 28:58, watched via Gemini, growth claims undemonstrated, n=1
- What it does: 9:16 scaled 198% black bars, brightness −5..−10 contrast +5 shadow −3 saturation −60 near-B&W, single-line captions below chin, BGM −11dB 2s fade, 5–6s end card 25% opacity. Draft-delay claim excluded.
- ProofCut application: Named motivational-podcast auto-style preset by niche/goal for quote/mindset clips.
- Effort: S · Priority: medium · Status: new

### Targeted manual clips over spray-and-pray bulk clipping
- Category: podcast clip selection strategy
- Source: Libsyn, YouTube, https://www.youtube.com/watch?v=Q7RafCnJv_0 , found 2026-12-23; 2,881 views, 17 likes, 17:48, watched via Gemini, 2.5M claim undemonstrated, n=1
- What it does: Hand-pick 2–3 targeted clips/episode not AI bulk; keyword title ≤60 chars; invite collaborator; captions ≤11 chars/line, speech −23 LUFS EQ preset.
- ProofCut application: Podcast mode top 2–3 ranked moments quality bar, bulk behind override; title ≤60 keyword-first; −23 LUFS podcast target; collaborator in publish pack only.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Split-screen gameplay retention overlay for podcast clips
- Category: podcast clip format
- Source: Jonny Shapland, YouTube, https://www.youtube.com/watch?v=J0oKsStLblE , found 2026-12-23; 440,719 views, 14,779 likes, 23:57, watched via Gemini, earnings claims undemonstrated, n=1
- What it does: 50/50 split podcast top, unrelated gameplay below as moving retention layer, 40% glowing brand text, keyframed speaker pan/zoom.
- ProofCut application: Optional layout lower-half licensed/buyer motion layer; gate gameplay licence unknown recorded; speaker punch-ins from diarisation.
- Effort: M · Priority: medium · Status: new

### End-to-start loop splice with shutter transition
- Category: podcast clip loop structure
- Source: Jonny Shapland, YouTube, https://www.youtube.com/watch?v=J0oKsStLblE , found 2026-12-23; 440,719 views, 14,779 likes, 23:57, watched via Gemini, n=1
- What it does: End section moved to start, camera-shutter transition+SFX joins ending back into opening.
- ProofCut application: Loop-check scores final-to-first splice, auto shutter join flagged in preview; never force if payoff spoiled.
- Effort: M · Priority: medium · Status: new

### Multi-frame grid + focus-mask reveal podcast layout
- Category: podcast clip visual style
- Source: Aryan Uppal, YouTube, https://www.youtube.com/watch?v=is7cW902oS4 , found 2026-12-23; 5,375 views, likes not returned, 8:12, watched via Gemini, n=1
- What it does: Speaker duplicated into scaled grid per-cell hue/B&W, grain/tritone, rectangle focus mask expands to reveal subject, curved mask tracked to head.
- ProofCut application: Trending podcast grid auto-style one colour hero cell rest desaturated, focus-mask opening interrupt; rotoscope variants higher-effort.
- Effort: M · Priority: low · Status: new

### Two-device reaction sync capture method
- Category: reaction format capture workflow
- Source: Collin Michael Tutorials, YouTube, https://www.youtube.com/watch?v=kBLeHiWGYNg , found 2026-12-23; 626,405 views, 17,629 likes, 5:31, watched via Gemini, n=1
- What it does: Record reaction one device, screen-record source second device, overlay source over reaction 9:16 auto background removal.
- ProofCut application: Reaction capture checklist two-device sync align marker; ingest auto-align audio cross-correlation; source licence unknown recorded.
- Effort: M · Priority: medium · Status: new

### Green Screen with other Shorts: trim-segment + auto-attribution
- Category: green-screen format platform mechanics
- Source: YouTube Creators, YouTube, https://www.youtube.com/watch?v=Q8IeXTDZ734 , found 2026-12-23; 1,412,597 views, 31,516 likes, 0:41, watched via Gemini, n=1
- What it does: Green Screen trims segment of any Short as background, record over it pinch resize; platform claims auto-attribution link to original creator.
- ProofCut application: Publish pack native Green Screen route (attribution/discovery) vs baked composite; export headroom guidance. Attribution not off-platform licence.
- Effort: S · Priority: medium · Status: new

### Pause-to-switch background segmented green screen
- Category: green-screen format structure
- Source: Shannon McKinstrie, YouTube, https://www.youtube.com/watch?v=vN4fvkfBr5Y , found 2026-12-23; 15,484 views, 91 likes, 0:29, watched via Gemini, view claim undemonstrated, n=1
- What it does: Edits app green-screen segments paused to swap background media, continuous talking performance over sequence of backgrounds.
- ProofCut application: Talking-head auto-segment by beat each own background visual, consistent cutout, swaps on beat boundaries; gate mid-sentence swaps.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Punchline split-insert meme + laughter layer (Indian comedy edit)
- Category: meme/comedy editing timing
- Source: Vijay Dhanbadi, YouTube, https://www.youtube.com/watch?v=GqNuZv-GxJk , found 2026-12-23; 1,544,960 views, 22,096 likes, 6:35, watched via Gemini, claims undemonstrated, n=1
- What it does: Split comedy clip exactly at punchline, insert external meme at split, layer laughter SFX segments (~46% volume shown).
- ProofCut application: Comedy punchline detector split points, meme inserted at split not overlaid, reaction SFX ~half dialogue; meme licence unknown recorded.
- Effort: M · Priority: medium · Status: new

### Familiarity-first BGM selection, not novelty-first
- Category: sound BGM psychology
- Source: Ward, Goodman & Irwin, Marketing Letters (SSRN), https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2252860 , found 2026-12-23; music-choice studies, n not in abstract, transfer hypothesis
- What it does: Stated preference for unfamiliar music, but actual choice predicted by familiarity at least as strongly as liking; stronger when stimulation need low.
- ProofCut application: BGM ranker familiarity term separate from trend age/buyer taste; familiar-first explainer/commerce, novel only high-stimulation; gate unknown track under dense narration.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Fast tempo makes time feel longer; pleasantness makes it feel shorter
- Category: sound BGM tempo
- Source: Droit-Volet et al., Frontiers in Psychology 2013, https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2013.00417/full , found 2026-12-23; Exp.1 n=40, 72 vs 184 BPM, transfer hypothesis
- What it does: Fast tempo judged longer, pleasant music judged shorter modulating tempo; timbre/arousal alone no shift at constant tempo.
- ProofCut application: High BPM is energy paid in perceived duration; use pleasantness/familiarity for perceived brevity; QA BPM+pleasantness, flag fast+unpleasant >45s explainer.
- Effort: S · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Graded semantic SFX: sound meaning points at the object
- Category: sound design SFX
- Source: Wegner-Clemens et al., Psychonomic Bulletin & Review 2026, https://pmc.ncbi.nlm.nih.gov/articles/PMC13088902/ , found 2026-12-23; 3 preregistered experiments n=122/200/200, transfer hypothesis
- What it does: Task-irrelevant sounds sped visual search proportional to semantic relatedness to target, not only exact matches.
- ProofCut application: SFX selector semantic relatedness score (category counts), place best-related at object-find moment; gate generic whoosh where diegetic exists.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Looming pre-reveal cue: rising intensity sustains attention to the reveal point
- Category: sound design attention
- Source: Glatz & Chuang, Scientific Reports 2019, https://pmc.ncbi.nlm.nih.gov/articles/PMC6345893/ , found 2026-12-23; dual-task 500ms cues Exp.1 n≈15, transfer hypothesis
- What it does: Cue benefit peak 250ms, static/receding lost by 500ms, rising-intensity kept it independent final loudness; simultaneous cue+target no benefit.
- ProofCut application: Rising cue 250–500ms before reveal aimed at reveal point, rationed peaks; gate impact-only main reveal no anticipatory cue.
- Effort: S · Priority: medium · Status: new

### Peer laughter only: spontaneous and in-group, never generic canned
- Category: comedy sound
- Source: Platow et al. 2005, https://psycnet.apa.org/record/2005-09539-010 and Cai et al. 2019 via https://www.smithsonianmag.com/smart-news/ha-ha-study-shows-laugh-tracks-make-dad-jokes-funnier-180972718/ , found 2026-12-23; 72 adults 40 weak jokes, transfer hypothesis
- What it does: Added laughter raised funniness, spontaneous > posed; canned only worked when laughers believed in-group.
- ProofCut application: Laugh stem tagged spontaneity+audience match before placement, generic laugh-track blocked, reserve weaker beats; licence recorded.
- Effort: M · Priority: medium · Status: new

### Humour strength × claim relevance budget
- Category: comedy advertising memory
- Source: Krishnan & Chakravarti, Journal of Consumer Psychology 2003, https://citeseerx.ist.psu.edu/document?doi=af4ca710739230d281882125a9acedec2affca03&repid=rep1&type=pdf , found 2026-12-23; 2 incidental-exposure ad studies, transfer hypothesis
- What it does: Low-relevance humour claim memory inverted-U (moderate best); strong humour relevant to claim improved claim memory.
- ProofCut application: Joke audit strength×claim-relevance; strong+irrelevant near claim flagged soften/rewrite punchline carries claim; funniest beat about thing sold.
- Effort: S · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Hook concreteness optimum: middle, not maximum gap
- Category: hooks curiosity
- Source: Aubin Le Quéré & Matias, Scientific Reports 2025 via https://neur.ro/en/clickbait/ , found 2026-12-23; meta-analysis 8,977 Upworthy A/B tests, small effects, transfer hypothesis
- What it does: CTR curvilinear in concreteness: very vague set most concrete won, very concrete set vaguest won, mid differences null.
- ProofCut application: Hook concreteness lint push middle band, flag pure-tease and full-summary extremes, emit vaguer+more-concrete variants at extremes.
- Effort: M · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Positive-valence gap + payoff that beats the promise
- Category: hooks curiosity payoff
- Source: Marvin & Shohamy, JEP:General 2016, https://pubmed.ncbi.nlm.nih.gov/26783880/ , found 2026-12-23; trivia curiosity paradigm n not in abstract, transfer hypothesis
- What it does: Positive-valence information raised curiosity and memory asymmetrically; memory driven by information prediction error expected vs received.
- ProofCut application: Frame withheld answer as gain where honest; payoff contains element beyond hook promise; gate payoff merely equals hook on curiosity formats.
- Effort: S · Priority: high · Status: built (23 Dec 2026, techniqueSweep20261223 + KB n=1/transfer hypothesis, advisory)

### Topic legibility for user-edited algorithm interests
- Category: platform mechanics Instagram
- Source: Instagram official, https://about.instagram.com/blog/blog/announcements/reels-algorithm-control , found 2026-12-23; official documentation, no effect sizes
- What it does: Your Algorithm topic summary add/remove, labels like From Running, unified topics Feed/Reels/Explore English.
- ProofCut application: One plain topic phrase spoken/shown early mirrored caption opening, series consistent label; gate topic not statable 2–4 ordinary words.
- Effort: S · Priority: medium · Status: new

## Sweep 2026-12-24 (34 new: 12 Instagram study/DIY/photo/fashion, 12 YouTube typography/colour/B-roll/ramp, 10 readings caption/attention/narrative; backlog 445 -> 479)

### Three-zone dense page with transparent-overlay updates
- Category: study/education explainer format
- Source: @lockinwithmac, Instagram, https://www.instagram.com/reel/Dg2Tv2rggXA/ , found 2026-12-24; 244,785 plays, 7,303 likes, 113 comments, n=1
- What it does: A high-scoring student talks to camera while showing her own notes: each page is split into three equal zones holding every key concept, with diagrams, comparison tables and flowcharts co-located on the same page instead of spread across a notebook; later additions go on transparent sticky overlays so the base page is never rewritten. The pitch is density you will actually revise, contrasted with a much larger pile of messy pages.
- ProofCut application: Knowledge Book + prompt rule for education/notes niches: one-topic-per-canvas layout with three labelled zones (concept / visual proof / comparison), diagram-or-table required in-frame, and an "overlay update" scene type where new information layers transparently over the frozen base frame rather than cutting to a fresh page. Lint: flag explainer scenes that state a concept with no co-located visual (diagram/table/flowchart) in the same scene.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Multi-voice vox-pop technique sampler
- Category: study/education format / retention
- Source: @oxford_uni, Instagram, https://www.instagram.com/reel/DYSMtxwI8_8/ , found 2026-12-24; 143,553 plays, 2,642 likes, 20 comments, n=1
- What it does: An interviewer asks many students the same question outdoors against a recognisable institutional backdrop; each person contributes exactly one revision technique in a few seconds (distance from home, timed intervals, presenting aloud, flashcards, mind maps, wall notes), with big keyword captions popping per speaker. No single expert carries the reel; variety itself is the retention engine.
- ProofCut application: Auto-selection format for education/career niches: same-question sampler template — one claim per speaker, hard cut on speaker change, keyword caption per claim, location/backdrop as authority cue. Gate: reject sampler cuts where one speaker holds two claims or a segment runs long enough to become a lecture; prompt rule to script N one-line answers instead of one long answer when the goal is breadth/saveability. Creator-supplied clips only; licence recorded per clip.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Hidden-object reveal experiment
- Category: education explainer / hook
- Source: @playtolabs, Instagram, https://www.instagram.com/reel/DN5XEfTCv_s/ , found 2026-12-24; 112,612 likes, 77 comments, n=1
- What it does: A coin sits invisible in muddy water; a hand lowers a water-filled transparent bag and the coin suddenly becomes visible, then the principle (refraction) is named. The visual impossibility comes first, the explanation second, and the "magic trick" framing is explicitly reframed as physics.
- ProofCut application: Knowledge Book hook pattern for science/education: invisible → intervention → visible → name-the-principle, in that order. Prompt rule: open on the state where the subject cannot be seen, withhold the term until after the reveal. Lint: flag explainer scripts that name the principle before any visible state change. Stock/demo footage licence must be recorded; never imply a sourced clip is the creator's own experiment.
- Effort: S · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Misconception correction with control-medium contrast
- Category: education explainer structure
- Source: @vt.physics, Instagram, https://www.instagram.com/reel/DRyzeOEgqmj/ , found 2026-12-24; 32,217 likes, 40 comments, n=1
- What it does: Dry ice inside slime inflates it and releases white fog; the narration corrects what viewers assume the fog is (the gas itself is invisible; the mist is condensed water), then repeats the setup in oil, where no fog forms because there is almost no water — the second medium acts as a control that proves the correction.
- ProofCut application: Prompt-rule structure for myth/correction explainers: effect → wrong assumption named → true mechanism → control variant where the effect disappears. Lint/gate: a correction claim with no contrast/control beat is flagged as assertion-only. Applies beyond science (finance, fitness, tech myths) wherever a counter-case can be shown.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Persistent colour-binding for paired variables
- Category: education explainer / visual grammar
- Source: @mrs.b.tv, Instagram, https://www.instagram.com/reel/DfAqma3Bc7V/ , found 2026-12-24; 4,473 likes, 17 comments, n=1
- What it does: Two flasks, one with cold blue water and one with hot red water, make density/convection visible; each variable keeps its colour for the whole demonstration so the viewer tracks "which is which" by colour alone while the liquids move and mix.
- ProofCut application: Lint rule for any two-variable explainer (spend vs save, before vs after, option A vs B): assign each variable a fixed colour at outline and never swap it across scenes, captions or graphics; flag mid-reel colour swaps automatically from the scene spec. Knowledge Book entry distinct from one-off colour-coded labels: the binding must persist for the full duration.
- Effort: S · Priority: medium · Status: new

### Tape-line previsualisation and utility concealment reveal
- Category: DIY/home transformation format
- Source: @frills_and_drills, Instagram, https://www.instagram.com/reel/DZ8ok4tg7rI/ , found 2026-12-24; 15,064,001 plays, 799,188 likes, 4,972 comments, n=1
- What it does: A cluttered pantry becomes a custom library-ladder space; the build is shown as taped layout lines on bare walls first, then shelving, doors, trim, lighting and hardware, including hiding an exposed electrical panel behind a tall framed canvas. The before/after contrast bookends a legible step ledger.
- ProofCut application: DIY/home template additions: (1) previsualisation beat — outline/tape/blueprint overlay on the empty space before building, so viewers can predict the result; (2) concealment beat — one ugly-but-necessary element deliberately hidden, shown before hiding. Prompt rule: transformation scripts need both beats or an explicit waiver; auto-select layout-line clips ahead of assembly clips.
- Effort: M · Priority: medium · Status: new

### Additive-layer illusion with same-colour merge
- Category: DIY/home hack format
- Source: @lonefoxhome, Instagram, https://www.instagram.com/reel/DQKSnQIDxAK/ , found 2026-12-24; 1,950,200 plays, 12,574 likes, 99 comments, n=1
- What it does: Opens on a split before/after, then shows one added trim piece on top of a cheap short baseboard; painting both pieces the same colour makes two cheap parts read as one tall expensive moulding, followed by the same result in several rooms.
- ProofCut application: Knowledge Book "one additive step" hack structure: split-screen proof in frame 1 → single added layer → colour-match merge → multi-room/multi-case proof montage. Prompt rule for DIY/product niches: prefer hacks where the upgrade is additive and the seam is hidden by colour/material matching; gate flags hack scripts needing demolition/replacement when an additive version exists in the brief.
- Effort: S · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Built-in illusion via wall-colour back panel and backlight
- Category: DIY/home styling visual
- Source: @themarklandhome, Instagram, https://www.instagram.com/reel/DVZNB0TjVWe/ , found 2026-12-24; 262,759 plays, 3,942 likes, 17 comments, n=1
- What it does: A flat-pack shelf is assembled in a hallway, its back painted to match the wall so it reads as built-in joinery, LED strips added behind shelves for a warm glow, then styled with frames, books and objects. The reel opens by quoting the dismissive assumption about the product and then disproving it visually.
- ProofCut application: Visual-grammar entry for home/product reels: background-match (subject backing = wall colour) + backlight rim = "built-in/premium" read; auto-selection prefers clips with a visible glow edge for the reveal scene. Prompt rule: quoted-objection opener allowed only when the rest of the reel is visual disproof, not argument.
- Effort: M · Priority: medium · Status: new

### Time-boxed full-build promise with functional proof
- Category: DIY/home format / retention
- Source: @kastjenaardemuur, Instagram, https://www.instagram.com/reel/DSDWDopiOb3/ , found 2026-12-24; 3,977 likes, 212 comments, n=1
- What it does: Three flat-pack cabinets become one unified sideboard inside a stated 25-second runtime, with the opening title naming the hack and the time box; the payoff stresses that every door actually opens — function, not just looks, is the proof.
- ProofCut application: Template rule: state the runtime/build-time box in the opening title and honour it; end on a functional proof beat (doors open, drawer slides, load test) rather than a static beauty shot. Lint: flag transformation reels whose final scene is beauty-only with no function test, and titles promising a time box the edit exceeds.
- Effort: S · Priority: medium · Status: new

### Three-movement cinematic B-roll on a mundane subject
- Category: videography tips / B-roll grammar
- Source: @photoknack.in, Instagram, https://www.instagram.com/reel/DV8e3RWiETt/ , found 2026-12-24; 161,256 likes, 215 comments, n=1
- What it does: Three named phone camera movements — push forward with slight rotation, curved pan keeping the subject centred, and a small foreground-element reveal — are demonstrated on an ordinary subject (flowers) to show movement, not gear or location, creates the cinematic feel.
- ProofCut application: Auto-selection movement taxonomy for sourced/creator B-roll: tag clips push-rotate / curved-pan-centred / foreground-reveal and sequence one of each before repeating a movement; gate flags three consecutive same-movement B-roll scenes. Capture-guidance prompt for creators shooting their own material: mundane subject + named movement beats exotic location + static shot.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Settings-recipe card synced to screen-recorded capture
- Category: photography tips format
- Source: @guruji__clicks, Instagram, https://www.instagram.com/reel/DYCaZ_Ihx7T/ , found 2026-12-24; 14,585 likes, 28 comments, n=1
- What it does: A screen-recorded phone Pro-mode session starts from a blurry view of a plant tendril; exact settings (ISO, shutter, focus, white balance) are published as a recipe in the caption, and the result is a sharp close-up. The settings are the saveable payload.
- ProofCut application: Photography/tech template: blurry/problem frame → screen-recorded adjustment → result, with a settings-recipe card (exact values) as the end/save frame and mirrored in the caption. Lint: tip reels claiming a camera result must carry the exact settings used, not adjectives; flag missing values before approval.
- Effort: S · Priority: medium · Status: new

### One-garment three-looks preview grid with numbered vote
- Category: fashion styling format
- Source: @heyitsmeghali, Instagram, https://www.instagram.com/reel/DanG-rTMFuj/ , found 2026-12-24; 169 likes, 15 comments, n=1
- What it does: One handloom saree is styled three ways for different moods/occasions; the opening shows a labelled preview grid of the looks, each look then gets its own segment, and the caption asks viewers to vote 1, 2 or 3. The constant garment makes the styling differences legible.
- ProofCut application: Fashion template: constant-item constraint (same garment/product, N contexts), opening preview grid with numbered labels that match segment order, closing numbered vote CTA. Lint: preview-grid numbers must match segment numbers and the vote options; flag styling reels where the "same item" quietly changes. Applies to one-product-many-uses niches beyond fashion.
- Effort: S · Priority: medium · Status: new

### Genre-matched font personality router
- Category: caption typography
- Source: Abhay PS Rajawat, YouTube, https://www.youtube.com/watch?v=Ip4iE8-nFzE , found 2026-12-24; 560,384 views, 27,792 likes, 8m40s, watched via Gemini, n=1
- What it does: Font anatomy is matched to genre/emotion rather than picked by taste: clean neutral sans for education/information, soft rounded sans for friendly talking-head, heavy condensed/display for short-form impact, elegant serif for cinematic/emotional, playful display for gaming/entertainment. Within a video, cap at 1–2 families and build hierarchy from weight contrast (bold header / regular body / light subtext) inside one family. Creator claim that right typography makes phone footage feel premium is undemonstrated.
- ProofCut application: KB font-personality table keyed by niche+goal (finance/education → neutral sans; fitness/comedy → heavy display; storytelling → serif accents) driving automatic caption/title font selection, user override preserved; lint flags >2 families per reel and weight-flat hierarchy. Distinct from existing type-scale (sizes) and two-font hierarchy entries: this routes *which* family by genre. Font files must be licence-checked (OFL/licensed only) before bundling; record licence per family.
- Effort: S · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Tracking-as-tempo: letter-spacing controls reading speed
- Category: caption typography
- Source: Abhay PS Rajawat, YouTube, https://www.youtube.com/watch?v=Ip4iE8-nFzE , found 2026-12-24; 560,384 views, 27,792 likes, 8m40s, watched via Gemini, n=1
- What it does: Letter-spacing is treated as a pacing dial, not decoration: wide tracking on thin weights reads calm/cinematic and slows the eye; tightened tracking on fast captions/high-energy shorts accelerates reading. Alignment follows the same logic — left-aligned for instructional multi-line text, centre only for single-line captions or emotional beats.
- ProofCut application: Caption renderer derives tracking from scene energy/goal (calm explainer → slight positive tracking + left align for label blocks; high-energy hook/list → tight tracking, centred single line); lint warns when wide tracking is paired with high CPS or tight tracking with reflective beats. Prompt rule: state intended reading tempo per scene before styling text. No licence issue (parameter rule).
- Effort: S · Priority: medium · Status: new

### HSL qualifier skin isolation with matte-finesse edge denoise
- Category: color grading
- Source: Joris Hermans, YouTube, https://www.youtube.com/watch?v=VUZcVuLx57A , found 2026-12-24; 287,579 views, 7,066 likes, 39s, watched via Gemini, n=1
- What it does: Skin is isolated as a secondary correction: sample the face with an HSL qualifier picker, inspect the mask in highlight view, add further skin tones with the plus-picker, bound the selection with hue/saturation/luminance range sliders, then denoise the matte edges so the selection boundary does not look jagged or noisy before adjusting skin colour separately from the rest of frame. Creator claim of perfect skin every time is undemonstrated.
- ProofCut application: Delta over existing vertical colour workflow (which protects skin globally): implement skin as an explicit masked secondary — face-region HSL range selection, edge feather/denoise on the matte, then skin-only hue/saturation trim; QA renders mask-edge check (halo/fringing around jaw/hair) before approval. Auto-apply on talking-head/fitness niches; skip when no face detected. No licence issue (own implementation).
- Effort: M · Priority: medium · Status: new

### HSV-space saturation: boost purity without clipping skin
- Category: color grading
- Source: Kyle Meshna, YouTube, https://www.youtube.com/watch?v=tx3sPoHWs-M , found 2026-12-24; 560,929 views, 17,940 likes, 20s, watched via Gemini, n=1
- What it does: Instead of the global saturation slider, the correction node is switched to HSV colour space and only the saturation channel (the green channel control in that space) is raised. The claim is that a plain saturation slider pushes all values linearly toward clipping and unnatural skin, while HSV-space adjustment raises colour purity more cleanly. "Gatekept pro trick" framing is creator marketing, undemonstrated.
- ProofCut application: Grade pipeline saturation step implemented in HSV/HSL space with a capped purity gain and skin-hue exclusion, replacing naive RGB saturation multiplication; lint compares pre/post clipped-pixel fraction and skin saturation delta, flagging grades that gain colour by clipping. KB entry n=1; validate on ProofCut's own panel before claiming superiority.
- Effort: S · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Hero grade batch propagation with replace-guard
- Category: color grading
- Source: Daniel Batal, YouTube, https://www.youtube.com/watch?v=Mk6peo7W0Yc , found 2026-12-24; 1,847,785 views, 61,173 likes, 29s, watched via Gemini, n=1
- What it does: One clip is graded as the reference, a range of target clips is multi-selected, and the reference grade (full node stack) is applied to all of them in one action, with an explicit replace-existing-grades confirmation so prior per-clip work is not silently destroyed.
- ProofCut application: Batch mode treats grade as a single versioned object: grade the hero clip, propagate to the scene/lighting group (extends existing match-hero entry from matching to managed propagation), keep per-clip trim layer separate so re-propagation never wipes local fixes, and require human confirmation before replacing divergent grades — mirroring the replace-guard. Lint lists clips whose grade version lags the hero. No licence issue.
- Effort: M · Priority: medium · Status: new

### Master-shot baseline + overlapping-action handles for match-on-action
- Category: B-roll coverage / shot sequencing
- Source: BBC Fresh, YouTube, https://www.youtube.com/watch?v=gJm5wtscceg , found 2026-12-24; 35,584 views, 411 likes, 3m47s, watched via Gemini, n=1
- What it does: Coverage is shot so the edit can cut mid-action: first a continuous wide master of the whole action as orientation/safety net, then tighter angles repeating the same key movements with identical subject positioning and spare action recorded before and after the main movement, so wide-to-tight cuts land on the same phase of motion. Cutaway inserts are captured separately as flexible cover for pacing problems.
- ProofCut application: Sourcing/selection rule for B-roll and user footage: prefer clips with action handles (usable motion before/after the peak) and matching action phase across scale changes; planner pairs wide master + tight repeat of same action for match-on-action cuts, lint flags scale-change cuts where motion phase mismatches. Capture checklist for Upload-to-Reel: shoot master first, repeat action tight. Stock/clip licence recorded per asset, unknown = labelled.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Tonal B-roll intent: angle, height, movement and frame rate encode mood
- Category: B-roll coverage / shot sequencing
- Source: StudioBinder, YouTube, https://www.youtube.com/watch?v=MJnT1TwQFdU , found 2026-12-24; 931,801 views, 24,603 likes, 7m46s, watched via Gemini, n=1
- What it does: B-roll is planned per script line with camera height, lens, movement and frame rate chosen for tone, not coverage alone — the same location and line read ominous from a low ground-level dolly-in and peaceful from an eye-level wide tilt with flare. Supporting craft: shallow depth of field to suppress background clutter, 60/120fps overcranking so one second of action becomes several seconds of usable slow footage.
- ProofCut application: B-roll auto-selection scores candidates on tonal attributes (angle/height, movement direction, depth of field, native fps) against scene emotion tags, not just subject keywords; prompt asks for intended tone per beat before sourcing. Lint flags tone-contradicting inserts (e.g. bright flare wide under a warning beat). Extends nine-shot diversity gate from scale variety to tone fit. Licence honesty per sourced clip.
- Effort: M · Priority: medium · Status: new

### Shot-scale progression ladder, reversed for drama
- Category: editing rhythm / shot sequencing
- Source: Joey Edits, YouTube, https://www.youtube.com/watch?v=YLzbwWumNe0 , found 2026-12-24; 67,716 views, 1,761 likes, 6m39s, watched via Gemini, n=1
- What it does: Sequences are ordered by shot scale — wide establishes environment, medium carries character-in-context, close-up delivers detail/emotion — and the ladder is deliberately reversed (close-up to wide) when a dramatic reveal is wanted instead of orientation. Cutting on action (trim mid-motion, resume same movement in next shot) hides the joins. Creator's course promotion excluded.
- ProofCut application: Sequence planner assigns each scene a scale-ladder direction (inward for explanation/focus, outward for reveal/payoff) and orders sourced B-roll accordingly; lint flags random scale oscillation with no ladder intent and same-scale runs. Distinct from coverage-diversity gate: this is ordering grammar, not inventory. No licence issue beyond sourced-clip labelling.
- Effort: S · Priority: medium · Status: new

### Bezier handle length as ramp-duration control (no step speed changes)
- Category: speed-ramping / time remapping
- Source: Daniel Batal, YouTube, https://www.youtube.com/watch?v=s6q0UWJrPSQ , found 2026-12-24; 765,802 views, 32,692 likes, 2m54s, watched via Gemini, n=1
- What it does: Speed points bracket the ramped section, then the retime curve is edited directly: ease-in/out on both keyframes, horizontal Bezier handles dragged outward to lengthen the acceleration/deceleration, curve height sets peak speed, extra points added for multi-phase ramps. The point is eliminating brick-wall jumps between slow and fast footage by making ramp duration an explicit, visible parameter.
- ProofCut application: Renderer speed-ramp spec stores curve + minimum ramp-in/out duration (frames) as first-class parameters; lint rejects step-function speed changes and ramps shorter than a floor relative to peak-speed delta. Prompt rule: name ramp duration and peak speed per ramp, never just "speed up here". Complements existing fps/optical-flow quality gate. No licence issue.
- Effort: M · Priority: medium · Status: new

### Keyframed directional motion blur synced to ramp peak
- Category: speed-ramping / time remapping
- Source: Justin Serran, YouTube, https://www.youtube.com/watch?v=U2TukFGyqew , found 2026-12-24; 277,656 views, 6,087 likes, 4m52s, watched via Gemini, n=1
- What it does: Because the editor adds no motion blur to time-remapped footage, a directional blur layer is placed over the ramp, aligned to the movement direction, and its blur length is keyframed from zero up to a peak value at maximum ramp speed and back to zero as the ramp ends, simulating the blur a real fast pan would produce.
- ProofCut application: Auto-apply motion-blur envelope derived from the speed curve (blur ∝ instantaneous speed, direction from dominant motion vector) on every ramp above a speed threshold; lint flags high-speed segments with zero blur (strobe look) and blur persisting into normal-speed holds. KB n=1; tune peak blur on panel renders. No licence issue.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Ramp-across-the-cut whip transition
- Category: speed-ramping / editing rhythm
- Source: Justin Serran, YouTube, https://www.youtube.com/watch?v=U2TukFGyqew , found 2026-12-24; 277,656 views, 6,087 likes, 4m52s, watched via Gemini, n=1
- What it does: A transition is built from two half-ramps: the outgoing clip ramps sharply up in its final frames, the incoming clip starts at high speed and ramps down to normal just after the cut, empty frames are ripple-deleted, and a directional blur layer spans the seam so velocity and blur match across the join, reading as one whip movement between scenes.
- ProofCut application: Transition preset in auto-selection for location/time jumps in travel, fitness and product reels: paired ramp-out/ramp-in with matched peak speed and blur across seam; lint checks peak-speed continuity across the cut and that neither side holds high speed long enough to lose the subject. Human approval preview shows seam frames. No licence issue beyond clip rights.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Beat-fit nest: fit ramped clip to beat interval without distorting its curve
- Category: speed-ramping / editing rhythm
- Source: Umar [🌟], YouTube, https://www.youtube.com/watch?v=ZYIlUR1xeVA , found 2026-12-24; 131,685 views, 3,054 likes, 3m1s, watched via Gemini, n=1
- What it does: Beat hits are marked on the audio first; each clip gets a fast–slow–fast ("bullet") speed curve, then the ramped clip is nested/compound-wrapped and its overall standard speed is scaled (e.g. 1.4x) until its end snaps exactly to the next beat marker — fitting duration to the beat grid without reshaping the internal ramp curve. Under-length clips are fixed by pulling curve points outward uniformly. "Most used ramp in car edits" is a creator claim, undemonstrated.
- ProofCut application: Two-stage timing solver: author ramp curve for feel, then uniform time-scale the wrapped clip to land on beat/section boundaries, preserving curve shape; lint verifies end-on-beat within a frame tolerance and caps the uniform scale so slow-mo sections stay readable. Directly serves beat-grid budgeting already in backlog. No licence issue; BGM rights handled separately.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Lexical-load caption timing: long/rare content words cost fixations, function words are skipped
- Category: caption reading-speed science
- Source: Krejtz, Szarkowska & Łogińska, Journal of Deaf Studies and Deaf Education (2016), https://pmc.ncbi.nlm.nih.gov/articles/PMC4886319/ , found 2026-12-24; eye-tracking, 39 deaf + 27 hard-of-hearing + 56 hearing Polish viewers, Polish subtitles on English/Polish video; transfer hypothesis
- What it does: Longer content words drew more and longer fixations than function words and short content words; the paper's review notes fixation probability also rises with word length and falls with word frequency and contextual predictability. A flat characters-per-second budget therefore under-prices captions dense in long, rare, unpredictable words (names, numbers, jargon) and over-prices predictable filler.
- ProofCut application: Caption duration estimator weights each word by length + a frequency list + content/function class, not CPS alone; flag cues whose lexical load exceeds budget even when CPS passes, and suggest splitting at the heavy word, pre-teaching the term on screen earlier, or extending dwell. Numbers/proper nouns get a fixed surcharge. Unit-testable scoring function.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Conditional redundancy: verbatim captions can split visual attention during dense demos
- Category: caption legibility / multimedia learning
- Source: Mayer, Heiser & Lonn, Journal of Educational Psychology (2001), https://psycnet.apa.org/doi/10.1037/0022-0663.93.1.187 , found 2026-12-24; 4 experiments, college students, narrated animation; transfer hypothesis
- What it does: Adding on-screen text that summarised or duplicated narration worsened retention and transfer versus narration + animation alone, consistent with split visual attention between text and picture. This does not argue against captions for muted/accessibility viewing; it argues the cost appears when the picture itself must be inspected.
- ProofCut application: Visual-complexity score per scene (diagram, screen demo, chart, multi-object action) routes caption style: talking-head/simple B-roll keeps full burned captions; dense-demo scenes default to short keyword labels near the referent plus a full accessible sidecar/verbatim track, never deleting the accessible track. Gate warns when full verbatim captions overlay a high-complexity scene with sound assumed on. User override preserved.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Letter-spacing only with matched word-spacing, never tracking alone
- Category: typography / crowding
- Source: Galliussi et al., Annals of Dyslexia (2020), https://pmc.ncbi.nlm.nih.gov/articles/PMC7188700/ , found 2026-12-24; 64 children with dyslexia + 64 controls, each read 8 equivalent texts aloud, letterform × inter-letter × inter-word spacing factorial; transfer hypothesis
- What it does: Dyslexia-friendly letterforms alone showed no effect; increasing inter-letter spacing without a matching inter-word increase impaired reading speed. Spacing is a ratio between within-word and between-word gaps, not a single tracking slider.
- ProofCut application: Caption/title style presets that raise letter-spacing must scale word-spacing proportionally (lint: word-gap / letter-gap ratio stays within a tunable band); reject presets that only add tracking. Also stops the engine recommending special letterforms as a legibility fix.
- Effort: S · Priority: medium · Status: new

### Font-weight floor depends on render/compression quality, bold is not always better
- Category: typography / glance legibility
- Source: Dobres, Reimer & Chahine, AutomotiveUI / ACM (2016), https://dl.acm.org/doi/10.1145/3003715.3005454 , found 2026-12-24; 4 font weights × optimal vs suboptimal rendering, glance-legibility threshold task; sample size not stated in abstract; transfer hypothesis
- What it does: Under suboptimal rendering the lightest weight degraded markedly; under optimal rendering lighter weights were actually more legible than heavier ones. Weight optimum flips with rendering quality, so a single house weight cannot be right for both clean masters and heavily compressed platform copies.
- ProofCut application: After export-compression simulation (downscale + re-encode preview), lint small text for effective stroke width in pixels; raise weight/size only for text that falls below the floor in the compressed preview, and cap extreme bold for large clean titles. Checkable on rendered frames.
- Effort: M · Priority: medium · Status: new

### Focal basic-colour coding: category prototypes are remembered, boundary hues drift
- Category: colour perception / memory
- Source: Basic color categories structure color memory around their focal colors, openRxiv preprint (2026), https://reader.openrxivlabs.org/content/10.64898/2026.12.05.771553v1 , found 2026-12-24; 3 experiments, 10 male observers aged 22–24, 424 OSA colour chips, 30s delay; preprint, small n, transfer hypothesis
- What it does: Remembered colours stayed within their basic colour category and drifted toward the category's focal (best-example) colour; boundary colours were unstable. Colour codes built on in-between hues (teal-vs-blue-green type distinctions) are therefore fragile in memory even if distinguishable on screen.
- ProofCut application: For series/category colour coding (list items, teams, verdicts), palette lint maps each coding colour to a basic colour name and flags pairs that share a name or sit near a boundary; prefer focal red/blue/green/yellow-type anchors plus a redundant label/icon. Advisory only, brand colours exempt with warning.
- Effort: S · Priority: low · Status: new

### Attentional-blink spacing: second must-notice beat 200–500ms after the first gets missed
- Category: motion / visual attention timing
- Source: Dux & Marois, Attention, Perception & Psychophysics review (2009), https://pmc.ncbi.nlm.nih.gov/articles/PMC2915904/ , found 2026-12-24; review of rapid-serial-visual-presentation experiments, ~100ms/item streams; transfer hypothesis
- What it does: Reporting a second target is impaired when it follows a first attended target by roughly 200–500ms, because selection/encoding of the first occupies capacity-limited attention; immediately-adjacent items can be spared by being encoded as one episode. Two separate payoffs stacked a beat apart risk the second not registering.
- ProofCut application: Timeline lint over tagged must-notice events (number reveal, punchline visual, CTA, key label): flag pairs separated by 200–500ms with distracting material between; suggest binding them into one composite frame, moving the second past ~600ms, or repeating it. Distinct from pattern-interrupt cadence, which counts changes rather than target-to-target lag.
- Effort: S · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Pointing beats gaze: hand/arrow cue out-pulls eye direction at short cue-target lags
- Category: visual attention / social cueing
- Source: Zhao et al., Acta Psychologica (2026), https://pubmed.ncbi.nlm.nih.gov/43068563/ , found 2026-12-24; 2 spatial-cueing experiments, N=44 and N=43, cue-target intervals 200ms and 600ms; transfer hypothesis
- What it does: When gaze and pointing conflicted, targets on the pointing side were located faster at a 200ms interval; pointing cueing was stronger than gaze cueing overall, with the advantage clearest at the short interval. Looking at the thing is a weaker pointer than pointing at it when time is tight.
- ProofCut application: Reveal grammar for product/detail/chart beats: creator hand point, cursor, or animated arrow lands on the target ~200ms before the label/payoff appears; lint flags reveals cued only by gaze/head turn in fast cuts. Never let gaze and point disagree in the same frame.
- Effort: S · Priority: medium · Status: new

### Causal-consequence memory: give the key claim a visible consequence, not just setup
- Category: narrative structure / event cognition
- Source: Parra & Radvansky, Memory & Cognition (2026), https://pmc.ncbi.nlm.nih.gov/articles/PMC13773927/ , found 2026-12-24; reanalysis of 3 prior narrative/novel memory datasets, causal networks coded per event; transfer hypothesis
- What it does: Memory for a narrative event was driven much more by how many later events it caused than by how many earlier events set it up or by serial position, consistent with each consequence reactivating the earlier event. Event-boundary information was also remembered better in one reanalysis, especially with more dimension shifts, though not every shift helped.
- ProofCut application: Script graph lint: tag the one claim/number the reel wants remembered and require at least one (ideally two) later beats that visibly happen because of it (result, callback, changed behaviour), not only antecedent explanation before it. Place the claim near an event boundary (goal/place/action shift) with a re-anchor label after the shift.
- Effort: M · Priority: high · Status: built (24 Dec 2026, techniqueSweep20261224 + KB n=1/transfer hypothesis, advisory)

### Discourse-order picker: suspense, curiosity and surprise are different event orders
- Category: narrative structure
- Source: Hoeken & van Vliet, Poetics (2000), https://www.researchgate.net/publication/222121244_Suspense_curiosity_and_surprise_How_discourse_structure_influences_the_affective_and_cognitive_processing_of_a_story , found 2026-12-24; experiment, n=91 readers, versions of one professional-author story manipulating event order; transfer hypothesis
- What it does: Postponing the outcome evokes suspense, presenting the outcome before its causes evokes curiosity, and omitting a key event so a later event is unexpected evokes surprise; suspense persisted even when readers knew the ending, and the surprising event improved representation of earlier events. Outcome-first hooks therefore do not kill tension, they switch its type.
- ProofCut application: Script template declares one mode and lints order against it: suspense = initiating event early, outcome last; curiosity = outcome/result first, causes after; surprise = one causal event deliberately withheld, revealed late, with earlier beats re-readable in its light. Flag scripts that claim suspense but reveal outcome in the hook with no curiosity structure after.
- Effort: S · Priority: medium · Status: new

### Comment prompt form: explicit readable question plus invitation, short post
- Category: comment behaviour
- Source: Rooderkerk & Pauwels, Marketing Science Institute Working Paper 11-116 (2011), http://thearf-org-unified-admin.s3.amazonaws.com/MSI/2020/06/MSI_Report_11-1163.pdf , found 2026-12-24; observational count models, 316 LinkedIn professional-group threads; transfer hypothesis
- What it does: Threads phrased explicitly as a question and explicitly encouraging response drew more comments; readability helped, post length hurt, and practical-utility and controversial topics drew more comments, while ambiguity, emotionality and jargon showed no substantial effect. Observational, professional-forum context.
- ProofCut application: Comment-CTA lint: prompt must be a real interrogative, answerable from viewer experience in one line, paired with an explicit invitation, and kept short/readable in caption + pinned comment; practical-utility topics get the question tied to the viewer's own case. Controversy only within truth gate, never manufactured. Distinct from binary-poll and pick-a-side formats already in backlog.
- Effort: S · Priority: medium · Status: new

## Sweep 2026-12-25 (35 new: 12 Instagram gaming/dance/street-food/cleaning, 12 YouTube ASMR/unboxing/documentary/animation, 11 readings intelligibility/accessibility/memory/credibility; backlog 479 -> 514)

### Reaction-anchor compilation: facecam constant, gameplay variable
- Category: gaming/stream clips / compilation structure
- Source: @nachojerma420, Instagram, https://www.instagram.com/reel/DTtuFHajzPb/ , found 2026-12-25; 597,971 plays, 96,057 likes, 536 comments, 60s, n=1
- What it does: Persistent split-screen with gameplay on one side and the streamer's facecam on the other, cutting rapidly across unrelated games and sessions. The face is the continuity; each clip is chosen for an extreme reaction peak, framed self-deprecatingly as reputation-damaging, so mundane gameplay becomes funny through disproportionate expression alone.
- ProofCut application: Stream-clip auto-selection scores candidate moments by facecam expression intensity/change first and gameplay event second; compilation template locks facecam position/size across cuts while gameplay swaps, cuts on reaction peak rather than game outcome. Gate: fan-compilation footage is licence-unknown, source recorded, never presented as buyer's own; only auto-apply to footage the buyer owns or has rights to.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Chat message shown before the reaction it causes
- Category: gaming/stream clips / trigger-payoff ordering
- Source: @r3dxvelvet, Instagram, https://www.instagram.com/reel/DgX19YPIp7n/ , found 2026-12-25; 78,399 plays, 6,140 likes, 45 comments, 18s, n=1
- What it does: The clip is built around the streamer reading a first-time viewer's chat message aloud; the audience hears/sees the trigger first, then watches her response, so the reaction is legible without any gameplay context.
- ProofCut application: For stream/podcast clip mining, detect a readable chat/comment/alert trigger in frame or transcript and require it to appear (original overlay kept, or a clean recreated chip) before the reaction beat; lint flags reaction clips whose cause is never shown. Prompt rule: name the trigger in the hook line, payoff is the response, not the game.
- Effort: S · Priority: medium · Status: new

### Donation alert as mid-match pattern interrupt
- Category: gaming/stream clips / interruption structure
- Source: @aloisnlclips, Instagram, https://www.instagram.com/reel/DMGjD1koKwl/ , found 2026-12-25; 192,568 plays, 15,195 likes, 22 comments, n=1
- What it does: A large donation notification lands during live ranked play; the clip's tension is the collision between needing to keep playing and reacting to the alert, with the amount supplying instant stakes.
- ProofCut application: Clip-mining signal: alert/notification events (donation, subscriber, raid, chat spike) timestamped against gameplay intensity; auto-select moments where an alert interrupts a high-focus task, keep the alert graphic and amount visible, and cut on the divided-attention beat. Knowledge Book entry for stream niches; never fabricate alerts or amounts in generated overlays.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Overlay names the off-screen editor's stakes, not the gameplay
- Category: gaming/stream clips / meta overlay hook
- Source: @jynxzituah, Instagram, https://www.instagram.com/reel/DFDM_MRIY_o/ , found 2026-12-25; 36,260 plays, 1,402 likes, 5 comments, n=1
- What it does: The persistent on-screen text jokes that the editor's pay depends on this clip, shifting the stakes from the match to a named off-screen person and making the editing itself part of the comedy.
- ProofCut application: Hook-overlay generator for creator/team niches: one variant names a real off-screen stakeholder (editor, cameraman, partner) and a concrete consequence, instead of describing the action. Truth gate: only when that person/arrangement is real and supplied by the buyer; never invent a named person or pay claim.
- Effort: S · Priority: medium · Status: new

### Character-select looks: colour-light identity per persona
- Category: dance/music performance / multi-look format
- Source: @jeamyblessed, Instagram, https://www.instagram.com/reel/DV_kRxaDdyp/ , found 2026-12-25; 526,517 plays, 33,787 likes, 1,330 comments, n=1
- What it does: Four dance/pose looks are presented as selectable characters, each bound to one colour shown in the room lighting, outfit accents and a matching colour marker on screen; the caption asks viewers to pick a favourite by colour. Distinct from the backlog's one-garment numbered-vote grid: here the garment changes and colour-light is the identity system.
- ProofCut application: Multi-look template auto-assigns each segment a focal colour and enforces it across lighting tint/grade, label chip and closing vote options, so segments are distinguishable muted and at thumbnail size. Lint: colour markers, segment order and vote options must match; flag looks whose lighting colour and label colour disagree.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Younger-self duet: archival take split against today's take
- Category: dance/music performance / progress proof
- Source: @alicia_chaely, Instagram, https://www.instagram.com/reel/DgKYVujt_Z6/ , found 2026-12-25; 25,432 plays, 1,047 likes, 3 comments, n=1
- What it does: The same choreography is performed side-by-side in split screen, one side filmed about a year earlier, labelled as a contest between past and present self with a who-wins question. Progress is proved by synchronisation rather than claimed.
- ProofCut application: Progress-format auto-selection for dance/fitness/skill niches: pair an archival clip with a new take of the same routine/task, align on beat/action landmarks, label each side with its date, and close with a pick-a-side prompt. Gate: dates must come from file metadata or buyer input, never invented; alignment drift beyond a threshold flags the pair as unusable.
- Effort: M · Priority: medium · Status: new

### Decorative-chaat showcase with exact-address save card
- Category: street-food/vendor / local discovery format
- Source: @whereissuchitr, Instagram, https://www.instagram.com/reel/DJUHgy7yoeW/ , found 2026-12-25; ~14,000 likes (rounded, social.search), 34 comments, plays not returned, n=1
- What it does: A Bhubaneswar vendor's chaat is built into a ring on the tawa and finished with striped vegetable garnish so the dish reads as decoration; narration sells the look, and the caption carries the stall's exact address plus a save-for-later prompt, turning the reel into a visit plan.
- ProofCut application: Local-food template: open on the finished decorated dish top-down, show the garnish/decoration steps as the visual payoff, end on a saveable location card (stall name, area, landmark) mirrored in the caption. Gate: address/landmark only from buyer-supplied or verified source data; no hygiene or taste claims generated from visuals alone.
- Effort: S · Priority: medium · Status: new

### One-continuous-peel skill proof, no cutaway
- Category: street-food/vendor / skill demonstration
- Source: @foodandstreett, Instagram, https://www.instagram.com/reel/DXwEvVzyvDm/ , found 2026-12-25; 122,856 plays, 1,448 likes, 2 comments, n=1
- What it does: A vendor peels a raw mango in a single unbroken spiral at his cart before slicing and seasoning it; the uncut peel is the proof of skill and the satisfying element, ahead of the finished chaat.
- ProofCut application: Skill-proof shot selection for food/craft niches: prefer the longest unbroken take of the skilled action, protect it from auto-trimming and speed-ramping in the edit plan, and place it before the finished-product shot. Lint flags edits that cut away mid-action in a clip tagged as skill proof.
- Effort: S · Priority: medium · Status: new

### Bare-hand heat handling as the spectacle beat
- Category: street-food/vendor / spectacle close-up
- Source: @megafoodie66, Instagram, https://www.instagram.com/reel/DMfRmEaS7Tz/ , found 2026-12-25; 76,569,351 plays, 436,611 likes, 980 comments, n=1
- What it does: A Bangkok vendor lifts steaming corn from the pot and strips husk and silk with bare hands in one close, fast sequence; the apparent heat-defying handling, not the finished snack, is the shareable moment.
- ProofCut application: Spectacle-beat detection for vendor/process footage: score close-ups where hands work against an obvious constraint (heat, speed, sharpness, weight) and auto-place the strongest as hook or mid-reel rehook with natural sound forward. Safety gate: present as observed skill only; prompts must never instruct buyers/viewers to imitate unsafe handling.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Single-colour restock: palette constraint as the format
- Category: satisfying cleaning/organisation / colour-constrained restock
- Source: @cleangior, Instagram, https://www.instagram.com/reel/Db8pV7EMLkN/ , found 2026-12-25; 389,912 plays, 9,497 likes, 24 comments, 12s, n=1
- What it does: Three laundry products in shades of one colour are decanted into clear vessels on a white counter with matching flowers; no speech or music, only pouring/handling sounds, ending on the coordinated set rotating together. The colour constraint, named on screen throughout, is the organising idea.
- ProofCut application: Organisation/restock template groups items by dominant colour and auto-selects a single-colour set when footage allows; grade and set-dressing prompts keep background neutral so the colour reads, final shot arrays the full set together. Lint: flag off-palette items entering a colour-constrained sequence.
- Effort: S · Priority: medium · Status: new

### Dirty-water dump as recurring proof beat
- Category: satisfying cleaning/organisation / waste-reveal proof
- Source: @messnomoore_, Instagram, https://www.instagram.com/reel/De-CEtOolW9/ , found 2026-12-25; 843,146 plays, 4,744 likes, 76 comments, 12s, n=1
- What it does: Carpet extraction is punctuated by pouring the tank of brown dirty water into a sink; the creator frames these dumps as the favourite part, and the volume/colour of waste proves how much dirt came out better than the carpet shot alone.
- ProofCut application: Cleaning/restoration edit grammar: treat the waste reveal (dirty water, filled dustbin, lint mass) as a required proof beat, place the first dump early as hook and repeat at each stage as a progress meter. Auto-selection prefers clear-container waste shots; lint flags cleaning reels with before/after but no waste/proof beat.
- Effort: S · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Grout grid: each finished line is a visible progress bar
- Category: satisfying cleaning/organisation / grid-progress structure
- Source: @hello_daisy001, Instagram, https://www.instagram.com/reel/DWsdbSSkm45/ , found 2026-12-25; 5,003,850 plays, 49,545 likes, 65 comments, n=1
- What it does: Top-down close-up of tile grout being scraped out and resealed line by line; the tile grid itself shows exactly how much is done versus remaining, so progress needs no counter or narration.
- ProofCut application: For grid/sectioned tasks (tiles, paving, shelving, spreadsheet-like layouts), keep a locked top-down frame that includes finished and unfinished sections together and sequence sections so the completed region grows monotonically. Lint flags crops that hide the unfinished remainder or section order that makes progress unreadable.
- Effort: S · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Rhythmic ASMR trigger grid: predictable sound pulses as the hook itself
- Category: ASMR / satisfying sound design
- Source: Ozley ASMR, YouTube, https://www.youtube.com/watch?v=pFNnocR_gcQ, found 2026-12-25; 2,923,605 views / 180,418 likes / 35s, not watched via Gemini (helper has no fileData/video input; title/description only), n=1
- What it does: A short built around explicitly rhythmic ASMR triggers rather than speech or music; the regularity of the sound events is the named attraction (creator framing, hypothesis). Distinct from existing rhythmic hit markers, where visuals pop on audio hits — here the sound pattern itself carries retention.
- ProofCut application: Satisfying/ASMR template schedules diegetic trigger sounds (tap, slice, peel, click) on a regular pulse grid with one deliberate variation or pause before the payoff, instead of random SFX placement; lint flags irregular trigger spacing in ASMR-mode scenes and any BGM/voice layer competing with the triggers. Muted equivalent required (close-up action + caption naming the sound).
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Miniature-scale close-up + slow methodical cutting as satisfying format
- Category: ASMR / satisfying visuals
- Source: DripSnipsHQ, YouTube, https://www.youtube.com/watch?v=cKufo14GBWw, found 2026-12-25; 11 views / 4 likes / 1m21s, not watched via Gemini (title/description only), n=1
- What it does: Description specifies miniature items sliced in close-up, crisp cutting sounds, soft ambient bed, and slow methodical editing to maximise calming/satisfying effect; labelled AI content by the channel. Tiny metrics — format evidence only, no performance claim.
- ProofCut application: Satisfying-product/food template option: macro framing that fills the frame with the action surface, one continuous action per scene, edit pace deliberately slower than the reel's default cadence, ambient bed under crisp action sound. Brain selects it for calm/satisfying goals and blocks fast pattern-interrupt cadence from overriding it; AI-generated material must carry the existing realistic-AI disclosure gate.
- Effort: M · Priority: medium · Status: new

### Foley substitution mapping performed in sync to picture
- Category: sound design / foley
- Source: Insider Art, YouTube, https://www.youtube.com/watch?v=GR9oCRNShfg, found 2026-12-25; 35,359 views / 598 likes / 3m56s, not watched via Gemini (title/description only), n=1
- What it does: Foley artists watch the scene and craft each target sound from unrelated everyday objects chosen for how they sound, not what they are, performing them against the picture. Extends the existing five-layer sound pass, which names a foley layer but has no substitution logic.
- ProofCut application: SFX planner gains a substitution table (target sound → recordable/sourceable proxy sound with matching texture: crunch, squelch, thud, scrape) so missing diegetic audio is synthesised from proxy recordings timed to the visible action's contact frame, rather than generic library hits. Licence/source recorded per proxy; gate flags visible contact actions with no synced sound in satisfying/product scenes.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Product review proof-first opening: kill the unboxing intro and cinematic fade
- Category: product review / unboxing structure
- Source: McKay C, YouTube, https://www.youtube.com/watch?v=AjcNKB9Qkk0, found 2026-12-25; 578 views / 15 likes / 36m14s, not watched via Gemini (title/description/chapters only), n=1
- What it does: Creator's 10-year audit claims unboxing intros and long cinematic fades usually hurt retention, and that the opening 5–10 seconds should hook with product proof and demonstration instead (creator claim, hypothesis; tiny view count).
- ProofCut application: Product/review template hard rule: first scene is the product doing its job (result/demo in frame), packaging/unboxing material only after proof or as texture; lint flags fade-in openings, logo intros, and box-only first scenes in review mode. Distinct from generic result-first hook — a negative rule against a genre-default opening buyers will request.
- Effort: S · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Unboxing chapter spine: prep → space → excitement capture → presentation → commentary → edit
- Category: product review / unboxing structure
- Source: JoinBrands for Creators, YouTube, https://www.youtube.com/watch?v=a50CONxibWw, found 2026-12-25; 6,477 views / 149 likes / 4m50s, not watched via Gemini (title/description/chapters only), n=1
- What it does: UGC unboxing tutorial structured as planning/preparation, recording-space setup, capturing the unboxing reaction, presentation, commentary/information, overall content, then editing — the reaction and presentation are planned beats, not left to chance.
- ProofCut application: Unboxing capture-guidance + script template with named slots (setup shot, first-open reaction, hero presentation, one commentary claim, verdict), so generated unboxing reels request/sequence those clips in order and lint missing reaction or presentation slots. Pair with proof-first opening: proof scene leads, spine follows.
- Effort: S · Priority: medium · Status: new

### Review demo as problem → solution in real-life testing, not feature list
- Category: product review structure
- Source: McKay C, YouTube, https://www.youtube.com/watch?v=AjcNKB9Qkk0, found 2026-12-25; 578 views / 15 likes / 36m14s, not watched via Gemini (title/description/chapters only), n=1
- What it does: Chapter structure shows reviews built around demonstrating value through app features and real-life testing, and a breakdown explicitly framed as showing problems and solutions, rather than reciting specifications (chapter titles only; hypothesis).
- ProofCut application: Review script template requires at least one named problem the viewer recognises, the product solving it on camera in a real setting, and one honest limitation beat before verdict; lint flags spec-list scripts with no problem/solution pair. Builds on existing price-anchor/limitation entry by making the demo itself problem-shaped.
- Effort: S · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Documentary six-plot-point spine scaled to mini-doc reels
- Category: mini-documentary storytelling
- Source: Documentary Film Academy, YouTube, https://www.youtube.com/watch?v=7Y3DvzFSc4o, found 2026-12-25; 77,511 views / 2,630 likes / 12m45s, not watched via Gemini (title/description/chapters only), n=1
- What it does: Three-act documentary structure taught via six plot points — opening, inciting incident, first act break, midpoint, second act break, climax/resolution — with the point that even true stories need chosen moments revealed in an order that keeps emotional investment; structure as guideline adapted as the story grows.
- ProofCut application: Mini-doc/profile template maps the six points onto reel beats (opening image, disruption, commitment, midpoint turn, crisis, resolution) and lints scripts missing an inciting incident or midpoint turn; for real-subject material the template orders existing footage rather than inventing events, with a truth gate on any reconstructed beat.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Ending-first backwards construction + start as late as possible
- Category: mini-documentary / short-form storytelling
- Source: Standard Story Company, YouTube, https://www.youtube.com/watch?v=UDIYAfoqNSk, found 2026-12-25; 257,239 views / 8,765 likes / 10m12s, not watched via Gemini (title/description only), n=1
- What it does: Description's method: decide the ending early and make it the strongest part, work backwards filling beats that make the ending land better (beats that don't are cut), simplify ruthlessly, and start the story as late as possible — mid-situation is fine, the audience catches up.
- ProofCut application: Script generation order inverted for story/mini-doc mode: payoff/ending beat locked first, earlier beats must each pass a "does this make the ending land better" test, and an entry-point lint pushes the opening to the latest moment that still parses. Distinct from existing five-line story core, which fixes content, not construction order or entry point.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Documentary interview style as a deliberate format choice
- Category: mini-documentary storytelling
- Source: Mark Bone, YouTube, https://www.youtube.com/watch?v=4E5DkR87SwI, found 2026-12-25; 659,395 views / 17,989 likes / 9m56s, not watched via Gemini (title/description only), n=1
- What it does: A masterclass treating interview style itself as a set of distinct, nameable choices for documentary (title-level evidence only; specific styles not verified without watching).
- ProofCut application: Talking-head/profile template declares an interview mode up front (direct-to-lens confession, off-camera interviewer, walk-and-talk, voice-over-interview with B-roll cover) and keeps framing, eyeline, caption speaker-ID and B-roll ratio consistent with that mode; lint flags mode drift mid-reel. Needs a watched pass before naming the exact style taxonomy in the Knowledge Book.
- Effort: M · Priority: medium · Status: new

### Motion-design principles as animation preset lint (timing/spacing, easing, mass, anticipation, arcs, squash, follow-through, secondary action)
- Category: animation / motion-graphics explainer craft
- Source: Joshua Craigie, YouTube, https://www.youtube.com/watch?v=Cz-GcIITNrs, found 2026-12-25; 38,075 views / 1,423 likes / 5m21s, not watched via Gemini (title/description/chapters only), n=1
- What it does: Ten motion principles defined and demonstrated in After Effects, chaptered as timing & spacing, easings, mass & weight, anticipation, arcs, squash & stretch, follow through & overlap, exaggeration, secondary animation, appeal.
- ProofCut application: Every generated text/object animation preset is checked against the applicable principles: no linear easing on entrances, anticipation dip before large moves, arc paths instead of straight slides for character/object motion, follow-through settle after stops, one secondary motion layer max. Turns existing kinetic-typography catalogue from a menu of effects into quality-gated motion with per-principle lint rules.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Constant micro-movement: nothing sits still in explainer animation
- Category: animation / motion-graphics explainer craft
- Source: Devon House Creative, YouTube, https://www.youtube.com/watch?v=NpDn8mrLcGA, found 2026-12-25; 39,664 views / 1,690 likes / 42s, not watched via Gemini (title/description only), n=1
- What it does: Breakdown attributes Kurzgesagt's look to three things: rounded-rectangle shape language everywhere, 60fps animation, and constant movement — nothing ever just sits still, which the creator claims keeps viewers locked in (creator claim, hypothesis).
- ProofCut application: Explainer/diagram scenes get a subtle idle-motion layer (slow drift, breathing scale, ambient element motion) so no frame is fully static while narration runs, with vestibular-motion budget and reduced-motion override respected; consistent rounded shape language becomes a style-token rule for generated graphics. Lint flags static explainer holds over ~1.5s with no micro-movement or narration-linked change.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Still-image-to-video animation for explainer B-roll (Vox-style)
- Category: animation / motion-graphics explainer craft
- Source: Chris Moran, YouTube, https://www.youtube.com/watch?v=KkckBGX6Yho, found 2026-12-25; 630,193 views / 19,742 likes / 38s, not watched via Gemini (title/description only), n=1
- What it does: Short breakdown of how Vox makes still images look like videos (title-level evidence only; exact technique not verified without watching).
- ProofCut application: When only photos/screenshots/documents exist for a beat, engine animates the still (layered foreground/background separation, slow push, highlight sweep on the key region) instead of holding a frozen frame or sourcing irrelevant stock; key-information region gets the emphasis move. Licence/source of the still recorded; needs a watched pass to specify the exact layering recipe before building.
- Effort: M · Priority: medium · Status: new

### Lyrical BGM informational-masking gate: instrumental under speech, lyrics only in gaps
- Category: audio intelligibility
- Source: Brouwer et al., Journal of Experimental Psychology: Applied 28(3), 2022, https://psycnet.apa.org:443/doi/10.1037/xap0000368 , found 2026-12-25; 3 experiments, 108 native Dutch listeners, target sentences over songs at varied SNRs; intelligibility better with instrumental than lyrical, and meaningless than meaningful lyrics; transfer hypothesis
- What it does: Sung words compete with spoken words as language, not just as sound energy, so ducking a lyrical track to the same level as an instrumental one does not make it equally safe under narration; meaningful lyrics in a language the viewer understands cost the most.
- ProofCut application: BGM asset metadata gains a vocal/lyric flag (none / meaningless-or-foreign / intelligible-lyrics); lint warns when intelligible-lyric BGM overlaps narration at any duck level and auto-suggests the instrumental stem or confining the lyrical section to speech-free beats (hook, reveal, outro); Knowledge Book rule for music selection prompts, user override preserved.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Loudness-to-dialogue ratio (LDR) ceiling: programme loudness must not outrun the dialogue stem
- Category: sound loudness
- Source: EBU R 128 Supplement 4 (2023), https://tech.ebu.ch/docs/r/r128s4.pdf , found 2026-12-25; official broadcaster guidance; recommends specifying programme loudness, dialogue loudness, LDR and true peak, LDR not exceeding 5 LU
- What it does: A mix can hit its integrated LUFS target while loud music/SFX swells between lines carry the measurement, so platform normalisation then turns the whole reel down and dialogue lands quiet; anchoring on speech-gated dialogue loudness exposes this in a way integrated loudness and dialogue-to-bed ratio do not.
- ProofCut application: Export QA computes speech-gated dialogue loudness from the narration stem alongside integrated LUFS and reports LDR = programme minus dialogue; gate warns above 5 LU (starting hypothesis borrowed from cinema guidance, to tune on reels) and suggests taming non-speech peaks rather than raising dialogue to LDR 0.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Clear speech, not slow speech: consonant-release and phrasing check for takes and TTS
- Category: audio intelligibility
- Source: Smiljanić & Bradlow line via temporal-organisation study, JASA 124(5), 2008, https://pmc.ncbi.nlm.nih.gov/articles/PMC2677354/ , found 2026-12-25; sentence-in-noise tests, clear vs conversational; gain from phrasing/segmentability and restored consonant/vowel segments, not rate alone; transfer hypothesis
- What it does: Slowing a mumbled take down does not make it clear; clear speech restores word-final consonants and stop releases, expands phrasing with pauses at thought boundaries, and keeps segment timing ratios stable.
- ProofCut application: Take/TTS ranking adds a clarity proxy set — pause placement at clause boundaries vs mid-phrase, word-final consonant energy from forced alignment, syllable-envelope modulation depth — and flags flat/mumbled takes for re-record or a different TTS voice instead of auto time-stretching them slower; voice-direction prompt: finish consonants, pause at seams, do not just slow down.
- Effort: L · Priority: medium · Status: new

### Eyes-closed script lint: integrated description so the audio alone carries the point
- Category: accessibility
- Source: W3C WAI, Understanding WCAG 1.2.5 Audio Description (Prerecorded), https://w3c.github.io/wcag/understanding/audio-description-prerecorded.html , found 2026-12-25; official guidance — no added description needed where existing audio already conveys all important visual information (technique G226)
- What it does: The cheapest accessible reel is one whose main script already says the load-bearing visuals aloud; a separate description track is only needed for what the script leaves sight-only.
- ProofCut application: Script lint flags sight-dependent deixis with no noun antecedent (this/here/like-so/watch-what-happens pointing at an unnamed visual) and on-screen text, numbers, results or before/after states that never enter the narration; generation prompt rewrites toward naming the object/action/result in the spoken line; accessibility pack reports residual sight-only facts as the description-track worklist.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Audio-description on-screen-text relevance gate with signposted reading
- Category: accessibility
- Source: Ofcom, Guidelines on the Provision of Television Access Services (updated 3 Feb 2021), https://www.ofcom.org.uk:443/siteassets/resources/documents/consultations/category-2-6-weeks/178126-review-of-access-services-code/associated-documents/provision-of-tv-access-services-guideline.pdf?v=369712 , found 2026-12-25; regulator best practice; corroborated by ADLAB guideline, https://www.adlabproject.eu/Docs/adlab%20book/index.html
- What it does: Description should read only on-screen text the viewer needs to follow (price, date, message, result), skip decorative/background text and anything dialogue already states, and signal that words are being read from screen so they are not mistaken for narration.
- ProofCut application: Description-track generator classifies each on-screen text element as load-bearing / already-spoken / decorative; only load-bearing text is voiced, fitted into dialogue pauses with a consistency rule, rendered in a distinct description voice or with a marker phrase; lint fails a description cue that overlaps dialogue or reads decorative text.
- Effort: M · Priority: medium · Status: new

### Spaced series reprise: schedule the same claim's return days later, not a same-reel repeat
- Category: memory and learning structure
- Source: Cepeda et al., Psychological Bulletin 132(3), 2006, https://gwern.net/doc/www/uweb.cas.usf.edu/f1052ecdd92f0ecc3f57bdd890a4a6558483ec45.pdf , found 2026-12-25; meta-analysis of 839 distributed-practice assessments in 317 experiments; spaced beat massed in all but 12 of 271 comparisons, optimal gap grew with retention interval; transfer hypothesis
- What it does: Repeating a key idea inside one reel (massing) is a weak memory lever; the same idea returning after a real time gap, in a new example, is the strong one, and longer intended retention wants a longer gap.
- ProofCut application: Series/batch planner tags each reel's core claim and auto-proposes a reprise slot in a later reel (gap scaled to goal), generating the reprise as a new example or retrieval prompt rather than a verbatim repeat; lint warns when a batch repeats the same claim in consecutive reels with no gap.
- Effort: M · Priority: medium · Status: new

### Interpolated retrieval beat: recall prompt after a segment, answer withheld briefly
- Category: memory and learning structure
- Source: Szpunar, Khan & Schacter, PNAS 110(16), 2013, https://pmc.ncbi.nlm.nih.gov/articles/PMC3631699/ , found 2026-12-25; 2 experiments, n=80, 21-minute lecture in 4 segments; interpolated tests cut mind-wandering and improved learning of the following segment; transfer hypothesis; distinct from guess-before-reveal (prediction) — this is recall of just-presented material
- What it does: Being asked to retrieve what was just shown, rather than being re-shown it, keeps attention on what comes next and consolidates what came before.
- ProofCut application: Education/list templates gain an optional mid-reel retrieval beat after the second item — on-screen question about item one, 1.5–2.5s hold with no answer visible, then answer folded into the next item's intro; question must be answerable only from earlier in the reel, lint caps one per reel and blocks it in entertainment formats.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Synchronised signalling cue: highlight the exact element being named, when it is named
- Category: memory and learning structure
- Source: Alpizar, Adesope & Wong, Educational Technology Research and Development, 2020 (ERIC EJ1269127), https://eric.ed.gov/?id=EJ1269127 , found 2026-12-25; meta-analysis, 44 effect sizes, 29 experiments, 2,726 participants, d=0.38; transfer hypothesis from multimedia lessons
- What it does: A cue that marks the specific part of a visual the narration is currently discussing (box, underline, dim-the-rest, label) improves learning over the same visual uncued, because viewers do not have to search for the referent while listening.
- ProofCut application: For chart/diagram/screen-recording scenes, generation binds each narration claim to a target region and auto-renders a single active highlight synced to the claim's word timestamps, previous highlight released as the next claim starts; lint flags a dense visual held >3s under narration with no active cue, and flags two simultaneous highlights competing.
- Effort: M · Priority: high · Status: built (25 Dec 2026, techniqueSweep20261225 + KB n=1/transfer hypothesis, advisory)

### Refutational two-sided credibility slot: name the strongest objection, then answer it
- Category: social proof and credibility
- Source: O'Keefe, Communication Yearbook 22, 1999 (meta-analytic review), https://www.taylorfrancis.com/chapters/edit/10.4324/9780203856826-6/handle-opposing-arguments-persuasive-messages-meta-analytic-review-effects-one-sided-two-sided-messages-daniel-keefe , found 2026-12-25; refutational two-sided messages on non-advertising topics beat one-sided on credibility/persuasiveness, nonrefutational were less persuasive, advertising effects not significant; transfer hypothesis, advertising caveat load-bearing
- What it does: Volunteering the obvious counterargument and refuting it reads as honest and competent; mentioning the downside and leaving it standing is worse than never raising it.
- ProofCut application: Finance/education/product templates gain an objection slot (claim → strongest objection in the viewer's words → refutation with evidence) placed before the CTA; lint blocks a script that raises a downside/limitation/rival claim with no refutation beat following, and prompt forbids strawman objections.
- Effort: S · Priority: medium · Status: new

### Sponsorship disclosure honesty gate: early, explicit, never buried
- Category: social proof and credibility
- Source: Eisend et al., Journal of Advertising 49(3), 2020, https://www.tandfonline.com/doi/full/10.1080/00913367.2020.1765909 , found 2026-12-25; meta-analysis of 61 papers / 57 datasets — disclosure increased recognition, persuasion knowledge, resistance and memory, reduced brand attitudes/credibility, timing/content as boundary conditions
- What it does: Disclosure trades some immediate persuasion for recognition and recall; hiding or delaying it does not protect credibility once viewers work it out, and the recognition itself aids brand memory.
- ProofCut application: When a reel is tagged sponsored/affiliate/gifted, export gate requires a disclosure cue in the opening seconds (spoken or burned-in, readable duration) plus caption disclosure, and blocks end-card-only or hashtag-buried disclosure; generation prompt pairs disclosure with the refutational slot (why this sponsor, what was tested), user override logged not silent.
- Effort: S · Priority: medium · Status: new

### Review-valence-over-volume proof card: rating and count together, never cherry-picked perfection
- Category: social proof and credibility
- Source: How online reviews affect purchase intention: a meta-analysis, Elsevier, 2023, https://www.sciencedirect.com/science/article/pii/S2543925123000323 , found 2026-12-25; meta-analysis of 156 studies, 214 effect sizes, 69,006 observations; valence most potent correlate at r=0.563; e-commerce context, transfer hypothesis
- What it does: How well something is rated moves people more than how many ratings exist, so a proof card shouting a big count with no average, or a perfect score from a tiny sample, is both weaker and less believable than an honest rating-plus-count pair.
- ProofCut application: Social-proof card component requires valence + volume + source/date together and lint blocks count-only proof, undated proof, and perfect-score claims below a minimum sample; prompt rule: proof values are buyer-supplied and verifiable, never generated.
- Effort: S · Priority: medium · Status: new

## Sweep 2026-12-26 (35 new: 12 Instagram craft/factory/local-service, 12 YouTube UGC-ads/screen-demo/talking-head, 11 readings social-proof/pricing/authenticity; backlog 514 -> 549)
YouTube basis: title/description/chapters only, NOT watched (Gemini helper has no fileData/YouTube-URL input). Creator/vendor claims are hypotheses. Integrated 20 high-priority plus 1 merged medium (weigh-raw) = 21 entries as 18 advisory audits + KB in local tree; remaining 14 status new.

### One-tool constraint hook: texture from a single body part
- Category: craft process / hook
- Source: @sanda.krasta, Instagram, https://www.instagram.com/reel/Df2PG8gokLx/ , found 2026-12-26; 23,714,166 plays, 264,120 likes, 1,499 comments (instagram-cli), n=1
- What it does: Overhead silent tutorial where the entire surface texture of a clay platter is made with repeated thumbprints; on-screen text frames it as needing only clay and one thumb, so the constraint itself is the hook and each press is a visible progress unit.
- ProofCut application: Knowledge Book + generation prompt rule for craft niches: when source footage shows one repeated hand action, auto-select a single-tool/single-gesture constraint opening line and cut on each repetition as a progress beat; lint warns if a craft reel opens with tool inventory instead of the constraint.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Batch-count board: repetition volume as the spectacle
- Category: craft process / scale proof
- Source: @floriangadsby, Instagram, https://www.instagram.com/reel/DUqY5zdDWN4/ , found 2026-12-26; 2,730,128 plays, 61,033 likes, 6,250 comments, n=1
- What it does: Instead of one mug, the reel is built around pulling handles for roughly two hundred mugs; the filled board of identical parts is the visual payoff and the count carries the stakes.
- ProofCut application: Automatic selection: when footage contains many identical units (batch production, prep, packing), prompt must surface the unit count in the first caption/hook and end on the full-batch wide shot; gate flags batch footage edited as a single-item demo with no count stated. Count only from footage/buyer, never invented.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Finished piece first, then rewind to raw material, weigh-in close
- Category: jewellery craft / structure
- Source: @jmd.jwellers_, Instagram, https://www.instagram.com/reel/DfzT5llyw2X/ , found 2026-12-26; 97,304 plays, 2,836 likes, 9 comments, n=1 (footage carries third-party watermarks, looks like a repost — licence unknown, technique only)
- What it does: Opens on the polished finished ring in fingers, rewinds through rolling, heating, shaping, soldering and polishing, and closes with the ring on a digital scale showing its exact gram weight as hard proof.
- ProofCut application: Generation prompt template for high-value craft: finished-hero frame ≤1s, process in chronological order, final measurable proof shot (weight/price/dimension) as the last beat; lint checks the proof number appears on screen, not only in caption text.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory; merged with weigh-raw-material entry)

### Before-bake / after-bake matched pair as the payoff
- Category: bakery craft / transformation pair
- Source: @lorijeansourdough, Instagram, https://www.instagram.com/reel/DX5Ri-ZNNSc/ , found 2026-12-26; 433,145 plays, 16,616 likes, 138 comments, n=1
- What it does: Decorative scoring cuts are shown on pale proofed dough, then the same loaf after baking where the cuts have opened and browned; the viewer watches a pattern they saw drawn become the finished design.
- ProofCut application: Knowledge Book rule for pattern-drawn-then-transformed footage (scoring, latte art, icing, engraving): auto-pair the pre-transformation pattern shot with the post-transformation shot at matched angle/scale; gate warns when the pattern is shown but its transformed result never returns.
- Effort: M · Priority: medium · Status: new

### Numbered difficulty ladder series (every design, easiest to hardest, part N)
- Category: coffee craft / series architecture
- Source: @myliquidcanvass, Instagram, https://www.instagram.com/reel/DUdy8gDCexf/ , found 2026-12-26; 46,357 plays, 1,586 likes, 1 comment, n=1
- What it does: One latte-art design per reel inside an explicitly numbered series ordered by difficulty, so each reel is both a standalone demo and a rung that makes viewers want the next, harder rung.
- ProofCut application: Automatic selection at batch level: when footage contains multiple variants of one skill, propose ordering them into a numbered difficulty ladder with part number in the opening caption, rather than arbitrary order; prompt rule keeps one design per reel.
- Effort: M · Priority: medium · Status: new

### Colour-pour moment as the factory money shot
- Category: factory process / visual hook
- Source: @desijourneyofficial, Instagram, https://www.instagram.com/reel/DgwL6wmvG2X/ , found 2026-12-26; 3,560,668 plays, 20,560 likes, 60 comments, n=1
- What it does: Plastic bangle making is anchored on bright green liquid resin being poured into metal moulds; the saturated colour entering a grey industrial setup is the frame that stops the scroll, with demoulding as payoff.
- ProofCut application: Clip-selection scoring: in factory/process footage, rank shots by colour contrast against surroundings (saturated pour, glowing metal, dyed material) and auto-place the highest-contrast shot in the first 2 seconds; lint flags process reels opening on grey machinery wide shots when a colour-contrast shot exists later.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Reverse trace: finished slab first, then walk the line backwards
- Category: factory process / structure
- Source: @foodiee_sahab, Instagram, https://www.instagram.com/reel/Dazz7_rPAjH/ , found 2026-12-26; 4,282,925 plays, 75,794 likes, 61 comments, n=1
- What it does: Opens on a machine pressing a finished slab of soan papdi, then traces production backwards through mixing and syrup, before running forward again through stretching, cutting and packaging.
- ProofCut application: Generation prompt option auto-selected for factory footage where the finished product is more recognisable than the raw input: open on finished-product machine shot, one backward step to raw material, then forward process; gate ensures the backward jump is signalled (caption/whip) so it does not read as a continuity error.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Weigh the raw material before melting it (value-at-risk anchor)
- Category: jewellery/factory / stakes
- Source: @govindcraftverse, Instagram, https://www.instagram.com/reel/DfUwByTyL0_/ , found 2026-12-26; 4,349,458 plays, 140,517 likes, 134 comments, n=1
- What it does: Gold chain making starts with bars and granules placed on a scale before the crucible; knowing the material weight/value up front makes every later melt and pour feel risky.
- ProofCut application: Knowledge Book + prompt rule: for precious/expensive-input processes, require a quantified input shot (weight, price, quantity) before the first irreversible step (melt, cut, pour); lint flags irreversible-step footage with no stated input value anywhere in captions. Values from footage/buyer only.
- Effort: S · Priority: medium · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory; merged with finished-first entry — priority raised by merge)

### Golden-hour machine hero montage, no process explanation
- Category: agriculture / cinematic B-roll
- Source: @fendt.global, Instagram, https://www.instagram.com/reel/DZluTIKjRrv/ , found 2026-12-26; 149,588 plays, 10,251 likes, 12 comments, n=1
- What it does: A combine harvester cutting wheat at golden hour, cut across multiple angles with dust backlit; no narration, no steps — the machine as hero object in dramatic light is the whole reel.
- ProofCut application: Automatic selection: when footage is a single machine/vehicle in strong directional light, auto-select hero-montage mode (angle variety + backlight/dust shots, music-led, captions minimal) instead of forcing a process/explainer structure; gate checks angle changes at least every ~2s.
- Effort: M · Priority: medium · Status: new

### Reference-photo refusal gag before the transformation
- Category: barber transformation / hook structure
- Source: @kungfupoker, Instagram, https://www.instagram.com/reel/Dc2pvgkgSRT/ , found 2026-12-26; 731,688 plays, 41,130 likes, 313 comments, n=1
- What it does: Client holds up a phone photo of the hairstyle he wants; the barber crosses his arms in an X impossible gesture; hard cut to the client matching the reference, suit included. The refusal creates the gap the reveal closes.
- ProofCut application: Prompt template for transformation services: reference/target image shown in-frame first, a beat of doubt/refusal, then reveal matched against the reference; lint checks the reference is legible on screen for ≥1s so viewers can judge the match themselves. Reference image rights recorded.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Abandonment-duration hook (left for 20 years) over the dirty state
- Category: car detailing / hook
- Source: @wd.detailing, Instagram, https://www.instagram.com/reel/DKdfSoKRhEV/ , found 2026-12-26; 740,343 plays, 12,197 likes, 75 comments, n=1
- What it does: A rust- and dust-covered sports car is introduced with on-screen text stating how long it sat abandoned; the duration number, not the cleaning, is what makes the dirty state interesting.
- ProofCut application: Generation prompt rule for restoration/detailing: first caption must carry a quantified neglect anchor (years abandoned, km driven, days unwashed) when the creator supplies one, and ProofCut must ask for it when missing rather than inventing it; lint flags transformation reels opening on dirt with no quantified anchor.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Owner handover dialogue as the opening scene
- Category: shoe restoration / narrative frame
- Source: @btb_kicks, Instagram, https://www.instagram.com/reel/Dd1ibsDRRAK/ , found 2026-12-26; 11,841,656 plays, 544,491 likes, 1,826 comments, n=1
- What it does: Opens with the shoe owner handing over wrecked sneakers and asking whether anything can be done, turning a cleaning demo into a commission with a named recipient who returns for the reveal.
- ProofCut application: Knowledge Book + automatic selection for service/restoration footage containing a customer: structure as handover-with-doubt → process → owner reveal reaction, and prompt for the handover clip at ingest if only process footage exists; gate warns when a reveal has no recipient reaction shot.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Villain-vs-hero framing with hook-rate/hold-rate tradeoff check
- Category: UGC/direct-response ad script structure
- Source: Fraser Cottrell, YouTube, https://www.youtube.com/watch?v=KKp3rA0QK9A , found 2026-12-26; 35,163 views, 1,081 likes, 45 comments, 10m10s, n=1; basis title/description, not watched; creator spend/track-record claims unverified hypotheses
- What it does: Problem personified as antagonist, product cast as resolving hero, claims backed by on-camera proof/demos/tests; hook writing balances curiosity (stop the scroll) against relevance (viewers who stop actually stay).
- ProofCut application: Ad-mode script template gains named villain/hero slots (villain = pain/status quo, never a named competitor without buyer evidence) and a proof-beat requirement per claim; prompt scores hooks on curiosity AND audience-relevance separately, lint flags high-curiosity hooks with no relevance anchor (clickbait-drift gate).
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### SCHEMA variation rule: change exactly two of six letters, angle locked
- Category: ad creative testing / variant generation
- Source: D2C Growth With Rahul, YouTube, https://www.youtube.com/watch?v=u9AeDVHKBEA , found 2026-12-26; 14 views, 1 like, 31s, n=1; basis title/description, not watched; platform-treatment claim is creator hypothesis
- What it does: Decomposes a winning ad into Scene, Character, Hook, Evidence, Medium, Angle; cosmetic variants claimed to be treated as the same ad, so each variant changes exactly two letters while the buying angle stays fixed.
- ProofCut application: Variant generator tags every reel with the six SCHEMA fields; variant mode auto-proposes pairs of field changes (new scene + new evidence, same angle) and lint blocks variant sets differing only cosmetically or changing the angle unintentionally. Semantic-field distance for ads, distinct from meme variation-distance gate.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Creative-fatigue refresh system: 3 hooks x 3 angles matrix, kill/scale rules
- Category: ad creative testing / batch planning
- Source: Expert Dave Digital, YouTube, https://www.youtube.com/watch?v=98Ww9XX5iL8 , found 2026-12-26; 0 views, 0 likes, 5m23s, n=1; basis title/description/chapters, not watched; format/system evidence only
- What it does: Treats ad fatigue as scheduled: 10-14 day planning benchmark (not a guarantee), 3-hooks-by-3-angles test matrix, real phone footage before AI variants, AI disclosure with no fabricated testimonials, pre-set kill/scale rules on a weekly rhythm.
- ProofCut application: Batch planner for ad mode generates the 3x3 hook/angle grid as one batch with shared product/proof assets, stamps each variant with its matrix cell, schedules a refresh batch at the fatigue window; export gate requires AI-creative disclosure metadata and blocks synthetic testimonial content. Kill/scale thresholds buyer-supplied, never invented.
- Effort: M · Priority: medium · Status: new

### Qualify-in-the-hook: first 1-3 seconds filter for the right viewer, not maximum viewers
- Category: UGC ad hook / audience qualification
- Source: Katie McCormick, YouTube, https://www.youtube.com/watch?v=lXAJNIPwQ3Y , found 2026-12-26; 210,780 views, 1,691 likes, 35 comments, 6s, n=1; basis title/description, not watched; creator claims hypotheses
- What it does: Hook aimed at the ideal customer via a specific recognised problem/frustration, on the logic that wrong-audience views do not convert; friend-toned story with small personal details; CTA a conversational recommendation with mild scarcity/regret framing rather than hard sell.
- ProofCut application: Ad-mode hook prompt requires a named audience qualifier + specific frustration in the first line, lint flags hooks that could apply to any product/audience; naturalness pass rewrites polished corporate phrasing toward spoken register; CTA defaults to recommendation tone, scarcity only from buyer-supplied real offers (no invented deadlines/stock).
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### UGC capture brief as production spec: padding, raw footage, safe zones, deliverable naming
- Category: UGC capture guidance / creator brief
- Source: Hiyoll-ApexTech, YouTube, https://www.youtube.com/watch?v=M7XTE88TPZc , found 2026-12-26; 17 views, 0 likes, 10m29s, n=1; basis title/description, not watched; vendor workflow
- What it does: Briefing system to avoid reshoots: vertical 9:16, HDR off, 1-3s handle padding on takes, eye contact/conversational tone/no competing logos, subject centred inside UI safe zones, explicit deliverables, rights/usage windows up front, negotiate raw footage so long takes can be re-cut.
- ProofCut application: Capture-guidance generator emits a per-shoot brief from the edit plan (shot counts, padding, safe-zone spec, rights/usage fields to confirm); ingest lint checks padding, HDR flag, subject-in-safe-zone; raw/long-take ingest preferred so variants can be re-derived. Rights recorded, never assumed.
- Effort: M · Priority: medium · Status: new

### Animate to explain, record to prove: change-blindness rule for UI moments
- Category: screen-recording / product demo structure
- Source: ADVIDS Video Creation Service, YouTube, https://www.youtube.com/watch?v=76ooeKba-pg , found 2026-12-26; 15 views, 1 like, 4m25s, n=1; basis title/description/chapters, not watched; vendor source citing Nielsen Norman Group, hypothesis for reels
- What it does: Viewers miss small UI state changes in raw recordings (change blindness), so explanation beats should be simplified/animated one element at a time, while raw footage is kept where proof matters; competing simultaneous animations dilute attention; raw recordings zoomed/cropped for phone readability.
- ProofCut application: Screen-demo planner classifies each beat explain vs prove: explain beats get rebuilt/simplified UI graphics, single animated element, explicit before/after callout; prove beats keep raw capture; lint flags raw scenes where the load-bearing change is a small label swap with no highlight, and >1 simultaneous emphasis animation.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### One-moment demo spine: zoom budget, parked cursor, voice leads the action
- Category: screen-recording / SaaS demo editing
- Source: Increditors, YouTube, https://www.youtube.com/watch?v=EFjDwOylvco , found 2026-12-26; 51 views, 1 like, 1 comment, 8m14s, n=1; basis title/description, not watched
- What it does: Fixed-order demo build: single moment a buyer must see, ~150-word five-beat script for one minute, clean stage, record slow in short clips pausing before each click, cursor in one calm arc with soft click ring and parked when idle, only two or three zooms each with a reason, voice placed just before each action, trim waiting to 30-60s.
- ProofCut application: Demo template requires a declared one-moment payoff and budgets zooms (lint past ~3 unjustified); cursor smoothed to single-arc moves with idle-parking and click rings; narration cues start slightly before the action described; stage-cleanliness checklist (notifications, personal tabs/data) as ingest gate.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Sensitive-information blur pass as a required tutorial export gate
- Category: screen-recording editing / privacy gate
- Source: The eLearning Designer's Academy by Tim Slade, YouTube, https://www.youtube.com/watch?v=M2tIGSqSYow , found 2026-12-26; 13,247 views, 261 likes, 33 comments, 1h8m52s, n=1; basis title/description, not watched
- What it does: Full screen-recording edit workflow including cursor enhancement, cutting dead space, speeding repetitive actions, annotation callouts, custom zoom/pan, and explicitly blurring sensitive information before publish.
- ProofCut application: Screen-recording ingest runs a sensitive-region scan (emails, names, account numbers, notifications, file paths) and auto-applies tracked blur/redaction through zooms/pans; export gate blocks publish while any flagged region is unblurred or tracking lost, buyer override logged. Repetitive-action speed-up capped so steps stay followable.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1, advisory)

### Screencast pre-flight: bump fonts, script the demo, record through mistakes in short snippets
- Category: screen-recording capture guidance
- Source: OktaDev, YouTube, https://www.youtube.com/watch?v=UzCyWx5j6IM , found 2026-12-26; 896 views, 40 likes, 5 comments, 11m47s, n=1; basis title/description/chapters, not watched
- What it does: Record at 1080p, enlarge fonts before recording, write a demo script first, keyboard shortcuts/window positioning for repeatable framing, keep recording through mistakes instead of restarting, plan intro/outro, ~15-minute snippets, timestamped table of contents.
- ProofCut application: Capture guidance for tutorial mode: pre-flight checklist from script (font bump, window lock, notification silence), mistake-tolerant recording with verbal marker words the editor can auto-find, snippet-per-section mapped to script, auto chapter timestamps for caption export; ingest lint estimates UI text size at 9:16 phone width.
- Effort: S · Priority: medium · Status: new

### Fill controls contrast ratio; key position is flexible
- Category: talking-head lighting
- Source: Mimi and Mason, YouTube, https://www.youtube.com/watch?v=Qa14SyjsklQ , found 2026-12-26; 839,115 views, 13,954 likes, 43 comments, 20s, n=1; basis title/description, not watched
- What it does: Three-point setup where fill sets the contrast ratio (high- vs low-contrast look), and key need not be front-side — it can be overhead with fill lifting shadows and backlight providing separation.
- ProofCut application: Capture guidance and relight prompts specify a target key:fill contrast ratio per mood/genre instead of just naming lights, overhead-key as valid variant; frame lint estimates face shadow-side vs lit-side brightness and flags unintended flat or crushed-shadow clips with a concrete fix.
- Effort: M · Priority: medium · Status: new

### Close-key no-fill recipe with warm rim/practical and cool background accents
- Category: talking-head lighting recipe
- Source: Filmmaker Ali, YouTube, https://www.youtube.com/watch?v=WwwxG5zmq2A , found 2026-12-26; 785,984 views, 14,556 likes, 129 comments, 13s, n=1; basis title/description, not watched
- What it does: Key very close (~0.3m) at 45 degrees with no fill for soft falloff, low-intensity warm (2700K) rim at ceiling level, warm practical tube in frame, cool cyan background accents at low intensity, haze and 1/4 diffusion — warm subject against cool background.
- ProofCut application: Knowledge Book lighting recipe with concrete parameters capture guidance can hand to buyers and relight/grade prompts can approximate (warm face key, cool background tint, practical glow); lint flags same-temperature flat backgrounds in cinematic talking-head mode. n=1 creator setup.
- Effort: S · Priority: medium · Status: new

### Teleprompter-reading disguise: script written for the mouth, rehearsed emotion beats
- Category: talking-head performance / script generation
- Source: Gerald Undone, YouTube, https://www.youtube.com/watch?v=tjfyM2k6Gg4 , found 2026-12-26; 585,785 views, 22,753 likes, 1,005 comments, 5m27s, n=1; basis title/description/chapters, not watched; specific techniques not verified without watching
- What it does: Making prompted reading look unscripted, chaptered as hiding the reading (eye-movement management), script writing and practising, and adding emotion/tone — fix partly in script writing/rehearsal, not only prompter hardware.
- ProofCut application: Script generation for talking-head writes prompter-friendly copy (short lines, breath points, emphasised words, emotion cue per beat) plus rehearsal pass in capture guidance; take-ranking lint flags visible reading tells (regular eye sweeps, flat monotone) and suggests re-take before AI eye-contact correction. Needs watched pass before encoding exact eye techniques.
- Effort: M · Priority: medium · Status: new

### One quantified testimonial beats a testimonial wall; hide thin review counts
- Category: social proof / testimonial presentation
- Source: Tengence (vendor synthesis citing Spiegel Research Center and a 99ways test), https://www.tengence.com/en/blog/article/social-proof-ai-conversion/ , found 2026-12-26; attributed vendor-reported: 1,798-user/9-day test, one testimonial 64.20% vs 60.43% control, three testimonials 61.99%; review thresholds claimed at 5/50/100, n=1 vendor synthesis, transfer hypothesis
- What it does: A single named testimonial carrying a baseline-to-endpoint-to-duration metric outperforms several generic quotes, plausibly via attention dilution; a review block with very few reviews makes weak demand visible and can hurt versus showing none.
- ProofCut application: Knowledge Book + lint: auto-select ONE best proof beat per claim (named person/segment + approved metric + timeframe), extra quotes to end-card only; gate suppresses star/count overlays when verified review count <5 and flags testimonial lines with no number or before/after. Metric buyer-supplied and dated only, never generated.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1/transfer hypothesis, advisory)

### Descriptive norm needs an injunctive approval cue, or it boomerangs
- Category: social proof / negative social proof
- Source: Behavioural Science (research synthesis of Cialdini et al. 1990; Goldstein et al. 2008; Schultz et al. 2007; Allcott 2011), https://behaviouralscience.net/social-proof-psychology-examples/ , found 2026-12-26; attributed: same-room towel norm ~26% relative lift (single chain); descriptive-only energy feedback made low users increase use, approval marker removed boomerang, n=1 synthesis, transfer hypothesis
- What it does: Most-people-do-X pulls everyone toward the average, including people already doing better, and can license bad behaviour if the norm shown is the problem itself. Pairing the norm with an approval signal and a viewer-like reference group prevents the flip.
- ProofCut application: Prompt rule + lint: any crowd claim must name a viewer-like reference group and carry an approval/desirability cue in the same beat; gate flags problem-prevalence hooks with no injunctive turn as boomerang risk and rewrites toward the desired-norm version. Crowd numbers buyer-supplied only.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB transfer hypothesis, advisory)

### Anecdote-vs-statistic router by emotional engagement
- Category: social proof / evidence type selection
- Source: Freling et al. (2020), Organizational Behavior and Human Decision Processes, via RePEc, https://ideas.repec.org/a/eee/jobhdp/v160y2020icp51-67.html , found 2026-12-26; meta-analysis of 61 papers, n=1 meta-analysis, transfer hypothesis
- What it does: Attributed finding: high emotional engagement (severe threat, health, self-affecting) — personal anecdote persuades more than statistics; low engagement (others-affecting, non-health, low threat) — statistics persuade more. Neither format wins universally.
- ProofCut application: Automatic selection: score topic self-relevance/threat; high leads with one person's story beat, statistic as supporting caption; low leads with aggregate number card, story optional. Lint flags mismatches (stats-first on health/money-loss hook; anecdote-only for B2B/efficiency claim).
- Effort: M · Priority: medium · Status: new

### Left-digit / 9-ending vs round-price quality signal router
- Category: price presentation
- Source: Mewa Studio (research review citing Strulov-Shlain 2023, Thomas & Morwitz 2005, Anderson & Simester, Stiving 2000), https://www.mewastudio.com/en/blog/price-psychology-how-prices-are-displayed , found 2026-12-26; attributed: checkout data 3,500 products/25 chains, $4.99 to $5.00 cost sales like a ~20x larger increase; 9-ending reads bargain, round prices cluster on higher-quality offers, n=1 review, transfer hypothesis
- What it does: Leftmost digit dominates magnitude judgement, so just-below prices feel a tier cheaper — but the 9-ending signals discount, fighting premium positioning where round numbers signal quality.
- ProofCut application: Offer-card lint/router: value/deal goals may keep buyer-supplied just-below endings, never round them up in captions/VO; premium goals flag 9-endings as positioning conflict and suggest round variant for buyer approval. Spoken, caption and card price must match digit-for-digit.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB transfer hypothesis, advisory)

### Rule of 100: show the numerically larger saving
- Category: price / offer presentation
- Source: Nudge Patterns (evidence review of Chen, Monroe & Lou 1998; Gonzalez et al. 2016; DelVecchio et al. 2007), https://nudgepatterns.com/en/ecommerce-pricing/discount-framing/ , found 2026-12-26; attributed: 119-student study, perceived-saving ratings flipped by price level (small effects, r~0.17); threshold directly tested once, n=1 review, transfer hypothesis
- What it does: Same discount feels bigger in whichever unit yields the larger numeral — percentage below ~100 currency units, absolute amount above it. Caveat: deep cents-off framing can depress post-promo price expectations more than percentage framing.
- ProofCut application: Deterministic offer-card formatter: given buyer-supplied list/sale price, auto-pick % vs amount headline by larger-numeral rule (currency-aware, rupee thresholds scale), other unit small for honesty; lint flags smaller-numeral headline and warns on deep absolute-off framing for repeat-purchase brands.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB transfer hypothesis, advisory; merged with partitioned-price entry)

### Partitioned price: itemise to explain, always print the total
- Category: price presentation / trust gate
- Source: The Why We Project (synthesis of Morwitz, Greenleaf & Johnson 1998; Abraham & Hamilton 2018 meta-analysis, 27 papers/~13,000 participants; Hamilton & Srivastava 2008), https://www.thewhyweproject.com/articles/what-is-partitioned-pricing , found 2026-12-26; attributed pooled finding: split prices preferred mainly when no total shown, surcharge category-typical and high-benefit, n=1 synthesis, transfer hypothesis
- What it does: Base-plus-fees displays are recalled as cheaper because many viewers never complete the addition; each line judged against its benefit. The effect largely depends on the missing total — exactly the deceptive part.
- ProofCut application: Ethical inversion as gate: offer cards may itemise for explanation, but export lint requires the all-in total on the same card, at least as prominent as the base; prompt allocates larger share to high-benefit line, labels low-benefit fees plainly. Blocks drip-style price reveals across beats.
- Effort: S · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB transfer hypothesis, advisory; merged with rule-of-100 entry)

### Magnitude-congruent price typography (smaller sale price, wider horizontal gap)
- Category: price presentation / typography
- Source: The Why We Project (synthesis of Coulter & Coulter 2005; Coulter & Norberg 2009; Bhattacharyya et al. 2023), https://www.thewhyweproject.com/articles/does-price-font-size-change-how-cheap-it-feels , found 2026-12-26; attributed: 65-student experiment, smaller sale price better price judgement (4.65 vs 3.28/7) among those who did not notice size; larger sale price helped for unusually small/large discounts; no published replication of 2005 result per Mewa review, n=1 synthesis
- What it does: Physical numeral size leaks into magnitude judgement: lower price set smaller feels lower still, wider horizontal separation inflates perceived gap (vertical did not). For extreme discounts, prominence settles credibility doubts.
- ProofCut application: Offer-card layout: default sale price ~0.8x reference size with wide horizontal separation (readability floor); auto-flip larger when discount very small or very large. Lint checks size ratio + separation axis; user override preserved.
- Effort: M · Priority: medium · Status: new

### Pennies-a-day temporal reframing with a reversal ceiling
- Category: price presentation
- Source: Gourville (2003), Marketing Letters, via Springer, https://link.springer.com/article/10.1023/A:1025467002310 , found 2026-12-26; attributed abstract finding: $1/day preferred to $365/year, but $4,200/year preferred to $11.50/day — effect reverses with magnitude, n=1 paper, transfer hypothesis
- What it does: Restating a total as a small per-period amount changes the comparison class to petty daily expenses and softens perceived cost — until the daily figure stops looking petty, when aggregate framing wins again.
- ProofCut application: Offer-card formatter with guardrails: per-day/per-use line only when daily equivalent genuinely small for the category, always beside true total and billing period; lint blocks per-day framing above a configurable ceiling and unusual time units that read manipulative.
- Effort: S · Priority: medium · Status: new

### Peer-style UGC polish budget: over-polish cues commercial intent
- Category: UGC authenticity
- Source: Kieliszewska (2026), Tilburg University thesis, http://arno.uvt.nl/show.cgi?fid=197562 , found 2026-12-26; experimental survey, Gen Z sample, attributed: more polished peer-style UGC raised perceived commercial intent and lowered perceived brand authenticity, n=1 thesis, transfer hypothesis
- What it does: In peer-style formats, production polish itself is read as a selling signal; the authenticity advantage of UGC erodes as it starts looking like an ad, even before disclosure is processed.
- ProofCut application: Automatic style selection: peer-UGC/testimonial goal caps polish — handheld framing retained, no beauty-grade/LUT stack, platform-native captions, jump cuts visible; gate scores ad-look cues (studio lighting, logo end-card, scripted superlatives) and warns past a budget. Distinct from expertise formats where polish helps.
- Effort: M · Priority: high · Status: built (26 Dec 2026, techniqueSweep20261226 + KB n=1/transfer hypothesis, advisory)

### Warranting-cue split: polish buys expertise, not trust; self-disclosure can cost trust
- Category: UGC authenticity / trust cues
- Source: Johnson et al. (2022), Journal of Media Psychology, via PsycNet, https://psycnet.apa.org/record/2021-81556-001 , found 2026-12-26; 2x2x2 experiment with original influencer videos, attributed: production modification raised expertise not trustworthiness; self-disclosure lowered trustworthiness; modification boosted both only when unsponsored, n=1 paper, transfer hypothesis
- What it does: Trust and expertise respond to different cues and can move in opposite directions; in sponsored content heavy production no longer converts into trust, and personal disclosure in a sponsored video can backfire.
- ProofCut application: Prompt/gate split by goal: expertise-led reels get production upgrades; trust-led sponsored reels get restraint — plain disclosure, no scripted intimate self-disclosure beats (buyer real disclosure only, flagged), polish not expected to offset sponsorship. Lint tags beats expertise-cue vs trust-cue.
- Effort: M · Priority: medium · Status: new

### Source x CTA congruence: corporate voice + relational CTA reads least authentic
- Category: UGC authenticity / CTA selection
- Source: Perhat (2026), University of Twente master's thesis, http://essay.utwente.nl/fileshare/file/109670/Friend%20or%20Just%20a%20Brand%20Comparing%20Effects%20of%20User%20vs.%20Brand%20Generated%20Short-Form%20%20Video%20Ads.pdf , found 2026-12-26; 2x3 experiment, 209 participants aged 18-34, attributed: corporate ads with relational CTAs rated significantly less authentic than personal ads (either CTA) and corporate ads with no CTA, n=1 thesis, transfer hypothesis
- What it does: Authenticity depends on fit between who appears to be speaking and what the CTA asks: brand voice borrowing friend-style engagement prompts reads inauthentic, while same CTA from a person, or plain transactional/no CTA from a brand, does not.
- ProofCut application: CTA auto-selection: classify reel voice (personal/creator vs corporate/brand); corporate defaults transactional or no CTA, relational CTAs reserved for personal voice; lint flags corporate+relational pairings and offers congruent rewrite. User override logged.
- Effort: S · Priority: medium · Status: new

## Sweep 2026-12-27 (35 new: 12 Instagram gardening/baking/tattoo/live-music, 12 YouTube vlog/podcast-clip/review/livestream, 11 readings persuasion/choice/saliency/curiosity; backlog 549 -> 584)

### Day-stamped locked-frame timelapse with uneven day jumps
- Category: retention / progress proof
- Source: @interestingasfck.official, Instagram, https://www.instagram.com/reel/DMS8b5OtTI3/ , found 2026-12-27; 514,023 plays, 3,591 likes, 11 comments, n=1
- What it does: One fixed frame while a day counter advances in irregular steps, dense early and wider later; the counter carries elapsed effort and growth reads because nothing else moves.
- ProofCut application: Prompt + lint for long-process source: locked framing, real elapsed-time stamp per clip, dense-early/sparse-late sampling; stamps monotonic and from clip metadata/user input, never invented.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Dormant-point activation rescue with unfinished ending
- Category: transformation / open loop
- Source: @plants_itsavibe, Instagram, https://www.instagram.com/reel/DfnX8_GyjU4/ , found 2026-12-27; 1,827,356 plays, 59,824 likes, 131 comments, n=1
- What it does: Creator admits neglect, treats each bare node individually, cuts to later sprouting at those exact points, ends before full recovery.
- ProofCut application: Pattern fault-admission, point-by-point intervention, delayed proof at same points, end one step before completion; gate proof locations match intervention and withheld state is real, not fake cliffhanger.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Parent-declines / offspring-rises transfer arc, simulated growth disclosed
- Category: visual storytelling / honesty gate
- Source: @mini__gardening, Instagram, https://www.instagram.com/reel/DccktXtTZ_M/ , found 2026-12-27; 427,839 plays, 1,989 likes, 10 comments, n=1
- What it does: Silent locked frame where a succulent leaf roots, a rosette grows and the original leaf shrivels beneath; caption tags it AI/animation, so growth is simulated.
- ProofCut application: One-thing-becomes-another template sharing frame and trading prominence; hard gate simulated/accelerated process carries on-screen simulation label, never presented as real elapsed time.
- Effort: M · Priority: medium · Status: new

### Sampler-rows finale with echo-fill of leftover space
- Category: list format / series payoff
- Source: @emcdowell, Instagram, https://www.instagram.com/reel/DT5iH_okUXx/ , found 2026-12-27; 131,813 plays, 2,063 likes, 54 comments, n=1
- What it does: Sheet cake becomes catalogue of ten piping-texture rows from a lesson series, opened near-complete; leftover space filled by repeating opening patterns, bookending grid.
- ProofCut application: Series-finale template accumulating one row/panel per episode into a physical sampler artifact, open near-complete, close echoing first entry; list exists as object not only captions.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Surprise-inside cut: plain exterior, double reveal on slice-pull
- Category: reveal / reaction audio
- Source: @flourshop, Instagram, https://www.instagram.com/reel/DgvPTjFJny6/ , found 2026-12-27; play count not returned, about 1,000 likes, 5 comments per social.search, n=1
- What it does: Sprinkle cake gives nothing away; knife cut and slice-pull reveal rainbow layers and hollow candy centre spilling, two reveals in one motion carried by child reaction.
- ProofCut application: Reveal grammar withhold interior, one physical action delivers two stacked payoffs, genuine reaction audio kept; lint interior not shown in cover/first frame.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Rotating-perimeter completion: turntable as progress bar
- Category: satisfying process / shot grammar
- Source: @studiosweetly, Instagram, https://www.instagram.com/reel/DeVDBfUsZsW/ , found 2026-12-27; 42,911 plays, 1,482 likes, 14 comments, n=1
- What it does: Static camera, rotating cake, decoration built as stacked perimeter bands, personalised last; rotation shows completion percentage.
- ProofCut application: Capture/edit guidance circular/perimeter tasks fixed camera plus subject rotation, horizontal bands, personalise last; trim to one full turn per band.
- Effort: S · Priority: medium · Status: new

### Design / stencil / finished triptych shown simultaneously
- Category: layout / proof
- Source: @rebelliontattoo.ec, Instagram, https://www.instagram.com/reel/DaZAvgEIJZo/ , found 2026-12-27; 4,366 plays, 43 likes, 0 comments, n=1
- What it does: Vertical triptych holds digital design, stencil transfer and finished tattoo simultaneously, fidelity judgeable in one glance.
- ProofCut application: Layout preset source/transfer/result for fidelity claims; gate same subject, aligned scale, labelled panels.
- Effort: S · Priority: medium · Status: new

### Wipe-clean reveal with diegetic machine sound only
- Category: reveal / sound design
- Source: @tattoostoryco, Instagram, https://www.instagram.com/reel/DcRrguskUmI/ , found 2026-12-27; 69,002 plays, 1,255 likes, 6 comments, n=1
- What it does: Stencil peel, tracing, shading with only tattoo machine buzz, ending wipe clears ink revealing finished piece; wipe is payoff.
- ProofCut application: Sound rule precision-craft keep tool real sound as bed, reserve clean-up wipe/polish/peel as final reveal; flag stock BGM over diegetic craft audio.
- Effort: S · Priority: medium · Status: new

### Cover-up constraint: old mark must vanish under new motif
- Category: transformation / stakes
- Source: @black_art_tattoo_nandyal, Instagram, https://www.instagram.com/reel/DdBlWejhrJw/ , found 2026-12-27; 322,689 plays, 11,526 likes, 4 comments, n=1
- What it does: Opens on existing name tattoo, new lotus sized to swallow it, companion watches, closes multi-angle finished views plus client-artist pose.
- ProofCut application: Transformation template before is constraint design must defeat: show constraint first, size solution to it on camera, end witness plus pose proof.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Gatekeeper permission negotiation before skill reveal
- Category: hook / story structure
- Source: @akstar.eng, Instagram, https://www.instagram.com/reel/DdUueRsOWuj/ , found 2026-12-27; 52,082,095 plays, 118,447 likes, 1,073 comments, n=1
- What it does: Busking band refuses man under own-guitar rule, he negotiates one song, explains technique while setting up, delivers virtuoso playing; refusal creates stakes.
- ProofCut application: Script architecture refusal/rule, negotiation, explain trick, deliver; ethics gate never stage poverty/disadvantage as costume, underdog framing truthful or dropped.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Mic-pass hesitation arc with state captions and ability question
- Category: retention captions / participation
- Source: @theandrewshoe, Instagram, https://www.instagram.com/reel/DQFeKpjEdlr/ , found 2026-12-27; 5,256,507 plays, 282,296 likes, 536 comments, n=1
- What it does: Singer hands mic to hesitant bystander, state captions track reluctance to locked-in, mid-reel question whether he can hit high notes plants checkable payoff, crowd intercut as proof.
- ProofCut application: Caption system label internal-state changes as they happen, one falsifiable ability question before climax, crowd reaction on answer.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1, advisory)

### Choice-card live build with numbered layer announcements
- Category: interactive format / list build
- Source: @laerzmusic, Instagram, https://www.instagram.com/reel/DZ-fjCuSJQm/ , found 2026-12-27; 38,783 plays, 836 likes, 27 comments, n=1
- What it does: Passersby pick one of five vibe cards, musician builds track live announcing numbered layers while headphone listeners react.
- ProofCut application: Format stranger chooses from visible menu, build in numbered layers, recipient reaction; menu shown full before choice, layers numbered on screen.
- Effort: M · Priority: medium · Status: new

### Iceberg withholding plus forward-motion river
- Category: vlog / storytelling structure
- Source: Amplify Views, YouTube, https://www.youtube.com/watch?v=MGj23Vfliso , found 2026-12-27; 368,170 views, 17,047 likes, 381 comments, 18m50s, n=1, title/description/chapter-based not watched
- What it does: Chapters run story-river, storytelling elements, forward motion, tension, iceberg theory: visible current pulling forward while most context submerged and revealed late.
- ProofCut application: Script lint vlog/day-in-life every scene moves stated goal forward or withholds one named fact for later payoff; flag scenes explaining everything up front.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory)

### Structure-first, context-last vlog assembly order
- Category: vlog editing workflow
- Source: Tamara Gabriel, YouTube, https://www.youtube.com/watch?v=_XySZQrHPCE , found 2026-12-27; 5,973 views, 355 likes, 40 comments, 10m06s, n=1, not watched
- What it does: Fixed pass order organise footage, main structure, natural transitions, SFX/music, additional B-roll, context last.
- ProofCut application: Default vlog pipeline lock story spine before B-roll/context inserts; gate context overlays before structure approved.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory)

### Deliberate pace variation, every medium must belong
- Category: vlog retention / pacing
- Source: Gavin Herman, YouTube, https://www.youtube.com/watch?v=C3U1YGwLopU , found 2026-12-27; 60,744 views, 2,943 likes, 80 comments, 8m45s, n=1, not watched
- What it does: Pace like storyteller explicit speed-up vs slow-down, pattern breaks, every medium/asset must belong, motion design serves purpose.
- ProofCut application: Anti-constant-fast-cut gate cut-rate variance, flag uniform high rate and mixed-media inserts mismatched grade/format.
- Effort: M · Priority: medium-high · Status: new

### Quotable-moment transcript mining, top-10 timestamps
- Category: podcast repurposing
- Source: AI FREE STACK, YouTube, https://www.youtube.com/watch?v=-gbBWDdVm_8 , found 2026-12-27; 270 views, 5 likes, 1 comment, 24s, n=1, not watched, creator claims
- What it does: Transcribe, AI ranks ten most quotable moments with timestamps, cut only those.
- ProofCut application: Quotability scorer self-contained claim, no dangling context, emotional/contrarian charge, ranked top-10 in/out timestamps, human picks.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory)

### Legal-to-clip gate plus decomposed viral score
- Category: podcast repurposing / licence honesty
- Source: Crealix AI, YouTube, https://www.youtube.com/watch?v=B697HIkZ-_A , found 2026-12-27; 11 views, 1 like, 3 comments, 9m41s, n=1, not watched, vendor claims
- What it does: Starts which videos may legally be clipped and Creative Commons podcasts, then settings, viral score components, filter/sort, hook titles, music-blocking avoidance, pre-post check.
- ProofCut application: Rights gate own/licensed/CC/unknown-blocked source recorded before third-party clip job; clip score decomposed hook/quotability/length/caption density never opaque.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory)

### Audio-only podcast to scene-synced motion graphics
- Category: podcast repurposing
- Source: Ahacut, YouTube, https://www.youtube.com/watch?v=daI2nWj0We8 , found 2026-12-27; 16 views, 0 likes, 0 comments, 37s, n=1, not watched, vendor claims
- What it does: Contrasts static waveform audiograms against auto-transcribed SRT-synced animated scenes from raw MP3.
- ProofCut application: Audio-only mode segment transcript scenes, visual beat per scene synced captions; lint over 4s unchanged waveform/static frame.
- Effort: L · Priority: medium · Status: new

### Buy-or-skip single-question gauntlet with ranked-slot stakes
- Category: product review format
- Source: EL JEFE REVIEWS, YouTube, https://www.youtube.com/watch?v=_PF3CYQ24qk , found 2026-12-27; 3,060 views, 56 likes, 10 comments, 31s, n=1, not watched
- What it does: Whole short answers buy-or-skip via testing gauntlet plus Top-5 slot stake; disclosure unit sent, not sponsored, maker did not see script.
- ProofCut application: Review template hook binary question plus ranked-slot stake, each test votes, verdict forced, auto disclosure gate sent/sponsored/own money.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory; merged with money-ledger audit)

### Own-money year ledger with on-screen correction
- Category: product review / comparison
- Source: Tech Gyaan By Shashank, YouTube, https://www.youtube.com/watch?v=Rt7XACssIGY , found 2026-12-27; 584 views, 10 likes, 8 comments, 18m10s, n=1, not watched
- What it does: Gadgets ranked by category, each approx price paid, zero-sponsor claim, buy/skip verdict, written correction where spoken figures wrong.
- ProofCut application: Money-ledger card paid price, current/resale, loss/gain, verdict; correction card when spoken number wrong, trust beat not silent edit.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory; merged with buy-or-skip audit)

### Round-by-round official-numbers scoreboard, no-estimate round
- Category: comparison format
- Source: LEONIDA FILES, YouTube, https://www.youtube.com/watch?v=CV4d03Mf5o4 , found 2026-12-27; 112 views, 2 likes, 1 comment, 4m55s, n=1, not watched
- What it does: Versus scored round by round only official/published numbers sources listed; no official number means no fan estimate; final scoreboard plus vote CTA.
- ProofCut application: Versus template persistent score bug, one criterion per round, source caption per number, unsourced estimate labelled or round no-score.
- Effort: M · Priority: medium-high · Status: new

### Live stream markers as clip seeds
- Category: livestream clipping
- Source: Content Delta, YouTube, https://www.youtube.com/watch?v=nqGw-6-uTRE , found 2026-12-27; 132,474 views, 4,073 likes, 43 comments, 41s, n=1, not watched
- What it does: Drop stream markers during live session so highlights pre-flagged instead of scrubbing VOD.
- ProofCut application: Marker ingestion timestamp lists as clip seeds ranked above AI-found, expand context around marker draft short.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory; merged with transcript-hybrid audit)

### Transcript-first highlight detection plus manual-edit hybrid
- Category: livestream clipping
- Source: PxPxn, YouTube, https://www.youtube.com/watch?v=9YCxtEMEx6A , found 2026-12-27; 104 views, likes not returned, 3 comments, 4m10s, n=1, not watched
- What it does: Timestamped VOD transcript, LLM identifies highlights and structures shorts, manual editing pass.
- ProofCut application: VOD mode transcript to candidates with rationale and hook line, human approve/reject, auto rough-cut; rationale auditable not black-box.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB n=1 not watched, advisory; merged with markers audit)

### Pre-clipped vertical download, dual-fit layout, distributed triggers, pre-post check
- Category: livestream clipping
- Source: Cpaws Music, YouTube, https://www.youtube.com/watch?v=nyFex95-lkY , found 2026-12-27; 631 views, 16 likes, 6 comments, 8m01s, n=1, not watched
- What it does: Clip live, download vertical captioned, facecam/gameplay fit, recover old moments, mods/chat/voice triggers, 10-second pre-post check.
- ProofCut application: Ingest pre-clipped verticals without re-crop damage, dual-fit solver, trigger provenance logged, mandatory pre-post checklist gate.
- Effort: M · Priority: medium-high · Status: new

### Active public freely chosen pledge, not covert foot-in-the-door
- Category: persuasion / commitment / CTA
- Source: Becisions synthesis, web, https://becisions.com/dictionary/terms/commitment-and-consistency , found 2026-12-27; attributed meta-analysis r about .15 foot-in-door, explicit chosen pledges behaviour change in environmental meta-analysis, secondary synthesis transfer hypothesis
- What it does: Commitment binds when first act active public effortful freely chosen; covert small-yes weaker and can reverse.
- ProofCut application: Optional end-card viewer writes own specific pledge action and day, labelled public_pledge_cta, lint disguised escalation/hidden ask, preserve no-pledge variant.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory; merged with advice-ask audit)

### Second-mint reciprocity, promised part plus tailored extra
- Category: persuasion / reciprocity
- Source: Hexpandify summary Strohmetz et al 2002, web, https://www.hexpandify.com/blog/reciprocity-in-sales-the-second-mint , found 2026-12-27; attributed tips 18.95% none, 19.59% one, 21.62% two at once, 22.99% returned extra, 20 tables per condition one restaurant, transfer hypothesis
- What it does: Same total gift stronger when part arrives as apparently extra personal gesture; delivery/tailoring matters.
- ProofCut application: Structure main promised value, apparent close, one genuinely useful audience-specific extra tagged reciprocity_extra; real added value not withheld core, no fake spontaneity or repayment demand.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Synchrony plus shared goal unity opening
- Category: persuasion / unity / participation
- Source: The Why We Project synthesis, web, https://www.thewhyweproject.com/articles/what-is-the-unity-principle-of-persuasion , found 2026-12-27; attributed synchronous activity cooperation experiments, transfer hypothesis
- What it does: Unity stronger doing something in step toward common aim than shared label; identity active at request moment.
- ProofCut application: unity_synchrony_open count-in/clap/repeated phrase/mirrored movement toward named shared goal, CTA while salient; lint invented tribal labels unsupported identity.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Ask for advice, not opinion or expectations
- Category: persuasion / unity / comment CTA
- Source: Phys.org Liu and Gal 2011, web, https://phys.org/news/2011-01-intimacy-consumers-donors.html , found 2026-12-27; attributed advice increased patronage likelihood, expectations distancing, paid advice removed effect, transfer hypothesis
- What it does: Advice places respondent beside creator shaping next step; opinion judgement outside, expectations service frame.
- ProofCut application: Classify comment prompts advice/opinion/expectations, prefer bounded advice tied real next decision, flag advice ask with no planned use.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory; merged with pledge audit)

### Newly scarce with real reason shown
- Category: persuasion / ethical scarcity
- Source: The Why We Project synthesis, web, https://www.thewhyweproject.com/articles/only-two-left-in-stock , found 2026-12-27; attributed meta-analysis 416 effect sizes 131 studies product-type interactions, mostly purchase intentions, transfer hypothesis
- What it does: Change in availability and reason carry information; static few-left badge weaker than truthful capacity taken/batch closing/deadline.
- ProofCut application: Scarcity router truth gate buyer supplies verifiable limit/current state/reason/expiry, frame demand/supply/time by offer type, block evergreen countdown invented stock repeated last chance.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Authority relevance-and-fit router
- Category: persuasion / authority
- Source: The Why We Project synthesis, web, https://www.thewhyweproject.com/articles/what-is-authority-bias , found 2026-12-27; attributed expertise carries low relevance, argument quality high relevance, speaker-product fit, transfer hypothesis
- What it does: Title/uniform can carry low-stakes claim, interested viewers need checkable reasoning, authority weakens field mismatch.
- ProofCut application: Classify relevance/stakes; low relevance verified role cue may open, finance/health/purchase require checkable method/number/comparison/limitation alongside credential; lint mismatched costume authority.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Many options to attract, one named default to commit
- Category: choice architecture / CTA
- Source: QuotedMind and Fleshtimer syntheses, web, https://quotedmind.com/articles/choice-overload-evidence and https://fleshtimer.myomumu.com/blog/paradox-of-choice-decision-architecture , found 2026-12-27; attributed jam 24 vs 6 attraction/purchase split, near-zero average overload meta, default d=0.68 attributed, transfer hypothesis
- What it does: Range helps attraction/browsing while burdening commitment; named recommended default gives uncertain viewers ideal point without deleting set.
- ProofCut application: Separate hook abundance from CTA commitment, closing names one recommended starting option who for and next action, alternatives caption/pinned/follow-up; lint equal-weight closing options, default honestly justified.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Repeated-decision closure instead of decision-fatigue claims
- Category: choice architecture / series design
- Source: Barriers synthesis, web, https://barriers.info/journal/decision-fatigue-household/ , found 2026-12-27; attributed preregistered replications d=0.04 and 0.06 vs earlier 0.62, remedy labelled argument, transfer hypothesis
- What it does: Willpower-battery mechanism not dependable; safer target avoid repeated reopening same unresolved choice.
- ProofCut application: Series standing decision plan/rule/criterion fixed across episodes unless new info, close one decision state reopen trigger; prohibit decision-fatigued physiological claims.
- Effort: S · Priority: medium · Status: new

### Abrupt onset beats colour-only highlighting, relative saliency
- Category: visual saliency / first frame
- Source: Chen et al 2023 and Cerebral Cortex relative-saliency study, web, https://pubmed.ncbi.nlm.nih.gov/36946491/ and https://academic.oup.com/cercor/article/34/4/bhae176/7659154 , found 2026-12-27; attributed abrupt onset stronger capture than colour singleton, blurring competitor promotes another, lab transfer hypothesis
- What it does: Saliency relative; sudden appearance outranks recolouring, dimming one competitor can promote another unintended element.
- ProofCut application: Prefer timed onset/pop-in/new outline over static colour change; relative-saliency check face/caption/logo/product/signage when dimming, onset frequency low.
- Effort: M · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Remembered item inside curiosity-anticipation window
- Category: curiosity / brand placement
- Source: Medscape Gruber et al Neuron 2014, web, https://www.medscape.com/viewarticle/832955 , found 2026-12-27; attributed recall 70.6% high-curiosity vs 54.1% low, incidental face recognition small significant, lab transfer hypothesis
- What it does: Curiosity may improve encoding awaited answer and material encountered while waiting.
- ProofCut application: Quiz/mystery/ranking place one brand cue/product name/key term during anticipation after question before payoff, tag curiosity_window_asset, limit one incidental item.
- Effort: S · Priority: high · Status: built (27 Dec 2026, techniqueSweep20261227 + KB transfer hypothesis, advisory)

### Expression-saturation check, not stock shocked face
- Category: face cues / cover
- Source: ThumbSignal review, web, https://thumbsignal.com/en/blog/do-thumbnail-arrows-red-circles-and-shocked-faces-still-work , found 2026-12-27; attributed no published CTR study arrows/circles/shocked faces, creator closed-mouth test unpublished figures n=1, transfer hypothesis
- What it does: Common expression stops differentiating when category uses it everywhere; readable expression matching promise differing local norm matters.
- ProofCut application: Cover-expression audit vs recent/category covers flag repeated open-mouth shock mismatch identical batch, generate truthful alternative expression.
- Effort: M · Priority: medium · Status: new

## Sweep 2026-12-28 (35 new: 12 Instagram barber/sneaker-restoration/jewellery/dental, 12 YouTube finance/science/history-map/language explainers, 11 readings awe/progress/co-creation/fresh-start/identity/construal/mere-exposure; backlog 584 -> 619)

### Quantified-goal consultation interview before the cut
- Category: barber transformation / hook structure
- Source: @nguyensteadycutting, Instagram, https://www.instagram.com/reel/DdEyJFUJiX4/ , found 2026-12-28; 10,255,598 plays, 501,130 likes, 3,570 comments, n=1
- What it does: Before any cutting, the barber interviews the seated client on camera: his age, how many years younger he wants to look (a specific number range), the occasion it is for, and whether the barber may decide the style himself. The cut then plays as an attempt to hit that stated numeric target, and the mirror reaction closes the loop.
- ProofCut application: Prompt rule for service transformations with a customer present: open with a 3-question consultation beat (current state number, target number, occasion/deadline) captured as structured slots; lint flags a reveal whose promised target number was never stated on screen, and the closing caption restates target vs result. Automatic selection prefers consultation audio over music-only process when both exist.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### Gesture-triggered style roulette on one locked face
- Category: barber transformation / transition mechanic
- Source: @moohammad_hamze, Instagram, https://www.instagram.com/reel/DOfimYPjQJh/ , found 2026-12-28; 2,359,500 plays, 46,320 likes, 595 comments, n=1 (styles appear digitally simulated, not real cuts)
- What it does: The camera stays locked on one caped client while foreground hands snap/fist-bump; each gesture instantly swaps his whole hairstyle to a different finished look, cycling several options on the same face and framing before settling on the final one. No process footage at all.
- ProofCut application: Template for style/product option showcases: locked subject framing, one repeatable physical trigger gesture, each trigger swaps exactly one variable (hairstyle, colour, outfit) so options are directly comparable; gate requires simulated/AI-swapped variants to be labelled as previews, never presented as real completed work, and lint checks framing drift between swaps.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### House-call journey plus aspirational client label
- Category: barber transformation / narrative frame
- Source: @hriiziio_ozho, Instagram, https://www.instagram.com/reel/DOEjGrnjFex/ , found 2026-12-28; 4,098,137 plays, 186,652 likes, 436 comments, n=1
- What it does: Opens with on-screen text framing the client by an aspirational status label and city, then follows the barber's actual travel (street, auto-rickshaw, alley, lift) and tool setup in the client's home before the fade itself. The mismatch between the grand label and the ordinary journey is what viewers argue about in comments.
- ProofCut application: Automatic selection for mobile/at-home services: structure as status-label hook → travel/setup proof → service → mirror check, keeping one deliberately ordinary detail (transport, room) against the aspirational label; lint flags status labels the footage cannot support as unverified claims needing buyer confirmation before export.
- Effort: S · Priority: medium-high · Status: new

### Thrift-hunt sourcing open, money-saved close
- Category: sneaker restoration / narrative frame
- Source: @theshowlorios, Instagram, https://www.instagram.com/reel/DYF2BKAP17S/ , found 2026-12-28; 219,952 plays, 2,938 likes, 18 comments, n=1
- What it does: Starts in a thrift-store shoe aisle pulling the wrecked pair off the shelf, so the object is found, not handed over; restoration runs clean, machine-wash laces, repaint, re-glue and clamp; the final line converts the whole process into a single money-saved figure versus buying new.
- ProofCut application: Prompt template for restoration/flip niches: sourcing shot (where found, condition at find) as beat one, process beats, closing quantified saving/value figure supplied by the buyer; lint requires the closing figure to appear on screen and flags savings claims with no stated comparison price.
- Effort: S · Priority: medium-high · Status: new

### Trace-caliper-dye fabrication of the missing part
- Category: sneaker restoration / craft proof
- Source: @revivalservicesindia, Instagram, https://www.instagram.com/reel/DYaKj_uzW7n/ , found 2026-12-28; 5,233,700 plays, 19,933 likes, 89 comments, n=1
- What it does: Instead of cleaning, the technician manufactures a replacement outsole section: tracing the original tread onto paper, cutting fresh rubber to the tracing, carving tread lines with a rotary tool, checking thickness with calipers, dyeing it to match, then bonding it on. Each measurement step is shown, not narrated.
- ProofCut application: Knowledge Book + automatic selection for repair services: when footage contains a fabricated part, order beats as trace/template → cut → measure with a visible instrument → colour-match → fit; lint flags repair claims where no measurement or fit-check shot exists, and prompt at ingest for the instrument shot if missing.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### Sceptic comment pinned on screen as the test brief
- Category: sneaker restoration / proof structure
- Source: @theshowlorios, Instagram, https://www.instagram.com/reel/Da_JEKPSII9/ , found 2026-12-28; 327,036 plays, 8,688 likes, 44 comments, n=1
- What it does: Opens by displaying a real doubting comment about the product (cleaner works, conditioner does not) as an on-screen card, then chooses the worst faded pair available and runs the full process specifically as a public test of that doubt, ending on the restored result.
- ProofCut application: Prompt rule for product/service demos: mine the account's own comments for the sharpest specific doubt, open with that comment card legible for at least 1.5s, and structure the demo as a test of exactly that claim; gate blocks fabricated or edited comment cards and requires the tested claim to match what the footage actually shows.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### Customers make it themselves, symbol encoded in the design
- Category: jewellery making / experience format
- Source: @lukemabbott, Instagram, https://www.instagram.com/reel/DSiEkn-iBOG/ , found 2026-12-28; 597,082 plays, 7,418 likes, 72 comments, n=1
- What it does: A couple makes their own wedding rings under a jeweller's guidance: aprons on, sketching, hammering, soldering, texturing, polishing, a food break mid-session, and trying the rings on together. The design carries a private symbol (three stones standing for a constellation from when they met), explained in voiceover.
- ProofCut application: Template for workshop/experience businesses: customer-hands-on beats interleaved with instructor guidance, one mid-session human break beat, and a stated symbol/meaning slot the buyer supplies for the finished piece; automatic selection prefers customer hands over staff hands, lint flags experience reels with no meaning/story beat before the try-on close.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory; merged with IKEA-effect audit)

### Folklore origin journey: book, sketch, enamel, signet
- Category: jewellery making / brand world
- Source: @cecejewelleryofficial, Instagram, https://www.instagram.com/reel/DcrDbLfCijo/ , found 2026-12-28; 28,435 plays, 1,203 likes, 80 comments, n=1
- What it does: The piece is introduced through a moody walk in winter woods to ruins, then old illustrated books, a hand sketch of the motif, and only then the bench work: forging, hand-engraving, grinding enamel pigment, painting under magnification, setting stones as stars. The finished signet reads as an artefact from that world, not a product shot.
- ProofCut application: Generation prompt structure for premium craft brands: world/origin beat (place, source material, sketch) before any bench footage, motif shown in sketch form first so viewers can track sketch-to-object fidelity; lint checks the sketch and finished motif both appear and match, and caps origin footage so process still dominates runtime.
- Effort: M · Priority: medium-high · Status: new

### Wire-in-clay mould broken open as the reveal
- Category: jewellery making / reveal mechanic
- Source: @thejewellerymaker, Instagram, https://www.instagram.com/reel/DND1yQpShus/ , found 2026-12-28; 4,017,623 plays, 93,990 likes, 485 comments, n=1
- What it does: Gold wire is bent with tweezers into an ornate symmetrical motif on a black clay board, buried layer by layer in white paste, torched to fuse, then the hardened mould is cooled and broken open so the finished pendant emerges from inside it, gemstone already set. The object is hidden for most of the reel.
- ProofCut application: Automatic selection for mould/casting processes: keep the finished object concealed inside the mould until a single break-open reveal beat, with motif-building shown in macro before burial; lint flags casting reels that show the finished piece early and then repeat the reveal, wasting the concealment.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### Split-screen expert narrates mystery substance in procedure footage
- Category: dental clinic explainer / reaction format
- Source: @thebentistofficial, Instagram, https://www.instagram.com/reel/Dc8-6aIB0ui/ , found 2026-12-28; 106,579 plays, 1,024 likes, 7 comments, n=1 (lower procedure footage source/licence not stated)
- What it does: The dentist occupies the top half reacting to close-up procedure footage below, guessing at each step before naming it; the hook is identifying one unnamed coloured substance, and the explanation lands through a household analogy for how the treated surface grips the filling material.
- ProofCut application: Template for clinic/professional explainers using procedure B-roll: expert face top, procedure bottom, one unnamed element posed as the question in the first 2 seconds and named only after its function is shown, closing with a single everyday analogy; gate requires B-roll licence/consent recorded and medical claims reviewed by the practitioner, lint flags analogy with no literal explanation alongside.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### Five versus-pairs, one difference each, stick-figure presenter
- Category: dental clinic explainer / comparison structure
- Source: @klinika_dental, Instagram, https://www.instagram.com/reel/DcL3MzWqquU/ , found 2026-12-28; 39,494 plays, 1,055 likes, 2 comments, n=1
- What it does: Five commonly confused treatment pairs are run back to back in identical format: both names shown, a simple 3D illustration of each, and exactly one distinguishing sentence per side (what it covers, fixed vs removable, repair vs remove). A minimal stick figure presents, keeping attention on the contrast.
- ProofCut application: Generation prompt template for confused-pair education in any niche: fixed pair card, matched illustrations at identical scale/angle, one difference sentence per side, no extra claims; lint enforces sentence parity between sides and flags pairs where one side gets a benefit claim the other does not, keeping comparisons fair and scannable.
- Effort: M · Priority: medium-high · Status: new

### Cheap unknown tool, price first, comment-keyword close
- Category: dental clinic explainer / product demo
- Source: @drsnehabokadia, Instagram, https://www.instagram.com/reel/DahsA0yy3Mf/ , found 2026-12-28; 184,263 plays, 1,242 likes, 4,256 comments, n=1 (demo footage appears third-party, licence unknown, technique only)
- What it does: A little-known low-price aid for brushing children's teeth is framed by its small price and the claim almost nobody locally knows it; footage shows it holding a toddler's mouth open so even back teeth are visible during brushing, benefits listed as four short words, and the close asks viewers to comment one keyword for the link and share with other parents.
- ProofCut application: Prompt template for practitioner product demos: price anchor and unknown-locally framing in the first 2 seconds, visibility proof shot (the thing you could not see before, now seen), four-word benefit stack, single comment-keyword CTA; gate requires demo footage rights/consent verified (child footage especially) and price checked current before export, lint flags keyword CTA with no fulfilment link set up.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1, advisory)

### Time-beats-amount snowball race plus Rule-of-72 save card
- Category: finance explainer / comparison race
- Source: FinanceZync, YouTube, https://www.youtube.com/watch?v=qyNH2eiOzBg , found 2026-12-28; 65 views, 0 likes, 0 comments, 11s, n=1, not watched
- What it does: Description frames an early smaller saver (Person A) still winning because returns earn their own returns, then gives a save-worthy Rule of 72 doubling shortcut with an illustrative-only, not-a-guarantee caveat.
- ProofCut application: Finance template auto-builds a two-person race (earlier/smaller vs later/larger) with the crossover year marked, ends on one saveable formula card; gate requires stated rate, years, contribution and illustrative-not-guaranteed label before any compounding claim renders.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory; merged with times-25 audit)

### Recurring-cost times-25 permanent-number multiplier
- Category: finance explainer / cost reframing
- Source: The Dollar Guide  Finance , YouTube, https://www.youtube.com/watch?v=tr6QgctiIDg , found 2026-12-28; 81 views, 0 likes, 0 comments, 1m19s, n=1, not watched
- What it does: Creator claim, from description: a forgotten $15/month subscription is reframed by running FIRE math backwards, yearly spending times 25, as about $4,500 added to the amount needed invested to retire.
- ProofCut application: Prompt rule for subscription/recurring-cost scripts: show sticker price, annualised cost, then the times-25 capitalised figure as three stacked numbers with the multiplier named on screen; lint flags the big number if the multiplier, period or creator-claim basis is not shown beside it.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory; merged with snowball-race audit)

### Mistake list where each item carries labelled assumptions and a sensitivity beat
- Category: finance explainer / list structure
- Source: Money Math Lab, YouTube, https://www.youtube.com/watch?v=MGcmbruNT4o , found 2026-12-28; 2 views, 0 likes, 0 comments, 5m58s, n=1, not watched
- What it does: Seven investing mistakes (timing, fees, panic selling, concentration, chasing returns, excess cash, short-term money in stocks) each get step-by-step on-screen numbers, every assumption labelled, plus what changes the answer so viewers can rerun it with their own figures; chapters close with what-to-do-instead and takeaways.
- ProofCut application: List-format gate for money/quant claims: each item must carry assumption chips (rate, horizon, amount) and one sensitivity line naming the input that flips the result; items with a bare cost figure and no assumptions are flagged assertion-only, and the list must end with a replacement action, not just mistakes.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory)

### Prediction lock-in before a simultaneous-drop reveal, caveat after
- Category: science explainer / myth test
- Source: Factverz, YouTube, https://www.youtube.com/watch?v=fCGYxEsBS8A , found 2026-12-28; 65 views, 3 likes, 0 comments, 1m00s, n=1, not watched
- What it does: Opens by forcing a choice between a bowling ball and a feather dropped together, states most people pick the ball, then reveals equal fall in a vacuum at the same gravitational rate, with the air-resistance caveat for the feather handled after the reveal.
- ProofCut application: Science/myth template requires a two-option prediction lock-in in the first beat (options held on screen, answer withheld), simultaneous reveal, then a mandatory caveat card naming the condition the result depends on; lint flags myth scripts that reveal before the viewer can commit or that drop the condition.
- Effort: S · Priority: medium-high · Status: new

### Volume-nesting ratio chain with melted-pour caveat
- Category: science explainer / scale comparison
- Source: How Big, Really?, YouTube, https://www.youtube.com/watch?v=CjCyX6j-izg , found 2026-12-28; 380,335 views, 1,649 likes, 21 comments, 18s, n=1, not watched
- What it does: Answers how many Earths fit in the observable universe by chaining volume ratios (Earths in Jupiter, Jupiters in the Sun, Suns in a giant star, then the universe) and explicitly caveats that counts assume melted-down pouring, real spheres leave gaps, and the larger bodies are not solid containers.
- ProofCut application: Scale template builds a nested-container ratio chain where each step shows the multiplier and running product, auto-selected for how-many-fit questions; gate requires the idealisation caveat (gaps, non-solid, sphere assumption) on the final card whenever a fit-count is claimed.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory)

### Same-event replay from an outside viewpoint to show the invisible force
- Category: science explainer / viewpoint replay
- Source: wonderveal, YouTube, https://www.youtube.com/watch?v=ClJUSxfS9sw , found 2026-12-28; 1,241 views, 16 likes, 0 comments, 48s, n=1, not watched
- What it does: A bus braking is shown from inside, then the same stop is replayed from the sidewalk so inertia becomes visible: floor friction slows the shoes while the upper body keeps moving, contrasted with grabbing the rail.
- ProofCut application: Explainer rule for force/motion topics: show the felt inside view first, replay the identical event from a fixed outside viewpoint with body-part motion vectors, then the with-intervention variant; lint flags single-viewpoint force explanations where the mechanism cannot be seen.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory)

### Stair-border traced treaty step by step, plus who was not at the table
- Category: history/map explainer / border origin
- Source: Pulse Dose, YouTube, https://www.youtube.com/watch?v=cOL7bGO2HDA , found 2026-12-28; 1,215 views, 16 likes, 1 comment, 1m18s, n=1, not watched
- What it does: Explains a stair-shaped border by tracing the 1819 Adams-Onís Treaty line segment by segment (river, north, river, north, parallel to the Pacific), notes the land swaps, that one segment survives today, and that the Indigenous peoples living there were not party to the treaty.
- ProofCut application: Map-history template animates the border being drawn one named segment at a time with date and instrument labelled per segment, then a present-day overlay and an affected-but-absent parties beat; gate blocks border-origin scripts that show only the final shape with no drawing sequence or date.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory; merged with shoelace-transplant audit)

### Shoelace stretch transplant plus terrain-constraint cause
- Category: map explainer / scale transplant
- Source: Orion Geo Explained, YouTube, https://www.youtube.com/watch?v=VB3RykUH2Rk , found 2026-12-28; 1,440 views, 20 likes, 1 comment, 1m29s, n=1, not watched
- What it does: Chile's length is made graspable by stretching it across a familiar span (roughly London to Baghdad) against its narrow width, then explained by constraint: ocean on one side, Andes on the other, so growth went lengthwise, with a later war fixing the northern coast.
- ProofCut application: Geography template pairs a shape transplant onto a familiar city-pair span with a two-sided constraint diagram (what blocks each direction) before any history beat; lint flags shape facts stated as bare kilometres with no familiar-span comparison or constraint cause.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory; merged with stair-border audit)

### Pick-your-border menu of real historical extents
- Category: history/map explainer / counterfactual choice
- Source: Unnamed Mapper, YouTube, https://www.youtube.com/watch?v=jhqd_wEJa9A , found 2026-12-28; 436,413 views, 7,510 likes, 351 comments, 27s, n=1, not watched
- What it does: Presents several real historical extents for one country (regional, language-union, empire, 1730 monarchy, older empire) as selectable options and asks viewers which they would pick, turning alternate history into a comment vote.
- ProofCut application: Choice-menu template for history/geography: 4-5 options, each a documented historical extent labelled with era, shown at identical map scale and projection, closing on an explicit pick-one vote; gate rejects invented borders presented alongside real ones without an invented label, and mismatched scales between options.
- Effort: M · Priority: medium-high · Status: new

### Hear it, pick the picture before the timer, then say both
- Category: language learning / minimal-pair quiz
- Source: English That Sticks Daily 🎬, YouTube, https://www.youtube.com/watch?v=hQrOvUQbf1g , found 2026-12-28; 241 views, 7 likes, 1 comment, 25s, n=1, not watched
- What it does: One minimal pair (bag vs bug) with IPA and mouth-shape cues for each vowel, viewer picks the matching picture before a timer ends, then says both words aloud; numbered as one of a 50-pair series with a comment prompt asking which was heard first.
- ProofCut application: Pronunciation template auto-sequences hear, timed picture-pick with the answer withheld, mouth-shape/IPA reveal, say-both production beat; gate requires the pick window to be silent of the answer in captions and audio, and series numbering to be consistent across a batch.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB n=1 not watched, advisory)

### False-friend danger hook with rapid trap list and self-test close
- Category: language learning / vocabulary traps
- Source: Wortzy – German Words Daily, YouTube, https://www.youtube.com/watch?v=ceDrH7jP7pg , found 2026-12-28; 1,055 views, 1 like, 0 comments, 43s, n=1, not watched
- What it does: Opens on the most embarrassing trap (a word that looks like gift but means poison), runs five look-alike words with their real meanings, and closes by asking which one caught the viewer.
- ProofCut application: Vocabulary-list rule: order traps by embarrassment/consequence, strongest first as the hook, each item shown as look-alike word crossed to real meaning with audio; lint flags alphabetical or random ordering and lists with no self-test close.
- Effort: S · Priority: medium-high · Status: new

### Single false friend staged as an accidental promise
- Category: language learning / vocabulary consequence
- Source: Julia Mirku, YouTube, https://www.youtube.com/watch?v=Pea03J56EpQ , found 2026-12-28; 209 views, 4 likes, 0 comments, 26s, n=1, not watched
- What it does: One word is taught through the social consequence of misusing it: saying it in a payment sentence accidentally makes a firm promise, because it means in-the-end in English while looking like maybe in several European languages, followed by a correct example sentence.
- ProofCut application: Single-word template requires a consequence sentence first (what the learner accidentally commits to, orders, or implies), then the cross-language look-alike explanation, then one correct-use sentence; gate flags definition-only word shorts with no misuse consequence.
- Effort: S · Priority: medium · Status: new

### Awe small-self beat: vast scale first, collective payoff, then the ask
- Category: emotion and sharing (awe)
- Source: APA summary of Piff et al. (2015), web, https://www.apa.org/news/press/releases/2015/05/altruistic-behavior , found 2026-12-28; attributed evidence note: five studies as reported, first sample over 1,500 US respondents, other groups 75-254, awe inductions associated with more prosocial behaviour in every experiment reported, authors attribute this partly to a diminished sense of self, transfer hypothesis
- What it does: Distinct from general high-arousal shareability already in the backlog: perceived vastness that does not fit the viewer's current frame shrinks self-focus and shifts attention toward a larger group or cause, which the authors link to generosity and helping rather than to excitement alone.
- ProofCut application: For nature, science, charity, community and achievement niches, prompt rule requires one true scale-establishing shot or number early (human against landscape, crowd, system, timescale), a beat naming the larger whole the viewer belongs to, and only then a prosocial/share ask; lint flags awe-labelled scripts with no scale cue or with a self-congratulatory CTA immediately after the vastness beat. Guardrail: no fabricated scale, no disaster/threat footage used to manufacture awe for a sales ask.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory)

### Goal-gradient progress display: show done early, remaining late, rescue the middle
- Category: retention and series structure (goal gradient)
- Source: Rework synthesis of Kivetz, Urminsky and Zheng (2006), Bonezzi et al. (2011) and Koo and Fishbach (2012), web, https://resources.rework.com/libraries/laws-and-effects/goal-gradient-effect , found 2026-12-28; attributed evidence note: synthesis reports inter-purchase time falling 20% from first to last café stamp, motivation lowest roughly halfway in Bonezzi et al. as reported, and completed-progress focus helping early while remaining-progress focus helps late in Koo and Fishbach as reported; synthesis cautions exact percentages are setting-specific, transfer hypothesis
- What it does: Effort rises as a finish feels near, sags in the middle when neither start nor finish feels close, and responds to whichever progress number is smaller: amount done early, amount left late.
- ProofCut application: List, challenge, transformation and series templates get a progress-state field per beat; renderer/prompt shows completed count in the first half and remaining count in the second half, and the planner inserts a genuine midpoint sub-finish (mini-result, checkpoint reveal) instead of a flat middle item. Lint flags numbered reels over five items with no midpoint payoff and progress captions that keep showing the larger, discouraging number late. Counts must be truthful to the actual item total.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory; merged with endowed-progress audit)

### Endowed progress head start, honestly credited and only at the start
- Category: CTA and challenge design (endowed progress)
- Source: Shakil synthesis of Nunes and Dreze (2006) and Zhang and Huang (2010), web, https://imdshakil.com/endowed-progress-effect-ux/ , found 2026-12-28; attributed evidence note: synthesis reports 34% completion for a ten-stamp card with two pre-filled versus 19% for a blank eight-stamp card at identical effort in one car-wash field experiment, and reports situational credit reducing commitment when progress is already high; single-setting figures, direction only, transfer hypothesis
- What it does: A task framed as already begun and incomplete pulls harder than the same task framed as not yet started, but free credit handed over late can signal the goal was not worth much and reverse the effect.
- ProofCut application: Challenge, course, habit and onboarding-style reels may open by crediting only progress the viewer genuinely already has (setup done, day zero logged, first item already shown in the hook) with the reason stated on screen; prompt bans invented pre-filled progress, fake percentages and late-stage freebies. Lint flags head-start claims with no verifiable completed step and any endowed credit introduced after the midpoint, where copy must credit the viewer's own effort instead.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory; merged with goal-gradient audit)

### IKEA-effect participatory completion: viewer finishes one real step
- Category: co-creation and engagement (IKEA effect)
- Source: Edgepedia synthesis of Norton, Mochon and Ariely (2012) and later work, web, https://www.edgepedia.org/ikea-effect , found 2026-12-28; attributed evidence note: synthesis reports builders bidding $0.78 versus $0.48 for an identical box and a 2026 meta-analysis of 55 studies and 5,454 participants at d = 0.57 as reported, with the boundary condition that valuation gains disappear when the creation is destroyed or left incomplete, transfer hypothesis
- What it does: People value what they helped make more than an identical finished thing, but only when their effort ends in successful completion; effort that fails or is undone does not produce the premium.
- ProofCut application: DIY, recipe, fitness, study and product templates gain an optional viewer-completion beat: one small, genuinely doable step the viewer performs or chooses (pick the variant, do the rep, fill the blank, assemble the last piece) followed by an explicit completion reveal that shows their version finished. Lint flags participatory prompts with no completion payoff, steps too hard to finish in the moment, and fake choices where the outcome is identical either way. Never withhold safety-critical instruction to force participation.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory; merged with customers-make audit)

### Audience-ideated label: credit real viewer input where non-participants can see it
- Category: co-creation and social proof (customer-ideated)
- Source: ResearchGate record of Nishikawa, Schreier, Fuchs and Ogawa field experiments, web, https://www.researchgate.net/publication/320189847_The_Value_of_Marketing_Crowdsourced_New_Products_as_Such_Evidence_from_Two_Randomized_Field_Experiments , found 2026-12-28; attributed evidence note: record reports labelling products as customer-ideated raising actual market performance by up to 20% across two randomized field experiments in food and electronics as reported, attributed by the authors to a quality inference that such products address customer needs better, transfer hypothesis
- What it does: Even people who did not participate respond to honest evidence that a thing came from audience ideas, because they infer it was shaped by needs like theirs; the label itself, not only the improved product, carries part of the effect.
- ProofCut application: Series planner adds a provenance field (viewer-suggested topic, comment-chosen variant, poll winner) and, only when true, the hook or pinned caption states that origin plainly with the source comment/poll referenced; follow-up reels close the loop by showing the suggestion being used. Lint blocks audience-ideated wording with no recorded suggestion behind it and flags repeated provenance claims across a batch where input was not actually used. No fabricated comments, polls or winners.
- Effort: S · Priority: medium-high · Status: new

### Fresh-start landmark scheduling: launch starts on a felt new chapter
- Category: publishing timing and habit content (fresh start)
- Source: Neural Nudges synthesis of Dai, Milkman and Riis (2014) and later studies, web, https://neuralnudges.org/articles/fresh-start-effect , found 2026-12-28; attributed evidence note: synthesis reports gym visits up 33.4% at week start and goal sign-ups up 62.9% at week start and 145.3% at year start in the 2014 archival studies as reported, while noting these measure starting, not persistence, and reporting weaker or mixed later results, transfer hypothesis
- What it does: Dates that feel like a new chapter separate a past self from a current one and raise the rate at which people begin aspirational behaviour; the lift is about starting, and anticipating a landmark can also license slacking before it arrives.
- ProofCut application: Batch/scheduling planner tags start-oriented reels (new habit, challenge day one, reset, beginner series) and proposes the nearest honest landmark slot (Monday, month start, term start, festival or personal milestone the creator names) with hook copy naming that chapter boundary; each landmark launch must pair with a day-two and midpoint follow-up already planned, since starting is not sticking. Lint flags fresh-start copy on evergreen content with no real date tie and countdown copy that tells viewers to wait instead of starting now.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory)

### Identity-noun CTA: name the kind of person, not only the action
- Category: CTA language (identity framing)
- Source: National Geographic report of Bryan, Walton, Rogers and Dweck (2011), web, https://www.nationalgeographic.com/science/article/the-power-of-nouns-tiny-word-change-increases-voter-turnout , found 2026-12-28; attributed evidence note: report gives turnout of 96% versus 82% in one experiment with 133 registered Californians and about 90% versus 79% in a second with 214 New Jersey voters as reported, for noun wording over verb wording; voting context, large reported effects should not be assumed elsewhere, transfer hypothesis
- What it does: Framing a valued behaviour as claiming a desirable identity motivates more than framing the same behaviour as an act to perform, because the noun speaks to the kind of person the actor gets to be.
- ProofCut application: Distinct from the backlog identity-disclosure share prompt: CTA generator offers a noun variant for identity-relevant goals (be a finisher, be a saver, be a regular) beside the plain verb variant, chosen only when the noun is one the niche audience plausibly wants and the reel has shown the behaviour that earns it. Lint flags noun CTAs with no preceding proof beat, nouns that are undesirable or mocking, and identity labels tied to protected or sensitive traits. A/B record which variant ran; never promise the reported turnout-sized lift.
- Effort: S · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory)

### Negative-identity noun for anti-pattern hooks, without shaming
- Category: hooks and behaviour change (identity avoidance)
- Source: PubMed abstract of Bryan, Adams and Monin (2013), web, https://pubmed.ncbi.nlm.nih.gov/23127418/ , found 2026-12-28; attributed evidence note: abstract reports three experiments across two paradigms in which identity-diagnostic wording produced significantly less claiming of unearned money than action wording, with no evidence of cheating in the identity condition as reported, transfer hypothesis
- What it does: The mirror of the positive noun: when a bad behaviour is framed as making someone a kind of person they do not want to be, avoidance strengthens more than when only the act is named.
- ProofCut application: Mistake, myth and anti-pattern templates may name the avoidable role once in the hook, then immediately give the viewer the respectable exit (the fix, the check, the alternative habit) so the reel reads as rescue, not accusation. Lint caps negative-identity labels at one per reel, bans them for health, body, money-distress and other sensitive topics, and flags hooks that label the viewer without a same-reel remedy. Never use the label in comments or captions to shame identifiable people.
- Effort: S · Priority: medium-high · Status: new

### Construal sequencing: why for distant goals, how for near action
- Category: script structure (construal level)
- Source: Latenta synthesis of Trope and Liberman and related work, web, https://website.latenta.com/resources/behavioural-science/integrative-frameworks/construal-level-theory-distance-changes-how-you-think , found 2026-12-28; attributed evidence note: synthesis reports a reliable but medium-sized distance-abstraction link in Soderberg et al. (2015) as reported and a high-powered replication failure for one signature experiment (Calderon et al., 2020) as reported, so direction is usable and magnitude is not, transfer hypothesis
- What it does: Psychologically distant goals are judged on desirability and meaning, near actions on feasibility and mechanics; a message matched to the wrong mode misfires, and abstract enthusiasm collapses when concrete costs arrive.
- ProofCut application: Script planner tags each reel's action distance (someday aspiration, this-week plan, do-it-now) and orders beats accordingly: distant goals lead with why and identity payoff, then bridge to one concrete first step; near actions lead with how, cost, time and friction removal, with why kept brief. Lint flags do-it-now CTAs supported only by abstract benefits with no feasibility detail, and long-horizon aspiration reels that open with logistics. Guardrail from the synthesis: never push real costs into abstraction to win an easy yes; price, effort and risk stay concrete before any commitment ask.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory)

### Mere-exposure signature cue with an inverted-U wear-out cap
- Category: branding and series identity (mere exposure)
- Source: Simply Psychology synthesis of Zajonc (1968), Bornstein (1989) and Montoya et al. (2017), web, https://www.simplypsychology.com/articles/mere-exposure-effect , found 2026-12-28; attributed evidence note: synthesis reports a reliable exposure-liking effect in Bornstein's meta-analysis as reported and an inverted-U across 268 curve estimates from 81 articles in Montoya et al. as reported, with liking flattening or falling at high exposure and weaker transfer when first impressions are negative, transfer hypothesis
- What it does: Repeated neutral encounters raise liking for a face, phrase, sound or mark without any argument, but only up to a point; beyond it, familiarity turns to tedium and appeal can fall.
- ProofCut application: Brand-kit and series templates define one short signature cue (spoken phrase, sound mark, gesture, visual motif) reused briefly across reels rather than a long intro, and the batch planner tracks cue exposure count and variation so the cue stays recognisable without becoming the content. Lint flags signature cues longer than the hook they precede, identical full intros repeated across a batch, and cue reuse on topics where the first impression is negative or sensitive. Exposure is never a substitute for a weak hook.
- Effort: M · Priority: high · Status: built (28 Dec 2026, techniqueSweep20261228 + KB transfer hypothesis, advisory)

### Subtle insider signal versus loud marker, chosen by audience knowledge
- Category: status and sharing (signalling)
- Source: The Why We Project synthesis of Berger and Ward (2010), web, https://www.thewhyweproject.com/concepts/inconspicuous-consumption , found 2026-12-28; attributed evidence note: synthesis reports four studies in which less obvious branding made general observers more likely to misjudge a product while domain-knowledgeable consumers preferred the understated cues as reported, with the preference stronger for identity-relevant and publicly visible consumption; preference and judgement outcomes, not sales, transfer hypothesis
- What it does: Status signals only work on observers who can decode them: loud markers read to everyone, quiet markers separate insiders who recognise them from a mainstream that cannot, which is exactly their value to knowledgeable audiences and their failure with general ones.
- ProofCut application: Distinct from the backlog STEPPS social-currency audit, which scores whether a share carries status at all: this rule chooses signal explicitness by declared audience knowledge. Niche/insider reels plant one decodable detail (correct tool, term, venue, technique) without explaining it to death; broad-reach reels make the achievement legible in plain terms. Lint flags insider-only cues in broad-goal reels with no legible payoff and loud price/logo display in expert niches. Guardrail: signals must be true of the creator or subject; no rented, borrowed or implied status, and no cue designed to make viewers feel excluded.
- Effort: S · Priority: medium-high · Status: new

## Sweep 2026-12-29 (37 new: 12 Instagram sound/caption/Indian finance-fitness-food/meme, 12 YouTube rhythm/B-roll/story/list, 13 readings platform/caption/colour/sound; backlog 619 -> 656)

### Layer-by-layer BGM build, each stem labelled, desk-tap as percussion
- Category: sound design / BGM construction format
- Source: @prodby.abhay, Instagram, https://www.instagram.com/reel/DfrqSi_utK5/ , found 2026-12-29; 754,636 plays, 50,656 likes, 567 comments
- What it does: A trailer score is assembled one audible layer at a time (vocal effects, desk-tap beat, kick, guitar, Indian percussion, bass, impact), each labelled as it enters, ending with the full mix under dramatic picture.
- ProofCut application: Music/sound-service structure: stems enter one at a time with a label chip per stem, finished mix only under final picture; lint flags two new layers in one beat or a final mix never heard against picture; KB Indian-percussion identity stem.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### Hear the next scene before you see it: ambient pre-lap, music pushed to the next room
- Category: sound design / scene transition
- Source: @milankmanoj, Instagram, https://www.instagram.com/reel/Df2AQduMD7_/ , found 2026-12-29; plays/likes not returned, 1 comment
- What it does: Music stops about a second at its own break, returns low-pass filtered as if distant, while the next scene's natural sound starts before that scene appears. Extends muffled-POV/J-L-cut: incoming ambience, not dialogue, leads.
- ProofCut application: Travel/nature/food-location auto-selection: pre-lap next ambience 0.5-1s before visual cut, keyframe BGM low-pass down not only volume duck; lint flags location changes with full-bandwidth BGM and no scene ambience, cap music-stop to natural break.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### Word-search grid intro with circled hidden phrase
- Category: caption animation / typography intro
- Source: @justinescameraroll_, Instagram, https://www.instagram.com/reel/Dg5ojP1N8Sj/ , found 2026-12-29; 64,381 plays, 6,100 likes, 114 comments
- What it does: A random-letter grid over opening footage, hand-drawn circles animate around hidden words one by one spelling the title phrase.
- ProofCut application: Title-card generator for vlog/series: embed 2-4 word title in letter grid, circles in reading order with marker SFX; lint grid contrast, minimum circle dwell, reject titles over four words.
- Effort: M · Priority: medium · Status: new

### Outline-run caption: text trace travels around the speaker's silhouette
- Category: caption animation / subject-aware typography
- Source: @vibha.in.progress, Instagram, https://www.instagram.com/reel/Df7lmWRN_DI/ , found 2026-12-29; 81,910 plays, 1,115 likes, 2,936 comments
- What it does: An outline traces around the speaker's body while captions run, making the person part of the text animation. Behind-head style rejected as duplicate of text-behind-subject.
- ProofCut application: Caption renderer only when segmentation confidence high: stroke from speaker mask, words timed to trace; lint falls back on mask jitter, blocks style when a second person enters.
- Effort: L · Priority: medium · Status: new

### Caption exit matched to meaning: smoke-dissolve and explosive breakup
- Category: caption animation / exit taxonomy
- Source: @vibha.in.progress, Instagram, https://www.instagram.com/reel/Df7lmWRN_DI/ , found 2026-12-29; 81,910 plays, 1,115 likes, 2,936 comments (same source, separate technique)
- What it does: Caption lines leave as smoke or break apart explosively, so the exit carries tone instead of a plain cut/fade.
- ProofCut application: Prompt rule: exit by line sentiment (smoke soft/reflective, breakup punchlines/reveals only, plain cut elsewhere); lint caps expressive exits per reel, flags exit starting before spoken line ends.
- Effort: M · Priority: medium · Status: new

### Worry-grid tic-tac-toe spelling the product acronym on the diagonal
- Category: Indian finance format / animated diagram
- Source: @iciciprumf, Instagram, https://www.instagram.com/reel/DGCr2LJJXog/ , found 2026-12-29; 4,353 plays, 2,253 likes, 4 comments
- What it does: Hand-drawn 3x3 grid fills with investor worries while the diagonal cells spell the product acronym, traced by an arrow; regulatory disclaimer runs throughout.
- ProofCut application: Finance template: worry chips off-diagonal, diagonal acronym revealed last in order, arrow payoff; gate requires market-risk disclaimer legible full duration, lint flags acronym before four worry cells filled.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### First-stipend auto-deduction origin story
- Category: Indian finance format / personal narrative
- Source: @nidhi_kunwarr, Instagram, https://www.instagram.com/reel/DPJH-X1EimU/ , found 2026-12-29; 1,914,244 plays, 64,385 likes, 49,290 comments; creator's own account, unverified
- What it does: Small monthly SIP started at 19, large share of first internship stipend auto-deducted at 20, framed as no longer asking anyone for money, keyword mission close.
- ProofCut application: Young-creator finance prompt: age + small starting amount, first-income auto-deduction, one-line independence payoff, keyword CTA; gate labels amounts as creator's account, blocks guaranteed-return wording, lint flags missing amount/age.
- Effort: S · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### Foreign street-food item pitched as an Indian business: origin, price, margin, scale
- Category: Indian food format / business pitch structure
- Source: @abvaidya, Instagram, https://www.instagram.com/reel/DRMoIHekZgq/ , found 2026-12-29; 1,136,718 plays, 24,385 likes, 125 comments; margin figures creator claims, unverified
- What it does: Watermelon-and-cheese street sandwich as a venture: origin, street price, startup-cost and daily-margin breakdown, scalable-model vision over prep/cart footage.
- ProofCut application: Food-business template: bite-proof first, origin, price on screen, cost/margin stack, scale close; gate labels every margin number an estimate with basis (units/day, price, cost) beside it, lint flags profit claims with no unit economics.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### Rejection-to-stall founder arc with dietary-variant menu and plates-per-day proof
- Category: Indian food format / street-vendor story
- Source: @curly.tales, Instagram, https://www.instagram.com/reel/DHF-BYKyGp6/ , found 2026-12-29; 769,488 plays, 16,167 likes, 101 comments
- What it does: Dim-sum founder narrates leaving a café job after two internship rejections, steamer close-ups, Jain-compatible variants as a menu feature, plates-per-day within two months, exact location in caption.
- ProofCut application: Vendor-story template: setback before stall reveal, dietary-variant beat, one quantified daily-volume proof, location pinned; lint flags story with no volume proof or no findable location, gate checks vendor-stated figures.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### Session-order mistake correction in Hindi, numbered sequence saved in caption
- Category: Indian fitness format / sequence correction
- Source: @fitandnirbhay, Instagram, https://www.instagram.com/reel/DJrlfcnvQ3_/ , found 2026-12-29; 335,990 plays, 10,133 likes, 166 comments
- What it does: Hindi to camera: cardio-before-weights named as the error, correct session order step by step, full numbered sequence with durations/frequency written in caption as a saveable programme.
- ProofCut application: Fitness routine/order template: mistake in first 2s, sequence enumerated on screen in sync, caption auto-generated as numbered programme; lint checks on-screen numbers match caption order, flags unqualified health-outcome claims.
- Effort: S · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1, advisory)

### Tappable embedded-reels hub: one diary reel linking out to saved reels
- Category: platform format / interactive layout
- Source: @urbanoutfitters, Instagram, https://www.instagram.com/reel/DX_-riomQYU/ , found 2026-12-29; plays/likes not returned, 10 comments
- What it does: Base clip carries smaller tappable reels overlaid at chosen positions/scales/rotations/timings, one reel as clickable index; links survive only via direct export flow, not download.
- ProofCut application: Series/recap hub embedding 3-5 prior reels as tappable tiles, staggered entry, title card; gate warns tiles flatten if downloaded/re-uploaded, lint caps tile count and subject coverage.
- Effort: M · Priority: medium · Status: new

### Paired cringe/win panels, one word per panel, same creator both sides
- Category: meme integration format / before-after panels
- Source: @stevenwommack, Instagram, https://www.instagram.com/reel/DKzSl1ysoFd/ , found 2026-12-29; 1,475,580 plays, 50,768 likes, 202 comments
- What it does: Three awkward early and three polished later clips as paired panels, one word each, six panels reading as one sentence. Distinct from three-panel result/technique/context: paired states, not tutorial layers.
- ProofCut application: Creator-journey/brand-growth meme template: pair earliest vs latest at matched framing, one word per panel, sentence resolves on final panel; lint panel parity, single-word captions, licence/consent for others' clips.
- Effort: M · Priority: medium · Status: new

### Converging cross-cut: two simultaneous lines meeting at one payoff
- Category: storytelling structure / editing rhythm
- Source: Shaun Notcutt, YouTube, https://www.youtube.com/watch?v=XoicCoKkgn8 , found 2026-12-29; 8,731 views, 21s, n=1, not watched (title/description-based; Gemini helper has no fileData input)
- What it does: Alternates two simultaneous scenes so each cut raises a question the other line answers, lines converging rather than coexisting.
- ProofCut application: Before/after, buyer/seller, problem/fix, race planner tags line-A/line-B, alternating cuts, shared convergence beat in final third; lint flags a line deletable without breaking payoff.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1 not watched, advisory)

### Parallel editing as thematic rhyme, kept distinct from cross-cutting
- Category: storytelling structure
- Source: 10 Second Film School, YouTube, https://www.youtube.com/watch?v=BrZZaqwAl7M , found 2026-12-29; 25,862 views, 1m19s, n=1, not watched
- What it does: Cross-cutting is simultaneous and converging; parallel editing links separate lines by theme/comparison, not clock or place.
- ProofCut application: KB rule + planner link_type simultaneous|thematic; thematic auto-selects matched compositions/actions, lint blocks timeline language where no simultaneity exists.
- Effort: S · Priority: medium · Status: new

### Smash cut as location/energy teleport, rationed to one per reel
- Category: pattern interrupt / transition
- Source: Billy Shapiro, YouTube, https://www.youtube.com/watch?v=Q5Y5iqVNrls , found 2026-12-29; 89,321 views, 1m35s, n=1, not watched
- What it does: Hard abrupt cut between contrasting locations/energies as the transition itself, no dissolve/whip smoothing.
- ProofCut application: Auto-select where contrast is joke/proof: clean hard cut with audio-level step, no effect; lint caps one per reel, flags mid-sentence use reading as error.
- Effort: S · Priority: medium · Status: new

### Invisible cut: stitch separate takes into one continuous action
- Category: editing rhythm / continuity
- Source: Billy Shapiro, YouTube, https://www.youtube.com/watch?v=1qJS0U3FCbI , found 2026-12-29; 54,324 views, 1m26s, n=1, not watched
- What it does: Edits hidden inside continuous motion so separately filmed segments read as one unbroken take.
- ProofCut application: Demo/walkthrough stitching prefers cut points on fast motion/occlusion; continuity lint checks subject position/scale across join. Distinct from visible masking/wipe transitions.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1 not watched, advisory)

### Eyeline match to insert: look, then the exact thing looked at
- Category: B-roll technique / continuity
- Source: The Way Of Editing, YouTube, https://www.youtube.com/watch?v=zb-5DG5ySYs , found 2026-12-29; 983 views, 43s, n=1, not watched
- What it does: Subject gaze motivates a cut to an insert of the object looked at, so the insert feels caused by the look.
- ProofCut application: Talking-head look/glance triggers immediate referenced-object insert matched to gaze direction; lint flags insert B-roll with no motivating look/point/verbal reference. Distinct from eye-trace continuity.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1 not watched, advisory)

### Kishotenketsu four-beat arc: introduction, development, twist, reconciliation
- Category: storytelling structure for shorts
- Source: Imagine Forest, YouTube, https://www.youtube.com/watch?v=OSIV6-_YwaY , found 2026-12-29; 3,522 views, 5m50s, n=1, not watched
- What it does: Conflict-free Ki-Sho-Ten-Ketsu: third beat introduces an apparently unrelated element, fourth reconciles it, revelation instead of villain/climax.
- ProofCut application: Calm niches (craft/food/nature/study/brand): Ten genuinely new, Ketsu explicitly reconnects to opening; lint flags twist-as-louder-climax or unreconciled ending.
- Effort: S · Priority: medium · Status: new

### Sensory contrast sequence: rapid cuts, breath, environment interaction, ASMR detail
- Category: editing rhythm / sound design
- Source: RESOLVED, YouTube, https://www.youtube.com/watch?v=VgcYlBRrhWI , found 2026-12-29; 154,555 views, 5m18s, n=1, not watched (chapters returned)
- What it does: Chapters sequence rapid-cut passage, deliberate breath, environment-interaction sounds, close ASMR detail as a designed contrast set.
- ProofCut application: Process/product planner schedules at least two contrasting sensory modes per 30s, diegetic interaction audio for breath beat; lint flags one-mode reels end to end. Distinct from single-mode tempo-contrast/ASMR-grid.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1 not watched, advisory)

### Information-shaped pacing: same sequence cut two ways as a clarity test
- Category: editing rhythm / pacing QA
- Source: The Filmologist, YouTube, https://www.youtube.com/watch?v=au7MalbNPsw , found 2026-12-29; 36 views, 31s, n=1, not watched
- What it does: One 30s sequence edited uniformly fast versus pacing shaped by action/information load, compared for clarity and intent.
- ProofCut application: Pre-export QA: uniform-fast vs information-shaped variants scored internally, default information-shaped; lint flags high cut rate with no new information (churn) or low rate under dense information.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1 not watched, advisory)

### Evergreen 20-shot business B-roll library with reuse tracking
- Category: B-roll technique / asset library
- Source: Natasha Pierre | Shine With Natasha, YouTube, https://www.youtube.com/watch?v=j4mjkb3nDec , found 2026-12-29; 55,700 views, 10m46s, n=1, not watched
- What it does: Fixed essential repeatable B-roll set filmed once as an evergreen library reused across posts.
- ProofCut application: Brand-kit library taxonomy (arrival, hands-at-work, customer moment, detail, workspace wide, closing ritual) with per-clip usage counts; auto-select least-recently-used, lint warns same clip in consecutive exports or empty category slot prompting shoot list. Distinct from solo seven-shot single-session menu.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB n=1 not watched, advisory)

### Conditional tier ranking: A-tier only with named specifics
- Category: list/ranking format
- Source: Bhavna | UGC Creator & Ad Strategist, YouTube, https://www.youtube.com/watch?v=rtLb-wD77PY , found 2026-12-29; 326 views, 1m15s, n=1, not watched
- What it does: S-to-D ranking by what buyers pay for, middle tier conditional: A-tier only when named conditions met, low tiers named as income-killing.
- ProofCut application: Ranking template: every placement carries criterion on screen, conditional placement states condition same beat; lint flags bare placements or D-tier with no consequence. Distinct from S-tier/blind-ranking reveal mechanics.
- Effort: S · Priority: medium · Status: new

### B-roll selector scoring: rank candidate clips before timeline assembly
- Category: B-roll technique / automatic selection
- Source: ELEVEN PERCENT, YouTube, https://www.youtube.com/watch?v=susy8nDxCXw , found 2026-12-29; 16,100 views, 3m13s, n=1, not watched
- What it does: Dedicated B-roll selection step up front rather than scrubbing full rushes inside the timeline.
- ProofCut application: Ingest scores clips (sharpness, motion, subject, novelty, licence) into ranked shortlist per beat before assembly; prompts reference shortlisted only, lint flags unscored footage. Human approval at selection, not just export.
- Effort: L · Priority: medium · Status: new

### Stale-screen timer: maximum same-screen duration before a forced change
- Category: pattern interrupt / retention lint
- Source: Claude Skills for Creators, YouTube, https://www.youtube.com/watch?v=sv3gTUtSDh4 , found 2026-12-29; 9 views, 34s, n=1, not watched; 20-30s figure creator claim, untested
- What it does: Unchanged talking-head screen kills attention; change angle/zoom/graphic/example on a timer.
- ProofCut application: Configurable stale-screen budget scaled to length; flag stretch with no framing/graphic/example/B-roll change plus cheapest fix; budget is a hypothesis, never a proven constant.
- Effort: S · Priority: medium · Status: new

### Appeal-engagement-satisfaction promise-gap audit
- Category: retention / platform mechanics
- Source: Hexwave summarising YouTube Help pages, web, https://hexwave.ai/blog/youtube-shorts-recommendations , found 2026-12-29; attributed: signals grouped appeal (chose/not interested), engagement (avg view duration/percentage), satisfaction (likes, post-watch surveys); no weights published, transfer hypothesis
- What it does: Three failure modes separated: opening not chosen, body not held, ending not delivering the opening promise; promise gap is the controllable satisfaction proxy.
- ProofCut application: Generator declares opening promise + payoff beat; lint flags promise/payoff mismatch as satisfaction risk distinct from hook/body scores.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### Completion-rate vs absolute watch-time length tradeoff
- Category: retention / loop mechanics
- Source: TikTok Operator citing Shortimize/OpusClip/Retensis vendor benchmarks, web, https://tiktokoperator.co/posts/reading-tiktok-watch-time-and-retention-graphs , found 2026-12-29; attributed vendor numbers hypotheses, not platform facts, transfer hypothesis
- What it does: Percentage completed favours shorter cuts, total seconds can favour longer lower-completion cuts; replays lift both.
- ProofCut application: Length optimiser scores predicted completion % and absolute seconds (length x completion + loop potential), not duration alone; prompt forbids padding collapsing completion below length-band floor.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### Text-coverage ceiling: never let text own the majority of the frame
- Category: platform mechanics / format eligibility
- Source: MusubiClip citing Instagram Help Center/ranking explainer, web, https://musubiclip.com/blog/how-to-get-more-views-on-reels-india/ , found 2026-12-29; attributed claim mostly-text Reels may be shown less, no threshold published, transfer hypothesis
- What it does: Text-heavy frames are a recommendation-eligibility risk separate from readability; frame must read as video, not slide.
- ProofCut application: Lint measures text bounding-box coverage per frame (captions+title+labels), warn above conservative internal ceiling, auto-shrink title/list overlays; override preserved with eligibility warning.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### Flash-caption repair: minimum dwell, inter-caption gap, merge-or-extend
- Category: caption typography / accessibility
- Source: Hearing Health Foundation, Mark Santos, web, https://HHF.org/blogs/captioned-isnt-the-same-as-readable , found 2026-12-29; attributed 387-video study vs Netflix/BBC/DCMP limits (min dwell, two-frame gap), transfer hypothesis
- What it does: Captions fail by flashing beyond reading speed: minimum on-screen time and a visible gap so change registers; most measured captions had almost no gap.
- ProofCut application: Caption timing lint distinct from CPS band: minimum dwell + gap per chunk; auto-repair merge flash chunks or extend into silence, never shrink font.
- Effort: S · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### BBC vertical caption geometry bundle (25 characters, 90% width, 3.9-4.5% line height)
- Category: caption typography / accessibility
- Source: FastClip summarising BBC Subtitle Guidelines/WCAG 2.2, web, https://fastclips.app/learn/captions-for-clips , found 2026-12-29; attributed guideline values, transfer hypothesis
- What it does: 9:16 geometry: lines to 90% width (~25 chars), up to three lines, line height 3.9-4.5% frame height, raised in lower third clear of UI/mouth.
- ProofCut application: Renderer defaults + lint per aspect ratio; lines over ~25 chars reflow/split at phrase boundaries instead of shrinking below line-height floor.
- Effort: S · Priority: medium · Status: new

### Syntactic line-break segmentation for two-line captions
- Category: caption typography / accessibility
- Source: Gerber-Moron, Szarkowska & Woll 2018, J Eye Movement Research, web, https://pmc.ncbi.nlm.nih.gov/articles/PMC7901653/ , found 2026-12-29; attributed eye-tracking, non-syntactic breaks raised reported load, transfer hypothesis
- What it does: Splitting inside a phrase (article from noun, preposition from phrase) makes caption reading harder than grammatical-boundary breaks.
- ProofCut application: Chunker phrase-boundary scoring for line/word-timed splits; lint flags article/preposition orphans at line ends, reflows before render.
- Effort: M · Priority: medium · Status: new

### Non-standard caption typography router (lowercase, light punctuation, sparing emoji)
- Category: caption typography / niche format
- Source: Duraj & Szarkowska 2025, J Audiovisual Translation, web, https://www.jatjournal.org/index.php/jat/article/download/339/148 , found 2026-12-29; attributed 171-participant Polish survey + correlational TikTok analysis, transfer hypothesis
- What it does: Casing/punctuation style is a register signal: informal typography native in entertainment, standard suits formal/educational.
- ProofCut application: Auto-select by niche/goal: entertainment lowercase/minimal punctuation/max one emoji per line, finance/education standard; emoji never replaces meaning word, closed-caption track stays clean.
- Effort: S · Priority: medium · Status: new

### Hue-only contrast failure under 4:2:0 chroma subsampling
- Category: color / contrast in vertical video
- Source: Instacap vendor guide, web, http://getinstacap.com/blog/caption-color-contrast-accessibility-guide , found 2026-12-29; attributed vendor explanation, mechanism transferable, transfer hypothesis
- What it does: Thin coloured text relying on hue at similar brightness bleeds after platform re-encode subsamples colour; luminance contrast survives.
- ProofCut application: Lint rejects hue-only pairs and thin saturated strokes; require luminance separation + stroke/plate, checked at export-simulated subsampling.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### PLR/PSR dynamics and first-5-seconds short-term loudness gate
- Category: sound design / BGM
- Source: JSM Loudness vendor/mastering guide, web, https://jsm-loudness.com/articles/tiktok-loudness , found 2026-12-29; attributed practitioner ranges, no TikTok spec published, transfer hypothesis
- What it does: Integrated LUFS misses punch: PLR/PSR describe phone-speaker hit, quiet first five seconds lose the swipe, mono collapse can kill wide stereo hook.
- ProofCut application: Export QA beyond loudness master: PLR, PSR, first-5s short-term, mono-sum drop; flag over-compressed/slow-building openings, suggest front-load or trim build.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### Auditory arousal inverted-U x visual variation congruence
- Category: sound / editing rhythm
- Source: Harmonizing Sight and Sound, J Theor Appl Electron Commer Res 2025, web, https://mdpi-res.com/d_attachment/jtaer/jtaer-20-00069/article_deploy/jtaer-20-00069.pdf?version=1744111947 , found 2026-12-29; attributed 12,842 Douyin videos observational, transfer hypothesis
- What it does: Moderate auditory arousal reportedly maximised engagement, visual variation kept helping, congruence strengthened effect.
- ProofCut application: BGM/SFX intensity budgeted to moderate band per niche; audio rise requires matching visual variation and vice versa; lint flags high-arousal audio over static visuals.
- Effort: L · Priority: medium · Status: new

### BGM-content fit scored above track popularity
- Category: sound / music selection
- Source: Chang, Feng & Peng, ICBMMC 2025, web, https://www.scitepress.org/publishedPapers/2025/147426/pdf/index.html , found 2026-12-29; attributed weak evidence (LLM samples, n=60 survey), transfer hypothesis
- What it does: Reported click-through improved most when music fit content; fit is a pairing property, not track alone.
- ProofCut application: Music selection scores fit (tempo vs cut rhythm, mood vs valence, lyric density vs speech) before popularity; KB labelled weak-evidence, trending never automatically correct.
- Effort: M · Priority: low · Status: new

### Speech-rate x information-complexity budget (moderate dynamic band)
- Category: sound / script pacing
- Source: Universitat Pompeu Fabra summary of Rodero, Media Psychology, web, https://www.upf.edu/en/web/humanitats/noticies/-/asset_publisher/tclOfFgGUeZL/content/moderar-la-velocitat-de-la-parla-augmenta-l-efectivitat-del-missatge/10193 , found 2026-12-29; attributed news-broadcast research, transfer hypothesis
- What it does: Fast delivery with dense content overloads listeners, very slow loses dynamism; safe rate depends on sentence complexity.
- ProofCut application: Script/TTS lint: wpm per segment vs complexity (numbers, entities, new terms); flag fast+dense, suggest split claim, local slow, or move detail on screen.
- Effort: M · Priority: high · Status: built (29 Dec 2026, techniqueSweep20261229 + KB transfer hypothesis, advisory)

### Re-encode-survival export spec (CFR, Rec.709, bitrate headroom, single encode)
- Category: platform mechanics / export quality
- Source: Trendino citing platform help/API docs, web, https://trendino.app/reels-export-settings/ , found 2026-12-29; attributed specs/practitioner ranges, transfer hypothesis
- What it does: Platforms re-encode everything: CFR avoids judder, SDR Rec.709 avoids washout, bitrate headroom protects motion/dark areas.
- ProofCut application: Export gate validates CFR (flag VFR for conform), colour tags, resolution, bitrate band, audio rate; warn double-compressed sources, prompt highest-quality upload.
- Effort: S · Priority: medium · Status: new


## Sweep 2026-12-30 (38 new: 14 Instagram comedy/tech/travel/real-estate, 13 YouTube hooks/CTA/ideation/loops, 11 readings sharing/cover/series/comments; backlog 656 -> 694)

### Mistaken-identity denial chain: seeker meets lookalikes who each redirect
- Category: comedy skit structure
- Source: @lukedavidson__, Instagram, https://www.instagram.com/reel/DgWkz52IRSc/ , found 2026-12-30; 1,385,959 plays, 54,346 likes, 168 comments, 26.0s (instagram-cli), n=1
- What it does: One actor plays a visitor hunting for a named person and every household member he meets; each lookalike calmly denies being the target and points him to the next room, so the joke is the repeated denial plus the visitor slowly realising everyone is the same face, ending in a chase. Distinct from the existing first-appearance character ID card: here characters are deliberately indistinguishable, not silhouetted apart.
- ProofCut application: Knowledge Book comedy shape `denial_chain`: script prompt generates seeker + 2-3 deniers in different rooms/outfits with one redirect line each and a realisation beat in the final third; gate checks each denier differs by outfit/room only, face/voice stay matched, and the target is never actually produced. Auto-select for one-performer comedy; capture guidance asks for same framing at each doorway.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Same-prop rotating-visitor escalation at one locked location
- Category: comedy skit structure
- Source: @simon.mayer_, Instagram, https://www.instagram.com/reel/Dhg3CkAhHjK/ , found 2026-12-30; 106,432 plays, 6,952 likes, 40 comments, 70.0s (instagram-cli), n=1
- What it does: A single fixed set piece (a prop gravestone with a pun name) stays centre frame while a succession of different men, all played by one actor, arrive with flowers to mourn the same person; each new visitor recontextualises the previous ones, so escalation comes from who shows up next, not from new locations or props.
- ProofCut application: Prompt template `locked_prop_rotating_cast`: one hero prop/location locked in the shot plan, 3-5 visitor beats each adding a relationship twist, identical entrance framing so cuts read as a parade; gate flags any beat that needs a new location, and orders visitors from most expected to most absurd. Reusable for shop counter, office desk, hotel reception comedy.
- Effort: S · Priority: medium · Status: new

### Social-avoidance tactic list staged as a three-friend skit
- Category: comedy skit / list format
- Source: @alejandrozw, Instagram, https://www.instagram.com/reel/DbqdaFLNAFS/ , found 2026-12-30; 338,491 plays, 24,106 likes, 67 comments, 92.6s (instagram-cli), n=1
- What it does: The premise (forgetting someone's name) is announced in on-screen text, then one actor plays three friends while the forgetful character cycles through avoidance workarounds instead of admitting it; the list of tactics is the structure, each tactic a short scene with the other characters reacting.
- ProofCut application: Generation prompt pattern `awkward_problem_tactics`: pick a relatable social failure, generate 3-4 escalating avoidance tactics as scenes rather than a spoken list, final tactic backfires; gate checks tactics are visually distinct actions, not reworded dialogue, and the premise text lands in the first 2s. Distinct from straight list/ranking templates because items are acted, not enumerated.
- Effort: M · Priority: medium · Status: new

### Named recurring father persona with epithet branding across episodes
- Category: comedy series / character IP
- Source: @yuvraj.dua, Instagram, https://www.instagram.com/reel/DLpPpFFyYII/ , found 2026-12-30; 5,187,342 plays, 304,622 likes, 874 comments, 55.0s (instagram-cli), n=1
- What it does: An Indian creator's recurring middle-aged father character carries a fixed name, shirt, street setting and heroic epithets in the caption/hashtags, so each episode is instantly recognised as part of a series before the joke starts; the persona's reputation (a dad who settles everything) is the premise engine for new situations.
- ProofCut application: Series-persona registry in the brain: name, signature outfit, home location, epithet line and catchphrase stored once and injected into every episode prompt/caption/cover; gate checks outfit and name spelling match the registry and the episode situation tests the persona's stated reputation. Auto-suggest when a buyer posts recurring-character comedy; distinct from one-reel character ID cards because continuity is cross-episode.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Branded-tarp helicopter reveal from first/last-frame AI interpolation
- Category: real-estate hook / AI generation
- Source: @stevenwommack, Instagram, https://www.instagram.com/reel/DX6D3HOMvTU/ , found 2026-12-30; 1,957,930 plays, 24,732 likes, 205 comments, 37.0s (instagram-cli), n=1
- What it does: Opens on the finished effect: a helicopter lifts a logo-branded cover off a villa. The tutorial then shows the recipe: generate a covered version of the listing photo with the brokerage logo on the cover, then animate covered-image as first frame to original photo as last frame. Distinct from the existing cover-cloth chapter reveal: the cover is synthetic, branded, and the end frame must match the real photo exactly.
- ProofCut application: Real-estate/hotel hook generator `branded_cover_reveal`: buyer supplies hero photo + logo, brain builds covered first frame and interpolation prompt, then cuts to the real tour; quality gate compares final frame against the supplied photo for property misrepresentation and requires an AI-generated disclosure line in caption/approval, since the reveal invents an event that never happened. Licence/source of photo and logo recorded.
- Effort: L · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Persistent labelled Original-vs-AI split panel for motion-preserved world swap
- Category: tech/AI demo format
- Source: @picsart, Instagram, https://www.instagram.com/reel/DeeJ0k7zND3/ , found 2026-12-30; 1,624,200 plays, 2,689 likes, 420 comments, 45.8s (instagram-cli), n=1
- What it does: The frame stays split into a labelled transformed panel on top and the plain original clip below, same body movement in both, while the top cycles through impossible luxury settings; only after the proof runs does it switch to the app screen recording. The unglamorous original staying visible is what makes the transformation believable and rewatchable.
- ProofCut application: Demo layout `proof_split_original_below`: for AI-tool and before/after buyers, brain keeps the raw take in a labelled lower panel synced frame-for-frame under the result, then transitions to workflow; gate checks sync offset under 2 frames and labels never leave during the proof section. Distinct from generic before/after panels: simultaneity and motion identity are the proof, not sequence.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Nobody-shows-how meta-gap hook with cartoon stand-in presenter
- Category: tech/AI tutorial format
- Source: @adilet.fndr, Instagram, https://www.instagram.com/reel/De_3hwXIBYi/ , found 2026-12-30; 1,630,103 plays, 39,148 likes, 45,283 comments, 61.4s (instagram-cli), n=1
- What it does: A cartoon presenter, not the creator's face, opens on the observation that everyone is posting a trending AI reel type but nobody explains the method, then walks a short numbered setup; the comment count dwarfs likes because the close trades a keyword comment for the creator's file system. The gap named is about the feed itself, not the tool's features.
- ProofCut application: Prompt rule for tutorial niches: hook must name a feed-level gap (everyone shows X, nobody shows the steps/cost/failure) before any feature claim, with avatar/cartoon presenter as an automatic option when the buyer will not film face-to-camera; gate rejects hooks that only praise the tool. Comment-keyword close already exists in backlog; this entry is the meta-gap hook plus stand-in presenter pairing.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Effort-negation claim over a 9-second raw screen proof
- Category: tech/AI demo hook
- Source: @edita.visuals, Instagram, https://www.instagram.com/reel/Df5ec1KxkQq/ , found 2026-12-30; 132,801 plays, 2,685 likes, 6,926 comments, 9.0s (instagram-cli), n=1
- What it does: A very short screen recording of an AI editor at work carries the whole reel; the caption's claim is what the creator did not do (no manual keyframing), and the guide itself is withheld behind a comment keyword, so the reel is pure proof plus lead capture with no tutorial content at all.
- ProofCut application: Format `proof_only_lead_capture` for tool/community sellers: cap runtime near 10s, script is one effort-negation or time-negation claim over unedited screen capture, CTA trades keyword for the withheld guide; gate verifies the claim is literally true of the shown capture (no hidden manual steps in the recording) before approval. Distinct from proof-first review openings: nothing is taught, incompleteness is deliberate.
- Effort: S · Priority: medium · Status: new

### Interior-state text over static dim hotel vignettes, no tour narration
- Category: travel/hotel format
- Source: @claire_jacobs, Instagram, https://www.instagram.com/reel/DKYaibZuXuh/ , found 2026-12-30; 760,259 plays, 92,478 likes, 159 comments (instagram-cli; duration not returned), n=1
- What it does: Instead of walking the viewer through rooms, it strings static, low-light detail shots (bath, wine glasses, elevator, skyline window, lobby dome) under one line of text framing the place as the inside of the creator's head, with slow jazz; the hotel is sold as a mental state, and no room is ever explained or priced.
- ProofCut application: Travel/hotel mood mode `state_not_space`: brain selects 5-7 static detail vignettes over walkthrough footage, orders private-to-grand (bath to lobby), one interior-state text line held throughout, slow instrumental bed; gate rejects narration, price/spec text and camera-walk shots in this mode, and checks exposure stays in a consistent dim band so cuts feel like one memory. Distinct from room-tour templates and from hero-last ordering: escalation is intimacy to grandeur, not quality ranking.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Escalating room-tour promise: mirror-selfie open, each space tops the last
- Category: travel/hotel retention
- Source: @lottastichler, Instagram, https://www.instagram.com/reel/DdZLvNToE7S/ , found 2026-12-30; 43,756 plays, 319 likes, 8 comments (instagram-cli; duration not returned), n=1
- What it does: Opens with a mirror selfie and on-screen text promising the tour only improves, then walks entry hall to powder room to larger spaces, so the viewer keeps watching to see whether the promise pays off; the creator's face in the mirror establishes a host before the property takes over.
- ProofCut application: Tour sequencing rule `escalation_promise`: when footage contains a clear best space, brain opens with host-in-mirror plus an explicit improvement promise and orders rooms ascending, best last; gate verifies the final space is objectively the largest/most featured in the supplied clips, otherwise the promise line is blocked as clickbait. Distinct from sequential hero-last ordering in the backlog because the promise is stated up front and must be audited.
- Effort: S · Priority: medium · Status: new

### Door-number close-up as the first-frame location anchor
- Category: travel/hotel hook
- Source: @vaibhavpewal_official, Instagram, https://www.instagram.com/reel/DZO7QrwCmS2/ , found 2026-12-30; 101,187 plays, 1,970 likes, 0 comments (instagram-cli; duration not returned), n=1
- What it does: An Indian creator's Pattaya hotel tour opens tight on the numbered room door before entering, so the first frame already says hotel, specific room, and about-to-enter; the reveal of the suite is withheld behind a door the viewer mentally opens with him.
- ProofCut application: Capture/selection rule for hotel and home tours: prefer an opening clip of the numbered door, gate, or nameplate in close-up held about a second before entry, with location text added only after the door opens; gate flags tours that open on a wide lobby/exterior when a door-anchor clip exists in the buyer's footage. Privacy check: blur room numbers when the guest is still in residence.
- Effort: S · Priority: medium · Status: new

### Plant-feet micro-movement tour: 1-1.5s detail clips, alternating direction
- Category: real-estate filming/editing method
- Source: @sellingsocial.co, Instagram, https://www.instagram.com/reel/Dc4CNCSh_U0/ , found 2026-12-30; 35,396 plays, 898 likes, 700 comments, 36.1s (instagram-cli), n=1
- What it does: Opens by showing the shaky walk-through as the wrong way, then teaches standing still and filming small lifestyle-detail sections with subtle whole-body moves (left, right, up, down, forward, back), trimming each clip to roughly 1-1.5 seconds and arranging them so camera movement alternates direction through the edit.
- ProofCut application: Two brain rules: capture brief for property buyers (plant feet, detail sections, six micro-move directions, two-hand grip) and an edit gate that measures per-clip duration and optical-flow direction, flagging same-direction runs over two clips and clips over 2s in tour mode; brain auto-orders supplied clips to alternate direction where possible. Distinct from generic B-roll diversity: direction alternation is the checkable rule.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Unedited one-take under-90-seconds tour as a trust signal
- Category: real-estate format
- Source: @grantjbates, Instagram, https://www.instagram.com/reel/DMIx4u7IzwB/ , found 2026-12-30; 80,873 plays, 1,373 likes, 46 comments (instagram-cli; duration not returned), n=1
- What it does: A London agent's house tour is explicitly one continuous take, always under 90 seconds and never edited, stated in the caption as a brand promise; the constraint itself signals nothing is hidden, the opposite of the polished montage tour, and the route through the house becomes the script.
- ProofCut application: Format option `one_take_trust_tour` auto-suggested for agents/brokers: brain plans a room route and talking points timed to a 90s ceiling, adds only captions and an end card, and gate verifies no internal cuts (scene-change detection) before the unedited claim may appear in caption or on-screen text. Distinct from invisible-cut stitching in the backlog: here the absence of cuts is the selling point and must be provable.
- Effort: M · Priority: medium · Status: new

### One property, three format variants from the same shoot
- Category: real-estate content system
- Source: @tatlondono, Instagram, https://www.instagram.com/reel/DekgPp6kTqW/ , found 2026-12-30; 580 likes, 65 comments (social.search; instagram-cli post load failed, plays not returned), n=1
- What it does: A broker breaks down getting three separate viral-format videos out of a single listing, starting with a silent property tour (exterior and rooms with no talking), implying the same footage is re-cut into distinct formats for different viewer intents rather than one tour doing every job. Evidence is thinner here: only the first format was visible in the returned summary.
- ProofCut application: Batch planner rule for listing buyers: from one property shoot, brain proposes a variant set (silent tour, agent talking tour, detail/mood cut) with different hooks and lengths, tracks which source clips each variant used to avoid identical openings, and staggers them in the schedule; gate warns when two variants share the same first 3 seconds. Builds on existing batch features; the variant-intent split is the new part.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Hook specificity ladder: topic, timeframe, expertise, relatability
- Category: hook
- Source: Chanchal Gurjar, YouTube, https://www.youtube.com/watch?v=8M93zFGuBq0 , found 2026-12-30; 6,989 views, 12s, n=1, not watched
- What it does: Description lays out building a text hook in four stacked layers: name the topic, add a concrete timeframe, add a credibility/experience element, then lead with a relatable problem so the promise feels personal as well as specific.
- ProofCut application: Generation prompt rewrites a plain topic hook through the four layers in order and keeps the shortest version that still carries timeframe + relatable problem; quality gate blocks any expertise/number claim not present in the buyer profile or supplied material (no invented analysed-counts). Distinct from hook-stack channel alignment (that layers spoken/text/visual; this stacks semantic specificity inside one line).
- Effort: S · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Instant-clarity anchor, then layer-and-delay
- Category: hook
- Source: heyDominik, YouTube, https://www.youtube.com/watch?v=NdGYqW-bPdc , found 2026-12-30; 55,988 views, 21m51s, n=1, not watched
- What it does: Chapter list separates an instant-clarity test and first-frame establishment from a layer-and-delay approach, with later chapters on delivery/overload; read from chapters only, the sequencing idea is clarity first, withheld element second, rather than mystery first.
- ProofCut application: Script gate scores the first line/frame for topic legibility before any curiosity device is allowed, then requires exactly one delayed element (result, number, or reveal) named in the plan; overload lint flags hooks carrying clarity anchor + two or more withheld elements. Distinct from hook-concreteness optimum (gap size) — this is ordering of clarity vs delay.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Three hook variants, one body, for trial testing
- Category: hook
- Source: heyDominik, YouTube, https://www.youtube.com/watch?v=NdGYqW-bPdc , found 2026-12-30; 55,988 views, 21m51s, n=1, not watched
- What it does: Closing chapter is devoted to producing three hook variants for trial reels, i.e. treating the opening as the test variable while the body stays fixed.
- ProofCut application: Automatic variant pack: when goal is growth/testing, generate three openings that differ in one named variable only (promise, relatability, or visual first frame) over an identical body, each labelled with the variable changed so results are attributable; never ship three near-identical files. Distinct from existing trial-reels protocol (platform mechanics) — this is controlled-variable variant generation.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Payoff-first hook with a 3–6 word text budget
- Category: hook
- Source: octupie, YouTube, https://www.youtube.com/watch?v=ePdcdvnXC0w , found 2026-12-30; 74 views, 11m18s, n=1, not watched
- What it does: Description states the method plainly: write the payoff before the hook, express one promise in the first frame, in 3–6 words of on-screen text, and in one roughly 3-second spoken sentence, then check skip rate and test two versions. Vendor source with very low views; hypothesis only.
- ProofCut application: Prompt order flips to payoff sentence first, hook derived from it; lint enforces on-screen hook text word budget and spoken-hook duration estimate, and flags promise drift between the three expressions. Distinct from hook stack (presence of channels) by adding payoff-first writing order plus explicit word/time budgets.
- Effort: S · Priority: medium · Status: new

### Metric-to-fix routing: skip, hook, retention, saves, shares
- Category: hook
- Source: Reechal.creates, YouTube, https://www.youtube.com/watch?v=c0Bg0ff6n-E , found 2026-12-30; 17,812 views, 15s, n=1, not watched
- What it does: Description frames reel diagnosis as reading skip rate, hook rate, retention graph, watch time, shares and saves together to locate why a reel did or did not perform, instead of judging by views alone.
- ProofCut application: Post-publish feedback loop in the brain: buyer-entered metrics route to a single repair target (high skip → first frame/hook text; good hook, mid drop → body pacing/open loops; high saves, low shares → utility without identity/share trigger), and the next generation inherits that repair as a constraint. Distinct from stayed-to-watch analytics guidance by mapping each metric pattern to a generation change.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### CTA friction ladder: subscribe, funnel, watch-next
- Category: CTA
- Source: Tymek Bieliński, YouTube, https://www.youtube.com/watch?v=BIaXTA0kddE , found 2026-12-30; 466 views, 15m8s, n=1, not watched
- What it does: Chapters separate three CTA jobs (subscriber, lead/client funnel, watch-next), include choosing between a low-friction booking ask and a higher-friction application ask, and treat CTA placement inside the video as its own decision.
- ProofCut application: Automatic CTA selection by buyer goal and audience warmth: cold reach reels default to watch-next/series continuation, warm/business reels may use keyword or booking, application-style asks only when qualification matters; gate blocks a high-friction CTA on a cold-audience reel and blocks stacking two CTA jobs in one ending. Distinct from incentive-named and identity-noun CTAs (wording) — this routes CTA type and friction.
- Effort: M · Priority: medium · Status: new

### Eight-block script: alternating body and open-loop lines
- Category: retention
- Source: Allen Butts, YouTube, https://www.youtube.com/watch?v=laf7ooBmDx4 , found 2026-12-30; 119 views, 36s, n=1, not watched
- What it does: Description gives an eight-block order for a short business script: hook, lead stating what the viewer gets, then body/open-loop pairs repeated, ending with a CTA aimed at the warmest viewers; each block is one short line. Very low views; structural hypothesis only.
- ProofCut application: Optional script skeleton for business/service niches: generation fills the eight slots, lint checks an open-loop line precedes each later body block and that the CTA is the final block only; reject skeletons where open loops promise value the following body block does not deliver. Distinct from reward–curiosity cycles by fixing block count/order and one-line-per-block budget.
- Effort: S · Priority: medium · Status: new

### Customer-journey funnel mapping for ideation
- Category: ideation
- Source: Vanessa Lau, YouTube, https://www.youtube.com/watch?v=ZjerqaTgIe8 , found 2026-12-30; 147,753 views, 20m30s, n=1, not watched
- What it does: Description describes generating and planning business reels through a customer-journey funnel approach, then batch-creating from that plan, so ideas are organised by where the viewer sits in the journey rather than by topic alone.
- ProofCut application: Ideation engine tags every generated idea with journey stage (discover, trust/proof, decide, repeat) and balances a batch across stages instead of producing all discovery hooks; CTA router reads the same tag. Distinct from content pillars (topic buckets) and outlier mining (external winners) — this is internal funnel coverage.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Search-question mining as an ideation source
- Category: ideation
- Source: Suchitra Kodlekere, YouTube, https://www.youtube.com/watch?v=pCZkgPMhyRA , found 2026-12-30; 1,481,268 views, 17s, n=1, not watched
- What it does: Short points creators to a search-question tool (AnswerThePublic named in the description) as the source of content ideas, i.e. real phrased questions people search, rather than invented topics.
- ProofCut application: Ideation input slot for buyer-supplied search-question lists: cluster questions by intent, turn the highest-intent cluster into hook lines that keep the searcher's own wording, and mark ideas with question provenance. Distinct from comment-mining taxonomy (own comment section) and repeated-question reply videos — source is external search demand.
- Effort: M · Priority: medium · Status: new

### Searchable vs trending topic split in idea selection
- Category: ideation
- Source: DecodingYT, YouTube, https://www.youtube.com/watch?v=GgpNdYY7Z1E , found 2026-12-30; 765,813 views, 8m7s, n=1, not watched
- What it does: Description promises four methods spanning searchable topics, trending topics, and shorts-specific topics, treating evergreen search demand and trend timing as different idea sources with different shelf lives.
- ProofCut application: Idea scoring adds shelf-life class (searchable evergreen, trend-window, shorts-native) and batch planner mixes classes deliberately; trend-class ideas get an expiry note and are never reused as evergreen templates. Distinct from trending-audio lifecycle (sound) — this classifies the topic itself.
- Effort: S · Priority: medium · Status: new

### Platform-and-culture check before ideation
- Category: ideation
- Source: GaryVee, YouTube, https://www.youtube.com/watch?v=mNZrHcjUG5s , found 2026-12-30; 840,412 views, 46s, n=1, not watched
- What it does: Description argues for platforms-and-culture fluency: know each platform's current features, tools and trends and how to use them for the goal before making content, rather than porting one format everywhere.
- ProofCut application: Pre-generation platform check in the brain: for the chosen destination, prompt includes that platform's native levers available to the format (e.g. trial variants, pinned comment, related-video link, save/share prompts) and blocks CTAs/features the destination does not support. Distinct from localisation router and per-platform analytics guidance — this is a feature-fit gate at ideation time.
- Effort: S · Priority: medium · Status: new

### Pillar-quota batch planning
- Category: ideation
- Source: Jessy C., YouTube, https://www.youtube.com/watch?v=nbHoHVYPafY , found 2026-12-30; 7,064 views, 12m23s, n=1, not watched
- What it does: Description outlines planning a content calendar around a pillar strategy across YouTube, Instagram and TikTok, with a batch-creation workflow and an organised idea bank so posting does not depend on daily invention.
- ProofCut application: Batch mode assigns each reel a pillar and enforces pillar quotas over a week/month plan, warning when a batch is all one pillar or when an idea bank entry has no pillar; scheduling stays buyer-approved. Distinct from funnel mapping (journey stage) — pillars are topic/identity buckets, and the quota is the checkable part.
- Effort: M · Priority: medium · Status: new

### Ambient visual-cycle loop: no clear start or end
- Category: retention
- Source: Bhavy Nigam, YouTube, https://www.youtube.com/watch?v=nmhRkhu9Nq8 , found 2026-12-30; 326,888 views, 33s, n=1, not watched
- What it does: Description defines the loop video as continuous, mesmerising or satisfying movement with no clear start/end, where the ending blends back into the beginning to invite multiple views; suited to cinematic/satisfying visuals rather than talking scripts.
- ProofCut application: Loop-mode router: for satisfying/process/cinematic niches, select or generate a continuous-motion visual cycle (rotation, pour, repeating machine/process motion) and QA the seam frame-to-frame, instead of forcing a split-sentence talking loop; gate rejects cycle loops whose first/last frames differ in subject position or lighting. Distinct from end-to-start splice and split-sentence loop CTA — the loop is in the pictured motion itself.
- Effort: M · Priority: medium · Status: new

### Narrowcast-usefulness vs broadcast-self-presentation share mode split
- Category: sharing / send-to-a-friend triggers
- Source: CU Boulder Experts summarising Barasch and Berger, Journal of Marketing Research 2014, web, https://vivo.colorado.edu/display/pubid_332679 , found 2026-12-30; attributed six studies as reported in the abstract, peer-reviewed in a general word-of-mouth context, transfer hypothesis
- What it does: Sending to one named person reportedly shifts attention toward what is useful for that recipient, while sharing to a wider audience shifts attention toward how the sender will look and away from content that could embarrass them. The same reel therefore needs different share framing depending on whether the intended act is a private DM or a public repost/story.
- ProofCut application: Generation prompt requires a declared share_mode before scripting: dm_send scripts must state recipient-specific usefulness in the closing line, public_repost scripts must state the sender-image payoff and pass an embarrassment check. Lint flags a DM-goal reel whose only share line is status signalling, and a repost-goal reel whose only payoff is private usefulness. Distinct from the backlog STEPPS audit and the self-plus-social relevance entry, which score shareability in general rather than splitting copy by audience size.
- Effort: S · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Reel as relationship-maintenance pebble for a strong tie
- Category: sharing / send-to-a-friend triggers
- Source: Greater Good Science Center, UC Berkeley, summarising relationship-maintenance and meme/GIF sharing research, web, https://greatergood.berkeley.edu/article/item/why_sending_reels_is_more_meaningful_than_you_think , found 2026-12-30; attributed author synthesis plus a reported 395-participant graphic-icon recall study, reel-specific research described by the author as scarce, transfer hypothesis
- What it does: People reportedly send reels mainly to close ties as a low-effort way of staying present, testing whether the other person reacts the same way, and expecting some acknowledgement or reciprocal send. The value is the shared reaction and the reminder of a specific person's life, not only the information in the clip.
- ProofCut application: For send-goal reels, the script template adds a strong-tie cue slot naming a recognisable life situation of the recipient and a reaction-test beat the recipient can answer with one emoji or one word, rather than a generic share CTA. Automatic selection prefers this pattern for comedy, relatable-life and niche-identity goals; lint flags send-goal scripts with no recipient situation and no easy reaction reply. Distinct from named-recipient CTA entries already in the backlog because the mechanism is reciprocity and shared meaning, not merely naming who to send it to.
- Effort: S · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Cover image matches title, cover text does not repeat it
- Category: cover-frame / thumbnail for reels and shorts
- Source: Cho, Sim, Cho and Eom working paper abstract on SSRN, posted 30 Sep 2026, web, https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7543822 , found 2026-12-30; attributed field study of 10,098 YouTube videos from 233 creators and a preregistered experiment with 996 participants as reported in the abstract, working paper not yet peer-reviewed as presented, transfer hypothesis
- What it does: The abstract reports an asymmetry: a thumbnail image that semantically matches the title was associated with more views and more curiosity, while overlaid thumbnail text that matched the title was not, and was negatively associated with views in the field data. Curiosity reportedly depended on both a perceived information gap and the expectation that viewing would resolve it.
- ProofCut application: Cover generator scores image-title congruence and text-title overlap separately: the cover image must show the titled subject or outcome, while cover text must add a new unresolved detail instead of restating the title or hook. Lint flags covers whose text is a near-duplicate of the title and covers whose image does not contain the titled subject; quality gate also requires a named resolution the reel actually delivers. Distinct from existing title-as-thumbnail and three-variant test entries, which do not separate image congruence from text congruence.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Cover complexity middle band, not minimal and not busy
- Category: cover-frame / thumbnail for reels and shorts
- Source: Thumblore synthesising Fang et al. 2026 and other thumbnail studies, web, https://www.thumblore.com/blogs/youtube-thumbnail-composition , found 2026-12-30; attributed reported analysis of 22,958 thumbnails finding an inverted-U for visual complexity and a U-shape for coherence, vendor/creator synthesis of research in a YouTube context, transfer hypothesis
- What it does: As reported, both very busy covers and very empty covers performed worse than covers with a middle level of visual complexity, so stripping a cover to one flat element can remove the detail that makes it worth resolving. The synthesis also stresses that covers are judged small, in peripheral vision, among neighbouring tiles.
- ProofCut application: Cover quality gate computes a simple complexity proxy (distinct subject, supporting object, text block, background detail) and targets a middle band instead of rewarding ever-fewer elements; it renders the cover at small grid size beside the creator's recent covers before approval. Lint flags both overloaded covers and empty one-object covers with nothing to resolve. Distinct from existing one-focal-point, safe-band and facial-expression entries because it sets a lower bound on interest as well as an upper bound on clutter.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Nine-cover grid portfolio preview and neighbour differentiation
- Category: cover-frame / thumbnail for reels and shorts
- Source: InstaZign guide to Instagram Reels covers, web, https://instazign.com/guides/instagram-reels-cover-guide/ , found 2026-12-30; attributed vendor guide dated 16 Nov 2026 citing Instagram Help and other guides, no outcome dataset returned, transfer hypothesis
- What it does: The guide frames the cover mainly as a profile-browsing surface rather than a feed hook: visitors scan a grid of covers to decide what to watch next, so consistency of font and position helps orientation while the individual images still need to differ enough to be told apart. It suggests previewing how a new cover sits beside recent posts and alternating cover types in a pattern.
- ProofCut application: Batch export includes a nine-tile grid preview using the creator's previous covers when available, with a neighbour-differentiation check on dominant subject, colour block and title wording so adjacent covers do not look like duplicates. Automatic selection keeps the series font/position system but varies the hero subject; lint warns when three consecutive covers share the same pose, background and title structure. Distinct from the existing grid-crop safe-band entry, which is about crop geometry, not portfolio-level browsing.
- Effort: M · Priority: medium · Status: new

### Fixed-interval appointment cue with occasional variable bonus
- Category: series / sequel habit formation
- Source: Trying.info synthesis of habit-formation, reinforcement-schedule and weekly-release research, web, https://trying.info/the-science-of-consistent-content-why-weekly-drop-schedules- , found 2026-12-30; attributed author synthesis citing Lally and colleagues and Fogg's behaviour model as reported, industry examples are not causal evidence, transfer hypothesis
- What it does: A predictable release slot reportedly turns time and context into a cue for returning, while a mostly fixed schedule produces steady checking and occasional surprise bonuses add variable reward. The article proposes testing the ritual over a fixed run of weeks and measuring repeat consumption rather than one-off views.
- ProofCut application: Series planner stores a named appointment slot (day, time, audience context) and writes it into the closing line and pinned comment only when the creator commits to that cadence; the batch plan reserves an occasional bonus episode type instead of making every episode a cliffhanger. Analytics checklist tracks repeat viewers and episode-to-episode return over an eight-episode test. Lint flags appointment copy when no slot is committed and flags cadence drift across a planned series. Distinct from existing series-architecture and numbered-spine entries, which structure episodes but not the time cue or the habit test.
- Effort: M · Priority: medium · Status: new

### Physical-memory embedded recap: same place, rearranged
- Category: series / sequel habit formation
- Source: NoAlgo media essay on prestige-TV recap practice, web, https://noalgo.media/articles/tv-episodes-now-spend-their-openings-recapping-themselves , found 2026-12-30; attributed critical essay using named TV examples, no audience dataset returned, transfer hypothesis
- What it does: Instead of opening a sequel by summarising the previous part, the essay praises returning to a familiar place or object that has visibly changed, so recognition itself refreshes memory and the new problem is clear before any facts are restated. Recap dialogue that only repeats shared knowledge is framed as a cost paid by attentive viewers.
- ProofCut application: Sequel template opens on the same location, object, chart or workspace as the previous part with one visible change that states the new problem, and delays any spoken recap until after that visual reorientation. Generation prompt requires same_anchor and what_changed fields; lint flags sequel openings that begin with a spoken summary and no returning visual anchor. Distinct from existing recap-line and cold-start recap entries because the recap is carried by the changed anchor, not by a recap sentence.
- Effort: M · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Recap as memory trigger selecting only what this part spends
- Category: series / sequel habit formation
- Source: Singh and Srivastava, Previously On recap and story-summarization paper, web, https://arxiv.org/html/2405.11487v1 , found 2026-12-30; attributed research paper describing TV recaps as short memory-trigger sequences that assume prior viewing, unlike full summaries for first-time viewers, transfer hypothesis
- What it does: A recap is described as a selective trigger for people who already watched, choosing only the prior moments the new episode will actually use, rather than a complete summary that would let a newcomer catch up from zero. Treating the two jobs as one produces openings that are too long for returning viewers and still confusing for new ones.
- ProofCut application: Series engine tags each prior beat with whether the next part spends it, and auto-builds the opening recap only from spent beats, capped at two beats for short-form. If the goal is cold acquisition, the planner instead generates a standalone context line and does not pretend a recap will onboard newcomers. Lint flags recaps containing unspent prior beats. Distinct from existing close-one/open-one loop entries because it governs recap selection by downstream use.
- Effort: M · Priority: medium · Status: new

### Pre-entry norm learning from the visible first comments
- Category: comment-section engagement design
- Source: AAAI ICWSM 2020 paper abstract by Rajadesingan, Resnick and Budak on toxicity norms in political subreddits, web, https://aaai.org/papers/00557-7323-quick-community-specific-learning-how-distinctive-toxicity-norms-are-maintained-in-political-subreddits/ , found 2026-12-30; attributed peer-reviewed conference paper in a Reddit context reporting pre-entry learning as the largest source of norm stability, transfer hypothesis
- What it does: Newcomers reportedly adjusted their first comments toward the local norm they could already see before posting, nearly matching the community's existing tone, and the adjustment was specific to that community. The visible early thread therefore teaches later commenters how people talk here.
- ProofCut application: Publish pack includes a first-comment norm exemplar written in the tone the creator wants copied (specific, experience-based, civil disagreement) plus two creator reply templates that model that tone for the first replies. Quality gate checks that the pinned and first creator comments demonstrate the desired norm instead of only asking a question. Distinct from the existing pinned either/or question entry because the target is tone imitation by later commenters, not reply volume.
- Effort: S · Priority: high · Status: built (30 Dec 2026, techniqueSweep20261230 + KB n=1/transfer hypothesis, advisory)

### Civil head-and-tail comment positioning
- Category: comment-section engagement design
- Source: Yadin, Yahav, Zalmanson and Munichor, Journal of Business Ethics 2023 via PMC, web, https://pmc.ncbi.nlm.nih.gov/articles/PMC10266317/ , found 2026-12-30; attributed peer-reviewed article reporting observational data and two controlled experiments on comment position and subsequent incivility, transfer hypothesis
- What it does: Exposure to uncivil comments at the head or tail of a comment list reportedly increased later commenters' likelihood of posting uncivil comments, while uncivil comments in the middle did not show the same effect. The authors propose keeping civil comments at the beginning and end rather than relying only on deletion.
- ProofCut application: Since creators cannot reorder platform comments, the publish checklist translates this into creator-controlled moves: pin a civil substantive comment, heart and reply to civil comments early, never pin or quote an uncivil comment for engagement, and add a closing civil creator reply after a heated stretch so the tail a new visitor reads is not the worst comment. Lint flags publish packs that plan to pin a controversy-bait comment. Distinct from norm-seeding above because it is about position of civil versus uncivil comments, not tone learning.
- Effort: S · Priority: medium · Status: new

### Pinned objection-killer versus leave-space-for-video-reply decision
- Category: comment-section engagement design
- Source: VyralContent content-skills pinned-comments reference, web, https://github.com/vyralcontent/content-skills/blob/HEAD/skills/viral-captions-and-ctas/references/pinned-comments.md , found 2026-12-30; attributed practitioner reference with no dataset returned, platform-mechanics claims to re-verify before relying, transfer hypothesis
- What it does: The reference separates two moves for the predictable comment every viewer is about to leave: pre-empt it in the pinned comment when it would derail the thread, or deliberately leave space for it and answer with a pinned or video reply when that exchange would itself become useful content. It also treats the pin as editable as the conversation develops, not set-and-forget.
- ProofCut application: Script analysis predicts the single most likely objection or obvious question and forces a recorded choice: objection_killer pin text, or leave_space with a drafted reply-video outline and the exact comment type that triggers it. Publish checklist includes a pin-review step after early comments arrive. Lint flags scripts with a predictable derailing objection and neither a pin nor a reply plan. Distinct from the existing pinned either/or entry and audience-provenance entry because it decides pre-emption versus cultivation of the obvious comment.
- Effort: S · Priority: medium · Status: new

## Sweep 2026-12-31 (36 new: 12 Instagram renovation/detailing/skincare/parenting/exam-prep/street-interview, 12 YouTube faceless/CapCut/SFX/reaction/AI-editing Gemini-watched, 12 readings nostalgia/parasocial/tempo/disclosure/fluency/subtitle-gaze; backlog 694 -> 730)

### Doubter's quote over a multi-room before tour, same rooms answered after
- Category: hook / transformation structure (home renovation)
- Source: @clarapeirce, Instagram, https://www.instagram.com/reel/DdhshBrO1xH/, found 2026-12-31; 194,074 plays, 12,089 likes, 43 comments, n=1
- What it does: Opens with an unnamed sceptic's warning that the house needs too much work, laid over quick before shots of several rooms, then answers it room by room with the same spaces finished and styled, so the whole reel reads as a rebuttal rather than a tour.
- ProofCut application: Knowledge Book rule `doubter-quote-room-answer` for renovation/property niches: generation prompt requires one quoted objection in the first frame, at least three before spaces, and an after shot matched to each before space in the same order; lint gate `before-after-room-pairing` flags any before room with no corresponding after. Distinct from 'Sceptic comment pinned on screen as the test brief' (a real comment used as a test spec) and 'Before/after with checkpoints and proof conditions' (proof conditions, not a quoted doubter framing a multi-room rebuttal).
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Got-versus-made ownership labels, creator walk-in for scale at the end
- Category: transformation labelling / proof (home renovation)
- Source: @whatnpdoes, Instagram, https://www.instagram.com/reel/DIN1HF3TP3d/, found 2026-12-31; 378,864 plays, 10,294 likes, 127 comments, n=1
- What it does: Labels the dated kitchen as the one she received and the renovated kitchen as the one she made, shifting credit from the property to the creator's labour, then walks into the finished room herself so viewers get human scale and a lived-in confirmation instead of only styled stills.
- ProofCut application: Generation prompt rule `got-vs-made-ownership` auto-selected for DIY/renovation goals: before label must name what was inherited, after label must claim what the creator made, and the final beat is a person entering/using the space; gate `scale-walkin-close` warns when a transformation reel ends on an empty styled shot with no human scale cue. Distinct from 'Bought-day vs now: same rooms, dated anchor' (date anchoring, no ownership-credit shift or walk-in scale close).
- Effort: S · Priority: medium · Status: new

### Superlative-contamination claim, family-history spine, heirloom reveal to the family
- Category: hook / storytelling (car detailing)
- Source: @wd.detailing, Instagram, https://www.instagram.com/reel/DZ0fe3BPlyn/, found 2026-12-31; 7,569,519 plays, 99,683 likes, 600 comments, n=1
- What it does: Claims the filthiest example of a named car model, opens a trailer to prove the contamination, then runs the full clean while voiceover tells the original owner's family history, and closes by unveiling the restored car to the owner's son and widow, whose reaction is the emotional payoff.
- ProofCut application: Knowledge Book entry `heirloom-reveal-detailing` for detailing/restoration niches: script structure is superlative claim → contamination proof → process intercut with provenance story → reveal to a person with a personal stake, not to camera; prompt rule requires the reveal recipient to be named in the plan before shooting, and gate `superlative-proof-first-3s` checks the extreme claim is visually proven immediately. Distinct from 'Time-boxed transformation promise with a named recipient' (deadline promise; here the recipient is the provenance holder and the claim is a contamination superlative).
- Effort: L · Priority: high · Status: built (local, sweep20261231)

### Contamination-first close-up, tool-escalation ladder, no dialogue ASMR process
- Category: B-roll / sound design (car detailing)
- Source: @restore_garage22, Instagram, https://www.instagram.com/reel/DeCJ2Caidyk/, found 2026-12-31; 629,537 plays, 12,951 likes, 31 comments, n=1
- What it does: Starts on the single worst surface (a seat buried in pet hair), then escalates tools in order — vacuum, scraper to lift matted hair, foam and brush, microfibre wipe, iron-remover on wheels — with only machine and scrubbing sounds, so each cut visibly removes a layer of grime.
- ProofCut application: Automatic selection rule `contamination-tool-ladder` for cleaning/detailing material: clip selector ranks candidate shots by visible contamination level, opens on the worst, and orders the rest by tool escalation with native process audio kept and music ducked out; lint `worst-surface-first` flags a process reel that opens on a mild or already-clean shot. Distinct from 'Sensory contrast sequence' (general ASMR pacing) because the ordering principle is contamination severity plus tool escalation, not sensory variety.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Expert-ensemble routine matrix: four practitioners, AM and PM lists side by side
- Category: format / authority (skincare)
- Source: @jillian.gottlieb, Instagram, https://www.instagram.com/reel/DavWYrqRnAh/, found 2026-12-31; 7,531,273 plays, 145,056 likes, 941 comments, n=1
- What it does: Four dermatologists stand together and each states their own morning order, then their night order, with each person's numbered list shown beside them; the interest is where experts agree (cleanser, SPF, retinoid) and where they differ, which no single routine could show.
- ProofCut application: Knowledge Book format `expert-ensemble-matrix` for routine/protocol niches (skincare, fitness, study): generation prompt builds a table of 3–5 credentialed practitioners × two time slots, captions each list beside its speaker, and ends on the consensus steps; gate `ensemble-consensus-close` requires the shared steps to be surfaced explicitly so viewers leave with the common core. Distinct from 'Authority relevance-and-fit router' (choosing one authority) — this format's value is cross-expert agreement and variance.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Timed objection demolition: stopwatch the routine, branch products by skin type
- Category: objection handling / proof (skincare)
- Source: @drpriyankareddy, Instagram, https://www.instagram.com/reel/DK9jjLxSqe_/, found 2026-12-31; 2,675,208 plays, 25,062 likes, 385 comments, n=1
- What it does: A patient says she has no time for skincare, so the dermatologist times each basic step on camera (face wash and sunscreen/moisturiser each under a minute), shows product options branched by dry, oily and combination skin at each step, then returns to the patient with the under-two-minutes total.
- ProofCut application: Generation prompt rule `timed-objection-demolition` for health/beauty/education goals: open on the viewer's stated objection as dialogue, physically time the claimed-too-long task with an on-screen stopwatch per step, branch recommendations by viewer subtype at each step, and close by restating the measured total to the objector; gate `measured-claim-only` blocks any time-saving claim that is not shown being timed. Distinct from 'Effort-negation claim over a 9-second raw screen proof' (screen proof of ease) — here the proof is a real-world stopwatch plus subtype branching inside a consultation frame.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### One feared scenario, numbered tricks, longitudinal home-video evidence
- Category: list format / proof (parenting)
- Source: @tanveekishore, Instagram, https://www.instagram.com/reel/DfqCsTLoI9z/, found 2026-12-31; 107,725 plays, 3,406 likes, 17 comments, n=1
- What it does: Takes one specific dreaded situation — restaurant meals with a toddler — gives seven numbered tricks, and illustrates each with home-video clips spanning infancy to toddlerhood, including making the child feel included by having her homemade food served on a restaurant plate; the age span of the footage is itself the credibility.
- ProofCut application: Knowledge Book rule `feared-scenario-longitudinal-list` for parenting/local-service niches: prompt narrows the topic to one named scenario viewers dread, numbers the tactics, and requires at least one clip per tactic with visible time progression (age, season, repeat visits) as evidence; gate `tactic-clip-evidence` flags any numbered tip with no matching demonstration clip. Distinct from generic numbered-list formats in the backlog because the proof asset is longitudinal footage of the same subject over time.
- Effort: M · Priority: medium · Status: new

### Don't-do/do swap on one chore: child participates, parent rests as the payoff
- Category: contrast format (parenting)
- Source: @nhutella_, Instagram, https://www.instagram.com/reel/DRIcNFrEZQd/, found 2026-12-31; 13,936,068 plays, 306,000 likes, 2,156 comments, n=1
- What it does: Shows the wrong way first — parking the toddler alone on a couch while the mother washes a cup — then the same chore redone with the child brought to the sink to wash the cup herself, ending with the mother relaxing on the couch; the reward shown is the parent's rest, not just the child's learning.
- ProofCut application: Automatic selection rule `dont-do-same-task-swap` for parenting/household/education niches: the two halves must use the identical task and location, only the child's role changes, and the final beat shows the adult benefit; lint `same-task-contrast` rejects contrast reels where the do/don't halves use different tasks, which muddies the comparison. Distinct from 'Paired cringe/win panels, one word per panel' (panel gag) — this is a sequential same-task redo with a beneficiary-payoff close, related to but narrower than the IKEA-effect entry, which is about the viewer completing a step.
- Effort: S · Priority: high · Status: built (local, sweep20261231)

### Absurd pretend-play interruption to break a tantrum, with self-aware disclaimer
- Category: pattern interrupt / humour (parenting)
- Source: @reelmomstuff, Instagram, https://www.instagram.com/reel/DIhKtwKz9hb/, found 2026-12-31; 163,687 plays, 7,453 likes, 94 comments, n=1
- What it does: Instead of soothing a three-year-old who knocked over a block tower, the mother theatrically pretends an earthquake is happening and gets both kids grabbing furniture, narrating each beat with on-screen captions and ending with a frank note that it averted the tantrum for now and results may vary.
- ProofCut application: Knowledge Book entry `pretend-play-pattern-interrupt` for family/comedy goals: prompt offers a shared pretend scenario that recruits the upset subject into a game instead of arguing with the emotion, with beat-by-beat caption narration and a mandatory honest caveat line; gate `pretend-safety-caveat` requires the disclaimer and blocks pretend emergencies that could cause real fear or unsafe behaviour. Distinct from generic pattern-interrupt entries because the interrupt is a co-played fiction with the subject, not an edit trick aimed at the viewer.
- Effort: S · Priority: medium · Status: new

### Credential-first open, scaffold-fading ladder from open-book to timed tests
- Category: authority hook / teaching structure (Indian exam prep)
- Source: @pari.bishnoii, Instagram, https://www.instagram.com/reel/DLUT3vbPHvu/, found 2026-12-31; 2,190,273 plays, 75,625 likes, 368 comments, n=1
- What it does: Opens by stating she cleared the UPSC mains twice with strong marks because she mastered answer writing, then gives a four-step ladder that deliberately removes support in stages: read topper answers, write open-book, publish answers on a platform for comparison, then subject-wise test series — explicitly telling beginners not to worry about timing until the habit exists.
- ProofCut application: Generation prompt rule `credential-first-scaffold-ladder` for exam-prep/skill niches: first line must be a verifiable result tied to the exact skill being taught, steps must progress from supported to unsupported practice with the pressure variable (time, closed book, ranking) added one stage at a time, and the reel names which worry to ignore at the current stage; gate `scaffold-order` flags ladders that demand full exam conditions in step one. Distinct from 'Hook specificity ladder' (hook wording) — this is a practice-progression structure with staged removal of support.
- Effort: S · Priority: high · Status: built (local, sweep20261231)

### Repeated binary misclassification question, relationship reveal each time, true case last
- Category: street-interview format
- Source: @meetcutesnyc, Instagram, https://www.instagram.com/reel/Df0WiSaNYOp/, found 2026-12-31; 6,409,406 plays, 280,970 likes, 2,348 comments, n=1
- What it does: Asks every passing pair the same yes/no question — whether they are a couple — and the entertainment is the correction: mother and daughter, siblings, friends, a boyfriend's roommate; the compilation saves an actual couple with a cheeky how-we-met answer for the final beat.
- ProofCut application: Knowledge Book format `binary-misclassification-voxpop` for street-interview goals: prompt picks one binary question most respondents will answer 'no' to in an interesting way, keeps the question wording identical across cuts for rhythm, captions each correction as the punchline, and reserves a genuine 'yes' for the close; gate `voxpop-yes-last` warns if the confirming case appears early and deflates the run. Distinct from 'Quantified-goal consultation interview before the cut' and 'Documentary interview style' — the engine here is repeated misclassification, not depth of any single interview.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Stranger-commission series plus behind-the-reel consent and location-scouting episode
- Category: series format / meta episode (street interview)
- Source: @facebookforcreators, Instagram, https://www.instagram.com/reel/DdHWW0Tx7dg/, found 2026-12-31; 8,855,188 plays, 9,597 likes, 252 comments, n=1
- What it does: A creator's series asks strangers what clothing item he should make for them; this episode goes behind the format, explaining location scouting (busy enough to find people, quiet enough that they stop), filming with a partner for framing, frequent rejection, and getting signed consent before featuring anyone.
- ProofCut application: Knowledge Book pair `stranger-commission-series` + `behind-the-reel-meta-episode`: prompt can generate a commission-from-strangers series where the stranger's request is the brief and the delivery reaction is the payoff, and schedule a periodic meta episode showing scouting, rejection rate and consent process to build trust; gate `stranger-consent-visible` requires a consent step in any generated street-interview plan before featuring a stranger. Distinct from 'Customers make it themselves, symbol encoded in the design' (customer-made product) — here the stranger commissions, the creator makes, and the meta episode exposes the production ethics.
- Effort: L · Priority: medium · Status: new

### Reddit-story post-frame over gameplay bed, TTS-led
- Category: faceless format / split layout
- Source: Cyber Nate, YouTube, https://www.youtube.com/watch?v=07gK7RwyEQQ, found 2026-12-31; 37s, 718,417 views, n=1
- What it does: A sourced story post is read by an AI voiceover while a post-style frame graphic sits in the upper part of the frame and continuous gameplay runs underneath; auto-captions track the narration and quiet copyright-free music fills the bed. The creator claims the format earns well on short-form platforms (creator claim, unverified).
- ProofCut application: Add a `story-frame` faceless template to the Knowledge Book: post-frame card top, motion bed bottom, TTS/caption sync as the spine. Gates: story must be rewritten in the creator's own words (no verbatim post lift), gameplay/stock bed licence recorded as unknown until proven, and a differentiation check so the reel is not a bare re-read. Distinct from "Split-screen gameplay retention overlay for podcast clips" (podcast clip plus retention bed) — here the framed text story is the content and narration drives caption timing.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Fake-text bubble sequencing synced to voiceover
- Category: faceless format / chat-story
- Source: aicut, YouTube, https://www.youtube.com/watch?v=BV2pATVV5ds, found 2026-12-31; 12s, 319,185 views, n=1
- What it does: A simulated message conversation is revealed bubble by bubble over a gameplay background, each bubble landing in time with a voiceover reading that line; nothing else moves except the bed footage. The clip itself is a tool promo, but the demonstrated format mechanic is clear.
- ProofCut application: `chat-story` template: script lines map 1:1 to bubbles with alternating sides, bubble onset locked to the spoken line onset, bed footage kept low-contrast so text stays legible. Gate: fictional conversations must be labelled as dramatised/fictional in the export metadata and on-screen where the platform expects it; never present invented chats as real screenshots. Distinct from caption entries — the chat UI itself is the script visualisation, not a subtitle track.
- Effort: M · Priority: medium · Status: new

### Ranking board: persistent slots, centre 3:4 clip window, uniform enhancement recipe
- Category: faceless format / ranking layout
- Source: Cythecreator, YouTube, https://www.youtube.com/watch?v=Y6c41Vqo-g4, found 2026-12-31; 26m10s, 2,720 views, n=1
- What it does: Ranking shorts are built on a black base with a coloured ranking title, each ranked clip cropped to a centred 3:4 window as an overlay, every clip given the same enhancement pass (sharpen roughly 50–60, clarity 20–30, contrast about +10, brightness about −5 in CapCut units), a trending sound underneath, and a bracketed "wait for the last one" style line to hold viewers to the final slot, which carries the strongest clip (retention rationale is a creator claim).
- ProofCut application: Ranking template rule `rank-board-uniform-grade`: one enhancement recipe applied identically to all ranked clips so slots differ by content, not image quality; centre-window crop with safe margins; final slot reserved for the strongest item and checked by a `hero-last` lint. Distinct from "S-tier ranking format" and "Blind ranking format" (slot-assignment logic) — this is the persistent board layout plus uniform per-clip grade recipe. Clip licence unknown, source recorded per slot.
- Effort: M · Priority: medium · Status: new

### Pop-up subtitle scale keyframes: 70% → 110% → 100% in 7 frames
- Category: CapCut captions / keyframe recipe
- Source: Clumzzy, YouTube, https://www.youtube.com/watch?v=gC70Ml1KQwU, found 2026-12-31; 8m8s, 98,040 views, n=1
- What it does: Each subtitle pops in by keyframing scale from 70% up to 110% over four frames, then settling to 100% over the next three frames, giving a small overshoot rather than a fade. The same tutorial keeps individual clips short (creator advises under roughly 3–5s) and uses riser/impact sounds so cuts feel masked (creator claim).
- ProofCut application: Encode as caption entrance preset `pop-overshoot-7f` with frame-exact values, auto-applied to faceless/talking-head captions unless overridden; lint flags caption entrances longer than ~10 frames as sluggish for fast niches. Distinct from "Caption chunk spec … scale-pop" (chunk size/dwell rules) — this is the precise overshoot keyframe curve for the entrance itself.
- Effort: S · Priority: high · Status: built (local, sweep20261231)

### Keyframe-graph curve router by motion job, plus 2-frame overshoot bounce
- Category: CapCut keyframes / motion easing
- Source: Guidie, YouTube, https://www.youtube.com/watch?v=BxHHyGRdmvk, found 2026-12-31; 4m57s, 202,304 views, n=1
- What it does: CapCut preset curves are chosen by what the object is doing: "In" curves (slow start, fast end) for elements entering, "Out" curves (fast start, slow end) for elements leaving, and "Ease" (slow-fast-slow) for elements travelling across frame. A bounce is faked by adding a keyframe two frames past the final movement keyframe, overshooting the resting position slightly, then returning; compound-clipping the result and adding motion blur around 30–50 smooths fast moves.
- ProofCut application: Motion rule `curve-by-job` in the generation prompt and renderer: every animated element declares enter/exit/traverse and gets the matching easing family automatically; overshoot-bounce available as a 2-frame settle on pop-ins; motion-blur pass gated to fast moves only. Distinct from "Bezier handle length as ramp-duration control" (speed ramps on footage) — this routes easing for graphic/object animation by narrative job.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Smooth zoom via scale keyframes plus preset/auto curve, no linear zoom
- Category: CapCut zoom / keyframes
- Source: Ted's Tricks, YouTube, https://www.youtube.com/watch?v=2GMrRFDtSVw, found 2026-12-31; 11m38s, 8,874 views, n=1
- What it does: A zoom is built by setting a scale keyframe where the move starts, moving the playhead forward (the demo uses about 60 frames), setting the target scale, then shaping the move with a preset curve (ease-in, ease-out or ease) or dragging the auto-curve manually so the zoom accelerates and decelerates instead of moving at constant speed.
- ProofCut application: Renderer gate `no-linear-zoom`: any generated punch-in/pull-out must carry an easing curve and a duration in a sane band for its purpose (quick punch vs slow push), with scale delta capped before pixelation. Distinct from the curve-router entry above (object/graphic motion) and from "PiP zoom photo-sequence recipe" (still-photo sequences) — this governs camera-style zooms on live footage.
- Effort: S · Priority: medium · Status: new

### Split-caption duplicate clip for single-word emphasis
- Category: CapCut captions / emphasis
- Source: Ben Claremont, YouTube, https://www.youtube.com/watch?v=Z1iXjrAMAu0, found 2026-12-31; 5m24s, 329,174 views, n=1
- What it does: After auto-captions are styled once and applied to the whole track, a single word is emphasised by splitting the caption clip at that point, duplicating the segment, and resizing/recolouring just that duplicated piece so the key word jumps in size or colour while the rest of the line keeps the base style. The creator claims animated captions lift engagement sharply (creator claim, figure not adopted).
- ProofCut application: Caption emphasis rule `emphasis-by-duplicate`: the engine picks at most one or two load-bearing words per line (numbers, named entities, payoff words) and renders them enlarged/recoloured as a separate layer timed to their spoken onset; lint caps emphasised words per reel so emphasis stays meaningful. Distinct from "Per-word vs per-phrase caption reveal rule" (reveal granularity) — this is selective in-line emphasis inside an otherwise uniform caption track.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### SFX anchored only to visible events: action, transition, text appearance
- Category: sound-effects placement
- Source: Anushie, YouTube, https://www.youtube.com/watch?v=t_Nc67JWyPI, found 2026-12-31; 1m, 224,832 views, n=1
- What it does: Sound effects are dragged along the mobile timeline until each one sits exactly on a visible event — a physical action, a transition, or text appearing — rather than sprinkled for decoration; a free library is used to widen the palette beyond the app's built-ins.
- ProofCut application: Tighten the SFX pass with an `orphan-sfx` lint: every placed effect must name its anchor event (action/transition/text-onset) and sit within a small frame window of it; unanchored effects are dropped or flagged for human approval. Distinct from "SFX placement engine: peak alignment, taxonomy and palette" (how effects are aligned and chosen) — this is the admission rule for whether an effect earns a place at all.
- Effort: S · Priority: medium · Status: new

### Reaction PiP placement by eyeline, Transform stacked above mask for zooms
- Category: split-screen / reaction layout
- Source: Validation, YouTube, https://www.youtube.com/watch?v=rv76m_FnVpQ, found 2026-12-31; 9m29s, 77,367 views, n=1
- What it does: Reaction layouts are tiered by production effort; the reactor clip is placed in the corner the subject's eyeline already points toward (looking down-left means bottom-left), camera and screen capture are synchronised by audio, split-screens are built with crop/mask, and zooms are keyframed on a Transform effect stacked above the mask so the mask window stays fixed while the picture inside it scales. AI background removal is used for cut-out reactor shots.
- ProofCut application: Reaction template rules: `eyeline-corner` auto-placement from detected gaze direction, audio-sync alignment for dual recordings, and a render-order rule (mask window fixed, inner transform animated) so punch-ins never break the split geometry. Distinct from "Floating-head reaction / picture-in-picture layout" (the layout itself) and "Two-device reaction sync capture method" (capture side) — this adds gaze-led placement and mask-safe zoom stacking in post.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### AI silence-cut plus repeat-take deletion from transcript
- Category: AI-assisted editing workflow
- Source: Jon Law, YouTube, https://www.youtube.com/watch?v=fVyhKfEUF8w, found 2026-12-31; 8m32s, 128,220 views, n=1
- What it does: An AI plugin first syncs external mic audio, then removes silences using an automatically calculated noise threshold over a chosen in/out range, and separately transcribes the take and deletes repeated or redundant lines (false starts and retakes of the same sentence) so the editor starts from a clean single pass. It is a plugin demo; the workflow steps are concrete.
- ProofCut application: Two-stage rough-cut pass: `auto-threshold silence cut` (threshold derived from the recording's noise floor, not a fixed dB value, with handles preserved) followed by `repeat-line detection` over the transcript that proposes deletions of near-duplicate lines for human approval, never silent removal. Distinct from "Silence-cut talking head with overlay support" (finished style) — this is the automated pre-edit that produces the clean take, including bad-take removal.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Style-guide prompt plus reference-folder AI reel workflow, natural-language revisions
- Category: AI-assisted editing workflow
- Source: Gautam Prachi, YouTube, https://www.youtube.com/watch?v=SyK87IVkKlQ, found 2026-12-31; 14m37s, 58,234 views, n=1
- What it does: Raw footage, B-roll, screen recordings and reference videos live in one organised folder; a style guide maps reel types (intro, storytelling, etc.) to ready prompts; the AI editor assembles captions, B-roll and effects from the prompt, and refinements are requested in plain language (for example adding a backing label behind subtitles or removing a blur) rather than by timeline surgery. Cost-saving figures are creator claims.
- ProofCut application: Mirror as ProofCut's own intake design: a `style-guide prompt library` keyed by reel type, a project folder contract (raw / B-roll / screen / references) the engine reads automatically, and a revision loop where user notes compile into targeted re-render instructions instead of full regeneration. Distinct from generic auto-caption/B-roll tool entries — the technique is the prompt-per-format plus reference-folder discipline that makes AI edits repeatable.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### One-prompt faceless pipeline: script, visual plan, render — approval gate before posting
- Category: AI-assisted editing workflow / faceless automation
- Source: Nafay 3D, YouTube, https://www.youtube.com/watch?v=n1N_ZIP5x3M, found 2026-12-31; 16m47s, 1,369,024 views, n=1
- What it does: A packaged AI "skill" takes a single slash-command prompt naming topic and style, then writes the script, plans the visuals, adds voiceover and word-synced captions, and renders a finished faceless short; the creator further automates idea-to-posting with a connector tool (monetisation claims are creator claims).
- ProofCut application: Adopt the pipeline shape, not the auto-posting: `one-prompt draft` mode that emits script + visual plan + rendered draft as three separately approvable artefacts, with ProofCut's human-approval gate and auto-publish OFF explicitly overriding any idea-to-post automation. Distinct from the style-guide workflow above (editing supplied footage) — this generates a faceless short from a topic alone, so originality/licence checks on generated visuals and script become mandatory gates.
- Effort: L · Priority: medium · Status: new

### Nostalgia collective-call + archival presentation, not solo reminiscence
- Category: nostalgia / sharing / format
- Source: Sejfula, OPUS Journal of Society Research (qualitative content analysis, 180 posts from 12 Turkish Instagram nostalgia accounts), https://dergipark.org.tr/en/download/article-file/5931499 , found 2026-12-31, n=1
- What it does: Sejfula reports nostalgic posts clustered around media artefacts and everyday-life practices, were organised mainly around longing, and in presentation terms documentary/archival treatment and posts containing a collective call stood out. The interpretation offered is that the platform acts as a place where a shared past is selectively rebuilt and recirculated, not merely stored.
- ProofCut application: Add a `nostalgiaMode` script rule distinct from personal-memory anchoring: when goal=shares/comments and topic has a shared cohort artefact (old ad, school ritual, TV intro, price, game), generation must pair (a) an archival-style proof frame (dated artefact, price tag, screenshot-style insert, licence recorded) with (b) a collective-call line inviting the cohort to confirm/add their version, rather than a solo "I remember" monologue. Lint `nostalgia-collective-call` flags nostalgia scripts with no cohort artefact and no collective call. Closest backlog: "Creative cocktail + personal memory anchoring" (personal, not cohort/archival) and "Recap as memory trigger" (series recap, not sharing format).
- Effort: S · Priority: high · Status: built (local, sweep20261231)

### Nostalgia warmth/competence reversal: satisfied viewers share less
- Category: nostalgia / sharing / brand-persona routing
- Source: Liao, Xu & Gong, Acta Psychologica Sinica 2019 (Weibo brand data for 2016 plus two experiments; abstract summary and experiment sections state opposite directions for the first comparison, so treat direction as unresolved), https://journal.psych.ac.cn/acps/EN/abstract/abstract4491.shtml , found 2026-12-31, n=1
- What it does: The authors' experimental/mediation account is that for competence-oriented brands nostalgia raised word-of-mouth via a sense of history and trust, whereas for warm brands nostalgia eased loneliness and raised satisfaction, which reduced the urge to share and connect, lowering word-of-mouth. Note the abstract's earlier summary reverses the warm/competent pattern, so this is a routing hypothesis to test, not a settled rule.
- ProofCut application: Add persona routing in the Knowledge Book: if channel/brand persona is warm/community and goal=shares, do not end on resolved comfort; require an unresolved social hook after the nostalgic beat (question to a specific cohort, missing piece, tag-a-person prompt). If persona is competence/authority (finance, tech, clinic), nostalgia may be used as longevity proof (years operating, old-vs-now) with trust cue. Gate `nostalgia-share-drive` warns when a warm-persona nostalgia reel ends in satisfaction with no share drive. Distinct from identity-disclosure sharing and from collective-call above: this is about persona-dependent suppression of sharing.
- Effort: S · Priority: medium · Status: new

### Direct address builds parasocial closeness, not identification — route by goal
- Category: parasocial / host persona / script
- Source: Cohen, Oliver et al., direct-address experiment reported via ResearchGate (House of Cards clips with vs without direct address; study summary, not full text), https://www.researchgate.net/publication/328298428_The_Differential_Effects_of_Direct_Address_on_Parasocial_Experience_and_Identification_Empirical_Evidence_for_Conceptual_Difference , found 2026-12-31, n=1
- What it does: The reported experiment found facing camera and addressing viewers raised parasocial experience (imagined interaction) without changing identification (merging identity with the character). The two constructs are therefore not interchangeable levers.
- ProofCut application: Split host-address generation by goal in prompt rules: goal=community/loyalty/DMs → direct-address beats (lens gaze, second-person, conversational aside) at hook and payoff; goal=empathy/story immersion/transformation → do not rely on direct address, use first-person lived narration and point-of-view material instead. Lint `address-goal-match` flags transformation scripts whose only connection device is talking to camera. Closest backlog: "Parasocial self-disclosure beat" (disclosure content) and "Perceived eye-contact offset below lens" (gaze geometry); this is goal routing between two different psychological outcomes.
- Effort: S · Priority: high · Status: built (local, sweep20261231)

### Attractiveness feeds parasocial bond, expertise feeds trust — separate cue budgets
- Category: parasocial / host persona / trust
- Source: MDPI study, 17 Apr 2026 (survey, 532 Taiwanese social-media users who follow influencers, PLS-SEM; correlational), https://www.mdpi.com/2073-431X/15/4/250 , found 2026-12-31, n=1
- What it does: The authors model attractiveness (appearance, style, social charm) as a social-affective cue predicting parasocial interaction, and expertise (perceived knowledge/competence) as a cue predicting trust directly; parasocial interaction also contributed to trust, and trust predicted loyalty, purchase and especially recommendation intention.
- ProofCut application: Give every host-led reel two separate cue budgets in generation and scoring: `relatabilityCues` (approachable setting, style consistency, conversational warmth) and `expertiseCues` (shown work, credentials-in-action, precise numbers, process proof). Gate `host-cue-balance` fails sales/advice reels with relatability but zero expertise cues, and fails community reels that are all proof with no relatability cue. Distinct from warranting-cue split (polish vs trust in general) because it assigns specific host cues to two different mechanisms and makes both checkable per script.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Fast tempo spends processing budget: cut scene count to compensate
- Category: music tempo/BPM / information load / pacing
- Source: Pan et al., PolyU tourism-commercial study reported by Hospitality Net, 12 Dec 2012 (content analysis of 95 national-tourism TV commercials; descriptive, not an audience experiment), https://www.hospitalitynet.org:8443/news/4058816/polyu-study-finds-music-tempo-key-to-tourism-commercial-effectiveness , found 2026-12-31, n=1
- What it does: The report says faster music was perceived as happier and more attention-getting but carries more information and demands more processing, so commercials normally paired it with fewer scenes/shots to lower visual load; the sample averaged about 117.75 BPM, and the authors' guideline example was roughly 120 BPM with about 15 scenes in 30 seconds. Those numbers are descriptive of that sample, not a proven optimum.
- ProofCut application: Add a joint audio-visual load budget: `loadScore = f(BGM BPM, vocal presence, shots per 10s, caption CPS, on-screen text count)`. When BPM is high, the planner automatically reduces shot density / caption density or switches to instrumental BGM, instead of maximising every channel at once. Lint `tempo-load-compensation` warns when high BPM co-occurs with high shot rate and dense captions. Closest backlog: "BGM selection scorecard (BPM, density, vocal)" picks the track; this governs trade-off against visual load after selection.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### 120 BPM recall peak in a word-list task — educational BGM starting band, imagery first
- Category: music tempo/BPM / memory / education
- Source: Chie & Karthigeyan, Sunway Academic Journal (experiment, 120 participants, word lists at 60/120/165 BPM and control, delayed free recall), https://www.researchgate.net/publication/235338088_THE_EFFECTS_OF_MUSIC_TEMPO_ON_MEMORY_PERFORMANCE_USING_MAINTENANCE_REHEARSAL_AND_IMAGERY , found 2026-12-31, n=1
- What it does: Recall was highest at 120 BPM versus 60, 165 and control in that task, and imagery-based learning beat repetition in every music condition. This is a laboratory word-list result, not evidence that 120 BPM maximises reel retention.
- ProofCut application: For education/explainer goal where the viewer must remember a term, number or steps, set the default BGM search band near 110–125 BPM as a testable starting hypothesis (not a gate), and require an imagery anchor for the key term (visual metaphor/object shown while named) before relying on tempo. Knowledge Book entry labelled n=1 with the lab-task caveat; A/B field in scoring to learn per niche. Distinct from "Tempo x valence matrix for educational recall" (valence interaction) and auditory-arousal inverted-U (arousal curve): this adds a concrete starting band plus imagery-first ordering.
- Effort: S · Priority: medium · Status: new

### Disclosure format moderators: hashtag, longer, in-video, third-party
- Category: sponsored disclosure / trust / compliance design
- Source: Liu & Zhao, Marketing Letters meta-analysis (288 effect sizes, 37 studies, 12,721 participants, 2014–2024), https://link.springer.com/article/10.1007/s11002-024-09757-z , found 2026-12-31, n=1 (meta-analysis, stronger than single studies but still one synthesis)
- What it does: Across studies, disclosure raised persuasion knowledge and brand recall but lowered credibility, with overall attitude/behaviour effects not significant. Disclosure worked better (for recognition) when made by others rather than the influencer, as a hashtag rather than a statement, when longer, in video rather than text/image, and for adults rather than children/adolescents.
- ProofCut application: Extend the disclosure renderer beyond presence/absence: default sponsored template = platform paid-partnership label (third-party) + in-video spoken/on-screen disclosure early + caption hashtag, with a minimum explicitness length; do not rely on a buried statement alone. Scoring must not promise trust/attitude lift from disclosure; it optimises recognition and recall while protecting credibility with expertise cues. Distinct from "Sponsorship disclosure honesty gate: early, explicit, never buried" (timing/honesty) and "Never-empty disclosure field" (field presence): this is format/channel selection from moderator evidence.
- Effort: S · Priority: high · Status: built (local, sweep20261231)

### Undisclosed mega-host penalty: disclosure removes the size-based trust hit
- Category: sponsored disclosure / host size / trust
- Source: Giuffredi-Kähr, Petrova & Malär, Journal of Interactive Marketing 2022 (four experiments, abstract via APA PsycNet), https://psycnet.apa.org/record/2022-93451-002 , found 2026-12-31, n=1
- What it does: Sponsored posts from mega influencers raised persuasion knowledge more than nano-influencer posts, lowering post trustworthiness and brand/influencer evaluations, but that indirect penalty appeared only when sponsorship was not disclosed; disclosing removed it in their studies.
- ProofCut application: Add host-size-aware disclosure strictness: the larger/more commercial the host appears, the earlier and more explicit the disclosure must be, and the script must include a genuine-use proof beat to offset persuasion knowledge. For small/local hosts, keep disclosure clear but do not over-formalise into ad-speak that breaks the personal-recommendation frame. Gate `host-size-disclosure` scales required disclosure prominence by follower/commerciality tier. Distinct from the meta-analysis format entry above: this is about audience suspicion scaling with host size.
- Effort: S · Priority: medium · Status: new

### Colour variability helps clicks, structural variability hurts — vary palette, not layout
- Category: visual complexity / cover & first frame / series design
- Source: Zhu, Liu & Li, ICIS 2025 proceedings (large-scale Chinese digital-reading platform data, image combinations; not short video), https://aisel.aisnet.org/icis2025/da_bus/da_bus/15/ , found 2026-12-31, n=1
- What it does: Visual intensity raised click-through; variability split by dimension, with colour variability enhancing engagement and structural variability reducing it. A strong final image in a combination recaptured attention, described by the authors as a residual attention window.
- ProofCut application: Series/cover system rule: keep structural layout constant across a series (face position, text block, focal hierarchy) and vary colour palette/accent per episode for freshness; do not randomise layout per episode. For carousels/multi-frame covers and end-cards, allocate the strongest frame last as well as first. Lint `series-structure-stability` compares cover templates across a batch and flags structural drift while allowing palette change. Closest backlog: "Cover complexity middle band" (amount of complexity) and series architecture (numbering); this is which dimension may vary.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Four-measure fluency scorer: simplicity, symmetry, contrast, self-similarity
- Category: visual complexity / processing fluency / cover scoring
- Source: Mayer & Landwehr, Psychology of Aesthetics, Creativity, and the Arts 2018 (three studies; 620 abstract artworks, replication, landscape-photo views), http://psycnet.apa.org/journals/aca/12/4/399.pdf , found 2026-12-31, n=1
- What it does: The authors propose algorithmic measures of visual simplicity, symmetry, contrast and self-similarity as antecedents of aesthetic liking under processing-fluency theory, and test their relative importance across artworks and photographs. Liking in those stimuli is not the same as stopping a scroll.
- ProofCut application: Implement a computable `fluencyScore` for covers/first frames from those four image statistics and use it only as one sub-score beside face/text/hook checks, with per-niche calibration from the creator's own cover performance. This gives the engine a measurable replacement for vague "busy/clean" judgements and a regression test fixture set. Distinct from cover-complexity middle band (a qualitative band) because it specifies four computable measures and their combination.
- Effort: M · Priority: medium · Status: new

### Hindi-script subtitles pull less gaze than English for English-medium bilinguals
- Category: subtitle placement/script / eye-tracking / Indian audience
- Source: Romero-Ortells et al., Vision 2026 (eye-tracking, 30 native-Hindi, English-medium-educated participants; instructional avatar videos), https://mdpi-res.com/d_attachment/vision/vision-10-00036/article_deploy/vision-10-00036-v2.pdf?version=1782284567 , found 2026-12-31, n=1
- What it does: With English audio + English subtitles, gaze split similarly between faces and subtitles; with Hindi subtitles (either audio language), viewers dwelt more on faces than subtitles, while comprehension did not differ significantly. The authors interpret this as subtitle engagement depending on script familiarity/perceived utility, not automatic attention to any subtitle.
- ProofCut application: Caption-language router for Indian audiences: do not assume Devanagari captions will be read by English-medium viewers, and do not assume English captions are neutral — they compete with the face. When face/expression carries the hook, prefer the caption script that pulls less gaze for that audience segment or shorten caption dwell; when terminology must be read, use English captions and accept face competition by simplifying the visual. Add `captionScriptGazeCost` to audience profile. Closest backlog: "Hinglish / Hindi caption modes" (mode existence) and CPS speed band; this is gaze-cost by script for a defined bilingual profile. Caveat: small, UK-based, highly educated sample.
- Effort: M · Priority: high · Status: built (local, sweep20261231)

### Right-side informative text held fixation longer than bottom text
- Category: subtitle/text placement / eye-tracking / retention
- Source: Polat, Contemporary Educational Technology 2020 via ERIC (eye-tracking, 61 students, two finance TV videos differing in text position; one-shot design, position confounded with video), https://eric.ed.gov/?id=EJ1244700 , found 2026-12-31, n=1
- What it does: Fixation duration was higher for informative on-screen text placed on the right side than for text at the bottom, longer text drew longer fixation, and total fixation correlated positively with retention-test scores. Because different videos carried the two positions, this cannot isolate position alone.
- ProofCut application: Treat placement as a job split to test: spoken captions stay in the central/safe band, but persistent informative overlays (term, number, checklist) may be placed in a stable side column where platform UI allows, instead of stacking everything at the bottom. Add an A/B placement variant in the render planner and log retention by variant; do not hard-code right-side as better. Distinct from universal safe-zone placement (avoiding UI occlusion) and caption-occlusion priority (faces first): this is deliberate side placement for informative text as a testable variant, with the confound recorded.
- Effort: M · Priority: low · Status: new
