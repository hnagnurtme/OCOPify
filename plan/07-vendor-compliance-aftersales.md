# OCOPify — Đợt 2: tài liệu gian hàng, chứng nhận ATTP và hậu mãi

> **Phạm vi:** ba tính năng vendor rút từ Figma `OCOPify` (`sLdzayGzNkNAJdylyXy7o6`) section `Vendor` (`61:4211`) **cần bảng hoặc cột mới**, cộng một bề mặt nền mà cả ba đều dựa vào.
>
> **Điều kiện vào đợt:** `plan/06-vendor-selfserve.md` đã merge. Đợt này dùng lại feature `vendor-ops`, lane `vendor-ops`, và namespace locale `vendorOps.json` mà đợt 1 dựng.
>
> **Nguồn thiết kế:** Figma section `61:4211`. Bản dump node được đọc ở mức cấu trúc (`name:`) và nội dung (`text:`) — không đọc toàn bộ 11.231 dòng layout/style.
>
> **Nguồn hợp đồng:** `apps/api/src/core/database/schema/{media-assets,product-certifications,vendor-application-documents}.ts`, `apps/api/src/integrations/storage/r2-storage.service.ts`, `apps/api/drizzle/0019_slimy_clea.sql`, `apps/api/src/modules/media/admin-media.controller.ts`.
>
> **Quyết định đã chốt có liên quan:** [DR-0001](../docs/ai/decisions/0001-gioi-han-file-upload-10mb.md) (10 MB, bốn MIME), [DR-0023](../docs/ai/decisions/0023-ban-chup-quyet-dinh-ocop-va-bucket-private.md) (tài liệu hồ sơ nằm trong bucket private).

---

## 1. Ba tính năng, một nền chung

Figma vẽ ở mục "Hồ sơ sao & ATTP": huy hiệu `Còn hiệu lực`, ba nhãn `Cơ quan cấp` / `Ngày cấp` / `Hạn sử dụng`, nhãn `Hợp lệ`, nút `Xem sản phẩm liên kết`, và cặp nút `Lưu nháp` / `Nộp hồ sơ gia hạn`. Ở mục "Chăm sóc khách hàng": `Khiếu nại hỗ trợ · 2` và `Vé hoàn & RTO · 1`, với một ca cụ thể — `DH-0921 (Từ chối nhận)`, `Shipper trả hàng`, `Lý do: Thuê bao không liên lạc được sau 3 lần giao. Đang vận chuyển hoàn về kho HTX.` Ở mục "Thông tin cửa hàng": nút `Thay logo`.

Ba thứ khác nhau, nhưng cả ba đều dừng ở cùng một chỗ: **gian hàng không có đường nào để đẩy một tệp lên hệ thống.** `apps/api/src/modules/media/admin-media.controller.ts:34-35` gác cả controller bằng `can('manage', 'all')`, và `media_assets_access_policy` (`0003_medical_micromax.sql:115-130`) chỉ có nhánh `admin` và `public`. `plan/02-vendor-catalog.md` §2.4 gặp rào này và bỏ upload ảnh sản phẩm ra khỏi phạm vi; `plan/06` §2.3 gặp lại và bỏ nút `Thay logo` ra khỏi đợt 1.

Đó là lý do đợt này mở bằng §2 chứ không bằng tính năng: dựng bề mặt media cho gian hàng **một lần**, rồi ba tính năng dùng chung. Dựng ba lần cho ba chỗ là ba cách ký URL khác nhau và ba cách kiểm quyền khác nhau.

**Một mục của Figma vẫn nằm ngoài đợt này.** Tab `Vé hoàn & RTO` đứng trên đơn hàng (`DH-0921`), mà `orders` chưa tồn tại — xem §4 để biết phần nào của nó vẫn làm được trước.

---

## 2. Nền: bề mặt media cho gian hàng

