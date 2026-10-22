---
id: DR-0031
title: '`VendorProductSummary` mang thêm `primaryImage`, lấy bằng một truy vấn `DISTINCT ON` gom theo `productIds`, để bảng `/vendor/products` dựng được cột `Ảnh` của Figma'
status: Đã chốt
date: 2026-10-22
lane: contract
author: Implementer / Opus 5
scope: apps/api/src/modules/products/{products.repository.ts,product.mapper.ts,products.response.ts,vendor-products.service.ts}, packages/api-contract/**, apps/web/src/features/vendor-catalog/{types.ts,normalize.ts}
---

## Bối cảnh

Figma `200:13909` vẽ cột `Ảnh` với thumbnail 48px bo 6px ở đầu mỗi dòng của bảng
`/vendor/products`. DR-0029 để cột này ở trạng thái "câu còn ngỏ" vì
`VendorProductSummaryPageResponseDto` không mang ảnh và `findAllForVendor` không join
`product_images`. Người chủ phiên chốt làm cả phần backend, nên câu ngỏ đó đóng ở đây.

## Quyết định

`VendorProductSummary` mang thêm `primaryImage: PublicImage | null` — ảnh đầu album theo
`sortOrder`, đúng tấm mà màn chi tiết hiển thị đầu tiên. Dữ liệu lấy bằng
`findPrimaryImagesByProductIds`: một truy vấn `DISTINCT ON (product_id)` cho cả trang, join
`media_assets`, sắp theo `(product_id, sort_order, id)`. `VendorProductsService.listProducts` ký URL
một lần cho mỗi sản phẩm rồi đưa vào mapper; mapper không biết storage provider nên nhận ảnh đã
dựng sẵn.

## Vì sao

- **Một truy vấn, không N+1.** Gọi chi tiết từng sản phẩm để lấy ảnh là hai mươi request cho một
  cột hình. `findVariantsByProductIds` đã là tiền lệ cho cách gom theo `productIds`.
- **`DISTINCT ON` thay vì lọc trong JavaScript.** Lấy toàn bộ album của hai mươi sản phẩm rồi dùng
  đúng hai mươi tấm là gấp nhiều lần số dòng cho cùng một kết quả.
- **`null` chứ không phải chuỗi rỗng.** Sản phẩm chưa có ảnh là trạng thái thật, và ô ảnh rỗng của
  bảng vẽ một ô vuông giữ chỗ — cột không sập trên những dòng chưa có hình.
- **Ký URL ở service.** `product.mapper.ts` là hàm thuần, không có `StorageProvider`; đưa provider
  vào mapper để tiết kiệm một tham số là kéo hạ tầng vào tầng ánh xạ.

## Phương án đã loại và vì sao

| Phương án                                          | Vì sao loại                                                             |
| :------------------------------------------------- | :---------------------------------------------------------------------- |
| Gọi `GET /vendor/products/{id}` cho từng dòng      | N+1 request cho một cột hình                                            |
| Thêm cột `thumbnail_asset_id` vào `products`       | Nhân đôi nguồn sự thật với `product_images`, và cần migration + đồng bộ |
| Lấy cả album rồi chọn tấm đầu trong service        | Nhiều dòng hơn hẳn số dòng dùng tới, cho cùng một kết quả               |
| Bỏ cột `Ảnh`, giữ nguyên "câu còn ngỏ" của DR-0029 | Người chủ phiên chốt làm                                                |

## Phạm vi ảnh hưởng

- File chạm: `products.repository.ts` (`findPrimaryImagesByProductIds`), `product.mapper.ts`
  (`toVendorProductSummary` nhận tham số thứ ba, mặc định `null`), `products.response.ts`
  (`VendorProductSummarySchema.primaryImage`), `vendor-products.service.ts` (`listProducts`),
  `packages/api-contract/{openapi.json,src/generated.ts}` sinh lại bằng `just contract`,
  `features/vendor-catalog/{types.ts,normalize.ts}` (`VendorProductThumbnail`, `toThumbnail`).
- Blast radius: `toVendorProductSummary` chỉ có một người gọi (`vendor-products.service.ts`), và
  tham số mới có giá trị mặc định nên chữ ký cũ vẫn hợp lệ.
- Có đổi hợp đồng API / schema không: **có** — thêm một trường, không sửa và không bỏ trường nào,
  nên client cũ không gãy. Không có migration cơ sở dữ liệu.

## Lệch Figma

| Figma               | Dùng thay                       | Vì sao                                                     |
| :------------------ | :------------------------------ | :--------------------------------------------------------- |
| Ảnh thật ở mọi dòng | Ô vuông giữ chỗ khi chưa có ảnh | Sản phẩm chưa tải ảnh là trạng thái thật của gian hàng     |
| Thumbnail bo 6px    | `rounded-control`               | Bán kính khai bằng vai trò, không bằng số đo (rule 11 §A2) |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không chạm
- [x] `docs/ai/decisions/README.md`
