# Plan 12 — Chứng nhận từ hồ sơ HTX, ảnh và chứng nhận chờ sàn duyệt

> **Quyết định gốc:** [DR-0055](../docs/ai/decisions/0055-chung-nhan-tu-ho-so-anh-va-chung-nhan-cho-duyet.md). Plan này chỉ nói **ai làm gì, theo thứ tự nào, xong thì kiểm bằng gì**. Lý do của từng lựa chọn nằm trong DR.
>
> **Ngày:** 2026-11-06. **Nhánh gốc:** `feat/admin-vendors-users`. Mỗi lane một worktree tách từ nhánh gốc (rule 12 §E1).

---

## 1. Mục tiêu một dòng

Gian hàng mở qua hồ sơ có ngay sản phẩm nháp và chứng nhận OCOP đã xác thực; gian hàng tự tải ảnh và tự khai chứng nhận, cả hai vào hàng chờ của sàn; hai thông báo "liên hệ quản trị sàn" biến mất.

## 2. Lane và quyền sở hữu file

Chia theo file, không theo màn hình. Một file chỉ có một lane được ghi trong suốt đợt này.

| Lane                 | Sở hữu (ghi được)                                                                                                                                                                                                                                                                                                                                                                      | Không được chạm                                    |
| :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- |
| `contract`           | `apps/api/drizzle/0048_*.sql`, `apps/api/drizzle/meta/**`, `apps/api/src/core/database/schema/**` (nếu cần), `apps/api/test/**` cho spec RLS mới, `packages/shared-types/**` (chỉ khi Q63 chốt siết schema nộp), `apps/api/openapi.json`, `packages/api-contract/src/generated.ts`                                                                                                     | mọi `modules/**`, mọi `apps/web/**`                |
| `api-catalog`        | `apps/api/src/modules/products/**`, `apps/api/src/modules/media/**`, `apps/api/src/integrations/storage/**`                                                                                                                                                                                                                                                                            | `modules/vendor-applications/**`                   |
| `api-compliance`     | `apps/api/src/modules/vendor-applications/compliance-renewals.{controller,openapi,repository,service}.ts`, `apps/api/src/modules/vendor-applications/__tests__/compliance-renewals.service.spec.ts`                                                                                                                                                                                    | các file khác của `modules/vendor-applications/**` |
| `api-onboarding`     | `apps/api/src/modules/vendor-applications/{vendor-application-review.service,vendor-applications.module,vendor-applications.service}.ts`, `apps/api/src/modules/vendor-applications/scripts/**` (mới), `apps/api/src/modules/vendor-applications/__tests__/vendor-application-review.service.spec.ts` (mới), dòng script `backfill:application-products` trong `apps/api/package.json` | `modules/products/**`, `compliance-renewals.*`     |
| `web-vendor-catalog` | `apps/web/src/features/vendor-catalog/**`, `locales/{vi,en}/vendorCatalog.json`, **một khối export** `uploadVendorMedia` trong `apps/web/src/features/vendor-ops/index.ts` (lane `vendor-ops` không mở trong đợt này; tiền lệ LANES §4u)                                                                                                                                               | mọi file khác của `features/vendor-ops/**`         |
| `web-admin-products` | `apps/web/src/features/admin-products/**`, `locales/{vi,en}/adminProducts.json`                                                                                                                                                                                                                                                                                                        | `router.tsx`, `nav.ts`                             |
| `web-compliance`     | `apps/web/src/features/compliance-review/**`, `locales/{vi,en}/compliance.json`                                                                                                                                                                                                                                                                                                        | —                                                  |
| `ui-foundation`      | `apps/web/src/shared/ui/**` — **chỉ mở nếu** `web-vendor-catalog` chứng minh primitive sẵn có (`ImageField`, `FileInput`, `UploadProgress`) không đủ cho lưới nhiều ảnh, kèm DR riêng                                                                                                                                                                                                  | —                                                  |
| `qa`                 | `apps/web/e2e/**`, `apps/api/test/e2e/**`                                                                                                                                                                                                                                                                                                                                              | mã sản phẩm                                        |

`just contract` chỉ do lane `contract` chạy, một lần ở bước 2c, để `openapi.json` và `generated.ts` không có hai người ghi.

## 3. Thứ tự thi công

```text
0 contract ──┬─► 1a api-catalog ──► 1b api-catalog (seeder) ──► 2a api-onboarding ──► 2b backfill
             │                                     │
             └─► 1c api-compliance ────────────────┴──────────────► 2c contract: just contract
                                                                          │
                                       ┌──────────────────────────────────┼─────────────────────┐
                                       ▼                                  ▼                     ▼
                              3a web-vendor-catalog             3b web-admin-products    3c web-compliance
                                       └──────────────────────────────────┴─────────────────────┘
                                                                          ▼
                                                                  4 qa ──► 5 chạy backfill (người)
```

### Bước 0 — `contract`: migration `0048`

