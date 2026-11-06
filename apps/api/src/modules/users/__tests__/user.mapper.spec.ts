import { describe, expect, it } from 'vitest';

import {
  maskPhone,
  toAdminUserDetail,
  toAdminUserSummary,
  toUserRole,
} from '@/modules/users/user.mapper.js';
import type { AdminUserRow } from '@/modules/users/user.mapper.js';

const ROW: AdminUserRow = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'nguoi@example.test',
  fullName: 'Nguyễn Văn A',
  phoneNumber: '0901234567',
  role: 'CUSTOMER',
  platformDesk: null,
  vendorId: null,
  vendorName: null,
  isActive: true,
  isEmailVerified: true,
  createdAt: new Date('2026-11-01T03:00:00.000Z'),
  updatedAt: new Date('2026-11-02T03:00:00.000Z'),
  deletedAt: null,
};

describe('maskPhone', () => {
  it('keeps the first three and last two characters', () => {
    expect(maskPhone('0901234567')).toBe('090•••••67');
  });

  it('masks a short value completely and passes null through', () => {
    expect(maskPhone('12345')).toBe('•••');
    expect(maskPhone(null)).toBeNull();
  });
});

describe('toAdminUserSummary', () => {
  it('lists exactly the whitelisted keys and never a password hash', () => {
    // The row type has no hash, so spread a hostile object in at runtime to prove
    // the mapper copies field by field instead of passing the row through.
    const hostile = { ...ROW, passwordHash: '$argon2id$secret' };
    const summary = toAdminUserSummary(hostile);

    expect(Object.keys(summary).sort()).toEqual(
      [
        'createdAt',
        'deletedAt',
        'email',
        'fullName',
        'id',
        'isActive',
        'isEmailVerified',
        'phoneMasked',
        'platformDesk',
        'role',
        'vendorId',
        'vendorName',
      ].sort(),
    );
    expect(JSON.stringify(summary)).not.toContain('argon2');
  });

  it('never carries the raw phone number', () => {
    const summary = toAdminUserSummary(ROW);

    expect(summary.phoneMasked).not.toBe(ROW.phoneNumber);
    expect(JSON.stringify(summary)).not.toContain('0901234567');
  });

  it('maps absent optionals to null, not undefined, and dates to ISO strings', () => {
    const summary = toAdminUserSummary(ROW);

    expect(summary.vendorId).toBeNull();
    expect(summary.platformDesk).toBeNull();
    expect(summary.deletedAt).toBeNull();
    expect(summary.createdAt).toBe('2026-11-01T03:00:00.000Z');
  });

  it('shows the desk of a staff member', () => {
    const summary = toAdminUserSummary({ ...ROW, role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' });

    expect(summary.platformDesk).toBe('FINANCE');
  });
});

describe('toAdminUserDetail', () => {
  it('adds updatedAt and memberships to the summary', () => {
    const detail = toAdminUserDetail(ROW, [
      { vendorId: ROW.id, vendorName: 'HTX A', role: 'OWNER', status: 'ACTIVE' },
    ]);

    expect(detail.updatedAt).toBe('2026-11-02T03:00:00.000Z');
    expect(detail.memberships).toHaveLength(1);
  });
});

describe('toUserRole', () => {
  it('rejects a value outside the role set', () => {
    expect(() => toUserRole('ROOT')).toThrow();
    expect(toUserRole('CUSTOMER')).toBe('CUSTOMER');
  });
});
