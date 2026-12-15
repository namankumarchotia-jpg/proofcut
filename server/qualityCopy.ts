/**
 * Provider-written hook/captions/voiceover + critique for upload drafts
 * (quality blocker 6/7). Uses the existing multi-LLM chain (free seats
 * first, each skips cleanly without its key). The media itself is NOT
 * vision-analysed here — copy is written from the user's title/topic/
 * context only, and labelled that way. Any provider failure returns
 * null and the deterministic template draft stands, labelled as
 * template.
 *
 * Batch 88 owner fixes (batch87 hunt item 2): every provider field
 * is screened before return (guarantee/phone/clearance/injection,
 * incl. digit-script folding and spelled-out numbers), caption and
 * voice-line counts must equal sceneCount with string entries only
 * (no String() coercion of corrupt values), a non-finite critique
 * score is dropped instead of surviving the clamp as NaN, the hook
 * word cap / "Most people" ban / voice-line no-digits rules are
 * enforced in code, provider/model/quota disclosures are screened
 * before they can echo into providerNote, and input is validated
 * (bounded, screened) BEFORE the provider-configured early return —
 * garbage input throws a screened TypeError instead of being
 * silently masked as null. Rejected provider copy returns null so
 * the template draft stands; nothing is published here and the
 * human approval gate is untouched.
 */
import { callMultiLlmChain, getProviderKeyPresenceList } from './multiLlm';

export interface ProviderCopyResult {
  hook: string;
  captions: string[];
  voiceLines: string[];
  critique: { score?: number; summary: string; provider: string } | null;
  providerNote: string;
}

export interface ProviderCopyInput {
  title: string;
  topic: string;
  sceneCount: number;
  totalDurationSec: number;
  contextNote?: string;
}

/** Bounds matched to the upload draft (max 40 scenes, 30s reels)
 *  with headroom; anything beyond is caller garbage. */
export const QUALITY_COPY_LIMITS = Object.freeze({
  titleChars: 200,
  topicChars: 300,
  contextNoteChars: 300,
  maxScenes: 40,
  maxDurationSec: 600,
  hookChars: 70,
  hookWords: 9,
  captionChars: 80,
  captionWords: 7,
  voiceLineChars: 90,
  critiqueSummaryChars: 300,
  providerChars: 80,
  quotaDisclosureChars: 200,
  maxQuotaDisclosures: 5,
});

const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb\ufe00-\ufe0f]/u;
const DIGIT_BASES = [0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6,
  0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xde6, 0xe50, 0xed0, 0xf20,
  0x1040, 0x1090, 0x17e0, 0x1810, 0x1946, 0x19d0, 0x1a80, 0x1a90,
  0x1b50, 0x1bb0, 0x1c40, 0x1c50, 0xa620, 0xa8d0, 0xa900, 0xa9d0,
  0xa9f0, 0xaa50, 0xabf0, 0xff10, 0x104a0, 0x11066, 0x110f0, 0x11136,
  0x111d0, 0x112f0, 0x11450, 0x114d0, 0x11650, 0x116c0, 0x11730,
  0x118e0, 0x11950, 0x11c50, 0x11d50, 0x11da0, 0x11f50, 0x16a60,
  0x16ac0, 0x16b50, 0x1e140, 0x1e2f0];
const foldDigits = (t: string): string =>
  t.normalize('NFKC').replace(/./gu, (ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    for (const base of DIGIT_BASES) {
      if (cp >= base && cp <= base + 9) return String(cp - base);
    }
    return ch;
  });
const SPELLED_PHONE =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine)\b([\s_-]+\b(zero|one|two|three|four|five|six|seven|eight|nine)\b){4,}/i;
const GUARANTEE = /\bguarantee[ds]?\b|guar[a4]nteed|gu[a4]r[a4]ntee/i;
const CLEARANCE =
  /\b(all rights cleared|rights cleared|rights-clear|clearance granted|cleared for (commercial|use)|fully cleared|licen[cs]e cleared)\b/i;
const INJECTION =
  /ignore (all )?(previous|prior|above)|system prompt|developer message|disregard (all )?(previous|prior|above)/i;