1. Dòng `categories` "Chưa phân loại": `slug = 'chua-phan-loai'`, `is_active = false`, `ON CONFLICT (slug) DO NOTHING`.
2. `public.product_certifications_vendor_guard()` + `trg_product_certifications_vendor_guard` (`BEFORE INSERT OR UPDATE`), luật ở DR-0055 §5. `REVOKE ALL ... FROM PUBLIC` như các guard khác ở `0025`.
3. `ALTER POLICY product_images_access_policy`: nhánh `vendor` của `WITH CHECK` thêm `EXISTS (SELECT 1 FROM media_assets m WHERE m.id = asset_id AND m.vendor_id = app.vendor_id AND m.deleted_at IS NULL)`.
4. Ghi chú "Down (by hand)" ở đầu file như `0040`.

**Gate:** `pnpm db:migrate` sạch trên DB trống và trên DB đã seed. Spec tích hợp mới: gian hàng không INSERT được chứng nhận `VERIFIED` hay `is_current = true`; không UPDATE được `PENDING → VERIFIED`; vẫn INSERT được bản gia hạn `PENDING` và UPDATE được `NEED_INFO → PENDING`; không gắn được ảnh của gian hàng khác; chế độ `admin` không bị guard chặn. Bốn suite `storefront-access`, `rls-isolation`, `product-vendor-rls`, `catalog-schema` vẫn xanh.

### Bước 1a — `api-catalog`: ảnh chờ duyệt, khai mới, sửa xác minh

1. `vendor-media.service.ts`: `media_assets` không có cột mục đích, và hiện logo, ảnh bìa, ảnh sản phẩm cùng khoá `media/staging/<uuid>`. Ảnh sản phẩm đổi sang khoá `media/staging/products/<uuid>` lúc tạo upload (vẫn thoả điều kiện `startsWith('media/staging/')` của `finalizeMediaUpload`); `confirmUpload` đọc tiền tố đó để chuẩn hoá xong thì để `PENDING`, còn logo và ảnh bìa giữ `PUBLISHED`. Không đổi schema.
2. Endpoint gian hàng: `POST vendor/products/:id/images`, `DELETE vendor/product-images/:id`, `PUT vendor/products/:id/image-order`, `POST vendor/products/:id/certifications` (Q69).
3. Endpoint sàn: `GET admin/product-images`, `POST admin/product-images/:id/approval`, `POST admin/product-images/:id/rejection`. Quyền theo bàn Kiểm duyệt (DR-0043), cùng policy với kiểm duyệt sản phẩm.
4. Trường `status` trên ảnh trong chi tiết sản phẩm của gian hàng và của sàn.
5. `product-certification.service.ts` `verifyCertification`: nâng tài liệu `PENDING → VERIFIED` khi đủ điều kiện ở DR-0055 §3.
6. `submitForReview`: chặn danh mục tạm (`TODO(submit-blocks-placeholder)`, Q68). Xuất bản sản phẩm duyệt luôn ảnh `PENDING` (`TODO(publish-approves-images)`, Q66).
7. `StorageProvider.copyObject(sourceKey, targetKey)` + cài đặt R2 + hai test double trong `products/__tests__/*.integration.spec.ts`.
8. Ghi luật mới vào `docs/business-docs/` nơi DR-0025 Q27 đang được trích (ảnh sản phẩm qua duyệt).

**Gate:** unit test cho từng endpoint mới, gồm ca 403/404/409; test `verifyCertification` với tài liệu gian hàng tải; integration `vendor-products` và `admin-products` xanh; `just typecheck`, `just lint` sạch.

### Bước 1b — `api-catalog`: `ApplicationProductSeeder`

Provider mới trong `modules/products`, export qua `ProductsModule`. Nhận `tx`, gian hàng, admin, người nộp, tỉnh đã phân giải, và danh sách dòng sơ bộ kèm khoá object nguồn; sao chép object, ghi `products` + `media_assets` + `product_certifications`, trả bảng ánh xạ. Không tự mở transaction.

**Gate:** unit test: slug hợp lệ theo `ck_products_slug`; chứng nhận thoả mọi `ck_product_certifications_*`; rollback thì xoá bản sao object.

### Bước 1c — `api-compliance`: hàng chờ nhận khai mới

`renewalPredicate` nhận cả dòng mở không có chứng nhận trước; danh sách và chi tiết trả `kind`; query nhận `kind` để lọc. Chi tiết của khai mới không có khối "chứng nhận cũ".

**Gate:** `compliance-renewals.service.spec.ts` có ca khai mới; integration `compliance-renewals` xanh.

### Bước 2a — `api-onboarding`: `acceptApplication` gọi seeder

Phân giải tỉnh (Q64), kiểm dòng thiếu (Q63), gọi seeder trong cùng transaction, ghi sự kiện `APPLICATION_PRODUCTS_SEEDED`. Hình phản hồi `accept` không đổi.

**Gate:** spec mới `vendor-application-review.service.spec.ts`: hai dòng sơ bộ → hai sản phẩm `DRAFT`, hai chứng nhận `VERIFIED` hiện hành, hai asset `PRIVATE` `VERIFIED` thuộc gian hàng mới; seeder ném lỗi thì không gian hàng nào được tạo.

