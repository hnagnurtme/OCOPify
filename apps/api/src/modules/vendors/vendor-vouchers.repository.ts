import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { vendorVouchers } from '@/core/database/schema/vendor-vouchers.js';

import {
  type CreateVendorVoucherDto,
  type QueryVendorVouchersDto,
  type UpdateVendorVoucherDto,
  type VendorVoucherStatus,
} from './dto/vendor-voucher.dto.js';

export type VendorVoucherEntity = typeof vendorVouchers.$inferSelect;

export interface VendorVoucherPage {
  items: VendorVoucherEntity[];
  total: number;
}

/**
 * The voucher surface carries its own repository rather than adding queries to
 * `vendors.repository.ts`, which belongs to the `contract` lane
 * (`docs/ai/00-orchestration.md` §2). A little duplicated reading is cheaper
 * than two lanes writing one file.
 *
 * Every statement here runs inside a `vendor` mode transaction, so
 * `vendor_vouchers_access_policy` has already narrowed the table to one shop;
 * the `vendor_id` predicates below are the second layer, not the only one.
 */
@Injectable()
export class VendorVouchersRepository {
  /**
   * The derived status, expressed in SQL so the filter and the ORDER BY run on
   * the same definition the mapper uses. The order of the branches is the
   * order of the checks in `plan/06` §4.1: a voucher that is both expired and
   * paused reads as expired.
   */
  private statusExpression(): SQL<VendorVoucherStatus> {
    return sql<VendorVoucherStatus>`CASE
      WHEN ${vendorVouchers.startsAt} > now() THEN 'SCHEDULED'
      WHEN ${vendorVouchers.expiresAt} <= now() THEN 'EXPIRED'
      WHEN ${vendorVouchers.usageLimit} IS NOT NULL
        AND ${vendorVouchers.usedCount} >= ${vendorVouchers.usageLimit} THEN 'EXHAUSTED'
      WHEN ${vendorVouchers.isActive} = false THEN 'PAUSED'
      ELSE 'RUNNING'
    END`;
  }

  async findAllForVendor(
    vendorId: string,
    dto: QueryVendorVouchersDto,
    tx: Tx,
  ): Promise<VendorVoucherPage> {
    const filters: SQL[] = [
      eq(vendorVouchers.vendorId, vendorId),
      isNull(vendorVouchers.deletedAt),
    ];

    if (dto.status !== undefined) {
      filters.push(sql`${this.statusExpression()} = ${dto.status}`);
    }

    if (dto.search !== undefined && dto.search !== '') {
      const pattern = `%${dto.search}%`;
      const search = or(ilike(vendorVouchers.code, pattern), ilike(vendorVouchers.title, pattern));
      if (search !== undefined) filters.push(search);
    }

    const where = and(...filters);
    const direction = dto.sortOrder === 'asc' ? asc : desc;
    const sortColumn = {
      createdAt: vendorVouchers.createdAt,
      expiresAt: vendorVouchers.expiresAt,
      code: vendorVouchers.code,
      usedCount: vendorVouchers.usedCount,
    }[dto.sortBy];

    const [items, [totalRow]] = await Promise.all([
      tx
        .select()
        .from(vendorVouchers)
        .where(where)
        .orderBy(direction(sortColumn), desc(vendorVouchers.id))
        .limit(dto.limit)
        .offset((dto.page - 1) * dto.limit),
      tx.select({ value: count() }).from(vendorVouchers).where(where),
    ]);

    return { items, total: totalRow?.value ?? 0 };
  }

