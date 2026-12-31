# ProofCut technique sweep — Web: hooks / retention / storytelling

- Date found for all entries: 2026-12-12
- Lane: public web research only; no code
- Scope: hook formulas, first-3-seconds, open loops / curiosity gaps, retention graphs, rewatch/loop endings, pattern interrupts, storytelling structures, CTA placement, niche formats
- Excluded as instructed (already building, not re-added): rapid numbered-list format; typography type scale
- Evidence note: metrics below are only those returned by search/fetch tools, paraphrased with their source context. Several are vendor/creator-library or secondary summaries, not platform-verified causal effects; treat as test hypotheses for ProofCut, not guarantees. Human approval remains the gate before publish.

## Summary

18 entries. Strongest buildable cluster: (1) aligned visual+text+spoken frame-1 hook with a diagnostic gate, (2) macro-loop + micro-loops/re-hooks through the middle, (3) promise-first before/after and result-first openings, (4) loop ending as an alternative to an end CTA, (5) CTA chosen at outline time and matched to the promise (especially named-recipient sends), and (6) retention-graph-shaped rewrite rules. Most are script/template/gate work (S/M), not render-engine work.

---

## Entries

### 1. Aligned layered frame-1 hook (visual + text + spoken)
- Category: First-3-seconds / hook construction
- Source: Kane Kallaway framework as summarised in arielshad/claude-plugins (GitHub) and GatoaoCubo/cexai-starter playbook; web/GitHub; https://github.com/arielshad/claude-plugins/blob/HEAD/plugins/powertools/skills/shortform-content/SKILL.md and https://github.com/gatoaocubo/cexai-starter/blob/HEAD/N02_marketing/P01_knowledge/p01_kc_storytelling_hooks_shorts_2026.md ; date found 2026-12-12. Metrics returned: cexai summary claims layered frame-1 hooks lift 3-second holds by 3x and targets >70% 3s hold + >70% completion — secondary synthesis, unverified.
- What it does: The opener is not just the first sentence; the first frame, on-screen text, and first spoken words fire together and say the same thing. Misalignment creates confusion, and confusion is framed as a churn cause. Visual motion/contrast stops the scroll, text gives instant topic clarity for muted viewers, voice opens the curiosity loop.
- Concrete ProofCut application: Template + gate. Every reel spec must fill `visual_hook`, `text_hook` (short overlay, distinct from captions), and `spoken_hook`; a pre-render check flags semantic mismatch (e.g. text promises X, clip shows Y, voice talks about Z) for human approval. Knowledge Book entry: "Frame-1 alignment checklist" with niche examples (finance calm proof frame vs entertainment mid-action frame).
- Effort: M
- Priority: High
- Status: new

### 2. Context Lean → Interjection → Contrarian Snapback
- Category: Hook formula
- Source: Kane Kallaway videos analysed by BuildOS; web (YouTube creator breakdown); https://build-os.com/blogs/source-analyses/kallaway-irresistible-hooks ; date found 2026-12-12. Metrics returned: worked examples cited at 8M views (Sphere) and ~15M views (floor plans, in related tactic) — as reported by BuildOS.
- What it does: First establish topic and relevance so the right viewer leans in, then insert a contrast connector that unsettles the expected path, then redirect in the opposite direction while staying on topic. It stacks compulsion across 2–3 short sentences instead of relying on one clever line. The snapback must have a real payoff behind it.
- Concrete ProofCut application: Script template for education/commentary/finance niches: `lean (topic+who it's for) / but-however interjection / snapback (contrarian mechanism, payoff withheld)`. Gate: snapback direction must differ from lean direction and payoff scene must exist in outline; reject empty snapbacks. Store as Knowledge Book hook archetype with fill-in slots, not canned wording.
- Effort: S
- Priority: High
- Status: new

### 3. Four-mistake hook diagnostic gate (Delay / Confusion / Irrelevance / Disinterest)
- Category: Hook QA gate / retention graph prevention
- Source: Kane Kallaway via BuildOS; web; https://build-os.com/blogs/source-analyses/kallaway-irresistible-hooks ; date found 2026-12-12. Metrics: none returned for the diagnostic itself.
- What it does: A subtraction pass: is the topic late, is wording ambiguous/complex, is it unclear why it matters to this viewer, and is there enough contrast/curiosity to stay? Fixes include fewer/simpler/active words, second-person framing, need-to-have stakes, and explicit A-vs-B contrast when audience baseline is uncertain.
- Concrete ProofCut application: Automated pre-approval gate scoring each hook on the four mistakes with rewrite suggestions (not auto-replace). Rules: topic noun in first line; hook sentences capped ~12 words; reading level simple; `you/your` unless creator result is the proof; contrast wedge (status quo A vs faster/better/cheaper B) named in spec. Human approves final.
- Effort: M
- Priority: High
- Status: new

