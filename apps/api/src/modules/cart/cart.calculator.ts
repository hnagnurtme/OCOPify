import type {
  AppliedPlatformVoucherRecord,
  AppliedVendorVoucherRecord,
  CartItemQueryResult,
  SelectedDeliveryAddressRecord,
} from './cart.types.js';

export interface CalculatedItemQuote {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  productSummary: string | null;
  thumbnailUrl: string | null;
  variantId: string;
  variantName: string;
  sku: string;
  unitLabel: string;
  formattedVariantAttributes: string;
  weightGrams: number;
  unitPriceMinor: number;
  originalUnitPriceMinor: number;
  isFlashSaleApplied: boolean;
  quantity: number;
  stockQuantity: number;
  lineTotalMinor: number;
  isSelected: boolean;
  isPerishable: boolean;
  shelfLifeDays: number | null;
  availabilityStatus: 'AVAILABLE' | 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'UNAVAILABLE';
}

export interface CalculatedShippingUpsell {
  thresholdMinor: number;
  currentSubtotalMinor: number;
  remainingMinor: number;
  discountRewardMinor: number;
  progressPercent: number;
  isQualified: boolean;
  freeWeightCapacityGrams: number;
}

export interface CalculatedSubOrderQuote {
  rawSubtotalMinor: number;
  estimatedShippingFeeMinor: number;
  totalWeightGrams: number;
  isCodEligible: boolean;
  codIneligibilityReason: string | null;
  appliedVendorVoucher: {
    id: string;
    code: string;
    title: string;
    discountAmountMinor: number;
  } | null;
  subOrderValueAfterVendorVoucherMinor: number;
  allocatedPlatformDiscountMinor: number;
  allocatedShippingDiscountMinor: number;
  subOrderPayableMinor: number;
  shippingUpsell: CalculatedShippingUpsell;
}

export interface CalculatedVendorGroup {
  vendor: {
    id: string;
    name: string;
    slug: string;
    provinceName: string | null;
  };
  allVendorItemsSelected: boolean;
  items: CalculatedItemQuote[];
  subOrderQuote: CalculatedSubOrderQuote;
}

export interface CalculatedCartSummary {
  rawMerchandiseSubtotalMinor: number;
  totalShippingFeeMinor: number;
  totalVendorDiscountMinor: number;
  totalPlatformDiscountMinor: number;
  totalShippingDiscountMinor: number;
  totalDiscountMinor: number;
  isCodEligible: boolean;
  codIneligibilityReason: string | null;
  appliedPlatformVoucher: {
    id: string;
    code: string;
    title: string;
    voucherScope: 'ORDER_DISCOUNT' | 'SHIPPING_DISCOUNT';
    discountAmountMinor: number;
  } | null;
  totalPayableMinor: number;
  canCheckout: boolean;
}

export interface CalculatedCartResult {
  vendorGroups: CalculatedVendorGroup[];
  summary: CalculatedCartSummary;
  totalDistinctItems: number;
  selectedItemCount: number;
  selectedTotalQuantity: number;
  allSelected: boolean;
}

