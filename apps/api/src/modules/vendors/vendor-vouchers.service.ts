import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  type CreateVendorVoucherDto,
  type QueryVendorVouchersDto,
  type UpdateVendorVoucherDto,
} from './dto/vendor-voucher.dto.js';
import {
  VendorVoucherCodeConflictError,
  VendorVoucherLockedError,
  VendorVoucherNotFoundError,
  VendorVoucherUsageLimitError,
  VendorVoucherValidityWindowError,
} from './errors/vendor-ops.errors.js';
import { requireVendorId } from './vendor-ops.context.js';
import {
  toVendorVoucherDetail,
  VOUCHER_FIELDS_LOCKED_BY_USAGE,
  type VendorVoucherDetail,
} from './vendor-vouchers.mapper.js';
import { VendorVouchersRepository } from './vendor-vouchers.repository.js';

export interface VendorVoucherListResult {
  items: VendorVoucherDetail[];
  meta: PaginationMeta;
}

/**
 * "Thiết lập ưu đãi" — the shop's own vouchers.
 *
 * Every method runs in `runInRequestContext`, i.e. the `vendor` access mode
 * the request established, so `vendor_vouchers_access_policy` is in force for
 * every statement. The service adds the rules RLS cannot express: which fields
 * freeze once a voucher has been used, and what a duplicate code means.
 */
@Injectable()
export class VendorVouchersService {
  constructor(
    @Inject(VendorVouchersRepository) private readonly repo: VendorVouchersRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async listVouchers(
    dto: QueryVendorVouchersDto,
    user: AuthContext,
  ): Promise<VendorVoucherListResult> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const { items, total } = await this.repo.findAllForVendor(vendorId, dto, tx);
      const now = new Date();

      return {
        items: items.map((item) => toVendorVoucherDetail(item, now)),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  async getVoucher(id: string, user: AuthContext): Promise<VendorVoucherDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const voucher = await this.repo.findById(id, tx);
      // 404 and not 403: the id of another cooperative's voucher must not be
      // confirmed as existing.
      if (voucher?.vendorId !== vendorId) throw new VendorVoucherNotFoundError(id);
      return toVendorVoucherDetail(voucher);
    });
  }

  async createVoucher(
    dto: CreateVendorVoucherDto,
    user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      /*
       * `uq_vendor_vouchers_vendor_code` is partial — `WHERE deleted_at IS
       * NULL` — so a code freed by a soft delete is available again, and that
       * is the intended behaviour, not a hole to patch.
       */
      const existing = await this.repo.findByCode(vendorId, dto.code, tx);
      if (existing) throw new VendorVoucherCodeConflictError(dto.code);

      const created = await this.repo.insert(vendorId, dto, tx);
      await this.repo.audit(user.id, vendorId, created.id, 'VENDOR_VOUCHER_CREATED', tx);
      return toVendorVoucherDetail(created);
    });
  }

  async updateVoucher(
    id: string,
    dto: UpdateVendorVoucherDto,
    user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current?.vendorId !== vendorId) throw new VendorVoucherNotFoundError(id);

      if (current.usedCount > 0) {
        const locked = VOUCHER_FIELDS_LOCKED_BY_USAGE.filter((field) => Object.hasOwn(dto, field));
        if (locked.length > 0) throw new VendorVoucherLockedError([...locked]);
      }

      if (dto.usageLimit !== undefined && dto.usageLimit !== null) {
        if (dto.usageLimit < current.usedCount) {
          throw new VendorVoucherUsageLimitError(dto.usageLimit, current.usedCount);
        }
      }

      if (dto.code !== undefined && dto.code !== current.code) {
        const existing = await this.repo.findByCode(vendorId, dto.code, tx);
        if (existing) throw new VendorVoucherCodeConflictError(dto.code);
      }

      const startsAt = dto.startsAt === undefined ? current.startsAt : new Date(dto.startsAt);
      const expiresAt = dto.expiresAt === undefined ? current.expiresAt : new Date(dto.expiresAt);
      if (expiresAt.getTime() <= startsAt.getTime()) {
        // `ck_vendor_vouchers_validity_window` would also catch this, but a
        // constraint violation reaches the client as a bare 409 with no field.
        throw new VendorVoucherValidityWindowError();
      }

      const updated = await this.repo.update(id, dto, tx);
      if (!updated) throw new VendorVoucherNotFoundError(id);

      await this.repo.audit(user.id, vendorId, id, 'VENDOR_VOUCHER_UPDATED', tx);
      return toVendorVoucherDetail(updated);
    });
  }

  async setActivation(
    id: string,
    isActive: boolean,
    user: AuthContext,
  ): Promise<VendorVoucherDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current?.vendorId !== vendorId) throw new VendorVoucherNotFoundError(id);

      const updated = await this.repo.setActivation(id, isActive, tx);
      if (!updated) throw new VendorVoucherNotFoundError(id);

      await this.repo.audit(
        user.id,
        vendorId,
        id,
        isActive ? 'VENDOR_VOUCHER_ACTIVATED' : 'VENDOR_VOUCHER_PAUSED',
        tx,
      );
      return toVendorVoucherDetail(updated);
    });
  }

  async deleteVoucher(id: string, user: AuthContext): Promise<void> {
    const vendorId = requireVendorId(user);

    await this.txManager.runInRequestContext(async (tx) => {
      const current = await this.repo.lockById(id, tx);
      if (current?.vendorId !== vendorId) throw new VendorVoucherNotFoundError(id);

      await this.repo.softDelete(id, tx);
      await this.repo.audit(user.id, vendorId, id, 'VENDOR_VOUCHER_ARCHIVED', tx);
    });
  }
}
