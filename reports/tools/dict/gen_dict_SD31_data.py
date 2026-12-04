# -*- coding: utf-8 -*-
"""Nội dung diễn giải (ý nghĩa nghiệp vụ) cho SD-31. Phần cơ học do gen_dict_SD-31.py đọc từ schema-catalog.json."""

T = {}  # table -> dict(vi, purpose, module, lifecycle)
C = {}  # (table, col) -> meaning
FK = {}  # constraint name -> explanation
CK = {}  # constraint name -> meaning
IX = {}  # index name -> purpose
POL = {}  # table -> list of rule texts (one per policy, in catalog order)
TRG = {}  # trigger name -> meaning

COMMON = {
 'id': 'Khoá chính, UUID do cơ sở dữ liệu tự sinh (`gen_random_uuid()`); định danh nội bộ ổn định của bản ghi, các bảng khác tham chiếu bằng giá trị này.',
 'created_at': 'Thời điểm bản ghi được tạo (có múi giờ); do cơ sở dữ liệu gán `now()`, không đổi về sau.',
 'updated_at': 'Thời điểm bản ghi được sửa gần nhất; trigger `set_homepage_updated_at` gán lại `now()` trong mỗi lệnh UPDATE.',
 'deleted_at': 'Thời điểm xoá mềm. NULL nghĩa là bản ghi còn hiệu lực; khác NULL nghĩa là đã bị xoá/lưu kho và bị loại khỏi mọi truy vấn công khai.',
}

# ---------------------------------------------------------------- regions
T['regions'] = dict(
 vi='Vùng sinh thái',
 purpose='Danh mục 6 vùng sinh thái – địa lý của Việt Nam (Đồng bằng sông Hồng, Trung du và miền núi phía Bắc, Bắc Trung Bộ và Duyên hải miền Trung, Tây Nguyên, Đông Nam Bộ, Đồng bằng sông Cửu Long). Mỗi tỉnh/thành thuộc đúng một vùng; vùng là mức gom nhóm cao nhất để lọc sản phẩm OCOP theo xuất xứ và để vẽ bản đồ nông sản. Đây là dữ liệu tham chiếu rất ít thay đổi.',
 module='`apps/api/src/modules/catalog` (đọc công khai qua `GET /api/v1/regions`); khai báo tại `apps/api/src/core/database/schema/regions.ts`.',
 lifecycle='Được nạp một lần bằng migration `0049_reference_data.sql` (upsert theo `code`, DR-0056). Chỉ chế độ `admin` được ghi (policy RLS). Không có API quản trị vùng và không có xoá mềm; muốn ẩn một vùng thì đặt `is_active = false`. Vai trò runtime `boilerplate_app` bị thu hồi quyền DELETE (`99-grants.sql`).')
C.update({
 ('regions','code'):'Mã vùng ổn định dùng làm khoá nghiệp vụ khi seed/upsert và khi lọc (ví dụ `DBSH`, `TDMNPB`, `BTB_DHMT`, `TAY_NGUYEN`, `DONG_NAM_BO`, `DBSCL`). Duy nhất, không được rỗng.',
 ('regions','slug'):'Định danh dạng URL của vùng (ví dụ `dong-bang-song-hong`): chữ thường, chữ số, nối bằng dấu gạch ngang. Duy nhất.',
 ('regions','name'):'Tên hiển thị tiếng Việt của vùng, không được rỗng.',
 ('regions','sort_order'):'Thứ tự hiển thị trong danh sách vùng, tăng dần, không âm. Seed gán 1–6.',
 ('regions','is_active'):'Cờ bật/tắt vùng. Chỉ vùng `true` mới xuất hiện với khách (chế độ public/vendor); mặc định `false` để dữ liệu mới không lộ ra trước khi được bật.',
})

# ---------------------------------------------------------------- provinces
T['provinces'] = dict(
 vi='Tỉnh/Thành phố',
 purpose='Danh mục 34 tỉnh/thành phố sau sáp nhập hành chính năm 2025 (Nghị quyết 202/2025/QH15, DR-0005), mỗi tỉnh thuộc một vùng sinh thái. Là nơi xuất xứ của sản phẩm (`products.origin_province_id`), gắn với câu chuyện (`stories.province_id`) và là cấp trên của phường/xã trong địa chỉ hai cấp (DR-0002). Các tỉnh đã bị sáp nhập vẫn được giữ lại nhưng tắt `is_active`.',
 module='`apps/api/src/modules/catalog` (`GET /api/v1/provinces`, `GET /api/v1/provinces/map-stats`); schema `provinces.ts`.',
 lifecycle='Nạp bằng migration `0049_reference_data.sql` và `db:seed-master` (upsert theo `code`). Không có API quản trị; chỉ `admin` được ghi. Không bao giờ xoá: tỉnh không còn tồn tại bị đặt `is_active = false` vì nhiều bảng khác trỏ tới `id` (DR-0005). Không có xoá mềm.')
C.update({
 ('provinces','code'):'Mã tỉnh dạng chữ do dự án đặt (ví dụ `HN`, `HP`, `QT`, `VL`), duy nhất toàn quốc và không rỗng; là khoá để seed upsert và để các bộ lọc/DTO nhận `provinceCode`.',
 ('provinces','name'):'Tên chính thức hiển thị, kèm loại đơn vị (ví dụ "Thành phố Hà Nội", "Tỉnh Quảng Trị"); không rỗng.',
 ('provinces','region_id'):'Vùng sinh thái chứa tỉnh này. Bắt buộc; mỗi tỉnh thuộc đúng một vùng.',
 ('provinces','is_active'):'Tỉnh còn trên bản đồ hành chính hiện hành và được hiển thị công khai. Tỉnh đã sáp nhập bị đặt `false` (không xoá). Mặc định `false`.',
})

# ---------------------------------------------------------------- wards
T['wards'] = dict(
 vi='Phường/Xã',
 purpose='Đơn vị hành chính cấp xã (phường, xã, thị trấn) nằm trực tiếp dưới tỉnh, không còn cấp quận/huyện. Dùng ở bước chọn địa chỉ lấy hàng của hồ sơ đăng ký hợp tác xã. Dữ liệu gồm khoảng 3.321 phường/xã lấy từ `apps/api/data/administrative-units.json` (DR-0005).',
 module='`apps/api/src/modules/catalog` (`GET /api/v1/wards`); schema `wards.ts`; địa chỉ lấy hàng do `apps/api/src/modules/vendor-applications` dùng.',
 lifecycle='Nạp bằng migration `0049_reference_data.sql` (upsert theo `code`); policy chỉ gán cho `boilerplate_app` nên migration phải tạm bỏ FORCE RLS khi nạp rồi bật lại. Không có API ghi, không xoá mềm; ẩn bằng `is_active = false`. Runtime bị thu hồi quyền DELETE.')
C.update({
 ('wards','code'):'Mã phường/xã chính thức, duy nhất toàn quốc để seed upsert theo mã; không được rỗng.',
 ('wards','name'):'Tên phường/xã (kèm loại đơn vị), không rỗng.',
 ('wards','province_id'):'Tỉnh/thành mà phường/xã trực thuộc; bắt buộc.',
 ('wards','is_active'):'Cho phép chọn/hiển thị phường/xã ở bước địa chỉ; mặc định `false`.',
})

# ---------------------------------------------------------------- categories
T['categories'] = dict(
 vi='Danh mục sản phẩm',
 purpose='Cây danh mục ngành hàng dùng chung toàn sàn (mỗi sản phẩm có đúng một danh mục chính, quyết định D01). Quan hệ cha–con qua `parent_id` (tự tham chiếu) cho phép danh mục con; migration `0049` nạp 6 danh mục gốc (Thực phẩm, Đồ uống, Thảo dược và Trà, Thủ công mỹ nghệ, Vải và May mặc, Du lịch cộng đồng). Một danh mục chỉ công khai khi bản thân và mọi tổ tiên đều đang hoạt động.',
 module='`apps/api/src/modules/catalog` (`GET /api/v1/categories`; quản trị `admin/categories` gồm GET/POST/PATCH/DELETE); schema `categories.ts`.',
 lifecycle='Admin tạo/sửa/xoá qua API quản trị. Xoá là xoá mềm (`deleted_at`) và bị chặn khi còn sản phẩm thuộc danh mục (`CategoryHasProductsError`); cập nhật chặn chọn chính mình hoặc tạo vòng lặp làm cha. Runtime bị thu hồi quyền DELETE nên không có xoá cứng.')
C.update({
 ('categories','name'):'Tên danh mục hiển thị, không rỗng.',
 ('categories','slug'):'Định danh dạng URL (chữ thường, số, gạch ngang), duy nhất; dùng để lọc danh mục và để banner trỏ tới (`target_value.categorySlug`).',
 ('categories','parent_id'):'Danh mục cha; NULL nghĩa là danh mục gốc. Không được trỏ tới chính nó. Xoá cha bị RESTRICT khi còn con.',
 ('categories','image_asset_id'):'Ảnh đại diện/biểu tượng của danh mục, trỏ tới `media_assets`; NULL nếu chưa có ảnh.',
 ('categories','sort_order'):'Thứ tự hiển thị giữa các danh mục cùng cấp, tăng dần, không âm.',
 ('categories','is_active'):'Bật/tắt danh mục. Danh mục (hoặc tổ tiên của nó) tắt thì sản phẩm thuộc nó không công khai. Mặc định `false`.',
})