/* eslint-disable-next-line @typescript-eslint/no-extraneous-class */
export class CartFinancialCalculator {
  public static readonly BUNDLE_SHIPPING_THRESHOLD_MINOR = 200_000;
  public static readonly BUNDLE_SHIPPING_REWARD_MINOR = 20_000;
  /**
   * Tính toán toàn diện báo giá Giỏ hàng:
   * 1. Nhóm sản phẩm theo HTX.
   * 2. Xác định giá Flash Sale & tồn kho.
   * 3. Tính phí vận chuyển ước tính riêng cho từng HTX từ weightGrams trong attributes JSONB.
   * 4. Áp dụng Voucher HTX tầng 1 -> ra SubOrder_Value (cơ sở hoa hồng sàn).
   * 5. Áp dụng Voucher Toàn sàn tầng 2 & Phân bổ Pro-rata (FLOOR + bù số dư vào đơn con lớn nhất).
   */
  public static calculate(params: {
    items: CartItemQueryResult[];
    vendorVouchersMap: Map<string, AppliedVendorVoucherRecord>;
    platformVoucher: AppliedPlatformVoucherRecord | null;
    deliveryAddress: SelectedDeliveryAddressRecord | null;
    /** Set when the buyer lost COD for refusing parcels (DR-0057 A7). */
    buyerCodBlockReason?: string | null;
  }): CalculatedCartResult {
    const { items, vendorVouchersMap, platformVoucher, deliveryAddress } = params;

    const vendorMap = new Map<
      string,
      {
        vendorInfo: {
          id: string;
          name: string;
          slug: string;
          provinceId: string | null;
          provinceName: string | null;
          regionId: string | null;
        };
        items: CalculatedItemQuote[];
      }
    >();

    let totalDistinctItems = 0;
    let selectedItemCount = 0;
    let selectedTotalQuantity = 0;

    for (const raw of items) {
      totalDistinctItems++;

      // 1. Phân giải đơn giá (Ưu tiên Flash Sale)
      const hasFlashSale = raw.flashSalePriceMinor !== null && Number(raw.flashSalePriceMinor) > 0;
      const effectiveUnitPriceMinor = hasFlashSale
        ? Number(raw.flashSalePriceMinor)
        : Number(raw.variantPriceMinor);
      const originalUnitPriceMinor = Number(raw.variantPriceMinor);

      // 2. Kiểm tra tính khả dụng & tồn kho
      let availabilityStatus: CalculatedItemQuote['availabilityStatus'] = 'AVAILABLE';
      if (
        raw.productStatus !== 'PUBLISHED' ||
        raw.productDeletedAt !== null ||
        !raw.variantIsActive ||
        raw.variantDeletedAt !== null ||
        !raw.vendorIsActive ||
        raw.vendorOperationalStatus !== 'READY_FOR_SALE'
      ) {
        availabilityStatus = 'UNAVAILABLE';
      } else if (raw.variantStockQuantity <= 0) {
        availabilityStatus = 'OUT_OF_STOCK';
      } else if (raw.quantity > raw.variantStockQuantity) {
        availabilityStatus = 'INSUFFICIENT_STOCK';
      }

      const attrs = raw.variantAttributes;
      const unitLabel = attrs.unitLabel ?? 'Sản phẩm';
      const weightGrams =
        attrs.shipping?.weightGrams && attrs.shipping.weightGrams > 0
          ? attrs.shipping.weightGrams
          : 500;

      const shelfLifeDays = raw.shelfLifeDays ?? null;
      const isPerishable =
        raw.isPerishable === true || (shelfLifeDays !== null && shelfLifeDays <= 14);

      let formattedVariantAttributes = '';
      if (attrs.customAttributes && attrs.customAttributes.length > 0) {
        formattedVariantAttributes = attrs.customAttributes
          .map((a) => (a.unit ? `${a.label}: ${a.value}${a.unit}` : `${a.label}: ${a.value}`))
          .join(' • ');
      } else if (raw.variantName && raw.variantName !== 'Quy cách tiêu chuẩn') {
        formattedVariantAttributes = raw.variantName;
      } else if (raw.productSummary) {
        formattedVariantAttributes = raw.productSummary;
      }

      if (raw.isSelected) {
        selectedItemCount++;
        selectedTotalQuantity += raw.quantity;
      }

      const calculatedItem: CalculatedItemQuote = {
        id: raw.itemId,
        productId: raw.productId,
        productName: raw.productName,
        productSlug: raw.productSlug,
        productSummary: raw.productSummary,
        thumbnailUrl: raw.thumbnailUrl,
        variantId: raw.variantId,
        variantName: raw.variantName,
        sku: raw.variantSku,
        unitLabel,
        formattedVariantAttributes,
        weightGrams,
        unitPriceMinor: effectiveUnitPriceMinor,
        originalUnitPriceMinor,
        isFlashSaleApplied: hasFlashSale,
        quantity: raw.quantity,
        stockQuantity: raw.variantStockQuantity,
        lineTotalMinor: effectiveUnitPriceMinor * raw.quantity,
        isSelected: raw.isSelected,
        isPerishable,
        shelfLifeDays,
        availabilityStatus,
      };

      if (!vendorMap.has(raw.vendorId)) {
        vendorMap.set(raw.vendorId, {
          vendorInfo: {
            id: raw.vendorId,
            name: raw.vendorName,
            slug: raw.vendorSlug,
            provinceId: raw.vendorProvinceId,
            provinceName: raw.vendorProvinceName,
            regionId: raw.vendorRegionId,
          },
          items: [],
        });
      }
      const vendorGroup = vendorMap.get(raw.vendorId);
      if (vendorGroup) {
        vendorGroup.items.push(calculatedItem);
      }
    }

    const vendorGroups: CalculatedVendorGroup[] = [];
    let grandMerchandiseSubtotal = 0;
    let grandTotalShippingFee = 0;
    let grandTotalVendorDiscount = 0;

    for (const [vendorId, group] of vendorMap.entries()) {
      let subOrderRawSubtotal = 0;
      let subOrderTotalWeightGrams = 0;
      let allItemsSelected = group.items.length > 0;

      for (const item of group.items) {
        if (!item.isSelected) {
          allItemsSelected = false;
        } else if (item.availabilityStatus === 'AVAILABLE') {
          subOrderRawSubtotal += item.lineTotalMinor;
          subOrderTotalWeightGrams += item.weightGrams * item.quantity;
        }
      }

      const estimatedShippingFee =
        subOrderRawSubtotal > 0
          ? this.estimateShippingFee({
              vendorProvinceId: group.vendorInfo.provinceId,
              vendorRegionId: group.vendorInfo.regionId,
              customerProvinceId: deliveryAddress?.provinceId ?? null,
              customerRegionId: deliveryAddress?.regionId ?? null,
              totalWeightGrams: subOrderTotalWeightGrams,
            })
          : 0;

      let vendorDiscountAmount = 0;
      let appliedVendorVoucherInfo: CalculatedSubOrderQuote['appliedVendorVoucher'] = null;
      const vendorVoucher = vendorVouchersMap.get(vendorId);

      const now = new Date();
      if (
        vendorVoucher &&
        vendorVoucher.isActive &&
        subOrderRawSubtotal >= Number(vendorVoucher.minOrderValueMinor) &&
        new Date(vendorVoucher.startsAt) <= now &&
        new Date(vendorVoucher.expiresAt) > now
      ) {
        if (vendorVoucher.discountType === 'FIXED_AMOUNT') {
          vendorDiscountAmount = Math.min(vendorVoucher.discountValue, subOrderRawSubtotal);
        } else {
          const rawDiscount = Math.floor((subOrderRawSubtotal * vendorVoucher.discountValue) / 100);
          const capped = vendorVoucher.maxDiscountMinor
            ? Math.min(rawDiscount, Number(vendorVoucher.maxDiscountMinor))
            : rawDiscount;
          vendorDiscountAmount = Math.min(capped, subOrderRawSubtotal);
        }

        appliedVendorVoucherInfo = {
          id: vendorVoucher.voucherId,
          code: vendorVoucher.code,
          title: vendorVoucher.title,
          discountAmountMinor: vendorDiscountAmount,
        };
      }

      const subOrderValueAfterVendorVoucher = subOrderRawSubtotal - vendorDiscountAmount;

      grandMerchandiseSubtotal += subOrderRawSubtotal;
      grandTotalShippingFee += estimatedShippingFee;
      grandTotalVendorDiscount += vendorDiscountAmount;

      const hasSelectedPerishableItem = group.items.some(
        (item) => item.isSelected && item.isPerishable && item.availabilityStatus === 'AVAILABLE',
      );

      const codEligibility = this.evaluateCodEligibility({
        vendorProvinceId: group.vendorInfo.provinceId,
        vendorRegionId: group.vendorInfo.regionId,
        customerProvinceId: deliveryAddress?.provinceId ?? null,
        customerRegionId: deliveryAddress?.regionId ?? null,
        hasPerishableItem: hasSelectedPerishableItem,
      });

      const shippingUpsell = this.evaluateShippingUpsell({
        subOrderRawSubtotal,
        totalWeightGrams: subOrderTotalWeightGrams,
      });

      vendorGroups.push({
        vendor: {
          id: group.vendorInfo.id,
          name: group.vendorInfo.name,
          slug: group.vendorInfo.slug,
          provinceName: group.vendorInfo.provinceName,
        },
        allVendorItemsSelected: allItemsSelected,
        items: group.items,
        subOrderQuote: {
          rawSubtotalMinor: subOrderRawSubtotal,
          estimatedShippingFeeMinor: estimatedShippingFee,
          totalWeightGrams: subOrderTotalWeightGrams,
          isCodEligible: codEligibility.isCodEligible,
          codIneligibilityReason: codEligibility.ineligibilityReason,
          appliedVendorVoucher: appliedVendorVoucherInfo,
          subOrderValueAfterVendorVoucherMinor: subOrderValueAfterVendorVoucher,
          allocatedPlatformDiscountMinor: 0,
          allocatedShippingDiscountMinor: 0,
          subOrderPayableMinor: subOrderValueAfterVendorVoucher + estimatedShippingFee,
          shippingUpsell,
        },
      });
    }

    const totalMasterOrderValue = vendorGroups.reduce(
      (sum, g) => sum + g.subOrderQuote.subOrderValueAfterVendorVoucherMinor,
      0,
    );

    let totalPlatformDiscount = 0;
    let totalShippingDiscount = 0;
    let appliedPlatformVoucherInfo: CalculatedCartSummary['appliedPlatformVoucher'] = null;

    const now = new Date();
    if (
      platformVoucher &&
      platformVoucher.isActive &&
      totalMasterOrderValue >= Number(platformVoucher.minOrderValueMinor) &&
      new Date(platformVoucher.startsAt) <= now &&
      new Date(platformVoucher.expiresAt) > now
    ) {
      if (platformVoucher.voucherScope === 'ORDER_DISCOUNT') {
        if (platformVoucher.discountType === 'FIXED_AMOUNT') {
          totalPlatformDiscount = Math.min(platformVoucher.discountValue, totalMasterOrderValue);
        } else {
          const rawDisc = Math.floor((totalMasterOrderValue * platformVoucher.discountValue) / 100);
          const capped = platformVoucher.maxDiscountMinor
            ? Math.min(rawDisc, Number(platformVoucher.maxDiscountMinor))
            : rawDisc;
          totalPlatformDiscount = Math.min(capped, totalMasterOrderValue);
        }

        appliedPlatformVoucherInfo = {
          id: platformVoucher.id,
          code: platformVoucher.code,
          title: platformVoucher.title,
          voucherScope: 'ORDER_DISCOUNT',
          discountAmountMinor: totalPlatformDiscount,
        };

        this.allocateProRata({
          totalDiscount: totalPlatformDiscount,
          totalBaseValue: totalMasterOrderValue,
          groups: vendorGroups,
          getValue: (g) => g.subOrderQuote.subOrderValueAfterVendorVoucherMinor,
          setAllocated: (g, amount) => {
            /* eslint-disable-next-line no-param-reassign */
            g.subOrderQuote.allocatedPlatformDiscountMinor = amount;
          },
        });
      } else {
        if (platformVoucher.discountType === 'FIXED_AMOUNT') {
          totalShippingDiscount = Math.min(platformVoucher.discountValue, grandTotalShippingFee);
        } else {
          const rawDisc = Math.floor((grandTotalShippingFee * platformVoucher.discountValue) / 100);
          totalShippingDiscount = Math.min(rawDisc, grandTotalShippingFee);
        }

        appliedPlatformVoucherInfo = {
          id: platformVoucher.id,
          code: platformVoucher.code,
          title: platformVoucher.title,
          voucherScope: 'SHIPPING_DISCOUNT',
          discountAmountMinor: totalShippingDiscount,
        };

        this.allocateProRata({
          totalDiscount: totalShippingDiscount,
          totalBaseValue: grandTotalShippingFee,
          groups: vendorGroups,
          getValue: (g) => g.subOrderQuote.estimatedShippingFeeMinor,
          setAllocated: (g, amount) => {
            /* eslint-disable-next-line no-param-reassign */
            g.subOrderQuote.allocatedShippingDiscountMinor = amount;
          },
        });
      }
    }

    for (const g of vendorGroups) {
      const q = g.subOrderQuote;
      const effectiveShipping = Math.max(
        0,
        q.estimatedShippingFeeMinor - q.allocatedShippingDiscountMinor,
      );
      const effectiveMerchandise = Math.max(
        0,
        q.subOrderValueAfterVendorVoucherMinor - q.allocatedPlatformDiscountMinor,
      );
      q.subOrderPayableMinor = effectiveMerchandise + effectiveShipping;
    }

    const totalDiscount = grandTotalVendorDiscount + totalPlatformDiscount + totalShippingDiscount;
    const totalPayable = Math.max(
      0,
      grandMerchandiseSubtotal + grandTotalShippingFee - totalDiscount,
    );

    const canCheckout =
      selectedItemCount > 0 &&
      vendorGroups.some((g) =>
        g.items.some((i) => i.isSelected && i.availabilityStatus === 'AVAILABLE'),
      ) &&
      vendorGroups.every((g) =>
        g.items.every((i) => !i.isSelected || i.availabilityStatus === 'AVAILABLE'),
      );

    const firstCodIneligibleGroup = vendorGroups.find(
      (g) => g.items.some((i) => i.isSelected) && !g.subOrderQuote.isCodEligible,
    );
    const buyerCodBlockReason = params.buyerCodBlockReason ?? null;
    const isCartCodEligible = !firstCodIneligibleGroup && buyerCodBlockReason === null;
    const cartCodIneligibilityReason =
      buyerCodBlockReason ??
      (firstCodIneligibleGroup
        ? firstCodIneligibleGroup.subOrderQuote.codIneligibilityReason
        : null);

    return {
      vendorGroups,
      summary: {
        rawMerchandiseSubtotalMinor: grandMerchandiseSubtotal,
        totalShippingFeeMinor: grandTotalShippingFee,
        totalVendorDiscountMinor: grandTotalVendorDiscount,
        totalPlatformDiscountMinor: totalPlatformDiscount,
        totalShippingDiscountMinor: totalShippingDiscount,
        totalDiscountMinor: totalDiscount,
        appliedPlatformVoucher: appliedPlatformVoucherInfo,
        totalPayableMinor: totalPayable,
        isCodEligible: isCartCodEligible,
        codIneligibilityReason: cartCodIneligibilityReason,
        canCheckout,
      },
      totalDistinctItems,
      selectedItemCount,
      selectedTotalQuantity,
      allSelected: totalDistinctItems > 0 && selectedItemCount === totalDistinctItems,
    };
  }

