# ProofCut Technique Research — Instagram Lane (2026-12-12)

Research only. Picks are based on teachable, buildable technique, not on Naman's follows. Excluded seeds (not presented as new): rapid numbered-list format @realahmadbranding https://www.instagram.com/reel/Dg1iVCCz9rw/ and typography type scale @aevyvideoschool https://www.instagram.com/reel/DfcGlF2TXHO/.

Method: 8 `social.search` topic sweeps (Instagram, video, top=25 each) across hooks/retention, captions/typography, sound/B-roll/zoom, storytelling/loops/ranking, memes/reaction/green-screen, colour/cuts, Indian niche formats, and CTA/loops; 389 unique URLs scanned. Shortlist verified with `instagram-cli post --url` (30 attempted, 29 returned a post, 1 provider error) and `media-understanding` in 3 batches (29 media IDs). Raw JSONs in `../raw/` (`social-search-batch1/2.json`, `post-<shortcode>.json`, `media-understanding-batch1-3.json`). Metrics below are likes/comments returned by `instagram-cli post` on 2026-12-12; no views/saves/shares are claimed (not returned for other accounts' posts). Single-source entries are n=1 leads, not proven effects. All descriptions paraphrased.

## Candidates (24)

### 1. First-Second Checklist: payoff first, frame-one text, immediate motion
- Category: hook
- Source: @vyrelloo, Instagram, https://www.instagram.com/reel/DfPvEDjheCM/, found 2026-12-12; 3,261 likes, 1 comment (instagram-cli)
- What it does: Animated explainer argues the scroll decision happens in about the first second, so greetings waste it. Fix is threefold: show the result before explaining, put the hook text on screen from frame one for muted viewing, and start with movement rather than a still frame.
- ProofCut application: Add a first-second lint/gate in generation: script must open on payoff/result, renderer places hook title at t=0, and first scene clip must contain motion (or apply a push-in). Flag/rewrite openings that start with greeting/intro.
- Effort: M | Priority: high | Status: new

### 2. Hook Stack: verbal + text + visual (or interrupt → pain → outcome) in first 3 seconds
- Category: hook
- Source: @facebookforcreators, Instagram, https://www.instagram.com/reel/DYkCTRihgvE/, found 2026-12-12; 4,665 likes, 146 comments. Corroborating: @ant.lon, https://www.instagram.com/reel/DcMFlfTs7uV/, 1,341 likes, 1,230 comments
- What it does: Instead of one hook, layer channels: spoken line, on-screen text and a visual action at once; a variant sequences a pattern interrupt, then the viewer's pain/mistake, then the promised outcome before delivering value.
- ProofCut application: Generate hook as a structured triple (voice line, title text, opening clip/action) and score all three present and non-redundant; offer the interrupt→pain→outcome sequence as a script template.
- Effort: M | Priority: high | Status: new

### 3. Abrupt-Motion Visual Pattern Interrupt
- Category: retention
- Source: @em0n33y, Instagram, https://www.instagram.com/reel/DVXVPnJAowi/, found 2026-12-12; 182,597 likes, 1,295 comments
- What it does: Demonstrates unusual movement in the opening seconds — objects appearing in hands, blowing toward camera, feet-to-full-body transition, quick-change emergence — as a visual interrupt that stops the scroll before the verbal hook lands.
- ProofCut application: Opening-clip picker favouring clips with strong motion onset / object reveal / camera approach; add synthetic options (scale pop, object/meme pop-in, whip transition) when stock clip is static. Human approval keeps it niche-appropriate.
- Effort: M | Priority: high | Status: new

### 4. Five-Channel Hook Audit (verbal / visual / written / sound / loop)
- Category: hook
- Source: @swati_dwivedi25 (Delhi-based strategist), Instagram, https://www.instagram.com/reel/DSm5t0jj6Dx/, found 2026-12-12; 4,460 likes, 88 comments
- What it does: Opens with a clap and location changes, then separates hooks into spoken dream/fear, dynamic visual angle/movement, written keyword emphasis, timely sound effect, and a loop back to the start.
- ProofCut application: Pre-export checklist scoring each channel; auto-suggest the missing channel (e.g. add a sound hook SFX or keyword highlight) rather than only rewriting the script line. Useful Indian-creator framing.
- Effort: S | Priority: medium | Status: new

### 5. Hook-Type Generator: mistake / number / paradox / enemy / call-out, test top two
- Category: hook
- Source: @soravjain, Instagram, https://www.instagram.com/reel/DbyUfVQpG8U/, found 2026-12-12; 111 likes, 131 comments (n=1, low reach — lead only)
- What it does: Names five reusable opening angles (viewer's mistake, a striking number, a paradox, a common enemy, a direct audience call-out) and advises drafting many hooks, then testing the best two.
- ProofCut application: One-click hook variants by type for the same script, with A/B export of top two openings; keep claims grounded in the buyer's actual content to avoid invented numbers.
- Effort: S | Priority: high | Status: new

### 6. Title as Thumbnail Amplifier, Not Transcript
- Category: typography
- Source: @omgadrian, Instagram, https://www.instagram.com/reel/DV6M-9upG2-/, found 2026-12-12; 13,783 likes, 312 comments
- What it does: Opening combines relatability plus tension, an on-screen title that amplifies curiosity like a thumbnail instead of repeating the spoken line, and captions as a second rhythmic hook for sound-off viewers.
- ProofCut application: Separate title generation from caption generation with a redundancy check (title must add tension/benefit, not duplicate first caption words); preview title+captions together at phone size.
- Effort: S | Priority: high | Status: new

### 7. S-Tier Ranking with Progressive Reveal and One Controversial Placement
- Category: format
- Source: @kallawaymarketing, Instagram, https://www.instagram.com/reel/DX9O0QXuhwU/, found 2026-12-12; 4,366 likes, 2,016 comments
- What it does: Rank items S-to-F in any niche, withhold the top tier until late, deliberately place one well-known item surprisingly low to spark debate, and keep commentary opinionated. Distinct from the excluded rapid numbered-list seed.
- ProofCut application: Ranking template: tier board renderer, reveal order scheduler (best last), comment-bait placement prompt with a taste/accuracy guardrail, per-item clip + verdict caption. Works for food, software, fitness, real estate, beauty.
- Effort: M | Priority: high | Status: new

### 8. Reward–Curiosity Cycles: Hook → Lead → Reveal → Open Loop → Value → Loop → Payoff → CTA
- Category: retention
- Source: @puregallussocial, Instagram, https://www.instagram.com/reel/DbA4Yy_ocRW/, found 2026-12-12; 135 likes, 8 comments (n=1). Corroborating open-loop framing: @shotbysammy_, https://www.instagram.com/reel/DU5_W1EDApb/, 5,764 likes, 8,260 comments
- What it does: Apparently unscripted talking videos follow a scripted cycle: hook stops scroll, lead holds past ~10s, a partial reveal rewards, then an open loop re-creates curiosity before the next value piece, ending in payoff and CTA.
- ProofCut application: Script planner with explicit loop slots: each value beat must end by opening the next question; validator warns if payoff is given away in the reveal or if no loop exists mid-video.
- Effort: M | Priority: high | Status: new

### 9. Story Loop: Stakes → Big Question → Twist → Rehook
- Category: storytelling
- Source: @danishmoosaa, Instagram, https://www.instagram.com/reel/DfK4mPfNNPC/, found 2026-12-12; 2,980 likes, 1,321 comments
- What it does: Animated framework: establish someone to root for and something at risk, pose a big question, deliver an unexpected twist instead of the expected path, then answer while opening a new question.
- ProofCut application: Story-mode script template with stakes/question/twist/rehook fields; scene clips matched to twist beat; series mode can carry the rehook into the next episode.
- Effort: M | Priority: medium | Status: new

### 10. Indian Script Framework: Recognition/Tension → Superhook → Safety → Payoff → Close
- Category: storytelling
- Source: @_mariyaps, Instagram, https://www.instagram.com/reel/Dd0-6MbRd-p/, found 2026-12-12; 1,618 likes, 30 comments
- What it does: Scriptwriter for large Indian creators structures the first lines as a relatable belief-shift, a reason to stay, a credibility/proof beat, the main value, and a quick non-needy close; the reel itself follows the structure.
- ProofCut application: Add credibility ("safety") slot to templates — proof, experience or source shown on screen — especially for finance/health/business niches where trust gates retention; keep proof buyer-supplied, never invented.
- Effort: S | Priority: high | Status: new

### 11. Numbered Series Spine: Hook → Story (Big Idea) → CTA, Day X/N
- Category: format
- Source: @salemkinging, Instagram, https://www.instagram.com/reel/Dc-uUB6snWQ/, found 2026-12-12; 9,764 likes, 241 comments
- What it does: A day-56-of-101 series episode teaches a three-part structure and itself uses series numbering, a whiteboard visual anchor, and a CTA tied to the central idea.
- ProofCut application: Series planner: episode numbering overlay, recurring visual anchor/title treatment, next-episode tease, and CTA generated from the episode's big idea rather than generic follow asks.
- Effort: M | Priority: medium | Status: new

### 12. Anti-Generic-CTA Seamless Sentence Loop
- Category: CTA
- Source: @devinjatho, Instagram, https://www.instagram.com/reel/DHWKG6AxhpU/, found 2026-12-12; 24,723 likes, 918 comments
- What it does: Argues generic end CTAs trigger swipe-away; instead write one sentence split across end and beginning so the reel replays seamlessly, reserving explicit CTAs only when they serve a business purpose.
- ProofCut application: Loop-ending script mode: generate split-sentence open/close, trim pause at join, preview loop twice; CTA policy setting (none / soft / business) per buyer.
- Effort: M | Priority: high | Status: new

### 13. Seamless Visual Loop via Split Clip + Picture-in-Picture Slide
- Category: editing
- Source: @sayanipaul._._ (Kolkata), Instagram, https://www.instagram.com/reel/DKe2wbTTJlM/, found 2026-12-12; 4,992 likes, 43 comments
- What it does: Splits the first seconds to the end and keyframes picture-in-picture panels sliding horizontally so motion continues without a visible restart.
- ProofCut application: Visual loop renderer for product/food/travel clips: panel slide or pan-wrap loop preset, checked for jump at join; pairs with entry 12's audio loop.
- Effort: M | Priority: medium | Status: new

### 14. Safe-Zone Text Placement by Format (talking head vs B-roll)
- Category: visual
- Source: @shannonmckinstrie, Instagram, https://www.instagram.com/reel/DcJ4MMluQOI/, found 2026-12-12; 3,122 likes, 99 comments
- What it does: Talking heads: hook text above head for first seconds, face centred, captions below face. B-roll with text: middle/slightly-above-centre sweet spot avoiding Instagram UI at top, bottom and sides.
- ProofCut application: Platform safe-zone overlay in preview (Reels/TikTok variants), auto-placement rules per format, and export warning when title/captions enter UI zones.
- Effort: S | Priority: high | Status: new

### 15. Caption-Negative-Space Planning + Tall Condensed Vertical Captions
- Category: captions
- Source: @valerie_syrota, Instagram, https://www.instagram.com/reel/DXfvssmyBhw/, found 2026-12-12; 1,932 likes, 379 comments; and https://www.instagram.com/reel/DYBDcHKvsSG/, 22,035 likes, 4,069 comments
- What it does: Plan shots with empty space reserved for captions (sky, wall, angled placement) instead of pasting text over busy frames; tall condensed type fits the vertical frame and looks more dynamic than wide basic fonts.
- ProofCut application: Scene-clip scoring for caption space (low-detail region detection), caption placement into that region, and a condensed-vertical caption preset distinct from the excluded type-scale seed.
- Effort: M | Priority: medium | Status: new

### 16. Caption Pop with Matched Text SFX
- Category: captions
- Source: @johnbucog, Instagram, https://www.instagram.com/reel/DELsB0tStDu/, found 2026-12-12; 48,315 likes, 456 comments
- What it does: Bold clean font, deliberate placement (including 3D-space movement), colour/opacity polish, and subtle swoosh/pop sounds synced to text animation so captions feel tactile.
- ProofCut application: Caption animation presets with per-word/keyword SFX at low gain, keyword colour emphasis, and a restraint setting so every word does not pop.
- Effort: M | Priority: medium | Status: new

### 17. Tactile Layered SFX: whoosh / riser / hit stacked frame-by-frame
- Category: sound
- Source: @creators, Instagram, https://www.instagram.com/reel/Dbqc5QTRjlA/, found 2026-12-12; 25,610 likes, 2,036 comments. Corroborating: @gakuyen, https://www.instagram.com/reel/DbK4apBzb9j/, 4,540 likes, 296 comments
- What it does: Sound effects make movement feel physical; creators stack short whooshes matched to each visual movement and layer riser + hit + whoosh on transitions, shown before/after.
- ProofCut application: SFX engine keyed to edit events (cut, zoom, text pop, clip change) with layered transition presets and loudness caps under voiceover; before/after preview toggle for approval.
- Effort: M | Priority: high | Status: new

### 18. Beat-Sync Drop Hook
- Category: sound
- Source: @peter.visuals, Instagram, https://www.instagram.com/reel/DFTUw-9TBCa/, found 2026-12-12; 5,022 likes, 851 comments
- What it does: Aligns a visual/text reveal with a sudden musical beat drop in the opening seconds as a pattern interrupt, marking beats on the timeline before placing text.
- ProofCut application: BGM beat detection, snap first reveal/title/clip change to a drop or strong beat, and offer beat-synced cut points through the reel at buyer-chosen intensity.
- Effort: M | Priority: high | Status: new

### 19. B-Roll Over Extracted Voice (voice continues, picture changes)
- Category: editing
- Source: @katiesteckly, Instagram, https://www.instagram.com/reel/Db5iUYeN-rv/, found 2026-12-12; 2,512 likes, 439 comments
- What it does: Separate the talking audio from its video, lay B-roll over the narration, then cut back to the speaker — keeping one continuous voice while visuals change.
- ProofCut application: Core talking-head mode: voice track locked, scene clips auto-inserted on noun/example beats, speaker returns for payoff/CTA; already aligned with auto-media direction, so treat as validation + insertion-point rules.
- Effort: S | Priority: medium | Status: new

### 20. Floating-Head Green-Screen Reaction / Review
- Category: format
- Source: @lostandfound_marin, Instagram, https://www.instagram.com/reel/DgcX6TQIVUS/, found 2026-12-12; 1,782 likes, 65 comments
- What it does: Speaker shrinks to a corner over another video/photo background to react or review without a physical green screen, leaving most of the frame to the subject.
- ProofCut application: Reaction template: background clip/screenshot full-frame, buyer avatar/talking clip as movable corner overlay, captions in safe zone, pause/zoom on background at comment beats. Rights check on background media stays with human approval.
- Effort: M | Priority: medium | Status: new

### 21. Silence-Cut Talking Head + Overlay/Meme Support + SFX Slightly Before Visual
- Category: editing
- Source: @byaakriti, Instagram, https://www.instagram.com/reel/DfWUQ5XJeH3/, found 2026-12-12; 7,473 likes, 66 comments
- What it does: Seven-step workflow: trim 7–8 minutes to 60–80 seconds by cutting pauses/mistakes/repeats, add hook/key-point text and auto-captions, support points with photo/video/screenshot/sticker/meme overlays, keep BGM low under voice, and place SFX slightly before the visual for smoother transitions.
- ProofCut application: Upload-to-reel pipeline rules: silence/filler removal with pacing check, overlay suggestion per claim, meme insert only where format calls for it, SFX pre-roll offset (e.g. a few frames) as a render parameter.
- Effort: M | Priority: high | Status: new

### 22. BTS vs Final Split-Screen Meme Payoff
- Category: format
- Source: @ajay_4u_official, Instagram, https://www.instagram.com/reel/DUx4cRWjA1t/, found 2026-12-12; 24,437 likes, 44 comments
- What it does: Synchronised split panels show raw behind-the-scenes action beside the polished edit; a meme creature appears at the splash moment over a heavy beat, making the edit itself the payoff.
- ProofCut application: Before/after split template for editors, fitness form, home/food transformations: synced panels, labels, meme/reveal timed to action peak. Also a strong ProofCut demo format.
- Effort: M | Priority: medium | Status: new

### 23. Daily Reel-Review Series with CTA Audit
- Category: format
- Source: @brock11johnson, Instagram, https://www.instagram.com/reel/DW92M6PD-OY/, found 2026-12-12; 502 likes, 211 comments (n=1)
- What it does: Day-70 review format plays another creator's reel, praises the visual hook, critiques text-only delivery and a missing CTA, suggests specific save/send prompts, and uses comments to recruit tomorrow's entry.
- ProofCut application: Review/audit template for coaches and agencies: embedded clip, verdict overlays (hook/captions/CTA), comment-to-enter loop for series growth. Needs permission/rights handling for reviewed clips.
- Effort: M | Priority: low | Status: new

### 24. Skin-Tone-First Colour Grade
- Category: visual
- Source: @gakuyen, Instagram, https://www.instagram.com/reel/DECkIP9pfeM/, found 2026-12-12; 24,864 likes, 120 comments
- What it does: Adjusts hue/saturation/density for skin specifically before the overall look, so faces stay natural while the grade gets stylised.
- ProofCut application: Auto-grade presets that protect skin tones (face-region aware), with before/after preview; prevents orange/green faces when applying cinematic LUTs to buyer footage across Indian and global skin tones.
- Effort: L | Priority: medium | Status: new

## Cross-cutting notes
- Strongest convergence (multiple independent sources): hook stacking / multi-channel hooks (entries 1, 2, 4, 6), open-loop/rehook retention (8, 9, 10), tactile SFX + beat sync (16, 17, 18), and loop endings replacing generic CTAs (12, 13).
- Indian sources promoted: @swati_dwivedi25, @soravjain, @_mariyaps, @sayanipaul._._, @byaakriti, @ajay_4u_official. Global: rest.
- Zoom rhythm and progress-bar/chapter indicators were searched; no teachable, non-duplicate source strong enough to promote was found in this sweep — do not treat as disproven.
- Meme use found is insert/support and split-screen payoff (21, 22), not standalone meme formats.

## Blockers / notes
- No HTTP 429 encountered. One shortlist lookup (@graysoncreates https://www.instagram.com/reel/DF1F7RqSULy/) returned count 0 / provider error "Could not load media entity"; it is listed in Seen URLs and used only as corroboration in search summaries, not as a promoted entry.
- An early script stopped after 23 post lookups due to a false-positive substring match for "429" inside an ID; remaining 7 lookups were then completed. No rate-limit response was returned by any call.
- Metrics are likes/comments only, as returned; views, saves, shares and retention were not available for other accounts' posts and are not inferred.
- `media-understanding` transcripts/on-screen text were saved in raw JSONs for verification but are not reproduced here; entries are paraphrases of search summaries cross-checked against post metadata.


## Seen URLs

Every URL returned by the 8 social.search sweeps and scanned for this lane (389 unique), including rejects/duplicates/fluff not promoted to entries. Verified shortlist URLs are also saved as individual JSONs in `../raw/`.

<details><summary>All seen URLs (389)</summary>

- https://www.instagram.com/reel/DD-YhxeuECb/
- https://www.instagram.com/reel/DD1xgkmTjeG/
- https://www.instagram.com/reel/DDcNh7sPBb6/
- https://www.instagram.com/reel/DDh2-8WTUZo/
- https://www.instagram.com/reel/DDwmCmXv6IP/
- https://www.instagram.com/reel/DDx3SCXvTob/
- https://www.instagram.com/reel/DDxEeqdPibB/
- https://www.instagram.com/reel/DE9rT-wsakH/
- https://www.instagram.com/reel/DECkIP9pfeM/
- https://www.instagram.com/reel/DELsB0tStDu/
- https://www.instagram.com/reel/DEWjRT1RsKn/
- https://www.instagram.com/reel/DF1F7RqSULy/
- https://www.instagram.com/reel/DF25w8HAqay/
- https://www.instagram.com/reel/DFAZLsfICID/
- https://www.instagram.com/reel/DFN0ODHq1xK/
- https://www.instagram.com/reel/DFNSGR_yyBD/
- https://www.instagram.com/reel/DFSvbJ0PnBs/
- https://www.instagram.com/reel/DFTUw-9TBCa/
- https://www.instagram.com/reel/DFVlTE9vjuB/
- https://www.instagram.com/reel/DFVniE2vz_9/
- https://www.instagram.com/reel/DFcRBdMycDk/
- https://www.instagram.com/reel/DFd28iGP9x9/
- https://www.instagram.com/reel/DFjqP7Rznku/
- https://www.instagram.com/reel/DGHN8qxyvUV/
- https://www.instagram.com/reel/DGIeVJUh2yt/
- https://www.instagram.com/reel/DGWgmyyIJVP/
- https://www.instagram.com/reel/DGdLF8Rx57N/
- https://www.instagram.com/reel/DGfghUVSCCq/
- https://www.instagram.com/reel/DGo-ba4pmq_/
- https://www.instagram.com/reel/DGvx8tGxsMn/
- https://www.instagram.com/reel/DH0bGaHxZrc/
- https://www.instagram.com/reel/DH59yvXpBtc/
- https://www.instagram.com/reel/DHCGTx2xeJB/
- https://www.instagram.com/reel/DHEIqORtNz2/
- https://www.instagram.com/reel/DHM-M1ls9Wg/
- https://www.instagram.com/reel/DHPWDT-SDw7/
- https://www.instagram.com/reel/DHVv2aWSPF1/
- https://www.instagram.com/reel/DHWJe0LPhpW/
- https://www.instagram.com/reel/DHWKG6AxhpU/
- https://www.instagram.com/reel/DHWdQI1PhUT/
- https://www.instagram.com/reel/DH_CvLVC3oR/
- https://www.instagram.com/reel/DHb8h5zR8CW/
- https://www.instagram.com/reel/DHmNyZSTbvL/
- https://www.instagram.com/reel/DHyd9qJprdB/
- https://www.instagram.com/reel/DI1hU5EgxMJ/
- https://www.instagram.com/reel/DI6f3aTIzxl/
- https://www.instagram.com/reel/DI955Wyzlr6/
- https://www.instagram.com/reel/DIEc0z9TVLz/
- https://www.instagram.com/reel/DILDB5hsIoC/
- https://www.instagram.com/reel/DIMIm05RjRG/
- https://www.instagram.com/reel/DITy9y1Rh3T/
- https://www.instagram.com/reel/DIVWAqtSa-o/
- https://www.instagram.com/reel/DIWIOFHMAqZ/
- https://www.instagram.com/reel/DI_ttc_oed3/
- https://www.instagram.com/reel/DIeP-UzJDMv/
- https://www.instagram.com/reel/DIeRdEkgm8Z/
- https://www.instagram.com/reel/DImHQY7MrSy/
- https://www.instagram.com/reel/DIpPLk2PuvA/
- https://www.instagram.com/reel/DJZtOJXMI2V/
- https://www.instagram.com/reel/DJcSP2spjP9/
- https://www.instagram.com/reel/DJmzckfRUZ8/
- https://www.instagram.com/reel/DJova-Ps9cV/
- https://www.instagram.com/reel/DJovy17THaW/
- https://www.instagram.com/reel/DJpi7hLJKHa/
- https://www.instagram.com/reel/DK1Yfl4SLjR/
- https://www.instagram.com/reel/DK8t6umPAFD/
- https://www.instagram.com/reel/DK9V5CNTTn_/
- https://www.instagram.com/reel/DK9YZsbpWLW/
- https://www.instagram.com/reel/DKPJihXBkYF/
- https://www.instagram.com/reel/DKPuqX-P0ts/
- https://www.instagram.com/reel/DKYncVvoJs1/
- https://www.instagram.com/reel/DKe2wbTTJlM/
- https://www.instagram.com/reel/DKj8g6-J58U/
- https://www.instagram.com/reel/DKxEX95qiIn/
- https://www.instagram.com/reel/DL-JYvxxuDc/
- https://www.instagram.com/reel/DLFZWuXNSiW/
- https://www.instagram.com/reel/DLJZuwWN1w9/
- https://www.instagram.com/reel/DLPmKi2oDa-/
- https://www.instagram.com/reel/DLXihrtPAA5/
- https://www.instagram.com/reel/DLhjKyVtv_V/
- https://www.instagram.com/reel/DLkZvWTNSkv/
- https://www.instagram.com/reel/DLkaYaWhKiF/
- https://www.instagram.com/reel/DLt2uRyssn4/
- https://www.instagram.com/reel/DLtxN8Ev2BU/
- https://www.instagram.com/reel/DM-JvWtMJgm/
- https://www.instagram.com/reel/DM2S7nNsL4p/
- https://www.instagram.com/reel/DM758eOyk1W/
- https://www.instagram.com/reel/DML95RgOcNh/
- https://www.instagram.com/reel/DMLLJHHvu2u/
- https://www.instagram.com/reel/DMZ-TZOyLE4/
- https://www.instagram.com/reel/DM_XuUySdDs/
- https://www.instagram.com/reel/DMciBCdp6Ch/
- https://www.instagram.com/reel/DMfWnaWuQti/
- https://www.instagram.com/reel/DMkeQULh14P/
- https://www.instagram.com/reel/DMlEkMiPOOs/
- https://www.instagram.com/reel/DMnBAzezU43/
- https://www.instagram.com/reel/DMpmbtqRruI/
- https://www.instagram.com/reel/DN0dHTZXvCO/
- https://www.instagram.com/reel/DN5sutcjfVZ/
- https://www.instagram.com/reel/DN8rsixCL77/
- https://www.instagram.com/reel/DNGQniSOElC/
- https://www.instagram.com/reel/DNGRduYTkmK/
- https://www.instagram.com/reel/DNIas0gImQi/
- https://www.instagram.com/reel/DNNJ9cqNoC1/
- https://www.instagram.com/reel/DNTNWTyOjEg/
- https://www.instagram.com/reel/DNbwcpLyI5j/
- https://www.instagram.com/reel/DNctNN-PMHO/
- https://www.instagram.com/reel/DNhGYRzBREV/
- https://www.instagram.com/reel/DO-7PzBD3bE/
- https://www.instagram.com/reel/DO3l8VHDfSI/
- https://www.instagram.com/reel/DO6wPhjkic5/
- https://www.instagram.com/reel/DO9z_uOEylC/
- https://www.instagram.com/reel/DOD_g74kin3/
- https://www.instagram.com/reel/DOG-E4DCL2V/
- https://www.instagram.com/reel/DOLk-rpD2yV/
- https://www.instagram.com/reel/DO_32bKEpQg/
- https://www.instagram.com/reel/DOdj2OaDAXP/
- https://www.instagram.com/reel/DOoKYcfE5QK/
- https://www.instagram.com/reel/DOp4wa3ESRB/
- https://www.instagram.com/reel/DOpk3AigsKX/
- https://www.instagram.com/reel/DOrWLiiET6i/
- https://www.instagram.com/reel/DOs8le8jY4c/
- https://www.instagram.com/reel/DOukK52jmuK/
- https://www.instagram.com/reel/DP2D9HZjYAh/
- https://www.instagram.com/reel/DPP0U_UD0YM/
- https://www.instagram.com/reel/DPR4jx5jRXc/
- https://www.instagram.com/reel/DPRcp80AVFG/
- https://www.instagram.com/reel/DPTIv3kDae6/
- https://www.instagram.com/reel/DPYz8R6ldDE/
- https://www.instagram.com/reel/DPjGEcBkzmU/
- https://www.instagram.com/reel/DPoukV5jOQ-/
- https://www.instagram.com/reel/DPqxVJLjJJz/
- https://www.instagram.com/reel/DPt6J7GCYnL/
- https://www.instagram.com/reel/DPv8U1BEqfG/
- https://www.instagram.com/reel/DPwJoExDDhe/
- https://www.instagram.com/reel/DQ1-YdLEuB8/
- https://www.instagram.com/reel/DQRsHr4Dlkf/
- https://www.instagram.com/reel/DQbEXvgEuS0/
- https://www.instagram.com/reel/DR7FrRRksPZ/
- https://www.instagram.com/reel/DR7oHikgbzh/
- https://www.instagram.com/reel/DR9llamEQDB/
- https://www.instagram.com/reel/DRG8TDCDqlP/
- https://www.instagram.com/reel/DRGXE4YDl8J/
- https://www.instagram.com/reel/DRHfDgLk2jT/
- https://www.instagram.com/reel/DRKN6OoD6tg/
- https://www.instagram.com/reel/DRLkCBZD0MN/
- https://www.instagram.com/reel/DRR0ENyE49i/
- https://www.instagram.com/reel/DRW7No3E4rQ/
- https://www.instagram.com/reel/DRpF5e2iSKw/
- https://www.instagram.com/reel/DRwzGxzk9Y2/
- https://www.instagram.com/reel/DS-WuGtjY5F/
- https://www.instagram.com/reel/DS2HMnvDzbl/
- https://www.instagram.com/reel/DS4mUCcitFx/
- https://www.instagram.com/reel/DSGBM1qEUlx/
- https://www.instagram.com/reel/DST4pqOiG7L/
- https://www.instagram.com/reel/DSbrPK9Exbl/
- https://www.instagram.com/reel/DSjbBnEiXER/
- https://www.instagram.com/reel/DSjw-PhDUyp/
- https://www.instagram.com/reel/DSm5t0jj6Dx/
- https://www.instagram.com/reel/DStI4CIkqOC/
- https://www.instagram.com/reel/DStJXDFkj3t/
- https://www.instagram.com/reel/DSxAjOtE7dE/
- https://www.instagram.com/reel/DSxWp8bE-hL/
- https://www.instagram.com/reel/DT08--lALF_/
- https://www.instagram.com/reel/DT2mX8uCf7h/
- https://www.instagram.com/reel/DT9swF0jW-A/
- https://www.instagram.com/reel/DTDKcndgQkg/
- https://www.instagram.com/reel/DTMLRB2gQnp/
- https://www.instagram.com/reel/DTPSYhVE7P2/
- https://www.instagram.com/reel/DTPgXlBDr2-/
- https://www.instagram.com/reel/DTS0W8lDJOJ/
- https://www.instagram.com/reel/DTaRryCkW3I/
- https://www.instagram.com/reel/DTf4ywZDjGU/
- https://www.instagram.com/reel/DTfjl5_D78k/
- https://www.instagram.com/reel/DTgGRdSDI8O/
- https://www.instagram.com/reel/DTsg_PWCBgL/
- https://www.instagram.com/reel/DTvG1zAEp-E/
- https://www.instagram.com/reel/DU28wRFDC0A/
- https://www.instagram.com/reel/DU5_W1EDApb/
- https://www.instagram.com/reel/DUAKCsVEpWP/
- https://www.instagram.com/reel/DUAiDL_k8eZ/
- https://www.instagram.com/reel/DUEXNt9jTvu/
- https://www.instagram.com/reel/DUGikRmDa1a/
- https://www.instagram.com/reel/DUIgknEDbtS/
- https://www.instagram.com/reel/DULX3KpDGEI/
- https://www.instagram.com/reel/DUR_4acD2pr/
- https://www.instagram.com/reel/DUTNiPyj6Ud/
- https://www.instagram.com/reel/DUTRV22iPqA/
- https://www.instagram.com/reel/DUZ07wSgfUl/
- https://www.instagram.com/reel/DUfbTnZCK0S/
- https://www.instagram.com/reel/DUx4cRWjA1t/
- https://www.instagram.com/reel/DUz-Lb9kbr-/
- https://www.instagram.com/reel/DV1xJMUkj_i/
- https://www.instagram.com/reel/DV5zr7tk2h5/
- https://www.instagram.com/reel/DV6M-9upG2-/
- https://www.instagram.com/reel/DVG_mTyEdhh/
- https://www.instagram.com/reel/DVLY4a1iJ5o/
- https://www.instagram.com/reel/DVMK1frjMqf/
- https://www.instagram.com/reel/DVPdG0LDt7j/
- https://www.instagram.com/reel/DVREs3DES-K/
- https://www.instagram.com/reel/DVTckT7DorO/
- https://www.instagram.com/reel/DVXVPnJAowi/
- https://www.instagram.com/reel/DVa13xpiHtG/
- https://www.instagram.com/reel/DVaYqjRjlxc/
- https://www.instagram.com/reel/DVd71kgDb2I/
- https://www.instagram.com/reel/DVfirIfDCEz/
- https://www.instagram.com/reel/DVgRpJ1jfDi/
- https://www.instagram.com/reel/DVgf9wmjvSL/
- https://www.instagram.com/reel/DVsB9CdlQQ8/
- https://www.instagram.com/reel/DW4Fb9HkvU-/
- https://www.instagram.com/reel/DW8Zkmlguxa/
- https://www.instagram.com/reel/DW92M6PD-OY/
- https://www.instagram.com/reel/DWA6liJgJMk/
- https://www.instagram.com/reel/DWAlK1Wkxk5/
- https://www.instagram.com/reel/DWO3LQmjyBg/
- https://www.instagram.com/reel/DWSKlJqkZOU/
- https://www.instagram.com/reel/DWUjZDGk2fd/
- https://www.instagram.com/reel/DWd6rDYjw-j/
- https://www.instagram.com/reel/DWqRE6RDPPF/
- https://www.instagram.com/reel/DWs_nNtgVvx/
- https://www.instagram.com/reel/DWtRpNiCJoY/
- https://www.instagram.com/reel/DWtUd3QgbVN/
- https://www.instagram.com/reel/DX35nC2CEfp/
- https://www.instagram.com/reel/DX9O0QXuhwU/
- https://www.instagram.com/reel/DXIdJAYjazX/
- https://www.instagram.com/reel/DXMxDhUIzhh/
- https://www.instagram.com/reel/DXO3ta8DDUp/
- https://www.instagram.com/reel/DXWrxQkEyz5/
- https://www.instagram.com/reel/DX_0405OqtS/
- https://www.instagram.com/reel/DXbsA9JDOV2/
- https://www.instagram.com/reel/DXcJKbOEc2M/
- https://www.instagram.com/reel/DXeZ_uyzqCI/
- https://www.instagram.com/reel/DXeqiv5slp2/
- https://www.instagram.com/reel/DXfvssmyBhw/
- https://www.instagram.com/reel/DXg1AXJOtC9/
- https://www.instagram.com/reel/DXg_5hVjavX/
- https://www.instagram.com/reel/DXhKZJwCFut/
- https://www.instagram.com/reel/DXhzcsAiJRd/
- https://www.instagram.com/reel/DXrUd3YAHC7/
- https://www.instagram.com/reel/DXyO7gwoTVX/
- https://www.instagram.com/reel/DY0gHT1RQI_/
- https://www.instagram.com/reel/DY2qINFgwXF/
- https://www.instagram.com/reel/DY4l034zNHP/
- https://www.instagram.com/reel/DY6rlRICfYh/
- https://www.instagram.com/reel/DY7IVo9JytG/
- https://www.instagram.com/reel/DYBDcHKvsSG/
- https://www.instagram.com/reel/DYHb5vdt4iR/
- https://www.instagram.com/reel/DYHkE_VuIx_/
- https://www.instagram.com/reel/DYIBqQGIPiB/
- https://www.instagram.com/reel/DYNtl4wseEc/
- https://www.instagram.com/reel/DYRs7YByB3x/
- https://www.instagram.com/reel/DYSN4puoEtA/
- https://www.instagram.com/reel/DYV8ccAN5qn/
- https://www.instagram.com/reel/DYV9yHXNqjT/
- https://www.instagram.com/reel/DYXfJ2nT0Kg/
- https://www.instagram.com/reel/DYfoqVUxlaZ/
- https://www.instagram.com/reel/DYkCTRihgvE/
- https://www.instagram.com/reel/DYkXAgUgBwY/
- https://www.instagram.com/reel/DYm2d-JteUs/
- https://www.instagram.com/reel/DYmcfFbhYna/
- https://www.instagram.com/reel/DYrtv5lPpsH/
- https://www.instagram.com/reel/DYw2r3ZMfik/
- https://www.instagram.com/reel/DYw5FpwSN9O/
- https://www.instagram.com/reel/DZ-Q_W4mdP9/
- https://www.instagram.com/reel/DZ4zVNxz2td/
- https://www.instagram.com/reel/DZH2Y_FJYiC/
- https://www.instagram.com/reel/DZKrVL7BYPj/
- https://www.instagram.com/reel/DZPyg8xoxjv/
- https://www.instagram.com/reel/DZPz1qFs6z6/
- https://www.instagram.com/reel/DZ__Zu7Akz3/
- https://www.instagram.com/reel/DZaFEphRhBv/
- https://www.instagram.com/reel/DZasWz6xQ5K/
- https://www.instagram.com/reel/DZnvJhXirTu/
- https://www.instagram.com/reel/DZsBOxGMqzR/
- https://www.instagram.com/reel/DZsHVeooue5/
- https://www.instagram.com/reel/Da0JCgryokx/
- https://www.instagram.com/reel/Da3BpuQPb8e/
- https://www.instagram.com/reel/Da4n2JWR0lJ/
- https://www.instagram.com/reel/DaAnS1osLHZ/
- https://www.instagram.com/reel/DaBfqL-M9L_/
- https://www.instagram.com/reel/DaCaTFpIgiL/
- https://www.instagram.com/reel/DaDLFNhJb0a/
- https://www.instagram.com/reel/DaIlUFChgYF/
- https://www.instagram.com/reel/DaJ83xAIvmA/
- https://www.instagram.com/reel/DaK0X4shRBf/
- https://www.instagram.com/reel/DaKw9hhhQW0/
- https://www.instagram.com/reel/DaLNbh0sLgC/
- https://www.instagram.com/reel/DaNfdf1D3cX/
- https://www.instagram.com/reel/DaSivZ_lA0E/
- https://www.instagram.com/reel/Dak_yE2B0aj/
- https://www.instagram.com/reel/DalKU34oMV2/
- https://www.instagram.com/reel/DavJBoWMZte/
- https://www.instagram.com/reel/Dax2WyWtBTM/
- https://www.instagram.com/reel/DayWgUPRFPo/
- https://www.instagram.com/reel/Db5iUYeN-rv/
- https://www.instagram.com/reel/DbA4Yy_ocRW/
- https://www.instagram.com/reel/DbGVAdKPEka/
- https://www.instagram.com/reel/DbJNRWBCT4-/
- https://www.instagram.com/reel/DbK4apBzb9j/
- https://www.instagram.com/reel/DbLRraExwRw/
- https://www.instagram.com/reel/DbODX9-x_Uu/
- https://www.instagram.com/reel/DbUAJTexsEi/
- https://www.instagram.com/reel/DbYXArpRNTp/
- https://www.instagram.com/reel/DbajwJix8wD/
- https://www.instagram.com/reel/DbmN1MiymMb/
- https://www.instagram.com/reel/Dbnvj-ss6h7/
- https://www.instagram.com/reel/DbqLTOdONbR/
- https://www.instagram.com/reel/DbqTcbDhIOP/
- https://www.instagram.com/reel/DbqYdXUzpAK/
- https://www.instagram.com/reel/Dbqc5QTRjlA/
- https://www.instagram.com/reel/Dbs0xSuoBLs/
- https://www.instagram.com/reel/Dbx-5UAusRs/
- https://www.instagram.com/reel/DbyUfVQpG8U/
- https://www.instagram.com/reel/Dc-uUB6snWQ/
- https://www.instagram.com/reel/Dc3nz54I0J0/
- https://www.instagram.com/reel/Dc4LCrnzsQx/
- https://www.instagram.com/reel/DcDh-iHhZWP/
- https://www.instagram.com/reel/DcJ4MMluQOI/
- https://www.instagram.com/reel/DcJzXTRRvCo/
- https://www.instagram.com/reel/DcL8QDGMncn/
- https://www.instagram.com/reel/DcMEh4mKgF0/
- https://www.instagram.com/reel/DcMFlfTs7uV/
- https://www.instagram.com/reel/DcPGOzkS5S6/
- https://www.instagram.com/reel/DcRmaz_JwDh/
- https://www.instagram.com/reel/DcWC58Xvl3f/
- https://www.instagram.com/reel/DcXgWNdtLYu/
- https://www.instagram.com/reel/DceIdZTg_sF/
- https://www.instagram.com/reel/DcjhW3ohg-9/
- https://www.instagram.com/reel/DcmHinHSZ4U/
- https://www.instagram.com/reel/DcmYxR6sqNW/
- https://www.instagram.com/reel/DcxzcFGSLQb/
- https://www.instagram.com/reel/Dczk4ghSadz/
- https://www.instagram.com/reel/Dd0-6MbRd-p/
- https://www.instagram.com/reel/Dd2WutaOG8d/
- https://www.instagram.com/reel/Dd9C3CyRy3K/
- https://www.instagram.com/reel/DdCNcx-OlQM/
- https://www.instagram.com/reel/DdHNRo4CJd1/
- https://www.instagram.com/reel/DdRQqPJRSxl/
- https://www.instagram.com/reel/DdRcK-JO7R9/
- https://www.instagram.com/reel/DdX3CVXAkCv/
- https://www.instagram.com/reel/Dd_WqBjt8W8/
- https://www.instagram.com/reel/DdjXMwjIYYE/
- https://www.instagram.com/reel/DdjpZv_ijc-/
- https://www.instagram.com/reel/DdkQpMys7tY/
- https://www.instagram.com/reel/Ddm7P9IAanP/
- https://www.instagram.com/reel/DdmaFXmitjb/
- https://www.instagram.com/reel/Ddn-BdrFM91/
- https://www.instagram.com/reel/De7dzsiS5mv/
- https://www.instagram.com/reel/De9BMY9DwlY/
- https://www.instagram.com/reel/DeFWY8IxOaL/
- https://www.instagram.com/reel/DeIFvqAtoMM/
- https://www.instagram.com/reel/DeM3KIRqsN5/
- https://www.instagram.com/reel/DeOIJi3idIo/
- https://www.instagram.com/reel/DeR2ulssqKj/
- https://www.instagram.com/reel/DeRWjlezElR/
- https://www.instagram.com/reel/DeaG6ajs8Mf/
- https://www.instagram.com/reel/Der7NXWRhQk/
- https://www.instagram.com/reel/DettOiFFFUh/
- https://www.instagram.com/reel/DewkoEPhOXA/
- https://www.instagram.com/reel/Df8Kv3OOfSt/
- https://www.instagram.com/reel/DfK4mPfNNPC/
- https://www.instagram.com/reel/DfKYrRhxLtG/
- https://www.instagram.com/reel/DfPvEDjheCM/
- https://www.instagram.com/reel/DfRvcM2STbE/
- https://www.instagram.com/reel/DfUmDI2Py8Z/
- https://www.instagram.com/reel/DfVW7RSD7j1/
- https://www.instagram.com/reel/DfWUQ5XJeH3/
- https://www.instagram.com/reel/DfY5mEtTX5L/
- https://www.instagram.com/reel/DfdHpPgDZE4/
- https://www.instagram.com/reel/Dfh0mCnv3d7/
- https://www.instagram.com/reel/DfhOdT8tdui/
- https://www.instagram.com/reel/DfkSYNyPGXL/
- https://www.instagram.com/reel/DfpaAgaNlGJ/
- https://www.instagram.com/reel/Dfr87fXBgTw/
- https://www.instagram.com/reel/DfryXadBkU0/
- https://www.instagram.com/reel/DfvJ1cnyeAb/
- https://www.instagram.com/reel/DfwOsXeSWzu/
- https://www.instagram.com/reel/DfzoG8vsEUG/
- https://www.instagram.com/reel/DgDh2ghiv8K/
- https://www.instagram.com/reel/DgSlksBooqW/
- https://www.instagram.com/reel/DgYilWvtJlC/
- https://www.instagram.com/reel/DgaIuYYPzp1/
- https://www.instagram.com/reel/DgaPn4gOX3W/
- https://www.instagram.com/reel/DgalX9nNW0D/
- https://www.instagram.com/reel/DgcX6TQIVUS/
- https://www.instagram.com/reel/DgcvdSYpACV/
- https://www.instagram.com/reel/DgglTmgu5Tq/
- https://www.instagram.com/reel/Dgh0T2_KxNa/
- https://www.instagram.com/reel/DgjfRWgMJih/

</details>