### 4. Stack two triggers in one hook (curiosity + loss / self-relevance / pattern interrupt)
- Category: Hook formula
- Source: BioGPT hook-formulas article (creator A/B account); web blog; https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ ; date found 2026-12-12. Metrics returned: author reports same clip varying only opening line ranged ~4k to ~90k views in their tests; article cites 4–7x more TikTok impressions above 65% at 3s per creator-account analysis, and Meta-internal figures that ~65% who pass 3s reach 10s and ~45% reach 30s — secondary, treat cautiously.
- What it does: Effective hooks usually pull curiosity gap, pattern interrupt, self-relevance, or loss aversion; stacking two in one sentence (e.g. an unseen costly mistake) outperforms a flat benefit claim in the author's tests. The payoff must actually be delivered or trust erodes.
- Concrete ProofCut application: Hook generator constraint: tag each variant with 1–2 triggers; require at least one stacked variant in the set presented for approval. Knowledge Book entry mapping trigger pairs to niches (loss+curiosity for finance/settings, self-relevance+curiosity for tutorials, interrupt+vulnerability for story). Gate against manufactured warnings/urgency without evidence in script.
- Effort: S
- Priority: High
- Status: new

### 5. Specific "if you" self-relevance qualifier
- Category: Hook formula / niche targeting
- Source: BioGPT; web blog; https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ ; date found 2026-12-12. Metrics: none specific returned.
- What it does: Naming a precise viewer situation makes matched viewers feel recognised and stay, while unmatched viewers self-select out — which is desirable for watch-time quality. Broad targeting dilutes the effect.
- Concrete ProofCut application: Template slot `audience_situation` (observable state, not demographic label) required for tutorial/business/health-adjacent reels; generator must produce one narrow-qualifier variant. Approval UI shows who the hook is *not* for, to catch wrong-audience bait.
- Effort: S
- Priority: Medium
- Status: new

### 6. Result-first / proof-in-frame opening (flash the payoff, withhold the route)
- Category: First-3-seconds / before-after / niche format
- Source: MANDEN Reels retention guide (10 Nov 2026) and Blossom before/after analysis; web blogs; https://manden.pages.dev/blog/instagram-reels-retention and https://blossai.com/blog/before-and-after-videos ; date found 2026-12-12. Metrics returned: Blossom library (pulled 2026-11-14) — transformation hooks planting promise early: median 2.80x account-usual views (206 videos) and tease variant 2.70x (963), vs plain-before opening 0.87x (86); correlational, vendor library.
- What it does: Show a glimpse of the finished result, a split/blurred contrast, or name the size of the gap in frame one, then cut back to the start. Viewer knows the destination and stays for the route; full reveal is saved for the end so the glimpse is a promise, not the payoff spent early.
- Concrete ProofCut application: Scene template `payoff_flash (0.3–0.8s) → start state → process → full reveal`, with clip-selection rule preferring the clearest result clip for frame 1. Gate: sound-off 1.5–2s test — can a stranger tell something is about to change? Applies to cleaning/DIY/beauty/fitness/restoration and, by analogy, messy→clean dashboard/desktop for invisible niches.
- Effort: M
- Priority: High
- Status: new

### 7. Macro open loop + micro-loops / re-hooks every 5–8 seconds
- Category: Open loops / mid-retention
- Source: SynVoice Shorts playbook and cexai-starter playbook; web/GitHub; https://synvoice.io/blog/youtube-shorts-scripts and https://github.com/gatoaocubo/cexai-starter/blob/HEAD/N02_marketing/P01_knowledge/p01_kc_storytelling_hooks_shorts_2026.md ; date found 2026-12-12. Metrics returned: SynVoice frames escalation beats every 5–8s and 80–160 words for 30–60s at ~160 wpm; cexai suggests micro-loops around 15s and 30s in a 60s short — prescriptive, not measured in tool output.
- What it does: One main question opened in the first seconds and closed last, plus smaller questions/teases or micro-payoffs through the middle so no beat is pure filler. Curiosity bridges replace neutral transitions. Best secondary material is front-loaded; only the main payoff is saved for the end.
- Concrete ProofCut application: Outline schema: `macro_loop {opened_at, closed_at}`, each beat tagged `micro_payoff | micro_loop | payoff`, beat budget by duration. Gate: no >8s stretch without a payoff or new loop; macro loop must not close before final beat (series exception, entry 15); transition lines must contain a curiosity bridge or be cut.
- Effort: M
- Priority: High
- Status: new

### 8. Revelation structure: common belief → demolition → brief mechanism
- Category: Storytelling structure / myth-busting
- Source: SynVoice Shorts playbook; web blog; https://synvoice.io/blog/youtube-shorts-scripts ; date found 2026-12-12. Metrics returned: described as highest-performing structure across niches in that guide — no underlying dataset returned.
- What it does: State what viewers believe/do, show it is wrong or incomplete, then explain the truer mechanism briefly. The instant knowledge gap carries retention, provided the claim is true and delivered fully rather than teased.
- Concrete ProofCut application: Template for facts/science/finance/how-to: `belief → contradiction evidence (clip/stat/demo) → mechanism → implication`. Gate: source/evidence field required for the demolition claim; human approval checks factual support before voice generation. Knowledge Book entry with "when not to use" (weak evidence, manufactured controversy).
- Effort: S
- Priority: High
- Status: new

### 9. Story-twist compression (setup → escalation → unexpected end)
- Category: Storytelling structure / entertainment niche
- Source: SynVoice Shorts playbook; web blog; https://synvoice.io/blog/youtube-shorts-scripts ; date found 2026-12-12. Metrics returned: suggested split ~15s setup / 15s escalation / 10s twist in a ~40s short.
- What it does: A mini-narrative where escalation raises stakes or narrows options, and the ending recontextualises the setup. Predictable twists earn no shares; the twist must be genuinely surprising yet retrospectively fair.
- Concrete ProofCut application: Template with `setup_fact`, `escalation_turn`, `twist_recontextualisation`; clip/BGM/meme cues mapped to escalation and twist beats. Gate: twist must reference an earlier planted detail (callback field) so it does not feel random; approval prompt asks "could viewer guess this by halfway?"
- Effort: M
- Priority: Medium
- Status: new

### 10. Before/after with progress checkpoints and proof conditions
- Category: Storytelling structure / transformation niche format
- Source: Blossom before/after analysis; web blog; https://blossai.com/blog/before-and-after-videos ; date found 2026-12-12. Metrics returned: plain before/after structure median 1.39x account-usual views (4,404 videos) vs typical video 2.25x (51,473) in last-180-days slice — i.e. structure alone underperforms; opening promise is the separator (entry 6). Suggested lengths: simple change 15–30s, complex toward 60s.
- What it does: Middle cuts must each look visibly different (progress, not effort), staged checkpoints make the wait feel finite, and matching angle/light/distance plus a continuous "seam" shot make the after believable. One retained flaw can read as real.
- Concrete ProofCut application: Template + clip gate: every middle scene tagged with visible state change; duplicate-looking consecutive clips flagged as filler; stage counter overlay option ("stage 2 of 4" style, wording generated per niche); proof checklist (matched conditions, seam shot, honest time marker) in approval UI. Strong for cleaning, DIY, restoration, beauty, fitness-with-proof; require visual proxy for invisible outcomes.
- Effort: M
- Priority: Medium
- Status: new

### 11. Pattern-interrupt cadence placed before predicted dips, alternating type
- Category: Pattern interrupts / pacing
- Source: QuickReel pattern-interrupt timing guide (published 2026-11-11); web blog; https://quickreel.io/blog/pattern-interrupts-short-video ; date found 2026-12-12. Metrics returned: recommends one interrupt every 5–7s (~4 in 30s at ~3/9/16/23s; 8–9 in 60s), placed 1–2s before dips. Note conflict: other returned sources suggest visual change every ~2–4s or 3–5s (Skills-Locker, Komet) — cadence is niche/pace dependent and should be A/B tested, not hard-coded as truth.
- What it does: A deliberate change — text pop, zoom punch, B-roll cut, sound hit — resets attention; timing before the sag matters more than the effect itself. Alternating types prevents the resets becoming their own predictable pattern; sound-only resets fail on mute, so pair with visual change.
- Concrete ProofCut application: Timeline planner: default interrupt markers by duration and niche pace profile (fast entertainment tighter, education looser), each assigned a type in rotation, B-roll reserved for mid-clip sag, text pop/zoom as cheap defaults. Gate: no 7s+ static stretch in fast niches; no two identical interrupts in a row; every sound hit paired with visual change. Expose cadence as a per-style setting for testing.
- Effort: M
- Priority: High
- Status: new

### 12. Cut on information, not on a fixed beat (comprehension cadence)
- Category: Pacing / retention (counterweight to entry 11)
- Source: MANDEN Reels retention guide; web blog; https://manden.pages.dev/blog/instagram-reels-retention ; date found 2026-12-12. Metrics returned: working benchmark average watch time >50% of length strong for short reels, >35% healthy for 30–60s (author benchmark, judge vs own last ten).
- What it does: Cut when the viewer has absorbed the last information unit — demo shots need comprehension time, reaction shots can be very short. Cutting faster than comprehension and cutting slower than interest both lose viewers. This reframes pacing as information density per scene, not cuts per second.
- Concrete ProofCut application: Scene-duration rule: each scene carries one idea; minimum hold scales with idea complexity (new concept/demo longer, reaction/meme shorter). Approval preview flags scenes where caption/voice idea cannot be read/heard in allotted time. Knowledge Book entry pairing this with entry 11 so styles do not degenerate into strobe editing.
- Effort: M
- Priority: Medium
- Status: new

### 13. Seamless loop ending instead of end CTA (rewatch engineering)
- Category: Rewatch/loop ending / CTA placement
- Source: Devin Jatho (@devinjatho) Instagram reel summary returned by search, plus MANDEN loop-ending section; Instagram + web; https://www.instagram.com/reel/DODyZadjRNi/ and https://manden.pages.dev/blog/instagram-reels-retention ; date found 2026-12-12. Metrics returned: search summary reports creator illustrating retention falling to ~70% and views dropping when end CTA phrases appear, author 530K followers, post 160 likes / 5 comments (as returned; illustrative, not controlled data). MANDEN: a rewatch doubles watch time for that viewer.
- What it does: End frame/sentence rhymes with or flows into the opening so autoplay restart feels continuous; viewers rewatch before deciding to swipe. A spoken "follow for more" at the end can instead signal "video over" and trigger swipe. CTA intent, if needed, moves earlier or into caption/overlay.
- Concrete ProofCut application: Ending-type selector: `loop | payoff-close | CTA-close | series-cliffhanger`. Loop template: final line syntactically/visual­ly feeds first line/frame; render check compares first/last frame similarity and audio tail/head. Gate: if loop chosen, ban end-card CTA and trailing silence; keep total length loop-friendly. Human picks ending type at approval.
- Effort: M
- Priority: High
- Status: new

### 14. CTA matched to promise, chosen at outline, named-recipient send
- Category: CTA placement / sends & saves
- Source: Superdirector CTA glossary (citing Mosseri Jan 2025 signals and HubSpot CTA study); web; https://superdirector.app/glossary/cta ; date found 2026-12-12. Metrics returned: Mosseri named watch time, likes, sends per reach as top Reels signals (sends weighted more for unconnected reach); HubSpot personalised CTAs +202% vs basic across >330,000 placements (2018, web CTA context — transfer to reels is an analogy). Also: if only ~35% reach final 2s, end-only CTA addresses only that slice (illustrative).
- What it does: One CTA per video, matched to what the content promises: tutorial→save, debate→comment, series→follow for next part, demo→link only after questions answered. Sends work hardest when the recipient is named ("send this to the [specific person] who…"). Placement follows value: save prompt near most useful frame/final seconds, comment prompt earlier inside tension; weak/generic CTA can underperform none.
- Concrete ProofCut application: Outline field `primary_cta {type, placement_beat, named_recipient_or_reason}` required before scripting; generator banned from stacking like/comment/share/follow. Templates per niche/goal; approval check "has content earned this ask by this beat?" Caption CTA mirrors in-video ask. Knowledge Book entry: CTA-by-promise matrix.
- Effort: S
- Priority: High
- Status: new