  /**
   * Bộ Điều Hướng COD Thông Minh (Location & Perishability Matching Engine):
   * 1. Hàng khô/chế biến (shelfLifeDays > 14 ngày hoặc không có hạn ngắn): Luôn cho phép COD toàn quốc.
   * 2. Hàng tươi sống (shelfLifeDays <= 14 ngày):
   *    - Tuyến nội tỉnh (cùng tỉnh): Cho phép COD (giao xe máy 1-3h).
   *    - Tuyến nội vùng (cùng vùng kinh tế < 100km): Cho phép COD (giao trong ngày bằng thùng xốp đá gel).
   *    - Tuyến liên vùng / khoảng cách xa: KHÓA CHẶT COD, bắt buộc chuyển khoản trực tuyến để bảo vệ HTX.
   */
  public static evaluateCodEligibility(params: {
    vendorProvinceId: string | null;
    vendorRegionId: string | null;
    customerProvinceId: string | null;
    customerRegionId: string | null;
    hasPerishableItem: boolean;
  }): { isCodEligible: boolean; ineligibilityReason: string | null } {
    const {
      vendorProvinceId,
      vendorRegionId,
      customerProvinceId,
      customerRegionId,
      hasPerishableItem,
    } = params;

    // Rule 1: Nếu không có sản phẩm tươi sống nào (hàng khô, chế biến, thủ công...)
    if (!hasPerishableItem) {
      return { isCodEligible: true, ineligibilityReason: null };
    }

    // Rule 2: Chưa chọn địa chỉ giao hàng -> tạm thời cho phép
    if (!customerProvinceId && !customerRegionId) {
      return { isCodEligible: true, ineligibilityReason: null };
    }

    // Tuyến nội tỉnh: Cùng tỉnh/thành phố
    if (vendorProvinceId && customerProvinceId && vendorProvinceId === customerProvinceId) {
      return { isCodEligible: true, ineligibilityReason: null };
    }

    // Tuyến nội vùng: Cùng vùng kinh tế (Bắc - Trung - Nam)
    if (vendorRegionId && customerRegionId && vendorRegionId === customerRegionId) {
      return { isCodEligible: true, ineligibilityReason: null };
    }

    // Tuyến liên vùng giao xa: Khóa COD
    return {
      isCodEligible: false,
      ineligibilityReason:
        'Kiện hàng chứa nông sản tươi sống giao xa liên vùng nên không hỗ trợ COD để bảo đảm chất lượng. Vui lòng chọn thanh toán trực tuyến.',
    };
  }

