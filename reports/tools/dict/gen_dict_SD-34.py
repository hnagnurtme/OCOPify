#!/usr/bin/env python3
"""Sinh reports/docs/SD-34.md: phần cơ học đọc từ schema-catalog.json, phần ý nghĩa nằm trong dict M/T bên dưới."""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
CAT = {t['name']: t for t in json.load(open(ROOT / 'schema/schema-catalog.json'))}
GROUPS = json.load(open(ROOT / 'tools/groups.json'))
G = next(g for g in GROUPS['groups'] if g['code'] == 'SD-34')
ACT = {'a': 'NO ACTION', 'r': 'RESTRICT', 'c': 'CASCADE', 'n': 'SET NULL', 'd': 'SET DEFAULT'}

# ------------------------------------------------------------------ NỘI DUNG (ý nghĩa nghiệp vụ, đọc từ mã nguồn)
TABLES = {}

TABLES['carts'] = dict(
 vi='Giỏ hàng',
 purpose='Mỗi bản ghi là một giỏ hàng đang mở của đúng một chủ: hoặc thành viên đã đăng nhập (`user_id`), hoặc khách vãng lai nhận diện qua phiên duyệt web (`browsing_session_id`). Giỏ hàng chứa nhiều dòng hàng của nhiều Hợp tác xã (HTX) khác nhau; việc nhóm theo HTX, tính Flash Sale, phí ship và phân bổ voucher được tính khi đọc (`cart.calculator.ts`), không lưu trong bảng này. Bảng chỉ giữ địa chỉ nhận hàng đang chọn và mã giảm giá toàn sàn đang áp.',
 module='`apps/api/src/modules/cart/` (`cart.service.ts`, `cart.repository.ts`); dòng giỏ bị xoá bởi `modules/checkout/checkout.service.ts`.',
 lifecycle='Tạo lười (lazy) ở lần đầu người dùng/khách chạm vào giỏ (`getOrCreateCart`); với thành viên, giỏ mới tự lấy địa chỉ mặc định chưa xoá làm `selected_address_id`. Khi thành viên lấy giỏ kèm cookie phiên khách còn hoạt động, các dòng của giỏ khách được gộp vào giỏ thành viên (cộng dồn số lượng, tối đa 999) rồi giỏ khách bị xoá. Sau khi đặt hàng, các dòng đã chọn và voucher của các HTX đã đặt bị xoá, `applied_platform_voucher_id` về NULL, nhưng chính dòng `carts` vẫn còn. Giỏ khách chết theo phiên: hàm `purge_browsing_data` xoá giỏ khách khi phiên hết hạn hoặc bị thu hồi. Xoá user thì giỏ của họ bị xoá theo.',
 cols={
  'id': 'Khoá chính của giỏ hàng, sinh tự động.',
  'user_id': 'Thành viên sở hữu giỏ. NULL nghĩa là giỏ của khách vãng lai (khi đó `browsing_session_id` bắt buộc có). Mỗi thành viên tối đa một giỏ.',
  'browsing_session_id': 'Phiên duyệt web của khách vãng lai sở hữu giỏ. Với giỏ khách, mỗi phiên tối đa một giỏ. Mã nguồn hiện chỉ gán cột này cho giỏ khách; giỏ thành viên để NULL.',
  'selected_address_id': 'Địa chỉ nhận hàng đang chọn trong sổ địa chỉ của thành viên, dùng để ước tính cước vận chuyển và kiểm tra điều kiện COD. NULL khi chưa chọn (khách vãng lai không có sổ địa chỉ).',
  'applied_platform_voucher_id': 'Voucher toàn sàn đang áp cho giỏ (tối đa một mã sàn mỗi giỏ). NULL khi chưa áp mã. Được xoá về NULL sau khi đặt hàng thành công.',
  'created_at': 'Thời điểm tạo giỏ.',
  'updated_at': 'Thời điểm sửa cuối (khi đổi địa chỉ hoặc áp/gỡ voucher sàn); do mã ứng dụng ghi, bảng không có trigger.',
 },
 fk={
  'user_id': ('n–0..1 (mỗi user có tối đa 1 giỏ nhờ `uq_carts_user_id`)', 'Xoá user thì giỏ hàng của user bị xoá theo (CASCADE), kéo theo các dòng giỏ và voucher HTX của giỏ.'),
  'browsing_session_id': ('n–0..1 (mỗi phiên tối đa 1 giỏ khách)', 'Xoá phiên thì giỏ chỉ bị tách khỏi phiên (SET NULL). Nếu giỏ là giỏ khách thì `ck_carts_owner_present` sẽ chặn việc xoá phiên, nên thực tế giỏ khách phải được xoá trước (hàm purge làm đúng thứ tự này).'),
  'selected_address_id': ('n–0..1', 'Xoá địa chỉ thì giỏ vẫn giữ nguyên, chỉ mất địa chỉ đã chọn (SET NULL); người mua phải chọn lại.'),
  'applied_platform_voucher_id': ('n–0..1', 'Xoá cứng voucher sàn thì giỏ chỉ mất mã đã áp (SET NULL). Trên thực tế voucher sàn bị xoá mềm bằng `deleted_at`, nên FK này ít khi kích hoạt.'),
 },
 chk={
  'ck_carts_owner_present': 'Một giỏ phải có chủ: ít nhất một trong `user_id`, `browsing_session_id` không NULL, không được tồn tại giỏ vô chủ.',
 },
 idx={
  'carts_pkey': 'Khoá chính.',
  'idx_carts_applied_platform_voucher_id': 'Tăng tốc tìm giỏ theo voucher sàn và kiểm tra FK khi sửa/xoá voucher.',
  'idx_carts_selected_address_id': 'Tăng tốc kiểm tra FK khi sửa/xoá địa chỉ.',
  'uq_carts_guest_session_id': 'UNIQUE một phần: một phiên khách chỉ có một giỏ khách (chỉ xét các dòng `user_id IS NULL`).',
  'uq_carts_user_id': 'UNIQUE một phần: mỗi thành viên có tối đa một giỏ (chỉ xét `user_id IS NOT NULL`).',
 },
 rls='Một policy duy nhất cho mọi lệnh. Vai `boilerplate_owner` (migration) bỏ qua. Vai ứng dụng: `admin` thấy/ghi tất cả; `customer` chỉ giỏ có `user_id` = `app.user_id`; `visitor` chỉ giỏ có `user_id IS NULL` và `browsing_session_id` = `app.visitor_id` (khách không thể chiếm giỏ đã gắn tài khoản bằng cách đoán id phiên). Điều kiện ghi (`WITH CHECK`) giống điều kiện đọc. Căn cứ: DR-0019. Thực tế `CartService` chạy bằng chế độ `admin` và tự lọc theo chủ giỏ.',
 trg={},
)

TABLES['cart_items'] = dict(
 vi='Dòng hàng trong giỏ',
 purpose='Mỗi bản ghi là một biến thể sản phẩm (SKU) với một số lượng trong một giỏ hàng. Bảng lưu thêm `product_id` và `vendor_id` (suy ra từ biến thể) để giỏ có thể nhóm theo HTX và để HTX chỉ thấy được dòng hàng của mình. Cờ `is_selected` cho biết dòng có được tick để thanh toán không.',
 module='`apps/api/src/modules/cart/` (thêm, sửa, gộp giỏ); `modules/checkout/checkout.service.ts` (xoá sau khi đặt hàng).',
 lifecycle='Tạo khi khách bấm thêm vào giỏ: nếu biến thể đã có trong giỏ thì cộng dồn số lượng (hoặc đặt lại số lượng khi "Mua ngay"), làm mới `created_at` và giá chụp. Số lượng bị chặn bởi tồn kho và 999. "Mua ngay" bỏ chọn mọi dòng khác. Xoá khi khách bỏ khỏi giỏ, khi đã đặt hàng (các dòng được chọn), hoặc khi giỏ cha bị xoá (CASCADE). Dòng cũng biến mất nếu sản phẩm/biến thể/HTX bị xoá cứng.',
 cols={
  'id': 'Khoá chính của dòng giỏ.',
  'cart_id': 'Giỏ chứa dòng này.',
  'product_id': 'Sản phẩm cha của biến thể; lưu dư (denormalize) để truy vấn nhanh, lấy từ `product_variants.product_id` lúc thêm.',
  'variant_id': 'Biến thể (SKU) được mua. Trong một giỏ, một biến thể chỉ xuất hiện một dòng.',
  'vendor_id': 'HTX bán biến thể này, lấy từ `product_variants.vendor_id` lúc thêm. Dùng để nhóm giỏ theo HTX, áp voucher HTX, tách đơn con, và cho RLS vendor.',
  'quantity': 'Số lượng mua, từ 1 đến 999; mã ứng dụng còn kẹp thêm theo tồn kho hiện có.',
  'is_selected': 'Dòng có được chọn để thanh toán không. TRUE là được chọn (mặc định khi mới thêm); chỉ các dòng được chọn mới vào đơn khi checkout.',
  'unit_price_snapshot_minor': 'Giá niêm yết của biến thể (đơn vị nhỏ nhất của tiền, VND là đồng) tại lúc thêm hoặc thêm lại. Mã tính giỏ hiện đọc giá từ `product_variants` và giá Flash Sale đang chạy; chưa thấy mã dùng cột này làm giá cuối cùng.',
  'created_at': 'Thời điểm thêm vào giỏ. Lưu ý: thêm lại cùng biến thể sẽ ghi đè cột này để dòng nổi lên đầu danh sách (giỏ sắp theo `created_at` giảm dần).',
  'updated_at': 'Thời điểm sửa cuối (đổi số lượng, tick chọn, cập nhật giá chụp); do mã ứng dụng ghi.',
 },
 fk={
  'cart_id': ('n–1', 'Xoá giỏ thì mọi dòng hàng của giỏ bị xoá theo (CASCADE).'),
  'product_id': ('n–1', 'Xoá cứng sản phẩm thì dòng giỏ chứa sản phẩm đó bị xoá theo (CASCADE). Sản phẩm thường chỉ bị ẩn/xoá mềm, khi đó dòng vẫn còn và giỏ hiển thị trạng thái không còn bán.'),
  'variant_id': ('n–1', 'Xoá cứng biến thể thì dòng giỏ bị xoá theo (CASCADE).'),
  'vendor_id': ('n–1', 'Xoá cứng HTX thì các dòng giỏ thuộc HTX đó bị xoá theo (CASCADE).'),
 },
 chk={
  'ck_cart_items_price_snapshot': 'Giá chụp không được âm (cho phép 0).',
  'ck_cart_items_quantity': 'Số lượng phải nằm trong 1..999; không có dòng giỏ rỗng hoặc vượt trần.',
 },
 idx={
  'cart_items_pkey': 'Khoá chính.',
  'idx_cart_items_cart_id': 'Lấy toàn bộ dòng của một giỏ.',
  'idx_cart_items_cart_vendor': 'Gom dòng theo (giỏ, HTX) khi tính đơn con và voucher HTX.',
  'idx_cart_items_variant_id': 'Kiểm tra FK và tra giỏ nào đang chứa một biến thể.',
  'uq_cart_items_cart_variant': 'UNIQUE (giỏ, biến thể): không có hai dòng cùng biến thể trong một giỏ; thêm lần hai là cộng dồn số lượng.',
 },
 rls='Một policy cho mọi lệnh. `boilerplate_owner` bỏ qua. `admin`: tất cả. `vendor`: dòng có `vendor_id` = `app.vendor_id`. Chủ giỏ: có `EXISTS` giỏ cha thoả điều kiện sở hữu (`customer` theo `user_id`, `visitor` theo `browsing_session_id` với giỏ khách), nghĩa là chủ sở hữu được định nghĩa một chỗ ở `carts`. Điều kiện ghi giống điều kiện đọc. Căn cứ: DR-0019.',
 trg={},
)

