# ProofCut Technique Research — YouTube Lane

Date found for all entries: 2026-12-12. Research only, no code built.
Method: YouTube Data API v3 via `custom.youtube` connector (keyword search + video-details for metrics), supplemented by `browser.search` for corroborating summaries (Kallaway, NSB Pictures, retention-editing syntheses). Metrics below are only those returned by the connector's `videos` call on 2026-12-12. Each entry is a single-source lead (n=1) unless noted; titles/descriptions/summaries were paraphrased, no transcripts reproduced.
Excluded as already building (not presented as new): rapid numbered-list format (@realahmadbranding reel Dg1iVCCz9rw) and typography type scale (@aevyvideoschool reel DfcGlF2TXHO).

---

## 1. Context Lean → Interjection → Contrarian Snapback hook
- Category: hook
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=LmXpbP7dD48 — found 2026-12-12 — metrics (connector): 921,372 views, 34,566 likes, 874 comments, duration 16m35s
- What it does: Builds a hook in three beats: first establish clear topic/context so the right viewer self-selects, then insert a contrasting connector, then redirect against the initial expectation while staying on topic. The aim is a curiosity loop where each line makes the next line feel necessary. Corroborated by browser.search summaries of this and the companion video (entry 2).
- ProofCut application: Add a hook-generation mode that forces this 3-beat structure in the script prompt, then scores the draft for topic clarity in line 1 and contrast in lines 2–3 before voiceover is generated. Show the three beats labelled in the approval UI so the buyer can edit one beat without regenerating all.
- Effort: S (prompt + scoring rubric) / Priority: high / Status: new

## 2. Four-mistake hook diagnostic (Delay / Confusion / Irrelevance / Disinterest)
- Category: hook
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=2byPP_9F0-Q — found 2026-12-12 — metrics: 1,268,011 views, 53,282 likes, 1,434 comments, 15m49s
- What it does: Diagnoses weak hooks by subtraction: check whether the payoff is delayed, the topic is confusing, the line is irrelevant to the target viewer, or simply not curiosity-provoking, and fix in that order. Contrast (A-vs-B) is presented as the main lever for the last failure.
- ProofCut application: Pre-render "hook lint" pass: LLM + rules check first 3 seconds of script/captions for delay words, unclear subject, missing audience signal, and absence of contrast; return one-tap rewrites per failed check. Cheap, runs before expensive voice/clip generation.
- Effort: S / Priority: high / Status: new

## 3. Four-channel hook alignment (spoken + visual + text + audio)
- Category: hook
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=LmXpbP7dD48 (same video as entry 1, distinct technique; corroborated via browser.search summary) — found 2026-12-12 — metrics as entry 1
- What it does: Treats the hook as four aligned components — spoken line, first visual, short on-screen text (a few words), and first sound — all signalling the same idea, because viewers register image/text before they process speech.
- ProofCut application: In generation, derive the frame-1 text overlay (3–5 words), first scene clip choice, and opening SFX/BGM hit from the same hook object instead of independently; add an alignment check in approval preview (does frame 1 read correctly muted?).
- Effort: M / Priority: high / Status: new

## 4. Hook taxonomy picker: visual / unbelievable / pain-point / curiosity / relatable / transformation
- Category: hook
- Source: NSB Pictures (Indian creator), YouTube, https://www.youtube.com/watch?v=_1FOJwqpZk8 — found 2026-12-12 — metrics: 412,588 views, 14,148 likes, 366 comments, 11m31s
- What it does: Walks through distinct hook families for reels/shorts — visual-first, unbelievable-claim, pain-point, curiosity, relatable, and before/after transformation — then covers what must follow the hook to hold retention and why the ending matters. Chapter structure confirmed via browser.search.
- ProofCut application: Offer hook-family as a first-class choice per niche (e.g. transformation for fitness/beauty, pain-point for finance/coaching, relatable for comedy), with family-specific script templates and first-clip requirements. This is a menu buyers understand, unlike free-text prompting.
- Effort: M / Priority: high / Status: new

## 5. Visual hooks library (first-frame movement/object hooks)
- Category: visual
- Source: Alex Price-Hunt, YouTube, https://www.youtube.com/watch?v=m8J7t1JXCLA — found 2026-12-12 — metrics: 1,752,605 views, 36,339 likes, 502 comments, 16s
- What it does: Short-form demonstration of several visual hook patterns — opening on motion, an unusual object/framing, or mid-action — designed to stop the scroll before any words land.
- ProofCut application: Tag scene-clip library with "hook-capable" attributes (motion in first 0.5s, close-up, unusual framing) and require the first clip of every reel to meet one; if stock search returns only static clips, apply a punch-in zoom so frame 1 still moves.
- Effort: M / Priority: high / Status: new

