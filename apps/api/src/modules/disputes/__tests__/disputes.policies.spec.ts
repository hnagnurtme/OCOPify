import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { ClsService } from 'nestjs-cls';
import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { CLS_KEYS } from '@/core/database/request-context.js';
import { PoliciesGuard } from '@/core/guards/index.js';
import { DisputesController } from '@/modules/disputes/disputes.controller.js';

/**
 * Who gets through `/api/v1/disputes/**` (DR-0043, DR-0046). The guard runs
 * against the real decorator metadata, so editing `@CheckPolicies` changes the
 * answer here. Every handler is listed: a new endpoint missing from the table
 * is the regression this file catches.
 */
const HANDLERS = [
  'getSummary',
  'listCases',
  'getCase',
  'decide',
  'listReturns',
  'getReturn',
  'assessReturn',
];

function contextFor(handlerName: string): ExecutionContextHost {
  const handler: unknown = Reflect.get(DisputesController.prototype, handlerName);
  if (typeof handler !== 'function') throw new Error(`${handlerName} is not a route handler`);
  return new ExecutionContextHost([], DisputesController, handler);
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

describe('dispute desk route policy', () => {
  it('lets the dispute desk and the general admin through every endpoint', async () => {
    for (const session of [
      sessionOf({ role: 'PLATFORM_ADMIN', platformDesk: 'DISPUTE' }),
      sessionOf({ role: 'PLATFORM_ADMIN' }),
    ]) {
      const guard = await guardFor(session);
      for (const handler of HANDLERS) {
        expect(guard.canActivate(contextFor(handler)), handler).toBe(true);
      }
    }
  });

  it('refuses the compliance and finance desks', async () => {
    for (const desk of ['COMPLIANCE', 'FINANCE'] as const) {
      const guard = await guardFor(sessionOf({ role: 'PLATFORM_ADMIN', platformDesk: desk }));
      for (const handler of HANDLERS) {
        expect(() => guard.canActivate(contextFor(handler)), `${desk} ${handler}`).toThrow();
      }
    }
  });

  it('refuses a customer and a shop OWNER', async () => {
    for (const session of [
      sessionOf({ role: 'CUSTOMER' }),
      sessionOf({ role: 'VENDOR_ADMIN', activeVendorId: VENDOR_ID, activeVendorRole: 'OWNER' }),
    ]) {
      const guard = await guardFor(session);
      for (const handler of HANDLERS) {
        expect(() => guard.canActivate(contextFor(handler)), handler).toThrow();
      }
    }
  });

  it('refuses an anonymous request', async () => {
    const guard = await guardFor(undefined);
    expect(() => guard.canActivate(contextFor('getSummary'))).toThrow();
  });

  it('covers every route handler declared on the controller', () => {
    const declared = Object.getOwnPropertyNames(DisputesController.prototype).filter(
      (name) => name !== 'constructor',
    );
    expect([...declared].sort()).toEqual([...HANDLERS].sort());
  });
});
