import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as schema from '@/core/database/schema/index.js';
import { type TransactionManager } from '@/core/database/transaction.manager.js';
import { type StorageProvider } from '@/integrations/storage/storage.interface.js';
import { UserProfileService } from '@/modules/user-profile/user-profile.service.js';

describe('UserProfileService - getAvatarPresignedUrl', () => {
  let service: UserProfileService;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';

  beforeEach(() => {
    mockTxManager = {
      run: vi.fn(),
    };

    mockStorage = {
      generatePresignedUploadUrl: vi.fn().mockResolvedValue({
        uploadUrl: 'https://r2.cloudflarestorage.com/mock-avatar-upload',
        storageKey: 'avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
        publicUrl:
          'https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
      }),
      getPublicUrl: vi
        .fn()
        .mockReturnValue(
          'https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
        ),
    };

    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );
  });

  it('sinh presigned upload URL cho ảnh avatar thành công', async () => {
    const result = await service.getAvatarPresignedUrl(mockUserId, {
      fileName: 'my-avatar.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 1024 * 500,
    });

    expect(result.uploadUrl).toBe('https://r2.cloudflarestorage.com/mock-avatar-upload');
    expect(result.publicUrl).toBe(
      'https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/avatars/11111111-1111-1111-1111-111111111111/avatar.webp',
    );
    expect(mockStorage.generatePresignedUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        isPublic: true,
        mimeType: 'image/jpeg',
        maxSizeBytes: 1024 * 500,
        originalFileName: 'my-avatar.jpg',
      }),
    );
  });
});

describe('UserProfileService - getOrders granular status mapping', () => {
  let service: UserProfileService;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const orderId = '22222222-2222-2222-2222-222222222222';
  const subOrderId = '33333333-3333-3333-3333-333333333333';

  function createMockTx(options: {
    orderStatus: string;
    subStatus: string;
    shippingStatus: string;
    carrierCode?: string;
  }) {
    return {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === schema.orders) {
            return {
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([
                    {
                      id: orderId,
                      orderCode: 'OCOP-20261023-258117',
                      status: options.orderStatus,
                      grandTotalMinor: 250000,
                      createdAt: new Date('2026-10-23T15:00:00Z'),
                    },
                  ]),
                }),
              }),
            };
          }
          if (table === schema.subOrders) {
            return {
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockResolvedValue([
                  {
                    id: subOrderId,
                    orderId,
                    vendorId: 'vendor-1',
                    vendorName: 'HTX Nông Nghiệp',
                    vendorSlug: 'htx-nong-nghiep',
                    status: options.subStatus,
                  },
                ]),
              }),
            };
          }
          if (table === schema.shipments) {
            return {
              where: vi.fn().mockResolvedValue([
                {
                  id: 'shipment-1',
                  orderId,
                  subOrderId,
                  carrierCode: options.carrierCode ?? 'GHTK',
                  shippingStatus: options.shippingStatus,
                },
              ]),
            };
          }
          if (table === schema.orderItems) {
            return {
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockResolvedValue([
                  {
                    id: 'item-1',
                    orderId,
                    productId: 'prod-1',
                    productNameSnapshot: 'Mật ong hoa rừng',
                    variantNameSnapshot: 'Hũ 500ml',
                    thumbnailUrlSnapshot: 'https://example.com/item.png',
                    quantity: 1,
                    unitPriceMinor: 250000,
                  },
                ]),
              }),
            };
          }
          if (table === schema.productReviews) {
            return {
              where: vi.fn().mockResolvedValue([]),
            };
          }
          return {};
        }),
      })),
    };
  }

  beforeEach(() => {
    mockStorage = {};
  });

  it('đơn hàng vừa được vendor xác nhận: trả về PROCESSING với nhãn ĐANG CHUẨN BỊ HÀNG', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PROCESSING',
      subStatus: 'CONFIRMED',
      shippingStatus: 'READY_TO_PICK',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId);

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('PROCESSING');
    expect(orders[0]?.statusLabel).toBe('ĐANG CHUẨN BỊ HÀNG');
    expect(orders[0]?.shippingCarrier).toBe('GIAO HÀNG TIẾT KIỆM');
  });

  it('đơn hàng đang luân chuyển: trả về SHIPPING với nhãn ĐANG VẬN CHUYỂN', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PROCESSING',
      subStatus: 'SHIPPING',
      shippingStatus: 'IN_TRANSIT',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId);

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('SHIPPING');
    expect(orders[0]?.statusLabel).toBe('ĐANG VẬN CHUYỂN');
  });

  it('shipper đang đi phát hàng: trả về DELIVERING với nhãn ĐANG GIAO HÀNG', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PROCESSING',
      subStatus: 'SHIPPING',
      shippingStatus: 'OUT_FOR_DELIVERY',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId);

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('DELIVERING');
    expect(orders[0]?.statusLabel).toBe('ĐANG GIAO HÀNG');
  });

  it('shipper đã giao hàng thành công: trả về DELIVERED với nhãn ĐÃ GIAO HÀNG', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PROCESSING',
      subStatus: 'DELIVERED',
      shippingStatus: 'DELIVERED',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId);

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('DELIVERED');
    expect(orders[0]?.statusLabel).toBe('ĐÃ GIAO HÀNG');
  });

  it('khách đã xác nhận nhận hàng: trả về COMPLETED với nhãn HOÀN THÀNH', async () => {
    const mockTx = createMockTx({
      orderStatus: 'COMPLETED',
      subStatus: 'COMPLETED',
      shippingStatus: 'DELIVERED',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId);

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('COMPLETED');
    expect(orders[0]?.statusLabel).toBe('HOÀN THÀNH');
  });

  it('lọc tab DELIVERING (Đang giao): bao gồm cả đơn hàng DELIVERED (Đã giao hàng thành công) thanh toán online PAID', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PAID',
      subStatus: 'DELIVERED',
      shippingStatus: 'DELIVERED',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId, 'DELIVERING');

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('DELIVERED');
    expect(orders[0]?.statusLabel).toBe('ĐÃ GIAO HÀNG');
  });

  it('lọc tab DELIVERING (Đang giao): bao gồm cả đơn hàng SHIPPING (Đang vận chuyển)', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PAID',
      subStatus: 'SHIPPING',
      shippingStatus: 'IN_TRANSIT',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const orders = await service.getOrders(mockUserId, 'DELIVERING');

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('SHIPPING');
    expect(orders[0]?.statusLabel).toBe('ĐANG VẬN CHUYỂN');
  });
});
