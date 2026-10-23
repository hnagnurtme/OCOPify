---
id: DR-0034
title: 'Chi tiết sản phẩm trả thêm `certifications[].documentUrl` — link công khai nếu tệp là PUBLIC, link ký sống 10 phút nếu là PRIVATE — để màn sửa và panel chi tiết hiện được bản chụp quyết định'
status: Đã chốt
date: 2026-10-23
lane: contract
author: Implementer / Opus 5
scope: apps/api/src/modules/products/{product-detail.reader.ts,product.mapper.ts,products.response.ts}, packages/api-contract/**, apps/web/src/features/vendor-catalog/{types.ts,normalize.ts,components/certification-card.tsx}
---

## Bối cảnh

Figma `737:30025` vẽ khối chứng nhận gồm bốn ô chỉ đọc và một dải tệp đính kèm. Người chủ phiên yêu
cầu khối này đẹp hơn Figma và **có cả ảnh**. `AdminProductDetailResponseDto` chỉ mang
`documentAssetId`, không mang đường dẫn, nên bề mặt không có gì để hiển thị: id của một asset không
mở được thành hình.

## Quyết định

`certifications[]` của chi tiết sản phẩm mang thêm `documentUrl: string | null`.
`readProductDetail` đọc `media_assets` của tất cả chứng nhận trong **một** truy vấn `inArray`, rồi
với mỗi tệp: `PUBLIC` lấy `getPublicUrl`, `PRIVATE` lấy `generateSignedDownloadUrl` sống **600
giây**. Không có asset thì `null`.

Bề mặt dựng `CertificationCard`: bản chụp đứng trước ở kích thước đọc được con dấu, bốn ô thông tin
nằm bên cạnh, cùng huy hiệu hạng sao, hiệu lực và trạng thái xác thực. Thẻ này dùng chung cho màn
sửa sản phẩm và panel chi tiết, và sắp chứng nhận đang hiệu lực lên đầu.

## Vì sao

- **Link ký, không phải link vĩnh viễn.** DR-0023 đặt bản chụp quyết định trong bucket private.
  Mười phút là đúng vòng đời DR-0022 đã chọn cho tài liệu hồ sơ HTX, nên hai màn không có hai luật.
- **Mint theo từng lần đọc, không lưu.** Thu hồi asset là thu hồi quyền truy cập ở request kế tiếp;
  một URL lưu trong cơ sở dữ liệu thì sống lâu hơn cái quyền sinh ra nó.
- **Một truy vấn cho cả danh sách.** Một sản phẩm có thể mang nhiều chứng nhận (đương nhiệm và các
  bản đã bị thay thế); gọi `findAssetById` cho từng cái là N+1 trên một màn chi tiết.
- **Đuôi tệp không quyết định được đó có phải ảnh không.** URL ký luôn kèm query và thường không có
  đuôi, nên thẻ vẽ ảnh trước và chỉ rơi về ô tệp khi `onError`; riêng `.pdf` thì nhận ra ngay.

## Phương án đã loại và vì sao

| Phương án                                         | Vì sao loại                                                           |
| :------------------------------------------------ | :-------------------------------------------------------------------- |
| Trả `documentUrl` công khai cho mọi tệp           | Bản chụp quyết định nằm trong bucket private (DR-0023)                |
| Thêm một endpoint riêng `GET .../certificate-url` | Một vòng request nữa cho một trường mà chi tiết đã phải đọc           |
| Lưu URL ký vào cột trong cơ sở dữ liệu            | URL sống lâu hơn quyền; thu hồi asset không thu hồi được link đã phát |
| Gọi `findAssetById` cho từng chứng nhận           | N+1 trên màn chi tiết                                                 |
| Đoán ảnh/PDF bằng đuôi tệp                        | URL ký thường không có đuôi, nên mọi bản chụp sẽ hiện thành ô tệp     |

## Phạm vi ảnh hưởng

- `product-detail.reader.ts` đọc `media_assets` và dựng map `certificationId → url`;
  `toAdminProductDetail` nhận map đó làm tham số thứ tám, mặc định rỗng.
- `products.response.ts`: `AdminProductCertificationSchema.documentUrl`. Chạy lại `just contract`.
- Web: `VendorProductCertification.documentUrl`, `toCertification` chuẩn hoá, `CertificationCard`
  mới dùng ở cả màn sửa lẫn panel chi tiết.
- Blast radius: chi tiết sản phẩm phục vụ cả bề mặt sàn (`/admin/products`) và bề mặt gian hàng —
  cả hai nhận thêm một trường, không trường nào bị sửa hay bỏ.
- Có đổi hợp đồng API / schema không: **có** — thêm một trường, không migration.

## Lệch Figma

| Figma                            | Dùng thay                                  | Vì sao                                                                         |
| :------------------------------- | :----------------------------------------- | :----------------------------------------------------------------------------- |
| Dải tệp một dòng, nút `Thay đổi` | Thẻ có bản chụp lớn, không có nút thay đổi | Gian hàng không tự khai chứng nhận (DR-0012 Q18); ảnh là thứ người bán nhận ra |
| Một chứng nhận duy nhất          | Danh sách, bản đương nhiệm đứng đầu        | Sản phẩm giữ cả bản đã bị thay thế — đó là hồ sơ khi bị hậu kiểm               |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không chạm
- [x] `docs/ai/decisions/README.md`
