import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminVendorInsightsController } from '@/modules/vendor-insights/admin-vendor-insights.controller.js';
import { VendorInsightsController } from '@/modules/vendor-insights/vendor-insights.controller.js';

const VENDOR_ID = '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21';

function vendorContext(): ExecutionContextHost {
  const handler: unknown = Reflect.get(VendorInsightsController.prototype, 'getOverview');
  if (typeof handler !== 'function') throw new Error('getOverview is not a route handler');
  return new ExecutionContextHost([], VendorInsightsController, handler);
}

function adminContext(): ExecutionContextHost {
  const handler: unknown = Reflect.get(AdminVendorInsightsController.prototype, 'getOverview');
  if (typeof handler !== 'function') throw new Error('getOverview is not a route handler');
  return new ExecutionContextHost([], AdminVendorInsightsController, handler);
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
    email: 'member@example.test',
    role: 'CUSTOMER',
    ...overrides,
  };
}

describe('vendor insights route policies', () => {
  it('allows both OWNER and STAFF of an active vendor onto /vendor/insights/overview', async () => {
    const ownerGuard = await guardFor(
      sessionOf({
        role: 'VENDOR_ADMIN',
        activeVendorId: VENDOR_ID,
        activeVendorRole: 'OWNER',
      }),
    );
    const staffGuard = await guardFor(
      sessionOf({
        role: 'VENDOR_STAFF',
        activeVendorId: VENDOR_ID,
        activeVendorRole: 'STAFF',
      }),
    );

    expect(ownerGuard.canActivate(vendorContext())).toBe(true);
    expect(staffGuard.canActivate(vendorContext())).toBe(true);
  });

  it('refuses a plain customer session on /vendor/insights/overview', async () => {
    const guard = await guardFor(sessionOf({ role: 'CUSTOMER' }));
    expect(() => guard.canActivate(vendorContext())).toThrow();
  });

  it('allows only full PLATFORM_ADMIN onto /admin/vendors/:vendorId/insights/overview', async () => {
    const adminGuard = await guardFor(sessionOf({ role: 'PLATFORM_ADMIN' }));
    const ownerGuard = await guardFor(
      sessionOf({
        role: 'VENDOR_ADMIN',
        activeVendorId: VENDOR_ID,
        activeVendorRole: 'OWNER',
      }),
    );

    expect(adminGuard.canActivate(adminContext())).toBe(true);
    expect(() => ownerGuard.canActivate(adminContext())).toThrow();
  });
});
