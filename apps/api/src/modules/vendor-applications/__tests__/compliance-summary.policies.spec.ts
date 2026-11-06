import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { PlatformDesk, UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { ComplianceSummaryController } from '@/modules/vendor-applications/compliance-summary.controller.js';

const HANDLERS = ['getSummary'] as const;

function makeContext(handler: string): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(ComplianceSummaryController.prototype, handler)
    ?.value as unknown;
  if (typeof method !== 'function') throw new Error(`${handler} not found`);
  return {
    getHandler: () => method,
    getClass: () => ComplianceSummaryController,
  } as unknown as ExecutionContext;
}

function allows(auth: UserContext | undefined, handler: string): boolean {
  const cls = {
    get: (key: string) => (key === CLS_KEYS.authContext ? auth : undefined),
  } as unknown as ClsService<AppClsStore>;
  try {
    return new PoliciesGuard(new Reflector(), cls).canActivate(makeContext(handler));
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

const CUSTOMER: UserContext = { id: '55555555-5555-5555-5555-555555555555', role: 'CUSTOMER' };

describe('compliance/summary route policy (DR-0044)', () => {
  it.each(HANDLERS)('%s: the full admin and the compliance desk pass', (handler) => {
    expect(allows(staff(), handler)).toBe(true);
    expect(allows(staff('COMPLIANCE'), handler)).toBe(true);
  });

  it.each(HANDLERS)('%s: the finance and dispute desks are refused', (handler) => {
    expect(allows(staff('FINANCE'), handler)).toBe(false);
    expect(allows(staff('DISPUTE'), handler)).toBe(false);
  });

  it.each(HANDLERS)('%s: a gian hàng owner and a customer are refused', (handler) => {
    expect(allows(OWNER, handler)).toBe(false);
    expect(allows(CUSTOMER, handler)).toBe(false);
  });

  it('covers every route handler on the controller', () => {
    const declared = Object.getOwnPropertyNames(ComplianceSummaryController.prototype).filter(
      (name) => name !== 'constructor',
    );
    expect(declared.sort()).toEqual([...HANDLERS].sort());
  });
});
