import { Injectable } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { orders } from '@/core/database/schema/orders.js';
import {
  platformPromotionBudgets,
  type PlatformPromotionBudget,
} from '@/core/database/schema/platform-promotion-budgets.js';
import {
  platformVouchers,
  type NewPlatformVoucher,
  type PlatformVoucher,
} from '@/core/database/schema/platform-vouchers.js';
import { subOrders } from '@/core/database/schema/sub-orders.js';

import {
  type CreatePlatformVoucherDto,
  type PlatformVoucherState,
  type QueryPlatformVouchersDto,
  type UpdatePlatformVoucherDto,
} from './dto/platform-voucher.dto.js';

export interface PlatformVoucherPage {
  items: PlatformVoucher[];
  total: number;
}

export interface PlatformVoucherStatsRow {
  runningCount: number;
  monthlyUsageCount: number;
  spentMinor: number;
}

/**
 * Every statement runs in an `admin` mode transaction (`platform_vouchers`
 * RLS, migration 0023), and every read excludes soft-deleted rows.
 */
@Injectable()
export class PlatformVouchersRepository {
  /**
   * The derived state in SQL, mirroring `derivePlatformVoucherState`: the
   * filter and the mapper must agree on what "Đang chạy" means.
   */
  private stateExpression(): SQL<PlatformVoucherState> {
    return sql<PlatformVoucherState>`CASE
      WHEN ${platformVouchers.startsAt} > now() THEN 'SCHEDULED'
      WHEN ${platformVouchers.expiresAt} <= now() THEN 'EXPIRED'
      WHEN ${platformVouchers.usageLimit} IS NOT NULL
        AND ${platformVouchers.usedCount} >= ${platformVouchers.usageLimit} THEN 'EXPIRED'
      WHEN ${platformVouchers.isActive} = false THEN 'PAUSED'
      ELSE 'RUNNING'
    END`;
  }

  async findAll(dto: QueryPlatformVouchersDto, tx: Tx): Promise<PlatformVoucherPage> {
    const filters: SQL[] = [isNull(platformVouchers.deletedAt)];

    if (dto.state !== undefined) {
      filters.push(sql`${this.stateExpression()} = ${dto.state}`);
    }

    if (dto.q !== undefined && dto.q !== '') {
      // `%` and `_` typed by the admin are literals, not wildcards.
      const escaped = dto.q.replace(/[\\%_]/g, (char) => `\\${char}`);
      const pattern = `%${escaped}%`;
      const search = or(
        ilike(platformVouchers.code, pattern),
        ilike(platformVouchers.title, pattern),
      );
      if (search !== undefined) filters.push(search);
    }

    const where = and(...filters);

    const [items, [totalRow]] = await Promise.all([
      tx
        .select()
        .from(platformVouchers)
        .where(where)
        .orderBy(desc(platformVouchers.createdAt), desc(platformVouchers.id))
        .limit(dto.limit)
        .offset((dto.page - 1) * dto.limit),
      tx.select({ value: count() }).from(platformVouchers).where(where),
    ]);

    return { items, total: totalRow?.value ?? 0 };
  }

