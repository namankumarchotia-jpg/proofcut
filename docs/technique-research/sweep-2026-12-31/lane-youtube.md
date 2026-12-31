# ProofCut technique sweep 2026-12-31 — YouTube lane

Topics: faceless-channel short formats, CapCut/short-form editing tutorials (caption styles, zooms, keyframes), sound-effects placement, split-screen/reaction formats, AI-assisted editing workflows.
Basis: all 12 entries below rest on Gemini video understanding (YouTube URL as fileData, gemini-3.1-flash-lite) plus YouTube Data API search/details for channel, duration and view count. Creator retention/money claims are labelled as claims, never facts. Deduped against TECHNIQUE_BACKLOG.md (694 entries) and seen.md; 89 URLs processed, 19 already in seen.md and excluded from seen-youtube.txt, 70 new URLs listed there. No 429/403 hit on either provider. Note: the custom.gemini helper is text-only, so video calls used a small script following the same surrogate-credential pattern to send the fileData part.

### Reddit-story post-frame over gameplay bed, TTS-led
- Category: faceless format / split layout
- Source: Cyber Nate, YouTube, https://www.youtube.com/watch?v=07gK7RwyEQQ, found 2026-12-31; 37s, 718,417 views, n=1
- What it does: A sourced story post is read by an AI voiceover while a post-style frame graphic sits in the upper part of the frame and continuous gameplay runs underneath; auto-captions track the narration and quiet copyright-free music fills the bed. The creator claims the format earns well on short-form platforms (creator claim, unverified).
- ProofCut application: Add a `story-frame` faceless template to the Knowledge Book: post-frame card top, motion bed bottom, TTS/caption sync as the spine. Gates: story must be rewritten in the creator's own words (no verbatim post lift), gameplay/stock bed licence recorded as unknown until proven, and a differentiation check so the reel is not a bare re-read. Distinct from "Split-screen gameplay retention overlay for podcast clips" (podcast clip plus retention bed) — here the framed text story is the content and narration drives caption timing.
- Effort: M · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new

### Keyframe-graph curve router by motion job, plus 2-frame overshoot bounce
- Category: CapCut keyframes / motion easing
- Source: Guidie, YouTube, https://www.youtube.com/watch?v=BxHHyGRdmvk, found 2026-12-31; 4m57s, 202,304 views, n=1
- What it does: CapCut preset curves are chosen by what the object is doing: "In" curves (slow start, fast end) for elements entering, "Out" curves (fast start, slow end) for elements leaving, and "Ease" (slow-fast-slow) for elements travelling across frame. A bounce is faked by adding a keyframe two frames past the final movement keyframe, overshooting the resting position slightly, then returning; compound-clipping the result and adding motion blur around 30–50 smooths fast moves.
- ProofCut application: Motion rule `curve-by-job` in the generation prompt and renderer: every animated element declares enter/exit/traverse and gets the matching easing family automatically; overshoot-bounce available as a 2-frame settle on pop-ins; motion-blur pass gated to fast moves only. Distinct from "Bezier handle length as ramp-duration control" (speed ramps on footage) — this routes easing for graphic/object animation by narrative job.
- Effort: M · Priority: high · Status: new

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
- Effort: M · Priority: high · Status: new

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
- Effort: M · Priority: high · Status: new

### AI silence-cut plus repeat-take deletion from transcript
- Category: AI-assisted editing workflow
- Source: Jon Law, YouTube, https://www.youtube.com/watch?v=fVyhKfEUF8w, found 2026-12-31; 8m32s, 128,220 views, n=1
- What it does: An AI plugin first syncs external mic audio, then removes silences using an automatically calculated noise threshold over a chosen in/out range, and separately transcribes the take and deletes repeated or redundant lines (false starts and retakes of the same sentence) so the editor starts from a clean single pass. It is a plugin demo; the workflow steps are concrete.
- ProofCut application: Two-stage rough-cut pass: `auto-threshold silence cut` (threshold derived from the recording's noise floor, not a fixed dB value, with handles preserved) followed by `repeat-line detection` over the transcript that proposes deletions of near-duplicate lines for human approval, never silent removal. Distinct from "Silence-cut talking head with overlay support" (finished style) — this is the automated pre-edit that produces the clean take, including bad-take removal.
- Effort: M · Priority: high · Status: new

### Style-guide prompt plus reference-folder AI reel workflow, natural-language revisions
- Category: AI-assisted editing workflow
- Source: Gautam Prachi, YouTube, https://www.youtube.com/watch?v=SyK87IVkKlQ, found 2026-12-31; 14m37s, 58,234 views, n=1
- What it does: Raw footage, B-roll, screen recordings and reference videos live in one organised folder; a style guide maps reel types (intro, storytelling, etc.) to ready prompts; the AI editor assembles captions, B-roll and effects from the prompt, and refinements are requested in plain language (for example adding a backing label behind subtitles or removing a blur) rather than by timeline surgery. Cost-saving figures are creator claims.
- ProofCut application: Mirror as ProofCut's own intake design: a `style-guide prompt library` keyed by reel type, a project folder contract (raw / B-roll / screen / references) the engine reads automatically, and a revision loop where user notes compile into targeted re-render instructions instead of full regeneration. Distinct from generic auto-caption/B-roll tool entries — the technique is the prompt-per-format plus reference-folder discipline that makes AI edits repeatable.
- Effort: M · Priority: high · Status: new

### One-prompt faceless pipeline: script, visual plan, render — approval gate before posting
- Category: AI-assisted editing workflow / faceless automation
- Source: Nafay 3D, YouTube, https://www.youtube.com/watch?v=n1N_ZIP5x3M, found 2026-12-31; 16m47s, 1,369,024 views, n=1
- What it does: A packaged AI "skill" takes a single slash-command prompt naming topic and style, then writes the script, plans the visuals, adds voiceover and word-synced captions, and renders a finished faceless short; the creator further automates idea-to-posting with a connector tool (monetisation claims are creator claims).
- ProofCut application: Adopt the pipeline shape, not the auto-posting: `one-prompt draft` mode that emits script + visual plan + rendered draft as three separately approvable artefacts, with ProofCut's human-approval gate and auto-publish OFF explicitly overriding any idea-to-post automation. Distinct from the style-guide workflow above (editing supplied footage) — this generates a faceless short from a topic alone, so originality/licence checks on generated visuals and script become mandatory gates.
- Effort: L · Priority: medium · Status: new
