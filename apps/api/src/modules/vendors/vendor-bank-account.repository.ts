import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { banks } from '@/core/database/schema/banks.js';
import { users } from '@/core/database/schema/users.js';
import { vendorMemberships } from '@/core/database/schema/vendor-memberships.js';
import {
  vendorPayoutAccounts,
  type VendorPayoutAccount,
} from '@/core/database/schema/vendor-payout-accounts.js';
import { vendors } from '@/core/database/schema/vendors.js';

export type BankAccountRow = VendorPayoutAccount;
export type BankRow = typeof banks.$inferSelect;

export interface VendorLegalNames {
  name: string;
  legalRepresentativeName: string | null;
}

export interface OwnerRecipient {
  email: string;
  fullName: string;
}

export interface BankAuditEntry {
  actorId: string;
  vendorId: string;
  accountId: string;
  action: string;
  /** Never the full account number and never the OTP (DR-0053 §5). */
  metadata: { bankCode: string; accountLast4: string };
}

/**
 * Reads and writes of `vendor_payout_accounts` for one shop's own change flow.
 * Every method takes the caller's transaction; RLS pins it to the shop.
 */
@Injectable()
export class VendorBankAccountRepository {
  async findActive(vendorId: string, tx: Tx): Promise<BankAccountRow | null> {
    const [row] = await tx
      .select()
      .from(vendorPayoutAccounts)
      .where(
        and(eq(vendorPayoutAccounts.vendorId, vendorId), eq(vendorPayoutAccounts.status, 'ACTIVE')),
      )
      .limit(1);
    return row ?? null;
  }

  /** Locks the pending row so two concurrent verifications cannot both activate it. */
  async findPendingForUpdate(vendorId: string, tx: Tx): Promise<BankAccountRow | null> {
    const [row] = await tx
      .select()
      .from(vendorPayoutAccounts)
      .where(
        and(
          eq(vendorPayoutAccounts.vendorId, vendorId),
          eq(vendorPayoutAccounts.status, 'PENDING_OTP'),
        ),
      )
      .limit(1)
      .for('update');
    return row ?? null;
  }

  async findBank(code: string, tx: Tx): Promise<BankRow | null> {
    const [row] = await tx.select().from(banks).where(eq(banks.code, code)).limit(1);
    return row ?? null;
  }

  async findVendorLegalNames(vendorId: string, tx: Tx): Promise<VendorLegalNames | null> {
    const [row] = await tx
      .select({ name: vendors.name, legalRepresentativeName: vendors.legalRepresentativeName })
      .from(vendors)
      .where(eq(vendors.id, vendorId))
      .limit(1);
    return row ?? null;
  }

  async insertPending(
    values: {
      vendorId: string;
      bankCode: string;
      bankName: string;
      accountNumber: string;
      accountHolder: string;
      requestedByUserId: string;
      expiresAt: Date;
    },
    tx: Tx,
  ): Promise<BankAccountRow> {
    const [row] = await tx
      .insert(vendorPayoutAccounts)
      .values({ ...values, status: 'PENDING_OTP', otpSendCount: 1 })
      .returning();
    if (row === undefined) throw new Error('vendor_payout_accounts insert returned no row');
    return row;
  }

  async incrementSendCount(id: string, tx: Tx): Promise<void> {
    await tx
      .update(vendorPayoutAccounts)
      .set({ otpSendCount: sql`${vendorPayoutAccounts.otpSendCount} + 1` })
      .where(eq(vendorPayoutAccounts.id, id));
  }

  async markExpired(id: string, tx: Tx): Promise<void> {
    await tx
      .update(vendorPayoutAccounts)
      .set({ status: 'EXPIRED' })
      .where(eq(vendorPayoutAccounts.id, id));
  }

  async markCancelled(id: string, tx: Tx): Promise<void> {
    await tx
      .update(vendorPayoutAccounts)
      .set({ status: 'CANCELLED', cancelledAt: new Date() })
      .where(eq(vendorPayoutAccounts.id, id));
  }

  /**
   * The old `ACTIVE` row steps aside first: the unique index allows one
   * `ACTIVE` per shop, and the statements run in this order inside one
   * transaction, so nobody ever sees zero or two.
   */
  async activate(pending: BankAccountRow, tx: Tx): Promise<BankAccountRow> {
    const now = new Date();
    await tx
      .update(vendorPayoutAccounts)
      .set({ status: 'SUPERSEDED', supersededAt: now })
      .where(
        and(
          eq(vendorPayoutAccounts.vendorId, pending.vendorId),
          eq(vendorPayoutAccounts.status, 'ACTIVE'),
        ),
      );
    const [row] = await tx
      .update(vendorPayoutAccounts)
      .set({ status: 'ACTIVE', activatedAt: now, expiresAt: null })
      .where(eq(vendorPayoutAccounts.id, pending.id))
      .returning();
    if (row === undefined) throw new Error('vendor_payout_accounts activate returned no row');
    return row;
  }

  async audit(entry: BankAuditEntry, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId: entry.actorId,
      vendorId: entry.vendorId,
      resourceType: 'VendorPayoutAccount',
      resourceId: entry.accountId,
      action: entry.action,
      afterState: entry.metadata,
    });
  }

  /**
   * Active owners of the shop, for the "account changed" notice. Read in admin
   * mode by the caller: `users` is not readable across users from vendor mode.
   */
  async findOwnerRecipients(vendorId: string, tx: Tx): Promise<OwnerRecipient[]> {
    return tx
      .select({ email: users.email, fullName: users.fullName })
      .from(vendorMemberships)
      .innerJoin(users, eq(users.id, vendorMemberships.userId))
      .where(
        and(
          eq(vendorMemberships.vendorId, vendorId),
          eq(vendorMemberships.role, 'OWNER'),
          eq(vendorMemberships.status, 'ACTIVE'),
        ),
      );
  }
}
