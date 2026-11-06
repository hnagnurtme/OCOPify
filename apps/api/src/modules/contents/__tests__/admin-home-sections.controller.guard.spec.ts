import { type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { AdminHomeSectionsController } from '@/modules/contents/admin-home-sections.controller.js';

/**
 * Who gets through `/api/v1/admin/home-sections/**` (plan/09 §6 DoD): the guard
 * runs against the real decorator metadata, and every route handler is listed
 * so a new endpoint missing from the table fails the last-but-one test.
 */
type Handler = keyof AdminHomeSectionsController;

function makeContext(handler: Handler): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(AdminHomeSectionsController.prototype, handler)
    ?.value as unknown;

  return {
    getHandler: () => method,
    getClass: () => AdminHomeSectionsController,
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

const ALL_HANDLERS: Handler[] = [
  'list',
  'create',
  'reorder',
  'update',
  'remove',
  'publish',
  'unpublish',
  'setProducts',
];

describe('AdminHomeSectionsController authorization', () => {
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
    const handlers = Object.getOwnPropertyNames(AdminHomeSectionsController.prototype).filter(
      (name) => name !== 'constructor',
    );

    expect([...handlers].sort()).toEqual([...ALL_HANDLERS].sort());
  });

  it('binds PoliciesGuard to the controller class', () => {
    const guards = Reflect.getMetadata('__guards__', AdminHomeSectionsController) as
      unknown[] | undefined;

    expect(guards).toContain(PoliciesGuard);
  });
});
