# Auto Theme Engine — Deep Research Report: What Makes Short-Form Video Get Views, Reach & Retention (2026)

**Researched:** 6–7 Dec 2026 (user timezone IST; sources checked Dec 2026)  
**Purpose:** Knowledge base for an AI that chooses/blends themes for Instagram Reels, YouTube Shorts and TikTok to maximise views, reach and retention.  
**Confidence convention used throughout:** **[PLATFORM]** = stated by the platform / its staff or official help/blog; **[CREATOR]** = named creator/editor experience, case study or vendor analysis of creator data; **[ACADEMIC]** = peer-reviewed paper / systematic review / meta-analysis; **[BENCHMARK]** = large-sample vendor study (correlational, not causal); **[BLOG/ANALYST]** = secondary synthesis — treat as directional. Where sources disagree, the disagreement is stated, not smoothed over.  
**Key caveat up front:** No platform publishes ranking weights, test-batch sizes or retention thresholds. Any number presented as a precise weight/threshold (e.g. "sends = 3–5× likes", "70% completion needed") is a creator/analyst estimate built on a platform statement, not a platform-published formula. The report flags those.

## Summary — the 10 rules that matter most

1. **The first 1–3 s is the whole game.** Every platform tests a new video on a small seed audience and expands only if that audience stays. **[PLATFORM/CREATOR]**
2. **Completion / % viewed beats raw watch time, and shares/saves beat likes.** Likes are the weakest signal on all three platforms. **[PLATFORM]**
3. **Non-follower reach is the prize, and it is earned, not bought by follower count.** Shorts median = 4.94× channel subs; TikTok/Reels are interest-graph, not social-graph. **[BENCHMARK/PLATFORM]**
4. **One idea, one emotion, one payoff per video.** Shorter wins on TikTok (<15 s = 1.40×); Reels are length-insensitive below 3 min; the 30–60 s band is the worst on TikTok (0.82×). **[BENCHMARK]**
5. **Hook = visual shock + clear question + promised payoff, in that order, understandable on mute in 1 s.** (Hoyos: shock → intrigue → satisfy.) **[CREATOR, via YouTube Blog]**
6. **Curiosity is a debt: open a gap, repay it on schedule, never leave it unpaid.** Loewenstein/Zeigarnik. **[ACADEMIC]**
7. **High-arousal emotion drives sharing; low-arousal pleasantness does not.** Awe, amusement, anger, anxiety > sadness, contentment. **[ACADEMIC]**
8. **Pacing is re-engagement, not a metronome.** Pattern interrupt ~every 4 s helps; "cut every 1.4 s" is folklore that emerges from good videos, not a target — and it kills storytime, ASMR/beauty and transformation demos. **[CREATOR/ANALYST]**
9. **Trends: ride in Phase 2 (day 3–7), with a niche angle, within 48–72 h of emergence; a sound with >500k videos is late.** **[BLOG/ANALYST]**
10. **Original, native, captioned, clean export.** Watermarks, reposts, engagement bait and identical cross-posts are actively demoted. **[PLATFORM]**

---

## 1. What makes a short video get views and reach in 2026

### 1.1 The common loop: seed → test → expand (or stop)

All three platforms run the same loop, described in near-identical words by their own staff and by independent guides:

> Show a new video to a small, relevant test audience → measure whether they watch instead of swiping/skipping, how much they finish, and whether they share/save → expand to larger, similar audiences in waves only while the response holds → stop when it drops. **[PLATFORM]**

- **YouTube Shorts:** Product lead Todd Sherman (Creator Insider, Aug 2023, summarised Jan 2025 on YouTube Blog): "the audience is the algorithm" — YouTube finds people who may enjoy the Short; reach grows or tapers by their response. Distribution expands in waves. **[PLATFORM]** YouTube does **not** publish batch size or thresholds. **[PLATFORM — by omission, noted in Fliki/Revid guides]**
- **TikTok:** Seed usually reported as 200–500 viewers in the first 1–3 h **[BLOG/ANALYST — Sendible, Hootsuite synthesis; TikTok does not publish the number]**. Late-2025 shift reported by several 2026 guides: **follower-first testing** — followers see it first, then non-followers if they respond. TikTok has **not confirmed** this; treat as creator-observed, not platform fact. **[CREATOR/BLOG, UNCONFIRMED]**
- **Instagram Reels:** Two-stage: small initial sample of **non-followers**; if they watch through, replay or DM-share, distribution expands. **[BLOG synthesis of Mosseri; PLATFORM-adjacent]** First 30–60 min is the critical test window in most guides — again, not a platform-published window. **[BLOG]**
- **Instagram, Sep–Oct 2026:** Mosseri set out four ranking principles: originality, recency, giving new/smaller creators a chance by testing with non-followers, and bigger/better models; Meta said ~45% of recommended Reels were under a day old (Oct 2026 earnings call); Reels ranking now looks at **sequences** of Reels, not each one alone. **[PLATFORM, via Naspen summary of Mosseri/Meta]**

**Decision rule:** *When a video is new, optimise for the seed audience, not the eventual audience — the first ~200–500 strangers / the first hour decide whether it ever reaches the second wave. Judge a flop on seed response (swipe/skip + 3-s hold), not on total views.*

### 1.2 Ranking signals — platform by platform

| Platform | #1 signal(s) | Next tier | Weakest / misleading |
|---|---|---|---|
| **Instagram Reels** | Watch time / completion + replay **[PLATFORM — Mosseri, Jan 2025]** | **Sends per reach (DM shares)** — "slightly more" for non-followers; likes per reach slightly more for followers **[PLATFORM]**; saves **[PLATFORM/BLOG]** | Likes alone; raw like count (rate per reach matters) |
| **YouTube Shorts** | **Viewed vs swiped away** ("How many chose to view" in Studio) **[PLATFORM]**; average view duration + average % viewed **[PLATFORM]** | Satisfaction: likes/dislikes, post-watch surveys, "Not interested" **[PLATFORM]**; watch history / topic interest **[PLATFORM]** | Headline view count since 31 Mar 2025 (counts every play/replay, no minimum) — use **engaged views** for money/quality **[PLATFORM]** |
| **TikTok** | Watch time / completion + rewatch **[PLATFORM — TikTok docs: user interactions highest weight]** | Shares, then saves, then substantive comments **[BLOG consensus; TikTok publishes no order]** | Likes (lowest-effort); follower count (little influence) **[PLATFORM/BLOG]** |

**Weights — what is real vs invented:**
- Mosseri (Jan 2025, via Social Media Today / Buffer / Later summaries): top 3 are **watch time, likes per reach, sends per reach**. That is platform-stated. **[PLATFORM]**
- "DM sends carry 3–5× the weight of likes" and "a Reel with 100 shares outperforms 1,000 likes" are **analyst extrapolations** of Mosseri, repeated in SocialPilot/DataSlayer guides. Do **not** encode as a literal multiplier; encode as *sends ≫ likes for non-follower reach*. **[BLOG, ESTIMATE]**
- TikTok "completion must be ~70%" / "watch time = 40–50% of weight" appears in GitHub SOPs and Sendible-type guides. TikTok's own recommendation page says it **predicts likelihood of watch/like/comment/share/skip and combines them into one score, and publishes no weights** (Bannerflow, Nov 2026, correctly warns this). Encode as *aim for the highest completion you can, not a 70% gate*. **[BLOG, UNCONFIRMED — contradicted by platform silence]**
- YouTube: Sherman calls viewed-vs-swiped-away "a great metric" and advises comparing a Short against ~10 of your own Shorts — if swipe-away is much higher, the hook missed. No platform threshold is published. **[PLATFORM/CREATOR]**

**Watch time vs completion — the nuance the engine must encode:**
- A 15-s video watched to completion beats a 60-s video abandoned at 5 s on TikTok and Shorts, even though the 60-s video produced more absolute seconds. Completion is treated as a pass/fail filter in most 2026 guides; total watch time matters second. **[BENCHMARK/BLOG — Miru, SyncStudio]**
- On Shorts, a 20-s Short watched to the end beats a 3-min Short quit at 8 s. **[PLATFORM/BLOG — Metricool]**
- **But:** longer videos that *hold* attention can earn more reach than short clips people swipe from (TikTok 2026 guides, Eclincher). Retention matters more than length. And Shorts uniquely rewards **session watch time** — a Short that leads a viewer to watch more of your content. **[BLOG]**
- **Replay / loop:** Replays are a strong quality signal on Reels and Shorts (a 15-s Reel watched 3× outranks a 60-s Reel watched once — DataSlayer). Design for >100% average view duration where the format allows (see §2.5). **[BLOG/CREATOR]**

### 1.3 Follower vs non-follower reach

