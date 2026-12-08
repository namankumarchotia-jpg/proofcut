/**
 * Provider-written hook/captions/voiceover + critique for upload drafts
 * (quality blocker 6/7). Uses the existing multi-LLM chain (free seats
 * first, each skips cleanly without its key). The media itself is NOT
 * vision-analysed here — copy is written from the user's title/topic/
 * context only, and labelled that way. Any failure returns null and
 * the deterministic template draft stands, labelled as template.
 */
import { callMultiLlmChain, getProviderKeyPresenceList } from './multiLlm';

export interface ProviderCopyResult {
  hook: string;
  captions: string[];
  voiceLines: string[];
  critique: { score?: number; summary: string; provider: string } | null;
  providerNote: string;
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

export async function generateProviderCopy(input: {
  title: string;
  topic: string;
  sceneCount: number;
  totalDurationSec: number;
  contextNote?: string;
}): Promise<ProviderCopyResult | null> {
  if (!anyTextProviderConfigured()) return null;
  const prompt = [
    'You write short-form reel copy. The footage itself was NOT shown to you;',
    'write only from this context, do not claim to see the video.',
    `Title: ${input.title}`,
    `Topic/context: ${input.topic}`,
    input.contextNote ? `Note: ${input.contextNote}` : '',
    `Scenes: ${input.sceneCount}, total ${input.totalDurationSec}s.`,
    'Return ONLY JSON: {"hook": string (max 9 words, no "Most people" opener),',
    `"captions": string[${input.sceneCount}] (on-screen text, max 7 words each, scene 1 = hook),`,
    `"voiceLines": string[${input.sceneCount}] (spoken lines, NO digits, never copy the caption),`,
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
    });
    const jsonText = result.text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(jsonText) as {
      hook?: string;
      captions?: string[];
      voiceLines?: string[];
      critique?: { score?: number; summary?: string };
    };
    if (!parsed.hook || !Array.isArray(parsed.captions) || !Array.isArray(parsed.voiceLines)) {
      return null;
    }
    const provider = `${result.provider}/${result.model}`;
    return {
      hook: String(parsed.hook).slice(0, 70),
      captions: parsed.captions.map((c) => String(c).slice(0, 80)),
      voiceLines: parsed.voiceLines.map((v) => String(v).slice(0, 90)),
      critique: parsed.critique?.summary
        ? {
            score:
              typeof parsed.critique.score === 'number'
                ? Math.max(0, Math.min(10, parsed.critique.score))
                : undefined,
            summary: String(parsed.critique.summary).slice(0, 300),
            provider,
          }
        : null,
      providerNote: `Copy written by ${provider} from title/topic/context; footage not vision-analysed.`,
    };
  } catch {
    return null;
  }
}
