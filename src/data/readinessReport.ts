export interface Section23Item {
  id: string;
  topic: string;
  status: 'Verified (5 Dec 2026)' | 'Needs Creator Decision' | 'Partially Verified';
  findings: string;
  sources: string[];
  meaningForProduct: string;
  whatWasDone: string;
  unverifiedGap?: string;
}

export interface Section26Check {
  item: string;
  priorNote: string;
  recheck5Dec2026: string;
  changed: boolean;
}

export interface Section22Eval {
  idea: string;
  verdict: 'Build First' | 'Wait Until Stage 2' | 'Trap / Drop';
  reason: string;
}

export interface Section29Answer {
  number: number;
  group: 'Content & Audience' | 'Business & Market';
  question: string;
  answer: string;
  evidenceAndConfidence: string;
}

export const SECTION_23_REPORT: Section23Item[] = [
  {
    id: 's23-trust',
    topic: '1. Trust & Auto-Publishing',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Every video and reply requires explicit creator approval before going out. Many mid-tier creators eventually ask for scheduled publishing via official APIs, while top creators prefer manager approval + manual posting (especially when adding trending Instagram audio inside the app).',
    sources: ['Instagram Graph API Content Publishing docs (Meta for Developers)'],
    meaningForProduct:
      'Keep manual handover as the Stage 1 & early Stage 2 default. Adding official publishing later adds Meta App Review overhead and removes native trending-audio selection.',
    whatWasDone:
      'Hard-locked autoPublishEnabled = false across all workspaces, added explicit Creator Publishing Policy decision control (recorded in workspace & audit log), and built full handover with video, cover PNG, disclosure JSON, 3 captions, and paste-back URL logging.',
  },
  {
    id: 's23-platform',
    topic: '2. Platform Rules (Instagram, YouTube, TikTok)',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Instagram API with Instagram Login (Graph v26.0) requires a Public Professional (Creator/Business) account, Meta Developer App, instagram_business_basic + instagram_business_manage_insights (insights lag up to 48h; empty dataset != zero). Messaging/comment permissions require Meta App Review & Advanced Access. Unoriginal/reposted content loses recommendation eligibility. YouTube requires Altered/Synthetic disclosure for realistic synthetic audio/video. TikTok is banned in India and is research-only.',
    sources: [
      'Meta for Developers — Instagram API with Instagram Login & Insights v26.0 (verified 5 Dec 2026)',
      'Instagram Official Ranking & Originality updates (Adam Mosseri / Instagram Creators)',
      'YouTube Help — Disclosing altered or synthetic content',
    ],
    meaningForProduct:
      'Never build bots, scrapers, or auto-DMs. Build around creator-owned footage first, mark stock-only as high originality risk, and show Instagram/YouTube APIs as "Not connected yet" until real credentials exist.',
    whatWasDone:
      'Built honest Setup connection checks, 48h lag blank-metric handling, YouTube Altered/Synthetic handover field, and strict TikTok research-only boundary.',
  },
  {
    id: 's23-licences',
    topic: '3. Licences (Clips, Music, Voices, Models)',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Pixabay API covers images/videos (not music) and mandates 24-hour caching of API search results; Pixabay Content Licence permits commercial use in composite works (not standalone resale). Openverse aggregates CC0/CC-BY audio from Freesound/Jamendo — each track must be verified on its source page. ElevenLabs Free plan is strictly NON-COMMERCIAL, blocks Voice Library via API, and legacy Default voices expire 31 Dec 2026 (replaced by Infinity voices). Gemini API Free Tier is for testing/prototyping (data may be used to improve models); Paid Tier is mandatory before commercial client data.',
    sources: [
      'Pixabay API Terms (24h caching rule) & Content License',
      'Openverse API / WordPress Openverse docs (Freesound & Jamendo CC0/CC-BY)',
      'ElevenLabs Pricing & Default Voices Deprecation notice (31 Dec 2026)',
      'Google Gemini API Terms of Service (Free vs Paid Tier data handling)',
    ],
    meaningForProduct:
      'Never use ElevenLabs Free tier or Gemini Free tier for paying customers. Never pass off generated oscillator loops as music. Record source, creator, and licence on every asset.',
    whatWasDone:
      'Removed procedural drone music completely, added Commercial Rights Confirmed gate + server validation rejecting placeholder/non-commercial licences, excluded non-commercial assets from Reel generation, and surfaced ElevenLabs Dec 31, 2026 & Gemini billing warnings on the Setup page.',
    unverifiedGap:
      'External accounts/keys still required for Stage 2: Pexels/Pixabay/ElevenLabs paid keys, Gemini Paid Tier key (USER_GEMINI_API_KEY), and counsel on Pexels multi-tenant SaaS resale clause.',
  },
  {
    id: 's23-ai-honesty',
    topic: '4. AI Honesty & Metadata',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Instagram, YouTube, and India IT Amendment Rules (Synthetically Generated Information) all enforce visible/metadata disclosure for realistic synthetic media. ASCI India prohibits deceptive synthetic claims and unauthorized likenesses.',
    sources: [
      'YouTube Altered/Synthetic Content Policy',
      'India IT (Intermediary Guidelines) Amendment Rules on SGI',
      'ASCI India Guidelines on Synthetically Generated Content in Advertising',
    ],
    meaningForProduct:
      'Zero voice cloning of real people. Never strip AI metadata. Automatically attach exact disclosure lines whenever prebuilt synthetic voice or AI backdrops are used.',
    whatWasDone:
      'Hard-coded voiceCloned: false, visible AI disclosure on video preview/export, explicit Instagram + YouTube disclosure flags on every handover, and one-click downloadable AI Disclosure & Provenance Manifest (.json).',
  },
  {
    id: 's23-privacy',
    topic: '5. Privacy, Law & Influencer Ads (India + Global)',
    status: 'Partially Verified',
    findings:
      'India DPDP Act 2023 requires clear consent, purpose limitation, security safeguards, and deletion rights for personal data (including audience DMs/comments). ASCI & CCPA India mandate upfront #Ad / #PaidPartnership disclosure in the first two lines and on-screen for paid, barter, or gifted posts.',
    sources: [
      'Digital Personal Data Protection (DPDP) Act, 2023 (MeitY India)',
      'ASCI & CCPA India Influencer Advertising Disclosure Guidelines',
    ],
    meaningForProduct:
      'Store each creator in an isolated folder with one-click export & full deletion. Auto-attach ASCI reminders on every detected brand enquiry.',
    whatWasDone:
      'Built per-creator folder isolation, JSON export, delete workspace, permanent DPDP deletion for individual pasted DMs/comments (DELETE /inbox/:itemId), and live ASCI #Ad warnings on brand reply edits.',
    unverifiedGap:
      'Cannot give formal legal advice; before charging EU/US/Indian clients, have a lawyer review Terms of Use, Privacy Notice, Data Processing Addendum, and GST invoicing.',
  },
  {
    id: 's23-security',
    topic: '6. Security & Prompt Injection Defense',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Audience comments, DMs, and web trend pages are untrusted input. A naive LLM agent can leak API keys, send links, quote fake prices, or follow hidden orders.',
    sources: ['OWASP Top 10 for LLM Applications (LLM01 Prompt Injection)'],
    meaningForProduct:
      'Secrets stay server-side only (never in client code or git). Deterministic guards must run BEFORE and AFTER LLM calls.',
    whatWasDone:
      'XML-fenced & sanitized untrusted inputs (including uploaded material transcripts), deterministic pre-LLM safety blocker (self-harm, threats, abuse, Hinglish crisis phrases, prompt injection), post-LLM & creator-edit draft scrubber stripping links/UPI/prices/OTPs, and path-confinement regex on creator IDs.',
  },
  {
    id: 's23-claims',
    topic: '7. Honest Claims',
    status: 'Verified (5 Dec 2026)',
    findings:
      'The Megha Sharma reel drew skepticism specifically because viewers saw unverified revenue numbers, polished dashboard claims, and "replaces a team" framing.',
    sources: ['User brief & @dead_deeds baseline (5 Dec 2026)'],
    meaningForProduct:
      'Zero invented numbers, zero blank-turned-to-zero metrics, zero promised views/revenue, and plain "Not connected yet" for unconfigured tools.',
    whatWasDone:
      'Exact 5 Dec 2026 @dead_deeds baseline rendered dynamically across UI; missing outcome fields remain blank ("—"); statistical guard refuses pattern claims while n < 5 Reels.',
  },
  {
    id: 's23-costs',
    topic: '8. Measured Costs & Caps',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Live measured reel run-1796536498491 on @dead_deeds cost $0.005733 (₹0.49) using fallback gemini-3.1-flash-lite + gemini-3.8-flash-lite-tts; full primary gemini-4-hydrogen runs cost ~$0.015–$0.026 (₹1.30–₹2.22), and adding live paid Search Grounding adds ~$0.035/run (~₹3.00). Costs are estimates calculated from token counts, not a payment.',
    sources: ['Live token telemetry measured directly from server/geminiPipeline.ts runs on 5 Dec 2026'],
    meaningForProduct:
      'API cost is cheap; support time, hosting, and onboarding are the real cost drivers. Still, runaway loops must be impossible.',
    whatWasDone:
      'Built editable per-workspace per-reel ($0.25), daily ($2.00), and monthly ($5.00) caps with MTD/today spend bars, pre-run blocking explanations, server-side Platform vs User Gemini key selection, and per-stage $ / ₹ cost breakdown in Studio and Runs.',
    unverifiedGap:
      'Exact GCP billing invoice rates should be verified against your own Google Cloud Billing console before setting commercial SaaS pricing.',
  },
  {
    id: 's23-where',
    topic: '9. Where It Runs (Local vs Hosted vs Hybrid)',
    status: 'Verified (5 Dec 2026)',
    findings:
      'Local computer: highest privacy, zero server bills, zero cloud upload of raw footage — ideal for Stage 1 (@dead_deeds) and technical creators, but hard to support for non-technical buyers and cannot run overnight inbox jobs when the laptop is asleep. Hosted SaaS: needed for mobile 2-minute approval, overnight inbox drafting, and multi-user agencies, but brings cloud bills, auth/HTTPS, encrypted token vaults, and DPDP data-fiduciary obligations.',
    sources: ['Architecture & Stage 1/Stage 2 operational trade-off analysis'],
    meaningForProduct:
      'Recommendation: Run Stage 1 strictly locally on your computer (proving @dead_deeds for ₹0 hosting). For Stage 2 paid creators, offer a lightweight hosted control plane (auth + HTTPS + encrypted per-creator vaults + morning digest) while keeping video rendering client-side/local to avoid expensive cloud transcoding bills.',
    whatWasDone:
      'Built local-first Express + disk-isolated JSON workspaces (`data/creators/<id>`) with client-side 9:16 rendering so it runs locally today and migrates cleanly later.',
  },
];