## 6. Pattern interrupts on a cadence
- Category: retention
- Source: Abdullah Abbasi, YouTube, https://www.youtube.com/watch?v=rCyc1pF6hvo — found 2026-12-12 — metrics: 4,732 views, 167 likes, 11 comments, 34s. Supporting: Motion Array Tutorials, https://www.youtube.com/watch?v=6uadZRRVBkk — 9,475 views, 293 likes, 17 comments, 9m01s
- What it does: Deliberately breaks the visual/audio pattern every few seconds — cut, zoom, overlay, sound change, framing change — so the viewer's attention resets instead of habituating. Browser.search syntheses suggest roughly one interrupt every 3–5 seconds, at uneven intervals.
- ProofCut application: Timeline planner that audits the assembled reel for gaps >~4s with no visual change and auto-inserts the cheapest interrupt available (zoom punch, caption pop, B-roll swap, SFX) at uneven spacing; show interrupt markers on the approval timeline.
- Effort: M / Priority: high / Status: new

## 7. Looping CTA instead of follow-begging CTA
- Category: CTA
- Source: Devin Jatho, YouTube, https://www.youtube.com/watch?v=8i3WzfJgih0 — found 2026-12-12 — metrics: 53,762 views, 1,911 likes, 16 comments, 1m32s. Supporting: KoroniED, https://www.youtube.com/watch?v=ctQoBXJv_1w — 44 views, 1 like, 0 comments, 9m54s (very low traction; treat as weak n=1)
- What it does: Replaces an explicit end-card call to action with an ending line/frame that flows back into the opening, so the reel replays seamlessly and watch time compounds past one full view.
- ProofCut application: "Loop mode" toggle: script generator writes last line to grammatically/visual­ly feed the first line, renderer matches first/last frames and BGM beat, and approval UI previews the seam. Keep a conventional CTA as the alternative, not the default.
- Effort: M / Priority: high / Status: new

## 8. Seamless-loop construction (sentence + frame match)
- Category: retention
- Source: TubeBuddy, YouTube, https://www.youtube.com/watch?v=BLKhZBNCnYc — found 2026-12-12 — metrics not fetched for this ID. Supporting search hits: SpactYT https://www.youtube.com/watch?v=8Mt_oCssUwA, Explaining YT https://www.youtube.com/watch?v=UgietmMXLlI (metrics not fetched)
- What it does: Practical construction of shorts that loop: end mid-thought or on a frame that matches the start so the restart is invisible, encouraging rewatch.
- ProofCut application: Renderer-level loop QA: compare first/last frame similarity and audio waveform continuity, warn in approval if the seam will visibly jump; optionally duplicate the opening clip's first frames at the tail. Pairs with entry 7 (script) — this is the edit-side half.
- Effort: M / Priority: medium / Status: new

## 9. Open-loop / rehook script architecture
- Category: storytelling
- Source: Kallaway, YouTube, https://www.youtube.com/watch?v=7I50PECz7SU — found 2026-12-12 — metrics: 734,886 views, 28,026 likes, 849 comments, 19m59s
- What it does: Structures the full script as nested curiosity loops: open a question early, partially answer it while opening the next, and re-hook at points where attention typically sags, rather than front-loading all value or saving everything for the end.
- ProofCut application: Script schema with explicit loop objects (opened at t, closed at t, rehook line) that the generator must fill; validator rejects scripts that close the main loop before the final third or have a >10s stretch with no open loop.
- Effort: M / Priority: high / Status: new

## 10. Hook → Stakes → Payoff 60-second story
- Category: storytelling
- Source: Danial Roshanfekr • AI, YouTube, https://www.youtube.com/watch?v=9MApbshyE8Q — found 2026-12-12 — metrics: 168 views, 5 likes, 1 comment, 15m04s (low traction; n=1 lead, technique itself is a standard ad structure)
- What it does: Compresses a selling story into hook, raised stakes (what is lost if nothing changes), and payoff, timed for a one-minute vertical ad/reel.
- ProofCut application: A named "60s story that sells" format for business buyers (local shops, coaches, D2C): three labelled beats with word budgets per beat, stakes line required before product mention. Distinct from generic educational scripts ProofCut already generates.
- Effort: S / Priority: medium / Status: new

