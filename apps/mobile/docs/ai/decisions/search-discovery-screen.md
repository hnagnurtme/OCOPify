---
id: mobile-search-discovery
title: Bổ sung giao diện khám phá khi ô tìm kiếm trống
status: Đã chốt
date: 2026-10-29
lane: vendor
scope: mobile/src/app/search.tsx và mobile/src/features/search/
---

## Quyết định

Dựng màn chờ tìm kiếm theo ảnh người dùng: logo lệch trái, ô tìm kiếm có QR, chip lịch sử có nút xóa riêng, sáu xu hướng và năm mục khám phá. Giữ màu chính #1E6915 theo yêu cầu trước đó. Giữ native status bar, safe area và danh sách kết quả API hai cột có debounce 350ms.

Lịch sử khởi tạo bằng năm từ khóa mẫu theo ảnh và lưu trong RAM qua Zustand; xóa từng mục/xóa tất cả giữ hiệu lực khi mở lại màn hình trong cùng phiên. Chỉ lưu từ khóa khi submit, chọn gợi ý hoặc mở kết quả, không lưu từng đoạn đang gõ. Xu hướng, mức tăng và mốc cập nhật là fixture thiết kế, chưa có API thống kê. Các mục khám phá dùng từ khóa tương ứng qua API tìm sản phẩm hiện có, không tự đặt category ID hoặc đổi contract. QR thông báo chưa kết nối thay vì xin quyền camera không cần thiết.

## Phạm vi và kiểm tra

Không đổi service, API, schema hoặc component sản phẩm dùng chung. Không có CodeGraph index. Kiểm tra typecheck/lint và giao diện Simulator. Xuất lại code tìm kiếm trong artifacts/ocopify-ui, ghi rõ các dữ liệu đang mock.
