---
id: DR-0062
title: Chuẩn hoá Table UI và Row-item Actions từ device-service vào shared/components/table cho 18 phân hệ Admin & Vendor
status: Đã chốt
date: 2026-12-04
lane: ui-foundation
author: Frontend Architect / Gemini 4 Carbon
scope: apps/web/src/app/**, apps/web/src/shared/components/table/**, apps/web/src/shared/hooks/**, 18 phân hệ Admin & Vendor trong apps/web/src/features/**
---

## Bối cảnh

Các bảng dữ liệu và thao tác dòng trong 12 phân hệ Admin (`admin-*`, `compliance-review`, `disputes`, `finance`, `logistics`) và 6 phân hệ Vendor (`vendor-*`) của `apps/web` đang bị phân mảnh mạnh: không có cột `Thao tác` cố định bên phải (`sticky right-0`) khiến các bảng 9–13 cột bị trôi khuất nút; `ActionsCell` làm mờ `opacity-60`; 5 trang bảng quên truyền `errorState` làm trắng bảng hoặc báo nhầm rỗng khi lỗi API; nhiều trang lồng hai lớp `Card` hoặc đặt `TableToolbar` tách rời khỏi vỏ bảng; nhiều thao tác xoá/gỡ bán chưa có `ConfirmDialog`; và chưa bảng nào bật chọn `pageSize` trên URL. Ràng buộc đi kèm của đợt refactor: giữ nguyên Design System của OCOPify (`globals.css`, font `Be Vietnam Pro`, spacing/radius/control height), không sửa trực tiếp các file trong `apps/web/src/shared/ui/`, và không chạm các màn hình Storefront của Customer.

## Quyết định

Đặt bộ wrapper chuẩn hoá Table Kit và Row-item Actions theo quy tắc của `device-service` tại `apps/web/src/shared/components/table/` (export qua `@/shared/components`) kèm hook `useTableUrlState` tại `apps/web/src/shared/hooks/`:

1. `OpsDataTable`: hợp nhất `cardHeader`, `OpsTableToolbar`, `FilterChips`, cảnh báo stale-refetch (`Alert tone="warning"` giữ nguyên dữ liệu cũ khi refetch lỗi), thanh `reloading` mảnh, `<table data-stacked>`, cột `actions` ghim cố định bên phải từ `md` (`md:sticky md:right-0 md:z-10` nền đặc `bg-card` / hover `bg-muted` / selected `bg-selected`), tự nối `useColumnVisibility(tableId, columns)`, và có default `emptyState` / `noResultsState` / `errorState` từ namespace `common`.
2. `RowActions`: hiển thị rõ 100% opacity, dùng `IconButton` có viền (`outline`, `size="sm"`) kèm Portal Tooltip (`ActionTooltip` trên token `bg-tooltip` / `text-tooltip-foreground`, hoạt động cả trên nút `disabled` qua wrapper focusable để giải thích lý do khoá), gom các thao tác thứ cấp và nguy hiểm vào menu `...` (`@radix-ui/react-dropdown-menu`) khi vượt `maxInline`, tích hợp sẵn `ConfirmDialog` async cho thao tác nguy hiểm và `CanAction` (bắt buộc truyền instance `subject(...)` khi có điều kiện sở hữu).
3. `OpsStatusBadge`: hỗ trợ 3 biến thể `status` (chấm màu 8px + chữ `text-foreground`), `solid` (nền đậm cho mức khẩn cấp), và `outline` (pill viền cho nhãn phân loại), ánh xạ toàn bộ sang semantic tokens tầng 2 của `globals.css`.
4. Gom kiến trúc thông tin chứng nhận tại bàn Kiểm duyệt: hợp nhất `/compliance/certifications` và `/compliance/vendor-certifications` thành 2 tab đồng bộ URL (`?tab=ocop` mặc định cho _Chứng nhận sản phẩm OCOP_ và `?tab=facility` cho _Giấy phép cơ sở HTX_) dưới duy nhất 1 mục sidebar `/compliance/certifications`, đối xứng với `/vendor/certifications`; giữ redirect từ `/compliance/vendor-certifications` và `/admin/vendor-certifications` sang `/compliance/certifications?tab=facility`, đồng thời chỉ hiển thị link sang `/admin/vendors/:vendorId` khi người xem có `manage all`.

## Vì sao

- Đặt ở `apps/web/src/shared/components/table/` tuân thủ hoàn toàn chiều phụ thuộc một chiều của `eslint-plugin-boundaries` (`app → features → entities → shared → lib → config`), giữ nguyên vẹn `shared/ui/` mà không làm gãy bất kỳ call site cũ nào trong quá trình chuyển đổi từng cụm màn hình.
- Portal Tooltip (`createPortal`) tránh lỗi bị cắt mép bởi `overflow-x-auto` và `overflow-hidden` của khung bảng ở dòng đầu/cuối mà không cần cài thêm package ngoài.
- `tableStateOf` tập trung một chỗ loại bỏ triệt để lỗi quên truyền `errorState` hoặc trộn lẫn `empty` với `no-results`.

## Phương án đã loại và vì sao

| Phương án                                                                           | Vì sao loại                                                                                                                                                                                 |
| :---------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sửa trực tiếp `apps/web/src/shared/ui/table/data-table.tsx` và `cells.tsx`          | Vi phạm ràng buộc không sửa trực tiếp `shared/ui/` của đợt refactor và có nguy cơ phá vỡ đồng thời hàng chục bài test đang neo vào API cũ trước khi kịp migrate từng cụm màn hình.          |
| Chép bảng màu cam/xanh/xám từ `device-service/app/src/index.css` sang `globals.css` | Phá vỡ nhận diện thương hiệu xanh `#168a5b`/`#006a43` và thang neutral pha xanh của OCOPify; mọi vai trò màu của `device-service` đều đã có semantic token tương đương trong `globals.css`. |
| Dùng CSS tooltip thuần (`position: absolute`) bên trong ô `<td>`                    | Bị cắt mất nội dung bởi `overflow-x-auto` của vùng cuộn ngang bảng và `overflow-hidden` của `Card`.                                                                                         |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/shared/components/**`, `apps/web/src/shared/hooks/**`, `apps/web/src/lib/i18n/locales/{vi,en}/common.json`, và 18 phân hệ Admin & Vendor trong `apps/web/src/features/**`.
- Blast radius (từ `codegraph_explore`): Bộ component mới trong `shared/components/table/` chỉ được tiêu thụ bởi 18 phân hệ Admin & Vendor; các màn Storefront (`home`, `catalog`, `products`, `cart`, `checkout`, `profile`, `vendors`) giữ nguyên không bị ảnh hưởng.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

| Figma                                                    | Dùng thay                                                                                                  | Vì sao                                                                                                                           |
| :------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| Nhiều nút chữ trải ngang trên cột `Thao tác` ở bảng rộng | `RowActions` (`IconButton` có viền + Tooltip, gom vào `...` khi ≥ 3 thao tác, ghim sticky bên phải)        | Chống tràn cột thao tác ra ngoài khung nhìn trên laptop và đồng bộ quy tắc Table UI của `device-service`.                        |
| Pill nền nhạt viền màu cho mọi trạng thái dòng           | `OpsStatusBadge` (`status` chấm màu + chữ `text-foreground`, `solid` cho mức khẩn cấp, `outline` cho nhãn) | Giảm nhiễu màu trên bảng nhiều cột theo quy tắc Cloudflare-style D4 của `device-service`, giữ tương phản WCAG AA ở cả hai theme. |

## Docs đã cập nhật kèm

- [x] `docs/ai/decisions/README.md`