## 11. Smooth-style animated captions
- Category: captions
- Source: Matt Loui, YouTube, https://www.youtube.com/watch?v=YddyvmAFxnY — found 2026-12-12 — metrics: 779,967 views, 20,207 likes, 396 comments, 5m55s
- What it does: Builds captions with eased, sliding/scaling word entrances rather than hard pops, giving a polished "smooth" look popular in talking-head and educational reels.
- ProofCut application: Add caption animation presets (smooth slide, scale-pop, karaoke highlight) as buyer-selectable styles with safe-zone-aware positioning; default new niches to smooth instead of static burned-in text.
- Effort: M / Priority: high / Status: new

## 12. Word-by-word caption highlighting synced to voice
- Category: captions
- Source: Julian Hönger, YouTube, https://www.youtube.com/watch?v=IHas-PkvyQg — found 2026-12-12 — metrics: 118,300 views, likes not returned, 75 comments, 47s
- What it does: Reveals/highlights captions one word at a time in sync with speech, which keeps eyes on the text line and reinforces pacing.
- ProofCut application: Use voiceover word timestamps (from TTS/alignment) to drive per-word highlight rendering; include a readability guard (max words per line, minimum on-screen time per word) so fast speech does not become unreadable.
- Effort: M / Priority: high / Status: new

## 13. Hinglish / Hindi auto-captions for Indian buyers
- Category: captions
- Source: Akash Kahar, YouTube, https://www.youtube.com/watch?v=RONTKMZhXzA — found 2026-12-12 — metrics not fetched. Supporting: The Hat Tech, https://www.youtube.com/watch?v=0yzyPPlSFKU (Hindi caption tutorial, metrics not fetched)
- What it does: Workflows for automatic Hinglish (Roman-script Hindi mixed with English) captions, which is how a large share of Indian reel audiences actually read on-screen text.
- ProofCut application: Caption language modes: English, Hindi (Devanagari), Hinglish (Roman). Transliteration pass on the script before caption rendering, with buyer preview. This is a differentiator for Indian SMB/creator buyers that global tools handle poorly.
- Effort: M / Priority: high / Status: new

## 14. Sound-design secrets: risers, whooshes, hits placed on cuts
- Category: sound
- Source: Herman Huang, YouTube, https://www.youtube.com/watch?v=tzfzkTAQsnE — found 2026-12-12 — metrics: 1,132,692 views, 76,298 likes, 1,984 comments, 7m22s
- What it does: Teaches a small set of high-leverage sound-design moves — transition whooshes, risers into reveals, impact hits on key beats — that make cuts feel intentional rather than abrupt.
- ProofCut application: SFX placement engine keyed to timeline events: whoosh on scene change, riser under the pre-payoff line, hit on payoff/number reveal, with volume ducking under voiceover. Ship a small licensed SFX pack rather than per-reel sourcing.
- Effort: M / Priority: high / Status: new

## 15. Three-SFX storytelling palette
- Category: sound
- Source: Tim Runia, YouTube, https://www.youtube.com/watch?v=JOm_EqBoW0M — found 2026-12-12 — metrics: 353,140 views, 16,247 likes, 566 comments, 10m47s
- What it does: Argues a story can be carried by a very small palette of effect types used consistently, instead of scattering random effects; consistency becomes part of the channel's recognisable style.
- ProofCut application: Per-buyer "sound identity": pick 3 signature SFX + BGM mood once in workspace settings and reuse across every reel, so a buyer's feed sounds consistent. Also simplifies licensing/QA.
- Effort: S / Priority: medium / Status: new

## 16. Text-behind-subject masking
- Category: visual
- Source: Ben Kaluza, YouTube, https://www.youtube.com/watch?v=bw8uFqkm3vY — found 2026-12-12 — metrics: 3,996,031 views, 136,234 likes, 823 comments, 34s
- What it does: Places large title text behind the person in frame using subject cutout/masking, creating depth and a strong first-frame poster look.
- ProofCut application: For talking-head/uploaded footage, auto-segment subject, render hook title behind them for the first 1–2 seconds, then transition to normal captions. Needs a segmentation model; gate behind a quality check so bad masks fall back to plain overlay.
- Effort: L / Priority: medium / Status: new

