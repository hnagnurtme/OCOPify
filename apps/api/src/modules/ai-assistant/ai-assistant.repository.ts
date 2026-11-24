import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  notInArray,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';

import {
  OCOPIFY_AI_KNOWLEDGE_SUMMARY,
  OCOPIFY_ESCROW_PROTECTION,
  OCOPIFY_PLATFORM_INFO,
  OCOPIFY_RETURN_POLICY,
  OCOPIFY_SHIPPING_POLICY,
  OCOPIFY_VENDOR_POLICY,
} from '@repo/shared-types';

import {
  categories,
  mediaAssets,
  orderItems,
  orders,
  productCertifications,
  productImages,
  products,
  productVariants,
  provinces,
  regions,
  shipments,
  stories,
  subOrders,
  vendorAiPurchases,
  vendorAiQuotas,
  vendorApplications,
  vendors,
  type VendorAiPurchase,
  type VendorAiQuota,
} from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';

import type { VendorAiQuotaDetailsResponseDto } from './dto/ai-assistant.dto.js';

export interface VnDateContext {
  todayIso: string;
  todayVn: string;
  yesterdayIso: string;
  yesterdayVn: string;
  dayBeforeYesterdayIso: string;
  dayBeforeYesterdayVn: string;
  thisMonthIso: string;
  thisMonthLabel: string;
  lastMonthIso: string;
  lastMonthLabel: string;
  currentYear: string;
  currentTimeVn: string;
}

export function getVnDateContext(now = new Date()): VnDateContext {
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  const vnDate = new Date(now.getTime() + vnOffsetMs);

  const y = vnDate.getUTCFullYear();
  const m = vnDate.getUTCMonth();
  const d = vnDate.getUTCDate();
  const hh = String(vnDate.getUTCHours()).padStart(2, '0');
  const mm = String(vnDate.getUTCMinutes()).padStart(2, '0');

  const pad2 = (n: number) => String(n).padStart(2, '0');

  const formatIso = (year: number, month: number, day: number) =>
    `${String(year)}-${pad2(month + 1)}-${pad2(day)}`;
  const formatVn = (year: number, month: number, day: number) =>
    `${pad2(day)}/${pad2(month + 1)}/${String(year)}`;

  const yesterdayObj = new Date(Date.UTC(y, m, d - 1));
  const dayBeforeYesterdayObj = new Date(Date.UTC(y, m, d - 2));

  const yYesterday = yesterdayObj.getUTCFullYear();
  const mYesterday = yesterdayObj.getUTCMonth();
  const dYesterday = yesterdayObj.getUTCDate();

  const yDayBefore = dayBeforeYesterdayObj.getUTCFullYear();
  const mDayBefore = dayBeforeYesterdayObj.getUTCMonth();
  const dDayBefore = dayBeforeYesterdayObj.getUTCDate();

  const lastMonthYear = m === 0 ? y - 1 : y;
  const lastMonthNumber = m === 0 ? 12 : m;

  return {
    todayIso: formatIso(y, m, d),
    todayVn: formatVn(y, m, d),
    yesterdayIso: formatIso(yYesterday, mYesterday, dYesterday),
    yesterdayVn: formatVn(yYesterday, mYesterday, dYesterday),
    dayBeforeYesterdayIso: formatIso(yDayBefore, mDayBefore, dDayBefore),
    dayBeforeYesterdayVn: formatVn(yDayBefore, mDayBefore, dDayBefore),
    thisMonthIso: `${String(y)}-${pad2(m + 1)}`,
    thisMonthLabel: `Tháng ${String(m + 1)}/${String(y)}`,
    lastMonthIso: `${String(lastMonthYear)}-${pad2(lastMonthNumber)}`,
    lastMonthLabel: `Tháng ${String(lastMonthNumber)}/${String(lastMonthYear)}`,
    currentYear: String(y),
    currentTimeVn: `${hh}:${mm} ${formatVn(y, m, d)}`,
  };
}

export interface QueriedPeriodResult {
  detected: boolean;
  type:
    | 'TODAY'
    | 'YESTERDAY'
    | 'DAY_BEFORE_YESTERDAY'
    | 'THIS_MONTH'
    | 'LAST_MONTH'
    | 'SEVEN_DAYS'
    | 'SPECIFIC_DATE'
    | 'GENERAL';
  label: string;
  targetIsoDate?: string;
  targetMonthIso?: string;
}

export function parsePeriodIntent(userQuery: string, dateCtx: VnDateContext): QueriedPeriodResult {
  const q = userQuery.toLowerCase().trim();

  // 1. Day before yesterday (hôm kia, hôm kìa, ngày kia)
  if (/hôm kia|ngày kia|hôm kìa/.test(q)) {
    return {
      detected: true,
      type: 'DAY_BEFORE_YESTERDAY',
      label: `Hôm kia (${dateCtx.dayBeforeYesterdayVn})`,
      targetIsoDate: dateCtx.dayBeforeYesterdayIso,
    };
  }

  // 2. Yesterday (hôm qua, ngày hôm qua, hôm trc, hôm trước)
  if (/hôm qua|ngày qua|hôm trc|hôm trước/.test(q)) {
    return {
      detected: true,
      type: 'YESTERDAY',
      label: `Hôm qua (${dateCtx.yesterdayVn})`,
      targetIsoDate: dateCtx.yesterdayIso,
    };
  }

  // 3. Today (hôm nay, ngày hôm nay, ngày nay, bữa nay, nay)
  if (/hôm nay|ngày nay|bữa nay|ngày hôm nay|\bnay\b/.test(q)) {
    return {
      detected: true,
      type: 'TODAY',
      label: `Hôm nay (${dateCtx.todayVn})`,
      targetIsoDate: dateCtx.todayIso,
    };
  }

  // 4. This month (tháng này, tháng hiện tại, trong tháng)
  if (/tháng này|tháng hiện tại|trong tháng/.test(q)) {
    return {
      detected: true,
      type: 'THIS_MONTH',
      label: dateCtx.thisMonthLabel,
      targetMonthIso: dateCtx.thisMonthIso,
    };
  }

  // 5. Last month (tháng trước, tháng trc, tháng vừa rồi, tháng qua)
  if (/tháng trước|tháng trc|tháng vừa rồi|tháng qua/.test(q)) {
    return {
      detected: true,
      type: 'LAST_MONTH',
      label: dateCtx.lastMonthLabel,
      targetMonthIso: dateCtx.lastMonthIso,
    };
  }

  // 6. Specific date: "ngày 06/11", "ngày 6/11/2026", "06/11/2026", "ngày 6 tháng 11"
  const datePattern = /(?:ngày\s+)?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?/;
  const dateMatch = datePattern.exec(q);
  if (dateMatch?.[1] && dateMatch[2]) {
    const day = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const year = dateMatch[3] ? parseInt(dateMatch[3], 10) : parseInt(dateCtx.currentYear, 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const iso = `${String(year)}-${pad2(month)}-${pad2(day)}`;
      const vn = `${pad2(day)}/${pad2(month)}/${String(year)}`;
      return {
        detected: true,
        type: 'SPECIFIC_DATE',
        label: `Ngày ${vn}`,
        targetIsoDate: iso,
      };
    }
  }

  const vietnameseDatePattern = /(?:ngày\s+)?(\d{1,2})\s+tháng\s+(\d{1,2})(?:\s+năm\s+(\d{4}))?/;
  const vnMatch = vietnameseDatePattern.exec(q);
  if (vnMatch?.[1] && vnMatch[2]) {
    const day = parseInt(vnMatch[1], 10);
    const month = parseInt(vnMatch[2], 10);
    const year = vnMatch[3] ? parseInt(vnMatch[3], 10) : parseInt(dateCtx.currentYear, 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const iso = `${String(year)}-${pad2(month)}-${pad2(day)}`;
      const vn = `${pad2(day)}/${pad2(month)}/${String(year)}`;
      return {
        detected: true,
        type: 'SPECIFIC_DATE',
        label: `Ngày ${vn}`,
        targetIsoDate: iso,
      };
    }
  }

  // 7. 7 days / weekly
  if (/7 ngày|tuần qua|tuần này|gần đây/.test(q)) {
    return {
      detected: true,
      type: 'SEVEN_DAYS',
      label: '7 ngày qua',
    };
  }

  return {
    detected: false,
    type: 'GENERAL',
    label: `Hôm nay (${dateCtx.todayVn})`,
  };
}

