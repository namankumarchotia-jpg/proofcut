# Figma design → code (11 Dec 2026)

Source: Figma "ProofCut — Product Design"
(https://www.figma.com/design/XTbrn9QJ4b21TKRSuZ3ngP), 24 frames.
Implemented in the app's own stack/tokens — light `#F7F7F8`, white
cards, indigo `#4F46E5`, Inter Tight headings + Inter body, dark only
inside the 9:16 preview, status colour always paired with words.
No fake data, prices or metrics; unmeasured things stay TBD;
approval gates and auto-publish-off are unchanged.

## Where each frame landed

| Frame | Code |
|---|---|
| 01 Design system | `src/index.css` tokens + motion tokens; `src/components/FigmaUi.tsx` components |
| 02 Home | `OverviewView` start bar, action cards, drafts banner |
| 03 Create | `StudioView` style picker, pacing, stage progress, approval |
| 04 Upload | `UploadToReelView` 3 GB drag-drop, 1-2-3 steps, segment picker |
| 05 Agency | `AgencyClientsView` authorization, library, clip picker |
| 06 Approval | Upload draft checks + `ApprovalConfidencePanel` |
| 07 Mobile Home | Responsive sidebar→top bar, 44px targets, 16px phone inputs |
| 08 Settings | `SetupHealthView` plain provider summary first |
| 09 Results | `RunsResultsView` (existing) |
| 10 Voice | `VoiceMaterialInboxView` (existing) |
| 11 Full Auto | `FullAutoPanel` concept + why, draft only |
| 12 Desktop window | Electron shell + `DesktopUpdateBanner` (existing) |
| 13 Safe-zone guide | `SafeZoneGuide` overlay + toggle on upload preview |
| 14 Onboarding | Getting-started checklist in Settings |
| 15 Pricing TBD | `PricingTbdCard` — layout only, no invented prices |
| 16 Caption/timeline editor | Transcript-first caption editor in Upload drafts |
| 17 Ideas board | Research synthesis doc in workspace, patterns applied below |
| 18 Home concept | `CommandPalette` (Ctrl/Cmd+K) + `DraftWall` exceptions-first |
| 19 Create concept | `PacingVisualiser` + `ReelRecipeChips` before generation |
| 20 Approval concept | `ApprovalConfidencePanel` Pass/Check/Blocked + `AuthorizationTimeline` |
| 21 Evidence components | `EvidenceBadge` (measured n / n=1 / licence unknown / pending / TBD) |
| 22 Motion notes | `--motion-*` tokens, 120–180ms ease-out, reduced-motion honoured |
| 23 Accessibility | Focus ring floor, 44px targets, labels, skeleton `ScreenSkeleton` |

Pure logic lives in `src/lib/figmaUi.ts` with tests in
`src/lib/figmaUi.test.ts`. Everything derives from real workspace
data: draft-wall cards are actual pending/blocked drafts, confidence
rows are actual checks, the timeline reflects actual authorization
and clip status.
