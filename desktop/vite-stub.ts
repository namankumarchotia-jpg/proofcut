/**
 * Production desktop bundle stub for `vite`.
 * server.ts imports createViteServer for dev middleware only; in the
 * packaged app NODE_ENV=production serves dist/ statically and never
 * calls it. Aliasing vite to this stub keeps the server bundle small
 * and avoids shipping Vite in the installer.
 */
export async function createServer(): Promise<never> {
  throw new Error('Vite dev middleware is not available in the packaged desktop app.');
}
