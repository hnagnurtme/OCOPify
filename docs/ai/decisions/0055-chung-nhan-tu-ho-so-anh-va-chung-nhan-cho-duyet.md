---
id: DR-0055
title: 'Duyệt hồ sơ HTX chuyển mỗi sản phẩm sơ bộ thành một sản phẩm `DRAFT` cộng một chứng nhận `VERIFIED`; gian hàng tự tải ảnh và tự khai chứng nhận, cả hai vào hàng chờ sàn duyệt'
status: Đã chốt
date: 2026-11-06
lane: contract + api-catalog + api-onboarding + api-compliance + web-vendor-catalog + web-admin-products + web-compliance
author: Solution Architect / Opus 5.5
scope: apps/api/src/modules/vendor-applications/**, apps/api/src/modules/products/**, apps/api/src/modules/media/**, apps/api/src/integrations/storage/**, apps/api/drizzle/0048_*.sql, apps/web/src/features/{vendor-catalog,admin-products,compliance-review}/**, locales/{vi,en}/{vendorCatalog,adminProducts,complianceReview}.json
---

## Bối cảnh

`/vendor/certifications` luôn trống với mọi gian hàng mở qua hồ sơ đăng ký. Tab mặc định của trang đọc `product_certifications` (DR-0054), nhưng `acceptApplication` (`apps/api/src/modules/vendor-applications/vendor-application-review.service.ts:230-399`) chỉ ghi `vendors`, `vendor_memberships` và `vendor_payout_accounts`. Các dòng `vendor_application_products` (tên sản phẩm, số sao, số quyết định, cơ quan cấp, ngày cấp, hạn, tệp quyết định trỏ `vendor_application_documents` trong bucket private) dừng lại trong hồ sơ và không bao giờ đến được bảng mà gian hàng đọc. Một HTX chỉ được mở gian hàng khi hồ sơ có ít nhất một chứng nhận OCOP còn hiệu lực (`vendor-applications.service.ts:385-388`), nên một trang chứng nhận trống là dữ liệu sai, không phải trạng thái rỗng hợp lệ.

Cùng lúc, trang sửa sản phẩm của gian hàng in hai thông báo "liên hệ quản trị sàn" thay cho chức năng thật: `form.imagesReadOnly` (`locales/vi/vendorCatalog.json:168`, `:245`) và `certification.readOnly` (`:132`), hiện ở `apps/web/src/features/vendor-catalog/components/product-form-sections.tsx:206` và `:225`.

Người chủ phiên đã chốt bốn hướng xử lý ngày 2026-11-06. DR này ghi bốn quyết định đó, những gì đọc code buộc phải quyết thêm để thi hành được, và bảy câu hỏi nhỏ còn mở (Q63–Q69).

## Sự kiện đã kiểm trong code

| Điều cần biết                                      | Thực tế                                                                                                                                                                                                                                                        | Nguồn                                                                                    |
| :------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `products` bắt buộc gì                             | `category_id`, `origin_province_id`, `slug` duy nhất theo regex kebab; không bắt buộc biến thể                                                                                                                                                                 | `schema/products.ts:60-70`, `:118`                                                       |
| `product_certifications` bắt buộc gì               | `product_id` + `vendor_id` (FK ghép), `document_asset_id` NOT NULL trỏ `media_assets`; số quyết định và cơ quan cấp không rỗng; `VERIFIED` đòi `verified_by_user_id` và `verified_at`; `is_current` chỉ khi `VERIFIED`; mỗi sản phẩm tối đa một dòng hiện hành | `schema/product-certifications.ts:72-151`                                                |
| Hồ sơ có thể chứa dòng thiếu gì                    | Số quyết định và cơ quan cấp được lưu là chuỗi rỗng khi bỏ trống; `document_file_id` nullable; hạn có thể đã qua lúc duyệt                                                                                                                                     | `vendor-applications.service.ts:280-281`, `schema/vendor-application-products.ts:21`     |
| Tỉnh của hồ sơ là gì                               | `address_province` là **tên** tỉnh (ô chọn dùng `value: province.name`), không phải mã hay id                                                                                                                                                                  | `apps/web/src/features/vendor-onboarding/api/use-reference-data.ts:46`                   |
| Danh mục "Chưa phân loại"                          | **Không tồn tại.** Seed chỉ nạp cây danh mục OCOP hai cấp                                                                                                                                                                                                      | `seed-master-data.ts:630-680`                                                            |
| Trigger chặn trạng thái sản phẩm                   | `trg_products_vendor_status_guard` chỉ chạy khi `app.access_mode = 'vendor'`; `acceptApplication` chạy `runAsAdmin` nên không bị chặn                                                                                                                          | `drizzle/0034_product_rejection.sql:54-60`                                               |
| Điều kiện công khai sản phẩm (DR-0035)             | Vẫn là hàm `catalog_product_is_public`; DR-0035 chưa thi hành. Hàm đòi `PUBLISHED`, gian hàng `READY_FOR_SALE`, danh mục công khai, biến thể mặc định có giá, chứng nhận hiện hành trong hạn, và ít nhất một ảnh `PUBLIC` + `PUBLISHED`                        | `drizzle/0006_storefront_access.sql:39-58`                                               |
| Bucket của tệp hồ sơ và tệp chứng nhận             | Cả `vendor-applications/` và `vendor-certifications/` đều đi bucket private                                                                                                                                                                                    | `integrations/storage/r2-storage.service.ts:43`, `:51`, `:132-135`                       |
| `StorageProvider` có sao chép object không         | **Không.** Chỉ có trong script một lần `move-vendor-documents-private.ts`                                                                                                                                                                                      | `integrations/storage/storage.interface.ts:24-33`                                        |
| Ảnh sản phẩm do gian hàng tải                      | Xác nhận xong là `PUBLIC` + `PUBLISHED` ngay (DR-0025 Q27)                                                                                                                                                                                                     | `media/vendor-media.service.ts:111`, `:162`                                              |
| Gian hàng gắn ảnh vào sản phẩm                     | **Không có endpoint.** Chỉ có `PUT admin/products/:id/images`, đòi mọi ảnh đã công khai                                                                                                                                                                        | `admin-products.controller.ts:162`, `products.service.ts:484`                            |
| Gian hàng khai chứng nhận mới                      | **Không có endpoint.** Chỉ có `renewal` và `resubmission` (DR-0054)                                                                                                                                                                                            | `vendor-products.controller.ts:201-227`                                                  |
| Hàng chờ chứng nhận của sàn                        | `compliance/renewals` chỉ lấy dòng mở **có** chứng nhận trước nó; một khai mới cho sản phẩm chưa có chứng nhận hiện hành không bao giờ hiện                                                                                                                    | `vendor-applications/compliance-renewals.repository.ts:78-99`                            |
| Sàn xác minh chứng nhận gian hàng tự nộp           | **Hỏng.** `verifyCertification` đòi tài liệu `PRIVATE` + `VERIFIED`, nhưng tệp gian hàng tải ở lại `PENDING` sau khi xác nhận, và không đường nào nâng nó lên. Ảnh hưởng cả bản gia hạn của DR-0054                                                            | `products/product-certification.service.ts:110`, `media/vendor-media.service.ts:139-150` |
| RLS ghi `product_certifications` ở chế độ `vendor` | Chỉ kiểm `vendor_id`. Không trigger nào chặn gian hàng tự ghi `status = 'VERIFIED'`, `is_current = true`                                                                                                                                                       | `drizzle/0019_slimy_clea.sql:84-97`; danh sách trigger không có guard cho bảng này       |
| RLS ghi `product_images` ở chế độ `vendor`         | Chỉ kiểm sản phẩm thuộc gian hàng; **không** kiểm ảnh thuộc gian hàng. Gian hàng gắn được ảnh công khai của gian hàng khác                                                                                                                                     | `drizzle/0019_slimy_clea.sql:66-81`                                                      |
| Màn kiểm duyệt sản phẩm của sàn có chỗ duyệt ảnh   | **Không.** Trang chi tiết admin không có hành động nào trên ảnh                                                                                                                                                                                                | `apps/web/src/features/admin-products/pages/admin-product-detail-page.tsx`               |

## Quyết định

### 1. Duyệt hồ sơ chuyển sản phẩm sơ bộ thành sản phẩm và chứng nhận (Đã chốt)

Trong **cùng** transaction `runAsAdmin` của `acceptApplication`, sau khi tạo gian hàng và membership, mỗi dòng `vendor_application_products` sinh ra:

- Một dòng `products` ở `DRAFT`: `name` = `productName`; `slug` = slug của tên cộng sáu ký tự hex ngẫu nhiên, để không phải dò trùng; `origin_province_id` = id của dòng `provinces` có `name` bằng `address_province` của hồ sơ; `category_id` = danh mục tạm "Chưa phân loại".
- Một dòng `media_assets` thuộc gian hàng mới: `visibility = 'PRIVATE'`, `status = 'VERIFIED'`, `vendor_id` = gian hàng mới, `created_by_user_id` = người nộp hồ sơ, `storage_key` = `vendor-certifications/<vendorId>/<uuid>.<ext>` (tiền tố của DR-0025/DR-0026, bucket private của DR-0023). Object được **sao chép** từ khoá `vendor-applications/...` của tệp quyết định, không dùng chung khoá.
- Một dòng `product_certifications`: `status = 'VERIFIED'`, `is_current = true`, `verified_by_user_id` = admin đang duyệt, `verified_at` = thời điểm duyệt, các trường còn lại chép từ dòng hồ sơ.
- Một sự kiện `APPLICATION_PRODUCTS_SEEDED` trong `vendor_application_events`, payload là bảng ánh xạ `applicationProductId → productId, certificationId`. Script backfill dùng chính sự kiện này để biết hồ sơ nào đã chuyển.

Danh mục "Chưa phân loại" được tạo bằng migration dữ liệu (`slug = 'chua-phan-loai'`, `is_active = false`, `ON CONFLICT (slug) DO NOTHING`). `is_active = false` là cố ý: `catalog_category_is_public` trả `false`, nên một sản phẩm còn ở danh mục tạm không bao giờ lên Storefront, và ô chọn danh mục của gian hàng (chỉ liệt kê danh mục hoạt động) buộc họ chọn danh mục thật trước khi lưu.

Sao chép object là I/O mạng, không nằm trong transaction Postgres. Thứ tự: đọc hồ sơ và kiểm điều kiện, sao chép mọi tệp, rồi mới ghi DB. Nếu transaction rollback, service xoá các bản sao vừa tạo theo kiểu best-effort; bản sao mồ côi trong bucket private không lộ dữ liệu và không làm sai DB.

Hàm tạo sản phẩm + tài liệu + chứng nhận nằm ở `modules/products` (một provider mới, `ApplicationProductSeeder`, nhận `tx` của người gọi), được `ProductsModule` export; `VendorApplicationsModule` import nó. Lý do: luật về `products` và `product_certifications` (slug, FK ghép, CHECK) thuộc module sản phẩm; module hồ sơ không nên viết lại chúng.

**Backfill** cho gian hàng đã duyệt trước đây: một script TypeScript, không phải migration SQL, vì phải sao chép object trong R2. Script theo mẫu `storage:move-vendor-docs`: mặc định chỉ liệt kê, `--apply` mới ghi; chạy lại an toàn nhờ sự kiện `APPLICATION_PRODUCTS_SEEDED`; dùng lại đúng `ApplicationProductSeeder` để hai đường cho cùng một kết quả. Dòng nào không chuyển được (thiếu trường, tỉnh không khớp — xem Q63, Q64) bị bỏ qua và in ra báo cáo, không làm dừng cả lượt.

### 2. Gian hàng tự tải ảnh sản phẩm, ảnh chờ sàn duyệt (Đã chốt)

Quyết định này **thay DR-0025 Q27 cho riêng mục đích `PRODUCT_IMAGE`**. Logo và ảnh bìa giữ nguyên: lên thẳng.

- `media_assets` không có cột mục đích, và hôm nay logo, ảnh bìa, ảnh sản phẩm cùng khoá `media/staging/<uuid>` (`vendor-media.service.ts:88-90`). Ảnh sản phẩm đổi sang khoá `media/staging/products/<uuid>` lúc tạo upload; tiền tố đó vẫn thoả điều kiện của `finalizeMediaUpload` (`r2-storage.service.ts:185`) và là thứ duy nhất `confirmUpload` cần để biết đây là ảnh sản phẩm. Không đổi schema.
- `POST vendor/media/:id/confirmation` với ảnh sản phẩm vẫn giải mã, bỏ EXIF và chuẩn hoá ảnh như cũ (khoá chuyển khỏi `media/staging/`, có `width`/`height`), nhưng để `status = 'PENDING'` thay vì `PUBLISHED`. `visibility` giữ `PUBLIC` như hiện nay.
- Endpoint mới cho gian hàng: `POST vendor/products/:id/images` (`{ assetId, altText? }`, gắn vào cuối), `DELETE vendor/product-images/:id`, `PUT vendor/products/:id/image-order` (`{ imageIds }`). Chỉ gắn được asset của chính gian hàng, đang `PENDING` và đã chuẩn hoá (`width` khác NULL). Điều kiện `PENDING` loại luôn logo và ảnh bìa, vốn đã `PUBLISHED` từ lúc xác nhận, nên không ai gắn được một ảnh chưa qua duyệt sản phẩm bằng cách tải nó lên dưới mục đích khác. Không cho xoá ảnh `PUBLISHED` cuối cùng của một sản phẩm `PUBLISHED`, vì làm vậy là gỡ sản phẩm khỏi Storefront bằng đường vòng.
- Endpoint mới cho sàn: `GET admin/product-images?status=PENDING` (hàng chờ, có tên sản phẩm và gian hàng), `POST admin/product-images/:id/approval` (asset → `PUBLISHED`), `POST admin/product-images/:id/rejection` (asset → `REJECTED`, object bị xoá khỏi bucket sau khi commit; dòng `product_images` giữ lại để gian hàng thấy ảnh bị từ chối và tự gỡ).
- Chi tiết sản phẩm của cả gian hàng lẫn sàn trả thêm `status` của từng ảnh.
- Điều kiện công khai không phải sửa: `catalog_product_is_public` đã chỉ đếm ảnh `PUBLIC` + `PUBLISHED`, và tầng đọc công khai đã lọc như vậy (`products-public.repository.ts:330-331`).
- Ở `/vendor/products/new`, ảnh được giữ ở client (tệp + thứ tự), và chỉ gửi sau khi `POST vendor/products` trả id: tải lên → xác nhận → gắn, từng ảnh. Ở trang sửa, ảnh gửi ngay khi chọn. Nếu một bước sau khi tạo sản phẩm thất bại, trang chuyển sang trang sửa của sản phẩm vừa tạo và nói rõ ảnh nào chưa lên; không xoá sản phẩm đã tạo.

### 3. Gian hàng tự khai chứng nhận mới, chờ sàn duyệt (Đã chốt)

- Endpoint mới `POST vendor/products/:id/certifications`, thân giống `CreateProductCertificationSchema` (`documentAssetId` là asset `CERTIFICATION_DOCUMENT` của chính gian hàng). Dòng mới `status = 'PENDING'`, `is_current = false`, `renews_certification_id = NULL`. Sản phẩm đã có chứng nhận hiện hành thì trả 409 và chỉ sang endpoint gia hạn (Q69).
- Hàng chờ là `compliance/renewals` mở rộng, không phải trang mới: vị từ hàng chờ nhận cả dòng mở không có chứng nhận trước, và mỗi dòng trả thêm `kind: 'NEW' | 'RENEWAL'`. Màn `/compliance/certifications/renewals` có bộ lọc theo `kind`. `/admin/vendor-certifications` **không** phải chỗ này: nó chuyển hướng sang `/compliance/vendor-certifications`, là giấy phép cơ sở (`vendor_certifications`), một bảng khác (DR-0054 §Bối cảnh).
- Sửa lỗi xác minh: `verifyCertification` nâng tài liệu của chứng nhận từ `PENDING` lên `VERIFIED` trong cùng transaction khi tài liệu là `PRIVATE`, thuộc cùng `vendor_id` với chứng nhận, và có tiền tố `vendor-certifications/`. Không sửa thì không chứng nhận nào do gian hàng nộp — khai mới hay gia hạn — duyệt được.
- Ở `/vendor/products/new`, khối chứng nhận giữ ở client (bốn trường + tệp) và gửi sau khi có id sản phẩm, cùng cơ chế với ảnh.

### 4. Bỏ thông báo "liên hệ quản trị sàn" (Đã chốt)

Hai `ReadOnlyNote` ở `product-form-sections.tsx:206` và `:225` cùng ba key locale `form.imagesReadOnly` (hai chỗ) và `certification.readOnly` bị xoá, thay bằng khối tải ảnh (lưới ảnh, nhãn trạng thái `Chờ duyệt` / `Đã duyệt` / `Bị từ chối`, đặt ảnh bìa, gỡ ảnh) và khối khai chứng nhận (danh sách chứng nhận như hiện nay, cộng biểu mẫu khai mới khi sản phẩm chưa có chứng nhận hiện hành, hoặc nút dẫn sang gia hạn khi đã có).

### 5. Hai lỗ cách ly phải bịt trước khi mở đường ghi cho gian hàng

Quyết định 2 và 3 mở đường ghi mới ở chế độ `vendor`. Hai lỗ dưới đây đã có sẵn, nhưng đường ghi mới biến chúng từ lý thuyết thành khai thác được, nên chúng đi cùng migration của DR này:

- `trg_product_certifications_vendor_guard` (`BEFORE INSERT OR UPDATE`, chỉ khi `boilerplate_app` + `vendor`): INSERT phải là `PENDING`, `is_current = false`, `verified_*` NULL, `review_note` NULL; UPDATE chỉ được đổi `NEED_INFO → PENDING` kèm xoá `review_note` (đường `resubmission` của DR-0054), không bao giờ chạm `status` khác, `is_current`, `verified_*`.
- Nhánh `WITH CHECK` cho `vendor` của `product_images_access_policy` thêm điều kiện asset có `vendor_id = app.vendor_id`. Kiểm tường minh `vendor_id`, không dựa vào RLS của `media_assets`, vì RLS đó cho gian hàng **thấy** mọi ảnh `PUBLIC` + `PUBLISHED` của gian hàng khác (`drizzle/0025_vendor_ops_foundation.sql:160-164`).

## Vì sao

- Bốn quyết định 1–4 do người chủ phiên chốt; phần dưới chỉ giải thích những lựa chọn thi hành.
- Sao chép object thay vì để `media_assets` trỏ chung khoá `vendor-applications/...`: tệp hồ sơ có vòng đời của hồ sơ (`vendor_application_documents` xoá theo `ON DELETE CASCADE`), còn tài liệu chứng nhận phải sống bằng gian hàng; `bucketFor` đã định tuyến cả hai tiền tố về bucket private nên sao chép là `CopyObject` trong cùng bucket.
- Ảnh chờ duyệt giữ `media_assets.status = 'PENDING'` đúng chữ người chủ phiên dùng. Hai nghĩa của `PENDING` (chưa tải xong / đã chuẩn hoá chờ duyệt) không lẫn nhau vì endpoint gắn ảnh chỉ nhận asset đã chuẩn hoá, và hàng chờ chỉ đọc asset đã gắn vào `product_images`.
- Hàng chờ chứng nhận mở rộng `compliance/renewals` vì màn duyệt của nó đã có đủ thao tác (xác minh, yêu cầu bổ sung, từ chối) và đã nằm dưới bàn Kiểm duyệt (DR-0044 §7); một khai mới chỉ khác gia hạn ở chỗ không có cột "chứng nhận cũ".
- Danh mục tạm `is_active = false` để luật "chưa phân loại thì chưa bán" do chính `catalog_category_is_public` cưỡng chế, không cần thêm điều kiện ở service.

## Phương án đã loại và vì sao

| Phương án                                                                                  | Vì sao loại                                                                                                                                                            |
| :----------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backfill bằng migration SQL                                                                | Migration không sao chép được object R2; một `media_assets` trỏ khoá hồ sơ sẽ mất tệp khi hồ sơ bị xoá                                                                 |
| `media_assets` mới dùng lại `storage_key` của `vendor_application_documents`               | Gắn vòng đời tài liệu chứng nhận vào vòng đời hồ sơ; hai bảng cùng giữ một object thì không bảng nào được xoá nó                                                       |
| Tạo chứng nhận `PENDING` lúc duyệt hồ sơ, bắt sàn duyệt lần hai                            | Admin vừa đọc chính tệp đó trong màn duyệt hồ sơ; duyệt lần hai là việc lặp, và trang chứng nhận trống cho tới khi có người làm lại                                    |
| Danh mục tạm `is_active = true`                                                            | Sản phẩm "Chưa phân loại" sẽ đủ điều kiện công khai, và danh mục rác hiện trong cây danh mục của Storefront                                                            |
| Đoán danh mục từ tên sản phẩm                                                              | Không có dữ liệu nào để đoán đúng; đoán sai thì sản phẩm nằm sai ngành mà không ai biết phải sửa                                                                       |
| Ghi thẳng `products`/`product_certifications` trong `vendor-application-review.service.ts` | Nhân bản luật slug, FK ghép, CHECK của module sản phẩm vào module hồ sơ                                                                                                |
| Ảnh chờ duyệt dùng `status = 'VERIFIED'`                                                   | Tránh được hai nghĩa của `PENDING`, nhưng trái chữ người chủ phiên đã chốt; hai nghĩa đã tách được bằng điều kiện của endpoint gắn ảnh                                 |
| Ảnh chờ duyệt nằm bucket private, chép sang public khi duyệt                               | Thêm một bước sao chép và một đường link ký cho gian hàng xem ảnh của chính mình; khoá ảnh là UUID ngẫu nhiên, đã bỏ EXIF, không có danh sách công khai nào trỏ tới nó |
| Cột `review_status` riêng trên `product_images`                                            | `media_assets.status` đã có đúng bốn trạng thái cần dùng, và điều kiện công khai đã đọc nó                                                                             |
| Hàng chờ khai mới là trang mới, hoặc đặt ở `/admin/vendor-certifications`                  | Trang mới lặp lại màn duyệt gia hạn; `/admin/vendor-certifications` là giấy phép cơ sở, bảng khác                                                                      |
| Ở `/vendor/products/new`, tạo sản phẩm nháp ngay khi mở trang để có id                     | Mỗi lần mở rồi bỏ trang để lại một sản phẩm rác trong danh sách của gian hàng                                                                                          |
| Ở `/vendor/products/new`, tải ảnh lên trước rồi gửi `assetIds` cùng lệnh tạo sản phẩm      | Đổi thân `POST vendor/products` thành lệnh ghi nhiều bảng; người chủ phiên đã chọn giữ ở client rồi gửi sau                                                            |

## Câu hỏi còn mở (chờ người, ghi ở `docs/ai/LANES.md` §3)

| #   | Câu hỏi                                                                                                   | Mã dùng trong code                    | Đề xuất                                                                                                                                      | Phụ thuộc                                |
| :-- | :-------------------------------------------------------------------------------------------------------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------- |
| Q63 | Dòng sản phẩm sơ bộ thiếu số quyết định, cơ quan cấp hoặc tệp quyết định: chặn duyệt, hay bỏ qua dòng đó? | `TODO(accept-incomplete-declaration)` | Duyệt: chặn, lỗi liệt kê dòng thiếu để admin dùng "Yêu cầu bổ sung". Nộp hồ sơ: bắt buộc cả ba trường. Backfill: tạo sản phẩm, bỏ chứng nhận | Bước 2a, 2b; schema nộp ở `shared-types` |
| Q64 | Tên tỉnh của hồ sơ không khớp bảng `provinces` (hồ sơ cũ trước DR-0005)                                   | `TODO(accept-province-unresolved)`    | Thử `pickup_address_province`; vẫn không khớp thì chặn duyệt với lỗi rõ. Backfill: bỏ qua, in báo cáo                                        | Bước 2a, 2b                              |
| Q65 | Chứng nhận trong hồ sơ đã hết hạn lúc duyệt: vẫn tạo `VERIFIED` + `is_current`?                           | —                                     | Có. Dữ liệu trung thực, trang chứng nhận hiện "Hết hiệu lực", và gia hạn (DR-0054) cần một chứng nhận hiện hành để gia hạn                   | Bước 2a                                  |
| Q66 | Sàn duyệt xuất bản sản phẩm có tự duyệt các ảnh `PENDING` của sản phẩm đó không?                          | `TODO(publish-approves-images)`       | Có, trong cùng transaction: admin đã xem ảnh trên màn kiểm duyệt. Ảnh thêm sau khi đã xuất bản đi hàng chờ ảnh                               | Bước 1a, 3b                              |
| Q67 | Từ chối ảnh có lưu lý do không?                                                                           | `TODO(image-rejection-note)`          | Không ở đợt này (không đổi schema). Gian hàng thấy nhãn "Bị từ chối"; lý do chi tiết dùng mã `IMAGES_UNCLEAR` khi từ chối cả sản phẩm        | Bước 0 (nếu có, thêm cột), 1a, 3b        |
| Q68 | Chặn "Gửi duyệt" khi sản phẩm còn ở danh mục "Chưa phân loại"?                                            | `TODO(submit-blocks-placeholder)`     | Có, ở `submitForReview`, câu lỗi nói phải chọn danh mục. Không chặn thì sàn nhận một sản phẩm không xuất bản được                            | Bước 1a                                  |
| Q69 | Khai mới khi sản phẩm đã có chứng nhận hiện hành, hoặc đã có một khai mới đang mở                         | —                                     | 409 cho cả hai; trường hợp đầu chỉ sang gia hạn. Mỗi sản phẩm tối đa một khai mới đang mở, kiểm ở service dưới `lockProduct`                 | Bước 1a, 1c                              |

Các bước không phụ thuộc câu hỏi nào được làm ngay. Bước phụ thuộc thì code theo đề xuất, đặt `TODO(<mã>)` tại chỗ, và không merge trước khi câu hỏi được chốt.

## Phạm vi ảnh hưởng

- File chạm và thứ tự thi công: [`plan/12-chung-nhan-tu-ho-so-va-anh-cho-duyet.md`](../../../plan/12-chung-nhan-tu-ho-so-va-anh-cho-duyet.md).
- Blast radius (từ `codegraph_explore`):
  - `acceptApplication` có một chỗ gọi (`admin-vendor-applications.controller.ts:128`), không test nào trong ba bước gọi. Kiểu phản hồi `AcceptApplicationResult` được web đọc ở `features/compliance-review/api/use-review-actions.ts` và `features/vendor-onboarding/index.ts`; DR này không đổi hình phản hồi.
  - `VendorApplicationProduct` có 15 chỗ dùng trong `modules/vendor-applications/**`; DR này chỉ đọc kiểu, không đổi.
  - `UpdateProductImagesDto` / `updateImages` của admin (4 chỗ gọi) không đổi; đường ghi ảnh của gian hàng là endpoint mới.
  - `StorageProvider` có hai cài đặt (`R2StorageService`) và hai test double dùng `provide: STORAGE_PROVIDER` (`products/__tests__/admin-products.integration.spec.ts`, `products/__tests__/vendor-products.integration.spec.ts`); thêm `copyObject` vào interface buộc cập nhật cả hai.
  - `verifyCertification` đứng sau `POST admin/product-certifications/:id/verification`, được `features/compliance-review/api/use-renewals.ts:105` gọi; nới điều kiện tài liệu không làm hỏng chỗ gọi nào.
- Có đổi hợp đồng API / schema không: **có**. Migration `0048` (danh mục tạm, trigger guard, policy `product_images`); bảy endpoint mới; trường `status` trên ảnh và `kind` trên hàng chờ. Người chủ phiên đã chốt phạm vi; câu hỏi còn mở ở bảng trên.

## Lệch Figma (nếu có)

Không đọc node Figma nào cho DR này. Khối tải ảnh và khối khai chứng nhận dựng trên primitive sẵn có (`ImageField`, `FileInput`, `StatusChip`, `UploadProgress`). Lane nào cần node Figma để bày hai khối đó phải ghi lệch vào DR riêng của màn.

## Docs đã cập nhật kèm

- [x] `docs/ai/decisions/README.md`
- [x] `docs/ai/LANES.md` (đợt chín, Q63–Q69)
- [x] `plan/12-chung-nhan-tu-ho-so-va-anh-cho-duyet.md`
- [ ] `plan/HANDOFF.md` (lane cuối cập nhật khi xong)
- [ ] `docs/business-docs/` — luật "ảnh sản phẩm qua duyệt" thay DR-0025 Q27 cho ảnh sản phẩm; lane `api-catalog` ghi kèm khi thi hành
