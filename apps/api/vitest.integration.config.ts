import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * Integration specs write real rows and never fully clean up, so they run on
 * `<name>_test`, never on the dev database (`boilerplate_dev` ->
 * `boilerplate_test`). CI URLs already end in `_test` and are kept. The same
 * rule lives in `test/integration-db.ts`, which creates and migrates it.
 */
function toTestDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/^\//, '');
  if (name.endsWith('_test')) return url;
  parsed.pathname = `/${name.replace(/_dev$/, '')}_test`;
  return parsed.toString();
}

function integrationEnv(): Record<string, string> {
  const envFile = resolve(import.meta.dirname, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const app = process.env.DATABASE_URL;
  const owner = process.env.MIGRATION_DATABASE_URL;
  if (app === undefined || owner === undefined) {
    throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must be set for integration tests');
  }
  return { DATABASE_URL: toTestDatabaseUrl(app), MIGRATION_DATABASE_URL: toTestDatabaseUrl(owner) };
}

/**
 * Needs a live Postgres: DATABASE_URL must point at the app role (NOBYPASSRLS)
 * and MIGRATION_DATABASE_URL at the owner role. Running the RLS suite as the
 * owner would pass while proving nothing — see docs/rules/08-testing.md C2.
 *
 * Both URLs are rewritten to `<name>_test` (`test/integration-db.ts`), and
 * globalSetup creates and migrates that database, so the suite never leaves
 * rows in the dev database.
 */
export default defineConfig({
  // Vitest transforms with esbuild, which cannot emit decorator metadata. The
  // global ZodValidationPipe reads a parameter's ZodDto from that metadata, so
  // without SWC every controller test would run with validation silently off
  // and would not reflect the built app. Keep this in step with .swcrc.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    globals: true,
    env: integrationEnv(),
    globalSetup: ['./test/integration-db.ts'],
    include: ['src/**/*.integration.spec.ts', 'test/**/*.integration.spec.ts'],
    // Shared database: parallel files would trample each other's rows.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
  resolve: {
    alias: {
      '@/config': new URL('./src/config', import.meta.url).pathname,
      '@/common': new URL('./src/common', import.meta.url).pathname,
      '@/core': new URL('./src/core', import.meta.url).pathname,
      '@/integrations': new URL('./src/integrations', import.meta.url).pathname,
      '@/modules': new URL('./src/modules', import.meta.url).pathname,
    },
  },
});
