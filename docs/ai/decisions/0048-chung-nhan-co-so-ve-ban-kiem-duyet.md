---
id: DR-0048
title: Trang thẩm định chứng nhận cơ sở (ATTP) dời từ `/admin/vendor-certifications` sang `/compliance/vendor-certifications`, sidebar bàn Kiểm duyệt
status: Đã chốt
date: 2026-11-06
lane: admin
author: Implementer / Opus 5.5
scope: apps/web/src/app/navigation/nav.ts, apps/web/src/app/router.tsx, apps/web/src/features/admin-dashboard/endpoints.ts, apps/web/src/lib/i18n/locales/{vi,en}/nav.json, apps/web/test/nav-registry.test.tsx
---

## Bối cảnh

DR-0043 bước 0d chuyển `admin-vendor-certifications.controller.ts` sang policy `ComplianceDesk`, nhưng trang web vẫn nằm ở nhóm `admin` (`nav.ts`, `/admin/vendor-certifications`) và hỏi `manage all`. Nhân sự bàn Kiểm duyệt gọi được API nhưng không thấy mục trên sidebar và bị `RouteGuard` chặn khi mở trang. Người dùng chốt ngày 2026-11-06: trang này thuộc bàn Kiểm duyệt.

## Quyết định

Trang `AdminVendorCertificationsPage` (feature `vendor-ops`) phục vụ ở `/compliance/vendor-certifications`, entry nhóm `compliance`, hỏi `manage ComplianceDesk`, nhãn "Chứng nhận cơ sở" / "Facility certificates", đứng sau "Quản lý chứng nhận". `/admin/vendor-certifications` thành `<Navigate replace>` sang route mới. Link hàng đợi trên Tổng quan quản trị (`ADMIN_DASHBOARD_LINKS`) trỏ thẳng route mới; link hồ sơ gian hàng trỏ thẳng `/compliance/applications`. Kèm theo: hai entry `/admin/vendors`, `/admin/users` đổi `can` từ `manage Vendor` / `manage User` sang `manage all` như mọi entry admin khác (DR-0018).

## Vì sao

- Quyền trang phải khớp quyền API: API đã ở `ComplianceDesk`.
- `manage all` bao `ComplianceDesk`, nên quản trị tổng vẫn mở được trang và vẫn thấy mục trong nhóm `compliance`.
- Không gộp vào `/compliance/certifications`: trang đó là chứng nhận OCOP sản phẩm (`product_certifications`), trang này là chứng nhận cơ sở (`vendor_certifications`). Hai bảng, hai luồng duyệt.
- Giữ redirect vì email và bookmark cũ mang đường dẫn `/admin/...`, cùng cách đã làm cho `/admin/vendor-applications`.

## Phương án đã loại và vì sao

| Phương án                                                           | Vì sao loại                                                                     |
| :------------------------------------------------------------------ | :------------------------------------------------------------------------------ |
| Giữ `/admin/vendor-certifications`, đổi `can` sang `ComplianceDesk` | Nhân sự bàn không có nhóm `admin` trên sidebar; tiền tố `/admin` lẫn hai bề mặt |
| Gộp làm tab của `/compliance/certifications`                        | Khác bảng, khác hành động; trang OCOP không có hành động ghi                    |
| Chuyển file trang sang `features/compliance-review`                 | Đổi lane và barrel không cần thiết; route chỉ cần trỏ component                 |

## Phạm vi ảnh hưởng

- File chạm: như `scope`.
- Blast radius: `navRequirementFor` / `guardFor` đọc entry mới; `visibleNavEntries` thêm một dòng cho bàn Kiểm duyệt và quản trị tổng. Không đổi component trang.
- Redirect cũ: nhân sự bàn mở `/admin/vendor-certifications` vẫn bị guard tiền tố `/admin` chặn trước khi redirect, giống `/admin/vendor-applications` hiện tại.
- Có đổi hợp đồng API / schema không: **không**.

## Docs đã cập nhật kèm

- [x] Khác: DR này.
