import { Inject, Injectable } from '@nestjs/common';

import { type PlatformPromotionBudget } from '@/core/database/schema/platform-promotion-budgets.js';
import { type PlatformVoucher } from '@/core/database/schema/platform-vouchers.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  type CreatePlatformVoucherDto,
  type QueryPlatformVouchersDto,
  type UpdatePlatformVoucherDto,
} from './dto/platform-voucher.dto.js';
import {
  PlatformVoucherCodeConflictError,
  PlatformVoucherDiscountShapeError,
  PlatformVoucherExtensionError,
  PlatformVoucherHasUsageError,
  PlatformVoucherLockedError,
  PlatformVoucherNotFoundError,
  PlatformVoucherUsageLimitError,
  PlatformVoucherValidityWindowError,
} from './errors/platform-voucher.errors.js';
import {
  PLATFORM_VOUCHER_FIELDS_LOCKED_BY_USAGE,
  toPlatformVoucherView,
  type PlatformVoucherView,
} from './platform-voucher.mapper.js';
import { PlatformVouchersRepository } from './platform-vouchers.repository.js';
import { type PaginatedResult } from './promotions.service.js';

export interface PlatformVoucherStats {
  month: string;
  runningCount: number;
  monthlyUsageCount: number;
  budget: { allocatedMinor: number | null; spentMinor: number };
}

export interface PlatformVoucherBudgetView {
  month: string;
  amountMinor: number;
  updatedAt: string;
}

/** `YYYY-MM` → the `YYYY-MM-01` key of `platform_promotion_budgets`. */
export function monthStartOf(month: string): string {
  return `${month}-01`;
}

function toBudgetView(month: string, row: PlatformPromotionBudget): PlatformVoucherBudgetView {
  return { month, amountMinor: row.amountMinor, updatedAt: row.updatedAt.toISOString() };
}

/** Vietnam is UTC+7 with no daylight saving; "tháng" on the admin screen is a Vietnamese month. */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** `[from, to)` of a `YYYY-MM` month in Vietnam time, as UTC instants. */
export function monthRange(month: string): { from: Date; to: Date } {
  const [yearText = '', monthText = ''] = month.split('-');
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;

  return {
    from: new Date(Date.UTC(year, monthIndex, 1) - VN_OFFSET_MS),
    to: new Date(Date.UTC(year, monthIndex + 1, 1) - VN_OFFSET_MS),
  };
}

