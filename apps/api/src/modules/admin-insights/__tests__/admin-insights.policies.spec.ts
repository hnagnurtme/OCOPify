import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminCertificationExpiriesController } from '@/modules/admin-insights/admin-certification-expiries.controller.js';
import { AdminDashboardController } from '@/modules/admin-insights/admin-dashboard.controller.js';
import { AdminVendorOperationsController } from '@/modules/admin-insights/admin-vendor-operations.controller.js';

/**
 * Who gets through `/api/v1/admin/{dashboard,vendor-operations,certification-expiries}/**`.
 *
 * The guard runs against the real decorator metadata of each real controller,
 * so editing `@CheckPolicies` on a class changes the answer here too. Every
 * route handler is listed: a new endpoint missing from this table is the
 * regression this file exists to catch (`plan/09-platform-admin.md` §6 DoD).
 */
interface Target {
  controller: new (...args: never[]) => object;
  handlers: string[];
}

const DASHBOARD: Target = {
  controller: AdminDashboardController,
  handlers: ['getSummary', 'getRevenueSeries', 'getAccounting'],
};

const TARGETS: Target[] = [
  DASHBOARD,
  { controller: AdminVendorOperationsController, handlers: ['getStats', 'list'] },
  { controller: AdminCertificationExpiriesController, handlers: ['getStats', 'list'] },
];

function contextFor(target: Target, handlerName: string): ExecutionContextHost {
  const handler: unknown = Reflect.get(target.controller.prototype, handlerName);
  if (typeof handler !== 'function') throw new Error(`${handlerName} is not a route handler`);

  return new ExecutionContextHost([], target.controller, handler);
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

const VENDOR_ID = '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21';

describe('admin insights route policy', () => {
  it('lets a platform admin through every endpoint', async () => {
    const guard = await guardFor(sessionOf({ role: 'PLATFORM_ADMIN' }));

    for (const target of TARGETS) {
      for (const handler of target.handlers) {
        expect(guard.canActivate(contextFor(target, handler)), handler).toBe(true);
      }
    }
  });

  it('refuses a customer session on every endpoint', async () => {
    const guard = await guardFor(sessionOf({ role: 'CUSTOMER' }));

    for (const target of TARGETS) {
      for (const handler of target.handlers) {
        expect(() => guard.canActivate(contextFor(target, handler)), handler).toThrow();
      }
    }
  });

  it('refuses a vendor OWNER session on every endpoint', async () => {
    const guard = await guardFor(
      sessionOf({
        role: 'VENDOR_ADMIN',
        activeVendorId: VENDOR_ID,
        activeVendorRole: 'OWNER',
      }),
    );

    for (const target of TARGETS) {
      for (const handler of target.handlers) {
        expect(() => guard.canActivate(contextFor(target, handler)), handler).toThrow();
      }
    }
  });

  it('refuses an anonymous request', async () => {
    const guard = await guardFor(undefined);

    expect(() => guard.canActivate(contextFor(DASHBOARD, 'getSummary'))).toThrow();
  });

  it('covers every route handler declared on the three controllers', () => {
    for (const target of TARGETS) {
      const declared = Object.getOwnPropertyNames(target.controller.prototype).filter(
        (name) => name !== 'constructor',
      );
      expect([...declared].sort()).toEqual([...target.handlers].sort());
    }
  });
});
