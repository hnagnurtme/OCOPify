import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { PlatformDesk, UserContext } from '@repo/shared-types';

import { CLS_KEYS, type AppClsStore } from '@/core/database/request-context.js';
import { ForbiddenActionError } from '@/core/errors/index.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { ComplianceRenewalsController } from '@/modules/vendor-applications/compliance-renewals.controller.js';
import { ComplianceSlaController } from '@/modules/vendor-applications/compliance-sla.controller.js';

type DeskController = typeof ComplianceSlaController | typeof ComplianceRenewalsController;

const CONTROLLERS: readonly { name: string; controller: DeskController; handlers: string[] }[] = [
  {
    name: 'ComplianceSlaController',
    controller: ComplianceSlaController,
    handlers: ['getBacklog', 'getStats', 'listReviewers', 'escalate', 'triage'],
  },
  {
    name: 'ComplianceRenewalsController',
    controller: ComplianceRenewalsController,
    handlers: ['list', 'get', 'requestInfo', 'reject'],
  },
];

const CASES = CONTROLLERS.flatMap(({ name, controller, handlers }) =>
  handlers.map((handler) => ({ label: `${name}.${handler}`, controller, handler })),
);

function makeContext(controller: DeskController, handler: string): ExecutionContext {
  const method = Object.getOwnPropertyDescriptor(controller.prototype, handler)?.value as unknown;
  if (typeof method !== 'function') throw new Error(`${handler} not found`);
  return {
    getHandler: () => method,
    getClass: () => controller,
  } as unknown as ExecutionContext;
}

function allows(
  auth: UserContext | undefined,
  controller: DeskController,
  handler: string,
): boolean {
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

const CUSTOMER: UserContext = { id: '55555555-5555-5555-5555-555555555555', role: 'CUSTOMER' };

describe('compliance desk SLA and renewal route policy (plan/10 4a, 4b)', () => {
  it.each(CASES)(
    '$label: the full admin and the compliance desk pass',
    ({ controller, handler }) => {
      expect(allows(staff(), controller, handler)).toBe(true);
      expect(allows(staff('COMPLIANCE'), controller, handler)).toBe(true);
    },
  );

  it.each(CASES)('$label: the finance and dispute desks are refused', ({ controller, handler }) => {
    expect(allows(staff('FINANCE'), controller, handler)).toBe(false);
    expect(allows(staff('DISPUTE'), controller, handler)).toBe(false);
  });

  it.each(CASES)(
    '$label: a gian hàng owner and a customer are refused',
    ({ controller, handler }) => {
      expect(allows(OWNER, controller, handler)).toBe(false);
      expect(allows(CUSTOMER, controller, handler)).toBe(false);
    },
  );

  it.each(CONTROLLERS)('$name: every route handler is covered', ({ controller, handlers }) => {
    const declared = Object.getOwnPropertyNames(controller.prototype).filter(
      (name) => name !== 'constructor',
    );
    expect(declared.sort()).toEqual([...handlers].sort());
  });
});
