---
id: DR-0032
title: '`/vendor/products` chỉ còn chín cột của Figma, bỏ dải KPI, và mọi lối sửa đi tới `/vendor/products/:id/edit` — panel sửa nhanh bị xoá'
status: Đã chốt
date: 2026-10-22
lane: vendor-catalog
author: UI Designer / Opus 5
scope: apps/web/src/features/vendor-catalog/**, apps/web/src/shared/ui/{page-shell.tsx,button.tsx,table/**}, locales/{vi,en}/vendorCatalog.json
---

## Bối cảnh

Màn `/vendor/products` dựng theo DR-0029 vẫn lệch Figma `200:13909` và cuộn ngang cả trang: bảng
mười hai cột rộng hơn khung, dải ba thẻ KPI không có trong Figma, tiêu đề cột ngắt làm hai dòng, và
`Chỉnh sửa` mở một panel trong khi `Đăng sản phẩm mới` là một trang (DR-0030) — hai bề mặt cho cùng
một biểu mẫu.

## Quyết định

**1. Bảng còn đúng các cột Figma vẽ:** `Ảnh`, `Tên sản phẩm`, `SKU`, `Quy cách`, `Giá bán`,
`Tồn kho`, `Chứng nhận`, `Trạng thái`, `Hành động`, cộng ô chọn của thao tác theo lô. Cột
`Tạm hết hàng` và cột `Cập nhật` bị bỏ; `OutOfStockCell` xoá theo.

**2. Bỏ `CatalogStatsBar`.** Ba con số đã nằm trong số đếm của tab `Đang bán` và `Hết hàng`.

**3. Ô tên in đậm, không còn dòng phụ.** `IdentityCell` dùng `font-semibold`; mô tả ngắn chỉ còn ở
panel chi tiết.

**4. Một màn sửa duy nhất.** `product-form-panel.tsx` bị xoá. Nút bút chì của dòng và nút `Sửa` của
panel chi tiết đều đi tới `/vendor/products/:productId/edit` — chính trang `Đăng sản phẩm mới`.

**5. Trang không cuộn ngang nữa.** `PageShell` đặt `min-w-0` ở gốc trang, ở dải tiêu đề và ở hộp
nội dung; cột tên dùng `w-full max-w-0` để cắt chữ thay vì nong bảng. Bảng rộng quá khung thì cuộn
trong card của chính nó, đúng như `DataTable` đã thiết kế.

**6. Bề rộng cột lấy từ đệm ô, không từ việc giấu cột.** Ô bảng dùng `px-3` (12px, đúng Figma
`Row-SG-TST-01`) thay cho `px-4`: mười cột nhân hai bên là 80px trả lại cho cột tên, đủ để cả chín
cột Figma — `Quy cách` trong đó — cùng hiện ở một khung 1134px mà không cột nào bị cắt. Thumbnail
là `size-14` và huy hiệu chứng nhận in `OCOP 5★` như Figma, không phải `OCOP 5 sao`.

**7. Ba sửa nhỏ ở primitive:** tiêu đề cột `whitespace-nowrap`; `CodeCell` không ngắt dòng;
`TableToolbar` bọc slot `filters` trong một hàng có bề rộng riêng. `buttonVariants` thêm biến thể
`subtle` và `isIcon` cho nút vuông là `<Link>`; `ColumnKind` thêm `'image'` và
`ThumbnailCell` vào `shared/ui/table`.

## Vì sao

- **Cuộn ngang cả trang là một lỗi bố cục, không phải một lựa chọn.** `<main>` của vỏ ứng dụng là
  grid, và grid item mặc định `min-width: auto`: bảng rộng đẩy cả khung vượt khỏi khung nhìn, nên
  nút `Đăng sản phẩm mới` và cột `Hành động` bị cắt. `min-w-0` trả quyền cuộn về cho bảng.
- **Mỗi cột phải trả giá bằng bề ngang.** `Tạm hết hàng` là một ô tick mà máy chủ khoá bằng 409 với
  đúng trường hợp phổ biến nhất (biến thể mặc định của sản phẩm đang bán), và đặt tồn kho về 0 nói
  cùng một điều. `Cập nhật` không có trong Figma và không phải thông tin vận hành hằng ngày.
- **Hai bề mặt cho một biểu mẫu là hai nơi để luật khoá trường trôi đi.** Bộ test khoá bốn trường
  của sản phẩm đã phát hành chuyển sang `vendor-product-form-page.test.tsx` cùng với biểu mẫu.
- **Tiêu đề ngắt hai dòng làm dải tiêu đề cao hơn dòng dữ liệu mà cột thì không hẹp đi.**

## Phương án đã loại và vì sao

| Phương án                                                | Vì sao loại                                                           |
| :------------------------------------------------------- | :-------------------------------------------------------------------- |
| Giữ panel sửa nhanh bên cạnh trang sửa                   | Hai bề mặt cho một biểu mẫu; người dùng hỏi đúng điều ngược lại       |
| Giữ cột `Tạm hết hàng`, cho `priority: 3`                | Ở `xl` vẫn chiếm chỗ, mà đó chính là bề rộng đang thiếu               |
| Để bảng cuộn ngang trong card, không đụng `PageShell`    | Cuộn nằm ở cả trang chứ không ở bảng; `Hành động` bị cắt hẳn khỏi màn |
| Bỏ luôn ô chọn theo lô cho khớp Figma                    | Xoá mất `submit`/`withdraw` theo lô của DR-0012 Q14                   |
| Giữ dải KPI vì `plan/02` §5.1 yêu cầu                    | Cùng ba con số đã in trong số đếm tab; người chủ phiên chốt bỏ        |
| Đặt `className` bề rộng cố định ở call site cho từng cột | Rule 11 §B3: bề rộng khai bằng thang `width` của `DataTable`          |

## Phạm vi ảnh hưởng

- Xoá: `components/catalog-stats-bar.tsx`, `components/product-form-panel.tsx`, `OutOfStockCell`.
- Sửa: `components/product-table-columns.tsx`, `components/stock-cell.tsx`,
  `pages/vendor-products-page.tsx`, `shared/ui/page-shell.tsx`, `shared/ui/button.tsx`,
  `shared/ui/table/{cells.tsx,column-def.ts,data-table-header.tsx,data-table-skeleton-rows.tsx,table-toolbar.tsx,index.ts}`.
- Blast radius: `PageShell`, `buttonVariants`, `IdentityCell`, `CodeCell`, `TableToolbar` và
  `DataTableHeader` dùng chung cho mọi màn danh sách — thay đổi đều là thêm hoặc sửa bề rộng, không
  đổi API của primitive nào trừ `buttonVariants` (thêm hai biến thể, mặc định không đổi).
- Test: `vendor-catalog-panel.test.tsx` còn lại phần panel chi tiết; năm test khoá trường chuyển
  sang `vendor-product-form-page.test.tsx`; `vendor-catalog-list.test.tsx` thêm hai test cho cột ảnh
  và cho lối sửa.
- Có đổi hợp đồng API / schema không: **không** (trường `primaryImage` thuộc DR-0031).

## Lệch Figma

| Figma                          | Dùng thay                     | Vì sao                                                                       |
| :----------------------------- | :---------------------------- | :--------------------------------------------------------------------------- |
| Không có ô chọn ở đầu dòng     | Giữ cột chọn                  | Thao tác theo lô của DR-0012 Q14 không có chỗ nào khác                       |
| Ô tồn kho là một huy hiệu tĩnh | Ô nhập sửa tại chỗ            | `plan/02` §5.3: sửa tồn kho theo lô là lý do màn tồn tại                     |
| Nút `…` ở ô hành động          | Nút con mắt mở panel chi tiết | `shared/ui` không có primitive menu; `role="menu"` tự chế bị rule 11 §G3 cấm |
| Bốn tab                        | Năm tab, `Tất cả` đứng đầu    | DR-0014                                                                      |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không thêm token; biến thể mới ghi ở DR này
- [x] `docs/ai/decisions/README.md`