@Injectable()
export class AiAssistantRepository {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AiAssistantRepository.name);
  }

  /**
   * Fetches public catalog, platform policies, and optional customer-scoped order facts.
   * Runs under RLS public / customer mode in READ ONLY transactions.
   */
  async fetchCustomerFacts(
    userQuery: string,
    userId?: string,
    _history?: { role: string; content: string }[],
    seenProductIds: string[] = [],
    lastRegion?: 'NORTH' | 'CENTRAL' | 'SOUTH',
  ): Promise<Record<string, unknown>> {
    const facts: Record<string, unknown> = {};
    const normalized = userQuery.toLowerCase().trim();

    // 1. Check for policy / warranty / return / shipping / platform info intent
    const isPolicyQuery =
      /chính sách|hoàn trả|đổi trả|bảo hành|khiếu nại|vận chuyển|giao hàng|thanh toán|escrow|tạm giữ|an toàn|kiểm định|nguồn gốc|tiêu chuẩn|đồng kiểm|về ocopify|giới thiệu|sứ mệnh|liên hệ|hotline|điều khoản|bảo mật|quy định|sao ocop|rfd|voucher.*hoàn|hạn sử dụng|date|cận date/.test(
        normalized,
      );

    if (isPolicyQuery) {
      facts['platform_policies'] = {
        return_and_refund: `Chính sách Đổi trả & Hoàn tiền (${String(OCOPIFY_RETURN_POLICY.returnWindowHours)} giờ): Khách hàng có trọn vẹn ${String(OCOPIFY_RETURN_POLICY.returnWindowHours)} giờ kiểm tra nông sản. Áp dụng 2 luồng hoàn tiền linh hoạt theo tính chất sản phẩm: (1) Nhóm hàng không thể trả lại (nông sản tươi sống dập nát, hư hại do vận chuyển hoặc không thể bảo quản gửi ngược): Hoàn tiền 100% bằng Voucher OCOPify (${OCOPIFY_RETURN_POLICY.voucherPrefix}..., hạn ${String(OCOPIFY_RETURN_POLICY.voucherValidityDays)} ngày) và KHÔNG CẦN TRẢ HÀNG; (2) Nhóm hàng có thể trả lại (đồ khô đóng gói, giao sai quy cách, sai phân loại còn nguyên bao bì): Bưu tá thu hồi miễn phí tại nhà, hoàn tiền ngân hàng trong ${OCOPIFY_RETURN_POLICY.bankRefundHours}.`,
        escrow_buyer_protection: `Cơ chế Bảo vệ Thanh toán (Ví tạm giữ Escrow ${String(OCOPIFY_ESCROW_PROTECTION.protectionHours)} giờ): ${OCOPIFY_ESCROW_PROTECTION.summary}`,
        quality_and_date_commitments:
          '3 Cam kết Vàng: (1) 100% OCOP chính danh từ HTX (đền bù gấp 2 lần nếu hàng giả); (2) Date mới > 50% thời hạn sử dụng thực tế khi nhận; (3) Giao tận vườn trực tiếp từ Hợp tác xã.',
        delivery_inspection: `Vận chuyển & Quyền Đồng kiểm: Khách hàng ĐƯỢC PHÉP ĐỒNG KIỂM cùng nhân viên giao hàng trước khi ký nhận. Đóng gói chuyên biệt chống sốc. Hàng tươi sống giao nhanh/nội vùng, hàng khô chế biến COD toàn quốc qua ${OCOPIFY_SHIPPING_POLICY.partners.join(', ')}.`,
        customer_care_support: `Đội ngũ CSKH OCOPify hỗ trợ qua hotline ${OCOPIFY_PLATFORM_INFO.hotline} (${OCOPIFY_PLATFORM_INFO.hotlineOperatingHours}) và email ${OCOPIFY_PLATFORM_INFO.supportEmail}.`,
        canonical_summary: OCOPIFY_AI_KNOWLEDGE_SUMMARY,
      };
    }

    // 2. Region detection with context inheritance
    let targetRegionCodes: string[] | undefined;
    let targetRegionName: string | undefined;
    let targetRegionCodeEnum: 'NORTH' | 'CENTRAL' | 'SOUTH' | undefined;

    if (
      /miền bắc|bắc bộ|phía bắc|hà nội|tuyên quang|lào cai|quảng ninh|thái nguyên|bắc kạn|hải phòng/.test(
        normalized,
      )
    ) {
      targetRegionCodes = ['DBSH', 'TDMNPB'];
      targetRegionName = 'Miền Bắc';
      targetRegionCodeEnum = 'NORTH';
    } else if (
      /miền trung|trung bộ|tây nguyên|đà nẵng|quảng nam|huế|khánh hòa|lâm đồng|đắk lắk/.test(
        normalized,
      )
    ) {
      targetRegionCodes = ['BTB_DHMT', 'TAY_NGUYEN'];
      targetRegionName = 'Miền Trung & Tây Nguyên';
      targetRegionCodeEnum = 'CENTRAL';
    } else if (
      /miền nam|nam bộ|miền tây|sông cửu long|sài gòn|hồ chí minh|đồng tháp|cần thơ|cà mau/.test(
        normalized,
      )
    ) {
      targetRegionCodes = ['DONG_NAM_BO', 'DBSCL'];
      targetRegionName = 'Miền Nam';
      targetRegionCodeEnum = 'SOUTH';
    } else if (
      /khác|thêm|nữa|tiếp|còn không|món khác|sản phẩm khác/.test(normalized) &&
      lastRegion
    ) {
      if (lastRegion === 'NORTH') {
        targetRegionCodes = ['DBSH', 'TDMNPB'];
        targetRegionName = 'Miền Bắc';
        targetRegionCodeEnum = 'NORTH';
      } else if (lastRegion === 'CENTRAL') {
        targetRegionCodes = ['BTB_DHMT', 'TAY_NGUYEN'];
        targetRegionName = 'Miền Trung & Tây Nguyên';
        targetRegionCodeEnum = 'CENTRAL';
      } else {
        targetRegionCodes = ['DONG_NAM_BO', 'DBSCL'];
        targetRegionName = 'Miền Nam';
        targetRegionCodeEnum = 'SOUTH';
      }
    }

    // Star rating detection
    let minStarRating = 0;
    if (/5\s*sao/.test(normalized)) {
      minStarRating = 5;
    } else if (/4\s*sao/.test(normalized)) {
      minStarRating = 4;
    } else if (/3\s*sao/.test(normalized)) {
      minStarRating = 3;
    }

    // Category / product keyword extraction
    const commonKeywords = [
      'trà',
      'chè',
      'cà phê',
      'mật ong',
      'gạo',
      'miến',
      'nấm',
      'yến',
      'sen',
      'hạt',
      'tỏi',
      'tiêu',
      'rượu',
      'nem',
      'bánh',
      'sấy',
      'tinh bột',
      'nước mắm',
      'đông trùng',
    ];
    const matchedKeyword = commonKeywords.find((kw) => normalized.includes(kw));

    // Check if customer is asking about vendor / shop analytics (role boundary check)
    const isVendorAnalyticsQuery =
      /doanh số|doanh thu|bán hàng|cửa hàng của tôi|shop của tôi|gian hàng của tôi|tồn kho|khách mua tại shop|quản trị gian hàng/.test(
        normalized,
      );

    // Check if customer is asking about admin / platform operations (role boundary check)
    const isAdminAnalyticsQuery =
      /gmv|toàn sàn|hồ sơ.*chờ duyệt|duyệt hồ sơ|hồ sơ htx|hồ sơ hợp tác xã|quản trị sàn|quản trị viên|vi phạm sla/.test(
        normalized,
      );

    if (isVendorAnalyticsQuery) {
      facts['role_notice'] = {
        current_role: 'CUSTOMER',
        target_role: 'VENDOR_ADMIN',
        message:
          'Tài khoản hiện tại của Anh/Chị là tài khoản Khách hàng (Customer) trên sàn OCOPify, không sở hữu gian hàng. Nếu Anh/Chị là Chủ gian hàng/Hợp tác xã (Vendor), vui lòng đăng nhập vào Cổng Quản Trị Gian Hàng (Vendor Portal) để tra cứu doanh số, đơn hàng và phân tích chuyên sâu.',
      };
    } else if (isAdminAnalyticsQuery) {
      facts['role_notice'] = {
        current_role: 'CUSTOMER',
        target_role: 'PLATFORM_ADMIN',
        message:
          'Tài khoản hiện tại của Anh/Chị là tài khoản Khách hàng (Customer) trên sàn OCOPify. Các số liệu điều hành toàn sàn (Tổng GMV, hồ sơ thẩm định KYC, vi phạm SLA) là dữ liệu bảo mật nội bộ chỉ dành riêng cho Ban Quản Trị Sàn (Platform Admin). Nếu Anh/Chị là Quản trị viên, vui lòng đăng nhập bằng tài khoản Platform Admin để Trợ lý Điều Hành (Admin Copilot) báo cáo chi tiết nhé ạ!',
      };
    }

    // Order inquiry detection and Order Code extraction
    const orderCodeMatch =
      /OCOP-([A-Za-z0-9_-]+)/i.exec(userQuery) ?? /(?:OCOP-)?(\d{6,10}-\d{4,8})/i.exec(userQuery);
    const fullMatch = orderCodeMatch?.[0];
    const extractedOrderCode = fullMatch
      ? fullMatch.toUpperCase().startsWith('OCOP-')
        ? fullMatch.toUpperCase()
        : `OCOP-${fullMatch.toUpperCase()}`
      : undefined;

    const isOrderInquiry =
      Boolean(extractedOrderCode) ||
      /đơn hàng|đơn mua|đơn vừa rồi|tra cứu đơn|kiểm tra đơn|đơn của tôi|mua gì trong này|giao hàng chưa|vận chuyển chưa|mã đơn|đơn nào/i.test(
        normalized,
      );

    // If pure policy question, order inquiry, or role mismatch query from customer, skip fetching storefront products
    const hasProductIntent =
      !isPolicyQuery &&
      !isVendorAnalyticsQuery &&
      !isAdminAnalyticsQuery &&
      !isOrderInquiry &&
      /sản phẩm|gợi ý|đặc sản|mua|tìm|loại|món|hàng|quà|trà|bánh/.test(normalized);

    if (hasProductIntent) {
      facts['products'] = await this.txManager.runAsPublic(async (tx) => {
        await tx.execute(sql`SET LOCAL statement_timeout = '5000'`);

        const buildConditions = (excludeIds: string[]): SQL[] => {
          const conds: SQL[] = [eq(products.status, 'PUBLISHED'), isNull(products.deletedAt)];

          if (excludeIds.length > 0) {
            conds.push(notInArray(products.id, excludeIds));
          }

          if (targetRegionCodes && targetRegionCodes.length > 0) {
            conds.push(inArray(regions.code, targetRegionCodes));
          }

          if (matchedKeyword) {
            conds.push(ilike(products.name, `%${matchedKeyword}%`));
          }

          if (!targetRegionCodes && !matchedKeyword) {
            const searchTokens = userQuery
              .replace(/[?.,!]/g, '')
              .split(/\s+/)
              .filter((w) => w.length >= 3);
            if (searchTokens.length > 0) {
              const tokenClauses = searchTokens.map((token) => ilike(products.name, `%${token}%`));
              const orClause = or(...tokenClauses, eq(products.isFeatured, true));
              if (orClause) {
                conds.push(orClause);
              }
            } else {
              conds.push(eq(products.isFeatured, true));
            }
          }

          return conds;
        };

        const executeQuery = async (excludeIds: string[]) => {
          return tx
            .select({
              id: products.id,
              name: products.name,
              slug: products.slug,
              summary: products.summary,
              vendorName: sql<string>`COALESCE(${vendors.displayName}, ${vendors.name}, 'Hợp tác xã OCOP')`,
              vendorId: products.vendorId,
              categoryName: sql<string>`COALESCE(${categories.name}, 'Nông sản đặc sản')`,
              ocopStarRating: sql<number>`COALESCE(MAX(${productCertifications.starRating}), 4)`,
              provinceName: sql<string>`COALESCE(${provinces.name}, 'Việt Nam')`,
              regionName: sql<string>`COALESCE(${regions.name}, 'Việt Nam')`,
              minPriceMinor: sql<number>`COALESCE(MIN(${productVariants.priceMinor}), 0)`,
            })
            .from(products)
            .leftJoin(provinces, eq(products.originProvinceId, provinces.id))
            .leftJoin(regions, eq(provinces.regionId, regions.id))
            .leftJoin(vendors, eq(products.vendorId, vendors.id))
            .leftJoin(categories, eq(products.categoryId, categories.id))
            .leftJoin(productVariants, eq(productVariants.productId, products.id))
            .leftJoin(
              productCertifications,
              and(
                eq(productCertifications.productId, products.id),
                eq(productCertifications.isCurrent, true),
              ),
            )
            .where(and(...buildConditions(excludeIds)))
            .groupBy(
              products.id,
              products.name,
              products.slug,
              products.summary,
              vendors.displayName,
              vendors.name,
              products.vendorId,
              categories.name,
              provinces.name,
              regions.name,
            )
            .having(
              minStarRating > 0
                ? gte(sql`COALESCE(MAX(${productCertifications.starRating}), 4)`, minStarRating)
                : sql`true`,
            )
            .orderBy(desc(products.isFeatured), desc(products.createdAt))
            .limit(16);
        };

        // Try querying excluding already seen products
        let rows = await executeQuery(seenProductIds);

        // If no rows left due to exclusion, reset exclusion to keep answering
        if (rows.length === 0 && seenProductIds.length > 0) {
          rows = await executeQuery([]);
        }

        // Apply Vendor Diversity: pick at most 1 product per vendor to maximize variety
        const diverse: typeof rows = [];
        const seenVendors = new Set<string>();

        for (const row of rows) {
          const vKey = row.vendorId;
          if (!seenVendors.has(vKey)) {
            seenVendors.add(vKey);
            diverse.push(row);
            if (diverse.length >= 4) break;
          }
        }

        // If still fewer than 4, fill with remaining products
        if (diverse.length < 4) {
          for (const row of rows) {
            if (!diverse.some((p) => p.id === row.id)) {
              diverse.push(row);
              if (diverse.length >= 4) break;
            }
          }
        }

        const productIds = diverse.map((p) => p.id);
        const imageMap = new Map<string, string>();
        if (productIds.length > 0) {
          const imageRows = await tx
            .selectDistinctOn([productImages.productId], {
              productId: productImages.productId,
              storageKey: mediaAssets.storageKey,
            })
            .from(productImages)
            .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
            .where(
              and(
                inArray(productImages.productId, productIds),
                isNull(productImages.deletedAt),
                isNull(mediaAssets.deletedAt),
              ),
            )
            .orderBy(
              asc(productImages.productId),
              asc(productImages.sortOrder),
              asc(productImages.id),
            );

          for (const img of imageRows) {
            imageMap.set(img.productId, this.storage.getPublicUrl(img.storageKey));
          }
        }

        return diverse.map((p) => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          summary: p.summary,
          vendor_name: p.vendorName,
          category_name: p.categoryName,
          ocop_star_rating: p.ocopStarRating,
          province_name: p.provinceName,
          region_name: p.regionName,
          min_price_minor: p.minPriceMinor,
          thumbnail_url: imageMap.get(p.id) ?? null,
        }));
      });

      if (targetRegionName) {
        facts['searched_region'] = targetRegionName;
      }
      if (targetRegionCodeEnum) {
        facts['searched_region_code'] = targetRegionCodeEnum;
      }
    } else {
      facts['products'] = [];
    }

    // 3. Fetch public featured stories (only if searching products)
    if (hasProductIntent) {
      facts['stories'] = await this.txManager.runAsPublic(async (tx) => {
        await tx.execute(sql`SET LOCAL statement_timeout = '5000'`);
        return tx
          .select({
            id: stories.id,
            title: stories.title,
            summary: stories.excerpt,
          })
          .from(stories)
          .where(and(eq(stories.status, 'PUBLISHED'), isNull(stories.deletedAt)))
          .orderBy(desc(stories.createdAt))
          .limit(2);
      });
    }

    // 4. Fetch customer orders & detailed order items
    if (!isVendorAnalyticsQuery && !isAdminAnalyticsQuery) {
      if (userId) {
        const orderData = await this.txManager.runAsCustomer(userId, async (tx) => {
          await tx.execute(sql`SET LOCAL statement_timeout = '5000'`);

          const targetConditions = [eq(orders.buyerId, userId)];
          if (extractedOrderCode) {
            targetConditions.push(eq(orders.orderCode, extractedOrderCode));
          }

          let orderRows = await tx
            .select({
              id: orders.id,
              orderCode: orders.orderCode,
              status: orders.status,
              totalMinor: orders.grandTotalMinor,
              createdAt: orders.createdAt,
            })
            .from(orders)
            .where(and(...targetConditions))
            .orderBy(desc(orders.createdAt))
            .limit(extractedOrderCode ? 1 : 5);

          if (orderRows.length === 0 && extractedOrderCode) {
            orderRows = await tx
              .select({
                id: orders.id,
                orderCode: orders.orderCode,
                status: orders.status,
                totalMinor: orders.grandTotalMinor,
                createdAt: orders.createdAt,
              })
              .from(orders)
              .where(eq(orders.buyerId, userId))
              .orderBy(desc(orders.createdAt))
              .limit(5);
          }

          if (orderRows.length === 0) {
            return { myOrders: [], queriedOrder: null, allItems: [] };
          }

          const orderIds = orderRows.map((o) => o.id);

          const subsList = await tx
            .select({
              orderId: subOrders.orderId,
              subOrderCode: subOrders.subOrderCode,
              status: subOrders.status,
              shippingFeeMinor: subOrders.shippingFeeMinor,
              payableMinor: subOrders.payableMinor,
              vendorName: sql<string>`COALESCE(${vendors.displayName}, ${vendors.name}, 'Hợp tác xã OCOP')`,
              carrierCode: shipments.carrierCode,
              trackingCode: shipments.trackingCode,
              shippingStatus: shipments.shippingStatus,
              deliveredAt: shipments.deliveredAt,
            })
            .from(subOrders)
            .leftJoin(vendors, eq(subOrders.vendorId, vendors.id))
            .leftJoin(
              shipments,
              and(eq(shipments.subOrderId, subOrders.id), eq(shipments.direction, 'FORWARD')),
            )
            .where(inArray(subOrders.orderId, orderIds));

          const itemsList = await tx
            .select({
              id: orderItems.id,
              orderId: orderItems.orderId,
              name: orderItems.productNameSnapshot,
              variantName: orderItems.variantNameSnapshot,
              slug: orderItems.productSlugSnapshot,
              quantity: orderItems.quantity,
              unitPriceMinor: orderItems.unitPriceMinor,
              lineTotalMinor: orderItems.lineTotalMinor,
              thumbnailUrl: orderItems.thumbnailUrlSnapshot,
              ocopStarRating: orderItems.ocopStarRatingSnapshot,
              vendorName: sql<string>`COALESCE(${vendors.displayName}, ${vendors.name}, 'Hợp tác xã OCOP')`,
            })
            .from(orderItems)
            .leftJoin(vendors, eq(orderItems.vendorId, vendors.id))
            .where(inArray(orderItems.orderId, orderIds));

          const itemsByOrderId = new Map<string, typeof itemsList>();
          for (const item of itemsList) {
            const list = itemsByOrderId.get(item.orderId) ?? [];
            list.push(item);
            itemsByOrderId.set(item.orderId, list);
          }

          const subsByOrderId = new Map<string, typeof subsList>();
          for (const s of subsList) {
            const list = subsByOrderId.get(s.orderId) ?? [];
            list.push(s);
            subsByOrderId.set(s.orderId, list);
          }

          const dateCtx = getVnDateContext();
          const mappedOrders = orderRows.map((o) => {
            const items = itemsByOrderId.get(o.id) ?? [];
            const pkgs = subsByOrderId.get(o.id) ?? [];

            const createdAtDate = o.createdAt;
            const vnOffsetMs = 7 * 60 * 60 * 1000;
            const vnDate = new Date(createdAtDate.getTime() + vnOffsetMs);
            const y = vnDate.getUTCFullYear();
            const m = vnDate.getUTCMonth();
            const d = vnDate.getUTCDate();
            const hh = String(vnDate.getUTCHours()).padStart(2, '0');
            const mm = String(vnDate.getUTCMinutes()).padStart(2, '0');
            const pad2 = (n: number) => String(n).padStart(2, '0');
            const orderDateIso = `${String(y)}-${pad2(m + 1)}-${pad2(d)}`;
            const orderDateVn = `${pad2(d)}/${pad2(m + 1)}/${String(y)}`;
            const orderTimeVn = `${hh}:${mm}`;

            let relativeDay = orderDateVn;
            if (orderDateIso === dateCtx.todayIso) {
              relativeDay = 'Hôm nay';
            } else if (orderDateIso === dateCtx.yesterdayIso) {
              relativeDay = 'Hôm qua';
            } else if (orderDateIso === dateCtx.dayBeforeYesterdayIso) {
              relativeDay = 'Hôm kia';
            }

            return {
              id: o.id,
              order_code: o.orderCode,
              orderCode: o.orderCode,
              status: o.status,
              total_minor: o.totalMinor,
              totalMinor: o.totalMinor,
              created_at: o.createdAt,
              order_date_vn: orderDateVn,
              order_time_vn: orderTimeVn,
              relative_day: relativeDay,
              formatted_date_time_vn: `${orderTimeVn} ngày ${orderDateVn} (${relativeDay})`,
              packages: pkgs.map((p) => ({
                sub_order_code: p.subOrderCode,
                vendor_name: p.vendorName,
                status: p.status,
                carrier: p.carrierCode,
                tracking_code: p.trackingCode,
                shipping_status: p.shippingStatus,
                delivered_at: p.deliveredAt,
              })),
              items: items.map((i) => ({
                id: i.id,
                name: i.name,
                variant_name: i.variantName,
                slug: i.slug,
                quantity: i.quantity,
                unit_price_minor: i.unitPriceMinor,
                line_total_minor: i.lineTotalMinor,
                thumbnail_url: i.thumbnailUrl,
                ocop_star_rating: i.ocopStarRating,
                vendor_name: i.vendorName,
              })),
            };
          });

          const queried = extractedOrderCode
            ? (mappedOrders.find((o) => o.order_code === extractedOrderCode) ?? null)
            : null;

          return { myOrders: mappedOrders, queriedOrder: queried, allItems: itemsList };
        });

        let finalQueriedOrder = orderData.queriedOrder;
        if (!finalQueriedOrder && extractedOrderCode) {
          finalQueriedOrder = await this.findOrderByCode(extractedOrderCode);
        }

        facts['my_orders'] = orderData.myOrders;
        if (finalQueriedOrder) {
          facts['queried_order'] = finalQueriedOrder;
        } else if (extractedOrderCode) {
          facts['queried_order_not_found'] = extractedOrderCode;
        }

        if (isOrderInquiry) {
          const targetItems = finalQueriedOrder
            ? finalQueriedOrder.items
            : extractedOrderCode
              ? []
              : orderData.myOrders.flatMap((o) => o.items);

          if (targetItems.length > 0) {
            facts['order_item_cards'] = targetItems.slice(0, 4).map((i) => ({
              id: i.id,
              name: `${String(i.quantity)}x ${i.name}`,
              slug: i.slug,
              vendor_name: i.vendor_name,
              ocop_star_rating: i.ocop_star_rating ?? 4,
              min_price_minor: i.unit_price_minor,
              thumbnail_url: i.thumbnail_url,
            }));
          }
        }
      } else if (extractedOrderCode) {
        const guestOrder = await this.findOrderByCode(extractedOrderCode);

        if (guestOrder) {
          facts['queried_order'] = guestOrder;
          facts['order_item_cards'] = guestOrder.items.slice(0, 4).map((i) => ({
            id: i.id,
            name: `${String(i.quantity)}x ${i.name}`,
            slug: i.slug,
            vendor_name: i.vendor_name,
            ocop_star_rating: i.ocop_star_rating ?? 4,
            min_price_minor: i.unit_price_minor,
            thumbnail_url: i.thumbnail_url,
          }));
        } else {
          facts['queried_order_not_found'] = extractedOrderCode;
        }
      }
    }

    return facts;
  }

  /**
   * Helper to lookup order details across the platform by exact orderCode.
   * Safe for assistant answering customer tracking queries.
   */
  private async findOrderByCode(orderCode: string) {
    return this.txManager.runAsAdmin('ai-assistant-order-lookup', async (tx) => {
      await tx.execute(sql`SET LOCAL statement_timeout = '5000'`);
      const [orderRow] = await tx
        .select({
          id: orders.id,
          orderCode: orders.orderCode,
          status: orders.status,
          totalMinor: orders.grandTotalMinor,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .where(eq(orders.orderCode, orderCode))
        .limit(1);

      if (!orderRow) return null;

      const itemsList = await tx
        .select({
          id: orderItems.id,
          name: orderItems.productNameSnapshot,
          variantName: orderItems.variantNameSnapshot,
          slug: orderItems.productSlugSnapshot,
          quantity: orderItems.quantity,
          unitPriceMinor: orderItems.unitPriceMinor,
          lineTotalMinor: orderItems.lineTotalMinor,
          thumbnailUrl: orderItems.thumbnailUrlSnapshot,
          ocopStarRating: orderItems.ocopStarRatingSnapshot,
          vendorName: sql<string>`COALESCE(${vendors.displayName}, ${vendors.name}, 'Hợp tác xã OCOP')`,
        })
        .from(orderItems)
        .leftJoin(vendors, eq(orderItems.vendorId, vendors.id))
        .where(eq(orderItems.orderId, orderRow.id));

      const subsList = await tx
        .select({
          subOrderCode: subOrders.subOrderCode,
          status: subOrders.status,
          shippingFeeMinor: subOrders.shippingFeeMinor,
          vendorName: sql<string>`COALESCE(${vendors.displayName}, ${vendors.name}, 'Hợp tác xã OCOP')`,
          carrierCode: shipments.carrierCode,
          trackingCode: shipments.trackingCode,
          shippingStatus: shipments.shippingStatus,
          deliveredAt: shipments.deliveredAt,
        })
        .from(subOrders)
        .leftJoin(vendors, eq(subOrders.vendorId, vendors.id))
        .leftJoin(
          shipments,
          and(eq(shipments.subOrderId, subOrders.id), eq(shipments.direction, 'FORWARD')),
        )
        .where(eq(subOrders.orderId, orderRow.id));

      const dateCtx = getVnDateContext();
      const createdAtDate = orderRow.createdAt;
      const vnOffsetMs = 7 * 60 * 60 * 1000;
      const vnDate = new Date(createdAtDate.getTime() + vnOffsetMs);
      const y = vnDate.getUTCFullYear();
      const m = vnDate.getUTCMonth();
      const d = vnDate.getUTCDate();
      const hh = String(vnDate.getUTCHours()).padStart(2, '0');
      const mm = String(vnDate.getUTCMinutes()).padStart(2, '0');
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const orderDateIso = `${String(y)}-${pad2(m + 1)}-${pad2(d)}`;
      const orderDateVn = `${pad2(d)}/${pad2(m + 1)}/${String(y)}`;
      const orderTimeVn = `${hh}:${mm}`;

      let relativeDay = orderDateVn;
      if (orderDateIso === dateCtx.todayIso) {
        relativeDay = 'Hôm nay';
      } else if (orderDateIso === dateCtx.yesterdayIso) {
        relativeDay = 'Hôm qua';
      } else if (orderDateIso === dateCtx.dayBeforeYesterdayIso) {
        relativeDay = 'Hôm kia';
      }

      return {
        id: orderRow.id,
        order_code: orderRow.orderCode,
        orderCode: orderRow.orderCode,
        status: orderRow.status,
        total_minor: orderRow.totalMinor,
        totalMinor: orderRow.totalMinor,
        created_at: orderRow.createdAt,
        order_date_vn: orderDateVn,
        order_time_vn: orderTimeVn,
        relative_day: relativeDay,
        formatted_date_time_vn: `${orderTimeVn} ngày ${orderDateVn} (${relativeDay})`,
        packages: subsList.map((p) => ({
          sub_order_code: p.subOrderCode,
          vendor_name: p.vendorName,
          status: p.status,
          carrier: p.carrierCode,
          tracking_code: p.trackingCode,
          shipping_status: p.shippingStatus,
          delivered_at: p.deliveredAt,
        })),
        items: itemsList.map((i) => ({
          id: i.id,
          name: i.name,
          variant_name: i.variantName,
          slug: i.slug,
          quantity: i.quantity,
          unit_price_minor: i.unitPriceMinor,
          line_total_minor: i.lineTotalMinor,
          thumbnail_url: i.thumbnailUrl,
          ocop_star_rating: i.ocopStarRating,
          vendor_name: i.vendorName,
        })),
      };
    });
  }

  /**
   * Fetches vendor operational metrics, sales performance, and bottleneck alerts.
   * Runs under vendor RLS context with vendorId pinned strictly from JWT.
   */
  async fetchVendorFacts(vendorId: string, userQuery?: string): Promise<Record<string, unknown>> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      await tx.execute(sql`SET TRANSACTION READ ONLY`);
      await tx.execute(sql`SET LOCAL statement_timeout = '5000'`);

      const dateCtx = getVnDateContext();
      const periodIntent = parsePeriodIntent(userQuery ?? '', dateCtx);

      // 1. Daily aggregation (last 30 days)
      const dailyRows = await tx
        .select({
          orderDateIso: sql<string>`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
          orderDateVn: sql<string>`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY')`,
          ordersCount: sql<number>`COUNT(*)::int`,
          netRevenue: sql<number>`COALESCE(SUM(CASE WHEN ${subOrders.status} NOT IN ('CANCELLED', 'REFUNDED') THEN ${subOrders.vendorNetEarningMinor} ELSE 0 END), 0)::bigint`,
          cancelledCount: sql<number>`COUNT(CASE WHEN ${subOrders.status} = 'CANCELLED' THEN 1 END)::int`,
        })
        .from(subOrders)
        .where(
          and(
            eq(subOrders.vendorId, vendorId),
            sql`${subOrders.createdAt} >= NOW() - INTERVAL '30 days'`,
          ),
        )
        .groupBy(
          sql`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
          sql`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY')`,
        )
        .orderBy(
          desc(sql`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`),
        );

      // 2. Monthly aggregation (last 12 months)
      const monthlyRows = await tx
        .select({
          monthIso: sql<string>`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM')`,
          monthLabel: sql<string>`'Tháng ' || to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'MM/YYYY')`,
          ordersCount: sql<number>`COUNT(*)::int`,
          netRevenue: sql<number>`COALESCE(SUM(CASE WHEN ${subOrders.status} NOT IN ('CANCELLED', 'REFUNDED') THEN ${subOrders.vendorNetEarningMinor} ELSE 0 END), 0)::bigint`,
        })
        .from(subOrders)
        .where(
          and(
            eq(subOrders.vendorId, vendorId),
            sql`${subOrders.createdAt} >= NOW() - INTERVAL '12 months'`,
          ),
        )
        .groupBy(
          sql`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM')`,
          sql`'Tháng ' || to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'MM/YYYY')`,
        );

      // 3. Recent sub-orders with shipments
      const recentSubOrderRows = await tx
        .select({
          id: subOrders.id,
          subOrderCode: subOrders.subOrderCode,
          status: subOrders.status,
          netRevenue: subOrders.vendorNetEarningMinor,
          orderDateIso: sql<string>`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
          orderDateVn: sql<string>`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY')`,
          orderTimeVn: sql<string>`to_char(${subOrders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI')`,
          recipientName: sql<string | null>`${shipments.recipientAddressSnapshot} ->> 'name'`,
          recipientProvince: sql<
            string | null
          >`${shipments.recipientAddressSnapshot} ->> 'provinceName'`,
          recipientPhone: sql<string | null>`${shipments.recipientAddressSnapshot} ->> 'phone'`,
          carrierCode: shipments.carrierCode,
          trackingCode: shipments.trackingCode,
          shippingStatus: shipments.shippingStatus,
        })
        .from(subOrders)
        .leftJoin(
          shipments,
          and(eq(shipments.subOrderId, subOrders.id), eq(shipments.direction, 'FORWARD')),
        )
        .where(eq(subOrders.vendorId, vendorId))
        .orderBy(desc(subOrders.createdAt))
        .limit(15);

      const subOrderIds = recentSubOrderRows.map((r) => r.id);
      let itemsList: {
        subOrderId: string | null;
        name: string;
        variantName: string | null;
        quantity: number;
        unitPriceMinor: number;
        lineTotalMinor: number;
      }[] = [];

      if (subOrderIds.length > 0) {
        itemsList = await tx
          .select({
            subOrderId: orderItems.subOrderId,
            name: orderItems.productNameSnapshot,
            variantName: orderItems.variantNameSnapshot,
            quantity: orderItems.quantity,
            unitPriceMinor: orderItems.unitPriceMinor,
            lineTotalMinor: orderItems.lineTotalMinor,
          })
          .from(orderItems)
          .where(
            and(eq(orderItems.vendorId, vendorId), inArray(orderItems.subOrderId, subOrderIds)),
          );
      }

      const itemsBySubOrderId = new Map<string, typeof itemsList>();
      for (const item of itemsList) {
        if (!item.subOrderId) continue;
        const list = itemsBySubOrderId.get(item.subOrderId) ?? [];
        list.push(item);
        itemsBySubOrderId.set(item.subOrderId, list);
      }

      const mappedRecentOrders = recentSubOrderRows.map((o) => {
        let relativeDay = o.orderDateVn;
        if (o.orderDateIso === dateCtx.todayIso) {
          relativeDay = 'Hôm nay';
        } else if (o.orderDateIso === dateCtx.yesterdayIso) {
          relativeDay = 'Hôm qua';
        } else if (o.orderDateIso === dateCtx.dayBeforeYesterdayIso) {
          relativeDay = 'Hôm kia';
        }

        const phone = o.recipientPhone;
        const maskedPhone =
          phone && phone.length >= 7 ? `${phone.slice(0, 4)}***${phone.slice(-3)}` : (phone ?? '');

        const items = itemsBySubOrderId.get(o.id) ?? [];

        return {
          id: o.id,
          order_code: o.subOrderCode,
          sub_order_code: o.subOrderCode,
          status: o.status,
          net_revenue: o.netRevenue,
          order_date_iso: o.orderDateIso,
          order_date_vn: o.orderDateVn,
          order_time_vn: o.orderTimeVn,
          relative_day: relativeDay,
          formatted_time_vn: `${o.orderTimeVn} ngày ${o.orderDateVn} (${relativeDay})`,
          recipient_name: o.recipientName ?? 'Khách hàng OCOPify',
          recipient_province: o.recipientProvince ?? 'Toàn quốc',
          recipient_phone_masked: maskedPhone,
          carrier_code: o.carrierCode,
          tracking_code: o.trackingCode,
          shipping_status: o.shippingStatus,
          items: items.map((i) => ({
            name: i.name,
            variant_name: i.variantName,
            quantity: i.quantity,
            unit_price_minor: i.unitPriceMinor,
            line_total_minor: i.lineTotalMinor,
          })),
        };
      });

      // 5. Compute metric totals
      const todayRow = dailyRows.find((r) => r.orderDateIso === dateCtx.todayIso);
      const yesterdayRow = dailyRows.find((r) => r.orderDateIso === dateCtx.yesterdayIso);
      const dayBeforeRow = dailyRows.find((r) => r.orderDateIso === dateCtx.dayBeforeYesterdayIso);
      const thisMonthRow = monthlyRows.find((r) => r.monthIso === dateCtx.thisMonthIso);
      const lastMonthRow = monthlyRows.find((r) => r.monthIso === dateCtx.lastMonthIso);

      const todayNetRevenue = todayRow?.netRevenue ?? 0;
      const todayOrdersCount = todayRow?.ordersCount ?? 0;
      const yesterdayNetRevenue = yesterdayRow?.netRevenue ?? 0;
      const yesterdayOrdersCount = yesterdayRow?.ordersCount ?? 0;
      const dayBeforeYesterdayNetRevenue = dayBeforeRow?.netRevenue ?? 0;
      const dayBeforeYesterdayOrdersCount = dayBeforeRow?.ordersCount ?? 0;
      const thisMonthNetRevenue = thisMonthRow?.netRevenue ?? 0;
      const thisMonthOrdersCount = thisMonthRow?.ordersCount ?? 0;
      const lastMonthNetRevenue = lastMonthRow?.netRevenue ?? 0;
      const lastMonthOrdersCount = lastMonthRow?.ordersCount ?? 0;

      const sevenDaysRows = dailyRows.slice(0, 7);
      const sevenDaysNetRevenue = sevenDaysRows.reduce((sum, r) => sum + r.netRevenue, 0);

      const totalOrdersOverall = dailyRows.reduce((sum, r) => sum + r.ordersCount, 0);
      const cancelledOrdersOverall = dailyRows.reduce((sum, r) => sum + r.cancelledCount, 0);
      const cancellationRatePct =
        totalOrdersOverall > 0
          ? parseFloat(((cancelledOrdersOverall / totalOrdersOverall) * 100).toFixed(1))
          : 0;

      // Match queried period
      let periodRevenue = todayNetRevenue;
      let periodOrdersCount = todayOrdersCount;
      let periodMatchingOrders = mappedRecentOrders.filter(
        (o) => o.order_date_iso === dateCtx.todayIso,
      );

      if (periodIntent.detected) {
        switch (periodIntent.type) {
          case 'YESTERDAY':
            periodRevenue = yesterdayNetRevenue;
            periodOrdersCount = yesterdayOrdersCount;
            periodMatchingOrders = mappedRecentOrders.filter(
              (o) => o.order_date_iso === dateCtx.yesterdayIso,
            );
            break;
          case 'DAY_BEFORE_YESTERDAY':
            periodRevenue = dayBeforeYesterdayNetRevenue;
            periodOrdersCount = dayBeforeYesterdayOrdersCount;
            periodMatchingOrders = mappedRecentOrders.filter(
              (o) => o.order_date_iso === dateCtx.dayBeforeYesterdayIso,
            );
            break;
          case 'THIS_MONTH':
            periodRevenue = thisMonthNetRevenue;
            periodOrdersCount = thisMonthOrdersCount;
            periodMatchingOrders = mappedRecentOrders.filter((o) =>
              o.order_date_iso.startsWith(dateCtx.thisMonthIso),
            );
            break;
          case 'LAST_MONTH':
            periodRevenue = lastMonthNetRevenue;
            periodOrdersCount = lastMonthOrdersCount;
            periodMatchingOrders = mappedRecentOrders.filter((o) =>
              o.order_date_iso.startsWith(dateCtx.lastMonthIso),
            );
            break;
          case 'SPECIFIC_DATE': {
            const targetRow = dailyRows.find((r) => r.orderDateIso === periodIntent.targetIsoDate);
            periodRevenue = targetRow?.netRevenue ?? 0;
            periodOrdersCount = targetRow?.ordersCount ?? 0;
            periodMatchingOrders = mappedRecentOrders.filter(
              (o) => o.order_date_iso === periodIntent.targetIsoDate,
            );
            break;
          }
          case 'SEVEN_DAYS':
            periodRevenue = sevenDaysNetRevenue;
            periodOrdersCount = sevenDaysRows.reduce((sum, r) => sum + r.ordersCount, 0);
            periodMatchingOrders = mappedRecentOrders.slice(0, 7);
            break;
          case 'TODAY':
          default:
            periodRevenue = todayNetRevenue;
            periodOrdersCount = todayOrdersCount;
            periodMatchingOrders = mappedRecentOrders.filter(
              (o) => o.order_date_iso === dateCtx.todayIso,
            );
            break;
        }
      }

      // 6. Top Products Sold
      const topSelling = await tx
        .select({
          name: orderItems.productNameSnapshot,
          soldCount: sql<number>`SUM(${orderItems.quantity})`,
        })
        .from(orderItems)
        .where(eq(orderItems.vendorId, vendorId))
        .groupBy(orderItems.productNameSnapshot)
        .orderBy(desc(sql`SUM(${orderItems.quantity})`))
        .limit(3);

      // 7. Low stock inventory alerts (<= 10 units)
      const lowStock = await tx
        .select({
          productName: products.name,
          variantName: productVariants.name,
          stock: productVariants.stockQuantity,
        })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(
          and(
            eq(products.vendorId, vendorId),
            isNull(products.deletedAt),
            sql`${productVariants.stockQuantity} <= 10`,
          ),
        )
        .limit(3);

      return {
        current_time_vn: {
          current_timestamp: dateCtx.currentTimeVn,
          today_date: dateCtx.todayIso,
          today_formatted: dateCtx.todayVn,
          yesterday_date: dateCtx.yesterdayIso,
          yesterday_formatted: dateCtx.yesterdayVn,
          day_before_yesterday_date: dateCtx.dayBeforeYesterdayIso,
          day_before_yesterday_formatted: dateCtx.dayBeforeYesterdayVn,
          this_month: dateCtx.thisMonthIso,
          this_month_formatted: dateCtx.thisMonthLabel,
          last_month: dateCtx.lastMonthIso,
          last_month_formatted: dateCtx.lastMonthLabel,
          current_year: dateCtx.currentYear,
        },
        queried_period: {
          detected: periodIntent.detected,
          type: periodIntent.type,
          label: periodIntent.label,
          net_revenue: periodRevenue,
          orders_count: periodOrdersCount,
          orders: periodMatchingOrders,
        },
        metrics: {
          today_net_revenue: todayNetRevenue,
          today_orders_count: todayOrdersCount,
          yesterday_net_revenue: yesterdayNetRevenue,
          yesterday_orders_count: yesterdayOrdersCount,
          day_before_yesterday_net_revenue: dayBeforeYesterdayNetRevenue,
          day_before_yesterday_orders_count: dayBeforeYesterdayOrdersCount,
          seven_days_net_revenue: sevenDaysNetRevenue,
          this_month_net_revenue: thisMonthNetRevenue,
          this_month_orders_count: thisMonthOrdersCount,
          last_month_net_revenue: lastMonthNetRevenue,
          last_month_orders_count: lastMonthOrdersCount,
          cancellation_rate_pct: cancellationRatePct,
        },
        recent_orders: mappedRecentOrders,
        daily_breakdown: dailyRows.map((r) => ({
          date: r.orderDateIso,
          date_formatted: r.orderDateVn,
          orders_count: r.ordersCount,
          net_revenue: r.netRevenue,
        })),
        top_products: topSelling.map((p) => ({
          name: p.name,
          sold_count: p.soldCount,
        })),
        inventory_alerts: lowStock.map((i) => ({
          product_name: i.productName,
          variant_name: i.variantName,
          stock: i.stock,
        })),
        market_trends: {
          hot_category: 'Nông sản hữu cơ & Trà OCOP 5 Sao',
        },
        vendor_rules: {
          fresh_date_rule: OCOPIFY_VENDOR_POLICY.freshDateRule,
          payout_rule: OCOPIFY_VENDOR_POLICY.payoutRule,
          packaging_sla: OCOPIFY_VENDOR_POLICY.packagingSla,
          hotline: OCOPIFY_PLATFORM_INFO.hotline,
        },
      };
    });
  }

  /**
   * Fetches platform-wide executive facts for Admin.
   * Runs under admin RLS context with READ ONLY isolation.
   */
  async fetchAdminFacts(userQuery?: string): Promise<Record<string, unknown>> {
    return this.txManager.runAsAdmin('ai_assistant_admin_copilot', async (tx) => {
      await tx.execute(sql`SET TRANSACTION READ ONLY`);
      await tx.execute(sql`SET LOCAL statement_timeout = '5000'`);

      const dateCtx = getVnDateContext();
      const periodIntent = parsePeriodIntent(userQuery ?? '', dateCtx);

      // 1. Platform Daily aggregation
      const dailyGmvRows = await tx
        .select({
          orderDateIso: sql<string>`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
          orderDateVn: sql<string>`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY')`,
          ordersCount: sql<number>`COUNT(*)::int`,
          gmv: sql<number>`COALESCE(SUM(CASE WHEN ${orders.status} NOT IN ('CANCELLED', 'REFUNDED') THEN ${orders.grandTotalMinor} ELSE 0 END), 0)::bigint`,
        })
        .from(orders)
        .where(sql`${orders.createdAt} >= NOW() - INTERVAL '30 days'`)
        .groupBy(
          sql`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`,
          sql`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY')`,
        )
        .orderBy(
          desc(sql`to_char(${orders.createdAt} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`),
        );

      const escrowResult = await tx
        .select({
          escrowHoldingTotal: sql<number>`COALESCE(SUM(${subOrders.subOrderValueMinor}), 0)::bigint`,
        })
        .from(subOrders)
        .where(eq(subOrders.escrowStatus, 'HOLDING'));

      const todayRow = dailyGmvRows.find((r) => r.orderDateIso === dateCtx.todayIso);
      const yesterdayRow = dailyGmvRows.find((r) => r.orderDateIso === dateCtx.yesterdayIso);
      const dayBeforeRow = dailyGmvRows.find(
        (r) => r.orderDateIso === dateCtx.dayBeforeYesterdayIso,
      );

      const todayGmv = todayRow?.gmv ?? 0;
      const todayOrdersCount = todayRow?.ordersCount ?? 0;
      const yesterdayGmv = yesterdayRow?.gmv ?? 0;
      const yesterdayOrdersCount = yesterdayRow?.ordersCount ?? 0;
      const dayBeforeYesterdayGmv = dayBeforeRow?.gmv ?? 0;
      const dayBeforeYesterdayOrdersCount = dayBeforeRow?.ordersCount ?? 0;

      const sevenDaysRows = dailyGmvRows.slice(0, 7);
      const sevenDaysGmv = sevenDaysRows.reduce((sum, r) => sum + r.gmv, 0);

      let periodGmv = todayGmv;
      let periodOrdersCount = todayOrdersCount;

      if (periodIntent.detected) {
        switch (periodIntent.type) {
          case 'YESTERDAY':
            periodGmv = yesterdayGmv;
            periodOrdersCount = yesterdayOrdersCount;
            break;
          case 'DAY_BEFORE_YESTERDAY':
            periodGmv = dayBeforeYesterdayGmv;
            periodOrdersCount = dayBeforeYesterdayOrdersCount;
            break;
          case 'SEVEN_DAYS':
            periodGmv = sevenDaysGmv;
            periodOrdersCount = sevenDaysRows.reduce((sum, r) => sum + r.ordersCount, 0);
            break;
          case 'SPECIFIC_DATE': {
            const targetRow = dailyGmvRows.find(
              (r) => r.orderDateIso === periodIntent.targetIsoDate,
            );
            periodGmv = targetRow?.gmv ?? 0;
            periodOrdersCount = targetRow?.ordersCount ?? 0;
            break;
          }
          case 'TODAY':
          default:
            periodGmv = todayGmv;
            periodOrdersCount = todayOrdersCount;
            break;
        }
      }

      // 2. Pending KYC applications
      const pendingApps = await tx
        .select({
          id: vendorApplications.id,
          legalName: vendorApplications.legalName,
          province: vendorApplications.addressProvince,
          submittedAt: vendorApplications.submittedAt,
        })
        .from(vendorApplications)
        .where(eq(vendorApplications.status, 'SUBMITTED'))
        .orderBy(desc(vendorApplications.submittedAt))
        .limit(4);

      // 3. Vendors with high cancellation rate (>10% and at least 5 orders)
      const highCancelVendors = await tx
        .select({
          vendorName: vendors.name,
          totalOrders: sql<number>`COUNT(${subOrders.id})`,
          cancelledCount: sql<number>`COUNT(CASE WHEN ${subOrders.status} = 'CANCELLED' THEN 1 END)`,
        })
        .from(subOrders)
        .innerJoin(vendors, eq(subOrders.vendorId, vendors.id))
        .groupBy(vendors.id, vendors.name)
        .having(
          and(
            sql`COUNT(${subOrders.id}) >= 5`,
            sql`COUNT(CASE WHEN ${subOrders.status} = 'CANCELLED' THEN 1 END)::float / COUNT(${subOrders.id}) > 0.10`,
          ),
        )
        .limit(3);

      return {
        current_time_vn: {
          current_timestamp: dateCtx.currentTimeVn,
          today_date: dateCtx.todayIso,
          today_formatted: dateCtx.todayVn,
          yesterday_date: dateCtx.yesterdayIso,
          yesterday_formatted: dateCtx.yesterdayVn,
          day_before_yesterday_date: dateCtx.dayBeforeYesterdayIso,
          day_before_yesterday_formatted: dateCtx.dayBeforeYesterdayVn,
          this_month: dateCtx.thisMonthIso,
          this_month_formatted: dateCtx.thisMonthLabel,
          last_month: dateCtx.lastMonthIso,
          last_month_formatted: dateCtx.lastMonthLabel,
          current_year: dateCtx.currentYear,
        },
        queried_period: {
          detected: periodIntent.detected,
          type: periodIntent.type,
          label: periodIntent.label,
          gmv: periodGmv,
          orders_count: periodOrdersCount,
        },
        platform_metrics: {
          today_gmv: todayGmv,
          today_orders_count: todayOrdersCount,
          yesterday_gmv: yesterdayGmv,
          yesterday_orders_count: yesterdayOrdersCount,
          day_before_yesterday_gmv: dayBeforeYesterdayGmv,
          day_before_yesterday_orders_count: dayBeforeYesterdayOrdersCount,
          seven_days_gmv: sevenDaysGmv,
          escrow_holding_total: escrowResult[0]?.escrowHoldingTotal ?? 0,
        },
        pending_kyc: pendingApps.map((a) => ({
          application_id: a.id,
          legal_name: a.legalName,
          province: a.province,
          submitted_at: a.submittedAt ? a.submittedAt.toISOString() : '',
        })),
        sla_risks: highCancelVendors.map((v) => ({
          vendor_name: v.vendorName,
          total_orders: v.totalOrders,
          cancelled_count: v.cancelledCount,
          cancellation_rate: Number(((v.cancelledCount / v.totalOrders) * 100).toFixed(1)),
        })),
      };
    });
  }

  /**
   * Retrieves or lazily creates a default quota (10 free starter credits) for a vendor.
   */
  async getOrCreateVendorQuota(vendorId: string): Promise<VendorAiQuota> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(vendorAiQuotas)
        .where(eq(vendorAiQuotas.vendorId, vendorId))
        .limit(1);

      if (existing) {
        return existing;
      }

      const [created] = await tx
        .insert(vendorAiQuotas)
        .values({
          vendorId,
          currentPlanCode: 'FREE_STARTER',
          totalGrantedCredits: 10,
          usedCredits: 0,
          remainingCredits: 10,
        })
        .onConflictDoNothing()
        .returning();

      if (created) {
        return created;
      }

      const [reFetched] = await tx
        .select()
        .from(vendorAiQuotas)
        .where(eq(vendorAiQuotas.vendorId, vendorId))
        .limit(1);

      if (!reFetched) {
        throw new Error('Không thể khởi tạo hoặc truy vấn hạn mức AI của gian hàng');
      }

      return reFetched;
    });
  }

  /**
   * Deducts 1 AI credit atomically when an AI turn finishes successfully.
   */
  async deductVendorQuota(vendorId: string): Promise<VendorAiQuota | null> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(vendorAiQuotas)
        .where(eq(vendorAiQuotas.vendorId, vendorId))
        .limit(1);

      if (!existing) {
        await tx
          .insert(vendorAiQuotas)
          .values({
            vendorId,
            currentPlanCode: 'FREE_STARTER',
            totalGrantedCredits: 10,
            usedCredits: 0,
            remainingCredits: 10,
          })
          .onConflictDoNothing();
      }

      const [updated] = await tx
        .update(vendorAiQuotas)
        .set({
          usedCredits: sql`${vendorAiQuotas.usedCredits} + 1`,
          remainingCredits: sql`${vendorAiQuotas.remainingCredits} - 1`,
          updatedAt: new Date(),
        })
        .where(
          and(eq(vendorAiQuotas.vendorId, vendorId), sql`${vendorAiQuotas.remainingCredits} > 0`),
        )
        .returning();

      return updated ?? null;
    });
  }

  /**
   * Fetches vendor quota details, available purchase packages, and recent purchases.
   */
  async getVendorQuotaDetails(vendorId: string): Promise<VendorAiQuotaDetailsResponseDto> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      let [quota] = await tx
        .select()
        .from(vendorAiQuotas)
        .where(eq(vendorAiQuotas.vendorId, vendorId))
        .limit(1);

      if (!quota) {
        const [created] = await tx
          .insert(vendorAiQuotas)
          .values({
            vendorId,
            currentPlanCode: 'FREE_STARTER',
            totalGrantedCredits: 10,
            usedCredits: 0,
            remainingCredits: 10,
          })
          .onConflictDoNothing()
          .returning();

        if (created) {
          quota = created;
        } else {
          const [fetched] = await tx
            .select()
            .from(vendorAiQuotas)
            .where(eq(vendorAiQuotas.vendorId, vendorId))
            .limit(1);
          if (!fetched) {
            throw new Error('Failed to resolve vendor AI quota record.');
          }
          quota = fetched;
        }
      }

      const purchases = await tx
        .select({
          id: vendorAiPurchases.id,
          planCode: vendorAiPurchases.planCode,
          planName: vendorAiPurchases.planName,
          creditsAdded: vendorAiPurchases.creditsAdded,
          priceMinor: vendorAiPurchases.priceMinor,
          currencyCode: vendorAiPurchases.currencyCode,
          paymentMethod: vendorAiPurchases.paymentMethod,
          transferReference: vendorAiPurchases.transferReference,
          status: vendorAiPurchases.status,
          createdAt: vendorAiPurchases.createdAt,
        })
        .from(vendorAiPurchases)
        .where(eq(vendorAiPurchases.vendorId, vendorId))
        .orderBy(desc(vendorAiPurchases.createdAt))
        .limit(10);

      return {
        quota: {
          currentPlanCode: quota.currentPlanCode,
          totalGrantedCredits: quota.totalGrantedCredits,
          usedCredits: quota.usedCredits,
          remainingCredits: quota.remainingCredits,
        },
        packages: [...VENDOR_AI_PACKAGES],
        bankAccount: OCOPIFY_VIETQR_BANK_ACCOUNT,
        recentPurchases: purchases.map((p) => ({
          ...p,
          priceMinor: p.priceMinor,
          createdAt: p.createdAt.toISOString(),
        })),
      };
    });
  }

  /**
   * Initiates a pending package purchase for PayOS checkout.
   */
  async initiateVendorAiPurchase(
    vendorId: string,
    userId: string,
    planCode: 'AI_PACK_30' | 'AI_PACK_100' | 'AI_PACK_300',
    idempotencyKey: string,
    orderCode: number,
  ): Promise<{ quota: VendorAiQuota; purchase: VendorAiPurchase; isNew: boolean }> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [existingPurchase] = await tx
        .select()
        .from(vendorAiPurchases)
        .where(
          and(
            eq(vendorAiPurchases.vendorId, vendorId),
            eq(vendorAiPurchases.idempotencyKey, idempotencyKey),
          ),
        )
        .limit(1);

      const [currentQuota] = await tx
        .select()
        .from(vendorAiQuotas)
        .where(eq(vendorAiQuotas.vendorId, vendorId))
        .limit(1);

      if (existingPurchase && currentQuota) {
        return {
          quota: currentQuota,
          purchase: existingPurchase,
          isNew: false,
        };
      }

      const selectedPack = VENDOR_AI_PACKAGES.find((p) => p.planCode === planCode);
      if (!selectedPack) {
        throw new BadRequestException(`Gói dịch vụ AI ${planCode} không tồn tại.`);
      }

      const transferReference = String(orderCode);

      const [purchase] = await tx
        .insert(vendorAiPurchases)
        .values({
          vendorId,
          purchasedByUserId: userId,
          planCode: selectedPack.planCode,
          planName: selectedPack.name,
          creditsAdded: selectedPack.creditsAdded,
          priceMinor: selectedPack.priceMinor,
          currencyCode: 'VND',
          paymentMethod: 'VIETQR',
          transferReference,
          status: 'PENDING',
          idempotencyKey,
        })
        .returning();

      if (!purchase) {
        throw new Error('Không thể tạo bản ghi thanh toán gói AI');
      }

      let quotaRecord = currentQuota;
      if (!quotaRecord) {
        const [createdQuota] = await tx
          .insert(vendorAiQuotas)
          .values({
            vendorId,
            currentPlanCode: 'FREE_STARTER',
            totalGrantedCredits: 10,
            usedCredits: 0,
            remainingCredits: 10,
          })
          .onConflictDoNothing()
          .returning();
        quotaRecord = createdQuota;
      }

      if (!quotaRecord) {
        const [reFetched] = await tx
          .select()
          .from(vendorAiQuotas)
          .where(eq(vendorAiQuotas.vendorId, vendorId))
          .limit(1);
        if (!reFetched) {
          throw new Error('Failed to find or initialize vendor AI quota record.');
        }
        quotaRecord = reFetched;
      }

      return {
        quota: quotaRecord,
        purchase,
        isNew: true,
      };
    });
  }

  /**
   * Finds a purchase by transfer reference for PayOS verification.
   */
  async findVendorAiPurchaseByReference(
    vendorId: string,
    reference: string,
  ): Promise<VendorAiPurchase | null> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [purchase] = await tx
        .select()
        .from(vendorAiPurchases)
        .where(
          and(
            eq(vendorAiPurchases.vendorId, vendorId),
            eq(vendorAiPurchases.transferReference, reference),
          ),
        )
        .limit(1);

      return purchase ?? null;
    });
  }

  /**
   * Atomically completes a purchase and credits the quota.
   */
  async completeVendorAiPurchase(
    vendorId: string,
    reference: string,
  ): Promise<{ quota: VendorAiQuota; purchase: VendorAiPurchase }> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [purchase] = await tx
        .select()
        .from(vendorAiPurchases)
        .where(
          and(
            eq(vendorAiPurchases.vendorId, vendorId),
            eq(vendorAiPurchases.transferReference, reference),
          ),
        )
        .limit(1);

      if (!purchase) {
        throw new Error('Không tìm thấy bản ghi thanh toán gói AI');
      }

      if (purchase.status !== 'COMPLETED') {
        await tx
          .update(vendorAiPurchases)
          .set({ status: 'COMPLETED' })
          .where(eq(vendorAiPurchases.id, purchase.id));
        purchase.status = 'COMPLETED';

        const [existingQuota] = await tx
          .select()
          .from(vendorAiQuotas)
          .where(eq(vendorAiQuotas.vendorId, vendorId))
          .limit(1);

        if (!existingQuota) {
          await tx
            .insert(vendorAiQuotas)
            .values({
              vendorId,
              currentPlanCode: 'FREE_STARTER',
              totalGrantedCredits: 10,
              usedCredits: 0,
              remainingCredits: 10,
            })
            .onConflictDoNothing();
        }

        const [updatedQuota] = await tx
          .update(vendorAiQuotas)
          .set({
            currentPlanCode: purchase.planCode,
            totalGrantedCredits: sql`${vendorAiQuotas.totalGrantedCredits} + ${purchase.creditsAdded}`,
            remainingCredits: sql`${vendorAiQuotas.remainingCredits} + ${purchase.creditsAdded}`,
            updatedAt: new Date(),
          })
          .where(eq(vendorAiQuotas.vendorId, vendorId))
          .returning();

        if (!updatedQuota) {
          throw new Error('Failed to update vendor AI quota.');
        }

        return {
          quota: updatedQuota,
          purchase,
        };
      }

      const [currentQuota] = await tx
        .select()
        .from(vendorAiQuotas)
        .where(eq(vendorAiQuotas.vendorId, vendorId))
        .limit(1);

      if (!currentQuota) {
        throw new Error('Failed to load current vendor AI quota.');
      }

      return {
        quota: currentQuota,
        purchase,
      };
    });
  }

  /**
   * Marks a pending purchase as cancelled.
   */
  async cancelVendorAiPurchase(
    vendorId: string,
    reference: string,
  ): Promise<VendorAiPurchase | null> {
    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [cancelled] = await tx
        .update(vendorAiPurchases)
        .set({ status: 'CANCELLED' })
        .where(
          and(
            eq(vendorAiPurchases.vendorId, vendorId),
            eq(vendorAiPurchases.transferReference, reference),
            eq(vendorAiPurchases.status, 'PENDING'),
          ),
        )
        .returning();

      return cancelled ?? null;
    });
  }

  /**
   * Direct purchase fallback.
   */
  async purchaseVendorAiPackage(
    vendorId: string,
    userId: string,
    planCode: 'AI_PACK_30' | 'AI_PACK_100' | 'AI_PACK_300',
    idempotencyKey: string,
  ): Promise<{ quota: VendorAiQuota; purchase: VendorAiPurchase }> {
    const numericCode = Math.floor(100000000 + Math.random() * 900000000);
    const initiated = await this.initiateVendorAiPurchase(
      vendorId,
      userId,
      planCode,
      idempotencyKey,
      numericCode,
    );
    if (!initiated.isNew) {
      return { quota: initiated.quota, purchase: initiated.purchase };
    }
    return this.completeVendorAiPurchase(vendorId, String(numericCode));
  }
}