- **Reels is the only Instagram surface designed primarily for non-followers.** Feed/Stories are connected (followers); Reels/Explore are unconnected. **[PLATFORM]**
- **Shorts:** median Short got **4.94× its channel's subscriber count** in views (Virlo scan of 10,827 Shorts, 13–31 Oct 2026). Most views come from non-subscribers. **[BENCHMARK]** Metricool 2026 study (799,718 videos, 71,177 accounts): **>60% of all organic YouTube views now come from the Shorts feed**; average Shorts watch time ~16 s. **[BENCHMARK]**
- **TikTok:** interest graph, not social graph — "built to surface the best content to the right people regardless of who made it" (Hootsuite/Eclincher synthesis of TikTok docs). A zero-follower account can reach millions; an established account can stall. **[PLATFORM/BLOG]**
- **Small-account paradox (Socialinsider, Aug 2026, 69M videos Jan 2025–Jul 2026):** accounts <5,000 followers averaged **15,160 views per Short vs 625 per Reel vs 350 per TikTok**. Shorts gives the smallest accounts the biggest test; TikTok gives the biggest breakout tail (see §4). Do not read this as "Shorts is always best" — it is a *test-size* advantage, not an engagement advantage. **[BENCHMARK]**
- **Trial Reels as a follower/non-follower bypass:** Launched Dec 2024. Trial = shown **only to non-followers**, not on profile/feed; insights after ~24 h; auto-share to followers if it performs well within **72 h**; eligibility: public account, **200+ followers (pro) / 1,000+ (personal)**. Mosseri: trial reels "bypass the entire connected ranking system and just go straight to the unconnected recommendations." Buffer's author used them to pivot niche (fitness → remote work) and ~tripled following to 13k; trials typically top out ~200 views vs 2,000–40,000 for regular Reels — **compare trials only with trials, change one variable at a time**. **[PLATFORM via Buffer — opened and verified 2026-12-06: https://buffer.com/resources/instagram-trial-reels/ ]**

### 1.4 Scale / benchmark context (for calibrating the engine, not for ranking)

Socialinsider cross-platform study, Aug 2026, 69M videos (opened/verified): average engagement rate (by followers) **TikTok 2.60% (down from 3.70% in 2025), Reels 0.45%, Shorts 0.30%**; average comments/video **50 / 20 / 10**. Shorts: ~2B monthly logged-in users, ~200B views/day (YouTube, Aug 2026). TikTok ad audience 1.59B; Instagram 1.74B. **[BENCHMARK/PLATFORM]**  
**Warning:** formulas differ across vendors (by followers vs by views; TikTok counts shares, Reels/Shorts often do not). A 2.60% TikTok rate is not directly comparable to a 0.45% Reels rate. The engine should use **within-platform, within-niche** baselines only. **[BENCHMARK — Hexwave/Kinovela methodology notes]**

ContHunt first-party benchmark, 23 Nov 2026, n=1,500 public clips (500/platform, 5 niches): median like-to-view **Reels 5.20%, TikTok 4.85%, Shorts 1.77%**; TikTok p90 views 202,504 (71.9× median skew) vs Reels 78,858, Shorts 29,277 — TikTok has the widest breakout tail. **[BENCHMARK]**

---

## 2. Audience psychology: attention, hooks, retention, loops, sound

### 2.1 How fast the decision is — and what the brain is doing

- **Decision window:** 1.7 s TikTok, 1.4 s Reels, 2.3 s Shorts (platform data "confirmed in 2025", cited in Dev.to hook-engineering analysis — treat as directional, single-source). More conservative, better-sourced framing: **0.3–3 s swipe decision**, with >70% deciding within 3 s (synthesis in GitHub engagement-psychology skill, citing eye-tracking + platform retention data). **[CREATOR/BLOG, DIRECTIONAL]**
- **MIT, Potter et al.: brain can identify an image seen for as little as 13 ms.** That is why the *first frame* — not the first sentence — does the work. **[ACADEMIC]**
- **First 400 ms pre-screen (VidCognition synthesis of neuroscience):** visual cortex scans for low-level salience (movement, contrast, faces, novelty). If nothing triggers, the thumb moves before conscious thought. After that, the salience network (anterior cingulate / insula) must flag the video as *relevant to me* — that is the open loop's job. **[BLOG synthesis of ACADEMIC — use as mechanism, not as a proven 400-ms rule for Shorts]**
- **Gloria Mark, UC Irvine:** average time on one screen before switching: ~2.5 min (2004) → ~75 s → **~47 s** in recent work; ~half of interruptions are self-interruptions. A feed of 15–60 s clips is a self-interruption machine. **[ACADEMIC]**
- **Nguyen et al., 2025, *Psychological Bulletin* — meta-analysis of 71 studies, 98,299 people:** heavier short-form use correlates with poorer cognition overall (r = –.34), inhibitory control (r = –.41), attention (r = –.38), stress/anxiety (r ≈ –.33). **Correlational, mostly cross-sectional/self-report — it does not prove videos cause the drop.** For the engine, the usable inference is *the audience arrives with fragmented attention and a trained expectation of novelty every few seconds; do not fight that, design for it*. **[ACADEMIC]**
- **Chiossi et al., CHI 2023 (n=60, lab experiment):** a TikTok break caused an **~40% drop in noticing a cue for a planned task**, vs no effect after Twitter, YouTube or rest. Authors point to rapid context-switching, not engagement per se. Implication: *within a video, rapid context-switching without a through-line hurts memory; with a through-line (one question, one payoff) it sustains it*. **[ACADEMIC]**

**Decision rule:** *When in doubt, assume the viewer has already decided by second 1. Put the most salient visual + the payoff promise in frame 0; put explanation in seconds 3+.*

### 2.2 Curiosity gaps and open loops — the core mechanism

- **Loewenstein (1994), information-gap theory [ACADEMIC]:** curiosity is an aversive drive state — a felt gap between what you know and what you want to know, like hunger/thirst. It follows an **inverted-U vs prior knowledge**: zero context = no gap (viewer cannot care); near-full knowledge = gap too small. **You must supply enough context to make the gap visible before exploiting it.** Inducers: a posed question, a sequence with anticipated but unknown resolution, expectation violation, information others possess, challenged prior beliefs.
- **Zeigarnik (1927) [ACADEMIC, classic]:** interrupted/incomplete tasks are recalled far better than completed ones (~90% in original experiments). Unresolved questions occupy working memory and create tension until resolved. **Popular retellings overstate the exact %; the mechanism (open loops hold attention) is the usable part.**
- **Loop craft (synthesis across PrePublish, Loop Ladder, curiosity literature — CREATOR/ANALYST):** one gap holds pull ~3–4 min; past ~5 min without partial resolution, curiosity curdles into frustration; **max 2 concurrent open loops** (more overloads working memory); close a micro-loop every 10–15 s (a number, a reveal, a partial answer) while opening the next; close the main loop in the final 20%; **every loop must close inside the video** — an unpaid loop reads as betrayal and carries to the next video. For <60 s, **one strong loop is enough**.
- **Clickbait vs curiosity:** the line is payoff. A hook that promises more than the video delivers produces a retention cliff after the bait, and platforms cap accounts that pattern (PrePublish/creator synthesis). **[CREATOR]**

**Decision rules:**
- *When the topic is unfamiliar, do NOT open with a pure mystery ("You won't believe…"). First give 1 line of context that makes the gap legible, then open it.*
- *When the video is >30 s, schedule a micro-payoff every 10–15 s; when it is <15 s, keep exactly one loop and close it at the end.*
- *When you open a loop, write its closing line before filming (Hoyos plans her last line first — see §5).*

### 2.3 Hook structures that work (named, with sources)

**Five archetypes (Dev.to analysis of 847 viral Shorts, 2026 — CREATOR, small-sample, treat as taxonomy not proof):** curiosity gap (68% first-3-s retention, most reliable), pattern interrupt, relatable pain, bold claim / shock, visual shock. Hooks combining curiosity gap + visual disruption: +47% retention vs one mechanism alone (same source — single-author dataset, directional).

**Hoyos — Shock → Intrigue → Satisfy, in 1 second [CREATOR, via PLATFORM blog — verified]:**
> "I really do think you have one second to hook someone, especially on Shorts." — Jenny Hoyos, YouTube Blog, 28 Jan 2025, in conversation with Shorts product lead Todd Sherman. https://blog.youtube/creator-and-artist-stories/youtube-shorts-deep-dive/
> Shock = visual/audio interrupt; Intrigue = one-line setup withholding the answer; Satisfy = implied promise the rest will deliver. And: "a good hook should be so clear that viewers understand the video even on mute." Thumbnails are *not* important for Shorts discovery ("99.9% of views are coming from the Shorts feed") — they matter for branding. **[PLATFORM/CREATOR]**

**Hoyos — alternative framing (same conversation, via Azelify/TinyMediaLab synthesis):** start **mid-moment** (no announced hook), then clear expectation (1–3 s), tension, payoff, end the moment the payoff lands. Order matters: shock first, expectation second, reason to stay third. Explaining before intriguing gives the answer before the question — viewer swipes. **[CREATOR]**

**Foreshadow the ending (Hoyos, via vidIQ Dec 2023):** open on a moment from the *end*, rewind, withhold the payoff until the end — e.g. giving grandma a $5 Christmas present, showing her reaction, not revealing the gift until the end. **[CREATOR]**

**But/So chaining (South Park / Trey Parker & Matt Stone, popularised for Shorts by Hoyos and others):** every beat connected by *but* or *so*, never *and then*. Each *but* raises stakes; each *so* makes a consequence visible. **[CREATOR]**

**Paddy Galloway — Click-to-unpause (LinkedIn, Mar 2026, via viral-hook-patterns synthesis):** thumbnail / first frame captures a **mid-action moment the brain wants to resolve by clicking** — "click to unpause". Posed shot, neutral expression, completed action = dead. Eyes-at-camera-while-smiling is the universal signal of a *closed* loop — avoid it in the opening frame. **[CREATOR]**