TABLES['cart_vendor_vouchers'] = dict(
 vi='Voucher HTX đang áp trong giỏ',
 purpose='Bảng nối ghi lại voucher của HTX nào đang được áp cho phần hàng của HTX đó trong một giỏ. Mỗi HTX trong giỏ có tối đa một voucher, nên một giỏ nhiều HTX có thể có nhiều dòng ở đây (mỗi HTX một dòng). Voucher toàn sàn không nằm ở bảng này mà ở `carts.applied_platform_voucher_id`.',
 module='`apps/api/src/modules/cart/cart.service.ts` (`applyVendorVoucher`); xoá bởi `modules/checkout/checkout.service.ts`.',
 lifecycle='Tạo hoặc thay thế (upsert theo cặp giỏ + HTX) khi khách nhập mã voucher HTX hợp lệ (đang bật, chưa xoá mềm, chưa hết hạn); gửi mã rỗng thì xoá dòng. Sau khi đặt hàng, dòng của các HTX đã đặt bị xoá. Xoá giỏ, HTX hoặc voucher thì dòng cũng bị xoá.',
 cols={
  'id': 'Khoá chính.',
  'cart_id': 'Giỏ đang áp voucher.',
  'vendor_id': 'HTX mà voucher áp vào; phải trùng HTX phát hành voucher (mã nguồn tra voucher theo cặp HTX + mã). Cột này không có ràng buộc DB ép trùng với `vendor_vouchers.vendor_id`, việc đó do tầng ứng dụng bảo đảm.',
  'vendor_voucher_id': 'Voucher HTX được áp.',
  'created_at': 'Thời điểm áp voucher; được đặt lại khi khách đổi sang mã khác của cùng HTX.',
 },
 fk={
  'cart_id': ('n–1', 'Xoá giỏ thì các voucher đang áp của giỏ bị xoá theo (CASCADE).'),
  'vendor_id': ('n–1', 'Xoá cứng HTX thì dòng voucher đang áp của HTX đó bị xoá theo (CASCADE).'),
  'vendor_voucher_id': ('n–1', 'Xoá cứng voucher thì lựa chọn áp mã bị xoá theo (CASCADE). Voucher thường bị xoá mềm (`deleted_at`) nên dòng vẫn còn nhưng tính giỏ sẽ bỏ qua voucher đã xoá.'),
 },
 chk={},
 idx={
  'cart_vendor_vouchers_pkey': 'Khoá chính.',
  'idx_cart_vendor_vouchers_cart_id': 'Lấy các voucher HTX của một giỏ.',
  'idx_cart_vendor_vouchers_voucher_id': 'Kiểm tra FK khi sửa/xoá voucher HTX.',
  'uq_cart_vendor_vouchers_cart_vendor': 'UNIQUE (giỏ, HTX): mỗi HTX trong giỏ có tối đa một voucher; áp mã mới sẽ ghi đè mã cũ.',
 },
 rls='Một policy cho mọi lệnh, cùng khuôn với `cart_items`: `admin` tất cả; `vendor` dòng có `vendor_id` = `app.vendor_id`; chủ giỏ qua `EXISTS` giỏ cha. `boilerplate_owner` bỏ qua. Điều kiện ghi giống điều kiện đọc. Căn cứ: DR-0019.',
 trg={},
)

_VOUCHER_COMMON = {
  'id': 'Khoá chính của voucher.',
  'title': 'Tên hiển thị của chương trình ưu đãi cho người mua.',
  'description': 'Mô tả chi tiết điều kiện/ưu đãi, tuỳ chọn.',
  'discount_value': 'Giá trị giảm. Nếu `discount_type` là `PERCENTAGE` thì là số phần trăm (số nguyên; DB chỉ chặn <= 0, trần 100 do tầng DTO vendor kiểm tra); nếu `FIXED_AMOUNT` thì là số tiền giảm cố định theo VND (đơn vị nhỏ nhất).',
  'min_order_value_minor': 'Giá trị đơn tối thiểu để voucher có hiệu lực (VND). Với voucher HTX so với tiền hàng của HTX đó; với voucher sàn so với tổng tiền hàng của toàn đơn. 0 nghĩa là không đòi tối thiểu.',
  'max_discount_minor': 'Trần số tiền giảm (VND), chỉ có nghĩa với kiểu `PERCENTAGE`. NULL là không giới hạn. Mã tính giỏ chỉ dùng trần này cho voucher HTX và voucher sàn phạm vi `ORDER_DISCOUNT`.',
  'usage_limit': 'Tổng số lượt dùng tối đa của voucher. NULL là không giới hạn. Khi `used_count >= usage_limit` voucher coi như hết lượt.',
  'used_count': 'Số lượt đã dùng. Chỉ do hệ thống thay đổi: +1 khi đặt hàng có dùng voucher (khoá hàng rồi cộng), trừ lại (không dưới 0) khi đơn hết hạn thanh toán hoặc bị huỷ; luồng webhook thanh toán cũng cộng lại lượt dùng trong nhánh khôi phục đơn. Không phải đầu vào của form.',
  'starts_at': 'Thời điểm voucher bắt đầu có hiệu lực (mặc định là lúc tạo).',
  'expires_at': 'Thời điểm voucher hết hiệu lực; phải sau `starts_at`.',
  'is_active': 'Công tắc bật/tắt do chủ voucher điều khiển (tạm dừng/tiếp tục) mà không xoá voucher. Trạng thái hiển thị (RUNNING, PAUSED, EXPIRED...) được suy ra từ cột này, thời hạn và lượt dùng, không lưu thành cột.',
  'created_at': 'Thời điểm tạo voucher.',
  'updated_at': 'Thời điểm sửa cuối; do mã ứng dụng ghi (bảng không có trigger).',
  'deleted_at': 'Xoá mềm: NULL là còn tồn tại, có giá trị là đã lưu trữ/xoá. Mã voucher của bản ghi đã xoá mềm được phép dùng lại.',
}

TABLES['platform_vouchers'] = dict(
 vi='Voucher toàn sàn (tầng Sàn)',
 purpose='Mã giảm giá do Sàn OCOPify phát hành, áp cho toàn đơn hàng (Master Order) hoặc cho phí vận chuyển, và Sàn chịu chi phí trợ giá. Một giỏ chỉ áp một mã sàn; giá trị giảm được phân bổ pro-rata xuống các đơn con theo từng HTX. Đây là tầng thứ nhất của cơ chế khuyến mãi 2 tầng (tầng thứ hai là `vendor_vouchers`).',
 module='`apps/api/src/modules/promotions/` (`platform-vouchers.service.ts`, `platform-vouchers.repository.ts`, quản trị); `modules/cart/` (áp mã, tính giảm); `modules/checkout/` (tăng/giảm lượt dùng).',
 lifecycle='Admin tạo, sửa, tạm dừng/tiếp tục và xoá mềm (có ghi `audit_logs` mỗi thao tác). Quy tắc Q36: sau khi có lượt dùng đầu tiên (`used_count > 0`) chỉ còn sửa được tiêu đề, mô tả, hạn dùng (chỉ gia hạn), `usage_limit` (không thấp hơn `used_count`) và bật/tắt; xoá voucher đã có lượt dùng bị từ chối (409). Trạng thái hiển thị suy ra: `SCHEDULED` (chưa tới `starts_at`), `RUNNING`, `PAUSED` (`is_active` = FALSE), `EXPIRED` (quá hạn hoặc hết lượt).',
 cols={**_VOUCHER_COMMON,
  'code': 'Mã người mua nhập (ví dụ FREESHIP_OCOP). Duy nhất trong các voucher sàn chưa xoá mềm.',
  'voucher_scope': 'Phạm vi giảm: `ORDER_DISCOUNT` giảm trên tiền hàng, `SHIPPING_DISCOUNT` giảm trên phí vận chuyển (xem mục giá trị liệt kê).',
  'discount_type': 'Kiểu giảm: `PERCENTAGE` (theo %) hoặc `FIXED_AMOUNT` (số tiền cố định); mặc định cột là `FIXED_AMOUNT`.',
 },
 fk={},
 chk={
  'ck_platform_vouchers_discount_type': '`discount_type` chỉ nhận `PERCENTAGE` hoặc `FIXED_AMOUNT`.',
  'ck_platform_vouchers_discount_value': 'Giá trị giảm phải dương.',
  'ck_platform_vouchers_min_order': 'Đơn tối thiểu không âm.',
  'ck_platform_vouchers_scope': '`voucher_scope` chỉ nhận `ORDER_DISCOUNT` hoặc `SHIPPING_DISCOUNT`.',
  'ck_platform_vouchers_used_count': 'Số lượt đã dùng không âm.',
  'ck_platform_vouchers_validity_window': 'Hạn dùng phải sau thời điểm bắt đầu (cửa sổ hiệu lực có độ dài dương).',
 },
 enums={
  'voucher_scope': [('ORDER_DISCOUNT', 'giảm trực tiếp trên tiền hàng của Master Order, giá trị giảm được phân bổ pro-rata xuống các đơn con (sau khi trừ voucher HTX); áp trần `max_discount_minor` nếu là %'),
                    ('SHIPPING_DISCOUNT', 'giảm trên tổng phí vận chuyển của giỏ, cũng phân bổ pro-rata xuống các đơn con; không bị kẹp bởi `max_discount_minor` trong mã tính hiện tại')],
  'discount_type': [('PERCENTAGE', '`discount_value` là phần trăm của giá trị nền (tiền hàng hoặc phí ship), làm tròn xuống, rồi kẹp bởi `max_discount_minor`'),
                    ('FIXED_AMOUNT', '`discount_value` là số tiền VND giảm cố định, không vượt quá giá trị nền')],
 },
 idx={
  'idx_platform_vouchers_active': 'Lọc nhanh voucher còn bật theo hạn (màn hình danh sách và gợi ý mã).',
  'platform_vouchers_pkey': 'Khoá chính.',
  'uq_platform_vouchers_code': 'UNIQUE một phần: mã sàn duy nhất trong các voucher chưa xoá mềm; mã của voucher đã xoá được dùng lại.',
 },
 rls='Một policy cho mọi lệnh. `boilerplate_owner` bỏ qua. Đọc: `admin` tất cả; `public`/`customer`/`visitor` chỉ thấy voucher đang bật, chưa xoá mềm và nằm trong cửa sổ `starts_at <= now() < expires_at` (mã hết hạn không hiện ra ở trang thanh toán). Ghi (`WITH CHECK`): chỉ `admin`. Căn cứ: DR-0019, migration 0017.',
 trg={},
)

