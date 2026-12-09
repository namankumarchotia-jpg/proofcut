/** Provider capability/privacy table (honest, free-first). Routing decisions
 * read this instead of assuming every seat can do everything. Paid seats are
 * opt-in only and never selected by default. */
export interface ProviderCapability { id: string; free: boolean; vision: boolean; longContext: boolean; privacyTier: 'free-tier-may-train' | 'paid-no-train' | 'local'; note: string; }
export const PROVIDER_CAPABILITIES: ProviderCapability[] = [
  { id: 'groq', free: true, vision: false, longContext: false, privacyTier: 'free-tier-may-train', note: 'Verified working 8 Dec 2026; fast text generation.' },
  { id: 'cloudflare-workers-ai', free: true, vision: false, longContext: false, privacyTier: 'free-tier-may-train', note: 'Seat unconfirmed until Shiv adds token+account id in Secrets.' },
  { id: 'gemini-flash-lite', free: true, vision: true, longContext: true, privacyTier: 'free-tier-may-train', note: 'Distillation quota is separate and must not be burned by generation retries.' },
  { id: 'openrouter-free', free: true, vision: false, longContext: false, privacyTier: 'free-tier-may-train', note: 'Free router; rate-limited, spillover only.' },
  { id: 'meta-model-api', free: false, vision: false, longContext: true, privacyTier: 'paid-no-train', note: 'Opt-in only if Shiv adds his own key; account had no balance at last check.' },
];
export function capableProviders(need: { vision?: boolean; freeOnly?: boolean }): ProviderCapability[] {
  return PROVIDER_CAPABILITIES.filter((p) => (!need.vision || p.vision) && (!need.freeOnly || p.free));
}
