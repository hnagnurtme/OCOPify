---
id: DR-0023
title: Mỗi chứng nhận OCOP mang bản chụp quyết định; tài liệu hồ sơ HTX nằm trong bucket private
status: Đã chốt
date: 2026-10-22
lane: vendor
author: Trung Anh
scope: apps/web/src/features/vendor-onboarding/**, apps/api/src/modules/vendor-applications/vendor-applications.service.ts, apps/api/src/integrations/storage/r2-storage.service.ts, apps/api/src/integrations/storage/move-vendor-documents-private.ts
---

## Bối cảnh

Hai việc chủ sản phẩm giao ngày 2026-10-22:

- **Bản chụp Quyết định OCOP.** Figma `222:10687` vẽ trong mỗi chứng nhận ở bước 3 một ô "Bản chụp
  Quyết định OCOP". API đã có sẵn chỗ gắn: `documentFileId` trên `vendor_application_products`
  (khoá ngoại tới `vendor_application_documents`) và loại tài liệu `OCOP_CERTIFICATE`. Nhưng form
  `certification-step.tsx` chưa có ô này. `addProduct`/`updateProduct` cũng nhận `documentFileId`
  mà không kiểm tài liệu đó có thuộc đúng hồ sơ không.
- **Bucket.** DR-0022 ghi lại: tài liệu hồ sơ (CCCD, giấy phép) được ghi vào `R2_BUCKET_NAME`. Ở
  local đó là `ocopify-media-public`, và URL không ký vẫn đọc được object (HTTP 200).

## Quyết định

**Bản chụp quyết định.** Form chứng nhận có ô tải "Bản chụp Quyết định OCOP" (PDF, PNG, JPG, tối đa
10 MB). Tệp được tải lên như một tài liệu `OCOP_CERTIFICATE`, và id tài liệu đó đi vào
`documentFileId` khi lưu chứng nhận. Ở trình duyệt, ô này bắt buộc khi thêm chứng nhận mới. Thẻ
chứng nhận đã lưu hiện bản chụp (ảnh xem trước hoặc tên tệp PDF). Server từ chối `documentFileId`
nếu tài liệu không thuộc hồ sơ đang sửa, hoặc không phải loại `OCOP_CERTIFICATE`.

**Bucket.** Mọi object có key bắt đầu bằng `vendor-applications/` nằm trong bucket private
(`R2_MEDIA_PRIVATE_BUCKET_NAME`), ở cả bốn thao tác: ký URL upload, ký URL đọc, kiểm tồn tại, xoá.
Thiếu cấu hình bucket private, hoặc bucket private trùng tên bucket chung, thì thao tác báo lỗi;
không quay về bucket public. Script `move-vendor-documents-private` chuyển object cũ: mặc định chỉ
liệt kê, `--apply` mới chép rồi xoá bản ở bucket cũ.

## Vì sao

- Người thẩm định cần đối chiếu từng sản phẩm với quyết định công nhận của nó. Một tài liệu
  `OCOP_CERTIFICATE` chung cho cả hồ sơ không trả lời được quyết định nào ứng với sản phẩm nào khi
  hồ sơ khai mười sản phẩm.
- Bắt buộc ở trình duyệt, không bắt buộc ở server: các chứng nhận đã lưu trước thay đổi này không có
  bản chụp, và bắt buộc ở server sẽ làm hỏng chúng khi sửa. Có thể chặn ở `submit` sau khi dữ liệu
  cũ được bổ sung.
- Kiểm quyền sở hữu `documentFileId` ở server: thiếu nó, một hồ sơ có thể trỏ tới tài liệu của hồ
  sơ khác nếu biết id.
- Chọn bucket theo tiền tố key, vì tiền tố là thứ duy nhất đi cùng key qua cả bốn thao tác. Không
  cần thêm cột, không cần đổi interface `StorageProvider`.
- Báo lỗi khi thiếu bucket private: im lặng quay về bucket public chính là lỗi đang sửa.

## Phương án đã loại và vì sao

| Phương án                                                     | Vì sao loại                                                                            |
| :------------------------------------------------------------ | :------------------------------------------------------------------------------------- |
| Một tài liệu `OCOP_CERTIFICATE` cho cả hồ sơ                  | Không nối được quyết định với sản phẩm; cột `documentFileId` đã có sẵn để làm việc này |
| Bắt buộc `documentFileId` trong `addProductDeclarationSchema` | Đổi hợp đồng dùng chung (rule 12 §D2) và làm hỏng việc sửa chứng nhận cũ               |
| Đặt bucket private làm `R2_BUCKET_NAME`                       | Đổi bucket của mọi tính năng khác dùng bucket chung (avatar, ảnh sản phẩm)             |
| Thêm tham số `bucket` vào interface `StorageProvider`         | Mọi call site phải tự nhớ chọn bucket; quên một chỗ là quay lại lỗi cũ                 |
| Quay về bucket public khi thiếu cấu hình private              | Lỗi lộ dữ liệu xảy ra lại trong im lặng ở môi trường cấu hình thiếu                    |
| Đặt chính sách bucket public thành private                    | Bucket public còn chứa ảnh cần đọc công khai (ảnh sản phẩm, logo)                      |

## Phạm vi ảnh hưởng

- File chạm: `certification-step.tsx`, `use-apply-form.ts`, `vendor-apply-page.tsx`,
  `api/use-upload-document.ts`, locale `vendorOnboarding`; `vendor-applications.service.ts`,
  lỗi mới trong `errors/`; `r2-storage.service.ts`; script mới `src/integrations/storage/move-vendor-documents-private.ts`.
- Blast radius (từ `codegraph_explore`): `R2StorageService` có 2 caller (module storage) và test
  `r2-storage.service.spec.ts`; chỉ key `vendor-applications/` đổi bucket, các key khác giữ
  `R2_BUCKET_NAME`. `CertificateDraft` có 4 caller trong `use-apply-form.ts` và
  `certification-step.tsx`, test `vendor-onboarding-wizard.test.tsx`.
- Có đổi hợp đồng API / schema không: **không**. `documentFileId` đã có trong DTO; server chỉ thêm
  kiểm quyền sở hữu, trả `422` như các lỗi tài liệu khác.
- Triển khai: môi trường thật phải có `R2_MEDIA_PRIVATE_BUCKET_NAME` (bucket không đọc công khai,
  CORS cho phép PUT từ origin web) **trước** khi deploy, rồi chạy script với `--apply`.

## Lệch Figma

| Figma                                  | Dùng thay                               | Vì sao                                                                                                                   |
| :------------------------------------- | :-------------------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| Form chứng nhận không có nút lưu riêng | Giữ nút "Lưu chứng nhận" và "Huỷ"       | Mỗi chứng nhận là một row trên server (DR trong `certification-step.tsx`); lưu từng thẻ để mất kết nối không mất cả mười |
| "PDF, PNG, JPG tối đa 10MB"            | "PNG, JPG, WEBP hoặc PDF, tối đa 10 MB" | Câu gợi ý dùng chung của `DocumentSlot`, khớp danh sách server nhận (DR-0001)                                            |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md`
- [x] `plan/HANDOFF.md`
- [ ] `docs/ai/LANES.md`
- [x] Khác: `docs/ai/decisions/README.md`, DR-0022 (mục "Ngoài phạm vi")
