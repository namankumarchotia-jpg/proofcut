# Batch 30 piece C — ffprobe verification + DNS resolve-and-pin (dry builds)

Local only. No push/PR/merge/publish. New files only:
`server/ffprobeVerify.ts` (+test), `server/dnsPin.ts` (+test), this doc,
`src/lib/batch30Options.ts` (+test), `docs/batch30-new-options.md`.
No existing file edited — wiring points below are specced for the owning
batch, not hooked in here (parallel agents own wiring/render-plan).
Approval gate on (auto-publish OFF); licence surfaced, never cleared;
zero quota: tests inject runners/resolvers, no live process/network.

## 1. ffprobe stream verification — `server/ffprobeVerify.ts`

Implements the design owed in `docs/batch29-wiring-sniff-ffprobe.md` §5.

- `verifyStagedMediaWithFfprobe({stagedPath, declaredKind, filename,
  sniffedFamily, expectAudio, runner?, ffprobePath?, timeoutMs?,
  maxOutputBytes?})`. Default runner is `execFile` with an argument
  array (`-v error -show_format -show_streams -of json <path>`), no
  shell, hard timeout (default 10s), output cap (default 1 MiB),
  SIGKILL on timeout. Option-like staged paths (leading `-`) refused.
- `verifyProbeJson(probe, input)` (pure): container vs sniffed family
  and claimed extension (disagreement blocks), stream presence by
  declared kind (attached-pic/audio-only passed off as video blocks;
  1-frame "video" blocks; audio declared with motion video blocks),
  codec allow-lists (render-decodable video/audio/image sets),
  dimensions 16..7680px, duration (0, 4h], fps ≤240 (absent fps warns
  unmeasured), audio channels/sample-rate sanity, stream duration
  beyond container duration (truncated) blocks, expected-audio absent
  blocks / unspecified silent source warns. Bounds are disclosed
  planning defaults, not measurements.
- Verdicts: `verified` / `blocked` (corrupt, truncated, mismatched,
  non-zero ffprobe exit, oversized output) / `unmeasured` (missing
  ffprobe binary named as such, timeout, unparseable output, invalid
  path/timeout). Unmeasured never passes and `verified` is true only
  on the verified verdict.
- `ProbeSummary` is the persistable record (container, codecs,
  dimensions, duration, fps, audio presence, measuredAt, method,
  version); `sanitizeProbeSummary` re-validates on load, malformed or
  foreign-version records degrade to null = unmeasured, never a stored
  verdict.

### Wiring points (specced, not hooked — owning batch)

1. Chunked-upload completion + raw streamed upload, after the batch-29
   sniff gate and digest re-verification, before staging is quoted as
   verified media: probe the assembled file; `blocked` rejects intake
   (409 shape), `unmeasured` follows the sniff gate's mode rule
   (agency blocks, personal warns disclosed).
2. `resolveMediaUpload`: persist `ProbeSummary` in the digest sidecar
   (`<uploadId>.digests.json` sibling field), sanitize on read; old
   uploads without a summary stay unmeasured, never backfilled.
3. Remote/stock media after download (see §2): sniff + probe the
   downloaded bytes before use; probe summary joins the licence record
   for approval recompute (licence itself still surfaced, not cleared).
4. Approval/render gate: recompute from the sanitized summary (kind,
   container, audio presence vs the run's declared shape); a summary
   whose measuredAt predates a scene/file change is stale = unmeasured.
5. Desktop bundle: ship ffprobe beside ffmpeg; until then the missing-
   binary path is the honest unmeasured disclosure, not a silent pass.

Limits: probing proves decode shape, not full decode (a file can probe
clean and still fail mid-render), not content safety, not licence.
Full-decode verification (`ffmpeg -v error -i in -f null -`) is a
separate, costlier step — specced here, not built.

## 2. DNS resolve-and-pin — `server/dnsPin.ts`

- `planPinnedFetch({url, resolver?, nowISO?, timeoutMs?})`: URL text
  audit first (https only, no credentials, localhost/.local/.internal/
  underscore hosts block — same shape as `auditRemoteMediaUrl`), then
  resolve via the injected resolver (default: `dns.resolve4/6` with
  TTL, live path only), validate **every** answer, pin the first
  validated address. IP-literal hosts validate directly, no resolver.
- Ranges: IPv4 mirrors `audioProcessing.isSafeRemoteMediaUrl` /
  batch-28 `ipv4BlockReason` (0/8, RFC1918, loopback, link-local/
  metadata 169.254/16, CGNAT 100.64/10, 192.0.0/24, benchmarking,
  multicast, reserved/broadcast) plus TEST-NET documentation ranges,
  192.88.99/24 and leading-zero-octet refusal. IPv6 (full expansion
  parser): unspecified, loopback, link-local fe80::/10, ULA fc00::/7,
  multicast, documentation, Teredo, NAT64, 6to4, discard-only, and
  IPv4-mapped forms all block (mapped forms must be pinned as IPv4
  explicitly).
- Fail-closed: mixed public+private answers, empty/malformed answers,
  >32 answers, invalid TTL, resolver failure/timeout — nothing is
  pinned and `validatedAddresses` is emptied so no caller can pick the
  "good" answer out of a rebinding-shaped response.
- Pin plan carries `hostHeader` + `sniServername` (the hostname, never
  the IP), `pinTtlSec` = min answer TTL capped at 300s (no-TTL answers
  capped with the rebinding window disclosed; TTL 0 = single-use),
  `pinExpiresAtISO`.
- `planPinnedRedirectChain({urls, resolver})`: every hop re-audited
  and re-resolved, https downgrade blocks, loops block, >5 redirects
  block; a blocked hop stops the chain (later hops never planned).

### Honest limit — `fetchReady` stays false

This is a plan, not a fetch. `fetchReady: false` on every result until
the live fetch path (stockMedia/remote download, owning batch)
actually: connects to `pinnedAddress` (custom lookup/agent, no
re-resolution at connect time — re-resolving reopens DNS-rebinding
TOCTOU), sends `Host: hostHeader`, sets TLS SNI + certificate
validation to `sniServername`, follows only redirect hops that were
planned, and re-plans after `pinExpiresAtISO`. Until that lands,
`auditRemoteMediaUrl.fetchReady` and this module agree: no remote
fetch is proven safe by hostname text or by this plan alone.

## Verification

`bun test server/ffprobeVerify.test.ts server/dnsPin.test.ts` — 17
pass, 0 fail (injected runner/resolver; timeouts exercised with 20ms
budgets; no live ffprobe/DNS in tests). Strict `tsc` on the new files
clean. Neighbouring suites unchanged (see batch30-new-options.md).