TABLES['vendor_vouchers'] = dict(
 vi='Voucher của HTX (tầng Gian hàng)',
 purpose='Mã giảm giá do từng HTX tự tạo và tự chịu chi phí; chỉ có giá trị với hàng của chính HTX phát hành, không dùng chéo sang HTX khác. Đây là tầng thứ hai của khuyến mãi 2 tầng: một giỏ được dùng tối đa một voucher cho mỗi HTX có trong giỏ, cộng thêm tối đa một voucher sàn. Khoản giảm trừ thẳng vào doanh thu thực nhận của HTX.',
 module='`apps/api/src/modules/vendors/` (`vendor-vouchers.service.ts`, `vendor-vouchers.repository.ts`); `modules/cart/` (áp và tính); `modules/checkout/` (lượt dùng).',
 lifecycle='Vendor tạo, sửa, tạm dừng/tiếp tục, lưu trữ (xoá mềm) qua cổng vendor; mỗi thao tác ghi `audit_logs` với `resource_type` = `VendorVoucher`. Sau lượt dùng đầu tiên chỉ còn sửa được một số trường như voucher sàn, và `usage_limit` không được thấp hơn `used_count`. Trạng thái hiển thị suy ra: `SCHEDULED`, `RUNNING`, `PAUSED`, `EXHAUSTED` (hết lượt), `EXPIRED`. Xoá HTX thì voucher bị xoá theo.',
 cols={**_VOUCHER_COMMON,
  'vendor_id': 'HTX phát hành và chịu chi phí voucher; voucher chỉ áp được cho hàng của HTX này.',
  'code': 'Mã người mua nhập; 3-32 ký tự gồm chữ in hoa, chữ số, gạch ngang, gạch dưới (do DTO kiểm tra). Duy nhất trong phạm vi từng HTX trong các voucher chưa xoá mềm.',
  'discount_type': 'Kiểu giảm: `PERCENTAGE` (mặc định của cột) hoặc `FIXED_AMOUNT`.',
 },
 fk={
  'vendor_id': ('n–1', 'Xoá cứng HTX thì mọi voucher của HTX bị xoá theo (CASCADE). HTX thường bị vô hiệu hoá chứ không xoá cứng.'),
 },
 chk={
  'ck_vendor_vouchers_discount_type': '`discount_type` chỉ nhận `PERCENTAGE` hoặc `FIXED_AMOUNT`.',
  'ck_vendor_vouchers_discount_value': 'Giá trị giảm phải dương.',
  'ck_vendor_vouchers_min_order': 'Đơn tối thiểu không âm.',
  'ck_vendor_vouchers_used_count': 'Số lượt đã dùng không âm.',
  'ck_vendor_vouchers_validity_window': 'Hạn dùng phải sau thời điểm bắt đầu.',
 },
 enums={
  'discount_type': [('PERCENTAGE', '`discount_value` là phần trăm tiền hàng của HTX trong giỏ, làm tròn xuống, kẹp bởi `max_discount_minor` rồi kẹp bởi tiền hàng'),
                    ('FIXED_AMOUNT', '`discount_value` là số tiền VND cố định, không vượt quá tiền hàng của HTX')],
 },
 idx={
  'idx_vendor_vouchers_active': 'Lọc voucher còn bật theo HTX và hạn dùng (trang gian hàng, danh sách mã).',
  'idx_vendor_vouchers_vendor_id': 'Lấy voucher của một HTX; hỗ trợ kiểm tra FK.',
  'uq_vendor_vouchers_vendor_code': 'UNIQUE một phần (HTX, mã) trên voucher chưa xoá mềm: hai HTX được trùng mã, một HTX không được trùng mã đang tồn tại.',
  'vendor_vouchers_pkey': 'Khoá chính.',
 },
 rls='Một policy cho mọi lệnh, chỉ áp cho vai `boilerplate_app` (không có nhánh riêng cho owner). Đọc: `admin` tất cả; `vendor` chỉ voucher của HTX mình (`vendor_id` = `app.vendor_id`); `public` chỉ voucher đang bật, chưa xoá, trong cửa sổ hiệu lực, và HTX phát hành đang hoạt động, chưa xoá, ở trạng thái vận hành `READY_FOR_SALE`. Ghi: `admin`, hoặc `vendor` chỉ với voucher của HTX mình. Căn cứ: migration 0017.',
 trg={},
)

TABLES['platform_promotion_budgets'] = dict(
 vi='Ngân sách khuyến mãi toàn sàn theo tháng',
 purpose='Mỗi bản ghi là con số ngân sách khuyến mãi (tiền Sàn dự kiến chi cho voucher sàn) của một tháng. Theo quyết định Q35, đây là một con số chung toàn sàn mỗi tháng, không chia theo voucher. Chạm hoặc vượt ngân sách chỉ tạo cảnh báo trên màn thống kê (`spentMinor > allocatedMinor`), không voucher nào bị dừng, vì dừng voucher sẽ làm thay đổi kết quả checkout.',
 module='`apps/api/src/modules/promotions/` (`platform-vouchers.service.ts` hàm `setBudget`, `platform-vouchers.repository.ts` hàm `upsertBudget`, `admin-platform-voucher-budgets.controller.ts`).',
 lifecycle='Admin đặt hoặc thay ngân sách một tháng bằng thao tác PUT (cùng một yêu cầu gọi hai lần cho cùng kết quả); dòng được khoá (`lockBudget`) rồi upsert, và mỗi lần ghi một dòng `audit_logs` (`PLATFORM_PROMOTION_BUDGET_SET`, `resource_type` = `PlatformPromotionBudget`, `resource_id` = chuỗi `YYYY-MM-01`). Không có thao tác xoá trong mã nguồn. Tháng chưa có dòng nghĩa là chưa đặt ngân sách (API trả `allocatedMinor = null`).',
 cols={
  'month': 'Khoá chính: ngày đầu tháng (`YYYY-MM-01`) của tháng áp ngân sách. "Tháng" tính theo giờ Việt Nam (UTC+7) khi thống kê.',
  'amount_minor': 'Số tiền ngân sách của tháng (VND, đơn vị nhỏ nhất), không âm. Lưu ý: 0 là ngân sách 0 đồng, khác với "chưa đặt" (không có dòng).',
  'updated_by_user_id': 'Quản trị viên đặt/sửa ngân sách gần nhất. Bảng chỉ giữ người sửa cuối; lịch sử đầy đủ nằm ở `audit_logs`.',
  'updated_at': 'Thời điểm đặt/sửa cuối.',
 },
 fk={
  'updated_by_user_id': ('n–1', 'Không cho xoá cứng user đang là người cập nhật ngân sách (RESTRICT); muốn xoá phải chuyển/gỡ ngân sách trước. User thường chỉ bị vô hiệu hoá nên ít khi vướng.'),
 },
 chk={
  'ck_platform_promotion_budgets_amount_non_negative': 'Ngân sách không âm.',
  'ck_platform_promotion_budgets_month_start': '`month` phải đúng ngày mùng 1 của tháng (bằng chính `date_trunc(\'month\', month)`), bảo đảm mỗi tháng chỉ có một khoá.',
 },
 idx={
  'idx_platform_promotion_budgets_updated_by': 'Hỗ trợ kiểm tra FK khi xoá/sửa user.',
  'platform_promotion_budgets_pkey': 'Khoá chính trên `month`: mỗi tháng đúng một ngân sách.',
 },
 rls='Một policy cho mọi lệnh, áp cho vai `boilerplate_app` (điều kiện có nhánh cho `boilerplate_owner` nhưng policy không gán cho vai đó). Chỉ chế độ `admin` đọc và ghi được; vendor, khách, người mua không thấy bảng này.',
 trg={},
)

TABLES['flash_sales'] = dict(
 vi='Chiến dịch Flash Sale',
 purpose='Một chiến dịch giảm giá theo khung giờ của Sàn: có tên, slug, thời gian bắt đầu/kết thúc và trạng thái xuất bản. Danh sách biến thể và giá khuyến mãi nằm ở `flash_sale_products`. Tại một thời điểm chỉ được có một chiến dịch đã xuất bản (các khung giờ PUBLISHED không được chồng nhau), nên trang chủ chỉ hiển thị một chiến dịch đang chạy.',
 module='`apps/api/src/modules/promotions/` (`promotions.service.ts`, `promotions.repository.ts`, `admin-promotions.controller.ts`, `promotions.controller.ts` cho trang chủ); `modules/cart/cart.repository.ts` đọc để lấy giá Flash Sale.',
 lifecycle='Admin tạo ở trạng thái `DRAFT`, sửa khi còn DRAFT, thêm sản phẩm, rồi xuất bản (`DRAFT` → `PUBLISHED`) sau khi qua kiểm tra: có ít nhất 1 sản phẩm, khung giờ không trùng chiến dịch khác, mọi biến thể đủ điều kiện công khai và giá sale thấp hơn giá gốc. Có thể rút xuất bản (`PUBLISHED` → `DRAFT`). Lưu trữ (`ARCHIVED`) kèm `deleted_at`. Runtime không có quyền DELETE cứng bảng này (thu hồi trong `99-grants.sql`). Mỗi thao tác ghi `audit_logs` (resource `FlashSale`).',
 cols={
  'id': 'Khoá chính của chiến dịch.',
  'name': 'Tên chiến dịch hiển thị, không được rỗng sau khi bỏ khoảng trắng.',
  'slug': 'Định danh thân thiện trong URL, chỉ gồm chữ thường, số và dấu gạch ngang giữa các cụm; duy nhất toàn bảng.',
  'starts_at': 'Thời điểm chiến dịch bắt đầu bán giá khuyến mãi (bao gồm).',
  'ends_at': 'Thời điểm chiến dịch kết thúc (không bao gồm, khoảng nửa mở `[starts_at, ends_at)`); phải sau `starts_at`.',
  'status': 'Trạng thái vòng đời của chiến dịch (xem giá trị liệt kê): `DRAFT`, `PUBLISHED`, `ARCHIVED`. Mặc định `DRAFT`.',
  'published_at': 'Thời điểm xuất bản; bắt buộc có giá trị khi `status` = `PUBLISHED`, về NULL khi rút xuất bản.',
  'created_at': 'Thời điểm tạo chiến dịch.',
  'updated_at': 'Thời điểm sửa cuối; được trigger `trg_flash_sales_updated_at` cập nhật tự động.',
  'deleted_at': 'Xoá mềm/lưu trữ: chỉ được có giá trị khi `status` = `ARCHIVED`.',
 },
 fk={},
 chk={
  'ck_flash_sales_deleted_status': 'Chiến dịch đã xoá mềm (`deleted_at` có giá trị) bắt buộc ở trạng thái `ARCHIVED`.',
  'ck_flash_sales_name': 'Tên không được rỗng hoặc chỉ toàn khoảng trắng.',
  'ck_flash_sales_published_at': 'Đã `PUBLISHED` thì phải có `published_at`.',
  'ck_flash_sales_schedule': 'Giờ kết thúc phải sau giờ bắt đầu.',
  'ck_flash_sales_slug': 'Slug theo mẫu `a-b-c`: chữ thường/số, nối bằng dấu gạch ngang đơn, không bắt đầu/kết thúc bằng gạch ngang.',
  'ck_flash_sales_status': '`status` chỉ nhận `DRAFT`, `PUBLISHED`, `ARCHIVED`.',
  'ex_flash_sales_published_schedule': 'Ràng buộc loại trừ (EXCLUDE, GiST): hai chiến dịch đang `PUBLISHED` và chưa xoá mềm không được có khoảng thời gian `[starts_at, ends_at)` giao nhau. Vi phạm báo lỗi 23P01, mã ứng dụng dịch thành lỗi "trùng khung giờ" khi xuất bản.',
 },
 enums={
  'status': [('DRAFT', 'bản nháp, admin còn sửa tên/khung giờ/danh sách sản phẩm; chưa hiển thị công khai'),
             ('PUBLISHED', 'đã xuất bản; hiển thị công khai khi giờ hiện tại nằm trong khung và áp giá sale ở giỏ hàng; không được sửa nội dung, chỉ rút xuất bản'),
             ('ARCHIVED', 'đã lưu trữ (xoá mềm, kèm `deleted_at`); không hiển thị, không áp giá')],
 },
 idx={
  'ex_flash_sales_published_schedule': 'Chỉ mục GiST đi kèm ràng buộc EXCLUDE cùng tên, trên `tstzrange(starts_at, ends_at, \'[)\')` của chiến dịch đã xuất bản, chưa xoá.',
  'flash_sales_pkey': 'Khoá chính.',
  'idx_flash_sales_published_schedule': 'Tìm chiến dịch đang chạy theo khung giờ trong số chiến dịch đã xuất bản (trang chủ, giỏ hàng).',
  'uq_flash_sales_slug': 'UNIQUE theo slug.',
 },
 rls='Một policy cho mọi lệnh. `boilerplate_owner` bỏ qua. Đọc: `admin` tất cả; `public` chỉ chiến dịch `PUBLISHED`, chưa xoá mềm và đang trong khung `starts_at <= now < ends_at` (so với `statement_timestamp()`). Ghi: chỉ `admin`.',
 trg={'trg_flash_sales_updated_at': 'BEFORE UPDATE, mỗi dòng, gọi hàm `set_homepage_updated_at()` để tự cập nhật `updated_at`.'},
)

