# Will Vail (@willrvail) technique lane — 2026-12-12

Research only; no ProofCut code edited. Provenance for every entry: "willrvail tutorial".
Coverage: Instagram — 30 most recent reels listed (267,025 followers returned by instagram-cli), 28 analysed via media-understanding, 2 skipped (chair promo, rodeo personal). @willrvail_ugc returned 0 reels. YouTube — 14 videos mined via Gemini video understanding (YouTube URL as fileData; gemini-3.5-flash worked for the first, then returned HTTP 503 overloaded, so the rest used gemini-3.5-flash-lite; extractions are model-mediated paraphrases, n=1 per video unless corroboration is noted). Metrics are only those tools returned. Entries are deduplicated against TECHNIQUE_BACKLOG.md; corroborations of existing entries are noted inline and in the closing section instead of duplicated.

### Product hero shot grammar (detail → reveal → pop → POV → closer)
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df97b3bxVUL/ (44,127 likes, 967 comments), https://www.instagram.com/reel/Dgu2fJCR82j/ (2,322 likes), https://www.instagram.com/reel/DgfA5UpB0m7/ (8,622 likes), https://www.instagram.com/reel/Df2NAP3R7KC/ (91,995 likes, 1,642 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Across four separate breakdowns the same shot sequence recurs for product/object videos: extreme detail close-ups, an object reveal, an object "pop" (scale/flash entrance), a POV or handheld shot for human scale, and a final "closer" hero frame. Effects (flash, invert, blur) punctuate the joints rather than carrying the video.
- ProofCut application: A `product_hero` scene grammar for product/D2C/local-business niches: planner must fill detail/reveal/pop/POV/closer slots in order, sourcing clips by shot scale (macro detail vs wide hero) instead of generic relevance; QA flags a product reel with no detail shot or no closer. Corroborated across 4 of his tutorials, so treat as a strong pattern, not n=1.
- Effort: M · Priority: high · Status: new