# ---------------------------------------------------------------- products
T['products'] = dict(
 vi='Sản phẩm OCOP',
 purpose='Bản ghi sản phẩm của một gian hàng (hợp tác xã/vendor): thông tin giới thiệu, danh mục, tỉnh xuất xứ, trạng thái kiểm duyệt và các cờ nổi bật. Giá, tồn kho và quy cách nằm ở `product_variants`, sao OCOP nằm ở `product_certifications`, ảnh nằm ở `product_images` (quyết định D13: tách sao chứng nhận khỏi điểm đánh giá và số lượng đã bán). Một sản phẩm chỉ hiện công khai khi đạt đủ điều kiện do hàm `catalog_product_is_public`.',
 module='`apps/api/src/modules/products` (vendor: `vendor-products.service.ts`; admin: `product-publication.service.ts`, `admin-products.controller.ts`; công khai: `products-public.repository.ts`); schema `products.ts`.',
 lifecycle='Vendor tạo ở trạng thái `DRAFT`, chỉnh sửa rồi gửi duyệt (`DRAFT` → `PENDING_REVIEW`) hoặc rút khỏi bán (`PUBLISHED` → `DRAFT`); trigger `products_vendor_status_guard` khoá mọi chuyển trạng thái khác của vendor. Sàn xuất bản (`PUBLISHED`, ghi `published_at`) sau khi thẩm định điều kiện (vendor sẵn sàng bán, danh mục và tỉnh đang hoạt động, biến thể mặc định giá > 0, ảnh công khai, chứng nhận OCOP hiện hành còn hạn), hoặc từ chối (trả về `DRAFT` kèm lý do). Xoá là xoá mềm: `status = ARCHIVED` và `deleted_at` được đặt cùng lúc. Runtime không có quyền DELETE.')
