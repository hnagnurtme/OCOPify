import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import type { UserAddressResponseDto } from './cart.response.js';
import type { CreateUserAddressDto, UpdateUserAddressDto } from './dto/index.js';

@Injectable()
export class UserAddressesService {
  constructor(@Inject(TransactionManager) private readonly txManager: TransactionManager) {}

  /** Lấy danh sách địa chỉ của User */
  async getMyAddresses(userId: string): Promise<UserAddressResponseDto[]> {
    return this.txManager.run({ accessMode: 'admin', reason: 'get-user-addresses' }, async (tx) => {
      const rows = await tx
        .select()
        .from(schema.userAddresses)
        .where(and(eq(schema.userAddresses.userId, userId), isNull(schema.userAddresses.deletedAt)))
        .orderBy(desc(schema.userAddresses.isDefault), desc(schema.userAddresses.createdAt));

      return rows.map((r) => this.mapToDto(r));
    });
  }

  /** Thêm địa chỉ mới */
  async createAddress(userId: string, dto: CreateUserAddressDto): Promise<UserAddressResponseDto> {
    return this.txManager.run(
      { accessMode: 'admin', reason: 'create-user-address' },
      async (tx) => {
        const [province] = await tx
          .select({ id: schema.provinces.id, name: schema.provinces.name })
          .from(schema.provinces)
          .where(eq(schema.provinces.id, dto.provinceId))
          .limit(1);

        if (!province) {
          throw new NotFoundException('Tỉnh/Thành phố không tồn tại');
        }

        // Nếu địa chỉ đầu tiên hoặc được đánh dấu default -> hủy default cũ
        const existing = await tx
          .select({ id: schema.userAddresses.id })
          .from(schema.userAddresses)
          .where(
            and(eq(schema.userAddresses.userId, userId), isNull(schema.userAddresses.deletedAt)),
          );

        const shouldBeDefault = dto.isDefault || existing.length === 0;
        if (shouldBeDefault) {
          await tx
            .update(schema.userAddresses)
            .set({ isDefault: false })
            .where(eq(schema.userAddresses.userId, userId));
        }

        const [created] = await tx
          .insert(schema.userAddresses)
          .values({
            userId,
            recipientName: dto.recipientName,
            recipientPhone: dto.recipientPhone,
            provinceId: dto.provinceId,
            provinceName: province.name,
            districtName: dto.districtName,
            wardName: dto.wardName,
            streetAddress: dto.streetAddress,
            addressType: dto.addressType,
            isDefault: shouldBeDefault,
          })
          .returning();

        if (!created) {
          throw new Error('Không thể tạo địa chỉ mới');
        }
        return this.mapToDto(created);
      },
    );
  }

  /** Cập nhật địa chỉ */
  async updateAddress(
    userId: string,
    addressId: string,
    dto: UpdateUserAddressDto,
  ): Promise<UserAddressResponseDto> {
    return this.txManager.run(
      { accessMode: 'admin', reason: 'update-user-address' },
      async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.userAddresses)
          .where(
            and(
              eq(schema.userAddresses.id, addressId),
              eq(schema.userAddresses.userId, userId),
              isNull(schema.userAddresses.deletedAt),
            ),
          )
          .limit(1);

        if (!existing) throw new NotFoundException('Địa chỉ không tồn tại');

        if (dto.isDefault) {
          await tx
            .update(schema.userAddresses)
            .set({ isDefault: false })
            .where(eq(schema.userAddresses.userId, userId));
        }

        let provinceName = existing.provinceName;
        if (dto.provinceId && dto.provinceId !== existing.provinceId) {
          const [prov] = await tx
            .select({ name: schema.provinces.name })
            .from(schema.provinces)
            .where(eq(schema.provinces.id, dto.provinceId))
            .limit(1);
          if (prov) provinceName = prov.name;
        }

        const [updated] = await tx
          .update(schema.userAddresses)
          .set({
            recipientName: dto.recipientName ?? existing.recipientName,
            recipientPhone: dto.recipientPhone ?? existing.recipientPhone,
            provinceId: dto.provinceId ?? existing.provinceId,
            provinceName,
            districtName: dto.districtName ?? existing.districtName,
            wardName: dto.wardName ?? existing.wardName,
            streetAddress: dto.streetAddress ?? existing.streetAddress,
            addressType: dto.addressType ?? existing.addressType,
            isDefault: dto.isDefault ?? existing.isDefault,
            updatedAt: new Date(),
          })
          .where(eq(schema.userAddresses.id, addressId))
          .returning();

        if (!updated) {
          throw new NotFoundException('Địa chỉ không tồn tại');
        }
        return this.mapToDto(updated);
      },
    );
  }

  /** Đặt làm địa chỉ mặc định */
  async setDefaultAddress(userId: string, addressId: string): Promise<void> {
    await this.txManager.run(
      { accessMode: 'admin', reason: 'set-default-user-address' },
      async (tx) => {
        await tx
          .update(schema.userAddresses)
          .set({ isDefault: false })
          .where(eq(schema.userAddresses.userId, userId));

        await tx
          .update(schema.userAddresses)
          .set({ isDefault: true, updatedAt: new Date() })
          .where(
            and(eq(schema.userAddresses.id, addressId), eq(schema.userAddresses.userId, userId)),
          );
      },
    );
  }

  /** Xóa mềm địa chỉ */
  async deleteAddress(userId: string, addressId: string): Promise<void> {
    await this.txManager.run({ accessMode: 'admin', reason: 'delete-user-address' }, async (tx) => {
      await tx
        .update(schema.userAddresses)
        .set({ deletedAt: new Date() })
        .where(
          and(eq(schema.userAddresses.id, addressId), eq(schema.userAddresses.userId, userId)),
        );
    });
  }

  private mapToDto(r: schema.UserAddress): UserAddressResponseDto {
    return {
      id: r.id,
      recipientName: r.recipientName,
      recipientPhone: r.recipientPhone,
      provinceId: r.provinceId,
      provinceName: r.provinceName,
      districtName: r.districtName,
      wardName: r.wardName,
      streetAddress: r.streetAddress,
      addressType: r.addressType,
      fullAddressText: r.districtName
        ? `${r.streetAddress}, ${r.wardName}, ${r.districtName}, ${r.provinceName}`
        : `${r.streetAddress}, ${r.wardName}, ${r.provinceName}`,
      isDefault: r.isDefault,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
