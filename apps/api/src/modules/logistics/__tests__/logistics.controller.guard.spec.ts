import { HttpStatus, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { LogisticsController } from '@/modules/logistics/controllers/logistics.controller.js';

type Handler = keyof LogisticsController;

/**
 * The services behind `/logistics/*` run as admin, so RLS never sees the
 * caller. These tests pin the class-level policy that stands in its place.
 */
function makeContext(handler: Handler): ExecutionContext {
  // Read through the descriptor rather than the prototype property: the guard
  // only needs the function object, and detaching it from its receiver is what
  // Nest itself does.
  const method = Object.getOwnPropertyDescriptor(LogisticsController.prototype, handler)?.value;

  return {
    getHandler: () => method,
    getClass: () => LogisticsController,
  } as unknown as ExecutionContext;
}

function makeGuard(auth: UserContext | undefined): PoliciesGuard {
  const cls = {
    get: (key: string) => (key === CLS_KEYS.authContext ? auth : undefined),
  } as unknown as ClsService<AppClsStore>;

  return new PoliciesGuard(new Reflector(), cls);
}

const CUSTOMER: UserContext = {
  id: '11111111-1111-1111-1111-111111111111',
  role: 'CUSTOMER',
  isCustomer: true,
};

const VENDOR_OWNER: UserContext = {
  id: '22222222-2222-2222-2222-222222222222',
  role: 'VENDOR_ADMIN',
  vendorId: '33333333-3333-3333-3333-333333333333',
  activeVendorId: '33333333-3333-3333-3333-333333333333',
  activeVendorRole: 'OWNER',
};

const ADMIN: UserContext = {
  id: '44444444-4444-4444-4444-444444444444',
  role: 'PLATFORM_ADMIN',
};

describe('LogisticsController authorization', () => {
  const guardedHandlers: Handler[] = ['updateShipmentStatus', 'runPayoutCycle'];

  it.each(guardedHandlers)('rejects a customer session on %s', (handler) => {
    const guard = makeGuard(CUSTOMER);

    try {
      guard.canActivate(makeContext(handler));
      expect.unreachable('customer must not reach the logistics surface');
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(ForbiddenActionError);
      expect((error as ForbiddenActionError).status).toBe(HttpStatus.FORBIDDEN);
    }
  });

  it.each(guardedHandlers)('rejects a vendor owner session on %s', (handler) => {
    const guard = makeGuard(VENDOR_OWNER);

    expect(() => guard.canActivate(makeContext(handler))).toThrow(ForbiddenActionError);
  });

  it('rejects an anonymous session', () => {
    const guard = makeGuard(undefined);

    expect(() => guard.canActivate(makeContext('updateShipmentStatus'))).toThrow(
      ForbiddenActionError,
    );
  });

  it.each(guardedHandlers)('lets a platform admin through on %s', (handler) => {
    const guard = makeGuard(ADMIN);

    expect(guard.canActivate(makeContext(handler))).toBe(true);
  });

  it('cho phép khách hàng đăng nhập gọi requestRefund và listRefunds', () => {
    const guard = makeGuard(CUSTOMER);

    expect(guard.canActivate(makeContext('requestRefund'))).toBe(true);
    expect(guard.canActivate(makeContext('listRefunds'))).toBe(true);
  });

  it('từ chối phiên ẩn danh chưa đăng nhập trên requestRefund', () => {
    const guard = makeGuard(undefined);

    expect(() => guard.canActivate(makeContext('requestRefund'))).toThrow(ForbiddenActionError);
  });

  it('binds PoliciesGuard to the controller class', () => {
    const guards = Reflect.getMetadata('__guards__', LogisticsController) as unknown[] | undefined;

    expect(guards).toContain(PoliciesGuard);
  });
});
