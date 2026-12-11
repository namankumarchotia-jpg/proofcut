/**
 * ProofCut logo v8 — Shiv's sketch refined: a tall line (timeline stem)
 * with a P-figure at the top, zigzag cut in the lower stem, scissors at
 * the cut, and a base circle pivot/proof seal. Colours decided in the
 * Proof Slate system: ink structure, coral only for cut/decision,
 * indigo evidence ticks, amber seal. See docs/proofcut-logo.md.
 */
export function ProofCutMark({
  size = 40,
  variant = 'primary',
  label = 'ProofCut logo',
}: {
  size?: number;
  variant?: 'primary' | 'dark' | 'mono-ink' | 'mono-cream';
  label?: string;
}) {
  const ink = variant === 'dark' || variant === 'mono-cream' ? '#E7EAF6' : '#171A2E';
  const coral = variant.startsWith('mono') ? ink : '#B92C14';
  const indigo = variant.startsWith('mono') ? ink : variant === 'dark' ? '#9D8FFF' : '#3D2BC2';
  const amber = variant.startsWith('mono') ? 'none' : '#FFC24B';
  const pivot = variant === 'dark' || variant === 'mono-cream' ? '#14100D' : '#E7EAF6';
  return (
    <svg width={size * 0.75} height={size} viewBox="0 0 240 320" role="img" aria-label={label} className="shrink-0">
      <rect x="53" y="24" width="22" height="152" fill={ink} />
      <path
        fillRule="evenodd"
        fill={ink}
        d="M53 24 H78 C128 8 178 38 202 92 C178 146 128 168 75 154 V176 H53 Z M82 54 C116 42 150 58 166 92 C150 124 116 138 82 128 Z"
      />
      <path d="M56 20 C108 0 164 20 198 74" fill="none" stroke={indigo} strokeWidth="7" strokeLinecap="round" strokeDasharray="1 15" />
      <polyline points="64,176 98,198 56,220 94,242 64,264" fill="none" stroke={coral} strokeWidth="20" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="64" cy="288" r="25" fill={amber} stroke={ink} strokeWidth="8" />
      <circle cx="64" cy="288" r="6" fill={coral} />
      <g fill={coral}>
        <polygon points="168,218 104,188 112,176 176,208" />
        <polygon points="168,218 108,250 118,260 176,228" />
        <polygon points="170,218 188,196 198,204 178,224" />
        <polygon points="170,218 190,242 198,234 178,214" />
      </g>
      <g fill="none" stroke={coral} strokeWidth="12">
        <ellipse cx="198" cy="184" rx="17" ry="26" transform="rotate(24 198 184)" />
        <ellipse cx="202" cy="254" rx="17" ry="26" transform="rotate(-24 202 254)" />
      </g>
      <circle cx="170" cy="218" r="9" fill={pivot} stroke={coral} strokeWidth="5" />
    </svg>
  );
}

export function ProofCutLockup({ size = 44 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <ProofCutMark size={size} />
      <span className="text-xl font-bold tracking-tight text-[#171A2E]">
        Proof<span className="text-[#B92C14]">Cut</span>
      </span>
    </span>
  );
}
