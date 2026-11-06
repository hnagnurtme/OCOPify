import { Injectable, Logger } from '@nestjs/common';

import { getEnv } from '@/config/env.schema.js';

import type {
  AssistantSynthesizeRequestDto,
  AssistantSynthesizeResponseDto,
} from './ai-worker.types.js';
import { signHmacRequest } from './interceptors/hmac-signer.interceptor.js';
import { sanitizePiiPayload } from './pii-sanitizer.js';

@Injectable()
export class AiWorkerClient {
  private readonly logger = new Logger(AiWorkerClient.name);

  /**
   * Calls AI Worker FastAPI with sanitized payload and HMAC signature.
   * If AI Worker fails or is offline, falls back gracefully to a deterministic response.
   */
  async synthesize(
    dto: AssistantSynthesizeRequestDto,
    idempotencyKey?: string,
  ): Promise<AssistantSynthesizeResponseDto> {
    const env = getEnv();
    const sanitizedDto = sanitizePiiPayload(dto);
    const targetUrl = `${env.AI_WORKER_URL.replace(/\/$/, '')}/api/v1/assistant/synthesize`;

    try {
      const { headers, bodyString } = signHmacRequest(
        'POST',
        targetUrl,
        sanitizedDto,
        env.INTERNAL_HMAC_SECRET,
      );

      const requestHeaders: Record<string, string> = {
        ...headers,
      };
      if (idempotencyKey) {
        requestHeaders['Idempotency-Key'] = idempotencyKey;
      }

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: requestHeaders,
        body: bodyString,
        signal: AbortSignal.timeout(60_000),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`AI Worker returned HTTP ${String(response.status)}: ${errText}`);
      }