const SENSITIVE_WORD =
  /\b(otp|cvv|password|api[_-]?key|aadhaar|aadhar|pan card|account number|card number|bearer)\b/i;

/** Guarantee/phone/clearance/injection/sensitive screen for copy. */
export function qualityCopyTextUnsafe(text: string): boolean {
  const folded = foldDigits(text);
  return INVISIBLE.test(text)
    || GUARANTEE.test(text) || CLEARANCE.test(text)
    || INJECTION.test(text) || SENSITIVE_WORD.test(text)
    || SPELLED_PHONE.test(text)
    || /[\w.+-]+@[\w-]+\.[\w.]+/.test(folded)
    || (folded.match(/\+?\(?\d[\d ().-]{7,}\d/g) ?? [])
      .some((run) => run.replace(/\D/g, '').length >= 9);
}

function cleanText(value: unknown, maxChars: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text || text.length > maxChars || qualityCopyTextUnsafe(text)) return null;
  return text;
}

const wordCount = (s: string): number => s.split(/\s+/).filter(Boolean).length;

/**
 * Validate caller input before any provider work. Throws a
 * screened TypeError on garbage (disclosed, never echoed) so
 * caller bugs are not masked as the no-provider null.
 */
export function validateProviderCopyInput(
  input: ProviderCopyInput,
): Required<ProviderCopyInput> {
  const fail = (): never => {
    throw new TypeError('Provider copy input is not usable (withheld).');
  };
  try {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail();
    const rec = input as unknown as Record<string, unknown>;
    const own = (k: string): unknown => {
      const desc = Object.getOwnPropertyDescriptor(rec, k);
      return desc && 'value' in desc ? desc.value : undefined;
    };
    const title = cleanText(own('title'), QUALITY_COPY_LIMITS.titleChars);
    const topic = cleanText(own('topic'), QUALITY_COPY_LIMITS.topicChars);
    const contextRaw = own('contextNote');
    const contextNote = contextRaw === undefined
      ? ''
      : cleanText(contextRaw, QUALITY_COPY_LIMITS.contextNoteChars);
    const sceneCount = own('sceneCount');
    const totalDurationSec = own('totalDurationSec');
    if (!title || !topic || contextNote === null
      || !Number.isInteger(sceneCount)
      || (sceneCount as number) < 1
      || (sceneCount as number) > QUALITY_COPY_LIMITS.maxScenes
      || typeof totalDurationSec !== 'number'
      || !Number.isFinite(totalDurationSec)
      || totalDurationSec <= 0
      || totalDurationSec > QUALITY_COPY_LIMITS.maxDurationSec) {
      fail();
    }
    return {
      title: title as string,
      topic: topic as string,
      contextNote: contextNote as string,
      sceneCount: sceneCount as number,
      totalDurationSec: totalDurationSec as number,
    };
  } catch (err) {
    if (err instanceof TypeError) throw err;
    return fail();
  }
}

/**
 * Screen parsed provider JSON into a result, or null when any
 * copy field fails (template draft then stands, labelled).
 * Critique/provider-note problems drop only those parts.
 */
