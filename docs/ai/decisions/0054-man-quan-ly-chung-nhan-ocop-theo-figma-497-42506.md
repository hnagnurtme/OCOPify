---
id: DR-0054
title: 'Màn `Quản lý chứng nhận OCOP` (`497:42506`) dựng theo bảng chứng nhận sao của sản phẩm, kèm cột gia hạn và nhắc hạn, thay cho dải hai ô của DR-0030 §5'
status: Đã chốt
date: 2026-11-06
lane: vendor-ops + vendor-catalog + compliance
author: Solution Architect / Sonnet 5.5
scope: apps/web/src/features/vendor-ops/**, apps/api/src/modules/products/**, apps/api/src/modules/vendor-applications/**, locales/{vi,en}/vendorOps.json
---

## Bối cảnh

Người chủ phiên chọn cả hai hướng: thêm field API để đủ 4 ô số liệu, và dựng lại trang theo bảng Figma kèm cột gia hạn và nhắc hạn. Hướng thứ hai ghi đè [DR-0030](0030-bon-man-vendor-con-lai-theo-figma.md) §5.

Khi đọc code để làm, phát hiện DR-0030 §5 dựa trên một giả định sai: trang `/vendor/certifications` hiện đọc bảng `vendor_certifications` (giấy phép cấp cho cả HTX: `FOOD_SAFETY`, `ORGANIC`, `VIETGAP`, `HACCP`, `ISO`, `OTHER`). Dữ liệu Figma `497:42506` là **chứng nhận sao OCOP của từng sản phẩm** (`HG-OCOP-2023-0142 · 5 sao`, "06 sản phẩm liên kết", "04 sản phẩm bị ẩn"), tức bảng `product_certifications`. Hai bảng là hai tập dữ liệu khác nhau, không phải hai bản vẽ của một bề mặt.

## Sự kiện đã kiểm trong code

| Điều Figma vẽ                         | Có sẵn?                                                                                         | Nguồn                                                                      |
| :------------------------------------ | :---------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| Danh sách chứng nhận sao              | Có, đọc được                                                                                    | `GET /vendor/product-certifications` (`vendor-products.controller.ts:194`) |
| Trạng thái hiệu lực / sắp hết hạn     | Có, suy từ `expires_at` + ngưỡng 30 ngày                                                        | `vendor-ops.constants.ts`                                                  |
| Sản phẩm bị ẩn khi hết hạn            | Có cơ chế: worker quét 15 phút, ẩn sản phẩm có chứng nhận hiện hành đã hết hạn                  | `compliance-certification-expiry.worker.ts`                                |
| Đếm hiệu lực / hết hạn / sản phẩm ẩn  | Chưa có field trong `meta`; chỉ có `expiringSoonCount` ở endpoint `vendor_certifications`       | `vendor-certifications.service.ts:72`                                      |
| "06 sản phẩm liên kết" mỗi chứng nhận | Chưa rõ: `product_certifications` gắn **một** sản phẩm (`product_id`), không gắn nhiều          | `product-certifications.ts`                                                |
| Nộp hồ sơ gia hạn từ phía gian hàng   | **Không có.** Chưa đường ghi nào đặt `renews_certification_id` hay đưa `NEED_INFO` về `PENDING` | `LANES.md` dòng lane `compliance`, `TODO(plan10-4b-vendor-renewal)`        |
| Lịch nhắc 90/60/30 ngày, "Đã gửi"     | **Không có.** Không có bảng hay worker gửi nhắc; chỉ có worker ẩn sản phẩm                      | tìm `reminder` trong `modules/` không ra                                   |
| Kênh Email / Zalo / Trong ứng dụng    | Chưa kiểm tra từng kênh; chưa thấy mã gửi theo mốc hạn                                          | —                                                                          |
| Ba tệp tải lên mỗi hồ sơ (PDF, zip)   | Không: mỗi chứng nhận chỉ có một `document_asset_id`                                            | `product-certifications.ts`                                                |

## Quyết định đề xuất

1. **Nguồn dữ liệu của bảng** là `product_certifications` qua `GET /vendor/product-certifications`. Trang `vendor_certifications` hiện có (giấy phép HTX) giữ nguyên nhưng không còn là thân của màn này; chỗ đặt nó (tab hay trang riêng) cần người chốt.
2. **Bốn ô số liệu** đếm trên toàn gian hàng, do server tính, thêm vào `meta` của endpoint trên: `validCount`, `expiringSoonCount`, `expiredCount`, `hiddenProductCount`. Đây là thay đổi hợp đồng API, nên DR này ở trạng thái `Đề xuất` (rule 12 §D2) và cần `just contract` sau khi code.
3. **Bảng và cột trái** dựng theo Figma: hàng chứng nhận có con dấu, số hiệu + số sao, hiệu lực còn bao nhiêu ngày, liên kết, pill trạng thái; hàng hết hạn tô nền đỏ nhạt.
4. **Cột phải (300px)**: thẻ `Lịch cảnh báo tự động` và thẻ `Sản phẩm bị ẩn`.
5. **Luồng gia hạn ba bước** (`Tải hồ sơ → Kiểm tra → Gửi xét duyệt`) cần endpoint ghi mới ở `modules/products`: tạo bản gia hạn đặt `renews_certification_id`, nộp lại từ `NEED_INFO` về `PENDING`. Việc này đã được ghi là TODO của lane `compliance`.

## Câu hỏi cần người chốt trước khi viết code

| #   | Câu hỏi                                                                                                                                                  | Đề xuất mặc định                                                        |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| Q1  | "Liên kết 06 sản phẩm" nghĩa là gì khi một chứng nhận gắn đúng một sản phẩm? Đếm biến thể, hay một chứng nhận phủ nhiều sản phẩm (cần đổi schema)?       | Đếm số biến thể của sản phẩm đó; không đổi schema                       |
| Q2  | Lịch nhắc 90/60/30 ngày: chỉ **hiển thị** mốc suy từ `expires_at` (không có chữ "Đã gửi"), hay xây worker gửi thật qua Trung tâm thông báo, email, Zalo? | Chỉ hiển thị mốc, nhãn `Đã qua mốc` / `Sắp tới`; không hứa kênh chưa có |
| Q3  | Trang giấy phép HTX (`vendor_certifications`) đi đâu khi màn này chiếm `/vendor/certifications`?                                                         | Giữ làm tab thứ hai cùng trang                                          |
| Q4  | Gia hạn nhiều tệp (PDF + zip ảnh bao bì) hay một tệp như schema hiện tại?                                                                                | Một tệp; không đổi schema                                               |
| Q5  | Có làm endpoint ghi gia hạn phía gian hàng ở đợt này không? Không làm thì luồng ba bước chỉ vẽ, không nộp được.                                          | Làm, vì không có nó nút `Nộp hồ sơ gia hạn` không dùng được             |

## Phương án đã loại và vì sao

| Phương án                                              | Vì sao loại                                                                                 |
| :----------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| Giữ dữ liệu `vendor_certifications`, chỉ thêm 4 ô      | Số "sản phẩm bị ẩn" và "06 sản phẩm liên kết" không tồn tại trên bảng này; ô đếm sẽ nói dối |
| Hiển thị "Đã gửi · 02/10/2026" như Figma               | Không có bản ghi gửi nhắc nào; chữ "Đã gửi" sẽ là dữ liệu bịa                               |
| Đếm hiệu lực / hết hạn trên 20 dòng của trang hiện tại | Sai ở mọi trang trừ trang cuối (lý do DR-0030 đã loại)                                      |

## Phạm vi ảnh hưởng

- File chạm (dự kiến): `apps/api/src/modules/products/{vendor-products.service,products.repository,product.mapper}.ts`, DTO `meta`, `apps/api/openapi.json`, `packages/api-contract/src/generated.ts`, `apps/web/src/features/vendor-ops/{pages,components}/**`, `locales/{vi,en}/vendorOps.json`, thêm endpoint ghi gia hạn ở `modules/products`.
- Blast radius: `useVendorCertifications` (vendor-catalog) có 7 nơi gọi, gồm `ocop-alert.tsx` và `vendor-products-page.tsx`; thêm field vào `meta` là thay đổi cộng thêm, không làm vỡ chỗ gọi nào.
- Có đổi hợp đồng API / schema không: **có** (field `meta` mới; endpoint gia hạn mới; schema **không** đổi nếu theo mặc định Q1, Q4). DR này ở trạng thái `Đề xuất` và chờ người chốt.

## Lệch Figma (nếu có)

| Figma                                       | Dùng thay                                        | Vì sao                                                                                                                 |
| :------------------------------------------ | :----------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| "Đã gửi · 02/10/2026" ở mốc 90 ngày         | `Đã qua mốc` (theo mặc định Q2)                  | Chưa có bản ghi gửi nhắc                                                                                               |
| Ba tệp tải lên                              | Một tệp (theo mặc định Q4)                       | Schema một `document_asset_id`                                                                                         |
| Chip kênh `Email`, `Zalo`, `Trong ứng dụng` | Bỏ chip (Q2)                                     | Chưa có mã gửi theo kênh                                                                                               |
| Nút `Lưu nháp` ở thẻ gia hạn                | Bỏ                                               | API không có trạng thái nháp cho chứng nhận sao: bản gia hạn nộp là `PENDING` ngay                                     |
| Thẻ gia hạn chỉ có danh sách tệp            | Thêm số hiệu, cơ quan cấp, ngày cấp, hạn         | Bản gia hạn là chứng nhận mới; sàn không duyệt được tệp thiếu bốn trường này                                           |
| Danh sách `Sản phẩm bị ẩn`                  | Tên sản phẩm của chứng nhận hiện hành đã hết hạn | Số liệu `hiddenProductCount` do server; tên suy từ hàng đã hết hạn, có thể hiện trước khi worker quét (tối đa 15 phút) |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md`
- [ ] `plan/HANDOFF.md`

## Đã làm (2026-11-06)

- API: `meta.stats` (`validCount`, `expiringSoonCount`, `expiredCount`, `hiddenProductCount`) và `variantCount`, `renewsCertificationId`, `reviewNote` trên mỗi dòng của `GET /vendor/product-certifications`; endpoint mới `POST /vendor/product-certifications/:id/renewal`. Không đổi schema DB. `just contract` đã chạy.
- Web: `/vendor/certifications` có hai tab (`?tab=licenses` cho giấy phép HTX); tab mặc định là bảng chứng nhận sao với bốn ô số liệu, thẻ gia hạn, thẻ lịch cảnh báo, thẻ sản phẩm ẩn. `certification-metrics.tsx` (hai ô của DR-0030 §5) đã xóa.
- Test: 4 test service gia hạn, 2 test tab OCOP; test giấy phép chuyển sang `?tab=licenses`.
- Bổ sung hồ sơ: `POST /vendor/product-certifications/:id/resubmission` đưa bản `NEED_INFO` về `PENDING` và xóa ghi chú của sàn; thẻ gia hạn hiện ghi chú và nút `Gửi bổ sung`.
- Chưa làm: test tích hợp RLS cho endpoint gia hạn (cần Postgres), `just verify` toàn repo.