### Flash-cut montage recipe (multi-angle + detail + effect mix)
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df7WoiCxfQG/ (9,553 likes, 66 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborated in breakdowns Df2NAP3R7KC, Df97b3bxVUL, Dgu2fJCR82j, DgIS6-8B3Kw
- What it does: Film the subject from several angles and focal lengths plus close detail shots, then cut them together fast with a flash transition between clips, mixing in one black-and-white inverted/distorted clip and one slow-shutter clip so the montage keeps changing texture.
- ProofCut application: Renderer preset `flash_cut_montage`: 4–8 short clips (0.3–0.7s), 1–2 frame white-flash joins, exactly one inverted and one motion-blurred clip rationed into the sequence; clip sourcing prefers varied shot scales of the same subject. Flash duration guard (photosensitivity/restraint) in QA.
- Effort: M · Priority: high · Status: new

### Clone / multiplicity composite (locked camera + rotoscope)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=DR1ObC-yEfk (1,117 views, 20 likes, 37s) and https://www.youtube.com/watch?v=DOTV4axehIk (976 views, 16 likes, 2m02s); @willrvail (Instagram) https://www.instagram.com/reel/DflnW0KO9qL/ (3,483 likes) and https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes, 209 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Film the same person in different positions with a locked-off camera (slider allowed if motion repeats), rotoscope each take, layer them so several copies share one frame; a flash/pop on each clone's entrance sells the arrival. He stresses not touching the camera or exposure between takes.
- ProofCut application: Upload-to-Reel `clone` scene type: guided capture checklist (tripod, locked exposure, non-overlapping positions), subject segmentation per take, composite with optional entrance flash; also a stock/avatar variant (same avatar at 3 positions/poses for "me vs me" debate formats). Segmentation quality gate with fallback to split-screen.
- Effort: L · Priority: high · Status: new

### AI match-cut world swap (reference subject, changing environments)
- Category: visual
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgxbOiSx3df/ (405 likes, 80 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborates existing backlog entry "Match cut via inkblot luma-matte transition (willrvail recipe)" and YouTube https://www.youtube.com/watch?v=DP6RTFVOHUA (1,460 views) / https://www.youtube.com/watch?v=dBSdMCiLJhU (1,537 views)
- What it does: Instead of scouting locations, film a still reference of the subject, then generate many wildly different environments around the unchanged subject and cut between them on the matched pose; the classic version matches framing/motion across two real locations and cuts on the shared gesture.
- ProofCut application: `world_swap` hook scene: one buyer subject/product photo or clip, AI-generated or stock backgrounds swapped every 0.5–1s with subject locked in frame; motion-match rule (same pose/screen position, headroom left for re-crop alignment) as a planner constraint. Distinct from the inkblot-matte transition already in the backlog — this is the generation-side version.
- Effort: M · Priority: high · Status: new

### Low-shutter (slow-shutter) blur transition
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgKzXA4RiJV/ (1,576 likes, 16 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborated in breakdowns Dgu2fJCR82j, DgfA5UpB0m7, Df97b3bxVUL, DgIS6-8B3Kw
- What it does: Shoot with a slow shutter (ND filter outdoors) while moving the camera in a semi-circular sweep, producing smeared abstract frames; join two such clips so the blur itself becomes the transition, needing only a couple of blurred frames at the joint.
- ProofCut application: Renderer transition `slow_shutter_swipe`: synthesize directional/radial motion blur over 3–6 frames at a cut with a slight arc pan, no special footage needed; brain selects it for travel/fashion/sport energy beats. Extends the existing "Transition map with motion matching" entry with a concrete executable preset.
- Effort: S · Priority: high · Status: new

### Silhouette double-exposure (subject filled with footage)
- Category: visual
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df01D8ztg_P/ (8,731 likes, 43 comments), found 2026-12-12, provenance "willrvail tutorial"; corroborated in DflnW0KO9qL, DfnuZFyv6eQ, DfCmMZ7RBz4
- What it does: Duplicate a centred moving-subject clip, rotoscope the subject on the top layer, blow the bottom layer to near-white, make the subject black, nest, set blend to Screen, and place landscape clips underneath — the moving silhouette becomes a window filled with other footage.
- ProofCut application: `silhouette_window` scene type: segment subject, use as alpha window over B-roll montage (travel, city, product world) for hooks/closers; needs centred subject with clear outline, QA checks mask edge quality and falls back to text-behind-subject (existing backlog entry) when segmentation is weak.
- Effort: L · Priority: medium · Status: new

### Glass / displacement text over footage
- Category: typography
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfYJ3-0xT2Y/ (6,226 likes, 26 comments) and https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Title text rendered as transparent glass: text matte displaced by the footage beneath, blurred, bevelled, so the background bends through the letters. Used for place/brand words over scenic shots.
- ProofCut application: Title preset `glass_text` (displacement + blur + bevel in the renderer) for travel/place/brand hook titles over high-detail footage; readability guard (minimum stroke/contrast, short word count) since glass text fails on busy frames. Complements the text-animation catalogue already in the backlog.
- Effort: M · Priority: medium · Status: new

### Pop-in collage and object pop-in zoom
- Category: editing
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfiV0mxhffV/ (7,490 likes, 1,154 comments); Will Vail (YouTube), https://www.youtube.com/watch?v=sf3Txu-gLOc (1,214 views, 10 likes, 59s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Two variants: (a) vlog collage — duplicate the clip into four cropped panels that pop into frame from left/right in sequence with a flash on the first frame; (b) object pop-in — clean background plate, object appears, mask it with heavy feather and keyframe scale 0→100 so the camera zooms into the object (e.g. into a phone screen) as a transition.
- ProofCut application: Layout preset `pop_in_collage` (2–4 panels, staggered entrances, flash join) for vlog/travel/recap beats, and transition preset `object_zoom_through` (masked object scale-up into next scene) for phone/app/product demos. Both are deterministic renderer work.
- Effort: M · Priority: high · Status: new

### Clean-plate impossible-action hook
- Category: hook
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfaKFkJB3eD/ (91,389 likes, 166 comments — his most-liked tutorial in this set), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Perform an action against something that is not really there: film the jump/action, export a frame, use AI to remove the subject and create a clean background plate, rotoscope the action over that plate and time the composite so the landing reads as impossible.
- ProofCut application: Hook family `impossible_action` for Upload-to-Reel: guided capture (one action take), AI clean-plate generation, subject segmentation, timed composite; brain suggests it when the buyer's niche has a physical gag (fitness, home, product). Honesty note in UI: effect is a composite, not a claim.
- Effort: L · Priority: medium · Status: new

### Diegetic SFX story arc (texture hook → beat clicks → breather → crescendo)
- Category: sound
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgfcTz3hejR/ (2,120 likes, 19 comments), https://www.instagram.com/reel/DgF5fEzBmU0/ (1,347 likes, 23 comments), https://www.instagram.com/reel/DfSfEdIxdAw/ (529 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Sound is built as an arc from scene-specific real sounds (engine, gate, leather, stomps) layered under music: whoosh/texture to hook, clicks and breathers creating rhythm on the beat, sounds matched to apparent distance, a slow-motion thud as a breather, then layering into a final crescendo. His do/don't list adds: vary sounds, record natural sounds instead of relying on libraries, layer across frequencies.
- ProofCut application: Extends existing "SFX placement engine" and "Five-layer sound pass" entries with an arc template: SFX planner tags each scene's diegetic sounds, schedules hook texture → rhythmic clicks → mid breather → crescendo, and scales SFX level/reverb by shot distance (wide = distant). Natural-sound preference becomes a sourcing rule (clip's own audio kept low under BGM where usable).
- Effort: M · Priority: high · Status: new

### Tempo contrast: slow-motion breathers between quick-cut bursts
- Category: retention
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgIS6-8B3Kw/ (4,383 likes, 21 comments) and https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Deliberately alternate very fast cuts with slow-motion "breather" shots (wide slow-mo, skyline pause) so viewers recover without disengaging; the contrast, not constant speed, holds attention through an effects-heavy edit.
- ProofCut application: Pacing profile rule complementing "Pattern-interrupt cadence audit": after a burst of sub-second cuts, planner inserts one slow-mo/breather beat before the next burst; QA flags reels that are uniformly frantic or uniformly slow. Breather slot doubles as the place for a lyric/title pop.
- Effort: S · Priority: high · Status: new

### Speed-ramp quality rules (high fps + optical flow)
- Category: editing
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=FAcGcezymJ8 (532 views, 42 likes, 12m01s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Smooth slow motion needs footage shot at 120/240fps with shutter at least double the frame rate, time-remapping for the ramp, optical-flow interpolation instead of frame sampling, and a render pass to judge it. His red-flag reel adds that shooting only 60fps limits slow-mo options.
- ProofCut application: Renderer slow-mo gate: check source fps before offering speed ramps (warn below 60fps, prefer optical-flow interpolation, cap slowdown factor by fps); capture guidance for Upload-to-Reel (shoot 120fps for action beats). Prevents stuttery slow-mo shipping unnoticed.
- Effort: M · Priority: medium · Status: new

### Breakdown format: PiP example + accumulating numbered effect list + request CTA
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/Df2NAP3R7KC/ (91,995 likes), https://www.instagram.com/reel/DfnuZFyv6eQ/ (41,558 likes, 825 comments), https://www.instagram.com/reel/Df97b3bxVUL/ (44,127 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: His signature format: talking head watches an example clip in picture-in-picture, names each technique as it appears while a numbered "effects" list accumulates on screen, then ends by asking viewers to comment which effect they want taught next — turning the breakdown into a tutorial-request funnel.
- ProofCut application: `breakdown` template for coaches/educators/agencies: PiP example slot, accumulating numbered list synced to narration beats (reuses rapid-list layout machinery), closing comment-request CTA that feeds the buyer's next-video ideas. Rights check on the example clip stays with human approval.
- Effort: M · Priority: high · Status: new

### Comment-keyword CTA (comment a word, get the link/preset)
- Category: CTA
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgxbOiSx3df/ (405 likes, 80 comments), https://www.instagram.com/reel/DgX01D8p5Va/ (629 likes), https://www.instagram.com/reel/DfiV0mxhffV/ (7,490 likes, 1,154 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: End (and caption) asks viewers to comment one specific keyword to receive the link/presets by DM. Comment counts on these reels are disproportionately high relative to likes, consistent with the mechanic working as intended.
- ProofCut application: CTA type `comment_keyword` in the promise-matched CTA system: generator picks a short keyword tied to the promised asset, places it in final caption + post caption, and the publish pack reminds the buyer to set up the DM automation themselves (ProofCut does not auto-DM). Guard: only when a real asset exists to send.
- Effort: S · Priority: high · Status: new

### Infinite zoom (Droste) through nested frames
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=_HG8IWAevI8 (635 views, 3 likes, 58s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Same scene photographed at several focal lengths from one locked position; layers stacked largest-at-bottom, each masked around its inner picture with feathered corners, zoom keyframed so the camera falls endlessly into the frame.
- ProofCut application: `infinite_zoom` scene/transition from a single image: generate nested scaled copies with feathered masks and eased zoom — works from one product/place photo when no video exists. Loop-friendly ending pairs with the seamless-loop entry.
- Effort: M · Priority: medium · Status: new

### Falling effect (duplicated subject in 3D depth + radial blur)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=vtsyPki1ZU4 (537 views, 9 likes, 30s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Rotoscoped subject duplicated into several 3D layers at different depths with increasing blur, virtual camera keyframed through them, radial blur added for speed — the subject appears to fall through copies of themselves.
- ProofCut application: Effect preset `fall_through` for hooks/transitions: segmented subject or product duplicated with scale/blur falloff and a push-in; whoosh SFX synced to camera move. Niche fit: fashion, fitness, music, product drops.
- Effort: M · Priority: low · Status: new

### Void effect (3D-tracked room surfaces as mattes)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=D7-Ng2roC08 (69 views, 4 likes, 1m09s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: 3D camera tracking maps wall/floor/door planes; solids aligned to those planes become track mattes that cut voids/portals into the room, with floating tracked text/objects inside the space.
- ProofCut application: Advanced scene type `tracked_portal` (doorway/window becomes a window into another clip) — high effort, needs planar tracking; log as a differentiator candidate for real-estate/interior niches rather than core. Low source traction (69 views), n=1.
- Effort: L · Priority: low · Status: new

### Phone-inception / screen-dissolve loop
- Category: format
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=jXfxXsJ6Zs8 (1,222 views, 23 likes, 41s), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Film the subject acting trapped inside a phone screen, then film them holding a phone playing that clip; composite with lens distortion and camera move so the video contains itself in a loop.
- ProofCut application: `screen_inception` template for app/SaaS/creator niches: buyer's reel plays inside a phone mockup held in-scene, zoom-through (see pop-in zoom) closes the loop. Pairs with seamless-loop ending rules already in the backlog.
- Effort: M · Priority: medium · Status: new

### Masking hook and wipe-the-frame transition
- Category: hook
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DflnW0KO9qL/ (3,483 likes) and https://www.instagram.com/reel/Df8zcwpPvta/ (151 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Open on a masked subject with red/white flash accents, then a foreground element wipes the frame to reveal a wide hero shot; layered copies of the subject build depth before the clone/flash beats.
- ProofCut application: Opening-scene preset `mask_reveal_hook`: segmented subject on flash background → foreground wipe → wide establishing clip. Corroborates "Transition map with motion matching" (object wipe) and "Text-behind-subject masking" with a concrete hook sequence.
- Effort: M · Priority: medium · Status: new

### Inverted / glow / distortion accent frames
- Category: visual
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DgfA5UpB0m7/ (8,622 likes), https://www.instagram.com/reel/DgIS6-8B3Kw/ (4,383 likes), https://www.instagram.com/reel/DfnuZFyv6eQ/ (41,558 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Single frames or short beats flipped to inverted black-and-white, given a glow/bloom, lens distortion, x-ray or exclusion-blend treatment as punctuation inside an otherwise normal-colour edit; repetition is rationed so each accent still registers.
- ProofCut application: Accent-frame pack in the renderer (`invert_flash`, `glow_pulse`, `lens_distort`, `xray`) applied to 2–6 frames on beat hits, with a density cap per reel. Cheap deterministic filters; brain selects by niche energy.
- Effort: S · Priority: medium · Status: new

### Subject flash-exposure pop (masked exposure crank)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=OiRSkdUPQsU (1,330 views, 61 likes, 43s) and https://www.youtube.com/watch?v=FAcGcezymJ8 (532 views), found 2026-12-12, provenance "willrvail tutorial"
- What it does: With a clean background plate underneath, mask the subject, cut the top layer a few frames in, and crank exposure on the subject only so they flash bright as they pop in; a plain 1–2 frame white solid does the simpler version between cuts.
- ProofCut application: Entrance preset `flash_pop` for subject/product arrivals: segmentation + exposure spike decaying over ~4 frames, synced to an SFX hit. Restraint/flashing guard in QA.
- Effort: M · Priority: medium · Status: new

### Rhythmic hit markers (pop-ins aligned to audio hits)
- Category: sound
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=wasmZ0cO08M (4,786 views, 171 likes, 1m34s — his most-viewed tutorial in this set), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Place timeline markers on every audio hit first, then align each pop-in/masked cut to a marker; he presents hit-alignment as the line between mediocre and strong edits (creator opinion).
- ProofCut application: Corroborates and operationalises "Beat-sync drop and beat-grid budgeting": beat/hit detection emits markers, scene planner snaps entrances (pop, flash, clone arrival) to nearest hit within a tolerance, QA reports off-hit entrances.
- Effort: M · Priority: medium · Status: new

### Lyric pop and exclusion-blend text
- Category: typography
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DflnW0KO9qL/ (3,483 likes), https://www.instagram.com/reel/DfCmMZ7RBz4/ (70,466 likes), https://www.instagram.com/reel/DfnuZFyv6eQ/ (41,558 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Single lyric/keyword words pop on the beat in large type, sometimes in exclusion blend mode so the text inverts whatever is behind it and stays readable over changing footage.
- ProofCut application: Keyword-pop caption mode complementing per-word/per-phrase rules: one staged word per beat for music-led reels, exclusion/difference blend as a contrast treatment option in the caption hierarchy (existing entry) with a readability check.
- Effort: S · Priority: medium · Status: new

### Capture guidance pack (45° key light, atmosphere depth, scouting)
- Category: visual
- Source: Will Vail (YouTube), https://www.youtube.com/watch?v=Z2UNGW_kiiQ (1,008 views, 35 likes, 39s) and https://www.youtube.com/watch?v=mVTWYIPAsd8 (327 views, 7 likes, 31s); @willrvail (Instagram) https://www.instagram.com/reel/DfjIpI_u27e/ (748 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: One light moved 45° to the side and raised above eye level beats flat front light; haze/atmosphere creates depth (his "A24 look" claim, opinion); scout the location before setting up lights; a versatile 24–70mm-equivalent framing covers most shots.
- ProofCut application: Pre-capture checklist in Upload-to-Reel (light angle/height, background depth/haze, scout framing, shoot action at high fps) with before/after split preview — improves buyer footage before any effect is applied. Guidance only, no render cost.
- Effort: S · Priority: medium · Status: new

### Blind ranking format (slots fill, no reordering)
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DexYyJts2S-/ (429 likes) and https://www.instagram.com/reel/DfqCwFYvuZO/ (1,323 likes), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Items are revealed one at a time and must be placed into numbered slots (or tiers) immediately, without knowing what comes next; the tension is whether the top slot was wasted early. He uses it for process/skills rankings and invites viewers to post their own list.
- ProofCut application: Variant of the existing "S-tier ranking format": `blind_ranking` template with reveal order, slot-fill animation, and a comment-your-list CTA. Works for tools, foods, places, skills in any niche.
- Effort: M · Priority: medium · Status: new

### Red flag / green flag verdict format
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfjIpI_u27e/ (748 likes, 30 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Rapid binary verdicts on behaviours in a niche (hiring a cinematographer), each labelled red or green flag with a one-line justification; disagreement drives comments.
- ProofCut application: `red_green_flag` script template: alternating verdict beats with colour-coded labels, at least one surprising green flag for debate; guardrail against defaming named people/businesses. Fits hiring, dating, business, fitness niches.
- Effort: S · Priority: low · Status: new

### Fashion fit-reveal grammar (pop-in → glitch beat → hyperlapse → reveal)
- Category: format
- Source: @willrvail (Instagram), https://www.instagram.com/reel/DfP5pelxuP_/ (3,970 likes, 32 comments), found 2026-12-12, provenance "willrvail tutorial"
- What it does: Outfit video built from a pop-in entrance, a glitch timed to the beat, a sound-led kick transition, hyperlapse movement keeping the frame alive, a flash pause, then the full fit reveal; continuous camera motion is the engagement engine.
- ProofCut application: `fit_reveal` scene grammar for fashion/beauty/local-clothing buyers: entrance, beat glitch, movement beat, flash pause, full reveal; clip sourcing prefers moving-camera shots. Sibling of the product hero grammar above.
- Effort: M · Priority: medium · Status: new

## Duplicates / corroborations vs existing backlog (not re-entered)
- Inkblot luma-matte match cut: already in backlog as "Match cut via inkblot luma-matte transition (willrvail recipe)" from DfV1c8mpSUi (69,598 likes); this lane corroborates it via DfW61h_h91b (10,908 likes, near-duplicate reel) and YouTube DP6RTFVOHUA, and adds the AI world-swap and motion-match variants above.
- S-tier ranking: corroborated by DfqCwFYvuZO and DgaOwXtxOas (film tier list, 146 likes); blind-ranking variant entered separately.
- Beat-sync / SFX placement / five-layer sound: corroborated by wasmZ0cO08M, DgfcTz3hejR, DgF5fEzBmU0, DfSfEdIxdAw; arc and hit-marker mechanics entered as extensions.
- Transition map / text-behind-subject: corroborated by low-shutter, masking-hook and silhouette entries above.
- First-second / result-first hook: nearly every tutorial opens on the finished effect before teaching it (DR1ObC-yEfk, vtsyPki1ZU4, sf3Txu-gLOc, _HG8IWAevI8) — strong corroboration, no new entry.
- Floating-head PiP: his breakdown format is a live example; entered as the fuller breakdown template.
- Editing fundamentals / storyboard-first: DexYyJts2S- ranks storyboard #1, shotlist #2; DfqCwFYvuZO ranks storytelling S-tier, sound/colour A-tier — corroborates existing fundamentals-stack and storyboard entries.
- Promo/personal skipped: Dgc08axxrgc (chair promo), De-TY15BSq7 (rodeo), DgX01D8p5Va and Dfz94Lyh98B analysed but promo-led (AI racing ad / music visual) — techniques already covered by world-swap and accent entries.
