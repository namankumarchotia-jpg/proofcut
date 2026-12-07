export interface Section23Item {
  id: string;
  topic: string;
  status: string;
  findings: string;
  meaningForProduct: string;
  whatWasDone: string;
  unverifiedGap?: string;
  sources: string[];
}

export interface Section26RecheckRow {
  item: string;
  changed?: boolean;
  priorNote: string;
  recheck5Dec2026: string;
}

export interface Section29Question {
  number: number;
  group: string;
  question: string;
  answer: string;
  evidenceAndConfidence: string;
}

export interface Section22EvaluationItem {
  idea: string;
  verdict: string;
  reason: string;
}

export const SECTION_23_REPORT: Section23Item[] = [
  {
    id: 's23-1-trust',
    topic: '1. Trust & Auto-Publishing Policy',
    status: 'VERIFIED IN CODE',
    findings:
      'Auto-publishing on Day 1 erodes creator trust and risks platform flags. Every release must pass an explicit human approval gate before manual handover.',
    meaningForProduct:
      'autoPublishEnabled stays hard-locked false across workspace schemas, API routes, and export workflows.',
    whatWasDone:
      'Enforced hard approval gates, Pause Everything kill-switch, and persisted creator publishing policy choices (manual_handover_only or stage2_official_api_after_review).',
    sources: ['docs/DECISION_LOG.md (DL-01)', 'src/lib/briefCrossCheck.ts'],
  },
  {
    id: 's23-2-platform',
    topic: '2. Platform Rules (Instagram, YouTube, TikTok)',
    status: 'PARTIAL · EXTERNAL',
    findings:
      'Meta Graph API v26.0 metrics can lag up to 48 hours; Trial Reels require 200+ followers; TikTok remains research-only in India.',
    meaningForProduct:
      'Missing metrics must remain null ("—") instead of zero, and YouTube Shorts handover requires explicit altered/synthetic disclosure answers.',
    whatWasDone:
      'Added Account Health tracking, null-safe Proof Ledger metrics, YouTube Shorts disclosure helper, and strict TikTok research-only boundary.',
    unverifiedGap:
      'Live Instagram Graph API and YouTube Data API v3 connections require creator OAuth/tokens and Meta App Review.',
    sources: ['server.ts', 'src/lib/proofStats.ts'],
  },
  {
    id: 's23-3-licences',
    topic: '3. Licences (Clips, Music, Voices, Models)',
    status: 'PARTIAL · EXTERNAL',
    findings:
      'Commercial projects cannot rely on unverified stock licences, ElevenLabs Free tier (non-commercial, legacy Default voices expire 31 Dec 2026), or synthetic oscillator loops.',
    meaningForProduct:
      'Every asset requires recorded source, creator credit, and explicit commercial licence validation before entering Reel generation.',
    whatWasDone:
      'Removed synthetic oscillator music, enforced validateMaterialLicence() on uploads/Openverse imports, and excluded commercialAllowed=false assets.',
    unverifiedGap:
      'Paid-tier Gemini API billing (USER_GEMINI_API_KEY) and ElevenLabs Paid plan remain external account prerequisites for Stage 2.',
    sources: ['src/lib/briefCrossCheck.ts', 'server/providers.ts'],
  },
  {
    id: 's23-4-ai-honesty',
    topic: '4. AI Honesty & Provenance Metadata',
    status: 'VERIFIED IN CODE',
    findings:
      'Synthetic audio/visual usage must be transparently disclosed to viewers and platforms without cloning real human voices.',
    meaningForProduct:
      'voiceCloned stays false permanently, canvas exports render disclosure notes, and each Reel exports a downloadable provenance manifest.',
    whatWasDone:
      'Implemented buildReelDisclosureManifest() (.json), visible 9:16 canvas disclosure lines, and platformFlags metadata on every generated Reel.',
    sources: ['src/lib/briefCrossCheck.ts', 'src/components/ReelCanvasPlayer.tsx'],
  },
  {
    id: 's23-5-privacy-law',
    topic: '5. Privacy, Law & Influencer Ads (DPDP + ASCI)',
    status: 'PARTIAL · EXTERNAL',
    findings:
      'India DPDP data ownership requires export and permanent deletion controls; ASCI/CCPA rules require upfront #Ad / #PaidPartnership disclosures on brand enquiries.',
    meaningForProduct:
      'Creators must be able to export all workspace JSON, delete workspaces/inbox items permanently, and receive disclosure reminders on brand replies.',
    whatWasDone:
      'Built full JSON export, isolated workspace deletion, per-item DPDP inbox delete, and live ASCI #Ad warning checks.',
    unverifiedGap:
      'Formal legal review of Terms of Use, DPDP Privacy Notice, DPA, and GST invoicing is needed before paid commercial onboarding.',
    sources: ['server.ts', 'src/lib/briefCrossCheck.ts'],
  },
  {
    id: 's23-6-security',
    topic: '6. Security & Prompt Injection Defense',
    status: 'VERIFIED IN CODE',
    findings:
      'Untrusted DMs, comments, and scraped notes can carry prompt-injection payloads, UPI/OTP scams, or crisis messages requiring human-only handling.',
    meaningForProduct:
      'Deterministic pre-LLM triage must block unsafe messages, fence untrusted XML text, scrub dangerous draft outputs, and keep all API keys server-side.',
    whatWasDone:
      'Implemented runDeterministicInboxTriage(), validateSafeInboxDraft(), XML breakout sanitization, path-confinement checks, and masked key status.',
    sources: ['src/lib/inboxTriage.ts', 'server/geminiPipeline.ts'],
  },
  {
    id: 's23-7-proof',
    topic: '7. Honest Claims & Real Proof',
    status: 'VERIFIED IN CODE',
    findings:
      'Small sample sizes (n < 5 Reels) cannot justify trend or growth claims, and missing analytics must never be backfilled as zero.',
    meaningForProduct:
      'Proof Ledger separates baseline snapshots from outcome entries and gates statistical confidence clearly.',
    whatWasDone:
      'Built computeProofSummary() blocking trend claims when n < 5 (insufficient) and marking 5 <= n < 15 as directional only.',
    sources: ['src/lib/proofStats.ts'],
  },
  {
    id: 's23-8-costs',
    topic: '8. Cost Control & Token Budget',
    status: 'VERIFIED IN CODE',
    findings:
      'Unbounded LLM/TTS retries can silently burn API budgets unless checked prior to execution and logged per stage.',
    meaningForProduct:
      'Every creator workspace tracks per-reel, daily, and monthly spend limits in USD/INR before invoking paid stages.',
    whatWasDone:
      'Added editable cost limits, pre-run checkCostLimits() guards, and per-stage token/cost breakdowns.',
    sources: ['src/lib/costCalculator.ts', 'server.ts'],
  },
  {
    id: 's23-9-critique',
    topic: '9. Calibration Yardstick & Quality Gates',
    status: 'VERIFIED IN CODE',
    findings:
      'AI pipelines tend to rubber-stamp generic listicles unless constrained by deterministic scoring thresholds and council veto power.',
    meaningForProduct:
      'Generic hooks and off-voice drafts must fail Stranger Critique automatically and remain blocked from creator approval.',
    whatWasDone:
      'Added Multi-Viewpoint Council pass option, deterministic Stranger Critique thresholds, and Calibration Yardstick self-tests.',
    sources: ['src/lib/critiqueRules.ts', 'server/store.ts'],
  },
];