## 17. Progress bar / countdown overlay
- Category: retention
- Source: Teddy Tutorials, YouTube, https://www.youtube.com/watch?v=OV69a9XVHe4 — found 2026-12-12 — metrics: 118 views, 6 likes, 0 comments, 2m19s (low traction; technique widely used, source is n=1)
- What it does: Adds a thin progress/countdown bar so viewers can see the end approaching, reducing mid-video abandonment on longer reels.
- ProofCut application: Optional progress bar rendered in safe zone, segmented by beat (hook/body/payoff) rather than plain linear, so it also signals structure. A/B-able per buyer; default off for sub-20s reels.
- Effort: S / Priority: low / Status: new

## 18. Tier-list ranking format
- Category: format
- Source: Lace, YouTube, https://www.youtube.com/watch?v=KRPbW_5zqbw — found 2026-12-12 — metrics: 2,758 views, 39 likes, 1 comment, 5m21s (low traction; format itself is established, source n=1)
- What it does: Ranks items into visible tiers (S/A/B/C…) on a persistent board; each placement is a mini-reveal and viewers stay to argue with the final board, driving comments.
- ProofCut application: New format template: buyer supplies items (products, tools, foods, exercises), ProofCut generates board layout, placement animations, one-line justification voiceover per item, and a final full-board hold frame designed for screenshots/comments. Distinct from the excluded rapid numbered-list.
- Effort: M / Priority: medium / Status: new

## 19. Kinetic typography scenes (text as the visual)
- Category: typography
- Source: Matt Loui, YouTube, https://www.youtube.com/watch?v=Shgr6TkJTDI — found 2026-12-12 — metrics: 1,039,369 views, 31,768 likes, 314 comments, 12m47s
- What it does: Animates words themselves — scaling, tracking, compounding motion — so typography carries a scene when no good footage exists. Note: this is motion typography, distinct from the excluded typography type-scale work.
- ProofCut application: Fallback scene type: when clip sourcing fails or rights are unclear for a beat, render a kinetic-type scene from the script line instead of a weak stock clip. Also useful for quote/stat beats.
- Effort: M / Priority: medium / Status: new

## 20. Cinematic colour grade presets for reels
- Category: visual
- Source: Joris Hermans, YouTube, https://www.youtube.com/watch?v=TMnBLZy3WFg — found 2026-12-12 — metrics: 1,369,070 views, 31,422 likes, 327 comments, 10m00s
- What it does: Fast cinematic grading workflow (contrast, saturation, glow/halation-style finishing) adapted to short-form editors, giving mixed-source clips a unified look.
- ProofCut application: Grade presets (clean commercial, moody cinematic, bright food, fitness punch) applied uniformly across sourced clips + B-roll so a reel assembled from many sources looks like one shoot; preview preset on frame 1 in approval.
- Effort: M / Priority: medium / Status: new

## 21. Layered reel stack: B-roll → cutout → overlays → transitions → text → SFX → BGM
- Category: editing
- Source: NSB Pictures (Indian creator), YouTube, https://www.youtube.com/watch?v=LTXpNz_ymrs — found 2026-12-12 — metrics: 3,555,995 views, 108,249 likes, 1,735 comments, 45m11s
- What it does: Full live reel edit in a fixed layer order: trim, add B-roll, background removal/green-screen, backgrounds and overlays, custom transitions, motion/keyframing, picture-in-picture, text/graphics, sound design, then BGM and export settings. Chapter order confirmed via browser.search.
- ProofCut application: Adopt this as ProofCut's canonical render pipeline order and QA checklist (each layer independently toggleable in approval), so generated reels match how Indian editors actually build them; missing-layer warnings (e.g. no SFX pass) before export.
- Effort: M / Priority: high / Status: new

## 22. Retention-editing restraint (don't over-cut)
- Category: editing
- Source: Cutting Concepts, YouTube, https://www.youtube.com/watch?v=nlWcTZwKsas — found 2026-12-12 — metrics: 106,655 views, 6,552 likes, 484 comments, 5m22s. Counterpoint: LOGAN SMITH, https://www.youtube.com/watch?v=IPW-MF8Kp0I — 392,525 views, 17,037 likes, 1,190 comments, 11m16s
- What it does: Critiques hyper-fast retention editing: constant cuts/zooms can fatigue viewers and hurt comprehension/trust, especially outside entertainment niches; pacing should match content type.
- ProofCut application: Pacing profiles per niche (entertainment fast, finance/education calmer, luxury slowest) controlling cut rate, zoom frequency, and caption speed, instead of one aggressive default. Prevents ProofCut reels looking identical across buyers.
- Effort: S / Priority: high / Status: new

