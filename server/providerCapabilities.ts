/** Provider capability/privacy table (honest, free-first). Routing decisions
 * read this instead of assuming every seat can do everything. Paid seats are
 * opt-in only and never selected by default.
 *
 * Batch 42 owner fix: the table and its rows are frozen and
 * capableProviders returns copies, so pushing a forged free+vision
 * row or flipping a returned row can never rewrite routing. The
 * need is exact-validated (corrupt needs return no providers, never
 * every provider including the paid seat, and never throw).
 * Unconfirmed seats carry machine-readable confirmed:false.
 *
 * Batch 97 (batch96 hunt item 4): capable means capable NOW —
 * paid seats are excluded unless the need explicitly opts in
 * (includePaid:true; capableProviders({}) previously returned
 * the paid meta-model-api by default) and unconfirmed seats are
 * excluded unless explicitly included (includeUnconfirmed:true;
 * freeOnly previously returned the unconfirmed cloudflare seat
 * as capable). Symbol-keyed and inherited-property needs are
 * rejected (a symbol need previously returned every provider)
 * and the need is snapshotted getter-safely (throwing getter
 * returns [], never throws echoing). The full table, paid and
 * unconfirmed rows included, stays readable via
 * PROVIDER_CAPABILITIES for honest display. */
export interface ProviderCapability { id: string; free: boolean; vision: boolean; longContext: boolean; privacyTier: 'free-tier-may-train' | 'paid-no-train' | 'local'; confirmed: boolean; note: string; }
const ROWS: ProviderCapability[] = [
  { id: 'groq', free: true, vision: false, longContext: false, privacyTier: 'free-tier-may-train', confirmed: true, note: 'Verified working 8 Dec 2026; fast text generation.' },
  { id: 'cloudflare-workers-ai', free: true, vision: false, longContext: false, privacyTier: 'free-tier-may-train', confirmed: false, note: 'Seat unconfirmed until Shiv adds token+account id in Secrets.' },
  { id: 'gemini-flash-lite', free: true, vision: true, longContext: true, privacyTier: 'free-tier-may-train', confirmed: true, note: 'Distillation quota is separate and must not be burned by generation retries.' },
  { id: 'openrouter-free', free: true, vision: false, longContext: false, privacyTier: 'free-tier-may-train', confirmed: true, note: 'Free router; rate-limited, spillover only.' },
  { id: 'meta-model-api', free: false, vision: false, longContext: true, privacyTier: 'paid-no-train', confirmed: true, note: 'Opt-in only if Shiv adds his own key; account had no balance at last check.' },
];
export const PROVIDER_CAPABILITIES: readonly ProviderCapability[] =
  Object.freeze(ROWS.map((row) => Object.freeze(row)));
export interface ProviderNeed {
  vision?: boolean;
  freeOnly?: boolean;
  /** Explicit opt-in to paid seats (never selected by default). */
  includePaid?: boolean;
  /** Explicit opt-in to unconfirmed seats (not capable by default). */
  includeUnconfirmed?: boolean;
}
const NEED_KEYS = ['vision', 'freeOnly', 'includePaid', 'includeUnconfirmed'];
export function capableProviders(need: ProviderNeed): ProviderCapability[] {
  try {
    const n: unknown = need;
    if (typeof n !== 'object' || n === null || Array.isArray(n)) return [];
    // Own keys only, string keys only: symbol-keyed or inherited
    // needs are corrupt, never "no constraint" (batch97).
    const keys = Reflect.ownKeys(n);
    const snap: Record<string, boolean> = {};
    for (const k of keys) {
      if (typeof k !== 'string' || !NEED_KEYS.includes(k)) return [];
      const v = (n as Record<string, unknown>)[k];
      if (typeof v !== 'boolean') return [];
      snap[k] = v;
    }
    // Inherited need fields (prototype-carried) are not an
    // explicit opt-in either.
    for (const k of NEED_KEYS) {
      if (!(k in snap) && k in (n as Record<string, unknown>)) return [];
    }
    return PROVIDER_CAPABILITIES
      .filter((p) => (!snap.vision || p.vision)
        && (!snap.freeOnly || p.free)
        && (snap.includePaid === true || p.free)
        && (snap.includeUnconfirmed === true || p.confirmed))
      .map((p) => ({ ...p }));
  } catch {
    return [];
  }
}
