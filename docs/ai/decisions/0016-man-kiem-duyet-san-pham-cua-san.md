---
id: DR-0016
title: '`/admin/products` là màn Kiểm duyệt Sản phẩm của sàn; `/vendor/products` vẫn chỉ cho phiên gắn gian hàng'
status: Đã chốt
date: 2026-10-17
lane: vendor-catalog + ui-foundation
author: Solution Architecture / Opus 5
scope: apps/web/src/app/navigation/nav.ts, apps/web/src/app/router.tsx, apps/web/src/features/admin-products/**, apps/api/src/modules/products/**
---

## Bối cảnh

Quản trị sàn bấm `Sản phẩm` trong sidebar và nhận 403:

```
"detail": "Phiên làm việc chưa gắn với gian hàng nào, không thể quản lý sản phẩm của gian hàng",
"instance": "/api/v1/vendor/products?page=1&limit=20&sortBy=createdAt&sortOrder=desc"
```

Backend đúng. Mọi endpoint `vendor/*` đọc `activeVendorId` từ phiên và chạy qua
`runInRequestContext`, tức chế độ RLS `vendor`; một phiên không đứng tên gian hàng nào thì không có
`app.vendor_id` để lọc, và nới chỗ đó là mở toàn bộ catalog của sàn qua một bề mặt gian hàng.

Lỗi nằm ở `nav.ts`: `PLATFORM_ADMIN` có `can('manage', 'all')`, nên **mọi** câu hỏi dạng
`ability.can(action, subject)` trong registry đều trả `true`, kể cả `manage Product`. Sidebar vì
thế mời quản trị sàn ba dòng `/vendor` mà họ không mở được dòng nào.

Nhưng "ẩn đi" không phải câu trả lời đủ: `06_Information_Architecture_Screens.md` CỤM 3 màn 3 có
**Kiểm duyệt Sản phẩm**, và Functional Spec 2.1 gạch 4 đòi sàn duyệt nội dung trước khi sản phẩm
hiển thị công khai. Tức quản trị sàn **phải** có một màn sản phẩm — chỉ là không phải màn này.

## Quyết định

**Hai màn, hai bề mặt, hai bộ endpoint.**

1. `/vendor/products` — của gian hàng, đọc `vendor/*`, **đòi phiên gắn với một gian hàng**.
   `NavEntry` thêm `requiresActiveVendor`, bật cho `/vendor`, `/vendor/products` và
   `/vendor/orders`. `guardFor` và `visibleNavEntries` nhận thêm `NavViewer { hasActiveVendor }` —
   thứ mà một ability không diễn đạt được, vì CASL biết chủ thể và điều kiện nhưng không biết phiên
   đang đứng tên gian hàng nào. Quản trị sàn không còn thấy ba dòng đó, và gõ thẳng URL thì
   `RouteGuard` đẩy về `/` chứ không rơi vào màn 403.
2. `/admin/products` — **mới**, của sàn, đọc `admin/products*` (13 endpoint đã có từ trước, gác
   `can('manage','all')`). Đây là màn Kiểm duyệt Sản phẩm của IA CỤM 3 màn 3: danh sách sản phẩm
   của **mọi** gian hàng, lọc theo trạng thái, và hai hành động `Duyệt hiển thị` /
   `Khoá / Từ chối` mà IA đòi — ánh xạ sang `POST admin/products/:id/publication` và
   `DELETE admin/products/:id/publication` đã có.

Tab mặc định của `/admin/products` là `PENDING_REVIEW`: hàng đợi kiểm duyệt là lý do màn này tồn
tại, và `PENDING_REVIEW` vừa được DR-0012 thêm vào.

**`AdminProductSummary` phải đủ dùng.** Hôm nay nó trả
`{ id, name, slug, vendorId, status, isFeatured, updatedAt }` — một bảng in `vendorId` dạng UUID
không trả lời được câu hỏi nào của người kiểm duyệt. Thêm `vendorName`, `categoryName`,
`priceMinor`, `stockQuantity` và `starRating` (hạng sao của chứng nhận hiện hành), cùng allow-list
`sortBy` giống bề mặt vendor: `createdAt | updatedAt | name | stockQuantity | priceMinor`.
`QueryAdminProductsSchema` hiện **không** có `sortBy` nào và repository hard-code
`ORDER BY created_at DESC`.

## Vì sao

Một màn phục vụ hai vai bằng cách đổi endpoint theo role là cách nhanh nhất để hai luật nghiệp vụ
khác nhau dính vào nhau: gian hàng **gửi duyệt**, sàn **duyệt** (DR-0012 Q7). Cùng một nút trên
cùng một màn mà nghĩa khác nhau theo người đăng nhập là thứ không ai đọc được sau sáu tháng, và là
nơi một lần `if (isAdmin)` thiếu sẽ cho gian hàng tự xuất bản.

Hai màn cũng đúng với dữ liệu: bề mặt gian hàng đếm ba thẻ số của **một** gian hàng và sửa tồn kho
theo lô; bề mặt sàn xếp hàng đợi kiểm duyệt xuyên gian hàng và không bao giờ sửa tồn kho của ai.

Giữ `requiresActiveVendor` thay vì cho quản trị sàn mượn một `vendorId`: một phiên admin đang
"đóng vai" gian hàng là thứ phải có audit riêng, có đường thoát, và có lý do nghiệp vụ — không phải
một cờ trong sidebar.

## Phương án đã loại và vì sao

| Phương án                                         | Vì sao loại                                                                                                                  |
| :------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------- |
| Nới endpoint `vendor/*` cho `manage all`          | Mở toàn bộ catalog của sàn qua một bề mặt gian hàng; RLS chế độ `vendor` không còn gì để lọc                                 |
| Một màn `/vendor/products` đổi endpoint theo role | Gian hàng gửi duyệt, sàn duyệt — hai luật khác nhau trên cùng một nút; một lần `if (isAdmin)` thiếu là gian hàng tự xuất bản |
| Chỉ ẩn ba dòng khỏi sidebar, không làm màn admin  | IA CỤM 3 màn 3 có Kiểm duyệt Sản phẩm, và Spec 2.1 đòi sàn duyệt trước khi công khai                                         |
| Cho admin mượn `activeVendorId` của một gian hàng | "Đóng vai" cần audit riêng và đường thoát; không phải một cờ trong registry                                                  |
| Giữ `AdminProductSummary` như cũ                  | Bảng in `vendorId` dạng UUID: người kiểm duyệt không trả lời được "của ai, giá bao nhiêu, còn hàng không"                    |

## Phạm vi ảnh hưởng

- `apps/web/src/app/navigation/nav.ts` — `requiresActiveVendor`, `NavViewer`, entry `/admin/products`.
- `apps/web/src/app/navigation/sidebar.tsx`, `apps/web/src/app/components/route-guard.tsx` — đọc
  `sessionContext.activeVendorId`.
- `apps/web/src/app/router.tsx` — một route mới `/admin/products`.
- `apps/web/src/features/admin-products/**` (mới) + locale `adminProducts.json` ×2.
- `apps/api/src/modules/products/**` — `AdminProductSummarySchema` thêm năm trường,
  `QueryAdminProductsSchema` thêm `sortBy`/`sortOrder`, repository sắp xếp thật. `just contract`
  chạy lại.
- Blast radius: `visibleNavEntries` và `guardFor` đổi chữ ký — hai call site
  (`sidebar.tsx`, `route-guard.tsx`) cộng `apps/web/test/nav-registry.test.tsx`.
- Có đổi hợp đồng API / schema không: **có** — `AdminProductSummary` rộng thêm và query nhận
  `sortBy`. Cả hai là mở rộng, không phá vỡ client cũ.

## Lệch Figma (nếu có)

| Figma                            | Dùng thay                                    | Vì sao                                                                 |
| :------------------------------- | :------------------------------------------- | :--------------------------------------------------------------------- |
| Không có màn kiểm duyệt sản phẩm | Dựng theo IA CỤM 3 màn 3 và primitive sẵn có | Bảng node `docs/ai/03-figma-ui-workflow.md` §1 không có node tương ứng |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — dòng lane và §3
- [ ] `plan/02-vendor-catalog.md` — màn admin không thuộc plan đó, sẽ có mục riêng khi lane mở
