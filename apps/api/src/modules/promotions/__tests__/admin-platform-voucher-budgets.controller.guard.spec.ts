import { type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';

import type { UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminPlatformVoucherBudgetsController } from '@/modules/promotions/admin-platform-voucher-budgets.controller.js';
import {
  ParseMonthPipe,
  UpsertPlatformVoucherBudgetSchema,
} from '@/modules/promotions/dto/platform-voucher-budget.dto.js';

type Handler = keyof AdminPlatformVoucherBudgetsController;

function makeContext(handler: Handler): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(
    AdminPlatformVoucherBudgetsController.prototype,
    handler,
  )?.value;

  return {
    getHandler: () => method,
    getClass: () => AdminPlatformVoucherBudgetsController,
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

const ALL_HANDLERS: Handler[] = ['upsert'];

describe('AdminPlatformVoucherBudgetsController authorization', () => {
  it.each(ALL_HANDLERS)('answers 403 to a customer session on %s', (handler) => {
    expect(() => makeGuard(CUSTOMER).canActivate(makeContext(handler))).toThrow(
      ForbiddenActionError,
    );
  });

  it.each(ALL_HANDLERS)('answers 403 to a vendor OWNER session on %s', (handler) => {
    expect(() => makeGuard(VENDOR_OWNER).canActivate(makeContext(handler))).toThrow(
      ForbiddenActionError,
    );
  });

  it.each(ALL_HANDLERS)('answers 403 to an anonymous session on %s', (handler) => {
    expect(() => makeGuard(undefined).canActivate(makeContext(handler))).toThrow(
      ForbiddenActionError,
    );
  });

  it.each(ALL_HANDLERS)('lets a platform admin through on %s', (handler) => {
    expect(makeGuard(ADMIN).canActivate(makeContext(handler))).toBe(true);
  });

  it('covers every route handler of the controller', () => {
    const handlers = Object.getOwnPropertyNames(
      AdminPlatformVoucherBudgetsController.prototype,
    ).filter((name) => name !== 'constructor');

    expect([...handlers].sort()).toEqual([...ALL_HANDLERS].sort());
  });

  it('binds PoliciesGuard to the controller class', () => {
    const guards = Reflect.getMetadata('__guards__', AdminPlatformVoucherBudgetsController) as
      unknown[] | undefined;

    expect(guards).toContain(PoliciesGuard);
  });
});

describe('PUT admin/platform-voucher-budgets/:month input', () => {
  const pipe = new ParseMonthPipe();

  it.each(['2026-01', '2026-11', '2026-12'])('accepts the month %s', (month) => {
    expect(pipe.transform(month)).toBe(month);
  });

  it.each(['2026-13', '2026-00', '2026-1', '2026-11-01', 'abc', ''])(
    'rejects %j as a month with a ZodError naming `month`',
    (month) => {
      expect(() => pipe.transform(month)).toThrow(ZodError);
      try {
        pipe.transform(month);
      } catch (error) {
        expect((error as ZodError).issues[0]?.path).toEqual(['month']);
      }
    },
  );

  it('accepts zero and a positive integer amount', () => {
    expect(UpsertPlatformVoucherBudgetSchema.parse({ amountMinor: 0 })).toEqual({ amountMinor: 0 });
    expect(UpsertPlatformVoucherBudgetSchema.parse({ amountMinor: 100_000_000 })).toEqual({
      amountMinor: 100_000_000,
    });
  });

  it.each([
    { amountMinor: -1 },
    { amountMinor: 1.5 },
    { amountMinor: '100' },
    {},
    { amountMinor: 1, month: '2026-11' },
  ])('rejects the body %j', (body) => {
    expect(UpsertPlatformVoucherBudgetSchema.safeParse(body).success).toBe(false);
  });
});
