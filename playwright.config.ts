import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke cover for the five places the onboarding flow breaks
 * (plan §13 step 10). The API is stubbed at the network boundary rather than
 * seeded — see docs/ai/decisions/0009-e2e-smoke-chan-api-o-tang-mang.md.
 *
 * It runs against the production build, not the dev server: the build is what
 * goes to staging, and it is where `lazy()` splits the chunks, so a route that
 * fails to load its chunk only shows up here.
 */
const PORT = 4173;

export default defineConfig({
  testDir: './e2e',
  // Shared stub state per file, so files do not trample each other.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] === undefined ? 0 : 1,
  reporter: process.env['CI'] === undefined ? [['list']] : [['list'], ['html', { open: 'never' }]],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // `start` is apps/web's `vite preview`; the port is passed through to it.
    command: `pnpm --filter @repo/web start -- --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: process.env['CI'] === undefined,
    timeout: 120_000,
  },
});
