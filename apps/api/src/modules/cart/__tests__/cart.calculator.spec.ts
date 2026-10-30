import { describe, expect, it } from 'vitest';

import { CartFinancialCalculator } from '@/modules/cart/cart.calculator.js';
import type {
  AppliedPlatformVoucherRecord,
  AppliedVendorVoucherRecord,
  CartItemQueryResult,
  SelectedDeliveryAddressRecord,
} from '@/modules/cart/cart.types.js';

// ============================================================================
// TEST FIXTURE FACTORIES & HELPERS
// ============================================================================

function createMockCartItem(overrides: Partial<CartItemQueryResult> = {}): CartItemQueryResult {
  const defaultVendorId = overrides.vendorId ?? 'vendor-1';
  return {
    itemId: 'item-1',
    cartId: 'cart-1',
    quantity: 1,
    isSelected: true,
    unitPriceSnapshotMinor: 100000n,
    productId: 'prod-1',
    productName: 'Chè Shan Tuyết Cổ Thụ Hà Giang',
    productSlug: 'che-shan-tuyet-co-thu-ha-giang',
    productSummary: 'Chè búp 1 tôm 2 lá',
    productStatus: 'PUBLISHED',
    productDeletedAt: null,
    variantId: 'variant-1',
    variantName: 'Hộp 200g',
    variantSku: 'CSN-200G',
    variantPriceMinor: 100000n,
    variantStockQuantity: 50,
    variantIsActive: true,
    variantDeletedAt: null,
    variantAttributes: {
      unitLabel: 'Hộp',
      shipping: {
        weightGrams: 500,
      },
      customAttributes: [{ key: 'weight', label: 'Khối lượng', value: '200', unit: 'g' }],
    },
    vendorId: defaultVendorId,
    vendorName: 'HTX Chè Shan Tuyết Hà Giang',
    vendorSlug: 'htx-che-shan-tuyet',
    vendorIsActive: true,
    vendorOperationalStatus: 'READY_FOR_SALE',
    vendorProvinceId: 'prov-ha-giang',
    vendorProvinceName: 'Hà Giang',
    vendorRegionId: 'region-bac-bo',
    thumbnailUrl: '/media/che-shan-tuyet.jpg',
    flashSalePriceMinor: null,
    ...overrides,
  };
}

function createMockVendorVoucher(
  vendorId: string,
  overrides: Partial<AppliedVendorVoucherRecord> = {},
): AppliedVendorVoucherRecord {
  const now = new Date();
  return {
    vendorId,
    voucherId: `voucher-${vendorId}`,
    code: `HTX_${vendorId.toUpperCase()}`,
    title: 'Giảm giá tri ân HTX',
    discountType: 'FIXED_AMOUNT',
    discountValue: 20000,
    minOrderValueMinor: 50000n,
    maxDiscountMinor: null,
    usageLimit: 100,
    usedCount: 5,
    startsAt: new Date(now.getTime() - 86400000), // 1 day ago
    expiresAt: new Date(now.getTime() + 86400000 * 7), // in 7 days
    isActive: true,
    ...overrides,
  };
}

function createMockPlatformVoucher(
  overrides: Partial<AppliedPlatformVoucherRecord> = {},
): AppliedPlatformVoucherRecord {
  const now = new Date();
  return {
    id: 'platform-voucher-1',
    code: 'OCOP50K',
    title: 'Đại tiệc OCOP toàn sàn giảm 50.000đ',
    voucherScope: 'ORDER_DISCOUNT',
    discountType: 'FIXED_AMOUNT',
    discountValue: 50000,
    minOrderValueMinor: 100000n,
    maxDiscountMinor: null,
    usageLimit: 1000,
    usedCount: 15,
    startsAt: new Date(now.getTime() - 86400000),
    expiresAt: new Date(now.getTime() + 86400000 * 7),
    isActive: true,
    ...overrides,
  };
}