export const SECTION_26_RECHECK: Section26Check[] = [
  {
    item: 'Pixabay API (Media & 24h Cache)',
    priorNote: 'Images/videos only (no music); 24h search cache required.',
    recheck5Dec2026: 'Confirmed: Pixabay API mandates 24-hour caching of search responses and remains image/video-focused.',
    changed: false,
  },
  {
    item: 'Openverse CC0 Audio',
    priorNote: 'Candidate for real CC0 tracks; verify each source page.',
    recheck5Dec2026: 'Confirmed: Indexes Freesound & Jamendo CC0/CC-BY audio. Source-page verification remains essential because CC-BY requires attribution.',
    changed: false,
  },
  {
    item: 'ElevenLabs Free Plan & Default Voices',
    priorNote: 'Voice Library blocked on free API; default voices expire 31 Dec 2026.',
    recheck5Dec2026: 'Confirmed & Urgent (26 days left): Free plan is strictly non-commercial and blocks Voice Library via API; legacy Default voices are removed after 31 Dec 2026 in favor of Infinity voices.',
    changed: false,
  },
  {
    item: 'Instagram API with Instagram Login',
    priorNote: 'instagram_business_basic + instagram_business_manage_insights; ~48h lag.',
    recheck5Dec2026: 'Confirmed on Graph v26.0: Up to 48-hour metrics lag; empty dataset ({data: []}) means processing/unavailable, NEVER zero.',
    changed: false,
  },
  {
    item: 'Instagram & YouTube AI Disclosure + India Rules',
    priorNote: 'Platform AI labels + YouTube altered/synthetic toggle.',
    recheck5Dec2026: 'Tightened in India: India IT Amendment Rules (SGI) + ASCI SGC advertising guidelines reinforce prominent labeling for realistic synthetic media and outright ban unauthorized likenesses.',
    changed: true,
  },
  {
    item: 'Trial Reels (200-follower threshold)',
    priorNote: 'Public professional account + 200 followers (third-party guides).',
    recheck5Dec2026: 'Still treated as locked for @dead_deeds (3 followers). Switch to Public Creator now; unlock Trial Reels once you pass 200 followers.',
    changed: false,
  },
];

