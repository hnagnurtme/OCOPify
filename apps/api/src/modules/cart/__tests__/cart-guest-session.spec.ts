import { createHash, randomUUID } from 'node:crypto';

import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { BrowsingSessionsService } from '@/modules/browsing-sessions/index.js';
import { parseCartGuestIdentity } from '@/modules/cart/cart-guest-session.js';
import { CartRepository } from '@/modules/cart/cart.repository.js';
import { CartService } from '@/modules/cart/cart.service.js';

describe('Cart guest identity', () => {
  it('validates and normalizes UUID, keeping header ahead of web cookie', () => {
    const id = randomUUID();
    expect(parseCartGuestIdentity(id.toUpperCase(), 'web-cookie')).toEqual({ headerSessionId: id });
    expect(parseCartGuestIdentity(undefined, 'web-cookie')).toEqual({ cookieToken: 'web-cookie' });
    expect(() => parseCartGuestIdentity('not-uuid', undefined)).toThrow();
    expect(() => parseCartGuestIdentity(`${id},${id}`, undefined)).toThrow();
    expect(parseCartGuestIdentity(undefined, undefined)).toEqual({});
  });

  it('uses a stable namespaced hash for the guest and prioritizes authenticated ownership', async () => {
    const id = randomUUID();
    const userId = randomUUID();
    const guestCart = { id: randomUUID() };
    const userCart = { id: randomUUID() };
    const repository = {
      findOrCreateHeaderCart: vi.fn().mockResolvedValue(guestCart),
      findCartByUserId: vi.fn().mockResolvedValue(userCart),
    };
    const sessions = { resolveOrCreateSession: vi.fn(), findActiveSession: vi.fn() };
    const fakeTx = {};
    const module = await Test.createTestingModule({
      providers: [
        CartService,
        { provide: CartRepository, useValue: repository },
        { provide: BrowsingSessionsService, useValue: sessions },
        {
          provide: TransactionManager,
          useValue: {
            run: vi.fn(async (_context: unknown, callback: (tx: Tx) => Promise<unknown>) =>
              callback(fakeTx as Tx),
            ),
          },
        },
      ],
    }).compile();
    const service = module.get(CartService);
    expect(await service.getOrCreateCart(undefined, { headerSessionId: id })).toEqual({
      cart: guestCart,
    });
    expect(await service.getOrCreateCart(undefined, { headerSessionId: id })).toEqual({
      cart: guestCart,
    });
    const hash = createHash('sha256').update(`mobile-cart:${id}`).digest('hex');
    expect(repository.findOrCreateHeaderCart).toHaveBeenNthCalledWith(1, fakeTx, hash);
    expect(repository.findOrCreateHeaderCart).toHaveBeenNthCalledWith(2, fakeTx, hash);
    const actor: AuthContext = {
      id: userId,
      role: 'CUSTOMER',
      vendorId: null,
      jti: randomUUID(),
      email: 'customer@example.test',
    };
    expect(await service.getOrCreateCart(actor, { headerSessionId: id })).toEqual({
      cart: userCart,
    });
    expect(repository.findOrCreateHeaderCart).toHaveBeenCalledTimes(2);
    expect(sessions.resolveOrCreateSession).not.toHaveBeenCalled();
    await module.close();
  });
});
