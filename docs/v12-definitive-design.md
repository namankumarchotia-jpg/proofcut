# V12 definitive design (11 Dec 2026)

Shiv could not decide, so the decision was made with evidence.

## Directions generated in Figma (Home + Create + Approval each)
- A Evidence Slate Refined — indigo-slate shell, white object-cards
- B Ink Studio — dark editor shell, cream paper cards
- C Editorial Cut — newspaper rules, sharp corners, red pencil
- D Reel Stage — deep indigo stage, 9:16 first

Figma: ProofCut — Product Design, V12 frames at y=36500 (directions),
decision board 28:36, components 28:62, winner production 28:96–28:862.
Variables: "ProofCut v12 Definitive" collection. Prototype:
Home → Create → Approval → Home (Smart Animate).

## Rubric (/100)
First impression 15, agency trust 20, creator speed 15,
uniqueness/not-AI-looking 20, accessibility 15, implementability 15.

| Direction | Score | Verdict |
|---|---:|---|
| A Evidence Slate Refined | 92 | **Winner** — trust, speed, accessibility, implementable |
| C Editorial Cut | 81 | Unique, newspaper/beige-adjacent, slower scanning |
| B Ink Studio | 78 | Striking, dark takeover + agency readability risk |
| D Reel Stage | 74 | Creator energy, clutter + contrast risk |

## Winner refinement: glass + neon hint (Shiv addition)
- Frosted glass (`pc-glass`, `pc-glass-dark`): backdrop blur 18px,
  translucency, border highlight — only on preview/process/overlay
  surfaces (Behind the scenes, Approval confidence, Full Auto
  Powerhouse, Needs-you-first).
- Neon hint (`pc-neon-*`): indigo evidence, coral decision, amber
  Powerhouse glow — moments only, never dark-neon overload.
- Fallbacks: solid surface without backdrop-filter support;
  `prefers-reduced-transparency` forces solid; reduced-motion
  removes glow shadows. Text colours unchanged, v11 contrast
  ratios still hold (ink/paper 14.30:1, muted/paper 7.14:1).

Honesty labels, human approval and auto-publish-off unchanged.
