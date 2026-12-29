# Batch 31 lane D — problem hunt + new options (14 Dec 2026)

Local only. No push/PR/merge/publish. Zero quota: every guard is a pure
function, no provider call. Approval gate and licence honesty are
unchanged — nothing here approves, posts, spends, or clears rights.
No invented metrics: verdicts are pass/warn/block with disclosed
reasons; unmeasured stays labelled unmeasured.

Scope: read `docs/batch23..30-new-options.md` first to avoid rebuilds.
Hunted modules NOT covered by lanes A–C (avoided specialists,
knowledgeEvidence, judgeRecord, improvementSuggestions,
stanceDetector, night/trend, ffprobe/dns, renderPlan, pipelines,
types, store): `agencyClients`, `inboxTriage`, `groundingPolicy`,
`seamLint`, `personalMode`. All defects below were probed with
throwaway scripts (`/tmp/probe31.ts`, `/tmp/probe31b.ts`) before
building, and are pinned as legacy-behaviour tests.

## Defects found (all probed, not guessed)

1. **agencyClients approval/authorization fails open.**
   `decideAgencyClip({status:'whatever'}, 'client', 'approve')` →
   `{ok:true, status:'approved'}` (unknown status falls into the
   client branch). `checkAuthorization` with an invalid `Date` →
   active (NaN comparison). `platforms:'youtube'` (string) +
   platform `'tube'` → active (substring `includes`).
   `expiresAt:'2099-02-31'` → still active on 2099-03-02
   (`Date.parse` roll-over). `validateClipSegment(null, true, NaN)`
   → ok 0–1s; a 9999s segment passes against a NaN known duration.
2. **agencyClients intake stores corrupt identity/dates.**
   Expiry `2026-02-31` accepted; already-expired `2020-01-01`
   authorization accepted as a fresh record; `attestedAt:'junk-now'`
   and `revokedAt:'garbage'` stored verbatim.
   `normalizeInstagramHandle('https://fakeinstagram.com/creator')`
   → `creator`; `instagram.com/p/ABC123` → handle `p`.
   `normalizeYouTubeChannel('https://fakeyoutube.com/@creator')` →
   `@creator`; arbitrary text `not a channel !!!` and
   `javascript:alert(1)` kept as the "channel".
   `auditCsvFilename('ws','../../etc/passwd')` → filename containing
   path separators.
3. **inboxTriage draft guard leaks; triage misses safety; queue
   buries safety.** `validateSafeInboxDraft` passed with zero
   warnings: an email address, `+91 98765 43210`, `five thousand
   rupees`, generic UPI `creator@okbank`, bare `example.com`,
   `bit.ly/abc`, `The code is 482910`, `Price is 5000 only`,
   `I will deliver tomorrow, deal done`, spaced-dot
   `example . com / pay`, and `₹5,000` (comma defeats the trailing
   `\b`). Triage missed `I want to die` placed after the 2000-char
   sanitize slice and with a zero-width joiner inside it; sanitize
   kept bidi/zero-width characters. `sortInboxQueue` ranked a brand
   enquiry above a `safety_flag` item whose status was not
   `needs_human_only`.
4. **groundingPolicy quota fails open on corrupt state.**
   `decide()` with `callsThisRun: NaN` or `capPerRun: NaN` →
   `useGrounding:true` (NaN comparisons spend the one grounded
   call). A probe dated 2099 stays "available" (negative age never
   exceeds TTL). `recordOutcome` with `retryAfterSec:-9999` sets
   `retryNotBefore` in the past so the next `decide()` retries
   immediately; `Infinity` throws `RangeError`.
   `buildGroundingRunRecord({status:'ok', callsMade:NaN,
   callsCap:NaN})` stores NaN counts with
   `factsNotSearchVerified:false`.
5. **seamLint reads negated cues as cover.** `soundCue:'no b-roll
   cover, do not overlap audio'` → `hard_cut_ok` with 0.45s overlap.
   Unknown type `talking_head_closeup` on both sides → `hard_cut_ok`
   claiming the visual source changes. NaN/negative/0.1s durations
   still get an invented 0.3s overlap, longer than the scene.
6. **personalMode licence note (specced below, not built).**
   `approvalLicenceGateForMode('agency', note)` returns ok with no
   warning for `undefined`, `''`, `CC BY-NC 4.0`, `editorial only`,
   `all rights reserved`, `licence expired`, `no licence` — only
   unknown/unverified wording is gated. Same in personal mode (no
   warning, no attestation). Whether a restrictive-but-known licence
   should block approval, warn, or require attestation is a product/
   licence policy call for the owner, so it is specced, not built.

## Built dry: `src/lib/batch31Options.ts` (+ `batch31Options.test.ts`, 10 pass)

New files only; no existing file edited. Each guard returns
`{verdict:'pass'|'warn'|'block', reasons, warnings, value}` and
fails closed on corrupt/unmeasured input.

1. **Strict agency approval integrity** — `strictAgencyDecision`,
   `strictAgencyAuthorization`, `strictClipSegment`. Status/actor/
   action/platform enums validated before the legacy two-stage
   decision runs (garbage status can never reach `approved`);
   invalid clock, string platforms, non-calendar expiry, missing
   authoriser, unparseable revocation all block; segment numbers
   must be real finite numbers (no `null→0`/`true→1` coercion) and
   a corrupt known duration blocks instead of passing unverified
   (absent duration = disclosed warn). Driver: agency approval is
   the buyer-facing trust gate; a corrupt record approving itself
   is the worst failure mode. Quota/cost: none. Licence: re-checks
   authorization scope/expiry, never clears rights. Approval:
   human two-stage flow unchanged, auto-publish still off.
