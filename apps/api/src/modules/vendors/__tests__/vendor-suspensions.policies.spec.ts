import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminVendorSuspensionsController } from '@/modules/vendors/admin-vendor-suspensions.controller.js';

/**
 * Who gets through `POST|DELETE /api/v1/admin/vendors/:id/suspension`.
 *
 * The guard runs against the real decorator metadata of the real controller,
 * so editing `@CheckPolicies` on the class changes the answer here too
 * (`plan/09-platform-admin.md` §6 DoD: 403 for customer and vendor OWNER).
 */
const HANDLERS = ['suspend', 'lift'];

function contextFor(handlerName: string): ExecutionContextHost {
  const handler: unknown = Reflect.get(AdminVendorSuspensionsController.prototype, handlerName);
  if (typeof handler !== 'function') throw new Error(`${handlerName} is not a route handler`);

  return new ExecutionContextHost([], AdminVendorSuspensionsController, handler);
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

describe('admin vendor suspension route policy', () => {
  it('lets a platform admin through both endpoints', async () => {
    const guard = await guardFor(sessionOf({ role: 'PLATFORM_ADMIN' }));

    for (const handler of HANDLERS) {
      expect(guard.canActivate(contextFor(handler)), handler).toBe(true);
    }
  });

  it('refuses a customer session on both endpoints', async () => {
    const guard = await guardFor(sessionOf({ role: 'CUSTOMER' }));

    for (const handler of HANDLERS) {
      expect(() => guard.canActivate(contextFor(handler)), handler).toThrow();
    }
  });

  it('refuses a vendor OWNER session, even on its own shop', async () => {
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

  it('refuses an anonymous request', async () => {
    const guard = await guardFor(undefined);

    expect(() => guard.canActivate(contextFor('suspend'))).toThrow();
  });

  it('covers every route handler declared on the controller', () => {
    const declared = Object.getOwnPropertyNames(AdminVendorSuspensionsController.prototype).filter(
      (name) => name !== 'constructor',
    );
    expect([...declared].sort()).toEqual([...HANDLERS].sort());
  });
});
