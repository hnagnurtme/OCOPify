---
title: Hoàn thiện khung Vendor theo hai frame mobile đã đọc qua Figma MCP
status: Đã chốt
date: 2026-10-31
lane: vendor
scope: mobile/src/app/(vendor), mobile/src/features/vendor-dashboard, mobile/src/navigation
---

## Bối cảnh

Người dùng yêu cầu ưu tiên phân luồng VENDOR_ADMIN, sau đó dựng khung Dashboard và quản lý đơn hàng. Working tree đã có Stack.Protected, bộ chọn getSessionHome và bốn tab Vendor; giữ và kiểm tra các thay đổi này, không tạo router song song.

## Quyết định

Đặt dashboard làm tab khởi đầu rõ ràng, chờ hydration ở điểm vào và kiểm tra guard ngay trong layout Vendor. Dùng hai frame 659:45784 (Tổng quan doanh nghiệp) và 659:45616 (Quản lý đơn hàng) thuộc section 61:4211. Dựng header thương hiệu, nền nhạt, thẻ trắng, lưới chỉ số, khu vực doanh thu, chỉ số vận hành, đơn mới nhất và bộ lọc đơn hàng. Tái sử dụng AppButton và token mobile; không sửa primitive dùng chung.

## Dữ liệu và lệch Figma

- Bốn tab theo yêu cầu người dùng, thay vì năm tab trong mockup.
- Không đưa tên HTX, sao OCOP, doanh thu, đơn hàng hoặc trạng thái hoạt động mẫu vào tài khoản thật. Chỉ số chưa tích hợp hiển thị dấu gạch; danh sách và biểu đồ có thông báo chưa kết nối dữ liệu. Không vẽ biểu đồ doanh thu giả.
- SLA 24h theo yêu cầu và IA trong docs/business-docs/handover_docs/06_Information_Architecture_Screens.md. QR và xác nhận đơn bị vô hiệu hóa khi chưa có tích hợp; không giả lập cập nhật trạng thái backend.
- Giữ các token thương hiệu hiện có và font hệ thống của app (Figma dùng Inter; chưa có Be Vietnam Pro cục bộ). Không vẽ status bar 9:41 hoặc home indicator của mockup; dùng safe area của hệ điều hành.
- Logo và các icon Figma sử dụng được tải về cục bộ; icon xuất PNG để tương thích Image trên cả iOS/Android mà không thêm native dependency.

## Phạm vi và kiểm tra

Không đổi API, schema, quyền backend hoặc các thay đổi đang có của người dùng. Repo không có .codegraph. Kiểm tra typecheck, lint, hồi quy routing qua scripts/vendor-check.just. Kiểm thử thiết bị thật và đối chiếu ảnh render cần được báo rõ nếu môi trường không hỗ trợ.

SDK 58 dùng `unstable_settings.anchor` và `backBehavior="initialRoute"` cho tab mặc định; không truyền `initialRouteName` trực tiếp vào Tabs. Bộ lọc đơn dùng URL search params, vì vậy CTA từ Dashboard và lựa chọn trong màn Đơn hàng dùng chung một nguồn trạng thái.

Đã chạy typecheck toàn bộ mobile, lint phạm vi route/auth/Vendor và bốn bài kiểm tra hồi quy routing. Metro export iOS đóng gói thành công cùng năm asset Figma cục bộ. Các frame phụ được nối từ menu “Thêm” bằng các shell màn hình chung: doanh số, voucher, CSKH, chứng nhận, thiết lập cửa hàng, tồn kho nhanh và tạo sản phẩm. Chưa kiểm thử đăng nhập với tài khoản thật hoặc chụp ảnh render trên thiết bị; môi trường chưa cài react-native-web nên không có đối chiếu pixel qua trình duyệt. Không tuyên bố khớp 100% Figma.