TABLES['flash_sale_products'] = dict(
 vi='Sản phẩm (biến thể) trong Flash Sale',
 purpose='Mỗi bản ghi gắn một biến thể sản phẩm vào một chiến dịch Flash Sale kèm giá khuyến mãi. Đơn vị tham gia là biến thể (SKU), không phải sản phẩm. Khi chiến dịch đang chạy, giá ở đây thay giá niêm yết trong giỏ hàng và trang chủ. Bảng không có cột hạn mức số lượng: Flash Sale chỉ đổi giá, không giới hạn số suất.',
 module='`apps/api/src/modules/promotions/` (`promotions.service.ts` `addEntry`/`updateEntry`/`archiveEntry`); `modules/cart/cart.repository.ts` (join để lấy `price_minor`).',
 lifecycle='Admin thêm biến thể vào chiến dịch còn `DRAFT` (tối đa 100 dòng sống mỗi chiến dịch; mỗi biến thể một lần; giá sale phải nhỏ hơn giá gốc), sửa giá/thứ tự, hoặc xoá mềm (`deleted_at`). Runtime không có quyền DELETE cứng. Khi xuất bản, mọi biến thể phải còn đủ điều kiện công khai.',
 cols={
  'id': 'Khoá chính của dòng tham gia.',
  'flash_sale_id': 'Chiến dịch Flash Sale chứa dòng này.',
  'variant_id': 'Biến thể sản phẩm được giảm giá.',
  'price_minor': 'Giá khuyến mãi của biến thể trong chiến dịch (VND, đơn vị nhỏ nhất); dương và không vượt 9.007.199.254.740.991 (giới hạn số nguyên an toàn của JavaScript). Mã ứng dụng yêu cầu giá này thấp hơn giá gốc của biến thể.',
  'currency_code': 'Mã tiền tệ ISO 4217 3 ký tự; hiện chỉ cho phép `VND`.',
  'sort_order': 'Thứ tự hiển thị trong chiến dịch (nhỏ lên trước, hoà thì theo `id`); không âm.',
  'created_at': 'Thời điểm thêm vào chiến dịch.',
  'updated_at': 'Thời điểm sửa cuối; được trigger `trg_flash_sale_products_updated_at` cập nhật tự động.',
  'deleted_at': 'Xoá mềm: có giá trị là dòng đã bị gỡ khỏi chiến dịch và không còn tính giá.',
 },
 fk={
  'flash_sale_id': ('n–1', 'Không cho xoá cứng chiến dịch còn dòng sản phẩm (RESTRICT). Chiến dịch được lưu trữ bằng xoá mềm nên các dòng vẫn còn làm lịch sử.'),
  'variant_id': ('n–1', 'Không cho xoá cứng biến thể đang nằm trong một chiến dịch (RESTRICT); biến thể được ẩn/xoá mềm thay vì xoá cứng.'),
 },
 chk={
  'ck_flash_sale_products_currency': 'Chỉ cho phép tiền tệ `VND`.',
  'ck_flash_sale_products_price': 'Giá sale phải dương và không vượt giới hạn số nguyên an toàn.',
  'ck_flash_sale_products_sort_order': 'Thứ tự hiển thị không âm.',
 },
 idx={
  'flash_sale_products_pkey': 'Khoá chính.',
  'idx_flash_sale_products_campaign_sort': 'Lấy danh sách sản phẩm của một chiến dịch theo thứ tự hiển thị ổn định (`sort_order`, `id`).',
  'idx_flash_sale_products_variant_id': 'Tra một biến thể đang thuộc chiến dịch nào (giỏ hàng, trang chi tiết); hỗ trợ FK.',
  'uq_flash_sale_products_live_variant': 'UNIQUE một phần (chiến dịch, biến thể) khi chưa xoá mềm: một biến thể chỉ xuất hiện một lần còn sống trong một chiến dịch; xoá mềm rồi được thêm lại.',
 },
 rls='Một policy cho mọi lệnh. `boilerplate_owner` bỏ qua. Đọc: `admin` tất cả; `public` chỉ dòng mà hàm `flash_sale_product_is_public(id)` trả TRUE (dòng chưa xoá, giá dương, chiến dịch đã xuất bản và đang trong khung giờ, biến thể đang bật và rẻ hơn giá gốc, sản phẩm đủ điều kiện công khai). Ghi (`WITH CHECK`): chỉ `admin`.',
 trg={'trg_flash_sale_products_updated_at': 'BEFORE UPDATE, mỗi dòng, gọi `set_homepage_updated_at()` để tự cập nhật `updated_at`.'},
)