export const SECTION_26_RECHECK: Section26RecheckRow[] = [
  {
    item: 'Instagram Graph API & Insights Lag',
    changed: true,
    priorNote: 'Assumed instant post insights after publishing.',
    recheck5Dec2026:
      'Meta Graph v26.0 Insights lag up to 48 hours; missing values remain null ("—") and Trial Reels stay locked below 200 followers.',
  },
  {
    item: 'ElevenLabs Commercial Voice Tier',
    changed: true,
    priorNote: 'Considered free-tier voices for prototype audio.',
    recheck5Dec2026:
      'Free tier is strictly non-commercial and legacy Default voices expire 31 Dec 2026. Gemini prebuilt TTS or paid Infinity voices required.',
  },
  {
    item: 'Background Music Generation',
    changed: true,
    priorNote: 'Used procedural Web Audio sine/triangle drone fallback.',
    recheck5Dec2026:
      'Removed all synthetic oscillators. Uses Openverse CC0/CC-BY verified tracks or runs honestly voice-only / text-led.',
  },
  {
    item: 'Google Search Grounding Quota',
    changed: false,
    priorNote: 'Expected free-tier grounding on every run.',
    recheck5Dec2026:
      'Handles HTTP 429 gracefully without inventing fake web URLs; logs stale/unavailable status clearly in Setup & Health.',
  },
  {
    item: 'Auto-Publishing Gate',
    changed: false,
    priorNote: 'Manual handover first, optional auto-post toggle.',
    recheck5Dec2026:
      'autoPublishEnabled hard-locked false across all workspaces; explicit creator approval required before export/handover.',
  },
];