C.update({
 ('products','vendor_id'):'Gian hàng (hợp tác xã) sở hữu sản phẩm; bắt buộc. Cùng với `id` tạo thành khoá duy nhất `(id, vendor_id)` để các bảng con (biến thể, chứng nhận) buộc cùng chủ sở hữu bằng khoá ngoại phức hợp.',
 ('products','category_id'):'Danh mục chính của sản phẩm; bắt buộc (mỗi sản phẩm một danh mục).',
 ('products','origin_province_id'):'Tỉnh/thành xuất xứ của sản phẩm; bắt buộc, phục vụ lọc theo vùng miền và bản đồ nông sản. Tỉnh phải đang hoạt động thì sản phẩm mới công khai.',
 ('products','name'):'Tên sản phẩm hiển thị, không rỗng. Bị khoá không cho sửa khi sản phẩm đã `PUBLISHED` (cùng `slug`, `category_id`, `origin_province_id`) trong `vendor-products.service.ts`.',
 ('products','slug'):'Định danh dạng URL, duy nhất toàn sàn (chữ thường, số, gạch ngang); trang chi tiết công khai tra cứu theo slug. Giữ ổn định sau khi xuất bản.',
 ('products','summary'):'Mô tả ngắn (tóm tắt) của sản phẩm; có thể NULL.',
 ('products','description'):'Mô tả chi tiết của sản phẩm; có thể NULL khi còn là bản nháp.',
 ('products','specifications'):'Danh sách thông số do người bán khai báo dưới dạng mảng JSON các phần tử `{key, label, value, unit?}` (kiểu `ProductSpecificationItem`); mặc định mảng rỗng.',
 ('products','status'):'Trạng thái kiểm duyệt/hiển thị, xem mục ràng buộc CHECK. Mặc định `DRAFT`.',
 ('products','published_at'):'Thời điểm sàn xuất bản sản phẩm. Bắt buộc khác NULL khi `status = PUBLISHED`; bị xoá về NULL khi rút khỏi bán.',
 ('products','is_featured'):'Cờ "sản phẩm nổi bật" do sàn đặt; vendor không được tự đổi (trigger chặn). Mặc định `false`.',
 ('products','featured_sort_order'):'Thứ tự trong danh sách nổi bật, tăng dần, không âm; cũng do sàn đặt. Mặc định 0.',
 ('products','rejection_reason_codes'):'Mảng mã lý do sàn từ chối sản phẩm (ít nhất 1 phần tử, chỉ thuộc 6 mã của modal "Từ chối sản phẩm", DR-0042); NULL khi chưa bị từ chối hoặc đã gửi duyệt lại.',
 ('products','rejection_note'):'Ghi chú tự do của người duyệt kèm theo lý do từ chối; chỉ được có khi đã có mã lý do.',
 ('products','rejected_at'):'Thời điểm sàn từ chối; NULL khi và chỉ khi `rejection_reason_codes` NULL.',
 ('products','rejected_by_user_id'):'Người dùng (nhân sự sàn) đã từ chối; NULL nếu chưa bị từ chối hoặc người đó đã bị xoá (SET NULL).',
})
CK.update({
 'ck_products_status':'`status` chỉ nhận một trong 4 giá trị: `DRAFT` (bản nháp, vendor đang soạn hoặc bị trả về), `PENDING_REVIEW` (vendor đã gửi, chờ sàn duyệt), `PUBLISHED` (sàn đã duyệt, được bán), `ARCHIVED` (lưu kho/xoá mềm).',
 'ck_products_name':'Tên không được rỗng hoặc chỉ gồm khoảng trắng.',
 'ck_products_slug':'Slug chỉ gồm chữ thường a–z, chữ số, nhóm cách nhau bằng đúng một dấu gạch ngang (không bắt đầu/kết thúc bằng gạch, không gạch kép).',
 'ck_products_featured_sort_order':'Thứ tự nổi bật không âm.',
 'ck_products_published_at':'Đã `PUBLISHED` thì phải có `published_at`.',
 'ck_products_deleted_status':'Đã xoá mềm (`deleted_at` khác NULL) thì bắt buộc `status = ARCHIVED`.',
 'ck_products_rejection_codes':'Nếu có `rejection_reason_codes` thì phải ≥ 1 phần tử và mọi phần tử thuộc tập: `PERISHABLE_NOT_MVP` (thực phẩm tươi sống/chuỗi lạnh, không đúng MVP), `PACKAGING_NOT_FIXED` (quy cách đóng gói biến động), `MISSING_DIMENSIONS` (thiếu kích thước đóng gói DxRxC), `CERTIFICATION_INVALID` (chứng nhận OCOP hết hạn/không hợp lệ), `IMAGES_UNCLEAR` (hình ảnh không rõ/không đúng thực tế), `DESCRIPTION_VIOLATION` (mô tả vi phạm quy định nội dung).',
 'ck_products_rejection_consistency':'`rejection_reason_codes` và `rejected_at` cùng NULL hoặc cùng có giá trị; `rejection_note` chỉ được có khi đã có mã lý do.',
})
FK.update({
 'products_vendor_id_vendors_id_fk':'Sản phẩm luôn thuộc một gian hàng. Không thể xoá gian hàng khi còn sản phẩm (RESTRICT); gian hàng chỉ bị xoá mềm/ngừng hoạt động.',
 'products_category_id_categories_id_fk':'Không thể xoá danh mục còn sản phẩm (RESTRICT); API admin còn chặn thêm ở tầng ứng dụng.',
 'products_origin_province_id_provinces_id_fk':'Không thể xoá tỉnh đang là xuất xứ của sản phẩm (RESTRICT); tỉnh chỉ bị tắt `is_active`.',
 'products_rejected_by_user_id_fkey':'Nếu tài khoản người từ chối bị xoá thì cột này được đặt NULL, sản phẩm và lý do từ chối vẫn giữ nguyên.',
})
IX.update({
 'uq_products_slug':'Bảo đảm slug duy nhất toàn sàn; phục vụ tra cứu chi tiết theo slug.',
 'uq_products_id_vendor_id':'Khoá duy nhất `(id, vendor_id)` làm đích cho khoá ngoại phức hợp của `product_variants` và `product_certifications`, buộc con cùng chủ gian hàng với sản phẩm.',
 'idx_products_vendor_created':'Danh sách sản phẩm của một gian hàng theo thời gian tạo (màn quản lý sản phẩm của vendor).',
 'idx_products_category_id':'Lọc sản phẩm theo danh mục và hỗ trợ kiểm tra khoá ngoại.',
 'idx_products_origin_province_id':'Lọc sản phẩm theo tỉnh xuất xứ và hỗ trợ kiểm tra khoá ngoại.',
 'idx_products_featured':'Chỉ đánh chỉ mục sản phẩm nổi bật đang `PUBLISHED` và chưa xoá, sắp theo `featured_sort_order`; phục vụ khối "nổi bật".',
 'idx_products_rejected_by_user_id':'Hỗ trợ kiểm tra khoá ngoại `rejected_by_user_id`; chỉ lập cho dòng đã có người từ chối.',
})
POL['products'] = ['Chủ sở hữu `boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: chế độ `admin` đọc/ghi tất cả; `vendor` chỉ thấy/ghi sản phẩm có `vendor_id = app.vendor_id`; `public` chỉ đọc sản phẩm thoả `catalog_product_is_public(id)`. WITH CHECK: chỉ `admin` hoặc `vendor` ghi vào sản phẩm của chính gian hàng đó; `public` không được ghi.']
TRG['trg_products_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE (hàm `set_homepage_updated_at`).'
TRG['trg_products_vendor_status_guard']='Chỉ áp dụng khi chạy bằng `boilerplate_app` ở chế độ `vendor`: chỉ cho `DRAFT` → `PENDING_REVIEW` và `PUBLISHED` → `DRAFT`; không được đặt `published_at` khác NULL; không được đổi `is_featured`/`featured_sort_order`; không được ghi dữ liệu từ chối (chỉ được xoá khi gửi duyệt lại). Vi phạm báo `insufficient_privilege`.'

# ---------------------------------------------------------------- product_variants
T['product_variants'] = dict(
 vi='Biến thể sản phẩm',
 purpose='Đơn vị bán thật của sản phẩm: có SKU, giá, tồn kho và quy cách đóng gói riêng (ví dụ hũ 250 g và hũ 500 g là hai biến thể). Theo glossary, giá và tồn kho gắn vào biến thể chứ không gắn vào sản phẩm; sản phẩm không có lựa chọn vẫn có đúng một biến thể mặc định. Khối lượng và kích thước cần cho đơn vị vận chuyển tính trọng lượng thể tích (DR-0012).',
 module='`apps/api/src/modules/products` (`vendor-products.service.ts`, `products.repository.ts`); giỏ hàng/đặt hàng đọc giá và tồn ở `modules/cart`, `modules/checkout`; schema `product-variants.ts`.',
 lifecycle='Vendor tạo/sửa trên sản phẩm của mình; xoá là xoá mềm (`deleted_at`, đồng thời bắt buộc `is_active = false` và `is_default = false`). Không được tắt hoặc xoá biến thể mặc định của sản phẩm đang `PUBLISHED`. Runtime không có quyền DELETE. Khoá ngoại phức hợp `(product_id, vendor_id)` bảo đảm biến thể cùng chủ với sản phẩm.')
C.update({
 ('product_variants','product_id'):'Sản phẩm mà biến thể thuộc về; là nửa đầu của khoá ngoại phức hợp tới `products(id, vendor_id)`.',
 ('product_variants','vendor_id'):'Gian hàng sở hữu biến thể, sao chép từ sản phẩm; nửa sau khoá ngoại phức hợp nên không thể lệch chủ với sản phẩm. Cũng là phạm vi duy nhất của SKU.',
 ('product_variants','sku'):'Mã SKU do vendor đặt cho biến thể, không rỗng; duy nhất trong phạm vi một gian hàng (`vendor_id`, `sku`).',
 ('product_variants','name'):'Tên biến thể hiển thị (ví dụ quy cách/hương vị), không rỗng.',
 ('product_variants','price_minor'):'Giá bán thường ở đơn vị nhỏ nhất của tiền tệ (VND không có phần thập phân nên là số đồng); `bigint`, từ 0 đến 9.007.199.254.740.991. Biến thể chỉ được bán công khai khi `price_minor > 0`.',
 ('product_variants','currency_code'):'Mã tiền tệ ISO 4217 3 ký tự; hiện chỉ cho phép `VND`.',
 ('product_variants','is_default'):'Biến thể mặc định hiển thị giá trên thẻ sản phẩm (quyết định D02). Mỗi sản phẩm tối đa một biến thể mặc định đang hoạt động và chưa xoá. Mặc định `false`.',
 ('product_variants','is_active'):'Biến thể đang bán. Mặc định `false`; biến thể mặc định bắt buộc đang hoạt động.',
 ('product_variants','stock_quantity'):'Số lượng tồn kho của biến thể, không âm, mặc định 0. Giỏ hàng chặn thêm khi tồn ≤ 0 và giới hạn số lượng không vượt tồn.',
 ('product_variants','net_weight_grams'):'Khối lượng tịnh của hàng (gam), > 0 nếu có; NULL cho dữ liệu cũ hoặc bản nháp chưa đủ. Việc bắt buộc đủ thông tin được kiểm ở bước sàn duyệt, không ở bảng.',
 ('product_variants','gross_weight_grams'):'Khối lượng cả bao bì (gam), > 0 nếu có và không nhỏ hơn khối lượng tịnh; dùng để tính cước vận chuyển.',
 ('product_variants','length_cm'):'Chiều dài hộp đóng gói (cm), > 0 nếu có; dùng tính trọng lượng thể tích.',
 ('product_variants','width_cm'):'Chiều rộng hộp đóng gói (cm), > 0 nếu có.',
 ('product_variants','height_cm'):'Chiều cao hộp đóng gói (cm), > 0 nếu có.',
 ('product_variants','shelf_life_days'):'Hạn sử dụng tính bằng ngày, > 0 nếu có; NULL nếu chưa khai báo.',
 ('product_variants','packaging_spec'):'Mô tả quy cách đóng gói dạng văn bản; nếu có thì không rỗng.',
 ('product_variants','attributes'):'Thuộc tính mở rộng dạng JSON (kiểu `ProductVariantAttributes`): `unitLabel` (nhãn đơn vị), `customAttributes[]` (`{key,label,value,unit?}`) và `shipping` (`weightGrams`, `lengthCm`, `widthCm`, `heightCm`, `isFragile`). Mặc định `{}`.',
})
CK.update({
 'ck_product_variants_sku':'SKU không rỗng.',
 'ck_product_variants_name':'Tên biến thể không rỗng.',
 'ck_product_variants_price_minor':'Giá không âm và không vượt 2^53−1 (giới hạn số nguyên an toàn của JSON/JavaScript).',
 'ck_product_variants_stock_quantity':'Tồn kho không âm.',
 'ck_product_variants_currency_code':'Hiện chỉ chấp nhận `VND`.',
 'ck_product_variants_default_active':'Biến thể mặc định phải đang hoạt động (`NOT is_default OR is_active`).',
 'ck_product_variants_deleted_inactive':'Biến thể đã xoá mềm phải ngừng hoạt động và không còn là mặc định.',
 'ck_product_variants_net_weight_grams':'Khối lượng tịnh, nếu có, phải > 0.',
 'ck_product_variants_gross_weight_grams':'Khối lượng cả bì, nếu có, phải > 0.',
 'ck_product_variants_weight_order':'Khi có cả hai khối lượng thì khối lượng cả bì không nhỏ hơn khối lượng tịnh.',
 'ck_product_variants_length_cm':'Chiều dài, nếu có, phải > 0.',
 'ck_product_variants_width_cm':'Chiều rộng, nếu có, phải > 0.',
 'ck_product_variants_height_cm':'Chiều cao, nếu có, phải > 0.',
 'ck_product_variants_shelf_life_days':'Hạn sử dụng, nếu có, phải > 0 ngày.',
 'ck_product_variants_packaging_spec':'Quy cách đóng gói, nếu có, không rỗng.',
})
FK.update({
 'fk_product_variants_product_vendor':'Khoá ngoại phức hợp `(product_id, vendor_id)` → `products(id, vendor_id)`: biến thể luôn cùng chủ với sản phẩm. Không thể xoá sản phẩm còn biến thể (RESTRICT); sản phẩm chỉ bị xoá mềm.',
})
IX.update({
 'uq_product_variants_vendor_sku':'SKU duy nhất trong một gian hàng.',
 'idx_product_variants_product_vendor':'Truy vấn biến thể theo sản phẩm và hỗ trợ khoá ngoại phức hợp.',
 'uq_product_variants_active_default':'Mỗi sản phẩm chỉ có tối đa một biến thể mặc định, đang hoạt động, chưa xoá mềm.',
})
POL['product_variants'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `vendor` chỉ thấy/ghi biến thể có `vendor_id = app.vendor_id`; `public` chỉ đọc biến thể đang hoạt động, chưa xoá, giá > 0 và thuộc sản phẩm công khai (`catalog_product_is_public`). WITH CHECK: `admin` hoặc `vendor` đúng gian hàng.']
TRG['trg_product_variants_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'

# ---------------------------------------------------------------- product_images
T['product_images'] = dict(
 vi='Ảnh sản phẩm',
 purpose='Bảng nối sản phẩm với tệp ảnh trong `media_assets`, kèm văn bản thay thế (alt) và thứ tự hiển thị. Một ảnh chỉ hiện cho khách khi tệp tương ứng có `visibility = PUBLIC` và `status = PUBLISHED`; ảnh vendor tải lên giữ `PENDING` cho tới khi sàn duyệt.',
 module='`apps/api/src/modules/products` (`vendor-product-images.service.ts`, `admin-product-images.service.ts`, `product-images.repository.ts`); schema `product-images.ts`.',
 lifecycle='Vendor gắn ảnh vào sản phẩm của mình; khi sàn xuất bản sản phẩm thì các ảnh `PENDING` kèm theo được duyệt cùng lúc, ảnh thêm sau đó đi qua hàng đợi duyệt ảnh riêng (sàn duyệt `PUBLISHED` hoặc từ chối `REJECTED` trên `media_assets`). Gỡ ảnh là xoá mềm (`deleted_at`); dòng bị từ chối vẫn được giữ để vendor thấy. Runtime không có quyền DELETE.')
C.update({
 ('product_images','product_id'):'Sản phẩm sở hữu ảnh; bắt buộc.',
 ('product_images','asset_id'):'Tệp ảnh trong `media_assets`; bắt buộc. Một tệp chỉ gắn một lần cho cùng sản phẩm trong số các dòng chưa xoá.',
 ('product_images','alt_text'):'Văn bản thay thế phục vụ trợ năng và SEO; NULL nếu chưa khai báo.',
 ('product_images','sort_order'):'Thứ tự hiển thị trong thư viện ảnh của sản phẩm, tăng dần, không âm. Mặc định 0.',
})
CK['ck_product_images_sort_order']='Thứ tự không âm.'
FK.update({
 'product_images_product_id_products_id_fk':'Không thể xoá sản phẩm còn dòng ảnh (RESTRICT); sản phẩm chỉ bị xoá mềm.',
 'product_images_asset_id_media_assets_id_fk':'Không thể xoá tệp media đang được dùng làm ảnh sản phẩm (RESTRICT); API xoá media còn từ chối khi tài nguyên đang được tham chiếu.',
})
IX.update({
 'uq_product_images_live_asset':'Một tệp chỉ gắn một lần cho một sản phẩm trong số các dòng chưa xoá mềm (cho phép gắn lại sau khi đã gỡ).',
 'idx_product_images_product_sort':'Lấy ảnh của một sản phẩm theo thứ tự hiển thị.',
 'idx_product_images_asset_id':'Hỗ trợ khoá ngoại `asset_id` và kiểm tra tệp media còn được tham chiếu hay không.',
})
POL['product_images'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `vendor` chỉ thấy/ghi ảnh của sản phẩm do gian hàng mình sở hữu (kiểm bằng EXISTS trên `products`); `public` chỉ đọc dòng chưa xoá của sản phẩm công khai và có tệp media tương ứng. WITH CHECK của vendor yêu cầu thêm tệp media phải thuộc cùng gian hàng và chưa xoá.']
TRG['trg_product_images_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'

# ---------------------------------------------------------------- product_certifications
T['product_certifications'] = dict(
 vi='Chứng nhận OCOP của sản phẩm',
 purpose='Hồ sơ chứng nhận OCOP (3, 4 hoặc 5 sao) mà gian hàng khai báo cho từng sản phẩm, kèm bản scan tài liệu và kết quả sàn xác minh. Một sản phẩm chỉ được công khai khi có chứng nhận hiện hành (`is_current`), đã `VERIFIED` và còn hạn. Bảng cũng chứa các hồ sơ gia hạn (`renews_certification_id`) và trạng thái trả về để bổ sung (`NEED_INFO`).',
 module='`apps/api/src/modules/products` (`product-certification.service.ts`), `apps/api/src/modules/vendors` (`vendor-certifications.service.ts`), `apps/api/src/modules/vendor-applications` (`compliance-renewals.repository.ts`); schema `product-certifications.ts`.',
 lifecycle='Vendor khai báo một dòng `PENDING` (trigger `product_certifications_vendor_guard` không cho vendor tự đặt trạng thái khác, `is_current`, người/thời điểm xác minh hay ghi chú). Admin xác minh `PENDING` → `VERIFIED` (đặt `verified_by_user_id`, `verified_at`, bỏ `is_current` của chứng nhận cũ rồi đặt chứng nhận này làm hiện hành), hoặc trả về `NEED_INFO` kèm ghi chú; vendor chỉ được gửi lại `NEED_INFO` → `PENDING`. Admin thu hồi `VERIFIED` → `REVOKED`, và nếu đó là chứng nhận hiện hành của sản phẩm đang bán thì sản phẩm bị gỡ khỏi bán. Hồ sơ chứng nhận/gia hạn bị từ chối đóng lại dưới dạng `REVOKED` kèm `review_note` và người duyệt, `is_current = false` (bảng không có trạng thái `REJECTED`, DR-0044 §7). Runtime không có quyền DELETE.')
C.update({
 ('product_certifications','product_id'):'Sản phẩm được chứng nhận; nửa đầu của khoá ngoại phức hợp tới `products(id, vendor_id)`.',
 ('product_certifications','vendor_id'):'Gian hàng sở hữu hồ sơ, bằng gian hàng sở hữu sản phẩm (ràng buộc bằng khoá ngoại phức hợp).',
 ('product_certifications','star_rating'):'Hạng sao OCOP của chứng nhận, chỉ 3, 4 hoặc 5. Đây là sao chứng nhận, khác điểm đánh giá của khách (quyết định D13).',
 ('product_certifications','certificate_number'):'Số hiệu chứng nhận ghi trên giấy chứng nhận, không rỗng.',
 ('product_certifications','issuing_authority'):'Cơ quan/đơn vị cấp chứng nhận, không rỗng.',
 ('product_certifications','issued_at'):'Ngày cấp chứng nhận. Chứng nhận chưa có hiệu lực trước thời điểm này.',
 ('product_certifications','expires_at'):'Ngày hết hạn; phải sau ngày cấp. Hết hạn thì chứng nhận không còn tính là hợp lệ cho việc công khai sản phẩm.',
 ('product_certifications','document_asset_id'):'Bản scan/ảnh giấy chứng nhận trong `media_assets` (lưu riêng tư, `PRIVATE`); bắt buộc.',
 ('product_certifications','status'):'Trạng thái xét duyệt hồ sơ, xem mục CHECK; mặc định `PENDING`.',
 ('product_certifications','is_current'):'Đánh dấu đây là chứng nhận hiện hành của sản phẩm; chỉ được `true` khi `VERIFIED` và chưa xoá, và mỗi sản phẩm tối đa một dòng như vậy. Mặc định `false`.',
 ('product_certifications','verified_by_user_id'):'Nhân sự sàn đã xác minh hoặc thu hồi; NULL khi còn `PENDING`/`NEED_INFO`.',
 ('product_certifications','verified_at'):'Thời điểm xác minh/thu hồi; NULL khi còn `PENDING`/`NEED_INFO`.',
 ('product_certifications','renews_certification_id'):'Nếu hồ sơ này là gia hạn thì trỏ tới chứng nhận bị thay thế (cùng sản phẩm); NULL với hồ sơ khai mới. Ghi chú trong mã: đường ghi cho hồ sơ gia hạn của vendor còn `TODO(plan10-4b-vendor-renewal)`.',
 ('product_certifications','review_note'):'Ghi chú của người duyệt; bắt buộc không rỗng khi `status = NEED_INFO` để vendor biết cần bổ sung gì.',
})
CK.update({
 'ck_product_certifications_status':'`status` thuộc 4 giá trị: `PENDING` (chờ sàn duyệt), `NEED_INFO` (sàn trả về yêu cầu bổ sung, chưa phải đã xác minh), `VERIFIED` (đã xác minh, có thể là chứng nhận hiện hành), `REVOKED` (bị thu hồi sau khi đã xác minh, hoặc hồ sơ/gia hạn bị sàn từ chối: bảng không có giá trị `REJECTED` nên từ chối được ghi là `REVOKED` kèm ghi chú và người duyệt).',
 'ck_product_certifications_renews_self':'Hồ sơ không được tự gia hạn chính nó.',
 'ck_product_certifications_need_info_note':'Khi `NEED_INFO` thì `review_note` phải có nội dung (không rỗng sau khi cắt khoảng trắng).',
 'ck_product_certifications_star_rating':'Sao OCOP chỉ nhận 3, 4 hoặc 5.',
 'ck_product_certifications_number':'Số chứng nhận không rỗng.',
 'ck_product_certifications_authority':'Cơ quan cấp không rỗng.',
 'ck_product_certifications_dates':'Ngày hết hạn phải sau ngày cấp.',
 'ck_product_certifications_verification':'Nhất quán giữa trạng thái và dấu xác minh: `PENDING`/`NEED_INFO` thì `verified_by_user_id` và `verified_at` phải NULL; `VERIFIED`/`REVOKED` thì cả hai phải có giá trị.',
 'ck_product_certifications_current':'Chỉ chứng nhận `VERIFIED` và chưa xoá mềm mới được đặt `is_current = true`.',
})
FK.update({
 'fk_product_certifications_product_vendor':'Khoá ngoại phức hợp `(product_id, vendor_id)` → `products(id, vendor_id)`: chứng nhận luôn cùng chủ với sản phẩm. Không xoá được sản phẩm còn chứng nhận (RESTRICT).',
 'fk_product_certifications_renews':'Khoá ngoại phức hợp `(renews_certification_id, product_id)` → `product_certifications(id, product_id)` (tự tham chiếu): hồ sơ gia hạn phải thuộc cùng sản phẩm với chứng nhận cũ. Không xoá được chứng nhận đang được gia hạn trỏ tới (RESTRICT).',
 'product_certifications_document_asset_id_media_assets_id_fk':'Không xoá được tệp tài liệu đang được chứng nhận dùng (RESTRICT).',
 'product_certifications_verified_by_user_id_users_id_fk':'Không xoá được tài khoản đã xác minh/thu hồi chứng nhận (RESTRICT), để giữ dấu vết kiểm duyệt.',
})
IX.update({
 'uq_product_certifications_current':'Mỗi sản phẩm có tối đa một chứng nhận hiện hành chưa xoá.',
 'uq_product_certifications_id_product':'Khoá duy nhất `(id, product_id)` làm đích cho khoá ngoại tự tham chiếu của hồ sơ gia hạn.',
 'uq_product_certifications_open_renewal':'Một chứng nhận chỉ có tối đa một hồ sơ gia hạn đang mở (`PENDING`/`NEED_INFO`, chưa xoá).',
 'idx_product_certifications_product_vendor':'Truy vấn chứng nhận theo sản phẩm và hỗ trợ khoá ngoại phức hợp.',
 'idx_product_certifications_vendor_id':'Danh sách chứng nhận của một gian hàng (màn quản lý chứng nhận).',
 'idx_product_certifications_document_asset_id':'Hỗ trợ khoá ngoại `document_asset_id`.',
 'idx_product_certifications_verified_by_user_id':'Hỗ trợ khoá ngoại `verified_by_user_id`.',
})
POL['product_certifications'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `vendor` thấy/ghi dòng có `vendor_id = app.vendor_id`; `public` chỉ đọc chứng nhận hiện hành, `VERIFIED`, chưa xoá, đang trong hiệu lực (`issued_at ≤ now < expires_at`) của sản phẩm công khai. WITH CHECK: `admin` hoặc `vendor` đúng gian hàng.']
TRG['trg_product_certifications_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'
TRG['trg_product_certifications_vendor_guard']='Chỉ áp dụng cho `boilerplate_app` ở chế độ `vendor`. INSERT: bắt buộc `status = PENDING`, `is_current = false`, không có người/thời điểm xác minh, không có ghi chú. UPDATE: không được đổi `is_current`, `verified_by_user_id`, `verified_at`; chỉ được đổi trạng thái `NEED_INFO` → `PENDING` (xoá ghi chú), và không được sửa ghi chú. Vi phạm báo `insufficient_privilege`.'

# ---------------------------------------------------------------- media_assets
T['media_assets'] = dict(
 vi='Tài nguyên media',
 purpose='Siêu dữ liệu của mọi tệp lưu trên kho đối tượng Cloudflare R2 (ảnh sản phẩm, logo, ảnh bìa, banner, scan chứng nhận…). Bản thân tệp không nằm trong cơ sở dữ liệu; bảng lưu khoá lưu trữ, loại tệp, kích thước, quyền xem công khai/riêng tư và vòng đời xác thực. Mọi bảng khác tham chiếu ảnh qua bảng này.',
 module='`apps/api/src/modules/media` (`media.service.ts` cho admin, `vendor-media.service.ts` cho gian hàng); schema `media-assets.ts`.',
 lifecycle='Tạo bằng bước xin URL tải lên (presigned): bản ghi `PENDING` với `storage_key` dạng `media/staging/<uuid>`. Sau khi client tải lên và gọi xác nhận, hệ thống giải mã byte, ghi kích thước/loại/chiều và chuyển sang `PUBLISHED` (tệp công khai) hoặc `VERIFIED` (tệp riêng tư); ảnh sản phẩm do vendor tải lên được giữ `PENDING` chờ sàn duyệt, scan chứng nhận của vendor giữ `PENDING` tới khi sàn xác minh chứng nhận. Sàn có thể từ chối ảnh sản phẩm (`REJECTED`). Xoá là xoá mềm (`deleted_at`) và bị từ chối khi còn nơi tham chiếu. Vendor không được đổi `status`, `visibility`, `vendor_id`, `storage_key`.')
C.update({
 ('media_assets','storage_key'):'Khoá đối tượng trên R2, duy nhất, không rỗng; ban đầu `media/staging/<uuid>`, được chuẩn hoá sang khoá cuối khi xác nhận tải lên. Không phải URL.',
 ('media_assets','original_file_name'):'Tên tệp gốc do người dùng chọn khi tải lên (chỉ để hiển thị/tải về).',
 ('media_assets','mime_type'):'Loại MIME của tệp (ví dụ `image/jpeg`, `image/png`, `image/webp`, `application/pdf`); được ghi lại từ byte thực khi xác nhận. Tệp `PUBLISHED` bắt buộc là `image/*`.',
 ('media_assets','size_bytes'):'Kích thước tệp tính bằng byte; > 0 và ≤ 2^53−1. Giới hạn tải lên 10 MiB áp ở tầng dịch vụ (DR-0001).',
 ('media_assets','width'):'Chiều rộng ảnh (pixel); NULL khi chưa xác nhận hoặc không phải ảnh. Phải đi cặp với `height`.',
 ('media_assets','height'):'Chiều cao ảnh (pixel); NULL khi chưa xác nhận hoặc không phải ảnh.',
 ('media_assets','visibility'):'Quyền xem tệp: `PUBLIC` (có URL công khai) hoặc `PRIVATE` (chỉ truy cập qua URL ký/quyền). Mặc định `PRIVATE`.',
 ('media_assets','status'):'Vòng đời xác thực của tệp, xem mục CHECK. Mặc định `PENDING`.',
 ('media_assets','created_by_user_id'):'Tài khoản đã tạo yêu cầu tải lên; bắt buộc (với vendor là thành viên gian hàng, không dùng để phân quyền, xem `vendor_id`).',
 ('media_assets','vendor_id'):'Gian hàng sở hữu tệp; NULL nếu tệp do sàn tạo. Cách ly dữ liệu theo tổ chức chứ không theo người tải, để nhân sự rời đi không mang theo logo của hợp tác xã (DR-0025 Q26). Server tự gán từ `app.vendor_id`, client không gửi.',
})
CK.update({
 'ck_media_assets_status':'`status` thuộc 4 giá trị: `PENDING` (mới tạo hoặc chờ sàn duyệt), `VERIFIED` (đã kiểm tra byte, dùng cho tệp riêng tư), `PUBLISHED` (đã công khai), `REJECTED` (sàn từ chối, hiện dùng cho ảnh sản phẩm bị từ chối).',
 'ck_media_assets_visibility':'`visibility` chỉ nhận `PRIVATE` hoặc `PUBLIC`.',
 'ck_media_assets_size_bytes':'Kích thước dương và không vượt 2^53−1.',
 'ck_media_assets_dimensions':'Chiều rộng và chiều cao cùng NULL, hoặc cùng có giá trị dương.',
 'ck_media_assets_published_image':'Tệp `PUBLISHED` phải `PUBLIC`, có `mime_type` dạng `image/*` và có đủ chiều rộng/cao.',
 'ck_media_assets_storage_key':'Khoá lưu trữ không rỗng.',
})
FK.update({
 'media_assets_created_by_user_id_users_id_fk':'Không xoá được tài khoản còn tệp do mình tạo (RESTRICT); tài khoản chỉ bị vô hiệu hoá.',
 'media_assets_vendor_id_fkey':'Không xoá được gian hàng còn sở hữu tệp (RESTRICT).',
})
IX.update({
 'uq_media_assets_storage_key':'Mỗi khoá lưu trữ chỉ ứng với một bản ghi.',
 'idx_media_assets_created_by_user_id':'Hỗ trợ khoá ngoại `created_by_user_id`.',
 'idx_media_assets_vendor_id':'Liệt kê/tra cứu tệp theo gian hàng; chỉ lập cho dòng có `vendor_id`.',
 'idx_media_assets_public':'Lọc tệp theo quyền xem và trạng thái cho các truy vấn công khai; chỉ gồm dòng chưa xoá mềm.',
})
POL['media_assets'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `vendor` thấy tệp của gian hàng mình hoặc tệp công khai đã `PUBLISHED` chưa xoá; `public` chỉ thấy tệp `PUBLIC`, `PUBLISHED`, chưa xoá. WITH CHECK: `admin` ghi tuỳ ý; `vendor` chỉ được tạo tệp của gian hàng mình ở trạng thái `PENDING` và `PRIVATE`.']
TRG['trg_media_assets_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'
TRG['trg_media_assets_vendor_guard']='Chỉ áp dụng cho `boilerplate_app` ở chế độ `vendor`: không được đổi `status`, `visibility`, `vendor_id` hay `storage_key` của tệp; vi phạm báo `insufficient_privilege`.'

# ---------------------------------------------------------------- vendor_collections
T['vendor_collections'] = dict(
 vi='Bộ sưu tập của gian hàng',
 purpose='Nhóm sản phẩm do hợp tác xã tự gom để trưng bày trên trang gian hàng (ví dụ combo đặc sản theo dịp), có tiêu đề, mô tả, ảnh bìa và thứ tự. Mỗi bộ sưu tập thuộc đúng một gian hàng; sản phẩm trong bộ sưu tập nằm ở bảng `vendor_collection_products`.',
 module='Đọc công khai ở `apps/api/src/modules/vendors` (`vendors.repository.ts`, `findCollectionsByVendorSlug`); schema `vendor-collections.ts`. Chưa thấy API ghi (tạo/sửa/xoá) trong mã nguồn hiện tại.',
 lifecycle='Mã nguồn hiện chỉ có đường đọc công khai (bộ sưu tập đang hoạt động, chưa xoá, của gian hàng `READY_FOR_SALE`); chưa tìm thấy module nào ghi vào bảng nên chưa rõ trong mã nguồn ai tạo dữ liệu ngoài kịch bản kiểm thử. Bảng có `deleted_at` cho xoá mềm; khác với nhiều bảng khác, runtime vẫn được cấp quyền DELETE. Xoá gian hàng sẽ xoá theo các bộ sưu tập (CASCADE).')
C.update({
 ('vendor_collections','vendor_id'):'Gian hàng sở hữu bộ sưu tập; bắt buộc, cơ sở để RLS cách ly theo gian hàng.',
 ('vendor_collections','title'):'Tiêu đề bộ sưu tập, không rỗng.',
 ('vendor_collections','slug'):'Định danh dạng URL của bộ sưu tập, không rỗng; duy nhất trong một gian hàng trong số các bộ sưu tập chưa xoá. (Khác slug của sản phẩm, CHECK ở đây chỉ yêu cầu không rỗng.)',
 ('vendor_collections','description'):'Mô tả bộ sưu tập; NULL nếu không có.',
 ('vendor_collections','cover_asset_id'):'Ảnh bìa trong `media_assets`; NULL nếu chưa có.',
 ('vendor_collections','sort_order'):'Thứ tự hiển thị giữa các bộ sưu tập của gian hàng, không âm, mặc định 0.',
 ('vendor_collections','is_active'):'Bật/tắt hiển thị; mặc định `true` (khác nhiều bảng khác mặc định `false`).',
})
CK.update({
 'ck_vendor_collections_title':'Tiêu đề không rỗng.',
 'ck_vendor_collections_slug':'Slug không rỗng.',
 'ck_vendor_collections_sort_order':'Thứ tự không âm.',
})
FK.update({
 'vendor_collections_vendor_id_vendors_id_fk':'Xoá gian hàng sẽ xoá luôn mọi bộ sưu tập của gian hàng đó (CASCADE), và kéo theo các dòng của `vendor_collection_products`.',
 'vendor_collections_cover_asset_id_media_assets_id_fk':'Không xoá được tệp media đang là ảnh bìa (RESTRICT).',
})
IX.update({
 'uq_vendor_collections_vendor_slug':'Slug duy nhất trong một gian hàng, chỉ tính bộ sưu tập chưa xoá mềm.',
 'idx_vendor_collections_vendor_id':'Hỗ trợ khoá ngoại `vendor_id`.',
 'idx_vendor_collections_active':'Liệt kê bộ sưu tập đang hoạt động của một gian hàng theo thứ tự hiển thị.',
})
POL['vendor_collections'] = ['Chỉ gán cho `boilerplate_app`. `admin` toàn quyền; `vendor` thấy/ghi bộ sưu tập có `vendor_id = app.vendor_id`; `public` chỉ đọc bộ sưu tập đang hoạt động, chưa xoá của gian hàng đang hoạt động, chưa xoá và `READY_FOR_SALE`. WITH CHECK chỉ cho `admin` hoặc `vendor` đúng gian hàng (public không ghi được).']

# ---------------------------------------------------------------- vendor_collection_products
T['vendor_collection_products'] = dict(
 vi='Sản phẩm trong bộ sưu tập',
 purpose='Bảng nối nhiều–nhiều giữa bộ sưu tập và sản phẩm, kèm thứ tự của sản phẩm trong bộ sưu tập. Một sản phẩm có thể nằm trong nhiều bộ sưu tập; trong một bộ sưu tập mỗi sản phẩm xuất hiện đúng một lần.',
 module='Đọc ở `apps/api/src/modules/vendors/vendors.repository.ts` (đếm số sản phẩm công khai và ảnh xem trước); schema `vendor-collections.ts`. Chưa thấy API ghi trong mã nguồn hiện tại.',
 lifecycle='Chưa tìm thấy module ghi vào bảng; chưa rõ trong mã nguồn ai tạo dòng ngoài kịch bản kiểm thử. Bảng không có xoá mềm: xoá bộ sưu tập hoặc sản phẩm cha sẽ xoá dòng nối (CASCADE).')
C.update({
 ('vendor_collection_products','collection_id'):'Bộ sưu tập chứa sản phẩm; bắt buộc.',
 ('vendor_collection_products','product_id'):'Sản phẩm được gom; bắt buộc. Chỉ sản phẩm đang công khai được đếm/hiển thị cho khách.',
 ('vendor_collection_products','sort_order'):'Thứ tự sản phẩm trong bộ sưu tập, không âm, mặc định 0.',
})
CK['ck_vendor_collection_products_sort_order']='Thứ tự không âm.'
FK.update({
 'vendor_collection_products_collection_id_vendor_collections_id_':'Xoá bộ sưu tập sẽ xoá toàn bộ dòng nối của nó (CASCADE).',
 'vendor_collection_products_product_id_products_id_fk':'Xoá sản phẩm sẽ gỡ nó khỏi mọi bộ sưu tập (CASCADE). Trên thực tế sản phẩm chỉ bị xoá mềm nên dòng nối thường vẫn còn và bị lọc khi đọc công khai.',
})
IX.update({
 'uq_vendor_collection_products_collection_product':'Một sản phẩm chỉ xuất hiện một lần trong một bộ sưu tập.',
 'idx_vendor_collection_products_collection_id':'Lấy các sản phẩm của một bộ sưu tập.',
 'idx_vendor_collection_products_product_id':'Tra ngược các bộ sưu tập chứa một sản phẩm; hỗ trợ khoá ngoại.',
})
POL['vendor_collection_products'] = ['Chỉ gán cho `boilerplate_app`. Bảng không có `vendor_id` nên kế thừa từ bộ sưu tập cha: đọc được khi `admin` hoặc khi bộ sưu tập cha nhìn thấy được (RLS của `vendor_collections` lọc subquery). WITH CHECK: `admin`, hoặc `vendor` khi bộ sưu tập cha thuộc gian hàng của mình; không có nhánh `public` (chỉ đọc).']

# ---------------------------------------------------------------- home_sections
T['home_sections'] = dict(
 vi='Khối nội dung trang chủ',
 purpose='Mỗi dòng là một khối trên trang chủ do admin cấu hình ở `/admin/storefront`: tiêu đề, kiểu hiển thị, số mục tối đa, thứ tự và cờ hiển thị. Chỉ khối kiểu `CAROUSEL` có danh sách sản phẩm tuyển tay (bảng `home_section_products`); `FLASH_SALE` và `BRAND_LIST` lấy dữ liệu từ chiến dịch flash sale hiện hành và các gian hàng nổi bật.',
 module='`apps/api/src/modules/contents` (`home-sections.service.ts`, `home-sections.repository.ts`, `admin-home-sections.controller.ts`, `home-sections.controller.ts`); schema `home-sections.ts`.',
 lifecycle='Admin tạo, sửa, bật/tắt hiển thị (`is_published`, thao tác idempotent), sắp xếp lại toàn bộ thứ tự một lần và xoá. Xoá là xoá cứng (không có `deleted_at`, runtime vẫn có quyền DELETE) và kéo theo danh sách sản phẩm của khối. Mỗi thao tác ghi nhật ký kiểm toán.')
C.update({
 ('home_sections','title'):'Tiêu đề khối hiển thị trên trang chủ, không rỗng.',
 ('home_sections','display_type'):'Kiểu hiển thị của khối, xem mục CHECK; bắt buộc, không có mặc định.',
 ('home_sections','max_items'):'Số mục tối đa hiển thị trong khối, từ 1 đến 50; bắt buộc.',
 ('home_sections','selection_mode'):'Cách chọn sản phẩm cho khối; hiện chỉ có `MANUAL` (admin chọn tay). Mặc định `MANUAL`.',
 ('home_sections','sort_order'):'Thứ tự khối trên trang chủ, tăng dần, không âm; được ghi lại toàn bộ mỗi lần admin sắp xếp lại.',
 ('home_sections','is_published'):'Khối có đang hiển thị cho khách hay không ("Hiển thị"/"Ẩn"); mặc định `false`.',
})
CK.update({
 'ck_home_sections_title':'Tiêu đề không rỗng.',
 'ck_home_sections_display_type':'`display_type` thuộc 3 giá trị: `CAROUSEL` (băng chuyền sản phẩm tuyển tay), `FLASH_SALE` (khối flash sale, lấy từ chiến dịch đang chạy), `BRAND_LIST` (danh sách gian hàng nổi bật).',
 'ck_home_sections_max_items':'`max_items` nằm trong khoảng 1–50.',
 'ck_home_sections_selection_mode':'`selection_mode` chỉ nhận `MANUAL` (chọn tay); chế độ tự động chưa tồn tại.',
 'ck_home_sections_sort_order':'Thứ tự không âm.',
})
IX.update({'idx_home_sections_published_sort':'Đọc công khai các khối đang hiển thị theo thứ tự.'})
POL['home_sections'] = ['Chỉ gán cho `boilerplate_app` (policy có nhánh cho `boilerplate_owner` nhưng không gán vai trò này). `admin` toàn quyền; `public` chỉ đọc khối `is_published = true`; chế độ `vendor` không có nhánh nào nên không thấy dòng nào. WITH CHECK: chỉ `admin`.']
TRG['trg_home_sections_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'

# ---------------------------------------------------------------- home_section_products
T['home_section_products'] = dict(
 vi='Sản phẩm trong khối trang chủ',
 purpose='Bảng nối giữa khối trang chủ kiểu `CAROUSEL` và các sản phẩm do admin chọn tay, kèm thứ tự hiển thị. Khoá chính là cặp `(section_id, product_id)` nên một sản phẩm chỉ xuất hiện một lần trong một khối.',
 module='`apps/api/src/modules/contents` (`home-sections.service.ts` → `setProducts`, `home-sections.repository.ts`); schema `home-sections.ts`.',
 lifecycle='Admin ghi đè toàn bộ danh sách của khối (`replaceProducts`); mỗi sản phẩm được chọn phải đang công khai trên sàn tại thời điểm chọn, sản phẩm ngừng bán sau đó tự biến mất khỏi kết quả công khai nhờ RLS. Chỉ khối `CAROUSEL` được có sản phẩm. Dòng nối bị xoá theo khối hoặc theo sản phẩm (CASCADE).')
C.update({
 ('home_section_products','section_id'):'Khối trang chủ chứa sản phẩm; nửa đầu khoá chính.',
 ('home_section_products','product_id'):'Sản phẩm được chọn; nửa sau khoá chính.',
 ('home_section_products','sort_order'):'Thứ tự sản phẩm trong khối, không âm, mặc định 0.',
})
CK['ck_home_section_products_sort_order']='Thứ tự không âm.'
FK.update({
 'home_section_products_section_id_fkey':'Xoá khối sẽ xoá toàn bộ danh sách sản phẩm của khối (CASCADE).',
 'home_section_products_product_id_fkey':'Xoá sản phẩm sẽ gỡ nó khỏi mọi khối (CASCADE); sản phẩm thực tế chỉ bị xoá mềm nên dòng vẫn còn và bị lọc khi đọc công khai.',
})
IX.update({
 'pk_home_section_products':'Khoá chính phức hợp: mỗi sản phẩm một lần trong mỗi khối.',
 'idx_home_section_products_section_sort':'Lấy sản phẩm của một khối theo thứ tự.',
 'idx_home_section_products_product_id':'Tra ngược các khối chứa một sản phẩm; hỗ trợ khoá ngoại.',
})
POL['home_section_products'] = ['Chỉ gán cho `boilerplate_app`. `admin` toàn quyền; `public` chỉ đọc dòng thuộc khối đang `is_published` và có sản phẩm công khai (`catalog_product_is_public`). WITH CHECK: chỉ `admin`.']

# ---------------------------------------------------------------- banners
T['banners'] = dict(
 vi='Banner trang chủ',
 purpose='Banner quảng bá ở vị trí hero của trang chủ: tiêu đề, mô tả, ảnh desktop/mobile, nút kêu gọi hành động (CTA) trỏ tới một đích (sản phẩm, gian hàng, câu chuyện, danh mục hoặc trang danh mục lọc sẵn) và lịch hiển thị. Chỉ hiện cho khách khi đã xuất bản, đang trong lịch, ảnh công khai và đích CTA còn công khai (hàm `banner_is_public`).',
 module='`apps/api/src/modules/contents` (`banners.service.ts`, `banners.repository.ts`, `admin-banners.controller.ts`, `banners.controller.ts`); schema `banners.ts`.',
 lifecycle='Admin tạo ở `DRAFT`, chỉ được sửa khi còn `DRAFT`; xuất bản (`DRAFT` → `PUBLISHED`) sau khi kiểm ảnh công khai và đích CTA hợp lệ (ghi `published_at`); rút xuất bản (`PUBLISHED` → `DRAFT`, xoá `published_at`); lưu kho (`ARCHIVED`) là xoá mềm kèm `deleted_at`. Mỗi thao tác ghi nhật ký kiểm toán. Runtime không có quyền DELETE.')
C.update({
 ('banners','title'):'Tiêu đề banner, không rỗng.',
 ('banners','description'):'Dòng mô tả hiển thị cùng banner; không NULL, mặc định chuỗi rỗng.',
 ('banners','desktop_asset_id'):'Ảnh hiển thị trên máy tính trong `media_assets`; bắt buộc, phải `PUBLIC` + `PUBLISHED` khi xuất bản.',
 ('banners','mobile_asset_id'):'Ảnh riêng cho thiết bị di động; NULL thì dùng ảnh desktop.',
 ('banners','cta_label'):'Chữ trên nút kêu gọi hành động; NULL nếu banner không có CTA (khi có thì không rỗng).',
 ('banners','target_type'):'Loại đích của CTA: `PRODUCT`, `VENDOR`, `STORY`, `CATEGORY`, `CATALOG`; NULL nếu không có CTA.',
 ('banners','target_value'):'Tham số xác định đích, dạng JSON đối tượng (kiểu `BannerTargetValue`): `productSlug`, `vendorSlug`, `storySlug`, `categorySlug`, hoặc với `CATALOG` các bộ lọc `regionCode`, `provinceCode`, `ocopStarRating` (3/4/5), `isFeatured`; NULL nếu không có CTA.',
 ('banners','placement'):'Vị trí đặt banner; hiện chỉ có `HOME_HERO` (khối hero trang chủ). Mặc định `HOME_HERO`.',
 ('banners','starts_at'):'Thời điểm bắt đầu hiển thị theo lịch; bắt buộc.',
 ('banners','ends_at'):'Thời điểm kết thúc hiển thị; NULL nghĩa là không giới hạn, nếu có phải sau `starts_at`.',
 ('banners','sort_order'):'Thứ tự banner trong vị trí đặt, không âm, mặc định 0.',
 ('banners','status'):'Trạng thái xuất bản, xem mục CHECK; mặc định `DRAFT`.',
 ('banners','published_at'):'Thời điểm xuất bản; bắt buộc có khi `status = PUBLISHED`, về NULL khi rút xuất bản.',
})
CK.update({
 'ck_banners_title':'Tiêu đề không rỗng.',
 'ck_banners_placement':'Vị trí chỉ nhận `HOME_HERO`.',
 'ck_banners_status':'`status` thuộc 3 giá trị: `DRAFT` (bản nháp/đã rút), `PUBLISHED` (đang xuất bản), `ARCHIVED` (đã lưu kho).',
 'ck_banners_schedule':'Nếu có `ends_at` thì phải sau `starts_at`.',
 'ck_banners_sort_order':'Thứ tự không âm.',
 'ck_banners_published_at':'Đã `PUBLISHED` thì phải có `published_at`.',
 'ck_banners_deleted_status':'Đã xoá mềm thì bắt buộc `status = ARCHIVED`.',
 'ck_banners_cta':'Ba cột `cta_label`, `target_type`, `target_value` hoặc cùng NULL (không có CTA), hoặc cùng có giá trị hợp lệ: nhãn không rỗng, loại đích thuộc 5 giá trị (`PRODUCT` sản phẩm, `VENDOR` gian hàng, `STORY` câu chuyện, `CATEGORY` danh mục, `CATALOG` trang danh mục lọc sẵn) và `target_value` là đối tượng JSON.',
})
FK.update({
 'banners_desktop_asset_id_media_assets_id_fk':'Không xoá được tệp media đang làm ảnh desktop của banner (RESTRICT).',
 'banners_mobile_asset_id_media_assets_id_fk':'Không xoá được tệp media đang làm ảnh mobile của banner (RESTRICT).',
})
IX.update({
 'idx_banners_desktop_asset_id':'Hỗ trợ khoá ngoại `desktop_asset_id`.',
 'idx_banners_mobile_asset_id':'Hỗ trợ khoá ngoại `mobile_asset_id`.',
 'idx_banners_public_placement_sort':'Đọc công khai banner đã xuất bản, chưa xoá theo vị trí và thứ tự.',
})
POL['banners'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `public` chỉ đọc banner thoả `banner_is_public(id)` (đã xuất bản, trong lịch, ảnh công khai, đích CTA còn công khai); chế độ `vendor` không có nhánh nào. WITH CHECK: chỉ `admin`.']
TRG['trg_banners_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'

# ---------------------------------------------------------------- stories
T['stories'] = dict(
 vi='Câu chuyện đặc sản',
 purpose='Bài viết biên tập về đặc sản OCOP, làng nghề hoặc hợp tác xã (nội dung Markdown, không HTML thô, quyết định D06), có ảnh bìa, và có thể gắn với một gian hàng và/hoặc một tỉnh. Hiển thị ở khu vực câu chuyện của trang chủ và có thể làm đích CTA của banner.',
 module='`apps/api/src/modules/contents` (`stories.service.ts`, `stories.repository.ts`, `admin-stories.controller.ts`, `stories.controller.ts`); schema `stories.ts`.',
 lifecycle='Admin tạo ở `DRAFT`, chỉ sửa khi còn `DRAFT`; xuất bản (`DRAFT` → `PUBLISHED`) sau khi kiểm nội dung không trống, ảnh bìa `PUBLIC`/`PUBLISHED`, gian hàng gắn kèm đang `READY_FOR_SALE`, tỉnh gắn kèm đang hoạt động; rút xuất bản về `DRAFT`; lưu kho (`ARCHIVED`) là xoá mềm kèm `deleted_at`. Mỗi thao tác ghi nhật ký kiểm toán. Runtime không có quyền DELETE.')
C.update({
 ('stories','title'):'Tiêu đề bài viết, không rỗng.',
 ('stories','slug'):'Định danh dạng URL, duy nhất; trang chi tiết công khai tra cứu theo slug.',
 ('stories','excerpt'):'Đoạn trích ngắn hiển thị trên thẻ câu chuyện, không rỗng.',
 ('stories','body'):'Nội dung đầy đủ của bài viết (Markdown), không rỗng.',
 ('stories','cover_asset_id'):'Ảnh bìa trong `media_assets`; bắt buộc, phải `PUBLIC` + `PUBLISHED`.',
 ('stories','vendor_id'):'Gian hàng được nhắc tới trong câu chuyện; NULL nếu bài không gắn với gian hàng cụ thể.',
 ('stories','province_id'):'Tỉnh/thành gắn với câu chuyện; NULL nếu không gắn.',
 ('stories','is_featured'):'Đánh dấu câu chuyện nổi bật; mặc định `false`.',
 ('stories','featured_sort_order'):'Thứ tự trong danh sách nổi bật, không âm, mặc định 0.',
 ('stories','status'):'Trạng thái xuất bản, xem mục CHECK; mặc định `DRAFT`.',
 ('stories','published_at'):'Thời điểm xuất bản; bắt buộc có khi `PUBLISHED`; dùng sắp xếp danh sách công khai.',
})
CK.update({
 'ck_stories_title':'Tiêu đề không rỗng.',
 'ck_stories_excerpt':'Đoạn trích không rỗng.',
 'ck_stories_body':'Nội dung không rỗng.',
 'ck_stories_slug':'Slug chỉ gồm chữ thường, chữ số và gạch ngang đơn.',
 'ck_stories_status':'`status` thuộc 3 giá trị: `DRAFT` (bản nháp/đã rút), `PUBLISHED` (đang xuất bản), `ARCHIVED` (đã lưu kho).',
 'ck_stories_featured_sort_order':'Thứ tự nổi bật không âm.',
 'ck_stories_published_at':'Đã `PUBLISHED` thì phải có `published_at`.',
 'ck_stories_deleted_status':'Đã xoá mềm thì bắt buộc `status = ARCHIVED`.',
})
FK.update({
 'stories_cover_asset_id_media_assets_id_fk':'Không xoá được tệp media đang làm ảnh bìa câu chuyện (RESTRICT).',
 'stories_vendor_id_vendors_id_fk':'Không xoá được gian hàng còn được câu chuyện nhắc tới (RESTRICT).',
 'stories_province_id_provinces_id_fk':'Không xoá được tỉnh còn được câu chuyện gắn tới (RESTRICT).',
})
IX.update({
 'uq_stories_slug':'Slug duy nhất toàn sàn; tra cứu chi tiết theo slug.',
 'idx_stories_cover_asset_id':'Hỗ trợ khoá ngoại `cover_asset_id`.',
 'idx_stories_vendor_id':'Hỗ trợ khoá ngoại và lọc câu chuyện theo gian hàng.',
 'idx_stories_province_id':'Hỗ trợ khoá ngoại và lọc câu chuyện theo tỉnh.',
 'idx_stories_published':'Danh sách công khai theo thời điểm xuất bản; chỉ gồm bài `PUBLISHED` chưa xoá.',
 'idx_stories_featured':'Danh sách nổi bật; chỉ gồm bài `PUBLISHED`, `is_featured`, chưa xoá.',
})
POL['stories'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `public` chỉ đọc bài thoả `story_is_public(id)` (đã xuất bản, chưa xoá, ảnh bìa công khai, gian hàng gắn kèm đang `READY_FOR_SALE`, tỉnh gắn kèm đang hoạt động); chế độ `vendor` không có nhánh nào. WITH CHECK: chỉ `admin`.']
TRG['trg_stories_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'

# policies for the three geography tables + categories
POL['regions'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` đọc/ghi tất cả; `public` và `vendor` chỉ đọc vùng `is_active = true`. WITH CHECK: chỉ `admin` được ghi.']
POL['provinces'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `public` và `vendor` chỉ đọc tỉnh `is_active = true` có vùng cha cũng đang hoạt động. WITH CHECK: chỉ `admin`.']
POL['wards'] = ['Chỉ gán cho `boilerplate_app` (không gán cho `boilerplate_owner`, nên migration phải tạm bỏ FORCE RLS khi nạp dữ liệu). `admin` toàn quyền; `public` chỉ đọc phường/xã `is_active = true` có tỉnh cha đang hoạt động; chế độ `vendor` không có nhánh nào. WITH CHECK: chỉ `admin`.']
POL['categories'] = ['`boilerplate_owner` qua mọi dòng. Với `boilerplate_app`: `admin` toàn quyền; `public` chỉ đọc danh mục thoả `catalog_category_is_public(id)` (bản thân và mọi tổ tiên đều đang hoạt động, chưa xoá, không vòng lặp); `vendor` đọc danh mục `is_active` chưa xoá (để chọn khi đăng sản phẩm). WITH CHECK: chỉ `admin`.']
for _t in ('regions','provinces','wards','categories'):
    pass
TRG['trg_regions_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'
TRG['trg_provinces_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'
TRG['trg_wards_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'
TRG['trg_categories_updated_at']='Gán `updated_at = now()` trước mỗi UPDATE.'

CK.update({
 'ck_regions_code':'Mã vùng không rỗng.',
 'ck_regions_name':'Tên vùng không rỗng.',
 'ck_regions_slug':'Slug gồm chữ thường, chữ số, nhóm nối bằng một dấu gạch ngang.',
 'ck_regions_sort_order':'Thứ tự không âm.',
 'ck_provinces_code':'Mã tỉnh không rỗng.',
 'ck_provinces_name':'Tên tỉnh không rỗng.',
 'ck_wards_code':'Mã phường/xã không rỗng.',
 'ck_wards_name':'Tên phường/xã không rỗng.',
 'ck_categories_name':'Tên danh mục không rỗng.',
 'ck_categories_slug':'Slug gồm chữ thường, chữ số, nhóm nối bằng một dấu gạch ngang.',
 'ck_categories_not_self_parent':'Danh mục không được là cha của chính nó (`parent_id` NULL hoặc khác `id`). Vòng lặp dài hơn được chặn ở tầng ứng dụng và hàm `catalog_category_is_public`.',
 'ck_categories_sort_order':'Thứ tự không âm.',
})
FK.update({
 'provinces_region_id_regions_id_fk':'Không xoá được vùng còn tỉnh thuộc về (RESTRICT).',
 'wards_province_id_provinces_id_fk':'Không xoá được tỉnh còn phường/xã (RESTRICT); tỉnh chỉ bị tắt `is_active`.',
 'categories_image_asset_id_media_assets_id_fk':'Không xoá được tệp media đang làm ảnh danh mục (RESTRICT).',
 'fk_categories_parent_id':'Tự tham chiếu: không xoá được danh mục cha khi còn danh mục con (RESTRICT).',
})
IX.update({
 'uq_regions_code':'Mã vùng duy nhất (khoá upsert của seed).',
 'uq_regions_slug':'Slug vùng duy nhất.',
 'idx_regions_public_order':'Danh sách vùng công khai theo thứ tự; chỉ gồm vùng đang hoạt động.',
 'uq_provinces_code':'Mã tỉnh duy nhất (khoá upsert của seed).',
 'idx_provinces_public_name':'Danh sách tỉnh công khai theo tên; chỉ gồm tỉnh đang hoạt động.',
 'idx_provinces_region_id':'Lọc tỉnh theo vùng và hỗ trợ khoá ngoại.',
 'uq_wards_code':'Mã phường/xã duy nhất toàn quốc (khoá upsert của seed).',
 'idx_wards_province_id':'Hỗ trợ khoá ngoại `province_id`.',
 'idx_wards_public_name':'Bước chọn địa chỉ: phường/xã của một tỉnh theo tên; chỉ gồm dòng đang hoạt động.',
 'uq_categories_slug':'Slug danh mục duy nhất.',
 'idx_categories_parent_order':'Duyệt cây danh mục: con của một danh mục theo thứ tự.',
 'idx_categories_image_asset_id':'Hỗ trợ khoá ngoại `image_asset_id`.',
 'idx_categories_public_order':'Danh sách danh mục công khai theo thứ tự; chỉ gồm danh mục đang hoạt động, chưa xoá.',
})

C[('vendor_collections','updated_at')]='Thời điểm sửa gần nhất; mặc định `now()` khi tạo. Bảng này không có trigger tự cập nhật nên ứng dụng phải tự gán khi sửa.'
