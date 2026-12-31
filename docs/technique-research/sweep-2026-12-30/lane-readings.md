### Narrowcast-usefulness vs broadcast-self-presentation share mode split
- Category: sharing / send-to-a-friend triggers
- Source: CU Boulder Experts summarising Barasch and Berger, Journal of Marketing Research 2014, web, https://vivo.colorado.edu/display/pubid_332679 , found 2026-12-30; attributed six studies as reported in the abstract, peer-reviewed in a general word-of-mouth context, transfer hypothesis
- What it does: Sending to one named person reportedly shifts attention toward what is useful for that recipient, while sharing to a wider audience shifts attention toward how the sender will look and away from content that could embarrass them. The same reel therefore needs different share framing depending on whether the intended act is a private DM or a public repost/story.
- ProofCut application: Generation prompt requires a declared share_mode before scripting: dm_send scripts must state recipient-specific usefulness in the closing line, public_repost scripts must state the sender-image payoff and pass an embarrassment check. Lint flags a DM-goal reel whose only share line is status signalling, and a repost-goal reel whose only payoff is private usefulness. Distinct from the backlog STEPPS audit and the self-plus-social relevance entry, which score shareability in general rather than splitting copy by audience size.
- Effort: S · Priority: high · Status: new

### Reel as relationship-maintenance pebble for a strong tie
- Category: sharing / send-to-a-friend triggers
- Source: Greater Good Science Center, UC Berkeley, summarising relationship-maintenance and meme/GIF sharing research, web, https://greatergood.berkeley.edu/article/item/why_sending_reels_is_more_meaningful_than_you_think , found 2026-12-30; attributed author synthesis plus a reported 395-participant graphic-icon recall study, reel-specific research described by the author as scarce, transfer hypothesis
- What it does: People reportedly send reels mainly to close ties as a low-effort way of staying present, testing whether the other person reacts the same way, and expecting some acknowledgement or reciprocal send. The value is the shared reaction and the reminder of a specific person's life, not only the information in the clip.
- ProofCut application: For send-goal reels, the script template adds a strong-tie cue slot naming a recognisable life situation of the recipient and a reaction-test beat the recipient can answer with one emoji or one word, rather than a generic share CTA. Automatic selection prefers this pattern for comedy, relatable-life and niche-identity goals; lint flags send-goal scripts with no recipient situation and no easy reaction reply. Distinct from named-recipient CTA entries already in the backlog because the mechanism is reciprocity and shared meaning, not merely naming who to send it to.
- Effort: S · Priority: high · Status: new

### Cover image matches title, cover text does not repeat it
- Category: cover-frame / thumbnail for reels and shorts
- Source: Cho, Sim, Cho and Eom working paper abstract on SSRN, posted 30 Sep 2026, web, https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7543822 , found 2026-12-30; attributed field study of 10,098 YouTube videos from 233 creators and a preregistered experiment with 996 participants as reported in the abstract, working paper not yet peer-reviewed as presented, transfer hypothesis
- What it does: The abstract reports an asymmetry: a thumbnail image that semantically matches the title was associated with more views and more curiosity, while overlaid thumbnail text that matched the title was not, and was negatively associated with views in the field data. Curiosity reportedly depended on both a perceived information gap and the expectation that viewing would resolve it.
- ProofCut application: Cover generator scores image-title congruence and text-title overlap separately: the cover image must show the titled subject or outcome, while cover text must add a new unresolved detail instead of restating the title or hook. Lint flags covers whose text is a near-duplicate of the title and covers whose image does not contain the titled subject; quality gate also requires a named resolution the reel actually delivers. Distinct from existing title-as-thumbnail and three-variant test entries, which do not separate image congruence from text congruence.
- Effort: M · Priority: high · Status: new

### Cover complexity middle band, not minimal and not busy
- Category: cover-frame / thumbnail for reels and shorts
- Source: Thumblore synthesising Fang et al. 2026 and other thumbnail studies, web, https://www.thumblore.com/blogs/youtube-thumbnail-composition , found 2026-12-30; attributed reported analysis of 22,958 thumbnails finding an inverted-U for visual complexity and a U-shape for coherence, vendor/creator synthesis of research in a YouTube context, transfer hypothesis
- What it does: As reported, both very busy covers and very empty covers performed worse than covers with a middle level of visual complexity, so stripping a cover to one flat element can remove the detail that makes it worth resolving. The synthesis also stresses that covers are judged small, in peripheral vision, among neighbouring tiles.
- ProofCut application: Cover quality gate computes a simple complexity proxy (distinct subject, supporting object, text block, background detail) and targets a middle band instead of rewarding ever-fewer elements; it renders the cover at small grid size beside the creator's recent covers before approval. Lint flags both overloaded covers and empty one-object covers with nothing to resolve. Distinct from existing one-focal-point, safe-band and facial-expression entries because it sets a lower bound on interest as well as an upper bound on clutter.
- Effort: M · Priority: high · Status: new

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
- Effort: M · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new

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

