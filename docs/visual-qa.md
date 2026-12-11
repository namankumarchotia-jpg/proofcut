# Visual QA harness

Real headless-browser screenshots of the four key screens — **Home, Create,
Approval, Editor** — at **desktop (1440×900)** and **mobile (390×844)**,
plus a dated report with a defect-list template to fill in by eye.

The harness never fakes a shot: a screen is only photographed after its
marker element is verified present in the live page, the returned bytes
must be a real PNG, and anything that could not be captured is labelled
in the report instead of being substituted with another screen's image.

## Run it

```bash
npm run dev          # terminal 1 — app on http://127.0.0.1:3000
npm run qa:visual    # terminal 2
```

Options: `--url`, `--out <dir>`, `--screens home,create,approval,editor`,
`--viewports desktop,mobile`, `--full-page`, `--timeout-ms`. See
`npm run qa:visual -- --help`.

## Browser requirement (no new dependency)

Capture uses an **installed Chrome/Chromium** driven over the DevTools
protocol with Node built-ins only — no Playwright/Puppeteer install.
Discovery order: `$PROOFCUT_CHROME_PATH` / `$CHROME_PATH` (explicit; a
missing file there is reported, not silently bypassed), then `PATH`
(`google-chrome`, `chromium`, …), then common install paths.

## Where snapshots land

Precedence: `--out` > `$PROOFCUT_SNAPSHOTS_DIR` > a sibling `../snapshots`
directory if one already exists (the distillation-workspace layout) >
`./snapshots` in the repo (gitignored).

Naming: `YYYY-MM-DD-visualqa-<screen>-<viewport>.png`, e.g.
`2026-12-11-visualqa-home-desktop.png`, plus
`YYYY-MM-DD-visualqa-report.md`. Existing files are never overwritten —
re-runs get `-2`, `-3`, … suffixes. The `visualqa` infix keeps harness
shots distinct from Figma frames and hand-labelled snapshots.

## Failure modes are labelled, with distinct exit codes

| Exit | Meaning |
|---|---|
| 0 | Complete — every requested screen/viewport captured |
| 1 | Partial — some screens unavailable/failed (see report) |
| 2 | **NOT RUN** — no headless browser, or app unreachable at `--url` |

A NOT RUN run writes only the report (headed NOT RUN, with the reason and
how to fix it) and **zero PNGs**. It is not a visual check of anything.

Per-screen honesty notes:

- **Editor** needs a draft with scenes in the workspace (the timeline
  editor only renders then). Without one it is reported `unavailable`
  with the reason — generate/open a draft and re-run.
- **Approval** captures the drafts/upload approval surface. Approve /
  Reject controls only render when a draft is waiting; the report records
  whether an Approve button was actually present in the shot.
- Navigation is by accessible label (sidebar on desktop, bottom nav on
  mobile), matching the app's tab-state routing. If labels change, the
  affected screen fails with a "nav control not found" message rather
  than photographing the wrong screen.

## Defect list

Every report ends with a defect-list template: a checklist per captured
shot (layout, text, controls, states) and an explicit NOT CAPTURED block
for gaps. Fill it in by eye — the harness captures, it does not judge
design, and a screen must not be signed off from another screen's shot.

## Code

- `scripts/visual-qa/config.ts` — screens/viewports, naming, paths, args, report + defect template (pure, no I/O)
- `scripts/visual-qa/cdp.ts` — browser discovery + DevTools-protocol capture
- `scripts/visual-qa/harness.ts` — orchestration with injected deps (failure modes unit-tested)
- `scripts/visual-qa/run.ts` — CLI wiring
- `scripts/visual-qa/visualQa.test.ts` — `bun test scripts/visual-qa/visualQa.test.ts`

## Playwright + axe (V13)

`npm run qa:playwright` (install browsers once:
`npx playwright install chromium`) runs `e2e/visual-qa.spec.ts` at
1440×900 and 390×844 with Personal Mode seeded: no horizontal
overflow, at most one "Needs you first", Review & Quick-Repair
visible, Create shows provider+cost before generating, and zero
axe serious/critical violations. Screenshots land in `snapshots/`
(gitignored); use seeded/demo data only — no client media in
public artifacts, 7-day retention.