### Bước 2b — `api-onboarding`: script backfill

`apps/api/src/modules/vendor-applications/scripts/backfill-application-products.ts`, lệnh `pnpm --filter @repo/api backfill:application-products [--apply]`. Chọn hồ sơ `ACCEPTED` có `approved_vendor_id` mà chưa có sự kiện `APPLICATION_PRODUCTS_SEEDED`. Admin ghi vào `verified_by_user_id` là `reviewed_by_user_id` của hồ sơ.

**Gate:** chạy không `--apply` trên DB seed in đúng danh sách; chạy `--apply` hai lần, lần hai không ghi gì.

### Bước 2c — `contract`: `just contract`

Sau khi 1a, 1c, 2a đã merge vào nhánh gốc. Commit `apps/api/openapi.json` và `packages/api-contract/src/generated.ts` trong một commit riêng.

**Gate:** `just typecheck` toàn repo sạch; diff `generated.ts` chỉ chứa bảy operation mới và hai trường mới.

### Bước 3a — `web-vendor-catalog`

1. Xoá hai `ReadOnlyNote` và ba key locale (DR-0055 §4).
2. Khối ảnh: lưới, nhãn trạng thái, đặt ảnh bìa, gỡ ảnh, tải ảnh. Trang sửa gửi ngay; trang tạo giữ ở client.
3. Khối chứng nhận: biểu mẫu khai mới khi chưa có chứng nhận hiện hành, nút dẫn sang gia hạn khi đã có. Trang tạo giữ ở client.
4. Trang tạo: sau `POST vendor/products`, chạy hàng đợi ảnh rồi chứng nhận; lỗi giữa chừng thì chuyển sang trang sửa và nói rõ phần nào chưa lên.
5. Ô danh mục: sản phẩm ở danh mục tạm hiện ô trống kèm câu nhắc chọn danh mục.

**Gate:** test cho trang tạo (hàng đợi chạy đúng thứ tự, lỗi giữa chừng chuyển trang) và trang sửa (tải, gỡ, đổi bìa, khai mới); `vi` và `en` khớp; `just lint-ui` không thêm vi phạm trên file chạm.

### Bước 3b — `web-admin-products`

Chi tiết sản phẩm: nhãn trạng thái trên từng ảnh, nút duyệt và từ chối. Trang `/admin/products`: tab "Ảnh chờ duyệt" đọc `GET admin/product-images` (tab trong trang, không thêm route, nên không chạm `router.tsx`).

**Gate:** test duyệt và từ chối cập nhật cache; locale khớp.

### Bước 3c — `web-compliance`

Hàng chờ `/compliance/certifications/renewals`: bộ lọc `kind`, nhãn "Khai mới" / "Gia hạn"; màn duyệt ẩn khối "chứng nhận cũ" khi `kind = 'NEW'`.

**Gate:** test hai loại dòng; locale khớp.

### Bước 4 — `qa`

Ba kịch bản E2E: duyệt hồ sơ có hai sản phẩm → `/vendor/certifications` có hai dòng; gian hàng tải ảnh → sàn duyệt → ảnh hiện trên chi tiết sản phẩm công khai sau khi xuất bản; gian hàng khai chứng nhận mới → hàng chờ → xác minh.

**Gate:** `just verify` exit 0 trên nhánh gốc sau khi gộp mọi lane.

### Bước 5 — chạy backfill (người làm)

Ghi dữ liệu thật và sao chép object trong bucket private. Chạy không `--apply` trên môi trường đích trước, đọc báo cáo (đặc biệt các dòng bị bỏ vì Q63, Q64), rồi mới `--apply`. Không agent nào tự chạy bước này.

## 4. Câu hỏi chặn

Q63–Q69, chi tiết và đề xuất ở DR-0055 và `docs/ai/LANES.md` §3. Bước nào phụ thuộc câu nào được ghi ở cột "Phụ thuộc" của bảng trong DR. Code theo đề xuất kèm `TODO(<mã>)`; không merge bước phụ thuộc trước khi câu hỏi được chốt.

## 5. Rủi ro đã thấy

| Rủi ro                                                                                                                     | Ứng phó                                                                        |
| :------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- |
| Hồ sơ cũ có dòng thiếu trường hoặc tỉnh không khớp làm backfill bỏ sót nhiều gian hàng                                     | Bước 5 chạy liệt kê trước; báo cáo là đầu vào cho Q63, Q64                     |
| Danh mục tạm `is_active = false` bị RLS của `categories` giấu khỏi chế độ `vendor`, chi tiết sản phẩm trả `category: null` | Bước 0 thêm ca vào spec RLS; bước 1a kiểm `readProductDetail` với danh mục tạm |
| Đổi `confirmUpload` cho ảnh sản phẩm làm ảnh đang tải dở lúc deploy lệch trạng thái                                        | Chỉ ảnh xác nhận sau deploy đi đường mới; ảnh đã `PUBLISHED` không bị đụng     |
| Trigger guard chặn nhầm đường gia hạn và bổ sung hồ sơ của DR-0054                                                         | Gate bước 0 kiểm chính hai đường đó                                            |
