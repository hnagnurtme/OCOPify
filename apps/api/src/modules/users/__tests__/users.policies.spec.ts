import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminUsersController } from '@/modules/users/admin-users.controller.js';

/**
 * Who gets through `/api/v1/admin/users/*`. The guard reads the real decorator
 * metadata of the real controller, so editing `@CheckPolicies` changes the
 * answer here too.
 */
const HANDLERS = [
  'list',
  'getById',
  'updateStatus',
  'updateRole',
  'updateDesk',
  'revealPhone',
  'triggerPasswordReset',
];

function contextFor(handlerName: string): ExecutionContextHost {
  const handler: unknown = Reflect.get(AdminUsersController.prototype, handlerName);
  if (typeof handler !== 'function') throw new Error(`${handlerName} is not a route handler`);

  return new ExecutionContextHost([], AdminUsersController, handler);
}

async function guardFor(auth: AuthContext | undefined): Promise<PoliciesGuard> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      PoliciesGuard,
      Reflector,
      {
        provide: ClsService,
        useValue: { get: (key: string) => (key === CLS_KEYS.authContext ? auth : undefined) },
      },
    ],
  }).compile();

  return moduleRef.get(PoliciesGuard);
}

function sessionOf(overrides: Partial<AuthContext>): AuthContext {
  return {
    id: '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33',
    jti: 'jti-1',
    email: 'nguoi@example.test',
    role: 'CUSTOMER',
    ...overrides,
  };
}

describe('admin users route policy', () => {
  it('lets a full platform admin through every endpoint', async () => {
    const guard = await guardFor(sessionOf({ role: 'PLATFORM_ADMIN' }));

    for (const handler of HANDLERS) {
      expect(guard.canActivate(contextFor(handler)), handler).toBe(true);
    }
  });

  it('refuses a customer session on every endpoint', async () => {
    const guard = await guardFor(sessionOf({ role: 'CUSTOMER' }));

    for (const handler of HANDLERS) {
      expect(() => guard.canActivate(contextFor(handler)), handler).toThrow();
    }
  });

  it('refuses a vendor member, whose `read User` rule CASL would otherwise match by type', async () => {
    const guard = await guardFor(
      sessionOf({
        role: 'VENDOR_ADMIN',
        activeVendorId: '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21',
        activeVendorRole: 'OWNER',
      }),
    );

    for (const handler of HANDLERS) {
      expect(() => guard.canActivate(contextFor(handler)), handler).toThrow();
    }
  });

  it('refuses a desk staff member: only the full admin holds `manage all`', async () => {
    const guard = await guardFor(sessionOf({ role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' }));

    for (const handler of HANDLERS) {
      expect(() => guard.canActivate(contextFor(handler)), handler).toThrow();
    }
  });

  it('refuses an unauthenticated request', async () => {
    const guard = await guardFor(undefined);

    expect(() => guard.canActivate(contextFor('list'))).toThrow();
  });
});