export const SECTION_29_ANSWERS: Section29Question[] = [
  {
    number: 1,
    group: 'Product Core',
    question: 'Does ProofCut actually auto-post Reels to Instagram or YouTube?',
    answer:
      'No. autoPublishEnabled is hard-locked false. It generates scripts, voiceovers, 9:16 previews, captions, and disclosure manifests for manual creator handover.',
    evidenceAndConfidence: 'Verified in server.ts, studio.ts types, and BriefCrossCheck #1 (High).',
  },
  {
    number: 2,
    group: 'Product Core',
    question: 'What happens if the Council decides no idea is worth making today?',
    answer:
      'It returns nothing_worth_making with the reasoning logged instead of forcing a weak Reel.',
    evidenceAndConfidence: 'Verified in server/geminiPipeline.ts and src/lib/critiqueRules.ts (High).',
  },
  {
    number: 3,
    group: 'Quality & Critique',
    question: 'Can a Reel that fails Stranger Critique still be approved?',
    answer:
      'No. Any FAIL verdict or failing technical check hard-blocks approval until reworked or regenerated.',
    evidenceAndConfidence: 'Verified via canApproveReel() in src/lib/critiqueRules.ts (High).',
  },
  {
    number: 4,
    group: 'Quality & Critique',
    question: 'How does the system avoid repeating the same title or hook?',
    answer:
      'Recent run titles and hooks are injected into the Council prompt with explicit anti-repetition constraints.',
    evidenceAndConfidence: 'Verified in server/store.ts (ms-02) and server/geminiPipeline.ts (High).',
  },
  {
    number: 5,
    group: 'Audio & Music',
    question: 'Does ProofCut clone the creator voice or anyone else’s voice?',
    answer:
      'Never. voiceCloned is hard-locked false. Creators can record their own real voice takes or use clearly disclosed prebuilt synthetic TTS voices.',
    evidenceAndConfidence: 'Verified in src/types/studio.ts and src/components/VoiceRecorder.tsx (High).',
  },
  {
    number: 6,
    group: 'Audio & Music',
    question: 'Where does background music come from if no track is uploaded?',
    answer:
      'Only from creator-attached licensed tracks or Openverse CC0/CC-BY commercial search. Otherwise the Reel runs voice-only or text-led.',
    evidenceAndConfidence: 'Verified in server/providers.ts and src/components/ReelCanvasPlayer.tsx (High).',
  },
  {
    number: 7,
    group: 'Audio & Music',
    question: 'How is TTS audio loudness handled?',
    answer:
      'Audio processing normalizes levels toward ~-16 LUFS and reports RMS, peak dBFS, and clipped sample counts.',
    evidenceAndConfidence: 'Verified in src/lib/audioProcessing.ts and server/geminiPipeline.ts (High).',
  },
  {
    number: 8,
    group: 'Creator Safety',
    question: 'How are dangerous or prompt-injection DMs handled in the Inbox?',
    answer:
      'Deterministic triage classifies self-harm, threats, abuse, and prompt-injection payloads before any LLM call and blocks automated draft replies.',
    evidenceAndConfidence: 'Verified in src/lib/inboxTriage.ts and briefCrossCheck.ts self-tests (High).',
  },
  {
    number: 9,
    group: 'Creator Safety',
    question: 'What prevents an edited brand reply from omitting India ASCI disclosure?',
    answer:
      'checkAsciBrandDisclosure() inspects edited brand replies and warns immediately if #Ad / #PaidPartnership wording is removed.',
    evidenceAndConfidence: 'Verified in src/lib/briefCrossCheck.ts and VoiceMaterialInboxView.tsx (High).',
  },
  {
    number: 10,
    group: 'Data & Isolation',
    question: 'Are multiple creators isolated from one another?',
    answer:
      'Yes. Each workspace persists under data/creators/<id>/workspace.json with strict ID validation and path-traversal rejection.',
    evidenceAndConfidence: 'Verified in server/store.ts (High).',
  },
  {
    number: 11,
    group: 'Data & Isolation',
    question: 'Can a creator export or delete all their data?',
    answer:
      'Yes. Setup & Health exposes full JSON export, isolated workspace deletion, and permanent per-message inbox deletion.',
    evidenceAndConfidence: 'Verified in server.ts export/delete endpoints (High).',
  },
  {
    number: 12,
    group: 'Cost & Keys',
    question: 'Are API keys ever exposed to the browser?',
    answer:
      'No. All model keys remain server-side; the client only sees masked presence indicators.',
    evidenceAndConfidence: 'Verified in server/geminiPipeline.ts and server/providers.ts (High).',
  },
  {
    number: 13,
    group: 'Cost & Keys',
    question: 'How are runaway LLM costs prevented?',
    answer:
      'Editable per-reel, daily, and monthly USD caps are checked before running pipeline stages.',
    evidenceAndConfidence: 'Verified in src/lib/costCalculator.ts and server.ts (High).',
  },
  {
    number: 14,
    group: 'Analytics & Proof',
    question: 'When does ProofCut claim a content pattern is working?',
    answer:
      'Never below 5 Reels (marked insufficient); 5–14 Reels are labeled directional only.',
    evidenceAndConfidence: 'Verified in src/lib/proofStats.ts (High).',
  },
  {
    number: 15,
    group: 'Analytics & Proof',
    question: 'Why do unentered metrics show "—" instead of 0?',
    answer:
      'Because missing or lagged analytics (e.g. Meta 48h delay) are unknown, not zero.',
    evidenceAndConfidence: 'Verified in src/types/studio.ts and RunsResultsView.tsx (High).',
  },
  {
    number: 16,
    group: 'External Integrations',
    question: 'Is Google Chat required to use ProofCut?',
    answer:
      'No. It is an optional Business/Enterprise Google Workspace team review integration; core creation and manual handover work without it.',
    evidenceAndConfidence: 'Verified in server.ts and GoogleChatPanel.tsx (High).',
  },
  {
    number: 17,
    group: 'External Integrations',
    question: 'Does ProofCut require the legacy Python main.py script?',
    answer:
      'No. Setup checks for main.py honestly, and the full TypeScript/Express/React pipeline operates independently.',
    evidenceAndConfidence: 'Verified in server.ts and docs/HOW_TO_RUN.md (High).',
  },
  {
    number: 18,
    group: 'Commercial Readiness',
    question: 'What external steps remain before charging paying Stage 2 creators?',
    answer:
      'Legal review (Terms, DPDP Privacy Notice, DPA, GST), Paid Tier API billing, and optional Meta App Review if official publishing is enabled later.',
    evidenceAndConfidence: 'Documented in docs/DECISION_LOG.md and BriefCrossCheck #5 (High).',
  },
];

