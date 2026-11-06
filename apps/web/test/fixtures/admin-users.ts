import type { components } from '@repo/api-contract';

export type WireUser = components['schemas']['AdminUserDetailResponseDto']['data'];

export const USER_A = '11111111-1111-4111-8111-111111111111';
export const USER_B = '22222222-2222-4222-8222-222222222222';
export const ADMIN_SELF = '99999999-9999-4999-8999-999999999999';

/** A wire-shaped user as `GET /admin/users/:id` returns it: the phone is already masked. */
export function makeWireUser(overrides: Partial<WireUser> = {}): WireUser {
  return {
    id: USER_A,
    email: 'nguyen.van.a@example.test',
    fullName: 'Nguyễn Văn A',
    phoneMasked: '090•••••67',
    role: 'CUSTOMER',
    platformDesk: null,
    vendorId: null,
    vendorName: null,
    isActive: true,
    isEmailVerified: true,
    createdAt: '2026-10-01T03:00:00.000Z',
    deletedAt: null,
    updatedAt: '2026-10-02T03:00:00.000Z',
    memberships: [],
    ...overrides,
  };
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