  /**
   * Thuật toán phân bổ theo tỷ lệ (Pro-rata Allocation) chuẩn TMĐT:
   * 1. Mỗi đơn con nhận = FLOOR(Tổng giảm * (Giá trị đơn con / Tổng giá trị))
   * 2. Phần dư do làm tròn (Remainder) được cộng trọn vẹn vào đơn con có giá trị lớn nhất.
   * Đảm bảo: SUM(allocated) === totalDiscount chuẩn xác tuyệt đối đến 1 VNĐ.
   */
  private static allocateProRata(options: {
    totalDiscount: number;
    totalBaseValue: number;
    groups: CalculatedVendorGroup[];
    getValue: (g: CalculatedVendorGroup) => number;
    setAllocated: (g: CalculatedVendorGroup, amount: number) => void;
  }): void {
    const { totalDiscount, totalBaseValue, groups, getValue, setAllocated } = options;
    if (totalDiscount <= 0 || totalBaseValue <= 0 || groups.length === 0) return;

    let totalAllocated = 0;
    let maxBaseValue = 0;
    let maxGroupIndex = -1;
    const allocatedAmounts = new Array<number>(groups.length).fill(0);

    groups.forEach((g, i) => {
      const baseVal = getValue(g);

      if (baseVal <= 0) {
        return;
      }

      if (baseVal > maxBaseValue) {
        maxBaseValue = baseVal;
        maxGroupIndex = i;
      }

      const allocated = Math.floor((totalDiscount * baseVal) / totalBaseValue);
      allocatedAmounts[i] = allocated;
      totalAllocated += allocated;
    });

    const remainder = totalDiscount - totalAllocated;
    if (remainder > 0 && maxGroupIndex >= 0) {
      allocatedAmounts[maxGroupIndex] = (allocatedAmounts[maxGroupIndex] ?? 0) + remainder;
    }

    groups.forEach((g, i) => {
      setAllocated(g, allocatedAmounts[i] ?? 0);
    });
  }