## 23. Talking-head overlay / picture-in-picture reaction layout
- Category: format
- Source: Teddy Tutorials, YouTube, https://www.youtube.com/watch?v=7St6gx_fV6o — found 2026-12-12 — metrics: 9,409 views, 134 likes, 8 comments, 1m52s
- What it does: Places the speaker as a rounded overlay/PiP over full-screen B-roll or screen content, keeping a human face present while the visual carries the information.
- ProofCut application: Layout template for buyer-uploaded talking head + generated B-roll: auto-position PiP in safe zone, shrink/expand on beat changes, captions below PiP. Serves coaches/consultants who film themselves but can't edit.
- Effort: M / Priority: medium / Status: new

## 24. Studied-hooks corpus approach (1,000-hook teardown)
- Category: hook
- Source: heyDominik, YouTube, https://www.youtube.com/watch?v=Xqy9L-88wcw — found 2026-12-12 — metrics: 899,249 views, 25,044 likes, 748 comments, 20m07s
- What it does: Derives hook patterns from studying a large corpus of hooks rather than anecdotes, then turns the recurring structures into reusable templates.
- ProofCut application: Build ProofCut's own hook template library tagged by niche/family with performance feedback from buyers' posted reels (human-approved posting, results imported later), so templates improve from real outcomes instead of static prompts.
- Effort: L / Priority: medium / Status: new

---

## Seen URLs

YouTube search-result URLs processed (selected + rejected; rejects were generic grow-fast, duplicate, off-topic, pure asset packs, or low-signal). Format: https://www.youtube.com/watch?v=<id>

Selected/supporting: LmXpbP7dD48, 2byPP_9F0-Q, _1FOJwqpZk8, m8J7t1JXCLA, rCyc1pF6hvo, 6uadZRRVBkk, 8i3WzfJgih0, ctQoBXJv_1w, BLKhZBNCnYc, 8Mt_oCssUwA, UgietmMXLlI, 7I50PECz7SU, 9MApbshyE8Q, YddyvmAFxnY, IHas-PkvyQg, RONTKMZhXzA, 0yzyPPlSFKU, tzfzkTAQsnE, JOm_EqBoW0M, bw8uFqkm3vY, OV69a9XVHe4, KRPbW_5zqbw, Shgr6TkJTDI, TMnBLZy3WFg, LTXpNz_ymrs, nlWcTZwKsas, IPW-MF8Kp0I, 7St6gx_fV6o, Xqy9L-88wcw

Rejected / not used: ODRJkEGTI_U, dijLCofg8WE, R9Uu0JtvyMg, O0qkkexHqZw, Zm7J3KqqXPk, dhpazqW_OaU, eIOJ31AzQmU, SjGVe5cTh_M, KZ_75ZgnX4U, H4hg9U_kbFo, FlCjnhoqTHo, uARKjcUVQQU, xbsiTQdep1g, I66_LmOTlSk, aol8Y6f-Mh0, vgFrux42T4M, cpZBpVtrMd0, t5Z-Q1bg1tU, vgq14_IqdYM, HpSuY4fd6wc, RMBzR2DnEss, pSHzpvWx__E, NHEi1Q9K58w, BfSuFg0A3-8, xG3jeCgOBt4, 2BkjX_hgbtw, DxOO3t__THA, QpwJGIVNmE8, -dO8De-QJDE, Ohl3acw-0A0, -LJl0tBqd6Q, dru9WO90e6g, zr-0xNZy-kc, hY4pybwOUq0, QR8LxximqWI, L4rXidEr248, _pqcScC4Py4, v84wm8SZQvc, UrdttNHq9tg, PE-K1uoq35c, PqsB0caF7Gk, jxmX5jMXokw, LyQcliltDYg, TnuEAR68sPE, ke1K88ZSJAg, Q8IeXTDZ734, 6vooWYXsn88, vXbT5Ibz0lM, iYcbFJ-tvCU, iBiOR9Pj0iI, HDJ-q2Q2X9I, jaJPGeqTDJ8, 0gYRsTmAz1c, CBE1PkDRONc, 4vLwhXY0ZRw, dinxVj4mMi0, UahA-6QYfC0, jXZT7pOx7FY, MNWbIZ7MNoA, 8J-N8U2DCoI, 03zw4RNv0gE, U5GeNiazLug, Rp7W-VHqlts, HCuQCPhi9w4, nC5ZCwrQ1wo, GsfbnzN77NY, DcM8iOjQ8wo, OE_5VfchCEw, m_qJom9_LMc, SgnyRQ7Yjp8, OPZr889a4Ag, d8jgOpo_ogk, Ixm7rrSdqQY, kp8dSULh0tg, yb8Enmj2JU8, sLgHqZSe2o0, NYbiaP_t_9I, pEuiDw50pMM, aEYZ76Mf2Zw, WFpTWs0HfMg, s6q0UWJrPSQ, nl807-JYG7k, 2VhJgv1xGL8, ysyUhMxyHTw, nmOPBzEQ34Y, k4sUjTIM8fE, j7olTFqT-rc, U-SvBBIr9Zc, bobDUSOgbu8, y6Jb021YRXA, YYsEnBImBGY, mWJWIOw-CrY, --h8vnhisLs, Cw11MnXArjY, 6UxgqsHAMe0, 6LgnETwjAUg, 6somMfDhjYE, X1OI_kTZo_8, dM7ZUbfZwJQ, 67XBnp8HbZ4, PNGE4WDa-5Q, KsDRbe8nhlc, CwD_yvLUgOg, BZNAFZcMErM, 3K0AA4p1OTQ, -XglQqwz9qE, 5JPsqo7TXwk, d6AhB4teFk8, N-0XBVY35Rg, cij46An4NiI, u4cRNYAuHFY, tERpcdy8RVk, 7Itm3VX1HSI, UYKWf0elTIM, M924JinZwTk, yPoe6RE3lpU, VeZMABmj9xk, ftN9-9iMaVw, oDihnbzhRVc, ZCzone, 05p-ozgtyaQ, uH_Si3TwQhA