## Seen URLs
https://sitem.co/book/227/contagious
https://datafield.dev/why-they-watch/part-02/chapter-09/
https://github.com/trananhtung/viral-content-skills/blob/HEAD/skills/viral-content-creator/references/contagious-stepps.md
https://website.latenta.com/resources/behavioural-science/applications/word-of-mouth-and-referral-why-people-share
https://instazign.com/guides/instagram-reels-cover-guide/
https://yiha.ai/blogs/how-to-set-thumbnail-on-instagram-reel-for-higher-reach
https://bigfollowers.in/blog/instagram-reels-covers-design/
https://www.krumzi.com/blog/instagram-reels-cover
https://www.alibaba.com/product-insights/why-do-people-binge-watch-shows-psychological-triggers-and-rewards.html
https://trying.info/the-science-of-consistent-content-why-weekly-drop-schedules-
https://psycnet.apa.org/doiLanding?doi=10.1037%2Fppm0000392
http://commercialtoolry.com/fashion/why-do-people-binge-watch-shows-nonstop-psychology-of-cliffhangers
https://www.alibaba.com/product-insights/why-do-people-binge-watch-shows-the-psychological-pull-of-cliffhangers.html
https://github.com/vyralcontent/content-skills/blob/HEAD/skills/viral-captions-and-ctas/references/pinned-comments.md
https://creator-toolkit-free.pages.dev/guides/pinned-comment-ideas
https://www.cloutfinder.com/blog/comments-as-a-growth-engine
https://shortsfire.com/blog/pinned-comments-that-spark-real-conversations
https://www.researchgate.net/publication/270406614_Broadcasting_and_Narrowcasting_How_Audience_Size_Affects_What_People_Share
https://www.kostakos.org/papers/asonam13.pdf
https://pubmed.ncbi.nlm.nih.gov/35951378/
https://www.asc.upenn.edu/sites/default/files/2021-03/Decision%20making%20about%20broad%20and%20narrowcasting%20a%20neuroscientific%20perspective.pdf
https://vivo.colorado.edu/display/pubid_332679
https://psycnet.apa.org/doi/10.1037/e512142015-691
https://thumbnailshop.com/rules
https://tubersplanet.com/blog/thumbnail-design-elements
https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7543822
https://kadapt.com/creator/learn/the-psychology-of-a-good-video-thumbnail/
https://tubenova.online/blog/anatomy-of-a-high-ctr-thumbnail
https://andradepsa.github.io/dragonfly-english/articles/episode-recap-narration-english-previously-memory-serial-television/
https://arxiv.org/html/2405.11487v1
https://noalgo.media/articles/tv-episodes-now-spend-their-openings-recapping-themselves
https://bpb-us-e2.wpmucdn.com/sites.middlebury.edu/dist/1/2557/files/2013/02/Mittell-Previously-On.pdf
https://aaai.org/papers/00557-7323-quick-community-specific-learning-how-distinctive-toxicity-norms-are-maintained-in-political-subreddits/
https://arxivsignals.io/papers/2211.10764
https://www.gu.se/en/news/hate-more-common-in-early-reader-comments
https://pmc.ncbi.nlm.nih.gov/articles/PMC10266317/
https://www.hertie-school.org/en/news/detail/content/inside-the-experiment-comparing-pre-and-post-moderation-in-online-comment-sections-on-reducing-toxicity-in-digital-discourse
https://www.tandfonline.com/doi/full/10.1080/15405702.2026.2633390
https://greatergood.berkeley.edu/article/item/why_sending_reels_is_more_meaningful_than_you_think
https://firstmonday.org/ojs/index.php/fm/article/download/12789/11017?inline=1
https://www.newspipe.org/article/public/8040109
https://www.thumblore.com/blogs/youtube-thumbnail-composition
https://vidiq.com/blog/post/youtube-thumbnail-design-tips/
https://miniatures.quentin-chaponneau.fr/en/blog/youtube-thumbnail-text/
