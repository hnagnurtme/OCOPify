---
title: Tách điều hướng VENDOR_ADMIN và khung giao diện quản trị mobile
status: Đã chốt
date: 2026-10-31
lane: vendor
scope: mobile/src/app, mobile/src/features/auth, mobile/src/features/vendor-dashboard
---

## Bối cảnh

LoginScreen chuyển mọi tài khoản về /home hoặc quay lại màn mua sắm. RootLayout chưa bảo vệ các route theo role. Người dùng yêu cầu sửa routing trước, sau đó dựng khung Dashboard và bốn tab Vendor.

## Quyết định

Dùng Stack.Protected của Expo Router SDK 58 cho nhóm (vendor) và các màn mua sắm hiện tại, giữ nguyên URL Customer. Chỉ phiên có access token và role VENDOR_ADMIN vào Vendor; các role khác giữ hành vi hiện tại. Index chọn điểm vào theo phiên sau hydration. Login dùng cùng bộ chọn điểm vào, không quay lại lịch sử Customer. Không tải giỏ hàng/địa chỉ khi đăng nhập Vendor.

Khung Vendor có Trang chủ, Đơn hàng, Sản phẩm, Tài khoản. Dùng token và primitive mobile hiện có, SafeAreaView và layout co giãn. Chưa tích hợp API thống kê/đơn hàng: hiển thị dấu gạch và trạng thái chưa có dữ liệu, không giả doanh thu hoặc đơn thực. QR bàn giao chưa hoạt động và được thể hiện là chưa khả dụng.

## Căn cứ và giới hạn Figma

Nguồn nghiệp vụ: docs/business-docs/handover_docs/06_Information_Architecture_Screens.md, màn Vendor Dashboard và quản lý đơn hàng (SLA 24h). Node yêu cầu: 61:4211, file sLdzayGzNkNAJdylyXy7o6. Phiên này chưa có kết nối Figma và web không đọc được file; không tuyên bố pixel-perfect. Khung dùng font hệ thống đang có, chưa xác minh Be Vietnam Pro, spacing và bố cục với ảnh Figma.

## Phạm vi ảnh hưởng

Root navigation, đăng nhập mật khẩu/Google, khôi phục phiên, deep link, đăng xuất. Không đổi API/schema/quyền backend. Không có chỉ mục .codegraph ở repo. Giữ các thay đổi đang có của người dùng.

## Kiểm tra

Chạy typecheck/lint riêng mobile qua just, kiểm tra hồi quy chính sách role và cấu trúc route. Đối chiếu Figma và kiểm thử thiết bị thật còn cần thực hiện khi có kết nối/thiết bị.
