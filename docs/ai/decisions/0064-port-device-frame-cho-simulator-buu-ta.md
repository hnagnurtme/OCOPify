---
id: DR-0064
title: Simulator bưu tá chạy trong khung điện thoại `DeviceFrame` port từ `rts`
status: Đã chốt
date: 2026-12-25
lane: ui-foundation
author: Claude Code / Opus 5.6
scope: apps/web/src/shared/ui/device-frame.tsx, /dev/shipper-simulator
---

## Bối cảnh

`/dev/shipper-simulator` chỉ có một bảng vận đơn với nút đổi trạng thái, nên người xem demo không thấy bưu tá thao tác gì. Người dùng yêu cầu lấy ảnh điện thoại bên `rts` và hiển thị giống vậy. `plan/01-plan.md` §4 từng loại `device-frame` khỏi đợt port đầu vì khi đó chưa có màn nào dùng.

## Quyết định

Port `DeviceFrame` cùng ảnh `iphone-frame.png` từ `rts` vào `shared/ui`, thêm ba token `--aspect-phone`, `--container-phone`, `--radius-phone-screen`. Trang simulator đặt điện thoại bưu tá cạnh bảng vận đơn; cả hai dùng chung một hàm sinh thao tác và gọi cùng API. Kiện đang mở nằm trên URL (`?shipment=`).

Chưa có quyền quản trị sàn thì trang mở popup đăng nhập tại chỗ (`simulator-login-dialog.tsx`, dùng lại `useLogin`) và không gọi API vận đơn.

Hai tab còn lại rời simulator. Đối soát COD thành trang `/finance/reconciliation` ở bàn kế toán. Nút quét 4 cổng và nút bỏ qua 72 giờ bị bỏ khỏi web; endpoint `run-payout-cycle` giữ nguyên.

"Dự chi Giải ngân" ở `/finance` đổi định nghĩa: tổng thực nhận của mọi đơn con mà bước lập kỳ lấy được lúc này, thay cho đơn `ELIGIBLE` (thay định nghĩa ở DR-0045). Hai nơi dùng chung `payableConditions`.

## Vì sao

- Đối soát là việc của kế toán, và API đã đòi quyền `FinanceDesk` từ trước.
- Bộ quét chỉ đặt `ELIGIBLE` (DR-0052). Bước lập kỳ nhận cả `HOLDING` và tự kiểm đủ điều kiện, gồm 72 giờ, nên quét không bắt buộc và bỏ qua 72 giờ không làm tiền chi sớm hơn.
- Không ai quét thì số dự chi cũ về 0 dù vẫn có đơn chờ chi.
- Dùng chung hàm sinh thao tác nên điện thoại và bảng không thể cho phép hai bộ chuyển trạng thái khác nhau.
- Bưu tá chọn lý do giao hỏng thật, thay cho chuỗi cố định của bảng.
- Khung co theo chiều rộng thay vì chiều cao như bản `rts`: trang này đặt khung trong luồng cuộn, và màn hẹp hơn 389px sẽ làm méo ảnh nếu giữ chiều cao cố định.

## Phương án đã loại và vì sao

| Phương án                      | Vì sao loại                                          |
| :----------------------------- | :--------------------------------------------------- |
| Vẽ khung bằng CSS              | Không giống máy thật, và lệch với `rts`              |
| Bỏ bảng, chỉ giữ điện thoại    | Mất cái nhìn toàn cảnh nhiều kiện khi demo           |
| Nhúng `apps/mobile` vào iframe | App mobile là app của khách mua, không có màn bưu tá |

## Phạm vi ảnh hưởng

- File chạm: `shared/ui/device-frame.tsx`, `shared/ui/index.ts`, `globals.css`, `features/logistics/**`, `public/images/device/iphone-frame.png`
- File chạm thêm: `features/finance/**`, `router.tsx`, `nav.ts`, locale `finance` và `nav`; `apps/api/src/modules/admin-finance/**`
- Blast radius: `ShipperSimulatorPage`, sidebar bàn kế toán, `GET /finance/summary`, lập kỳ chi trả; primitive và token đều mới.
- Có đổi hợp đồng API / schema không: hình dạng **không** đổi; chỉ đổi mô tả OpenAPI và ý nghĩa số `payoutForecast`, người dùng đã duyệt.

## Docs đã cập nhật kèm

- [x] `docs/ai/decisions/README.md`
- [x] `docs/business-docs/handover_docs/06_...` và `07_...`
