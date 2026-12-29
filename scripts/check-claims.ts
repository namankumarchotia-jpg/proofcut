// Claims-vs-data CI check: documented claims must match code/data.
// Covers profile counts, approval wording per mode, Electron version,
// auto-publish-off, and the blocker A+C honest labels (yt-dlp
// downloader lane + licence unknown + agency-off, Openverse music
// mood/BPM-only, edge-tts as Microsoft online service). Extended in
// PR58 after Claude found the README/code approval mismatch that
// profile-only checks missed.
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

// Blocker A+C honest labels: the yt-dlp downloader lane exists and
// must be disclosed as licence-unknown, agency-off/reference-only,
// personal explicit opt-in; music is Openverse licence-filtered and
// mood/BPM-only (no key detection/matching claim); edge-tts is
// Microsoft's online service via a local CLI, not local synthesis.
const readmeNorm = readme.toLowerCase().replace(/\s+/g, ' ');
const requireReadme = (re: RegExp, msg: string) => {
  if (!re.test(readmeNorm)) fail(msg);
};
if (/no downloader|downloader lane (?:does not|doesn't) exist|without them footage arrives as supplied files/.test(readmeNorm)) {
  fail('README overclaims: a yt-dlp downloader lane exists; do not say there is no downloader');
}
requireReadme(/yt-dlp downloader lane is present|downloader lane exists/,
  'README must disclose the yt-dlp downloader lane exists');
requireReadme(/youtube\/instagram[^.]*licence unknown|licence unknown[^.]*youtube/,
  'README must state YouTube/Instagram clips are licence unknown');
requireReadme(/agency[^.]*downloader default off/,
  'README must state Agency downloader default OFF (agency-off)');
requireReadme(/reference-only/,
  'README must state Agency downloader is reference-only');
requireReadme(/personal mode: explicit opt-in|personal[^.]*explicit opt-in/,
  'README must state Personal downloader use is explicit opt-in only');
requireReadme(/openverse audio, licence-filtered|openverse[^.]*licence-filtered/,
  'README must state music is Openverse licence-filtered');
requireReadme(/mood\/bpm only/,
  'README must state music selection is mood/BPM only');
requireReadme(/no musical key detection/,
  'README must state there is no musical key detection');
requireReadme(/edge-tts is microsoft's online/,
  'README must state edge-tts is Microsoft\'s online service via a local CLI');
requireReadme(/not local synthesis|not local or offline synthesis/,
  'README must state edge-tts is not local synthesis');
requireReadme(/neither kokoro nor piper is a default|kokoro[^.]*piper[^.]*not a default/,
  'README must state Kokoro/Piper are not a default');
// Positive overclaims fail even beside the required disclosures:
// a key-matched/key-detection claim, or edge-tts called local/offline
// synthesis. Negated mentions ("no key-matching", "not local
// synthesis") are the honest disclosure and pass.
const overclaimPatterns: Array<[RegExp, string]> = [
  [/key[- ]match\w*/g, 'README claims key-matched/key-matching music; selection is mood/BPM only'],
  [/key detection/g, 'README claims key detection; selection is mood/BPM only'],
  [/edge-tts[^.;]{0,60}?\b(?:local|offline) synthesis/g, 'README calls edge-tts local/offline synthesis; it is Microsoft\'s online service via a local CLI'],
  [/\b(?:local|offline) synthesis[^.;]{0,60}?edge-tts/g, 'README calls edge-tts local/offline synthesis; it is Microsoft\'s online service via a local CLI'],
  [/free local (?:voiceover|edge-tts)/g, 'README calls edge-tts a free local voiceover; it is Microsoft\'s online service via a local CLI'],
  [/local edge-tts/g, 'README calls edge-tts local; only the CLI is local, synthesis is Microsoft\'s online service'],
];
for (const clause of readmeNorm.split(/[.;]/)) {
  for (const [pattern, msg] of overclaimPatterns) {
    for (const match of clause.matchAll(pattern)) {
      const before = clause.slice(0, match.index);
      if (!/\b(?:no|not|never|without)\b/.test(before + match[0])) fail(msg);
    }
  }
}
// The same edge-tts mislabel must not creep back into user-facing
// label strings (provider/setup/cost/voice-chain labels).
for (const labelFile of [
  'server/providers.ts', 'server/setupChecks.ts',
  'src/lib/costCalculator.ts', 'server/voiceChain.ts',
  'src/lib/humanVoice.ts',
]) {
  const text = readFileSync(labelFile, 'utf8');
  if (/free local (?:voiceover|edge-tts)|local free fallback|free local fallback/i.test(text)) {
    fail(`${labelFile} labels edge-tts as local; synthesis is Microsoft's online service via a local CLI`);
  }
}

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
console.log(`claims ok: ${PROFILE_COUNTS.inRepo} in-repo, ${PROFILE_COUNTS.measuredLocally} measured locally, target ${PROFILE_COUNTS.target}; approval wording, auto-publish, Electron ${electronMajor}, yt-dlp/licence-unknown/agency-off, Openverse mood/BPM-only, edge-tts online-service labels verified`);
