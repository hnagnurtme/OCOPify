import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { CartRepository } from '@/modules/cart/cart.repository.js';
import type { CartItemQueryResult } from '@/modules/cart/cart.types.js';
import { CheckoutService } from '@/modules/checkout/checkout.service.js';
import type { OutboxWorkerService } from '@/modules/checkout/outbox-worker.service.js';
import type { PaymentWebhookService } from '@/modules/checkout/payment-webhook.service.js';
import type { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import type { PaymentGatewayRegistry } from '@/modules/payments/registry/payment-gateway.registry.js';

describe('CheckoutService - COD Checkout Flow (TDD)', () => {
  let service: CheckoutService;
  let mockTxManager: Partial<TransactionManager>;
  let mockCartRepo: Partial<CartRepository>;
  let mockGatewayRegistry: Partial<PaymentGatewayRegistry>;
  let mockLedgerService: Partial<FinancialLedgerService>;
  let mockWebhookService: Partial<PaymentWebhookService>;
  let mockOutboxWorker: Partial<OutboxWorkerService>;
  let mockConfig: Partial<AppConfig>;

  const userId = '11111111-1111-1111-1111-111111111111';
  const addressId = '22222222-2222-2222-2222-222222222222';

  const createMockDbQuery = (data: unknown) => {
    const list = Array.isArray(data) ? data : [data];
    const chain: any = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockImplementation(() => Promise.resolve(list)),
      for: vi.fn().mockImplementation(() => Promise.resolve(list)),
      returning: vi.fn().mockImplementation(() => Promise.resolve(list)),
      execute: vi.fn().mockImplementation(() => Promise.resolve(list)),
      then: (resolve: any, reject: any) => Promise.resolve(list).then(resolve, reject),
    };
    return chain;
  };

  const createInsertChain = (data: unknown) => {
    const chain: any = {
      values: vi.fn().mockReturnThis(),
      returning: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
      execute: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
    };
    return chain;
  };

  const createUpdateChain = (data: unknown) => {
    const chain: any = {
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      returning: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
      execute: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
    };
    return chain;
  };

  const createDeleteChain = () => {
    const chain: any = {
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([]),
    };
    return chain;
  };

  let mockTx: any;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      insert: vi.fn().mockImplementation(() => createInsertChain([])),
      update: vi.fn().mockImplementation(() => createUpdateChain([])),
      delete: vi.fn().mockImplementation(() => createDeleteChain()),
    };

    mockTxManager = {
      runAsAdmin: vi.fn().mockImplementation((_tag: string, cb: (tx: Tx) => Promise<unknown>) => {
        return cb(mockTx as unknown as Tx);
      }),
    };

    mockCartRepo = {
      findCartByUserId: vi.fn().mockResolvedValue({
        id: 'cart-1',
        buyerId: userId,
        selectedAddressId: addressId,
        appliedPlatformVoucherId: null,
      }),
      findAppliedVendorVouchers: vi.fn().mockResolvedValue(new Map()),
      countCustomerFaultRtos: vi.fn().mockResolvedValue(0),
      findAppliedPlatformVoucher: vi.fn().mockResolvedValue(null),
    };

    mockGatewayRegistry = {
      getAdapterByMethod: vi.fn(),
    };

    mockLedgerService = {};
    mockWebhookService = {};
    mockOutboxWorker = {
      notifyImmediateWakeup: vi.fn().mockResolvedValue(undefined),
    };
    mockConfig = {
      webOrigin: 'http://localhost:3000',
    };

    service = new CheckoutService(
      mockTxManager as TransactionManager,
      mockCartRepo as CartRepository,
      mockGatewayRegistry as PaymentGatewayRegistry,
      mockLedgerService as FinancialLedgerService,
      mockWebhookService as PaymentWebhookService,
      mockOutboxWorker as OutboxWorkerService,
      mockConfig as AppConfig,
    );
  });

  it('từ chối đặt hàng COD khi giỏ hàng có hàng tươi sống giao liên vùng (isCodEligible = false)', async () => {
    // 1. Idempotency check trước transaction: không có đơn cũ
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    // 2. Idempotency check trong transaction: không có đơn cũ
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    // 3. Query Buyer info
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: userId,
          fullName: 'Nguyễn Văn A',
          email: 'buyer@ocopify.vn',
          phoneNumber: '0901234567',
        },
      ]),
    );

    // 4. Query Delivery Address (Giao ra Hà Nội - Bắc Bộ)
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: addressId,
          userId,
          recipientName: 'Nguyễn Văn A',
          recipientPhone: '0901234567',
          addressLine: 'Số 10 Hàng Gai',
          provinceId: 'prov-hanoi',
          provinceCode: 'HN',
          provinceName: 'Hà Nội',
          districtName: 'Hoàn Kiếm',
          wardName: 'Hàng Gai',
          streetAddress: 'Số 10 Hàng Gai, Hoàn Kiếm, Hà Nội',
          regionId: 'region-bacbo',
        },
      ]),
    );

    // Mock Cart Item: Dâu tây tươi Đà Lạt (shelfLifeDays = 3) thuộc Tây Nguyên -> Giao ra Bắc Bộ là liên vùng!
    const freshCartItem: CartItemQueryResult = {
      itemId: 'cart-item-fresh',
      cartId: 'cart-1',
      productId: 'prod-fresh',
      variantId: 'var-fresh',
      quantity: 2,
      isSelected: true,
      unitPriceSnapshotMinor: 150000n,
      productName: 'Dâu tây tươi Đà Lạt',
      productSlug: 'dau-tay-tuoi-da-lat',
      productSummary: 'Dâu chín tự nhiên',
      productStatus: 'PUBLISHED',
      productDeletedAt: null,
      shelfLifeDays: 3,
      isPerishable: true,
      variantName: 'Hộp 500g',
      variantSku: 'DAU-500G',
      variantPriceMinor: 150000n,
      variantStockQuantity: 50,
      variantAttributes: {
        unitLabel: 'Hộp',
        shipping: { weightGrams: 500 },
      },
      variantIsActive: true,
      variantDeletedAt: null,
      flashSalePriceMinor: null,
      vendorId: 'vendor-lamdong',
      vendorName: 'HTX Nông Sản Đà Lạt',
      vendorSlug: 'htx-da-lat',
      vendorIsActive: true,
      vendorOperationalStatus: 'READY_FOR_SALE',
      vendorProvinceId: 'prov-lamdong',
      vendorProvinceName: 'Lâm Đồng',
      vendorRegionId: 'region-taynguyen',
      thumbnailUrl: null,
    };

    mockCartRepo.findCartItemsWithDetails = vi.fn().mockResolvedValue([freshCartItem]);

    // 5. Query locked productVariants for update
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'var-fresh',
          name: 'Hộp 500g',
          stockQuantity: 50,
          isActive: true,
          deletedAt: null,
        },
      ]),
    );

    await expect(
      service.placeOrder(userId, {
        addressId,
        paymentMethod: 'COD',
        buyerNote: 'Giao giờ hành chính',
        idempotencyKey: 'test-idemp-01',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('tạo thành công đơn COD cho Hàng khô toàn quốc: Order status PROCESSING, subOrder AWAITING_CONFIRMATION, tạo shipments và không gọi Payment Gateway', async () => {
    // 1. Idempotency check trước transaction: không có đơn cũ
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    // 2. Idempotency check trong transaction: không có đơn cũ
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    // 3. Query Buyer info
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: userId,
          fullName: 'Trần Thị B',
          email: 'buyer2@ocopify.vn',
          phoneNumber: '0988776655',
        },
      ]),
    );

    // 4. Query Delivery Address
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: addressId,
          userId,
          recipientName: 'Trần Thị B',
          recipientPhone: '0988776655',
          addressLine: '123 CMT8',
          provinceId: 'prov-hcm',
          provinceCode: 'HCM',
          provinceName: 'TP. Hồ Chí Minh',
          districtName: 'Quận 3',
          wardName: 'Phường 4',
          streetAddress: '123 CMT8, Phường 4, Quận 3',
          regionId: 'region-nambo',
        },
      ]),
    );

    // Mock Cart Item: Trà ô long Mộc Châu (shelfLifeDays = 365, hàng khô) -> Cho phép COD toàn quốc!
    const dryCartItem: CartItemQueryResult = {
      itemId: 'cart-item-dry',
      cartId: 'cart-1',
      productId: 'prod-dry',
      variantId: 'var-dry',
      quantity: 1,
      isSelected: true,
      unitPriceSnapshotMinor: 120000n,
      productName: 'Trà Ô Long Hà Giang OCOP 4 sao',
      productSlug: 'tra-o-long-ha-giang',
      productSummary: 'Trà sấy khô đóng túi hút chân không',
      productStatus: 'PUBLISHED',
      productDeletedAt: null,
      shelfLifeDays: 365,
      isPerishable: false,
      variantName: 'Gói 200g',
      variantSku: 'TRA-200G',
      variantPriceMinor: 120000n,
      variantStockQuantity: 100,
      variantAttributes: {
        unitLabel: 'Gói',
        shipping: { weightGrams: 200 },
      },
      variantIsActive: true,
      variantDeletedAt: null,
      flashSalePriceMinor: null,
      vendorId: 'vendor-hagiang',
      vendorName: 'HTX Chè Hà Giang',
      vendorSlug: 'htx-che-ha-giang',
      vendorIsActive: true,
      vendorOperationalStatus: 'READY_FOR_SALE',
      vendorProvinceId: 'prov-hagiang',
      vendorProvinceName: 'Hà Giang',
      vendorRegionId: 'region-bacbo',
      thumbnailUrl: null,
    };

    mockCartRepo.findCartItemsWithDetails = vi.fn().mockResolvedValue([dryCartItem]);

    // 5. Query locked productVariants for update
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'var-dry',
          name: 'Gói 200g',
          stockQuantity: 100,
          isActive: true,
          deletedAt: null,
        },
      ]),
    );

    // 6. Query certifications
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          productId: 'prod-dry',
          starRating: 4,
          certificateNumber: 'OCOP-HG-002',
        },
      ]),
    );

    // 7. Query category of each product, for the commission rate
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([{ productId: 'prod-dry', slug: 'thao-duoc-va-tra', parentSlug: null }]),
    );

    // Capture inserted records
    let insertedOrderData: any = null;
    let insertedSubOrderData: any = null;
    let insertedShipmentData: any = null;

    mockTx.insert.mockImplementation((table: any) => {
      return {
        values: vi.fn().mockImplementation((val: any) => {
          if (!insertedOrderData) {
            insertedOrderData = val;
          } else if (!insertedSubOrderData) {
            insertedSubOrderData = val;
          } else if (!insertedShipmentData) {
            insertedShipmentData = val;
          }
          return {
            returning: vi.fn().mockResolvedValue([
              {
                id: 'gen-uuid-1',
                orderCode: 'OCOP-20261023-999999',
                subOrderCode: 'OCOP-20261023-999999-01',
                grandTotalMinor: val?.grandTotalMinor ?? val?.subOrderPayableMinor ?? 158000,
                status: val?.status ?? 'PROCESSING',
                payableMinor: val?.payableMinor ?? 158000,
                buyerId: userId,
                vendorId: 'vendor-hagiang',
                orderId: 'gen-uuid-1',
                shippingStatus: val?.shippingStatus ?? 'READY_TO_PICK',
                codStatus: val?.codStatus ?? 'UNCOLLECTED',
                codAmountMinor: val?.codAmountMinor ?? 158000,
                payoutStatus: val?.payoutStatus ?? 'HOLDING',
              },
            ]),
            execute: vi.fn().mockResolvedValue([]),
          };
        }),
      };
    });

    // Mock getOrderDetail queries: order, subOrders, orderItems, payments, stateHistory, disputeEvidences
    const mockOrderRecord = {
      id: 'gen-uuid-1',
      orderCode: 'OCOP-20261023-999999',
      buyerId: userId,
      status: 'PROCESSING',
      paymentMethod: 'COD',
      grandTotalMinor: 158000,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // getOrderDetail tx query
    vi.spyOn(service, 'getOrderDetail').mockResolvedValue({
      id: 'gen-uuid-1',
      orderCode: 'OCOP-20261023-999999',
      status: 'PROCESSING',
      paymentMethod: 'COD',
      grandTotalMinor: 158000,
      subOrders: [
        {
          id: 'sub-order-1',
          subOrderCode: 'OCOP-20261023-999999-01',
          status: 'AWAITING_CONFIRMATION',
          payoutStatus: 'HOLDING',
          items: [],
          shipping: {
            trackingCode: 'GHTK-OCOP-999999-01',
            carrierCode: 'GHTK',
            shippingStatus: 'READY_TO_PICK',
            codStatus: 'UNCOLLECTED',
            codAmountMinor: 158000,
          },
        } as any,
      ],
    } as any);

    const result = await service.placeOrder(userId, {
      addressId,
      paymentMethod: 'COD',
      buyerNote: 'Giao hàng cẩn thận',
      idempotencyKey: 'test-idemp-02',
    });

    expect(insertedSubOrderData.commissionRateBps).toBe(400);
    expect(insertedSubOrderData.commissionAmountMinor).toBe(
      Math.floor(insertedSubOrderData.subOrderValueMinor * 0.04),
    );

    // 1. Kiểm tra Order được tạo với trạng thái PROCESSING ngay (không chờ quét QR hay thanh toán online)
    expect(insertedOrderData.status).toBe('PROCESSING');
    expect(insertedOrderData.selectedPaymentMethod).toBe('COD');

    // 2. Kiểm tra Sub-order được tạo với trạng thái AWAITING_CONFIRMATION và payoutStatus là HOLDING
    expect(insertedSubOrderData.status).toBe('AWAITING_CONFIRMATION');
    expect(insertedSubOrderData.payoutStatus).toBe('HOLDING');

    // 3. Kiểm tra Shipment được khởi tạo với READY_TO_PICK, UNCOLLECTED và codAmountMinor > 0
    expect(insertedShipmentData.shippingStatus).toBe('READY_TO_PICK');
    expect(insertedShipmentData.codStatus).toBe('UNCOLLECTED');
    expect(insertedShipmentData.codAmountMinor).toBeGreaterThan(0);
    expect(insertedShipmentData.carrierCode).toBe('GHTK');

    // 4. Kiểm tra Adapter Payment Gateway không bao giờ bị gọi đối với đơn COD
    expect(mockGatewayRegistry.getAdapterByMethod).not.toHaveBeenCalled();

    // 5. Kết quả trả về chứa thông tin đơn hàng
    expect(result.orderCode).toBe('OCOP-20261023-999999');
    expect(result.status).toBe('PROCESSING');
  });
});
