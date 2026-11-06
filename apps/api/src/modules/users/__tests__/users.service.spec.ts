import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { ResourceNotFoundError } from '@/core/errors/app.error.js';
import type { AuthService } from '@/modules/auth/index.js';
import { UpdateUserDeskSchema } from '@/modules/users/dto/update-user-desk.dto.js';
import { UpdateUserRoleSchema } from '@/modules/users/dto/update-user-role.dto.js';
import {
  LastPlatformAdminError,
  UserDeskTargetError,
  UserRoleTransitionError,
  UserSelfActionError,
} from '@/modules/users/errors/user.errors.js';
import { isAllowedRoleTransition } from '@/modules/users/user-rules.js';
import type { AdminUserRow } from '@/modules/users/user.mapper.js';
import type { UsersRepository, UserWriteTarget } from '@/modules/users/users.repository.js';
import { UsersService } from '@/modules/users/users.service.js';

const ACTOR = '11111111-1111-4111-8111-111111111111';
const TARGET = '22222222-2222-4222-8222-222222222222';
const dummyTx = {} as unknown as Tx;

function target(overrides: Partial<UserWriteTarget> = {}): UserWriteTarget {
  return {
    id: TARGET,
    role: 'CUSTOMER',
    platformDesk: null,
    vendorId: null,
    isActive: true,
    deletedAt: null,
    ...overrides,
  };
}

function row(overrides: Partial<AdminUserRow> = {}): AdminUserRow {
  return {
    id: TARGET,
    email: 'nguoi@example.test',
    fullName: 'Nguyễn Văn A',
    phoneNumber: null,
    role: 'CUSTOMER',
    platformDesk: null,
    vendorId: null,
    vendorName: null,
    isActive: true,
    isEmailVerified: true,
    createdAt: new Date('2026-11-01T03:00:00.000Z'),
    updatedAt: new Date('2026-11-01T03:00:00.000Z'),
    deletedAt: null,
    ...overrides,
  };
}

interface Harness {
  service: UsersService;
  repo: {
    [K in keyof UsersRepository]: ReturnType<typeof vi.fn>;
  };
  auth: { forgotPassword: ReturnType<typeof vi.fn> };
  reasons: string[];
}

function build(): Harness {
  const repo = {
    findPage: vi.fn(),
    findById: vi.fn().mockResolvedValue(row()),
    findMemberships: vi.fn().mockResolvedValue([]),
    lockTarget: vi.fn().mockResolvedValue(target()),
    countOtherActiveFullAdmins: vi.fn().mockResolvedValue(1),
    setActive: vi.fn().mockResolvedValue(undefined),
    setRole: vi.fn().mockResolvedValue(undefined),
    setDesk: vi.fn().mockResolvedValue(undefined),
    revokeSessions: vi.fn().mockResolvedValue(undefined),
    findPhone: vi.fn().mockResolvedValue('0901234567'),
    findEmail: vi.fn().mockResolvedValue('nguoi@example.test'),
    audit: vi.fn().mockResolvedValue(undefined),
  };
  const auth = { forgotPassword: vi.fn().mockResolvedValue(undefined) };
  const reasons: string[] = [];
  const txManager = {
    runAsAdmin: vi.fn(async (reason: string, fn: (tx: Tx) => Promise<unknown>) => {
      reasons.push(reason);
      return fn(dummyTx);
    }),
  };

  const service = new UsersService(
    repo as unknown as UsersRepository,
    txManager as unknown as TransactionManager,
    auth as unknown as AuthService,
  );

  return { service, repo, auth, reasons };
}