Note: one rejected ID above (`ZCzone`) was truncated in the search output as returned; recorded as seen, not used.
Excluded already-building (not processed as new): https://www.instagram.com/reel/Dg1iVCCz9rw (@realahmadbranding), https://www.instagram.com/reel/DfcGlF2TXHO (@aevyvideoschool)

Browser.search supplementary URLs processed:
- https://build-os.com/blogs/source-analyses/kallaway-irresistible-hooks
- https://github.com/anthonysurfermx/creator-knowledge-engine/blob/HEAD/skills/kallaway-storytelling/SKILL.md
- https://youtubesummary.com/summary/nok9rnFQcb4
- https://viewrankai.com/tools/youtube-transcript/LmXpbP7dD48
- https://github.com/jo5i4swastaken/skills-locker/blob/HEAD/skills/retention-video-build/SKILL.md
- https://github.com/gatoaocubo/cexai-starter/blob/HEAD/N02_marketing/P01_knowledge/p01_kc_storytelling_hooks_shorts_2026.md
- https://affpapa.org/en/nevibecode/skills/short-form-video
- https://techvea.com/blog/viral-retention-psychology-editing-2026
- https://www.youtube.com/watch?v=_1FOJwqpZk8
- https://www.youtube.com/watch?v=LTXpNz_ymrs
- https://www.youtube.com/watch?v=XKpAIESf6m4&pp=ugUHEgVlbi1VUw%3D%3D
- https://www.nsbpictures.com/50-viral-hook-videos-for-instagram-reels/
- https://www.youtube.com/watch?v=X9N0TcL8otg
- https://www.inditubedb.com/creator/nsb-pictures
- https://www.instagram.com/reel/DWvk_lAjfLM/
- https://www.nsbpictures.com/category/video-editing/
- https://www.nsbpictures.com/latest-cb-backgrounds/

## Blockers / notes
- YouTube connector returns snippet metadata only on search (no transcripts); technique descriptions are paraphrases from titles/descriptions plus browser.search summaries where available. Entries without corroboration are n=1 leads and should be watched/verified before building.
- Metrics fetched only for 25 selected IDs via one `videos` call; other entries explicitly say metrics not fetched. No metrics invented.
- Some search results were low-traction tutorials for well-established techniques (progress bar, tier list, looping CTA, hook-stakes-payoff); flagged in-entry so priority reflects evidence strength, not just technique value.
- Indian-creator coverage: NSB Pictures (2 entries), Akash Kahar, The Hat Tech. Hindi/Hinglish captioning is the strongest India-specific find.
- No code built, nothing published; human approval / auto-publish OFF assumptions preserved in all applications.