### 15. Series architecture: close one loop, open one loop, cold-start recap
- Category: Storytelling structure / series / follow CTA
- Source: ScriptStorm series-planning guide and PostPreview serialized-content guide; web blogs; https://scriptstorm.ai/blog/video-series-planning-how-to-keep-viewers-hooked and https://postpreview.github.io/serialized-content-2026 ; date found 2026-12-12. Metrics returned: PostPreview claims series accounts see higher follow rate per view (no dataset returned); ScriptStorm suggests 3–7 parts for short-form series and 2–3s recap beat.
- What it does: Each episode pays off something real while opening the next question; ending on pure "part 2 soon" without payoff breeds resentment. New viewers landing mid-series need a brief visual recap/progress counter and consistent packaging (series name, part number, framing) to orient in seconds. Specific trackable prize/stakes beat vague journey framing.
- Concrete ProofCut application: Series mode: `series {premise, prize, part_n_of_m, loop_closed_this_episode, loop_opened_for_next, recap_line}`; consistent cover/text framing and progress indicator; episode hook does dual job (new + returning viewer). Gate: episode with no closed loop cannot ship as series part; follow CTA must name next payoff.
- Effort: L
- Priority: Medium
- Status: new

### 16. Retention-graph shape diagnostics → targeted rewrite rules
- Category: Retention graphs / iteration
- Source: SynVoice Shorts playbook; BioGPT hook article; MANDEN; web blogs; https://synvoice.io/blog/youtube-shorts-scripts , https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ , https://manden.pages.dev/blog/instagram-reels-retention ; date found 2026-12-12. Metrics returned: BioGPT benchmarks table (e.g. TikTok healthy 70–80% at 3s, viral 85%+; Reels 60%+ 3s hold; Shorts 65%+ through intro) — compiled secondary benchmarks, verify per account.
- What it does: Graph shape localises the fault: bleed before 3s = hook; hold to 3s then shelf at ~10s = handoff; steady decline = flat beats; cliff at 5–8s = slow post-hook setup; U-shape = best material buried; accelerating late decline = overlong; sharp single-timestamp drop = confusion at that beat. Fix that timestamp/beat, not the whole video.
- Concrete ProofCut application: Post-publish feedback loop (manual import/screenshot values initially): user enters 3s hold, average watch %, completion, drop timestamps; ProofCut maps shape→rewrite action for next variant (new hook vs move beat earlier vs cut weakest beat vs clarify line) and stores per-style learning in Knowledge Book. No auto-repost; human approves re-cut.
- Effort: L
- Priority: Medium
- Status: new

### 17. Hook variant set with one-variable testing discipline
- Category: Hook testing / first-3-seconds
- Source: BioGPT (five opening lines, same clip) and SynVoice (3 variants per Short); web blogs; https://www.biogpt.io/hook-formulas-every-content-creator-should-know/ and https://synvoice.io/blog/youtube-shorts-scripts ; date found 2026-12-12. Metrics returned: BioGPT author test range ~4k–90k views from opening line alone (own accounts); SynVoice claims first-vs-third hook draft often separates ~40% vs ~70% retention (unreferenced in returned text).
- What it does: Hooks are treated as testable structures, not inspiration: generate several formula-diverse variants, keep payoff/edit constant where possible, judge on 3-second retention. A hook bank tagged by structure and performance compounds over time; retire tired patterns.
- Concrete ProofCut application: Generation always returns 3–5 hook variants spanning different formulas/triggers (not paraphrases), with predicted trigger tags; approval UI picks one and optionally exports alternate-opening cuts. Hook bank table: niche, formula, text, 3s hold, completion, date — feeds future ranking. Gate: variants must differ in mechanism, checked by tag diversity.
- Effort: M
- Priority: High
- Status: new

