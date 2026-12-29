import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { PlatformDesk, UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminCertificationExpiriesController } from '@/modules/admin-insights/admin-certification-expiries.controller.js';
import { LogisticsController } from '@/modules/logistics/controllers/logistics.controller.js';
import { AdminProductsController } from '@/modules/products/admin-products.controller.js';
import { AdminVendorApplicationsController } from '@/modules/vendor-applications/admin-vendor-applications.controller.js';
import { AdminVendorCertificationsController } from '@/modules/vendors/admin-vendor-certifications.controller.js';

/**
 * Which desk may call which admin handler (DR-0043, plan/10 step 0d).
 * `null` means the handler stays on `manage all`: only the full admin.
 */
type ControllerClass = abstract new (...args: never[]) => object;
type Row = [ControllerClass, string, PlatformDesk | null];

const ROWS: Row[] = [
  [AdminVendorApplicationsController, 'listApplications', 'COMPLIANCE'],
  [AdminVendorApplicationsController, 'getQueueStats', 'COMPLIANCE'],
  [AdminVendorApplicationsController, 'acceptApplication', 'COMPLIANCE'],
  [AdminVendorApplicationsController, 'rejectApplication', 'COMPLIANCE'],
  [AdminVendorApplicationsController, 'requestInfo', 'COMPLIANCE'],
  [AdminCertificationExpiriesController, 'list', 'COMPLIANCE'],
  [AdminVendorCertificationsController, 'verifyCertification', 'COMPLIANCE'],
  [AdminProductsController, 'createCertification', 'COMPLIANCE'],
  [AdminProductsController, 'updateCertification', 'COMPLIANCE'],
  [AdminProductsController, 'verifyCertification', 'COMPLIANCE'],
  [AdminProductsController, 'revokeCertification', 'COMPLIANCE'],
  [AdminProductsController, 'listProducts', null],
  [AdminProductsController, 'rejectProduct', null],
  [LogisticsController, 'listReconciliations', 'FINANCE'],
  [LogisticsController, 'settleReconciliation', 'FINANCE'],
  [LogisticsController, 'runPayoutCycle', 'FINANCE'],
  [LogisticsController, 'resolveDispute', 'DISPUTE'],
  [LogisticsController, 'updateShipmentStatus', null],
];

function makeContext(controller: ControllerClass, handler: string): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(controller.prototype, handler)?.value as unknown;
  if (typeof method !== 'function') throw new Error(`${controller.name}.${handler} not found`);
  return {
    getHandler: () => method,
    getClass: () => controller,
  } as unknown as ExecutionContext;
}

function allows(auth: UserContext, controller: ControllerClass, handler: string): boolean {
  const cls = {
    get: (key: string) => (key === CLS_KEYS.authContext ? auth : undefined),
  } as unknown as ClsService<AppClsStore>;
  try {
    return new PoliciesGuard(new Reflector(), cls).canActivate(makeContext(controller, handler));
  } catch (error) {
    if (error instanceof ForbiddenActionError) return false;
    throw error;
  }
}

const staff = (platformDesk?: PlatformDesk): UserContext => ({
  id: '44444444-4444-4444-4444-444444444444',
  role: 'PLATFORM_ADMIN',
  ...(platformDesk === undefined ? {} : { platformDesk }),
});

const OWNER: UserContext = {
  id: '22222222-2222-2222-2222-222222222222',
  role: 'VENDOR_ADMIN',
  activeVendorId: '33333333-3333-3333-3333-333333333333',
  activeVendorRole: 'OWNER',
};

describe('Admin handlers by platform desk (DR-0043)', () => {
  it.each(ROWS)('%o.%s: the full admin passes', (controller, handler) => {
    expect(allows(staff(), controller, handler)).toBe(true);
  });

  it.each(ROWS)('%o.%s: a gian hàng owner is refused', (controller, handler) => {
    expect(allows(OWNER, controller, handler)).toBe(false);
  });

  it.each(ROWS)('%o.%s: only desk %s passes among desk staff', (controller, handler, owner) => {
    for (const desk of ['COMPLIANCE', 'FINANCE', 'DISPUTE'] as const) {
      expect(allows(staff(desk), controller, handler)).toBe(desk === owner);
    }
  });
});