**Retention benchmarks to encode as targets (not laws):**
- Shorts: hold **>80% through first 3 s**; swipe-away **10–30% healthy, >40% = hook problem**; average % viewed **<50% = structural problem** (WaveVision synthesis of YouTube benchmarks). **[BLOG]**
- Reels <15 s: good ≥65%, strong ≥75%; comedy/entertainment >70%, education ~50% (same source). **[BLOG]**
- Galloway analysis of 3.3B Shorts views (2023, via synthesis): best Shorts hold **70–90% from swiping away**; below 70% viewed-vs-swiped = burial. **[CREATOR, dated]**
- Practitioner synthesis (YapCut, Jul 2026): ~70% retention at 3 s, 60% at 15 s, 50% at 30 s signals wide-distribution potential; Hoyos targets **90%+ overall**. TikTok for Business: **63% of highest-CTR videos hook inside first 3 s**. **[CREATOR/BLOG]**
- Strong hooks hold 80–90% past 3 s; weak hooks 30–40%; below ~60% 3-s retention, minimal distribution (engagement-psychology skill synthesis). **[CREATOR, DIRECTIONAL]**

**Decision rule:** *When 3-s hold <60% or swipe-away >40%, fix only the opening (frame 0 + first line + on-screen text) — do not reshoot the middle. When the curve is a steady slope with no cliff, the hook worked and the middle is slow — add a micro-payoff / pattern interrupt at the drop second.*

### 2.4 Retention curves and where viewers drop off

- **Shape:** steepest drop is in the first 3 s, then a steady slope; **55%+ of total drop-off happens in the first minute** (Retention Rabbit 2025 benchmark, 75+ niches, Q1 2024–Q1 2025: average video retains 23.7%; only 1 in 6 exceeds 50%). **[BENCHMARK — long-form-biased sample, use shape not absolute %]**
- **MrBeast leaked production memo (authenticated by 2 former producers per Passionfruit, Aug 2024):** 3 KPIs — CTR, Average View Duration, Average View Percentage; **first minute is where retention is "won or lost"**; deliberate re-engagement beats around the 3-min mark when fatigue sets in. **[CREATOR, leaked internal doc]**
- **Galloway:** first 7 s must confirm the packaging promise; introduce a **new curiosity loop within the first 30 s** — do not just explain the first 30 s. **[CREATOR]**
- **George Blackman (scripted for Ali Abdaal, 3M+ subs):** every segment = setup → tension → payoff, with mini-payoffs every 60–90 s. **[CREATOR, via YapCut synthesis]**

### 2.5 Loopability

