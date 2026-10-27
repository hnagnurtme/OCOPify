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

Phiên này **không có tool Figma**, nên hai màn được dựng theo mô tả cấu trúc trong `plan/08` §4.1 (`Top-Action-Row`, `Filters-Box`, bảng, `Pagination`) và theo primitive của các màn vendor đã có. **Độ khớp pixel với `214:6465` và `497:42015` chưa được đối chiếu.** Phiên nào có tool Figma nên đo lại và ghi bảng lệch vào đây.

| Figma                 | Dùng thay                                          | Vì sao                                                                                                     |
| :-------------------- | :------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| (chưa đối chiếu được) | `DataTable`, `Tabs variant="pill"`, `TableToolbar` | Cùng bộ primitive mà `/vendor/products` dùng, để hai màn của cùng một sidebar không trôi ra hai kiểu bảng. |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không cần: không primitive mới, không token mới, không biến thể mới.
- [ ] `plan/HANDOFF.md` — không cập nhật: tài liệu đó thuộc `plan/01` (vendor onboarding bước 1–5) và ghi trạng thái đợt năm vào đó sẽ gây hiểu nhầm. Trạng thái lane nằm ở `docs/ai/LANES.md`.
- [x] `docs/ai/LANES.md` — bảng lane đợt năm, §4s (một dòng `app.module.ts` phải chạm và vì sao), và mục lịch sử merge.
