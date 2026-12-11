// Claims-vs-data CI check: documented profile counts must match data.
import { DISTILLED_PROFILE_DATA } from '../src/data/distilledProfiles';
import { PROFILE_COUNTS } from '../src/lib/reviewFixRound2';
import { readFileSync } from 'node:fs';

let failed = false;
if (DISTILLED_PROFILE_DATA.length !== PROFILE_COUNTS.inRepo) {
  console.error(`FAIL profiles: data has ${DISTILLED_PROFILE_DATA.length}, PROFILE_COUNTS.inRepo=${PROFILE_COUNTS.inRepo}`);
  failed = true;
}
const readme = readFileSync('README.md', 'utf8');
for (const claim of [`${PROFILE_COUNTS.inRepo} profiles are bundled`, `${PROFILE_COUNTS.measuredLocally} were`]) {
  if (!readme.includes(claim)) { console.error(`FAIL README missing claim: ${claim}`); failed = true; }
}
if (failed) process.exit(1);
console.log(`claims ok: ${PROFILE_COUNTS.inRepo} in-repo, ${PROFILE_COUNTS.measuredLocally} measured locally, target ${PROFILE_COUNTS.target}`);