      return (await response.json()) as AssistantSynthesizeResponseDto;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`AI Worker call failed (${msg}). Triggering local graceful fallback.`);
      return this.localFallback(sanitizedDto);
    }
  }

  private localFallback(dto: AssistantSynthesizeRequestDto): AssistantSynthesizeResponseDto {
    const persona = dto.persona;
    const toolData = dto.tool_data;

    if (persona === 'VENDOR_STRATEGIST') {
      const metrics = (toolData['metrics'] ?? {}) as Record<string, unknown>;
      const queriedPeriod = (toolData['queried_period'] ?? {}) as Record<string, unknown>;
      const revToday = Number(metrics['today_net_revenue'] ?? 0);
      const ordersToday = Number(metrics['today_orders_count'] ?? 0);
      const rev7d = Number(metrics['seven_days_net_revenue'] ?? 0);

      const isPeriodDetected = Boolean(queriedPeriod['detected']);
      const periodType =
        typeof queriedPeriod['type'] === 'string' ? queriedPeriod['type'] : 'TODAY';
      const periodLabel =
        typeof queriedPeriod['label'] === 'string' ? queriedPeriod['label'] : 'Hôm nay';

      let periodRev = revToday;
      let periodOrders = ordersToday;
      let revLabel = 'Doanh thu hôm nay';
      let ordersLabel = 'Số đơn hôm nay';

      if (isPeriodDetected && periodType !== 'GENERAL') {
        periodRev = Number(queriedPeriod['net_revenue'] ?? 0);
        periodOrders = Number(queriedPeriod['orders_count'] ?? 0);
        if (periodType === 'YESTERDAY') {
          revLabel = 'Doanh thu hôm qua';
          ordersLabel = 'Số đơn hôm qua';
        } else if (periodType === 'DAY_BEFORE_YESTERDAY') {
          revLabel = 'Doanh thu hôm kia';
          ordersLabel = 'Số đơn hôm kia';
        } else {
          revLabel = `Doanh thu ${periodLabel}`;
          ordersLabel = `Số đơn ${periodLabel}`;
        }
      }

      const revFormatted = periodRev.toLocaleString('vi-VN');
      const rev7dFormatted = rev7d.toLocaleString('vi-VN');
      const revTodayFormatted = revToday.toLocaleString('vi-VN');

      return {
        answer_markdown:
          `### 📊 Báo Cáo Doanh Thu ${periodLabel} (Chế độ Cố Vấn Tức Thì)\n` +
          `- **${revLabel}:** **${revFormatted} ₫**\n` +
          `- **${ordersLabel}:** **${String(periodOrders)}** đơn\n` +
          `- **Doanh thu 7 ngày qua:** **${rev7dFormatted} ₫**\n` +
          `- *Khuyến nghị:* Duy trì phản hồi khách hàng và xác nhận đơn sớm trong 24h để tối ưu tỷ lệ chuyển đổi.`,
        suggested_prompts: [
          'Xem danh sách sản phẩm bán chạy nhất',
          'Tư vấn chương trình khuyến mãi sắp tới',
        ],
        cards: [
          {
            type: 'KPI_CARD',
            title: `Chỉ số hiệu quả - ${periodLabel}`,
            data: {
              periodRevenueLabel: revLabel,
              periodRevenue: `${revFormatted} ₫`,
              periodOrdersLabel: ordersLabel,
              periodOrders: periodOrders,
              secondaryRevenueLabel: 'Doanh thu 7 ngày',
              secondaryRevenue: `${rev7dFormatted} ₫`,
              todayRevenue: `${revTodayFormatted} ₫`,
              todayOrders: ordersToday,
              sevenDaysRevenue: `${rev7dFormatted} ₫`,
            },
          },
        ],
        citations: ['sub_orders'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    if (persona === 'ADMIN_COPILOT') {
      const platformMetrics = (toolData['platform_metrics'] ?? {}) as Record<string, unknown>;
      const gmvToday = Number(platformMetrics['today_gmv'] ?? 0);
      const gmvTodayFormatted = gmvToday.toLocaleString('vi-VN');

      return {
        answer_markdown:
          `### 🏛️ Báo Cáo Điều Hành Sàn OCOPify\n` +
          `- **Tổng GMV ghi nhận hôm nay:** **${gmvTodayFormatted} ₫**\n` +
          `- Toàn bộ luồng thanh toán và đối soát Escrow đang hoạt động ổn định.`,
        suggested_prompts: ['Kiểm tra hồ sơ HTX mới nộp', 'Xem danh sách gian hàng vi phạm SLA'],
        cards: [
          {
            type: 'KPI_CARD',
            title: 'Tổng quan sàn OCOPify',
            data: {
              todayGmv: `${gmvTodayFormatted} ₫`,
            },
          },
        ],
        citations: ['orders, financial_ledger_entries'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    // Customer Concierge
    const roleNotice = toolData['role_notice'] as Record<string, unknown> | undefined;
    const targetRole = roleNotice?.['target_role'];

    const isAdminQuery =
      targetRole === 'PLATFORM_ADMIN' ||
      /gmv|toàn sàn|hồ sơ.*chờ duyệt|duyệt hồ sơ|hồ sơ htx|hồ sơ hợp tác xã|quản trị sàn|quản trị viên|vi phạm sla/i.test(
        dto.user_message,
      );

    if (isAdminQuery) {
      return {
        answer_markdown:
          'Dạ, OCOPify em xin chào Anh/Chị ạ!\n\n' +
          'Em nhận thấy tài khoản hiện tại của Anh/Chị là tài khoản **Khách hàng (Customer)** trên sàn OCOPify.\n\n' +
          'Các số liệu điều hành toàn sàn (như **Tổng GMV**, **hồ sơ thẩm định KYC HTX**, **cảnh báo vi phạm SLA**) là dữ liệu bảo mật nội bộ chỉ dành riêng cho **Ban Quản Trị Sàn (Platform Admin)** ạ.\n\n' +
          'Nếu Anh/Chị là Quản trị viên sàn, Anh/Chị vui lòng đăng nhập bằng tài khoản **Platform Admin** vào Cổng Quản Trị để Trợ lý Điều Hành (Admin Copilot) báo cáo chi tiết và đầy đủ nhất nhé ạ!\n\n' +
          'Còn với tài khoản hiện tại, em luôn sẵn lòng hỗ trợ Anh/Chị theo dõi đơn mua sắm hoặc giới thiệu những tinh hoa đặc sản OCOP tuyệt vời nhất ạ!',
        suggested_prompts: [
          'Kiểm tra đơn hàng tôi đã đặt mua',
          'Gợi ý đặc sản OCOP 5 sao miền Bắc',
          'Chính sách bảo hành và đổi trả OCOPify',
        ],
        cards: [],
        citations: ['auth_roles, admin_portal'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    const isVendorQuery =
      targetRole === 'VENDOR_ADMIN' ||
      /doanh số|doanh thu|shop của tôi|gian hàng của tôi|bán hàng/i.test(dto.user_message);

    if (isVendorQuery) {
      return {
        answer_markdown:
          'Dạ, OCOPify em xin chào Anh/Chị ạ!\n\n' +
          'Em nhận thấy tài khoản hiện tại của Anh/Chị là tài khoản **Khách hàng (Customer)** trên sàn OCOPify, do đó em chưa thể tra cứu các số liệu kinh doanh nội bộ của shop ạ.\n\n' +
          'Nếu Anh/Chị là **Chủ gian hàng / Hợp tác xã (Vendor)**, Anh/Chị vui lòng đăng nhập vào **Cổng Quản Trị Gian Hàng (Vendor Portal)** để Trợ lý Cố Vấn Gian Hàng báo cáo đầy đủ doanh thu, đơn hàng và chiến lược 7 ngày qua nhé ạ!\n\n' +
          'Còn với tài khoản hiện tại, em luôn sẵn lòng hỗ trợ Anh/Chị theo dõi các đơn mua sắm hoặc giới thiệu những đặc sản OCOP tuyệt vời nhất ạ!',
        suggested_prompts: [
          'Kiểm tra đơn hàng tôi đã đặt mua',
          'Gợi ý đặc sản OCOP 5 sao miền Bắc',
          'Chính sách bảo hành và đổi trả OCOPify',
        ],
        cards: [],
        citations: ['auth_roles, vendor_portal'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    const policies = toolData['platform_policies'];
    if (policies) {
      const policyLines = [
        'Dạ, AIPify em xin chào Anh/Chị ạ! Em rất sẵn lòng giải đáp chi tiết về chính sách bảo đảm quyền lợi khi mua sắm đặc sản trên sàn OCOPify để Anh/Chị an tâm tuyệt đối ạ:\n',
        '### 🛡️ Chính Sách Đổi Trả & Bảo Vệ Thanh Toán 72 Giờ:',
        '- ⏱️ **Thời gian bảo vệ 72 giờ:** Toàn bộ tiền thanh toán được tạm giữ an toàn tại hệ thống Escrow và chỉ chuyển cho gian hàng sau 72 giờ kể từ khi bưu tá giao hàng thành công mà không có khiếu nại.',
        '- 🔄 **2 Luồng Đổi trả & Hoàn tiền linh hoạt (theo khả năng thu hồi):**',
        '  + *Hàng không thể gửi trả lại (nông sản tươi sống dập nát, hỏng vận chuyển):* Cấp ngay Voucher hoàn tiền 100% (mã RFD-..., hạn 90 ngày) vào Kho Voucher, **không cần gửi trả hàng**.',
        '  + *Hàng có thể gửi trả lại (đồ khô đóng gói, sai quy cách, sai phân loại):* Bưu tá đến tận nhà lấy hàng miễn phí, hoàn tiền 100% vào tài khoản ngân hàng trong 24–48 giờ.',
        '- 📦 **Quyền Đồng kiểm cùng bưu tá:** Khách hàng được phép mở kiểm tra hàng cùng nhân viên giao hàng trước khi ký nhận.',
        '- ⭐ **Cam kết Date mới > 50% & 100% OCOP chuẩn gốc:** Hạn sử dụng khi nhận lớn hơn 50% tổng hạn sử dụng. Đền bù gấp 2 lần nếu phát hiện hàng giả, hàng nhái.',
        '- 📞 **Hotline CSKH:** 1900 6868 (8:00 – 21:00 hàng ngày) luôn sẵn sàng hỗ trợ Anh/Chị.\n',
        'Dạ Anh/Chị cần em tư vấn thêm dòng đặc sản nào thì cứ nhắn em ngay nhé ạ!',
      ];

      return {
        answer_markdown: policyLines.join('\n'),
        suggested_prompts: [
          'Gợi ý đặc sản OCOP 5 sao miền Bắc',
          'Tìm quà biếu sức khỏe cho người lớn tuổi',
          'Kiểm tra trạng thái đơn hàng của tôi',
        ],
        cards: [],
        citations: ['platform_policies, escrow_terms'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    const queriedOrder = toolData['queried_order'] as Record<string, unknown> | undefined;
    const queriedNotFound =
      typeof toolData['queried_order_not_found'] === 'string'
        ? toolData['queried_order_not_found']
        : undefined;
    const orderItemCards = (toolData['order_item_cards'] ?? []) as Record<string, unknown>[];

    if (queriedNotFound) {
      return {
        answer_markdown:
          `Dạ, AIPify em xin chào Anh/Chị ạ!\n\n` +
          `Dạ, em đã kiểm tra kỹ trên hệ thống nhưng rất tiếc không tìm thấy thông tin đơn hàng mang mã **#${queriedNotFound}** ạ. ` +
          `Anh/Chị vui lòng kiểm tra lại chính xác ký tự mã đơn hàng trong mục Đơn Hàng giúp em nhé ạ!`,
        suggested_prompts: [
          'Kiểm tra danh sách đơn hàng gần đây của tôi',
          'Chính sách giao nhận và đổi trả OCOPify',
          'Tư vấn đặc sản OCOP',
        ],
        cards: [],
        citations: ['orders'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    if (queriedOrder) {
      const code =
        typeof queriedOrder['order_code'] === 'string' ? queriedOrder['order_code'] : 'N/A';
      const status =
        typeof queriedOrder['status'] === 'string' ? queriedOrder['status'] : 'COMPLETED';
      const grandTotalMinor = Number(
        queriedOrder['total_minor'] ?? queriedOrder['grand_total_minor'] ?? 0,
      );
      const totalStr = grandTotalMinor > 0 ? `${grandTotalMinor.toLocaleString('vi-VN')} ₫` : '0 ₫';
      const items = (queriedOrder['items'] ?? []) as Record<string, unknown>[];

      const lines = [
        `Dạ, AIPify em xin chào Anh/Chị ạ! Em xin gửi thông tin chi tiết đơn hàng **#${code}**:\n`,
        `- **Trạng thái:** **${status}**`,
        `- **Tổng thanh toán:** **${totalStr}**\n`,
        `**Sản phẩm trong đơn hàng:**`,
      ];

      for (const it of items) {
        const itName = typeof it['name'] === 'string' ? it['name'] : 'Sản phẩm';
        const itQty = typeof it['quantity'] === 'number' ? it['quantity'] : 1;
        const itPrice = Number(it['unit_price_minor'] ?? 0);
        const priceStr = itPrice > 0 ? `${itPrice.toLocaleString('vi-VN')} ₫` : '';
        const vendor =
          typeof it['vendor_name'] === 'string' && it['vendor_name']
            ? ` (HTX: ${it['vendor_name']})`
            : '';
        lines.push(`- **${String(itQty)}x ${itName}**${vendor} - Đơn giá: **${priceStr}**`);
      }

      const cardsData = (orderItemCards.length > 0 ? orderItemCards : items).slice(0, 4);

      return {
        answer_markdown: lines.join('\n'),
        suggested_prompts: [
          'Kiểm tra tình trạng vận chuyển của đơn hàng',
          'Chính sách bảo hành và đổi trả OCOPify',
          'Gợi ý thêm đặc sản OCOP khác',
        ],
        cards: cardsData.map((c) => ({
          type: 'PRODUCT_CARD',
          title: typeof c['name'] === 'string' ? c['name'] : 'Sản phẩm',
          data: {
            ...c,
            id: c['id'],
            name: c['name'],
            slug: c['slug'],
            vendorName: c['vendor_name'],
            starRating: c['ocop_star_rating'],
            ocopStarRating: c['ocop_star_rating'],
            priceMinor: c['min_price_minor'] ?? c['unit_price_minor'],
            thumbnailUrl: c['thumbnail_url'],
            province: c['province_name'],
          },
        })),
        citations: ['orders, order_items, sub_orders'],
        model_used: 'local-resilient-synthesizer',
        is_fallback: true,
      };
    }

    const products = (toolData['products'] ?? []) as Record<string, unknown>[];
    const regionName =
      typeof toolData['searched_region'] === 'string' ? ` ${toolData['searched_region']}` : '';
    const lines = [
      `Dạ, OCOPify em xin chào Anh/Chị ạ! Em xin trân trọng giới thiệu đến Anh/Chị những đặc sản OCOP${regionName} tiêu biểu nhất từ các Hợp tác xã uy tín:\n`,
    ];
    for (const p of products.slice(0, 4)) {
      const name = typeof p['name'] === 'string' ? p['name'] : 'Đặc sản';
      const star = typeof p['ocop_star_rating'] === 'number' ? p['ocop_star_rating'] : 4;
      const province = typeof p['province_name'] === 'string' ? p['province_name'] : 'Việt Nam';
      const vendor =
        typeof p['vendor_name'] === 'string' && p['vendor_name']
          ? ` - HTX ${p['vendor_name']}`
          : '';
      const priceMinor = Number(p['min_price_minor'] ?? 0);
      const priceStr = priceMinor > 0 ? ` - Giá từ: ${priceMinor.toLocaleString('vi-VN')} ₫` : '';
      lines.push(`- **${name}** (⭐ OCOP ${String(star)} Sao - ${province}${vendor})${priceStr}`);
    }
    lines.push(
      '\nDạ Anh/Chị ưng ý sản phẩm nào hoặc cần em hỗ trợ thêm thông tin gì thì nhắn em ngay nhé ạ!',
    );

    const cardsSource = (orderItemCards.length > 0 ? orderItemCards : products).slice(0, 4);

    return {
      answer_markdown: lines.join('\n'),
      suggested_prompts: [
        'Gợi ý đặc sản OCOP 5 sao miền Bắc',
        'Tìm quà biếu người lớn tuổi tốt cho sức khỏe',
        'Chính sách bảo hành và đổi trả OCOPify',
      ],
      cards: cardsSource.map((p) => {
        const title = typeof p['name'] === 'string' ? p['name'] : 'Đặc sản';
        return {
          type: 'PRODUCT_CARD',
          title,
          data: {
            ...p,
            id: p['id'],
            name: p['name'],
            slug: p['slug'],
            vendorName: p['vendor_name'],
            starRating: p['ocop_star_rating'],
            ocopStarRating: p['ocop_star_rating'],
            priceMinor: p['min_price_minor'],
            thumbnailUrl: p['thumbnail_url'],
            province: p['province_name'],
          },
        };
      }),
      citations: ['products, provinces, regions'],
      model_used: 'local-resilient-synthesizer',
      is_fallback: true,
    };
  }
}
