/**
 * Creator / organisation credits (pure, deterministic).
 *
 * A credit line names the creator or organisation behind the source
 * footage: rendered in small font at the bottom of the reel preview,
 * recorded for export, and included in the auto-generated description
 * with the source link.
 *
 * Plain boundary, shown in UI and docs: credit is attribution, not
 * permission. Permission comes from client authorization (agency
 * flow), your own footage, a Creative Commons licence, or your own
 * attested fair-use check (excerpt flow). Adding a credit never
 * turns an unauthorised clip into an authorised one, and ProofCut
 * still provides no downloader/scraper for arbitrary videos.
 */
import type { CreditLine } from '../types/studio';

export const CREDIT_ATTRIBUTION_NOTE =
  'Credit is attribution, not permission. Permission comes from client authorization, your own footage, a Creative Commons licence, or your own attested fair-use check.';

const clean = (raw: unknown, max: number): string =>
  String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function buildCreditLine(input: {
  creditName: string;
  sourceUrl?: string;
  /** e.g. 'agency client clip' | 'meme/commentary excerpt' */
  context?: string;
}): CreditLine | null {
  const creditName = clean(input.creditName, 90);
  if (!creditName) return null;
  const rawSource = clean(input.sourceUrl, 500);
  let sourceUrl: string | undefined;
  try {
    const parsed = new URL(rawSource);
    if (parsed.protocol === 'https:') sourceUrl = parsed.toString();
  } catch { sourceUrl = undefined; }
  const overlayText = `Credit: ${creditName}`.slice(0, 80);
  const descriptionLines = [`Credit: ${creditName}`];
  if (sourceUrl) descriptionLines.push(`Source: ${sourceUrl}`);
  if (input.context) descriptionLines.push(`Via: ${clean(input.context, 90)}`);
  descriptionLines.push(CREDIT_ATTRIBUTION_NOTE);
  return {
    creditName,
    sourceUrl,
    overlayText,
    descriptionText: descriptionLines.join('\n'),
  };
}

/** Appends the credit block to a description/caption exactly once. */
export function appendCreditToDescription(baseText: string, credit: CreditLine | null): string {
  const base = (baseText || '').trim();
  if (!credit) return base;
  if (base.includes(credit.descriptionText)) return base;
  return base ? `${base}\n\n${credit.descriptionText}` : credit.descriptionText;
}
