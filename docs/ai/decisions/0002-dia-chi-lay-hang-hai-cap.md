---
id: DR-0002
title: Địa chỉ lấy hàng dùng hai cấp (Tỉnh/Thành → Phường/Xã), bỏ cấp Quận/Huyện
status: Đã chốt
date: 2026-10-17
lane: contract
author: Solution Architecture / Opus 5
scope: packages/shared-types/src/domain/vendor-application.schema.ts, apps/api/src/core/database/schema/vendor-applications.ts, apps/api/src/core/database/schema/ (bảng wards mới), apps/web/src/features/vendor-onboarding/schemas/wizard.schema.ts
---

## Bối cảnh

Lane `contract` nhận việc "endpoint công khai cho provinces / districts / wards / banks"
(`plan/HANDOFF.md` §6 mục 3). Khảo sát bằng `codegraph_explore` cho thấy ba điều mà cả plan
và HANDOFF chưa ghi:

1. Endpoint provinces **đã có và đã chạy**: `GET /api/v1/provinces` tại
   `apps/api/src/modules/catalog/catalog.controller.ts:40`, `@Public()`, đi qua
   `TransactionManager.runAsPublic` (`catalog.service.ts:62`), có lọc `regionCode`
   (`dto/query-provinces.dto.ts:4`). Frontend đã tiêu thụ nó tại
   `apps/web/src/features/vendor-onboarding/api/use-reference-data.ts:28`. `TODO(provinces)`
   không còn tồn tại trong `use-apply-form.ts`.
2. **Không có bảng `districts`, không có bảng `wards`** trong
   `apps/api/src/core/database/schema/`, và `grep` trên toàn `apps/api/src` không có một
   tham chiếu nào tới `districts`.
3. Seed master data nạp **34 tỉnh thành** (`PROVINCES_34`, `seed-master-data.ts:53`), tức
   bản đồ hành chính sau sáp nhập 2025 — mô hình hai cấp, cấp huyện đã bỏ. Nhưng
   `vendor_applications` vẫn giữ cột `pickup_address_district`
   (`schema/vendor-applications.ts:42`) và `createVendorApplicationSchema` vẫn khai
   `pickupAddressDistrict` (`vendor-application.schema.ts:104`).

Hệ quả đã hiện trong code: `storefrontStepSchema` pick `pickupAddressDistrict`
(`wizard.schema.ts:35`), nên nó nằm trong `STOREFRONT_STEP_FIELDS`, trong khi form không
bao giờ thu nó — `StorefrontStepValues` (`storefront-step.tsx:14`) và `EMPTY_STOREFRONT`
(`use-apply-form.ts:38`) chỉ có province, ward, detail. Field này đi vào danh sách field mà
`RevisionModal` cho admin tích "cần bổ sung", và ứng viên sẽ không thấy nó sáng lên ở bước
nào cả — đúng cái lỗi `plan/01-plan.md` §5.5 cảnh báo.

## Quyết định

Địa chỉ lấy hàng gồm **ba trường**: `pickupAddressProvince`, `pickupAddressWard`,
`pickupAddressDetail`. Cột `pickup_address_district` và field `pickupAddressDistrict` bị
loại khỏi schema dùng chung, khỏi `storefrontStepSchema` và khỏi bảng
`vendor_applications` bằng một migration của lane `contract`.

Dữ liệu phường/xã lấy từ một bảng `wards` mới (`code`, `name`, `province_id`, `is_active`),
nạp bằng `db:seed-master` cùng nguồn với `PROVINCES_34`, và lộ ra bằng
`GET /api/v1/wards?provinceCode=<code>` trong module `catalog`, `@Public()` +
`runAsPublic`, cùng khuôn với endpoint provinces.

**Đã chốt ngày 2026-10-17** bởi người giữ sản phẩm, sau khi DR này được đọc ở trạng thái
`Đề xuất`. Đã thi công: migration `0015_loose_pestilence.sql` (bảng `wards`, RLS, trigger
`updated_at`, thu hồi quyền DELETE của vai runtime) và `0016_minor_kat_farrell.sql` (bỏ cột
`pickup_address_district`).

Một điều phát hiện khi thi công, không có trong đề xuất: **dữ liệu phường/xã không nằm cùng
nguồn với `PROVINCES_34`.** Hằng số trong `seed-master-data.ts` chỉ có vùng miền và tỉnh
thành. Khoảng 3.300 phường/xã phải đến từ một dataset bên ngoài, nên seed đọc từ
`OCOP_WARDS_DATASET` (mặc định `apps/api/data/wards.json`); không có file thì bảng `wards`
rỗng và `GET /api/v1/wards` trả `[]`. Tự bịa tên phường/xã là đặt nhãn giao hàng vào một chỗ
không tồn tại, nên bảng rỗng là lựa chọn đúng — nó nhìn thấy được, một cái tên sai thì không.

## Vì sao

