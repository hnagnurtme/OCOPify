import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { FinanceDeskController } from '@/modules/admin-finance/admin-finance.controller.js';
import { FinanceOperationsController } from '@/modules/admin-finance/finance-operations.controller.js';
import { FinancePayoutsController } from '@/modules/admin-finance/finance-payouts.controller.js';
import { FinanceTaxController } from '@/modules/admin-finance/finance-tax.controller.js';

/**
 * Who gets through `/api/v1/finance/**` (DR-0045 §1).
 *
 * The guard runs against the real decorator metadata of the real controller,
 * so editing `@CheckPolicies` changes the answer here too. Every handler is
 * listed: a new endpoint missing from this table fails the last test.
 */
type ControllerClass = abstract new (...args: never[]) => unknown;

const CONTROLLERS: [ControllerClass, string[]][] = [
  [FinanceDeskController, ['getSummary', 'getEscrowFlow', 'listEscrow', 'listRefunds']],
  [
    FinanceOperationsController,
    [
      'freezeEscrow',
      'unfreezeEscrow',
      'allocateRefund',
      'listRtoCharges',
      'recordRtoDebt',
      'listShippingAdjustments',
      'createShippingAdjustment',
      'deductShippingAdjustment',
      'disputeShippingAdjustment',
      'waiveShippingAdjustment',
    ],
  ],
  [
    FinancePayoutsController,
    [
      'listBatches',
      'createBatch',
      'getBatch',
      'lockBatch',
      'decide',
      'cancelBatch',
      'exportBatch',
      'getStatement',
      'exportStatement',
    ],
  ],
  [
    FinanceTaxController,
    [
      'listReport',
      'getReportSummary',
      'getVendorDetail',
      'listIssues',
      'runValidation',
      'resolveIssue',
      'createExport',
    ],
  ],
];

const HANDLERS: [ControllerClass, string][] = CONTROLLERS.flatMap(([controller, names]) =>
  names.map((name): [ControllerClass, string] => [controller, name]),
);

function contextFor([controller, handlerName]: [ControllerClass, string]): ExecutionContextHost {
  const handler: unknown = Reflect.get(controller.prototype as object, handlerName);
  if (typeof handler !== 'function') throw new Error(`${handlerName} is not a route handler`);
  return new ExecutionContextHost([], controller as never, handler);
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

function expectAllowed(guard: PoliciesGuard): void {
  for (const handler of HANDLERS) {
    expect(guard.canActivate(contextFor(handler)), handler[1]).toBe(true);
  }
}

function expectRefused(guard: PoliciesGuard): void {
  for (const handler of HANDLERS) {
    expect(() => guard.canActivate(contextFor(handler)), handler[1]).toThrow();
  }
}

describe('finance desk route policy', () => {
  it('lets the finance desk through every endpoint', async () => {
    expectAllowed(await guardFor(sessionOf({ role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' })));
  });

  it('lets the general admin through via manage all', async () => {
    expectAllowed(await guardFor(sessionOf({ role: 'PLATFORM_ADMIN' })));
  });

  it('refuses the compliance and dispute desks', async () => {
    expectRefused(
      await guardFor(sessionOf({ role: 'PLATFORM_ADMIN', platformDesk: 'COMPLIANCE' })),
    );
    expectRefused(await guardFor(sessionOf({ role: 'PLATFORM_ADMIN', platformDesk: 'DISPUTE' })));
  });

  it('refuses a vendor OWNER, who holds manage Payout of its own shop', async () => {
    expectRefused(
      await guardFor(
        sessionOf({ role: 'VENDOR_ADMIN', activeVendorId: VENDOR_ID, activeVendorRole: 'OWNER' }),
      ),
    );
  });

  it('refuses a customer and an anonymous request', async () => {
    expectRefused(await guardFor(sessionOf({ role: 'CUSTOMER' })));
    expectRefused(await guardFor(undefined));
  });

  it('covers every route handler declared on the four controllers', () => {
    for (const [controller, names] of CONTROLLERS) {
      const declared = Object.getOwnPropertyNames(controller.prototype as object).filter(
        (name) => name !== 'constructor',
      );
      expect([...declared].sort(), controller.name).toEqual([...names].sort());
    }
  });
});