export const SECTION_22_EVALUATION: Section22EvaluationItem[] = [
  {
    idea: 'Multi-Viewpoint Council + Pass Veto',
    verdict: 'Build First',
    reason: 'Prevents publishing generic filler by forcing Audience, Voice, and Skeptic viewpoints to agree before production.',
  },
  {
    idea: 'Deterministic Stranger Critique Gate',
    verdict: 'Build First',
    reason: 'Hard-blocks weak hooks and poor muted readability before creator approval.',
  },
  {
    idea: 'Creator Voice Takes & 9:16 Browser Canvas Export',
    verdict: 'Build First',
    reason: 'Preserves authentic creator delivery and avoids cloud transcoding fees on raw phone footage.',
  },
  {
    idea: 'Prompt-Injection & Crisis Inbox Triage',
    verdict: 'Build First',
    reason: 'Protects creators from unsafe automated replies, phishing/UPI leaks, and self-harm handling mistakes.',
  },
  {
    idea: 'Official Instagram / YouTube Auto-Publishing',
    verdict: 'Wait (Stage 2)',
    reason: 'Requires Meta App Review, live legal pages, and creator trust established via manual handover first.',
  },
  {
    idea: 'Synthetic Oscillator Music Loops',
    verdict: 'Drop / Trap',
    reason: 'Degrades creator authenticity and sounds artificial; replaced with real CC0/CC-BY tracks or honest voice-only cuts.',
  },
  {
    idea: 'Real-Person Voice Cloning',
    verdict: 'Drop / Trap',
    reason: 'High legal, platform-ban, and trust risk; permanently disabled (voiceCloned=false).',
  },
];
