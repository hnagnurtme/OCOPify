import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import type { PlatformDesk, UserContext, VendorMembershipSummary } from '@repo/shared-types';

import { users } from '@/core/database/schema/users.js';
import { vendorMemberships } from '@/core/database/schema/vendor-memberships.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

/** Thứ tự chọn membership khi client không chỉ định gian hàng nào. */
const MEMBERSHIP_PRIORITY: Record<VendorMembershipSummary['role'], number> = {
  OWNER: 0,
  ADMIN: 1,
  STAFF: 2,
};

// Service tính toán quyền của user tại thời điểm gửi Request
@Injectable()
export class AuthorizationContextService {
  constructor(@Inject(TransactionManager) private readonly tx: TransactionManager) {}

  async resolveUserContext(
    userId: string,
    role: UserContext['role'],
    requestedVendorId?: string,
  ): Promise<UserContext> {
    if (role === 'PLATFORM_ADMIN') {
      const platformDesk = await this.readPlatformDesk(userId);
      return {
        id: userId,
        role: 'PLATFORM_ADMIN',
        // Desk staff do not shop and do not apply for a gian hàng (DR-0043).
        isCustomer: platformDesk === undefined,
        ...(platformDesk === undefined ? {} : { platformDesk }),
      };
    }

    // Lấy toàn bộ active memberships của user
    const memberships = await this.tx.runAsCustomer(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(vendorMemberships)
        .where(and(eq(vendorMemberships.userId, userId), eq(vendorMemberships.status, 'ACTIVE')));
      return rows;
    });

    const summaries: VendorMembershipSummary[] = memberships.map((m) => ({
      vendorId: m.vendorId,
      role: m.role,
      status: m.status,
    }));

    let activeVendorId: string | undefined;
    let activeVendorRole: 'OWNER' | 'ADMIN' | 'STAFF' | undefined;

    /*
     * Không có vendor nào được yêu cầu thì chọn membership mạnh nhất, không bỏ
     * trống: trước đây hai membership ACTIVE làm `activeVendorId` thành
     * undefined, nên CASL không mở gian hàng nào và người dùng bị đẩy về `/`.
     * Khi muốn gian hàng khác, client gửi `requestedVendorId`.
     */
    const selected = requestedVendorId
      ? summaries.find((m) => m.vendorId === requestedVendorId)
      : [...summaries].sort((a, b) => MEMBERSHIP_PRIORITY[a.role] - MEMBERSHIP_PRIORITY[b.role])[0];

    if (selected) {
      activeVendorId = selected.vendorId;
      activeVendorRole = selected.role;
    }

    return {
      id: userId,
      role,
      isCustomer: true,
      activeVendorId,
      activeVendorRole,
      memberships: summaries,
    };
  }

  /**
   * Read on every request rather than carried in the access token, so moving
   * someone to another desk (or off one) takes effect on their next call
   * instead of when the token expires (plan/10 Q55).
   *
   * `users` is visible only in admin mode, and the signed token has already
   * proven this caller is a `PLATFORM_ADMIN`, so reading their own row there
   * opens nothing they could not already see.
   */
  private async readPlatformDesk(userId: string): Promise<PlatformDesk | undefined> {
    const [row] = await this.tx.runAsAdmin(`platform-admin:${userId}:resolve-desk`, (tx) =>
      tx
        .select({ platformDesk: users.platformDesk })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
    );
    return row?.platformDesk ?? undefined;
  }
}