  async findById(id: string, tx: Tx): Promise<VendorVoucherEntity | null> {
    const [row] = await tx
      .select()
      .from(vendorVouchers)
      .where(and(eq(vendorVouchers.id, id), isNull(vendorVouchers.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** `FOR UPDATE`, so two concurrent edits cannot both read `used_count = 0`. */
  async lockById(id: string, tx: Tx): Promise<VendorVoucherEntity | null> {
    const [row] = await tx
      .select()
      .from(vendorVouchers)
      .where(and(eq(vendorVouchers.id, id), isNull(vendorVouchers.deletedAt)))
      .for('update');

    return row ?? null;
  }

  /**
   * A live voucher with this code, if any.
   *
   * `deleted_at IS NULL` matches `uq_vendor_vouchers_vendor_code`, which is a
   * partial unique index: a code released by a soft delete is free to use
   * again, and that is deliberate (plan/06 §4.1 constraint 5).
   */
  async findByCode(
    vendorId: string,
    voucherCode: string,
    tx: Tx,
  ): Promise<VendorVoucherEntity | null> {
    const [row] = await tx
      .select()
      .from(vendorVouchers)
      .where(
        and(
          eq(vendorVouchers.vendorId, vendorId),
          eq(vendorVouchers.code, voucherCode),
          isNull(vendorVouchers.deletedAt),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async insert(
    vendorId: string,
    dto: CreateVendorVoucherDto,
    tx: Tx,
  ): Promise<VendorVoucherEntity> {
    const [inserted] = await tx
      .insert(vendorVouchers)
      .values({
        vendorId,
        code: dto.code,
        title: dto.title,
        description: dto.description ?? null,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        minOrderValueMinor: BigInt(dto.minOrderValueMinor),
        maxDiscountMinor:
          dto.maxDiscountMinor === undefined || dto.maxDiscountMinor === null
            ? null
            : BigInt(dto.maxDiscountMinor),
        usageLimit: dto.usageLimit ?? null,
        startsAt: new Date(dto.startsAt),
        expiresAt: new Date(dto.expiresAt),
        isActive: dto.isActive,
      })
      .returning();

    if (!inserted) throw new Error('Không thể tạo ưu đãi của gian hàng');
    return inserted;
  }

  /**
   * Only the keys the caller actually sent are written. `used_count` has no
   * branch here at all, which is the point: there is no code path that lets a
   * request move it.
   */
  async update(
    id: string,
    dto: UpdateVendorVoucherDto,
    tx: Tx,
  ): Promise<VendorVoucherEntity | null> {
    const [updated] = await tx
      .update(vendorVouchers)
      .set({
        ...(dto.code === undefined ? {} : { code: dto.code }),
        ...(dto.title === undefined ? {} : { title: dto.title }),
        ...(dto.description === undefined ? {} : { description: dto.description }),
        ...(dto.discountType === undefined ? {} : { discountType: dto.discountType }),
        ...(dto.discountValue === undefined ? {} : { discountValue: dto.discountValue }),
        ...(dto.minOrderValueMinor === undefined
          ? {}
          : { minOrderValueMinor: BigInt(dto.minOrderValueMinor) }),
        ...(dto.maxDiscountMinor === undefined
          ? {}
          : {
              maxDiscountMinor: dto.maxDiscountMinor === null ? null : BigInt(dto.maxDiscountMinor),
            }),
        ...(dto.usageLimit === undefined ? {} : { usageLimit: dto.usageLimit }),
        ...(dto.startsAt === undefined ? {} : { startsAt: new Date(dto.startsAt) }),
        ...(dto.expiresAt === undefined ? {} : { expiresAt: new Date(dto.expiresAt) }),
        ...(dto.isActive === undefined ? {} : { isActive: dto.isActive }),
        updatedAt: new Date(),
      })
      .where(and(eq(vendorVouchers.id, id), isNull(vendorVouchers.deletedAt)))
      .returning();

    return updated ?? null;
  }

  async setActivation(id: string, isActive: boolean, tx: Tx): Promise<VendorVoucherEntity | null> {
    const [updated] = await tx
      .update(vendorVouchers)
      .set({ isActive, updatedAt: new Date() })
      .where(and(eq(vendorVouchers.id, id), isNull(vendorVouchers.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Soft delete: a past order was priced with this voucher. */
  async softDelete(id: string, tx: Tx): Promise<VendorVoucherEntity | null> {
    const now = new Date();
    const [deleted] = await tx
      .update(vendorVouchers)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(vendorVouchers.id, id), isNull(vendorVouchers.deletedAt)))
      .returning();

    return deleted ?? null;
  }

  /**
   * `vendorId` is not optional: `audit_logs_access_policy` only lets a vendor
   * mode transaction write a row carrying its own id, so an entry without it
   * fails the WITH CHECK rather than landing unattributed.
   */
  async audit(
    actorId: string,
    vendorId: string,
    voucherId: string,
    action: string,
    tx: Tx,
  ): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, vendorId, resourceType: 'VendorVoucher', resourceId: voucherId, action });
  }
}
