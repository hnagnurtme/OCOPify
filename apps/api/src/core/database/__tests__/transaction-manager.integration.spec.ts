import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule, ClsService } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { getEnv } from '@/config/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import { CLS_KEYS, type AccessContext, type AppClsStore } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { MissingAccessContextError } from '@/core/errors/index.js';

const contextStateSchema = z.object({
  accessMode: z.string(),
  vendorId: z.string(),
  userId: z.string(),
  visitorId: z.string(),
  readOnly: z.enum(['on', 'off']),
});

let pool: Pool;
let moduleRef: TestingModule;
let manager: TransactionManager;
let cls: ClsService<AppClsStore>;

const cleanupTasks: (() => Promise<void>)[] = [];

function findSqlState(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  if ('code' in error && typeof error.code === 'string') {
    return error.code;
  }

  if ('cause' in error && error.cause !== error) {
    return findSqlState(error.cause);
  }

  return undefined;
}

async function expectReadOnlyFailure(operation: () => Promise<unknown>): Promise<void> {
  let hasThrown = false;

  try {
    await operation();
  } catch (error: unknown) {
    hasThrown = true;
    expect(findSqlState(error)).toBe('25006');
  }

  expect(hasThrown).toBe(true);
}

async function readState(context: AccessContext) {
  return manager.run(context, async (tx) => {
    const result = await tx.execute(sql`
      SELECT
        current_setting('app.access_mode', true) AS "accessMode",
        current_setting('app.vendor_id', true) AS "vendorId",
        current_setting('app.user_id', true) AS "userId",
        current_setting('app.visitor_id', true) AS "visitorId",
        current_setting('transaction_read_only') AS "readOnly"
    `);

    return contextStateSchema.parse(result.rows[0]);
  });
}

async function expectContextCleared(): Promise<void> {
  const result = await pool.query(`
    SELECT
      COALESCE(current_setting('app.access_mode', true), '') AS "accessMode",
      COALESCE(current_setting('app.vendor_id', true), '') AS "vendorId",
      COALESCE(current_setting('app.user_id', true), '') AS "userId",
      COALESCE(current_setting('app.visitor_id', true), '') AS "visitorId",
      current_setting('transaction_read_only') AS "readOnly"
  `);

  expect(contextStateSchema.parse(result.rows[0])).toEqual({
    accessMode: '',
    vendorId: '',
    userId: '',
    visitorId: '',
    readOnly: 'off',
  });
}

beforeAll(async () => {
  pool = new Pool({
    connectionString: getEnv().DATABASE_URL,
    max: 1,
  });

  cleanupTasks.push(() => pool.end());

  const role = await pool.query(`
    SELECT current_user, rolsuper, rolbypassrls
    FROM pg_roles
    WHERE rolname = current_user
  `);

  expect(role.rows).toEqual([
    {
      current_user: 'boilerplate_app',
      rolsuper: false,
      rolbypassrls: false,
    },
  ]);

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      {
        provide: DATABASE,
        useValue: drizzle(pool, {
          schema,
          casing: 'snake_case',
        }),
      },
      {
        provide: PinoLogger,
        useValue: {
          setContext: vi.fn(),
          warn: vi.fn(),
        },
      },
    ],
  }).compile();

  cleanupTasks.push(() => moduleRef.close());

  manager = moduleRef.get(TransactionManager);
  cls = moduleRef.get<ClsService<AppClsStore>>(ClsService);
});

afterAll(async () => {
  await Promise.all(cleanupTasks.map((cleanup) => cleanup()));
});

describe('public transactions', () => {
  it('sets read-only mode when using run directly', async () => {
    const state = await readState({ accessMode: 'public' });

    expect(state.readOnly).toBe('on');
  });

  it('rejects INSERT', async () => {
    await expectReadOnlyFailure(() =>
      manager.runAsPublic((tx) =>
        tx.execute(sql`
          INSERT INTO vendors (name, slug)
          SELECT 'unused', 'unused'
          WHERE false
        `),
      ),
    );
  });

  it('rejects UPDATE', async () => {
    await expectReadOnlyFailure(() =>
      manager.runAsPublic((tx) =>
        tx.execute(sql`
          UPDATE vendors SET name = name WHERE false
        `),
      ),
    );
  });

  it('rejects DELETE', async () => {
    await expectReadOnlyFailure(() =>
      manager.runAsPublic((tx) =>
        tx.execute(sql`
          DELETE FROM vendors WHERE false
        `),
      ),
    );
  });

  it('preserves the caller context in CLS', async () => {
    await cls.run(async () => {
      const context: AccessContext = {
        accessMode: 'vendor',
        vendorId: randomUUID(),
      };

      cls.set(CLS_KEYS.accessContext, context);

      await manager.runAsPublic((tx) => tx.execute(sql`SELECT 1`));

      expect(cls.get(CLS_KEYS.accessContext)).toEqual(context);
    });
  });
});

describe('transaction context isolation', () => {
  it('sets only the identity belonging to each mode', async () => {
    const vendorId = randomUUID();
    const userId = randomUUID();
    const visitorId = randomUUID();

    const contexts: AccessContext[] = [
      { accessMode: 'vendor', vendorId },
      { accessMode: 'customer', userId },
      { accessMode: 'visitor', visitorId },
      { accessMode: 'admin', reason: 'integration test' },
      { accessMode: 'public' },
    ];

    for (const context of contexts) {
      expect(await readState(context)).toEqual({
        accessMode: context.accessMode,
        vendorId: context.accessMode === 'vendor' ? vendorId : '',
        userId: context.accessMode === 'customer' ? userId : '',
        visitorId: context.accessMode === 'visitor' ? visitorId : '',
        readOnly: context.accessMode === 'public' ? 'on' : 'off',
      });

      await expectContextCleared();
    }
  });

  it('clears context after rollback', async () => {
    const failure = new Error('Force rollback');

    await expect(
      manager.runAsVisitor(randomUUID(), async (tx) => {
        await tx.execute(sql`SELECT 1`);
        throw failure;
      }),
    ).rejects.toBe(failure);

    await expectContextCleared();
  });

  it('rejects a request without an access context', async () => {
    await cls.run(async () => {
      await expect(
        manager.runInRequestContext((tx) => tx.execute(sql`SELECT 1`)),
      ).rejects.toBeInstanceOf(MissingAccessContextError);
    });
  });

  it('does not carry read-only mode into an admin transaction', async () => {
    await manager.runAsPublic((tx) => tx.execute(sql`SELECT 1`));

    await manager.runAsAdmin('Verify write mode after public transaction', (tx) =>
      tx.execute(sql`
          UPDATE vendors SET name = name WHERE false
        `),
    );

    await expectContextCleared();
  });
});
