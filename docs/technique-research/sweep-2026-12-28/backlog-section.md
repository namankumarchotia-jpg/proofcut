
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