  async findById(id: string, tx: Tx): Promise<PlatformVoucher | null> {
    const [row] = await tx
      .select()
      .from(platformVouchers)
      .where(and(eq(platformVouchers.id, id), isNull(platformVouchers.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** `FOR UPDATE`, so two concurrent edits cannot both read `used_count = 0`. */
  async lockById(id: string, tx: Tx): Promise<PlatformVoucher | null> {
    const [row] = await tx
      .select()
      .from(platformVouchers)
      .where(and(eq(platformVouchers.id, id), isNull(platformVouchers.deletedAt)))
      .for('update');

    return row ?? null;
  }

  /**
   * A live voucher with this code. `deleted_at IS NULL` matches the partial
   * unique index `uq_platform_vouchers_code`: a code freed by a soft delete is
   * available again.
   */
  async findByCode(code: string, tx: Tx): Promise<PlatformVoucher | null> {
    const [row] = await tx
      .select()
      .from(platformVouchers)
      .where(and(eq(platformVouchers.code, code), isNull(platformVouchers.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  async insert(dto: CreatePlatformVoucherDto, tx: Tx): Promise<PlatformVoucher> {
    const values: NewPlatformVoucher = {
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
    };

    const [inserted] = await tx.insert(platformVouchers).values(values).returning();
    if (!inserted) throw new Error('Không thể tạo ưu đãi toàn sàn');
    return inserted;
  }

  /**
   * Only the keys the caller sent are written. `used_count` has no branch
   * here: no request can move it.
   */
  async update(id: string, dto: UpdatePlatformVoucherDto, tx: Tx): Promise<PlatformVoucher | null> {
    const [updated] = await tx
      .update(platformVouchers)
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
      .where(and(eq(platformVouchers.id, id), isNull(platformVouchers.deletedAt)))
      .returning();

    return updated ?? null;
  }

  async setActivation(id: string, isActive: boolean, tx: Tx): Promise<PlatformVoucher | null> {
    const [updated] = await tx
      .update(platformVouchers)
      .set({ isActive, updatedAt: new Date() })
      .where(and(eq(platformVouchers.id, id), isNull(platformVouchers.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Soft delete: a past order was priced with this voucher. */
  async softDelete(id: string, tx: Tx): Promise<PlatformVoucher | null> {
    const now = new Date();
    const [deleted] = await tx
      .update(platformVouchers)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(platformVouchers.id, id), isNull(platformVouchers.deletedAt)))
      .returning();

    return deleted ?? null;
  }

  /**
   * The three stat cards for `[from, to)`.
   *
   * `spentMinor` skips orders whose sub-orders are all `CANCELLED`: the
   * voucher is refunded only when the whole order is cancelled (Spec §8.2),
   * so one live sub-order keeps the entire allocation spent.
   */
  async getStats(from: Date, to: Date, tx: Tx): Promise<PlatformVoucherStatsRow> {
    const paidInMonth = [
      isNotNull(orders.appliedPlatformVoucherId),
      gte(orders.paidAt, from),
      lt(orders.paidAt, to),
    ];

    const [[running], [usage], [spent]] = await Promise.all([
      tx
        .select({ value: count() })
        .from(platformVouchers)
        .where(and(isNull(platformVouchers.deletedAt), sql`${this.stateExpression()} = 'RUNNING'`)),
      tx
        .select({ value: count() })
        .from(orders)
        .where(and(...paidInMonth)),
      tx
        .select({
          value: sql<string>`COALESCE(SUM(${subOrders.platformDiscountAllocatedMinor}), 0)`,
        })
        .from(subOrders)
        .innerJoin(orders, eq(subOrders.orderId, orders.id))
        .where(
          and(
            ...paidInMonth,
            sql`EXISTS (
              SELECT 1 FROM sub_orders live
              WHERE live.order_id = ${orders.id} AND live.status <> 'CANCELLED'
            )`,
          ),
        ),
    ]);

    return {
      runningCount: running?.value ?? 0,
      monthlyUsageCount: usage?.value ?? 0,
      spentMinor: Number(spent?.value ?? 0),
    };
  }

  /**
   * The platform-wide budget of one month (Q35), keyed by the first day of the
   * month (`YYYY-MM-01`, `ck_platform_promotion_budgets_month_start`).
   */
  async findBudget(monthStart: string, tx: Tx): Promise<PlatformPromotionBudget | null> {
    const [row] = await tx
      .select()
      .from(platformPromotionBudgets)
      .where(eq(platformPromotionBudgets.month, monthStart))
      .limit(1);

    return row ?? null;
  }

  /**
   * `FOR UPDATE` on the existing row, so two admins setting the same month
   * write their audit `before` against the value they actually replaced. A
   * month with no row yet has nothing to lock; the upsert below still keeps
   * one row per month through the primary key.
   */
  async lockBudget(monthStart: string, tx: Tx): Promise<PlatformPromotionBudget | null> {
    const [row] = await tx
      .select()
      .from(platformPromotionBudgets)
      .where(eq(platformPromotionBudgets.month, monthStart))
      .for('update');

    return row ?? null;
  }

  async upsertBudget(
    monthStart: string,
    amountMinor: number,
    actorId: string,
    tx: Tx,
  ): Promise<PlatformPromotionBudget> {
    const now = new Date();
    const [row] = await tx
      .insert(platformPromotionBudgets)
      .values({ month: monthStart, amountMinor, updatedByUserId: actorId, updatedAt: now })
      .onConflictDoUpdate({
        target: platformPromotionBudgets.month,
        set: { amountMinor, updatedByUserId: actorId, updatedAt: now },
      })
      .returning();

    if (!row) throw new Error('Không thể lưu ngân sách ưu đãi toàn sàn');
    return row;
  }

  async audit(
    actorId: string,
    resourceId: string,
    action: string,
    states: { before?: Record<string, unknown> | null; after?: Record<string, unknown> | null },
    tx: Tx,
    resourceType: 'PlatformVoucher' | 'PlatformPromotionBudget' = 'PlatformVoucher',
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      action,
      resourceType,
      resourceId,
      beforeState: states.before ?? undefined,
      afterState: states.after ?? undefined,
    });
  }
}