function currentVnMonth(now: Date): string {
  const shifted = new Date(now.getTime() + VN_OFFSET_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${String(shifted.getUTCFullYear())}-${month}`;
}

function snapshot(voucher: PlatformVoucher): Record<string, unknown> {
  return {
    code: voucher.code,
    title: voucher.title,
    description: voucher.description,
    discountType: voucher.discountType,
    discountValue: voucher.discountValue,
    minOrderValueMinor: Number(voucher.minOrderValueMinor),
    maxDiscountMinor: voucher.maxDiscountMinor === null ? null : Number(voucher.maxDiscountMinor),
    usageLimit: voucher.usageLimit,
    usedCount: voucher.usedCount,
    startsAt: voucher.startsAt.toISOString(),
    expiresAt: voucher.expiresAt.toISOString(),
    isActive: voucher.isActive,
    deletedAt: voucher.deletedAt === null ? null : voucher.deletedAt.toISOString(),
  };
}

/**
 * Platform-wide vouchers for the admin surface (plan/09 §3.4).
 *
 * Runs `runAsAdmin` (`platform_vouchers` RLS admits `admin` mode only for
 * writes) and writes one `audit_logs` row per mutation.
 *
 * Q36 (plan/09 §7.1): a voucher with `used_count > 0` accepts only `title`,
 * `description`, a later `expiresAt` (extension), a `usageLimit` not below
 * `used_count`, and pause/resume. Deleting it is a 409.
 *
 * Q35: the promotion budget is one platform-wide figure per month. Going over
 * it is reported (`spentMinor > allocatedMinor` in `stats`) and nothing else:
 * no voucher is paused, because stopping one would change checkout.
 */
@Injectable()
export class PlatformVouchersService {
  constructor(
    @Inject(PlatformVouchersRepository) private readonly repo: PlatformVouchersRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async list(
    dto: QueryPlatformVouchersDto,
    actorId: string,
  ): Promise<PaginatedResult<PlatformVoucherView>> {
    return this.txManager.runAsAdmin(`platform-vouchers:list:${actorId}`, async (tx) => {
      const { items, total } = await this.repo.findAll(dto, tx);
      const now = new Date();

      return {
        items: items.map((item) => toPlatformVoucherView(item, now)),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  async getStats(month: string | undefined, actorId: string): Promise<PlatformVoucherStats> {
    const resolved = month ?? currentVnMonth(new Date());
    const { from, to } = monthRange(resolved);

    return this.txManager.runAsAdmin(`platform-vouchers:stats:${actorId}`, async (tx) => {
      const stats = await this.repo.getStats(from, to, tx);
      const budget = await this.repo.findBudget(monthStartOf(resolved), tx);

      return {
        month: resolved,
        runningCount: stats.runningCount,
        monthlyUsageCount: stats.monthlyUsageCount,
        budget: { allocatedMinor: budget?.amountMinor ?? null, spentMinor: stats.spentMinor },
      };
    });
  }

  /**
   * Sets (or replaces) the budget of `month`. `PUT`: the same request twice
   * leaves the same row, with one audit entry per call.
   */
  async setBudget(
    month: string,
    amountMinor: number,
    actorId: string,
  ): Promise<PlatformVoucherBudgetView> {
    const monthStart = monthStartOf(month);

    return this.txManager.runAsAdmin(`platform-vouchers:budget:${actorId}`, async (tx) => {
      const before = await this.repo.lockBudget(monthStart, tx);
      const saved = await this.repo.upsertBudget(monthStart, amountMinor, actorId, tx);

      await this.repo.audit(
        actorId,
        monthStart,
        'PLATFORM_PROMOTION_BUDGET_SET',
        {
          before: before === null ? null : { month, amountMinor: before.amountMinor },
          after: { month, amountMinor: saved.amountMinor },
        },
        tx,
        'PlatformPromotionBudget',
      );
      return toBudgetView(month, saved);
    });
  }

  async create(dto: CreatePlatformVoucherDto, actorId: string): Promise<PlatformVoucherView> {
    return this.txManager.runAsAdmin(`platform-vouchers:create:${actorId}`, async (tx) => {
      const existing = await this.repo.findByCode(dto.code, tx);
      if (existing) throw new PlatformVoucherCodeConflictError(dto.code);

      const created = await this.repo.insert(dto, tx);
      await this.repo.audit(
        actorId,
        created.id,
        'PLATFORM_VOUCHER_CREATED',
        { after: snapshot(created) },
        tx,
      );
      return toPlatformVoucherView(created);
    });
  }

  async update(
    id: string,
    dto: UpdatePlatformVoucherDto,
    actorId: string,
  ): Promise<PlatformVoucherView> {
    return this.txManager.runAsAdmin(`platform-vouchers:update:${actorId}`, async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (!current) throw new PlatformVoucherNotFoundError(id);

      if (current.usedCount > 0) {
        // Q36: chỉ `title`, `description`, `expiresAt`, `usageLimit` và `isActive` còn sửa được.
        const locked = PLATFORM_VOUCHER_FIELDS_LOCKED_BY_USAGE.filter((field) =>
          Object.hasOwn(dto, field),
        );
        if (locked.length > 0) throw new PlatformVoucherLockedError([...locked]);

        if (
          dto.expiresAt !== undefined &&
          new Date(dto.expiresAt).getTime() <= current.expiresAt.getTime()
        ) {
          throw new PlatformVoucherExtensionError();
        }
      }

      if (
        dto.usageLimit !== undefined &&
        dto.usageLimit !== null &&
        dto.usageLimit < current.usedCount
      ) {
        throw new PlatformVoucherUsageLimitError(dto.usageLimit, current.usedCount);
      }

      if (dto.code !== undefined && dto.code !== current.code) {
        const existing = await this.repo.findByCode(dto.code, tx);
        if (existing) throw new PlatformVoucherCodeConflictError(dto.code);
      }

      this.assertDiscountShape(current, dto);

      const startsAt = dto.startsAt === undefined ? current.startsAt : new Date(dto.startsAt);
      const expiresAt = dto.expiresAt === undefined ? current.expiresAt : new Date(dto.expiresAt);
      if (expiresAt.getTime() <= startsAt.getTime()) {
        // `ck_platform_vouchers_validity_window` would also catch this, but a
        // constraint violation reaches the client as a bare 409 with no field.
        throw new PlatformVoucherValidityWindowError();
      }

      const updated = await this.repo.update(id, dto, tx);
      if (!updated) throw new PlatformVoucherNotFoundError(id);

      await this.repo.audit(
        actorId,
        id,
        'PLATFORM_VOUCHER_UPDATED',
        { before: snapshot(current), after: snapshot(updated) },
        tx,
      );
      return toPlatformVoucherView(updated);
    });
  }

  async setActivation(
    id: string,
    isActive: boolean,
    actorId: string,
  ): Promise<PlatformVoucherView> {
    return this.txManager.runAsAdmin(`platform-vouchers:activation:${actorId}`, async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (!current) throw new PlatformVoucherNotFoundError(id);

      const updated = await this.repo.setActivation(id, isActive, tx);
      if (!updated) throw new PlatformVoucherNotFoundError(id);

      await this.repo.audit(
        actorId,
        id,
        isActive ? 'PLATFORM_VOUCHER_ACTIVATED' : 'PLATFORM_VOUCHER_PAUSED',
        { before: { isActive: current.isActive }, after: { isActive: updated.isActive } },
        tx,
      );
      return toPlatformVoucherView(updated);
    });
  }

  async remove(id: string, actorId: string): Promise<void> {
    await this.txManager.runAsAdmin(`platform-vouchers:delete:${actorId}`, async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (!current) throw new PlatformVoucherNotFoundError(id);

      // Q36: voucher đã có lượt dùng thì chỉ tạm dừng, không xoá.
      if (current.usedCount > 0) throw new PlatformVoucherHasUsageError(id, current.usedCount);

      await this.repo.softDelete(id, tx);
      await this.repo.audit(
        actorId,
        id,
        'PLATFORM_VOUCHER_DELETED',
        { before: snapshot(current) },
        tx,
      );
    });
  }

  /**
   * The DTO sees only what the request carries. A partial PATCH can still
   * assemble a bad pair with the stored row (percentage above 100, a cap on a
   * fixed amount), so the merged result is checked here.
   */
  private assertDiscountShape(current: PlatformVoucher, dto: UpdatePlatformVoucherDto): void {
    const discountType = dto.discountType ?? current.discountType;
    const discountValue = dto.discountValue ?? current.discountValue;
    const maxDiscount =
      dto.maxDiscountMinor === undefined ? current.maxDiscountMinor : dto.maxDiscountMinor;

    if (discountType === 'PERCENTAGE' && discountValue > 100) {
      throw new PlatformVoucherDiscountShapeError(
        'Giảm theo phần trăm phải nằm trong khoảng 1 đến 100',
      );
    }
    if (discountType === 'FIXED_AMOUNT' && maxDiscount !== null) {
      throw new PlatformVoucherDiscountShapeError(
        'Ưu đãi giảm số tiền cố định không có mức giảm tối đa',
      );
    }
  }
}