  /**
   * Ước tính cước vận chuyển chuẩn OCOP:
   * - Nội tỉnh: 18.000₫ cho 1.000g đầu + 3.000₫/500g tiếp theo.
   * - Nội vùng: 28.000₫ cho 1.000g đầu + 5.000₫/500g tiếp theo.
   * - Liên vùng: 38.000₫ cho 1.000g đầu + 7.000₫/500g tiếp theo.
   */
  public static estimateShippingFee(params: {
    vendorProvinceId: string | null;
    vendorRegionId: string | null;
    customerProvinceId: string | null;
    customerRegionId: string | null;
    totalWeightGrams: number;
  }): number {
    const {
      vendorProvinceId,
      vendorRegionId,
      customerProvinceId,
      customerRegionId,
      totalWeightGrams,
    } = params;

    let baseRate = 28000;
    let stepRate = 5000;

    if (vendorProvinceId && customerProvinceId && vendorProvinceId === customerProvinceId) {
      baseRate = 18000;
      stepRate = 3000;
    } else if (vendorRegionId && customerRegionId && vendorRegionId === customerRegionId) {
      baseRate = 28000;
      stepRate = 5000;
    } else if (vendorRegionId && customerRegionId && vendorRegionId !== customerRegionId) {
      baseRate = 38000;
      stepRate = 7000;
    }

    const weight = Math.max(100, totalWeightGrams);
    if (weight <= 1000) {
      return baseRate;
    }

    const extraSteps = Math.ceil((weight - 1000) / 500);
    return baseRate + extraSteps * stepRate;
  }

