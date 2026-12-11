# All-spheres improvement — 11 Dec 2026

Base: PR #58, main e44a064, 785 tests.

## Implemented
- Backend/security/performance: `GET /api/health/live` (only unauthenticated health route), authenticated `/api/health/ready`, sanitized `X-Request-Id`, immutable caching for hashed assets, `no-cache` index, no-store health.
- Agency: audit events are SHA-256 hash-chained (`prevHash`/`hash`), CSV export carries both, verifier detects tampering.
- ML/knowledge: confidence calibration — n=3 is soft evidence, never a hard rule; hard rules require n>=10, >=3 sources, known licence.
- Generation: deterministic preflight for hook length, scene duration, caption/voiceover duplication, digits in voiceover, voice density.
- UI/accessibility: live system-status strip with `aria-live`, plain approval/auto-publish wording.
- Sell-readiness: readiness scorecard counts verified signals only and explicitly is not a quality/sales score; live E2E and licence remain owner blockers.
- Desktop: existing unsigned-update safety retained (`autoDownload=false`); no signing claim added.

## Honest score movement
Engineering/backend/agency evidence improves modestly. Overall product score does not jump: live generation proof, licence/pricing, CI workflow activation, pilot evidence, and signed desktop remain gated. Claude 5.5 / ChatGPT 5.9 standards remain the reference until those proofs exist.
