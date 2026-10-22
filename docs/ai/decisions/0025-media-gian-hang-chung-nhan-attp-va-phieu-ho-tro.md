---
id: DR-0025
title: '`media_assets` mang `vendor_id`; logo gian hàng không qua duyệt còn tài liệu chứng nhận thì có; phiếu hỗ trợ đòi đăng nhập'
status: Đã chốt
date: 2026-10-22
lane: vendor-ops
author: Solution Architect / Opus 5
scope: plan/07-vendor-compliance-aftersales.md, apps/api/src/core/database/schema/media-assets.ts, apps/api/src/modules/media/**, apps/api/drizzle/**
---

## Bối cảnh

`plan/07-vendor-compliance-aftersales.md` §7 để mở sáu câu riêng của nó cộng một câu trùng với
`plan/06` (mã chính thức Q26–Q31 ở `docs/ai/LANES.md` §3; Q25 đã chốt ở
[DR-0024](0024-be-mat-tu-phuc-vu-cua-gian-hang.md)). Q26 chặn toàn bộ đợt 2, vì cả ba tính năng đều
dừng ở chỗ gian hàng không có đường đẩy tệp lên hệ thống: `admin-media.controller.ts:34-35` gác cả
controller bằng `can('manage', 'all')`, và `media_assets_access_policy`
(`0003_medical_micromax.sql:115-130`) chỉ có nhánh `admin` và `public`.

Người chủ phiên giao quyền chốt ngày 2026-10-22: "11 câu bạn quyết". DR này vì vậy ở trạng thái
`Đã chốt` dù có đổi schema, cùng căn cứ đã dùng ở DR-0011, DR-0012 và DR-0013.

## Quyết định

**Q26 — `media_assets` nhận một cột `vendor_id` nullable** trỏ `vendors.id`, `ON DELETE RESTRICT`.
Asset do quản trị sàn tạo để `NULL`; asset do gian hàng tạo mang id gian hàng, do server đặt từ
`app.vendor_id`, không nhận từ client. Nhánh `vendor` của `media_assets_access_policy` so sánh thẳng
cột đó. **Không** cô lập theo `created_by_user_id`.

**Q27 — Logo và ảnh bìa gian hàng không qua duyệt; tài liệu chứng nhận thì có.** Server ánh xạ
`purpose` sang cả ba thứ cùng lúc, và gian hàng không gửi lên thứ nào trong ba:

| `purpose`                | `visibility` | Bucket  | Tiền tố key              | `status` sau khi finalize |
| :----------------------- | :----------- | :------ | :----------------------- | :------------------------ |
| `STORE_LOGO`             | `PUBLIC`     | chung   | `vendor-branding/`       | `PUBLISHED`               |
| `STORE_COVER`            | `PUBLIC`     | chung   | `vendor-branding/`       | `PUBLISHED`               |
| `PRODUCT_IMAGE`          | `PUBLIC`     | chung   | `vendor-products/`       | `PUBLISHED`               |
| `CERTIFICATION_DOCUMENT` | `PRIVATE`    | private | `vendor-certifications/` | `PENDING`                 |

Đổi lại cho việc logo lên thẳng: mỗi lần đổi logo hoặc ảnh bìa ghi một dòng `audit_logs`, và quản trị
sàn gỡ được bằng `PATCH admin/vendors/:id/profile` đã có.

**Q28 — Ngưỡng "sắp hết hạn" là 30 ngày.** Mapper backend trả `expiringSoon` khi
`expires_at > now() AND expires_at <= now() + interval '30 days'`. Hằng số đặt một chỗ trong backend;
frontend không tự tính lại.

**Q29 — Không có bảng nối giữa chứng nhận cơ sở và sản phẩm.** Giấy ATTP cấp cho cơ sở áp cho mọi sản
phẩm của cơ sở đó. Nút `Xem sản phẩm liên kết` của Figma điều hướng tới `/vendor/products`, không lọc
gì thêm.

**Q30 — Mở phiếu hỗ trợ đòi đăng nhập.** `POST support-tickets` chạy qua `runAsCustomer`;
`customer_user_id` là `NOT NULL`. Khách chưa đăng nhập thấy đường dẫn tới hotline và email trong chân
trang, không thấy form.

**Q31 — Phiếu `ESCALATED` vẫn thuộc về gian hàng.** Gian hàng vẫn đọc phiếu và vẫn gửi được tin nhắn;
nhánh RLS `vendor` không lọc theo `status`. Thứ duy nhất đổi khi leo thang: gian hàng **không** chuyển
được phiếu ra khỏi `ESCALATED`, nên không tự đóng được phiếu đang tranh chấp. Chỉ `admin` chuyển
`ESCALATED → RESOLVED | CLOSED`.

## Vì sao

**Q26.** `app.vendor_id` là gốc của mọi quyết định cô lập trong repo — `vendors.ts:20-22` nói thẳng
điều đó, và mọi policy từ `0017_vendor_scoped_rls.sql` tới `0019_slimy_clea.sql` đều so theo nó. Cô
lập `media_assets` theo `created_by_user_id` tạo ra một bảng duy nhất chạy mô hình khác với phần còn
lại, và hệ quả nghiệp vụ thì sai hẳn: một `STAFF` tải logo lên rồi nghỉ việc, `OWNER` không sửa được
asset của chính gian hàng mình. `ON DELETE RESTRICT` khớp với cách `vendors.logo_asset_id` và
`product_certifications.document_asset_id` đã tham chiếu bảng này — không ai được xoá một asset đang
có người trỏ tới.

**Q27.** Hai loại tệp có hai mức rủi ro khác nhau, nên xếp chúng cùng một luồng duyệt là sai ở cả hai
đầu. Tài liệu chứng nhận là căn cứ pháp lý để sàn gắn huy hiệu lên mặt tiền — nó **phải** được người
đọc trước khi có hiệu lực, và nó là giấy tờ của một tổ chức nên không được đọc bằng URL không ký
(DR-0023 đã đóng đúng lỗ này cho `vendor-applications/`). Logo thì ngược lại: nó không chứng minh gì,
và bắt nó chờ duyệt nghĩa là một HTX đổi logo xong nhìn thấy logo cũ trong vài ngày, rồi mở phiếu hỗ
trợ hỏi vì sao. Rủi ro còn lại — một logo không phù hợp — được xử bằng dấu vết và nút gỡ, không bằng
việc chặn trước mọi lần đổi.

**Q28.** Ba mươi ngày là khoảng đủ để một HTX chuẩn bị hồ sơ gia hạn với cơ quan cấp, và đủ ngắn để
cảnh báo không trở thành nền. Đặt hằng số ở backend vì cùng con số đó sẽ được dùng cho thông báo
nhắc hạn, và hai nơi giữ hai con số là hai màn hình nói hai chuyện.

**Q29.** Một bảng nối chỉ có nghĩa khi tồn tại một chứng nhận cơ sở áp cho _một phần_ sản phẩm của cơ
sở. Giấy ATTP không hoạt động như vậy: nó cấp cho địa điểm sản xuất và phủ mọi thứ làm ra ở đó. Dựng
bảng nối cho một quan hệ luôn là "tất cả" là dựng một bảng chỉ để điền đầy nó. Sao OCOP — thứ **có**
gắn với từng sản phẩm — đã có `product_certifications`.

**Q30.** Một phiếu hỗ trợ không có danh tính thì không có đường trả lời, và một hộp thư mở cho người
lạ là bề mặt spam mà không ai trong đợt này có công cụ để dọn. Phần kỹ thuật cũng chỉ một chiều:
`transaction.manager.ts:52` chỉ đặt `app.user_id` ở mode `customer`, và mode `public` chạy
`SET TRANSACTION READ ONLY` (dòng 57-59), nên một `INSERT` ở ngữ cảnh ẩn danh không chạy được dù policy
có cho phép.

**Q31.** Leo thang là lời nhờ sàn phân xử, không phải lệnh tịch thu phiếu. Khoá gian hàng khỏi hội
thoại ngay lúc sàn cần nghe cả hai bên là bỏ mất một nửa lời khai. Thứ thật sự phải khoá là quyền kết
thúc: nếu gian hàng còn đóng được phiếu đang tranh chấp thì "leo thang" không có hiệu lực nào cả.

## Phương án đã loại và vì sao

| Phương án                                                          | Vì sao loại                                                                                               |
| :----------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| Cô lập `media_assets` theo `created_by_user_id` (Q26)              | Một bảng chạy mô hình khác cả schema; `STAFF` nghỉ việc là khoá asset của gian hàng                       |
| Mọi asset của gian hàng đều chờ sàn duyệt (Q27)                    | Logo không chứng minh gì; bắt chờ duyệt đổi một thao tác tức thời thành một phiếu hỗ trợ                  |
| Mọi asset của gian hàng lên thẳng, kể cả tài liệu chứng nhận (Q27) | Huy hiệu trên mặt tiền sẽ dựa vào giấy chưa ai đọc; và tài liệu pháp lý vào bucket công khai — lỗ DR-0023 |
| Cho client gửi `visibility` kèm yêu cầu upload (Q27)               | Một field cho phép tự nâng quyền; `purpose` suy ra được mọi thứ cần                                       |
| Bảng nối `vendor_certification_products` (Q29)                     | Quan hệ luôn là "tất cả"; bảng chỉ để điền đầy                                                            |
| Cho khách vãng lai mở phiếu kèm email (Q30)                        | Không có đường trả lời đáng tin; mode `public` lại là read-only nên vẫn phải dựng luồng xác thực nhẹ      |
| Khoá gian hàng khỏi phiếu `ESCALATED` (Q31)                        | Sàn phân xử mà chỉ nghe một bên                                                                           |

## Phạm vi ảnh hưởng

- File chạm khi thi công: `apps/api/src/core/database/schema/media-assets.ts` (+1 cột),
  `apps/api/drizzle/**` (migration mới: cột `vendor_id`, nhánh `vendor` của
  `media_assets_access_policy`, hai bảng mới của `plan/07` §3.2 và §4.2),
  `apps/api/src/modules/media/vendor-media.controller.ts` (mới).
- Blast radius của `media_assets`: `vendors.logo_asset_id`, `vendors.cover_asset_id`,
  `product_images.asset_id`, `product_certifications.document_asset_id`. Thêm một cột nullable không
  đụng bốn chỗ đó; đổi policy thì có — mọi truy vấn media ở mode `vendor` hôm nay trả 0 dòng, nên
  không có hành vi cũ nào để làm hỏng.
- Có đổi hợp đồng API / schema không: **có** — một cột mới trên `media_assets`, hai bảng mới. Chốt
  theo thẩm quyền người chủ phiên giao ngày 2026-10-22 (xem Bối cảnh).

## Lệch Figma

| Figma                                                        | Dùng thay                                                                       | Vì sao                                         |
| :----------------------------------------------------------- | :------------------------------------------------------------------------------ | :--------------------------------------------- |
| `Xác thực & cập nhật` như thao tác tức thời cho mọi thay đổi | Tức thời với logo và ảnh bìa; tài liệu chứng nhận hiện trạng thái chờ thẩm định | Hai loại tệp, hai mức rủi ro                   |
| `Xem sản phẩm liên kết` gợi ý một liên kết thật              | Điều hướng tới `/vendor/products`, không lọc                                    | Giấy ATTP của cơ sở phủ mọi sản phẩm của cơ sở |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — Q26–Q31 chuyển sang `Đã chốt`
- [x] `plan/07-vendor-compliance-aftersales.md` §2, §3, §4, §7
- [x] `docs/ai/decisions/README.md`
- [ ] `docs/rules/11-ui-design-system.md` — không chạm
