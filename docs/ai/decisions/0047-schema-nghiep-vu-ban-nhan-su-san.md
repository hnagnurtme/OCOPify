---
id: DR-0047
title: Pha 3 của `plan/10` thêm sáu migration `0038`–`0043`; mọi bảng mới chỉ ghi ở chế độ `admin`, gian hàng và khách chỉ đọc dòng của mình, và khoá vendor/buyer bằng FK ghép
status: Đã chốt
date: 2026-11-06
lane: contract
author: Contract / Opus 5.5
scope: apps/api/drizzle/0038..0043, apps/api/drizzle/meta/_journal.json, apps/api/src/core/database/schema/**, apps/api/src/core/database/__tests__/platform-staff-schema.integration.spec.ts, apps/api/src/core/database/seed-master-data.ts, turbo.json
---

## Bối cảnh

`plan/10` §3 Pha 3 giao lane `contract` sáu bước migration (3a–3f) cho ba bàn nhân sự sàn. Phạm vi từng bảng đã được người dùng duyệt qua `plan/10` §2 và §6 ngày 2026-11-06 (Q47–Q54). Plan không nói tên cột cụ thể, giá trị enum, hay chế độ RLS của từng bảng. DR này ghi các lựa chọn đó.

Figma đã đọc để lấy giá trị enum:

- `226:13721` (modal Từ chối hồ sơ): dropdown chỉ có placeholder "Chọn lý do...", không có danh sách lý do.
- `504:50363` (Hồ sơ quá hạn SLA 24 giờ): cột "Mức độ" có "Cao", "Nghiêm trọng". Cột "Trạng thái" có "Mới tiếp nhận", "Đang thẩm định", "Chờ đối chiếu", "Tạm giữ". Cột "Leo thang" có "Đã gửi TP", "Chưa gửi".

## Quyết định

**1. Sáu migration, mỗi bước một file và một commit**

| Bước | Migration                                | Nội dung                                                                                                                                                          |
| :--- | :--------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3a   | `0039_vendor_applications_review_queue`  | `rejection_reason_code`, `assigned_reviewer_id`, `severity`, `review_hold_status`, `escalated_at`, `escalated_to`, trigger `trg_vendor_applications_review_guard` |
| 3b   | `0040_product_certifications_renewal`    | `renews_certification_id` (FK ghép tự trỏ, cùng sản phẩm), trạng thái `NEED_INFO`, `review_note`                                                                  |
| 3c   | `0041_payout_batches`                    | `payout_batches`, `payout_items`, `payout_item_sub_orders`, hàm `deny_non_admin_delete()`                                                                         |
| 3d   | `0042_refund_scope_shipping_adjustments` | `refunds.refund_scope`, `prorata_basis_minor`, `vendor_borne_minor`, `platform_borne_minor`; bảng `shipping_adjustments`                                          |
| 3e   | `0043_tax_exports`                       | `tax_exports`, `tax_validation_issues`                                                                                                                            |
| 3f   | `0044_disputes_rto`                      | `disputes`, `dispute_evidence`, `rto_assessments`, `carrier_call_logs`                                                                                            |

**2. RLS — một policy mỗi bảng, ENABLE + FORCE, `TO boilerplate_app, boilerplate_owner`**

- Ghi (INSERT/UPDATE) chỉ ở chế độ `admin` cho mọi bảng mới. Service của ba bàn chạy qua `runAsAdmin`, giống `RefundService` hiện nay.
- Đọc:

| Bảng                                                                                | `admin` | `vendor` (dòng của mình)     | `customer` (dòng của mình)  | `public` |
| :---------------------------------------------------------------------------------- | :------ | :--------------------------- | :-------------------------- | :------- |
| `payout_batches`, `tax_exports`, `tax_validation_issues`, `carrier_call_logs`       | có      | không                        | không                       | không    |
| `payout_items`, `payout_item_sub_orders`, `shipping_adjustments`, `rto_assessments` | có      | có                           | không                       | không    |
| `disputes`                                                                          | có      | có                           | có (`buyer_id`)             | không    |
| `dispute_evidence`                                                                  | có      | có, qua `disputes.vendor_id` | có, qua `disputes.buyer_id` | không    |

- `tax_validation_issues` có `vendor_id` nhưng vẫn chỉ `admin`: gian hàng không có màn nào cho nó, và `detail` nói về CCCD và tài khoản.
- Policy `FOR ALL` cho DELETE đi qua chỉ bằng `USING`. Một chế độ đọc được dòng vì thế cũng xoá được dòng. Hàm mới `public.deny_non_admin_delete()` gắn `BEFORE DELETE` trên mọi bảng mà `vendor` hoặc `customer` đọc được, và từ chối DELETE ngoài chế độ `admin` (mã `42501`).
- `vendor_applications`: người nộp ghi dòng của mình ở chế độ `customer` (policy `0002`). Sáu cột duyệt mới là của sàn, nên trigger `trg_vendor_applications_review_guard` từ chối mọi thay đổi trên chúng ngoài chế độ `admin`. Đây là cách `0033` đã làm với `products`.

**3. Khoá vendor và buyer bằng FK ghép, không bằng trigger**

- Thêm ba unique index chỉ để làm đích FK: `uq_sub_orders_id_vendor`, `uq_sub_orders_id_buyer`, `uq_shipments_id_vendor`. `id` đã unique, nên ba index này chỉ mở rộng khoá.
- `payout_item_sub_orders`, `shipping_adjustments`, `rto_assessments`, `disputes` trỏ `(sub_order_id, vendor_id)`, `(shipment_id, vendor_id)`, `(sub_order_id, buyer_id)`. RLS của các bảng này lọc theo `vendor_id`/`buyer_id` của chính dòng, nên nếu hai cột đó lệch với đơn con thì dữ liệu lộ sang gian hàng khác. FK ghép làm việc đó không thể xảy ra.

**4. Giá trị enum đã chọn**

- `vendor_applications.rejection_reason_code`: `INVALID_DOCUMENTS`, `INFORMATION_MISMATCH`, `INELIGIBLE_PRODUCTS`, `CERTIFICATION_INVALID`, `DUPLICATE_APPLICATION`, `OTHER`. Chỉ có trên dòng `REJECTED`. `TODO(plan10-3a-reason-codes)`.
- `severity`: `NORMAL` (mặc định), `HIGH` ("Cao"), `CRITICAL` ("Nghiêm trọng").
- `review_hold_status`: `NULL`, `ON_HOLD` ("Tạm giữ"), `AWAITING_CROSSCHECK` ("Chờ đối chiếu"). "Mới tiếp nhận" và "Đang thẩm định" phân biệt bằng `assigned_reviewer_id`.
- `escalated_at` và `escalated_to` cùng có hoặc cùng không. Q48: người nhận là quản trị tổng (`platform_desk IS NULL`). CHECK không đọc được `users`, nên service kiểm.
- `payout_batches.status`: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PAID`, `CANCELLED`. `APPROVED`/`PAID` cần đã khoá số liệu (`locked_at`) và có người duyệt. Một kỳ sống (khác `CANCELLED`) cho mỗi khoảng ngày.
- `payout_items.status`: `PENDING`, `APPROVED`, `PAID`, `FAILED`, `ON_HOLD`. `net = gross − commission − deduction`. `APPROVED`/`PAID` cần đủ mã ngân hàng, số tài khoản, chủ tài khoản. `PAID` cần `payment_order_code` (mã lệnh chi).
- `refunds.refund_scope`: `FULL` (mặc định, mọi dòng cũ), `PARTIAL`. `PARTIAL` cần `sub_order_id`, `prorata_basis_minor` và cặp `vendor_borne_minor` + `platform_borne_minor` cộng đúng bằng `amount_minor`.
- `shipping_adjustments.status`: `PENDING`, `DEDUCTED`, `DISPUTED` (cần ghi chú), `WAIVED`. `adjustment_minor = actual_fee_minor − declared_fee_minor`, được âm.
- `tax_exports.format`: chỉ `EXCEL` (Q54). Thêm `XML` bằng migration khi có mẫu, `TODO(tax-xml-format)`.
- `tax_validation_issues.field`: `TAX_ID`, `CCCD`, `BANK_ACCOUNT`, `ADDRESS`. `status`: `OPEN`, `RESOLVED`, `IGNORED` (cần ghi chú).
- `disputes.reason_code`: `QUALITY_ISSUE`, `DAMAGED`, `WRONG_ITEM`, `MISSING_ITEM`, `NEAR_EXPIRY`, `OTHER`. Quyết định ghi `decided_by_actor` là `USER` (kèm `decided_by_user_id`) hoặc `SYSTEM_CRON` (job Q51, không có user). `REJECTED` cần ghi chú; duyệt cần `approved_amount_minor ≤ claimed_amount_minor`; `RETRIEVING` cần vận đơn thu hồi cùng gian hàng. Mỗi đơn con một tranh chấp đang mở.
- `dispute_evidence.kind`: `PRODUCT_PHOTO`, `PACKAGING_PHOTO`, `EXPIRY_LABEL`, `UNBOXING_VIDEO`, `CHAT_SCREENSHOT`, `OTHER`. Đúng một trong `media_asset_id` hoặc `external_url` (`https://`), vì DTO hoàn tiền hiện nhận URL.
- `rto_assessments.status`: `PENDING`, `CUSTOMER_FAULT` (cần `customer_charge_minor`), `CARRIER_FAULT` (cần `carrier_compensation_minor`), `CLOSED`.
- `carrier_call_logs.source`: `MOCK_CARRIER` (mặc định, Q53), `CARRIER_API`, `MANUAL`. Không lưu số điện thoại.

**5. Seed và turbo**

- `seed-master-data.ts`: voucher `*15A`–`*15E` hết hạn 90 ngày sau lúc chạy. Chứng nhận OCOP cấp một năm trước lúc chạy và hết hạn hai năm sau. Hai ngày cố định cũ (`2026-10-30`, `2028-12-31`) làm seed vỡ hoặc sinh dữ liệu hết hạn khi chạy muộn.
- `turbo.json` thêm task `db:seed-master`, giống `db:seed`, cộng hai biến `OCOP_MASTER_DATASET`, `OCOP_ADMIN_UNITS`.

## Vì sao

1. **Ghi chỉ ở `admin` là mặc định an toàn nhỏ nhất.** Mọi luồng ghi tương ứng (hoàn tiền, đối soát, chi trả) đã chạy qua `runAsAdmin`. Mở ghi cho `vendor`/`customer` thì CASL phải là lớp chặn duy nhất, trái ADR-0003.
2. **Gian hàng đọc dòng của mình** ở các bảng có tiền của họ (`payout_items`, `shipping_adjustments`, `rto_assessments`, `disputes`), vì sao kê và khấu trừ là thứ gian hàng có quyền biết. Chưa có màn nào dùng; mở đọc bây giờ để lane sau không phải sửa policy.
3. **Lỗ DELETE của `FOR ALL` là có thật.** Postgres không áp `WITH CHECK` cho DELETE. Đã thử bằng psql ngày 2026-11-06 trên bảng có sẵn `refunds` (policy `0026`, cùng dạng): vai `boilerplate_app`, chế độ `vendor`, `DELETE FROM refunds WHERE refund_code = ...` trả `DELETE 1` cho dòng hoàn tiền của chính gian hàng đó. Với trigger mới, cùng lệnh trên `payout_item_sub_orders` và `dispute_evidence` trả `42501`.
4. **FK ghép** rẻ hơn trigger và không bỏ sót đường ghi nào. `0004` đã dùng cách này cho `product_certifications` → `products(id, vendor_id)`.

## Phương án đã loại và vì sao

| Phương án                                                     | Vì sao loại                                                                                                       |
| :------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------- |
| Hai policy (một `FOR SELECT`, một `FOR INSERT/UPDATE/DELETE`) | AGENTS.md §4: đúng một policy mỗi bảng                                                                            |
| `REVOKE DELETE` cho `boilerplate_app` trên bảng mới           | Chế độ `admin` vẫn cần xoá (huỷ kỳ chi trả xoá dòng sao kê trước)                                                 |
| Thêm cột `payout_item_id` vào `sub_orders`                    | Sửa bảng nóng của luồng đặt hàng. Bảng nối với `UNIQUE (sub_order_id)` cho cùng bảo đảm "một đơn con chi một lần" |
| `vendor_certifications` cho gia hạn OCOP                      | Q49 chốt `product_certifications`                                                                                 |
| `customer_user_id` trên `disputes` (chữ của Q52)              | `orders`, `sub_orders`, `refunds` đều gọi người mua là `buyer_id`; giữ một tên                                    |
| Cho `tax_exports.format` cả `XML` ngay                        | Q54: XML tắt đến khi có mẫu. CHECK hẹp ngăn một dòng XML lọt vào trước                                            |
| Đặt tên `escalated_to_user_id`                                | Plan và lệnh giao việc ghi `escalated_to`; giữ đúng tên đã duyệt                                                  |

## Phạm vi ảnh hưởng

- File chạm: sáu file migration, `_journal.json`, `schema/{vendor-applications,product-certifications,payout-batches,refunds,shipping-adjustments,shipments,sub-orders,tax-exports,disputes,index}.ts`, test tích hợp mới `platform-staff-schema.integration.spec.ts` (viết, **chưa chạy**: DB dùng chung với ba lane bàn), `seed-master-data.ts`, `turbo.json`.
- Kiểu `ProductCertificationStatus` thêm `NEED_INFO`. `pnpm --filter @repo/api typecheck` xanh, nhưng DTO/mapper nào liệt kê trạng thái chứng nhận bằng `z.enum` sẽ từ chối dòng `NEED_INFO` khi lane `compliance` bắt đầu ghi nó ở bước 4b.
- `Refund` có thêm bốn trường; không code nào ghi chúng.
- Có đổi hợp đồng API / schema không: **có**, chỉ schema, chỉ thêm. Không endpoint, DTO hay `openapi.json` nào đổi. Phạm vi bảng do người dùng duyệt qua `plan/10` §2, §3 Pha 3 và §6 ngày 2026-11-06; người dùng giao toàn quyền và dặn không hỏi thêm, nên chi tiết cột ở đây được chốt theo phương án nhỏ nhất an toàn.

## Điểm mở, gắn TODO trong code

- `TODO(plan10-3a-reason-codes)`: Figma không có danh sách lý do từ chối. Lane `compliance` hoặc người dùng đổi danh sách bằng migration mới.
- `TODO(tax-xml-format)` (Q54).
- `TODO(Q51)`, `TODO(Q52)`, `TODO(Q53)`: ngưỡng 150k, hạn mức 12 tháng trượt, nguồn nhật ký cuộc gọi nằm ở service lane `dispute` bước 4f.
- Nợ có sẵn, không sửa ở đây: `refunds`, `sub_orders`, `shipments`, `orders`... dùng policy `FOR ALL` mở `USING` cho `vendor`/`customer`, nên cùng lỗ DELETE ở mục "Vì sao" 3. Ghi ở `LANES.md` cột "Chặn bởi" của lane `contract`.

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md`: dòng lane `contract` của đợt bảy
- [x] `plan/10-platform-staff-roles.md` §3.1: dòng 3a–3f
- [x] `docs/ai/decisions/README.md`: dòng DR-0047