describe('isAllowedRoleTransition', () => {
  it('allows only CUSTOMER <-> PLATFORM_ADMIN', () => {
    expect(isAllowedRoleTransition('CUSTOMER', 'PLATFORM_ADMIN')).toBe(true);
    expect(isAllowedRoleTransition('PLATFORM_ADMIN', 'CUSTOMER')).toBe(true);
    expect(isAllowedRoleTransition('CUSTOMER', 'VENDOR_ADMIN')).toBe(false);
    expect(isAllowedRoleTransition('VENDOR_STAFF', 'CUSTOMER')).toBe(false);
    expect(isAllowedRoleTransition('VENDOR_ADMIN', 'PLATFORM_ADMIN')).toBe(false);
    expect(isAllowedRoleTransition('CUSTOMER', 'CUSTOMER')).toBe(false);
  });
});

describe('UsersService.updateStatus', () => {
  let h: Harness;
  beforeEach(() => {
    h = build();
  });

  it('deactivates, revokes every session and writes one audit row with only the changed column', async () => {
    await h.service.updateStatus(TARGET, ACTOR, { isActive: false, reason: 'Gian lận đơn hàng' });

    expect(h.repo.setActive).toHaveBeenCalledWith(TARGET, false, dummyTx);
    expect(h.repo.revokeSessions).toHaveBeenCalledWith(TARGET, dummyTx);
    expect(h.repo.audit).toHaveBeenCalledTimes(1);

    const entry = h.repo.audit.mock.calls[0]?.[0] as {
      action: string;
      beforeState: Record<string, unknown>;
      afterState: Record<string, unknown>;
    };
    expect(entry.action).toBe('USER_STATUS_UPDATED');
    expect(Object.keys(entry.beforeState)).toEqual(['isActive']);
    expect(Object.keys(entry.afterState).sort()).toEqual(['isActive', 'reason']);
    expect(JSON.stringify(entry)).not.toContain('@');
  });

  it('re-activating does not revoke sessions', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ isActive: false }));

    await h.service.updateStatus(TARGET, ACTOR, { isActive: true, reason: 'Đã xác minh lại' });

    expect(h.repo.setActive).toHaveBeenCalledWith(TARGET, true, dummyTx);
    expect(h.repo.revokeSessions).not.toHaveBeenCalled();
  });

  it('writes nothing when the state is already the requested one', async () => {
    await h.service.updateStatus(TARGET, ACTOR, { isActive: true, reason: 'Không đổi gì' });

    expect(h.repo.setActive).not.toHaveBeenCalled();
    expect(h.repo.audit).not.toHaveBeenCalled();
  });

  it('refuses to deactivate oneself', async () => {
    await expect(
      h.service.updateStatus(ACTOR, ACTOR, { isActive: false, reason: 'Tự khoá mình' }),
    ).rejects.toBeInstanceOf(UserSelfActionError);
    expect(h.repo.setActive).not.toHaveBeenCalled();
  });

  it('refuses to deactivate the last active full admin', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ role: 'PLATFORM_ADMIN' }));
    h.repo.countOtherActiveFullAdmins.mockResolvedValue(0);

    await expect(
      h.service.updateStatus(TARGET, ACTOR, { isActive: false, reason: 'Nghỉ việc' }),
    ).rejects.toBeInstanceOf(LastPlatformAdminError);
    expect(h.repo.revokeSessions).not.toHaveBeenCalled();
  });

  it('lets a desk staff member be deactivated without counting admins', async () => {
    h.repo.lockTarget.mockResolvedValue(
      target({ role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' }),
    );
    h.repo.countOtherActiveFullAdmins.mockResolvedValue(0);

    await h.service.updateStatus(TARGET, ACTOR, { isActive: false, reason: 'Nghỉ việc' });

    expect(h.repo.setActive).toHaveBeenCalled();
    expect(h.repo.countOtherActiveFullAdmins).not.toHaveBeenCalled();
  });

  it('answers 404 for a soft-deleted or missing user', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ deletedAt: new Date() }));
    await expect(
      h.service.updateStatus(TARGET, ACTOR, { isActive: false, reason: 'Đã xoá rồi' }),
    ).rejects.toBeInstanceOf(ResourceNotFoundError);

    h.repo.lockTarget.mockResolvedValue(undefined);
    await expect(
      h.service.updateStatus(TARGET, ACTOR, { isActive: false, reason: 'Không tồn tại' }),
    ).rejects.toBeInstanceOf(ResourceNotFoundError);
  });
});