**Việc này thuộc lane `contract`**, vì nó chạm `apps/api/drizzle/**` và một module (`media`) hiện không thuộc lane nào (`00-orchestration.md` §2). Lane `vendor-ops` ghi phụ thuộc vào `LANES.md` cột `Chặn bởi` và chờ.

### 2.1. RLS cho `media_assets`

Thêm nhánh `vendor` vào `media_assets_access_policy`. Bảng không mang `vendor_id`; nó mang `created_by_user_id` (`media-assets.ts:38-42`). Hai cách suy ra gian hàng:

**Cách A — theo người tạo.** `created_by_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid`. Đơn giản, nhưng sai nghiệp vụ: một `STAFF` tải logo lên rồi nghỉ việc, `OWNER` không còn sửa được asset đó.

**Cách B — thêm cột `vendor_id` nullable trên `media_assets`.** Asset do admin tạo để `null`; asset do gian hàng tạo mang id gian hàng. Nhánh `vendor` của policy so sánh thẳng cột đó, đúng khuôn mọi bảng khác (`0017_vendor_scoped_rls.sql:95-130`).

**Đã chốt: cách B** ([DR-0025](../docs/ai/decisions/0025-media-gian-hang-chung-nhan-attp-va-phieu-ho-tro.md) Q26), cột `vendor_id` nullable `ON DELETE RESTRICT`, do server đặt từ `app.vendor_id` chứ không nhận từ client. Nó giữ RLS đồng dạng trên toàn schema, và cô lập theo tổ chức chứ không theo cá nhân — đúng mô hình quyền của repo, nơi `app.vendor_id` là gốc của mọi quyết định cô lập (`vendors.ts:20-22`).

Nhánh `WITH CHECK` của `vendor` chặn hai thứ ở đường `INSERT`: `visibility` không được đặt `PUBLIC` bởi gian hàng (§2.3), và `status` không được vào khác `PENDING` (§2.4). Ở đường `UPDATE` thì `WITH CHECK` không đủ — nó chỉ nhìn hàng sau khi sửa — nên hai cột đó khoá bằng trigger, theo đúng tiền lệ DR-0012 Q12 đã nêu ở §3.2.

**Việc này đóng Q18 của `LANES.md` §3** ("Gian hàng khai chứng nhận OCOP bằng tài liệu nào?", trạng thái: chờ lane `media`). `CreateProductCertificationSchema` buộc `documentAssetId` và gian hàng chưa có đường tạo asset; §2 là đường đó.

### 2.2. Endpoint

Một controller mới `apps/api/src/modules/media/vendor-media.controller.ts`, `@Controller({ path: 'vendor/media', version: '1' })`, gác bằng `can('read', 'Vendor', { id: vendorId })` — mọi vai ACTIVE đều tải tệp lên được, vì cả ảnh sản phẩm lẫn tài liệu đều là việc hằng ngày.

| #   | Method | Path               | Ghi chú                                                  |
| :-- | :----- | :----------------- | :------------------------------------------------------- |
| 1   | `POST` | `uploads`          | ký URL upload, trả `{ assetId, uploadUrl, storageKey }`  |
| 2   | `POST` | `:id/confirmation` | xác nhận tệp đã lên, đo kích thước thật, chuyển `status` |
| 3   | `GET`  | `:id`              | metadata, kèm URL đọc đã ký nếu asset là `PRIVATE`       |

Đây đúng ba thao tác mà `admin-media.controller.ts:42,55,69` đã có; dùng lại `MediaService` và `R2StorageService.createMediaUpload` / `finalizeMediaUpload` / `generateSignedDownloadUrl`, không viết đường ký URL thứ hai.

**Giới hạn giữ nguyên theo DR-0001:** tối đa 10 MB, đúng bốn MIME `image/jpeg`, `image/png`, `image/webp`, `application/pdf`. Không nới cho đợt này, và nếu có nhu cầu nới thì đó là sửa DR-0001, không phải thêm một hằng số thứ hai ở chỗ khác.

### 2.3. Bucket: tài liệu đi vào bucket private