  /**
   * Tính dung lượng cân nặng còn trống (freeWeightCapacityGrams) trong nấc cước bưu chính hiện tại.
   * - Bậc 1: <= 1.000g (nội tỉnh 18k, nội vùng 28k, liên vùng 38k)
   * - Các bậc tiếp theo: mỗi 500g
   */
  public static calculateFreeWeightCapacity(totalWeightGrams: number): number {
    if (totalWeightGrams <= 0) return 1000;
    if (totalWeightGrams <= 1000) return 1000 - totalWeightGrams;
    const excess = (totalWeightGrams - 1000) % 500;
    return excess === 0 ? 0 : 500 - excess;
  }

  /**
   * Tính toán tiến trình gom đơn cùng Shop để tối ưu cước vận chuyển (US-4.1)
   */
  public static evaluateShippingUpsell(params: {
    subOrderRawSubtotal: number;
    totalWeightGrams: number;
  }): CalculatedShippingUpsell {
    const thresholdMinor = this.BUNDLE_SHIPPING_THRESHOLD_MINOR;
    const discountRewardMinor = this.BUNDLE_SHIPPING_REWARD_MINOR;
    const currentSubtotalMinor = params.subOrderRawSubtotal;
    const remainingMinor = Math.max(0, thresholdMinor - currentSubtotalMinor);
    const progressPercent = Math.min(
      100,
      Math.floor((currentSubtotalMinor / thresholdMinor) * 100),
    );
    const isQualified = currentSubtotalMinor >= thresholdMinor;
    const freeWeightCapacityGrams = this.calculateFreeWeightCapacity(params.totalWeightGrams);

    return {
      thresholdMinor,
      currentSubtotalMinor,
      remainingMinor,
      discountRewardMinor,
      progressPercent,
      isQualified,
      freeWeightCapacityGrams,
    };
  }
}