describe('UsersService.updateRole', () => {
  let h: Harness;
  beforeEach(() => {
    h = build();
  });

  it('promotes a customer, revokes sessions and audits role, vendorId and desk', async () => {
    await h.service.updateRole(TARGET, ACTOR, {
      role: 'PLATFORM_ADMIN',
      platformDesk: null,
      reason: 'Bổ nhiệm',
    });

    expect(h.repo.setRole).toHaveBeenCalledWith(TARGET, 'PLATFORM_ADMIN', null, dummyTx);
    expect(h.repo.revokeSessions).toHaveBeenCalledWith(TARGET, dummyTx);

    const entry = h.repo.audit.mock.calls[0]?.[0] as {
      action: string;
      beforeState: Record<string, unknown>;
      afterState: Record<string, unknown>;
    };
    expect(entry.action).toBe('USER_ROLE_UPDATED');
    expect(Object.keys(entry.beforeState).sort()).toEqual(['platformDesk', 'role', 'vendorId']);
    expect(entry.afterState).toMatchObject({
      role: 'PLATFORM_ADMIN',
      vendorId: null,
      platformDesk: null,
    });
  });

  it('promotes onto a chosen desk and audits it', async () => {
    await h.service.updateRole(TARGET, ACTOR, {
      role: 'PLATFORM_ADMIN',
      platformDesk: 'FINANCE',
      reason: 'Bổ nhiệm kế toán',
    });

    expect(h.repo.setRole).toHaveBeenCalledWith(TARGET, 'PLATFORM_ADMIN', 'FINANCE', dummyTx);
    const entry = h.repo.audit.mock.calls[0]?.[0] as { afterState: Record<string, unknown> };
    expect(entry.afterState).toMatchObject({ platformDesk: 'FINANCE' });
  });

  it('demotion clears the desk and audits the old one', async () => {
    h.repo.lockTarget.mockResolvedValue(
      target({ role: 'PLATFORM_ADMIN', platformDesk: 'DISPUTE' }),
    );

    await h.service.updateRole(TARGET, ACTOR, { role: 'CUSTOMER', reason: 'Nghỉ việc' });

    expect(h.repo.setRole).toHaveBeenCalledWith(TARGET, 'CUSTOMER', null, dummyTx);
    const entry = h.repo.audit.mock.calls[0]?.[0] as {
      beforeState: Record<string, unknown>;
      afterState: Record<string, unknown>;
    };
    expect(entry.beforeState).toMatchObject({ platformDesk: 'DISPUTE' });
    expect(entry.afterState).toMatchObject({ platformDesk: null });
  });

  it('refuses a move out of a vendor role with a validation error, not a DB error', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ role: 'VENDOR_ADMIN', vendorId: 'v-1' }));

    await expect(
      h.service.updateRole(TARGET, ACTOR, { role: 'CUSTOMER', reason: 'Thử đổi' }),
    ).rejects.toBeInstanceOf(UserRoleTransitionError);
    expect(h.repo.setRole).not.toHaveBeenCalled();
  });

  it('refuses a no-op role change', async () => {
    await expect(
      h.service.updateRole(TARGET, ACTOR, { role: 'CUSTOMER', reason: 'Không đổi' }),
    ).rejects.toBeInstanceOf(UserRoleTransitionError);
  });

  it('refuses to change its own role', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ id: ACTOR, role: 'PLATFORM_ADMIN' }));

    await expect(
      h.service.updateRole(ACTOR, ACTOR, { role: 'CUSTOMER', reason: 'Tự hạ vai trò' }),
    ).rejects.toBeInstanceOf(UserSelfActionError);
  });

  it('refuses to demote the last full admin', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ role: 'PLATFORM_ADMIN' }));
    h.repo.countOtherActiveFullAdmins.mockResolvedValue(0);

    await expect(
      h.service.updateRole(TARGET, ACTOR, { role: 'CUSTOMER', reason: 'Hạ vai trò' }),
    ).rejects.toBeInstanceOf(LastPlatformAdminError);
    expect(h.repo.setRole).not.toHaveBeenCalled();
  });
});