Hai cấp là mô hình hành chính đang có hiệu lực, và seed của chính repo này đã chọn nó: 34
tỉnh thành chỉ tồn tại sau khi cấp huyện bị bỏ. Giữ một cột huyện trong khi danh mục tỉnh
đã là bản mới nghĩa là không có nguồn dữ liệu nào điền được cột đó — không bảng `districts`,
không seed, không endpoint.

Và cột ấy không trung tính. Nó đang nằm trong danh sách field của bước 4, nên admin tích
được một field mà ứng viên không bao giờ nhìn thấy; hồ sơ sẽ bị trả về `NEED_INFO` với một
yêu cầu không thể làm xong.

Comment hiện tại ở `vendor-applications.ts:36` nói "the shipping rate is computed from
province and district". Nếu tích hợp vận chuyển thật sự cần cấp huyện thì quyết định này
sai, và đó chính là lý do DR này chờ người chốt chứ không tự thi hành.

## Phương án đã loại và vì sao

| Phương án                                                    | Vì sao loại                                                                                                                                                 |
| :----------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ cột huyện, dựng thêm bảng `districts` và endpoint của nó | Phải nạp một cây hành chính đã bị bỏ, và phải chọn nó khớp với 34 tỉnh mới bằng cách nào — không có nguồn chính thức cho tổ hợp đó                          |
| Giữ cột huyện, để trống vĩnh viễn                            | Đã sinh ra lỗi đang có: field nằm trong `STOREFRONT_STEP_FIELDS` nhưng không có control nào, nên admin yêu cầu bổ sung được một thứ ứng viên không sửa được |
| Bỏ cột huyện nhưng để phường/xã là text tự do, không có bảng | Mất khả năng kiểm tổ hợp tỉnh–phường; ứng viên gõ sai tên phường thì nhãn giao hàng sai và không ai phát hiện trước khi shipper tới                         |
| Chỉ xoá `pickupAddressDistrict` khỏi `storefrontStepSchema`  | Che lỗi ở tầng form mà vẫn để cột và luật ở tầng dưới. Lần tới ai đọc schema sẽ dựng lại control cho nó                                                     |

## Phạm vi ảnh hưởng

- File chạm (nếu được chốt): `packages/shared-types/src/domain/vendor-application.schema.ts`,
  `apps/api/src/core/database/schema/vendor-applications.ts`,
  `apps/api/src/core/database/schema/wards.ts` (mới), `apps/api/src/core/database/schema/index.ts`,
  `apps/api/src/core/database/seed-master-data.ts`, `apps/api/src/modules/catalog/**`,
  một migration mới trong `apps/api/drizzle/`, và `apps/web/src/features/vendor-onboarding/schemas/wizard.schema.ts`.
- File cuối cùng thuộc lane `vendor`, không thuộc lane `contract` — lane `contract` ghi vào
  `docs/ai/LANES.md` cột "Chặn bởi" và không sửa (rule 12 §E1).
- Blast radius (`codegraph_explore`): `provinces` có 16 call site, `Province` 7; bảng `wards`
  là bảng mới nên blast radius bằng không. `createVendorApplicationSchema` là nguồn luật cho
  cả `apps/api/.../dto/` và `storefrontStepSchema`, nên đổi nó là đổi cả bốn chỗ validate mà
  `plan/01-plan.md` §6 liệt kê.
- Có đổi hợp đồng API / schema không: **có**. Đã chạy `pnpm --filter @repo/shared-types build`
  rồi `just contract`; `openapi.json` và `generated.ts` commit kèm.
- Đã chạm `apps/web/src/features/vendor-onboarding/schemas/wizard.schema.ts` (hai dòng trong
  `.pick()`) và hai file locale `compliance.json`, tuy chúng thuộc lane `vendor` và lane
  `admin`. Lý do và phạm vi: `docs/ai/LANES.md` §4e. Cả hai lane đều chưa bắt đầu, nên không
  có nguy cơ conflict; bỏ hai dòng đó thì nhánh này typecheck đỏ.

## Lệch Figma (nếu có)

| Figma                                                                        | Dùng thay                                 | Vì sao                                                                                                  |
| :--------------------------------------------------------------------------- | :---------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| Bước 4 có đủ bốn cấp: Tỉnh/Thành · Quận/Huyện · Phường/Xã · Địa chỉ chi tiết | Ba cấp: Tỉnh/Thành · Phường/Xã · Chi tiết | Cấp huyện không còn trong bản đồ hành chính mà seed của repo dùng; `plan/01-plan.md` §2.8 viết trước đó |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không liên quan
- [x] `plan/HANDOFF.md` — §1 và §6 đã cập nhật
- [x] `docs/ai/LANES.md` — thêm câu hỏi mở §3 và cập nhật dòng lane `contract`
- [x] Khác: `plan/01-plan.md` §2.8, §4 và §5.2 bước 4 đã sửa theo