DR-0023 đã chốt: mọi object có key bắt đầu bằng `vendor-applications/` nằm trong `R2_MEDIA_PRIVATE_BUCKET_NAME`, ở cả bốn thao tác (ký upload, ký đọc, kiểm tồn tại, xoá), và thiếu cấu hình thì báo lỗi chứ không quay về bucket chung (`r2-storage.service.ts:128`).

Đợt này mở rộng nguyên tắc đó, không phát minh nguyên tắc mới. Hai loại tệp, hai bucket:

- **Tài liệu chứng nhận** (bản chụp giấy ATTP, quyết định OCOP): `visibility = 'PRIVATE'`, bucket private, tiền tố key `vendor-certifications/`. Đây là giấy tờ pháp lý của một tổ chức; một URL không ký đọc được là đúng kiểu rò rỉ mà DR-0023 vừa đóng lại.
- **Logo và ảnh bìa gian hàng**: `visibility = 'PUBLIC'`, bucket chung, tiền tố `vendor-branding/`. Chúng hiển thị trên mặt tiền cho mọi khách, nên ký URL cho chúng là chi phí vô ích trên mọi lần render.

Gian hàng **không** chọn bucket. Client gửi `purpose` (`CERTIFICATION_DOCUMENT` | `STORE_LOGO` | `STORE_COVER` | `PRODUCT_IMAGE`), server ánh xạ `purpose` sang `visibility` + tiền tố key. Một field `visibility` nhận từ client là một field cho phép tự nâng quyền.

### 2.4. Ai duyệt asset

`media_assets.status` có bốn giá trị: `PENDING`, `VERIFIED`, `PUBLISHED`, `REJECTED` (`media-assets.ts:18`). Asset do gian hàng tạo vào ở `PENDING` và **gian hàng không tự chuyển được trạng thái** — cùng một lý do mà `plan/02-vendor-catalog.md` §1 đưa ra cho sản phẩm: xuất bản là việc của sàn.

**DR-0025 Q27 chốt hai luồng khác nhau, không một.** Logo và ảnh bìa (`STORE_LOGO`, `STORE_COVER`) vào thẳng `PUBLISHED` và hiện ngay trên mặt tiền — Figma vẽ đúng. Tài liệu chứng nhận (`CERTIFICATION_DOCUMENT`) vào `PENDING` và chờ sàn thẩm định, vì nó là căn cứ để gắn huy hiệu lên mặt tiền. Đổi lại cho việc logo lên thẳng: mỗi lần đổi logo hoặc ảnh bìa ghi một dòng `audit_logs`, và sàn gỡ được bằng `PATCH admin/vendors/:id/profile` đã có.

---

## 3. Hồ sơ sao & ATTP cấp gian hàng

### 3.1. Vì sao không dùng lại `product_certifications`

Bảng đã có (`product-certifications.ts`) mang `product_id` **notNull** ở dòng 26 và `star_rating` ở dòng 30. Nó mô hình hoá "chứng nhận OCOP của một sản phẩm" — đúng nghiệp vụ, vì sao OCOP cấp cho sản phẩm chứ không cấp cho tổ chức.

Nhưng Figma vẽ hai thứ mà bảng đó không chứa:

- **Giấy chứng nhận ATTP** — cấp cho **cơ sở sản xuất**, không cho sản phẩm. Figma để nó cạnh `Cơ quan cấp` / `Ngày cấp` / `Hạn sử dụng` trong mục của gian hàng, không trong mục sản phẩm.
- **Huy hiệu `☆ OCOP 5 Sao` cạnh tên HTX** — một con số ở cấp gian hàng. Đây là câu Q5 còn mở của `plan/06` §8.

Nhồi cả hai vào `product_certifications` nghĩa là `product_id` phải thành nullable, và mọi truy vấn hiện có trên bảng (kể cả nhánh `public` của policy ở `0019_slimy_clea.sql:84-92`, vốn gọi `catalog_product_is_public(product_id)`) phải xử thêm ca `null`. Giá đắt hơn một bảng mới.