export const VENDOR_AI_PACKAGES = [
  {
    planCode: 'AI_PACK_30' as const,
    name: 'Gói Cơ Bản',
    description: 'Tra cứu báo cáo bán hàng & phân tích hoạt động định kỳ cho gian hàng.',
    creditsAdded: 30,
    priceMinor: 49000,
    currencyCode: 'VND' as const,
  },
  {
    planCode: 'AI_PACK_100' as const,
    name: 'Gói Tiêu Chuẩn',
    description: 'Phân tích xu hướng tiêu dùng & lập kế hoạch kinh doanh gian hàng hiệu quả.',
    creditsAdded: 100,
    priceMinor: 129000,
    currencyCode: 'VND' as const,
    highlight: 'PHỔ BIẾN NHẤT',
  },
  {
    planCode: 'AI_PACK_300' as const,
    name: 'Gói Tăng Trưởng',
    description: 'Tối ưu hóa doanh số toàn diện & đón đầu mùa vụ lễ hội cao điểm.',
    creditsAdded: 300,
    priceMinor: 299000,
    currencyCode: 'VND' as const,
    highlight: 'TIẾT KIỆM NHẤT',
  },
] as const;

export const OCOPIFY_VIETQR_BANK_ACCOUNT = {
  bankName: 'Ngân hàng Quân đội (MBBank)',
  bankCode: 'MB',
  accountNumber: '090123456789',
  accountHolder: 'CONG TY CO PHAN OCOPIFY VIET NAM',
};