describe('UpdateUserRoleSchema', () => {
  it('requires platformDesk when promoting, accepting null as the full admin', () => {
    const base = { role: 'PLATFORM_ADMIN', reason: 'Bổ nhiệm' };
    expect(UpdateUserRoleSchema.safeParse(base).success).toBe(false);
    expect(UpdateUserRoleSchema.safeParse({ ...base, platformDesk: null }).success).toBe(true);
    expect(UpdateUserRoleSchema.safeParse({ ...base, platformDesk: 'FINANCE' }).success).toBe(true);
    expect(UpdateUserRoleSchema.safeParse({ ...base, platformDesk: 'SALES' }).success).toBe(false);
  });

  it('refuses a desk when demoting but accepts it omitted or null', () => {
    const base = { role: 'CUSTOMER', reason: 'Nghỉ việc' };
    expect(UpdateUserRoleSchema.safeParse(base).success).toBe(true);
    expect(UpdateUserRoleSchema.safeParse({ ...base, platformDesk: null }).success).toBe(true);
    expect(UpdateUserRoleSchema.safeParse({ ...base, platformDesk: 'FINANCE' }).success).toBe(
      false,
    );
  });
});

describe('UpdateUserDeskSchema', () => {
  it('requires platformDesk (null allowed) and a reason', () => {
    expect(UpdateUserDeskSchema.safeParse({ reason: 'Đổi bàn' }).success).toBe(false);
    expect(UpdateUserDeskSchema.safeParse({ platformDesk: null, reason: 'Đổi bàn' }).success).toBe(
      true,
    );
    expect(UpdateUserDeskSchema.safeParse({ platformDesk: 'DISPUTE', reason: 'ab' }).success).toBe(
      false,
    );
  });
});

