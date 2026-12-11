# The Proof Slate — ProofCut v6 identity

Invented from scratch for ProofCut (11 Dec 2026 research winner,
51.5/55). A film slate re-imagined as a proof sheet: proof
(evidence, `n=`, receipts, approval) + cut (the edit, pacing, the
decisive moment) + Powerhouse freshness (labelled hypothesis,
never masquerading as evidence). Product name stays ProofCut;
"Drafts with receipts." is the register.

## Colour jobs (assignment, not decoration)

| Token | Hex | Job |
|---|---|---|
| `--paper` | `#FFF6E9` | cream canvas |
| `--surface` | `#FFFEFA` | card on cream |
| `--ink` | `#1A1611` | warm near-black text (16.81:1 on cream) |
| `--muted` | `#5C554B` | secondary text (6.87:1) |
| `--coral-deep` | `#B92C14` | the cut / a human decision: primary actions, approval gate, cut ticks, focus ring (5.71:1 on cream; white on it 6.12:1) |
| `--coral-bright` | `#FF5A3C` | decorative / on-dark only — never text on cream (2.89:1) |
| `--evidence` | `#3D2BC2` | evidence only: `n=` stamps, provenance, pacing benchmark (8.44:1) |
| `--approved` | `#0E6647` | passed gate / approved stamp only (6.51:1) |
| `--caution-text` / `--caution-fill` | `#7A4D00` / `#FFC24B` | caution & hypothesis only; ink text on the fill (11.20:1) |
| `--preview-ink` | `#14100D` | dark only inside 9:16 preview / timeline stage |
| `--border-strong` | `#8A7F70` | meaningful borders (3.67:1 non-text) |

Error stays a labelled deep red (`#991B1B`) with words + icon, so
coral-as-decision is never confused with coral-as-error. Colour is
never the only carrier: every state also has a stamp word.

## Type (open licence, free)

Inter Tight display, Inter reading/UI, JetBrains Mono evidence
voice (timecode, `n=`, slate fields, spec grids), Noto Sans
Devanagari fallback. Two voices: warm reading voice explains;
mono evidence voice proves.

## Motifs (`src/components/ProofSlate.tsx`)

- `ProofSlateMark` — slate tile, one diagonal coral cut, three
  ruler ticks. Original SVG geometry.
- `SlateStrip` — mono production fields (CLIENT / HOOK / TAKE /
  n= / STATE) over a 1.5px ink rule.
- `PacingTicks` / `CutDivider` — cut-ruler pacing scale.
- `ProofSeal` — approval/evidence/hypothesis stamp; the one
  delightful moment, lands in ~180ms.
- `EvidenceChip` — indigo mono `n=` stamp.
- `StageFrame` — 9:16 dark stage with coral corner brackets.
- Draft wall = contact sheet: uniform 9:16 frames, mono captions,
  state stamp, hook first.

## Shape & motion

Slate corners: 4px cards/inputs, 8px large panels, pill only for
stamps/chips. Cut-corner (`clip-path`) sparingly on primary
actions; focus removes the clip so the ring is never cut. Hard
offset shadow (`3px 3px 0 ink` at low opacity) on approval
surfaces only. Motion is cuts, not fades: 120–180ms snap confirms
a state change; `prefers-reduced-motion` resolves to zero. No
gradients, no glass, no looping ambient animation, no confetti.

## Voice

Slate-plain, state first: "Draft 3. Not approved. Evidence: n=3."
"Hypothesis — not measured yet." Never "viral", "AI magic",
invented scores, trend claims or urgency.
