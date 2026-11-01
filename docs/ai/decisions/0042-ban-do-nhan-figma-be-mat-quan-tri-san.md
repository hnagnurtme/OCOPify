---
id: DR-0042
title: Bảy trang quản trị sàn dựng theo bản đồ nhãn Figma ghi ở đây; thiếu năm primitive dùng ngay và hai primitive pha 4, còn 44 chỗ Figma lệch được xử lý theo bảng cuối
status: Đã chốt
date: 2026-11-01
lane: ui-foundation
author: UI Designer / Opus 5.5
scope: plan/09-platform-admin.md §3 (mọi trang), apps/web/src/shared/ui/** (primitive còn thiếu), apps/web/src/features/{admin-dashboard,admin-products,admin-operations,admin-promotions,admin-storefront,admin-reviews}/**, locale vi/en của sáu namespace admin
---

## Bối cảnh

Bước 0a của [`plan/09-platform-admin.md`](../../../plan/09-platform-admin.md) §6: đọc mọi node Figma
của section `Admin` (`395:16719`, file `sLdzayGzNkNAJdylyXy7o6`) và ghi lại nhãn, cột, trường, trạng
thái để các lane pha 1–4 không phải mở lại Figma. Plan cố ý không chứa nhãn nào ("chỗ nào ghi
designer đọc node X là chỗ chưa ai đọc"), và DR-0041 đã chốt route, thứ tự sidebar, ánh xạ
`/admin/products`. Đọc xong, Figma trả lời được phần lớn câu hỏi hình thức, nhưng ở nhiều chỗ nó vẽ
một nghiệp vụ khác plan (kiểm duyệt đánh giá tiền kiểm có AI, ngân sách voucher toàn sàn, thương hiệu
là đối tác tự do, banner trỏ URL tự do). Những chỗ đó DR này **ghi lại và chuyển về câu hỏi Q32–Q42**,
không tự chốt (rule 12 §A3, §D2).

Mọi nhãn trong ngoặc kép dưới đây là **nguyên văn Figma**, kể cả chính tả không thống nhất ("Hủy"/"Huỷ",
"Xóa"/"Xoá", "Khóa"/"khoá"). Chỗ nào DR quyết định đổi chữ thì nằm ở bảng "Lệch Figma", không sửa ngầm
trong phần bản đồ. Không ghi hex: màu Figma được quy về **ý nghĩa** (success / warning / danger /
neutral / primary / info) và token tầng 2 của rule 11 §A4b.

Node đã đọc (Framelink `get_figma_data`): `181:1398`, `396:17457`, `407:20362`, `396:17922`,
`419:20796`, `420:21242` (bảng của `396:18097`), `421:22004` (modal trong `421:21635`), `420:21403`
(nội dung `396:18272`), `430:24502`, `430:24557`, `430:24914`, `432:25540`, `432:26202`, `447:20392`
(nội dung tab Banner, lấy từ frame `447:20386` vì `396:18447` lỗi mạng hai lần — cùng component),
`447:20677`, `449:23135`, `449:23136`, `449:23137`, `449:24354` (nội dung `449:23138`), `449:25998`
(modal của `449:24958`), `449:27817` (modal của `449:25218`), `449:29126` (modal của `449:26899`),
`449:29127` (modal của `449:27205`), `449:29128` (modal của `449:27511`), `449:29572` (nội dung
`449:23429`), `449:30351` (modal của `449:30066`), `504:52097` (nội dung `504:52049`), `504:52415`
(nội dung `504:52367`).

## Quyết định

### 0. Khung chung — Sidebar `181:1398` và Header `396:17457`

**Sidebar.** Logo trên cùng; năm link không icon, không tiêu đề nhóm: "Tổng quan", "Quản lý danh mục",
"Kiểm soát vận hành", "Quản lý ưu đãi", "Quản lý hiển thị". Link đang chọn: nền `primary-light`, chữ
`primary`, đậm; link khác chữ `foreground-secondary`. Khối user dưới đáy, nền `muted` nhạt: icon
`user` (lucide) trong ô tròn, tên "Nguyễn Văn A" (`foreground`, semibold, cỡ caption), dòng vai
"Quản trị viên Sàn" (`primary`, medium, cỡ caption).
→ Dựng bằng `NavGroup` + `NavItem` + `Avatar` sẵn có trong `app/navigation/sidebar.tsx` và
`user-menu.tsx`. Khối user lấy tên từ phiên, dòng vai lấy từ i18n theo vai (không hard-code).

**Header.** Breadcrumb hai cấp "Quản trị viên Sàn" / "<tên trang>" — cấp cuối `primary` semibold, cấp
đầu và dấu "/" `muted-foreground`. Bên phải là nút viền "Tháng này" với icon lịch bên trái và chevron
bên phải. Figma đặt nút này trên **mọi** trang admin (component dùng chung) — xem Lệch #1.
→ Breadcrumb là phần đã có của `app/navigation/header.tsx`. Nút kỳ là `actions` của `PageHeader` trên
trang Tổng quan, dựng bằng `Select` (DR-0041).

### 1. Tổng quan — `/admin` (`396:17240`, nội dung `407:20362`)

**Bốn thẻ KPI** (một hàng, thứ tự trái → phải):

| #   | Nhãn                            | Giá trị mẫu                | Chip                             | Phụ đề            |
| :-- | :------------------------------ | :------------------------- | :------------------------------- | :---------------- |
| 1   | "Tổng HTX Hoạt động"            | "1,245"                    | "+12.5%" tone success, icon tăng | "so với kỳ trước" |
| 2   | "Sản phẩm OCOP"                 | "4,520"                    | "+28" tone neutral, không icon   | "SP chờ duyệt"    |
| 3   | "Lượng truy cập"                | "125.5K" (số tô `primary`) | "+0,8%" tone primary nhạt        | "So với kỳ trước" |
| 4   | "Tỷ lệ huỷ đơn hàng trung bình" | "3.2%"                     | "-0.5%" tone danger, icon giảm   | "so với kỳ trước" |

Thẻ 2: chip "+28" kèm "SP chờ duyệt" nghĩa là **số sản phẩm đang chờ duyệt**, không phải mức tăng —
đọc từ `GET admin/products?status=PENDING_REVIEW&limit=1` (`total`), đúng như plan §3.1.

**Thẻ biểu đồ.** Tiêu đề "Biến động đơn hàng" (chữ hoa), mô tả "Báo cáo 7 ngày gần nhất". Trục X là
ngày "01/10" … "07/10" (7 mốc), trục Y là **số đơn** "0", "250", "500", "750", "1000". Hai chuỗi, chú
giải trên đầu: "Giao hàng thành công" (primary) và "Đơn hàng bị huỷ" (warning). Hình vẽ là hai đường
có vùng tô. → Lệch #5, #6: biểu đồ này đếm đơn, không phải GMV.

**Thẻ cảnh báo.** Tiêu đề "cảnh báo cần xử lý" (Figma viết thường, hiển thị chữ hoa qua `textCase`),
mô tả "Các công việc yêu cầu hành động ngay". Hai dòng, mỗi dòng: chấm icon tròn, tiêu đề đậm, một
dòng phụ, nút đặc ở bên phải.

| Dòng | Tone    | Tiêu đề                       | Dòng phụ                         | Nút             |
| :--- | :------ | :---------------------------- | :------------------------------- | :-------------- |
| 1    | warning | "15 sản phẩm đang chờ duyệt"  | "Thời hạn SLA 24h sắp kết thúc." | "Xử lý ngay"    |
| 2    | danger  | "5 HTX vi phạm tỷ lệ huỷ đơn" | "Vượt mức 10%, cần kiểm tra lại" | "Kiểm tra ngay" |

Nút dòng 1 dẫn `/admin/products?status=PENDING_REVIEW`; nút dòng 2 dẫn
`/admin/operations?level=VIOLATION`. Figma **không** vẽ GMV, không vẽ thẻ kế toán, không vẽ cảnh báo
chứng nhận (Lệch #6, #7).

Ánh xạ: KPI → `StatTile` (**thiếu**, §Primitive còn thiếu); chip mức tăng → `Badge`; biểu đồ →
`SeriesChart` (**thiếu**); cảnh báo → `Alert` mở rộng `title` + `action` (**thiếu biến thể**); vỏ thẻ
→ `Card`.

### 2. Quản lý danh mục — `/admin/products` (`396:17922`, modal `419:20796`)

**Thẻ bảng.** Tiêu đề "Danh sách sản phẩm chờ duyệt", bên phải "15 sản phẩm mới". Không có tab, không
có bộ lọc, không có phân trang trong Figma (Lệch #8).

| Cột (thứ tự)   | Dòng mẫu                                                  |
| :------------- | :-------------------------------------------------------- |
| "Tên sản phẩm" | "Chè Shan Tuyết Mộc Châu"                                 |
| "HTX đăng bán" | "HTX Chè Mộc Châu"                                        |
| "Hạng sao"     | chip "OCOP 4★" (tone neutral, icon sao)                   |
| "Quy cách"     | "Hộp 500g"                                                |
| "Kích thước"   | "20x15x10" (không đơn vị)                                 |
| "Ngày đăng"    | "25/09/2026"                                              |
| "Thao tác"     | nút đặc "Phê duyệt" (primary), nút đặc "Từ chối" (danger) |

**"Ngày đăng" nghĩa là gì.** Bảng là **hàng đợi chờ duyệt** ("Danh sách sản phẩm chờ duyệt", "15 sản
phẩm mới", hai nút Phê duyệt / Từ chối) nên "Ngày đăng" là ngày HTX **gửi sản phẩm lên duyệt**, không
phải ngày tạo bản nháp. Dùng thời điểm chuyển `PENDING_REVIEW` gần nhất (đúng nhánh plan §3.2 nửa A
cho phép). Sản phẩm bị từ chối rồi gửi lại thì ngày đổi theo lần gửi mới — đó là thứ người duyệt cần
để biết cái gì chờ lâu nhất. Ở các tab khác của DR-0018 (không phải hàng đợi) cột này in `created_at`
dưới nhãn "Ngày tạo", không mượn nhãn "Ngày đăng".

**Modal "Từ chối sản phẩm"** (rộng vừa, header có icon tam giác cảnh báo trong ô tròn danger nhạt,
nút đóng tròn):

- Khối tóm tắt (nền success nhạt, viền success): ảnh thumbnail vuông, tên "Chè Shan Tuyết Mộc Châu",
  dòng dưới "HTX Chè Mộc Châu" | chip "OCOP 4★".
- Nhãn mục "Lý do từ chối đăng bán" (chữ hoa) + **danh sách checkbox chọn nhiều**, mẫu tick hai ô 1 và 3:
  1. "Sản phẩm là thực phẩm tươi sống/chuỗi lạnh — không đúng MVP"
  2. "Quy cách đóng gói biến động, không cố định"
  3. "Thiếu thông tin kích thước đóng gói (DxRxC)"
  4. "Chứng nhận OCOP đã hết hạn hoặc không hợp lệ"
  5. "Hình ảnh sản phẩm không rõ ràng hoặc không đúng thực tế"
  6. "Mô tả sản phẩm vi phạm quy định nội dung"
     Dòng được tick có nền success nhạt và viền success.
- Nhãn "Ghi chú bổ sung cho HTX (tùy chọn)" + textarea, placeholder "Nhập chi tiết hướng dẫn sửa đổi
  thông tin để HTX cập nhật lại sản phẩm đúng yêu cầu..."
- Footer: "Hủy" (viền) — "Xác nhận Từ chối" (danger).

Ánh xạ: bảng → `DataTable` + `TextCell`/`DateTimeCell`/`ActionsCell`, chip sao → `Badge` (component
hạng sao đã có trong `entities/` nếu có, không vẽ lại); modal → `Dialog`; tóm tắt → `Card` nền
`success-light`; danh sách lý do → `CheckboxGroup` (**thiếu**); ghi chú → `Textarea`. Lệch #9 về hợp
đồng: Figma là **nhiều mã lý do + ghi chú tùy chọn**, plan là một chuỗi `reason` bắt buộc → Q37.

### 3. Kiểm soát vận hành — `/admin/operations` (`396:18097`, modal `421:21635`)

**Thẻ bảng.** Tiêu đề "Giám sát Tỷ lệ Hủy đơn do lỗi Người bán", mô tả "Chu kỳ 30 ngày gần nhất •
Ngưỡng cảnh báo: 5% • Ngưỡng phạt: 10%". Không có dải số liệu, không có bộ lọc, không có link sang
Giám sát chứng nhận (Lệch #16, #18).

| Cột (thứ tự)    | Dòng mẫu                                                              |
| :-------------- | :-------------------------------------------------------------------- |
| "Tên HTX"       | "HTX Chè Mộc Châu"                                                    |
| "Tổng đơn con"  | "156"                                                                 |
| "Đơn hủy"       | "3"                                                                   |
| "Tỷ lệ hủy (%)" | "1.9%" + thanh nhỏ (tô primary < 5%, warning 5–10%, danger > 10%)     |
| "Trạng thái"    | badge "Bình thường"                                                   |
| "Thao tác"      | nút đặc "Xem chi tiết"; dòng vi phạm thêm nút danger "Khóa gian hàng" |

Badge trạng thái: "Bình thường" → success; "Cảnh báo" → warning; "Vi phạm" → danger; "Đã khóa" →
neutral. Sáu dòng mẫu: Chè Mộc Châu 156/3/1.9% Bình thường; Ong Đồng Văn 89/2/2.2% Bình thường; Điều
Phước Long 234/19/8.1% Cảnh báo; Lúa Vàng ST25 67/9/13.4% Vi phạm (có nút khoá); Nước Mắm Phú Quốc
45/7/15.6% Đã khóa; Gạo Nếp Cái Hoa Vàng 178/5/2.8% Bình thường.

**Modal "Xác nhận Khóa gian hàng"** (hẹp, căn giữa, không có nút đóng):

- Icon cảnh báo tròn tone warning (Figma dùng ký tự "⚠", xem Lệch #43).
- Tiêu đề "Xác nhận Khóa gian hàng".
- Khối thông tin (nền danger rất nhạt, viền danger nhạt), ba dòng nhãn/giá trị:
  "Tên HTX:" "HTX Lúa Vàng ST25"; "Tỷ lệ hủy đơn:" "13.4% (vượt ngưỡng 10%)" (giá trị tone danger);
  "Số đơn hủy:" "9 / 67 đơn trong 30 ngày".
- Đoạn văn: "Toàn bộ sản phẩm của HTX sẽ bị ẩn khỏi sàn trong 07 ngày. HTX sẽ nhận thông báo qua Zalo
  và cần liên hệ cán bộ thẩm định để đánh giá lại năng lực cung ứng trước khi được mở bán lại."
- Divider; footer "Hủy" (viền) — "Xác nhận Từ chối" (danger) — nhãn nút sai, Lệch #11.
- **Không có ô lý do**, không có dòng "số sản phẩm đang hiển thị" như plan §3.3 tả (Lệch #13).

**Modal có chữ "Zalo"? — Có**, trong đoạn văn trên. Theo đề xuất Q34, chữ đó đổi thành "Gửi thông
báo cho Chủ nhiệm HTX" (Lệch #12); chưa chốt Q34 thì đoạn văn bỏ hẳn mệnh đề kênh thông báo.

Ánh xạ: bảng → `DataTable`; thanh tỷ lệ → `ProgressBar` thêm `tone` (**thiếu biến thể**); badge →
`StatusChip`; modal → `ConfirmDialog` không đủ (có khối thông tin và textarea) nên dùng `Dialog`; khối
thông tin → `DataList` trong `Card` nền `destructive-light`; nút khoá khi chưa có pha 4 → `Button`
`disabled` + `title` (plan §3.3).

### 4. Quản lý ưu đãi — `/admin/promotions` (`396:18272`, năm modal)

**Đầu trang.** Một nút đặc primary căn phải, icon cộng: "Tạo Voucher toàn sàn".

**Ba thẻ số liệu:**

| #   | Nhãn                          | Giá trị mẫu    | Phụ đề / phụ kiện                                  |
| :-- | :---------------------------- | :------------- | :------------------------------------------------- |
| 1   | "Voucher đang hoạt động"      | "12"           | "4 voucher sắp hết lượt"                           |
| 2   | "Tổng lượt sử dụng tháng này" | "2,847"        | "Tăng 18% so với tháng trước"                      |
| 3   | "Ngân sách trợ giá đã dùng"   | "45.2M / 100M" | thanh tiến độ primary + "45% ngân sách đã sử dụng" |

**Thẻ bảng.** Tiêu đề "Danh sách Voucher Toàn sàn", bên phải "12 voucher đang hoạt động".

| Cột (thứ tự)     | Dòng mẫu 1           | Dòng mẫu 2           | Dòng mẫu 3           | Dòng mẫu 4           |
| :--------------- | :------------------- | :------------------- | :------------------- | :------------------- |
| "Mã voucher"     | "OCOP50K"            | "MUATHU20"           | "FREESHIP"           | "TETOCOP"            |
| "Loại giảm"      | "Cố định"            | "% Giảm giá"         | "Miễn phí ship"      | "Cố định"            |
| "Giá trị"        | "50.000đ"            | "20% (tối đa 100K)"  | "Miễn phí"           | "100.000đ"           |
| "Đơn tối thiểu"  | "300.000đ"           | "200.000đ"           | "150.000đ"           | "500.000đ"           |
| "Đã dùng / Tổng" | "234/500"            | "189/300"            | "500/500"            | "0/1000"             |
| "Thời hạn"       | "01/09 - 30/09/2026" | "15/09 - 15/10/2026" | "01/09 - 30/09/2026" | "01/01 - 15/01/2027" |
| "Trạng thái"     | "Đang hoạt động"     | "Đang hoạt động"     | "Hết lượt"           | "Chưa kích hoạt"     |
| "Thao tác"       | "Sửa", "Tạm dừng"    | "Sửa", "Tạm dừng"    | "Gia hạn" (đặc)      | "Sửa", "Xoá"         |

Badge: "Đang hoạt động" → success; "Chưa kích hoạt" → warning; "Hết lượt" → neutral. Figma không vẽ
"Tạm dừng" và "Hết hạn", không vẽ nút "Tiếp tục" (Lệch #25).

**Modal Tạo** (`430:22679`, "Tạo Voucher mới") và **Sửa** (`430:23486`, "Chỉnh sửa Voucher") — cùng
lưới hai cột, ba hàng:

| Nhãn            | Điều khiển | Placeholder (Tạo)         | Giá trị mẫu (Sửa)    |
| :-------------- | :--------- | :------------------------ | :------------------- |
| "Mã voucher"    | text       | "VD: OCOP50K"             | "OCOP50K"            |
| "Loại giảm"     | select     | (mặc định "Cố định")      | "Cố định"            |
| "Giá trị giảm"  | text       | "VD: 50.000"              | "50.000đ"            |
| "Đơn tối thiểu" | text       | "VD: 300.000"             | "300.000đ"           |
| "Tổng số lượng" | number     | "VD: 500"                 | "500"                |
| "Thời hạn"      | text       | "DD/MM/YYYY - DD/MM/YYYY" | "01/09 - 30/09/2026" |

Footer cả hai: "Huỷ" (viền) — "Lưu thay đổi" (primary). Không hint, không thông báo lỗi trong Figma.
**Không có trường ngân sách** (trả lời Q35 bên dưới), không có tên voucher, không có "giảm tối đa"
(Lệch #19, #20).

**Modal Gia hạn** (`432:25911`, "Gia hạn Voucher") — **cùng biểu mẫu sáu trường**, điền sẵn
"FREESHIP", "Miễn phí ship", "Miễn phí", "150.000đ", "500", "01/09 - 30/09/2026"; footer "Huỷ" —
"Lưu thay đổi" (Lệch #24).

**Modal Tạm dừng** (`430:23809`): tiêu đề "Tạm dừng Voucher"; icon trong ô tròn `muted`; câu "Bạn có
chắc chắn muốn tạm dừng voucher OCOP50K? Voucher sẽ không thể sử dụng cho đến khi được kích hoạt
lại."; hai nút chia đôi "Huỷ" — "Tạm dừng" (primary, **không** phải danger).

**Modal Xoá** (`432:25249`): tiêu đề "Xoá Voucher"; câu "Bạn có chắc chắn muốn xoá voucher TETOCOP?
Hành động này không thể hoàn tác."; "Huỷ" — "Xoá voucher" (danger).

Ánh xạ: số liệu → `StatTile`; thanh ngân sách → `ProgressBar`; bảng → `DataTable` +
`CodeCell`/`NumberCell`/`ActionsCell`; Tạo/Sửa/Gia hạn → `Dialog` + `Input`/`Select`/`NumberField`/
`DateTimeField`; Tạm dừng → `ConfirmDialog tone="default"`; Xoá → `ConfirmDialog tone="danger"`.

### 5. Quản lý hiển thị — `/admin/storefront`

Ba tab gạch chân trên đầu nội dung: "Banner Trang chủ", "Phân khu Nổi bật", "Thương hiệu / HTX". Tab
chọn: nền `primary-light`, chữ `primary`, gạch dưới `primary`. → `Tabs variant="underline"`, giá trị
trong `?tab=` (plan §3.5).

**Tab Banner Trang chủ** (`396:18447`). Đầu thẻ: tiêu đề "Banner Trang chủ", mô tả "Quản lý các banner
hiển thị trên trang chủ sàn thương mại", nút "Thêm Banner mới" (primary, icon cộng). Lưới 2×2 thẻ: ảnh
(placeholder icon ảnh trên nền `muted`), tên "Đặc sản OCOP 5 sao Quốc gia", badge "Đang hiển thị"
(success), dòng "Vị trí #1" (`muted-foreground`), ba nút nhỏ "Sửa" (viền), "Ẩn" (success nhạt),
"Xóa" (danger nhạt). Không vẽ trạng thái rỗng.

Modal **Thêm** (`447:20386`, "Thêm Banner mới") và **Sửa** (`449:22130`, "Chỉnh sửa Banner"):

| Nhãn               | Điều khiển        | Placeholder / mẫu                                           |
| :----------------- | :---------------- | :---------------------------------------------------------- |
| "Tên banner"       | text, rộng        | "Nhập tên banner..." / "Đặc sản OCOP 5 sao Quốc gia"        |
| "Hình ảnh"         | vùng thả viền đứt | icon tải lên, "Tải ảnh lên", hint "PNG, JPG, GIF up to 5MB" |
| "Vị trí hiển thị"  | number            | "VD: 1" / "1"                                               |
| "Đường dẫn (Link)" | text              | "https://"                                                  |

Footer "Huỷ" — "Lưu thay đổi". **Modal có trường vị trí/placement không? — Không có trường
placement.** "Vị trí hiển thị" là ô **số** ("VD: 1") và thẻ in "Vị trí #1": đó là **thứ tự**
(`sortOrder`), không phải placement. `ck_banners_placement` không bị chạm; form gửi cố định
`HOME_HERO` hoặc bỏ trường để server mặc định. Nhãn giữ "Vị trí hiển thị" vì người dùng đọc nó như
thứ tự trên carousel. Các trường DB mà Figma không vẽ (mô tả, ảnh mobile, CTA, khung thời gian) ở
Lệch #28, #29.

Modal **Ẩn** (`449:22465`): "Ẩn Banner"; "Bạn có chắc chắn muốn ẩn banner "Đặc sản OCOP 5 sao Quốc
gia"? Banner sẽ không được hiển thị trên trang chủ nữa."; "Huỷ" — "Ẩn banner" (primary).
Modal **Xoá** (`449:22800`): "Xóa Banner"; "Bạn có chắc chắn muốn xóa banner "Đặc sản OCOP 5 sao Quốc
gia"? Hành động này không thể hoàn tác."; "Huỷ" — "Xóa banner" (danger).

Ánh xạ: lưới → `Card` + `Badge` + `Button size="sm"`; ảnh → `ImageField shape="square"` (đã có, nhận
`accept`, `maxBytes`); Thêm/Sửa → `Dialog` + `Input` + `NumberField`; Ẩn/Xoá → `ConfirmDialog`.

**Tab Phân khu Nổi bật** (`449:23138`) — pha 4, chờ Q39. Đầu thẻ: "Phân khu Nổi bật", mô tả "Quản lý
các danh mục và block sản phẩm nổi bật trên trang chủ", nút "Thêm Phân khu".

| Cột (thứ tự)    | Dòng mẫu 1                       | Dòng mẫu 2                              |
| :-------------- | :------------------------------- | :-------------------------------------- |
| "Tên phân khu"  | "Săn Sale Giá Sốc"               | "HTX Tiêu Biểu"                         |
| "Kiểu hiển thị" | "Flash Sale (Đếm ngược)"         | "Danh sách Thương hiệu"                 |
| "Số lượng SP"   | "15 sản phẩm"                    | "8 sản phẩm"                            |
| "Thứ tự"        | nút ▲ "1" nút ▼                  | nút ▲ "4" nút ▼                         |
| "Trạng thái"    | "Đang hiển thị" (success)        | "Đã ẩn" (neutral)                       |
| "Thao tác"      | "Sửa", "Ẩn", "Xóa" (danger viền) | "Sửa", "Hiển thị" (primary nhạt), "Xóa" |

Modal **Thêm** (`449:24958`, "Thêm Phân khu mới"): "Tên phân khu" (text, "VD: Gợi ý cho bạn..."),
"Kiểu hiển thị" (select, mẫu "Carousel cuộn ngang"), "Số lượng SP tối đa" (number, "VD: 15"), "Tiêu
chí chọn sản phẩm" (select, mẫu "Chọn thủ công"); "Huỷ" — "Lưu thay đổi".
Modal **Ẩn** (`449:25218`, biến thể `449:26899` **giống hệt**): "Ẩn Phân khu"; "Bạn có chắc chắn muốn
ẩn phân khu "Săn Sale Giá Sốc"? Phân khu này sẽ không hiển thị cho người dùng."; "Huỷ" — "Ẩn phân
khu" (primary).
Modal **Xoá** (`449:27205`): "Xóa Phân khu"; "Bạn có chắc chắn muốn xóa phân khu "Đặc sản Tây Bắc"?
Việc này sẽ loại bỏ hoàn toàn hiển thị của phân khu khỏi hệ thống."; "Huỷ" — "Xóa phân khu" (danger).
Modal **Hiển thị** (`449:27511`): "Hiển thị Phân khu"; "Bạn có chắc chắn muốn hiển thị phân khu "HTX
Tiêu Biểu"? Khách hàng sẽ nhìn thấy phân khu này trên trang chủ."; "Huỷ" — "Hiển thị phân khu"
(primary).

**"Phân khu Nổi bật" gồm trường gì (cho Q39).** Figma định nghĩa một phân khu bằng: tên, **kiểu hiển
thị** (ít nhất ba giá trị thấy được: "Carousel cuộn ngang", "Flash Sale (Đếm ngược)", "Danh sách
Thương hiệu"), **số SP tối đa**, **tiêu chí chọn sản phẩm** (thấy "Chọn thủ công", ngụ ý còn tiêu chí
tự động), **thứ tự** đổi bằng nút lên/xuống, và **trạng thái hiển thị**. Figma **không** vẽ ô chọn
danh mục, không vẽ ô chọn sản phẩm cụ thể, không vẽ khung thời gian. Tức Figma nghiêng về "khối sản
phẩm có quy tắc chọn", không phải "danh mục nổi bật". Kiểu dữ liệu gợi ý cho Q39: `home_sections(title,
display_type, selection_rule, max_items, sort_order, is_published)` cộng bảng con sản phẩm khi
`selection_rule = MANUAL`; "Flash Sale (Đếm ngược)" nên trỏ sang flash sale đã có trong
`modules/promotions` thay vì danh sách tay, và "Danh sách Thương hiệu" trùng với tab Thương hiệu /
HTX — hai điểm đó người chốt Q39 phải quyết.

**Tab Thương hiệu / HTX** (`449:23429`). Đầu thẻ: tiêu đề "Đối tác, Thương hiệu & HTX", mô tả "Quản lý
danh sách logo đối tác, hợp tác xã hiển thị nổi bật", nút "Thêm đối tác". Lưới 4 cột: logo tròn
(placeholder), tên ("HTX Nông nghiệp Sạch", "Cà phê Cầu Đất", "Nước mắm Phú Quốc", "Trà Thái Nguyên",
"Vinasoy"), link website màu xanh ("htxsach.vn", "caphecaudat.com", …), badge "Đang hiển thị"
(success) hoặc "Đã ẩn" (neutral). Thẻ **không có nút thao tác** nào.

Modal **Thêm** (`449:30066`, "Thêm Thương hiệu / HTX"): "Tên thương hiệu / HTX" (text, "Nhập tên đối
tác..."), "Logo thương hiệu" (vùng thả, "Tải Logo lên", hint "Tỷ lệ 1:1 (Vuông), PNG/JPG up to 2MB"),
"Đường dẫn trang đối tác (Website/Gian hàng)" (text, "https://"); "Huỷ" — "Lưu thay đổi".

**"Thương hiệu / HTX" gồm trường gì (cho Q42).** Figma vẽ một **thực thể đối tác tự do**: tên gõ tay,
logo tải lên, URL ngoài, trạng thái hiển thị — và có mẫu không phải HTX ("Vinasoy"). Đó là thực thể
khác `vendors`. Đề xuất Q42 ("tab là HTX tiêu biểu, `vendors.is_featured`") **mâu thuẫn** với Figma.
Pha 1 vẫn làm theo đề xuất Q42 vì không cần migration: modal đổi thành ô tìm gian hàng (`GET
admin/vendors?q=`), tên và logo lấy từ gian hàng, "link" là đường dẫn storefront của gian hàng, thẻ có
nút "Gỡ" — ghi Lệch #32–#34. Nếu người chốt Q42 muốn đối tác ngoài sàn thì đó là bảng mới.

### 6. Kiểm duyệt đánh giá sản phẩm — `/admin/reviews` (`504:52049`)

**Đầu trang.** Eyebrow "Platform Admin · Kiểm soát vận hành" (chữ hoa, `primary`), tiêu đề "Kiểm duyệt
đánh giá sản phẩm", mô tả "Kiểm tra nội dung, hình ảnh khách hàng và lịch sử xử lý trước khi công
khai trên gian hàng.", nút viền "Quy tắc kiểm duyệt" (icon shield-check).

**Bốn chỉ số "Chỉ số đánh giá"** (icon trong ô vuông tô nhạt, nhãn, số, phụ đề):

| #   | Icon / tone              | Nhãn                | Số    | Phụ đề                   |
| :-- | :----------------------- | :------------------ | :---- | :----------------------- |
| 1   | message-square / warning | "Chờ kiểm duyệt"    | "32"  | "11 đánh giá có ảnh"     |
| 2   | flag / danger            | "Gắn cờ tự động"    | "9"   | "AI confidence > 80%"    |
| 3   | circle-check / primary   | "Đã duyệt hôm nay"  | "148" | "Tỷ lệ duyệt 93,6%"      |
| 4   | messages-square / info   | "Khiếu nại nhà bán" | "4"   | "Cần phản hồi trong 24h" |

**Thanh cảnh báo cam** (tone warning, icon tam giác): tiêu đề "Đánh giá RV-260928-1842 được hệ thống
gắn cờ", dòng "Phát hiện từ ngữ công kích cá nhân và 1 ảnh có thể chứa thông tin liên hệ ngoài nền
tảng." **Dữ liệu cần:** một hệ thống gắn cờ tự động (phân loại văn bản + OCR ảnh) ghi lý do và độ tin
cậy theo từng đánh giá, và một mã đánh giá dạng "RV-yymmdd-nnnn". Repo không có thứ nào trong số đó;
đây là phần mở rộng của Q38 lớn hơn cả "báo cáo của người dùng".

**"Không gian kiểm duyệt"** hai cột:

- Trái — thẻ "Hàng chờ kiểm duyệt", phụ đề "32 đánh giá · ưu tiên rủi ro cao". Mỗi mục: mã
  ("RV-260928-1842"), tên khách ("Nguyễn Hoàng Minh"), dòng rủi ro ("Có ảnh · Rủi ro cao" tone danger;
  "Nghi spam · Trung bình", "Có ảnh · Trung bình" tone warning; "Ngôn từ · Rủi ro cao" tone danger).
  Mục đang chọn: nền `primary-light`, viền trái đậm, badge "Đang xem" (success).
- Phải — thẻ "Đánh giá RV-260928-1842", phụ đề "Trà Ô Long Cầu Đất 200g · 30/09/2026, 21:42", hai badge
  "5★" (warning) và "Đã mua hàng" (success). Khối khách: avatar, "Nguyễn Hoàng Minh", "Hộp thiếc 200g ·
  Đơn DH-260924-8817", badge "Ẩn tạm bởi AI" (warning). Trích dẫn nội dung. Hai ảnh + ô "Ảnh 2 cần kiểm
  tra" / "OCR phát hiện chuỗi giống số điện thoại trên nhãn giao hàng." (nền warning nhạt).
- Hai thẻ con: "Lý do vi phạm" / "Chọn căn cứ kiểm duyệt" với bốn checkbox "Thông tin liên hệ ngoài
  nền tảng", "Công kích cá nhân / ngôn từ không phù hợp", "Spam hoặc nội dung không liên quan", "Hình
  ảnh nhạy cảm"; và "Phản hồi của nhà bán" / "Gửi lúc 01/10/2026, 09:18" với trích dẫn, badge "Phản
  hồi phù hợp" (success), dòng "Lịch sử: AI ẩn tạm → NV kiểm duyệt tiếp nhận → Nhà bán phản hồi".
- Chân: "Quyết định được lưu vào nhật ký." + ba nút "Phê duyệt" (primary), "Ẩn đánh giá" (warning
  nhạt, icon eye-off), "Từ chối" (danger, icon circle-x).

Không vẽ trạng thái rỗng của hàng chờ. Ba quyết định (Phê duyệt / Ẩn / Từ chối) và câu "trước khi công
khai" nghĩa là Figma vẽ **tiền kiểm** — mâu thuẫn đề xuất Q38 (hậu kiểm, hai trạng thái). Lệch #37–#38.

Ánh xạ: chỉ số → `StatTile` với `icon`; cảnh báo → `Alert` có `title`; hàng chờ → `SelectableList`
(**thiếu**, pha 4); chi tiết → `Card` + `DataList` + `Badge` + `Avatar`; ảnh → lightbox ảnh đánh giá
đã có từ commit `7757f53`, không vẽ lại; lý do → `CheckboxGroup`; nút → `Button`.

### 7. Giám sát chứng nhận hết hạn — `/admin/operations/certifications` (`504:52367`)

**Đầu trang.** Eyebrow "Platform Admin · Kiểm soát vận hành", tiêu đề "Giám sát chứng nhận hết hạn",
mô tả "Theo dõi chứng nhận hết hạn/sắp hết hạn, sản phẩm bị ẩn tự động và tiến độ gia hạn theo từng
chủ thể OCOP.", nút viền "Xuất danh sách" (icon download).

**Bốn chỉ số "Chỉ số chứng nhận":**

| #   | Icon / tone              | Nhãn                     | Số   | Phụ đề                     |
| :-- | :----------------------- | :----------------------- | :--- | :------------------------- |
| 1   | badge-x / danger         | "Hết hạn"                | "18" | "42 sản phẩm bị ảnh hưởng" |
| 2   | calendar-clock / warning | "Hết hạn trong 30 ngày"  | "36" | "12 hồ sơ chưa nộp"        |
| 3   | eye-off / danger         | "Sản phẩm đã tự động ẩn" | "57" | "Đúng quy tắc tuân thủ"    |
| 4   | file-clock / primary     | "Đang gia hạn"           | "24" | "8 hồ sơ chờ bổ sung"      |

**Thanh cảnh báo đỏ** (tone danger): tiêu đề "9 chứng nhận chưa có hồ sơ gia hạn", dòng "Hệ thống sẽ
gửi nhắc việc lần cuối trước khi tự động ẩn 21 sản phẩm vào 00:00 ngày hết hạn." **Dữ liệu cần:** (a)
biết một chứng nhận sắp hết hạn **đã có hồ sơ gia hạn hay chưa** — suy được nếu coi một bản ghi
`product_certifications`/`vendor_certifications` mới hơn cùng chủ thể, trạng thái chờ thẩm định, là
"hồ sơ gia hạn"; (b) số sản phẩm `PUBLISHED` sẽ rụng khi nó hết hạn (`hiddenProductCount` của plan,
tính trước); (c) **job nhắc việc** — không tồn tại, là Q41. Câu "Hệ thống sẽ gửi nhắc việc" là lời hứa
về job đó, nên không được in khi Q41 chưa làm (Lệch #41).

**Thẻ bảng.** Tiêu đề "Danh sách chứng nhận cần theo dõi", phụ đề "Ưu tiên chứng nhận đã hết hạn và còn
dưới 15 ngày", công cụ "30 ngày tới" (icon lịch) và "Lọc" (icon filter).

| Cột (thứ tự)    | Dòng mẫu                         |
| :-------------- | :------------------------------- |
| "Chứng nhận"    | "OCOP-LĐ-4S-0182"                |
| "Nhà bán / SP"  | "HTX Trà Cầu Đất" / "3 sản phẩm" |
| "Hết hạn"       | "14/10/2026" / "Còn 12 ngày"     |
| "Tình trạng"    | "Sắp hết hạn" (warning)          |
| "SP tự động ẩn" | "0 / 3"                          |
| "Gia hạn"       | "Đang thẩm định" (info)          |
| "Phụ trách"     | "Nguyễn Minh Anh"                |
| (không nhãn)    | nút viền "Chi tiết"              |

Badge "Tình trạng": "Sắp hết hạn" → warning; "Đã hết hạn" → danger. Badge "Gia hạn": "Đang thẩm định"
→ info; "Chưa nộp" → danger; "Chờ bổ sung" → warning; "Đã nộp" → success. Dòng quá hạn in "Quá 2 ngày".

**Panel "Chi tiết chứng nhận"** (hai thẻ cạnh nhau dưới bảng, không phải drawer):

- Thẻ 1: tiêu đề "OCOP-HG-3S-0089 · Đã hết hạn", phụ đề "HTX Cam Cao Phong · Hòa Bình". Nhãn/giá trị:
  "Hạng sao" "OCOP 3 sao"; "Ngày hết hạn" "30/09/2026"; "Sản phẩm liên quan" "5 sản phẩm"; "Đã tự động
  ẩn" "5 sản phẩm" (primary); "Chủ sở hữu tuân thủ" "Trần Thu Hà". Cột phải "Sản phẩm đã ẩn" liệt kê
  ba tên kèm icon eye-off và "+2 sản phẩm khác".
- Thẻ 2: "Tiến độ gia hạn" / "Chưa tiếp nhận hồ sơ chính thức"; thanh "Chuẩn bị hồ sơ" "35%"; mốc
  "Nhắc lần 1" "15/08 · Đã gửi", "Nhắc lần 2" "15/09 · Đã gửi", "Nhắc cuối" "28/09 · Đã gửi", "Cam kết
  nộp" "05/10/2026"; nút "Gửi nhắc việc" (primary, icon send), "Mở chi tiết" (viền, icon external-link).

Ánh xạ: chỉ số → `StatTile`; cảnh báo → `Alert` có `title`; bảng → `DataTable` +
`CodeCell`/`IdentityCell`/`DateTimeCell`/`ActionsCell`; "30 ngày tới" → `SegmentedControl` 30/60/90;
"Lọc" → `TableToolbar` + `FilterChips`; thẻ chi tiết → `Card` + `DataList`; nút xuất → `Button
variant="outline"`.

### Primitive còn thiếu

Lane `ui-foundation` thêm ở bước 0b (rule 12 §D1, rule 11 §E2 "viết primitive trước"). Không lane tính
năng nào viết bản riêng. Hai bản KPI đang sống cục bộ (`features/vendor-dashboard/components/kpi-tile.tsx`,
`features/vendor-finance/components/finance-kpi-grid.tsx`) chuyển sang `StatTile` ở một PR dọn sau,
không chặn đợt này.

| Primitive                             | Dùng ở                                                         | API đề xuất                                                                                                                                                                                                                                                           | Ghi chú                                                                                                                                                                                                                     |
| :------------------------------------ | :------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `StatTile` (mới)                      | Tổng quan, Ưu đãi, Đánh giá, Chứng nhận                        | `{ label: string; value: string; hint?: ReactNode; delta?: { label: string; tone: BadgeTone; direction?: 'up' \| 'down' }; icon?: LucideIcon; iconTone?: BadgeTone; isLoading?: boolean; children?: ReactNode }`                                                      | `value` đã định dạng sẵn; `children` để chứa `ProgressBar` (thẻ ngân sách). Vỏ là `Card`, số dùng `text-title tabular-nums`. Chiều tăng/giảm và tone tách nhau — xem Lệch #4                                                |
| `SeriesChart` (mới)                   | Tổng quan "Biến động đơn hàng"                                 | `{ ariaLabel: string; buckets: readonly { key: string; label: string }[]; series: readonly { id: string; label: string; tone: 'primary' \| 'warning' \| 'danger' \| 'info'; values: readonly number[] }[]; formatValue: (n: number) => string; isLoading?: boolean }` | Cột nhóm dựng bằng phần tử HTML như `revenue-chart-card.tsx` của `vendor-finance` đã làm, không thêm thư viện biểu đồ, không `<svg>` trong feature (rule 11 §C2). Kèm bảng ẩn `sr-only` cùng số liệu cho trình đọc màn hình |
| `Alert` — thêm `title` và `action`    | Tổng quan (2 dòng), Đánh giá, Chứng nhận                       | `{ tone; title?: string; action?: ReactNode; children }`                                                                                                                                                                                                              | Thêm biến thể, không fork (rule 11 §E8). `action` đặt cuối hàng, xuống dòng dưới `sm`                                                                                                                                       |
| `ProgressBar` — thêm `tone` và `size` | Vận hành (cột tỷ lệ), Ưu đãi (ngân sách), Chứng nhận (tiến độ) | `tone?: 'primary' \| 'warning' \| 'danger'`; `size?: 'sm' \| 'md'`                                                                                                                                                                                                    | Giữ `isOverdue` như bí danh của `tone="warning"` cho call site cũ                                                                                                                                                           |
| `CheckboxGroup` (mới)                 | Modal từ chối sản phẩm, lý do vi phạm đánh giá                 | `{ legend: string; options: readonly { value: string; label: string }[]; value: readonly string[]; onChange: (next: string[]) => void; error?: string; isDisabled?: boolean }`                                                                                        | `<fieldset>` + `<legend>` + nhiều `CheckboxField`; dòng được chọn nền `success-light` theo Figma                                                                                                                            |
| `ReorderControl` (mới, pha 4)         | Tab Phân khu, cột "Thứ tự"                                     | `{ value: number; onMoveUp: () => void; onMoveDown: () => void; isFirst: boolean; isLast: boolean; labelUp: string; labelDown: string; isPending?: boolean }`                                                                                                         | Hai `IconButton` + số; chờ Q39                                                                                                                                                                                              |
| `SelectableList` (mới, pha 4)         | Hàng chờ kiểm duyệt đánh giá                                   | `{ label: string; items: readonly { id: string; title: ReactNode; meta?: ReactNode; badge?: ReactNode }[]; selectedId: string \| null; onSelect: (id: string) => void }`                                                                                              | `aria-current` trên mục chọn, điều hướng phím mũi tên; chờ Q38                                                                                                                                                              |

Không cần primitive mới cho: tab (`Tabs`), modal (`Dialog`, `ConfirmDialog`), tải ảnh (`ImageField`),
nhãn/giá trị (`DataList`), khoảng ngày (hai `DateTimeField`, Lệch #22), chọn kỳ (`Select`), bộ lọc 30/60/90
(`SegmentedControl`), bảng (`shared/ui/table`).

### Quy màu về token

| Ý nghĩa trong Figma                                                         | Token tầng 2                                                          |
| :-------------------------------------------------------------------------- | :-------------------------------------------------------------------- |
| Nút chính, link sidebar chọn, tab chọn, eyebrow                             | `primary`, `primary-foreground`, `primary-light`                      |
| Badge/chip tốt ("Bình thường", "Đang hoạt động", "Đang hiển thị", "Đã nộp") | `Badge tone="success"` (`success-light`, `success`, `success-border`) |
| Cảnh báo cam ("Cảnh báo", "Chưa kích hoạt", "Sắp hết hạn", thanh cam)       | `tone="warning"` (`warning-light`, `warning`, `warning-border`)       |
| Đỏ ("Vi phạm", "Đã hết hạn", nút Từ chối/Xoá/Khóa, thanh đỏ)                | `tone="danger"` / `Button variant="destructive"` (`destructive*`)     |
| Xám ("Đã khóa", "Hết lượt", "Đã ẩn")                                        | `tone="neutral"` (`muted`, `muted-foreground`, `border`)              |
| Xanh dương ("Đang thẩm định", icon khiếu nại)                               | `tone="info"`                                                         |
| Nền trang / thẻ / đầu bảng                                                  | `background` / `card` / `muted`                                       |
| Link website xanh của thẻ thương hiệu                                       | `TEXT_LINK` (không dùng màu xanh riêng)                               |

## Vì sao

- Nhãn nguyên văn ở một chỗ để năm lane chạy song song không mỗi lane đọc Figma một kiểu; plan §0
  đã giao việc này cho bước 0a và cấm plan chứa nhãn.
- Chỗ Figma vẽ nghiệp vụ khác plan không được sửa ngầm bằng giao diện: giao diện hứa thứ backend không
  làm (AI gắn cờ, nhắc việc, Zalo) là lỗi người dùng tin vào. Mỗi lời hứa như vậy hoặc có câu hỏi mở
  đi kèm, hoặc bị bỏ khỏi màn — tiền lệ DR-0039 ("khối không có dữ liệu thì bị bỏ").
- Primitive thiếu được liệt kê kèm API vì rule 11 §E2 cấm viết giao diện khi primitive còn thiếu, và
  vì `StatTile` đã có hai bản cục bộ — bản thứ ba, thứ tư, thứ năm là lúc phải gom.
- Biểu đồ dựng bằng cột HTML vì repo không có thư viện biểu đồ, `vendor-finance` đã có khuôn chạy
  được, và rule 11 §C2 cấm `<svg>` trong component nghiệp vụ.

## Phương án đã loại và vì sao

| Phương án                                                           | Vì sao loại                                                                                                               |
| :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------ |
| Vẽ đúng mọi thứ Figma có, để số liệu thiếu là "—"                   | KPI "Gắn cờ tự động: —" đọc ra là không có cờ nào, không phải là chưa có hệ thống gắn cờ (cùng lý do DR-0039 bỏ thẻ rỗng) |
| Thêm thư viện biểu đồ (recharts) cho một thẻ                        | Thêm phụ thuộc và một hệ màu thứ hai cho một biểu đồ 7 cột; khuôn cột HTML đã chạy ở `vendor-finance`                     |
| Giữ "Vị trí hiển thị" như một placement                             | `ck_banners_placement` chỉ nhận `HOME_HERO`; ô là số và thẻ in "Vị trí #1" — nó là thứ tự                                 |
| Dựng tab Thương hiệu theo đúng modal Figma (tên + logo + URL tự gõ) | Cần bảng mới; Q42 đề xuất dùng `vendors.is_featured` không migration; chờ người chốt                                      |
| Mỗi lane tự viết thẻ KPI như hai lần trước                          | Bản thứ ba trở đi là đúng thứ rule 11 §D3 gọi là "tín hiệu thiếu primitive"                                               |
| Dùng `SidePanel` cho "Chi tiết chứng nhận"                          | Figma đặt chi tiết thành thẻ dưới bảng; drawer che bảng mà người dùng đang so sánh                                        |

## Phạm vi ảnh hưởng

- File chạm (về sau, bởi các lane): `apps/web/src/shared/ui/{stat-tile,series-chart,checkbox-group,reorder-control,selectable-list}.tsx` (mới), `alert.tsx`, `progress-bar.tsx`, `index.ts`; sáu feature admin; locale vi/en.
- Blast radius: `Alert` và `ProgressBar` có call site ở `vendor-*`, `compliance-review`, `vendor-onboarding` — prop mới đều tùy chọn, giá trị mặc định giữ hành vi cũ.
- Có đổi hợp đồng API / schema không: **không** ở DR này. Các lệch chạm hợp đồng (#9, #13, #19–#21, #24–#26, #28, #32, #37–#40) được chuyển về Q32–Q42 và ghi lại cho architect; không lane nào tự sửa DTO theo bảng dưới.

## Lệch Figma (nếu có)

| #   | Figma                                                                                                        | Dùng thay                                                                                                                                                     | Vì sao                                                                                                                                               |
| :-- | :----------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Nút "Tháng này" trên header của **mọi** trang admin                                                          | Chỉ ở `PageHeader` của Tổng quan                                                                                                                              | DR-0041; trang khác không có dữ liệu theo kỳ (Vận hành là cửa sổ 30 ngày cố định)                                                                    |
| 2   | Năm link sidebar không icon, không nhóm                                                                      | Giữ icon và nhóm `admin` của `nav.ts`                                                                                                                         | DR-0041 gộp năm mục với các mục cũ; nhóm không icon lẫn với mục có icon                                                                              |
| 3   | KPI "Lượng truy cập" "125.5K"                                                                                | Bỏ thẻ; hàng KPI còn ba thẻ                                                                                                                                   | Không có nguồn analytics trong repo (tiền lệ DR-0039)                                                                                                |
| 4   | "-0.5%" của "Tỷ lệ huỷ đơn" tô danger                                                                        | Tone theo **ý nghĩa**: tỷ lệ huỷ giảm là success, tăng là danger; icon theo chiều                                                                             | Màu theo dấu số làm một tin tốt trông như tin xấu (rule 11 §G2: nghĩa không nằm riêng ở màu)                                                         |
| 5   | Biểu đồ vùng hai đường                                                                                       | `SeriesChart` cột nhóm, cùng hai chuỗi, cùng trục                                                                                                             | Không thư viện biểu đồ, không `<svg>` trong feature; số liệu và chú giải giữ nguyên                                                                  |
| 6   | Biểu đồ đếm "Giao hàng thành công" / "Đơn hàng bị huỷ" theo ngày; không có GMV, không có thẻ kế toán         | Endpoint chuỗi trả `{ bucket, deliveredSubOrderCount, cancelledSubOrderCount }`; `gmvMinor` và `GET dashboard/accounting` của plan §3.1 không có chỗ trên màn | "AccountingDashboard" trong plan là **tên layer** bên trong thẻ KPI, không phải một thẻ. Architect quyết có giữ endpoint kế toán cho màn khác hay bỏ |
| 7   | "Thời hạn SLA 24h sắp kết thúc."                                                                             | Bỏ câu SLA; dòng phụ in số sản phẩm chờ lâu nhất bao nhiêu ngày nếu API có, không thì bỏ dòng                                                                 | Duyệt sản phẩm không có SLA nào được định nghĩa                                                                                                      |
| 8   | Bảng sản phẩm không có tab, không phân trang                                                                 | Giữ năm tab DR-0018, `Pagination`, `ColumnVisibilityMenu`                                                                                                     | DR-0018 đã chốt; Figma chỉ vẽ tab hàng đợi                                                                                                           |
| 9   | Từ chối = checkbox nhiều lý do + ghi chú **tùy chọn**                                                        | Chờ Q37: hợp đồng `{ reasonCodes: string[] (≥ 1), note?: string }` thay vì `{ reason }`                                                                       | Lý do có mã thì HTX thấy được và lọc được; nhưng đổi body là đổi hợp đồng (rule 12 §D2)                                                              |
| 10  | Chip "OCOP 4★" dùng ký tự ★                                                                                  | Chip hạng sao có sẵn (icon `Star` lucide + số)                                                                                                                | Rule 11 §C4 cấm emoji/ký tự hình trên giao diện                                                                                                      |
| 11  | Nút khoá ghi "Xác nhận Từ chối"                                                                              | "Khóa gian hàng"                                                                                                                                              | Chép nhầm từ modal từ chối sản phẩm                                                                                                                  |
| 12  | "HTX sẽ nhận thông báo qua Zalo"                                                                             | Chờ Q34; theo đề xuất: "Gửi thông báo cho Chủ nhiệm HTX". Chưa chốt thì bỏ mệnh đề kênh                                                                       | Repo không có tích hợp Zalo OA                                                                                                                       |
| 13  | Modal khoá không có ô lý do, không có số sản phẩm đang hiển thị                                              | Thêm `Textarea` "Lý do khóa" bắt buộc và dòng "Sản phẩm đang hiển thị" (`publishedProductCount`)                                                              | Endpoint khoá plan §3.3 nhận `reason`; audit cần lý do; người bấm cần biết bao nhiêu sản phẩm sẽ rụng                                                |
| 14  | "bị ẩn khỏi sàn trong 07 ngày"                                                                               | "bị ẩn khỏi sàn tối thiểu 07 ngày"                                                                                                                            | Đề xuất Q32: gỡ khoá chỉ **sau** mốc, không tự mở                                                                                                    |
| 15  | "cần liên hệ cán bộ thẩm định để đánh giá lại năng lực cung ứng"                                             | Bỏ mệnh đề cho tới Q32                                                                                                                                        | Không có quy trình thẩm định lại trong repo                                                                                                          |
| 16  | Không có badge cho HTX ít đơn                                                                                | Thêm "Chưa đủ dữ liệu" tone neutral                                                                                                                           | `INSUFFICIENT_DATA` khi < 10 đơn (plan §3.3)                                                                                                         |
| 17  | Tiêu đề "…do lỗi Người bán"                                                                                  | Giữ tiêu đề, thêm chú thích "Tạm tính mọi đơn huỷ sau thanh toán"                                                                                             | Chưa tách được người huỷ (Q33, plan §2.4)                                                                                                            |
| 18  | Không có lối vào Giám sát chứng nhận                                                                         | Thêm `Tabs` "Tỷ lệ huỷ đơn" / "Chứng nhận hết hạn" trên đầu `/admin/operations`                                                                               | DR-0041: trang chứng nhận không ở sidebar, phải có đường vào                                                                                         |
| 19  | Modal voucher không có tên voucher                                                                           | Thêm "Tên voucher" bắt buộc                                                                                                                                   | `platform_vouchers.title` NOT NULL                                                                                                                   |
| 20  | Không có "giảm tối đa" dù bảng in "20% (tối đa 100K)"                                                        | Thêm "Giảm tối đa" hiện khi chọn "% Giảm giá"                                                                                                                 | Bảng đọc trường mà form không cho nhập; luật bắt buộc hay không theo DTO voucher gian hàng (plan §3.4)                                               |
| 21  | "Loại giảm" gộp "Cố định" / "% Giảm giá" / "Miễn phí ship"; giá trị freeship là "Miễn phí"                   | Giữ một select ba lựa chọn, ánh xạ sang `voucherScope` + `discountType`; giá trị của freeship chờ architect                                                   | DB tách scope và type; `ck_platform_vouchers_discount_value` cần > 0, nên "Miễn phí" phải là một giá trị cụ thể — câu hợp đồng                       |
| 22  | "Thời hạn" một ô text "DD/MM/YYYY - DD/MM/YYYY"                                                              | Hai `DateTimeField` "Bắt đầu" / "Kết thúc"                                                                                                                    | Ô text tự phân tích khoảng ngày là nguồn lỗi; DB có `starts_at`, `expires_at`                                                                        |
| 23  | Modal Tạo ghi nút "Lưu thay đổi"                                                                             | "Tạo voucher"                                                                                                                                                 | Rule 11 §F2: nhãn là hành động thật                                                                                                                  |
| 24  | Gia hạn là cả biểu mẫu, mở từ dòng "Hết lượt"                                                                | Chỉ "Kết thúc" (và "Tổng số lượng" nếu Q36 cho) sửa được, các trường khác chỉ đọc                                                                             | Plan §3.4: gia hạn chỉ gửi `expiresAt`; voucher hết lượt thì gia hạn ngày không cứu được — Q36                                                       |
| 25  | Trạng thái chỉ có "Đang hoạt động", "Hết lượt", "Chưa kích hoạt"                                             | Năm trạng thái dẫn xuất: thêm "Tạm dừng" (neutral) có nút "Tiếp tục", "Hết hạn" (neutral); "Hết lượt" là `EXHAUSTED` thêm vào enum của plan                   | Plan có `PAUSED`, `EXPIRED`; Figma có `EXHAUSTED` mà plan không có                                                                                   |
| 26  | Thẻ "Ngân sách trợ giá đã dùng" "45.2M / 100M" — một ngân sách toàn sàn                                      | Chờ Q35; tới lúc đó thẻ in "Chưa đặt ngân sách" và chỉ số đã chi                                                                                              | Không có nguồn `allocatedMinor`                                                                                                                      |
| 27  | Banner: "Vị trí hiển thị" (số)                                                                               | `sortOrder`, nhãn giữ nguyên                                                                                                                                  | Không phải placement (§5)                                                                                                                            |
| 28  | Banner: "Đường dẫn (Link)" là URL tự do                                                                      | "Nút kêu gọi" (`ctaLabel`) + "Trỏ tới" (`Select` PRODUCT/VENDOR/STORY/CATEGORY/CATALOG) + ô chọn đích; để trống cả ba nếu banner không có nút                 | `ck_banners_cta`; DB không lưu URL tự do                                                                                                             |
| 29  | Banner: không có mô tả, ảnh mobile, ngày bắt đầu/kết thúc                                                    | Thêm "Mô tả", "Ảnh cho điện thoại" (tùy chọn), "Hiển thị từ" (mặc định bây giờ), "Đến" (tùy chọn)                                                             | `starts_at` NOT NULL; storefront đã đọc ảnh mobile                                                                                                   |
| 30  | Hint "PNG, JPG, GIF up to 5MB", "PNG/JPG up to 2MB" (tiếng Anh)                                              | Hint tiếng Việt sinh từ `accept`/`maxBytes` mà `POST admin/media/uploads` thật sự nhận                                                                        | Rule 11 §F1; hint không được hứa định dạng server từ chối                                                                                            |
| 31  | Thẻ banner chỉ có placeholder ảnh, không có trạng thái "Đã ẩn" hay rỗng                                      | Thẻ in ảnh thật; badge "Đã ẩn" neutral; nút "Hiển thị" thay "Ẩn"; `EmptyState` khi chưa có banner                                                             | Rule 11 §E3                                                                                                                                          |
| 32  | Thương hiệu = đối tác tự do (tên, logo, website), có "Vinasoy"                                               | Pha 1: ô tìm gian hàng, `PATCH admin/vendors/:id/featured`; chờ Q42 cho đối tác ngoài sàn                                                                     | Không migration; đối tác ngoài sàn là bảng mới                                                                                                       |
| 33  | Thẻ thương hiệu in website ngoài, không có nút thao tác                                                      | Link tới storefront của gian hàng; nút "Gỡ" + `ConfirmDialog`; nút đổi thứ tự khi Q39 có `ReorderControl`                                                     | Phải gỡ được thứ đã thêm                                                                                                                             |
| 34  | Badge "Đã ẩn" trên thẻ thương hiệu                                                                           | "Chưa hiển thị trên trang chủ" (neutral) cho gian hàng không `is_active AND READY_FOR_SALE`                                                                   | Plan §3.5; storefront lọc chúng ra                                                                                                                   |
| 35  | Cột "Số lượng SP" in "8 sản phẩm" cho phân khu kiểu "Danh sách Thương hiệu"                                  | Đơn vị theo kiểu hiển thị; chờ Q39                                                                                                                            | Một danh sách thương hiệu không đếm sản phẩm                                                                                                         |
| 36  | Eyebrow trang đánh giá "Platform Admin · Kiểm soát vận hành"                                                 | Breadcrumb "Quản trị viên Sàn / Kiểm duyệt đánh giá"                                                                                                          | DR-0041: đánh giá là mục sidebar riêng, không thuộc Vận hành                                                                                         |
| 37  | KPI "Gắn cờ tự động", "Khiếu nại nhà bán", thanh cảnh báo AI, "Ẩn tạm bởi AI", ô OCR, nhãn rủi ro, mã "RV-…" | Bỏ khỏi màn cho tới khi Q38 mở rộng có nguồn; KPI còn lại theo `GET admin/reviews/stats`                                                                      | Không có hệ thống gắn cờ, OCR, khiếu nại hay mã đánh giá                                                                                             |
| 38  | Ba quyết định Phê duyệt / Ẩn / Từ chối, "trước khi công khai" (tiền kiểm)                                    | Chờ Q38; theo đề xuất hậu kiểm thì chỉ "Ẩn đánh giá" và "Hiện lại"                                                                                            | Figma và đề xuất Q38 nói hai mô hình khác nhau                                                                                                       |
| 39  | Bộ lọc mặc định "30 ngày tới"                                                                                | `SegmentedControl` 30 / 60 / 90, mặc định 90                                                                                                                  | Q41 đề xuất admin nhìn 90 ngày                                                                                                                       |
| 40  | Cột "Gia hạn", "Phụ trách", KPI "Đang gia hạn", "hồ sơ chưa nộp", thẻ "Tiến độ gia hạn", nút "Gửi nhắc việc" | Pha 3 bỏ cột "Phụ trách" và thẻ tiến độ; "Gia hạn" chỉ hiện nếu architect chốt cách suy từ bản ghi chứng nhận mới hơn; "Gửi nhắc việc" chờ Q41                | Không có người phụ trách, mốc nhắc, % chuẩn bị hồ sơ trong DB                                                                                        |
| 41  | "Hệ thống sẽ gửi nhắc việc lần cuối trước khi tự động ẩn…"                                                   | "<n> sản phẩm sẽ bị ẩn vào 00:00 ngày hết hạn nếu chưa gia hạn."                                                                                              | Không có job nhắc việc (Q41); câu chỉ nói điều RLS đang làm thật                                                                                     |
| 42  | Chi tiết chứng nhận "Chủ sở hữu tuân thủ" là tên người                                                       | Tên gian hàng; dòng người chịu trách nhiệm bỏ cho tới khi có nguồn                                                                                            | Không có trường người chịu trách nhiệm tuân thủ trong `product_certifications`/`vendor_certifications`                                               |
| 43  | Ký tự "⚠" làm icon modal khoá                                                                                | `AlertTriangle` lucide, `aria-hidden`                                                                                                                         | Rule 11 §C3, §C4                                                                                                                                     |
| 44  | Màu viết bằng giá trị cố định trong Figma                                                                    | Token tầng 2 theo bảng "Quy màu về token"                                                                                                                     | Rule 11 §A4, §A4b                                                                                                                                    |
| 45  | Nút "Sửa" trên thẻ banner "Đang hiển thị"                                                                    | Nút tắt, kèm dòng "Ẩn banner trước khi sửa" dưới hàng nút                                                                                                     | `updateBanner` chỉ nhận `DRAFT`; cho bấm là hứa một form chỉ kết thúc bằng 409                                                                       |
| 46  | Không có modal "Hiển thị Banner"; không nói banner mới ở trạng thái nào                                      | Banner mới là "Đã ẩn" (`DRAFT`); nút "Hiển thị" + `ConfirmDialog` theo mẫu `449:27511`                                                                        | `POST admin/banners` luôn tạo `DRAFT`; hiện lại qua `POST …/publication`                                                                             |
| 47  | Thẻ banner in ảnh, `GET admin/banners` không trả ảnh                                                         | List trả thêm `desktopImage` (hình `PublicImage` của detail); `just contract`                                                                                 | Đổi hợp đồng cộng thêm; tránh một request detail mỗi thẻ                                                                                             |
| 48  | Đầu tab "Đối tác, Thương hiệu & HTX", nút "Thêm đối tác", mô tả "logo đối tác"                               | "Thương hiệu & HTX nổi bật", nút "Thêm Thương hiệu / HTX"; modal "Tìm HTX" + nút "Chọn" (HTX chưa nổi bật)                                                    | Người dùng chốt 2026-11-01: thương hiệu là HTX có sẵn                                                                                                |
| 49  | (DB) ảnh điện thoại của banner là tuỳ chọn                                                                   | Form sửa chỉ thay được ảnh điện thoại, không gỡ ảnh đã lưu                                                                                                    | `ImageField` không gỡ ảnh đã lưu; cần thì `ui-foundation` thêm                                                                                       |

## Người dùng chốt ngày 2026-11-01 (sau khi đọc bảng lệch)

| Lệch                                          | Chốt                                                                                                                                                                                                                       |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab "Thương hiệu / HTX" vẽ đối tác nhập tự do | **Chọn HTX có sẵn**: dùng `vendors.is_featured` và `PATCH admin/vendors/:id/featured`. Modal "Thêm Thương hiệu / HTX" thành ô chọn HTX, không nhập tên/logo/website. Không migration; làm ở pha 1. Q42 đóng                |
| Biểu đồ Tổng quan đếm đơn, không có GMV       | **Theo Figma**: `revenue-series` trả thêm `deliveredSubOrderCount` và `cancelledSubOrderCount` mỗi bucket; biểu đồ hai cột "Giao hàng thành công" / "Đơn hàng bị huỷ". KPI "Lượng truy cập" (không có nguồn) thay bằng GMV |
| Modal voucher thiếu tên và giảm tối đa        | **Thêm hai trường**: "Tên voucher" (bắt buộc) và "Giảm tối đa" (chỉ hiện khi loại phần trăm)                                                                                                                               |
| Nút kỳ "Tháng này" trên mọi header            | **Chỉ trang có số liệu theo kỳ**: Tổng quan và Quản lý ưu đãi, đặt ở `actions` của `PageHeader`. Header dùng chung không có nút kỳ (giữ DR-0041)                                                                           |
| `GET admin/dashboard/accounting` (lệch #6)    | **Đã bỏ ngày 2026-11-01** vì không có người dùng: không màn nào gọi, Figma không có thẻ kế toán. Khôi phục từ git `652fc1d` khi cần.                                                                                       |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — thêm `StatTile`, `SeriesChart`, `CheckboxGroup` vào §E2 khi lane `ui-foundation` dựng xong (bước 0b)
- [ ] `plan/09-platform-admin.md` — architect cập nhật §3.1 (biểu đồ đếm đơn, bỏ thẻ kế toán), §3.4 (`EXHAUSTED`, tên voucher), §3.5 (trường banner), §3.6 (tiền kiểm), Q35/Q37/Q38/Q39/Q42 theo các lệch trên
- [ ] `docs/ai/LANES.md`
- [x] `docs/ai/decisions/README.md`