describe('UsersService.updateDesk', () => {
  let h: Harness;
  beforeEach(() => {
    h = build();
    h.repo.lockTarget.mockResolvedValue(
      target({ role: 'PLATFORM_ADMIN', platformDesk: 'COMPLIANCE' }),
    );
  });

  it('moves the desk, revokes sessions and audits before/after with the reason', async () => {
    await h.service.updateDesk(TARGET, ACTOR, { platformDesk: 'FINANCE', reason: 'Luân chuyển' });

    expect(h.reasons).toEqual(['admin-users:update-desk']);
    expect(h.repo.setDesk).toHaveBeenCalledWith(TARGET, 'FINANCE', dummyTx);
    expect(h.repo.revokeSessions).toHaveBeenCalledWith(TARGET, dummyTx);
    expect(h.repo.audit).toHaveBeenCalledTimes(1);
    expect(h.repo.audit.mock.calls[0]?.[0]).toEqual({
      actorId: ACTOR,
      userId: TARGET,
      action: 'USER_DESK_UPDATED',
      beforeState: { platformDesk: 'COMPLIANCE' },
      afterState: { platformDesk: 'FINANCE', reason: 'Luân chuyển' },
    });
  });

  it('may promote a desk staff member to full admin without counting admins', async () => {
    await h.service.updateDesk(TARGET, ACTOR, { platformDesk: null, reason: 'Lên quản trị' });

    expect(h.repo.setDesk).toHaveBeenCalledWith(TARGET, null, dummyTx);
    expect(h.repo.countOtherActiveFullAdmins).not.toHaveBeenCalled();
  });

  it('writes nothing when the desk is already the requested one', async () => {
    await h.service.updateDesk(TARGET, ACTOR, { platformDesk: 'COMPLIANCE', reason: 'Không đổi' });

    expect(h.repo.setDesk).not.toHaveBeenCalled();
    expect(h.repo.revokeSessions).not.toHaveBeenCalled();
    expect(h.repo.audit).not.toHaveBeenCalled();
  });

  it('refuses a target that is not a platform admin with 422', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ role: 'CUSTOMER' }));

    await expect(
      h.service.updateDesk(TARGET, ACTOR, { platformDesk: 'FINANCE', reason: 'Gán bàn' }),
    ).rejects.toBeInstanceOf(UserDeskTargetError);
    expect(h.repo.setDesk).not.toHaveBeenCalled();
  });

  it('refuses to change its own desk', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ id: ACTOR, role: 'PLATFORM_ADMIN' }));

    await expect(
      h.service.updateDesk(ACTOR, ACTOR, { platformDesk: 'FINANCE', reason: 'Tự đổi bàn' }),
    ).rejects.toBeInstanceOf(UserSelfActionError);
  });

  it('refuses to move the last active full admin onto a desk', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ role: 'PLATFORM_ADMIN', platformDesk: null }));
    h.repo.countOtherActiveFullAdmins.mockResolvedValue(0);

    await expect(
      h.service.updateDesk(TARGET, ACTOR, { platformDesk: 'FINANCE', reason: 'Chuyển bàn' }),
    ).rejects.toBeInstanceOf(LastPlatformAdminError);
    expect(h.repo.setDesk).not.toHaveBeenCalled();
    expect(h.repo.revokeSessions).not.toHaveBeenCalled();
  });

  it('answers 404 for a soft-deleted user', async () => {
    h.repo.lockTarget.mockResolvedValue(target({ role: 'PLATFORM_ADMIN', deletedAt: new Date() }));

    await expect(
      h.service.updateDesk(TARGET, ACTOR, { platformDesk: 'FINANCE', reason: 'Đã xoá rồi' }),
    ).rejects.toBeInstanceOf(ResourceNotFoundError);
  });
});

describe('UsersService.revealPhone', () => {
  it('returns the number and audits without it', async () => {
    const h = build();

    const result = await h.service.revealPhone(TARGET, ACTOR);

    expect(result).toEqual({ phoneNumber: '0901234567' });
    const entry = h.repo.audit.mock.calls[0]?.[0] as {
      action: string;
      beforeState: unknown;
      afterState: unknown;
    };
    expect(entry.action).toBe('USER_PHONE_REVEALED');
    expect(entry.beforeState).toBeNull();
    expect(entry.afterState).toBeNull();
    expect(JSON.stringify(entry)).not.toContain('0901234567');
  });
});

describe('UsersService.triggerPasswordReset', () => {
  it('audits, then runs the forgot-password flow with the user email', async () => {
    const h = build();

    await h.service.triggerPasswordReset(TARGET, ACTOR);

    expect(h.repo.audit).toHaveBeenCalledTimes(1);
    expect(h.auth.forgotPassword).toHaveBeenCalledWith({ email: 'nguoi@example.test' });
  });

  it('does not send anything for a missing user', async () => {
    const h = build();
    h.repo.lockTarget.mockResolvedValue(undefined);

    await expect(h.service.triggerPasswordReset(TARGET, ACTOR)).rejects.toBeInstanceOf(
      ResourceNotFoundError,
    );
    expect(h.auth.forgotPassword).not.toHaveBeenCalled();
  });
});

describe('UsersService reasons', () => {
  it('opens every transaction with a named reason, never a user id', async () => {
    const h = build();
    h.repo.findPage.mockResolvedValue({ items: [row()], total: 1 });

    await h.service.list({ page: 1, limit: 20 });
    await h.service.getById(TARGET);

    expect(h.reasons).toEqual(['admin-users:list', 'admin-users:detail']);
  });
});
