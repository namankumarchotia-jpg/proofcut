// Claims-vs-data CI check: documented claims must match code/data.
// Covers profile counts, approval wording per mode, Electron version,
// and auto-publish-off. Extended in PR58 after Claude found the
// README/code approval mismatch that profile-only checks missed.
import { DISTILLED_PROFILE_DATA } from '../src/data/distilledProfiles';
import { PROFILE_COUNTS } from '../src/lib/reviewFixRound2';
import { modePolicy } from '../src/lib/personalMode';
import { readFileSync } from 'node:fs';

let failed = false;
const fail = (msg: string) => { console.error(`FAIL ${msg}`); failed = true; };

if (DISTILLED_PROFILE_DATA.length !== PROFILE_COUNTS.inRepo) {
  fail(`profiles: data has ${DISTILLED_PROFILE_DATA.length}, PROFILE_COUNTS.inRepo=${PROFILE_COUNTS.inRepo}`);
}
const readme = readFileSync('README.md', 'utf8');
for (const claim of [`${PROFILE_COUNTS.inRepo} profiles are bundled`, `${PROFILE_COUNTS.measuredLocally} were`]) {
  if (!readme.includes(claim)) fail(`README missing claim: ${claim}`);
}

// Approval wording must match modePolicy exactly in substance.
const personal = modePolicy('personal');
const agency = modePolicy('agency');
if (personal.humanApprovalRequired !== false || personal.approvalOptional !== true) {
  fail('personal policy changed; update README/banner wording in the same PR');
}
if (agency.humanApprovalRequired !== true || agency.approvalOptional !== false) {
  fail('agency policy changed; update README/banner wording in the same PR');
}
if (!/approval is\s*\n?optional/i.test(readme)) fail('README must state Personal approval is optional');
if (!/Agency drafts wait for human approval/i.test(readme)) fail('README must state Agency drafts wait for human approval');
if (/Every draft waits for human approval/i.test(readme)) fail('README overclaims: not every draft (Personal is optional)');
const overview = readFileSync('src/components/OverviewView.tsx', 'utf8');
if (/every draft waits for your approval/i.test(overview)) fail('Overview overclaims approval for Personal drafts');
if (personal.autoPublish !== false || agency.autoPublish !== false) fail('auto-publish must stay off in both modes');
if (!/Auto-publish is off/i.test(readme)) fail('README must state auto-publish is off');

// Electron version in docs must match package.json.
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const electronRange: string = pkg.devDependencies?.electron ?? '';
const electronMajor = electronRange.replace(/[^0-9.]/g, '').split('.')[0];
const desktopDoc = readFileSync('docs/desktop-app.md', 'utf8');
if (electronMajor && !desktopDoc.includes(`electron ${electronMajor}`) && !desktopDoc.includes(`Electron ${electronMajor}`)) {
  fail(`docs/desktop-app.md does not mention installed Electron ${electronMajor}`);
}
if (/not yet applied/i.test(desktopDoc) && electronMajor !== '33') {
  fail('docs/desktop-app.md still says Electron bump not yet applied');
}

// Claude Fix 6B: stale test counts and undocumented auth env vars
// must not creep back into docs/.env.example.
for (const doc of ['docs/RELEASE_READINESS.md', 'docs/HOW_TO_RUN.md']) {
  const text = readFileSync(doc, 'utf8');
  for (const stale of ['568 unit tests', '389 passing']) {
    if (text.includes(stale)) fail(`${doc} still quotes stale count: ${stale}`);
  }
}
const envExample = readFileSync('.env.example', 'utf8');
for (const name of ['PROOFCUT_API_TOKEN', 'PROOFCUT_REQUIRE_API_TOKEN', 'PROOFCUT_ALLOW_UNAUTHENTICATED_API']) {
  if (!envExample.includes(name + '=')) fail(`.env.example missing ${name}`);
}
const howToRun = readFileSync('docs/HOW_TO_RUN.md', 'utf8');
for (const name of ['PROOFCUT_API_TOKEN', 'PROOFCUT_REQUIRE_API_TOKEN', 'PROOFCUT_ALLOW_UNAUTHENTICATED_API', 'HOST=127.0.0.1']) {
  if (!howToRun.includes(name)) fail(`docs/HOW_TO_RUN.md missing ${name}`);
}

if (failed) process.exit(1);
console.log(`claims ok: ${PROFILE_COUNTS.inRepo} in-repo, ${PROFILE_COUNTS.measuredLocally} measured locally, target ${PROFILE_COUNTS.target}; approval wording, auto-publish, Electron ${electronMajor} verified`);
