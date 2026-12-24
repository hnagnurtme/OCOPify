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
          if (table === schema.refunds) {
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

    const { items: orders, meta } = await service.getOrders(mockUserId);

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('PROCESSING');
    expect(orders[0]?.statusLabel).toBe('ĐANG CHUẨN BỊ HÀNG');
    expect(orders[0]?.shippingCarrier).toBe('GIAO HÀNG TIẾT KIỆM');
    expect(meta).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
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

    const { items: orders } = await service.getOrders(mockUserId);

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

    const { items: orders } = await service.getOrders(mockUserId);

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

    const { items: orders } = await service.getOrders(mockUserId);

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

    const { items: orders } = await service.getOrders(mockUserId);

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

    const { items: orders } = await service.getOrders(mockUserId, 'DELIVERING');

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

    const { items: orders } = await service.getOrders(mockUserId, 'DELIVERING');

    expect(orders).toHaveLength(1);
    expect(orders[0]?.status).toBe('SHIPPING');
    expect(orders[0]?.statusLabel).toBe('ĐANG VẬN CHUYỂN');
  });

  it('đơn hàng có khiếu nại hoàn tiền: chuyển sang trạng thái RETURN_REFUND và không xuất hiện trong tab DELIVERING', async () => {
    const mockTx = createMockTx({
      orderStatus: 'PAID',
      subStatus: 'DISPUTED',
      shippingStatus: 'DELIVERED',
    });
    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    // Khi xem tab Tất cả hoặc RETURN_REFUND
    const { items: allOrders } = await service.getOrders(mockUserId, 'ALL');
    expect(allOrders).toHaveLength(1);
    expect(allOrders[0]?.status).toBe('RETURN_REFUND');
    expect(allOrders[0]?.statusLabel).toBe('ĐANG XỬ LÝ TRẢ HÀNG / HOÀN TIỀN');

    const { items: refundOrders } = await service.getOrders(mockUserId, 'RETURN_REFUND');
    expect(refundOrders).toHaveLength(1);
    expect(refundOrders[0]?.status).toBe('RETURN_REFUND');

    // Đơn hàng bị loại trừ khỏi tab Đang giao
    const { items: deliveringOrders } = await service.getOrders(mockUserId, 'DELIVERING');
    expect(deliveringOrders).toHaveLength(0);
  });

  it('hỗ trợ phân trang đơn hàng chuẩn xác theo page và limit', async () => {
    const mockTx = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === schema.orders) {
            return {
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([
                    {
                      id: 'ord-1',
                      orderCode: 'OCOP-1',
                      status: 'COMPLETED',
                      grandTotalMinor: 100000,
                      createdAt: new Date('2026-10-23T15:00:00Z'),
                    },
                    {
                      id: 'ord-2',
                      orderCode: 'OCOP-2',
                      status: 'COMPLETED',
                      grandTotalMinor: 200000,
                      createdAt: new Date('2026-10-22T15:00:00Z'),
                    },
                    {
                      id: 'ord-3',
                      orderCode: 'OCOP-3',
                      status: 'COMPLETED',
                      grandTotalMinor: 300000,
                      createdAt: new Date('2026-10-21T15:00:00Z'),
                    },
                  ]),
                }),
              }),
            };
          }
          if (table === schema.subOrders) {
            return {
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockResolvedValue([]),
              }),
            };
          }
          if (table === schema.shipments || table === schema.refunds) {
            return {
              where: vi.fn().mockResolvedValue([]),
            };
          }
          if (table === schema.orderItems) {
            return {
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockResolvedValue([]),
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

    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    // Trang 1 với limit = 2
    const page1 = await service.getOrders(mockUserId, 'ALL', undefined, 1, 2);
    expect(page1.items).toHaveLength(2);
    expect(page1.items[0]?.orderCode).toBe('OCOP-1');
    expect(page1.items[1]?.orderCode).toBe('OCOP-2');
    expect(page1.meta).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    // Trang 2 với limit = 2
    const page2 = await service.getOrders(mockUserId, 'ALL', undefined, 2, 2);
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0]?.orderCode).toBe('OCOP-3');
    expect(page2.meta).toEqual({
      page: 2,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
  });

  it('hỗ trợ phân trang kho voucher và trả về meta phân trang', async () => {
    const mockTx = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => {
          if (table === schema.refunds) {
            return {
              leftJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockResolvedValue([]),
              }),
              where: vi.fn().mockResolvedValue([]),
            };
          }
          if (table === schema.platformVouchers) {
            return {
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([
                    {
                      id: 'pv-1',
                      code: 'PLAT-1',
                      title: 'Platform Voucher 1',
                      description: 'Desc 1',
                      voucherScope: 'ORDER_DISCOUNT',
                      discountType: 'FIXED_AMOUNT',
                      discountValue: 10000,
                      minOrderValueMinor: 0n,
                      maxDiscountMinor: null,
                      expiresAt: new Date(Date.now() + 86400000),
                    },
                    {
                      id: 'pv-2',
                      code: 'PLAT-2',
                      title: 'Platform Voucher 2',
                      description: 'Desc 2',
                      voucherScope: 'ORDER_DISCOUNT',
                      discountType: 'FIXED_AMOUNT',
                      discountValue: 20000,
                      minOrderValueMinor: 0n,
                      maxDiscountMinor: null,
                      expiresAt: new Date(Date.now() + 86400000),
                    },
                  ]),
                }),
              }),
            };
          }
          if (table === schema.vendorVouchers) {
            return {
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockReturnValue({
                  orderBy: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue([]),
                  }),
                }),
              }),
            };
          }
          return {};
        }),
      })),
    };

    mockTxManager = {
      run: vi.fn().mockImplementation((_opts, cb: (tx: unknown) => Promise<unknown>) => cb(mockTx)),
    };
    service = new UserProfileService(
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );

    const result = await service.getVouchers(mockUserId, 'ALL', undefined, 1, 6);
    expect(result.items).toHaveLength(2);
    expect(result.meta).toEqual({
      page: 1,
      limit: 6,
      total: 2,
      totalPages: 1,
    });
  });
});