### 3.2. Bảng mới `vendor_certifications` (lane `contract`)

| Cột                                      | Kiểu / ràng buộc                                                                                       |
| :--------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| `id`                                     | `uuid` pk                                                                                              |
| `vendor_id`                              | `uuid` notNull → `vendors.id` on delete cascade                                                        |
| `certification_type`                     | `text` notNull, check `IN ('FOOD_SAFETY', 'ORGANIC', 'VIETGAP', 'HACCP', 'ISO', 'OTHER')`              |
| `certificate_number`                     | `text` notNull                                                                                         |
| `issuing_authority`                      | `text` notNull                                                                                         |
| `issued_at`, `expires_at`                | `timestamptz` notNull, check `expires_at > issued_at`                                                  |
| `document_asset_id`                      | `uuid` notNull → `media_assets.id` on delete restrict                                                  |
| `status`                                 | `text` notNull default `'PENDING'`, check `IN ('DRAFT', 'PENDING', 'VERIFIED', 'REJECTED', 'REVOKED')` |
| `is_current`                             | `boolean` notNull default `false`                                                                      |
| `verified_by_user_id`, `verified_at`     | như `product_certifications.ts:47-52`                                                                  |
| `rejection_reason`                       | `text` nullable                                                                                        |
| `created_at`, `updated_at`, `deleted_at` | chuẩn                                                                                                  |

Khác `product_certifications` đúng bốn chỗ, và mỗi chỗ có lý do: `vendor_id` thay `product_id`; `certification_type` thay `star_rating` (ATTP không có sao); thêm `DRAFT` vào `status` vì Figma vẽ nút `Lưu nháp`; thêm `rejection_reason` vì không có nó thì "hồ sơ bị trả" là một ngõ cụt với người nộp.

**Index và ràng buộc:** `uniqueIndex` trên `(vendor_id, certification_type)` với `WHERE is_current = true AND deleted_at IS NULL` — mỗi loại chứng nhận chỉ có đúng một bản đang hiệu lực. Index `(vendor_id, status)` và `(expires_at)` cho truy vấn nhắc hạn.

**RLS** theo đúng khuôn `vendor_vouchers` (`0017_vendor_scoped_rls.sql:95-130`), ba nhánh: `admin` toàn quyền; `vendor` theo `vendor_id`; `public` chỉ thấy `status = 'VERIFIED' AND is_current AND deleted_at IS NULL AND expires_at > now()` — mặt tiền hiển thị huy hiệu "Đã xác minh" dựa vào nhánh này, nên một chứng nhận hết hạn phải tự biến mất khỏi mặt tiền mà không cần job nào chạy.

Chuyển trạng thái duy nhất mà gian hàng sở hữu là `DRAFT → PENDING` (nút `Nộp hồ sơ gia hạn`). Cưỡng chế bằng **trigger**, không bằng `WITH CHECK` — đây là tiền lệ đã chốt ở [DR-0012](../docs/ai/decisions/0012-quyen-tren-san-pham-cua-gian-hang.md) Q12 và đã thi công thành `trg_products_vendor_status_guard` (`0019_slimy_clea.sql:146`): `WITH CHECK` chỉ nhìn hàng sau khi sửa, nên nó không phân biệt được "đã là `VERIFIED` từ trước" với "vừa tự nâng lên `VERIFIED`". Trigger `BEFORE UPDATE` so `OLD` với `NEW` trong ngữ cảnh `app.access_mode = 'vendor'` và chặn mọi thay đổi trên `status` ngoài cặp `DRAFT → PENDING`, cùng mọi thay đổi trên `is_current`, `verified_by_user_id`, `verified_at`.

### 3.3. Endpoint

**Bề mặt gian hàng** — file mới `vendor-certifications.*` trong `modules/vendors/**`, lane `vendor-ops`. Ràng buộc sở hữu file của module đó: `plan/06` §3.