TABLES['products_reviews'] = dict(
 vi='Đánh giá sản phẩm',
 purpose='Đánh giá sao (1-5), nhận xét chữ và ảnh/video của khách đã nhận hàng thành công, kèm phản hồi công khai của HTX và dấu vết kiểm duyệt của quản trị viên. Mô hình kiểm duyệt sau (Q38): đánh giá được hiển thị ngay (`APPROVED`), admin ẩn sau (`HIDDEN`) kèm lý do. Tên bảng là `products_reviews` (số nhiều kép) theo đúng migration.',
 module='`apps/api/src/modules/products/` (`reviews.service.ts` tạo/đọc công khai, `vendor-reviews.service.ts` phản hồi, `admin-reviews.service.ts` và `reviews.repository.ts` kiểm duyệt).',
 lifecycle='Khách tạo đánh giá sau khi đơn ở trạng thái `COMPLETED` và có sản phẩm đó trong đơn; nếu khách đã có đánh giá cho sản phẩm này thì bản ghi cũ được cập nhật (một người một đánh giá mỗi sản phẩm, do mã ứng dụng bảo đảm chứ DB không có UNIQUE). HTX trả lời hoặc gỡ phản hồi (chỉ sửa `vendor_reply`, `vendor_reply_at`). Admin ẩn/hiện lại, mỗi lần ghi `audit_logs` (`PRODUCT_REVIEW_HIDDEN`/`PRODUCT_REVIEW_UNHIDDEN`, resource `ProductReview`). Xoá sản phẩm thì đánh giá xoá theo.',
 cols={
  'id': 'Khoá chính của đánh giá.',
  'product_id': 'Sản phẩm được đánh giá.',
  'variant_id': 'Biến thể khách đã mua: lấy từ yêu cầu, nếu không có thì lấy biến thể của dòng đầu tiên của sản phẩm đó trong đơn. NULL được khi biến thể bị xoá hoặc không xác định.',
  'user_id': 'Khách viết đánh giá. NULL khi tài khoản đã bị xoá (đánh giá vẫn được giữ, ẩn danh hoá theo `reviewer_name`).',
  'reviewer_name': 'Tên hiển thị của người đánh giá, chụp từ họ tên của user lúc viết (mặc định "Khách hàng OCOPify" nếu không có); lưu riêng để đánh giá vẫn hiển thị khi user bị xoá.',
  'reviewer_avatar_url': 'Ảnh đại diện người đánh giá, chụp từ hồ sơ user lúc viết; NULL nếu không có.',
  'rating': 'Điểm sao từ 1 đến 5.',
  'content': 'Nội dung nhận xét bằng chữ, không được rỗng.',
  'media': 'Danh sách ảnh/video đính kèm, kiểu JSON mảng, mỗi phần tử `{type: IMAGE|VIDEO, url, thumbnailUrl?}`; mặc định mảng rỗng. Đặc tả nghiệp vụ nêu tối đa 5 ảnh thực tế; DB không ép số lượng.',
  'is_verified_purchase': 'Cờ "đã mua hàng": mã tạo đánh giá luôn ghi TRUE vì chỉ nhận đánh giá từ đơn đã hoàn tất chứa sản phẩm; mặc định cột là TRUE.',
  'helpful_count': 'Số lượt bình chọn "hữu ích". Chỉ được đọc và trả ra API; trong mã nguồn hiện chưa có chức năng tăng cột này (luôn 0).',
  'vendor_reply': 'Phản hồi công khai của HTX dưới đánh giá; NULL là chưa trả lời hoặc đã gỡ phản hồi.',
  'vendor_reply_at': 'Thời điểm HTX trả lời; NULL khi không có phản hồi.',
  'status': 'Trạng thái kiểm duyệt: `APPROVED` hoặc `HIDDEN` (xem giá trị liệt kê). Mặc định `APPROVED` (kiểm duyệt sau).',
  'created_at': 'Thời điểm tạo đánh giá.',
  'updated_at': 'Thời điểm sửa cuối; do mã ứng dụng ghi (bảng không có trigger cập nhật thời gian).',
  'deleted_at': 'Xoá mềm: mọi truy vấn công khai/vendor/admin trong mã đều lọc `deleted_at IS NULL`; hiện chưa thấy chức năng nào ghi cột này.',
  'moderated_by_user_id': 'Quản trị viên thực hiện thao tác kiểm duyệt gần nhất (ẩn hoặc hiện lại); NULL nếu chưa bị kiểm duyệt hoặc admin bị xoá.',
  'moderated_at': 'Thời điểm kiểm duyệt gần nhất; bắt buộc có khi ẩn.',
  'moderation_reason': 'Lý do ẩn do admin nhập; bắt buộc không rỗng khi `HIDDEN`. Khi hiện lại, lý do cũ được giữ để làm dấu vết, trong khi `moderated_by_user_id` và `moderated_at` ghi admin vừa khôi phục.',
 },
 fk={
  'product_id': ('n–1', 'Xoá cứng sản phẩm thì mọi đánh giá của sản phẩm bị xoá theo (CASCADE).'),
  'variant_id': ('n–0..1', 'Xoá biến thể thì đánh giá vẫn giữ, chỉ mất liên kết tới biến thể (SET NULL).'),
  'user_id': ('n–0..1', 'Xoá user thì đánh giá vẫn giữ (SET NULL), tên và ảnh đã chụp trong bản ghi vẫn hiển thị.'),
  'moderated_by_user_id': ('n–0..1', 'Xoá admin thì đánh giá vẫn giữ, chỉ mất tên người kiểm duyệt (SET NULL).'),
 },
 chk={
  'ck_product_reviews_content': 'Nội dung đánh giá không rỗng sau khi bỏ khoảng trắng.',
  'ck_product_reviews_hidden_reason': 'Đánh giá ở trạng thái `HIDDEN` bắt buộc có `moderation_reason` không rỗng và `moderated_at`; ẩn mà không lý do bị DB từ chối.',
  'ck_product_reviews_rating': 'Điểm sao nằm trong 1..5.',
  'ck_product_reviews_status': '`status` chỉ nhận `APPROVED` hoặc `HIDDEN`.',
 },
 enums={
  'status': [('APPROVED', 'đang hiển thị công khai (mặc định, kiểm duyệt sau)'),
             ('HIDDEN', 'đã bị admin ẩn kèm lý do; không hiển thị công khai, HTX và admin vẫn thấy')],
  'media[].type': [('IMAGE', 'ảnh đính kèm'), ('VIDEO', 'video đính kèm (kèm `thumbnailUrl` tuỳ chọn)')],
 },
 idx={
  'idx_product_reviews_moderated_by': 'Chỉ mục một phần cho các dòng có người kiểm duyệt; hỗ trợ FK.',
  'idx_product_reviews_product_id': 'Lấy đánh giá của một sản phẩm.',
  'idx_product_reviews_rating': 'Lọc đánh giá theo số sao và tính phân bố sao của sản phẩm.',
  'idx_product_reviews_status_created': 'Liệt kê đánh giá của sản phẩm theo trạng thái và thời gian (trang sản phẩm).',
  'idx_product_reviews_status_created_at': 'Hàng đợi kiểm duyệt của admin theo trạng thái và thời gian, thống kê số bị ẩn 7 ngày.',
  'products_reviews_pkey': 'Khoá chính.',
 },
 rls='Một policy cho mọi lệnh, áp cho vai `boilerplate_app` (điều kiện có nhánh owner nhưng policy không gán cho vai đó). Đọc: `admin` tất cả; `vendor` chỉ đánh giá của sản phẩm thuộc HTX mình (`EXISTS` sản phẩm có `vendor_id` = `app.vendor_id`); `public` chỉ đánh giá `APPROVED`, chưa xoá mềm, của sản phẩm đủ điều kiện công khai (`catalog_product_is_public`). Ghi: `admin`, hoặc `vendor` với sản phẩm của mình, nhưng hai trigger bên dưới chặn vendor làm gì ngoài phản hồi. Mã tạo đánh giá của khách chạy bằng chế độ admin sau khi tự kiểm tra đơn hàng.',
 trg={
  'trg_product_reviews_vendor_reply_guard': 'BEFORE UPDATE, gọi `product_reviews_vendor_reply_guard()`: khi người chạy là `boilerplate_app` ở chế độ `vendor`, chỉ cho đổi `vendor_reply`, `vendor_reply_at` (và `updated_at`); đổi bất kỳ cột nào khác (điểm sao, nội dung, media, trạng thái, các cột kiểm duyệt...), kể cả ba cột kiểm duyệt do migration 0035 bổ sung, bị từ chối với lỗi `insufficient_privilege`.',
  'trg_product_reviews_vendor_write_guard': 'BEFORE INSERT OR DELETE, gọi `product_reviews_vendor_write_guard()`: ở chế độ `vendor` mọi INSERT/DELETE đều bị từ chối; HTX chỉ trả lời đánh giá, không viết hay xoá đánh giá.',
 },
)

TABLES['product_interactions'] = dict(
 vi='Sự kiện tương tác sản phẩm (hành vi duyệt web)',
 purpose='Nhật ký chỉ-thêm (append-only) các sự kiện nhấp/xem sản phẩm, dùng làm đầu vào cho gợi ý cá nhân hoá (`recommendations`, thuật toán `behavior-v1`). Mỗi dòng thuộc đúng một chủ thể: thành viên đã đăng nhập hoặc phiên khách đã xác thực, không bao giờ cả hai và không bao giờ không ai.',
 module='`apps/api/src/modules/recommendations/` (`recommendations.service.ts` `recordInteractions`, `recommendations.repository.ts`); dọn dẹp bởi `modules/browsing-sessions/browsing-sessions-purge.service.ts`.',
 lifecycle='Client gửi theo lô tối đa 50 sự kiện; có giới hạn tần suất 60 yêu cầu/60 giây theo chủ thể và theo IP. Mỗi sự kiện có `client_event_id` do client sinh, chèn với `ON CONFLICT DO NOTHING` để gửi lại không tạo bản sao. Bất biến: vai ứng dụng bị thu hồi UPDATE và DELETE trên bảng này (`99-grants.sql`). Lưu 90 ngày: hàm `purge_browsing_data` (chỉ chế độ admin) xoá theo lô các dòng có `received_at` quá 90 ngày.',
 cols={
  'id': 'Khoá chính của sự kiện (phía server).',
  'client_event_id': 'Khoá idempotency do client sinh để chống ghi trùng khi gửi lại; duy nhất trong phạm vi một chủ thể (không duy nhất toàn cục).',
  'user_id': 'Thành viên phát sinh sự kiện; NULL khi chủ thể là phiên khách. Đúng một trong `user_id`, `browsing_session_id` có giá trị.',
  'browsing_session_id': 'Phiên khách phát sinh sự kiện; NULL khi chủ thể là thành viên.',
  'product_id': 'Sản phẩm được nhấp/xem.',
  'event_type': 'Loại sự kiện: `PRODUCT_CLICK` hoặc `PRODUCT_VIEW` (xem giá trị liệt kê).',
  'source': 'Vị trí giao diện phát sinh sự kiện (xem giá trị liệt kê).',
  'occurred_at': 'Giờ xảy ra theo đồng hồ client; bị chặn sai lệch so với `received_at` (tối đa 7 ngày trước, 5 phút sau).',
  'received_at': 'Giờ server nhận sự kiện, không bao giờ lấy từ request; đóng vai trò thời điểm tạo bản ghi (bảng không có `updated_at`) và là mốc tính hạn lưu 90 ngày.',
 },
 fk={
  'browsing_session_id': ('n–0..1', 'Không cho xoá phiên còn sự kiện (RESTRICT): phiên chỉ được dọn sau khi mọi sự kiện của nó đã bị xoá, nên hàm purge xoá sự kiện trước rồi mới xoá phiên.'),
  'product_id': ('n–1', 'Xoá cứng sản phẩm thì sự kiện về sản phẩm đó bị xoá theo (CASCADE).'),
  'user_id': ('n–0..1', 'Xoá user thì lịch sử hành vi của user bị xoá theo (CASCADE), phù hợp yêu cầu xoá dữ liệu cá nhân.'),
 },
 chk={
  'ck_product_interactions_event_type': '`event_type` chỉ nhận `PRODUCT_CLICK` hoặc `PRODUCT_VIEW`.',
  'ck_product_interactions_occurred_at_skew': 'Giờ client không được cũ hơn 7 ngày và không được vượt giờ server quá 5 phút, để chặn sự kiện giả mạo thời gian.',
  'ck_product_interactions_source': '`source` chỉ nhận một trong bốn nguồn hợp lệ.',
  'ck_product_interactions_subject': 'Đúng một chủ thể: `(user_id IS NULL) <> (browsing_session_id IS NULL)`, tức một trong hai có giá trị, không cả hai, không không cái nào.',
 },
 enums={
  'event_type': [('PRODUCT_CLICK', 'nhấp vào thẻ sản phẩm; trọng số 3.0 trong xếp hạng gợi ý'),
                 ('PRODUCT_VIEW', 'xem sản phẩm; trọng số 1.0')],
  'source': [('HOME_RECOMMENDATIONS', 'khối gợi ý trên trang chủ'),
             ('HOME_FLASH_SALE', 'khối Flash Sale trên trang chủ'),
             ('HOME_FEATURED', 'khối sản phẩm nổi bật trên trang chủ'),
             ('PRODUCT_DETAIL', 'trang chi tiết sản phẩm')],
 },
 idx={
  'idx_product_interactions_product_occurred': 'Thống kê sự kiện theo sản phẩm và thời gian.',
  'idx_product_interactions_received_at': 'Quét dọn theo giờ server khi purge (hạn 90 ngày).',
  'idx_product_interactions_session_occurred': 'Chỉ mục một phần: lấy lịch sử mới nhất của một phiên khách (xếp `occurred_at`, `id` giảm dần).',
  'idx_product_interactions_user_occurred': 'Chỉ mục một phần: lấy lịch sử mới nhất của một thành viên để tính gợi ý.',
  'product_interactions_pkey': 'Khoá chính.',
  'uq_product_interactions_session_event': 'UNIQUE một phần (phiên, `client_event_id`): chống ghi trùng sự kiện của khách.',
  'uq_product_interactions_user_event': 'UNIQUE một phần (user, `client_event_id`): chống ghi trùng sự kiện của thành viên.',
 },
 rls='Một policy cho mọi lệnh. `boilerplate_owner` bỏ qua. `admin` tất cả; `customer` chỉ dòng có `user_id` = `app.user_id`; `visitor` chỉ dòng có `browsing_session_id` = `app.visitor_id` và phiên đó còn hoạt động (`browsing_session_is_active`, tức chưa hết hạn, chưa thu hồi). Ghi cùng điều kiện. Ngoài RLS, quyền UPDATE/DELETE của vai ứng dụng bị thu hồi nên bảng bất biến.',
 trg={},
)

TABLES['browsing_sessions'] = dict(
 vi='Phiên duyệt web của khách vãng lai',
 purpose='Định danh ẩn danh cho khách chưa đăng nhập, để giữ giỏ hàng khách và ghi sự kiện hành vi. Phiên được nhận diện bằng cookie httpOnly chứa token ngẫu nhiên; DB chỉ lưu băm SHA-256 của token, không lưu token gốc nên lộ DB không lộ phiên.',
 module='`apps/api/src/modules/browsing-sessions/` (`browsing-sessions.service.ts`, `browsing-sessions.repository.ts`, `browsing-sessions-purge.service.ts`); `modules/auth/auth.service.ts` thu hồi phiên khi đăng nhập.',
 lifecycle='Tạo khi khách chạm tới giỏ hoặc API cần phiên mà chưa có cookie hợp lệ: token ngẫu nhiên 32 byte (hex), băm SHA-256, hạn tuyệt đối 30 ngày (không gia hạn được). Tái sử dụng nếu cookie còn hợp lệ. Thu hồi (`revoked_at`) khi người dùng đăng nhập hoặc hoàn tất đăng nhập OAuth kèm cookie khách (`auth.service.ts`). Hết hạn hoặc bị thu hồi thì hàm `purge_browsing_data` xoá giỏ khách và các sự kiện (sau 90 ngày) rồi xoá phiên; vai ứng dụng không có quyền DELETE trực tiếp.',
 cols={
  'id': 'Khoá chính; chính là `app.visitor_id` dùng trong RLS của các bảng giỏ hàng và sự kiện.',
  'token_hash': 'Băm SHA-256 của token trong cookie, 64 ký tự hex thường; duy nhất.',
  'expires_at': 'Thời điểm phiên hết hạn; sau `created_at` và tối đa `created_at` + 30 ngày.',
  'revoked_at': 'Thời điểm phiên bị thu hồi; NULL là chưa thu hồi. Không sớm hơn `created_at`.',
  'created_at': 'Thời điểm tạo phiên.',
  'updated_at': 'Thời điểm sửa cuối; được trigger `trg_browsing_sessions_updated_at` cập nhật tự động.',
 },
 fk={},
 chk={
  'ck_browsing_sessions_expiry_after_created': 'Hạn phải sau thời điểm tạo.',
  'ck_browsing_sessions_revoked_after_created': 'Nếu đã thu hồi thì thời điểm thu hồi không được trước thời điểm tạo.',
  'ck_browsing_sessions_token_hash': '`token_hash` phải đúng 64 ký tự hex thường (SHA-256), chống lưu nhầm token thô.',
  'ck_browsing_sessions_ttl_max': 'Tuổi thọ tuyệt đối tối đa 30 ngày: `expires_at <= created_at + 30 ngày`, phiên không bao giờ được kéo dài quá mốc này.',
 },
 idx={
  'browsing_sessions_pkey': 'Khoá chính.',
  'idx_browsing_sessions_expires_at': 'Quét phiên hết hạn khi purge.',
  'idx_browsing_sessions_revoked_at': 'Chỉ mục một phần chỉ trên phiên đã thu hồi, quét khi purge.',
  'uq_browsing_sessions_token_hash': 'UNIQUE theo `token_hash`: tra phiên từ cookie và bảo đảm không trùng token.',
 },
 rls='Một policy cho mọi lệnh. `boilerplate_owner` bỏ qua. Vai ứng dụng chỉ chế độ `admin` đọc/ghi được; mọi thao tác tạo/tra/thu hồi phiên của dịch vụ đều chạy bằng `accessMode: admin`. Vai ứng dụng bị thu hồi quyền DELETE (chỉ hàm purge xoá).',
 trg={'trg_browsing_sessions_updated_at': 'BEFORE UPDATE, mỗi dòng, gọi `set_homepage_updated_at()` để tự cập nhật `updated_at`.'},
)

TABLES['audit_logs'] = dict(
 vi='Nhật ký kiểm toán',
 purpose='Ghi lại ai đã làm gì, trên đối tượng nào, khi nào, và trạng thái bản ghi trước/sau thay đổi, phục vụ truy vết thao tác nhạy cảm của admin và vendor (duyệt hồ sơ, chế tài, hoàn tiền, kiểm duyệt đánh giá, voucher, flash sale...). Bảng không có `updated_at` vì dòng không được sửa; xoá user hoặc HTX không được xoá bằng chứng nên các FK dùng SET NULL.',
 module='Không có module riêng: nhiều repository/service ghi trực tiếp (`modules/vendors/`, `modules/promotions/`, `modules/products/`, `modules/contents/`, `modules/disputes/`, `modules/admin-finance/`, `modules/auth/`...).',
 lifecycle='Chỉ thêm, ghi trong cùng transaction với thao tác nghiệp vụ. Không có chức năng sửa/xoá trong mã nguồn. Truy vấn mới nhất theo (`resource_type`, `resource_id`, `action`) phục vụ ví dụ `submittedAt` của hàng đợi duyệt sản phẩm.',
 cols={
  'id': 'Khoá chính của dòng nhật ký.',
  'actor_id': 'Người thực hiện (user). NULL khi user đã bị xoá hoặc thao tác của hệ thống.',
  'vendor_id': 'HTX liên quan, dùng để HTX chỉ xem nhật ký của gian hàng mình; NULL với thao tác cấp sàn.',
  'action': 'Mã hành động dạng chuỗi tự do theo quy ước (ví dụ `VENDOR_SUSPENDED`, `PRODUCT_REVIEW_HIDDEN`, `PLATFORM_VOUCHER_CREATED`, `CREATE_FLASH_SALE_CAMPAIGN`, `DISPUTE_DECIDED`). Không có CHECK ép danh sách.',
  'resource_type': 'Loại đối tượng bị tác động (ví dụ `Vendor`, `Product`, `ProductReview`, `PlatformVoucher`, `VendorVoucher`, `FlashSale`, `Dispute`, `PayoutBatch`).',
  'resource_id': 'Định danh đối tượng dạng text (thường là UUID; với ngân sách tháng là `YYYY-MM-01`). NULL khi thao tác không gắn một bản ghi.',
  'ip_address': 'Địa chỉ IP của người thực hiện. Cột có trong schema nhưng mã nguồn hiện chưa thấy chỗ nào ghi vào, nên thực tế đang để NULL.',
  'before_state': 'Ảnh chụp JSON của đối tượng/trường trước thay đổi; NULL khi không áp dụng (ví dụ tạo mới). Chỉ một số nơi ghi.',
  'after_state': 'Ảnh chụp JSON sau thay đổi hoặc dữ liệu bổ sung của thao tác; nhiều nơi không điền.',
  'created_at': 'Thời điểm xảy ra thao tác (ghi bởi DB).',
 },
 fk={
  'actor_id': ('n–0..1', 'Xoá user thì dòng nhật ký vẫn giữ nguyên, chỉ mất liên kết người làm (SET NULL): không để việc xoá tài khoản xoá bằng chứng.'),
  'vendor_id': ('n–0..1', 'Xoá HTX thì nhật ký vẫn giữ, chỉ mất liên kết gian hàng (SET NULL).'),
 },
 chk={},
 idx={
  'audit_logs_pkey': 'Khoá chính.',
  'idx_audit_logs_actor_id': 'Tra mọi hành động của một người; hỗ trợ FK.',
  'idx_audit_logs_created_at': 'Duyệt/lọc nhật ký theo thời gian.',
  'idx_audit_logs_resource_action_created': 'Lấy dòng mới nhất của một hành động trên một đối tượng (`resource_type`, `resource_id`, `action`, `created_at` giảm dần), ví dụ `submittedAt` của hàng đợi duyệt sản phẩm.',
  'idx_audit_logs_vendor_id': 'HTX xem nhật ký của gian hàng mình; hỗ trợ FK.',
 },
 rls='Một policy cho mọi lệnh, áp cho vai `boilerplate_app`. `admin` đọc/ghi tất cả; `vendor` chỉ dòng có `vendor_id` = `app.vendor_id` (cả đọc và ghi, nên HTX chỉ thấy/ghi nhật ký của gian hàng mình). Khách, người mua không truy cập được.',
 trg={},
)

OVERVIEW = {}
OVERVIEW['diagram'] = '''## 1. Sơ đồ

![ERD 5: Giỏ hàng, Khuyến mãi, Flash Sale, Đánh giá, Kiểm toán](../image/SD-34.png)

*Hình 6.6. Sơ đồ thực thể kết hợp ERD 5 (SD-34): giỏ hàng, khuyến mãi 2 tầng, Flash Sale, đánh giá, hành vi duyệt web và nhật ký kiểm toán (12 bảng).*
*Nguồn: nhóm xây dựng từ catalog schema PostgreSQL và các file Drizzle trong `apps/api/src/core/database/schema/`.*

File nguồn có thể chỉnh sửa: [SD-34.drawio](../drawio/SD-34.drawio)

**Cách đọc sơ đồ**

- Mỗi hộp là một bảng; các cột được đánh dấu `PK` (khoá chính), `FK` (khoá ngoại), `UQ` (có ràng buộc duy nhất). Dấu `?` sau tên cột nghĩa là cột cho phép NULL.
- Đường nối có chân chim (crow's foot) kiểu `─<` là quan hệ một–nhiều với khoá ngoại NOT NULL (con bắt buộc có cha); kiểu `─o<` là khoá ngoại cho phép NULL (con có thể không có cha).
- Hộp nét đứt màu xám là bảng thuộc sơ đồ khác (`users`, `vendors`, `products`, `product_variants`, `user_addresses`), chỉ vẽ để thấy điểm nối.
- Ý nghĩa chi tiết của từng cột, hành vi ON DELETE và các ràng buộc được giải thích ở mục 3.

---
'''

OVERVIEW['relations'] = '''## 2. Tổng quan quan hệ

Nhóm 12 bảng gồm bốn cụm gắn với nhau qua phiên duyệt web và các bảng lõi của danh mục/người dùng.

**Cụm giỏ hàng.** `carts` là gốc: mỗi thành viên có tối đa một giỏ (`users` 1–0..1 `carts`), mỗi phiên khách có tối đa một giỏ khách (`browsing_sessions` 1–0..1 `carts`). Một giỏ có nhiều dòng hàng (`carts` 1–n `cart_items`; mỗi biến thể một dòng) và tối đa một voucher cho mỗi HTX (`carts` 1–n `cart_vendor_vouchers`, unique theo cặp giỏ + HTX). Mỗi dòng hàng trỏ tới sản phẩm, biến thể và HTX; mỗi giỏ có thể trỏ tới một địa chỉ nhận hàng (`user_addresses`) và một voucher sàn (`platform_vouchers`).

**Cụm khuyến mãi 2 tầng.** Tầng Sàn gồm `platform_vouchers` (mã giảm trên đơn hoặc trên phí ship, Sàn trợ giá) và `platform_promotion_budgets` (một con số ngân sách mỗi tháng, chỉ để cảnh báo). Tầng HTX là `vendor_vouchers` (1 HTX – n voucher, chỉ áp cho hàng của HTX đó). `flash_sales` 1–n `flash_sale_products`, mỗi dòng gắn một biến thể với giá sale; `product_variants` 1–n `flash_sale_products`.

**Cụm đánh giá.** `products_reviews` thuộc một sản phẩm (n–1, xoá sản phẩm thì xoá đánh giá) và tuỳ chọn trỏ tới biến thể, người viết và quản trị viên kiểm duyệt (đều SET NULL).

**Cụm hành vi và kiểm toán.** `browsing_sessions` 1–n `product_interactions`; sự kiện thuộc đúng một chủ thể (thành viên hoặc phiên khách) và một sản phẩm. `audit_logs` n–0..1 `users` (người làm) và n–0..1 `vendors` (gian hàng liên quan), cả hai SET NULL để không mất bằng chứng.

**Luồng giỏ hàng đến thanh toán.** Khách (đăng nhập hoặc vãng lai) thêm biến thể vào giỏ: hệ thống tạo `carts` nếu chưa có, thêm hoặc cộng dồn `cart_items` (tối đa 999, không quá tồn kho). Khi xem giỏ, mã tính toán nhóm dòng được chọn theo HTX, lấy giá Flash Sale đang chạy từ `flash_sale_products`/`flash_sales`, ước tính cước theo `selected_address_id`, rồi áp voucher. Khi đặt hàng, `checkout` khoá và tăng `used_count` của các voucher đã dùng, tạo đơn và đơn con theo HTX, xoá các dòng đã chọn và các voucher HTX tương ứng khỏi giỏ, đặt `applied_platform_voucher_id` về NULL. Khi thành viên đăng nhập với cookie khách còn hoạt động, giỏ khách được gộp vào giỏ thành viên.

**Luồng chồng voucher.** Một giỏ được dùng tối đa 1 voucher sàn cộng 1 voucher cho mỗi HTX có trong giỏ. Thứ tự tính: trước hết trừ voucher HTX trên tiền hàng của từng HTX (kiểm tra đơn tối thiểu, hiệu lực, giảm cố định hoặc theo % có trần); sau đó voucher sàn `ORDER_DISCOUNT` tính trên tổng giá trị đã trừ voucher HTX, hoặc `SHIPPING_DISCOUNT` tính trên tổng phí ship; khoản giảm của sàn được phân bổ pro-rata xuống từng đơn con (làm tròn xuống, phần dư cộng vào đơn con lớn nhất). Voucher HTX trừ vào doanh thu HTX; voucher sàn do Sàn chịu. Khi huỷ đơn, lượt dùng voucher HTX hoàn theo đơn con của HTX đó; lượt dùng voucher sàn chỉ hoàn khi toàn bộ đơn con bị huỷ (theo đặc tả chức năng 8.2). Ngân sách tháng (`platform_promotion_budgets`) chỉ so sánh với tổng đã chi để cảnh báo.

**Luồng Flash Sale.** Admin tạo `flash_sales` ở `DRAFT`, thêm tối đa 100 dòng `flash_sale_products` (giá sale phải thấp hơn giá gốc), rồi xuất bản; ràng buộc EXCLUDE bảo đảm hai chiến dịch đã xuất bản không chồng khung giờ. Trong khung giờ, trang chủ hiển thị chiến dịch đang chạy và giỏ hàng lấy `price_minor` thay giá niêm yết. Hết giờ hoặc lưu trữ thì giá sale ngừng áp dụng.

---
'''

CONVENTIONS = '''## 4. Quy ước chung

- **Tiền tệ.** Mọi cột `*_minor` là số tiền theo đơn vị nhỏ nhất của tiền tệ; với VND (không có phần thập phân) đó chính là số đồng. Kiểu `bigint` cho tiền, riêng `discount_value` là `integer` vì có thể là phần trăm. `currency_code` chỉ có ở `flash_sale_products` và chỉ nhận `VND`.
- **Thời gian.** Mọi mốc thời gian là `timestamp with time zone` (UTC trong DB). Riêng `platform_promotion_budgets.month` là `date` và "tháng" khi thống kê tính theo giờ Việt Nam (UTC+7).
- **Khoá chính.** Hầu hết là `uuid` mặc định `gen_random_uuid()`. Ngoại lệ: `platform_promotion_budgets` dùng chính `month` làm khoá chính.
- **Xoá mềm.** Cột `deleted_at` NULL nghĩa là còn tồn tại. Có ở `platform_vouchers`, `vendor_vouchers`, `flash_sales`, `flash_sale_products`, `products_reviews`. Các UNIQUE trên mã/slug là chỉ mục một phần `WHERE deleted_at IS NULL` để mã của bản ghi đã xoá được dùng lại (trừ `uq_flash_sales_slug` là UNIQUE toàn bảng). Quyền DELETE cứng của vai ứng dụng bị thu hồi trên `flash_sales` và `flash_sale_products`.
- **Dấu thời gian sửa.** `updated_at` do trigger `set_homepage_updated_at()` cập nhật cho `flash_sales`, `flash_sale_products`, `browsing_sessions`; ở các bảng khác do mã ứng dụng ghi. Các bảng chỉ-thêm (`product_interactions`, `audit_logs`) không có `updated_at`.
- **Kiểu liệt kê.** Không dùng kiểu ENUM của Postgres; các tập giá trị là cột `text` kèm CHECK (hoặc kiểu union trong TypeScript khi không có CHECK, như `audit_logs.action`).
- **Cách đặt tên.** CHECK `ck_<bảng>_<ý>`, UNIQUE `uq_<bảng>_<cột>`, chỉ mục `idx_<bảng>_<cột>`, trigger `trg_<bảng>_<ý>`, EXCLUDE `ex_<bảng>_<ý>`. Tên bảng đánh giá là `products_reviews` nhưng tên ràng buộc dùng `product_reviews`.
- **Hành vi ON UPDATE.** Mọi khoá ngoại trong nhóm đều `NO ACTION` vì khoá chính là UUID bất biến.
- **RLS.** Cả 12 bảng đều `ENABLE` và `FORCE ROW LEVEL SECURITY`, mỗi bảng đúng một policy. Chế độ truy cập đặt qua `app.access_mode` (`admin`, `vendor`, `customer`, `visitor`, `public`) cùng `app.user_id`, `app.vendor_id`, `app.visitor_id`. Vai `boilerplate_owner` (migration) bỏ qua RLS ở nhiều bảng.
- **Bất biến dữ liệu.** `product_interactions` bất biến do quyền: UPDATE/DELETE bị thu hồi. `audit_logs` chỉ-thêm theo quy ước của mã nguồn; DB không thu hồi quyền sửa/xoá trên bảng này.

---
'''

DIFFS = '''## 5. Điều chỉnh so với bản cũ

Bản cũ của tài liệu này chỉ có sơ đồ Mermaid rút gọn và vài câu mô tả; nhiều tên cột và ý nghĩa không khớp schema thật. Các điểm đã sửa theo `schema-catalog.json`:

| Bảng | Bản cũ | Thực tế |
|------|--------|---------|
| `carts` | Cột `delivery_address_id`; chỉ 4 cột | Cột tên `selected_address_id`; thêm `applied_platform_voucher_id`, `created_at`, `updated_at`; tổng 7 cột. `browsing_session_id` và `user_id` đều nullable, có CHECK phải có ít nhất một. |
| `cart_items` | 6 cột | 10 cột: thêm `is_selected`, `unit_price_snapshot_minor`, `created_at`, `updated_at`. |
| `cart_vendor_vouchers` | 4 cột | Thêm `created_at`; có UNIQUE (giỏ, HTX). |
| `platform_vouchers` | Cột `scope`, `discount_value_minor` | Cột thật là `voucher_scope` (`ORDER_DISCOUNT`/`SHIPPING_DISCOUNT`), `discount_type`, `discount_value` (integer, không có hậu tố `_minor`), cộng `min_order_value_minor`, `max_discount_minor`, `usage_limit`, `used_count`, `starts_at`, `expires_at`, `is_active`, `deleted_at`...; tổng 17 cột. |
| `platform_promotion_budgets` | Có `id`, `created_by`, `total_budget_minor`, `spent_minor`; mô tả là "trần chi tiêu" | Khoá chính là `month` (ngày mùng 1), cột `amount_minor`, `updated_by_user_id`, `updated_at`; không có `spent_minor` (số đã chi tính khi thống kê từ lượt dùng voucher); chạm ngân sách chỉ cảnh báo, không chặn voucher. |
| `vendor_vouchers` | 4 cột | 17 cột, cùng khuôn với `platform_vouchers` trừ `voucher_scope`; unique (HTX, mã) trên bản ghi chưa xoá. |
| `flash_sales` | Cột `title` | Cột thật là `name`; thêm `slug`, `published_at`, `deleted_at`, `created_at`, `updated_at`; trạng thái `DRAFT`/`PUBLISHED`/`ARCHIVED`; có EXCLUDE chống trùng khung giờ. |
| `flash_sale_products` | `sale_price_minor` và `quota` (hạn mức số lượng) | Giá là `price_minor`; **không có cột `quota`**, Flash Sale không giới hạn số suất trong schema; thêm `currency_code`, `sort_order`, `created_at`, `updated_at`, `deleted_at`. |
| `products_reviews` | 6 cột | 20 cột: thêm tên/ảnh người đánh giá, `content`, `media`, `is_verified_purchase`, `helpful_count`, phản hồi HTX, các cột kiểm duyệt (`moderated_by_user_id`, `moderated_at`, `moderation_reason`), `deleted_at`; `status` chỉ `APPROVED`/`HIDDEN`. |
| `browsing_sessions` | Cột `session_token` | Cột thật là `token_hash` (băm SHA-256 64 ký tự hex, không lưu token thô); thêm `revoked_at`, `created_at`, `updated_at`; tuổi thọ tối đa 30 ngày do CHECK. |
| `product_interactions` | Chỉ `event_type`; mô tả "xem, tìm kiếm, thêm giỏ hàng" | Chỉ có hai loại `PRODUCT_CLICK`, `PRODUCT_VIEW`; thêm `client_event_id`, `source`, `occurred_at`, `received_at`; chủ thể thuộc đúng một trong user hoặc phiên. Không ghi sự kiện tìm kiếm hay thêm giỏ. |
| `audit_logs` | `actor_user_id`, `entity_type`; mô tả "bất biến" | Cột thật là `actor_id`, `resource_type`; thêm `resource_id`, `ip_address`, `before_state`, `after_state`; bất biến chỉ theo quy ước mã, DB không thu hồi quyền sửa/xoá. |
| Quan hệ | Chỉ 6 đường nối | Thực tế có thêm các khoá ngoại của `carts` (`users`, `user_addresses`, `platform_vouchers`), `cart_items` (`products`, `product_variants`, `vendors`), `cart_vendor_vouchers` (`vendors`), `vendor_vouchers` (`vendors`), `flash_sale_products` (`product_variants`), `products_reviews` (`products`, `product_variants`, `users` hai lần), `product_interactions` (`products`, `users`), `audit_logs` (`users`, `vendors`), `platform_promotion_budgets` (`users`). |

**Những điểm chưa rõ trong mã nguồn** (ghi nhận thay vì suy đoán):

- `products_reviews.helpful_count`: không thấy chức năng nào tăng giá trị; ý nghĩa dựa vào tên cột và việc API trả ra.
- `products_reviews.deleted_at`: các truy vấn đều lọc nhưng chưa thấy nơi nào ghi.
- `audit_logs.ip_address`: có trong schema, chưa thấy nơi ghi.
- `cart_items.unit_price_snapshot_minor`: được ghi khi thêm/gộp giỏ, nhưng mã tính giỏ hiện lấy giá từ biến thể và Flash Sale, chưa thấy dùng giá chụp để so sánh hay cảnh báo đổi giá.
- Đặc tả chức năng 8.1 nêu "giới hạn lượt dùng mỗi khách" cho voucher, nhưng schema chỉ có tổng `usage_limit`, không có bảng ghi lượt dùng theo từng khách trong nhóm này.
- `carts.browsing_session_id` của giỏ thành viên: schema cho phép cả hai cột cùng có giá trị, mã hiện chỉ gán cột này cho giỏ khách.
- Gộp giỏ khách khi đăng nhập: luồng đăng nhập thu hồi phiên khách (`revokeSessionByToken`), trong khi `mergeGuestCart` chỉ gộp khi phiên khách còn hoạt động; thứ tự thực tế giữa hai thao tác chưa được xác nhận trong phạm vi tài liệu này.
'''



def cell(s):
    return str(s).replace('|', '\\|').replace('\n', ' ')


def col_constraints(t, c):
    out = []
    for k in t['constraints']:
        if k['type'] == 'p' and c in k['cols']:
            out.append('PK' + (' (composite)' if len(k['cols']) > 1 else ''))
        elif k['type'] == 'f' and c in k['cols']:
            out.append(f"FK → `{k['ref_table']}.{k['ref_cols'][0]}`")
        elif k['type'] == 'u' and c in k['cols']:
            out.append('UQ')
        elif k['type'] == 'c' and re.search(r'\b' + re.escape(c) + r'\b', k['def']):
            out.append(f"CHECK `{k['name']}`")
    for i in t['indexes']:
        d = i['def']
        if 'UNIQUE' in d and ' WHERE ' in d and not d.split('ON ')[1].startswith('public.' + t['name'] + ' USING btree (id)'):
            m = re.search(r'USING btree \(([^)]*)\)', d)
            if m and c in [x.strip() for x in m.group(1).split(',')] and not any(k['type'] == 'p' for k in t['constraints'] if c in k['cols']):
                out.append(f"UQ một phần `{re.search(r'INDEX (\S+)', d).group(1)}`")
        elif 'UNIQUE' in d and ' WHERE ' not in d and 'pkey' not in d and not any(k['type'] == 'u' and k['name'] in d for k in t['constraints']):
            m = re.search(r'USING btree \(([^)]*)\)', d)
            if m and c in [x.strip() for x in m.group(1).split(',')]:
                out.append(f"UQ `{re.search(r'INDEX (\S+)', d).group(1)}`")
    return '<br>'.join(out) if out else '—'


def idx_kind(d):
    if 'USING gist' in d: return 'gist (EXCLUDE)'
    if 'USING gin' in d: return 'gin'
    u = 'unique' if 'UNIQUE' in d else 'btree'
    if ' WHERE ' in d: u += ' + partial' if u == 'unique' else ' (partial)'
    return u


def idx_cols(d):
    m = re.search(r'USING \w+ \((.*?)\)(?: WHERE|$)', d)
    return m.group(1) if m else d


def render_table(i, name):
    t = CAT[name]; C = TABLES[name]
    L = []
    L.append(f"### 3.{i} `{name}` — {C['vi']}\n")
    L.append(f"**Mục đích.** {C['purpose']}\n")
    L.append(f"**Module sở hữu.** {C['module']}\n")
    L.append(f"**Vòng đời bản ghi.** {C['lifecycle']}\n")
    L.append(f"**Số cột:** {len(t['columns'])} · **PK:** " + ', '.join(f"`{c}`" for k in t['constraints'] if k['type'] == 'p' for c in k['cols']) + '\n')
    L.append('**Bảng cột**\n')
    L.append('| # | Cột | Kiểu | NULL | Mặc định | Ràng buộc (PK/FK/UQ/CHECK) | Ý nghĩa |')
    L.append('|---|-----|------|------|----------|----------------------------|---------|')
    for n, c in enumerate(t['columns'], 1):
        meaning = C['cols'].get(c['name'])
        assert meaning, f"thiếu ý nghĩa {name}.{c['name']}"
        dflt = f"`{c['default']}`" if c['default'] else '—'
        L.append(f"| {n} | `{c['name']}` | `{c['type']}` | {'NOT NULL' if c['not_null'] else 'NULL'} | {dflt} | {cell(col_constraints(t, c['name']))} | {cell(meaning)} |")
    extra = set(C['cols']) - {c['name'] for c in t['columns']}
    assert not extra, f"cột thừa {name}: {extra}"
    L.append('')
    fks = [k for k in t['constraints'] if k['type'] == 'f']
    L.append('**Khoá ngoại**\n')
    if fks:
        L.append('| Cột | Tham chiếu | Bắt buộc? | ON DELETE | ON UPDATE | Bản số | Giải thích khi xoá bản ghi cha |')
        L.append('|-----|------------|-----------|-----------|-----------|--------|--------------------------------|')
        colnn = {c['name']: c['not_null'] for c in t['columns']}
        for k in fks:
            col = k['cols'][0]
            ex = C['fk'].get(col)
            assert ex, f"thiếu FK {name}.{col}"
            card, expl = ex
            L.append(f"| `{col}` | `{k['ref_table']}.{k['ref_cols'][0]}` | {'Có (NOT NULL)' if colnn[col] else 'Không (NULL được)'} | {ACT[k['on_delete']]} | {ACT[k['on_update']]} | {card} | {cell(expl)} |")
        assert set(C['fk']) == {k['cols'][0] for k in fks}, f'FK lệch {name}'
    else:
        L.append('Bảng không có khoá ngoại.')
    L.append('')
    chk = [k for k in t['constraints'] if k['type'] in ('c', 'x')]
    L.append('**Ràng buộc CHECK / EXCLUDE**\n')
    if chk:
        L.append('| Tên | Điều kiện (từ catalog) | Ý nghĩa nghiệp vụ |')
        L.append('|-----|------------------------|-------------------|')
        for k in chk:
            ex = C['chk'].get(k['name'])
            assert ex, f"thiếu CHECK {name}.{k['name']}"
            L.append(f"| `{k['name']}` | `{cell(k['def'])}` | {cell(ex)} |")
        assert set(C['chk']) == {k['name'] for k in chk}, f'CHECK lệch {name}'
    else:
        L.append('Bảng không có ràng buộc CHECK.')
    L.append('')
    if C.get('enums'):
        L.append('**Giá trị của các cột kiểu liệt kê**\n')
        for col, vals in C['enums'].items():
            L.append(f"- `{col}`:")
            for v, mean in vals:
                L.append(f"  - `{v}` — {mean}")
        L.append('')
    L.append('**Chỉ mục & UNIQUE**\n')
    L.append('| Tên | Cột | Loại | Mục đích |')
    L.append('|-----|-----|------|----------|')
    for ix in t['indexes']:
        nm = re.search(r'INDEX (\S+)', ix['def']).group(1)
        ex = C['idx'].get(nm)
        assert ex, f"thiếu chỉ mục {name}.{nm}"
        L.append(f"| `{nm}` | `{cell(idx_cols(ix['def']))}` | {idx_kind(ix['def'])} | {cell(ex)} |")
    assert set(C['idx']) == {re.search(r'INDEX (\S+)', ix['def']).group(1) for ix in t['indexes']}, f'index lệch {name}'
    L.append('')
    L.append('**RLS**\n')
    L.append(f"ENABLE ROW LEVEL SECURITY: {'có' if t['rls'] else 'không'} · FORCE ROW LEVEL SECURITY: {'có' if t['force_rls'] else 'không'}.\n")
    for p in t['policies']:
        L.append(f"- Policy `{p['name']}` — lệnh `{p['cmd']}`, vai trò {', '.join('`'+r+'`' for r in p['roles'])}.")
    L.append(f"  {C['rls']}\n")
    L.append('**Triggers**\n')
    if t['triggers']:
        for tr in t['triggers']:
            ex = C['trg'].get(tr['name'])
            assert ex, f"thiếu trigger {name}.{tr['name']}"
            L.append(f"- `{tr['name']}` — {ex}")
        assert set(C['trg']) == {tr['name'] for tr in t['triggers']}
    else:
        L.append('Bảng không có trigger.')
    L.append('\n---\n')
    return '\n'.join(L)


def main():
    names = G['tables']
    total = sum(len(CAT[n]['columns']) for n in names)
    out = [f"# SD-34: {G['title']}\n",
           '- **Mã sơ đồ:** SD-34',
           '- **Nhóm:** Cơ sở dữ liệu & ERD (Database)',
           f"- **Số lượng bảng:** {len(names)} bảng, tổng {total} cột",
           '- **Nguồn đối chiếu:** `reports/schema/schema-catalog.json` (kết xuất từ PostgreSQL đã chạy toàn bộ migration), các file Drizzle trong `apps/api/src/core/database/schema/` (`carts.ts`, `cart-items.ts`, `cart-vendor-vouchers.ts`, `platform-vouchers.ts`, `platform-promotion-budgets.ts`, `vendor-vouchers.ts`, `flash-sales.ts`, `flash-sale-products.ts`, `product-reviews.ts`, `browsing-sessions.ts`, `product-interactions.ts`, `audit-logs.ts`), mã module trong `apps/api/src/modules/` và `docs/business-docs`.',
           '', '---', '']
    out.append(OVERVIEW['diagram'])
    out.append(OVERVIEW['relations'])
    out.append('## 3. Từ điển dữ liệu\n')
    out.append('Bảng tóm tắt số cột:\n')
    out.append('| # | Bảng | Tên nghiệp vụ | Số cột |')
    out.append('|---|------|---------------|--------|')
    for i, n in enumerate(names, 1):
        out.append(f"| 3.{i} | `{n}` | {TABLES[n]['vi']} | {len(CAT[n]['columns'])} |")
    out.append(f"| | **Tổng** | | **{total}** |\n")
    for i, n in enumerate(names, 1):
        out.append(render_table(i, n))
    out.append(CONVENTIONS)
    out.append(DIFFS)
    pathlib.Path(ROOT / 'docs/SD-34.md').write_text('\n'.join(out), encoding='utf-8')
    for n in names:
        print(n, len(CAT[n]['columns']))
    print('total', total)


if __name__ == '__main__':
    sys.path.insert(0, str(pathlib.Path(__file__).parent))
    main()


# The report has one version: drop any "so với bản cũ" section.
import subprocess as _sp, sys as _sys, os as _os
_sp.run([_sys.executable, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "strip_history.py"),
         _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "docs", "SD-34.md")], check=True)