export const SECTION_22_EVALUATION: Section22Eval[] = [
  {
    idea: '2-minute mobile approval + short morning digest',
    verdict: 'Build First',
    reason: 'Core retention loop for busy creators. If approval takes 20 minutes on a laptop, creators churn in week 2.',
  },
  {
    idea: 'Finding best moments in creator\'s own long videos -> original shorts',
    verdict: 'Build First',
    reason: 'Directly solves Instagram originality enforcement and avoids stock-slop penalties. Strongest wedge for established creators.',
  },
  {
    idea: 'Pre-post risk check (licences, ASCI disclosure, off-limits, sameness)',
    verdict: 'Build First',
    reason: 'Protects the creator\'s reputation — the #1 objection managers and established creators raise.',
  },
  {
    idea: 'Weekly review of what to repeat/drop with honest confidence + calibration scorecard',
    verdict: 'Build First',
    reason: 'Proves whether the system actually works instead of hand-waving vanity views.',
  },
  {
    idea: 'Brand-deal desk (sort enquiries, track deliverables, flag disclosure/exclusivity)',
    verdict: 'Wait Until Stage 2',
    reason: 'High perceived value for creators earning money (10k+ followers), irrelevant at 3 followers. Keep brand-first inbox triage now; build full deal tracker once you have 5 paying creators.',
  },
  {
    idea: 'Consent-based proof pack of measured results',
    verdict: 'Wait Until Stage 2',
    reason: 'Useless until @dead_deeds has >= 15 real Reels and measured baseline lift. Build the evidence first, then package it.',
  },
  {
    idea: 'Multi-user roles (creator, manager, editor) & full multi-language dubbing',
    verdict: 'Wait Until Stage 2',
    reason: 'Valuable for small agencies later, unnecessary complexity during Stage 1 solo proof.',
  },
  {
    idea: 'Auto-matching sponsors / revenue projections before real deals exist',
    verdict: 'Trap / Drop',
    reason: 'Smells like hype and invites the exact credibility backlash Megha Sharma faced. Never show projected revenue.',
  },
  {
    idea: 'Fully automated posting & auto-DM bots',
    verdict: 'Trap / Drop',
    reason: 'High account-ban risk, kills human trust, and removes native Instagram trending-audio attachment.',
  },
];

