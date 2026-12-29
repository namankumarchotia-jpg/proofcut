/**
 * Print the DRY average-panel report (keyless, no network, no quota).
 * Usage: npx tsx scripts/average-panel-dry.ts
 *
 * Output is a deterministic audit-based proxy over fixture scene sets.
 * It is NOT a live critique score; the live panel is specified in
 * LIVE_PANEL_SPEC (src/lib/averagePanel.ts) and runs only on fresh
 * quota days with explicit approval.
 *
 * Batch 20C: scoring dry-proxy-v3-2026-12-14-batch20 wires the
 * B14-B19 machinery (caption grammar gate, stake intake binding,
 * first-3s motion, B18/B19 render geometry + safe zones, failure
 * floor, sound-plan ducking read, stock licence-record honesty,
 * quota disclosure) as PENALTIES / disclosed zeros only on top of
 * the frozen v2 formula, scored side-by-side in the report.
 * Movement vs v2 (4.9 avg / 4.3 core / 4.5 worst quartile,
 * finance 5.4) is recalibration, not reel change; finance dry
 * stays <= 6.2 live (n=1) and no cell/dimension inflates.
 */
import {
  formatDryPanelReport,
  runDryPanel,
  validateLivePanelSpec,
  validatePanelCells,
} from '../src/lib/averagePanel';

const issues = [...validatePanelCells(), ...validateLivePanelSpec()];
if (issues.length > 0) {
  for (const issue of issues) console.error(`FAIL ${issue}`);
  process.exit(1);
}

console.log(formatDryPanelReport(runDryPanel()));
