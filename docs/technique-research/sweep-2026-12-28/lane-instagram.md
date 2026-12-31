### Quantified-goal consultation interview before the cut
- Category: barber transformation / hook structure
- Source: @nguyensteadycutting, Instagram, https://www.instagram.com/reel/DdEyJFUJiX4/ , found 2026-12-28; 10,255,598 plays, 501,130 likes, 3,570 comments, n=1
- What it does: Before any cutting, the barber interviews the seated client on camera: his age, how many years younger he wants to look (a specific number range), the occasion it is for, and whether the barber may decide the style himself. The cut then plays as an attempt to hit that stated numeric target, and the mirror reaction closes the loop.
- ProofCut application: Prompt rule for service transformations with a customer present: open with a 3-question consultation beat (current state number, target number, occasion/deadline) captured as structured slots; lint flags a reveal whose promised target number was never stated on screen, and the closing caption restates target vs result. Automatic selection prefers consultation audio over music-only process when both exist.
- Effort: S · Priority: high · Status: new

### Gesture-triggered style roulette on one locked face
- Category: barber transformation / transition mechanic
- Source: @moohammad_hamze, Instagram, https://www.instagram.com/reel/DOfimYPjQJh/ , found 2026-12-28; 2,359,500 plays, 46,320 likes, 595 comments, n=1 (styles appear digitally simulated, not real cuts)
- What it does: The camera stays locked on one caped client while foreground hands snap/fist-bump; each gesture instantly swaps his whole hairstyle to a different finished look, cycling several options on the same face and framing before settling on the final one. No process footage at all.
- ProofCut application: Template for style/product option showcases: locked subject framing, one repeatable physical trigger gesture, each trigger swaps exactly one variable (hairstyle, colour, outfit) so options are directly comparable; gate requires simulated/AI-swapped variants to be labelled as previews, never presented as real completed work, and lint checks framing drift between swaps.
- Effort: M · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new

### Sceptic comment pinned on screen as the test brief
- Category: sneaker restoration / proof structure
- Source: @theshowlorios, Instagram, https://www.instagram.com/reel/Da_JEKPSII9/ , found 2026-12-28; 327,036 plays, 8,688 likes, 44 comments, n=1
- What it does: Opens by displaying a real doubting comment about the product (cleaner works, conditioner does not) as an on-screen card, then chooses the worst faded pair available and runs the full process specifically as a public test of that doubt, ending on the restored result.
- ProofCut application: Prompt rule for product/service demos: mine the account's own comments for the sharpest specific doubt, open with that comment card legible for at least 1.5s, and structure the demo as a test of exactly that claim; gate blocks fabricated or edited comment cards and requires the tested claim to match what the footage actually shows.
- Effort: S · Priority: high · Status: new

### Customers make it themselves, symbol encoded in the design
- Category: jewellery making / experience format
- Source: @lukemabbott, Instagram, https://www.instagram.com/reel/DSiEkn-iBOG/ , found 2026-12-28; 597,082 plays, 7,418 likes, 72 comments, n=1
- What it does: A couple makes their own wedding rings under a jeweller's guidance: aprons on, sketching, hammering, soldering, texturing, polishing, a food break mid-session, and trying the rings on together. The design carries a private symbol (three stones standing for a constellation from when they met), explained in voiceover.
- ProofCut application: Template for workshop/experience businesses: customer-hands-on beats interleaved with instructor guidance, one mid-session human break beat, and a stated symbol/meaning slot the buyer supplies for the finished piece; automatic selection prefers customer hands over staff hands, lint flags experience reels with no meaning/story beat before the try-on close.
- Effort: M · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new

### Split-screen expert narrates mystery substance in procedure footage
- Category: dental clinic explainer / reaction format
- Source: @thebentistofficial, Instagram, https://www.instagram.com/reel/Dc8-6aIB0ui/ , found 2026-12-28; 106,579 plays, 1,024 likes, 7 comments, n=1 (lower procedure footage source/licence not stated)
- What it does: The dentist occupies the top half reacting to close-up procedure footage below, guessing at each step before naming it; the hook is identifying one unnamed coloured substance, and the explanation lands through a household analogy for how the treated surface grips the filling material.
- ProofCut application: Template for clinic/professional explainers using procedure B-roll: expert face top, procedure bottom, one unnamed element posed as the question in the first 2 seconds and named only after its function is shown, closing with a single everyday analogy; gate requires B-roll licence/consent recorded and medical claims reviewed by the practitioner, lint flags analogy with no literal explanation alongside.
- Effort: M · Priority: high · Status: new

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
- Effort: S · Priority: high · Status: new
