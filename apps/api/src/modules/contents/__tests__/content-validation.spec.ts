import { describe, expect, it } from 'vitest';

import {
  BannerTargetSchema,
  CreateBannerSchema,
  CreateStorySchema,
  WORDS_PER_MINUTE,
  calculateReadingTimeMinutes,
  isValidMarkdownBody,
} from '@/modules/contents/dto/index.js';

describe('Content Validation & Utility Tests', () => {
  describe('calculateReadingTimeMinutes', () => {
    it('trả về 1 phút cho nội dung trống hoặc chỉ có khoảng trắng', () => {
      expect(calculateReadingTimeMinutes('')).toBe(1);
      expect(calculateReadingTimeMinutes('   \n\t  ')).toBe(1);
    });

    it('trả về 1 phút cho bài viết dưới 200 từ', () => {
      const words50 = new Array(50).fill('từ').join(' ');
      expect(calculateReadingTimeMinutes(words50)).toBe(1);

      const words200 = new Array(WORDS_PER_MINUTE).fill('từ').join(' ');
      expect(calculateReadingTimeMinutes(words200)).toBe(1);
    });

    it('làm tròn lên khi vượt qua ngưỡng 200 từ', () => {
      const words201 = new Array(WORDS_PER_MINUTE + 1).fill('từ').join(' ');
      expect(calculateReadingTimeMinutes(words201)).toBe(2);

      const words450 = new Array(450).fill('từ').join(' ');
      expect(calculateReadingTimeMinutes(words450)).toBe(3);
    });
  });

  describe('isValidMarkdownBody', () => {
    it('chấp nhận cú pháp Markdown tiêu chuẩn', () => {
      const validMarkdown = `
# Câu chuyện OCOP: Mật ong rừng U Minh

Mật ong hoa tràm U Minh Hạ có màu vàng óng, vị ngọt thanh và hương thơm đặc trưng.

## Quy trình thu hoạch
- Thu hoạch thủ công từ các tổ ong tự nhiên.
- Lọc thô giữ nguyên dưỡng chất và phấn hoa.

> Sản phẩm đạt chứng nhận OCOP 4 sao tỉnh Cà Mau.

Tham khảo thêm tại [Cổng thông tin OCOP](https://ocop.gov.vn).
      `;
      expect(isValidMarkdownBody(validMarkdown)).toBe(true);
    });

    it('từ chối nội dung chứa thẻ HTML thô', () => {
      expect(isValidMarkdownBody('<p>Đoạn văn HTML thô</p>')).toBe(false);
      expect(isValidMarkdownBody('<div>Nội dung trong div</div>')).toBe(false);
      expect(isValidMarkdownBody('Tiêu đề <script>alert(1)</script>')).toBe(false);
      expect(isValidMarkdownBody('Hình ảnh <img src="x" onerror="evil()" />')).toBe(false);
      expect(isValidMarkdownBody('Đoạn văn với thẻ <br>')).toBe(false);
    });

    it('từ chối nội dung chứa URI schemes nguy hiểm', () => {
      expect(isValidMarkdownBody('[Nhấn vào đây](javascript:alert("XSS"))')).toBe(false);
      expect(isValidMarkdownBody('[Nhấn vào đây](javascript:void(0))')).toBe(false);
      expect(
        isValidMarkdownBody(
          'Ảnh độc hại: [tải](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
        ),
      ).toBe(false);
      expect(isValidMarkdownBody('[Chạy script](vbscript:msgbox("test"))')).toBe(false);
    });

    it('chấp nhận khối mã (code block) chứa thẻ HTML hoặc đoạn code ví dụ', () => {
      const markdownWithCode = `
# Hướng dẫn tích hợp mã nhúng

Dưới đây là đoạn code HTML mẫu:

\`\`\`html
<div class="banner">
  <p>Đây là mã HTML minh họa bên trong code block</p>
</div>
\`\`\`

Hoặc mã inline: \`<script>console.log("demo")</script>\`
      `;
      expect(isValidMarkdownBody(markdownWithCode)).toBe(true);
    });

    it('từ chối mã độc ẩn trong link sử dụng entity encoding hoặc khoảng trắng ẩn', () => {
      // Hex entity
      expect(isValidMarkdownBody('[Nhấn vào](jav&#x61;script:alert(1))')).toBe(false);
      // Dec entity
      expect(isValidMarkdownBody('[Nhấn vào](jav&#97;script:alert(1))')).toBe(false);
      // Tab entity
      expect(isValidMarkdownBody('[Nhấn vào](&Tab;javascript:alert(1))')).toBe(false);
      // Colon entity
      expect(isValidMarkdownBody('[Nhấn vào](javascript&colon;alert(1))')).toBe(false);
      // Reference-style link độc hại
      expect(isValidMarkdownBody('[click]: javascript:alert(1)\n[Xem bài][click]')).toBe(false);
    });

    it('chấp nhận các URI an toàn như https, mailto, tel và đường dẫn tương đối', () => {
      expect(isValidMarkdownBody('[Website](https://ocop.gov.vn)')).toBe(true);
      expect(isValidMarkdownBody('[Email liên hệ](mailto:info@ocop.gov.vn)')).toBe(true);
      expect(isValidMarkdownBody('[Hotline](tel:0912345678)')).toBe(true);
      expect(isValidMarkdownBody('[Xem thêm](/cau-chuyen/mat-ong)')).toBe(true);
      expect(isValidMarkdownBody('[Đến mục](#quy-trinh)')).toBe(true);
    });

    it('chấp nhận autolinks CommonMark an toàn (<https:...>, <mailto:...>, <email>)', () => {
      expect(isValidMarkdownBody('Truy cập trang web: <https://ocopify.vn> để xem chi tiết.')).toBe(
        true,
      );
      expect(isValidMarkdownBody('Gửi thư phản hồi tới <mailto:support@ocopify.vn>.')).toBe(true);
      expect(isValidMarkdownBody('Hoặc gửi trực tiếp tới <support@ocopify.vn>.')).toBe(true);
      expect(isValidMarkdownBody('Gọi đường dây nóng: <tel:0912345678>.')).toBe(true);
    });

    it('từ chối autolinks chứa scheme nguy hiểm hoặc thẻ XML/HTML tùy biến', () => {
      expect(isValidMarkdownBody('Click ngay: <javascript:alert(1)>')).toBe(false);
      expect(isValidMarkdownBody('Nhúng dữ liệu: <data:text/html;base64,PHNjcmlwdD4=>')).toBe(
        false,
      );
      expect(isValidMarkdownBody('Thẻ XML tùy biến: <custom:component>')).toBe(false);
    });

    it('từ chối link sử dụng Markdown escape bypass như [X](javascript\\:alert)', () => {
      expect(isValidMarkdownBody('[Nhấp vào](javascript\\:alert)')).toBe(false);
      expect(isValidMarkdownBody('[Nhấp vào](javascript\\:alert(1))')).toBe(false);
      expect(isValidMarkdownBody('[Nhấp vào](data\\:text/html,abc)')).toBe(false);
    });

    it('chấp nhận văn bản bình thường chứa từ "metadata:" hoặc từ có chứa data mà không nhận nhầm', () => {
      expect(isValidMarkdownBody('Thông tin metadata: nguồn OCOP')).toBe(true);
      expect(isValidMarkdownBody('Cập nhật database: dữ liệu đã lưu.')).toBe(true);
      expect(isValidMarkdownBody('Gói metadata: bao gồm ngày cấp chứng nhận OCOP.')).toBe(true);
    });

    it('kiểm tra an toàn bên trong Markdown table', () => {
      const safeTable = `
| Tiêu chí | Thông tin |
| --- | --- |
| Nguồn gốc | [HTX U Minh](https://ocop.vn) |
      `;
      expect(isValidMarkdownBody(safeTable)).toBe(true);

      const maliciousTable = `
| Tiêu chí | Thông tin |
| --- | --- |
| Mã nhúng | <script>alert(1)</script> |
      `;
      expect(isValidMarkdownBody(maliciousTable)).toBe(false);
    });
  });

  describe('BannerTargetSchema (Discriminated Union CTA)', () => {
    it('chấp nhận target PRODUCT hợp lệ', () => {
      const target = {
        type: 'PRODUCT',
        label: 'Khám phá ngay',
        productSlug: 'mat-ong-u-minh-ha',
      };
      const result = BannerTargetSchema.safeParse(target);
      expect(result.success).toBe(true);
    });

    it('từ chối target có trường thừa (Strict Validation)', () => {
      const targetWithExtra = {
        type: 'PRODUCT',
        label: 'Khám phá ngay',
        productSlug: 'mat-ong-u-minh-ha',
        extraField: 'hacker-data',
      };
      const result = BannerTargetSchema.safeParse(targetWithExtra);
      expect(result.success).toBe(false);
    });

    it('từ chối target CATALOG có trường lạ', () => {
      const catalogWithExtra = {
        type: 'CATALOG',
        label: 'Khám phá',
        unknownField: 'test',
      };
      const result = BannerTargetSchema.safeParse(catalogWithExtra);
      expect(result.success).toBe(false);
    });

    it('chấp nhận target VENDOR hợp lệ', () => {
      const target = {
        type: 'VENDOR',
        label: 'Xem Hợp tác xã',
        vendorSlug: 'htx-nong-nghiep-u-minh',
      };
      const result = BannerTargetSchema.safeParse(target);
      expect(result.success).toBe(true);
    });

    it('chấp nhận target STORY hợp lệ', () => {
      const target = {
        type: 'STORY',
        label: 'Đọc câu chuyện',
        storySlug: 'hanh-trinh-giu-rung-u-minh',
      };
      const result = BannerTargetSchema.safeParse(target);
      expect(result.success).toBe(true);
    });

    it('chấp nhận target CATEGORY hợp lệ', () => {
      const target = {
        type: 'CATEGORY',
        label: 'Xem Nông sản chế biến',
        categorySlug: 'nong-san-che-bien',
      };
      const result = BannerTargetSchema.safeParse(target);
      expect(result.success).toBe(true);
    });

    it('chấp nhận target CATALOG với bộ lọc', () => {
      const target = {
        type: 'CATALOG',
        label: 'Khám phá sản phẩm 4 sao',
        categorySlug: 'dac-san',
        regionCode: 'DBSCL',
        provinceCode: '69',
        ocopStarRating: 4,
        isFeatured: true,
      };
      const result = BannerTargetSchema.safeParse(target);
      expect(result.success).toBe(true);
    });

    it('từ chối target có type không xác định hoặc thiếu field bắt buộc', () => {
      const invalidType = {
        type: 'EXTERNAL_URL',
        label: 'Truy cập',
        url: 'https://example.com',
      };
      expect(BannerTargetSchema.safeParse(invalidType).success).toBe(false);

      const missingSlug = {
        type: 'PRODUCT',
        label: 'Khám phá',
      };
      expect(BannerTargetSchema.safeParse(missingSlug).success).toBe(false);
    });
  });

  describe('CreateStorySchema', () => {
    const validStory = {
      title: 'Hành trình giữ rừng tràm U Minh',
      slug: 'hanh-trinh-giu-rung-tram-u-minh',
      excerpt: 'Câu chuyện về những người giữ rừng và thương hiệu mật ong OCOP 4 sao.',
      body: 'Rừng U Minh Hạ là cái nôi nuôi dưỡng những giọt mật ong tràm tinh khiết nhất.',
      coverAssetId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      vendorSlug: 'htx-u-minh',
      provinceCode: '69',
      isFeatured: true,
      featuredSortOrder: 1,
    };

    it('chấp nhận DTO câu chuyện hợp lệ', () => {
      const result = CreateStorySchema.safeParse(validStory);
      expect(result.success).toBe(true);
    });

    it('từ chối slug chứa chữ hoa hoặc ký tự đặc biệt', () => {
      expect(
        CreateStorySchema.safeParse({ ...validStory, slug: 'Hanh-Trinh-U-Minh' }).success,
      ).toBe(false);
      expect(
        CreateStorySchema.safeParse({ ...validStory, slug: 'hanh_trinh_u_minh' }).success,
      ).toBe(false);
      expect(CreateStorySchema.safeParse({ ...validStory, slug: 'hanh--trinh' }).success).toBe(
        false,
      );
    });

    it('từ chối nội dung body chứa mã HTML', () => {
      const result = CreateStorySchema.safeParse({
        ...validStory,
        body: 'Nội dung với thẻ <script>alert(1)</script>',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('CreateBannerSchema', () => {
    const validBanner = {
      title: 'Tuần lễ Nông sản OCOP Đồng bằng Sông Cửu Long',
      description: 'Khám phá hàng trăm đặc sản OCOP 4-5 sao với ưu đãi ngập tràn.',
      desktopAssetId: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
      mobileAssetId: null,
      cta: {
        type: 'CATALOG',
        label: 'Khám phá ngay',
        regionCode: 'DBSCL',
      },
      placement: 'HOME_HERO',
      startsAt: '2026-10-01T00:00:00.000Z',
      endsAt: '2026-10-31T23:59:59.000Z',
      sortOrder: 1,
    };

    it('chấp nhận DTO banner hợp lệ', () => {
      const result = CreateBannerSchema.safeParse(validBanner);
      expect(result.success).toBe(true);
    });

    it('từ chối khi endsAt trước hoặc bằng startsAt', () => {
      const invalidSchedule = {
        ...validBanner,
        startsAt: '2026-10-15T00:00:00.000Z',
        endsAt: '2026-10-10T00:00:00.000Z',
      };
      expect(CreateBannerSchema.safeParse(invalidSchedule).success).toBe(false);
    });
  });
});
