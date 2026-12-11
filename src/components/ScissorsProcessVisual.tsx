import { PROCESS_STAGES, type ProcessStageId } from '../lib/processPanel';
import { artefactsReached, logoVisualForStage } from '../lib/logoProcess';

/**
 * Scissors cutting the P-figure, live from real job stages.
 * Artefacts appear only when their stage is reached; unknown stage is
 * indeterminate and labelled. CSS in index.css (.pc-snip/.pc-artefact);
 * prefers-reduced-motion = static mark + labels, aria-live always.
 */
export function ScissorsProcessVisual({
  stage,
  status,
}: {
  stage: ProcessStageId | null;
  status: 'running' | 'done' | 'error' | 'cancelled';
}) {
  const effective = status === 'done' ? 'draft' : stage;
  const visual = logoVisualForStage(effective);
  const reached = artefactsReached(effective);
  const label = visual
    ? `${visual.narration} Stage: ${PROCESS_STAGES.find((s) => s.id === visual.stage)?.label}.`
    : 'Working — stage not reported yet.';
  const split = visual?.splitPx ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg width="126" height="168" viewBox="0 0 240 320" role="img" aria-label={label} className="shrink-0">
        {/* stem + zigzag + seal stay; bowl separates then reassembles */}
        <rect x="53" y="120" width="22" height="56" fill="#1A1611" />
        <g className="pc-p-top" style={{ transform: `translate(${split}px, ${-split * 0.7}px)` }}>
          <rect x="53" y="24" width="22" height="110" fill="#1A1611" />
          <path
            fillRule="evenodd"
            fill="#1A1611"
            d="M53 24 H78 C128 8 178 38 202 92 C178 146 128 168 75 154 V176 H53 Z M82 54 C116 42 150 58 166 92 C150 124 116 138 82 128 Z"
          />
          <path d="M56 20 C108 0 164 20 198 74" fill="none" stroke="#3D2BC2" strokeWidth="7" strokeLinecap="round" strokeDasharray="1 15" />
        </g>
        <polyline points="64,176 98,198 56,220 94,242 64,264" fill="none" stroke="#B92C14" strokeWidth="20" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx="64" cy="288" r="25" fill="#FFC24B" stroke="#1A1611" strokeWidth="8" />
        <circle cx="64" cy="288" r="6" fill="#B92C14" />
        <g
          className={status === 'running' ? 'pc-scissors pc-snip' : 'pc-scissors'}
          style={{
            transform: `translate(${visual?.scissorsX ?? 0}px, ${visual?.scissorsY ?? 0}px)`,
            ['--pc-snip-deg' as string]: `${visual?.snipDeg ?? 0}deg`,
          }}
        >
          <g fill="#B92C14">
            <polygon points="168,218 104,188 112,176 176,208" />
            <polygon points="168,218 108,250 118,260 176,228" />
            <polygon points="170,218 188,196 198,204 178,224" />
            <polygon points="170,218 190,242 198,234 178,214" />
          </g>
          <g fill="none" stroke="#B92C14" strokeWidth="12">
            <ellipse cx="198" cy="184" rx="17" ry="26" transform="rotate(24 198 184)" />
            <ellipse cx="202" cy="254" rx="17" ry="26" transform="rotate(-24 202 254)" />
          </g>
          <circle cx="170" cy="218" r="9" fill="#FFF6E9" stroke="#B92C14" strokeWidth="5" />
        </g>
      </svg>
      <div className="min-w-[220px] flex-1">
        <p className="text-sm font-semibold text-[#1A1611]" aria-live="polite">
          {visual ? visual.narration : 'Working — stage not reported yet (indeterminate).'}
        </p>
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Created so far">
          {LOGO_ARTEFACTS.map((a) => {
            const done = reached.includes(a);
            return (
              <li
                key={a}
                className={`pc-artefact border px-2 py-1 font-mono text-[11px] ${
                  done
                    ? 'border-[#0E6647] bg-[#FFC24B] text-[#1A1611]'
                    : 'border-[#E8DCC8] bg-[#FFF6E9] text-[#776B5C]'
                }`}
              >
                {done ? '✓ ' : ''}{a}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

const LOGO_ARTEFACTS = [
  'Request in line', 'Hook card', 'Script lines', 'Scene frames',
  'Visual tiles', 'Caption strip', 'Check seal', '9:16 draft',
];