export const SECTION_29_ANSWERS: Section29Answer[] = [
  {
    number: 1,
    group: 'Content & Audience',
    question: 'What makes a short video get stopped on, watched through and sent, for Indian 18–28 viewers at night?',
    answer:
      'Specificity in the first 1.5 seconds ("12:40 am and you are still delaying tomorrow"), zero visual glare on a dim screen, readable sound-off text (most hostel/PG/bedroom viewers start muted), and an ending that names an unspoken feeling someone immediately DMs to one close friend ("literally us"). Generic motivation gets swiped immediately.',
    evidenceAndConfidence:
      'High confidence on ranking mechanics (Instagram officially cites watch time + sends per reach); medium confidence on exact @dead_deeds hook style until 15+ real Reels are measured.',
  },
  {
    number: 2,
    group: 'Content & Audience',
    question: 'Which available voices sound genuinely natural in English, Hindi and Hinglish, and which sound robotic?',
    answer:
      'Your own phone-recorded voice (even under a blanket at midnight for room dampening) beats every synthetic voice on authenticity and Hinglish pronunciation. Among synthetic options: Gemini prebuilt voices (Charon / Kore) handle clean Indian-English reasonably well but can flatten casual Hindi inflections — always judge on the reel\'s actual Hinglish lines, and fall back to text-led (sound off) whenever a line sounds off. ElevenLabs multilingual paid models handle Hindi/Hinglish better than older TTS, but Free tier is non-commercial and legacy Default voices expire 31 Dec 2026.',
    evidenceAndConfidence:
      'Tested Gemini Charon live in this workspace (natural calm English, weak on subtle Hindi slang); ElevenLabs terms verified 5 Dec 2026; ElevenLabs Hindi quality not live-tested here because key is Not connected yet.',
  },
  {
    number: 3,
    group: 'Content & Audience',
    question: 'Where can real, licensed music for this use actually be found, and when is no music better?',
    answer:
      'Free commercial candidates: Openverse (CC0 tracks only, verified on Freesound/Jamendo source pages — ~$0, costs 10–15 min/track to vet) or YouTube Audio Library (check attribution rules). Paid clean commercial catalogues for Stage 2: Epidemic Sound (~$10–$20/mo personal; commercial agency/SaaS redistribution requires custom licensing) or Artlist. When no track genuinely fits, NO MUSIC (voice-only or text-led, adding a trending Instagram sound inside the Instagram app) is strictly better than cheap stock music or synthetic loops.',
    evidenceAndConfidence:
      'High confidence — verified Openverse API live and Instagram\'s native trending audio workflow.',
  },
  {
    number: 4,
    group: 'Content & Audience',
    question: 'When the only material is licensed stock, what keeps a reel from looking cheap or unoriginal, and is it worth making?',
    answer:
      'Honestly: pure stock-montage reels are usually NOT worth making on a new account because Instagram actively deprioritizes unoriginal accounts. If you must use a reference backdrop temporarily, the words must be unmistakably personal (specific numbers, honest contradictions, real observations only you would say), shot colour/darkness must stay uniform, and you should replace stock/AI backdrops with 5-second clips from your own phone (desk, ceiling fan, street walk, laptop screen) as fast as possible.',
    evidenceAndConfidence:
      'High confidence based on Meta originality guidelines and observed engagement drop on faceless stock-quote accounts.',
  },
  {
    number: 5,
    group: 'Content & Audience',
    question: 'Which kinds of video in Section 6 are worth building first, and which are not?',
    answer:
      'Build FIRST: (1) Relatable text-led night reels (lowest friction, native sound-off, pairs with Instagram trending audio), (2) Quiet 2nd-person voice + real phone clip reels, (3) Build-in-public screen-capture reels once you have real numbers, and (4) Long-video clip extraction for Stage 2 creators. Do NOT build first: fast cinematic music-cut edits (hard to beat human editors without real footage), multi-language dubbing, or complex multi-character skits.',
    evidenceAndConfidence: 'High confidence — aligns effort with highest originality-to-production-time ratio.',
  },
  {
    number: 6,
    group: 'Content & Audience',
    question: 'What is the cheapest honest way to show real people the output and learn what they do?',
    answer:
      'Post 10–15 Reels on @dead_deeds over 4–5 weeks (free) AND show 3 unfinished Reels privately to 5 real Indian 18–28 friends/strangers on WhatsApp/Instagram DM asking ONE question: "At what exact second did your thumb want to swipe?" Watch their face, don\'t ask "did you like it?". Cost: ₹0.',
    evidenceAndConfidence: 'High confidence — direct behavioral observation beats polite compliments.',
  },
  {
    number: 7,
    group: 'Content & Audience',
    question: 'What would make a top creator say "that is mine", and what would make them say "that is fake"?',
    answer:
      '"That is mine": it pulls a real half-finished thought from their own voice memo or podcast, preserves their imperfect phrasing/fragments, avoids cliché hooks, and lets them tweak one line in 15 seconds. "That is fake": polished LinkedIn cadence ("Here is why..."), exclamation marks, "unlock/transform", stock footage of a random coffee cup, robotic Hinglish, or posting without asking.',
    evidenceAndConfidence: 'High confidence from creator workflow critiques and editorial standards.',
  },
  {
    number: 8,
    group: 'Content & Audience',
    question: 'What does Instagram officially say about Reels ranking and original content today, and how does that change each video?',
    answer:
      'Instagram officially states Reels recommendation ranking centers on (1) Watch time / completion / rewatches, (2) Sends per reach (DM shares — strongest signal for reaching non-followers), and (3) Likes per reach, gated by Originality eligibility (aggregators/watermarks/unoriginal feeds lose recommendation). Exact weights are not public. Therefore every reel must hook at 0.0s, stay tight enough to loop cleanly, and give a viewer one specific person to DM it to.',
    evidenceAndConfidence: 'High confidence — re-verified against Meta / Adam Mosseri updates on 5 Dec 2026.',
  },
  {
    number: 9,
    group: 'Content & Audience',
    question: 'For a 3-follower account, what matters most in the first 30 days: profile, first videos, format, or posting time?',
    answer:
      'Ranked by impact: #1 First 10–15 videos (hook + send-worthiness + originality — because Reels audition to non-followers regardless of follower count). #2 Profile clarity (switch to Public Creator, 1-line bio explaining why to follow, clean grid so anyone tapping your profile from a Reel converts). #3 Format variety (test Reels vs Carousels; don\'t force a Reel when a 4-slide Carousel carries the thought better). #4 Posting time (10:30 PM vs 12:30 AM IST matters least at 3 followers — still worth A/B logging cleanly).',
    evidenceAndConfidence: 'High confidence on #1/#2; medium on posting time impact at tiny scale.',
  },
  {
    number: 10,
    group: 'Content & Audience',
    question: 'Which festivals, exam periods and night-time habits should shape the calendar for Indian 18–28 viewers?',
    answer:
      'Fixed annual & recurring shifts: College semester exams (Nov–Dec, Apr–May), UPSC/CAT/GATE/CA prep peaks (Aug–Nov, Jan–Feb), placement/internship anxiety windows (Jul–Oct), Diwali/Holi home-vs-hostel nostalgia (dates shift yearly on lunar calendar), Sunday 11 PM dread before Monday, and month-end salary/pocket-money crunch (25th–31st). Re-verify exact lunar festival and exam dates every quarter.',
    evidenceAndConfidence: 'High confidence on seasonal rhythm; exact exam/festival dates must be checked each quarter.',
  },
  {
    number: 11,
    group: 'Content & Audience',
    question: 'What is the smallest first version of the creator experience (getting started, approval, pause) that feels trustworthy?',
    answer:
      '1) Paste 3 past captions or 1 voice transcript (no API keys required to start). 2) Press one button -> see 1 honest candidate (or "Nothing worth making today"), 3 captions, cover, and why. 3) Three buttons: Approve / One-sentence Change / Reject — plus one visible Pause Everything button and a plain Export/Delete My Data button.',
    evidenceAndConfidence: 'High confidence — minimizes setup friction while keeping total human control.',
  },
  {
    number: 12,
    group: 'Business & Market',
    question: 'Who is the first buyer, and why would they pay? What is the cheapest real test of that?',
    answer:
      'Blunt critique of your hypotheses: Top creators (500k+) will NOT be your first buyer — they already have editors/managers and high reputational risk. Hobbyists (under 5k) have the pain but NOT the budget. Your realistic FIRST buyer is either (a) Mid-tier solo creators (15k–150k followers) who already earn from brands/products and lose 6–10 hrs/week on repurposing + DM triage, OR (b) Small boutique creator managers/agencies handling 5–15 mid-tier creators who need separate voice memory and approval queues. Cheapest real test (₹0): after @dead_deeds logs 15 real Reels, offer 3 mid-tier creators or 1 small manager a free 2-week manual-assisted pilot using their OWN footage; ask if they will pay ₹2,500–₹4,000/month ($30–$49) in week 3. If nobody pays when you ask, you have your answer before writing SaaS billing.',
    evidenceAndConfidence: 'High confidence from creator SaaS unit economics; must be validated with real outreach.',
  },
  {
    number: 13,
    group: 'Business & Market',
    question: 'What already exists for creators? Where is this genuinely different and where is it not? Be blunt.',
    answer:
      'Crowded market: OpusClip / Submagic / Descript (long-to-short clipping & captions), Manychat (automated Instagram comment/DM funnels), Buffer / Later / Metricool (scheduling & analytics), CapCut / Captions.ai (editing), ChatGPT/Claude (scripting). Blunt truth: You will NOT beat CapCut on visual effects or OpusClip on cloud video clipping. Where you ARE genuinely different if executed relentlessly: (1) Creator-owned Voice Memory that learns from edits and asks before changing, (2) Honest Quality Gates that can fail a video or say "nothing worth making today" instead of churning slop, (3) Brand-first Safe Inbox Triage that protects reputation instead of spamming Manychat funnels, and (4) Full provenance + measured proof ledger per creator.',
    evidenceAndConfidence: 'High confidence — market structure is clear and brutal for generic "AI video generator" clones.',
  },
  {
    number: 14,
    group: 'Business & Market',
    question: 'What is the one wedge to start with, and what should wait?',
    answer:
      'Start with ONE sharp wedge: "Turn your own raw notes/long clips into 3 honest, on-voice short-video handovers per week (script + 3 human captions + cover + critique + safe inbox triage) in 5 minutes of approval." Wait on: auto-publishing, full multi-user agency billing, automated video FX editing, LinkedIn, and brand-deal legal tracking.',
    evidenceAndConfidence: 'High confidence — narrow trust-first wedges convert; bloated "all-in-one AI team" suites trigger skepticism.',
  },
  {
    number: 15,
    group: 'Business & Market',
    question: 'What could be a defensible edge a bigger company cannot copy easily?',
    answer:
      'Not the LLM prompts (copyable in a weekend). Real moats are: (1) Longitudinal per-creator Voice + Taste Memory built from months of real approvals, rejections, and edits; (2) A closed loop connecting pre-post Stranger Critique predictions to real Instagram saves/sends over 50+ posts; and (3) Earned reputation for restraint ("the only tool that tells you NOT to post slop and never touches your account without a yes").',
    evidenceAndConfidence: 'Medium-high confidence — defensibility only compounds if creators stay 3+ months.',
  },
  {
    number: 16,
    group: 'Business & Market',
    question: 'What should pricing be based on, and what would make a creator cancel?',
    answer:
      'Base pricing on active creator workspaces + capped monthly runs (e.g., ₹2,500–₹4,000/mo per solo creator; ₹10,000–₹20,000/mo for a 5-creator agency tier — >75% gross margin over ~$1.50–$4.00/creator API+hosting cost). Never price as "% of views" or promise ROI. What makes a creator cancel in month 1: (1) scripts start sounding generic/repetitive, (2) editing takes longer than writing it themselves, (3) one embarrassing inbox draft or off-voice post, or (4) zero measurable time saved.',
    evidenceAndConfidence: 'High confidence on churn drivers; exact price point must be tested in paid pilots.',
  },
  {
    number: 17,
    group: 'Business & Market',
    question: 'How do I reach top creators credibly from a 3-follower account?',
    answer:
      'Not cold DMs from a 3-follower account promising miracles. The credible ladder: Step 1 — Document @dead_deeds publicly from 3 -> 200 -> 1,000+ followers with raw screenshots, failed runs, real costs, and honest misses (builds undeniable craft credibility). Step 2 — Win 3–5 mid-tier creators (15k–100k) via talent managers and creator communities using your transparent case study + custom test reel made from their OWN podcast/YouTube video. Step 3 — Reach top creators ONLY via warm referrals from those managers/editors once you have 3+ public case studies with measured hours saved and sends/reach data.',
    evidenceAndConfidence: 'High confidence — managers are the real trust gatekeepers for top creators.',
  },
  {
    number: 18,
    group: 'Business & Market',
    question: 'What could go badly wrong for a creator who trusts this, and how is each risk reduced?',
    answer:
      '1) Reputational damage / off-voice post -> reduced by zero auto-posting + Stranger Critique hard-fail + off-limits topic list. 2) Account reach penalty for unoriginal/AI content -> reduced by creator-material-first priority, stock-only warnings, and mandatory AI disclosure. 3) Copyright strike on music/clips -> reduced by strict provenance ledger and refusing unverified music (no-music default). 4) Crisis DM mishandled or prompt-injected link sent -> reduced by deterministic pre-LLM safety blocker + post-draft link/payment/OTP stripper + creator-only sending. 5) Cross-creator data leak -> reduced by strict per-creator disk isolation and path confinement. 6) Surprise API bill -> reduced by hard per-reel and monthly cost caps checked before spending.',
    evidenceAndConfidence: 'High confidence — every one of these 6 safeguards is implemented and unit-tested in this workspace.',
  },
];
