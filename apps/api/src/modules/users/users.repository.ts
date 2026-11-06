import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, ilike, isNull, ne, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { sessions } from '@/core/database/schema/sessions.js';
import { users } from '@/core/database/schema/users.js';
import { vendorMemberships } from '@/core/database/schema/vendor-memberships.js';
import { vendors } from '@/core/database/schema/vendors.js';

import type { QueryAdminUsersDto } from './dto/index.js';
import { toUserRole, type AdminUserRow } from './user.mapper.js';
import type { AdminUserMembership } from './users.response.js';

/** What the write paths need to know about the target before touching it. */
export interface UserWriteTarget {
  id: string;
  role: AdminUserRow['role'];
  platformDesk: AdminUserRow['platformDesk'];
  vendorId: string | null;
  isActive: boolean;
  deletedAt: Date | null;
}

export interface UserAuditEntry {
  actorId: string;
  userId: string;
  action: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
}

/** `%` and `_` typed by an operator are text, not wildcards. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

const ROW_COLUMNS = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phoneNumber: users.phoneNumber,
  role: users.role,
  platformDesk: users.platformDesk,
  vendorId: users.vendorId,
  vendorName: vendors.name,
  isActive: users.isActive,
  isEmailVerified: users.isEmailVerified,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
  deletedAt: users.deletedAt,
};

function toRow(raw: {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  role: string;
  platformDesk: AdminUserRow['platformDesk'];
  vendorId: string | null;
  vendorName: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}): AdminUserRow {
  return { ...raw, role: toUserRole(raw.role) };
}

/**
 * Only `admin`-mode transactions reach this class (`users_access_policy`
 * grants any other mode no rows), and every select names its columns:
 * `passwordHash` is never read here.
 */
@Injectable()
export class UsersRepository {
  async findPage(
    query: QueryAdminUsersDto,
    tx: Tx,
  ): Promise<{ items: AdminUserRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [];
    if (query.role !== undefined) conditions.push(eq(users.role, query.role));
    if (query.isActive !== undefined) conditions.push(eq(users.isActive, query.isActive));
    if (query.isEmailVerified !== undefined) {
      conditions.push(eq(users.isEmailVerified, query.isEmailVerified));
    }
    if (query.vendorId !== undefined) conditions.push(eq(users.vendorId, query.vendorId));
    if (query.q !== undefined && query.q !== '') {
      const term = `%${escapeLike(query.q)}%`;
      conditions.push(or(ilike(users.email, term), ilike(users.fullName, term)));
    }
    const where = and(...conditions);

    const [totalRow] = await tx.select({ value: count() }).from(users).where(where);
    const rows = await tx
      .select(ROW_COLUMNS)
      .from(users)
      .leftJoin(vendors, eq(vendors.id, users.vendorId))
      .where(where)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { items: rows.map(toRow), total: totalRow?.value ?? 0 };
  }

  async findById(id: string, tx: Tx): Promise<AdminUserRow | undefined> {
    const rows = await tx
      .select(ROW_COLUMNS)
      .from(users)
      .leftJoin(vendors, eq(vendors.id, users.vendorId))
      .where(eq(users.id, id))
      .limit(1);

    const row = rows[0];
    return row === undefined ? undefined : toRow(row);
  }

  async findMemberships(userId: string, tx: Tx): Promise<AdminUserMembership[]> {
    return tx
      .select({
        vendorId: vendorMemberships.vendorId,
        vendorName: vendors.name,
        role: vendorMemberships.role,
        status: vendorMemberships.status,
      })
      .from(vendorMemberships)
      .innerJoin(vendors, eq(vendors.id, vendorMemberships.vendorId))
      .where(eq(vendorMemberships.userId, userId))
      .orderBy(vendorMemberships.createdAt);
  }

  /**
   * Locks the row so two admins demoting each other in parallel serialise and
   * the "last admin" count below is read after the first commit.
   */
  async lockTarget(id: string, tx: Tx): Promise<UserWriteTarget | undefined> {
    const rows = await tx
      .select({
        id: users.id,
        role: users.role,
        platformDesk: users.platformDesk,
        vendorId: users.vendorId,
        isActive: users.isActive,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1)
      .for('update');

    const row = rows[0];
    return row === undefined ? undefined : { ...row, role: toUserRole(row.role) };
  }

  /** Full platform admins (`platform_desk IS NULL`) still active, other than `exceptId`. */
  async countOtherActiveFullAdmins(exceptId: string, tx: Tx): Promise<number> {
    const [row] = await tx
      .select({ value: count() })
      .from(users)
      .where(
        and(
          eq(users.role, 'PLATFORM_ADMIN'),
          isNull(users.platformDesk),
          eq(users.isActive, true),
          isNull(users.deletedAt),
          ne(users.id, exceptId),
        ),
      );
    return row?.value ?? 0;
  }

  async setActive(id: string, isActive: boolean, tx: Tx): Promise<void> {
    await tx
      .update(users)
      .set({ isActive, updatedAt: sql`now()` })
      .where(eq(users.id, id));
  }

  /**
   * `role`, `vendor_id` and `platform_desk` move in one statement: both targets
   * require `vendor_id IS NULL` and a non-admin must not keep a desk
   * (`ck_users_vendor_role`, `ck_users_platform_desk_role`).
   */
  async setRole(
    id: string,
    role: AdminUserRow['role'],
    platformDesk: AdminUserRow['platformDesk'],
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(users)
      .set({ role, vendorId: null, platformDesk, updatedAt: sql`now()` })
      .where(eq(users.id, id));
  }

  /** Caller has checked the row is a `PLATFORM_ADMIN` (`ck_users_platform_desk_role`). */
  async setDesk(id: string, platformDesk: AdminUserRow['platformDesk'], tx: Tx): Promise<void> {
    await tx
      .update(users)
      .set({ platformDesk, updatedAt: sql`now()` })
      .where(eq(users.id, id));
  }

  /** Same statement `AuthRepository.revokeAllForUser` runs, inside the caller's transaction. */
  async revokeSessions(userId: string, tx: Tx): Promise<void> {
    await tx
      .update(sessions)
      .set({ revokedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  async findPhone(id: string, tx: Tx): Promise<string | null> {
    const rows = await tx
      .select({ phoneNumber: users.phoneNumber })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return rows[0]?.phoneNumber ?? null;
  }

  async findEmail(id: string, tx: Tx): Promise<string | undefined> {
    const rows = await tx
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return rows[0]?.email;
  }

  /** In the caller's transaction: the log row and the change commit or roll back together. */
  async audit(entry: UserAuditEntry, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId: entry.actorId,
      action: entry.action,
      resourceType: 'User',
      resourceId: entry.userId,
      beforeState: entry.beforeState,
      afterState: entry.afterState,
    });
  }
}
