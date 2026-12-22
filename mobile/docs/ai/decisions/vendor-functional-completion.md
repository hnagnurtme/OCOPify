---
title: Hoàn thiện luồng Vendor Mobile theo API và trạng thái phiên ổn định
status: Đã chốt
date: 2026-10-31
lane: vendor
scope: mobile/src/app/(vendor), mobile/src/features/vendor-dashboard, mobile/src/services
---

## Bối cảnh

Tab Vendor hiện dùng `dashboard` làm route đầu, trong khi trạng thái phiên có thể bị ghi đè bởi lần khôi phục SecureStore đang chạy. API client cũng xóa phiên ngay khi bất kỳ request nào trả 401, kể cả request dùng access token cũ. Màn tạo sản phẩm vẫn là shell, và barcode hiện vẽ các vạch tùy ý không quét được.

## Quyết định

Dùng `index` làm tab Trang chủ, giữ `dashboard` như alias tương thích. Hoàn tất hydration trước khi đánh giá protected route; lần đọc SecureStore cũ không được ghi đè phiên đăng nhập/đăng xuất mới. 401 chỉ ảnh hưởng phiên có token đã thực sự thất bại. Màn sản phẩm dùng DTO contract, tách tạo bản nháp và biến thể, đồng thời upload ảnh bằng endpoint media presigned URL. Mã bàn giao dùng Code 39 chuẩn cho mã vận đơn bưu chính. Các trạng thái ghi dữ liệu dùng endpoint Vendor sẵn có, không suy đoán `vendorId` từ client.

## Vì sao

Expo Router đưa protected screen về anchor khi guard đổi false. Barcode hiện tại là hình trang trí; Code 39 hỗ trợ mã vận đơn dạng chữ và số mà không thêm thư viện native. Figma 659:44431 xác nhận nhóm trường và cấu trúc màn, các node 659:45616, 659:45398, 659:44061 xác nhận danh sách và màn chi tiết.

## Lệch Figma

| Figma                  | Dùng thay                         | Vì sao                                     |
| :--------------------- | :-------------------------------- | :----------------------------------------- |
| 5 tab có Doanh số      | 4 tab theo yêu cầu người dùng     | Luồng hiện tại có 4 tab Vendor             |
| Ảnh sản phẩm mẫu       | Ảnh thật do Vendor chọn           | Không nhúng ảnh mẫu thành dữ liệu sản phẩm |
| QR mẫu và barcode mẫu  | Code 39 từ `trackingCode` thật    | Mã phải quét được và khớp vận đơn          |
| Số liệu và tên HTX mẫu | Dữ liệu API có trạng thái tải/lỗi | Tránh hiển thị số liệu kinh doanh giả      |

## Phạm vi ảnh hưởng

- File chạm: route Vendor, session store, API client, Vendor service và màn Vendor.
- CodeGraph: repo không có `.codegraph`.
- Hợp đồng API: endpoint gắn ảnh Vendor cần được bổ sung từ DTO album ảnh hiện có; không thêm field request hay schema mới.
