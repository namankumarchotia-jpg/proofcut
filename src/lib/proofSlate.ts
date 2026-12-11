/**
 * The Proof Slate — ProofCut's v6 signature identity, invented from
 * scratch (11 Dec 2026 research, 51.5/55): a film slate re-imagined
 * as a proof sheet. Evidence-indigo slate shell, slate ink, deep coral reserved for
 * the cut / a human decision, indigo demoted to evidence only,
 * amber for hypothesis/caution, green only for a passed gate.
 * Colour is never the only carrier — every state also has a stamp
 * word. Tokens here mirror src/index.css; tests pin both.
 */
export const PROOF_SLATE_TOKENS = {
  paper: '#E7EAF6',
  surface: '#FFFFFF',
  ink: '#171A2E',
  muted: '#454B66',
  coralDeep: '#B92C14',
  coralHover: '#8F210E',
  coralBright: '#FF5A3C',
  coralSoft: '#FDECE6',
  evidenceIndigo: '#3D2BC2',
  evidenceSoft: '#E9E6FB',
  approved: '#0E6647',
  cautionText: '#7A4D00',
  cautionFill: '#FFC24B',
  cautionSoft: '#FFF3D6',
  error: '#991B1B',
  previewInk: '#14100D',
  borderStrong: '#6E7699',
  borderHairline: '#C6CCE4',
} as const;

/** WCAG 2.x relative-luminance contrast ratio for two #RRGGBB colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const h = hex.replace('#', '');
    const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Cut-ruler tick count for a pacing value: one tick per planned cut
 * in a 30s reel, clamped so the ruler stays legible. Invalid pacing
 * falls back to a neutral 5 ticks — never an invented measurement.
 */
export function pacingTickCount(secondsPerShot: number, targetSeconds = 30): number {
  if (!Number.isFinite(secondsPerShot) || secondsPerShot <= 0) return 5;
  return Math.min(24, Math.max(3, Math.round(targetSeconds / secondsPerShot)));
}

export type ProofSealVariant = 'decision' | 'approved' | 'blocked' | 'evidence' | 'hypothesis';

/** Stamp wording: state first, plain, never a score or a trend claim. */
export function proofSealLabel(variant: ProofSealVariant, detail?: string): string {
  const base = {
    decision: 'Needs your decision',
    approved: 'Approved',
    blocked: 'Blocked',
    evidence: 'Evidence',
    hypothesis: 'Hypothesis — not measured',
  }[variant];
  return detail ? `${base} · ${detail}` : base;
}

/** Slate-strip line: CLIENT / HOOK / TAKE / n= / STATE, mono fields. */
export function slateStripText(fields: readonly (readonly [string, string])[]): string {
  return fields.map(([label, value]) => `${label} ${value}`).join(' / ');
}
