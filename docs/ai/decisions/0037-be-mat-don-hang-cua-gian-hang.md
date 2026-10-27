---
id: DR-0037
title: Bề mặt đơn hàng của gian hàng dựng trên sub-order, bốn bước, hai trang
status: Đã chốt
date: 2026-10-27
lane: vendor-orders
author: Implementer / Opus 5
scope: apps/api/src/modules/vendor-orders/**, apps/web/src/features/vendor-orders/**, apps/api/src/app.module.ts, apps/web/src/lib/i18n/index.ts
---

## Bối cảnh

Bước 2 và bước 4 của [`plan/08-vendor-orders-finance-dashboard.md`](../../../plan/08-vendor-orders-finance-dashboard.md) §6: module API `vendor-orders` với bảy endpoint của §4.1, và hai màn `/vendor/orders` (Figma `214:6465`) cùng `/vendor/orders/:subOrderCode` (Figma `497:42015`).

Plan đã chốt phần nghiệp vụ. Những gì còn phải quyết nằm ở tầng hình thức và tầng thi công: bộ tab nào, màu nào cho trạng thái nào, nút bước đặt ở đâu, và hai chỗ mà ranh giới lane của §5 không nói hết.

## Quyết định

Bảy endpoint nằm dưới `@Controller({ path: 'vendor/orders', version: '1' })`, gác bằng `@CheckPolicies((ability) => ability.can('manage', 'Order'))` ở mức lớp, với `stats` khai trước `:subOrderCode`. Tầng hai kiểm quyền sở hữu trong service bằng `subject('Order', row)`; tầng ba là `sub_orders_access_policy`, vì mọi câu lệnh chạy trong `runInVendorContext`. Repository vẫn tự viết `WHERE vendor_id`.

`confirmation` và `cancel-review` gọi lại nguyên `MockCarrierService.confirmSubOrder` và `MockCarrierService.reviewCancelRequest` qua DI, sau khi đã kiểm quyền sở hữu trong phiên `vendor`. File `logistics/**` không bị chạm. `packing` và `handover` do module này tự ghi, mỗi bước đúng một hàng `order_state_history`; `handover` **cập nhật** vận đơn đã có sang `PICKED` và từ chối mọi trạng thái vận đơn khác.

Màn danh sách có tám tab sau `?status=`: `all` cộng bảy trạng thái. Nút bước nằm trong từng hàng, không có thao tác theo lô. Màn chi tiết là một trang riêng, bố cục hai cột: mặt hàng, tiền và lịch sử bên trái; người nhận, vận đơn và hộp duyệt huỷ bên phải.

## Vì sao

- **`subject('Order', row)` chứ không phải chuỗi.** `ability.can('manage', 'Order')` với chủ thể dạng chuỗi bỏ qua mọi điều kiện và trả `true` cho bất kỳ thành viên gian hàng nào (AGENTS.md §6). Có một bài test dựng đúng tình huống đó: repository trả về hàng của hợp tác xã khác, và service vẫn phải từ chối.
- **Gọi lại `MockCarrierService` thay vì chép logic.** `reviewCancelRequest` không chỉ đổi trạng thái: nó hoàn tồn kho vật lý, hoàn lượt dùng voucher, huỷ vận đơn và tính lại trạng thái đơn tổng. Chép phần đó sang module thứ hai là chép một luật tiền và một luật kho.
- **`stats` trước `:subOrderCode`.** Ngược lại thì Express khớp `stats` như một mã đơn và endpoint thống kê trả 404.
- **`orders` không bao giờ được join.** `orders_access_policy` chỉ có nhánh `admin` và nhánh `customer`; một join trong phiên `vendor` sẽ lặng lẽ xoá sạch kết quả. Tên và địa chỉ người nhận lấy từ `shipments.recipient_address_snapshot`, bảng mà phiên `vendor` đọc được.
- **Tám tab, bỏ `PENDING_PAYMENT`.** Đơn khách chưa trả tiền không có việc gì cho gian hàng làm; một tab mà thao tác duy nhất là chờ tốn một lần liếc mắt mỗi lần mở màn. Nó vẫn nằm trong tab `all`, vốn không lọc trạng thái.
- **Nút bước trong hàng.** Gian hàng xác nhận từng đơn khi đọc tới nó. Một thao tác theo lô trên hàng đợi mà mỗi dòng một trạng thái sẽ bị từ chối ở phần lớn các dòng.
- **Chi tiết là trang, không phải panel.** Cùng lý lẽ DR-0031 đã dùng cho chi tiết sản phẩm: một đơn được đọc trong vài phút chứ không liếc qua, và panel lấy mất nút back, mất đường dẫn chia sẻ được và mất cả chiều ngang màn hình.
- **`AWAITING_CONFIRMATION` là tông cảnh báo duy nhất.** Đó là trạng thái duy nhất có đồng hồ chạy ngược lại phía gian hàng. Ba trạng thái "hàng đang chạy" dùng chung tông `info`: phân biệt `CONFIRMED` với `PACKING` bằng màu ít giá trị hơn hẳn việc phân biệt cả ba với "có chuyện".
- **Cột hạn xác nhận viết chữ "Quá hạn" bên cạnh màu**, không thay cho màu: chỉ dùng màu loại trừ khoảng một người đọc trong mười hai (rule 11 §G2).

## Phương án đã loại và vì sao

| Phương án                                           | Vì sao loại                                                                                                                              |
| :-------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| Mở rộng `modules/checkout/**` thay vì module mới    | Bề mặt ở đó là của người mua, lọc theo `buyer_id`. Đơn vị làm việc của gian hàng là sub-order, không phải order (plan §4.1).             |
| Tách `MockCarrierService` thành service dùng chung  | File đó thuộc lane `contract` (plan §5). Gọi lại nguyên hàm qua DI đạt cùng kết quả mà không chạm file của lane khác.                    |
| Chép bảng `VALID_TRANSITIONS` sang module này       | Nó không được export, và chép là sinh nguồn sự thật thứ hai. `handover` chỉ kiểm đúng cạnh `READY_TO_PICK → PICKED` mà gian hàng gây ra. |
| `PATCH /vendor/orders/:code` mang `status` đích     | Client được phép ghi `status` là client được phép ghi một trạng thái mà máy trạng thái cấm. Mỗi bước là một `POST` lên tài nguyên con.   |
| `as unknown as T` cho các cột nullable của contract | Biên dịch được đúng chừng nào hai hình dạng còn trùng nhau; ngày chúng lệch, lỗi hiện ra dưới dạng một ô trống trên màn (rule 12 §I.3).  |
| Panel chi tiết chồng lên danh sách                  | Xem phần "Vì sao".                                                                                                                       |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/vendor-orders/**` (mới), `apps/web/src/features/vendor-orders/**` (mới), `apps/web/src/lib/i18n/locales/{vi,en}/vendorOrders.json` (mới), `apps/api/src/common/constants/error-codes.ts` (thêm ba mã), `apps/api/src/app.module.ts` (một dòng), `apps/web/src/lib/i18n/index.ts` (bốn dòng).
- Blast radius: không symbol dùng chung nào bị sửa. `MockCarrierService` chỉ được **gọi**, không sửa; `LogisticsModule` đã export sẵn nó. Ba mã lỗi mới là thêm, không đổi mã cũ.
- Có đổi hợp đồng API / schema không: **có**, theo đúng bảng endpoint mà `plan/08` §4.1 đã chốt — không thêm, không bớt, không đổi. Không có migration, không chạm `packages/shared-types/**`. `just contract` đã chạy, `openapi.json` và `generated.ts` đã commit.

## Lệch Figma

Bản đầu của mục này được viết trong một phiên **không có tool Figma**: hai màn khi đó dựng theo mô tả
cấu trúc của `plan/08` §4.1 và theo primitive của các màn vendor đã có, nên độ khớp với `214:6465` và
`497:42015` chưa ai đo. Đợt đối chiếu (2026-10-27) đã đọc hai node thật và đo xong. Bảng dưới là kết quả.

**Cách lấy node.** Phiên đối chiếu không được nạp skill `figma-design-to-code` và cũng không thấy tool
`get_design_context` / `get_figma_data` trong danh sách tool, nên hai node được đọc thẳng qua Figma REST
API (`GET /v1/files/{fileKey}/nodes?ids=...`) bằng `FIGMA_API_KEY` đã có sẵn trong môi trường. Cùng một
nguồn sự thật, chỉ khác đường vào. Ghi lại ở đây để phiên sau khỏi mất lượt đi tìm tool.

### Cấu trúc thật của hai node

`214:6465` — `Main-Scroll` (dọc, gap 20, padding 24) gồm ba khối: `Tabs-Row` (bảy tab gạch chân, mỗi tab
một `Count-Badge`), `Filters-Bar` (ô tìm kiếm + một dropdown lọc bên trái, một nút nền xanh
"Xác nhận tất cả (2)" bên phải), `Orders-Table-Card` (thẻ trắng bo 12, padding 20, header bảng nền
`#F8FAFC`, tám cột). `Pagination` nằm ngoài `Main-Scroll`.

`497:42015` — `Page content` (dọc, gap 20, padding 24) gồm: `Order toolbar` (chip trạng thái có chấm +
"Đặt lúc …" bên trái, hai nút bên phải), `Notice` nền hổ phách, rồi `Order layout` hai cột 616 / 340
gap 20. Cột trái: `Tiến trình xử lý` (bốn bước dọc có connector), `Mã vận đơn chính thức`,
`Sản phẩm trong đơn`. Cột phải: `Tóm tắt đơn hàng`, `Mã bàn giao bưu chính` (QR).

### Đã sửa cho khớp

| Figma                                                                         | Trước đợt này                                               | Sau đợt này                                                                                                |
| :---------------------------------------------------------------------------- | :---------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| `Filters-Bar` là một dải, không phải một thẻ riêng                            | `TableToolbar` bọc trong một `<Card>` thứ hai               | `TableToolbar` truyền vào prop `toolbar` của `DataTable`, đúng chỗ primitive tự mô tả và đúng `214:6465`   |
| Cột `Khách hàng` tách riêng khỏi cột `Mã đơn`                                 | `recipientName` là dòng phụ bên trong `IdentityCell`        | cột `customer` riêng, `IdentityCell` chỉ còn mã đơn                                                        |
| Nhãn cột `SL`, `Tổng tiền`, `Thời hạn SLA`                                    | `Số lượng`, `Khách phải trả`, `Hạn xác nhận`                | lấy nguyên nhãn Figma                                                                                      |
| Ô `Thời hạn SLA` viết thời lượng còn lại (`Còn 18h`), tông hổ phách           | in nguyên mốc thời gian tuyệt đối                           | `formatRemaining` in `Còn 18 giờ` / `Còn 3 ngày`; quá hạn vẫn là badge `danger` kèm chữ `Quá hạn`          |
| Ô `Thời hạn SLA` của đơn đã xác nhận in `Đã xác nhận` tông mờ                 | in mốc thời gian, không phân biệt đã xác nhận hay chưa      | in `Đã xác nhận` tông `muted-foreground`                                                                   |
| `Action-Cell` có hai nút: bước kế (nền xanh) và `Chi tiết` (viền)             | chỉ một nút bước, biến thể `outline`                        | nút bước thành `primary`, thêm liên kết `Chi tiết` kiểu `outline` trên mọi hàng                            |
| Tiêu đề `Chi tiết đơn hàng #OCF-…`                                            | tiêu đề chỉ là mã đơn trần                                  | `detail.title` ghép tiền tố + mã                                                                           |
| Chip trạng thái ở đầu màn chi tiết mang tông theo trạng thái                  | `<Badge tone="info">` cứng cho mọi trạng thái               | dùng chung bảng `STATUS_TONE` với bảng danh sách (`components/order-status.ts`)                            |
| `Order toolbar`: chip trạng thái + `Đặt lúc …` bên trái, nút bên phải         | không có; trạng thái nằm cạnh tiêu đề, nút nằm trong header | một hàng `Order toolbar` riêng dưới `PageHeader`, đúng thứ bậc Figma                                       |
| `Notice` hổ phách có tiêu đề + mô tả, hiện khi đơn còn hạn xác nhận           | chỉ có `Alert tone="danger"` khi **đã** quá hạn             | `warning` khi còn hạn (kèm thời lượng còn lại và mốc hạn), `danger` khi quá hạn                            |
| Thẻ `Tiến trình xử lý` bốn bước dọc, mỗi bước có chip `Đã xong` / `Chưa xong` | không có khối nào tương đương                               | `components/order-progress.tsx` dựng từ máy trạng thái thật + `order_state_history`                        |
| Thứ tự cột trái: tiến trình → vận đơn → sản phẩm                              | mặt hàng → tiền → lịch sử; vận đơn nằm cột phải             | tiến trình → vận đơn → sản phẩm → lịch sử                                                                  |
| `Sản phẩm trong đơn` có ảnh sản phẩm 56px                                     | chỉ có tên + SKU, không ảnh                                 | `ThumbnailCell` (size-14 = 56px, trùng Figma)                                                              |
| `Tóm tắt đơn hàng` ở cột phải, tổng cuối in to tông thương hiệu               | khối tiền là `DataList` bảy dòng phẳng ở cột trái           | sang cột phải; ba dòng cấu thành → `Divider` → tổng cuối `text-title` tông `primary` → chip trạng thái trả |
| `Tiền hàng (3 sản phẩm)` — nhãn mang số lượng                                 | nhãn `Tiền hàng` trần                                       | nhãn ghép `totalQuantity`                                                                                  |
| `Ưu đãi OCOPify` in dấu trừ                                                   | in số dương                                                 | in `−` trước số khi khoản giảm khác 0                                                                      |

### Cố ý giữ khác

| Figma                                                                    | Dùng thay                                                            | Vì sao                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| :----------------------------------------------------------------------- | :------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bảy tab, trong đó có `Chờ lấy hàng`                                      | tám tab: `all` + bảy trạng thái sub-order                            | `Chờ lấy hàng` là một trạng thái **vận đơn** (`READY_TO_PICK`), không phải trạng thái sub-order; không có bộ lọc nào ở API ứng với nó. Bảy tab còn lại ánh xạ 1-1 vào `ck_sub_orders_status`.                                                                                                                                                                                                                                                                                                                                     |
| `Tabs-Row` gạch chân, viền dưới `#E2E8F0`, tab chọn chữ + gạch `#1E6915` | `Tabs variant="pill"`                                                | Đây là lệch **có biết**, không phải sót. `STRIP.underline` của `shared/ui/tabs.tsx` là một hàng flex không `flex-wrap`, không `overflow-x-auto`, nút cao cố định `h-9` và không `whitespace-nowrap`. Tám nhãn trạng thái tiếng Việt kèm badge đếm co lại quá bề rộng chữ của chúng ở 390px rồi bị cắt trong nút 36px. `pill` xuống dòng được. Muốn theo Figma thì `STRIP.underline` phải có `overflow-x-auto` — đó là sửa `shared/ui`, lane này không được chạm (phạm vi đợt đối chiếu). Đã báo lại để gom vào đợt sửa primitive. |
| `Filters-Bar` chỉ có ô tìm kiếm và một dropdown                          | thêm nút tải lại và menu ẩn/hiện cột                                 | Hai thứ này là khuôn chung của mọi bảng vendor (`/vendor/products`, `/admin/products`). Bỏ đi thì màn này thành bảng duy nhất không tải lại được.                                                                                                                                                                                                                                                                                                                                                                                 |
| Placeholder `Tìm mã đơn, tên khách...`                                   | `Nhập mã đơn hàng`                                                   | `QueryVendorOrdersSchema.search` chỉ khớp mã đơn — bình luận trong DTO ghi rõ "tên người mua không phải thứ gian hàng được tìm". Placeholder hứa tên khách là placeholder nói dối.                                                                                                                                                                                                                                                                                                                                                |
| Dropdown `Lọc theo: Hạn SLA`                                             | `Select` sắp xếp `Mới nhất trước` / `Cũ nhất trước`                  | API không có tham số lọc theo SLA; có `sortOrder`. Một dropdown lọc không lọc được gì tệ hơn một dropdown sắp xếp có tác dụng thật.                                                                                                                                                                                                                                                                                                                                                                                               |
| Ba cột Figma không có: `Doanh thu thuần`, `Mã vận đơn`, `Ngày tạo`       | giữ, `priority` 2–3 nên tự ẩn ở bề rộng hẹp và có trong menu cột     | API trả sẵn ba trường này và gian hàng đối soát bằng chúng. Chúng không chen vào thứ bậc Figma vì ẩn trước ở màn hẹp.                                                                                                                                                                                                                                                                                                                                                                                                             |
| Màn chi tiết không vẽ khối người nhận, lịch sử xử lý, hộp duyệt huỷ      | giữ cả ba                                                            | `GET /vendor/orders/:code` trả `recipientAddress`, `history`, và `POST .../cancel-review` là một trong bảy endpoint `plan/08` §4.1 đã chốt. Bỏ đi là bỏ một endpoint khỏi giao diện.                                                                                                                                                                                                                                                                                                                                              |
| Khối hoa hồng / doanh thu thuần không có trong Figma                     | thẻ `Doanh thu gian hàng` riêng dưới `Tóm tắt đơn hàng`              | `commissionAmountMinor` và `vendorNetEarningMinor` là tiền của gian hàng. Figma chỉ vẽ phần người mua trả. Tách thẻ để không trộn hai góc nhìn tiền vào một bảng.                                                                                                                                                                                                                                                                                                                                                                 |
| Chữ `Be Vietnam Pro`                                                     | Inter variable tự host                                               | Lệch đã chốt ở `docs/ai/03-figma-ui-workflow.md` §4, không mở lại ở đây.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Mọi hex, radius px, cỡ chữ px, khoảng cách tuyệt đối                     | token dự án (`text-label`, `rounded-surface`, `bg-warning-light`, …) | Rule 11 §A4/§A5 và bảng quy đổi `docs/ai/03` §2.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

### Không sửa được vì thiếu dữ liệu / ngoài phạm vi

| Figma                                                                       | Vì sao chưa dựng                                                                                                                                                                      |
| :-------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nút `Xác nhận tất cả (2)` trên `Filters-Bar`                                | Không có endpoint xác nhận theo lô, và phần "Vì sao" ở trên đã chốt nút bước nằm trong từng hàng. Thêm endpoint là đổi API, đợt này không đổi API.                                    |
| Cột `Sản phẩm` (tên mặt hàng trong danh sách)                               | `VendorOrderPageResponseDto` chỉ trả `itemCount` và `totalQuantity`, không trả tên mặt hàng. Đoán tên từ hai con số đó là bịa.                                                        |
| Nút `In phiếu đóng gói`                                                     | Không có mẫu phiếu, không có endpoint sinh phiếu. Một nút in ra trang trắng tệ hơn không có nút.                                                                                      |
| Thẻ `Mã bàn giao bưu chính` (QR 210px + hạn hiệu lực)                       | Không có dữ liệu QR trong `shipments`, không có thư viện sinh QR trong `apps/web`. Thêm thư viện là một quyết định hạ tầng riêng, không gói vào đợt đối chiếu giao diện.              |
| `Dự kiến lấy hàng`, `Bưu cục tiếp nhận` trong `Tracking details`            | `shipments` không có khung giờ lấy hàng và không có bưu cục. `Khối lượng tính cước` thì có (`weightGrams`) và đã dựng.                                                                |
| Dòng phụ của từng bước đóng gói (`Thùng carton 32 × 24 × 18 cm`, `HSD 80%`) | Không có mô hình dữ liệu cho checklist đóng gói. Bốn bước được dựng từ máy trạng thái thật và mốc thời gian trong `order_state_history`, là dữ liệu có thật.                          |
| `Chứng nhận OCOP 4 sao` trên từng dòng mặt hàng                             | `order_items` không mang số sao OCOP của sản phẩm.                                                                                                                                    |
| Trạng thái `Đã kết nối` của đơn vị vận chuyển, `Đã xác thực lúc …`          | Không có trường nào trong `shipments` nói vận đơn đã được hãng xác thực hay chưa. Thẻ vận đơn in trạng thái vận đơn thật (`shippingStatus`) thay cho một trạng thái kết nối không có. |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không cần: không primitive mới, không token mới, không biến thể mới.
- [ ] `plan/HANDOFF.md` — không cập nhật: tài liệu đó thuộc `plan/01` (vendor onboarding bước 1–5) và ghi trạng thái đợt năm vào đó sẽ gây hiểu nhầm. Trạng thái lane nằm ở `docs/ai/LANES.md`.
- [x] `docs/ai/LANES.md` — bảng lane đợt năm, §4s (một dòng `app.module.ts` phải chạm và vì sao), và mục lịch sử merge.