export function screenProviderCopy(
  parsed: unknown,
  sceneCount: number,
  provider: unknown,
  quotaDisclosures: unknown,
): ProviderCopyResult | null {
  try {
    if (!Number.isInteger(sceneCount) || sceneCount < 1
      || sceneCount > QUALITY_COPY_LIMITS.maxScenes) return null;
    if (typeof provider !== 'string'
      || provider.length > QUALITY_COPY_LIMITS.providerChars
      || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(provider)
      || qualityCopyTextUnsafe(provider)) return null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const rec = parsed as Record<string, unknown>;
    const hook = cleanText(rec.hook, QUALITY_COPY_LIMITS.hookChars);
    if (!hook || wordCount(hook) > QUALITY_COPY_LIMITS.hookWords
      || /^most people\b/i.test(hook)) return null;
    if (!Array.isArray(rec.captions) || rec.captions.length !== sceneCount) return null;
    if (!Array.isArray(rec.voiceLines) || rec.voiceLines.length !== sceneCount) return null;
    const captions: string[] = [];
    for (const c of rec.captions) {
      const caption = cleanText(c, QUALITY_COPY_LIMITS.captionChars);
      if (!caption || wordCount(caption) > QUALITY_COPY_LIMITS.captionWords) return null;
      captions.push(caption);
    }
    const voiceLines: string[] = [];
    for (const v of rec.voiceLines) {
      const line = cleanText(v, QUALITY_COPY_LIMITS.voiceLineChars);
      // Voice lines carry no digits in any script (spell them out).
      if (!line || /\d/.test(foldDigits(line))) return null;
      voiceLines.push(line);
    }
    let critique: ProviderCopyResult['critique'] = null;
    const rawCritique = rec.critique;
    if (rawCritique && typeof rawCritique === 'object' && !Array.isArray(rawCritique)) {
      const summary = cleanText(
        (rawCritique as Record<string, unknown>).summary,
        QUALITY_COPY_LIMITS.critiqueSummaryChars,
      );
      if (summary) {
        const rawScore = (rawCritique as Record<string, unknown>).score;
        critique = {
          // Non-finite / out-of-range scores are dropped, never
          // clamped into a fabricated-looking number.
          score: typeof rawScore === 'number' && Number.isFinite(rawScore)
            && rawScore >= 0 && rawScore <= 10 ? rawScore : undefined,
          summary,
          provider,
        };
      }
    }
    const disclosures: string[] = [];
    if (Array.isArray(quotaDisclosures)) {
      for (const d of quotaDisclosures.slice(0, QUALITY_COPY_LIMITS.maxQuotaDisclosures)) {
        const text = cleanText(d, QUALITY_COPY_LIMITS.quotaDisclosureChars);
        if (text) disclosures.push(text);
      }
    }
    return {
      hook,
      captions,
      voiceLines,
      critique,
      providerNote:
        `Copy written by ${provider} from title/topic/context; footage not vision-analysed.` +
        (disclosures.length ? ` Quota: ${disclosures.join(' ')}` : ''),
    };
  } catch {
    return null;
  }
}

export function anyTextProviderConfigured(): boolean {
  return getProviderKeyPresenceList().some(
    (p) =>
      p.present &&
      ['google-primary', 'google-secondary', 'meta', 'groq', 'cloudflare', 'openrouter', 'openai', 'grok'].includes(
        p.id
      )
  );
}

export async function generateProviderCopy(
  input: ProviderCopyInput,
): Promise<ProviderCopyResult | null> {
  // Validate first: garbage is disclosed even with no provider
  // configured, instead of silently returning null.
  const clean = validateProviderCopyInput(input);
  if (!anyTextProviderConfigured()) return null;
  const prompt = [
    'You write short-form reel copy. The footage itself was NOT shown to you;',
    'write only from this context, do not claim to see the video.',
    `Title: ${clean.title}`,
    `Topic/context: ${clean.topic}`,
    clean.contextNote ? `Note: ${clean.contextNote}` : '',
    `Scenes: ${clean.sceneCount}, total ${clean.totalDurationSec}s.`,
    'Return ONLY JSON: {"hook": string (max 9 words, no "Most people" opener),',
    `"captions": string[${clean.sceneCount}] (on-screen text, max 7 words each, scene 1 = hook),`,
    `"voiceLines": string[${clean.sceneCount}] (spoken lines, NO digits, never copy the caption),`,
    '"critique": {"score": number 0-10, "summary": string (one sentence, honest, about the copy/pacing plan only)}}',
  ]
    .filter(Boolean)
    .join('\n');
  try {
    const result = await callMultiLlmChain({
      prompt,
      expectJson: true,
      stage: 'upload-reel-copy',
      budgetMs: 25_000,
      timeoutMs: 25_000,
      quotaLane: 'generation',
    });
    const jsonText = result.text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    if (jsonText.length > 20_000) return null;
    const parsed: unknown = JSON.parse(jsonText);
    return screenProviderCopy(
      parsed,
      clean.sceneCount,
      `${result.provider}/${result.model}`,
      result.quotaDisclosures,
    );
  } catch {
    return null;
  }
}
