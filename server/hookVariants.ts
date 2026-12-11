/**
 * Provider-generated hook variants with honest template fallback (v4).
 *
 * When a text provider is configured, variants come from the existing
 * multi-LLM chain (free seats first, each skips cleanly without its key)
 * and are labelled with the provider/model that actually answered.
 * When no provider is configured — or the provider fails / returns
 * unusable copy — the deterministic templates from timelineEditor are
 * returned and labelled 'template'. Templates are never dressed up as
 * provider output, and provider output is never invented locally.
 */
import { hookVariants, type HookVariant } from '../src/lib/timelineEditor';
import { callMultiLlmChain } from './multiLlm';
import { anyTextProviderConfigured } from './qualityCopy';
import { hookVariantArchetypeBlock } from '../src/lib/creativeEngine';

export interface ProviderHookVariant {
  id: string;
  text: string;
  source: 'provider';
  provider: string;
}

export type HookVariantResult =
  | {
      source: 'provider';
      provider: string;
      variants: ProviderHookVariant[];
      note: string;
    }
  | {
      source: 'template';
      variants: HookVariant[];
      note: string;
    };

export interface HookVariantInput {
  hook: string;
  title?: string;
  topic?: string;
}

/** Injectable for tests: returns raw provider text + who answered. */
export type HookProviderCaller = (prompt: string) => Promise<{
  text: string;
  provider: string;
  model: string;
}>;

const defaultCaller: HookProviderCaller = async (prompt) => {
  const result = await callMultiLlmChain({
    prompt,
    expectJson: true,
    stage: 'hook-variants',
    budgetMs: 25_000,
    timeoutMs: 25_000,
  });
  return { text: result.text, provider: result.provider, model: result.model };
};

export function buildHookVariantPrompt(input: HookVariantInput): string {
  return [
    'You write alternative opening hooks for a short-form reel draft.',
    `Current hook: ${input.hook}`,
    input.title ? `Title: ${input.title}` : '',
    input.topic ? `Topic: ${input.topic}` : '',
    'Rules: each hook max 12 words; do not add numbers, prices, statistics,',
    'promises or claims that are not already in the current hook/title/topic;',
    'no "Most people" opener; keep the same meaning, vary the angle.',
    hookVariantArchetypeBlock(input.hook),
    'Return ONLY JSON: {"hooks": string[5]}',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Validate provider hooks before showing them: length, dedupe, not the
 * current hook, and no digits/percent/currency the source copy did not
 * already contain (an invented number is an invented claim).
 */
export function parseProviderHooks(rawText: string, input: HookVariantInput): string[] {
  const jsonText = rawText.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  let parsed: { hooks?: unknown };
  try {
    parsed = JSON.parse(jsonText) as { hooks?: unknown };
  } catch {
    return [];
  }
  if (!Array.isArray(parsed.hooks)) return [];
  const sourceCopy = `${input.hook} ${input.title ?? ''} ${input.topic ?? ''}`;
  const sourceHasDigit = /\d/.test(sourceCopy);
  const seen = new Set<string>([input.hook.trim().toLowerCase()]);
  const out: string[] = [];
  for (const item of parsed.hooks) {
    const text = String(item ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!text) continue;
    if (text.split(/\s+/).length > 12) continue;
    if (!sourceHasDigit && /\d|%|[$₹£€]/.test(text)) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= 5) break;
  }
  return out;
}

export async function generateHookVariants(
  input: HookVariantInput,
  deps: {
    isConfigured?: () => boolean;
    callProvider?: HookProviderCaller;
  } = {},
): Promise<HookVariantResult> {
  const templates = hookVariants(input);
  const isConfigured = deps.isConfigured ?? anyTextProviderConfigured;
  if (!isConfigured()) {
    return {
      source: 'template',
      variants: templates,
      note: 'No AI provider is configured, so these are templates built from this reel\u2019s own words — no provider was called. Add a free provider key in Settings to get provider-written options.',
    };
  }
  try {
    const call = deps.callProvider ?? defaultCaller;
    const result = await call(buildHookVariantPrompt(input));
    const hooks = parseProviderHooks(result.text, input);
    const provider = `${result.provider}/${result.model}`;
    if (hooks.length === 0) {
      return {
        source: 'template',
        variants: templates,
        note: `${provider} answered but returned no usable hooks, so these template options are shown instead — labelled as templates.`,
      };
    }
    return {
      source: 'provider',
      provider,
      variants: hooks.map((text, i) => ({
        id: `provider-${i + 1}`,
        text,
        source: 'provider' as const,
        provider,
      })),
      note: `Written by ${provider} from this reel\u2019s hook/title/topic. Check every claim before using one — picking a hook resets approval.`,
    };
  } catch {
    return {
      source: 'template',
      variants: templates,
      note: 'The configured provider could not be reached, so these template options are shown instead — labelled as templates, not provider output.',
    };
  }
}
