---
id: DR-0015
title: `ProvinceSummary` không trả `id`, nên không màn hình nào đặt được `originProvinceId` cho một sản phẩm mới
status: Đã chốt
date: 2026-10-17
lane: vendor-catalog (đề xuất) → contract (thi công)
author: UI Designer / Opus 5
scope: apps/api/src/modules/catalog/catalog.mapper.ts, apps/api/src/modules/catalog/catalog.response.ts, packages/api-contract/openapi.json, apps/web/src/features/vendor-catalog/**
---

## Bối cảnh

`CreateProductDto` đòi `originProvinceId` là một UUID và đòi nó **bắt buộc**
(`packages/api-contract/src/generated.ts:2541-2550`; `apps/api/src/modules/products/dto/create-product.dto.ts`).
`VendorProductsService.createProduct` chạy `validateReferences`, nên một UUID bịa ra bị từ chối.

Endpoint công khai duy nhất liệt kê tỉnh là `GET /api/v1/provinces`, và nó trả đúng ba trường:

```
ProvinceSummaryListResponseDto: { data: { code: string; name: string; regionCode: string }[] }
```

`packages/api-contract/src/generated.ts:1803-1809`. Nguồn của hình dạng đó là
`toProvinceSummary` tại `apps/api/src/modules/catalog/catalog.mapper.ts:104-110`, hàm này đọc
`ProvinceEntity` đầy đủ rồi **bỏ** `id`.

Hệ quả đo được: không có đường nào, từ bất kỳ bề mặt frontend nào, để biết `provinces.id` của một
tỉnh. `/api/v1/admin/categories` trả `id` cho ngành hàng nên trường `Ngành hàng` của form không
vướng; tỉnh thì vướng. Bề mặt gian hàng nhìn thấy `originProvince: { id, code, name }` trong chi
tiết một sản phẩm **đã tồn tại** (`AdminProductDetailResponseDto`), nên sửa thì biết giá trị cũ,
còn tạo mới thì không có gì để chọn.

Đây không phải vấn đề của riêng lane này: bất kỳ màn nào cho người dùng đặt `originProvinceId` hoặc
`UpdateVendorProfileDto.provinceId` (`generated.ts:3321-3330`) đều vướng đúng chỗ này.

## Quyết định

**`ProvinceSummary` trả thêm `id`.** `ProvinceSummarySchema` nhận `id: z.string().uuid()` và
`toProvinceSummary` trả `prov.id`. Một trường, trên một endpoint công khai đã trả `code`, `name`
và `regionCode` cho cùng dòng dữ liệu đó.

**Đã thi công ngày 2026-10-17 ở lane `contract`**, sau khi người chủ phiên chốt đề xuất này;
`just contract` đã chạy và `packages/api-contract/src/generated.ts:1803-1811` nay khai
`{ id, code, name, regionCode }`.

Phía `vendor-catalog`, trường `Tỉnh xuất xứ` vì thế là một `Select` thật, cùng khuôn với
`Ngành hàng`: option lấy từ `GET /api/v1/provinces`, `value` là `id`, nhãn là `name`. Nó bị khoá
cùng ba trường kia khi sản phẩm đang `PUBLISHED` (DR-0012 Q9) và bị loại khỏi payload lúc đó, chứ
không bị khoá vì thiếu dữ liệu nữa. Giải pháp tạm thời từng ghi ở đây — khu vực chỉ đọc cộng một
`Alert` chặn nút tạo — **đã gỡ**: nó bảo người dùng đi vòng qua một bề mặt họ không có.

## Vì sao

Không có phương án nào khác đúng. Ba đường đã cân nhắc đều sai:

Đoán `id` từ `code` là không được — `provinces.id` là `uuid` sinh ngẫu nhiên, không dẫn xuất từ
`code`. Để người dùng gõ thẳng một UUID là một trường không ai điền được. Và hard-code một bảng
tra `code → id` trong bundle web là chép dữ liệu của một bảng DB vào tài sản tĩnh, thứ sẽ sai ngay
lần seed tiếp theo — đúng loại nợ mà [DR-0003](0003-danh-muc-ngan-hang-nhan-tien.md) đã trả một
lần cho danh mục ngân hàng.

Vì sao không im lặng dựng một `Select` rỗng: một control không có lựa chọn nào trông như lỗi mạng.
Câu giải thích tốn một dòng và tiết kiệm một lần báo bug.

## Phương án đã loại và vì sao

| Phương án                                                        | Vì sao loại                                                                      |
| :--------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| Đổi `CreateProductDto.originProvinceId` sang nhận `provinceCode` | Đổi hợp đồng rộng hơn: cột DB là FK uuid, và 15 endpoint admin đang gửi uuid     |
| Bảng tra `code → id` hard-code trong `apps/web`                  | Chép dữ liệu DB vào bundle; sai từ lần seed sau. Đã trả nợ này một lần ở DR-0003 |
| Cho người dùng gõ UUID                                           | Một trường không ai điền được                                                    |
| Dựng `Select` rỗng, không giải thích                             | Trông như lỗi mạng; rule 11 §F3 đòi lỗi nói việc cần làm                         |
| Lane `vendor-catalog` tự sửa `catalog.mapper.ts`                 | `apps/api/**` ngoài cột `Sở hữu` của lane (rule 12 §E1), và đổi field API là §D2 |

## Phạm vi ảnh hưởng

- File chạm **nếu được chốt**: `apps/api/src/modules/catalog/catalog.mapper.ts:104-110`,
  schema tương ứng trong `catalog.response.ts`, `packages/api-contract/openapi.json` +
  `generated.ts` (qua `just contract`), và `apps/web/src/features/vendor-catalog/` — tất cả đã làm.
- Blast radius hôm nay của `toProvinceSummary`: `CatalogService.getPublicProvinces`
  (`catalog.service.ts:66-70`) → `CatalogController.getProvinces` (`catalog.controller.ts:48`);
  phía web là `useProvinceOptions` (`features/vendor-onboarding/api/use-reference-data.ts`) và
  `features/home`. Thêm một trường là thay đổi **cộng thêm**: không call site nào đang đọc `id`,
  nên không call site nào vỡ.
- Có đổi hợp đồng API / schema không: **có**. DR này được viết ở trạng thái `Đề xuất` đúng theo
  rule 12 §D2, và chuyển sang `Đã chốt` khi người chủ phiên duyệt và lane `contract` thi công
  trong cùng ngày.

## Lệch Figma (nếu có)

| Figma                                                | Dùng thay                                    | Vì sao                                                                                        |
| :--------------------------------------------------- | :------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| Figma `497:41555` không vẽ trường `Tỉnh xuất xứ` nào | Một `Select` tỉnh, đặt ngay sau `Ngành hàng` | Trường đến từ `CreateProductDto` và là bắt buộc; một form không có nó không tạo được sản phẩm |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md`
- [ ] `plan/HANDOFF.md`
- [x] `docs/ai/LANES.md` — Q20 trong §3, trạng thái `Đã chốt`
- [x] Khác: [DR-0014](0014-be-mat-quan-san-pham-cua-gian-hang.md) trỏ về DR này
