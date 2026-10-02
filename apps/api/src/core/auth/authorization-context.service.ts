import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import type { UserContext, VendorMembershipSummary } from '@repo/shared-types';

import { vendorMemberships } from '@/core/database/schema/vendor-memberships.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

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
      return {
        id: userId,
        role: 'PLATFORM_ADMIN',
        isCustomer: true,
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

    if (requestedVendorId) {
      const matched = summaries.find((m) => m.vendorId === requestedVendorId);
      if (matched) {
        activeVendorId = matched.vendorId;
        activeVendorRole = matched.role;
      }
    } else if (summaries.length === 1) {
      const membership = summaries[0];
      if (membership) {
        activeVendorId = membership.vendorId;
        activeVendorRole = membership.role;
      }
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
}