| #   | Method   | Path                                   | Ghi chú                                   |
| :-- | :------- | :------------------------------------- | :---------------------------------------- |
| 1   | `GET`    | `vendor/certifications`                | lọc `status`, `type`                      |
| 2   | `POST`   | `vendor/certifications`                | vào ở `DRAFT`                             |
| 3   | `PATCH`  | `vendor/certifications/:id`            | chỉ khi `status IN ('DRAFT', 'REJECTED')` |
| 4   | `POST`   | `vendor/certifications/:id/submission` | `DRAFT → PENDING`                         |
| 5   | `DELETE` | `vendor/certifications/:id`            | soft delete, chỉ khi `status = 'DRAFT'`   |

**Bề mặt sàn** — file mới `admin-vendor-certifications.controller.ts`, cùng lane. Không sửa `admin-vendors.controller.ts` đang có; file đó thuộc `contract`.

| #   | Method   | Path                                           | Ghi chú                            |
| :-- | :------- | :--------------------------------------------- | :--------------------------------- |
| 6   | `GET`    | `admin/vendor-certifications`                  | hàng chờ thẩm định                 |
| 7   | `POST`   | `admin/vendor-certifications/:id/verification` | duyệt; đặt `is_current`, hạ bản cũ |
| 8   | `DELETE` | `admin/vendor-certifications/:id/verification` | thu hồi                            |

Endpoint 7 phải chạy **một transaction**: hạ `is_current` của bản cũ cùng `(vendor_id, certification_type)` rồi mới nâng bản mới. Làm hai câu rời nhau là vi phạm unique index ở giữa chừng.

**Gác quyền:** 1–5 bằng `can('update', 'Vendor', { id: vendorId })` — hồ sơ pháp lý là việc của `OWNER`/`ADMIN`, không phải của `STAFF`. 6–8 bằng `can('manage', 'all')`.

### 3.4. Giao diện

Route `/vendor/certifications` (gian hàng) và `/admin/vendor-certifications` (sàn). Màn gian hàng: danh sách thẻ chứng nhận, mỗi thẻ hiện `Cơ quan cấp`, `Ngày cấp`, `Hạn sử dụng`, huy hiệu trạng thái, bản xem trước tài liệu; một form trong `SidePanel`.

**Ba trạng thái Figma vẽ phải có màu và chữ khác nhau, không gộp:** `Còn hiệu lực` (`VERIFIED`, `expires_at` còn xa), `Sắp hết hạn` (`VERIFIED`, `expires_at <= now() + interval '30 days'` — ngưỡng 30 ngày chốt ở DR-0025 Q28, hằng số đặt một chỗ trong backend), `Hết hiệu lực` (`expires_at <= now()`). Suy ở mapper backend, không ở frontend, để web và mobile không lệch nhau — cùng lý do đã nêu cho trạng thái voucher ở `plan/06` §4.1.

Nút `Xem sản phẩm liên kết` mà Figma vẽ điều hướng tới `/vendor/products`, không lọc gì thêm. DR-0025 Q29 chốt **không** có bảng nối giữa chứng nhận cơ sở và sản phẩm: giấy ATTP cấp cho địa điểm sản xuất và phủ mọi thứ làm ra ở đó.

---

## 4. Khiếu nại và hậu mãi

### 4.1. Phần nào làm được trước khi có `orders`

Ca mẫu trong Figma — `DH-0921 (Từ chối nhận)`, `Shipper trả hàng`, lý do thuê bao không liên lạc được — tham chiếu một mã đơn. Không có `orders` thì không có `DH-0921`.

Nhưng **một phiếu hỗ trợ không nhất thiết gắn với một đơn.** "Sản phẩm giao tới bị ẩm", "tôi muốn hỏi về chứng nhận", "đặt nhầm số lượng" — ba ca, một ca có đơn, hai ca không. Mô hình đúng là: phiếu hỗ trợ là thực thể chính, tham chiếu đơn là **tuỳ chọn**.

