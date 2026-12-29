import type { ReactNode } from 'react';
import { pacingTickCount, proofSealLabel, type ProofSealVariant } from '../lib/proofSlate';

/**
 * The Proof Slate signature components (v6 identity, invented for
 * ProofCut): slate-tile cut mark, cut-ruler pacing ticks, mono
 * evidence stamps, slate strips, approval seal, 9:16 stage frame.
 * Original SVG geometry only — no borrowed marks or assets.
 * Colour always pairs with a word; motion is a 120–180ms cut-in
 * and resolves to zero under prefers-reduced-motion (index.css).
 */

/** Slate tile split by one diagonal cut, three ruler ticks below. */
export function ProofSlateMark({ size = 32, label }: { size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="shrink-0"
    >
      <rect x="1" y="1" width="30" height="30" rx="4" fill="#171A2E" />
      <line x1="3" y1="19" x2="29" y2="30" stroke="#FF5A3C" strokeWidth="4" strokeLinecap="round" />
      <rect x="5" y="24" width="2" height="5" fill="#E7EAF6" />
      <rect x="10" y="24" width="2" height="5" fill="#E7EAF6" />
      <rect x="15" y="24" width="2" height="5" fill="#E7EAF6" />
    </svg>
  );
}

/** Cut-ruler ticks: one tick per planned cut, every 5th is coral. */
export function PacingTicks({
  secondsPerShot,
  targetSeconds,
  label,
}: {
  secondsPerShot: number;
  targetSeconds?: number;
  label?: string;
}) {
  const count = pacingTickCount(secondsPerShot, targetSeconds);
  // Corrupt pacing is unmeasured (NaN): render no ticks, never a
  // neutral invented ruler.
  if (!Number.isFinite(count)) {
    return <span role="img" aria-label={label ?? 'Cut ruler: pacing unmeasured'} />;
  }
  return (
    <span className="inline-flex items-end gap-[3px]" role="img" aria-label={label ?? `Cut ruler: about ${count} cuts`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`w-[2px] ${i % 5 === 4 ? 'h-3.5 bg-[#B92C14]' : 'h-2.5 bg-[#6E7699]'}`}
        />
      ))}
    </span>
  );
}

/** Ruler divider with a diagonal cut slash — section breaks. */
export function CutDivider({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3" aria-hidden={label ? undefined : true}>
      <span className="tick-ruler h-2.5 flex-1" aria-hidden="true" />
      <span className="font-evidence text-sm font-semibold text-[#B92C14]" aria-hidden="true">/</span>
      {label && <span className="font-evidence text-[11px] font-semibold uppercase tracking-[0.14em] text-[#454B66]">{label}</span>}
      <span className="tick-ruler h-2.5 flex-1" aria-hidden="true" />
    </div>
  );
}

const SEAL_STYLES: Record<ProofSealVariant, string> = {
  decision: 'border-[#B92C14] bg-[#FDECE6] text-[#8F210E]',
  approved: 'border-[#0E6647] bg-[#E6F2EC] text-[#0E6647]',
  blocked: 'border-[#991B1B] bg-[#FDECEA] text-[#991B1B]',
  evidence: 'border-[#3D2BC2] bg-[#E9E6FB] text-[#3D2BC2]',
  hypothesis: 'border-dashed border-[#7A4D00] bg-[#FFC24B] text-[#171A2E]',
};

/**
 * Approval/evidence stamp. Lands once (seal-land, ~180ms); the word
 * carries the meaning, colour only reinforces it.
 */
export function ProofSeal({
  variant,
  detail,
  humanApprovalAttested,
  children,
}: {
  variant: ProofSealVariant;
  detail?: string;
  /** Required true when variant is 'approved': attests a real human approval. */
  humanApprovalAttested?: boolean;
  children?: ReactNode;
}) {
  return (
    <span
      className={`proof-seal font-evidence inline-flex min-h-7 -rotate-2 items-center border-[1.5px] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${SEAL_STYLES[variant]}`}
    >
      {children ?? proofSealLabel(variant, detail, { humanApprovalAttested })}
    </span>
  );
}

/** Mono evidence chip: indigo is evidence-only in this identity. */
export function EvidenceChip({ sampleSize, children }: { sampleSize?: number; children: ReactNode }) {
  return (
    <span className="font-evidence inline-flex min-h-6 items-center gap-1.5 border border-[#3D2BC2] bg-[#E9E6FB] px-2 py-0.5 text-[11px] font-semibold text-[#3D2BC2]">
      {sampleSize !== undefined && <span>n={sampleSize}</span>}
      <span>{children}</span>
    </span>
  );
}

/**
 * Slate strip: mono production fields over a 1.5px ink rule.
 * Information, not decoration — CLIENT / HOOK / TAKE / n= / STATE.
 */
export function SlateStrip({ fields }: { fields: readonly (readonly [string, string])[] }) {
  return (
    <p className="slate-strip font-evidence flex flex-wrap gap-x-4 gap-y-1 border-b-[1.5px] border-[#171A2E] pb-1.5 text-[11px] uppercase tracking-[0.12em] text-[#454B66]">
      {fields.map(([label, value]) => (
        <span key={label}>
          <span className="font-semibold text-[#B92C14]">{label}</span>{' '}
          <span className="text-[#171A2E]">{value}</span>
        </span>
      ))}
    </p>
  );
}

/**
 * 9:16 stage frame: dark preview surround with corner brackets.
 * Dark exists only here — preview, timeline and process stage.
 */
export function StageFrame({
  children,
  label,
  className = '',
}: {
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  const corner = 'pointer-events-none absolute h-4 w-4 border-[#FF5A3C]';
  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label}
      className={`relative bg-[#14100D] text-[#E7EAF6] ${className}`}
    >
      <span aria-hidden="true" className={`${corner} left-1.5 top-1.5 border-l-2 border-t-2`} />
      <span aria-hidden="true" className={`${corner} right-1.5 top-1.5 border-r-2 border-t-2`} />
      <span aria-hidden="true" className={`${corner} bottom-1.5 left-1.5 border-b-2 border-l-2`} />
      <span aria-hidden="true" className={`${corner} bottom-1.5 right-1.5 border-b-2 border-r-2`} />
      {children}
    </div>
  );
}
