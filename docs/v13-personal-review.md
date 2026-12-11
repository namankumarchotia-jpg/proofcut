# V13 — Personal + Review/Repair (11 Dec 2026)

Figma file XTbrn9QJ4b21TKRSuZ3ngP, frames 31:22 Home, 31:63 Create,
31:104 Approval, 31:138 Personal, 31:169 Review, 31:202 Components.

Implemented in code: single licence wording (`Licence: CHECK`),
measured XOR hypothesis chip, provider+estimated cost+cap before
generating, amber Personal banner + cards, Review & Quick-Repair
panel (preview, quick repair from real signals, receipt with only
recorded values, Agency watched-90% approve gate, Personal approval
optional, auto-publish off). Pure logic: `src/lib/v13Review.ts`.

Specialist free wins: FFmpeg analysis pack (`server/ffmpegAnalysis.ts`
— scdet/silencedetect/blackdetect/two-pass loudnorm parsers, LGPL
allowlist excluding GPL cropdetect/eq/hqdn3d/delogo) and Playwright
+ axe visual QA (`e2e/visual-qa.spec.ts`, `npm run qa:playwright`).

Honest limits: Playwright browsers are not installed by `bun install`;
run `npx playwright install chromium` once. FFmpeg parsers are
unit-tested on log shapes; golden-clip precision/recall not yet run,
so no accuracy claim. Live E2E generation proof still pending Shiv.