Vì vậy bảng dưới đây có `order_ref` ở dạng `text` nullable **chứ không phải khoá ngoại**, và khi module `orders` ra đời thì một migration đổi nó thành `order_id uuid` có khoá ngoại. Đổi hướng này rẻ; làm ngược lại — chờ `orders` rồi mới dựng hậu mãi — khoá cả mục "Chăm sóc khách hàng" sau một domain chưa có lịch.

### 4.2. Bảng mới `support_tickets` (lane `contract`)

| Cột                                                     | Kiểu / ràng buộc                                                                                       |
| :------------------------------------------------------ | :----------------------------------------------------------------------------------------------------- |
| `id`                                                    | `uuid` pk                                                                                              |
| `vendor_id`                                             | `uuid` notNull → `vendors.id`                                                                          |
| `customer_user_id`                                      | `uuid` nullable → `users.id` on delete set null                                                        |
| `order_ref`                                             | `text` nullable — tạm thời; sẽ thành `order_id` khi có `orders`                                        |
| `product_id`                                            | `uuid` nullable → `products.id` on delete set null                                                     |
| `category`                                              | `text` notNull, check `IN ('COMPLAINT', 'RETURN', 'RTO', 'INQUIRY')`                                   |
| `subject`, `description`                                | `text` notNull                                                                                         |
| `status`                                                | `text` notNull default `'OPEN'`, check `IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'ESCALATED')` |
| `resolution_note`                                       | `text` nullable                                                                                        |
| `resolved_at`, `created_at`, `updated_at`, `deleted_at` | chuẩn                                                                                                  |

Kèm bảng `support_ticket_messages` (`ticket_id`, `author_user_id`, `author_side` ∈ `CUSTOMER` | `VENDOR` | `PLATFORM`, `body`, `media` jsonb, `created_at`) — không nhồi hội thoại vào một cột `text` trên phiếu; `ESCALATED` nghĩa là sàn vào cuộc, và lúc đó cần biết ai nói gì theo thứ tự.

**RLS, ba nhánh, khác nhau rõ rệt:**

- `admin`: toàn quyền.
- `vendor`: `vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid`.
- `customer`: `customer_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid`.

**Nhánh thứ ba là `customer`, không phải `public` — hai mode khác nhau và lẫn chúng là lỗi câm.** `transaction.manager.ts:45-71` có năm access mode: `admin`, `vendor`, `customer`, `visitor`, `public`. `app.user_id` chỉ được đặt khi `accessMode === 'customer'` (dòng 52); ở mode `public` nó là chuỗi rỗng, nên `NULLIF(...)::uuid` ra `NULL` và mọi so sánh ra `NULL`, tức không khớp hàng nào. Thêm nữa, mode `public` chạy `SET TRANSACTION READ ONLY` (dòng 57-59), nên `POST support-tickets` của người mua **bắt buộc** chạy qua `runAsCustomer`, không qua `runAsPublic`.

Hệ quả thiết kế, đã chốt ở DR-0025 Q30: `POST support-tickets` đòi đăng nhập và `customer_user_id` là `NOT NULL`. Khách vãng lai không mở được phiếu; họ thấy hotline và email trong chân trang.

### 4.3. Endpoint

| #   | Method  | Path                                  | Ai gọi                                |
| :-- | :------ | :------------------------------------ | :------------------------------------ |
| 1   | `GET`   | `vendor/support-tickets`              | gian hàng                             |
| 2   | `GET`   | `vendor/support-tickets/:id`          | gian hàng                             |
| 3   | `POST`  | `vendor/support-tickets/:id/messages` | gian hàng                             |
| 4   | `PATCH` | `vendor/support-tickets/:id/status`   | gian hàng, giới hạn chuyển trạng thái |
| 5   | `POST`  | `support-tickets`                     | người mua                             |
| 6   | `GET`   | `support-tickets`                     | người mua, chỉ phiếu của mình         |