- **Seamless loop = final frame flows into first frame** so autoplay replay feels continuous. Three layers must match: **visual** (framing, motion direction, light), **audio** (music trimmed to whole bars, no click/gap), **narrative** (sentence split across end/start). Types: motion-match, sentence-split, process loop, reverse loop, cross-fade. **[CREATOR/BLOG — https://webiano.digital/knowledge-base/creator-economy/short-form-video/seamless-loop/ ; https://easyreels.io/blog/seamless-loop-reel ]**
- **Why it works:** a viewer who has not noticed the restart keeps watching; some watch several times trying to find the join. A 10-s clip can push **>100% average view duration**; loop-engineering sources claim **120–150%** is the "golden ticket" — that range is **creator lore, not platform data**; encode the direction (design for rewatch), not the number. **[CREATOR]**
- **Sentence-split formula (Loop Engineering):** opening = second half of a sentence ("…is the single biggest mistake junior developers make…"), ending = first half ("And running your container as root…") — on loop it reads as one sentence; viewer listens ~4 s before noticing the seam. **[CREATOR]**
- **When NOT to loop:** story with a clear ending, tutorial where the payoff is a conclusion, or any video where a visible restart would feel like a trick. A loop that is *noticed* as a trick reads as manipulation. Also: YouTube counts a Shorts view on every play/replay since Mar 2025, so loops inflate the headline view count — judge loops on **engaged views / % viewed**, not views. **[PLATFORM/CREATOR]**

**Decision rule:** *When the video is ≤15 s and the idea is a single tip / satisfying process / visual gag, build a seamless loop (match end to start, split one sentence, trim music to bars). When the video is a story or tutorial, end cleanly at the payoff — do not force a loop.*

### 2.6 Sound-on vs sound-off

- **The 85% figure is outdated and misquoted.** Digiday (2016): publishers reported **up to 85% of Facebook video views played without sound**. It was publisher-reported, Facebook-only, 2016. **[BLOG, with correction — Zoya/Zella]**
- **Meta (2024): >75% of Instagram Reels views are sound-on.** The direction has reversed on Reels. **[PLATFORM, via Zoya]**
- **Verizon Media / Publicis, Apr 2019, n=5,616 US adults:** **69% watch with sound off in public, 25% even in private; 80% say they are more likely to finish a video with captions** — that 80% is **self-reported intent, not measured completion**. **[ACADEMIC-adjacent survey]**
- **Measured lifts from captions:** Facebook internal tests: captioned ads **+12% view time** on average; Discovery Digital Networks / 3Play Media controlled study (334 videos, 8 channels): **+7.32% lifetime views, +13.48% in first 14 days**; Verizon/Publicis also reported +8% ad recall, +10% ad memory with captions. The "40% more watch time" headline is the **upper end of a 7–40% range**, not the typical case. **[BENCHMARK/PLATFORM tests, via Zella/QuickReel/AudioSRT]**
- **Implication for the engine:** captions are **insurance + accessibility + machine-readable topic signal** (platforms read on-screen text/captions to categorise content — Hootsuite on TikTok SEO), not a replacement for good audio. Design **sound-on-first for Reels (music/voice matters), mute-legible-first for TikTok/Shorts in public contexts** — i.e. always burn in captions, but do not assume the viewer is muted. **[SYNTHESIS]**

---

## 3. Framing and editing for engagement

### 3.1 Shot composition

- **9:16 vertical, fill the frame.** Close-ups beat wide shots on small screens — a wide establishing shot before the payoff is a classic drop-off cause (SocialHunt hook guide). Start tight, go wide only to show scale/transformation. **[CREATOR]**
- **Faces:** humans are drawn to faces, eye contact and expressive emotion (YouTube Creator Playbook, cited in Salesforce/Tuts+ thumbnail guides; the same mechanism applies to the first frame of a Short, where the "thumbnail" *is* the first frame). Face 30–50% of frame, eyes visible, direct eye contact, exaggerated-but-genuine emotion (shock > curiosity > joy > frustration) — but see Galloway's warning: a *smiling, posed* face in the opening closes the loop; a **mid-action, mid-conversation** face opens it. **[CREATOR/BLOG — thumbnail lore, weaker evidence for Shorts first frames; flag as such]**
- **Rule of thirds / Z-pattern / contrast / negative space** are standard composition guidance (Verts/Tuts+). No short-form-specific controlled study was found proving a lift from rule-of-thirds alone — encode as *hygiene, not a lever*. **[BLOG, WEAK EVIDENCE]**
- **Colour / visual style:** bright, high-contrast, saturated images pop in a feed; yellow backgrounds are claimed to lift CTR in thumbnail lore (Salesforce: "yellow gets higher CTR because M+L cones fire" — **folk neuroscience, not a study**). No credible 2026 short-form study was found isolating colour grade as a causal lift. What *is* supported: **consistency** — a recognisable grade/style per channel aids recognition in a feed, and **congruence** (grade matches emotion/topic). Encode colour as *brand consistency + contrast for legibility*, not "use yellow/red". **[BLOG, WEAK — flag in engine]**
- **Movement in frame 0:** the first frame should contain motion or implied motion (action shot, hand reaching, object mid-fall) — implied motion rouses curiosity. Static talking head with no movement in second 0 is the highest-risk opening. **[CREATOR]**

### 3.2 Pacing / cut cadence

- **The 1.4-second rule is folklore.** It "came out of MrBeast-era YouTube, migrated to Reels, and now lives rent-free in every junior editor's head. It's mostly right. It's also wrong in some very specific places" (Libi/Nage Labs, 2026). **[CREATOR/ANALYST — https://libi.nagellabs.com/blog/cut-every-1-4-seconds-pacing-science-folklore ]**
- **What correlates:** OpusClip analysis of TikTok retention: pattern interrupts **~every 4 s → 58% retention vs 41% for static talking heads** of same length. Not 1.4 s — 4 s. **[BENCHMARK, vendor]**
- **Format-specific working numbers (Libi, practitioner):** direct-response ads 0.8–1.5 s avg shot; explainer/educational 2–3 s talking head, 1 s during "wait there's more" beats; storytime needs breath; ASMR/slow sells (e.g. $80 serum) 4–6 s shots; demo/transformation — **do not cut away, the viewer stays because nothing cuts away**. **[CREATOR]**
- **Measured style dials (StoryCut, Nov 2026, measured frame-by-frame across auto-edit tools):** calm styles zoom 1–3×/min by 4–15%, energetic ~6×/min by 12–25%; SFX 1–4/min, ~10–15 dB under voice; music 20–26 dB under voice while speaking; pauses cut at 0.35 s (tight) / 0.5 s / 0.8 s (natural). Their own Auto Edit had been ~10 zooms/min with SFX 3 dB under voice — creators called it overproduced. **Lesson: more dials ≠ more retention; restraint is a style.** **[BENCHMARK, vendor-measured]**
- **MrBeast memo:** cuts-per-second is not a target; it is downstream of hook + re-engagement beats. **[CREATOR]**

**Decision rules:**
- *When the format is talking-head / direct-response, cut on idea boundaries, remove breaths/pauses >0.5 s, add a visual change every ~4 s.*
- *When the format is storytime, transformation, ASMR or beauty demo, hold shots 4–6 s+ and let the process be the pacing — fast cuts will tank it.*
- *When in doubt, cut when the viewer would otherwise leave (a new idea, a new visual, a payoff), not on a timer.*

### 3.3 Captions and on-screen text

- **Hormozi style, measured frame-by-frame (PandaStudio, Jul 2026, 3 Shorts, 13-video study):** 1–4 words/screen, **median 3**, whole group swaps at once (no karaoke), new group every **0.8–1.0 s**, mixed-case white bold geometric sans, heavy drop shadow, **no background box, no emoji**, emphasis by **extra-bold weight on the operative word only** (never colour/karaoke), position 48–66% down frame (over chest), other voices in italic/yellow (#FFEB00). Zero b-roll, zero memes, ~100% face time, speech starts at 0.0 s, caption on from frame one. Idea density: **12 aphorisms in 52.8 s = a payoff every 4.2 s**. **[CREATOR, measured — https://www.writepanda.ai/blog/hormozi-style-shorts-editing/ ]**
- **General caption hygiene (multiple guides):** 5–7 words max per frame for Reels text (Edurev synthesis), large bold ≥60pt, centre-third (avoids UI overlap), high contrast. **[BLOG]**
- **Captions as SEO:** TikTok/Instagram read captions, voiceover and on-screen text to categorise content and surface it in search (Hootsuite 2026). Put the topic keywords in the first line of on-screen text, not only in the caption field. **[PLATFORM/BLOG]**

**Decision rule:** *When the video is talking-head, use Hormozi-spec captions (3 words/screen, 0.8–1 s swap, weight-only emphasis) — it synchronises reading pace to speaking pace for muted viewers. When the video is visual/process, use fewer, larger words (≤5) that label the payoff, not a transcript.*

### 3.4 Music and sound selection, beat-sync

- **Systematic review, Mar 2026, 32 studies (Int. J. Scientific & Research Publications):** background music influences sharing through **4 pathways**: (1) high emotional arousal → need for social expression; (2) **audio-visual congruence** → narrative immersion / processing fluency; (3) social capital of familiar/trending sounds → in-group participation; (4) **metadata signal for the algorithm** → reach → visibility-sharing feedback loop. Effectiveness is moderated by cultural context, audience fatigue and over-saturation of a sound. **[ACADEMIC — systematic review]**
- **Trending audio lift claims:** "videos with trending audio see 2.5× more views and 66% higher engagement" (Outframe/Kendall Rose, via Mandy) — **vendor claim, single-source, do not encode as a multiplier**. TikTok's own research: **84% of 2024 Billboard Global 200 songs first went viral on TikTok** — the platform *makes* hits, it does not just ride them. **[BLOG/PLATFORM]**
- **Beat-sync (creator consensus):** cut transitions / zooms / text reveals **on the beat**; trim music to whole bars (4/8 bars) so the loop does not skip; keep voice at 100%, trending track at **5–10%** under voiceover (SaveTTok guide) — or 20–26 dB under voice (StoryCut measured). **[CREATOR]**
- **Original audio:** creating your own sound can start a trend; using a trending sound puts you on that sound's discovery page. Balance: trending sound as *background* (5–10%) + your voice as foreground preserves identity. **[CREATOR]**

**Decision rules:**
- *When the goal is reach, use a rising (not peaked) trending sound as a low-volume bed under a clear voiceover — congruence first (does the sound's emotion match the video's emotion?), trend second.*
- *When the goal is saves/shares for a tutorial, use original / neutral music — a trending sound that clashes with the content hurts fluency more than it helps discovery.*
- *When cutting, land every major transition on a beat; when looping, end on a bar line.*

### 3.5 Storytelling structures — Hook-Value-Solution-CTA and alternatives

| Structure | Beats | Best for | Psychology |
|---|---|---|---|
| **Hook → Value → CTA** (aka Hook-Value-Solution-CTA) | 0–3 s hook; 3–8 s bridge/setup; 8–50 s value (one idea); final 5–7 s CTA | Education, tutorials, lead-gen, B2B | Reciprocity: value given → compliance with one ask **[BLOG/CREATOR]** |
| **Hook → Hold → Act** (TikTok Creator Academy) | Open with payoff, change something on screen every few s, end with one specific ask | TikTok ads / creator clips | Same, platform's own simplification **[PLATFORM]** |
| **Mini 3-act** | Setup 1–3 s → Tension 4–25 s → Resolution 26–30 s | Story, skit, transformation | Narrative transportation, need for closure **[BLOG]** |
| **Hoyos 4-beat** | Question → visible progress → real obstacle → repay opening | Story-driven Shorts | Open loop + obstacle = stakes **[CREATOR]** |
| **Before → After → Bridge** | Problem state → ideal state → solution | Product demo, testimonial | Cognitive dissonance, hope, visual proof **[BLOG]** |
| **Problem → Agitate → Solve** | Identify pain → amplify pain → relief | Direct response / persuasive | Loss aversion **[BLOG]** |
| **But/So chaining** | Every beat *but/so*, never *and then* | Any narrative | Stakes + consequence **[CREATOR]** |

**CTA rules (Scale4Presence / KometMedia, 2026):** **one CTA per video**, in the final seconds, feeling like a natural continuation — not an afterthought. "Follow for part 2" only works if part 2 is a real open loop. Generic "like and subscribe" is the weakest CTA; a specific ask ("save this for your next workout", "send this to the friend who…", "comment X if…") outperforms it — and the *send* CTA directly serves the strongest ranking signal. **[CREATOR/BLOG]**

**Decision rule:** *When the goal is saves, use Hook-Value-CTA with a dense, reference-worthy value section. When the goal is shares, use a story (Hoyos 4-beat or Before-After-Bridge) ending on a high-arousal emotion. When the goal is follows, end on an open loop for a series — and actually post part 2.*

### 3.6 Length sweet spots — per platform and genre

**Virlo, 19 Nov 2026, 70,787 videos (38,872 TikTok + 31,915 Reels, 1 Oct–5 Nov 2026), views vs *similar* videos (same follower band, same age) — opened/verified [BENCHMARK]:**

| Length | TikTok | Reels |
|---|---|---|
| <15 s | **1.40×** (median 29,278) | 1.02× |
| 15–30 s | 1.03× | 0.99× |
| 30–60 s | **0.82× (worst)** | 0.90× |
| 1–3 min | 0.88× | 0.97× |
| >3 min | 0.99× | 0.65× |

- <15 s won in **every follower band** on TikTok (1.31×–2.22×); 30–60 s was at/near bottom in every band. Reels: length made little difference below 90 s (matches Buffer 2026 study of 2.7M Reels). **[BENCHMARK]**
- **Niche exceptions (TikTok, 24 niches):** <15 s won in 14/24. **1–3 min won** in real estate, education, pets, home & garden. **15–30 s won** in fitness, news & politics (**4.12×** vs 1–3 min — the largest niche lift in the table), cars (30–60 s, 1.49×), art & design. Finance <15 s **1.56×**, business & career <15 s **1.86×**, beauty <15 s **1.86×**, sports <15 s **1.61×**, health <15 s 1.26×, food <15 s 1.13×, travel <15 s 1.27×, entertainment **1–3 min 1.34×**, tech & gadgets >3 min 1.07× (weakest: <15 s). **[BENCHMARK — https://virlo.ai/data/how-long-should-a-tiktok-be ]**
- **YouTube Shorts:** cap is 3 min (since Oct 2024); 30–55 s is the working range most clip channels report for best watch-time-to-view ratio; >60 s without exceptional retention costs distribution (AutoClip). Virlo Shorts scan: <15 s 1.08× vs 30–60 s 0.96×; clip compilation format 1.88×, talking-head 0.95×. **[BENCHMARK/CREATOR]**
- **Health-check floors (AutoClip, 2026):** <30 s should finish **>65%**, 30–60 s **>50%**, 60–90 s **>40%**. Below those, shorten or re-cut — do not post more. **[CREATOR]**
- **Monetisation vs growth trade-off:** TikTok Creator Rewards / payouts require ≥60 s; Shorts Partner Program needs 10M engaged views/90 days. If payouts matter, cut to the floor (60–90 s); if growth matters, cut short. **[PLATFORM/BLOG]**

**Decision rules (encode as defaults, override by niche):**
- *Finance / business / beauty / sports / health / food / travel on TikTok → <15 s, one idea.*
- *Education / real estate / pets / home-garden on TikTok → 1–3 min walkthrough/story, with micro-payoffs every 10–15 s.*
- *Fitness / news on TikTok → 15–30 s.*
- *Reels → length is free: use whatever the idea needs up to 3 min (but >3 min = 0.65×).*
- *Shorts → 15–35 s viral, 35–60 s educational; never pad to fill a length.*

---

## 4. Audience tastes, niches, trends, seasonality

### 4.1 How tastes differ by niche

Use Virlo niche-length table (§3.6) as the primary quantitative niche signal, plus ContHunt (Nov 2026, n=1,500):

- **Tech & AI:** lowest TikTok like-to-view (3.70% median) but **highest share-to-view (0.42%, 3× fitness)** and highest Shorts comment-to-view (0.66%). Tech viewers **share and comment instead of double-tapping** — optimise Tech for *shares* (practical value, "send this to…") and *comments* (a debatable claim), not likes. **[BENCHMARK]**
- **Fitness & Wellness:** share-to-view 0.14% (lowest in ContHunt) — fitness is consumed, not passed on, unless it is a transformation / before-after. Use Before-After-Bridge, not tips lists. **[BENCHMARK]**
- **Finance:** <15 s wins (1.56×); audience wants one aphorism / one number, fast (Hormozi density). Longer finance (1–3 min, the most common length in the niche) underperforms — the niche's *habit* is wrong. **[BENCHMARK]**
- **Education:** 1–3 min wins on TikTok (1.28× vs 30–60 s); retention benchmark ~50% (vs >70% comedy). Education viewers tolerate length *if* the hook promises a specific answer and micro-payoffs arrive. **[BENCHMARK/BLOG]**
- **Comedy / entertainment:** >70% retention on short videos is normal; 1–3 min entertainment won on TikTok (1.34×) — a full joke/story needs room. **[BENCHMARK/BLOG]**
- **Food, travel, beauty:** <15 s, visual-first, process/transformation. Beauty: slow sell, 4–6 s shots (see §3.2). **[BENCHMARK/CREATOR]**
- **Motivation / cinematic:** story + high-arousal ending; loopable quote cards underperform vs a real moment re-told with stakes (Azelify synthesis of Hoyos/Galloway). **[CREATOR]**
- **General rule:** do not copy a niche's *most common* length — Virlo's "lift" is vs the niche's most common length, and in finance/business/beauty the most common length is the *losing* one. **[BENCHMARK]**

**Engagement-style by platform (for theme blending):** TikTok = conversational (50 comments/video avg), Reels = save/share-led, Shorts = reach-led / teaser for long-form. A theme that works on TikTok (debate, duet, stitch) may flop on Reels where the audience expects a finished, saveable asset. **[BENCHMARK]**

### 4.2 Trend lifecycles — ride vs miss

| Trend type | Typical lifespan | Surfaces first | Best use |
|---|---|---|---|
| Sound / song | **5–14 days** | FYP, Commercial Music Library | Fast reach on existing footage |
| Format / edit | **3–8 weeks** | Top creators, saved videos | Repeatable series |
| Topic / theme | **1–6 months** | Search, hashtags | Content pillars, SEO |
| Challenge | **2–4 weeks** | Hashtag pages, ads library | Community, with brand-safety vetting |
| Commercial trend | 4–12 weeks | Creative Center Top Ads | Paid templates |

**[BLOG — WebTonic, 2026]**

- **Lifecycle phases (SocialZ, 2026):** Origin Day 1–3 (no name/hashtag) → **Acceleration Day 3–7 (highest-leverage window)** → Peak Saturation Day 7–14 (hashtags, millions of views, fatigue) → Decline Day 14+ (algorithm deprioritises). **[BLOG]**
- **Most trends peak within 7–10 days of breaking** (SocialPilot, Dec 2026); many micro-trends peak/flame out **within 48 h** (OneStream 2026, via SocialHunt). Sound trends 5–14 days; cultural moments (film, awards) 2–3 weeks. **[BLOG]**
- **72-hour velocity test (SocialHunt, 2026):** log at Hour 0 (sound/format, post count, top-5 views last 24 h, niche creator count) → Hour 24 → Hour 72. **Go only if posts/day AND views/post both rise at 24 h and 72 h.** Skip if post count rises but views/post flat, or Creative Center line flattens, or hashtag returns mostly paid ads. **[BLOG]**
- **Three-scroll rule:** same sound/format 3+ times in one scroll session = trend forming; save it immediately. Use a dedicated research account following diverse creators. **[BLOG]**
- **Late signals:** sound already >~500,000 videos = late unless angle is genuinely differentiated; big brand accounts already on it = late; Creative Center line flattening = peak passed. Look for **slope, not size**. **[BLOG]**
- **Discovery stack (WebTonic):** 4 layers, ~30 min/week — (1) in-app FYP/search/sound pages (earliest, ~0 lag, finds sounds 2–5 days before ranked lists), (2) TikTok Creative Center (ranked, 2–5 day lag, filter by country/industry/business-use), (3) Top Ads library (1–3 week lag), (4) off-platform (Reddit, Google Trends, X — trends often start there a day+ before TikTok). **[BLOG]**
- **Riding vs missing:** ride a trend only if (a) format fit is clear, (b) you can publish within 48–72 h, (c) your niche angle is specific ("the brands that win aren't the fastest, they're the most specific" — SocialPilot). A late, generic copy underperforms your own baseline. **[BLOG]**

**Decision rules:**
- *When a sound appears 3× in one session and has <500k videos and rising views/post at 24 h → film within 24 h, with a niche-specific twist.*
- *When a format is 3–8 weeks old → build a repeatable series, not a one-off.*
- *When a topic is 1–6 months old → make it a pillar, not a trend-jack.*

### 4.3 Seasonal patterns through the year

- **YouTube seasonal topics (TrendReport, 14 Nov 2026, 3.9M videos since 2021): 2,382 topics are seasonal; Dec is peak for 490, Oct for 374; Sep–Dec hold 55.2% of topics and 2.7M videos.** Peak-month uploads: median topic **3.4×** an average month; 1,089 topics are in season for **one month only**. By month: Jan 172 (Happy New Year 5.8×), Feb 131 (Valentine's 9.0×), Mar 131 (Oscars 3.8×), Apr 141 (Easter 5.3×), May 118 (Mother's Day 2.7×), Jun 118 (Father's Day 10.1×), Jul 137 (Prime Day 9.1×), Aug 118 (Back to School 5.4×), Sep 226 (US Open 4.3×), Oct 374 (Halloween 7.4×; 90,199 Halloween videos), Nov 226 (Thanksgiving 9.5×), Dec 490 (Christmas 7.8×; 136,744 Christmas videos). Food & Drink has most seasonal topics (303), then Beauty (235), Home/DIY (235), Sports (230). **[BENCHMARK — https://trendreport.com/reports/the-youtube-year-what-rises-each-month/ ]**
- **Lead time is the lever:** publish seasonal content **4–6 weeks before the moment** (Halloween early Oct, gift guides before mid-Nov, year-in-review last week Dec); search demand builds before the date (Halloween costume searches start early Sep; gift-guide saves peak early–mid Nov, not Dec). Keep **70/30 evergreen-to-seasonal** split. **[BLOG — Biolinky]**
- **Q4 economics:** YouTube RPMs/CPMs typically **+30–50% Oct–Dec**; brands spending >$500k on holiday creator campaigns **>3× from 2025 to 2026**; attention per Black Friday–Cyber Monday post **fell 63% YoY** in 2026 — publish early when the crowd is thin. **[BLOG]**
- **Holidays, day-by-day (WaveVision, 2026):** post through Black Fri week; light/rest Christmas Eve–Day (family days, lower usage); **come back hard Dec 26–early Jan** — TikTok survey: **85% spend same or more time post-Christmas**; ad prices fall 22–35% in Jan after rising 5–35% Nov–Dec (2017 Tubefilter, dated — directional). Resolution mentions: ~845,000 (Meltwater), ~half on NYE/NYD; fitness goals peak NYE, money goals NYD. **[BLOG, mixed vintage]**
- **Shopping:** TikTok Shop: ~50% more US shoppers bought on Black Fri/Cyber Mon 2025 vs prior year (TikTok). **[PLATFORM]**

**Decision rule:** *When a seasonal moment is 4–6 weeks away, blend the seasonal theme with the niche's evergreen format (e.g. finance → "holiday budgeting in 15 s"); when it is <1 week away, only post if the angle is specific and the video is already shot — otherwise skip and bank the evergreen.*

---

## 5. What top professionals do differently from amateurs

| Creator / editor | Specific technique | Reasoning / evidence |
|---|---|---|
| **Jenny Hoyos** (12.4M subs, Shorts) | 1-s hook: shock → intrigue → satisfy; start mid-moment; foreshadow ending; plan last line first (one trailing second cost her 20–25 pts retention); 90%+ retention target; story = question → progress → obstacle → payoff; likes/comments/shares did **not** track views on her channel — swipe-away, retention, watch time did | The feed chooses the video; the viewer decides in 1 s; the ending is what the viewer remembers (peak-end) **[CREATOR, via YouTube Blog Jan 2025 + Creator Insider + TED]** |
| **MrBeast / Jimmy Donaldson** | Leaked 36-page memo: CTR + AVD + AVP as the only KPIs; first minute won/lost; front-load proof thumbnail promise is real; "crazy progression" (cover days 1–10 in the time an average creator covers day 1); re-engagement beats ~3 min; autoplay makes thumbnail less relevant than first 5 s (podcast clip, Aug 2026) | Retention is engineered, not hoped for; every second must earn the next **[CREATOR, leaked memo + Colin & Samir podcast]** |
| **Alex Hormozi** (team) | Measured spec §3.3: 3 words/screen, 0.8–1 s swap, weight-only emphasis, payoff every 4.2 s, zero b-roll, speech at 0.0 s | Idea density + synchronised reading pace = muted retention; restraint reads as confidence **[CREATOR, measured]** |
| **Paddy Galloway** (strategist for MrBeast, Ryan Trahan, Red Bull) | Scorecard: Idea 40% / Title+Thumbnail 30% / Retention 20% / Packaging 10%; spend ~30% of effort on ideation/packaging (small channels ~5%); write 30–40 titles, 3+ thumbnails; 3-act Hook-Journey-Payoff; Core/Casual/New fit (appeal to all 3 segments at once); click-to-unpause first frame | Packaging is 40–60% of success; a 20% title improvement can yield 100× views; outlier videos trace to idea/title/thumbnail, not production **[CREATOR]** |
| **Ryan Trahan** (via Galloway / YapCut) | Every clip = value delivery, progression, or disruption; everything else cut; personality-driven series (e.g. 50 States in 50 Days) | Spectacle is democratised; personality + progression holds a series **[CREATOR]** |
| **Colin & Samir** (podcast / YouTube, 1.6M subs) | Aug 2026: "Why MrBeast Can't Be Replicated / Why Spectacle Doesn't Work Anymore" — low-stakes stunts that worked in 2018 get ~5 views in 2026; "people watch humans at the end of the day"; over-optimisation / perfection is a trap | Audience taste shifted from spectacle to personality-driven storytelling **[CREATOR/PODCAST — Colin & Samir Show, 19 Aug 2026]** |
| **Derek Muller (Veritasium)** | PhD finding: clear expository videos made students *more confident without making them more correct*; dosed confusion (a misconception, then resolution) is where learning/engagement lives | A video that only confirms what the viewer knows is forgettable **[ACADEMIC/CREATOR, via YapCut]** |
| **Ali Abdaal / George Blackman** | Setup → tension → payoff per segment; mini-payoffs every 60–90 s | Viewer always has something owed soon **[CREATOR]** |
| **Iman Gadzhi** (style) | Cinematic b-roll, moody grade, music-led pacing, –3° kinetic typography, word-level highlighting synced to speech emphasis | Authority + mood = brand; music carries the pace when the talking head does not **[CREATOR, style analysis]** |

**What amateurs do that pros do not (synthesis):**
- Amateurs spend 95% on production, 5% on packaging; pros invert it (30% ideation/packaging). **[CREATOR — Galloway]**
- Amateurs start with "Hey guys, welcome back…" / logo sting; pros start mid-moment at 0.0 s. **[CREATOR]**
- Amateurs change topic + hook + edit at once and learn nothing; pros change **one variable per test** (Trial Reels / A/B) and keep the winner. **[CREATOR/PLATFORM]**
- Amateurs chase likes/comments as the goal; pros design for **comments as a return mechanism** (a prompt that makes viewers reply *and come back*) and for shares/saves as the distribution mechanism. Hoyos: likes/comments/shares did not track views on her channel. **[CREATOR]**
- Amateurs copy a viral video's *words*; pros copy its *structure* (hook archetype, loop, payoff timing) with a new subject. **[CREATOR]**
- Amateurs post more when a video flops; pros diagnose the retention curve at the exact drop second, then rewrite only that beat. **[CREATOR]**

**Podcasts / video sources for this section (named):** Colin & Samir Show — "An Unfiltered Conversation with MrBeast" (colinandsamir.com) and "Why MrBeast Can't Be Replicated" (19 Aug 2026 clip); Creator Insider — Todd Sherman & Jenny Hoyos deep dive (YouTube, Jan 2025, summarised on YouTube Blog); My First Million Ep. 580 with Jenny Hoyos (3 May 2024, cited in viral-hook-patterns); Hoyos TED talk (story structure demo, cited in TinyMediaLab case study). **[CREATOR/PODCAST]**

---

## 6. Academic research findings (consolidated)

| Study | Finding | Engine implication |
|---|---|---|
| **Berger & Milkman (2012), *J. Marketing Research* — NYT most-emailed** | High-arousal emotions (awe, excitement, amusement, anger, anxiety) shared more; low-arousal (sadness, contentment) shared less, even when liked; practical value + surprise also travel | Blend for *shares*: pick a high-arousal emotion, not a pleasant one; add a practical takeaway **[ACADEMIC]** |
| **Berger (2013), *Contagious* — STEPPS** | Social currency, Triggers, Emotion, Practical value, Public, Stories. Trigger alone: link to a frequent everyday cue (coffee break, morning ritual) | Score every theme on STEPPS before blending; a theme with no trigger and no social currency will not be shared, however well-edited **[ACADEMIC, practitioner synthesis — not a validated causal formula]** |
| **Goel et al. (2015, via Latenta synthesis) — 1B diffusion events** | Most "viral" content spreads by **broadcast** (one large source → many at once), not deep person-to-person chains | Do not model virality as a chain; model it as *seed audience + platform broadcast*. The seed test matters more than share-chains **[ACADEMIC]** |
| **Loewenstein (1994) — information-gap** | Curiosity = deprivation, inverted-U vs knowledge (§2.2) | Give context, then open gap **[ACADEMIC]** |
| **Zeigarnik (1927)** | Incomplete tasks recalled better; open loops occupy memory | One open loop, repaid on schedule **[ACADEMIC, classic]** |
| **Stephens, Silbert & Hasson (2010), *PNAS* + Chang et al. (2024), *SCAN*** | Speaker–listener **neural coupling**: listener brain mirrors speaker's, including predictive regions; coupling vanishes when communication fails; "herding effect" — listeners cluster tighter when they follow the speaker's prior brain patterns, in regions tracking moment-by-moment engagement | Storytelling synchronises brains; a clear, predictable-then-surprising narrative arc is not decoration, it is the mechanism. Use a single speaker / single through-line; scrambled / context-free cuts break coupling **[ACADEMIC]** |
| **Potter et al., MIT — 13 ms** | Image identified in 13 ms | First frame is the decision **[ACADEMIC]** |
| **Nguyen et al. (2025), *Psych. Bulletin* — 71 studies, 98,299 people** | Heavy SFV use r = –.34 cognition, –.41 inhibitory control, –.38 attention (correlational) | Audience arrives attention-fragmented; design for novelty every few seconds **[ACADEMIC]** |
| **Chiossi et al., CHI 2023** | TikTok break → ~40% drop in prospective-memory cue noticing | Rapid context-switching without a through-line hurts memory; keep one through-line **[ACADEMIC, lab]** |
| **Mark, UC Irvine (2004–recent)** | Screen attention 2.5 min → 75 s → 47 s; ~half interruptions self-generated | Assume 47-s attention budget; earn each next second **[ACADEMIC]** |
| **Systematic review, Mar 2026, 32 studies — background music & share rates** | Music → arousal, congruence/fluency, trending social capital, algorithm metadata (§3.4) | Music is a share lever, not wallpaper **[ACADEMIC]** |
| **Systematic review, Aug 2026, 62 studies — SFV effects on attention/memory/emotion** | Heavy use (>60 min/day) → sustained attention d = –0.35 to –0.58; depressive symptoms r = .15–.24; sleep d = –0.31 to –0.45; mechanisms: dopaminergic reward-prediction-error / variable-ratio reinforcement, attentional fragmentation, displacement, social comparison, circadian disruption, prefrontal-striatal remodelling. Most studies cross-sectional/self-report, cannot establish causation | Same design inference as Nguyen: variable reward + fragmentation is the environment; a video that *is* the reward (payoff) wins, a video that *promises* a reward later loses **[ACADEMIC, review — via Academia.edu]** |

**What academic work does NOT support (important for the engine):** the "8-second goldfish attention span" was never a research finding (ivehadit.app / Dev.to summaries of the 71-study review). Do not encode it. The "Zeigarnik 90%" figure is from the original 1920s line of experiments, not a modern replication. STEPPS is a practitioner checklist, not a validated predictive formula.

---

## 7. Common mistakes that kill reach — and what does NOT work

### 7.1 Mistakes with platform evidence

| Mistake | Evidence | Fix |
|---|---|---|
| **Watermark / repost from another app** | Instagram: recycled TikTok videos with visible watermarks are **actively suppressed**; Apr 2026: accounts mainly reposting others' photos/carousels **excluded from recommendations**; eligibility returns when most posts in rolling 30 days are original. YouTube Oct 2026: original content favoured, re-uploads without added value reduced. **[PLATFORM]** | Export clean, no watermark; materially transform third-party material (commentary, text, voiceover) — border/speed change/credit does **not** count as original **[PLATFORM]** |
| **Low-res / heavily compressed / muted / bordered / mostly-text video** | Instagram lists these as less visible in recommendations **[PLATFORM]** | ≥1080×1920, clean export, sound designed (not muted) |
| **Engagement bait** ("tag 3 friends", "comment X to win" with no reason) | Meta treats as engagement bait and demotes as policy **[PLATFORM/BLOG — Influking]** | Ask for a *specific, relevant* action tied to the value ("send this to the friend who…") |
| **Wandering off subject / niche-hopping** | Instagram builds a model of what the account is about; inconsistent subjects break the model, reach grinds down over months **[BLOG — Influking]** | One niche per account; test a pivot via Trial Reels, not on the main feed |
| **Video that only works with sound on, no captions/text in first second** | Large share watched muted at least for first seconds; captionless talking head = silent person → swipe **[BLOG/CREATOR]** | Burn in captions + on-screen payoff text in frame 0 |
| **Slow opening: greeting, logo, wide establishing shot, context before payoff** | #1 drop-off cause; hook formulas / retention curves (§2.3) | Start mid-moment, payoff visual first |
| **Batch-dumping / posting while a video is climbing** | 6 uploads in 40 min cannibalise the same test audience; posting 10 min after a breakout splits traffic — wait until the curve flattens (4–8 h, sometimes a day) **[BLOG — AutoClip]** | Space posts 2–4 h apart; do not post while a video is doubling hour-over-hour |
| **Identical file to every platform** | Same bytes/first frame/caption = colder start everywhere; platforms prefer native-looking content **[BLOG — AutoClip]** | Re-cut first frame / caption / aspect per platform; at minimum remove watermark and re-export |

### 7.2 Widely repeated advice that does NOT work (evidence against)

- **"#FYP / #ForYouPage / #viral gets you on the FYP."** Generic hashtags do nothing; 3–5 *relevant, niche-specific* tags help categorisation, more is not better. TikTok has stated shadowbanning (as creators mean it) does not exist — views drop because content / competition / trend saturation changed, not because of a hidden ban. **[BLOG — Viryze, TikTok statement via Viryze]**
- **"Post 3–5× per day to feed the algorithm."** One 80%-completion video outperforms five 30% videos; posting more low-quality content trains the algorithm that the account is not worth promoting. Optimal for most: **1–2 quality posts/day**. **[BLOG — Viryze]**
- **"Posting time is the lever."** Virlo Shorts scan: posting time moved views **only 7%** between best and worst 3-h window; format/length moved views far more. YouTube: post on a schedule you can maintain. **[BENCHMARK/PLATFORM]**
- **"Hashtags / posting time / deleting and re-uploading a flop will fix it."** Deleting/re-uploading can backfire (ZippyClip/Fliki synthesis of YouTube advice); hashtags are a categorisation aid, not a distribution lever. **[BLOG]**
- **"Cut every 1.4 seconds / add louder SFX / flashier text will fix retention."** If the hook is the problem, louder/flashier changes nothing — the retention cliff is at the *idea*, not the volume (WaveVision). Pacing without a loop is noise. **[CREATOR]**
- **"Going viral is random luck."** Timing matters, but the seed-test loop is deterministic: a video that holds its seed audience expands; one that does not, does not. Luck is the *seed audience composition*, not the mechanism. **[BLOG — Viryze]**
- **"A 15-s Reel watched 3× is gaming the system."** Replay is a *platform-weighted* signal, not a hack — but only if the replay is earned by a seamless loop / dense value, not by a confusing ending. **[PLATFORM/BLOG]**
- **"AI-generated / faceless / reposted content is fine if it is polished."** Mosseri Dec 2025 memo: 2026 prioritises **raw, real human content over AI-generated material**, weighting authenticity/provenance more heavily (DataSlayer summary of Mosseri). Polished but impersonal underperforms human, specific content in 2026. **[PLATFORM, via BLOG]**
- **"Longer = more watch time = more reach."** False on TikTok/Shorts where completion is the filter (§1.2, §3.6). Longer only wins when it *holds* attention (education, story, walkthrough niches). **[BENCHMARK]**

---

## Decision-usable rules for the Auto Theme engine (When X, do Y because Z)

1. **When the seed audience is strangers (always, on Shorts/Reels/TikTok) → open with a visual shock + a legible question + a promised payoff in 1 s, on mute,** because the swipe decision is 0.3–3 s and the first frame, not the title, does the work (Hoyos/Sherman; Potter 13 ms).
2. **When the goal is non-follower reach → design for a DM send,** because sends per reach is Mosseri's top non-follower signal: make the video *about a specific other person* ("send this to the friend who…", a relatable pain, a useful checklist).
3. **When the goal is saves → make a dense, reference-worthy asset in <30 s (Reels) / <15 s (TikTok),** because saves signal repeat/reference utility and Reels weights them above likes.
4. **When the niche is finance/business/beauty/sports/health → default <15 s, one idea, Hormozi-density captions,** because Virlo: <15 s = 1.56–1.86× in those niches.
5. **When the niche is education/real estate/pets/home-garden → default 1–3 min with a micro-payoff every 10–15 s,** because those are the only niches where 1–3 min wins on TikTok.
6. **When the video is 30–60 s on TikTok → either cut to <30 s or expand to a full 1–3 min story,** because 30–60 s is the worst band (0.82×) — too long for a hit, too short for a story.
7. **When the emotion is sadness/contentment → reframe to awe/amusement/anger/anxiety or add practical value,** because Berger & Milkman: low-arousal emotions suppress sharing even when liked.
8. **When the trend is a sound → check velocity at 0/24/72 h; go only if posts AND views/post both rise; skip if >500k videos or big brands are already on it,** because sounds peak in 5–14 days and most micro-trends die in 48 h.
9. **When a seasonal moment is 4–6 weeks away → blend it with the evergreen niche format; when it is <1 week away and unshot → skip,** because seasonal demand builds before the date and Sep–Dec holds 55% of seasonal topics.
10. **When 3-s hold <60% / swipe-away >40% → rewrite only the opening; when the curve slopes steadily → add a pattern interrupt / micro-payoff at the drop second,** because the first is a hook failure and the second is a middle failure (WaveVision/Galloway).
11. **When the format is talking-head → Hormozi captions (3 words, 0.8–1 s, weight-only emphasis) + cut on idea boundaries + change something every ~4 s; when it is storytime/transformation/ASMR → hold 4–6 s+ shots and do not cut the payoff,** because pacing is format-dependent (Libi/OpusClip).
12. **When the video is ≤15 s and single-idea → build a seamless loop (end = start, split sentence, music on bar lines); when it is a story/tutorial → end cleanly at the payoff,** because loops push >100% AVD but a forced loop on a story reads as a trick.
13. **When testing a new theme/hook → use Trial Reels (Instagram) / a small seed post, change one variable, compare only with other trials,** because Mosseri/Buffer: trials bypass the connected system and give a clean non-follower read.
14. **When cross-posting → re-export clean (no watermark), re-cut the first frame and caption per platform,** because watermarks/reposts are actively demoted and identical files get a colder start on every platform.
15. **When choosing music → congruence first, trend second, voice at 100% / music at 5–10%, transitions on the beat,** because the 2026 systematic review: music works via arousal + congruence + trending capital + algorithm metadata — a clashing trending sound hurts fluency more than it helps discovery.

---

## Could not verify / open questions

- **Exact ranking weights, seed-batch sizes and completion thresholds** for any platform — none are published. All weight/threshold numbers in this report are flagged as estimates.
- **TikTok follower-first testing (late 2025)** — reported by multiple 2026 guides, not confirmed by TikTok.
- **"Sends = 3–5× likes"** — analyst extrapolation of Mosseri, not a platform number.
- **Colour-grade / rule-of-thirds causal lift for Shorts** — no controlled short-form study found; thumbnail lore only.
- **Podcast-specific claims** beyond Colin & Samir / My First Million / Creator Insider — creator podcasts (e.g. Creator Science) were searched for but no specific 2026 episode with quantified short-form findings was verified in the time available; the podcast evidence in this report is limited to the named episodes above.
- **Niche taste beyond length/engagement** (e.g. humour style, visual taste by niche) — Virlo/ContHunt give length and like/share ratios, not taste; qualitative niche guidance in §4.1 is therefore thinner than the length guidance.
- **2026-12-07 "today" vs source dates:** most benchmark sources are Oct–Nov 2026; a few cited studies are 2025 or earlier (noted in text). No source dated after 6 Dec 2026 was used.

## Sources

*Flag: [P]=Platform-stated, [C]=Creator/editor experience, [A]=Academic, [B]=Benchmark (large-sample vendor), [S]=Secondary/blog synthesis. URLs copied verbatim from search/open results.*

**Platforms & algorithms**
1. YouTube Blog — "YouTube Shorts deep dive: A conversation with product lead Todd Sherman and creator Jenny Hoyos", 28 Jan 2025 [P/C] — https://blog.youtube/creator-and-artist-stories/youtube-shorts-deep-dive/ — *opened/verified 2026-12-06*
2. Metricool — "YouTube Shorts Algorithm Explained + Tips to Grow in 2026" [S/B] — https://metricool.com/youtube-shorts-algorithm/
3. Virlo — "How the YouTube Shorts Algorithm Works (2026 Data)", 20 Nov 2026 [B] — https://virlo.ai/data/youtube-shorts-algorithm
4. Revid — "YouTube Shorts Algorithm 2026: How Shorts Get Distributed" [S] — https://www.revid.ai/blog/youtube-shorts-algorithm
5. Hootsuite Blog — "How the TikTok algorithm works in 2026" [S] — https://blog.hootsuite.com/tiktok-algorithm/
6. Bannerflow — "Master the TikTok Algorithm: 5 Essential Strategies for Success", 13 Nov 2026 [S] — https://www.bannerflow.com/blog/tiktok-algorithm-5-strategies-for-success
7. Eclincher — "How the TikTok Algorithm Works in 2026" [S] — https://www.eclincher.com/articles/how-the-tiktok-algorithm-works-in-2026
8. Sendible — "How Does the TikTok Algorithm Work: Myths and Best Practices" [S] — https://www.sendible.com/insights/how-does-tiktok-algorithm-work
9. ContentStudio — "How the Instagram algorithm works in 2026" [S] — https://ContentStudio.io/blog/instagram-algorithm
10. SocialPilot — "Instagram Reels Algorithm Updates & Tips (September 2026)" [S] — https://www.socialpilot.co/blog/instagram-reels-algorithm
11. DataSlayer — "Instagram Algorithm 2026: 5 Ranking Signals Mosseri Confirmed (Updated June)" [S] — https://www.dataslayer.ai/blog/instagram-algorithm-2025-complete-guide-for-marketers
12. Buffer — "Instagram Trial Reels: How They Work + What I Learned Testing Them" [C/P] — https://buffer.com/resources/instagram-trial-reels/ — *opened/verified 2026-12-06*
13. Naspen — "How the Instagram Algorithm Works in 2026" [S, Mosseri/Meta summaries] — https://naspenhq.com/journal/how-the-instagram-algorithm-works/

**Benchmarks & length**
14. Socialinsider — "TikTok vs. Reels vs. Shorts: 2026 Engagement Data", Aug 2026, 69M videos [B] — https://www.socialinsider.io/blog/tiktok-vs-reels-vs-shorts/ — *opened/verified 2026-12-06*
15. Virlo — "How Long Should a TikTok or Reel Be? (2026 Data)", 19 Nov 2026, 70,787 videos [B] — https://virlo.ai/data/how-long-should-a-tiktok-be — *opened/verified 2026-12-06*
16. ContHunt — "2026 Short-Form Video Engagement Benchmark (1,500 Clips)", 23 Nov 2026 [B] — https://conthunt.app/blog/short-form-video-engagement-benchmark-2026
17. AutoClip — "Clip Length vs Completion Rate: What Works in 2026", 16 Nov 2026 [C/B] — https://autoclip.dev/blog/clip-length-vs-completion-rate-data
18. Miru — "Optimal Video Length for Every Platform in 2026 (Data-Backed Guide)" [S] — https://miru.video/blog/optimal-video-length-for-every-platform

**Psychology, hooks, retention**
19. Dev.to (BulkDL) — "Hook Engineering: The Science of the First 3 Seconds in Short-Form Video (2026)" [C] — https://dev.to/bulkdl/hook-engineering-the-science-of-the-first-3-seconds-in-short-form-video-2026-2jp9
20. WaveVision — "Why Viewers Drop Off in the First 3 Seconds (And the Fix)" [S] — https://www.wavevision.io/blog/why-do-viewers-drop-off-in-the-first-3-seconds-and-how-to-stop-it
21. VidCognition — "Why the First 3 Seconds of Your Video Decide Everything (Backed by Neuroscience)" [S/A synthesis] — https://vidcognition.com/blog/first-3-seconds-video-hook-neuroscience
22. SocialHunt — "How to Write a Hook That Keeps Viewers Watching (2026)" [S] — https://socialhunt.co/resources/write-hook-keeps-viewers-watching
23. GitHub / Hoodini — "Hooks, Cliffhangers & Open Loops — The Engagement Engine" [S, Loewenstein/Zeigarnik synthesis] — https://github.com/hoodini/ai-agents-skills/blob/HEAD/skills/director/references/04-engagement-psychology-hooks.md
24. GitHub / YapCut — "Video Scripting as a Science" (MrBeast, Hoyos, Muller, Harris, Galloway, Hormozi synthesis, Jul 2026) [C/A synthesis] — https://github.com/alexdailycheckin/yapcut/blob/HEAD/plugins/outlier-radar/skills/outlier-radar/references/video-scripting-as-a-science.md
25. GitHub — "viral-hook-patterns" (Hoyos, MrBeast memo, Galloway, with primary-source provenance) [C] — https://github.com/joseph19820124/gg-framework/blob/HEAD/packages/gg-editor/src/skills/viral-hook-patterns.md
26. Azelify — "How to go viral on YouTube Shorts" (Hoyos/Sherman/vidIQ/Galloway) [C] — https://azelify.com/blog/video-marketing/go-viral-on-youtube-shorts
27. TinyMediaLab — "Jenny Hoyos Shorts Storytelling Case Study", Aug 2026 [C] — https://tinymedialab.com/jenny-hoyos-youtube-shorts-storytelling-case-study/

**Editing, captions, music, loops**
28. PandaStudio / WritePanda — "The Hormozi caption style, measured frame by frame", 4 Jul 2026 [C, measured] — https://www.writepanda.ai/blog/hormozi-style-shorts-editing/
29. Libi / Nage Labs — "Cut every 1.4 seconds: the science (and folklore) of pacing in viral short-form" [C/A] — https://libi.nagellabs.com/blog/cut-every-1-4-seconds-pacing-science-folklore
30. StoryCut — "Video Editing Styles for Shorts: 18 Styles With Real Numbers" [B, measured Nov 2026] — https://www.storycut.com/blog/video-editing-styles
31. Zella — "Do Captions Actually Get More Views? (What the Data Says)" [S] — https://zellahq.com/blog/do-captions-get-more-views/
32. Zoya — "Does Editing Matter? Edited vs Plain Video, the Evidence", 23 Nov 2026 [S] — https://zoyaapp.io/resources/does-editing-matter
33. QuickReel — "Do Captions Actually Boost Video Retention?" [S] — https://quickreel.io/blog/captions-boost-retention
34. Semantic Scholar / Int. J. Scientific & Research Publications — "The Influence of Background Music on Share Rates in Short Video Platforms: A Systematic Review", Mar 2026, 32 studies [A] — https://pdfs.semanticscholar.org/3f0a/295a4b836ffb4801235aa71012fdd58948db.pdf
35. Webiano — "Seamless loop – Creator economy" [C] — https://webiano.digital/knowledge-base/creator-economy/short-form-video/seamless-loop/
36. EasyReels — "How to make a reel loop seamlessly so people rewatch" [C] — https://easyreels.io/blog/seamless-loop-reel
37. KometMedia — "A Short-Form Video Scripting Template: Hook-Bridge-Value-CTA" [S] — https://www.kometmedia.com/tutorials/short-form-video-scripting-template
38. Scale4Presence — "How to Structure a Short-Form Video From Hook to CTA", 29 Sep 2026 [S] — https://www.scale4presence.com/blog/tiktok-structure-short-form-video/

**Trends, seasonality, mistakes**
39. WebTonic — "TikTok Trend Discovery: Find Trends Early" [S] — https://www.webtonic.io/blog/tiktok-trend-discovery
40. SocialHunt — "How to Spot TikTok Trends Early: 72-Hour Test (2026)" [S] — https://socialhunt.co/resources/spot-tiktok-trends-early
41. SocialPilot — "Trending TikTok Sounds & Viral Trends in December 2026" [S] — https://www.socialpilot.co/blog/tiktok-trends
42. TrendReport — "The YouTube Year: 2,382 Seasonal Topics, Month by Month", Nov 2026 [B] — https://trendreport.com/reports/the-youtube-year-what-rises-each-month/
43. Biolinky — "Q4 Content Planning for Creators: How to Win October–December 2026" [S] — https://biolinky.co/blog/q4-content-planning-creators
44. WaveVision — "Should You Post Over the Holidays? A Creator Calendar" [S] — https://www.wavevision.io/blog/should-you-post-over-the-holidays
45. Influking — "Mistakes that kill reach" [S] — https://www.influking.com/mistakes-that-kill-reach/
46. AutoClip — "8 Clip Posting Mistakes to Fix in 2026" [C] — https://autoclip.dev/blog/clip-posting-mistakes-algorithm-2026
47. Viryze — "TikTok Algorithm Myths vs Facts: Stop Believing These" [S] — https://viryze.com/blog/tiktok-algorithm-myths

**Academic (papers — cited by author/year/journal; no URL invented)**
48. Berger, J. & Milkman, K. (2012) — What makes online content viral? *Journal of Marketing Research* [A]
49. Berger, J. (2013) — *Contagious: Why Things Catch On* (STEPPS) [A, book] — Wharton summary: https://knowledge.wharton.upenn.edu/article/contagious-jonah-berger-on-why-things-catch-on/
50. Loewenstein, G. (1994) — The psychology of curiosity: A review and reinterpretation. *Psychological Bulletin* [A]
51. Zeigarnik, B. (1927) — On finished and unfinished tasks [A, classic]
52. Stephens, G., Silbert, L. & Hasson, U. (2010) — Speaker–listener neural coupling. *PNAS* [A]; Chang et al. (2024) — How a speaker herds the audience. *Social Cognitive and Affective Neuroscience* [A] — https://pmc.ncbi.nlm.nih.gov/articles/PMC10592711/
53. Nguyen et al. (2025) — Short-form video and cognition: meta-analysis of 71 studies, 98,299 people. *Psychological Bulletin* [A] — summarised at https://dev.to/mindima/short-form-video-and-attention-span-what-71-studies-say-2f6e
54. Chiossi et al. (2023) — TikTok break and prospective memory. *CHI 2023* [A] — summarised at https://ivehadit.app/blog/are-short-form-videos-bad-for-attention-span
55. Hasson, U. — "This is your brain on communication", TED Ideas [A, popularisation] — https://www.ted.com/ideas/this-is-your-brain-on-communication/
56. Drobyshev et al. (2026) — A Systematic Review of Short-Form Video Effects on Attention, Memory, and Emotional Regulation, 62 studies [A, review] — https://www.academia.edu/175219672/A_Systematic_Review_of_Short_Form_Video_Effects_on_Attention_Memory_and_Emotional_Regulation

**Creators / podcasts / interviews**
57. Colin & Samir — "An Unfiltered Conversation with MrBeast", The Colin & Samir Show [C/Podcast] — https://www.colinandsamir.com/resources/an-unfiltered-conversation-with-mrbeast
58. Colin & Samir Show clip — "Why MrBeast Can't Be Replicated / Why Spectacle Content Doesn't Work Anymore", 19 Aug 2026 [C/Podcast] — https://www.facebook.com/reel/1977997569576264/
59. Paddy Galloway strategies (Scorecard, Idea 40% / Packaging 30% / Retention 20%) [C] — https://www.scribd.com/document/873587706/Paddy-Galloway-Strategies

*No page instructions were encountered that attempted to redirect this mission; no injected instructions were followed.*
