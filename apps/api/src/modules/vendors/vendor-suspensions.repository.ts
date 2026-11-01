import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import {
  userNotifications,
  type NewUserNotification,
} from '@/core/database/schema/user-notifications.js';
import { users } from '@/core/database/schema/users.js';
import { vendorMemberships } from '@/core/database/schema/vendor-memberships.js';
import {
  vendorSuspensions,
  type VendorSuspension,
} from '@/core/database/schema/vendor-suspensions.js';
import { vendors } from '@/core/database/schema/vendors.js';

export interface LockedVendor {
  id: string;
  name: string;
  displayName: string | null;
  operationalStatus: 'ONBOARDING' | 'READY_FOR_SALE' | 'OFFLINE';
}

export interface VendorOwnerContact {
  userId: string;
  email: string;
  fullName: string;
}

/**
 * Every statement of the shop suspension (plan/09 Q32). A file of its own,
 * not more queries in `vendors.repository.ts`, which belongs to the `contract`
 * lane (plan/09 §5). Runs only inside `txManager.runAsAdmin`: the RLS policy
 * of `vendor_suspensions` has no other branch.
 *
 * Both time comparisons — the seven-day floor on create and the "not before
 * `min_lifted_at`" check on lift — use the database clock, the same clock the
 * table's CHECK constraints read, so an app server running a few seconds
 * behind cannot write a row the constraint then rejects.
 */
@Injectable()
export class VendorSuspensionsRepository {
  /** Locks the shop row; serialises two admins suspending the same shop. */
  async lockVendor(vendorId: string, tx: Tx): Promise<LockedVendor | undefined> {
    const rows = await tx
      .select({
        id: vendors.id,
        name: vendors.name,
        displayName: vendors.displayName,
        operationalStatus: vendors.operationalStatus,
      })
      .from(vendors)
      .where(and(eq(vendors.id, vendorId), isNull(vendors.deletedAt)))
      .for('update');
    return rows[0];
  }

  async findOpen(vendorId: string, tx: Tx): Promise<VendorSuspension | undefined> {
    const rows = await tx
      .select()
      .from(vendorSuspensions)
      .where(and(eq(vendorSuspensions.vendorId, vendorId), isNull(vendorSuspensions.liftedAt)))
      .limit(1);
    return rows[0];
  }

  async create(
    input: { vendorId: string; reason: string; createdByUserId: string },
    tx: Tx,
  ): Promise<VendorSuspension> {
    const [row] = await tx
      .insert(vendorSuspensions)
      .values({
        vendorId: input.vendorId,
        reason: input.reason,
        source: 'MANUAL',
        startsAt: sql`now()`,
        minLiftedAt: sql`now() + interval '7 days'`,
        createdByUserId: input.createdByUserId,
      })
      .returning();
    if (!row) throw new Error('vendor_suspensions insert returned no row');
    return row;
  }

  /** Hides every product: `catalog_product_is_public` requires `READY_FOR_SALE`. */
  async setOffline(vendorId: string, tx: Tx): Promise<void> {
    await tx
      .update(vendors)
      .set({ operationalStatus: 'OFFLINE', updatedAt: sql`now()` })
      .where(eq(vendors.id, vendorId));
  }

  /**
   * Closes the suspension only when the floor has passed. `undefined` means it
   * has not — the caller already holds the open row, so that is the one reason.
   */
  async liftIfDue(
    suspensionId: string,
    input: { liftedByUserId: string; note: string | null },
    tx: Tx,
  ): Promise<VendorSuspension | undefined> {
    const rows = await tx
      .update(vendorSuspensions)
      .set({
        liftedAt: sql`now()`,
        liftedByUserId: input.liftedByUserId,
        liftNote: input.note,
      })
      .where(
        and(
          eq(vendorSuspensions.id, suspensionId),
          isNull(vendorSuspensions.liftedAt),
          sql`now() >= ${vendorSuspensions.minLiftedAt}`,
        ),
      )
      .returning();
    return rows[0];
  }

  /** Active OWNER members with a live account: the "Chủ nhiệm HTX" Q34 names. */
  async findOwnerContacts(vendorId: string, tx: Tx): Promise<VendorOwnerContact[]> {
    return tx
      .select({ userId: users.id, email: users.email, fullName: users.fullName })
      .from(vendorMemberships)
      .innerJoin(users, eq(users.id, vendorMemberships.userId))
      .where(
        and(
          eq(vendorMemberships.vendorId, vendorId),
          eq(vendorMemberships.role, 'OWNER'),
          eq(vendorMemberships.status, 'ACTIVE'),
          isNull(users.deletedAt),
        ),
      );
  }

  async notify(rows: readonly NewUserNotification[], tx: Tx): Promise<void> {
    if (rows.length === 0) return;
    await tx.insert(userNotifications).values([...rows]);
  }

  async audit(
    input: {
      actorId: string;
      vendorId: string;
      action: 'VENDOR_SUSPENDED' | 'VENDOR_SUSPENSION_LIFTED';
      suspensionId: string;
      beforeState: Record<string, unknown>;
      afterState: Record<string, unknown>;
    },
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId: input.actorId,
      vendorId: input.vendorId,
      action: input.action,
      resourceType: 'VendorSuspension',
      resourceId: input.suspensionId,
      beforeState: input.beforeState,
      afterState: input.afterState,
    });
  }
}
