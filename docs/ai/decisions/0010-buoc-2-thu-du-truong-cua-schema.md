---
id: DR-0010
title: Bước 2 của wizard thu đủ mọi trường `legalStepSchema` đòi; địa chỉ pháp lý cũng về hai cấp
status: Đã chốt
date: 2026-10-17
lane: contract + vendor
author: Solution Architecture / Opus 5
scope: packages/shared-types/src/domain/vendor-application.schema.ts, apps/api/drizzle/0018_*, apps/api/src/modules/vendor-applications/**, apps/web/src/features/vendor-onboarding/components/legal-step.tsx, apps/web/src/features/vendor-onboarding/pages/use-apply-form.ts
---

## Bối cảnh

Bộ E2E của [DR-0009](0009-e2e-smoke-chan-api-o-tang-mang.md) chặn ở kịch bản 3 và 4 với cùng
một hiện tượng: bấm `Nộp hồ sơ` thì mở dialog "Hồ sơ còn thiếu 1 mục — Khai báo Pháp lý &
Đại diện", kể cả khi mọi trường trên màn hình đã có giá trị.

Nguyên nhân không nằm ở test. `legalStepSchema` pick **mười** trường từ schema dùng chung
(`wizard.schema.ts:17`): `entityType`, `legalName`, `taxId`, `hotline`, `legalRepName`,
`legalRepCccd`, `addressProvince`, `addressDistrict`, `addressWard`, `addressDetail`. Form của
bước 2 (`LegalStepValues`, `legal-step.tsx:10`) chỉ giữ **năm**: không có `hotline` và không có
bốn trường địa chỉ pháp lý.

Nên `legalStepSchema.safeParse(legal)` **không bao giờ** thành công:

- `missingEntries()` (`use-apply-form.ts:337`) luôn báo bước 2 còn thiếu, nên dialog luôn mở
  và `submit` không bao giờ được gọi.
- `persist()` (`use-apply-form.ts:230`) thoát sớm khi parse thất bại, nên bước 2 **không lưu
  được gì** lên server.

Nói cách khác: không hồ sơ nào nộp được qua giao diện, và mục Gate 2 "wizard chạy hết 4 bước
trên dữ liệu thật" chưa từng đúng. `apps/web/test/step-fields.test.ts` không bắt được vì nó so
hai **danh sách tên trường** với nhau, không so với trường mà form thật thu.

## Quyết định

1. Form bước 2 thu đủ mười trường mà `legalStepSchema` đòi: thêm `hotline` và địa chỉ pháp lý.
   `plan/HANDOFF.md` §5 mục 1 đã chốt điều này từ trước — "bước 2 rộng hơn Figma" vì
   `getOrCreateDraft` cần `hotline` và địa chỉ pháp lý (cột NOT NULL) — chỉ là form chưa làm.
2. **Địa chỉ pháp lý cũng hai cấp.** Bỏ `addressDistrict` khỏi schema dùng chung và khỏi cột
   `vendor_applications.address_district`, đúng lý do của
   [DR-0002](0002-dia-chi-lay-hang-hai-cap.md): cấp huyện không còn trong bản đồ hành chính, và
   không có nguồn dữ liệu nào điền được nó. Migration `0018` của lane `contract`.
3. Hai địa chỉ dùng **cùng** cặp control: `Select` tỉnh/thành từ `GET /api/v1/provinces` và
   `Select` phường/xã từ `GET /api/v1/wards?provinceCode=`, phường khoá tới khi có tỉnh.
4. `hotline` nằm ở bước 2, và bước 4 **không** hỏi lại nó. `VENDOR_APPLICATION_STEPS` đã đặt
   `hotline` ở bước 2; `storefrontStepSchema` không pick nó.

## Vì sao

Đây là lỗi mà cả `just typecheck`, `just lint`, 148 test unit và 517 test integration đều
không thấy, vì mỗi tầng đúng một nửa: schema đòi mười trường, form thu năm, và không ai so hai
con số đó. Thứ bắt được nó là một trình duyệt thật bấm vào nút thật — đúng lý do năm kịch bản
smoke tồn tại.

Bỏ `address_district` thay vì để form gửi chuỗi rỗng: cột đang `notNull()` với thông điệp lỗi
"Quận/Huyện là bắt buộc", nên gửi rỗng là vừa sai luật vừa sai nghĩa. Và giữ một cấp hành chính
ở địa chỉ pháp lý trong khi đã bỏ nó ở địa chỉ lấy hàng là để hai địa chỉ của cùng một hồ sơ nói
hai mô hình khác nhau.

Dùng chung control cho hai địa chỉ: một hợp tác xã khai trụ sở rồi khai kho, và hai ô chọn tỉnh
trông khác nhau trên cùng một hồ sơ đọc như hai form bị dán lại.

## Phương án đã loại và vì sao

| Phương án                                              | Vì sao loại                                                                                                            |
| :----------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Cho `missingEntries` parse `legalStepSchema.partial()` | Che lỗi: hồ sơ nộp lên thiếu cột NOT NULL và backend trả 422, muộn hơn và khó đọc hơn                                  |
| Bỏ `hotline` và địa chỉ khỏi `legalStepSchema`         | Chúng là cột NOT NULL; `getOrCreateDraft` không tạo được draft mà thiếu chúng (HANDOFF §5 mục 1)                       |
| Đưa `hotline` + địa chỉ pháp lý sang bước 4            | Giấy ĐKKD mang tên, mã số thuế, địa chỉ trụ sở và số liên hệ — đọc một lượt, điền một lượt. Đã chốt ở HANDOFF §5 mục 1 |
| Giữ `address_district`, để form gửi `''`               | Cột `notNull` với luật `min(1)`; gửi rỗng là 422, và cấp huyện không còn tồn tại để điền                               |
| Sửa test E2E cho qua                                   | Lane `qa` không được nới test (`docs/ai/01-agent-roles.md` §6). Test đúng, sản phẩm sai                                |

## Phạm vi ảnh hưởng

- `packages/shared-types`: bỏ `addressDistrict` khỏi `createVendorApplicationSchema` và khỏi
  danh sách trường bước 2 của `VENDOR_APPLICATION_STEPS`.
- `apps/api`: cột, mapper, openapi, service, migration `0018`; `just contract` chạy lại.
- `apps/web`: `legal-step.tsx` thêm năm control, `use-apply-form.ts` mở rộng `LegalStepValues`
  và phần hydrate, `wizard.schema.ts` bỏ `addressDistrict` khỏi `.pick()`.
- Blast radius (`codegraph_explore`): `legalStepSchema` dùng ở `use-apply-form` (3 chỗ) và
  `step-fields.test.ts`; `addressDistrict` xuất hiện ở mapper, openapi, service, locale
  `compliance.json` và một test của `shared-types`.
- Có đổi hợp đồng API / schema không: **có**. `just contract` chạy lại, `openapi.json` và
  `generated.ts` commit kèm.

## Lệch Figma (nếu có)

| Figma                          | Dùng thay                         | Vì sao                                                           |
| :----------------------------- | :-------------------------------- | :--------------------------------------------------------------- |
| Hotline nằm ở bước 4           | Hotline ở bước 2                  | Cột NOT NULL, draft cần nó; đã chốt ở `plan/HANDOFF.md` §5 mục 1 |
| Địa chỉ trụ sở có ô Quận/Huyện | Tỉnh/Thành → Phường/Xã → chi tiết | Cấp huyện không còn trong bản đồ hành chính (DR-0002)            |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — §4j ghi lại lỗ hổng và vì sao test cũ không bắt được
- [x] `plan/HANDOFF.md` — §6 mục 6
- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào
