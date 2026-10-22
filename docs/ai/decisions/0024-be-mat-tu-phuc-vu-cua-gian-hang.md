---
id: DR-0024
title: Voucher gian hàng thuộc quyền OWNER và ADMIN; huy hiệu cạnh tên gian hàng nói trạng thái hoạt động, không nói "đã xác minh"
status: Đã chốt
date: 2026-10-22
lane: vendor-ops
author: Solution Architect / Opus 5
scope: plan/06-vendor-selfserve.md §4.1 §4.3 §4.4, apps/api/src/modules/vendors/**, apps/web/src/features/vendor-ops/**, packages/shared-types/src/auth/ability.ts
---

## Bối cảnh

`plan/06-vendor-selfserve.md` §8 để mở năm câu (mã chính thức Q21–Q25 ở `docs/ai/LANES.md` §3). Cả năm
chặn việc thi công đợt bốn: không có Q21 thì không viết được guard của endpoint voucher, không có Q23
và Q25 thì không dựng được khối tiêu đề gian hàng mà Figma `61:4211` vẽ.

Người chủ phiên giao quyền chốt ngày 2026-10-22: "11 câu bạn quyết". Thẩm quyền đó là căn cứ để DR này
ở trạng thái `Đã chốt` thay vì `Đề xuất`, giống tiền lệ DR-0011, DR-0012 và DR-0013.

## Quyết định

**Q21 — Voucher của gian hàng là quyền của `OWNER` và `ADMIN`.** Bảy endpoint `vendor/vouchers*` gác
bằng `can('update', 'Vendor', { id: vendorId })`. Không thêm subject `Voucher` vào `SubjectShapes`.
`STAFF` không tạo, không sửa, không bật/tắt voucher; `STAFF` vẫn đọc được danh sách qua
`can('read', 'Vendor', { id: vendorId })` vì họ phải trả lời khách hỏi về mã giảm giá.

**Q22 — Không thêm cột nguồn tài trợ.** Dòng `Tự tài trợ (HTX)` mà Figma vẽ là chuỗi cố định trong
locale `vendorOps.json`, không phải một giá trị đọc từ DB.

**Q23 — Huy hiệu cạnh tên gian hàng nói trạng thái hoạt động.** Nó hiện khi
`is_active = true AND operational_status = 'READY_FOR_SALE'`, và nhãn là **"Đang hoạt động"**, đúng
chuỗi Figma dùng ở bản mobile. Chuỗi "Đã xác minh" **không** dùng cho trạng thái này. Nó được giữ
riêng cho đợt 2: gian hàng có ít nhất một bản ghi `vendor_certifications` với
`status = 'VERIFIED' AND is_current AND expires_at > now()` (`plan/07` §3). Trước khi bảng đó tồn tại,
màn hình không vẽ huy hiệu "Đã xác minh" nào cả.

**Q24 — `Nhập file` không vào đợt bốn.** Khi làm, hình dạng đã chốt sẵn để không phải mở lại: định
dạng CSV `UTF-8` có dòng tiêu đề; khoá là `sku`; chỉ cập nhật `stock_quantity` và `price_minor` của
biến thể đã tồn tại, **không** tạo sản phẩm hay biến thể mới; tối đa 1.000 dòng một tệp; bắt buộc có
bản xem trước trước khi ghi; và **một dòng sai thì từ chối cả tệp**, báo lỗi theo số dòng.

**Q25 — Số sao OCOP ở cấp gian hàng là truy vấn dẫn xuất, không phải cột.** Nó bằng
`MAX(star_rating)` trên `product_certifications` của gian hàng, lọc
`status = 'VERIFIED' AND is_current = true AND deleted_at IS NULL AND expires_at > now()`, và chỉ tính
chứng nhận của sản phẩm đang `PUBLISHED`. Không có sản phẩm nào đạt điều kiện thì không vẽ huy hiệu
sao, không vẽ `0 sao`. Bảng `vendor_certifications` của `plan/07` §3.2 cố ý **không** có cột
`star_rating`.

## Vì sao

**Q21.** `ability.ts:74-77` đã ghi nguyên tắc phân vai: "Hàng và đơn là việc hằng ngày của gian hàng,
nên mọi thành viên ACTIVE đều nắm... Chỉ dừng ở đó: bản ghi gian hàng và dòng tiền là của OWNER và
ADMIN." Voucher là cam kết chi tiền — một mã `15% (Tối đa 50k)` với `usage_limit = 100` là tối đa 5
triệu đồng doanh thu bị cắt. Nó thuộc vế sau, không thuộc vế trước. Chọn `can('update', 'Vendor')`
thay vì thêm subject mới tránh được một vòng rebase `shared-types` cho toàn bộ lane đang mở
(`00-orchestration.md` §5), và đổi sang subject riêng sau này là thao tác cơ học không đổi hành vi.

**Q22.** Nguồn tài trợ đang được mô hình hoá bằng chính việc chọn bảng: `vendor_vouchers` mang
`vendor_id` và do HTX chi, `platform_vouchers` là bảng riêng và do sàn chi. Một cột `funding_source`
trên `vendor_vouchers` chỉ có đúng một giá trị khả dĩ ở mọi hàng — đó là định nghĩa của một cột thừa.

**Q23.** Ba ứng viên cho "Đã xác minh" nói ba điều khác nhau, và chọn sai thì huy hiệu nói dối trên
mặt tiền. Xét từng cái: hồ sơ đăng ký đã duyệt là điều kiện để hàng trong bảng `vendors` tồn tại, nên
huy hiệu dựa vào nó luôn bật và không mang thông tin gì. `operational_status` nói gian hàng có đang
bán hay không — đó là trạng thái vận hành, và "Đang hoạt động" là cách gọi trung thực của nó. Còn
"đã xác minh" theo nghĩa người mua hiểu là _có giấy tờ được bên thứ ba kiểm_, tức chứng nhận ATTP —
thứ chưa tồn tại trong schema. Gắn chữ đó lên `operational_status` là hứa một điều chưa kiểm.

**Q24.** Hai nhánh của câu "3/50 dòng sai" dẫn tới hai sản phẩm khác nhau. Nhận 47 dòng nghĩa là phải
trả về lỗi theo từng phần tử, phải có màn đối soát xem dòng nào vào dòng nào trượt, và phải trả lời
được "tồn kho hiện tại là kết quả của nhập lần nào". Từ chối cả tệp thì người dùng sửa file rồi nhập
lại, và trạng thái sau mỗi lần nhập luôn xác định. Với một thao tác chạy vài lần một tuần, cái thứ hai
rẻ hơn nhiều. Giới hạn ở `sku` đã tồn tại vì tạo sản phẩm còn phải qua kiểm duyệt nội dung (DR-0012),
và một tệp CSV không mang được ảnh lẫn chứng nhận.

**Q25.** Sao OCOP cấp cho sản phẩm, không cấp cho tổ chức — đó là nghiệp vụ, không phải chi tiết kỹ
thuật. Một cột `star_rating` trên gian hàng sẽ phải được ai đó ghi, và người ghi nó sẽ sai mỗi khi một
chứng nhận hết hạn. Truy vấn dẫn xuất không bao giờ lệch, vì nó đọc chính nguồn sự thật. Điều kiện
"sản phẩm đang `PUBLISHED`" là cần: một sản phẩm 5 sao đang ở bản nháp chưa được ai kiểm, nên nó không
được nâng huy hiệu của cả gian hàng.

## Phương án đã loại và vì sao

| Phương án                                                           | Vì sao loại                                                                                                              |
| :------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------- |
| Thêm subject `Voucher` vào `SubjectShapes` (Q21)                    | Sửa `packages/shared-types/**` buộc mọi lane đang mở rebase + build lại; lợi ích là mô hình sạch hơn, không phải hành vi |
| Cho `STAFF` sửa voucher (Q21)                                       | Mâu thuẫn trực tiếp với nguyên tắc đã ghi tại `ability.ts:74-77` về dòng tiền                                            |
| Thêm cột `funding_source` (Q22)                                     | Chỉ có một giá trị khả dĩ trên bảng `vendor_vouchers`; voucher sàn đã có bảng riêng                                      |
| "Đã xác minh" = `operational_status = 'READY_FOR_SALE'` (Q23)       | Hứa một sự kiểm chứng chưa hề xảy ra; đổi nghĩa của huy hiệu khi chứng nhận ATTP ra đời                                  |
| Nhập file nhận một phần, bỏ qua dòng sai (Q24)                      | Kéo theo lỗi theo từng phần tử, màn đối soát, và trạng thái tồn kho không xác định sau mỗi lần nhập                      |
| Cột `star_rating` trên `vendors` hoặc `vendor_certifications` (Q25) | Phải đồng bộ bằng tay hoặc bằng job; lệch ngay lần đầu một chứng nhận hết hạn                                            |

## Phạm vi ảnh hưởng

- File chạm: `plan/06-vendor-selfserve.md`, `docs/ai/LANES.md` §3. Code chưa viết — DR này đi trước pha B.
- Blast radius: `packages/shared-types/src/auth/ability.ts` **không** đổi, nên `openapi.json` và
  `generated.ts` cũng không. Đây là kết quả có chủ ý của Q21.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma

| Figma                                    | Dùng thay                                               | Vì sao                                                                          |
| :--------------------------------------- | :------------------------------------------------------ | :------------------------------------------------------------------------------ |
| `Đã xác minh` cạnh tên gian hàng         | `Đang hoạt động`                                        | Không có cột nào chứng minh được "đã xác minh" cho tới khi có chứng nhận ATTP   |
| `☆ OCOP 5 Sao` cạnh tên gian hàng        | Huy hiệu dẫn xuất; ẩn hẳn nếu không có sản phẩm nào đạt | Sao cấp cho sản phẩm; không có sản phẩm 5 sao đang bán thì huy hiệu nói sai     |
| Nút `Nhập file` trong màn Sản phẩm & Kho | Chưa vẽ nút                                             | Tính năng không vào đợt bốn; một nút bấm vào không có gì tệ hơn là không có nút |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — Q21–Q25 chuyển sang `Đã chốt`
- [x] `plan/06-vendor-selfserve.md` §8
- [x] `docs/ai/decisions/README.md`
- [ ] `docs/rules/11-ui-design-system.md` — không chạm
