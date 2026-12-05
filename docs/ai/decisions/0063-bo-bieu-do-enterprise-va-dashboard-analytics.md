---
id: DR-0063
title: Bộ primitive biểu đồ Enterprise trong shared/ui/chart và nâng cấp toàn diện Dashboard Analytics cho Vendor & Platform Admin
status: Đã chốt
date: 2026-12-04
lane: ui-foundation + vendor-insights + admin-insights
author: Solution & Frontend Architect / Gemini 4 Carbon
scope: apps/web/src/app/styles/globals.css, apps/web/src/shared/ui/chart/**, apps/web/src/shared/ui/index.ts, apps/api/src/modules/vendor-insights/**, apps/api/src/modules/vendor-finance/**, apps/api/src/modules/admin-insights/**, apps/web/src/features/vendor-dashboard/**, apps/web/src/features/admin-dashboard/**, apps/web/src/lib/i18n/**
---

## Bối cảnh

Màn Tổng quan của Hợp tác xã (`/vendor`) và Quản trị Sàn (`/admin`) trước đó mới dừng ở 4 ô số cơ bản và biểu đồ cột đơn dựng bằng thẻ `<div>` ([DR-0038](0038-man-doanh-so-doi-soat-cua-gian-hang.md), [DR-0042](0042-ban-do-nhan-figma-be-mat-quan-tri-san.md)). Chủ nhiệm HTX và Ban vận hành sàn thiếu các góc nhìn phân tích thương mại điện tử thiết yếu: tỷ trọng ngành hàng & hạng sao OCOP, Top 5 sản phẩm/gian hàng bán chạy kèm cảnh báo tồn kho (Days of Cover), phân bổ điểm đánh giá & review cần phản hồi, phễu chuyển đổi đơn hàng/lượt xem, cơ cấu phương thức thanh toán (COD vs Online), xếp hạng vùng miền đặc sản và nguyên nhân huỷ/khiếu nại.

Theo quyết định kiến trúc tại [ADR-0008](../../adr/0008-he-thong-bieu-do-enterprise.md), hệ thống chọn `recharts` đóng gói kín trong `apps/web/src/shared/ui/chart/` và gắn chặt với token ngữ nghĩa trong `globals.css`.

## Quyết định

1. **Token màu biểu đồ (Layer 2 `globals.css`):** Bổ sung `--color-chart-1` đến `--color-chart-6` cho cả Light mode và `:root.dark` (ánh xạ từ thang màu `primary`, `info`, `ocop-star`, `terracotta`, `success`, `base`), không dùng màu cảnh báo đỏ/cam cho danh mục trung tính.
2. **Bộ primitive `apps/web/src/shared/ui/chart/`:** Xây dựng `ComboTimeSeriesChart` (miền chuyển sắc + đường/cột hai trục tung + nét đứt kỳ trước), `DonutBreakdownChart` (tâm hiển thị tổng KPI + chú giải tương tác), `HorizontalRankChart` (thanh xếp hạng Pareto kèm khe ảnh/nhãn sao OCOP/tồn kho), `FunnelConversionChart` (phễu chuyển đổi kèm tỷ lệ giữ chân qua từng bước), `RatingDistributionChart` (phân bổ 5★→1★ + tỷ lệ phản hồi), và `SparklinePath` kết hợp khe `children` của `StatTile`. Toàn bộ bọc `<figure aria-label>` + `<table className="sr-only">` và tôn trọng `prefers-reduced-motion`.
3. **Phân tách quyền dữ liệu Vendor (`OWNER` vs `STAFF`):**
   - Tạo module chỉ đọc `apps/api/src/modules/vendor-insights/` chạy hoàn toàn trong `runInVendorContext` (tuân thủ tuyệt đối RLS của `sub_orders`, `order_items`, `products`, `product_variants`, `categories`, `products_reviews`) cho phép mọi thành viên đang hoạt động của gian hàng (`OWNER`, `ADMIN`, `STAFF`) đọc thống kê sản lượng ngành hàng, Top 5 sản phẩm & cảnh báo tồn kho, phễu vận hành đơn hàng và tổng hợp đánh giá; các trường tiền tệ nhạy cảm chỉ được sử dụng trên giao diện khi có `can('manage', 'Payout')`, và `STAFF` tiếp tục không gửi bất kỳ request nào tới `/api/v1/vendor/finance/**` (giữ nguyên bất biến bảo mật của [DR-0039](0039-man-tong-quan-cua-gian-hang.md)).
   - Bổ sung bộ chọn kỳ báo cáo đồng bộ URL (`?period=last-7-days|last-30-days|this-month|last-month`, mặc định 30 ngày gần nhất) trên `/vendor` và trả thêm số liệu kỳ trước (`previous`) trong `/vendor/finance/summary` để hiển thị biến động `%` kỳ-trên-kỳ.
   - Bổ sung các route đối xứng chỉ đọc dưới `/api/v1/admin/vendors/:vendorId/insights/*` để `VendorDashboardOverview` trên trang chi tiết HTX của Admin ([DR-0051](0051-trang-chi-tiet-htx-admin-xem-tong-quan-chi-doc.md)) dùng chung trọn vẹn giao diện mới.
4. **Mở rộng `admin-insights` cho `/admin`:** Bổ sung `commissionMinor` vào tổng quan & chuỗi thời gian, đồng thời thêm endpoint tổng hợp `GET /api/v1/admin/dashboard/analytics` (trả cơ cấu ngành hàng, hạng sao OCOP, vùng miền & tỉnh thành xuất xứ, cơ cấu thanh toán COD vs Online, phễu chuyển đổi toàn sàn từ `product_interactions` → `sub_orders`, Top 5 sản phẩm & Top 5 HTX, chỉ số đánh giá & nguyên nhân huỷ/hoàn) kèm cache Redis TTL ngắn (60s–120s) qua `CacheService` để bảo vệ Postgres.

## Vì sao

- Tách `vendor-insights` khỏi `vendor-finance` giải quyết triệt để bài toán phân quyền thực tế tại HTX: nhân viên đóng gói/CSKH (`STAFF`) xem được sản phẩm nào bán chạy sắp hết kho và review nào chưa trả lời mà không lộ doanh thu/số dư ngân hàng và không vấp lỗi `403`.
- Dùng dữ liệu `sub_orders` cho phễu vận hành của HTX và `product_interactions` + `sub_orders` cho phễu chuyển đổi toàn sàn của Admin tôn trọng nguyên vẹn các RLS policy hiện hữu (`product_interactions_access_policy` không mở nhánh `vendor` để bảo vệ quyền riêng tư hành vi duyệt web của khách), không cần sửa bảng hay nới lỏng RLS.
- Giữ nguyên cấu trúc `<figure>` + `<table className="sr-only">` giúp mọi biểu đồ mới đạt chuẩn tiếp cận bàn phím/trình đọc màn hình và tương thích ngược với các bài kiểm thử hiện có.

## Phương án đã loại và vì sao

| Phương án                                                                           | Vì sao loại                                                                                                                                                                                   |
| :---------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gộp các thống kê sản phẩm/ngành hàng/review của HTX vào `/api/v1/vendor/finance/**` | Toàn bộ controller `vendor-finance` khoá bởi `can('manage', 'Payout')`; `STAFF` sẽ bị chặn `403` hoặc không xem được dữ liệu kho & CSKH trên trang Tổng quan.                                 |
| Dùng `runAsAdmin` để đọc `product_interactions` cho màn Vendor Dashboard            | Vi phạm nguyên tắc bảo mật cốt lõi của dự án (ADR-0003, [DR-0038](0038-man-doanh-so-doi-soat-cua-gian-hang.md)): không bao giờ dùng `runAsAdmin` làm lối tắt đọc dữ liệu cho phiên người bán. |
| Viết cứng màu hex trong cấu hình Recharts                                           | Vi phạm `11-ui-design-system.md` §A4, làm gãy Dark Mode và bị chặn bởi `scripts/check-ui-conventions.mjs`.                                                                                    |

## Phạm vi ảnh hưởng

- File chạm: `docs/adr/0008-he-thong-bieu-do-enterprise.md`, `apps/web/src/app/styles/globals.css`, `apps/web/src/shared/ui/chart/**`, `apps/web/src/shared/ui/index.ts`, `docs/rules/11-ui-design-system.md`, `apps/api/src/modules/vendor-insights/**`, `apps/api/src/modules/vendor-finance/**`, `apps/api/src/modules/admin-insights/**`, `apps/api/src/core/cache/cache.constants.ts`, `apps/api/src/app.module.ts`, `packages/api-contract/**`, `apps/web/src/features/vendor-dashboard/**`, `apps/web/src/features/admin-dashboard/**`, `apps/web/src/lib/i18n/locales/{vi,en}/{vendorDashboard,adminDashboard}.json`.
- Blast radius: Các màn Storefront và 16 phân hệ quản trị khác không bị ảnh hưởng; `VendorDashboardOverview` trong `/admin/vendors/:vendorId` được hỗ trợ đồng bộ qua endpoint admin tương ứng.
- Có đổi hợp đồng API / schema không: **Không đổi schema DB**; chỉ **mở rộng không phá vỡ (additive)** hợp đồng OpenAPI và cập nhật đầy đủ qua `just contract`.

## Docs đã cập nhật kèm

- [x] `docs/adr/0008-he-thong-bieu-do-enterprise.md` & `docs/adr/README.md`
- [x] `docs/rules/11-ui-design-system.md`
- [x] `docs/ai/decisions/README.md`
