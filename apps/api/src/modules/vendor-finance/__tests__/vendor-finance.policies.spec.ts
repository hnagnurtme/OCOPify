import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { VendorFinanceController } from '@/modules/vendor-finance/vendor-finance.controller.js';

/**
 * Who is allowed through the door of `/api/v1/vendor/finance/**`.
 *
 * The guard is exercised against the real decorator metadata of the real
 * controller — not against a copy of the policy — so a later edit to
 * `@CheckPolicies` on that class changes the answer here too.
 */
const VENDOR_ID = '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21';

function contextFor(methodName: 'getSummary' | 'listPayouts' | 'listLedger'): ExecutionContextHost {
  /*
   * Read through `Reflect`, not as a member access: the guard only reads the
   * decorator metadata attached to the handler and never invokes it, so the
   * binding of `this` never comes into play.
   */
  const handler: unknown = Reflect.get(VendorFinanceController.prototype, methodName);
  if (typeof handler !== 'function') throw new Error(`${methodName} is not a route handler`);

  return new ExecutionContextHost([], VendorFinanceController, handler);
}

/**
 * `ClsService` is stubbed rather than run: the guard only ever asks it for the
 * auth context the request interceptor stored, and standing up an
 * `AsyncLocalStorage` scope would test `nestjs-cls` rather than the policy.
 */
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

describe('vendor finance route policy', () => {
  it('lets the shop owner through', async () => {
    const guard = await guardFor(
      sessionOf({
        role: 'VENDOR_ADMIN',
        activeVendorId: VENDOR_ID,
        activeVendorRole: 'OWNER',
      }),
    );

    expect(guard.canActivate(contextFor('getSummary'))).toBe(true);
  });

  /*
   * `ability.ts:89` grants `manage Payout` to OWNER alone. A STAFF member runs
   * the shop's daily order work and still may not read its money, which is the
   * whole reason this surface is a separate route from `/vendor/orders`.
   */
  it('refuses a STAFF member of the same shop', async () => {
    const guard = await guardFor(
      sessionOf({
        role: 'VENDOR_STAFF',
        activeVendorId: VENDOR_ID,
        activeVendorRole: 'STAFF',
      }),
    );

    expect(() => guard.canActivate(contextFor('getSummary'))).toThrow();
    expect(() => guard.canActivate(contextFor('listPayouts'))).toThrow();
    expect(() => guard.canActivate(contextFor('listLedger'))).toThrow();
  });

  it('refuses a shopper session on every endpoint of the controller', async () => {
    const guard = await guardFor(sessionOf({ role: 'CUSTOMER' }));

    expect(() => guard.canActivate(contextFor('getSummary'))).toThrow();
    expect(() => guard.canActivate(contextFor('listPayouts'))).toThrow();
    expect(() => guard.canActivate(contextFor('listLedger'))).toThrow();
  });

  it('refuses an anonymous request', async () => {
    const guard = await guardFor(undefined);

    expect(() => guard.canActivate(contextFor('getSummary'))).toThrow();
  });
});