2. **Strict agency client intake + audit filename** —
   `strictAgencyClientIntake`, `strictAuditCsvFilename`,
   `isRealIsoDate`. Real calendar dates only; already-expired or
   revoked authorization cannot be recorded as fresh; attestation
   time must be a valid ISO timestamp; Instagram/YouTube identity
   must be a verifiable handle/id or a URL on the exact host
   (reserved IG paths like `/p/` rejected, arbitrary text rejected);
   no authorization = recorded with a disclosed warn, still no clip
   actions. Audit filename sanitises both segments (`undated` when
   the date is corrupt). Driver: the client library is the agency's
   proof of permission; fake-host handles and impossible dates
   poison it. Quota/cost: none. Licence: records who authorised
   what, does not verify the agreement (existing honesty note
   stands).
3. **Strict inbox draft/triage/queue** — `strictInboxDraft`,
   `strictInboxTriage`, `strictInboxQueueOrder`. Draft guard BLOCKS
   (instead of silently rewriting) on email, phone-like digit runs,
   generic UPI handles, bare/spaced/shortener domains, numeric and
   spelled-out prices, code/PIN references, binding/delivery
   promises, payment-detail language — after neutralising
   zero-width/bidi tricks. Triage scans the full message in chunks
   (cap 20k chars, remainder disclosed as unmeasured, never a
   silent prefix pass) so safety language anywhere blocks AI
   drafting. Queue order puts `safety_flag` first regardless of
   status and discloses corrupt timestamps. Driver: inbox replies
   are where a creator can leak payment details or miss a crisis
   message; both are trust/safety failures, not quality nits.
   Quota/cost: none (deterministic, pre-LLM). Approval: creator
   still approves and sends personally.
4. **Strict grounding quota decision** — `strictGroundingDecision`,
   `strictGrounding429`, `strictGroundingRunRecord`. Pure decision:
   NaN/fractional/negative call counts or caps, corrupt or
   future-dated probes, and rate-limit probes without a valid retry
   time all resolve to do-not-spend + `factsNotSearchVerified:true`;
   quota-exhausted and in-cooldown probes honoured; a clean
   available/expired/absent probe may spend the single capped call.
   `retryAfterSec` sanitised to 1s–1h with a disclosed 60s default
   (never an immediate retry, never a crash). Run record rejects
   NaN/over-cap counts, and `ok` with zero calls and no cache hit
   still labels facts not search-verified. Driver: grounding quota
   is the scarcest resource in the run; corrupt state must not
   spend it or launder unverified claims as verified. Quota/cost:
   saves calls; spends none itself.
5. **Strict seam plan** — `strictSeamPlan`. Validates scene
   durations/types/cues (corrupt = block, seams unmeasured);
   strips negated cover/overlap cues before planning (disclosed
   warn); unknown visual types become `needs_review`, never
   `hard_cut_ok`; overlap capped at half the shorter scene instead
   of an invented 0.3s. Driver: talking-head jump cuts are a
   visible quality defect; a planner that reads "no b-roll" as
   cover ships them silently. Quota/cost: none. Approval: flagged
   seams stay a human prompt, as seamLint intends.

## Specced, not built

- **Personal/agency licence-note gate** (defect 6): route the note
  through `licenceRules` (NC/ND/editorial/revoked/expired prose)
  plus missing-note handling; agency = block or attestation per
  owner policy, personal = warn + recorded attestation. Needs the
  owner's policy call on restrictive-but-known licences before
  building; cost/quota none, licence honesty is the whole point.
- **Inbox draft false-positive tuning**: strict blockers will
  occasionally block a harmless draft (e.g. a year range read as a
  phone run). Measure against real creator drafts before wiring as
  a hard gate; until then wire as block-with-reason + creator
  rewrite, never auto-send.

## Rejected (honest rebuilds)

- **Another caption/hook/beat scorer or preset pack** — exists
  (batches 23–30); the defects are validation around existing
  modules, not missing scores.
- **Silently rewriting inbox drafts** (legacy strip-and-warn) —
  rejected: a rewritten draft can still carry the promise/price in
  other words; blocking with the reason keeps the creator author.
- **Trusting the largest/any probe or retry value** — rejected:
  corrupt quota state is unmeasured, not evidence; picking a value
  invents quota.
- **Fuzzy host matching for client identity** (`includes
  instagram.com`) — rejected: that is exactly the fake-host defect;
  exact-host URL parsing or a bare handle only.
- **Auto-fixing agency records** (clamping Feb-31, dropping
  revocation) — rejected: authorization records are evidence;
  corrupt evidence blocks and gets fixed by a human.

## Owner fixes owed (wiring, existing files — not done here)

1. `agencyClients.ts`: `decideAgencyClip` unknown-status fallthrough,
   `checkAuthorization` invalid-Date/string-platforms/roll-over
   expiry, `validateAgencyClientInput` date/identity validation,
   `auditCsvFilename` date sanitisation — or call the strict guards
   at the server/UI call sites.
2. `inboxTriage.ts`: draft blockers, full-length chunked triage,
   zero-width/bidi handling, safety-first queue order.
3. `groundingPolicy.ts`: `decide()` NaN/future-probe handling,
   `recordOutcome` retry sanitisation, run-record count validation.
4. `seamLint.ts`: negated-cue handling, unknown-type verdict,
   overlap cap vs scene duration.
5. `personalMode.ts`/`reviewFixRound2.ts`: licence-note policy
   decision (specced above), then gate/warn accordingly.

## Verification

`bun test src/lib/batch31Options.test.ts` — 10 pass, 0 fail,
103 expect() calls. Legacy defects pinned alongside strict
behaviour. Targeted test only, per lane instructions; full suite
not run. New files only: `src/lib/batch31Options.ts`,
`src/lib/batch31Options.test.ts`, `docs/batch31-new-options.md`.