**Chuyển trạng thái hợp lệ** phải là một bảng tường minh trong service, không phải một `if` rải rác: `OPEN → IN_PROGRESS | RESOLVED | ESCALATED`, `IN_PROGRESS → RESOLVED | ESCALATED`, `RESOLVED → CLOSED | OPEN` (mở lại khi khách chưa đồng ý), `ESCALATED → RESOLVED | CLOSED` **chỉ `admin` chuyển được** (DR-0025 Q31), `CLOSED → ` không chuyển được. Mọi chuyển sai trả `409` kèm trạng thái hiện tại.

Gác quyền 1–4 bằng `can('manage', 'Product', { vendorId })` — trả lời khiếu nại là việc hằng ngày, `STAFF` phải làm được, cùng lý do đã nêu cho trả lời đánh giá ở `plan/06` §4.2.

### 4.4. Giao diện

Route `/vendor/reviews` của đợt 1 mở rộng thành ba tab đúng như Figma vẽ: `Đánh giá · N`, `Khiếu nại · N`, `Vé hoàn & RTO · N`, với `?tab=` trên URL. Hai tab sau đọc `support_tickets` lọc theo `category`: `COMPLAINT` cho tab hai, `RETURN` và `RTO` cho tab ba.

Ba thẻ đếm ở đầu trang — mà đợt 1 cố ý chỉ dựng một — nay dựng đủ ba.

---

## 5. Logo cửa hàng (mang sang từ đợt 1)

Chặn bởi §2, hết chặn thì là việc nhỏ. Logo vào thẳng `PUBLISHED` (DR-0025 Q27), nên không có trạng thái chờ duyệt nào để vẽ: `PATCH vendor/profile` nhận thêm `logoAssetId` và `coverAssetId`, kiểm asset thuộc đúng gian hàng (`media_assets.vendor_id`) và đúng `purpose` trước khi gắn — đúng kiểu kiểm mà DR-0023 đã yêu cầu cho `documentFileId` trên hồ sơ đăng ký. Giao diện: nút `Thay logo` của Figma, ảnh mới hiện ngay sau khi tải lên.

---

## 6. Thứ tự thi công và route

```
contract: media_assets vendor_id + RLS ─┬─→ vendor-ops: §3 chứng nhận ATTP
contract: bảng vendor_certifications ───┘
contract: bảng support_tickets ──────────→ vendor-ops: §4 hậu mãi
                                         └→ vendor-ops: §5 logo
```

Ba migration của lane `contract` độc lập nhau, gộp được vào một PR. Sau khi merge: `pnpm --filter @repo/shared-types build` → `just typecheck` ở mọi lane đang mở.

**Route mới**, viết đặc tả vào `LANES.md` cột `Chặn bởi` cho lane `ui-foundation`:

| Route                          | `labelKey`             | Nhãn vi              | `can`             | Sidebar       |
| :----------------------------- | :--------------------- | :------------------- | :---------------- | :------------ |
| `/vendor/certifications`       | `vendorCertifications` | Hồ sơ sao & ATTP     | `update` `Vendor` | nhóm `vendor` |
| `/admin/vendor-certifications` | `adminCertifications`  | Thẩm định chứng nhận | `manage` `all`    | nhóm `admin`  |

`/vendor/reviews` đã đăng ký ở đợt 1; thêm tab không thêm route.

---

## 7. Sáu câu đã chốt

Cả sáu đã chốt ngày 2026-10-22 bằng [DR-0025](../docs/ai/decisions/0025-media-gian-hang-chung-nhan-attp-va-phieu-ho-tro.md), theo thẩm quyền người chủ phiên giao. Mã chính thức ở `docs/ai/LANES.md` §3 là **Q26–Q31**; câu thứ bảy trùng với `plan/06` và đã chốt ở [DR-0024](../docs/ai/decisions/0024-be-mat-tu-phuc-vu-cua-gian-hang.md) Q25.

