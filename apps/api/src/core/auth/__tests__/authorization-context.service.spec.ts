import { describe, expect, it, vi } from 'vitest';

import type { PlatformDesk } from '@repo/shared-types';

import { AuthorizationContextService } from '@/core/auth/authorization-context.service.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { accessContextFor } from '@/core/guards/jwt-auth.guard.js';

/** A query chain that ends in `limit()` and resolves to the given rows. */
function fakeTx(rows: unknown[]) {
  const chain = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    limit: () => Promise.resolve(rows),
  };
  return chain;
}

function serviceReturning(platformDesk: PlatformDesk | null) {
  const runAsAdmin = vi.fn((_reason: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn(fakeTx([{ platformDesk }])),
  );
  const tx = { runAsAdmin } as unknown as TransactionManager;
  return { service: new AuthorizationContextService(tx), runAsAdmin };
}

describe('AuthorizationContextService — platform desk (DR-0043)', () => {
  it('reads no desk for the full admin and keeps them a customer', async () => {
    const { service, runAsAdmin } = serviceReturning(null);

    const context = await service.resolveUserContext('admin-1', 'PLATFORM_ADMIN');

    expect(context).toEqual({ id: 'admin-1', role: 'PLATFORM_ADMIN', isCustomer: true });
    expect(runAsAdmin).toHaveBeenCalledWith(
      'platform-admin:admin-1:resolve-desk',
      expect.any(Function),
    );
  });

  it('carries the desk and drops the customer flag for desk staff', async () => {
    const { service } = serviceReturning('FINANCE');

    const context = await service.resolveUserContext('staff-1', 'PLATFORM_ADMIN');

    expect(context).toEqual({
      id: 'staff-1',
      role: 'PLATFORM_ADMIN',
      isCustomer: false,
      platformDesk: 'FINANCE',
    });
  });
});

describe('accessContextFor — platform desk', () => {
  const payload = {
    sub: 'staff-1',
    email: 's@example.com',
    role: 'PLATFORM_ADMIN',
    jti: 'j',
  } as const;

  it('keeps admin mode and names the desk in the audit reason', () => {
    expect(
      accessContextFor(payload, { id: 'staff-1', role: 'PLATFORM_ADMIN', platformDesk: 'DISPUTE' }),
    ).toEqual({ accessMode: 'admin', reason: 'platform-admin:DISPUTE:staff-1' });
  });

  it('keeps the old reason for the full admin', () => {
    expect(accessContextFor(payload, { id: 'staff-1', role: 'PLATFORM_ADMIN' })).toEqual({
      accessMode: 'admin',
      reason: 'platform-admin:staff-1',
    });
  });
});
