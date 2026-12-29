/**
 * Sourcing smoke (zero Gemini quota): keyless image pool proof.
 * 21 Dec 2026: panel smoke failed 0/0 twice on the abstract
 * default "savings account inflation money" — Openverse anonymous
 * 429 (expected) and the old Wikimedia ladder burned its rungs on
 * AND-queries Commons cannot match, back-to-back with no retry,
 * while cells sourced stock 3/5 from concrete scene queries.
 * Default query is now concrete nouns ("piggy bank coins", the
 * finance cell's subject); an explicit query still runs through
 * the concrete-noun ladder (pair -> pairs -> single noun) with
 * spaced rungs and one backoff retry per transient failure.
 * Counts print WITH zero reasons, so a zero is never silent.
 *
 * Run: bun scripts/sourcing-smoke.ts [query]
 * Licence honesty: candidate licences printed verbatim (first 5),
 * never cleared.
 */
import { searchKeylessImagesWithFallback } from '../server/openverseFallback';

const query = process.argv.slice(2).join(' ') || 'piggy bank coins';
const result = await searchKeylessImagesWithFallback(query);
console.log(JSON.stringify({
  query,
  openverse: result.openverseCount,
  openverseZeroReason: result.openverseZeroReason,
  wikimedia: result.wikimediaCount,
  wikimediaZeroReason: result.wikimediaZeroReason,
  wikimediaQueriesTried: result.wikimediaQueriesTried,
  retries: result.retries,
  fallbackUsed: result.fallbackUsed,
  providerUsed: result.providerUsed,
  first: result.candidates[0]
    ? { provider: result.candidates[0].provider, licence: result.candidates[0].licence, title: result.candidates[0].title }
    : null,
  candidates: result.candidates.slice(0, 5).map((c) => ({
    provider: c.provider, licence: c.licence, title: c.title,
  })),
  disclosure: result.disclosure,
  notes: result.notes,
}, null, 1));
if (result.candidates.length === 0) process.exitCode = 1;
