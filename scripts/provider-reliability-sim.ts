/**
 * Print the SIMULATED provider reliability table (keyless, no network).
 * Usage: npx tsx scripts/provider-reliability-sim.ts [jobs] [seed]
 * Output is a fault-injection simulation, never live reliability.
 */
import {
  formatProviderReliabilityTable,
  runProviderReliabilitySimulation,
} from '../server/providerReliabilityHarness';

const jobs = Number(process.argv[2] ?? 50);
const seed = Number(process.argv[3] ?? 20261211);
const report = await runProviderReliabilitySimulation({
  jobs: Number.isFinite(jobs) && jobs > 0 ? Math.floor(jobs) : 50,
  seed: Number.isFinite(seed) ? Math.floor(seed) : 20261211,
});
console.log(formatProviderReliabilityTable(report));