### 18. Proposition by second 3, hook through second 6 (platform timing split)
- Category: First-3-seconds / platform guidance
- Source: TikTok Ads Help Center, creative best practices (updated 2025-06-14 as returned); official platform guidance (ads context); https://ads.tiktok.com/resources/help/article/creative-best-practices ; date found 2026-12-12. Metrics returned: hook prioritised in first 6s; proposition introduced in first 3s; captions/text overlays 5–10 words per second. Related TikTok Creative Codes summary returned "90% of ad recall impact within first six seconds" and CTA-card recall/likeability lifts — older ad research (2020–2022 sources per Terrads summary), direction only.
- What it does: Two opening jobs with different deadlines: viewer knows what is offered/about by ~3s, and suspense/surprise/emotion carries through ~6s. Structure is hook → selling points/body → clear CTA, with transitions/graphics to retain, native vertical sound-on presentation for ads.
- Concrete ProofCut application: Timing gate in script spec: `proposition_deadline=3s`, `hook_payoff_or_escalation_by=6s`; caption chunking check against readable words-per-second for overlay text (separate from caption styling). For organic reels treat as a clarity deadline, not an ad template; do not force product/CTA structure onto entertainment/story formats.
- Effort: S
- Priority: Medium
- Status: new

---

## Cross-cutting cautions from sources

- Payoff honesty: curiosity/snapback/myth-bust hooks that oversell train distrust and can trigger misleading-content signals; several sources stress delivering fully. ProofCut gate: every opened loop needs a payoff beat with evidence/clip.
- Cadence disagreement: returned sources range from visual change every ~2–4s to interrupts every 5–7s to "cut on information". Resolve by niche pace profiles + variant testing (entries 11/12/17), not a single global rule.
- Metric quality: many numbers are vendor libraries, creator self-reports, ad research, or secondary syntheses. Use as priors; ProofCut's own hook bank / retention imports (entries 16/17) should replace them per account/niche.
- Engagement bait: Instagram guidance summaries returned clickbait/engagement-bait as recommendation-limiting; prefer earned save/send/comment prompts (entry 14) over bait questions.

## Seen URLs (all processed, including rejects)

Used above:
- https://www.biogpt.io/hook-formulas-every-content-creator-should-know/
- https://github.com/gatoaocubo/cexai-starter/blob/HEAD/N02_marketing/P01_knowledge/p01_kc_storytelling_hooks_shorts_2026.md
- https://github.com/arielshad/claude-plugins/blob/HEAD/plugins/powertools/skills/shortform-content/SKILL.md
- https://build-os.com/blogs/source-analyses/kallaway-irresistible-hooks
- https://manden.pages.dev/blog/instagram-reels-retention
- https://blossai.com/blog/before-and-after-videos
- https://synvoice.io/blog/youtube-shorts-scripts
- https://quickreel.io/blog/pattern-interrupts-short-video
- https://www.instagram.com/reel/DODyZadjRNi/
- https://superdirector.app/glossary/cta
- https://scriptstorm.ai/blog/video-series-planning-how-to-keep-viewers-hooked
- https://postpreview.github.io/serialized-content-2026
- https://ads.tiktok.com/resources/help/article/creative-best-practices