**Q26 — `media_assets` nhận cột `vendor_id` nullable**, `ON DELETE RESTRICT`, do server đặt từ `app.vendor_id`. Asset của sàn để `NULL`. Không cô lập theo `created_by_user_id`.

**Q27 — Hai luồng, không một.** `STORE_LOGO` / `STORE_COVER` / `PRODUCT_IMAGE`: `PUBLIC`, bucket chung, vào thẳng `PUBLISHED`. `CERTIFICATION_DOCUMENT`: `PRIVATE`, bucket private, vào `PENDING` chờ sàn thẩm định. Bảng ánh xạ đầy đủ nằm trong DR.

**Q28 — Ngưỡng "sắp hết hạn" là 30 ngày**, hằng số đặt ở backend và dùng chung cho cả nhãn lẫn thông báo nhắc.

**Q29 — Không có bảng nối chứng nhận–sản phẩm.** Giấy ATTP cấp cho địa điểm sản xuất và phủ mọi sản phẩm của cơ sở đó.

**Q30 — Mở phiếu hỗ trợ đòi đăng nhập.** `customer_user_id` là `NOT NULL`, endpoint chạy qua `runAsCustomer`.

**Q31 — Phiếu `ESCALATED` vẫn thuộc gian hàng.** Nhánh RLS `vendor` không lọc theo `status`, nên gian hàng còn đọc và còn nhắn. Thứ bị khoá là quyền chuyển phiếu ra khỏi `ESCALATED`: chỉ `admin` chuyển `ESCALATED → RESOLVED | CLOSED`. Bảng chuyển trạng thái ở §4.3 phải sửa theo đúng câu này.

---

## 8. Test

**Backend, integration:**

- Gian hàng A không đọc được `media_assets`, `vendor_certifications`, `support_tickets` của gian hàng B. Ba test, mỗi bảng một test, chạy ở tầng RLS.
- Gian hàng tự `PATCH` chứng nhận về `VERIFIED` bị chặn — khẳng định cả mã lỗi lẫn trạng thái trong DB sau đó.
- Duyệt chứng nhận mới hạ `is_current` của bản cũ cùng loại; unique index không vi phạm ở bất kỳ thời điểm nào trong transaction.
- Chứng nhận hết hạn biến mất khỏi truy vấn ở access mode `public` mà không cần job nào chạy — đặt `expires_at` lùi một giây rồi đọc lại.
- Upload với `purpose = 'CERTIFICATION_DOCUMENT'` ghi vào bucket private và `visibility = 'PRIVATE'`; client gửi kèm `visibility: 'PUBLIC'` không đổi được kết quả.
- Tệp 11 MB bị từ chối (DR-0001).
- Mọi chuyển trạng thái phiếu không nằm trong bảng ở §4.3 trả `409`; `CLOSED` là ngõ cụt.
- Người mua đọc `GET support-tickets` chỉ thấy phiếu của chính mình.

**Frontend, component:**

- Ba nhãn hạn chứng nhận: còn hiệu lực, sắp hết hạn, hết hiệu lực — ba ca, kể cả ca đúng ranh giới ngưỡng Q3.
- Tab hậu mãi hiện đúng số đếm và đúng tập phiếu theo `category`.
- Khối tải tài liệu hiện lỗi đúng chữ khi tệp quá 10 MB hoặc sai MIME, trước khi gọi mạng.

---

## 9. Định nghĩa hoàn thành

- `just verify` xanh, `lint-ui` giữ **0 vi phạm**.
- `just test` không giảm.
- i18n parity `vi`/`en` tuyệt đối.
- `packages/api-contract/openapi.json` sinh lại, `just contract` xanh.
- §7 không còn câu mở: sáu câu chốt ở DR-0025, câu thứ bảy ở DR-0024. Việc còn lại là thi công đúng như DR.
- Không tính năng nào trong đợt này đọc hay ghi một bảng `orders` — nếu một bước nào đó cần nó, bước đó thuộc đợt sau, không thuộc đây.
