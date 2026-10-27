import { HttpStatus, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { VendorOrdersController } from '@/modules/vendor-orders/vendor-orders.controller.js';

type Handler = keyof VendorOrdersController;

/**
 * The first of the three layers of plan/08 §4.1, asserted on every handler of
 * the surface rather than on a sample: the whole point of a class-level policy
 * is that nobody has to remember to add it to the next endpoint, and a test
 * that checks two of seven would not notice a handler that escaped it.
 */
const HANDLERS: Handler[] = [
  'listOrders',
  'getStats',
  'getOrder',
  'confirmOrder',
  'startPacking',
  'handOver',
  'reviewCancellation',
];

function makeContext(handler: Handler): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(VendorOrdersController.prototype, handler)?.value;

  return {
    getHandler: () => method,
    getClass: () => VendorOrdersController,
  } as unknown as ExecutionContext;
}

function makeGuard(auth: UserContext | undefined): PoliciesGuard {
  const cls = {
    get: (key: string) => (key === CLS_KEYS.authContext ? auth : undefined),
  } as unknown as ClsService<AppClsStore>;

  return new PoliciesGuard(new Reflector(), cls);
}

const VENDOR_ID = '33333333-3333-3333-3333-333333333333';

/**
 * A buyer. `ability.ts` grants a customer `create Order` and
 * `read Order { customerId }` — neither satisfies `manage`, which is what the
 * controller asks for.
 */
const CUSTOMER: UserContext = {
  id: '11111111-1111-1111-1111-111111111111',
  role: 'CUSTOMER',
  isCustomer: true,
};

const VENDOR_STAFF: UserContext = {
  id: '22222222-2222-2222-2222-222222222222',
  role: 'VENDOR_STAFF',
  vendorId: VENDOR_ID,
  activeVendorId: VENDOR_ID,
  activeVendorRole: 'STAFF',
};

const PLATFORM_ADMIN: UserContext = {
  id: '44444444-4444-4444-4444-444444444444',
  role: 'PLATFORM_ADMIN',
};

describe('VendorOrdersController authorization', () => {
  it.each(HANDLERS)('refuses a customer session on %s', (handler) => {
    const guard = makeGuard(CUSTOMER);

    try {
      guard.canActivate(makeContext(handler));
      expect.unreachable('a buyer must not reach the vendor order desk');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(ForbiddenActionError);
      expect((error as ForbiddenActionError).status).toBe(HttpStatus.FORBIDDEN);
    }
  });

  it.each(HANDLERS)('refuses an anonymous session on %s', (handler) => {
    const guard = makeGuard(undefined);

    expect(() => guard.canActivate(makeContext(handler))).toThrow(ForbiddenActionError);
  });

  /*
   * STAFF passes: handling orders is the daily work of a shop, and locking a
   * staff member out of it is locking them out of their job (`ability.ts:80`).
   * Money is the line, and it lives on the `Payout` subject, not here.
   */
  it.each(HANDLERS)('lets an ACTIVE shop member through on %s', (handler) => {
    const guard = makeGuard(VENDOR_STAFF);

    expect(guard.canActivate(makeContext(handler))).toBe(true);
  });

  it('lets a platform admin through', () => {
    const guard = makeGuard(PLATFORM_ADMIN);

    expect(guard.canActivate(makeContext('listOrders'))).toBe(true);
  });

  it('binds PoliciesGuard to the controller class', () => {
    const guards = Reflect.getMetadata('__guards__', VendorOrdersController) as
      unknown[] | undefined;

    expect(guards).toContain(PoliciesGuard);
  });
});