Processed / rejected or used only as corroboration (duplicate, secondary, ad-only, listicle-format excluded, or weaker evidence):
- http://mcpbeat.com/skills/minhnv0807/04-script-video-global/ — script-skill summary; list/timestamp structure overlaps entries 7/18, not cited separately.
- https://eliro.pro/blog/short-form-video-hooks-script-guide-2026 — similar hook/retention claims; duplicate of BioGPT/SynVoice, metrics unverified.
- https://greenfroglabs.com/blog/anatomy-of-viral-hook — three-part hook summary; corroborates entries 1/4, not cited separately.
- https://github.com/jo5i4swastaken/skills-locker/blob/HEAD/skills/retention-video-build/SKILL.md — retention arc / 2–4s interrupts; used for cadence-conflict note only.
- https://github.com/josiahsiegel/claude-plugin-marketplace/blob/HEAD/plugins/viral-video-master/skills/viral-video-hooks-retention/SKILL.md — generic triggers; duplicate.
- https://affpapa.org/en/nevibecode/skills/short-form-video — summary of similar skill; duplicate.
- https://socialk.it/en/blog/instagram-reels-retention-strategy — curiosity-gap/pattern-interrupt guide; corroborates entries 7/11.
- http://yiha.ai/blogs/how-to-make-instagram-video-reels-with-high-viewer-retention — hook/body/close + CTA-card claims; ad-derived, duplicate of entry 18.
- https://www.zainameen.com/tools/youtube-shorts-script-generator — tool page; payoff-first/loop tips duplicate entries 6/13.
- https://www.swipestory.click/en/blog/youtube-shorts-script-templates — templates incl. common-mistake; overlaps entries 4/8.
- https://shortsninja.com/blog/how-to-make-a-viral-youtube-short/ — generic viral guide; weaker sourcing.
- https://instadesk.netlify.app/how-to-get-more-views-on-instagram-reels — Instagram-guidance summary; corroborates 3s hook / watch time / sends.
- https://itseasytech.com/how-to-go-viral-on-instagram-reels/ — same guidance summary; duplicate.
- https://www.aeyho.com/blog/how-to-get-more-views-on-instagram-reels — same; duplicate.
- https://lumiflo.io/creators/instagram-reels-growth/ — same plus safe zones; duplicate for this lane.
- https://github.com/anthonysurfermx/creator-knowledge-engine/blob/HEAD/skills/kallaway-storytelling/SKILL.md — Kallaway dopamine ladder/story levels; corroborates entries 2/7, secondary skill file.
- https://build-os.com/blogs/source-analyses/kallaway-6-words-hook — slot grammar; useful but overlaps entry 3 gate; not separate entry.
- https://github.com/cyryxlabs/aexos-engine/blob/HEAD/.claude/skills/AEXOS/squads/curator/mrbeast/SKILL.md — MrBeast persona skill; long-form, secondary.
- https://PimpMyViews.com/blog/mrbeast-memo-youtube-editing-tips — memo lessons; long-form re-engagement, adapted in entries 7/16 only.
- https://scripthooks.ai/blog/mrbeast-curiosity-loops — curiosity loops; duplicate of entry 7, vendor blog.
- https://www.markstudios.com/guide — retention chapter; corroborates re-engagement/sound, long-form focus.
- https://terrads.com/blog/tiktok-creative-best-practices — summary + source-age caution for TikTok figures; used in entry 18 caution.
- https://ads.tiktok.com/business/en-CA/blog/creative-best-practices-top-performing-ads — Creative Codes; ad context, figures dated.
- https://coinis.com/how-to/best-way-to-design-tiktok-ad — ad framework summary; duplicate.
- https://selzee.com/blog/tiktok-ads-best-practices — ad rules checked; duplicate.
- https://foundrpodcast.podplaybooks.com/frameworks/retention-engineered-transformation-content-buttleman — transformation framework; corroborates entry 10.
- https://videoideas.org/blogs/day-1-vs-day-30-video-script-formula — day-1/day-30 format; niche variant of entry 10, not separate.
- https://www.influencers-time.com/brief-creators-on-before-and-after-transformation-content/ — brand-brief scaffold; overlaps entry 10, weaker metrics.
- https://storytool.io/blogs/visual-freemium-funnel-for-authors — book-funnel series; niche-specific, overlaps entry 15.
- https://medium.com/@yashasvi_nurdd/episodic-short-form-series-why-creators-are-abandoning-the-one-off-reel-in-2026-bdc6aa03ed9f — episodic opinion piece; weak sourcing.
- https://github.com/sociilabs/claude-content-writer/blob/HEAD/references/instagram-conventions.md — conventions summary; corroborates sends/saves, secondary.
- https://github.com/clever-cc-plugins/cc-content/blob/7c49f2ba79641f2aedfcea8a14cb9b26962fc27d/plugins/cc-content/skills/instagram-post/format-guidelines.md — format guidelines; duplicate CTA points.
- https://webfluence.in/pulse/instagram-reels-algorithm-shift-india — ranking-predictions summary; corroborates entry 14.
- https://github.com/mas-ai-official/daena/blob/HEAD/skills/greg-isenberg-explainer/SKILL.md — explainer pacing/B-roll; corroborates entries 11/12, niche-specific.
- https://www.kometmedia.com/tutorials/pacing-and-cuts-for-high-retention-short-video — cut-frequency tables; used for cadence-conflict note.

## Blockers

- No live-browser / logged-in platform analytics access in this lane, so retention benchmarks could not be verified against ProofCut/user accounts; entries 16/17 are designed to replace secondary benchmarks with first-party data.
- Instagram reel source (Devin Jatho) was available only as a search-result summary, not fetched page text; its figures are reported as illustrative creator claims.
- Several high-ranking sources are 2026 vendor/SEO blogs and GitHub skill syntheses of creator frameworks rather than primary platform research; where possible entries anchor to official TikTok guidance, named-creator breakdowns, or clearly-labelled library data, and flag transfer limits.
- No blocker to writing the lane file; directory created and file written at the requested path.