function createMockAddress(
  overrides: Partial<SelectedDeliveryAddressRecord> = {},
): SelectedDeliveryAddressRecord {
  return {
    id: 'addr-1',
    recipientName: 'Nguyễn Văn A',
    recipientPhone: '0987654321',
    provinceId: 'prov-ha-giang',
    provinceName: 'Hà Giang',
    districtName: 'Vị Xuyên',
    wardName: 'Thị trấn Vị Xuyên',
    streetAddress: 'Số 12 Tổ 3',
    regionId: 'region-bac-bo',
    ...overrides,
  };
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('CartFinancialCalculator', () => {
  // --------------------------------------------------------------------------
  // 1. SHIPPING FEE ESTIMATOR TESTS (Per-HTX)
  // --------------------------------------------------------------------------
  describe('estimateShippingFee', () => {
    it('tính cước Nội tỉnh chuẩn xác (18.000đ cho 1.000g đầu + 3.000đ/500g tiếp theo)', () => {
      const params = {
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        customerProvinceId: 'prov-hanoi',
        customerRegionId: 'region-bac',
      };

      // <= 1.000g
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 100 }),
      ).toBe(18000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 500 }),
      ).toBe(18000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1000 }),
      ).toBe(18000);

      // > 1.000g theo từng nấc 500g (ceil)
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1001 }),
      ).toBe(21000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1500 }),
      ).toBe(21000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1501 }),
      ).toBe(24000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 2000 }),
      ).toBe(24000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 3200 }),
      ).toBe(33000); // 18k + ceil(2200/500=5)*3k = 33k
    });

    it('tính cước Nội vùng chuẩn xác (28.000đ cho 1.000g đầu + 5.000đ/500g tiếp theo)', () => {
      const params = {
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        customerProvinceId: 'prov-haiphong',
        customerRegionId: 'region-bac',
      };

      // <= 1.000g
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 500 }),
      ).toBe(28000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1000 }),
      ).toBe(28000);

      // > 1.000g
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1200 }),
      ).toBe(33000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1500 }),
      ).toBe(33000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 2000 }),
      ).toBe(38000);
    });

    it('tính cước Liên vùng chuẩn xác (38.000đ cho 1.000g đầu + 7.000đ/500g tiếp theo)', () => {
      const params = {
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        customerProvinceId: 'prov-tphcm',
        customerRegionId: 'region-nam',
      };

      // <= 1.000g
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 500 }),
      ).toBe(38000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1000 }),
      ).toBe(38000);

      // > 1.000g
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1200 }),
      ).toBe(45000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 1500 }),
      ).toBe(45000);
      expect(
        CartFinancialCalculator.estimateShippingFee({ ...params, totalWeightGrams: 2000 }),
      ).toBe(52000);
    });

    it('áp dụng mức phí mặc định khi chưa có địa chỉ nhận hàng hoặc địa chỉ khuyết vùng', () => {
      // Khi deliveryAddress là null
      const feeNoAddress = CartFinancialCalculator.estimateShippingFee({
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        customerProvinceId: null,
        customerRegionId: null,
        totalWeightGrams: 500,
      });
      expect(feeNoAddress).toBe(28000);

      // Vượt 1.000g với địa chỉ khuyết
      const feeHeavy = CartFinancialCalculator.estimateShippingFee({
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        customerProvinceId: null,
        customerRegionId: null,
        totalWeightGrams: 1500,
      });
      expect(feeHeavy).toBe(33000);
    });

    it('xử lý biên trọng lượng nhỏ hoặc bằng 0: tối thiểu 100g không gây lỗi', () => {
      const fee = CartFinancialCalculator.estimateShippingFee({
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        customerProvinceId: 'prov-hanoi',
        customerRegionId: 'region-bac',
        totalWeightGrams: 0,
      });
      expect(fee).toBe(18000);
    });
  });

  // --------------------------------------------------------------------------
  // 2. MULTI-VENDOR SUB-ORDER SPLITTING PRECURSOR
  // --------------------------------------------------------------------------
  describe('Multi-vendor Sub-order Splitting Precursor', () => {
    it('gom nhóm chính xác sản phẩm theo từng Hợp tác xã (HTX)', () => {
      const itemVendor1A = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        vendorName: 'HTX Chè Mộc Châu',
        variantPriceMinor: 120000n,
        quantity: 2,
      });
      const itemVendor1B = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-1',
        vendorName: 'HTX Chè Mộc Châu',
        variantPriceMinor: 80000n,
        quantity: 1,
      });
      const itemVendor2 = createMockCartItem({
        itemId: 'i3',
        vendorId: 'vendor-2',
        vendorName: 'HTX Gạo ST25 Sóc Trăng',
        variantPriceMinor: 250000n,
        quantity: 1,
      });

      const result = CartFinancialCalculator.calculate({
        items: [itemVendor1A, itemVendor1B, itemVendor2],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups).toHaveLength(2);
      expect(result.totalDistinctItems).toBe(3);
      expect(result.selectedItemCount).toBe(3);
      expect(result.selectedTotalQuantity).toBe(4);
      expect(result.allSelected).toBe(true);

      const group1 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-1');
      const group2 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-2');

      expect(group1).toBeDefined();
      expect(group1?.items).toHaveLength(2);
      expect(group1?.allVendorItemsSelected).toBe(true);
      expect(group1?.subOrderQuote.rawSubtotalMinor).toBe(120000 * 2 + 80000 * 1);

      expect(group2).toBeDefined();
      expect(group2?.items).toHaveLength(1);
      expect(group2?.allVendorItemsSelected).toBe(true);
      expect(group2?.subOrderQuote.rawSubtotalMinor).toBe(250000);
    });

    it('xác định chính xác allVendorItemsSelected khi chỉ chọn một phần hàng của HTX', () => {
      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        isSelected: true,
      });
      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-1',
        isSelected: false,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.allSelected).toBe(false);
      expect(result.selectedItemCount).toBe(1);
      expect(result.vendorGroups[0]?.allVendorItemsSelected).toBe(false);
    });

    it('không tính tiền hàng và phí ship cho đơn con nếu không có sản phẩm nào được tick chọn', () => {
      const item = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        isSelected: false,
        variantPriceMinor: 150000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      const group = result.vendorGroups[0]!;
      expect(group.subOrderQuote.rawSubtotalMinor).toBe(0);
      expect(group.subOrderQuote.estimatedShippingFeeMinor).toBe(0);
      expect(group.subOrderQuote.totalWeightGrams).toBe(0);
      expect(group.subOrderQuote.subOrderPayableMinor).toBe(0);
      expect(result.summary.rawMerchandiseSubtotalMinor).toBe(0);
      expect(result.summary.totalShippingFeeMinor).toBe(0);
      expect(result.summary.canCheckout).toBe(false);
    });

    it('tích lũy chính xác tổng trọng lượng totalWeightGrams = sum(weightGrams * quantity) cho từng đơn con', () => {
      // 2 mặt hàng cùng HTX:
      // Item 1: 600g x 2 cái = 1.200g
      // Item 2: 400g x 3 cái = 1.200g
      // Tổng trọng lượng đơn con = 2.400g
      // Giao nội tỉnh: 1.000g đầu (18k) + ceil(1400/500=3) x 3k = 27.000đ
      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        vendorProvinceId: 'prov-hanoi',
        quantity: 2,
        variantAttributes: { shipping: { weightGrams: 600 } },
      });
      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-1',
        vendorProvinceId: 'prov-hanoi',
        quantity: 3,
        variantAttributes: { shipping: { weightGrams: 400 } },
      });

      const deliveryAddress = createMockAddress({
        provinceId: 'prov-hanoi',
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress,
      });

      const subOrder = result.vendorGroups[0]!.subOrderQuote;
      expect(subOrder.totalWeightGrams).toBe(2400);
      expect(subOrder.estimatedShippingFeeMinor).toBe(27000);
    });
  });

  // --------------------------------------------------------------------------
  // 3. PRICING & FLASH SALE RESOLUTION
  // --------------------------------------------------------------------------
  describe('Pricing & Flash Sale Resolution', () => {
    it('ưu tiên flashSalePriceMinor khi chiến dịch Flash Sale đang diễn ra', () => {
      const item = createMockCartItem({
        variantPriceMinor: 200000n,
        flashSalePriceMinor: 149000n,
        quantity: 3,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      const calculatedItem = result.vendorGroups[0]!.items[0]!;
      expect(calculatedItem.isFlashSaleApplied).toBe(true);
      expect(calculatedItem.unitPriceMinor).toBe(149000);
      expect(calculatedItem.originalUnitPriceMinor).toBe(200000);
      expect(calculatedItem.lineTotalMinor).toBe(149000 * 3);
      expect(result.summary.rawMerchandiseSubtotalMinor).toBe(149000 * 3);
    });

    it('dùng variantPriceMinor khi không có Flash Sale hoặc flashSalePriceMinor là null / 0', () => {
      const itemNoSale = createMockCartItem({
        itemId: 'i1',
        variantPriceMinor: 150000n,
        flashSalePriceMinor: null,
        quantity: 2,
      });
      const itemZeroSale = createMockCartItem({
        itemId: 'i2',
        variantPriceMinor: 100000n,
        flashSalePriceMinor: 0n,
        quantity: 1,
      });

      const result = CartFinancialCalculator.calculate({
        items: [itemNoSale, itemZeroSale],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      const item1 = result.vendorGroups[0]!.items[0]!;
      const item2 = result.vendorGroups[0]!.items[1]!;

      expect(item1.isFlashSaleApplied).toBe(false);
      expect(item1.unitPriceMinor).toBe(150000);
      expect(item1.lineTotalMinor).toBe(300000);

      expect(item2.isFlashSaleApplied).toBe(false);
      expect(item2.unitPriceMinor).toBe(100000);
      expect(item2.lineTotalMinor).toBe(100000);
    });
  });

  // --------------------------------------------------------------------------
  // 4. AVAILABILITY & STOCK CHECKS
  // --------------------------------------------------------------------------
  describe('Availability & Stock Checks', () => {
    it('đánh dấu AVAILABLE khi sản phẩm, biến thể và HTX đều sẵn sàng, còn đủ tồn kho', () => {
      const item = createMockCartItem({
        productStatus: 'PUBLISHED',
        productDeletedAt: null,
        variantIsActive: true,
        variantDeletedAt: null,
        vendorIsActive: true,
        vendorOperationalStatus: 'READY_FOR_SALE',
        variantStockQuantity: 10,
        quantity: 5,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.items[0]!.availabilityStatus).toBe('AVAILABLE');
      expect(result.summary.canCheckout).toBe(true);
    });

    it('đánh dấu OUT_OF_STOCK khi variantStockQuantity <= 0', () => {
      const itemZero = createMockCartItem({
        variantStockQuantity: 0,
        quantity: 1,
      });

      const result = CartFinancialCalculator.calculate({
        items: [itemZero],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.items[0]!.availabilityStatus).toBe('OUT_OF_STOCK');
      expect(result.summary.canCheckout).toBe(false);
    });

    it('đánh dấu INSUFFICIENT_STOCK khi số lượng trong giỏ vượt tồn kho khả dụng', () => {
      const item = createMockCartItem({
        variantStockQuantity: 5,
        quantity: 10,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.items[0]!.availabilityStatus).toBe('INSUFFICIENT_STOCK');
      expect(result.summary.canCheckout).toBe(false);
    });

    it('đánh dấu UNAVAILABLE khi sản phẩm, biến thể hoặc HTX bị vô hiệu hóa / tạm dừng', () => {
      const testCases: Partial<CartItemQueryResult>[] = [
        { productStatus: 'DRAFT' },
        { productStatus: 'ARCHIVED' },
        { productDeletedAt: new Date() },
        { variantIsActive: false },
        { variantDeletedAt: new Date() },
        { vendorIsActive: false },
        { vendorOperationalStatus: 'SUSPENDED' },
        { vendorOperationalStatus: 'PENDING_APPROVAL' },
      ];

      for (const override of testCases) {
        const item = createMockCartItem(override);
        const result = CartFinancialCalculator.calculate({
          items: [item],
          vendorVouchersMap: new Map(),
          platformVoucher: null,
          deliveryAddress: null,
        });

        expect(result.vendorGroups[0]!.items[0]!.availabilityStatus).toBe('UNAVAILABLE');
        expect(result.summary.canCheckout).toBe(false);
      }
    });

    it('cho phép canCheckout = true nếu sản phẩm OUT_OF_STOCK không được tick chọn', () => {
      const availableItem = createMockCartItem({
        itemId: 'i1',
        isSelected: true,
        variantStockQuantity: 10,
        quantity: 2,
      });
      const oosItem = createMockCartItem({
        itemId: 'i2',
        isSelected: false,
        variantStockQuantity: 0,
        quantity: 1,
      });

      const result = CartFinancialCalculator.calculate({
        items: [availableItem, oosItem],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.summary.canCheckout).toBe(true);
    });
  });

  // --------------------------------------------------------------------------
  // 5. ATTRIBUTES FORMATTING & WEIGHT FALLBACK
  // --------------------------------------------------------------------------
  describe('Variant Attributes Formatting & Weight Fallback', () => {
    it('định dạng customAttributes chuẩn OCOP với nhãn, giá trị và đơn vị tính', () => {
      const item = createMockCartItem({
        variantAttributes: {
          customAttributes: [
            { key: 'weight', label: 'Khối lượng', value: '500', unit: 'g' },
            { key: 'pack', label: 'Quy cách', value: 'Hút chân không' },
          ],
        },
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.items[0]!.formattedVariantAttributes).toBe(
        'Khối lượng: 500g • Quy cách: Hút chân không',
      );
    });

    it('fallback định dạng sang variantName khi không có customAttributes', () => {
      const item = createMockCartItem({
        variantName: 'Gói đặc biệt 1kg',
        variantAttributes: {},
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.items[0]!.formattedVariantAttributes).toBe('Gói đặc biệt 1kg');
    });

    it('fallback định dạng sang productSummary khi variantName là "Quy cách tiêu chuẩn"', () => {
      const item = createMockCartItem({
        variantName: 'Quy cách tiêu chuẩn',
        productSummary: 'Mật ong hoa bạc hà nguyên chất 500ml',
        variantAttributes: {},
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.items[0]!.formattedVariantAttributes).toBe(
        'Mật ong hoa bạc hà nguyên chất 500ml',
      );
    });

    it('fallback trọng lượng 500g khi attributes không khai báo hoặc <= 0', () => {
      const itemNoShipping = createMockCartItem({
        variantAttributes: {},
      });
      const itemZeroWeight = createMockCartItem({
        variantAttributes: { shipping: { weightGrams: 0 } },
      });

      const res1 = CartFinancialCalculator.calculate({
        items: [itemNoShipping],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });
      expect(res1.vendorGroups[0]!.items[0]!.weightGrams).toBe(500);

      const res2 = CartFinancialCalculator.calculate({
        items: [itemZeroWeight],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });
      expect(res2.vendorGroups[0]!.items[0]!.weightGrams).toBe(500);
    });
  });

  // --------------------------------------------------------------------------
  // 6. DUAL-LAYER VOUCHER: LAYER 1 (VENDOR VOUCHER)
  // --------------------------------------------------------------------------
  describe('Dual-layer Voucher - Layer 1: Vendor Voucher', () => {
    it('áp dụng Voucher HTX giảm số tiền cố định (FIXED_AMOUNT) và giảm subOrderValue', () => {
      const item = createMockCartItem({
        vendorId: 'vendor-1',
        variantPriceMinor: 200000n,
        quantity: 1,
      });
      const voucher = createMockVendorVoucher('vendor-1', {
        discountType: 'FIXED_AMOUNT',
        discountValue: 30000,
        minOrderValueMinor: 150000n,
      });

      const vouchersMap = new Map([['vendor-1', voucher]]);
      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: vouchersMap,
        platformVoucher: null,
        deliveryAddress: null,
      });

      const subOrder = result.vendorGroups[0]!.subOrderQuote;
      expect(subOrder.rawSubtotalMinor).toBe(200000);
      expect(subOrder.appliedVendorVoucher).toEqual({
        id: voucher.voucherId,
        code: voucher.code,
        title: voucher.title,
        discountAmountMinor: 30000,
      });
      expect(subOrder.subOrderValueAfterVendorVoucherMinor).toBe(170000);
      expect(result.summary.totalVendorDiscountMinor).toBe(30000);
    });

    it('chặn mức giảm tối đa của Voucher HTX không được vượt quá subOrderRawSubtotal', () => {
      const item = createMockCartItem({
        vendorId: 'vendor-1',
        variantPriceMinor: 50000n,
        quantity: 1,
      });
      // Voucher giảm 100k cho đơn từ 50k
      const voucher = createMockVendorVoucher('vendor-1', {
        discountType: 'FIXED_AMOUNT',
        discountValue: 100000,
        minOrderValueMinor: 50000n,
      });

      const vouchersMap = new Map([['vendor-1', voucher]]);
      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: vouchersMap,
        platformVoucher: null,
        deliveryAddress: null,
      });

      const subOrder = result.vendorGroups[0]!.subOrderQuote;
      expect(subOrder.appliedVendorVoucher?.discountAmountMinor).toBe(50000);
      expect(subOrder.subOrderValueAfterVendorVoucherMinor).toBe(0);
    });

    it('áp dụng Voucher HTX theo phần trăm (PERCENTAGE) có chặn maxDiscountMinor', () => {
      const item = createMockCartItem({
        vendorId: 'vendor-1',
        variantPriceMinor: 300000n,
        quantity: 1,
      });
      // Giảm 20% tối đa 40.000đ (20% của 300k là 60k -> chặn 40k)
      const voucher = createMockVendorVoucher('vendor-1', {
        discountType: 'PERCENTAGE',
        discountValue: 20,
        maxDiscountMinor: 40000n,
        minOrderValueMinor: 100000n,
      });

      const vouchersMap = new Map([['vendor-1', voucher]]);
      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: vouchersMap,
        platformVoucher: null,
        deliveryAddress: null,
      });

      const subOrder = result.vendorGroups[0]!.subOrderQuote;
      expect(subOrder.appliedVendorVoucher?.discountAmountMinor).toBe(40000);
      expect(subOrder.subOrderValueAfterVendorVoucherMinor).toBe(260000);
    });

    it('từ chối Voucher HTX nếu giá trị đơn con chưa đạt minOrderValueMinor', () => {
      const item = createMockCartItem({
        vendorId: 'vendor-1',
        variantPriceMinor: 100000n,
        quantity: 1,
      });
      const voucher = createMockVendorVoucher('vendor-1', {
        discountValue: 20000,
        minOrderValueMinor: 200000n,
      });

      const vouchersMap = new Map([['vendor-1', voucher]]);
      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: vouchersMap,
        platformVoucher: null,
        deliveryAddress: null,
      });

      const subOrder = result.vendorGroups[0]!.subOrderQuote;
      expect(subOrder.appliedVendorVoucher).toBeNull();
      expect(subOrder.subOrderValueAfterVendorVoucherMinor).toBe(100000);
      expect(result.summary.totalVendorDiscountMinor).toBe(0);
    });

    it('từ chối Voucher HTX nếu voucher đã hết hạn hoặc chưa đến ngày bắt đầu', () => {
      const now = new Date();
      const expiredVoucher = createMockVendorVoucher('vendor-1', {
        expiresAt: new Date(now.getTime() - 1000), // đã hết hạn
      });
      const futureVoucher = createMockVendorVoucher('vendor-2', {
        startsAt: new Date(now.getTime() + 86400000), // ngày mai mới bắt đầu
      });

      const item1 = createMockCartItem({ vendorId: 'vendor-1', variantPriceMinor: 100000n });
      const item2 = createMockCartItem({ vendorId: 'vendor-2', variantPriceMinor: 100000n });

      const vouchersMap = new Map([
        ['vendor-1', expiredVoucher],
        ['vendor-2', futureVoucher],
      ]);

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2],
        vendorVouchersMap: vouchersMap,
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups[0]!.subOrderQuote.appliedVendorVoucher).toBeNull();
      expect(result.vendorGroups[1]!.subOrderQuote.appliedVendorVoucher).toBeNull();
      expect(result.summary.totalVendorDiscountMinor).toBe(0);
    });
  });

  // --------------------------------------------------------------------------
  // 7. DUAL-LAYER VOUCHER: LAYER 2 & PRO-RATA ALLOCATION FORMULA
  // --------------------------------------------------------------------------
  describe('Dual-layer Voucher - Layer 2 & Pro-rata Allocation Formula', () => {
    it('phân bổ chính xác theo tỷ lệ lẻ: 3 HTX (100k, 200k, 300k) với voucher sàn 50.000đ', () => {
      // 3 HTX với giá trị:
      // HTX 1: 100.000đ (tỷ lệ 1/6) -> floor(50.000 * 1/6) = 8.333đ
      // HTX 2: 200.000đ (tỷ lệ 2/6) -> floor(50.000 * 2/6) = 16.666đ
      // HTX 3: 300.000đ (tỷ lệ 3/6) -> floor(50.000 * 3/6) = 25.000đ
      // Tổng tạm tính = 8.333 + 16.666 + 25.000 = 49.999đ -> Remainder = 1đ
      // Remainder (1đ) PHẢI được cộng dồn vào HTX 3 (giá trị lớn nhất: 300.000đ)
      // -> HTX 3 nhận: 25.001đ
      // Tổng phân bổ: 8.333 + 16.666 + 25.001 === 50.000đ chuẩn xác 100% đến 1 VNĐ!
      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        vendorName: 'HTX 1',
        variantPriceMinor: 100000n,
        quantity: 1,
      });
      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-2',
        vendorName: 'HTX 2',
        variantPriceMinor: 200000n,
        quantity: 1,
      });
      const item3 = createMockCartItem({
        itemId: 'i3',
        vendorId: 'vendor-3',
        vendorName: 'HTX 3',
        variantPriceMinor: 300000n,
        quantity: 1,
      });

      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'ORDER_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 50000,
        minOrderValueMinor: 300000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2, item3],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress: null,
      });

      const g1 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-1')!;
      const g2 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-2')!;
      const g3 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-3')!;

      expect(g1.subOrderQuote.allocatedPlatformDiscountMinor).toBe(8333);
      expect(g2.subOrderQuote.allocatedPlatformDiscountMinor).toBe(16666);
      expect(g3.subOrderQuote.allocatedPlatformDiscountMinor).toBe(25001);

      const sumAllocated =
        g1.subOrderQuote.allocatedPlatformDiscountMinor +
        g2.subOrderQuote.allocatedPlatformDiscountMinor +
        g3.subOrderQuote.allocatedPlatformDiscountMinor;

      expect(sumAllocated).toBe(50000);
      expect(result.summary.totalPlatformDiscountMinor).toBe(50000);
    });

    it('xử lý biên: 1 HTX có giá trị 0đ (không được tick) và 2 HTX có giá trị, không phân bổ vào đơn 0đ', () => {
      // HTX 1: 0đ (không tick)
      // HTX 2: 200.000đ
      // HTX 3: 300.000đ
      // Voucher sàn: 50.000đ cho đơn từ 200.000đ
      // Base tổng = 500.000đ
      // HTX 1 nhận 0đ
      // HTX 2 nhận floor(50.000 * 200k / 500k) = 20.000đ
      // HTX 3 nhận floor(50.000 * 300k / 500k) = 30.000đ
      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        variantPriceMinor: 100000n,
        isSelected: false,
      });
      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-2',
        variantPriceMinor: 200000n,
        isSelected: true,
      });
      const item3 = createMockCartItem({
        itemId: 'i3',
        vendorId: 'vendor-3',
        variantPriceMinor: 300000n,
        isSelected: true,
      });

      const platformVoucher = createMockPlatformVoucher({
        discountValue: 50000,
        minOrderValueMinor: 200000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2, item3],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress: null,
      });

      const g1 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-1')!;
      const g2 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-2')!;
      const g3 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-3')!;

      expect(g1.subOrderQuote.allocatedPlatformDiscountMinor).toBe(0);
      expect(g2.subOrderQuote.allocatedPlatformDiscountMinor).toBe(20000);
      expect(g3.subOrderQuote.allocatedPlatformDiscountMinor).toBe(30000);
    });

    it('kết hợp cả Voucher HTX (Tầng 1) và Voucher Toàn Sàn (Tầng 2) chuẩn Section 4.3 & 8.1', () => {
      // HTX A: Hàng 300.000đ, áp voucher HTX giảm 50.000đ -> SubOrder_Value = 250.000đ
      // HTX B: Hàng 250.000đ, không áp voucher HTX -> SubOrder_Value = 250.000đ
      // Tổng MasterOrder_Value = 250.000 + 250.000 = 500.000đ
      // Voucher sàn: giảm 40.000đ
      // Mỗi HTX có base 250k/500k = 50% -> mỗi HTX nhận đúng 20.000đ
      const itemA = createMockCartItem({
        itemId: 'iA',
        vendorId: 'vendor-A',
        variantPriceMinor: 300000n,
        quantity: 1,
      });
      const itemB = createMockCartItem({
        itemId: 'iB',
        vendorId: 'vendor-B',
        variantPriceMinor: 250000n,
        quantity: 1,
      });

      const voucherA = createMockVendorVoucher('vendor-A', {
        discountType: 'FIXED_AMOUNT',
        discountValue: 50000,
        minOrderValueMinor: 200000n,
      });

      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'ORDER_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 40000,
        minOrderValueMinor: 300000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [itemA, itemB],
        vendorVouchersMap: new Map([['vendor-A', voucherA]]),
        platformVoucher,
        deliveryAddress: null,
      });

      const groupA = result.vendorGroups.find((g) => g.vendor.id === 'vendor-A')!;
      const groupB = result.vendorGroups.find((g) => g.vendor.id === 'vendor-B')!;

      expect(groupA.subOrderQuote.rawSubtotalMinor).toBe(300000);
      expect(groupA.subOrderQuote.appliedVendorVoucher?.discountAmountMinor).toBe(50000);
      expect(groupA.subOrderQuote.subOrderValueAfterVendorVoucherMinor).toBe(250000);
      expect(groupA.subOrderQuote.allocatedPlatformDiscountMinor).toBe(20000);

      expect(groupB.subOrderQuote.rawSubtotalMinor).toBe(250000);
      expect(groupB.subOrderQuote.appliedVendorVoucher).toBeNull();
      expect(groupB.subOrderQuote.subOrderValueAfterVendorVoucherMinor).toBe(250000);
      expect(groupB.subOrderQuote.allocatedPlatformDiscountMinor).toBe(20000);

      expect(result.summary.totalVendorDiscountMinor).toBe(50000);
      expect(result.summary.totalPlatformDiscountMinor).toBe(40000);
      expect(result.summary.totalDiscountMinor).toBe(90000);
    });

    it('áp dụng Voucher Vận chuyển (FREESHIP_OCOP - SHIPPING_DISCOUNT) và phân bổ Pro-rata theo phí ship', () => {
      // 2 HTX ở 2 địa bàn khác nhau:
      // HTX 1: Giao nội tỉnh (18.000đ)
      // HTX 2: Giao nội vùng (28.000đ)
      // Tổng phí ship = 18.000 + 28.000 = 46.000đ
      // Mã Freeship sàn giảm 30.000đ cho đơn từ 200.000đ
      // Phân bổ ship:
      // HTX 1: floor(30.000 * 18.000 / 46.000) = 11.739đ
      // HTX 2: floor(30.000 * 28.000 / 46.000) = 18.260đ
      // Sum tạm = 29.999đ -> Remainder 1đ cộng vào HTX 2 (ship lớn hơn: 28k > 18k)
      // -> HTX 2 nhận: 18.261đ
      // Tổng = 11.739 + 18.261 === 30.000đ chuẩn xác!
      const deliveryAddress = createMockAddress({
        provinceId: 'prov-hanoi',
        regionId: 'region-bac',
      });

      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        vendorProvinceId: 'prov-hanoi', // cùng tỉnh
        vendorRegionId: 'region-bac',
        variantPriceMinor: 150000n,
      });

      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-2',
        vendorProvinceId: 'prov-haiphong', // cùng vùng, khác tỉnh
        vendorRegionId: 'region-bac',
        variantPriceMinor: 150000n,
      });

      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'SHIPPING_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 30000,
        minOrderValueMinor: 200000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress,
      });

      const g1 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-1')!;
      const g2 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-2')!;

      expect(g1.subOrderQuote.estimatedShippingFeeMinor).toBe(18000);
      expect(g2.subOrderQuote.estimatedShippingFeeMinor).toBe(28000);

      expect(g1.subOrderQuote.allocatedShippingDiscountMinor).toBe(11739);
      expect(g2.subOrderQuote.allocatedShippingDiscountMinor).toBe(18261);

      expect(result.summary.totalShippingDiscountMinor).toBe(30000);
      expect(result.summary.totalShippingFeeMinor).toBe(46000);
    });

    it('chặn tối đa Voucher Vận chuyển không được vượt quá tổng cước phí giao hàng', () => {
      const deliveryAddress = createMockAddress({
        provinceId: 'prov-hanoi',
        regionId: 'region-bac',
      });

      const item = createMockCartItem({
        vendorProvinceId: 'prov-hanoi',
        vendorRegionId: 'region-bac',
        variantPriceMinor: 200000n,
      });

      // Phí ship 18k, voucher freeship ghi giảm 50.000đ
      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'SHIPPING_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 50000,
        minOrderValueMinor: 100000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress,
      });

      expect(result.summary.totalShippingDiscountMinor).toBe(18000);
      expect(result.vendorGroups[0]!.subOrderQuote.allocatedShippingDiscountMinor).toBe(18000);
    });

    it('áp dụng Voucher Sàn giảm theo % (PERCENTAGE) có chặn maxDiscountMinor', () => {
      // Tổng đơn 1.000.000đ, voucher sàn giảm 10% tối đa 50.000đ (10% của 1tr = 100k -> chặn 50k)
      const item = createMockCartItem({
        variantPriceMinor: 500000n,
        quantity: 2,
      });

      const platformVoucher = createMockPlatformVoucher({
        discountType: 'PERCENTAGE',
        discountValue: 10,
        maxDiscountMinor: 50000n,
        minOrderValueMinor: 200000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress: null,
      });

      expect(result.summary.totalPlatformDiscountMinor).toBe(50000);
      expect(result.vendorGroups[0]!.subOrderQuote.allocatedPlatformDiscountMinor).toBe(50000);
    });

    it('phân bổ phần dư ổn định khi 2 HTX có cùng giá trị đơn con (gán vào đơn con đầu tiên)', () => {
      // 2 HTX mỗi bên 100.000đ, tổng 200.000đ
      // Voucher sàn giảm 15.001đ
      // Mỗi bên floor(15.001 * 100k / 200k) = 7.500đ
      // Tổng tạm tính = 15.000đ -> Dư 1đ
      // Đơn HTX 1 xuất hiện đầu tiên nhận 7.501đ, HTX 2 nhận 7.500đ
      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        variantPriceMinor: 100000n,
      });
      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-2',
        variantPriceMinor: 100000n,
      });

      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'ORDER_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 15001,
        minOrderValueMinor: 100000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress: null,
      });

      const g1 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-1')!;
      const g2 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-2')!;

      expect(g1.subOrderQuote.allocatedPlatformDiscountMinor).toBe(7501);
      expect(g2.subOrderQuote.allocatedPlatformDiscountMinor).toBe(7500);
      expect(
        g1.subOrderQuote.allocatedPlatformDiscountMinor +
          g2.subOrderQuote.allocatedPlatformDiscountMinor,
      ).toBe(15001);
    });

    it('chặn mức giảm tối đa của Voucher Sàn không vượt quá totalMasterOrderValue', () => {
      const item = createMockCartItem({
        variantPriceMinor: 80000n,
        quantity: 1,
      });

      // Voucher sàn giảm 200.000đ cho đơn từ 50.000đ
      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'ORDER_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 200000,
        minOrderValueMinor: 50000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher,
        deliveryAddress: null,
      });

      expect(result.summary.totalPlatformDiscountMinor).toBe(80000);
      expect(result.vendorGroups[0]!.subOrderQuote.allocatedPlatformDiscountMinor).toBe(80000);
      expect(result.vendorGroups[0]!.subOrderQuote.subOrderPayableMinor).toBe(
        result.vendorGroups[0]!.subOrderQuote.estimatedShippingFeeMinor,
      );
    });

    it('từ chối Voucher Sàn nếu chưa đạt minOrderValueMinor hoặc đã hết hạn / chưa kích hoạt', () => {
      const item = createMockCartItem({
        variantPriceMinor: 100000n,
      });

      // minOrderValueMinor là 200.000đ
      const platformVoucherMinOrder = createMockPlatformVoucher({
        discountValue: 30000,
        minOrderValueMinor: 200000n,
      });

      const res1 = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: platformVoucherMinOrder,
        deliveryAddress: null,
      });
      expect(res1.summary.totalPlatformDiscountMinor).toBe(0);

      // Voucher hết hạn
      const expiredPlatformVoucher = createMockPlatformVoucher({
        expiresAt: new Date(Date.now() - 1000),
      });
      const res2 = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: expiredPlatformVoucher,
        deliveryAddress: null,
      });
      expect(res2.summary.totalPlatformDiscountMinor).toBe(0);

      // Voucher chưa đến ngày bắt đầu
      const futurePlatformVoucher = createMockPlatformVoucher({
        startsAt: new Date(Date.now() + 86400000),
      });
      const res3 = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: futurePlatformVoucher,
        deliveryAddress: null,
      });
      expect(res3.summary.totalPlatformDiscountMinor).toBe(0);
    });
  });

  // --------------------------------------------------------------------------
  // 8. FINANCIAL RECONCILIATION & CONSISTENCY (Đối soát dòng tiền)
  // --------------------------------------------------------------------------
  describe('Financial Reconciliation & Consistency', () => {
    it('đảm bảo tổng subOrderPayableMinor của tất cả HTX luôn khớp 100% với summary.totalPayableMinor', () => {
      const deliveryAddress = createMockAddress({
        provinceId: 'prov-danang',
        regionId: 'region-trung',
      });

      // 3 HTX với nhiều mặt hàng, Flash sale, Voucher HTX và Voucher Sàn
      const item1 = createMockCartItem({
        itemId: 'i1',
        vendorId: 'vendor-1',
        vendorProvinceId: 'prov-danang', // Nội tỉnh (18k)
        vendorRegionId: 'region-trung',
        variantPriceMinor: 150000n,
        flashSalePriceMinor: 120000n, // Có flash sale -> 120k * 2 = 240k
        quantity: 2,
      });

      const item2 = createMockCartItem({
        itemId: 'i2',
        vendorId: 'vendor-2',
        vendorProvinceId: 'prov-quangnam', // Nội vùng (28k)
        vendorRegionId: 'region-trung',
        variantPriceMinor: 350000n,
        flashSalePriceMinor: null,
        quantity: 1,
      });

      const item3 = createMockCartItem({
        itemId: 'i3',
        vendorId: 'vendor-3',
        vendorProvinceId: 'prov-hanoi', // Liên vùng (38k)
        vendorRegionId: 'region-bac',
        variantPriceMinor: 400000n,
        flashSalePriceMinor: null,
        quantity: 1,
      });

      const voucherV1 = createMockVendorVoucher('vendor-1', {
        discountType: 'FIXED_AMOUNT',
        discountValue: 20000,
        minOrderValueMinor: 100000n,
      });

      const voucherV2 = createMockVendorVoucher('vendor-2', {
        discountType: 'PERCENTAGE',
        discountValue: 10, // 10% của 350k = 35k
        minOrderValueMinor: 100000n,
      });

      const platformVoucher = createMockPlatformVoucher({
        voucherScope: 'ORDER_DISCOUNT',
        discountType: 'FIXED_AMOUNT',
        discountValue: 60000,
        minOrderValueMinor: 500000n,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2, item3],
        vendorVouchersMap: new Map([
          ['vendor-1', voucherV1],
          ['vendor-2', voucherV2],
        ]),
        platformVoucher,
        deliveryAddress,
      });

      // Tổng tiền trả của các đơn con
      const sumSubOrderPayables = result.vendorGroups.reduce(
        (sum, g) => sum + g.subOrderQuote.subOrderPayableMinor,
        0,
      );

      // Phải khớp từng đồng với Master Order totalPayableMinor
      expect(sumSubOrderPayables).toBe(result.summary.totalPayableMinor);

      // Kiểm tra tính toán chi tiết
      // Vendor 1: Raw = 240k. Voucher HTX = 20k -> Base = 220k. Ship = 18k
      // Vendor 2: Raw = 350k. Voucher HTX = 35k -> Base = 315k. Ship = 28k
      // Vendor 3: Raw = 400k. Voucher HTX = 0k  -> Base = 400k. Ship = 38k
      // Tổng Master Base = 220k + 315k + 400k = 935k
      // Voucher sàn 60k phân bổ:
      // g1: floor(60.000 * 220 / 935) = 14.117đ
      // g2: floor(60.000 * 315 / 935) = 20.213đ
      // g3: floor(60.000 * 400 / 935) = 25.668đ
      // Sum = 14.117 + 20.213 + 25.668 = 59.998đ -> Remainder = 2đ
      // G3 (400k) lớn nhất nhận thêm 2đ = 25.670đ
      // Sum phân bổ = 14.117 + 20.213 + 25.670 === 60.000đ

      const g1 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-1')!;
      const g2 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-2')!;
      const g3 = result.vendorGroups.find((g) => g.vendor.id === 'vendor-3')!;

      expect(g1.subOrderQuote.allocatedPlatformDiscountMinor).toBe(14117);
      expect(g2.subOrderQuote.allocatedPlatformDiscountMinor).toBe(20213);
      expect(g3.subOrderQuote.allocatedPlatformDiscountMinor).toBe(25670);

      // Payable từng đơn con:
      // g1: (220.000 - 14.117) + 18.000 = 205.883 + 18.000 = 223.883đ
      // g2: (315.000 - 20.213) + 28.000 = 294.787 + 28.000 = 322.787đ
      // g3: (400.000 - 25.670) + 38.000 = 374.330 + 38.000 = 412.330đ
      expect(g1.subOrderQuote.subOrderPayableMinor).toBe(223883);
      expect(g2.subOrderQuote.subOrderPayableMinor).toBe(322787);
      expect(g3.subOrderQuote.subOrderPayableMinor).toBe(412330);

      const totalExpected = 223883 + 322787 + 412330; // 959.000đ
      expect(result.summary.totalPayableMinor).toBe(totalExpected);
    });

    it('xử lý an toàn khi giỏ hàng hoàn toàn trống', () => {
      const result = CartFinancialCalculator.calculate({
        items: [],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      expect(result.vendorGroups).toHaveLength(0);
      expect(result.totalDistinctItems).toBe(0);
      expect(result.selectedItemCount).toBe(0);
      expect(result.selectedTotalQuantity).toBe(0);
      expect(result.allSelected).toBe(false);
      expect(result.summary.canCheckout).toBe(false);
      expect(result.summary.rawMerchandiseSubtotalMinor).toBe(0);
      expect(result.summary.totalPayableMinor).toBe(0);
      expect(result.summary.isCodEligible).toBe(true);
    });

    describe('Bộ điều hướng COD & Location Matching Engine', () => {
      it('cho phép COD toàn quốc đối với Hàng khô / Chế biến (shelfLifeDays > 14 ngày hoặc null)', () => {
        const dryItem = createMockCartItem({
          shelfLifeDays: 180,
          vendorProvinceId: 'prov-ha-giang',
          vendorRegionId: 'region-bac-bo',
        });

        // Khách ở Cần Thơ (miền Tây Nam Bộ - liên vùng)
        const deliveryAddress: SelectedDeliveryAddressRecord = {
          id: 'addr-1',
          recipientName: 'Trần Văn B',
          recipientPhone: '0901234567',
          provinceId: 'prov-can-tho',
          provinceName: 'Cần Thơ',
          districtName: 'Ninh Kiều',
          wardName: 'An Cư',
          streetAddress: '123 Đường 30/4',
          regionId: 'region-nam-bo',
        };

        const result = CartFinancialCalculator.calculate({
          items: [dryItem],
          vendorVouchersMap: new Map(),
          platformVoucher: null,
          deliveryAddress,
        });

        expect(result.vendorGroups[0]!.items[0]!.isPerishable).toBe(false);
        expect(result.vendorGroups[0]!.subOrderQuote.isCodEligible).toBe(true);
        expect(result.vendorGroups[0]!.subOrderQuote.codIneligibilityReason).toBeNull();
        expect(result.summary.isCodEligible).toBe(true);
        expect(result.summary.codIneligibilityReason).toBeNull();
      });

      it('cho phép COD đối với Hàng tươi sống (shelfLifeDays <= 14) khi giao Nội tỉnh', () => {
        const freshItem = createMockCartItem({
          productName: 'Rau cải ngọt VietGAP',
          shelfLifeDays: 5,
          vendorProvinceId: 'prov-lam-dong',
          vendorRegionId: 'region-tay-nguyen',
        });

        const localAddress: SelectedDeliveryAddressRecord = {
          id: 'addr-2',
          recipientName: 'Nguyễn Văn C',
          recipientPhone: '0912345678',
          provinceId: 'prov-lam-dong',
          provinceName: 'Lâm Đồng',
          districtName: 'Đà Lạt',
          wardName: 'Phường 1',
          streetAddress: '10 Phan Đình Phùng',
          regionId: 'region-tay-nguyen',
        };

        const result = CartFinancialCalculator.calculate({
          items: [freshItem],
          vendorVouchersMap: new Map(),
          platformVoucher: null,
          deliveryAddress: localAddress,
        });

        expect(result.vendorGroups[0]!.items[0]!.isPerishable).toBe(true);
        expect(result.vendorGroups[0]!.subOrderQuote.isCodEligible).toBe(true);
        expect(result.summary.isCodEligible).toBe(true);
      });

      it('cho phép COD đối với Hàng tươi sống khi giao Nội vùng lân cận (< 100km)', () => {
        const freshItem = createMockCartItem({
          productName: 'Dâu tây Đà Lạt hái tại vườn',
          shelfLifeDays: 7,
          vendorProvinceId: 'prov-lam-dong',
          vendorRegionId: 'region-tay-nguyen',
        });

        // Giao sang Đắk Lắk (cùng vùng Tây Nguyên)
        const regionalAddress: SelectedDeliveryAddressRecord = {
          id: 'addr-3',
          recipientName: 'Lê Văn D',
          recipientPhone: '0987654321',
          provinceId: 'prov-dak-lak',
          provinceName: 'Đắk Lắk',
          districtName: 'Buôn Ma Thuột',
          wardName: 'Tân Lợi',
          streetAddress: '45 Lê Duẩn',
          regionId: 'region-tay-nguyen',
        };

        const result = CartFinancialCalculator.calculate({
          items: [freshItem],
          vendorVouchersMap: new Map(),
          platformVoucher: null,
          deliveryAddress: regionalAddress,
        });

        expect(result.vendorGroups[0]!.items[0]!.isPerishable).toBe(true);
        expect(result.vendorGroups[0]!.subOrderQuote.isCodEligible).toBe(true);
        expect(result.summary.isCodEligible).toBe(true);
      });

      it('KHÓA CHẶT nút COD đối với Hàng tươi sống giao Liên vùng (cự ly xa Bắc - Nam)', () => {
        const freshItem = createMockCartItem({
          productName: 'Dâu tây Đà Lạt tươi chín cây',
          shelfLifeDays: 4,
          vendorProvinceId: 'prov-lam-dong',
          vendorRegionId: 'region-tay-nguyen',
        });

        // Giao ra Hà Nội (vùng Bắc Bộ - cách > 1.400km)
        const interRegionalAddress: SelectedDeliveryAddressRecord = {
          id: 'addr-4',
          recipientName: 'Phạm Thị E',
          recipientPhone: '0933334444',
          provinceId: 'prov-ha-noi',
          provinceName: 'Hà Nội',
          districtName: 'Hoàn Kiếm',
          wardName: 'Hàng Bạc',
          streetAddress: '25 Hàng Bạc',
          regionId: 'region-bac-bo',
        };

        const result = CartFinancialCalculator.calculate({
          items: [freshItem],
          vendorVouchersMap: new Map(),
          platformVoucher: null,
          deliveryAddress: interRegionalAddress,
        });

        expect(result.vendorGroups[0]!.items[0]!.isPerishable).toBe(true);
        expect(result.vendorGroups[0]!.subOrderQuote.isCodEligible).toBe(false);
        expect(result.vendorGroups[0]!.subOrderQuote.codIneligibilityReason).toContain(
          'nông sản tươi sống giao xa liên vùng',
        );
        expect(result.summary.isCodEligible).toBe(false);
        expect(result.summary.codIneligibilityReason).toContain(
          'nông sản tươi sống giao xa liên vùng',
        );
      });

      it('xử lý giỏ hàng hỗn hợp (Multi-vendor Mixed Cart): khóa COD tổng nếu có ít nhất 1 kiện hàng tươi liên vùng', () => {
        // HTX 1: Trà khô Yên Bái (Hàng khô, COD ok)
        const dryItem = createMockCartItem({
          itemId: 'item-dry',
          vendorId: 'vendor-yen-bai',
          vendorName: 'HTX Chè Suối Giàng',
          vendorProvinceId: 'prov-yen-bai',
          vendorRegionId: 'region-bac-bo',
          shelfLifeDays: 365,
        });

        // HTX 2: Dâu tươi Đà Lạt (Hàng tươi, giao xa ra Hà Nội -> COD bị khóa)
        const freshItem = createMockCartItem({
          itemId: 'item-fresh',
          vendorId: 'vendor-da-lat',
          vendorName: 'HTX Dâu Tây Đà Lạt',
          vendorProvinceId: 'prov-lam-dong',
          vendorRegionId: 'region-tay-nguyen',
          shelfLifeDays: 5,
        });

        const hanoiAddress: SelectedDeliveryAddressRecord = {
          id: 'addr-hn',
          recipientName: 'Khách Hà Nội',
          recipientPhone: '0909090909',
          provinceId: 'prov-ha-noi',
          provinceName: 'Hà Nội',
          districtName: 'Cầu Giấy',
          wardName: 'Dịch Vọng',
          streetAddress: '99 Cầu Giấy',
          regionId: 'region-bac-bo',
        };

        const result = CartFinancialCalculator.calculate({
          items: [dryItem, freshItem],
          vendorVouchersMap: new Map(),
          platformVoucher: null,
          deliveryAddress: hanoiAddress,
        });

        const dryGroup = result.vendorGroups.find((g) => g.vendor.id === 'vendor-yen-bai')!;
        const freshGroup = result.vendorGroups.find((g) => g.vendor.id === 'vendor-da-lat')!;

        // Kiện chè Yên Bái giao Hà Nội: Cho phép COD
        expect(dryGroup.subOrderQuote.isCodEligible).toBe(true);

        // Kiện dâu Đà Lạt giao Hà Nội: Khóa COD
        expect(freshGroup.subOrderQuote.isCodEligible).toBe(false);
        expect(freshGroup.subOrderQuote.codIneligibilityReason).toBeDefined();

        // Giỏ hàng tổng thể bị khóa COD vì có kiện tươi liên vùng
        expect(result.summary.isCodEligible).toBe(false);
        expect(result.summary.codIneligibilityReason).toBeDefined();
      });
    });
  });

  // --------------------------------------------------------------------------
  // 9. SHIPPING UPSELL PROGRESS TESTS (US-4.1: Gom Đơn Cùng Shop Tối Ưu Cước)
  // --------------------------------------------------------------------------
  describe('Shipping Upsell Progress (US-4.1: Gom Đơn Cùng Shop Tối Ưu Cước)', () => {
    it('B1: tính đúng remainingMinor và progressPercent khi kiện hàng chưa đạt ngưỡng (155.000đ / 200.000đ)', () => {
      const item = createMockCartItem({
        vendorId: 'vendor-1',
        variantPriceMinor: 155000n,
        quantity: 1,
        variantAttributes: { shipping: { weightGrams: 500 } },
      });

      const result = CartFinancialCalculator.calculate({
        items: [item],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      const upsell = result.vendorGroups[0]!.subOrderQuote.shippingUpsell;
      expect(upsell).toBeDefined();
      expect(upsell.thresholdMinor).toBe(200000);
      expect(upsell.currentSubtotalMinor).toBe(155000);
      expect(upsell.remainingMinor).toBe(45000);
      expect(upsell.discountRewardMinor).toBe(20000);
      expect(upsell.progressPercent).toBe(77); // floor((155000 / 200000) * 100) = 77%
      expect(upsell.isQualified).toBe(false);
      expect(upsell.freeWeightCapacityGrams).toBe(500); // 1000 - 500 = 500g
    });

    it('B2: đánh dấu isQualified = true và remainingMinor = 0 khi đạt hoặc vượt ngưỡng (200.000đ và 250.000đ)', () => {
      const item1 = createMockCartItem({
        itemId: 'item-exact',
        vendorId: 'vendor-exact',
        variantPriceMinor: 200000n,
        quantity: 1,
      });

      const item2 = createMockCartItem({
        itemId: 'item-over',
        vendorId: 'vendor-over',
        variantPriceMinor: 250000n,
        quantity: 1,
      });

      const result = CartFinancialCalculator.calculate({
        items: [item1, item2],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      const upsellExact = result.vendorGroups.find((g) => g.vendor.id === 'vendor-exact')!
        .subOrderQuote.shippingUpsell;
      expect(upsellExact.remainingMinor).toBe(0);
      expect(upsellExact.progressPercent).toBe(100);
      expect(upsellExact.isQualified).toBe(true);
      expect(upsellExact.discountRewardMinor).toBe(20000);

      const upsellOver = result.vendorGroups.find((g) => g.vendor.id === 'vendor-over')!
        .subOrderQuote.shippingUpsell;
      expect(upsellOver.remainingMinor).toBe(0);
      expect(upsellOver.progressPercent).toBe(100);
      expect(upsellOver.isQualified).toBe(true);
      expect(upsellOver.discountRewardMinor).toBe(20000);
    });

    it('B3: xử lý an toàn khi kiện hàng của Shop không có sản phẩm nào được chọn (isSelected = false, subtotal = 0)', () => {
      const itemUnselected = createMockCartItem({
        vendorId: 'vendor-1',
        variantPriceMinor: 100000n,
        isSelected: false,
      });

      const result = CartFinancialCalculator.calculate({
        items: [itemUnselected],
        vendorVouchersMap: new Map(),
        platformVoucher: null,
        deliveryAddress: null,
      });

      const upsell = result.vendorGroups[0]!.subOrderQuote.shippingUpsell;
      expect(upsell.currentSubtotalMinor).toBe(0);
      expect(upsell.remainingMinor).toBe(200000);
      expect(upsell.progressPercent).toBe(0);
      expect(upsell.isQualified).toBe(false);
      expect(upsell.freeWeightCapacityGrams).toBe(1000);
    });

    it('B4: tính chính xác dung lượng cân nặng còn trống (freeWeightCapacityGrams) theo từng nấc cước bưu chính', () => {
      // 300g (<= 1000g) -> trống 700g
      expect(CartFinancialCalculator.calculateFreeWeightCapacity(300)).toBe(700);

      // 1000g (đầy bậc 1) -> trống 0g
      expect(CartFinancialCalculator.calculateFreeWeightCapacity(1000)).toBe(0);

      // 1200g (bậc 2: 1001-1500g) -> trống 300g
      expect(CartFinancialCalculator.calculateFreeWeightCapacity(1200)).toBe(300);

      // 1500g (đầy bậc 2) -> trống 0g
      expect(CartFinancialCalculator.calculateFreeWeightCapacity(1500)).toBe(0);

      // 0g hoặc âm -> trống 1000g
      expect(CartFinancialCalculator.calculateFreeWeightCapacity(0)).toBe(1000);
    });
  });
});
