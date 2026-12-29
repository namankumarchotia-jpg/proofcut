# Batch 22A — B21 modes wired into pipeline + UI + approval queue

14 Dec 2026, local only. Dry: no provider calls, no quota spent,
nothing published, auto-publish OFF, human approval gate on,
licence honesty, n=1. Judge/gates unchanged; no score claimed.

## What is wired

- `src/lib/modesPipeline.ts` — pure pipeline over the B21 modules
  (`referenceReel`, `timelineExport`, `beatSyncCut`, `clipFinder`,
  `stockSemanticMatch`, `postingPackage`, `reelTemplate`):
  - Reference intake: URL (platform-detected, credential/non-http
    refused) or file metadata (video type, 500MB cap, duration cap),
    structure-only rights acknowledgement required, cache key for
    0-quota re-analysis.
  - Analysis availability, honest: metadata supplied / cache hit
    plans dry at 0 quota; unknown provider, unknown quota, spent
    vision/Files quota, or no connected analysis lane =
    unavailable with reasons + the exact quota plan a live run
    reserves before attempting (vision lane 1, STT lane 1 only if
    no transcript returns, Files-API upload/poll/delete on its
    sub-ledger; denial = no call, 429 stops the lane).
  - Reference entry: structure summary (no `auditOnly`, no
    reference words/footage/music stored), recreation plan, copy
    audit (reject = blocked, approval + timeline export locked),
    beat-sync plan, semantic stock match only where a visual is
    owed (below-floor stock refused to text), hook A/B variants.
  - Template entry: save run as template (structure-only, dedupe
    by structure hash), one-tap apply; unfilled slots / unconfirmed
    licences block approval; beat-sync with null ratio when
    beatless (disclosed NOT beat-synced).
  - Clip entries: rights ack required, candidates with posting
    package + hook A/B, trend hashtags rejected, licence-unknown
    warning on every candidate. Transcript parser: timestamped
    lines, or plain text + total duration labelled estimated.
  - One approval queue: add/dedupe/cap 50, hook A/B choice
    (winner pre-selected as draft, locks after approval),
    approve-for-generation / reject / request-changes, blocked
    entries unapprovable. Persistence sanitizer demotes tampered
    approvals carrying blockers and strips smuggled `auditOnly`.
  - Generation handoff: approved entry -> existing batch queue
    (quota-counted, cost-capped, resulting draft approval-gated)
    with topic, verbatim detail, chosen hook and structure
    constraints in the job source text (≤1200 chars, trim
    disclosed). Prompt-level constraints, not hard render
    enforcement — disclosed on the entry.
  - Timeline downloads (Premiere XML / AE JSON / AE JSX) for
    clean reference entries only.
- `src/components/ModesPanel.tsx` — plain design-system surface
  (flat borders/colour, no gradients/pills): reference intake
  with live availability panel, template library + apply form,
  clip finder, approval queue with hook A/B radios, approve /
  queue-for-generation / timeline downloads. Queue + library
  persist per workspace in localStorage (disclosed in UI).
- Mounted as production sub-tab `modes`
  ("Reference, templates & clips") via `src/lib/uxNav.ts` +
  `ProductionQueueView`; `uxNav.test.ts` expectation updated.

## Evidence

- `bun test src/lib/batch22a.test.ts` — 21 pass / 0 fail
  (intake refusals, quota availability matrix, copy-block,
  stock floor, template ready/blocked, clip rights, queue ops,
  tamper demotion, UI source guards).
- Neighbours: batch21a/b/c + uxNav + a11y/studioUx/figmaUi —
  145 pass / 0 fail combined with batch22a.
- `tsc --noEmit` clean. Full suite + vite build not run by this
  worker (concurrent workers; coordinator).

## Gaps, ranked

1. Live reference analysis lane not connected (by design this
   batch): URL/file -> analysed metadata needs the server lane
   with quota-ledger reservation + media deletion; UI says so.
   No quota-snapshot endpoint exists, so quota is honestly
   "unknown" in the UI until one is added.
2. Queue/library persist on-device (localStorage), not in the
   workspace record; global drafts-waiting count does not include
   mode entries yet.
3. Generation constraints are prompt-level via batch-queue source
   text; render lane does not hard-enforce scene durations /
   caption grammar / beat cuts yet. Clip reframe/caption render
   likewise not executed from the queue.
4. Stock candidates have no UI feed yet (pipeline accepts them;
   sourcing-lane metadata wiring is a later batch).
5. Premiere/AE import still not human-verified (carried from B21).
