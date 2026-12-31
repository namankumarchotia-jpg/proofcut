# ProofCut technique sweep 2026-12-31 — Instagram lane

Topics covered: home renovation before/after, car detailing, skincare routines, parenting/family hacks, Indian exam-prep, street-interview formats. Indian and global creators mixed. No HTTP 429 encountered; instagram-cli used throughout after social.search discovery.

### Doubter's quote over a multi-room before tour, same rooms answered after
- Category: hook / transformation structure (home renovation)
- Source: @clarapeirce, Instagram, https://www.instagram.com/reel/DdhshBrO1xH/, found 2026-12-31; 194,074 plays, 12,089 likes, 43 comments, n=1
- What it does: Opens with an unnamed sceptic's warning that the house needs too much work, laid over quick before shots of several rooms, then answers it room by room with the same spaces finished and styled, so the whole reel reads as a rebuttal rather than a tour.
- ProofCut application: Knowledge Book rule `doubter-quote-room-answer` for renovation/property niches: generation prompt requires one quoted objection in the first frame, at least three before spaces, and an after shot matched to each before space in the same order; lint gate `before-after-room-pairing` flags any before room with no corresponding after. Distinct from 'Sceptic comment pinned on screen as the test brief' (a real comment used as a test spec) and 'Before/after with checkpoints and proof conditions' (proof conditions, not a quoted doubter framing a multi-room rebuttal).
- Effort: M · Priority: high · Status: new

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
- Effort: L · Priority: high · Status: new

### Contamination-first close-up, tool-escalation ladder, no dialogue ASMR process
- Category: B-roll / sound design (car detailing)
- Source: @restore_garage22, Instagram, https://www.instagram.com/reel/DeCJ2Caidyk/, found 2026-12-31; 629,537 plays, 12,951 likes, 31 comments, n=1
- What it does: Starts on the single worst surface (a seat buried in pet hair), then escalates tools in order — vacuum, scraper to lift matted hair, foam and brush, microfibre wipe, iron-remover on wheels — with only machine and scrubbing sounds, so each cut visibly removes a layer of grime.
- ProofCut application: Automatic selection rule `contamination-tool-ladder` for cleaning/detailing material: clip selector ranks candidate shots by visible contamination level, opens on the worst, and orders the rest by tool escalation with native process audio kept and music ducked out; lint `worst-surface-first` flags a process reel that opens on a mild or already-clean shot. Distinct from 'Sensory contrast sequence' (general ASMR pacing) because the ordering principle is contamination severity plus tool escalation, not sensory variety.
- Effort: M · Priority: high · Status: new

### Expert-ensemble routine matrix: four practitioners, AM and PM lists side by side
- Category: format / authority (skincare)
- Source: @jillian.gottlieb, Instagram, https://www.instagram.com/reel/DavWYrqRnAh/, found 2026-12-31; 7,531,273 plays, 145,056 likes, 941 comments, n=1
- What it does: Four dermatologists stand together and each states their own morning order, then their night order, with each person's numbered list shown beside them; the interest is where experts agree (cleanser, SPF, retinoid) and where they differ, which no single routine could show.
- ProofCut application: Knowledge Book format `expert-ensemble-matrix` for routine/protocol niches (skincare, fitness, study): generation prompt builds a table of 3–5 credentialed practitioners × two time slots, captions each list beside its speaker, and ends on the consensus steps; gate `ensemble-consensus-close` requires the shared steps to be surfaced explicitly so viewers leave with the common core. Distinct from 'Authority relevance-and-fit router' (choosing one authority) — this format's value is cross-expert agreement and variance.
- Effort: M · Priority: high · Status: new

### Timed objection demolition: stopwatch the routine, branch products by skin type
- Category: objection handling / proof (skincare)
- Source: @drpriyankareddy, Instagram, https://www.instagram.com/reel/DK9jjLxSqe_/, found 2026-12-31; 2,675,208 plays, 25,062 likes, 385 comments, n=1
- What it does: A patient says she has no time for skincare, so the dermatologist times each basic step on camera (face wash and sunscreen/moisturiser each under a minute), shows product options branched by dry, oily and combination skin at each step, then returns to the patient with the under-two-minutes total.
- ProofCut application: Generation prompt rule `timed-objection-demolition` for health/beauty/education goals: open on the viewer's stated objection as dialogue, physically time the claimed-too-long task with an on-screen stopwatch per step, branch recommendations by viewer subtype at each step, and close by restating the measured total to the objector; gate `measured-claim-only` blocks any time-saving claim that is not shown being timed. Distinct from 'Effort-negation claim over a 9-second raw screen proof' (screen proof of ease) — here the proof is a real-world stopwatch plus subtype branching inside a consultation frame.
- Effort: M · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new

### Repeated binary misclassification question, relationship reveal each time, true case last
- Category: street-interview format
- Source: @meetcutesnyc, Instagram, https://www.instagram.com/reel/Df0WiSaNYOp/, found 2026-12-31; 6,409,406 plays, 280,970 likes, 2,348 comments, n=1
- What it does: Asks every passing pair the same yes/no question — whether they are a couple — and the entertainment is the correction: mother and daughter, siblings, friends, a boyfriend's roommate; the compilation saves an actual couple with a cheeky how-we-met answer for the final beat.
- ProofCut application: Knowledge Book format `binary-misclassification-voxpop` for street-interview goals: prompt picks one binary question most respondents will answer 'no' to in an interesting way, keeps the question wording identical across cuts for rhythm, captions each correction as the punchline, and reserves a genuine 'yes' for the close; gate `voxpop-yes-last` warns if the confirming case appears early and deflates the run. Distinct from 'Quantified-goal consultation interview before the cut' and 'Documentary interview style' — the engine here is repeated misclassification, not depth of any single interview.
- Effort: M · Priority: high · Status: new

### Stranger-commission series plus behind-the-reel consent and location-scouting episode
- Category: series format / meta episode (street interview)
- Source: @facebookforcreators, Instagram, https://www.instagram.com/reel/DdHWW0Tx7dg/, found 2026-12-31; 8,855,188 plays, 9,597 likes, 252 comments, n=1
- What it does: A creator's series asks strangers what clothing item he should make for them; this episode goes behind the format, explaining location scouting (busy enough to find people, quiet enough that they stop), filming with a partner for framing, frequent rejection, and getting signed consent before featuring anyone.
- ProofCut application: Knowledge Book pair `stranger-commission-series` + `behind-the-reel-meta-episode`: prompt can generate a commission-from-strangers series where the stranger's request is the brief and the delivery reaction is the payoff, and schedule a periodic meta episode showing scouting, rejection rate and consent process to build trust; gate `stranger-consent-visible` requires a consent step in any generated street-interview plan before featuring a stranger. Distinct from 'Customers make it themselves, symbol encoded in the design' (customer-made product) — here the stranger commissions, the creator makes, and the meta episode exposes the production ethics.
- Effort: L · Priority: medium · Status: new
