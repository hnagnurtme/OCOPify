import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { Client } from 'pg';

/**
 * Integration tests write real rows (regions, provinces, users, …) and never
 * fully clean up. Pointed at the dev database they leave "VP Region" and
 * duplicate provinces behind for the app to show. So the suite always runs on
 * a database of its own: `<name>_test`, derived from the dev URLs in `.env`.
 *
 * CI already points both URLs at `boilerplate_test`, which ends in `_test`
 * and is left as is.
 */
function toTestDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/^\//, '');
  if (name.endsWith('_test')) return url;
  parsed.pathname = `/${name.replace(/_dev$/, '')}_test`;
  return parsed.toString();
}

const apiRoot = resolve(import.meta.dirname, '..');

/** Reads `.env` into `process.env` without overriding what is already set. */
function integrationEnv(): { DATABASE_URL: string; MIGRATION_DATABASE_URL: string } {
  const envFile = resolve(apiRoot, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const app = process.env.DATABASE_URL;
  const owner = process.env.MIGRATION_DATABASE_URL;
  if (app === undefined || owner === undefined) {
    throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL must be set for integration tests');
  }
  return { DATABASE_URL: toTestDatabaseUrl(app), MIGRATION_DATABASE_URL: toTestDatabaseUrl(owner) };
}

/** Vitest globalSetup: create the test database if missing, then migrate it. */
export default async function setup(): Promise<void> {
  const env = integrationEnv();
  const target = new URL(env.MIGRATION_DATABASE_URL);
  const name = target.pathname.replace(/^\//, '');

  const admin = new URL(env.MIGRATION_DATABASE_URL);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (found.rowCount === 0) {
      await client.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
    }
  } finally {
    await client.end();
  }

  const migrated = spawnSync('pnpm', ['exec', 'tsx', 'src/core/database/migrate.ts'], {
    cwd: apiRoot,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  if (migrated.status !== 0) throw new Error(`Migrating ${name} failed`);
}
