---
id: DR-0051
title: '`/admin/vendors/:vendorId` là trang đầy đủ, đọc tổng quan gian hàng qua bốn endpoint admin chỉ đọc'
status: Đã chốt
date: 2026-11-06
lane: admin-vendors
author: Admin Vendors / Sonnet 5.5
scope: apps/api/src/modules/vendor-orders/**, apps/api/src/modules/vendor-finance/**, apps/web/src/features/admin-vendors/**, apps/web/src/features/vendor-dashboard/**, packages/api-contract
---

## Bối cảnh

Bấm một gian hàng ở `/admin/vendors` mở `SidePanel` (plan/03 §5.4). Chủ sản phẩm muốn mở trang đầy đủ như `/vendor`,
đã chọn phương án "tổng quan gian hàng chỉ đọc" (cùng hướng DR-0050 cũ của admin products dùng lại màn vendor).
Bốn endpoint mà `/vendor` đọc lấy `vendorId` từ phiên, không từ query (rule 02 §E3), nên admin không xem được gian hàng khác.

## Quyết định

1. **Route `/admin/vendors/:vendorId`** (`AdminVendorDetailPage`). Hàng ở danh sách trỏ tới đó. `VendorDetailPanel` và tham số `?vendor=` bị xoá hẳn; "sửa hồ sơ" từ `OperationModal` điều hướng tới trang này.
2. **Bốn endpoint admin chỉ đọc**: `GET /admin/vendors/:vendorId/orders`, `/orders/stats`, `/finance/summary`, `/finance/revenue-series`.
   Policy `manage all`, `vendorId` là path `ParseUUIDPipe`. Đây là ngoại lệ có chủ ý của E3, an toàn vì chỉ admin qua được guard.
3. **Dùng lại service nguyên vẹn**: controller admin gọi `service.xxx(query, { ...user, activeVendorId: vendorId })`. Truy vấn, `runInVendorContext` và RLS
   y hệt phía gian hàng; không nhân đôi repository. Controller đặt trong module `vendor-orders` và `vendor-finance` để service không phải export.
4. **Web: thêm tham số `vendorId?` vào bốn hook** (`useVendorOrders`, `useVendorOrderStats`, `useFinanceSummary`, `useRevenueSeries`); có thì gọi endpoint admin,
   query key tách theo `vendorId`. `VendorDashboardOverview` được export từ `vendor-dashboard` và ghép các khối sẵn có.
5. **Chế độ chỉ đọc**: link sang `/vendor/orders*` và `/vendor/finance` ẩn khi có `vendorId`. Dải chứng nhận OCOP bỏ vì query của nó là của gian hàng đang đăng nhập.
6. Thân panel thành `VendorDetailBody` của trang; hành động đổi vận hành/nổi bật và form hồ sơ giữ nguyên.

## Hệ quả

- Hợp đồng sinh lại (`pnpm contract:generate`), chỉ thêm path.
- Chưa có test tích hợp API cho bốn endpoint mới; test web kiểm tra trang gọi đúng endpoint admin.
