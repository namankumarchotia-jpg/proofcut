import { defineConfig } from '@playwright/test';
// Visual QA (specialist-tools #4): Linux baselines, seeded data only,
// no client media in artifacts. Run: npm run qa:playwright
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: process.env.PROOFCUT_URL ?? 'http://127.0.0.1:3000', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: process.env.PROOFCUT_URL ? undefined : {
    command: 'HOST=127.0.0.1 npm run dev', url: 'http://127.0.0.1:3000', reuseExistingServer: true, timeout: 120_000,
  },
});
